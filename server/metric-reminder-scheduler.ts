import * as cron from 'node-cron';
import { eq, and } from 'drizzle-orm';
import { db } from './db';
import { scorecardLineItems, users } from '@shared/schema';
import { storage } from './storage';
import { sendDailyMetricReminderEmail } from './email';

interface UserDailyMetrics {
  userId: string;
  userName: string;
  userEmail: string;
  emailNotificationsEnabled: boolean;
  metrics: {
    id: string;
    title: string;
    description: string | null;
    teamId: string | null;
  }[];
}

/**
 * Daily Metric Reminder Scheduler Service
 * 
 * Sends daily reminders to users who own daily scorecard metrics.
 * Creates in-app notifications and sends emails with quick-links
 * to update their metrics.
 * Runs daily at 7:00 AM UTC.
 */
export class MetricReminderScheduler {
  private cronJob?: cron.ScheduledTask;
  private isRunning = false;

  constructor() {
    // Scheduler will be initialized explicitly when server starts
  }

  public initialize() {
    // Return early if already initialized (idempotent)
    if (this.cronJob) {
      console.log('📊 Metric reminder scheduler already initialized');
      return;
    }

    // Schedule to run at 7:00 AM UTC daily
    this.cronJob = cron.schedule('0 7 * * *', async () => {
      try {
        if (this.isRunning) {
          console.log('Metric reminder job already running, skipping...');
          return;
        }

        this.isRunning = true;
        console.log('📊 Starting daily metric reminder job...');
        await this.sendDailyMetricReminders();
        console.log('✅ Daily metric reminder job completed successfully');
      } catch (error) {
        console.error('❌ Error in daily metric reminder job:', error);
      } finally {
        this.isRunning = false;
      }
    }, {
      scheduled: false, // Don't start immediately - will be started explicitly
      timezone: 'UTC' // Use UTC to be consistent across timezones
    });

    console.log('📊 Metric reminder scheduler initialized');
  }

  /**
   * Stop the scheduler (graceful shutdown)
   */
  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob.destroy();
      this.cronJob = undefined;
      console.log('📊 Metric reminder scheduler stopped');
    }
  }

  /**
   * Start the scheduler
   */
  start() {
    if (this.cronJob) {
      this.cronJob.start();
      console.log('🚀 Metric reminder scheduler started - will run daily at 7:00 AM UTC');
    }
  }

  /**
   * Get users who own daily metrics, grouped by user
   */
  private async getUsersWithDailyMetrics(): Promise<UserDailyMetrics[]> {
    // Query all active daily scorecard line items with their owners
    const dailyMetrics = await db
      .select({
        metricId: scorecardLineItems.id,
        metricTitle: scorecardLineItems.title,
        metricDescription: scorecardLineItems.description,
        teamId: scorecardLineItems.teamId,
        ownerId: scorecardLineItems.ownerId,
        ownerName: users.name,
        ownerEmail: users.username,
        emailNotificationsEnabled: users.emailNotificationsEnabled,
      })
      .from(scorecardLineItems)
      .innerJoin(users, eq(scorecardLineItems.ownerId, users.id))
      .where(
        and(
          eq(scorecardLineItems.periodInterval, 'daily'),
          eq(scorecardLineItems.isActive, true)
        )
      );

    // Group metrics by user
    const userMetricsMap = new Map<string, UserDailyMetrics>();

    for (const metric of dailyMetrics) {
      if (!userMetricsMap.has(metric.ownerId)) {
        userMetricsMap.set(metric.ownerId, {
          userId: metric.ownerId,
          userName: metric.ownerName,
          userEmail: metric.ownerEmail,
          emailNotificationsEnabled: metric.emailNotificationsEnabled ?? true,
          metrics: [],
        });
      }

      userMetricsMap.get(metric.ownerId)!.metrics.push({
        id: metric.metricId,
        title: metric.metricTitle,
        description: metric.metricDescription,
        teamId: metric.teamId,
      });
    }

    return Array.from(userMetricsMap.values());
  }

  /**
   * Send daily metric reminders to all users who own daily metrics
   */
  private async sendDailyMetricReminders(): Promise<void> {
    try {
      const usersWithMetrics = await this.getUsersWithDailyMetrics();

      console.log(`📊 Found ${usersWithMetrics.length} users with daily metrics`);

      if (usersWithMetrics.length === 0) {
        return;
      }

      let notificationCount = 0;
      let emailCount = 0;

      for (const user of usersWithMetrics) {
        try {
          // Create in-app notification
          // Note: relatedEntityType='scorecard' signals this is a metric reminder
          // The notification URL routing will direct to /my-day-zero page
          await storage.createNotification({
            userId: user.userId,
            type: 'metric_reminder',
            title: 'Daily Metrics Reminder',
            message: `You have ${user.metrics.length} daily metric${user.metrics.length > 1 ? 's' : ''} to update today: ${user.metrics.map(m => m.title).join(', ')}`,
            relatedEntityType: 'scorecard',
          });
          notificationCount++;
          console.log(`📊 Created notification for user ${user.userName}`);

          // Send email if user has email notifications enabled
          if (user.emailNotificationsEnabled) {
            const emailSent = await sendDailyMetricReminderEmail(
              user.userEmail,
              user.userName,
              user.metrics
            );
            if (emailSent) {
              emailCount++;
            }
          }
        } catch (error) {
          console.error(`❌ Failed to send reminder for user ${user.userId} (${user.userName}):`, error);
          // Log detailed error for debugging
          if (error instanceof Error) {
            console.error(`  Error message: ${error.message}`);
            console.error(`  Stack trace: ${error.stack}`);
          }
        }
      }

      console.log(`📊 Sent ${notificationCount} in-app notifications and ${emailCount} emails`);
    } catch (error) {
      console.error('❌ Error sending daily metric reminders:', error);
      throw error;
    }
  }

  /**
   * Manual trigger for testing purposes
   */
  async triggerManually(): Promise<void> {
    console.log('🔄 Manually triggering daily metric reminder processing...');
    await this.sendDailyMetricReminders();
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
      // Calculate next run time (next 7 AM UTC)
      const now = new Date();
      const nextRun = new Date();
      nextRun.setUTCHours(7, 0, 0, 0);
      
      // If it's already past 7 AM today, schedule for tomorrow
      if (now.getUTCHours() >= 7) {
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
export const metricReminderScheduler = new MetricReminderScheduler();
