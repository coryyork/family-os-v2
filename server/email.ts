import sgMail from '@sendgrid/mail';

// Base URL helper - prioritizes custom APP_URL, then production domain, then development
function getBaseUrl(): string {
  // APP_URL is a custom override set by the user (e.g., https://day0.team)
  const customUrl = process.env.APP_URL;
  if (customUrl) {
    // Remove trailing slash if present
    return customUrl.replace(/\/$/, '');
  }
  
  // REPLIT_DEPLOYMENT_URL contains the production URL (e.g., day0.team)
  const deploymentUrl = process.env.REPLIT_DEPLOYMENT_URL;
  if (deploymentUrl) {
    return deploymentUrl.startsWith('http') ? deploymentUrl : `https://${deploymentUrl}`;
  }
  
  // Fallback to REPLIT_DEV_DOMAIN for development
  const devDomain = process.env.REPLIT_DEV_DOMAIN;
  if (devDomain) {
    return devDomain.startsWith('http') ? devDomain : `https://${devDomain}`;
  }
  
  // Last resort fallback
  return 'http://localhost:5000';
}

interface EmailParams {
  to: string;
  from?: string;
  subject: string;
  text?: string;
  html?: string;
}

const EMPTY_COMMENT_PLACEHOLDER = '(no comment text)';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderCommentForEmail(commentContent: string | null | undefined): {
  html: string;
  text: string;
} {
  const raw = typeof commentContent === 'string' ? commentContent : '';
  if (!raw || raw.trim().length === 0) {
    return {
      html: escapeHtml(EMPTY_COMMENT_PLACEHOLDER),
      text: EMPTY_COMMENT_PLACEHOLDER,
    };
  }
  const normalized = raw.replace(/\r\n/g, '\n');
  const html = escapeHtml(normalized).replace(/\n/g, '<br>');
  return {
    html,
    text: normalized,
  };
}

let connectionSettings: any;

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=sendgrid',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || (!connectionSettings.settings.api_key || !connectionSettings.settings.from_email)) {
    throw new Error('SendGrid not connected');
  }
  return {apiKey: connectionSettings.settings.api_key, email: connectionSettings.settings.from_email};
}

async function getUncachableSendGridClient() {
  const {apiKey, email} = await getCredentials();
  sgMail.setApiKey(apiKey);
  return {
    client: sgMail,
    fromEmail: email
  };
}

export async function sendEmail(params: EmailParams): Promise<boolean> {
  try {
    console.log(`📧 Attempting to send email to: ${params.to}, subject: ${params.subject}`);
    
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    await client.send({
      to: params.to,
      from: params.from || fromEmail,
      subject: params.subject,
      text: params.text || '',
      html: params.html || '',
    });
    console.log(`✅ Email sent successfully to: ${params.to}`);
    return true;
  } catch (error: any) {
    console.error('❌ SendGrid email error:', error);
    if (error?.response?.body?.errors) {
      console.error('📧 SendGrid error details:', JSON.stringify(error.response.body.errors, null, 2));
    }
    return false;
  }
}

export async function sendInvitationEmail(
  userEmail: string,
  userName: string,
  inviterName: string,
  companyName: string,
  temporaryPassword: string,
  loginUrl: string
): Promise<boolean> {
  const subject = `You've been invited to join ${companyName} on DayZero.TEAM`;
  
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px; }
            .content { padding: 20px 0; }
            .button { 
                display: inline-block; 
                background-color: #007bff; 
                color: white; 
                padding: 12px 24px; 
                text-decoration: none; 
                border-radius: 4px; 
                margin: 20px 0; 
            }
            .credentials { 
                background-color: #f8f9fa; 
                padding: 15px; 
                border-radius: 4px; 
                margin: 20px 0; 
            }
            .footer { 
                margin-top: 30px; 
                padding-top: 20px; 
                border-top: 1px solid #eee; 
                font-size: 12px; 
                color: #666; 
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1 style="margin: 0; color: #333;">Welcome to DayZero.TEAM!</h1>
            </div>
            
            <div class="content">
                <p>Hi ${userName},</p>
                
                <p>${inviterName} has invited you to join <strong>${companyName}</strong> on DayZero.TEAM, a collaborative team management platform.</p>
                
                <p>Your account has been created with the following credentials:</p>
                
                <div class="credentials">
                    <strong>Email:</strong> ${userEmail}<br>
                    <strong>Temporary Password:</strong> ${temporaryPassword}
                </div>
                
                <p>Click the button below to log in and get started:</p>
                
                <a href="${loginUrl}" class="button" style="color: white;">Login to DayZero.TEAM</a>
                
                <p><strong>Important:</strong> Please change your password after your first login for security.</p>
                
                <p>DayZero.TEAM helps teams collaborate more effectively with features like:</p>
                <ul>
                    <li>Project and goal tracking</li>
                    <li>Team todo management</li>
                    <li>Issue tracking and resolution</li>
                    <li>Team member directory</li>
                    <li>Real-time collaboration tools</li>
                </ul>
                
                <p>If you have any questions, feel free to reach out to ${inviterName} or your team administrator.</p>
                
                <p>Welcome aboard!</p>
                <p>The DayZero.TEAM Team</p>
            </div>
            
            <div class="footer">
                <p>This invitation was sent by ${inviterName} from ${companyName}.</p>
                <p>If you received this email by mistake, please ignore it.</p>
            </div>
        </div>
    </body>
    </html>
  `;

  const textContent = `
    Welcome to DayZero.TEAM!
    
    Hi ${userName},
    
    ${inviterName} has invited you to join ${companyName} on DayZero.TEAM, a collaborative team management platform.
    
    Your account has been created with the following credentials:
    Email: ${userEmail}
    Temporary Password: ${temporaryPassword}
    
    Login at: ${loginUrl}
    
    Important: Please change your password after your first login for security.
    
    DayZero.TEAM helps teams collaborate more effectively with project tracking, todo management, issue tracking, and more.
    
    Welcome aboard!
    The DayZero.TEAM Team
    
    ---
    This invitation was sent by ${inviterName} from ${companyName}.
    If you received this email by mistake, please ignore it.
  `;

  return await sendEmail({
    to: userEmail,
    subject,
    text: textContent,
    html: htmlContent,
  });
}

export async function sendTodoAssignmentEmail(
  assigneeEmail: string,
  assigneeName: string,
  todoTitle: string,
  assignerName: string,
  teamName: string,
  todoId: string,
  dueDate?: string
): Promise<boolean> {
  const dueDateText = dueDate ? ` (due ${new Date(dueDate).toLocaleDateString()})` : '';
  const baseUrl = getBaseUrl();
  
  const todoUrl = `${baseUrl}/todos/${todoId}`;
  const settingsUrl = `${baseUrl}/settings`;
  
  const subject = `${assignerName} assigned you a task in ${teamName}`;
  const text = `Hi ${assigneeName},

${assignerName} assigned you a new task: "${todoTitle}"${dueDateText}

Team: ${teamName}

View this task: ${todoUrl}

---
You received this email because you're a member of ${teamName} on DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${assigneeName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${assignerName}</strong> assigned you a new task:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #3b82f6; border-radius: 4px;">
                  <p style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">${todoTitle}</p>
                  ${dueDate ? `<p style="margin: 8px 0 0 0; font-size: 14px; color: #6b7280;">Due: ${new Date(dueDate).toLocaleDateString()}</p>` : ''}
                  <p style="margin: 8px 0 0 0; font-size: 14px; color: #6b7280;">Team: ${teamName}</p>
                </td>
              </tr>
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #3b82f6; border-radius: 6px;">
                  <a href="${todoUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">View Task</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you're a member of ${teamName} on DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: assigneeEmail,
    subject,
    text,
    html,
  });
}

