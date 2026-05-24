import { db } from "./db";
import { storage } from "./storage";
import {
  warGameSeasons,
  warGameTerritories,
  warGamePlayerCountries,
  warGameTerritoryOwnership,
  warGameOrders,
  warGameBattleResults,
  warGameResourceAwards,
  warGameAnnualSeasons,
  goals,
  timeEntries,
  todos,
  type WarGameSeason,
  type WarGameTerritory,
  type WarGamePlayerCountry,
  type WarGameTerritoryOwnership,
  type WarGameOrder,
  type WarGameBattleResult,
  type WarGameResourceAward,
  type InsertWarGameSeason,
  type InsertWarGamePlayerCountry,
  type InsertWarGameTerritoryOwnership,
  type InsertWarGameOrder,
  type InsertWarGameBattleResult,
  type InsertWarGameResourceAward,
} from "@shared/schema";
import { eq, and, desc, asc, isNull, sql, inArray } from "drizzle-orm";
import { TERRITORIES, CONTINENTS } from "@shared/war-game-map-config";

// =============================================
// CONFIGURATION CONSTANTS
// =============================================

export const WAR_GAME_CONFIG = {
  // Resource rewards per hour of time tracked
  rewards: {
    company: { troops: 10, orders: 2 },    // Company-level work: highest rewards
    team: { troops: 6, orders: 1 },        // Team-level work: medium rewards
    personal: { troops: 3, orders: 0.5 },  // Personal work: lowest rewards
  },
  
  // Goal completion bonuses (one-time)
  goalBonuses: {
    company: { troops: 100, orders: 10, influence: 50 },
    team: { troops: 50, orders: 5, influence: 25 },
    personal: { troops: 20, orders: 2, influence: 10 },
  },
  
  // Daily caps to prevent unhealthy over-work
  dailyCaps: {
    maxProductiveHours: 8,  // Rewards taper after 8 hours
    maxTroopsPerDay: 80,    // Maximum troops from time tracking per day
    maxOrdersPerDay: 16,    // Maximum orders from time tracking per day
    minimumDailyTroops: 5,  // Base troops given to all active users daily
    minimumDailyOrders: 1,  // Base orders given to all active users daily
  },
  
  // Combat parameters (Risk-inspired)
  combat: {
    maxAttackerDice: 3,     // Max dice attacker can roll (up to troops - 1)
    maxDefenderDice: 2,     // Max dice defender can roll (up to troops)
    diceMax: 6,             // D6 dice
    minTroopsToAttack: 2,   // Need at least 2 troops to attack (leave 1 behind)
    defenderAdvantage: true, // Defender wins ties
  },
  
  // Seasonal dates (quarter boundaries)
  quarterDates: {
    1: { start: { month: 0, day: 1 }, end: { month: 2, day: 31 } },   // Q1: Jan 1 - Mar 31
    2: { start: { month: 3, day: 1 }, end: { month: 5, day: 30 } },   // Q2: Apr 1 - Jun 30
    3: { start: { month: 6, day: 1 }, end: { month: 8, day: 30 } },   // Q3: Jul 1 - Sep 30
    4: { start: { month: 9, day: 1 }, end: { month: 11, day: 31 } },  // Q4: Oct 1 - Dec 31
  },
  
};

// =============================================
// HELPER FUNCTIONS
// =============================================

function getCurrentQuarter(): { year: number; quarter: number } {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const quarter = Math.floor(month / 3) + 1;
  return { year, quarter };
}

function getQuarterDates(year: number, quarter: number): { start: Date; end: Date } {
  const qDates = WAR_GAME_CONFIG.quarterDates[quarter as 1 | 2 | 3 | 4];
  const start = new Date(year, qDates.start.month, qDates.start.day, 0, 0, 0);
  const end = new Date(year, qDates.end.month, qDates.end.day, 23, 59, 59);
  return { start, end };
}

function rollDice(count: number): number[] {
  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(Math.floor(Math.random() * WAR_GAME_CONFIG.combat.diceMax) + 1);
  }
  return rolls.sort((a, b) => b - a); // Sort descending
}

// =============================================
// SEASON MANAGEMENT
// =============================================

export async function getOrCreateCurrentSeason(companyId: string): Promise<WarGameSeason> {
  const { year, quarter } = getCurrentQuarter();
  
  // Check if season exists
  const [existingSeason] = await db
    .select()
    .from(warGameSeasons)
    .where(
      and(
        eq(warGameSeasons.companyId, companyId),
        eq(warGameSeasons.year, year),
        eq(warGameSeasons.quarter, quarter)
      )
    );
  
  if (existingSeason) {
    return existingSeason;
  }
  
  // Create new season
  const { start, end } = getQuarterDates(year, quarter);
  const [newSeason] = await db
    .insert(warGameSeasons)
    .values({
      companyId,
      year,
      quarter,
      status: "active",
      startDate: start,
      endDate: end,
    })
    .returning();
  
  // Initialize territory ownerships for the season
  const territories = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.companyId, companyId));
  
  // Create ownership records for each territory (all unclaimed initially)
  for (const territory of territories) {
    await db
      .insert(warGameTerritoryOwnership)
      .values({
        seasonId: newSeason.id,
        territoryId: territory.id,
        ownerId: null,
        defenseStrength: 0,
      })
      .onConflictDoNothing();
  }
  
  // Ensure annual season exists
  await getOrCreateAnnualSeason(companyId, year);
  
  // Notify all company users about the new season
  try {
    const companyUsers = await storage.getCompanyUsers(companyId);
    const quarterName = `Q${quarter} ${year}`;
    
    for (const user of companyUsers) {
      await storage.createNotification({
        userId: user.id,
        type: "war_game_season_start",
        title: "New War Game Season!",
        message: `The ${quarterName} War Game season has begun! Claim territories and conquer the map.`,
        relatedEntityId: newSeason.id,
        relatedEntityType: "war_game_season",
        companyId,
      });
    }
  } catch (e) {
    console.error("Failed to create season start notifications:", e);
  }
  
  return newSeason;
}

export async function getOrCreateAnnualSeason(companyId: string, year: number) {
  const [existing] = await db
    .select()
    .from(warGameAnnualSeasons)
    .where(
      and(
        eq(warGameAnnualSeasons.companyId, companyId),
        eq(warGameAnnualSeasons.year, year)
      )
    );
  
  if (existing) return existing;
  
  const [newAnnual] = await db
    .insert(warGameAnnualSeasons)
    .values({
      companyId,
      year,
      status: "active",
    })
    .returning();
  
  return newAnnual;
}

// =============================================
// TERRITORY INITIALIZATION
// =============================================

