import { storage } from "./storage";
import { sendEmail, sendRaciAssignmentChangeEmail } from "./email";

interface NotifyFollowersParams {
  entityType: 'todo' | 'issue' | 'goal' | 'metric';
  entityId: string;
  entityTitle: string;
  action: 'updated' | 'commented' | 'status_changed' | 'assigned' | 'completed' | 'created';
  actorName: string;
  actorId: string;
  details?: string;
  excludeUserIds?: string[];
  companyId?: string | null;
}

const entityTypeLabels: Record<string, string> = {
  todo: 'Todo',
  issue: 'Issue',
  goal: 'Goal',
  metric: 'Metric',
};

const actionLabels: Record<string, string> = {
  updated: 'updated',
  commented: 'left a comment on',
  status_changed: 'changed the status of',
  assigned: 'assigned',
  completed: 'completed',
  created: 'created',
};

export async function notifyFollowers(params: NotifyFollowersParams): Promise<{ notified: number; emailed: number }> {
  const { entityType, entityId, entityTitle, action, actorName, actorId, details, excludeUserIds = [], companyId } = params;
  
  try {
    const followersData = await storage.getFollowers(entityType, entityId);

    const followersToNotify = followersData.filter(
      f => f.userId !== actorId && !excludeUserIds.includes(f.userId)
    );

    if (followersToNotify.length === 0) {
      return { notified: 0, emailed: 0 };
    }
    
    const entityLabel = entityTypeLabels[entityType] || entityType;
    const actionLabel = actionLabels[action] || action;
    const title = `${actorName} ${actionLabel} a ${entityLabel} you follow`;
    const message = details 
      ? `${entityTitle}: ${details}`
      : entityTitle;
    
    let notified = 0;
    let emailed = 0;
    
    for (const follower of followersToNotify) {
      try {
        await storage.createNotification({
          userId: follower.userId,
          type: `${entityType}_${action}`,
          title,
          message,
          relatedEntityId: entityId,
          relatedEntityType: entityType,
          read: false,
          companyId: companyId ?? null,
        });
        notified++;
        
        if (follower.user.email && follower.user.emailNotificationsEnabled !== false) {
          const emailSent = await sendFollowerNotificationEmail({
            toEmail: follower.user.email,
            toName: follower.user.name || 'User',
            entityType: entityLabel,
            entityTitle,
            action: actionLabel,
            actorName,
            details,
          });
          if (emailSent) {
            emailed++;
          }
        }
      } catch (error) {
        console.error(`Failed to notify follower ${follower.userId}:`, error);
      }
    }
    
    console.log(`📢 Notified ${notified} followers, ${emailed} emails sent for ${entityType} ${entityId}`);
    return { notified, emailed };
  } catch (error) {
    console.error(`Error notifying followers for ${entityType} ${entityId}:`, error);
    return { notified: 0, emailed: 0 };
  }
}

interface NotifyIssueRaciParams {
  issueId: string;
  issueTitle: string;
  action: 'updated' | 'commented' | 'status_changed' | 'completed';
  actorName: string;
  actorId: string;
  details?: string;
  excludeUserIds?: string[];
  companyId?: string | null;
}

const raciRoleLabels: Record<string, string> = {
  responsible: 'Responsible',
  accountable: 'Accountable',
  consulted: 'Consulted',
  informed: 'Informed',
};

/**
 * Notify users on an issue's RACI list (Responsible / Accountable / Consulted / Informed)
 * when the issue changes. Mirrors the follower notification format but is keyed off the
 * issueRaciAssignments table instead of the followers table.
 *
 * Returns the user IDs that were notified, so callers can pass them as excludeUserIds to
 * notifyFollowers to avoid duplicate notifications.
 */