export async function notifyTodoAssignment(
  assigneeId: string,
  todoId: string,
  todoTitle: string,
  assignerName: string,
  teamId: string,
  requesterCompanyId: string,
  dueDate?: string,
  isReassignment: boolean = false,
  storage?: any
): Promise<boolean> {
  if (!storage) {
    console.error('❌ Storage not provided to notifyTodoAssignment');
    return false;
  }

  try {
    const assignee = await storage.getUser(assigneeId);
    const team = await storage.getTeam(teamId);
    
    console.log(`📨 ${isReassignment ? 'Reassignment' : 'Assignment'} - Assignee: ${assignee?.name} (${assignee?.username}), Team: ${team?.name}, Assigner: ${assignerName}`);
    
    if (!assignee || !team) {
      console.log(`⚠️ Could not send ${isReassignment ? 'reassignment' : 'assignment'} notification - assignee or team not found`);
      return false;
    }

    if (team.companyId !== requesterCompanyId) {
      console.error(`🚨 SECURITY: Blocked cross-tenant notification attempt - team companyId ${team.companyId} !== requester companyId ${requesterCompanyId}`);
      return false;
    }

    if (assignee.companyId !== requesterCompanyId) {
      console.error(`🚨 SECURITY: Blocked cross-tenant notification attempt - assignee companyId ${assignee.companyId} !== requester companyId ${requesterCompanyId}`);
      return false;
    }

    const recipientEmail = assignee.username;
    if (!recipientEmail || !recipientEmail.includes('@')) {
      console.error(`⚠️ Invalid email address for assignee ${assigneeId}: ${recipientEmail}`);
      return false;
    }

    await storage.createNotification({
      userId: assignee.id,
      type: 'todo_assigned',
      title: isReassignment ? 'Task Reassigned' : 'New Task Assigned',
      message: isReassignment 
        ? `${assignerName} reassigned you a task: "${todoTitle}"`
        : `${assignerName} assigned you a new task: "${todoTitle}"`,
      relatedEntityId: todoId,
      relatedEntityType: 'todo',
      companyId: team.companyId,
    });

    // Send email if enabled
    if (assignee.emailNotificationsEnabled) {
      const emailSent = await sendTodoAssignmentEmail(
        recipientEmail,
        assignee.name,
        todoTitle,
        assignerName,
        team.name,
        todoId,
        dueDate
      );
      console.log(`📧 ${isReassignment ? 'Reassignment' : 'Assignment'} email notification result: ${emailSent ? 'SUCCESS' : 'FAILED'}`);
    }
    
    // Send SMS if enabled
    if (assignee.smsNotificationsEnabled && assignee.phoneNumber) {
      const { sendTodoAssignmentSMS } = await import('./sms');
      const smsSent = await sendTodoAssignmentSMS(
        assignee.phoneNumber,
        assignee.name,
        assignerName,
        todoTitle,
        todoId,
        dueDate,
        isReassignment
      );
      console.log(`📱 ${isReassignment ? 'Reassignment' : 'Assignment'} SMS notification result: ${smsSent ? 'SUCCESS' : 'FAILED'}`);
    }
    
    return true;
  } catch (error) {
    console.error(`❌ Failed to send todo ${isReassignment ? 'reassignment' : 'assignment'} notification:`, error);
    return false;
  }
}

export async function sendMentionEmail(
  mentionedUserEmail: string,
  mentionedUserName: string,
  commenterName: string,
  todoTitle: string,
  commentContent: string,
  todoId: string
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  
  const todoUrl = `${baseUrl}/todos/${todoId}`;
  const settingsUrl = `${baseUrl}/settings`;
  
  const rendered = renderCommentForEmail(commentContent);
  const subject = `${commenterName} mentioned you on "${todoTitle}"`;
  const text = `Hi ${mentionedUserName},

${commenterName} mentioned you in a comment:

"${rendered.text}"

Task: ${todoTitle}

View and reply: ${todoUrl}

---
You received this email because you were mentioned in a comment on DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${mentionedUserName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${commenterName}</strong> mentioned you in a comment:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #8b5cf6; border-radius: 4px;">
                  <p style="margin: 0; font-size: 15px; color: #374151; font-style: italic;">"${rendered.html}"</p>
                </td>
              </tr>
            </table>
            
            <p style="margin: 0 0 24px 0; font-size: 14px; color: #6b7280;">
              On task: <strong>${todoTitle}</strong>
            </p>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #8b5cf6; border-radius: 6px;">
                  <a href="${todoUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">View & Reply</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you were mentioned in a comment on DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: mentionedUserEmail,
    subject,
    text,
    html,
  });
}

export async function sendGoalMentionEmail(
  mentionedUserEmail: string,
  mentionedUserName: string,
  commenterName: string,
  goalTitle: string,
  commentContent: string,
  goalId: string
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  
  const goalUrl = `${baseUrl}/goals/${goalId}`;
  const settingsUrl = `${baseUrl}/settings`;
  
  const rendered = renderCommentForEmail(commentContent);
  const subject = `${commenterName} mentioned you on goal "${goalTitle}"`;
  const text = `Hi ${mentionedUserName},

${commenterName} mentioned you in a comment:

"${rendered.text}"

Goal: ${goalTitle}

View and reply: ${goalUrl}

---
You received this email because you were mentioned in a comment on DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${mentionedUserName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${commenterName}</strong> mentioned you in a comment:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #10b981; border-radius: 4px;">
                  <p style="margin: 0; font-size: 15px; color: #374151; font-style: italic;">"${rendered.html}"</p>
                </td>
              </tr>
            </table>
            
            <p style="margin: 0 0 24px 0; font-size: 14px; color: #6b7280;">
              On goal: <strong>${goalTitle}</strong>
            </p>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #10b981; border-radius: 6px;">
                  <a href="${goalUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">View & Reply</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you were mentioned in a comment on DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: mentionedUserEmail,
    subject,
    text,
    html,
  });
}

