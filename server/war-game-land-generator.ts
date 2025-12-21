import { db } from "./db";
import { warGameTerritories, warGameTerritoryOwnership, type WarGameTerritory } from "@shared/schema";
import { eq, inArray } from "drizzle-orm";

interface Point {
  x: number;
  y: number;
}

interface VoronoiCell {
  center: Point;
  vertices: Point[];
  neighbors: number[];
}

const TERRITORY_NAMES = [
  "Northland", "Eastmark", "Southshore", "Westfall", "Midlands",
  "Highpeak", "Lowvale", "Ironcoast", "Goldfield", "Silvermere",
  "Stormwatch", "Sunridge", "Moonhaven", "Starfall", "Shadowfen",
  "Thornwood", "Brightwater", "Darkhollow", "Frostheim", "Flamekeep",
  "Crystalvale", "Emeraldwood", "Sapphire Bay", "Ruby Hills", "Amber Plains",
  "Obsidian Peak", "Jade Marsh", "Opal Coast", "Ivory Tower", "Onyx Depths",
  "Copper Canyon", "Bronze Basin", "Steel Ridge", "Platinum Point", "Titanfall",
  "Misthollow", "Ravenspire", "Wolfhaven", "Hawksnest", "Liongate",
  "Dragonmaw", "Serpentine", "Phoenixrise", "Griffonkeep", "Unicorndale",
  "Thorngate", "Willowmere", "Oakenshield", "Maplewood", "Pinecrest",
  "Riverdale", "Lakeshire", "Baywatch", "Harbortown", "Portside",
  "Mountainhome", "Hillcrest", "Valleyforge", "Plainsville", "Desertrim",
  "Jungleheart", "Forestdeep", "Meadowbrook", "Swampland", "Tundrafall",
  "Volcanica", "Islandia", "Peninsula", "Archipelago", "Mainland",
  "Outlands", "Borderlands", "Heartland", "Frontier", "Wilderness",
  "Sanctuary", "Haven", "Refuge", "Bastion", "Citadel",
  "Fortress", "Stronghold", "Outpost", "Garrison", "Watchtower",
  "Trading Post", "Market Town", "Mining Camp", "Fishing Village", "Farming Dale",
  "Noble Estate", "Royal Domain", "Imperial Reach", "Kingdom's Edge", "Emperor's Gate",
  "Ancient Ruins", "Lost City", "Hidden Valley", "Secret Cove", "Mystic Grove",
  "Enchanted Forest", "Cursed Lands", "Blessed Shores", "Sacred Mountain", "Holy Ground",
  "Pirate Bay", "Smuggler's Cove", "Merchant's Rest", "Traveler's Inn", "Wanderer's Way",
  "Battle Plains", "War Fields", "Victory Point", "Glory Ridge", "Honor's Edge",
];

function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

function generateBlueNoisePoints(count: number, width: number, height: number, seed: number): Point[] {
  const random = seededRandom(seed);
  const points: Point[] = [];
  const padding = 50;
  const minDistance = Math.sqrt((width * height) / count) * 0.7;
  
  let attempts = 0;
  const maxAttempts = count * 100;
  
  while (points.length < count && attempts < maxAttempts) {
    const x = padding + random() * (width - 2 * padding);
    const y = padding + random() * (height - 2 * padding);
    
    let valid = true;
    for (const p of points) {
      const dx = x - p.x;
      const dy = y - p.y;
      if (Math.sqrt(dx * dx + dy * dy) < minDistance) {
        valid = false;
        break;
      }
    }
    
    if (valid) {
      points.push({ x, y });
    }
    attempts++;
  }
  
  while (points.length < count) {
    points.push({
      x: padding + random() * (width - 2 * padding),
      y: padding + random() * (height - 2 * padding),
    });
  }
  
  return points;
}