export async function initializeTerritoriesForCompany(companyId: string): Promise<WarGameTerritory[]> {
  // Check if territories already exist
  const existing = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.companyId, companyId));
  
  // If we have the old 10-territory setup, migrate to 150 territories
  const expectedTerritoryCount = TERRITORIES.length;
  if (existing.length > 0 && existing.length < expectedTerritoryCount) {
    console.log(`🔄 Migrating territories from ${existing.length} to ${expectedTerritoryCount}...`);
    
    // Get territory IDs for batch delete
    const territoryIds = existing.map(t => t.id);
    
    // Batch delete ownership records for these territories
    if (territoryIds.length > 0) {
      await db.delete(warGameTerritoryOwnership).where(inArray(warGameTerritoryOwnership.territoryId, territoryIds));
    }
    
    // Delete old territories
    await db.delete(warGameTerritories).where(eq(warGameTerritories.companyId, companyId));
    
    console.log(`🗑️ Cleared old territories, creating new 150-territory map...`);
  } else if (existing.length >= expectedTerritoryCount) {
    return existing;
  }
  
  // Create territories from config (150 territories across 6 continents)
  const territories: WarGameTerritory[] = [];
  
  for (const t of TERRITORIES) {
    const [newTerritory] = await db
      .insert(warGameTerritories)
      .values({
        companyId,
        name: t.name,
        mapX: t.mapX,
        mapY: t.mapY,
        baseValue: t.baseValue,
        adjacentTerritoryIds: [], // Will update after all created
      })
      .returning();
    territories.push(newTerritory);
  }
  
  // Update adjacencies using the config
  for (const territory of territories) {
    const configTerritory = TERRITORIES.find(t => t.name === territory.name);
    if (!configTerritory) continue;
    
    const adjacentNames = configTerritory.adjacentTo || [];
    const adjacentIds = territories
      .filter(t => adjacentNames.includes(t.name))
      .map(t => t.id);
    
    await db
      .update(warGameTerritories)
      .set({ adjacentTerritoryIds: adjacentIds })
      .where(eq(warGameTerritories.id, territory.id));
  }
  
  // Check if there's an existing active season that needs ownership records for new territories
  const now = new Date();
  const year = now.getFullYear();
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  
  const [existingSeason] = await db
    .select()
    .from(warGameSeasons)
    .where(
      and(
        eq(warGameSeasons.companyId, companyId),
        eq(warGameSeasons.year, year),
        eq(warGameSeasons.quarter, quarter),
        eq(warGameSeasons.status, "active")
      )
    );
  
  if (existingSeason) {
    console.log(`📝 Creating ownership records for existing season...`);
    for (const territory of territories) {
      // Check if ownership record already exists
      const [existingOwnership] = await db
        .select()
        .from(warGameTerritoryOwnership)
        .where(
          and(
            eq(warGameTerritoryOwnership.seasonId, existingSeason.id),
            eq(warGameTerritoryOwnership.territoryId, territory.id)
          )
        );
      
      if (!existingOwnership) {
        await db
          .insert(warGameTerritoryOwnership)
          .values({
            seasonId: existingSeason.id,
            territoryId: territory.id,
            ownerId: null,
            defenseStrength: 0,
          });
      }
    }
    console.log(`✅ Created ownership records for ${territories.length} territories`);
  }
  
  console.log(`✅ Created ${territories.length} territories for war game`);
  return territories;
}

// =============================================
// PLAYER COUNTRY MANAGEMENT
// =============================================

export async function getOrCreatePlayerCountry(
  seasonId: string,
  userId: string,
  countryName?: string
): Promise<WarGamePlayerCountry> {
  const [existing] = await db
    .select()
    .from(warGamePlayerCountries)
    .where(
      and(
        eq(warGamePlayerCountries.seasonId, seasonId),
        eq(warGamePlayerCountries.userId, userId)
      )
    );
  
  if (existing) return existing;
  
  const [newCountry] = await db
    .insert(warGamePlayerCountries)
    .values({
      seasonId,
      userId,
      countryName: countryName || null,
      troops: WAR_GAME_CONFIG.dailyCaps.minimumDailyTroops,
      orders: WAR_GAME_CONFIG.dailyCaps.minimumDailyOrders,
    })
    .returning();
  
  return newCountry;
}

// =============================================
// TERRITORY CLAIMING
// =============================================

export async function claimTerritory(
  seasonId: string,
  userId: string,
  territoryId: string
): Promise<{ success: boolean; message: string; ownership?: WarGameTerritoryOwnership }> {
  // Get ownership record
  const [ownership] = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, seasonId),
        eq(warGameTerritoryOwnership.territoryId, territoryId)
      )
    );
  
  if (!ownership) {
    return { success: false, message: "Territory not found in this season" };
  }
  
  if (ownership.ownerId !== null) {
    return { success: false, message: "Territory already claimed by another player" };
  }
  
  // Check if user already has a territory (first-come-first-serve, one starting territory per player)
  const [existingOwnership] = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, seasonId),
        eq(warGameTerritoryOwnership.ownerId, userId)
      )
    );
  
  if (existingOwnership) {
    return { success: false, message: "You already have a home territory. Conquer more through battle!" };
  }
  
  // Claim the territory
  const [updated] = await db
    .update(warGameTerritoryOwnership)
    .set({
      ownerId: userId,
      defenseStrength: 10, // Starting defense
      claimedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(warGameTerritoryOwnership.id, ownership.id))
    .returning();
  
  // Update player stats
  await db
    .update(warGamePlayerCountries)
    .set({
      territoriesConquered: sql`${warGamePlayerCountries.territoriesConquered} + 1`,
    })
    .where(
      and(
        eq(warGamePlayerCountries.seasonId, seasonId),
        eq(warGamePlayerCountries.userId, userId)
      )
    );
  
  return { success: true, message: "Territory claimed successfully!", ownership: updated };
}

