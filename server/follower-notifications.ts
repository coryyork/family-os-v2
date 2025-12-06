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
  
  const subject = `[DayZero] ${actorName} ${action} a ${entityType} you follow`;
  
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #0ea5e9; padding: 20px; border-radius: 8px 8px 0 0; }
            .header h1 { margin: 0; color: white; font-size: 24px; }
            .content { padding: 20px; background-color: #f8f9fa; border-radius: 0 0 8px 8px; }
            .entity-title { 
                font-size: 18px; 
                font-weight: bold; 
                color: #333; 
                margin: 15px 0; 
                padding: 15px;
                background-color: white;
                border-radius: 4px;
                border-left: 4px solid #0ea5e9;
            }
            .details { 
                margin: 15px 0; 
                padding: 10px;
                background-color: white;
                border-radius: 4px;
                font-style: italic;
            }
            .footer { 
                margin-top: 20px; 
                padding-top: 15px; 
                border-top: 1px solid #ddd; 
                font-size: 12px; 
                color: #666; 
            }
            .badge {
                display: inline-block;
                padding: 4px 12px;
                background-color: #0ea5e9;
                color: white;
                border-radius: 20px;
                font-size: 12px;
                text-transform: uppercase;
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>DayZero Update</h1>
            </div>
            
            <div class="content">
                <p>Hi ${toName},</p>
                
                <p><strong>${actorName}</strong> ${action} a <span class="badge">${entityType}</span> you're following:</p>
                
                <div class="entity-title">
                    ${entityTitle}
                </div>
                
                ${details ? `<div class="details">${details}</div>` : ''}
                
                <p>Log in to DayZero to see the full details and stay up to date.</p>
                
                <div class="footer">
                    <p>You're receiving this because you're following this ${entityType.toLowerCase()}.</p>
                    <p>You can unfollow this item to stop receiving updates.</p>
                </div>
            </div>
        </div>
    </body>
    </html>
  `;
  
  const textContent = `
Hi ${toName},

${actorName} ${action} a ${entityType} you're following:

"${entityTitle}"

${details ? `Details: ${details}` : ''}

Log in to DayZero to see the full details.

---
You're receiving this because you're following this ${entityType.toLowerCase()}.
You can unfollow this item to stop receiving updates.
  `.trim();
  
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
