import { storage } from "./storage";
import { db } from "./db";
import { eq, and, sql, gte, lte } from "drizzle-orm";
import { timeEntries, todos, goals, goalTodos } from "@shared/schema";
import { format, startOfDay, endOfDay, parseISO, isBefore, isSameDay } from "date-fns";

const TOTAL_GOAL_SECONDS = 8 * 3600; // 8 hours
const COMPANY_GOAL_SECONDS = 4 * 3600; // 4 hours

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
}

export async function calculateRingProgress(userId: string, date: Date): Promise<RingProgress> {
  const dateStr = format(date, 'yyyy-MM-dd');
  const dayStart = startOfDay(date);
  const dayEnd = endOfDay(date);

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

  // Get todos due on or before this date for this user
  const userTodos = await db
    .select({
      id: todos.id,
      status: todos.status,
      dueDate: todos.dueDate
    })
    .from(todos)
    .where(and(
      eq(todos.assigneeId, userId),
      lte(todos.dueDate, dayEnd)
    ));

  // Filter to only todos due on or before this specific date
  const todosDue = userTodos.filter(t => {
    if (!t.dueDate) return false;
    const dueDate = typeof t.dueDate === 'string' ? parseISO(t.dueDate) : new Date(t.dueDate);
    return isBefore(dueDate, dayEnd) || isSameDay(dueDate, date);
  });

  const todosDueCount = todosDue.length;
  const todosCompletedCount = todosDue.filter(t => t.status === 'completed').length;

  // Calculate percentages
  const outerPercentage = Math.min((totalSeconds / TOTAL_GOAL_SECONDS) * 100, 100);
  const middlePercentage = Math.min((companyGoalSeconds / COMPANY_GOAL_SECONDS) * 100, 100);
  const innerPercentage = todosDueCount === 0 ? 100 : Math.min((todosCompletedCount / todosDueCount) * 100, 100);

  // A ring is complete when it reaches 100%
  const outerComplete = outerPercentage >= 100;
  const middleComplete = middlePercentage >= 100;
  const innerComplete = innerPercentage >= 100;

  const ringsCompleted = (outerComplete ? 1 : 0) + (middleComplete ? 1 : 0) + (innerComplete ? 1 : 0);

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
    ringsCompleted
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

  // Get ring progress for both participants
  const challengerProgress = await calculateRingProgress(challenge.challengerId, challengeDate);
  const challengeeProgress = await calculateRingProgress(challenge.challengeeId, challengeDate);

  // Determine day winner
  let dayWinnerUserId: string | null = null;
  let isTie = false;

  if (challengerProgress.ringsCompleted > challengeeProgress.ringsCompleted) {
    dayWinnerUserId = challenge.challengerId;
  } else if (challengeeProgress.ringsCompleted > challengerProgress.ringsCompleted) {
    dayWinnerUserId = challenge.challengeeId;
  } else {
    // Same number of rings completed - check if both completed all 3
    if (challengerProgress.allRingsComplete && challengeeProgress.allRingsComplete) {
      isTie = true; // Both completed all rings
    } else {
      isTie = true; // Neither wins, tie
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
        trophyType: 'solo_win'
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
    }
  }

  console.log(`🏆 Challenge ${challengeId} completed. Winner: ${completed.winnerUserId || 'Tie'}, Tie: ${completed.isTie}`);
}