// Expand to adjacent unclaimed territory by transferring troops
export async function expandTerritory(
  seasonId: string,
  userId: string,
  sourceTerritoryId: string,
  targetTerritoryId: string,
  troopsToTransfer: number
): Promise<{ success: boolean; message: string }> {
  // Get source territory ownership with territory name
  const sourceResult = await db
    .select({
      ownershipId: warGameTerritoryOwnership.id,
      ownerId: warGameTerritoryOwnership.ownerId,
      defenseStrength: warGameTerritoryOwnership.defenseStrength,
      territoryName: warGameTerritories.name,
    })
    .from(warGameTerritoryOwnership)
    .innerJoin(warGameTerritories, eq(warGameTerritoryOwnership.territoryId, warGameTerritories.id))
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, seasonId),
        eq(warGameTerritoryOwnership.territoryId, sourceTerritoryId)
      )
    );
  
  if (sourceResult.length === 0) {
    return { success: false, message: "Source territory not found" };
  }
  
  const source = sourceResult[0];
  
  if (source.ownerId !== userId) {
    return { success: false, message: "You don't own the source territory" };
  }
  
  // Get target territory ownership with territory name
  const targetResult = await db
    .select({
      ownershipId: warGameTerritoryOwnership.id,
      ownerId: warGameTerritoryOwnership.ownerId,
      territoryName: warGameTerritories.name,
    })
    .from(warGameTerritoryOwnership)
    .innerJoin(warGameTerritories, eq(warGameTerritoryOwnership.territoryId, warGameTerritories.id))
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, seasonId),
        eq(warGameTerritoryOwnership.territoryId, targetTerritoryId)
      )
    );
  
  if (targetResult.length === 0) {
    return { success: false, message: "Target territory not found" };
  }
  
  const target = targetResult[0];
  
  if (target.ownerId !== null) {
    return { success: false, message: "Target territory is already owned by someone" };
  }
  
  // Check adjacency - get the territory config (check both directions since config may be asymmetric)
  const sourceConfig = TERRITORIES.find(t => t.name === source.territoryName);
  if (!sourceConfig) {
    return { success: false, message: "Source territory config not found" };
  }
  
  const targetConfig = TERRITORIES.find(t => t.name === target.territoryName);
  if (!targetConfig) {
    return { success: false, message: "Target territory config not found" };
  }
  
  const isAdjacent = sourceConfig.adjacentTo.includes(targetConfig.name) ||
                     targetConfig.adjacentTo.includes(sourceConfig.name);
  
  if (!isAdjacent) {
    return { success: false, message: "Target territory is not adjacent to source territory" };
  }
  
  // Get player country to check orders
  const [playerCountry] = await db
    .select()
    .from(warGamePlayerCountries)
    .where(
      and(
        eq(warGamePlayerCountries.seasonId, seasonId),
        eq(warGamePlayerCountries.userId, userId)
      )
    );
  
  if (!playerCountry) {
    return { success: false, message: "Player not found in this season" };
  }
  
  // Check if player has orders to spend
  if (playerCountry.orders < 1) {
    return { success: false, message: "Insufficient orders. Track time on goals to earn more." };
  }
  
  // Check if source has enough troops (must leave at least 1 behind)
  if ((source.defenseStrength || 0) < troopsToTransfer + 1) {
    return { success: false, message: "Not enough troops in source territory. Must leave at least 1 behind." };
  }
  
  if (troopsToTransfer < 1) {
    return { success: false, message: "Must transfer at least 1 troop" };
  }
  
  // Deduct order
  await db
    .update(warGamePlayerCountries)
    .set({
      orders: sql`${warGamePlayerCountries.orders} - 1`,
      totalOrdersSpent: sql`${warGamePlayerCountries.totalOrdersSpent} + 1`,
    })
    .where(eq(warGamePlayerCountries.id, playerCountry.id));
  
  // Transfer troops - subtract from source
  await db
    .update(warGameTerritoryOwnership)
    .set({
      defenseStrength: sql`${warGameTerritoryOwnership.defenseStrength} - ${troopsToTransfer}`,
      updatedAt: new Date(),
    })
    .where(eq(warGameTerritoryOwnership.id, source.ownershipId));
  
  // Claim target territory with transferred troops
  await db
    .update(warGameTerritoryOwnership)
    .set({
      ownerId: userId,
      defenseStrength: troopsToTransfer,
      claimedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(warGameTerritoryOwnership.id, target.ownershipId));
  
  // Update player stats
  await db
    .update(warGamePlayerCountries)
    .set({
      territoriesConquered: sql`${warGamePlayerCountries.territoriesConquered} + 1`,
    })
    .where(
      and(
        eq(warGamePlayerCountries.seasonId, seasonId),
        eq(warGamePlayerCountries.userId, userId)
      )
    );
  
  return { success: true, message: `Expanded to ${targetConfig.name} with ${troopsToTransfer} troops!` };
}

// =============================================
// RESOURCE AWARDING
// =============================================

export async function awardResourcesFromTimeEntry(
  timeEntryId: string,
  userId: string,
  companyId: string,
  durationMinutes: number,
  goalLevel: "company" | "team" | "personal"
): Promise<WarGameResourceAward | null> {
  const season = await getOrCreateCurrentSeason(companyId);
  if (season.status !== "active") return null;
  
  const playerCountry = await getOrCreatePlayerCountry(season.id, userId);
  
  // Check daily caps
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  // Reset daily tracking if needed
  if (!playerCountry.lastDailyReset || new Date(playerCountry.lastDailyReset) < today) {
    await db
      .update(warGamePlayerCountries)
      .set({
        troopsEarnedToday: 0,
        ordersEarnedToday: 0,
        lastDailyReset: today,
      })
      .where(eq(warGamePlayerCountries.id, playerCountry.id));
    playerCountry.troopsEarnedToday = 0;
    playerCountry.ordersEarnedToday = 0;
  }
  
  // Calculate hours (with productive hours cap)
  const hours = Math.min(durationMinutes / 60, WAR_GAME_CONFIG.dailyCaps.maxProductiveHours);
  
  // Calculate base rewards
  const rewards = WAR_GAME_CONFIG.rewards[goalLevel];
  let troopsToAward = Math.floor(hours * rewards.troops);
  let ordersToAward = Math.floor(hours * rewards.orders);
  
  // Apply daily caps
  const remainingTroopsCap = WAR_GAME_CONFIG.dailyCaps.maxTroopsPerDay - (playerCountry.troopsEarnedToday || 0);
  const remainingOrdersCap = WAR_GAME_CONFIG.dailyCaps.maxOrdersPerDay - (playerCountry.ordersEarnedToday || 0);
  
  troopsToAward = Math.min(troopsToAward, Math.max(0, remainingTroopsCap));
  ordersToAward = Math.min(ordersToAward, Math.max(0, remainingOrdersCap));
  
  if (troopsToAward <= 0 && ordersToAward <= 0) {
    return null; // Daily caps reached
  }
  
  // Update player resources
  await db
    .update(warGamePlayerCountries)
    .set({
      troops: sql`${warGamePlayerCountries.troops} + ${troopsToAward}`,
      orders: sql`${warGamePlayerCountries.orders} + ${ordersToAward}`,
      troopsEarnedToday: sql`${warGamePlayerCountries.troopsEarnedToday} + ${troopsToAward}`,
      ordersEarnedToday: sql`${warGamePlayerCountries.ordersEarnedToday} + ${ordersToAward}`,
      totalTroopsEarned: sql`${warGamePlayerCountries.totalTroopsEarned} + ${troopsToAward}`,
    })
    .where(eq(warGamePlayerCountries.id, playerCountry.id));
  
  // Log the award
  const [award] = await db
    .insert(warGameResourceAwards)
    .values({
      seasonId: season.id,
      userId,
      sourceType: "time_tracking",
      sourceId: timeEntryId,
      goalLevel,
      troopsAwarded: troopsToAward,
      ordersAwarded: ordersToAward,
      hoursTracked: durationMinutes,
    })
    .returning();
  
  // Notify user of resource rewards (only if significant)
  if (troopsToAward >= 5 || ordersToAward >= 1) {
    try {
      const rewardParts: string[] = [];
      if (troopsToAward > 0) rewardParts.push(`+${troopsToAward} troops`);
      if (ordersToAward > 0) rewardParts.push(`+${ordersToAward} orders`);
      
      await storage.createNotification({
        userId,
        type: "war_game_resources",
        title: "War Game Resources Earned!",
        message: `You earned ${rewardParts.join(" and ")} from your ${goalLevel}-level work.`,
        relatedEntityId: award.id,
        relatedEntityType: "war_game_award",
        companyId,
      });
    } catch (e) {
      console.error("Failed to create resource notification:", e);
    }
  }
  
  return award;
}

