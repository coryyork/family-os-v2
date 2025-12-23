import { storage } from "./storage";
import { db } from "./db";
import { eq, and, sql, gte, lte } from "drizzle-orm";
import { timeEntries, todos, goals, goalTodos, companies, activityRingChallenges } from "@shared/schema";
import { format, parseISO, startOfDay, endOfDay } from "date-fns";
import { toZonedTime, fromZonedTime, formatInTimeZone } from "date-fns-tz";
import { sendBadgeNotificationEmail } from "./email";

const TOTAL_GOAL_SECONDS = 8 * 3600; // 8 hours
const COMPANY_GOAL_SECONDS = 4 * 3600; // 4 hours
const DEFAULT_TIMEZONE = "America/New_York"; // Fallback if user has no timezone set

// Get timezone-aware start and end of day for a specific calendar date
// Returns the UTC timestamps that represent midnight-to-midnight in the given timezone
// This correctly handles DST transitions and works with dates stored as UTC midnight
function getTimezoneAwareDayBoundaries(date: Date, timezone: string): { dayStart: Date; dayEnd: Date } {
  // Extract the calendar date (YYYY-MM-DD) from the stored UTC midnight timestamp
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth(); // 0-indexed
  const day = date.getUTCDate();
  const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  
  // Create Date objects using Date.UTC to get the numeric wall-clock values we want
  // These Dates have UTC values that match the local wall-clock time we're targeting
  // For example: Date.UTC(2024, 11, 4, 0, 0, 0) creates a Date at "2024-12-04T00:00:00Z"
  // When passed to fromZonedTime with "America/New_York", it interprets midnight as being
  // in New York and returns the corresponding UTC time (e.g., 05:00 UTC)
  const midnightWallClock = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
  const endOfDayWallClock = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
  
  // fromZonedTime converts the wall-clock time (expressed as a UTC timestamp) 
  // to the actual UTC time it represents in the specified timezone
  // This correctly handles DST because it uses the offset at the specific instant
  const dayStart = fromZonedTime(midnightWallClock, timezone);
  const dayEnd = fromZonedTime(endOfDayWallClock, timezone);
  
  console.log(`📅 Day boundaries for ${dateStr} in ${timezone}: ${dayStart.toISOString()} to ${dayEnd.toISOString()}`);
  
  return { dayStart, dayEnd };
}

export interface RingProgress {
  outerRing: {
    totalSeconds: number;
    goalSeconds: number;
    percentage: number;
    complete: boolean;
  };
  middleRing: {
    companyGoalSeconds: number;
    goalSeconds: number;
    percentage: number;
    complete: boolean;
  };
  innerRing: {
    todosCompleted: number;
    todosDue: number;
    percentage: number;
    complete: boolean;
  };
  allRingsComplete: boolean;
  ringsCompleted: number;
  totalPercentage: number; // Sum of all 3 ring percentages (max 300)
}

