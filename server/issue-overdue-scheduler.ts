import * as cron from 'node-cron';
import { eq, and, lt, isNotNull, ne } from 'drizzle-orm';
import { db } from './db';
import { issues, notifications } from '@shared/schema';
import { isWalletPassConfigured, sendPassUpdateNotification } from './wallet-pass-service';

interface OverdueIssue {
  id: string;
  title: string;
  dueDate: Date;
  assigneeId: string;
  priority: string;
}

/**
 * Issue Overdue Scheduler Service
 * 
 * Checks for overdue issues and sends wallet push notifications to assignees.
 * Runs daily at 8:00 AM to alert users of overdue issues.
 */
export class IssueOverdueScheduler {
  private cronJob?: cron.ScheduledTask;
  private isRunning = false;
  private notifiedToday = new Set<string>(); // Track which issues we've notified about today

  constructor() {}

  public initialize() {
    if (this.cronJob) {
      console.log('⚠️ Issue overdue scheduler already initialized');
      return;
    }

    // Schedule to run at 8:00 AM daily
    this.cronJob = cron.schedule('0 8 * * *', async () => {
      try {
        if (this.isRunning) {
          console.log('Issue overdue job already running, skipping...');
          return;
        }

        this.isRunning = true;
        this.notifiedToday.clear(); // Reset daily tracking
        console.log('🔔 Starting issue overdue notification job...');
        await this.processOverdueIssues();
        console.log('✅ Issue overdue notification job completed');
      } catch (error) {
        console.error('❌ Error in issue overdue job:', error);
      } finally {
        this.isRunning = false;
      }
    }, {
      scheduled: false,
      timezone: 'UTC'
    });

    console.log('⚠️ Issue overdue scheduler initialized');
  }

  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob.destroy();
      this.cronJob = undefined;
      console.log('⚠️ Issue overdue scheduler stopped');
    }
  }

  public start(): void {
    if (this.cronJob) {
      this.cronJob.start();
      console.log('🚀 Issue overdue scheduler started - runs daily at 8:00 AM UTC');
    }
  }

  private async processOverdueIssues(): Promise<void> {
    if (!isWalletPassConfigured()) {
      console.log('📲 Wallet not configured, skipping issue overdue notifications');
      return;
    }

    const now = new Date();
    
    // Find all overdue issues that are not resolved or cancelled
    const overdueIssues = await db
      .select({
        id: issues.id,
        title: issues.title,
        dueDate: issues.dueDate,
        assigneeId: issues.assigneeId,
        priority: issues.priority,
      })
      .from(issues)
      .where(
        and(
          isNotNull(issues.dueDate),
          lt(issues.dueDate, now),
          isNotNull(issues.assigneeId),
          ne(issues.status, 'resolved'),
          ne(issues.status, 'cancelled')
        )
      );

    console.log(`📋 Found ${overdueIssues.length} overdue issues`);

    // Group by assignee to avoid spamming
    const issuesByAssignee = new Map<string, OverdueIssue[]>();
    
    for (const issue of overdueIssues) {
      if (!issue.assigneeId || !issue.dueDate) continue;
      
      const existing = issuesByAssignee.get(issue.assigneeId) || [];
      existing.push({
        id: issue.id,
        title: issue.title,
        dueDate: issue.dueDate,
        assigneeId: issue.assigneeId,
        priority: issue.priority || 'medium',
      });
      issuesByAssignee.set(issue.assigneeId, existing);
    }

    // Send wallet notifications to each assignee
    let notificationsSent = 0;
    
    for (const [assigneeId, userIssues] of issuesByAssignee) {
      try {
        // Create in-app notification
        const issueCount = userIssues.length;
        const highPriorityCount = userIssues.filter(i => i.priority === 'high' || i.priority === 'critical').length;
        
        const message = highPriorityCount > 0
          ? `You have ${issueCount} overdue issue${issueCount > 1 ? 's' : ''} (${highPriorityCount} high priority)`
          : `You have ${issueCount} overdue issue${issueCount > 1 ? 's' : ''}`;
        
        // Create notification in database using Drizzle insert
        await db.insert(notifications).values({
          userId: assigneeId,
          type: 'issue_overdue',
          title: 'Overdue Issues',
          message: message,
          relatedEntityType: 'issue',
        });
        
        // Send Apple Wallet push notification
        const walletSent = await sendPassUpdateNotification(assigneeId);
        if (walletSent) {
          notificationsSent++;
          console.log(`📲 Sent overdue issue wallet notification to user ${assigneeId} for ${issueCount} issues`);
        }
      } catch (error) {
        console.error(`Failed to send overdue notification to user ${assigneeId}:`, error);
      }
    }

    console.log(`📲 Sent ${notificationsSent} wallet notifications for overdue issues`);
  }

  /**
   * Run immediately for testing or catch-up
   */
  public async runNow(): Promise<void> {
    if (this.isRunning) {
      console.log('Issue overdue job already running, skipping manual run...');
      return;
    }

    this.isRunning = true;
    try {
      console.log('🔔 Running issue overdue check now...');
      await this.processOverdueIssues();
      console.log('✅ Issue overdue check completed');
    } catch (error) {
      console.error('❌ Error in manual issue overdue run:', error);
    } finally {
      this.isRunning = false;
    }
  }
}

export const issueOverdueScheduler = new IssueOverdueScheduler();
