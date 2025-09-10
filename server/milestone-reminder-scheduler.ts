import * as cron from 'node-cron';
import { eq, and, isNull, isNotNull, between, sql } from 'drizzle-orm';
import { db } from './db';
import { goalMilestones, todos, goals, teams, users } from '@shared/schema';

interface MilestoneForReminder {
  id: string;
  title: string;
  dueDate: Date;
  assigneeId: string;
  goalId: string;
  teamId: string;
  assigneeName: string;
  goalTitle: string;
  goalPriority: "company" | "team" | "personal";
}

interface MilestoneQueryResult {
  id: string;
  title: string;
  dueDate: Date | null;
  assigneeId: string | null;
  goalId: string;
  teamId: string;
  assigneeName: string;
  goalTitle: string;
  goalPriority: "company" | "team" | "personal" | null;
}

/**
 * Milestone Reminder Scheduler Service
 * 
 * Automatically creates reminder todos for milestones due in 24 hours.
 * Priority is set based on goal level: Company (critical), Team (high), Personal (low).
 * Runs daily at 6:00 AM to ensure users don't miss important milestones.
 */
export class MilestoneReminderScheduler {
  private cronJob?: cron.ScheduledTask;
  private isRunning = false;

  constructor() {
    // Scheduler will be initialized explicitly when server starts
  }

  /**
   * Map goal priority to todo priority
   * - Personal level → Low priority (5)
   * - Team level → High priority (2)  
   * - Company level → Critical priority (1)
   */
  private mapGoalPriorityToTodoPriority(goalPriority: "company" | "team" | "personal"): "1" | "2" | "3" | "4" | "5" {
    switch (goalPriority) {
      case "company":
        return "1"; // Critical priority
      case "team":
        return "2"; // High priority
      case "personal":
        return "5"; // Low priority
      default:
        return "3"; // Default medium priority
    }
  }

  public initialize() {
    // Return early if already initialized (idempotent)
    if (this.cronJob) {
      console.log('📅 Milestone reminder scheduler already initialized');
      return;
    }

    // Schedule to run at 6:00 AM daily
    this.cronJob = cron.schedule('0 6 * * *', async () => {
      try {
        if (this.isRunning) {
          console.log('Milestone reminder job already running, skipping...');
          return;
        }

        this.isRunning = true;
        console.log('🔔 Starting milestone reminder job...');
        await this.processUpcomingMilestones();
        console.log('✅ Milestone reminder job completed successfully');
      } catch (error) {
        console.error('❌ Error in milestone reminder job:', error);
      } finally {
        this.isRunning = false;
      }
    }, {
      scheduled: false, // Don't start immediately - will be started explicitly
      timezone: 'UTC' // Use UTC to be consistent across timezones
    });

    console.log('📅 Milestone reminder scheduler initialized');
  }