export async function calculateRingProgress(userId: string, date: Date, timezone: string = DEFAULT_TIMEZONE): Promise<RingProgress> {
  const dateStr = format(date, 'yyyy-MM-dd');
  
  // Use timezone-aware day boundaries (midnight to midnight in org timezone)
  const { dayStart, dayEnd } = getTimezoneAwareDayBoundaries(date, timezone);

  // Get time entries for this user on this date
  const entries = await db
    .select({
      duration: timeEntries.duration,
      todoId: timeEntries.todoId,
      startTime: timeEntries.startTime,
      endTime: timeEntries.endTime
    })
    .from(timeEntries)
    .where(and(
      eq(timeEntries.userId, userId),
      gte(timeEntries.startTime, dayStart),
      lte(timeEntries.startTime, dayEnd)
    ));

  // Calculate total seconds tracked
  let totalSeconds = 0;
  const todoIds: string[] = [];

  for (const entry of entries) {
    if (entry.duration) {
      totalSeconds += entry.duration;
    } else if (entry.startTime && entry.endTime) {
      const start = new Date(entry.startTime);
      const end = new Date(entry.endTime);
      totalSeconds += Math.floor((end.getTime() - start.getTime()) / 1000);
    }
    if (entry.todoId && !todoIds.includes(entry.todoId)) {
      todoIds.push(entry.todoId);
    }
  }

  // Get company goal seconds - time spent on todos linked to company goals
  let companyGoalSeconds = 0;

  if (todoIds.length > 0) {
    for (const todoId of todoIds) {
      // Get goals linked to this todo via goal_todos table
      const linkedGoals = await db
        .select({
          priority: goals.priority
        })
        .from(goalTodos)
        .innerJoin(goals, eq(goalTodos.goalId, goals.id))
        .where(eq(goalTodos.todoId, todoId));

      const hasCompanyGoal = linkedGoals.some(g => g.priority === 'company');

      if (hasCompanyGoal) {
        // Sum up time from this todo's entries
        const todoEntries = entries.filter(e => e.todoId === todoId);
        for (const entry of todoEntries) {
          if (entry.duration) {
            companyGoalSeconds += entry.duration;
          } else if (entry.startTime && entry.endTime) {
            const start = new Date(entry.startTime);
            const end = new Date(entry.endTime);
            companyGoalSeconds += Math.floor((end.getTime() - start.getTime()) / 1000);
          }
        }
      }
    }
  }

  // Get todos due on THIS SPECIFIC DAY for this user (using timezone-aware bounds)
  // Only count todos due on the challenge day, not past-due todos
  const userTodos = await db
    .select({
      id: todos.id,
      status: todos.status,
      dueDate: todos.dueDate
    })
    .from(todos)
    .where(and(
      eq(todos.assigneeId, userId),
      gte(todos.dueDate, dayStart),
      lte(todos.dueDate, dayEnd)
    ));

  // All returned todos are already in the correct timezone-aware day range
  const todosDue = userTodos;

  const todosDueCount = todosDue.length;
  const todosCompletedCount = todosDue.filter(t => t.status === 'completed').length;

  // Calculate percentages
  const outerPercentage = Math.min((totalSeconds / TOTAL_GOAL_SECONDS) * 100, 100);
  const middlePercentage = Math.min((companyGoalSeconds / COMPANY_GOAL_SECONDS) * 100, 100);
  // If no todos are due, inner ring is 0% - you can't "complete" a ring with no effort
  const innerPercentage = todosDueCount === 0 ? 0 : Math.min((todosCompletedCount / todosDueCount) * 100, 100);

  // A ring is complete when it reaches 100%
  const outerComplete = outerPercentage >= 100;
  const middleComplete = middlePercentage >= 100;
  // Inner ring can only be complete if there were todos due AND all were completed
  const innerComplete = todosDueCount > 0 && innerPercentage >= 100;

  const ringsCompleted = (outerComplete ? 1 : 0) + (middleComplete ? 1 : 0) + (innerComplete ? 1 : 0);
  const totalPercentage = outerPercentage + middlePercentage + innerPercentage;

  return {
    outerRing: {
      totalSeconds,
      goalSeconds: TOTAL_GOAL_SECONDS,
      percentage: outerPercentage,
      complete: outerComplete
    },
    middleRing: {
      companyGoalSeconds,
      goalSeconds: COMPANY_GOAL_SECONDS,
      percentage: middlePercentage,
      complete: middleComplete
    },
    innerRing: {
      todosCompleted: todosCompletedCount,
      todosDue: todosDueCount,
      percentage: innerPercentage,
      complete: innerComplete
    },
    allRingsComplete: outerComplete && middleComplete && innerComplete,
    ringsCompleted,
    totalPercentage
  };
}