export async function applyGoalCompletionBonus(
  goalId: string,
  userId: string,
  companyId: string,
  goalLevel: "company" | "team" | "personal"
): Promise<WarGameResourceAward | null> {
  const season = await getOrCreateCurrentSeason(companyId);
  if (season.status !== "active") return null;
  
  const playerCountry = await getOrCreatePlayerCountry(season.id, userId);
  
  const bonus = WAR_GAME_CONFIG.goalBonuses[goalLevel];
  
  // Update player resources
  await db
    .update(warGamePlayerCountries)
    .set({
      troops: sql`${warGamePlayerCountries.troops} + ${bonus.troops}`,
      orders: sql`${warGamePlayerCountries.orders} + ${bonus.orders}`,
      influence: sql`${warGamePlayerCountries.influence} + ${bonus.influence}`,
      totalTroopsEarned: sql`${warGamePlayerCountries.totalTroopsEarned} + ${bonus.troops}`,
    })
    .where(eq(warGamePlayerCountries.id, playerCountry.id));
  
  // Log the award
  const [award] = await db
    .insert(warGameResourceAwards)
    .values({
      seasonId: season.id,
      userId,
      sourceType: "goal_completion",
      sourceId: goalId,
      goalLevel,
      troopsAwarded: bonus.troops,
      ordersAwarded: bonus.orders,
      influenceAwarded: bonus.influence,
    })
    .returning();
  
  return award;
}

// =============================================
// ORDER PROCESSING
// =============================================

export async function processOrder(
  orderId: string
): Promise<{ success: boolean; message: string; battleResult?: WarGameBattleResult }> {
  const [order] = await db
    .select()
    .from(warGameOrders)
    .where(eq(warGameOrders.id, orderId));
  
  if (!order) {
    return { success: false, message: "Order not found" };
  }
  
  if (order.processed) {
    return { success: false, message: "Order already processed" };
  }
  
  const [playerCountry] = await db
    .select()
    .from(warGamePlayerCountries)
    .where(
      and(
        eq(warGamePlayerCountries.seasonId, order.seasonId),
        eq(warGamePlayerCountries.userId, order.userId)
      )
    );
  
  if (!playerCountry) {
    return { success: false, message: "Player not found in this season" };
  }
  
  // Check if player has orders to spend
  if (playerCountry.orders < 1) {
    return { success: false, message: "Insufficient orders" };
  }
  
  // Deduct order
  await db
    .update(warGamePlayerCountries)
    .set({
      orders: sql`${warGamePlayerCountries.orders} - 1`,
      totalOrdersSpent: sql`${warGamePlayerCountries.totalOrdersSpent} + 1`,
    })
    .where(eq(warGamePlayerCountries.id, playerCountry.id));
  
  switch (order.orderType) {
    case "reinforce":
      return processReinforceOrder(order, playerCountry);
    case "attack":
      return processAttackOrder(order, playerCountry);
    case "support":
      return processSupportOrder(order, playerCountry);
    case "transfer":
      return processTransferOrder(order, playerCountry);
    default:
      return { success: false, message: "Unknown order type" };
  }
}

async function processReinforceOrder(
  order: WarGameOrder,
  playerCountry: WarGamePlayerCountry
): Promise<{ success: boolean; message: string }> {
  if (!order.sourceTerritoryId) {
    await markOrderProcessed(order.id, false, "No territory specified");
    return { success: false, message: "No territory specified" };
  }
  
  const troopsToAdd = order.troopsCommitted || 0;
  
  if (troopsToAdd > playerCountry.troops) {
    await markOrderProcessed(order.id, false, "Insufficient troops");
    return { success: false, message: "Insufficient troops" };
  }
  
  // Get territory ownership
  const [ownership] = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, order.seasonId),
        eq(warGameTerritoryOwnership.territoryId, order.sourceTerritoryId)
      )
    );
  
  if (!ownership || ownership.ownerId !== order.userId) {
    await markOrderProcessed(order.id, false, "You don't control this territory");
    return { success: false, message: "You don't control this territory" };
  }
  
  // Transfer troops from pool to territory
  await db
    .update(warGamePlayerCountries)
    .set({
      troops: sql`${warGamePlayerCountries.troops} - ${troopsToAdd}`,
    })
    .where(eq(warGamePlayerCountries.id, playerCountry.id));
  
  await db
    .update(warGameTerritoryOwnership)
    .set({
      defenseStrength: sql`${warGameTerritoryOwnership.defenseStrength} + ${troopsToAdd}`,
      updatedAt: new Date(),
    })
    .where(eq(warGameTerritoryOwnership.id, ownership.id));
  
  await markOrderProcessed(order.id, true, `Reinforced with ${troopsToAdd} troops`);
  return { success: true, message: `Successfully reinforced with ${troopsToAdd} troops` };
}