export async function sendIssueMentionEmail(
  mentionedUserEmail: string,
  mentionedUserName: string,
  commenterName: string,
  issueTitle: string,
  issueId: string,
  commentContent: string
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  
  const issueUrl = `${baseUrl}/issues/${issueId}`;
  const settingsUrl = `${baseUrl}/settings`;
  
  const rendered = renderCommentForEmail(commentContent);
  const subject = `${commenterName} mentioned you on issue "${issueTitle}"`;
  const text = `Hi ${mentionedUserName},

${commenterName} mentioned you in a comment:

"${rendered.text}"

Issue: ${issueTitle}

View and reply: ${issueUrl}

---
You received this email because you were mentioned in a comment on DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${mentionedUserName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${commenterName}</strong> mentioned you in a comment:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #ef4444; border-radius: 4px;">
                  <p style="margin: 0; font-size: 15px; color: #374151; font-style: italic;">"${rendered.html}"</p>
                </td>
              </tr>
            </table>
            
            <p style="margin: 0 0 24px 0; font-size: 14px; color: #6b7280;">
              On issue: <strong>${issueTitle}</strong>
            </p>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #ef4444; border-radius: 6px;">
                  <a href="${issueUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">View Issue & Reply</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you were mentioned in a comment on DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: mentionedUserEmail,
    subject,
    text,
    html,
  });
}

interface DailyMetricInfo {
  id: string;
  title: string;
  description: string | null;
  teamId: string | null;
}

export async function sendDailyMetricReminderEmail(
  userEmail: string,
  userName: string,
  metrics: DailyMetricInfo[]
): Promise<boolean> {
  const baseUrl = getBaseUrl();

  const scorecardUrl = `${baseUrl}/dashboard`;
  const settingsUrl = `${baseUrl}/settings`;
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const subject = `Daily reminder: ${metrics.length} metric${metrics.length > 1 ? 's' : ''} to update`;

  const metricListText = metrics.map((m, i) => `${i + 1}. ${m.title}${m.description ? ` - ${m.description}` : ''}`).join('\n');
  
  const text = `Hi ${userName},

Time to update your scorecard metrics for ${today}.

You have ${metrics.length} daily metric${metrics.length > 1 ? 's' : ''} to update:

${metricListText}

Update your metrics: ${scorecardUrl}

---
You received this email because you have daily metrics on DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  const metricListHtml = metrics.map((m) => `
    <tr>
      <td style="padding: 12px 16px; background-color: #f3f4f6; border-left: 4px solid #f59e0b; border-radius: 4px; margin-bottom: 8px;">
        <p style="margin: 0; font-size: 14px; font-weight: 600; color: #1f2937;">${m.title}</p>
        ${m.description ? `<p style="margin: 4px 0 0 0; font-size: 13px; color: #6b7280;">${m.description}</p>` : ''}
      </td>
    </tr>
    <tr><td style="height: 8px;"></td></tr>
  `).join('');

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${userName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              Time to update your scorecard metrics for <strong>${today}</strong>.
            </p>
            
            <p style="margin: 0 0 16px 0; font-size: 14px; color: #6b7280;">
              You have ${metrics.length} daily metric${metrics.length > 1 ? 's' : ''} to update:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              ${metricListHtml}
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #f59e0b; border-radius: 6px;">
                  <a href="${scorecardUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">Update Metrics</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you have daily metrics on DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: userEmail,
    subject,
    text,
    html,
  });
}

// Stale Update Reminder email notifications
export interface StaleItemInfo {
  id: string;
  title: string;
  type: 'goal' | 'issue';
  daysSinceUpdate: number;
  companyId?: string | null;
}