export async function evaluateChallengeDay(challengeId: string, dayNumber: number): Promise<void> {
  const challenge = await storage.getActivityRingChallenge(challengeId);
  if (!challenge) {
    console.error(`Challenge ${challengeId} not found`);
    return;
  }

  if (challenge.status !== 'active') {
    console.log(`Challenge ${challengeId} is not active, skipping evaluation`);
    return;
  }

  const days = await storage.getChallengeDays(challengeId);
  const day = days.find(d => d.dayNumber === dayNumber);

  if (!day) {
    console.error(`Day ${dayNumber} not found for challenge ${challengeId}`);
    return;
  }

  if (!day.challengeDate) {
    console.error(`Day ${dayNumber} has no challenge date`);
    return;
  }

  const challengeDate = new Date(day.challengeDate);

  // Get the organization's timezone for day boundary calculations
  // Both participants use the same timezone (company's) for fairness
  const [company] = await db
    .select({ timezone: companies.timezone })
    .from(activityRingChallenges)
    .innerJoin(companies, eq(activityRingChallenges.companyId, companies.id))
    .where(eq(activityRingChallenges.id, challengeId));
  
  const timezone = company?.timezone || DEFAULT_TIMEZONE;
  console.log(`📅 Using organization timezone ${timezone} for challenge ${challengeId} day ${dayNumber}`);

  // Get ring progress for both participants (using same timezone for both)
  const challengerProgress = await calculateRingProgress(challenge.challengerId, challengeDate, timezone);
  const challengeeProgress = await calculateRingProgress(challenge.challengeeId, challengeDate, timezone);

  // Determine day winner based on corrected logic:
  // 1. If BOTH complete all 3 rings → TIE
  // 2. If ONE completes all 3 rings and other doesn't → winner is the one who completed all 3
  // 3. If NEITHER completes all 3 rings → winner is whoever has higher totalPercentage (closer to closing rings)
  let dayWinnerUserId: string | null = null;
  let isTie = false;

  const challengerClosedAll = challengerProgress.allRingsComplete;
  const challengeeClosedAll = challengeeProgress.allRingsComplete;

  if (challengerClosedAll && challengeeClosedAll) {
    // Both completed all 3 rings by midnight - it's a TIE
    isTie = true;
  } else if (challengerClosedAll && !challengeeClosedAll) {
    // Challenger completed all 3, challengee didn't - challenger WINS
    dayWinnerUserId = challenge.challengerId;
  } else if (!challengerClosedAll && challengeeClosedAll) {
    // Challengee completed all 3, challenger didn't - challengee WINS
    dayWinnerUserId = challenge.challengeeId;
  } else {
    // NEITHER completed all 3 rings - winner is whoever was CLOSER to closing (higher total percentage)
    if (challengerProgress.totalPercentage > challengeeProgress.totalPercentage) {
      dayWinnerUserId = challenge.challengerId;
    } else if (challengeeProgress.totalPercentage > challengerProgress.totalPercentage) {
      dayWinnerUserId = challenge.challengeeId;
    } else {
      // Exact same total percentage - it's a tie (rare)
      isTie = true;
    }
  }

  // Update challenge day record
  await storage.updateChallengeDay(challengeId, dayNumber, {
    challengerOuterRingPct: Math.round(challengerProgress.outerRing.percentage),
    challengerMiddleRingPct: Math.round(challengerProgress.middleRing.percentage),
    challengerInnerRingPct: Math.round(challengerProgress.innerRing.percentage),
    challengerRingsCompleted: challengerProgress.ringsCompleted,
    challengeeOuterRingPct: Math.round(challengeeProgress.outerRing.percentage),
    challengeeMiddleRingPct: Math.round(challengeeProgress.middleRing.percentage),
    challengeeInnerRingPct: Math.round(challengeeProgress.innerRing.percentage),
    challengeeRingsCompleted: challengeeProgress.ringsCompleted,
    dayWinnerUserId,
    isTie,
    isEvaluated: true
  });

  // Update challenge scores
  const allDays = await storage.getChallengeDays(challengeId);
  let challengerScore = 0;
  let challengeeScore = 0;
  let tieCount = 0;

  for (const d of allDays) {
    if (d.isEvaluated) {
      if (d.dayWinnerUserId === challenge.challengerId) {
        challengerScore++;
      } else if (d.dayWinnerUserId === challenge.challengeeId) {
        challengeeScore++;
      }
      if (d.isTie) {
        tieCount++;
      }
    }
  }

  await storage.updateChallenge(challengeId, {
    challengerScore,
    challengeeScore,
    tieCount
  });

  console.log(`📊 Evaluated day ${dayNumber} for challenge ${challengeId}: Challenger=${challengerProgress.ringsCompleted} rings, Challengee=${challengeeProgress.ringsCompleted} rings, Winner=${dayWinnerUserId || 'Tie'}`);
}