export async function notifyIssueRaciAssignees(
  params: NotifyIssueRaciParams,
): Promise<{ notified: number; emailed: number; notifiedUserIds: string[] }> {
  const {
    issueId,
    issueTitle,
    action,
    actorName,
    actorId,
    details,
    excludeUserIds = [],
    companyId,
  } = params;

  const notifiedUserIds: string[] = [];

  try {
    const { storage } = await import('./storage');
    const assignments = await storage.getIssueRaciAssignments(issueId);

    // Group roles per user so each person is notified once with all their roles listed.
    const userRoleMap = new Map<string, { role: string; user: any }[]>();
    for (const a of assignments) {
      if (!a?.userId || !a?.user) continue;
      if (a.userId === actorId) continue;
      if (excludeUserIds.includes(a.userId)) continue;
      const existing = userRoleMap.get(a.userId) || [];
      existing.push({ role: a.role, user: a.user });
      userRoleMap.set(a.userId, existing);
    }

    if (userRoleMap.size === 0) {
      return { notified: 0, emailed: 0, notifiedUserIds };
    }

    const actionLabel = actionLabels[action] || action;
    let notified = 0;
    let emailed = 0;

    for (const [userId, entries] of Array.from(userRoleMap.entries())) {
      const user = entries[0].user;
      const rolesLabel = entries
        .map((e) => raciRoleLabels[e.role] || e.role)
        .join(' / ');
      const title = `${actorName} ${actionLabel} an issue (you are ${rolesLabel})`;
      const message = details ? `${issueTitle}: ${details}` : issueTitle;

      try {
        await storage.createNotification({
          userId,
          type: `issue_${action}`,
          title,
          message,
          relatedEntityId: issueId,
          relatedEntityType: 'issue',
          read: false,
          companyId: companyId ?? null,
        });
        notified++;
        notifiedUserIds.push(userId);

        const fullUser = await storage.getUser(userId);
        const email = fullUser?.username || user.email;
        if (email && fullUser?.emailNotificationsEnabled !== false) {
          const emailSent = await sendFollowerNotificationEmail({
            toEmail: email,
            toName: fullUser?.name || user.name || 'User',
            entityType: `Issue (you are ${rolesLabel})`,
            entityTitle: issueTitle,
            action: actionLabel,
            actorName,
            details,
          });
          if (emailSent) emailed++;
        }
      } catch (err) {
        console.error(`Failed to notify RACI assignee ${userId} on issue ${issueId}:`, err);
      }
    }

    console.log(
      `📢 RACI: Notified ${notified} assignees, ${emailed} emails sent for issue ${issueId}`,
    );
    return { notified, emailed, notifiedUserIds };
  } catch (error) {
    console.error(`Error notifying RACI assignees for issue ${issueId}:`, error);
    return { notified: 0, emailed: 0, notifiedUserIds };
  }
}

interface NotifyGoalRaciParams {
  goalId: string;
  goalTitle: string;
  action: 'updated' | 'commented' | 'status_changed' | 'completed';
  actorName: string;
  actorId: string;
  details?: string;
  excludeUserIds?: string[];
  companyId?: string | null;
}

/**
 * Notify users on a goal's RACI list (Responsible / Accountable / Consulted / Informed)
 * when the goal changes. Mirrors notifyIssueRaciAssignees but keyed off
 * goalRaciAssignments.
 *
 * Returns the user IDs that were notified, so callers can pass them as excludeUserIds to
 * notifyFollowers to avoid duplicate notifications.
 */
export async function notifyGoalRaciAssignees(
  params: NotifyGoalRaciParams,
): Promise<{ notified: number; emailed: number; notifiedUserIds: string[] }> {
  const {
    goalId,
    goalTitle,
    action,
    actorName,
    actorId,
    details,
    excludeUserIds = [],
    companyId,
  } = params;

  const notifiedUserIds: string[] = [];

  try {
    const { storage } = await import('./storage');
    const assignments = await storage.getGoalRaciAssignments(goalId);

    // Group roles per user so each person is notified once with all their roles listed.
    const userRoleMap = new Map<string, { role: string; user: any }[]>();
    for (const a of assignments) {
      if (!a?.userId || !a?.user) continue;
      if (a.userId === actorId) continue;
      if (excludeUserIds.includes(a.userId)) continue;
      const existing = userRoleMap.get(a.userId) || [];
      existing.push({ role: a.role, user: a.user });
      userRoleMap.set(a.userId, existing);
    }

    if (userRoleMap.size === 0) {
      return { notified: 0, emailed: 0, notifiedUserIds };
    }

    const actionLabel = actionLabels[action] || action;
    let notified = 0;
    let emailed = 0;

    for (const [userId, entries] of Array.from(userRoleMap.entries())) {
      const user = entries[0].user;
      const rolesLabel = entries
        .map((e) => raciRoleLabels[e.role] || e.role)
        .join(' / ');
      const title = `${actorName} ${actionLabel} a goal (you are ${rolesLabel})`;
      const message = details ? `${goalTitle}: ${details}` : goalTitle;

      try {
        await storage.createNotification({
          userId,
          type: `goal_${action}`,
          title,
          message,
          relatedEntityId: goalId,
          relatedEntityType: 'goal',
          read: false,
          companyId: companyId ?? null,
        });
        notified++;
        notifiedUserIds.push(userId);

        const fullUser = await storage.getUser(userId);
        const email = fullUser?.username || user.email;
        if (email && fullUser?.emailNotificationsEnabled !== false) {
          const emailSent = await sendFollowerNotificationEmail({
            toEmail: email,
            toName: fullUser?.name || user.name || 'User',
            entityType: `Goal (you are ${rolesLabel})`,
            entityTitle: goalTitle,
            action: actionLabel,
            actorName,
            details,
          });
          if (emailSent) emailed++;
        }
      } catch (err) {
        console.error(`Failed to notify RACI assignee ${userId} on goal ${goalId}:`, err);
      }
    }

    console.log(
      `📢 RACI: Notified ${notified} assignees, ${emailed} emails sent for goal ${goalId}`,
    );
    return { notified, emailed, notifiedUserIds };
  } catch (error) {
    console.error(`Error notifying RACI assignees for goal ${goalId}:`, error);
    return { notified: 0, emailed: 0, notifiedUserIds };
  }
}