function computeVoronoiCells(
  centers: Point[],
  width: number,
  height: number,
  seed: number
): VoronoiCell[] {
  const cells: VoronoiCell[] = centers.map(center => ({
    center,
    vertices: [],
    neighbors: [],
  }));
  
  const gridResolution = 2;
  const cellGrid: number[][] = [];
  
  for (let y = 0; y < height; y += gridResolution) {
    const row: number[] = [];
    for (let x = 0; x < width; x += gridResolution) {
      let minDist = Infinity;
      let closest = 0;
      for (let i = 0; i < centers.length; i++) {
        const dx = x - centers[i].x;
        const dy = y - centers[i].y;
        const dist = dx * dx + dy * dy;
        if (dist < minDist) {
          minDist = dist;
          closest = i;
        }
      }
      row.push(closest);
    }
    cellGrid.push(row);
  }
  
  const neighborSets = centers.map(() => new Set<number>());
  
  // Check all 8 directions (including diagonals) for neighbor detection
  for (let gy = 0; gy < cellGrid.length; gy++) {
    for (let gx = 0; gx < cellGrid[gy].length; gx++) {
      const current = cellGrid[gy][gx];
      
      // Check left neighbor
      if (gx > 0 && cellGrid[gy][gx - 1] !== current) {
        neighborSets[current].add(cellGrid[gy][gx - 1]);
        neighborSets[cellGrid[gy][gx - 1]].add(current);
      }
      // Check top neighbor
      if (gy > 0 && cellGrid[gy - 1][gx] !== current) {
        neighborSets[current].add(cellGrid[gy - 1][gx]);
        neighborSets[cellGrid[gy - 1][gx]].add(current);
      }
      // Check diagonal top-left neighbor (captures corner-touching cells)
      if (gy > 0 && gx > 0 && cellGrid[gy - 1][gx - 1] !== current) {
        neighborSets[current].add(cellGrid[gy - 1][gx - 1]);
        neighborSets[cellGrid[gy - 1][gx - 1]].add(current);
      }
      // Check diagonal top-right neighbor
      if (gy > 0 && gx < cellGrid[gy].length - 1 && cellGrid[gy - 1][gx + 1] !== current) {
        neighborSets[current].add(cellGrid[gy - 1][gx + 1]);
        neighborSets[cellGrid[gy - 1][gx + 1]].add(current);
      }
    }
  }
  
  cells.forEach((cell, i) => {
    cell.neighbors = Array.from(neighborSets[i]);
  });
  
  const random = seededRandom(seed + 1000);
  
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const neighbors = cell.neighbors;
    const numVertices = 6 + Math.floor(random() * 4);
    const baseRadius = 35 + random() * 15;
    
    const vertices: Point[] = [];
    for (let v = 0; v < numVertices; v++) {
      const angle = (2 * Math.PI * v) / numVertices + random() * 0.3;
      const radiusVariation = 0.7 + random() * 0.6;
      const r = baseRadius * radiusVariation;
      vertices.push({
        x: cell.center.x + r * Math.cos(angle),
        y: cell.center.y + r * Math.sin(angle),
      });
    }
    cell.vertices = vertices;
  }
  
  return cells;
}

function verticesToSvgPath(vertices: Point[]): string {
  if (vertices.length < 3) return "";
  const path = vertices.map((v, i) => 
    `${i === 0 ? 'M' : 'L'}${Math.round(v.x)},${Math.round(v.y)}`
  ).join(' ');
  return path + ' Z';
}

function generateTerritoryName(index: number, seed: number): string {
  const random = seededRandom(seed + index * 7);
  if (index < TERRITORY_NAMES.length) {
    return TERRITORY_NAMES[index];
  }
  const prefixes = ["New", "Old", "Greater", "Lesser", "Upper", "Lower", "East", "West", "North", "South"];
  const suffixes = ["lands", "vale", "shire", "mark", "gate", "haven", "hold", "peak", "bay", "point"];
  const prefix = prefixes[Math.floor(random() * prefixes.length)];
  const baseName = TERRITORY_NAMES[Math.floor(random() * TERRITORY_NAMES.length)];
  return `${prefix} ${baseName}`;
}

