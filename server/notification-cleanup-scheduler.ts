import * as cron from 'node-cron';
import { storage } from './storage';

/**
 * Retention thresholds for old notifications.
 * Centralized here so they're easy to tune. Unread notifications are NEVER
 * auto-deleted regardless of age.
 */
export const NOTIFICATION_RETENTION = {
  archivedOlderThanDays: 90,
  readOlderThanDays: 180,
} as const;

const CLEANUP_CRON = '15 3 * * *';

export class NotificationCleanupScheduler {
  private cronJob?: cron.ScheduledTask;
  private isRunning = false;

  public initialize() {
    if (this.cronJob) {
      console.log('🧹 Notification cleanup scheduler already initialized');
      return;
    }

    this.cronJob = cron.schedule(CLEANUP_CRON, async () => {
      await this.runCleanup();
    }, {
      scheduled: false,
      timezone: 'UTC',
    });

    console.log('🧹 Notification cleanup scheduler initialized');
  }

  public start() {
    if (this.cronJob) {
      this.cronJob.start();
      console.log(
        `🧹 Notification cleanup scheduler started - runs daily (UTC) at ${CLEANUP_CRON}; ` +
        `archived > ${NOTIFICATION_RETENTION.archivedOlderThanDays}d, ` +
        `read > ${NOTIFICATION_RETENTION.readOlderThanDays}d`,
      );
    }
  }

  public stop() {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob.destroy();
      this.cronJob = undefined;
      console.log('🧹 Notification cleanup scheduler stopped');
    }
  }

  public async runCleanup(): Promise<void> {
    if (this.isRunning) {
      console.log('🧹 Notification cleanup already running, skipping...');
      return;
    }
    this.isRunning = true;
    try {
      const result = await storage.deleteOldNotifications(NOTIFICATION_RETENTION);
      console.log(
        `🧹 Notification cleanup complete: deleted ${result.archivedDeleted} archived ` +
        `(>${NOTIFICATION_RETENTION.archivedOlderThanDays}d) and ${result.readDeleted} read ` +
        `(>${NOTIFICATION_RETENTION.readOlderThanDays}d) notifications`,
      );
    } catch (error) {
      console.error('❌ Error during notification cleanup:', error);
    } finally {
      this.isRunning = false;
    }
  }
}

export const notificationCleanupScheduler = new NotificationCleanupScheduler();