async function processAttackOrder(
  order: WarGameOrder,
  playerCountry: WarGamePlayerCountry
): Promise<{ success: boolean; message: string; battleResult?: WarGameBattleResult }> {
  if (!order.sourceTerritoryId || !order.targetTerritoryId) {
    await markOrderProcessed(order.id, false, "Source and target territories required");
    return { success: false, message: "Source and target territories required" };
  }
  
  // Get source territory (must own)
  const [sourceOwnership] = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, order.seasonId),
        eq(warGameTerritoryOwnership.territoryId, order.sourceTerritoryId)
      )
    );
  
  if (!sourceOwnership || sourceOwnership.ownerId !== order.userId) {
    await markOrderProcessed(order.id, false, "You don't control the source territory");
    return { success: false, message: "You don't control the source territory" };
  }
  
  // Get target territory
  const [targetOwnership] = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, order.seasonId),
        eq(warGameTerritoryOwnership.territoryId, order.targetTerritoryId)
      )
    );
  
  if (!targetOwnership) {
    await markOrderProcessed(order.id, false, "Target territory not found");
    return { success: false, message: "Target territory not found" };
  }
  
  if (targetOwnership.ownerId === order.userId) {
    await markOrderProcessed(order.id, false, "Cannot attack your own territory");
    return { success: false, message: "Cannot attack your own territory" };
  }
  
  // Check adjacency (in both directions, since config may have asymmetric adjacency)
  const [sourceTerritory] = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.id, order.sourceTerritoryId));
  
  const [targetTerritory] = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.id, order.targetTerritoryId));
  
  const isAdjacent = sourceTerritory.adjacentTerritoryIds?.includes(order.targetTerritoryId) ||
                     targetTerritory?.adjacentTerritoryIds?.includes(order.sourceTerritoryId);
  
  if (!isAdjacent) {
    await markOrderProcessed(order.id, false, "Target territory is not adjacent");
    return { success: false, message: "Target territory is not adjacent" };
  }
  
  // Check minimum troops requirement
  const attackingTroops = Math.min(order.troopsCommitted || 0, (sourceOwnership.defenseStrength || 0) - 1);
  if (attackingTroops < 1) {
    await markOrderProcessed(order.id, false, "Not enough troops to attack (must leave at least 1 behind)");
    return { success: false, message: "Not enough troops to attack" };
  }
  
  // Resolve combat
  const battleResult = await resolveCombat(
    order,
    sourceOwnership,
    targetOwnership,
    attackingTroops,
    targetTerritory?.name || "Unknown Territory"
  );
  
  return { success: battleResult.attackerWon, message: battleResult.attackerWon ? "Victory!" : "Defeat", battleResult };
}

async function processSupportOrder(
  order: WarGameOrder,
  playerCountry: WarGamePlayerCountry
): Promise<{ success: boolean; message: string }> {
  if (!order.targetTerritoryId || !order.targetUserId) {
    await markOrderProcessed(order.id, false, "Target territory and ally required");
    return { success: false, message: "Target territory and ally required" };
  }
  
  const troopsToSend = order.troopsCommitted || 0;
  
  if (troopsToSend > playerCountry.troops) {
    await markOrderProcessed(order.id, false, "Insufficient troops");
    return { success: false, message: "Insufficient troops" };
  }
  
  // Get target territory (must be owned by ally)
  const [targetOwnership] = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, order.seasonId),
        eq(warGameTerritoryOwnership.territoryId, order.targetTerritoryId)
      )
    );
  
  if (!targetOwnership || targetOwnership.ownerId !== order.targetUserId) {
    await markOrderProcessed(order.id, false, "Target territory not owned by specified ally");
    return { success: false, message: "Target territory not owned by specified ally" };
  }
  
  // Transfer troops
  await db
    .update(warGamePlayerCountries)
    .set({
      troops: sql`${warGamePlayerCountries.troops} - ${troopsToSend}`,
    })
    .where(eq(warGamePlayerCountries.id, playerCountry.id));
  
  await db
    .update(warGameTerritoryOwnership)
    .set({
      defenseStrength: sql`${warGameTerritoryOwnership.defenseStrength} + ${troopsToSend}`,
      updatedAt: new Date(),
    })
    .where(eq(warGameTerritoryOwnership.id, targetOwnership.id));
  
  await markOrderProcessed(order.id, true, `Sent ${troopsToSend} troops to ally`);
  return { success: true, message: `Successfully sent ${troopsToSend} troops to ally` };
}

async function processTransferOrder(
  order: WarGameOrder,
  playerCountry: WarGamePlayerCountry
): Promise<{ success: boolean; message: string }> {
  if (!order.sourceTerritoryId || !order.targetTerritoryId) {
    await markOrderProcessed(order.id, false, "Source and target territories required");
    return { success: false, message: "Source and target territories required" };
  }
  
  const troopsToTransfer = order.troopsCommitted || 0;
  if (troopsToTransfer < 1) {
    await markOrderProcessed(order.id, false, "Must transfer at least 1 troop");
    return { success: false, message: "Must transfer at least 1 troop" };
  }
  
  // Get source territory (must own)
  const [sourceOwnership] = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, order.seasonId),
        eq(warGameTerritoryOwnership.territoryId, order.sourceTerritoryId)
      )
    );
  
  if (!sourceOwnership || sourceOwnership.ownerId !== order.userId) {
    await markOrderProcessed(order.id, false, "You don't control the source territory");
    return { success: false, message: "You don't control the source territory" };
  }
  
  // Get target territory (must also own)
  const [targetOwnership] = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(
      and(
        eq(warGameTerritoryOwnership.seasonId, order.seasonId),
        eq(warGameTerritoryOwnership.territoryId, order.targetTerritoryId)
      )
    );
  
  if (!targetOwnership || targetOwnership.ownerId !== order.userId) {
    await markOrderProcessed(order.id, false, "You don't control the target territory");
    return { success: false, message: "You don't control the target territory" };
  }
  
  // Check adjacency
  const [sourceTerritory] = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.id, order.sourceTerritoryId));
  
  const [targetTerritory] = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.id, order.targetTerritoryId));
  
  const isAdjacent = sourceTerritory?.adjacentTerritoryIds?.includes(order.targetTerritoryId) ||
                     targetTerritory?.adjacentTerritoryIds?.includes(order.sourceTerritoryId);
  
  if (!isAdjacent) {
    await markOrderProcessed(order.id, false, "Territories must be adjacent");
    return { success: false, message: "Territories must be adjacent" };
  }
  
  // Check source has enough troops (must leave at least 1 behind)
  const availableTroops = (sourceOwnership.defenseStrength || 0) - 1;
  if (troopsToTransfer > availableTroops) {
    await markOrderProcessed(order.id, false, "Not enough troops (must leave at least 1 behind)");
    return { success: false, message: "Not enough troops (must leave at least 1 behind)" };
  }
  
  // Move troops from source to target territory
  await db
    .update(warGameTerritoryOwnership)
    .set({
      defenseStrength: sql`${warGameTerritoryOwnership.defenseStrength} - ${troopsToTransfer}`,
      updatedAt: new Date(),
    })
    .where(eq(warGameTerritoryOwnership.id, sourceOwnership.id));
  
  await db
    .update(warGameTerritoryOwnership)
    .set({
      defenseStrength: sql`${warGameTerritoryOwnership.defenseStrength} + ${troopsToTransfer}`,
      updatedAt: new Date(),
    })
    .where(eq(warGameTerritoryOwnership.id, targetOwnership.id));
  
  await markOrderProcessed(order.id, true, `Transferred ${troopsToTransfer} troops`);
  return { success: true, message: `Successfully transferred ${troopsToTransfer} troops to ${targetTerritory?.name || 'territory'}` };
}

