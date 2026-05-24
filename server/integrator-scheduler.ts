import * as cron from 'node-cron';
import { eq, and } from 'drizzle-orm';
import { db } from './db';
import { users, companies, userCompanies } from '@shared/schema';
import { storage } from './storage';
import { getIntegratorSnapshot } from './integrator-report';
import { sendEmail } from './email';
import { formatInTimeZone } from 'date-fns-tz';

const WEEKLY_REPORT_DAY = 1;
const REPORT_HOUR = 7;

interface AdminUser {
  userId: string;
  userName: string;
  userEmail: string;
  timezone: string;
  companyId: string;
  companyName: string;
  emailNotificationsEnabled: boolean;
}

export class IntegratorScheduler {
  private dailyCronJob?: cron.ScheduledTask;
  private isRunning = false;
  private sentToday = new Set<string>();
  private lastResetDate = '';

  constructor() {}

  public initialize() {
    if (this.dailyCronJob) {
      console.log('🔍 Integrator scheduler already initialized');
      return;
    }

    this.dailyCronJob = cron.schedule('0 * * * *', async () => {
      try {
        if (this.isRunning) {
          console.log('Integrator scheduler job already running, skipping...');
          return;
        }

        this.isRunning = true;
        await this.checkAndSendDigests();
      } catch (error) {
        console.error('❌ Error in integrator scheduler job:', error);
      } finally {
        this.isRunning = false;
      }
    }, {
      scheduled: false,
      timezone: 'UTC'
    });

    console.log('🔍 Integrator scheduler initialized');
  }

  public start(): void {
    if (this.dailyCronJob) {
      this.dailyCronJob.start();
      console.log('🚀 Integrator scheduler started - runs hourly to send daily digests at 7 AM in each org timezone');
    }
  }

  public stop(): void {
    if (this.dailyCronJob) {
      this.dailyCronJob.stop();
      console.log('Integrator scheduler stopped');
    }
  }

  private async checkAndSendDigests() {
    const todayStr = new Date().toISOString().split('T')[0];
    if (this.lastResetDate !== todayStr) {
      this.sentToday.clear();
      this.lastResetDate = todayStr;
    }

    const allCompanies = await db.select().from(companies);

    for (const company of allCompanies) {
      const companyTimezone = company.timezone || 'America/New_York';
      const now = new Date();
      const localTime = formatInTimeZone(now, companyTimezone, 'HH');
      const localHour = parseInt(localTime, 10);

      if (localHour !== REPORT_HOUR) continue;

      const companyKey = `${company.id}-${todayStr}`;
      if (this.sentToday.has(companyKey)) continue;

      try {
        const admins = await this.getCompanyAdmins(company.id, company.name);
        if (admins.length === 0) continue;

        const snapshot = await getIntegratorSnapshot(company.id);
        const raw = snapshot.rawData;

        const hasIssues = raw.totalOverdueTodos > 0 || 
                         raw.totalStaleGoals > 0 || 
                         raw.totalOpenIssues > 0;

        if (!hasIssues) {
          this.sentToday.add(companyKey);
          continue;
        }

        const localDay = parseInt(formatInTimeZone(now, companyTimezone, 'e'), 10);
        const isWeeklyDay = localDay === WEEKLY_REPORT_DAY;

        for (const admin of admins) {
          if (!admin.emailNotificationsEnabled) continue;

          await this.sendDigestNotification(admin, snapshot, isWeeklyDay);
          await this.createInAppNotification(admin, snapshot);
        }

        this.sentToday.add(companyKey);
        console.log(`📊 Integrator digest sent for company: ${company.name}`);
      } catch (error) {
        console.error(`❌ Error sending integrator digest for company ${company.name}:`, error);
      }
    }
  }

  private async getCompanyAdmins(companyId: string, companyName: string): Promise<AdminUser[]> {
    const result = await db
      .select({
        userId: users.id,
        userName: users.name,
        userEmail: users.username,
        timezone: users.timezone,
        emailNotificationsEnabled: users.emailNotificationsEnabled,
        role: userCompanies.role,
      })
      .from(userCompanies)
      .innerJoin(users, eq(users.id, userCompanies.userId))
      .where(eq(userCompanies.companyId, companyId));

    return result
      .filter(r => r.role === 'admin' || r.role === 'super_admin')
      .map(r => ({
        userId: r.userId,
        userName: r.userName,
        userEmail: r.userEmail,
        timezone: r.timezone || 'America/New_York',
        companyId,
        companyName,
        emailNotificationsEnabled: r.emailNotificationsEnabled !== false,
      }));
  }

