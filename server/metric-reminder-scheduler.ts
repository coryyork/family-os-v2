import * as cron from 'node-cron';
import { eq, and, inArray } from 'drizzle-orm';
import { db } from './db';
import { scorecardLineItems, users, companies, teams } from '@shared/schema';
import { storage } from './storage';
import { sendDailyMetricReminderEmail } from './email';
import { formatInTimeZone } from 'date-fns-tz';

const DEFAULT_TIMEZONE = "America/New_York";
const REMINDER_HOUR = 7; // 7 AM in each org's timezone

interface UserDailyMetrics {
  userId: string;
  userName: string;
  userEmail: string;
  emailNotificationsEnabled: boolean;
  companyId: string;
  companyTimezone: string;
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
 * 
 * TIMEZONE-AWARE: Runs hourly and sends reminders at 7 AM in each organization's timezone.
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

    // Schedule to run hourly at :00 to check each org's timezone
    // This allows us to send reminders at 7 AM in each organization's local timezone
    this.cronJob = cron.schedule('0 * * * *', async () => {
      try {
        if (this.isRunning) {
          console.log('Metric reminder job already running, skipping...');
          return;
        }

        this.isRunning = true;
        console.log('📊 Checking for organizations due for metric reminders...');
        await this.sendTimezoneAwareReminders();
      } catch (error) {
        console.error('❌ Error in daily metric reminder job:', error);
      } finally {
        this.isRunning = false;
      }
    }, {
      scheduled: false, // Don't start immediately - will be started explicitly
      timezone: 'UTC'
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
      console.log('🚀 Metric reminder scheduler started - runs hourly at :00 to send reminders at 7 AM in each org timezone');
    }
  }

  /**
   * Check if it's currently the reminder hour (7 AM) in the given timezone
   */
  private isReminderTime(timezone: string): boolean {
    try {
      const now = new Date();
      const hourInTimezone = parseInt(formatInTimeZone(now, timezone, 'H'), 10);
      return hourInTimezone === REMINDER_HOUR;
    } catch (error) {
      console.error(`Invalid timezone ${timezone}, using default:`, error);
      const now = new Date();
      const hourInDefault = parseInt(formatInTimeZone(now, DEFAULT_TIMEZONE, 'H'), 10);
      return hourInDefault === REMINDER_HOUR;
    }
  }

  /**
   * Get all unique organization timezones
   */
  private async getOrganizationsAtReminderTime(): Promise<string[]> {
    const allCompanies = await db.select({
      id: companies.id,
      timezone: companies.timezone,
    }).from(companies);

    // Filter to only companies where it's currently 7 AM
    const companiesAtReminderTime = allCompanies.filter(company => {
      const tz = company.timezone || DEFAULT_TIMEZONE;
      return this.isReminderTime(tz);
    });

    return companiesAtReminderTime.map(c => c.id);
  }