export async function generateTerritoriesForCompany(
  companyId: string,
  targetCount: number,
  mapWidth: number = 1000,
  mapHeight: number = 625
): Promise<WarGameTerritory[]> {
  const count = Math.max(10, targetCount);
  const seed = companyId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  
  console.log(`🗺️ Generating ${count} territories for company ${companyId}`);
  
  const centers = generateBlueNoisePoints(count, mapWidth, mapHeight, seed);
  const cells = computeVoronoiCells(centers, mapWidth, mapHeight, seed);
  
  const territories: WarGameTerritory[] = [];
  
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const name = generateTerritoryName(i, seed);
    const polygonPath = verticesToSvgPath(cell.vertices);
    const baseValue = 1 + Math.floor(i % 5 === 0 ? 2 : (i % 3 === 0 ? 1 : 0));
    
    const [territory] = await db
      .insert(warGameTerritories)
      .values({
        companyId,
        name,
        polygonPath,
        polygonVertices: cell.vertices,
        centerX: Math.round(cell.center.x),
        centerY: Math.round(cell.center.y),
        mapX: Math.round(cell.center.x / 10),
        mapY: Math.round(cell.center.y / 6.25),
        baseValue,
        isRevealed: true,
        generationOrder: i,
        adjacentTerritoryIds: [],
      })
      .returning();
    
    territories.push(territory);
  }
  
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const adjacentIds = cell.neighbors.map(n => territories[n]?.id).filter(Boolean);
    
    await db
      .update(warGameTerritories)
      .set({ adjacentTerritoryIds: adjacentIds })
      .where(eq(warGameTerritories.id, territories[i].id));
    
    territories[i].adjacentTerritoryIds = adjacentIds;
  }
  
  console.log(`✅ Generated ${territories.length} territories with shared borders`);
  return territories;
}

export async function expandTerritories(
  companyId: string,
  additionalCount: number,
  existingTerritories: WarGameTerritory[],
  mapWidth: number = 1000,
  mapHeight: number = 625
): Promise<WarGameTerritory[]> {
  if (additionalCount <= 0) return existingTerritories;
  
  const seed = companyId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const random = seededRandom(seed + existingTerritories.length * 100);
  
  const existingCenters = existingTerritories
    .filter(t => t.centerX && t.centerY)
    .map(t => ({ x: t.centerX!, y: t.centerY! }));
  
  const edgePoints = findEdgeExpansionPoints(existingCenters, mapWidth, mapHeight, additionalCount, random);
  
  const newTerritories: WarGameTerritory[] = [];
  const startOrder = existingTerritories.length;
  
  for (let i = 0; i < edgePoints.length; i++) {
    const point = edgePoints[i];
    const name = generateTerritoryName(startOrder + i, seed + 5000);
    
    const numVertices = 6 + Math.floor(random() * 4);
    const baseRadius = 35 + random() * 15;
    const vertices: Point[] = [];
    
    for (let v = 0; v < numVertices; v++) {
      const angle = (2 * Math.PI * v) / numVertices + random() * 0.3;
      const radiusVariation = 0.7 + random() * 0.6;
      const r = baseRadius * radiusVariation;
      vertices.push({
        x: point.x + r * Math.cos(angle),
        y: point.y + r * Math.sin(angle),
      });
    }
    
    const polygonPath = verticesToSvgPath(vertices);
    
    const [territory] = await db
      .insert(warGameTerritories)
      .values({
        companyId,
        name,
        polygonPath,
        polygonVertices: vertices,
        centerX: Math.round(point.x),
        centerY: Math.round(point.y),
        mapX: Math.round(point.x / 10),
        mapY: Math.round(point.y / 6.25),
        baseValue: 1,
        isRevealed: true,
        generationOrder: startOrder + i,
        adjacentTerritoryIds: [],
      })
      .returning();
    
    newTerritories.push(territory);
  }
  
  const allTerritories = [...existingTerritories, ...newTerritories];
  
  for (const newTerritory of newTerritories) {
    const neighbors: string[] = [];
    const center = { x: newTerritory.centerX!, y: newTerritory.centerY! };
    
    for (const other of allTerritories) {
      if (other.id === newTerritory.id) continue;
      const otherCenter = { x: other.centerX!, y: other.centerY! };
      const dx = center.x - otherCenter.x;
      const dy = center.y - otherCenter.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      
      if (dist < 100) {
        neighbors.push(other.id);
        
        if (!other.adjacentTerritoryIds?.includes(newTerritory.id)) {
          const updatedNeighbors = [...(other.adjacentTerritoryIds || []), newTerritory.id];
          await db
            .update(warGameTerritories)
            .set({ adjacentTerritoryIds: updatedNeighbors })
            .where(eq(warGameTerritories.id, other.id));
          other.adjacentTerritoryIds = updatedNeighbors;
        }
      }
    }
    
    await db
      .update(warGameTerritories)
      .set({ adjacentTerritoryIds: neighbors })
      .where(eq(warGameTerritories.id, newTerritory.id));
    newTerritory.adjacentTerritoryIds = neighbors;
  }
  
  console.log(`🌍 Expanded map with ${newTerritories.length} new territories`);
  return allTerritories;
}