async function markOrderProcessed(orderId: string, success: boolean, message: string) {
  await db
    .update(warGameOrders)
    .set({
      processed: true,
      success,
      resultMessage: message,
      processedAt: new Date(),
    })
    .where(eq(warGameOrders.id, orderId));
}

// =============================================
// COMBAT RESOLUTION
// =============================================

async function resolveCombat(
  order: WarGameOrder,
  sourceOwnership: WarGameTerritoryOwnership,
  targetOwnership: WarGameTerritoryOwnership,
  attackingTroops: number,
  territoryName: string
): Promise<WarGameBattleResult> {
  const config = WAR_GAME_CONFIG.combat;
  let defenderTroops = targetOwnership.defenseStrength || 0;
  let remainingAttackers = attackingTroops;
  let remainingDefenders = defenderTroops;
  
  const allAttackerRolls: number[] = [];
  const allDefenderRolls: number[] = [];
  
  // Fight until one side is eliminated or attacker retreats
  while (remainingAttackers > 0 && remainingDefenders > 0) {
    const attackerDice = Math.min(remainingAttackers, config.maxAttackerDice);
    const defenderDice = Math.min(remainingDefenders, config.maxDefenderDice);
    
    const attackerRolls = rollDice(attackerDice);
    const defenderRolls = rollDice(defenderDice);
    
    allAttackerRolls.push(...attackerRolls);
    allDefenderRolls.push(...defenderRolls);
    
    // Compare highest rolls
    const comparisons = Math.min(attackerRolls.length, defenderRolls.length);
    for (let i = 0; i < comparisons; i++) {
      if (attackerRolls[i] > defenderRolls[i]) {
        remainingDefenders--;
      } else {
        // Defender wins ties if advantage is enabled
        remainingAttackers--;
      }
    }
  }
  
  const attackerLosses = attackingTroops - remainingAttackers;
  const defenderLosses = defenderTroops - remainingDefenders;
  const attackerWon = remainingDefenders === 0;
  
  // Update territories based on outcome
  // Remove troops from source
  await db
    .update(warGameTerritoryOwnership)
    .set({
      defenseStrength: sql`${warGameTerritoryOwnership.defenseStrength} - ${attackingTroops}`,
      updatedAt: new Date(),
    })
    .where(eq(warGameTerritoryOwnership.id, sourceOwnership.id));
  
  if (attackerWon) {
    // Attacker takes territory
    await db
      .update(warGameTerritoryOwnership)
      .set({
        ownerId: order.userId,
        defenseStrength: remainingAttackers,
        claimedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(warGameTerritoryOwnership.id, targetOwnership.id));
    
    // Update attacker stats
    await db
      .update(warGamePlayerCountries)
      .set({
        territoriesConquered: sql`${warGamePlayerCountries.territoriesConquered} + 1`,
        battlesWon: sql`${warGamePlayerCountries.battlesWon} + 1`,
      })
      .where(
        and(
          eq(warGamePlayerCountries.seasonId, order.seasonId),
          eq(warGamePlayerCountries.userId, order.userId)
        )
      );
    
    // Update defender stats (if there was a defender)
    if (targetOwnership.ownerId) {
      await db
        .update(warGamePlayerCountries)
        .set({
          battlesLost: sql`${warGamePlayerCountries.battlesLost} + 1`,
        })
        .where(
          and(
            eq(warGamePlayerCountries.seasonId, order.seasonId),
            eq(warGamePlayerCountries.userId, targetOwnership.ownerId)
          )
        );
    }
  } else {
    // Defender holds
    await db
      .update(warGameTerritoryOwnership)
      .set({
        defenseStrength: remainingDefenders,
        updatedAt: new Date(),
      })
      .where(eq(warGameTerritoryOwnership.id, targetOwnership.id));
    
    // Update attacker stats
    await db
      .update(warGamePlayerCountries)
      .set({
        battlesLost: sql`${warGamePlayerCountries.battlesLost} + 1`,
      })
      .where(
        and(
          eq(warGamePlayerCountries.seasonId, order.seasonId),
          eq(warGamePlayerCountries.userId, order.userId)
        )
      );
    
    // Update defender stats
    if (targetOwnership.ownerId) {
      await db
        .update(warGamePlayerCountries)
        .set({
          battlesWon: sql`${warGamePlayerCountries.battlesWon} + 1`,
        })
        .where(
          and(
            eq(warGamePlayerCountries.seasonId, order.seasonId),
            eq(warGamePlayerCountries.userId, targetOwnership.ownerId)
          )
        );
    }
  }
  
  // Create battle result record
  const [battleResult] = await db
    .insert(warGameBattleResults)
    .values({
      seasonId: order.seasonId,
      orderId: order.id,
      attackerId: order.userId,
      defenderId: targetOwnership.ownerId,
      territoryId: order.targetTerritoryId!,
      attackerTroops: attackingTroops,
      defenderTroops: defenderTroops,
      attackerLosses,
      defenderLosses,
      attackerWon,
      attackerRolls: allAttackerRolls,
      defenderRolls: allDefenderRolls,
    })
    .returning();
  
  await markOrderProcessed(
    order.id,
    attackerWon,
    attackerWon
      ? `Victory! Conquered territory with ${remainingAttackers} troops remaining`
      : `Defeat. Lost ${attackerLosses} troops, defender lost ${defenderLosses}`
  );
  
  // Look up the season once for companyId on notifications
  const [battleSeason] = await db
    .select({ companyId: warGameAnnualSeasons.companyId })
    .from(warGameAnnualSeasons)
    .where(eq(warGameAnnualSeasons.id, order.seasonId));
  const battleCompanyId = battleSeason?.companyId ?? null;

  // Notify attacker of battle result
  try {
    await storage.createNotification({
      userId: order.userId,
      type: "war_game_battle",
      title: attackerWon ? "Victory in War Game!" : "Defeat in War Game",
      message: attackerWon 
        ? `You conquered ${territoryName}! Lost ${attackerLosses} troops, ${remainingAttackers} remain.`
        : `Your attack on ${territoryName} failed. Lost ${attackerLosses} troops.`,
      relatedEntityId: battleResult.id,
      relatedEntityType: "war_game_battle",
      companyId: battleCompanyId,
    });
  } catch (e) {
    console.error("Failed to create attacker battle notification:", e);
  }
  
  // Notify defender of being attacked (if there was a defender)
  if (targetOwnership.ownerId) {
    try {
      await storage.createNotification({
        userId: targetOwnership.ownerId,
        type: attackerWon ? "war_game_territory_lost" : "war_game_defended",
        title: attackerWon ? "Territory Lost!" : "Defended Successfully!",
        message: attackerWon
          ? `Your territory ${territoryName} was conquered! You lost ${defenderLosses} troops.`
          : `You defended ${territoryName}! Lost ${defenderLosses} troops, enemy lost ${attackerLosses}.`,
        relatedEntityId: battleResult.id,
        relatedEntityType: "war_game_battle",
        companyId: battleCompanyId,
      });
    } catch (e) {
      console.error("Failed to create defender battle notification:", e);
    }
  }
  
  return battleResult;
}

// =============================================
// SEASON FINALIZATION
// =============================================

export async function finalizeQuarterSeason(seasonId: string): Promise<{
  scores: Record<string, number>;
  winners: { userId: string; score: number }[];
}> {
  const [season] = await db
    .select()
    .from(warGameSeasons)
    .where(eq(warGameSeasons.id, seasonId));
  
  if (!season || season.status === "completed") {
    return { scores: {}, winners: [] };
  }
  
  // Calculate final scores for each player
  const playerCountries = await db
    .select()
    .from(warGamePlayerCountries)
    .where(eq(warGamePlayerCountries.seasonId, seasonId));
  
  const territoryOwnerships = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(eq(warGameTerritoryOwnership.seasonId, seasonId));
  
  const territories = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.companyId, season.companyId));
  
  const territoryValueMap = new Map(territories.map(t => [t.id, t.baseValue || 1]));
  
  const scores: Record<string, number> = {};
  
  for (const pc of playerCountries) {
    // Base score from stats
    let score = 0;
    score += pc.totalTroopsEarned || 0; // Points for earning resources
    score += (pc.territoriesConquered || 0) * 50; // Points per territory conquered
    score += (pc.battlesWon || 0) * 20; // Points per battle won
    score += pc.influence || 0; // Influence points
    
    // Bonus for territories currently owned
    const ownedTerritories = territoryOwnerships.filter(to => to.ownerId === pc.userId);
    for (const to of ownedTerritories) {
      score += (territoryValueMap.get(to.territoryId) || 1) * 100;
    }
    
    scores[pc.userId] = score;
  }
  
  // Mark season as completed
  await db
    .update(warGameSeasons)
    .set({
      status: "completed",
      finalScores: scores,
      completedAt: new Date(),
    })
    .where(eq(warGameSeasons.id, seasonId));
  
  // Sort by score to get winners
  const sortedScores = Object.entries(scores)
    .map(([userId, score]) => ({ userId, score }))
    .sort((a, b) => b.score - a.score);
  
  // Update annual season aggregated scores
  const [annual] = await db
    .select()
    .from(warGameAnnualSeasons)
    .where(
      and(
        eq(warGameAnnualSeasons.companyId, season.companyId),
        eq(warGameAnnualSeasons.year, season.year)
      )
    );
  
  if (annual) {
    const aggregated = (annual.aggregatedScores as Record<string, any>) || {};
    for (const [userId, score] of Object.entries(scores)) {
      if (!aggregated[userId]) {
        aggregated[userId] = { q1: 0, q2: 0, q3: 0, q4: 0, total: 0 };
      }
      aggregated[userId][`q${season.quarter}`] = score;
      aggregated[userId].total = 
        (aggregated[userId].q1 || 0) +
        (aggregated[userId].q2 || 0) +
        (aggregated[userId].q3 || 0) +
        (aggregated[userId].q4 || 0);
    }
    
    await db
      .update(warGameAnnualSeasons)
      .set({ aggregatedScores: aggregated })
      .where(eq(warGameAnnualSeasons.id, annual.id));
  }
  
  // Award badges to top players
  await awardSeasonBadges(season, sortedScores.slice(0, 3));
  
  return { scores, winners: sortedScores.slice(0, 3) };
}