  /**
   * Get users who own daily metrics for specific companies, grouped by (user, company)
   * This ensures proper tenant isolation - a user who owns metrics in multiple companies
   * will only receive reminders for the company that is currently at 7 AM
   */
  private async getUsersWithDailyMetricsForCompanies(companyIds: string[]): Promise<UserDailyMetrics[]> {
    if (companyIds.length === 0) {
      return [];
    }

    // Query all active daily scorecard line items with their owners for the specified companies
    // IMPORTANT: Filter by teams.companyId (not users.companyId) to ensure proper tenant isolation
    // This ensures we only get metrics that belong to teams in the target companies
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
        teamCompanyId: teams.companyId,
        companyTimezone: companies.timezone,
      })
      .from(scorecardLineItems)
      .innerJoin(teams, eq(scorecardLineItems.teamId, teams.id))
      .innerJoin(users, eq(scorecardLineItems.ownerId, users.id))
      .innerJoin(companies, eq(teams.companyId, companies.id))
      .where(
        and(
          eq(scorecardLineItems.periodInterval, 'daily'),
          eq(scorecardLineItems.isActive, true),
          inArray(teams.companyId, companyIds)
        )
      );

    // Group metrics by (user, company) to handle multi-company users correctly
    // Key: `${userId}-${companyId}` to ensure each user-company combination is separate
    const userCompanyMetricsMap = new Map<string, UserDailyMetrics>();

    for (const metric of dailyMetrics) {
      const key = `${metric.ownerId}-${metric.teamCompanyId}`;
      
      if (!userCompanyMetricsMap.has(key)) {
        userCompanyMetricsMap.set(key, {
          userId: metric.ownerId,
          userName: metric.ownerName,
          userEmail: metric.ownerEmail,
          emailNotificationsEnabled: metric.emailNotificationsEnabled ?? true,
          companyId: metric.teamCompanyId,
          companyTimezone: metric.companyTimezone || DEFAULT_TIMEZONE,
          metrics: [],
        });
      }

      userCompanyMetricsMap.get(key)!.metrics.push({
        id: metric.metricId,
        title: metric.metricTitle,
        description: metric.metricDescription,
        teamId: metric.teamId,
      });
    }

    return Array.from(userCompanyMetricsMap.values());
  }

  /**
   * Send timezone-aware reminders
   * Checks which organizations are currently at 7 AM and sends reminders to users in those orgs
   */
  private async sendTimezoneAwareReminders(): Promise<void> {
    try {
      // Find organizations where it's currently 7 AM
      const companyIdsAtReminderTime = await this.getOrganizationsAtReminderTime();
      
      if (companyIdsAtReminderTime.length === 0) {
        console.log('📊 No organizations currently at 7 AM reminder time');
        return;
      }

      console.log(`📊 Found ${companyIdsAtReminderTime.length} organizations at 7 AM reminder time`);

      // Get users with daily metrics in those organizations
      const usersWithMetrics = await this.getUsersWithDailyMetricsForCompanies(companyIdsAtReminderTime);

      console.log(`📊 Found ${usersWithMetrics.length} users with daily metrics to remind`);

      if (usersWithMetrics.length === 0) {
        return;
      }

      let notificationCount = 0;
      let emailCount = 0;

      for (const user of usersWithMetrics) {
        try {
          // Create in-app notification
          await storage.createNotification({
            userId: user.userId,
            type: 'metric_reminder',
            title: 'Daily Metrics Reminder',
            message: `You have ${user.metrics.length} daily metric${user.metrics.length > 1 ? 's' : ''} to update today: ${user.metrics.map(m => m.title).join(', ')}`,
            relatedEntityType: 'scorecard',
            companyId: user.companyId,
          });
          notificationCount++;
          console.log(`📊 Created notification for user ${user.userName} (${user.companyTimezone})`);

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
   * Manual trigger for testing purposes - sends to ALL users with daily metrics
   */
  async triggerManually(): Promise<void> {
    console.log('🔄 Manually triggering daily metric reminder processing for ALL users...');
    
    // Get all companies
    const allCompanies = await db.select({ id: companies.id }).from(companies);
    const allCompanyIds = allCompanies.map(c => c.id);
    
    const usersWithMetrics = await this.getUsersWithDailyMetricsForCompanies(allCompanyIds);
    
    console.log(`📊 Found ${usersWithMetrics.length} users with daily metrics`);

    let notificationCount = 0;
    let emailCount = 0;

    for (const user of usersWithMetrics) {
      try {
        await storage.createNotification({
          userId: user.userId,
          type: 'metric_reminder',
          title: 'Daily Metrics Reminder',
          message: `You have ${user.metrics.length} daily metric${user.metrics.length > 1 ? 's' : ''} to update today: ${user.metrics.map(m => m.title).join(', ')}`,
          relatedEntityType: 'scorecard',
          companyId: user.companyId,
        });
        notificationCount++;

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
        console.error(`❌ Failed to send reminder for user ${user.userId}:`, error);
      }
    }

    console.log(`📊 Manual trigger: Sent ${notificationCount} notifications and ${emailCount} emails`);
  }

  /**
   * Get scheduler status
   */
  getStatus(): { isScheduled: boolean; isRunning: boolean; schedule: string } {
    return {
      isScheduled: this.cronJob !== undefined,
      isRunning: this.isRunning,
      schedule: 'Runs hourly to send reminders at 7 AM in each organization\'s timezone',
    };
  }
}

// Create and export a singleton instance
export const metricReminderScheduler = new MetricReminderScheduler();
