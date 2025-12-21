import cron from "node-cron";
import * as warGameEngine from "./war-game-engine";
import { db } from "./db";
import { warGameSeasons, warGameAnnualSeasons } from "@shared/schema";
import { eq, and, sql } from "drizzle-orm";

export function initializeWarGameScheduler() {
  console.log("🎮 War Game scheduler initialized");
  
  cron.schedule("0 0 * * *", async () => {
    console.log("🏁 Running War Game season check...");
    await checkAndProcessSeasons();
  });
  
  console.log("🚀 War Game scheduler started - runs daily at midnight UTC to check for season transitions");
}

async function checkAndProcessSeasons() {
  try {
    const now = new Date();
    const currentQuarter = Math.ceil((now.getMonth() + 1) / 3);
    const currentYear = now.getFullYear();
    
    const activeSeasons = await db
      .select()
      .from(warGameSeasons)
      .where(eq(warGameSeasons.status, "active"));
    
    for (const season of activeSeasons) {
      const endDate = new Date(season.endDate);
      
      if (now >= endDate) {
        console.log(`🏆 Finalizing season ${season.id} (Q${season.quarter} ${season.year})`);
        
        try {
          await warGameEngine.finalizeQuarterSeason(season.id);
          console.log(`✅ Season ${season.id} finalized successfully`);
          
          if (season.quarter === 4) {
            const annualSeason = await db
              .select()
              .from(warGameAnnualSeasons)
              .where(
                and(
                  eq(warGameAnnualSeasons.companyId, season.companyId),
                  eq(warGameAnnualSeasons.year, season.year),
                  eq(warGameAnnualSeasons.status, "active")
                )
              );
            
            if (annualSeason.length > 0) {
              console.log(`🎖️ Finalizing annual season for ${season.year}`);
              await warGameEngine.finalizeAnnualSeason(annualSeason[0].id);
              console.log(`✅ Annual season ${season.year} finalized successfully`);
            }
          }
        } catch (error) {
          console.error(`Failed to finalize season ${season.id}:`, error);
        }
      }
    }
    
    const companies = await db.execute(sql`SELECT DISTINCT company_id FROM war_game_seasons`);
    for (const row of companies.rows as { company_id: string }[]) {
      const companyId = row.company_id;
      
      const existingSeason = await db
        .select()
        .from(warGameSeasons)
        .where(
          and(
            eq(warGameSeasons.companyId, companyId),
            eq(warGameSeasons.quarter, currentQuarter),
            eq(warGameSeasons.year, currentYear)
          )
        );
      
      if (existingSeason.length === 0) {
        console.log(`📅 No season found for Q${currentQuarter} ${currentYear}, company ${companyId}. Will be created on first player action.`);
      }
    }
    
    console.log("✅ War Game season check complete");
  } catch (error) {
    console.error("War Game season check failed:", error);
  }
}

export async function runCatchUpSeasonCheck() {
  console.log("🔄 Running catch-up War Game season check...");
  await checkAndProcessSeasons();
  console.log("✅ Catch-up War Game season check completed");
}