interface NotifyRaciAssignmentChangeParams {
  entityType: 'goal' | 'issue';
  entityId: string;
  entityTitle: string;
  change: 'added' | 'removed';
  role: string;
  targetUserId: string;
  actorId: string;
  actorName: string;
  companyId?: string | null;
}

/**
 * Notify a single user when they are added to or removed from an entity's RACI
 * list (Responsible / Accountable / Consulted / Informed). Always sends an
 * in-app notification; sends an email (respecting the recipient's preferences)
 * for both changes. Self-changes (actor == target) are skipped. Never throws —
 * failures are logged so they cannot block the originating request.
 */
export async function notifyRaciAssignmentChange(
  params: NotifyRaciAssignmentChangeParams,
): Promise<void> {
  const {
    entityType,
    entityId,
    entityTitle,
    change,
    role,
    targetUserId,
    actorId,
    actorName,
    companyId,
  } = params;

  if (!targetUserId || targetUserId === actorId) return;

  const roleLabel = raciRoleLabels[role] || role;
  const entityLabel = entityType === 'goal' ? 'goal' : 'issue';
  const title =
    change === 'added'
      ? `${actorName} added you as ${roleLabel}`
      : `${actorName} removed you as ${roleLabel}`;
  const message =
    change === 'added'
      ? `You were added as ${roleLabel} on ${entityLabel} "${entityTitle}"`
      : `You were removed as ${roleLabel} from ${entityLabel} "${entityTitle}"`;

  try {
    await storage.createNotification({
      userId: targetUserId,
      type: `${entityType}_raci_${change}`,
      title,
      message,
      relatedEntityId: entityId,
      relatedEntityType: entityType,
      read: false,
      companyId: companyId ?? null,
    });
  } catch (err) {
    console.error(
      `Failed to create RACI ${change} notification for user ${targetUserId} on ${entityType} ${entityId}:`,
      err,
    );
  }

  try {
    const recipient = await storage.getUser(targetUserId);
    const email = recipient?.username;
    if (email && recipient?.emailNotificationsEnabled !== false) {
      await sendRaciAssignmentChangeEmail(
        email,
        recipient?.name || 'User',
        actorName,
        entityType,
        entityTitle,
        entityId,
        roleLabel,
        change,
      );
    }
  } catch (err) {
    console.error(
      `Failed to send RACI ${change} email for user ${targetUserId} on ${entityType} ${entityId}:`,
      err,
    );
  }
}

interface FollowerEmailParams {
  toEmail: string;
  toName: string;
  entityType: string;
  entityTitle: string;
  action: string;
  actorName: string;
  details?: string;
}

async function sendFollowerNotificationEmail(params: FollowerEmailParams): Promise<boolean> {
  const { toEmail, toName, entityType, entityTitle, action, actorName, details } = params;
  
  const subject = `${actorName} ${action} a ${entityType} you follow`;
  
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f9fafb;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <tr>
          <td style="padding: 32px 24px;">
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${toName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${actorName}</strong> ${action} a ${entityType} you're following:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #0ea5e9; border-radius: 4px;">
                  <p style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">${entityTitle}</p>
                  ${details ? `<p style="margin: 8px 0 0 0; font-size: 14px; color: #6b7280;">${details}</p>` : ''}
                </td>
              </tr>
            </table>
            
            <p style="margin: 0 0 24px 0; font-size: 14px; color: #6b7280;">
              Log in to DayZero to see the full details.
            </p>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you're following this ${entityType.toLowerCase()}.<br>
              Unfollow this item to stop receiving updates.
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  
  const textContent = `Hi ${toName},

${actorName} ${action} a ${entityType} you're following:

"${entityTitle}"

${details ? `Details: ${details}` : ''}

Log in to DayZero to see the full details.

---
You received this email because you're following this ${entityType.toLowerCase()}.
Unfollow this item to stop receiving updates.`;
  
  try {
    return await sendEmail({
      to: toEmail,
      subject,
      html: htmlContent,
      text: textContent,
    });
  } catch (error) {
    console.error(`Failed to send follower notification email to ${toEmail}:`, error);
    return false;
  }
}
