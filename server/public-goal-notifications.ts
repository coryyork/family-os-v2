import { storage } from "./storage";
import { sendPublicGoalVisitorNotificationEmail, sendGoalVisitorActionEmail } from "./email";
import { notifyFollowers } from "./follower-notifications";

interface NotifyPublicGoalEventParams {
  goalId: string;
  publicToken: string;
  goalTitle: string;
  eventType: 'comment_added' | 'todo_status_changed' | 'issue_status_changed';
  actorName: string;
  actorId?: string;
  actorVisitorId?: string;
  content: string;
  newStatus?: string;
  eventSourceId?: string;
}

export async function notifyPublicGoalEvent(params: NotifyPublicGoalEventParams): Promise<{ 
  ownerNotified: boolean;
  visitorsNotified: number;
  followersNotified: number;
}> {
  const { goalId, publicToken, goalTitle, eventType, actorName, actorId, actorVisitorId, content, newStatus, eventSourceId } = params;
  
  let ownerNotified = false;
  let visitorsNotified = 0;
  let followersNotified = 0;
  
  try {
    const goal = await storage.getGoal(goalId);
    if (!goal) {
      console.error(`[PublicGoalNotifications] Goal ${goalId} not found`);
      return { ownerNotified, visitorsNotified, followersNotified };
    }
    
    if (goal.assigneeId) {
      const owner = await storage.getUser(goal.assigneeId);
      if (owner && owner.email) {
        const excludeOwner = actorId === owner.id;
        
        if (!excludeOwner) {
          try {
            await storage.createNotification({
              userId: owner.id,
              type: `public_goal_${eventType}`,
              title: eventType === 'comment_added' 
                ? `${actorName} commented on your shared goal`
                : `${actorName} changed a ${eventType.includes('todo') ? 'todo' : 'issue'} status`,
              message: `${goalTitle}: ${content}${newStatus ? ` → ${newStatus}` : ''}`,
              relatedEntityId: goalId,
              relatedEntityType: 'goal',
              read: false,
            });
            ownerNotified = true;
            console.log(`📢 [PublicGoalNotifications] In-app notification sent to goal owner ${owner.id}`);
          } catch (error) {
            console.error(`[PublicGoalNotifications] Failed to create notification for owner:`, error);
          }
        }
      }
    }
    
    const visitors = await storage.getGoalVisitors(goalId);
    
    for (const visitor of visitors) {
      if (actorVisitorId && visitor.id === actorVisitorId) {
        continue;
      }
      
      const shouldNotify = 
        (eventType === 'comment_added' && visitor.notifyOnComment) ||
        (eventType !== 'comment_added' && visitor.notifyOnStatusChange);
      
      if (!shouldNotify) {
        continue;
      }
      
      try {
        const emailSent = await sendPublicGoalVisitorNotificationEmail({
          toEmail: visitor.email,
          toName: visitor.name,
          goalTitle,
          publicToken,
          unsubscribeToken: visitor.unsubscribeToken,
          eventType,
          actorName,
          content,
          newStatus,
        });
        
        await storage.logVisitorNotificationEvent({
          goalId,
          visitorId: visitor.id,
          eventType,
          eventSourceId,
          emailSent,
        });
        
        if (emailSent) {
          visitorsNotified++;
          console.log(`📧 [PublicGoalNotifications] Email sent to visitor ${visitor.id}`);
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        await storage.logVisitorNotificationEvent({
          goalId,
          visitorId: visitor.id,
          eventType,
          eventSourceId,
          emailSent: false,
          errorMessage,
        });
        console.error(`[PublicGoalNotifications] Failed to notify visitor ${visitor.id}:`, error);
      }
    }
    
    if (actorId) {
      try {
        const entityType = eventType.includes('todo') ? 'todo' : eventType.includes('issue') ? 'issue' : 'goal';
        const action = eventType === 'comment_added' ? 'commented' : 'status_changed';
        
        const result = await notifyFollowers({
          entityType: 'goal',
          entityId: goalId,
          entityTitle: goalTitle,
          action,
          actorName,
          actorId,
          details: content,
          excludeUserIds: goal.assigneeId ? [goal.assigneeId] : [],
        });
        
        followersNotified = result.notified;
      } catch (error) {
        console.error(`[PublicGoalNotifications] Failed to notify followers:`, error);
      }
    }
    
    console.log(`📢 [PublicGoalNotifications] Summary for goal ${goalId}: owner=${ownerNotified}, visitors=${visitorsNotified}, followers=${followersNotified}`);
    return { ownerNotified, visitorsNotified, followersNotified };
    
  } catch (error) {
    console.error(`[PublicGoalNotifications] Error processing notifications for goal ${goalId}:`, error);
    return { ownerNotified, visitorsNotified, followersNotified };
  }
}

export async function notifyVisitorAction(params: {
  goalId: string;
  goalTitle: string;
  ownerEmail: string;
  ownerName: string;
  visitorName: string;
  visitorEmail: string;
  actionType: 'todo' | 'issue' | 'comment';
  actionContent: string;
}): Promise<boolean> {
  try {
    const result = await sendGoalVisitorActionEmail(
      params.ownerEmail,
      params.ownerName,
      params.goalTitle,
      params.goalId,
      params.visitorName,
      params.visitorEmail,
      params.actionType,
      params.actionContent
    );
    
    console.log(`📧 [PublicGoalNotifications] Owner notification for visitor action: ${result ? 'sent' : 'failed'}`);
    return result;
  } catch (error) {
    console.error(`[PublicGoalNotifications] Failed to notify owner of visitor action:`, error);
    return false;
  }
}