export async function finalizeAnnualSeason(
  companyId: string,
  year: number
): Promise<{
  champion: { userId: string; score: number } | null;
  rankings: { userId: string; score: number }[];
}> {
  const [annual] = await db
    .select()
    .from(warGameAnnualSeasons)
    .where(
      and(
        eq(warGameAnnualSeasons.companyId, companyId),
        eq(warGameAnnualSeasons.year, year)
      )
    );
  
  if (!annual || annual.status === "completed") {
    return { champion: null, rankings: [] };
  }
  
  const aggregated = (annual.aggregatedScores as Record<string, { total: number }>) || {};
  
  const rankings = Object.entries(aggregated)
    .map(([userId, data]) => ({ userId, score: data.total || 0 }))
    .sort((a, b) => b.score - a.score);
  
  const champion = rankings[0] || null;
  
  // Mark annual season as completed
  await db
    .update(warGameAnnualSeasons)
    .set({
      status: "completed",
      championUserId: champion?.userId || null,
      completedAt: new Date(),
    })
    .where(eq(warGameAnnualSeasons.id, annual.id));
  
  // Award annual badges
  if (champion) {
    await awardAnnualBadges(companyId, year, rankings.slice(0, 3));
  }
  
  return { champion, rankings };
}

// =============================================
// BADGE AWARDING
// =============================================

async function awardSeasonBadges(
  season: WarGameSeason,
  topPlayers: { userId: string; score: number }[]
) {
  const quarterNames = ["Q1", "Q2", "Q3", "Q4"];
  const quarterName = quarterNames[season.quarter - 1];
  
  for (let i = 0; i < topPlayers.length; i++) {
    const player = topPlayers[i];
    const rank = i + 1;
    
    let badgeName = "";
    let badgeDescription = "";
    let badgeColor = "#FFD700";
    
    switch (rank) {
      case 1:
        badgeName = `${quarterName} ${season.year} Conqueror`;
        badgeDescription = `Achieved the highest score in ${quarterName} ${season.year} World at Work`;
        badgeColor = "#FFD700"; // Gold
        break;
      case 2:
        badgeName = `${quarterName} ${season.year} Commander`;
        badgeDescription = `Achieved second place in ${quarterName} ${season.year} World at Work`;
        badgeColor = "#C0C0C0"; // Silver
        break;
      case 3:
        badgeName = `${quarterName} ${season.year} Warlord`;
        badgeDescription = `Achieved third place in ${quarterName} ${season.year} World at Work`;
        badgeColor = "#CD7F32"; // Bronze
        break;
    }
    
    // Use the storage interface to create badge
    try {
      await storage.createBadge({
        name: badgeName,
        description: badgeDescription,
        color: badgeColor,
        icon: "trophy",
        companyId: season.companyId,
        category: "custom",
        quarter: season.quarter,
        year: season.year,
      });
      
      // Note: Badge assignment would happen through the existing badge system
      console.log(`🎖️ Created badge "${badgeName}" for user ${player.userId}`);
    } catch (error) {
      console.error(`Failed to create badge for season winner:`, error);
    }
  }
}

