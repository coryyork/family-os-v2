import cron from "node-cron";
import { storage } from "./storage";
import { db } from "./db";
import { eq, and, sql, lte } from "drizzle-orm";
import { activityRingChallenges, activityRingChallengeDays } from "@shared/schema";
import { evaluateChallengeDay, evaluateAndCompleteChallenge } from "./ring-challenge-evaluator";
import { format, isBefore, isSameDay, startOfDay } from "date-fns";

class RingChallengeScheduler {
  private job: cron.ScheduledTask | null = null;

  async evaluateAllActiveChallenges(): Promise<void> {
    console.log("🏁 Running daily Activity Ring Challenge evaluation...");
    
    try {
      // Get all active challenges
      const activeChallenges = await db
        .select()
        .from(activityRingChallenges)
        .where(sql`${activityRingChallenges.status}::text = 'active'`);

      const today = startOfDay(new Date());
      
      for (const challenge of activeChallenges) {
        try {
          // Get challenge days that need evaluation
          const days = await storage.getChallengeDays(challenge.id);
          
          for (const day of days) {
            if (!day.challengeDate || day.isEvaluated) continue;
            
            const challengeDate = startOfDay(new Date(day.challengeDate));
            
            // Only evaluate days that are in the past
            if (isBefore(challengeDate, today) || isSameDay(challengeDate, today)) {
              console.log(`📊 Evaluating challenge ${challenge.id} day ${day.dayNumber} for ${format(challengeDate, 'yyyy-MM-dd')}`);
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
      
      console.log("✅ Daily Activity Ring Challenge evaluation complete");
    } catch (error) {
      console.error("Error running challenge evaluation:", error);
    }
  }

  start(): void {
    // Run at 11:59 PM every day to evaluate the day's progress
    this.job = cron.schedule("59 23 * * *", async () => {
      await this.evaluateAllActiveChallenges();
    }, {
      timezone: "UTC"
    });

    console.log("🔄 Ring Challenge scheduler initialized");
    console.log("🚀 Ring Challenge scheduler started - will run daily at 11:59 PM UTC");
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
