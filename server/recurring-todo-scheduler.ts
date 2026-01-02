import * as cron from 'node-cron';
import { eq, and, isNull, isNotNull, lte, ne, or, gte } from 'drizzle-orm';
import { db } from './db';
import { todos, goalTodos, type Todo } from '@shared/schema';

interface ParentTodoForRecurrence {
  id: string;
  title: string;
  description: string | null;
  teamId: string;
  assigneeId: string | null;
  createdBy: string;
  goalId: string | null;
  priority: "1" | "2" | "3" | "4" | "5" | null;
  recurrenceType: "minute" | "hourly" | "daily" | "weekly" | "monthly" | "quarterly" | "yearly";
  recurrenceInterval: number;
  recurrenceEndDate: Date | null;
  recurrenceWeekdaysOnly: boolean | null;
  recurrenceDaysOfWeek: string[] | null;
  recurrenceStartDate: Date | null;
  nextRecurrenceDate: Date | null;
  dueDate: Date | null;
}

/**
 * Recurring Todo Scheduler Service
 * 
 * Automatically creates new instances for recurring todos with 'spawn_at_due_date' strategy.
 * Runs every 5 minutes to check for parent todos that need their next instance created.
 * Only creates one instance at a time and updates the nextRecurrenceDate for efficient tracking.
 */
export class RecurringTodoScheduler {
  private cronJob?: cron.ScheduledTask;
  private isRunning = false;

  constructor() {
    // Scheduler will be initialized explicitly when server starts
  }

  public initialize() {
    // Return early if already initialized (idempotent)
    if (this.cronJob) {
      console.log('📅 Recurring todo scheduler already initialized');
      return;
    }

    // Schedule to run every 5 minutes
    this.cronJob = cron.schedule('*/5 * * * *', async () => {
      try {
        if (this.isRunning) {
          console.log('Recurring todo job already running, skipping...');
          return;
        }

        this.isRunning = true;
        console.log('🔄 Starting recurring todo processing...');
        await this.processRecurringTodos();
        console.log('✅ Recurring todo processing completed successfully');
      } catch (error) {
        console.error('❌ Error in recurring todo job:', error);
      } finally {
        this.isRunning = false;
      }
    }, {
      timezone: 'UTC' // Use UTC to be consistent across timezones
    });

    console.log('📅 Recurring todo scheduler initialized');
  }