export async function sendStaleUpdateReminderEmail(
  userEmail: string,
  userName: string,
  staleItems: StaleItemInfo[]
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const settingsUrl = `${baseUrl}/settings`;

  const staleGoals = staleItems.filter(i => i.type === 'goal');
  const staleIssues = staleItems.filter(i => i.type === 'issue');

  const totalCount = staleItems.length;
  const subject = `${totalCount} item${totalCount > 1 ? 's need' : ' needs'} your attention — no updates in over a week`;

  const itemListText = staleItems.map((item, i) => {
    const itemUrl = item.type === 'goal' ? `${baseUrl}/goals` : `${baseUrl}/issues`;
    return `${i + 1}. [${item.type === 'goal' ? 'Goal' : 'Issue'}] ${item.title} — ${item.daysSinceUpdate} days since last update (${itemUrl})`;
  }).join('\n');

  const text = `Hi ${userName},

The following items haven't been updated in over a week and may need your attention:

${itemListText}

Please review and update these items to keep your team informed.

---
You received this email because you own items on DayZero that need attention.
To manage your notification preferences, visit: ${settingsUrl}`;

  const itemListHtml = staleItems.map((item) => {
    const itemUrl = item.type === 'goal' ? `${baseUrl}/goals` : `${baseUrl}/issues`;
    const color = item.type === 'goal' ? '#10b981' : '#f59e0b';
    const label = item.type === 'goal' ? 'Goal' : 'Issue';
    return `
      <tr>
        <td style="padding: 12px 16px; background-color: #f9fafb; border-left: 4px solid ${color}; border-radius: 4px; margin-bottom: 8px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td>
                <span style="display: inline-block; padding: 2px 8px; background-color: ${color}15; color: ${color}; font-size: 11px; font-weight: 600; border-radius: 4px; text-transform: uppercase;">${label}</span>
                <p style="margin: 6px 0 2px 0; font-size: 14px; font-weight: 600; color: #1f2937;">${item.title}</p>
                <p style="margin: 0; font-size: 12px; color: #9ca3af;">${item.daysSinceUpdate} days since last update</p>
              </td>
              <td style="text-align: right; vertical-align: middle;">
                <a href="${itemUrl}" style="display: inline-block; padding: 6px 16px; background-color: ${color}; color: #ffffff; font-size: 12px; font-weight: 600; text-decoration: none; border-radius: 4px;">Update</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr><td style="height: 8px;"></td></tr>
    `;
  }).join('');

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${userName},</p>
            
            <p style="margin: 0 0 8px 0; font-size: 16px; line-height: 24px; color: #374151;">
              The following items haven't been updated in <strong>over a week</strong> and may need your attention:
            </p>

            ${staleGoals.length > 0 ? `<p style="margin: 16px 0 8px 0; font-size: 13px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em;">Goals (${staleGoals.length})</p>` : ''}
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 8px 0;">
              ${staleGoals.map(item => {
                const itemUrl = `${baseUrl}/goals`;
                return `
                  <tr>
                    <td style="padding: 12px 16px; background-color: #f0fdf4; border-left: 4px solid #10b981; border-radius: 4px;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                        <tr>
                          <td>
                            <p style="margin: 0 0 2px 0; font-size: 14px; font-weight: 600; color: #1f2937;">${item.title}</p>
                            <p style="margin: 0; font-size: 12px; color: #9ca3af;">${item.daysSinceUpdate} days since last update</p>
                          </td>
                          <td style="text-align: right; vertical-align: middle;">
                            <a href="${itemUrl}" style="display: inline-block; padding: 6px 16px; background-color: #10b981; color: #ffffff; font-size: 12px; font-weight: 600; text-decoration: none; border-radius: 4px;">Update</a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr><td style="height: 8px;"></td></tr>
                `;
              }).join('')}
            </table>

            ${staleIssues.length > 0 ? `<p style="margin: 16px 0 8px 0; font-size: 13px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em;">Issues (${staleIssues.length})</p>` : ''}

            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              ${staleIssues.map(item => {
                const itemUrl = `${baseUrl}/issues`;
                return `
                  <tr>
                    <td style="padding: 12px 16px; background-color: #fffbeb; border-left: 4px solid #f59e0b; border-radius: 4px;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                        <tr>
                          <td>
                            <p style="margin: 0 0 2px 0; font-size: 14px; font-weight: 600; color: #1f2937;">${item.title}</p>
                            <p style="margin: 0; font-size: 12px; color: #9ca3af;">${item.daysSinceUpdate} days since last update</p>
                          </td>
                          <td style="text-align: right; vertical-align: middle;">
                            <a href="${itemUrl}" style="display: inline-block; padding: 6px 16px; background-color: #f59e0b; color: #ffffff; font-size: 12px; font-weight: 600; text-decoration: none; border-radius: 4px;">Update</a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr><td style="height: 8px;"></td></tr>
                `;
              }).join('')}
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you own items on DayZero that need attention.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: userEmail,
    subject,
    text,
    html,
  });
}

