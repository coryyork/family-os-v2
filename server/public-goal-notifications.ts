import { storage } from "./storage";
import { sendPublicGoalVisitorNotificationEmail, sendGoalVisitorActionEmail } from "./email";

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
}> {
  const { goalId, publicToken, goalTitle, eventType, actorName, actorId, actorVisitorId, content, newStatus, eventSourceId } = params;
  
  let ownerNotified = false;
  let visitorsNotified = 0;
  
  try {
    const goal = await storage.getGoal(goalId);
    if (!goal) {
      console.error(`[PublicGoalNotifications] Goal ${goalId} not found`);
      return { ownerNotified, visitorsNotified };
    }
    
    // Notify goal owner with in-app notification (if not the actor and owner exists)
    // Note: Email notifications for owner are handled separately:
    // - When visitors create content: notifyGoalOwnerOfVisitorAction() in routes.ts
    // - When authenticated users act: They're known to the owner, in-app notification is sufficient
    if (goal.assigneeId && actorId !== goal.assigneeId) {
      const owner = await storage.getUser(goal.assigneeId);
      if (owner) {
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
            companyId: owner.companyId ?? null,
          });
          ownerNotified = true;
          console.log(`📢 [PublicGoalNotifications] In-app notification sent to goal owner ${owner.id}`);
        } catch (error) {
          console.error(`[PublicGoalNotifications] Failed to create notification for owner:`, error);
        }
      }
    }
    
    // Notify visitors who have opted in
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
    
    // Note: Follower notifications are handled by the calling routes - don't duplicate here
    
    console.log(`📢 [PublicGoalNotifications] Summary for goal ${goalId}: owner=${ownerNotified}, visitors=${visitorsNotified}`);
    return { ownerNotified, visitorsNotified };
    
  } catch (error) {
    console.error(`[PublicGoalNotifications] Error processing notifications for goal ${goalId}:`, error);
    return { ownerNotified, visitorsNotified };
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
