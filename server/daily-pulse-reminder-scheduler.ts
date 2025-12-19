import * as cron from 'node-cron';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { users, companies, userCompanies } from '@shared/schema';
import { sendDailyPulseReminderEmail } from './email';
import { formatInTimeZone } from 'date-fns-tz';

const DEFAULT_TIMEZONE = "America/New_York";
const REMINDER_HOUR = 8;

interface UserForReminder {
  userId: string;
  userName: string;
  userEmail: string;
  emailNotificationsEnabled: boolean;
  timezone: string;
  companyId: string;
  companyName: string;
}

export class DailyPulseReminderScheduler {
  private cronJob?: cron.ScheduledTask;
  private isRunning = false;
  private sentToday = new Set<string>();
  private lastResetDate = '';

  constructor() {}

  public initialize() {
    if (this.cronJob) {
      console.log('📅 Daily pulse reminder scheduler already initialized');
      return;
    }

    this.cronJob = cron.schedule('0 * * * *', async () => {
      try {
        if (this.isRunning) {
          console.log('Daily pulse reminder job already running, skipping...');
          return;
        }

        this.isRunning = true;
        console.log('📅 Checking for users due for daily pulse reminders...');
        await this.sendTimezoneAwareReminders();
      } catch (error) {
        console.error('❌ Error in daily pulse reminder job:', error);
      } finally {
        this.isRunning = false;
      }
    }, {
      scheduled: false,
      timezone: 'UTC'
    });

    console.log('📅 Daily pulse reminder scheduler initialized');
  }

  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob.destroy();
      this.cronJob = undefined;
      console.log('📅 Daily pulse reminder scheduler stopped');
    }
  }

  start() {
    if (this.cronJob) {
      this.cronJob.start();
      console.log('🚀 Daily pulse reminder scheduler started - runs hourly at :00 to send reminders at 8 AM in each user timezone (Mon-Fri)');
    }
  }

  private isWorkday(timezone: string): boolean {
    try {
      const now = new Date();
      const dayOfWeek = parseInt(formatInTimeZone(now, timezone, 'i'), 10);
      return dayOfWeek >= 1 && dayOfWeek <= 5;
    } catch (error) {
      const now = new Date();
      const dayOfWeek = parseInt(formatInTimeZone(now, DEFAULT_TIMEZONE, 'i'), 10);
      return dayOfWeek >= 1 && dayOfWeek <= 5;
    }
  }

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

  private resetDailyTracking(): void {
    const today = new Date().toISOString().split('T')[0];
    if (this.lastResetDate !== today) {
      this.sentToday.clear();
      this.lastResetDate = today;
      console.log('📅 Reset daily pulse reminder tracking for new day');
    }
  }

  private async getUsersForReminders(): Promise<UserForReminder[]> {
    const allUsers = await db
      .select({
        userId: users.id,
        userName: users.name,
        userEmail: users.username,
        emailNotificationsEnabled: users.emailNotificationsEnabled,
        userTimezone: users.timezone,
        companyId: userCompanies.companyId,
        companyName: companies.name,
        companyTimezone: companies.timezone,
      })
      .from(users)
      .innerJoin(userCompanies, eq(users.id, userCompanies.userId))
      .innerJoin(companies, eq(userCompanies.companyId, companies.id))
      .where(eq(users.emailNotificationsEnabled, true));

    console.log(`📅 [DEBUG] Found ${allUsers.length} users with email notifications enabled`);
    
    const now = new Date();
    console.log(`📅 [DEBUG] Current UTC time: ${now.toISOString()}`);
    
    const eligibleUsers: UserForReminder[] = [];
    let skippedNotWorkday = 0;
    let skippedNotReminderTime = 0;
    let skippedAlreadySent = 0;

    for (const user of allUsers) {
      const effectiveTimezone = user.userTimezone || user.companyTimezone || DEFAULT_TIMEZONE;
      const hourInTimezone = parseInt(formatInTimeZone(now, effectiveTimezone, 'H'), 10);
      const dayOfWeek = parseInt(formatInTimeZone(now, effectiveTimezone, 'i'), 10);
      
      if (!this.isWorkday(effectiveTimezone)) {
        skippedNotWorkday++;
        continue;
      }
      
      if (!this.isReminderTime(effectiveTimezone)) {
        skippedNotReminderTime++;
        continue;
      }

      const uniqueKey = `${user.userId}-${user.companyId}`;
      if (this.sentToday.has(uniqueKey)) {
        skippedAlreadySent++;
        continue;
      }

      console.log(`📅 [DEBUG] User ${user.userName} eligible: tz=${effectiveTimezone}, hour=${hourInTimezone}, day=${dayOfWeek}`);
      
      eligibleUsers.push({
        userId: user.userId,
        userName: user.userName,
        userEmail: user.userEmail,
        emailNotificationsEnabled: user.emailNotificationsEnabled ?? true,
        timezone: effectiveTimezone,
        companyId: user.companyId,
        companyName: user.companyName,
      });
    }

    console.log(`📅 [DEBUG] Filter results: eligible=${eligibleUsers.length}, skippedNotWorkday=${skippedNotWorkday}, skippedNotReminderTime=${skippedNotReminderTime}, skippedAlreadySent=${skippedAlreadySent}`);
    
    return eligibleUsers;
  }

  private async sendTimezoneAwareReminders(): Promise<void> {
    try {
      this.resetDailyTracking();
      
      const eligibleUsers = await this.getUsersForReminders();
      
      if (eligibleUsers.length === 0) {
        console.log('📅 No users currently at 8 AM reminder time on a workday');
        return;
      }

      console.log(`📅 Found ${eligibleUsers.length} users at 8 AM for daily pulse reminders`);

      let emailCount = 0;

      for (const user of eligibleUsers) {
        try {
          const emailSent = await sendDailyPulseReminderEmail(
            user.userEmail,
            user.userName,
            user.companyName
          );
          
          if (emailSent) {
            emailCount++;
            this.sentToday.add(`${user.userId}-${user.companyId}`);
            console.log(`📅 Sent daily pulse reminder to ${user.userName} (${user.timezone})`);
          }
        } catch (error) {
          console.error(`❌ Failed to send daily pulse reminder for user ${user.userId}:`, error);
        }
      }

      console.log(`📅 Sent ${emailCount} daily pulse reminder emails`);
    } catch (error) {
      console.error('❌ Error sending daily pulse reminders:', error);
      throw error;
    }
  }

  async triggerManually(): Promise<void> {
    console.log('🔄 Manually triggering daily pulse reminders for ALL eligible users...');
    
    const allUsers = await db
      .select({
        userId: users.id,
        userName: users.name,
        userEmail: users.username,
        emailNotificationsEnabled: users.emailNotificationsEnabled,
        userTimezone: users.timezone,
        companyId: userCompanies.companyId,
        companyName: companies.name,
        companyTimezone: companies.timezone,
      })
      .from(users)
      .innerJoin(userCompanies, eq(users.id, userCompanies.userId))
      .innerJoin(companies, eq(userCompanies.companyId, companies.id))
      .where(eq(users.emailNotificationsEnabled, true));

    console.log(`📅 Found ${allUsers.length} users with email notifications enabled`);

    let emailCount = 0;

    for (const user of allUsers) {
      try {
        const effectiveTimezone = user.userTimezone || user.companyTimezone || DEFAULT_TIMEZONE;
        
        const emailSent = await sendDailyPulseReminderEmail(
          user.userEmail,
          user.userName,
          user.companyName
        );
        
        if (emailSent) {
          emailCount++;
        }
      } catch (error) {
        console.error(`❌ Failed to send reminder for user ${user.userId}:`, error);
      }
    }

    console.log(`📅 Manual trigger: Sent ${emailCount} daily pulse reminder emails`);
  }

  async sendTestEmail(userEmail: string, userName: string, companyName: string): Promise<boolean> {
    console.log(`🧪 Sending test daily pulse email to ${userEmail}...`);
    
    try {
      const result = await sendDailyPulseReminderEmail(userEmail, userName, companyName);
      console.log(`🧪 Test email to ${userEmail}: ${result ? 'SUCCESS' : 'FAILED'}`);
      return result;
    } catch (error) {
      console.error(`❌ Test email to ${userEmail} failed:`, error);
      return false;
    }
  }

  getStatus(): { isScheduled: boolean; isRunning: boolean; schedule: string } {
    return {
      isScheduled: this.cronJob !== undefined,
      isRunning: this.isRunning,
      schedule: 'Runs hourly to send daily pulse reminders at 8 AM in each user\'s timezone (Mon-Fri)',
    };
  }
}

export const dailyPulseReminderScheduler = new DailyPulseReminderScheduler();