  /**
   * Stop the scheduler (graceful shutdown)
   */
  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob.destroy();
      this.cronJob = undefined;
      console.log('📅 Recurring todo scheduler stopped');
    }
  }

  /**
   * Start the scheduler
   */
  start() {
    if (this.cronJob) {
      this.cronJob.start();
      console.log('🚀 Recurring todo scheduler started - will run every 5 minutes');
    }
  }

  /**
   * Process recurring todos that need new instances created
   * Supports catch-up mode to create multiple instances when falling behind
   */
  private async processRecurringTodos(): Promise<void> {
    const now = new Date();

    try {
      // Find parent todos with spawn_at_due_date strategy that need new instances
      const parentTodosNeedingInstances = await db
        .select({
          id: todos.id,
          title: todos.title,
          description: todos.description,
          teamId: todos.teamId,
          assigneeId: todos.assigneeId,
          createdBy: todos.createdBy,
          goalId: todos.goalId,
          priority: todos.priority,
          recurrenceType: todos.recurrenceType,
          recurrenceInterval: todos.recurrenceInterval,
          recurrenceEndDate: todos.recurrenceEndDate,
          recurrenceWeekdaysOnly: todos.recurrenceWeekdaysOnly,
          recurrenceDaysOfWeek: todos.recurrenceDaysOfWeek,
          recurrenceStartDate: todos.recurrenceStartDate,
          nextRecurrenceDate: todos.nextRecurrenceDate,
          dueDate: todos.dueDate,
        })
        .from(todos)
        .where(
          and(
            // Parent todos only (not instances)
            eq(todos.isRecurringInstance, false),
            // Must have spawn_at_due_date strategy
            eq(todos.recurrenceCreationStrategy, 'spawn_at_due_date'),
            // Must have a recurrence type
            ne(todos.recurrenceType, 'none'),
            isNotNull(todos.recurrenceType),
            // Must not be archived
            eq(todos.archived, false),
            // Either nextRecurrenceDate is due or null (needs initialization)
            or(
              lte(todos.nextRecurrenceDate, now),
              isNull(todos.nextRecurrenceDate)
            ),
            // Recurrence hasn't ended (move end date check to SQL for efficiency)
            or(
              isNull(todos.recurrenceEndDate),
              gte(todos.recurrenceEndDate, now)
            )
          )
        );

      console.log(`🔍 Found ${parentTodosNeedingInstances.length} parent todos needing instances`);

      // Also log all spawn_at_due_date parent todos for debugging (limited to first 5)
      if (parentTodosNeedingInstances.length === 0) {
        const allSpawnTodos = await db
          .select({
            id: todos.id,
            title: todos.title,
            recurrenceType: todos.recurrenceType,
            recurrenceCreationStrategy: todos.recurrenceCreationStrategy,
            nextRecurrenceDate: todos.nextRecurrenceDate,
            archived: todos.archived,
            isRecurringInstance: todos.isRecurringInstance,
          })
          .from(todos)
          .where(
            and(
              eq(todos.recurrenceCreationStrategy, 'spawn_at_due_date'),
              eq(todos.isRecurringInstance, false)
            )
          )
          .limit(5);
        
        if (allSpawnTodos.length > 0) {
          console.log(`📋 All spawn_at_due_date parent todos (first 5):`);
          for (const t of allSpawnTodos) {
            console.log(`   - "${t.title}" | type: ${t.recurrenceType} | nextDate: ${t.nextRecurrenceDate?.toISOString() || 'null'} | archived: ${t.archived}`);
          }
        }
        return;
      }

      // Process each parent todo with catch-up support
      let totalCreatedCount = 0;
      const MAX_CATCHUP_PER_TODO = 30; // Limit catch-up instances per todo per run

      for (const parentTodo of parentTodosNeedingInstances) {
        try {
          // Type guard and validation
          if (!parentTodo.recurrenceType || parentTodo.recurrenceType === 'none') {
            continue;
          }

          // Catch-up mode: Create multiple instances if significantly behind
          let instancesCreated = 0;
          let currentTodo = { ...parentTodo } as ParentTodoForRecurrence;
          
          while (instancesCreated < MAX_CATCHUP_PER_TODO) {
            // Refresh nextRecurrenceDate from DB after each iteration
            if (instancesCreated > 0) {
              const refreshed = await db
                .select({ nextRecurrenceDate: todos.nextRecurrenceDate })
                .from(todos)
                .where(eq(todos.id, parentTodo.id))
                .limit(1);
              
              if (refreshed.length > 0) {
                currentTodo.nextRecurrenceDate = refreshed[0].nextRecurrenceDate;
              }
            }

            // Check if we still need to create an instance
            if (currentTodo.nextRecurrenceDate && currentTodo.nextRecurrenceDate > now) {
              break; // Caught up to present, stop
            }

            const created = await this.createNextInstance(currentTodo, now);
            if (!created) {
              break; // No instance created, stop
            }
            
            instancesCreated++;
          }

          if (instancesCreated > 0) {
            console.log(`📦 Created ${instancesCreated} catch-up instances for "${parentTodo.title}"`);
            totalCreatedCount += instancesCreated;
          }
        } catch (error) {
          console.error(`❌ Failed to create instance for todo ${parentTodo.id}:`, error);
        }
      }

      console.log(`🎯 Successfully created ${totalCreatedCount} recurring todo instances total`);
    } catch (error) {
      console.error('❌ Error querying recurring todos:', error);
      throw error;
    }
  }

  /**
   * Create the next instance for a recurring todo and update the nextRecurrenceDate
   * Returns true if an instance was created and date advanced, false if series ended or not yet due
   */
  private async createNextInstance(parentTodo: ParentTodoForRecurrence, now: Date): Promise<boolean> {
    try {
      // Check if series has ended (recurrenceEndDate is past)
      // This prevents reinitializing a null nextRecurrenceDate for a concluded series
      if (parentTodo.recurrenceEndDate && parentTodo.recurrenceEndDate < now) {
        console.log(`🏁 Recurring series for todo ${parentTodo.id} has ended (end date: ${parentTodo.recurrenceEndDate.toISOString()})`);
        return false;
      }

      // Initialize nextRecurrenceDate if null AND series hasn't ended
      if (!parentTodo.nextRecurrenceDate) {
        // Check if this series has already produced any instances
        // If so, a null nextRecurrenceDate means the series has concluded - don't reinitialize
        const existingChildren = await db
          .select({ id: todos.id })
          .from(todos)
          .where(
            and(
              eq(todos.parentTodoId, parentTodo.id),
              eq(todos.isRecurringInstance, true)
            )
          )
          .limit(1);
        
        if (existingChildren.length > 0) {
          console.log(`🏁 Recurring series for todo ${parentTodo.id} has concluded (has existing instances, nextRecurrenceDate is null)`);
          return false;
        }
        
        const startDate = parentTodo.recurrenceStartDate || parentTodo.dueDate || now;
        
        // Double-check: if start date is past end date, series should not start
        if (parentTodo.recurrenceEndDate && startDate > parentTodo.recurrenceEndDate) {
          console.log(`🏁 Recurring series for todo ${parentTodo.id} would start after end date, skipping`);
          return false;
        }
        
        console.log(`🔄 Initializing nextRecurrenceDate for todo ${parentTodo.id} from ${startDate.toISOString()}`);
        
        // Update the parent todo with initial nextRecurrenceDate
        await db
          .update(todos)
          .set({ 
            nextRecurrenceDate: startDate
          })
          .where(eq(todos.id, parentTodo.id));
        
        // Update local object for calculation
        parentTodo.nextRecurrenceDate = startDate;
      }

      // Use the current nextRecurrenceDate as the instance date to create
      const instanceDate = parentTodo.nextRecurrenceDate;
      
      if (!instanceDate) {
        console.log(`⚠️ No nextRecurrenceDate set for todo ${parentTodo.id}`);
        return false;
      }

      // Only create instance if it's due (nextRecurrenceDate <= now)
      if (instanceDate <= now) {
        // Deduplication guard: Check if instance already exists
        const existingInstance = await db
          .select({ id: todos.id })
          .from(todos)
          .where(
            and(
              eq(todos.parentTodoId, parentTodo.id),
              eq(todos.dueDate, instanceDate),
              eq(todos.isRecurringInstance, true)
            )
          )
          .limit(1);

        let instanceCreated = false;
        if (existingInstance.length > 0) {
          console.log(`🛡️ Instance already exists for todo ${parentTodo.id} on ${instanceDate.toISOString()}, skipping creation`);
        } else {
          // Create the instance
          const [newInstance] = await db
            .insert(todos)
            .values({
              title: parentTodo.title,
              description: parentTodo.description,
              teamId: parentTodo.teamId,
              assigneeId: parentTodo.assigneeId,
              createdBy: parentTodo.createdBy,
              goalId: parentTodo.goalId,
              priority: parentTodo.priority,
              dueDate: instanceDate,
              parentTodoId: parentTodo.id,
              isRecurringInstance: true,
              recurrenceType: 'none', // Instances don't recur themselves
              status: "not_started",
              archived: false
            })
            .returning();

          // If the todo is associated with a goal, create the relationship entry
          if (newInstance.goalId) {
            await db
              .insert(goalTodos)
              .values({
                goalId: newInstance.goalId,
                todoId: newInstance.id,
              });
          }

          console.log(`✅ Created recurring instance "${parentTodo.title}" due ${instanceDate.toISOString()}`);
          instanceCreated = true;
        }

        // Calculate the next recurrence date from the instance we just processed
        const nextRecurrenceDate = this.calculateNextRecurrenceDate(parentTodo, instanceDate);
        
        // If nextRecurrenceDate is null, series has ended - set it and stop
        if (!nextRecurrenceDate) {
          console.log(`🏁 Recurring series for todo ${parentTodo.id} has concluded (no next date after ${instanceDate.toISOString()})`);
          await db
            .update(todos)
            .set({ nextRecurrenceDate: null })
            .where(eq(todos.id, parentTodo.id));
          // Return true only if we actually created an instance, otherwise return false to stop the loop
          return instanceCreated;
        }
        
        await db
          .update(todos)
          .set({ 
            nextRecurrenceDate: nextRecurrenceDate
          })
          .where(eq(todos.id, parentTodo.id));

        console.log(`📅 Advanced nextRecurrenceDate for todo ${parentTodo.id} to ${nextRecurrenceDate.toISOString()}`);
        return true; // Date advanced successfully, continue catch-up if needed
      } else {
        console.log(`⏳ Instance for todo ${parentTodo.id} not yet due (${instanceDate.toISOString()} > ${now.toISOString()})`);
        return false; // Instance not yet due
      }
    } catch (error) {
      console.error(`❌ Error creating instance for todo ${parentTodo.id}:`, error);
      throw error;
    }
  }

  /**
   * Calculate the next recurrence date by advancing from the given date
   */
  private calculateNextRecurrenceDate(parentTodo: ParentTodoForRecurrence, fromDate: Date): Date | null {
    const interval = parentTodo.recurrenceInterval || 1;
    
    // Calculate next date based on recurrence type
    const nextDate = new Date(fromDate);
    
    switch (parentTodo.recurrenceType) {
      case 'minute':
        nextDate.setMinutes(nextDate.getMinutes() + interval);
        break;
      case 'hourly':
        nextDate.setHours(nextDate.getHours() + interval);
        break;
      case 'daily':
        nextDate.setDate(nextDate.getDate() + interval);
        // Skip weekends if weekdaysOnly is true
        if (parentTodo.recurrenceWeekdaysOnly) {
          while (nextDate.getDay() === 0 || nextDate.getDay() === 6) {
            nextDate.setDate(nextDate.getDate() + 1);
          }
        }
        break;
      case 'weekly':
        // Handle specific days of week if specified
        if (parentTodo.recurrenceDaysOfWeek && parentTodo.recurrenceDaysOfWeek.length > 0) {
          return this.calculateNextWeeklyDate(nextDate, parentTodo.recurrenceDaysOfWeek, interval);
        }
        nextDate.setDate(nextDate.getDate() + (7 * interval));
        break;
      case 'monthly':
        nextDate.setMonth(nextDate.getMonth() + interval);
        break;
      case 'quarterly':
        nextDate.setMonth(nextDate.getMonth() + (3 * interval));
        break;
      case 'yearly':
        nextDate.setFullYear(nextDate.getFullYear() + interval);
        break;
      default:
        console.warn(`⚠️ Unknown recurrence type: ${parentTodo.recurrenceType}`);
        return null;
    }

    // Check if the next date exceeds the end date
    if (parentTodo.recurrenceEndDate && nextDate > parentTodo.recurrenceEndDate) {
      return null; // No more instances to create
    }

    return nextDate;
  }

  /**
   * Calculate next weekly date with specific days of week
   * Respects recurrenceInterval for multi-week intervals
   */
  private calculateNextWeeklyDate(fromDate: Date, daysOfWeek: string[], interval: number = 1): Date | null {
    const dayNameToNumber: { [key: string]: number } = {
      'sunday': 0, 'monday': 1, 'tuesday': 2, 'wednesday': 3,
      'thursday': 4, 'friday': 5, 'saturday': 6
    };

    const targetDays = daysOfWeek
      .map(day => dayNameToNumber[day.toLowerCase()])
      .filter(day => day !== undefined)
      .sort();

    if (targetDays.length === 0) {
      return null;
    }

    const nextDate = new Date(fromDate);
    const currentDay = nextDate.getDay();
    
    // Find the next target day within current week
    let found = false;
    for (const targetDay of targetDays) {
      if (targetDay > currentDay) {
        nextDate.setDate(nextDate.getDate() + (targetDay - currentDay));
        found = true;
        break;
      }
    }

    // If no day found this week, advance by interval weeks to the first target day
    if (!found) {
      const firstTargetDay = targetDays[0];
      const weekInterval = interval || 1;
      const daysToAdd = (7 * weekInterval - currentDay) + firstTargetDay;
      nextDate.setDate(nextDate.getDate() + daysToAdd);
    }

    return nextDate;
  }

  /**
   * Manual trigger for testing purposes
   */
  async triggerManually(): Promise<void> {
    console.log('🔄 Manually triggering recurring todo processing...');
    await this.processRecurringTodos();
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
      // Calculate next run time (next 5 minute interval)
      const now = new Date();
      const nextRun = new Date(now);
      nextRun.setMinutes(Math.ceil(now.getMinutes() / 5) * 5, 0, 0);
      
      // If it's exactly on a 5-minute mark, schedule for next interval
      if (nextRun.getTime() === now.getTime()) {
        nextRun.setMinutes(nextRun.getMinutes() + 5);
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
export const recurringTodoScheduler = new RecurringTodoScheduler();