  /**
   * Stop the scheduler (graceful shutdown)
   */
  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob.destroy();
      this.cronJob = undefined;
      console.log('📅 Milestone reminder scheduler stopped');
    }
  }

  /**
   * Start the scheduler
   */
  start() {
    if (this.cronJob) {
      this.cronJob.start();
      console.log('🚀 Milestone reminder scheduler started - will run daily at 6:00 AM UTC');
    }
  }


  /**
   * Process milestones that are due in the next 24 hours
   */
  private async processUpcomingMilestones(): Promise<void> {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    try {
      // Find milestones due between now and 24 hours from now
      // that don't already have reminder todos created
      const upcomingMilestones: MilestoneQueryResult[] = await db
        .select({
          id: goalMilestones.id,
          title: goalMilestones.title,
          dueDate: goalMilestones.dueDate,
          assigneeId: goalMilestones.assigneeId,
          goalId: goalMilestones.goalId,
          teamId: goals.teamId,
          assigneeName: users.name,
          goalTitle: goals.title,
          goalPriority: goals.priority,
        })
        .from(goalMilestones)
        .innerJoin(goals, eq(goalMilestones.goalId, goals.id))
        .innerJoin(users, eq(goalMilestones.assigneeId, users.id))
        .where(
          and(
            // Milestone has a due date
            isNotNull(goalMilestones.dueDate),
            // Milestone has an assignee
            isNotNull(goalMilestones.assigneeId),
            // Milestone is not completed
            eq(goalMilestones.completed, false),
            // No reminder todo has been created yet
            isNull(goalMilestones.reminderTodoId),
            // Due date is between now and 24 hours from now
            between(goalMilestones.dueDate, now, tomorrow),
            // Goal is not archived
            eq(goals.archived, false)
          )
        );

      console.log(`📍 Found ${upcomingMilestones.length} milestones due in the next 24 hours`);

      if (upcomingMilestones.length === 0) {
        return;
      }

      // Create reminder todos for each milestone
      let createdCount = 0;
      for (const milestone of upcomingMilestones) {
        try {
          // Type guard to ensure required fields are not null
          if (!milestone.dueDate || !milestone.assigneeId || !milestone.goalPriority) {
            console.warn(`⚠️ Skipping milestone ${milestone.id} - missing due date, assignee, or goal priority`);
            continue;
          }
          await this.createReminderTodo({
            ...milestone,
            dueDate: milestone.dueDate,
            assigneeId: milestone.assigneeId,
            goalPriority: milestone.goalPriority
          });
          createdCount++;
        } catch (error) {
          console.error(`❌ Failed to create reminder todo for milestone ${milestone.id}:`, error);
        }
      }

      console.log(`🎯 Successfully created ${createdCount} milestone reminder todos`);
    } catch (error) {
      console.error('❌ Error querying upcoming milestones:', error);
      throw error;
    }
  }

  /**
   * Create a reminder todo for a milestone with priority based on goal level
   */
  private async createReminderTodo(milestone: MilestoneForReminder): Promise<void> {
    try {
      // Determine priority based on goal priority level
      const todoPriority = this.mapGoalPriorityToTodoPriority(milestone.goalPriority);
      const priorityLabel = milestone.goalPriority === "company" ? "critical" : 
                           milestone.goalPriority === "team" ? "high" : "low";

      // Create the reminder todo
      const [reminderTodo] = await db
        .insert(todos)
        .values({
          title: `Reminder: ${milestone.title}`,
          description: `This is an automatic reminder for the milestone "${milestone.title}" from goal "${milestone.goalTitle}". The milestone is due soon!`,
          assigneeId: milestone.assigneeId,
          createdBy: milestone.assigneeId, // Set the assignee as the creator
          teamId: milestone.teamId,
          dueDate: milestone.dueDate,
          priority: todoPriority,
          status: 'not_started',
        })
        .returning({ id: todos.id });

      if (!reminderTodo) {
        throw new Error('Failed to create reminder todo');
      }

      // Update the milestone to link it to the created reminder todo
      await db
        .update(goalMilestones)
        .set({ reminderTodoId: reminderTodo.id })
        .where(eq(goalMilestones.id, milestone.id));

      console.log(`✅ Created ${priorityLabel} priority reminder todo for milestone "${milestone.title}" (assigned to ${milestone.assigneeName})`);
    } catch (error) {
      console.error(`❌ Error creating reminder todo for milestone ${milestone.id}:`, error);
      throw error;
    }
  }

  /**
   * Manual trigger for testing purposes
   */
  async triggerManually(): Promise<void> {
    console.log('🔄 Manually triggering milestone reminder processing...');
    await this.processUpcomingMilestones();
  }

  /**
   * Get scheduler status
   */
  getStatus(): { isScheduled: boolean; isRunning: boolean; nextRun?: string } {
    const isScheduled = this.cronJob !== undefined;
    const status = {
      isScheduled,
      isRunning: this.isRunning,
    };

    if (isScheduled) {
      // Calculate next run time (next 6 AM UTC)
      const now = new Date();
      const nextRun = new Date();
      nextRun.setUTCHours(6, 0, 0, 0);
      
      // If it's already past 6 AM today, schedule for tomorrow
      if (now.getUTCHours() >= 6) {
        nextRun.setUTCDate(nextRun.getUTCDate() + 1);
      }

      return {
        ...status,
        nextRun: nextRun.toISOString(),
      };
    }

    return status;
  }
}

// Create and export a singleton instance
export const milestoneReminderScheduler = new MilestoneReminderScheduler();