  private async sendDigestNotification(
    admin: AdminUser,
    snapshot: any,
    isWeekly: boolean
  ) {
    const raw = snapshot.rawData;
    const alerts: string[] = [];
    if (raw.totalOverdueTodos > 0) alerts.push(`${raw.totalOverdueTodos} overdue todo${raw.totalOverdueTodos > 1 ? 's' : ''}`);
    if (raw.totalStaleGoals > 0) alerts.push(`${raw.totalStaleGoals} stale goal${raw.totalStaleGoals > 1 ? 's' : ''}`);
    if (raw.totalOpenIssues > 0) alerts.push(`${raw.totalOpenIssues} open issue${raw.totalOpenIssues > 1 ? 's' : ''}`);

    const subject = isWeekly
      ? `Weekly Integrator Report - ${admin.companyName}`
      : `Daily Health Alert - ${admin.companyName}`;

    const teamBreakdown = snapshot.teamBreakdowns?.map((team: any) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb;">${team.teamName}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${team.overdueTodos}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${team.staleGoals}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${team.openIssues}</td>
      </tr>
    `).join('') || '';

    const completionRate = raw.avgCompletionRate != null ? `${Math.round(raw.avgCompletionRate)}%` : 'N/A';

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #1e40af 0%, #7c3aed 100%); padding: 24px; border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 20px;">🔍 ${subject}</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0 0; font-size: 14px;">Your AI Integrator health check</p>
        </div>
        
        <div style="background: #ffffff; padding: 24px; border: 1px solid #e5e7eb; border-top: none;">
          <h2 style="margin: 0 0 16px 0; font-size: 16px; color: #1f2937;">Attention Needed</h2>
          <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px;">
            ${alerts.map(a => `<span style="background: #fef3c7; color: #92400e; padding: 4px 12px; border-radius: 9999px; font-size: 13px; display: inline-block;">${a}</span>`).join('')}
          </div>

          <div style="background: #f9fafb; padding: 16px; border-radius: 8px; margin-bottom: 20px;">
            <p style="margin: 0; font-size: 14px; color: #6b7280;">7-Day Todo Completion Rate</p>
            <p style="margin: 4px 0 0 0; font-size: 28px; font-weight: bold; color: #1f2937;">${completionRate}</p>
          </div>

          ${teamBreakdown ? `
          <h3 style="margin: 0 0 12px 0; font-size: 14px; color: #6b7280;">Team Breakdown</h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <thead>
              <tr style="background: #f3f4f6;">
                <th style="padding: 8px 12px; text-align: left;">Team</th>
                <th style="padding: 8px 12px; text-align: center;">Overdue</th>
                <th style="padding: 8px 12px; text-align: center;">Stale</th>
                <th style="padding: 8px 12px; text-align: center;">Issues</th>
              </tr>
            </thead>
            <tbody>${teamBreakdown}</tbody>
          </table>
          ` : ''}

          <div style="margin-top: 24px; text-align: center;">
            <a href="https://dayzero.replit.app/integrator" style="background: #1e40af; color: white; padding: 10px 24px; border-radius: 8px; text-decoration: none; font-size: 14px; display: inline-block;">View Full Dashboard</a>
          </div>
        </div>
        
        <div style="padding: 16px; text-align: center; color: #9ca3af; font-size: 12px;">
          <p style="margin: 0;">Day Zero AI Integrator • ${admin.companyName}</p>
        </div>
      </div>
    `;

    await sendEmail({
      to: admin.userEmail,
      subject,
      html,
      text: `${subject}\n\n${alerts.join(', ')}\n\n7-Day Completion Rate: ${completionRate}\n\nView dashboard: https://dayzero.replit.app/integrator`,
    });
  }

  private async createInAppNotification(admin: AdminUser, snapshot: any) {
    const raw = snapshot.rawData;
    const alerts: string[] = [];
    if (raw.totalOverdueTodos > 0) alerts.push(`${raw.totalOverdueTodos} overdue todos`);
    if (raw.totalStaleGoals > 0) alerts.push(`${raw.totalStaleGoals} stale goals`);
    if (raw.totalOpenIssues > 0) alerts.push(`${raw.totalOpenIssues} open issues`);

    await storage.createNotification({
      userId: admin.userId,
      type: 'integrator_alert',
      title: 'Integrator Health Alert',
      message: `Company health check: ${alerts.join(', ')}. Review the Integrator Dashboard for details.`,
      relatedEntityType: 'integrator',
      companyId: admin.companyId,
    });
  }
}

export const integratorScheduler = new IntegratorScheduler();
