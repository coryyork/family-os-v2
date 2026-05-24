import * as cron from 'node-cron';
import { eq, and, lt, or, isNull, sql, inArray, not } from 'drizzle-orm';
import { db } from './db';
import { goals, issues, users, companies, teams, notifications, goalTeams } from '@shared/schema';
import { storage } from './storage';
import { sendStaleUpdateReminderEmail, StaleItemInfo } from './email';
import { formatInTimeZone } from 'date-fns-tz';

const DEFAULT_TIMEZONE = "America/New_York";
const REMINDER_HOUR = 9;
const STALE_THRESHOLD_DAYS = 7;

interface UserStaleItems {
  userId: string;
  userName: string;
  userEmail: string;
  emailNotificationsEnabled: boolean;
  items: StaleItemInfo[];
}

export class StaleUpdateReminderScheduler {
  private cronJob?: cron.ScheduledTask;
  private isRunning = false;

  constructor() {}

  public initialize() {
    if (this.cronJob) {
      console.log('🔔 Stale update reminder scheduler already initialized');
      return;
    }

    this.cronJob = cron.schedule('0 * * * *', async () => {
      try {
        if (this.isRunning) {
          console.log('Stale update reminder job already running, skipping...');
          return;
        }

        this.isRunning = true;
        console.log('🔔 Checking for stale goals and issues...');
        await this.sendTimezoneAwareReminders();
      } catch (error) {
        console.error('❌ Error in stale update reminder job:', error);
      } finally {
        this.isRunning = false;
      }
    }, {
      scheduled: false,
      timezone: 'UTC'
    });

    console.log('🔔 Stale update reminder scheduler initialized');
  }

  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob.destroy();
      this.cronJob = undefined;
      console.log('🔔 Stale update reminder scheduler stopped');
    }
  }

  start() {
    if (this.cronJob) {
      this.cronJob.start();
      console.log('🚀 Stale update reminder scheduler started - runs hourly at :00 to send reminders at 9 AM in each org timezone');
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

  private async getOrganizationsAtReminderTime(): Promise<string[]> {
    const allCompanies = await db.select({
      id: companies.id,
      timezone: companies.timezone,
    }).from(companies);

    const companiesAtReminderTime = allCompanies.filter(company => {
      const tz = company.timezone || DEFAULT_TIMEZONE;
      return this.isReminderTime(tz);
    });

    return companiesAtReminderTime.map(c => c.id);
  }

  private async hasRecentStaleNotification(userId: string, entityId: string, entityType: string): Promise<boolean> {
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

    const existing = await db.select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.type, 'stale_update_reminder'),
          eq(notifications.relatedEntityId, entityId),
          eq(notifications.relatedEntityType, entityType),
          sql`${notifications.createdAt} > ${threeDaysAgo}`
        )
      )
      .limit(1);

    return existing.length > 0;
  }

  private async getStaleItemsForCompanies(companyIds: string[]): Promise<Map<string, UserStaleItems>> {
    if (companyIds.length === 0) return new Map();

    const staleDate = new Date();
    staleDate.setDate(staleDate.getDate() - STALE_THRESHOLD_DAYS);

    const staleGoals = await db
      .select({
        goalId: goals.id,
        goalTitle: goals.title,
        assigneeId: goals.assigneeId,
        updatedAt: goals.updatedAt,
        createdAt: goals.createdAt,
        userName: users.name,
        userEmail: users.username,
        emailNotificationsEnabled: users.emailNotificationsEnabled,
        companyId: teams.companyId,
      })
      .from(goals)
      .innerJoin(goalTeams, eq(goals.id, goalTeams.goalId))
      .innerJoin(teams, eq(goalTeams.teamId, teams.id))
      .innerJoin(users, eq(goals.assigneeId, users.id))
      .where(
        and(
          inArray(teams.companyId, companyIds),
          or(eq(goals.archived, false), isNull(goals.archived)),
          inArray(goals.status, ['on_track', 'off_track']),
          goals.assigneeId !== null ? sql`${goals.assigneeId} IS NOT NULL` : sql`1=0`,
          or(
            and(
              sql`${goals.updatedAt} IS NOT NULL`,
              lt(goals.updatedAt, staleDate)
            ),
            and(
              isNull(goals.updatedAt),
              lt(goals.createdAt, staleDate)
            )
          )
        )
      );

    const staleIssues = await db
      .select({
        issueId: issues.id,
        issueTitle: issues.title,
        assigneeId: issues.assigneeId,
        updatedAt: issues.updatedAt,
        createdAt: issues.createdAt,
        userName: users.name,
        userEmail: users.username,
        emailNotificationsEnabled: users.emailNotificationsEnabled,
        companyId: teams.companyId,
      })
      .from(issues)
      .innerJoin(teams, eq(issues.teamId, teams.id))
      .innerJoin(users, eq(issues.assigneeId, users.id))
      .where(
        and(
          inArray(teams.companyId, companyIds),
          or(eq(issues.archived, false), isNull(issues.archived)),
          inArray(issues.status, ['open', 'in_progress']),
          issues.assigneeId !== null ? sql`${issues.assigneeId} IS NOT NULL` : sql`1=0`,
          or(
            and(
              sql`${issues.updatedAt} IS NOT NULL`,
              lt(issues.updatedAt, staleDate)
            ),
            and(
              isNull(issues.updatedAt),
              lt(issues.createdAt, staleDate)
            )
          )
        )
      );

    const userMap = new Map<string, UserStaleItems>();
    const now = new Date();

    for (const goal of staleGoals) {
      if (!goal.assigneeId) continue;

      const lastUpdate = goal.updatedAt || goal.createdAt;
      const daysSinceUpdate = lastUpdate ? Math.floor((now.getTime() - new Date(lastUpdate).getTime()) / (1000 * 60 * 60 * 24)) : STALE_THRESHOLD_DAYS;

      if (!userMap.has(goal.assigneeId)) {
        userMap.set(goal.assigneeId, {
          userId: goal.assigneeId,
          userName: goal.userName,
          userEmail: goal.userEmail,
          emailNotificationsEnabled: goal.emailNotificationsEnabled ?? true,
          items: [],
        });
      }

      userMap.get(goal.assigneeId)!.items.push({
        id: goal.goalId,
        title: goal.goalTitle,
        type: 'goal',
        daysSinceUpdate,
        companyId: goal.companyId,
      });
    }

    for (const issue of staleIssues) {
      if (!issue.assigneeId) continue;

      const lastUpdate = issue.updatedAt || issue.createdAt;
      const daysSinceUpdate = lastUpdate ? Math.floor((now.getTime() - new Date(lastUpdate).getTime()) / (1000 * 60 * 60 * 24)) : STALE_THRESHOLD_DAYS;

      if (!userMap.has(issue.assigneeId)) {
        userMap.set(issue.assigneeId, {
          userId: issue.assigneeId,
          userName: issue.userName,
          userEmail: issue.userEmail,
          emailNotificationsEnabled: issue.emailNotificationsEnabled ?? true,
          items: [],
        });
      }

      userMap.get(issue.assigneeId)!.items.push({
        id: issue.issueId,
        title: issue.issueTitle,
        type: 'issue',
        daysSinceUpdate,
        companyId: issue.companyId,
      });
    }

    return userMap;
  }

  private async sendTimezoneAwareReminders(): Promise<void> {
    try {
      const companyIdsAtReminderTime = await this.getOrganizationsAtReminderTime();

      if (companyIdsAtReminderTime.length === 0) {
        console.log('🔔 No organizations currently at 9 AM reminder time');
        return;
      }

      console.log(`🔔 Found ${companyIdsAtReminderTime.length} organizations at 9 AM reminder time`);

      const userStaleMap = await this.getStaleItemsForCompanies(companyIdsAtReminderTime);

      if (userStaleMap.size === 0) {
        console.log('🔔 No stale items found');
        return;
      }

      console.log(`🔔 Found ${userStaleMap.size} users with stale items`);

      let notificationCount = 0;
      let emailCount = 0;

      for (const [userId, userData] of userStaleMap) {
        try {
          const newItems: StaleItemInfo[] = [];

          for (const item of userData.items) {
            const alreadyNotified = await this.hasRecentStaleNotification(userId, item.id, item.type);
            if (!alreadyNotified) {
              newItems.push(item);
            }
          }

          if (newItems.length === 0) {
            continue;
          }

          for (const item of newItems) {
            await storage.createNotification({
              userId,
              type: 'stale_update_reminder',
              title: `${item.type === 'goal' ? 'Goal' : 'Issue'} needs attention`,
              message: `"${item.title}" hasn't been updated in ${item.daysSinceUpdate} days. Please review and update it.`,
              relatedEntityId: item.id,
              relatedEntityType: item.type,
              companyId: item.companyId ?? null,
            });
            notificationCount++;
          }

          if (userData.emailNotificationsEnabled) {
            const emailSent = await sendStaleUpdateReminderEmail(
              userData.userEmail,
              userData.userName,
              newItems
            );
            if (emailSent) {
              emailCount++;
              console.log(`📧 Sent stale reminder email to ${userData.userName} for ${newItems.length} items`);
            }
          }
        } catch (error) {
          console.error(`❌ Error sending stale reminders for user ${userData.userName}:`, error);
        }
      }

      console.log(`🔔 Stale update reminders complete: ${notificationCount} notifications, ${emailCount} emails sent`);
    } catch (error) {
      console.error('❌ Error in stale update reminder process:', error);
    }
  }
}

export const staleUpdateReminderScheduler = new StaleUpdateReminderScheduler();
