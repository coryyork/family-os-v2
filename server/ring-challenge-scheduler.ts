import cron from "node-cron";
import { storage } from "./storage";
import { db } from "./db";
import { eq, and, sql, lte } from "drizzle-orm";
import { activityRingChallenges, activityRingChallengeDays, companies } from "@shared/schema";
import { evaluateChallengeDay, evaluateAndCompleteChallenge } from "./ring-challenge-evaluator";
import { format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

const DEFAULT_TIMEZONE = "America/New_York";

class RingChallengeScheduler {
  private job: cron.ScheduledTask | null = null;

  async evaluateAllActiveChallenges(): Promise<void> {
    console.log("🏁 Running Activity Ring Challenge evaluation...");
    
    try {
      // Get all active challenges with their organization's timezone
      const activeChallenges = await db
        .select({
          challenge: activityRingChallenges,
          companyTimezone: companies.timezone
        })
        .from(activityRingChallenges)
        .innerJoin(companies, eq(activityRingChallenges.companyId, companies.id))
        .where(sql`${activityRingChallenges.status}::text = 'active'`);

      const nowUtc = new Date();
      
      for (const { challenge, companyTimezone } of activeChallenges) {
        try {
          const timezone = companyTimezone || DEFAULT_TIMEZONE;
          
          // Get today's date in the challenge's timezone (just the date, not time)
          const todayInTimezone = formatInTimeZone(nowUtc, timezone, 'yyyy-MM-dd');
          
          // Get challenge days that need evaluation
          const days = await storage.getChallengeDays(challenge.id);
          
          for (const day of days) {
            if (!day.challengeDate || day.isEvaluated) continue;
            
            const challengeDate = new Date(day.challengeDate);
            // Get the challenge date in the same timezone for comparison
            const challengeDateInTimezone = formatInTimeZone(challengeDate, timezone, 'yyyy-MM-dd');
            
            // Only evaluate days that are COMPLETED in this timezone
            // A day is complete when "today" in the timezone is AFTER the challenge date
            // i.e., it's past midnight for that day in the challenge's timezone
            if (challengeDateInTimezone < todayInTimezone) {
              console.log(`📊 Evaluating challenge ${challenge.id} day ${day.dayNumber} for ${challengeDateInTimezone} (timezone: ${timezone})`);
              await evaluateChallengeDay(challenge.id, day.dayNumber);
            }
          }
          
          // Check if challenge should be completed
          const updatedDays = await storage.getChallengeDays(challenge.id);
          const allDaysEvaluated = updatedDays.every(d => d.isEvaluated);
          
          if (allDaysEvaluated && updatedDays.length === 5) {
            console.log(`🏆 Challenge ${challenge.id} complete, awarding trophies...`);
            await evaluateAndCompleteChallenge(challenge.id);
          }
        } catch (error) {
          console.error(`Error evaluating challenge ${challenge.id}:`, error);
        }
      }
      
      console.log("✅ Activity Ring Challenge evaluation complete");
    } catch (error) {
      console.error("Error running challenge evaluation:", error);
    }
  }

  start(): void {
    // Run every hour at :05 to catch midnight in different timezones
    // This ensures challenges are evaluated shortly after midnight in each org's timezone
    this.job = cron.schedule("5 * * * *", async () => {
      await this.evaluateAllActiveChallenges();
    });

    console.log("🔄 Ring Challenge scheduler initialized");
    console.log("🚀 Ring Challenge scheduler started - runs hourly at :05 to evaluate completed days");
  }

  stop(): void {
    if (this.job) {
      this.job.stop();
      this.job = null;
      console.log("Ring Challenge scheduler stopped");
    }
  }

  // Manual trigger for testing or catch-up evaluation
  async triggerManualEvaluation(): Promise<void> {
    await this.evaluateAllActiveChallenges();
  }
}

export const ringChallengeScheduler = new RingChallengeScheduler();