function findEdgeExpansionPoints(
  existingCenters: Point[],
  width: number,
  height: number,
  count: number,
  random: () => number
): Point[] {
  const points: Point[] = [];
  const padding = 60;
  const minDistance = 70;
  
  let avgX = 0, avgY = 0;
  for (const c of existingCenters) {
    avgX += c.x;
    avgY += c.y;
  }
  avgX /= existingCenters.length || 1;
  avgY /= existingCenters.length || 1;
  
  let attempts = 0;
  const maxAttempts = count * 200;
  
  while (points.length < count && attempts < maxAttempts) {
    const angle = random() * 2 * Math.PI;
    const distance = 100 + random() * 200;
    
    let baseX = avgX + distance * Math.cos(angle);
    let baseY = avgY + distance * Math.sin(angle);
    
    baseX = Math.max(padding, Math.min(width - padding, baseX));
    baseY = Math.max(padding, Math.min(height - padding, baseY));
    
    let valid = true;
    
    for (const p of existingCenters) {
      const dx = baseX - p.x;
      const dy = baseY - p.y;
      if (Math.sqrt(dx * dx + dy * dy) < minDistance) {
        valid = false;
        break;
      }
    }
    
    if (valid) {
      for (const p of points) {
        const dx = baseX - p.x;
        const dy = baseY - p.y;
        if (Math.sqrt(dx * dx + dy * dy) < minDistance) {
          valid = false;
          break;
        }
      }
    }
    
    if (valid) {
      points.push({ x: baseX, y: baseY });
    }
    attempts++;
  }
  
  return points;
}

export async function getOrGenerateTerritories(
  companyId: string,
  userCount: number
): Promise<WarGameTerritory[]> {
  const existing = await db
    .select()
    .from(warGameTerritories)
    .where(eq(warGameTerritories.companyId, companyId));
  
  const targetCount = Math.max(10, userCount);
  
  if (existing.length === 0) {
    return generateTerritoriesForCompany(companyId, targetCount);
  }
  
  const hasPolygons = existing.some(t => t.polygonPath);
  if (!hasPolygons) {
    console.log(`🔄 Migrating territories to polygon format...`);
    const territoryIds = existing.map(t => t.id);
    
    // Delete ownership records first due to foreign key constraints
    if (territoryIds.length > 0) {
      await db.delete(warGameTerritoryOwnership).where(
        inArray(warGameTerritoryOwnership.territoryId, territoryIds)
      );
    }
    
    await db.delete(warGameTerritories).where(inArray(warGameTerritories.id, territoryIds));
    return generateTerritoriesForCompany(companyId, targetCount);
  }
  
  if (existing.length < targetCount) {
    const additionalNeeded = targetCount - existing.length;
    return expandTerritories(companyId, additionalNeeded, existing);
  }
  
  return existing;
}