export async function evaluateAndCompleteChallenge(challengeId: string): Promise<void> {
  const challenge = await storage.getActivityRingChallenge(challengeId);
  if (!challenge) {
    console.error(`Challenge ${challengeId} not found`);
    return;
  }

  // Complete the challenge
  const completed = await storage.completeChallenge(challengeId);

  // Award trophies
  if (completed.isTie && completed.tieCount === 5) {
    // Both completed all rings every day - shared victory
    const challenger = await storage.getUser(challenge.challengerId);
    const challengee = await storage.getUser(challenge.challengeeId);

    if (challenger && challengee) {
      // Trophy for challenger
      await storage.createActivityRingTrophy({
        ownerUserId: challenge.challengerId,
        challengeId,
        opponentUserId: challenge.challengeeId,
        opponentNameSnapshot: challengee.name,
        trophyType: 'shared_victory'
      });

      // Trophy for challengee
      await storage.createActivityRingTrophy({
        ownerUserId: challenge.challengeeId,
        challengeId,
        opponentUserId: challenge.challengerId,
        opponentNameSnapshot: challenger.name,
        trophyType: 'shared_victory'
      });

      // Notify both
      await storage.createNotification({
        userId: challenge.challengerId,
        type: "ring_challenge",
        title: "Shared Victory!",
        message: `You and ${challengee.name} both completed all rings every day! You both earn trophies!`,
        link: "/trophy-case",
        isRead: false
      });

      await storage.createNotification({
        userId: challenge.challengeeId,
        type: "ring_challenge",
        title: "Shared Victory!",
        message: `You and ${challenger.name} both completed all rings every day! You both earn trophies!`,
        link: "/trophy-case",
        isRead: false
      });
      
      // Send email notifications for shared victory
      // Priority: APP_URL > REPLIT_DOMAINS > fallback
      const baseUrl = process.env.APP_URL?.replace(/\/$/, '') 
        || (process.env.REPLIT_DOMAINS ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}` : 'https://dayzero.team');
      const trophyCaseUrl = `${baseUrl}/?tab=trophy-case`;
      
      if (challenger.email && challenger.emailNotificationsEnabled !== false) {
        try {
          await sendBadgeNotificationEmail({
            recipientEmail: challenger.email,
            recipientName: challenger.name || 'Team Member',
            badgeName: 'Shared Victory Trophy',
            badgeDescription: `Both you and ${challengee.name} completed all rings every day!`,
            badgeType: 'trophy',
            trophyCaseUrl,
          });
        } catch (emailError) {
          console.error('Failed to send trophy email to challenger:', emailError);
        }
      }
      
      if (challengee.email && challengee.emailNotificationsEnabled !== false) {
        try {
          await sendBadgeNotificationEmail({
            recipientEmail: challengee.email,
            recipientName: challengee.name || 'Team Member',
            badgeName: 'Shared Victory Trophy',
            badgeDescription: `Both you and ${challenger.name} completed all rings every day!`,
            badgeType: 'trophy',
            trophyCaseUrl,
          });
        } catch (emailError) {
          console.error('Failed to send trophy email to challengee:', emailError);
        }
      }
    }
  } else if (completed.winnerUserId) {
    // Single winner
    const winnerId = completed.winnerUserId;
    const loserId = winnerId === challenge.challengerId ? challenge.challengeeId : challenge.challengerId;
    const winner = await storage.getUser(winnerId);
    const loser = await storage.getUser(loserId);

    if (winner && loser) {
      // Trophy for winner
      await storage.createActivityRingTrophy({
        ownerUserId: winnerId,
        challengeId,
        opponentUserId: loserId,
        opponentNameSnapshot: loser.name,
        trophyType: 'win'
      });

      // Notify winner
      await storage.createNotification({
        userId: winnerId,
        type: "ring_challenge",
        title: "Challenge Won!",
        message: `Congratulations! You won the Activity Ring Challenge against ${loser.name}!`,
        link: "/trophy-case",
        isRead: false
      });

      // Notify loser
      await storage.createNotification({
        userId: loserId,
        type: "ring_challenge",
        title: "Challenge Complete",
        message: `Your Activity Ring Challenge against ${winner.name} has ended. Better luck next time!`,
        link: "/my-day-zero",
        isRead: false
      });
      
      // Send email notification to winner
      if (winner.email && winner.emailNotificationsEnabled !== false) {
        try {
          // Priority: APP_URL > REPLIT_DOMAINS > fallback
          const baseUrl = process.env.APP_URL?.replace(/\/$/, '') 
            || (process.env.REPLIT_DOMAINS ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}` : 'https://dayzero.team');
          const trophyCaseUrl = `${baseUrl}/?tab=trophy-case`;
          
          await sendBadgeNotificationEmail({
            recipientEmail: winner.email,
            recipientName: winner.name || 'Team Member',
            badgeName: 'Challenge Victory Trophy',
            badgeDescription: `You won the Activity Ring Challenge against ${loser.name}!`,
            badgeType: 'trophy',
            trophyCaseUrl,
          });
        } catch (emailError) {
          console.error('Failed to send trophy email to winner:', emailError);
        }
      }
    }
  }

  console.log(`🏆 Challenge ${challengeId} completed. Winner: ${completed.winnerUserId || 'Tie'}, Tie: ${completed.isTie}`);
}