// Activity Ring Challenge email notifications
export async function sendRingChallengeEmail(
  recipientEmail: string,
  recipientName: string,
  challengerName: string,
  type: 'new_challenge' | 'accepted' | 'declined' | 'forfeited' | 'won' | 'lost' | 'shared_victory',
  message?: string
): Promise<boolean> {
  const baseUrl = getBaseUrl();

  const dashboardUrl = `${baseUrl}/dashboard`;
  const trophyCaseUrl = `${baseUrl}/trophy-case`;
  const settingsUrl = `${baseUrl}/settings`;

  let subject = '';
  let bodyText = '';
  let ctaText = '';
  let ctaUrl = dashboardUrl;
  let accentColor = '#f97316';

  switch (type) {
    case 'new_challenge':
      subject = `${challengerName} challenged you to an Activity Ring Challenge`;
      bodyText = `${challengerName} has challenged you to a 5-day Activity Ring Challenge! Compete to see who can close their activity rings more often.${message ? `\n\nTheir message: "${message}"` : ''}`;
      ctaText = 'View Challenge';
      break;
    case 'accepted':
      subject = `${challengerName} accepted your Activity Ring Challenge`;
      bodyText = `${challengerName} has accepted your Activity Ring Challenge! The competition begins now. May the best ring-closer win!`;
      ctaText = 'View Challenge';
      accentColor = '#10b981';
      break;
    case 'declined':
      subject = `${challengerName} declined your Activity Ring Challenge`;
      bodyText = `${challengerName} has declined your Activity Ring Challenge. No worries - you can challenge someone else!`;
      ctaText = 'Start New Challenge';
      accentColor = '#6b7280';
      break;
    case 'forfeited':
      subject = `You won - ${challengerName} forfeited the Activity Ring Challenge`;
      bodyText = `${challengerName} has forfeited the Activity Ring Challenge. Congratulations - you win! A trophy has been added to your Trophy Case.`;
      ctaText = 'View Trophy Case';
      ctaUrl = trophyCaseUrl;
      accentColor = '#eab308';
      break;
    case 'won':
      subject = `Congratulations - You won the Activity Ring Challenge`;
      bodyText = `You defeated ${challengerName} in the Activity Ring Challenge! Your dedication to closing your rings paid off. A trophy has been added to your Trophy Case.`;
      ctaText = 'View Trophy Case';
      ctaUrl = trophyCaseUrl;
      accentColor = '#eab308';
      break;
    case 'lost':
      subject = `Activity Ring Challenge Complete - ${challengerName} wins`;
      bodyText = `Your Activity Ring Challenge against ${challengerName} has ended. They closed more rings this time. Keep pushing - you'll get them next time!`;
      ctaText = 'Start New Challenge';
      accentColor = '#6b7280';
      break;
    case 'shared_victory':
      subject = `Shared Victory - You both won the Activity Ring Challenge`;
      bodyText = `Amazing! Both you and ${challengerName} completed all your rings every day! You both earn trophies for this incredible achievement.`;
      ctaText = 'View Trophy Case';
      ctaUrl = trophyCaseUrl;
      accentColor = '#8b5cf6';
      break;
  }

  const text = `Hi ${recipientName},

${bodyText}

${ctaText}: ${ctaUrl}

---
You received this email because of an Activity Ring Challenge on DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${recipientName},</p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid ${accentColor}; border-radius: 4px;">
                  <p style="margin: 0; font-size: 15px; line-height: 24px; color: #374151;">${bodyText.replace(/\n/g, '<br>')}</p>
                </td>
              </tr>
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: ${accentColor}; border-radius: 6px;">
                  <a href="${ctaUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">${ctaText}</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because of an Activity Ring Challenge on DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: recipientEmail,
    subject,
    text,
    html,
  });
}

export async function sendTeamAddedEmail(
  userEmail: string,
  userName: string,
  teamName: string,
  addedByName: string,
  companyName: string,
  appUrl: string
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  
  const settingsUrl = `${baseUrl}/settings`;
  
  const subject = `${addedByName} added you to ${teamName}`;
  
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${userName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${addedByName}</strong> has added you to the <strong>${teamName}</strong> team at ${companyName}.
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #667eea; border-radius: 4px;">
                  <p style="margin: 0; font-size: 14px; color: #1f2937;"><strong>Team:</strong> ${teamName}</p>
                  <p style="margin: 8px 0 0 0; font-size: 14px; color: #1f2937;"><strong>Organization:</strong> ${companyName}</p>
                </td>
              </tr>
            </table>
            
            <p style="margin: 0 0 16px 0; font-size: 14px; color: #6b7280;">
              You now have access to team goals, shared todos, meetings, and scorecards.
            </p>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #667eea; border-radius: 6px;">
                  <a href="${appUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">View Your Team</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you were added to a team on DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  
  const textContent = `Hi ${userName},

${addedByName} has added you to the ${teamName} team at ${companyName}.

You now have access to team goals, shared todos, meetings, and scorecards.

View your team: ${appUrl}

---
You received this email because you were added to a team on DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  return sendEmail({
    to: userEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}

export async function sendDailyPulseReminderEmail(
  userEmail: string,
  userName: string,
  companyName: string
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const dailyPulseUrl = `${baseUrl}/daily-pulse`;
  const settingsUrl = `${baseUrl}/settings`;
  
  const subject = `Good morning! Time for your Daily Pulse check-in`;
  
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
            <h2 style="margin: 0 0 16px 0; font-size: 24px; color: #1f2937;">Good Morning!</h2>
            
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${userName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              It's time for your daily pulse check-in at <strong>${companyName}</strong>. Take a moment to reflect on your day ahead and log your progress.
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f0fdf4; border-left: 4px solid #22c55e; border-radius: 4px;">
                  <p style="margin: 0; font-size: 14px; color: #166534;"><strong>Quick Reminder:</strong></p>
                  <p style="margin: 8px 0 0 0; font-size: 14px; color: #166534;">Update your metrics, review your priorities, and set yourself up for a productive day.</p>
                </td>
              </tr>
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #22c55e; border-radius: 6px;">
                  <a href="${dailyPulseUrl}" style="display: inline-block; padding: 14px 28px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none;">Start Daily Pulse</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email as a daily reminder from DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  
  const textContent = `Good Morning, ${userName}!

It's time for your daily pulse check-in at ${companyName}.

Take a moment to reflect on your day ahead and log your progress. Update your metrics, review your priorities, and set yourself up for a productive day.

Start your Daily Pulse: ${dailyPulseUrl}

---
You received this email as a daily reminder from DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  console.log(`📧 [DEBUG] Attempting to send daily pulse email to ${userEmail}`);
  
  const result = await sendEmail({
    to: userEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
  
  console.log(`📧 [DEBUG] Daily pulse email to ${userEmail}: ${result ? 'SUCCESS' : 'FAILED'}`);
  
  return result;
}

export async function sendGoalVisitorActionEmail(
  ownerEmail: string,
  ownerName: string,
  goalTitle: string,
  goalId: string,
  visitorName: string,
  visitorEmail: string,
  actionType: 'todo' | 'issue' | 'comment',
  actionContent: string
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const goalUrl = `${baseUrl}/goals/${goalId}`;
  const settingsUrl = `${baseUrl}/settings`;
  
  const actionLabels = {
    todo: 'created a todo',
    issue: 'reported an issue',
    comment: 'left a comment',
  };
  
  const subject = `${visitorName} ${actionLabels[actionType]} on your shared goal`;
  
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
            <h2 style="margin: 0 0 16px 0; font-size: 24px; color: #1f2937;">New Activity on Your Shared Goal</h2>
            
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${ownerName},</p>
            
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${visitorName}</strong> (${visitorEmail}) ${actionLabels[actionType]} on your publicly shared goal:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-radius: 8px;">
                  <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Goal</p>
                  <p style="margin: 0 0 16px 0; font-size: 16px; font-weight: 600; color: #1f2937;">${goalTitle}</p>
                  <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">${actionType.charAt(0).toUpperCase() + actionType.slice(1)}</p>
                  <p style="margin: 0; font-size: 14px; color: #374151;">${actionContent}</p>
                </td>
              </tr>
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #3b82f6; border-radius: 6px;">
                  <a href="${goalUrl}" style="display: inline-block; padding: 14px 28px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none;">View Goal</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because someone contributed to your publicly shared goal.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  
  const textContent = `Hi ${ownerName},

${visitorName} (${visitorEmail}) ${actionLabels[actionType]} on your publicly shared goal "${goalTitle}":

${actionType.charAt(0).toUpperCase() + actionType.slice(1)}: ${actionContent}

View your goal: ${goalUrl}

---
You received this email because someone contributed to your publicly shared goal.
To manage your notification preferences, visit: ${settingsUrl}`;

  return sendEmail({
    to: ownerEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}

interface PublicGoalVisitorNotificationParams {
  toEmail: string;
  toName: string;
  goalTitle: string;
  publicToken: string;
  unsubscribeToken: string;
  eventType: 'comment_added' | 'todo_status_changed' | 'issue_status_changed';
  actorName: string;
  content: string;
  newStatus?: string;
}

export async function sendPublicGoalVisitorNotificationEmail(params: PublicGoalVisitorNotificationParams): Promise<boolean> {
  const { toEmail, toName, goalTitle, publicToken, unsubscribeToken, eventType, actorName, content, newStatus } = params;
  const baseUrl = getBaseUrl();
  const goalUrl = `${baseUrl}/public/goal/${publicToken}`;
  const unsubscribeUrl = `${baseUrl}/api/public-goals/unsubscribe/${unsubscribeToken}`;
  
  const eventLabels: Record<string, string> = {
    comment_added: 'added a comment',
    todo_status_changed: 'changed a todo status',
    issue_status_changed: 'changed an issue status',
  };
  
  const subject = eventType === 'comment_added'
    ? `${actorName} commented on a goal you contributed to`
    : `${actorName} ${eventLabels[eventType]} on a goal you contributed to`;
  
  const actionDescription = eventType === 'comment_added'
    ? 'left a comment'
    : `changed the status to "${newStatus}"`;
  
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
            <h2 style="margin: 0 0 16px 0; font-size: 24px; color: #1f2937;">Goal Activity Update</h2>
            
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${toName},</p>
            
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${actorName}</strong> ${actionDescription} on a goal you contributed to:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-radius: 8px;">
                  <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Goal</p>
                  <p style="margin: 0 0 16px 0; font-size: 16px; font-weight: 600; color: #1f2937;">${goalTitle}</p>
                  ${eventType === 'comment_added' ? `
                    <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Comment</p>
                    <p style="margin: 0; font-size: 14px; color: #374151;">${content}</p>
                  ` : `
                    <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">${eventType.includes('todo') ? 'Todo' : 'Issue'}</p>
                    <p style="margin: 0; font-size: 14px; color: #374151;">${content} → <strong>${newStatus}</strong></p>
                  `}
                </td>
              </tr>
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #3b82f6; border-radius: 6px;">
                  <a href="${goalUrl}" style="display: inline-block; padding: 14px 28px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none;">View Goal</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you contributed to a publicly shared goal.<br>
              <a href="${unsubscribeUrl}" style="color: #6b7280;">Unsubscribe from goal notifications</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  
  const textContent = `Hi ${toName},

${actorName} ${actionDescription} on a goal you contributed to: "${goalTitle}"

${eventType === 'comment_added' ? `Comment: ${content}` : `${eventType.includes('todo') ? 'Todo' : 'Issue'}: ${content} → ${newStatus}`}

View the goal: ${goalUrl}

---
You received this email because you contributed to a publicly shared goal.
To unsubscribe from notifications, visit: ${unsubscribeUrl}`;

  return sendEmail({
    to: toEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}

interface BadgeNotificationParams {
  recipientEmail: string;
  recipientName: string;
  badgeName: string;
  badgeDescription?: string;
  awardedByName?: string;
  badgeType: 'badge' | 'trophy';
  trophyCaseUrl: string;
}

export async function sendBadgeNotificationEmail(params: BadgeNotificationParams): Promise<boolean> {
  const { recipientEmail, recipientName, badgeName, badgeDescription, awardedByName, badgeType, trophyCaseUrl } = params;
  
  const typeLabel = badgeType === 'trophy' ? 'trophy' : 'badge';
  const subject = awardedByName 
    ? `${awardedByName} awarded you a ${typeLabel}!`
    : `You earned a new ${typeLabel}!`;
  
  const introText = awardedByName
    ? `<strong>${awardedByName}</strong> awarded you a ${typeLabel}:`
    : `Congratulations! You've earned a new ${typeLabel}:`;
  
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${recipientName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              ${introText}
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 20px; background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-radius: 12px; text-align: center;">
                  <p style="margin: 0 0 8px 0; font-size: 24px;">🏆</p>
                  <p style="margin: 0 0 8px 0; font-size: 18px; font-weight: 600; color: #92400e;">${badgeName}</p>
                  ${badgeDescription ? `<p style="margin: 0; font-size: 14px; color: #78350f;">${badgeDescription}</p>` : ''}
                </td>
              </tr>
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #f97316; border-radius: 6px;">
                  <a href="${trophyCaseUrl}" style="display: inline-block; padding: 14px 28px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none;">View Trophy Case</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              Keep up the great work! Your achievements are being recognized.
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  
  const textContent = `Hi ${recipientName},

${awardedByName ? `${awardedByName} awarded you a ${typeLabel}:` : `Congratulations! You've earned a new ${typeLabel}:`}

${badgeName}
${badgeDescription || ''}

View your trophy case: ${trophyCaseUrl}

Keep up the great work! Your achievements are being recognized.`;

  return sendEmail({
    to: recipientEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}

export async function sendWelcomeEmail(
  userEmail: string,
  userName: string,
  companyName: string
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const homeUrl = `${baseUrl}/`;
  const settingsUrl = `${baseUrl}/settings`;
  const todosUrl = `${baseUrl}/todos`;
  const goalsUrl = `${baseUrl}/goals`;
  const issuesUrl = `${baseUrl}/issues`;
  
  const subject = `Welcome to DayZero - Let's get you started!`;
  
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
            <div style="text-align: center; margin-bottom: 24px;">
              <h1 style="margin: 0; font-size: 28px; color: #1f2937;">Welcome to DayZero!</h1>
            </div>
            
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${userName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              Welcome to <strong>${companyName}</strong> on DayZero! We're excited to have you on the team. DayZero is your all-in-one platform for team coordination, goal tracking, and getting things done together.
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 20px; background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%); border-radius: 12px; text-align: center;">
                  <p style="margin: 0 0 8px 0; font-size: 20px; font-weight: 600; color: #ffffff;">Your Team Management Hub</p>
                  <p style="margin: 0; font-size: 14px; color: #dbeafe;">Track goals, manage tasks, collaborate with your team</p>
                </td>
              </tr>
            </table>
            
            <h2 style="margin: 0 0 16px 0; font-size: 18px; color: #1f2937;">What you can do with DayZero:</h2>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 12px 16px; background-color: #f0fdf4; border-left: 4px solid #22c55e; margin-bottom: 8px;">
                  <p style="margin: 0; font-size: 14px; color: #166534;"><strong>Track Goals</strong> - Set and monitor team and personal goals with milestones</p>
                </td>
              </tr>
            </table>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 12px 16px; background-color: #eff6ff; border-left: 4px solid #3b82f6; margin-bottom: 8px;">
                  <p style="margin: 0; font-size: 14px; color: #1e40af;"><strong>Manage Tasks</strong> - Create, assign, and complete todos with your team</p>
                </td>
              </tr>
            </table>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 12px 16px; background-color: #fef3c7; border-left: 4px solid #f59e0b; margin-bottom: 8px;">
                  <p style="margin: 0; font-size: 14px; color: #92400e;"><strong>Resolve Issues</strong> - Track and resolve blockers as a team</p>
                </td>
              </tr>
            </table>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 12px 16px; background-color: #fdf4ff; border-left: 4px solid #a855f7; margin-bottom: 8px;">
                  <p style="margin: 0; font-size: 14px; color: #7e22ce;"><strong>Daily Pulse</strong> - Check in daily to stay aligned with your team</p>
                </td>
              </tr>
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto 24px auto;">
              <tr>
                <td style="background-color: #3b82f6; border-radius: 6px;">
                  <a href="${homeUrl}" style="display: inline-block; padding: 14px 32px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none;">Open DayZero</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <h2 style="margin: 0 0 16px 0; font-size: 18px; color: #1f2937;">Quick Access Anywhere</h2>
            
            <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 22px; color: #6b7280;">
              DayZero works great on any device. For the best experience, add it to your home screen:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 12px 16px; background-color: #f3f4f6; border-radius: 8px;">
                  <p style="margin: 0 0 8px 0; font-size: 14px; font-weight: 600; color: #1f2937;">On iPhone/iPad:</p>
                  <p style="margin: 0; font-size: 13px; color: #6b7280;">Open ${baseUrl} in Safari → Tap the Share button → "Add to Home Screen"</p>
                </td>
              </tr>
            </table>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 12px 16px; background-color: #f3f4f6; border-radius: 8px;">
                  <p style="margin: 0 0 8px 0; font-size: 14px; font-weight: 600; color: #1f2937;">On Android:</p>
                  <p style="margin: 0; font-size: 13px; color: #6b7280;">Open ${baseUrl} in Chrome → Tap the menu (⋮) → "Add to Home screen"</p>
                </td>
              </tr>
            </table>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 12px 16px; background-color: #f3f4f6; border-radius: 8px;">
                  <p style="margin: 0 0 8px 0; font-size: 14px; font-weight: 600; color: #1f2937;">On Desktop:</p>
                  <p style="margin: 0; font-size: 13px; color: #6b7280;">Bookmark ${baseUrl} or press Ctrl+D (Cmd+D on Mac) for quick access</p>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <h2 style="margin: 0 0 16px 0; font-size: 18px; color: #1f2937;">Quick Links</h2>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 8px 0;">
                  <a href="${homeUrl}" style="font-size: 14px; color: #3b82f6; text-decoration: none;">📊 My Day Dashboard</a>
                </td>
              </tr>
              <tr>
                <td style="padding: 8px 0;">
                  <a href="${todosUrl}" style="font-size: 14px; color: #3b82f6; text-decoration: none;">✅ My Tasks</a>
                </td>
              </tr>
              <tr>
                <td style="padding: 8px 0;">
                  <a href="${goalsUrl}" style="font-size: 14px; color: #3b82f6; text-decoration: none;">🎯 Goals</a>
                </td>
              </tr>
              <tr>
                <td style="padding: 8px 0;">
                  <a href="${issuesUrl}" style="font-size: 14px; color: #3b82f6; text-decoration: none;">🔧 Issues</a>
                </td>
              </tr>
              <tr>
                <td style="padding: 8px 0;">
                  <a href="${settingsUrl}" style="font-size: 14px; color: #3b82f6; text-decoration: none;">⚙️ Settings & Notifications</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af; text-align: center;">
              Welcome to the team! If you have questions, reach out to your team leader or company admin.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  
  const textContent = `Welcome to DayZero!

Hi ${userName},

Welcome to ${companyName} on DayZero! We're excited to have you on the team.

DayZero is your all-in-one platform for team coordination, goal tracking, and getting things done together.

WHAT YOU CAN DO:
- Track Goals: Set and monitor team and personal goals with milestones
- Manage Tasks: Create, assign, and complete todos with your team
- Resolve Issues: Track and resolve blockers as a team
- Daily Pulse: Check in daily to stay aligned with your team

Open DayZero: ${homeUrl}

---

QUICK ACCESS ANYWHERE

DayZero works great on any device. Add it to your home screen for the best experience:

iPhone/iPad: Open ${baseUrl} in Safari → Tap Share → "Add to Home Screen"
Android: Open ${baseUrl} in Chrome → Tap menu (⋮) → "Add to Home screen"
Desktop: Bookmark ${baseUrl} or press Ctrl+D (Cmd+D on Mac)

---

QUICK LINKS:
- My Day Dashboard: ${homeUrl}
- My Tasks: ${todosUrl}
- Goals: ${goalsUrl}
- Issues: ${issuesUrl}
- Settings: ${settingsUrl}

---

Welcome to the team! If you have questions, reach out to your team leader or company admin.
To manage your notification preferences, visit: ${settingsUrl}`;

  console.log(`📧 Sending welcome email to ${userEmail}`);
  
  return sendEmail({
    to: userEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}

interface TeamTalkCommentNotificationParams {
  recipientEmail: string;
  recipientName: string;
  commenterName: string;
  videoTitle: string;
  commentContent: string;
  timestampFormatted: string;
  videoUrl: string;
}

export async function sendTeamTalkCommentEmail(params: TeamTalkCommentNotificationParams): Promise<boolean> {
  const { recipientEmail, recipientName, commenterName, videoTitle, commentContent, timestampFormatted, videoUrl } = params;
  
  const rendered = renderCommentForEmail(commentContent);
  const subject = `${commenterName} commented on your Team Talk video`;
  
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${recipientName},</p>
            
            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${commenterName}</strong> left a comment on your Team Talk video <strong>"${videoTitle}"</strong> at timestamp <strong>${timestampFormatted}</strong>:
            </p>
            
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="padding: 16px 20px; background-color: #f3f4f6; border-left: 4px solid #3b82f6; border-radius: 0 8px 8px 0;">
                  <p style="margin: 0; font-size: 15px; line-height: 22px; color: #374151; font-style: italic;">"${rendered.html}"</p>
                </td>
              </tr>
            </table>
            
            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #3b82f6; border-radius: 6px;">
                  <a href="${videoUrl}" style="display: inline-block; padding: 14px 28px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none;">View Video & Reply</a>
                </td>
              </tr>
            </table>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
            
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because someone commented on your Team Talk video. Team Talk helps you stay connected with your team through video updates.
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  
  const textContent = `Hi ${recipientName},

${commenterName} left a comment on your Team Talk video "${videoTitle}" at timestamp ${timestampFormatted}:

"${rendered.text}"

View the video and reply: ${videoUrl}

---
You received this email because someone commented on your Team Talk video.`;

  return sendEmail({
    to: recipientEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}


export async function sendIssueCreatedEmail(
  recipientEmail: string,
  recipientName: string,
  issueTitle: string,
  issueId: string,
  teamName: string,
  creatorName: string,
  issueDescription?: string | null,
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const issueUrl = `${baseUrl}/issues?issueId=${issueId}`;
  const settingsUrl = `${baseUrl}/settings`;

  const subject = `New issue on ${teamName}: ${issueTitle}`;

  const text = `Hi ${recipientName},

${creatorName} created a new issue on the team "${teamName}":

"${issueTitle}"${issueDescription ? `\n\n${issueDescription}` : ''}

You'll receive notifications when this issue is updated.

View the issue: ${issueUrl}

---
You received this email because you're on the auto-notify list for new issues on ${teamName}.
To manage your notification preferences, visit: ${settingsUrl}`;

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${recipientName},</p>

            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${creatorName}</strong> created a new issue on team <strong>${teamName}</strong>:
            </p>

            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #ef4444; border-radius: 4px;">
                  <p style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">${issueTitle}</p>
                  ${issueDescription ? `<p style="margin: 8px 0 0 0; font-size: 14px; color: #6b7280;">${escapeHtml(issueDescription).replace(/\n/g, '<br>')}</p>` : ''}
                </td>
              </tr>
            </table>

            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #ef4444; border-radius: 6px;">
                  <a href="${issueUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">View Issue</a>
                </td>
              </tr>
            </table>

            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">

            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you're on the auto-notify list for new issues on ${teamName}.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: recipientEmail,
    subject,
    html,
    text,
  });
}

export async function sendRaciAssignmentChangeEmail(
  recipientEmail: string,
  recipientName: string,
  actorName: string,
  entityType: "goal" | "issue",
  entityTitle: string,
  entityId: string,
  roleLabel: string,
  change: "added" | "removed",
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const entityPath = entityType === "goal" ? "goals" : "issues";
  const entityUrl = `${baseUrl}/${entityPath}/${entityId}`;
  const settingsUrl = `${baseUrl}/settings`;
  const entityLabel = entityType === "goal" ? "goal" : "issue";

  const verb = change === "added" ? "added you as" : "removed you as";
  const subject = `${actorName} ${verb} ${roleLabel} on "${entityTitle}"`;

  const bodyLine =
    change === "added"
      ? `<strong>${actorName}</strong> added you as <strong>${roleLabel}</strong> on the ${entityLabel}:`
      : `<strong>${actorName}</strong> removed you as <strong>${roleLabel}</strong> from the ${entityLabel}:`;

  const followLine =
    change === "added"
      ? `You'll receive notifications when this ${entityLabel} is updated.`
      : `You'll no longer receive notifications for this ${entityLabel} from that role.`;

  const text = `Hi ${recipientName},

${actorName} ${verb} ${roleLabel} on the ${entityLabel} "${entityTitle}".

${followLine}

View the ${entityLabel}: ${entityUrl}

---
You received this email because your RACI role on a ${entityLabel} in DayZero changed.
To manage your notification preferences, visit: ${settingsUrl}`;

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${recipientName},</p>

            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              ${bodyLine}
            </p>

            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #0ea5e9; border-radius: 4px;">
                  <p style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">${entityTitle}</p>
                </td>
              </tr>
            </table>

            <p style="margin: 0 0 24px 0; font-size: 14px; color: #6b7280;">
              ${followLine}
            </p>

            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #0ea5e9; border-radius: 6px;">
                  <a href="${entityUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">View ${entityType === "goal" ? "Goal" : "Issue"}</a>
                </td>
              </tr>
            </table>

            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">

            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because your RACI role on a ${entityLabel} in DayZero changed.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: recipientEmail,
    subject,
    html,
    text,
  });
}

export async function sendGoalRaciAssignedEmail(
  recipientEmail: string,
  recipientName: string,
  adderName: string,
  goalTitle: string,
  goalId: string,
  roleLabel: string,
): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const goalUrl = `${baseUrl}/goals/${goalId}`;
  const settingsUrl = `${baseUrl}/settings`;

  const subject = `${adderName} added you as ${roleLabel} on "${goalTitle}"`;

  const text = `Hi ${recipientName},

${adderName} added you as ${roleLabel} on the goal "${goalTitle}".

You'll receive notifications when this goal is updated.

View the goal: ${goalUrl}

---
You received this email because you were assigned a RACI role on a goal in DayZero.
To manage your notification preferences, visit: ${settingsUrl}`;

  const html = `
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
            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 24px; color: #374151;">Hi ${recipientName},</p>

            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 24px; color: #374151;">
              <strong>${adderName}</strong> added you as <strong>${roleLabel}</strong> on the goal:
            </p>

            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px 0;">
              <tr>
                <td style="padding: 16px; background-color: #f3f4f6; border-left: 4px solid #0ea5e9; border-radius: 4px;">
                  <p style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">${goalTitle}</p>
                </td>
              </tr>
            </table>

            <p style="margin: 0 0 24px 0; font-size: 14px; color: #6b7280;">
              You'll receive notifications when this goal is updated.
            </p>

            <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
              <tr>
                <td style="background-color: #0ea5e9; border-radius: 6px;">
                  <a href="${goalUrl}" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">View Goal</a>
                </td>
              </tr>
            </table>

            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">

            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              You received this email because you were assigned a RACI role on a goal in DayZero.<br>
              <a href="${settingsUrl}" style="color: #6b7280;">Manage notification preferences</a>
            </p>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  return sendEmail({
    to: recipientEmail,
    subject,
    html,
    text,
  });
}
