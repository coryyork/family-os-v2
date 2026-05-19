import { storage } from "./storage";
import { sendEmail } from "./email";

interface NotifyFollowersParams {
  entityType: 'todo' | 'issue' | 'goal' | 'metric';
  entityId: string;
  entityTitle: string;
  action: 'updated' | 'commented' | 'status_changed' | 'assigned' | 'completed' | 'created';
  actorName: string;
  actorId: string;
  details?: string;
  excludeUserIds?: string[];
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
  const { entityType, entityId, entityTitle, action, actorName, actorId, details, excludeUserIds = [] } = params;
  
  try {
    const followersData = await storage.getFollowers(entityType, entityId);

    // Expand recipients to include goal collaborators for goal/todo/issue events.
    // Collaborators are added when the entity is a goal they collaborate on, or a
    // todo/issue linked to such a goal. Dedupe against existing followers/excludes.
    const followerUserIds = new Set(followersData.map(f => f.userId));
    const collaboratorRecipients: Array<{ userId: string; user: { id: string; name: string | null; email: string | null; emailNotificationsEnabled: boolean | null } }> = [];
    let collabGoalIds: string[] = [];
    if (entityType === 'goal') {
      collabGoalIds = [entityId];
    } else if (entityType === 'todo') {
      collabGoalIds = await storage.getLinkedGoalIdsForTodo(entityId);
    } else if (entityType === 'issue') {
      collabGoalIds = await storage.getLinkedGoalIdsForIssue(entityId);
    }
    const seenCollabUserIds = new Set<string>();
    for (const gid of collabGoalIds) {
      const collabs = await storage.getGoalCollaborators(gid);
      for (const c of collabs) {
        if (seenCollabUserIds.has(c.userId)) continue;
        if (followerUserIds.has(c.userId)) continue;
        if (c.userId === actorId) continue;
        if (excludeUserIds.includes(c.userId)) continue;
        seenCollabUserIds.add(c.userId);
        collaboratorRecipients.push({
          userId: c.userId,
          user: {
            id: c.user.id,
            name: c.user.name,
            email: c.user.email,
            emailNotificationsEnabled: c.user.emailNotificationsEnabled ?? true,
          },
        });
      }
    }

    const followersToNotify = followersData.filter(
      f => f.userId !== actorId && !excludeUserIds.includes(f.userId)
    );

    if (followersToNotify.length === 0 && collaboratorRecipients.length === 0) {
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
    
    // Also notify collaborators (deduped against followers/exclude/actor above)
    for (const recipient of collaboratorRecipients) {
      try {
        await storage.createNotification({
          userId: recipient.userId,
          type: `${entityType}_${action}`,
          title,
          message,
          relatedEntityId: entityId,
          relatedEntityType: entityType,
          read: false,
        });
        notified++;

        if (recipient.user?.email && recipient.user?.emailNotificationsEnabled !== false) {
          const emailSent = await sendFollowerNotificationEmail({
            toEmail: recipient.user.email,
            toName: recipient.user.name || 'User',
            entityType: entityLabel,
            entityTitle,
            action: actionLabel,
            actorName,
            details,
          });
          if (emailSent) emailed++;
        }
      } catch (error) {
        console.error(`Failed to notify collaborator ${recipient.userId}:`, error);
      }
    }

    console.log(`📢 Notified ${notified} (followers + collaborators), ${emailed} emails sent for ${entityType} ${entityId}`);
    return { notified, emailed };
  } catch (error) {
    console.error(`Error notifying followers for ${entityType} ${entityId}:`, error);
    return { notified: 0, emailed: 0 };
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