async function awardAnnualBadges(
  companyId: string,
  year: number,
  topPlayers: { userId: string; score: number }[]
) {
  for (let i = 0; i < topPlayers.length; i++) {
    const player = topPlayers[i];
    const rank = i + 1;
    
    let badgeName = "";
    let badgeDescription = "";
    let badgeColor = "#FFD700";
    
    switch (rank) {
      case 1:
        badgeName = `${year} Annual Champion`;
        badgeDescription = `Dominated the ${year} World at Work annual competition`;
        badgeColor = "#FFD700";
        break;
      case 2:
        badgeName = `${year} Annual Runner-Up`;
        badgeDescription = `Second place in the ${year} World at Work annual competition`;
        badgeColor = "#C0C0C0";
        break;
      case 3:
        badgeName = `${year} Annual Bronze`;
        badgeDescription = `Third place in the ${year} World at Work annual competition`;
        badgeColor = "#CD7F32";
        break;
    }
    
    try {
      await storage.createBadge({
        name: badgeName,
        description: badgeDescription,
        color: badgeColor,
        icon: "crown",
        companyId,
        category: "custom",
        year,
      });
      
      console.log(`👑 Created annual badge "${badgeName}" for user ${player.userId}`);
    } catch (error) {
      console.error(`Failed to create annual badge:`, error);
    }
  }
}

// =============================================
// QUERY HELPERS
// =============================================

export async function getSeasonLeaderboard(seasonId: string): Promise<{
  userId: string;
  userName: string;
  countryName: string | null;
  troops: number;
  orders: number;
  influence: number;
  territoriesOwned: number;
  battlesWon: number;
  score: number;
}[]> {
  const playerCountries = await db
    .select()
    .from(warGamePlayerCountries)
    .where(eq(warGamePlayerCountries.seasonId, seasonId));
  
  const territoryOwnerships = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(eq(warGameTerritoryOwnership.seasonId, seasonId));
  
  const results = [];
  
  for (const pc of playerCountries) {
    const user = await storage.getUser(pc.userId);
    const territoriesOwned = territoryOwnerships.filter(to => to.ownerId === pc.userId).length;
    
    // Calculate approximate score
    const score = 
      (pc.totalTroopsEarned || 0) +
      (territoriesOwned * 100) +
      ((pc.battlesWon || 0) * 20) +
      (pc.influence || 0);
    
    results.push({
      userId: pc.userId,
      userName: user?.name || "Unknown",
      countryName: pc.countryName,
      troops: pc.troops,
      orders: pc.orders,
      influence: pc.influence,
      territoriesOwned,
      battlesWon: pc.battlesWon || 0,
      score,
    });
  }
  
  return results.sort((a, b) => b.score - a.score);
}

export async function getMapState(seasonId: string): Promise<{
  territories: (WarGameTerritory & {
    ownerId: string | null;
    ownerName: string | null;
    ownerCountryName: string | null;
    defenseStrength: number;
  })[];
}> {
  const [season] = await db
    .select()
    .from(warGameSeasons)
    .where(eq(warGameSeasons.id, seasonId));
  
  if (!season) {
    return { territories: [] };
  }
  
  const territories = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.companyId, season.companyId));
  
  let ownerships = await db
    .select()
    .from(warGameTerritoryOwnership)
    .where(eq(warGameTerritoryOwnership.seasonId, seasonId));
  
  // Ensure all territories have ownership records
  if (ownerships.length < territories.length) {
    const existingTerritoryIds = new Set(ownerships.map(o => o.territoryId));
    const missingTerritories = territories.filter(t => !existingTerritoryIds.has(t.id));
    
    if (missingTerritories.length > 0) {
      console.log(`📝 Creating ${missingTerritories.length} missing ownership records...`);
      for (const territory of missingTerritories) {
        await db
          .insert(warGameTerritoryOwnership)
          .values({
            seasonId,
            territoryId: territory.id,
            ownerId: null,
            defenseStrength: 0,
          });
      }
      
      // Re-fetch ownerships
      ownerships = await db
        .select()
        .from(warGameTerritoryOwnership)
        .where(eq(warGameTerritoryOwnership.seasonId, seasonId));
    }
  }
  
  const ownershipMap = new Map(ownerships.map(o => [o.territoryId, o]));
  
  // Get all player countries for this season to look up country names
  const playerCountries = await db
    .select()
    .from(warGamePlayerCountries)
    .where(eq(warGamePlayerCountries.seasonId, seasonId));
  const playerCountryMap = new Map(playerCountries.map(pc => [pc.userId, pc.countryName]));
  
  const result = [];
  for (const t of territories) {
    const ownership = ownershipMap.get(t.id);
    let ownerName = null;
    let ownerCountryName = null;
    
    if (ownership?.ownerId) {
      const owner = await storage.getUser(ownership.ownerId);
      ownerName = owner?.name || null;
      ownerCountryName = playerCountryMap.get(ownership.ownerId) || null;
    }
    
    result.push({
      ...t,
      ownerId: ownership?.ownerId || null,
      ownerName,
      ownerCountryName,
      defenseStrength: ownership?.defenseStrength || 0,
    });
  }
  
  return { territories: result };
}

export async function getBattleHistory(
  seasonId: string,
  limit: number = 20
): Promise<(WarGameBattleResult & { attackerName: string; defenderName: string | null; territoryName: string })[]> {
  const battles = await db
    .select()
    .from(warGameBattleResults)
    .where(eq(warGameBattleResults.seasonId, seasonId))
    .orderBy(desc(warGameBattleResults.createdAt))
    .limit(limit);
  
  const result = [];
  for (const battle of battles) {
    const attacker = await storage.getUser(battle.attackerId);
    const defender = battle.defenderId ? await storage.getUser(battle.defenderId) : null;
    const [territory] = await db
      .select()
      .from(warGameTerritories)
      .where(eq(warGameTerritories.id, battle.territoryId));
    
    result.push({
      ...battle,
      attackerName: attacker?.name || "Unknown",
      defenderName: defender?.name || null,
      territoryName: territory?.name || "Unknown Territory",
    });
  }
  
  return result;
}
