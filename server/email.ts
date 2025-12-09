import sgMail from '@sendgrid/mail';

interface EmailParams {
  to: string;
  from?: string;
  subject: string;
  text?: string;
  html?: string;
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
  const dueDateText = dueDate ? ` due ${new Date(dueDate).toLocaleDateString()}` : '';
  
  const primaryDomain = process.env.REPLIT_DOMAINS 
    ? process.env.REPLIT_DOMAINS.split(',')[0].trim() 
    : 'your-app.replit.app';
  
  const baseUrl = process.env.REPLIT_DOMAINS 
    ? `https://${primaryDomain}` 
    : 'http://localhost:5000';
  
  console.log('📍 Email URL Debug:', {
    REPLIT_DOMAINS: process.env.REPLIT_DOMAINS,
    primaryDomain,
    NODE_ENV: process.env.NODE_ENV,
    baseUrl,
    finalUrl: `${baseUrl}/todos/${todoId}`
  });
  
  const todoUrl = `${baseUrl}/todos/${todoId}`;
  
  const subject = `New Task Assigned: ${todoTitle}`;
  const text = `Hi ${assigneeName},

You have been assigned a new task: "${todoTitle}"${dueDateText}

Assigned by: ${assignerName}
Team: ${teamName}

Click here to view this task directly:
${todoUrl}

Or log in to DayZero.TEAM to view all your tasks.

Best regards,
DayZero.TEAM`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(90deg, #3b82f6 0%, #06b6d4 100%); padding: 20px; text-align: center;">
        <h1 style="margin: 0; font-size: 24px; color: white;">DayZero.TEAM</h1>
        <p style="margin: 10px 0 0 0; color: #e2e8f0;">Task Assignment Notification</p>
      </div>
      
      <div style="padding: 30px;">
        <h2 style="color: #3b82f6; margin-top: 0;">New Task Assigned</h2>
        
        <div style="background: rgba(59, 130, 246, 0.1); border-left: 4px solid #3b82f6; padding: 16px; margin: 20px 0; border-radius: 4px;">
          <h3 style="margin: 0 0 10px 0; color: #60a5fa;">"${todoTitle}"</h3>
          ${dueDateText ? `<p style="margin: 5px 0; color: #fbbf24;"><strong>Due:</strong> ${new Date(dueDate!).toLocaleDateString()}</p>` : ''}
        </div>
        
        <div style="margin: 20px 0;">
          <p style="margin: 5px 0;"><strong>Assigned by:</strong> ${assignerName}</p>
          <p style="margin: 5px 0;"><strong>Team:</strong> ${teamName}</p>
        </div>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${todoUrl}" style="display: inline-block; background: linear-gradient(90deg, #3b82f6 0%, #06b6d4 100%); color: white; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: bold; margin-bottom: 20px;">View Task</a>
          <p style="color: #94a3b8; margin: 20px 0 0 0; font-size: 14px;">Or log in to DayZero.TEAM to view all your tasks.</p>
        </div>
      </div>
      
      <div style="background: #1e293b; padding: 15px; text-align: center; color: #64748b; font-size: 12px;">
        <p style="margin: 0;">This is an automated message from DayZero.TEAM</p>
      </div>
    </div>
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
      relatedEntityType: 'todo'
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
  const primaryDomain = process.env.REPLIT_DOMAINS 
    ? process.env.REPLIT_DOMAINS.split(',')[0].trim() 
    : 'your-app.replit.app';
  
  const baseUrl = process.env.REPLIT_DOMAINS 
    ? `https://${primaryDomain}` 
    : 'http://localhost:5000';
  
  const todoUrl = `${baseUrl}/todos/${todoId}`;
  
  const subject = `You were mentioned by ${commenterName} in "${todoTitle}"`;
  const text = `Hi ${mentionedUserName},

${commenterName} mentioned you in a comment on the task: "${todoTitle}"

Comment: "${commentContent}"

Click here to view the task and respond:
${todoUrl}

Best regards,
DayZero.TEAM`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(90deg, #8b5cf6 0%, #06b6d4 100%); padding: 20px; text-align: center;">
        <h1 style="margin: 0; font-size: 24px; color: white;">DayZero.TEAM</h1>
        <p style="margin: 10px 0 0 0; color: #e2e8f0;">You Were Mentioned</p>
      </div>
      
      <div style="padding: 30px;">
        <h2 style="color: #8b5cf6; margin-top: 0;">New Mention Notification</h2>
        
        <p style="color: #e2e8f0; font-size: 16px;">Hi ${mentionedUserName},</p>
        <p style="color: #e2e8f0;">${commenterName} mentioned you in a comment on the following task:</p>
        
        <div style="background: rgba(139, 92, 246, 0.1); border-left: 4px solid #8b5cf6; padding: 16px; margin: 20px 0; border-radius: 4px;">
          <h3 style="margin: 0 0 10px 0; color: #a78bfa;">"${todoTitle}"</h3>
        </div>
        
        <div style="background: rgba(6, 182, 212, 0.1); border-left: 4px solid #06b6d4; padding: 16px; margin: 20px 0; border-radius: 4px;">
          <p style="margin: 0; color: #67e8f9; font-style: italic;">"${commentContent}"</p>
          <p style="margin: 10px 0 0 0; color: #94a3b8; font-size: 14px;">- ${commenterName}</p>
        </div>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${todoUrl}" style="display: inline-block; background: linear-gradient(90deg, #8b5cf6 0%, #06b6d4 100%); color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
            View Task & Respond
          </a>
        </div>
        
        <div style="border-top: 1px solid #374151; margin-top: 30px; padding-top: 20px; text-align: center; color: #94a3b8; font-size: 12px;">
          <p style="margin: 0;">This notification was sent because you were mentioned in a task comment.</p>
          <p style="margin: 5px 0 0 0;">Reply directly on the task page to join the conversation.</p>
        </div>
      </div>
    </div>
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
  const primaryDomain = process.env.REPLIT_DOMAINS 
    ? process.env.REPLIT_DOMAINS.split(',')[0].trim() 
    : 'your-app.replit.app';
  
  const baseUrl = process.env.REPLIT_DOMAINS 
    ? `https://${primaryDomain}` 
    : 'http://localhost:5000';
  
  const goalUrl = `${baseUrl}/goals/${goalId}`;
  
  const subject = `You were mentioned by ${commenterName} in goal "${goalTitle}"`;
  const text = `Hi ${mentionedUserName},

${commenterName} mentioned you in a comment on the goal: "${goalTitle}"

Comment: "${commentContent}"

Click here to view the goal and respond:
${goalUrl}

Best regards,
DayZero.TEAM`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(90deg, #10b981 0%, #06b6d4 100%); padding: 20px; text-align: center;">
        <h1 style="margin: 0; font-size: 24px; color: white;">DayZero.TEAM</h1>
        <p style="margin: 10px 0 0 0; color: #e2e8f0;">You Were Mentioned in a Goal</p>
      </div>
      
      <div style="padding: 30px;">
        <h2 style="color: #10b981; margin-top: 0;">New Mention in Goal</h2>
        
        <p style="color: #e2e8f0; font-size: 16px;">Hi ${mentionedUserName},</p>
        <p style="color: #e2e8f0;">${commenterName} mentioned you in a comment on the following goal:</p>
        
        <div style="background: rgba(16, 185, 129, 0.1); border-left: 4px solid #10b981; padding: 16px; margin: 20px 0; border-radius: 4px;">
          <h3 style="margin: 0 0 10px 0; color: #34d399;">"${goalTitle}"</h3>
        </div>
        
        <div style="background: rgba(6, 182, 212, 0.1); border-left: 4px solid #06b6d4; padding: 16px; margin: 20px 0; border-radius: 4px;">
          <p style="margin: 0; color: #67e8f9; font-style: italic;">"${commentContent}"</p>
          <p style="margin: 10px 0 0 0; color: #94a3b8; font-size: 14px;">- ${commenterName}</p>
        </div>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${goalUrl}" style="display: inline-block; background: linear-gradient(90deg, #10b981 0%, #06b6d4 100%); color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
            View Goal & Respond
          </a>
        </div>
        
        <div style="border-top: 1px solid #374151; margin-top: 30px; padding-top: 20px; text-align: center; color: #94a3b8; font-size: 12px;">
          <p style="margin: 0;">This notification was sent because you were mentioned in a goal comment.</p>
          <p style="margin: 5px 0 0 0;">Reply directly on the goal page to join the conversation.</p>
        </div>
      </div>
    </div>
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
  const primaryDomain = process.env.REPLIT_DOMAINS 
    ? process.env.REPLIT_DOMAINS.split(',')[0].trim() 
    : 'your-app.replit.app';
  
  const baseUrl = process.env.REPLIT_DOMAINS 
    ? `https://${primaryDomain}` 
    : 'http://localhost:5000';

  const scorecardUrl = `${baseUrl}/my-day-zero`;
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const subject = `📊 Daily Metrics Reminder - ${metrics.length} metric${metrics.length > 1 ? 's' : ''} to update`;

  const metricListText = metrics.map((m, i) => `${i + 1}. ${m.title}${m.description ? ` - ${m.description}` : ''}`).join('\n');
  
  const text = `Hi ${userName},

This is your daily reminder to update your scorecard metrics for ${today}.

You have ${metrics.length} daily metric${metrics.length > 1 ? 's' : ''} to update:

${metricListText}

Click here to update your metrics:
${scorecardUrl}

Keeping your metrics up to date helps your team stay aligned and track progress effectively.

Best regards,
DayZero.TEAM`;

  const metricListHtml = metrics.map((m, i) => `
    <div style="background: rgba(59, 130, 246, 0.1); border-left: 4px solid #3b82f6; padding: 12px 16px; margin: 10px 0; border-radius: 4px;">
      <div style="display: flex; align-items: center;">
        <span style="background: #3b82f6; color: white; border-radius: 50%; width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: bold; margin-right: 12px;">${i + 1}</span>
        <div>
          <h4 style="margin: 0; color: #60a5fa; font-size: 14px;">${m.title}</h4>
          ${m.description ? `<p style="margin: 4px 0 0 0; color: #94a3b8; font-size: 12px;">${m.description}</p>` : ''}
        </div>
      </div>
    </div>
  `).join('');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(90deg, #f59e0b 0%, #f97316 100%); padding: 20px; text-align: center;">
        <h1 style="margin: 0; font-size: 24px; color: white;">DayZero.TEAM</h1>
        <p style="margin: 10px 0 0 0; color: #fef3c7;">Daily Metrics Reminder</p>
      </div>
      
      <div style="padding: 30px;">
        <p style="color: #e2e8f0; font-size: 16px; margin-top: 0;">Hi ${userName},</p>
        
        <p style="color: #e2e8f0;">This is your daily reminder to update your scorecard metrics for <strong>${today}</strong>.</p>
        
        <div style="background: rgba(251, 191, 36, 0.1); border: 1px solid #f59e0b; border-radius: 8px; padding: 16px; margin: 20px 0;">
          <h3 style="color: #fbbf24; margin: 0 0 8px 0; font-size: 16px;">
            📊 You have ${metrics.length} daily metric${metrics.length > 1 ? 's' : ''} to update:
          </h3>
        </div>
        
        ${metricListHtml}
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${scorecardUrl}" style="display: inline-block; background: linear-gradient(90deg, #f59e0b 0%, #f97316 100%); color: white; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 6px rgba(0,0,0,0.2);">
            Update My Metrics Now
          </a>
        </div>
        
        <p style="color: #94a3b8; font-size: 14px; text-align: center;">
          Keeping your metrics up to date helps your team stay aligned and track progress effectively.
        </p>
        
        <div style="border-top: 1px solid #374151; margin-top: 30px; padding-top: 20px; text-align: center; color: #64748b; font-size: 12px;">
          <p style="margin: 0;">This is an automated daily reminder from DayZero.TEAM</p>
        </div>
      </div>
    </div>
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
  const primaryDomain = process.env.REPLIT_DOMAINS 
    ? process.env.REPLIT_DOMAINS.split(',')[0].trim() 
    : 'your-app.replit.app';
  
  const baseUrl = process.env.REPLIT_DOMAINS 
    ? `https://${primaryDomain}` 
    : 'http://localhost:5000';

  const dashboardUrl = `${baseUrl}/dashboard`;
  const trophyCaseUrl = `${baseUrl}/trophy-case`;

  let subject = '';
  let heading = '';
  let bodyText = '';
  let ctaText = '';
  let ctaUrl = dashboardUrl;
  let gradientColors = 'linear-gradient(90deg, #f97316 0%, #eab308 100%)'; // Orange-yellow for challenges

  switch (type) {
    case 'new_challenge':
      subject = `⚔️ ${challengerName} has challenged you to an Activity Ring Challenge!`;
      heading = 'New Challenge Incoming!';
      bodyText = `${challengerName} has challenged you to a 5-day Activity Ring Challenge! Compete to see who can close their activity rings more often.${message ? `\n\nTheir message: "${message}"` : ''}`;
      ctaText = 'View Challenge';
      break;
    case 'accepted':
      subject = `✅ ${challengerName} accepted your Activity Ring Challenge!`;
      heading = 'Challenge Accepted!';
      bodyText = `${challengerName} has accepted your Activity Ring Challenge! The competition begins now. May the best ring-closer win!`;
      ctaText = 'View Challenge';
      gradientColors = 'linear-gradient(90deg, #10b981 0%, #06b6d4 100%)';
      break;
    case 'declined':
      subject = `${challengerName} declined your Activity Ring Challenge`;
      heading = 'Challenge Declined';
      bodyText = `${challengerName} has declined your Activity Ring Challenge. No worries - you can challenge someone else!`;
      ctaText = 'Start New Challenge';
      gradientColors = 'linear-gradient(90deg, #6b7280 0%, #9ca3af 100%)';
      break;
    case 'forfeited':
      subject = `🏆 You won! ${challengerName} forfeited the Activity Ring Challenge`;
      heading = 'You Won by Forfeit!';
      bodyText = `${challengerName} has forfeited the Activity Ring Challenge. Congratulations - you win! A trophy has been added to your Trophy Case.`;
      ctaText = 'View Trophy Case';
      ctaUrl = trophyCaseUrl;
      gradientColors = 'linear-gradient(90deg, #eab308 0%, #f59e0b 100%)';
      break;
    case 'won':
      subject = `🏆 Congratulations! You won the Activity Ring Challenge!`;
      heading = 'Victory!';
      bodyText = `You defeated ${challengerName} in the Activity Ring Challenge! Your dedication to closing your rings paid off. A trophy has been added to your Trophy Case.`;
      ctaText = 'View Trophy Case';
      ctaUrl = trophyCaseUrl;
      gradientColors = 'linear-gradient(90deg, #eab308 0%, #f59e0b 100%)';
      break;
    case 'lost':
      subject = `Activity Ring Challenge Complete - ${challengerName} wins`;
      heading = 'Challenge Complete';
      bodyText = `Your Activity Ring Challenge against ${challengerName} has ended. They closed more rings this time. Keep pushing - you'll get them next time!`;
      ctaText = 'Start New Challenge';
      gradientColors = 'linear-gradient(90deg, #6b7280 0%, #9ca3af 100%)';
      break;
    case 'shared_victory':
      subject = `🏆 Shared Victory! You both won the Activity Ring Challenge!`;
      heading = 'Shared Victory!';
      bodyText = `Amazing! Both you and ${challengerName} completed all your rings every day! You both earn trophies for this incredible achievement.`;
      ctaText = 'View Trophy Case';
      ctaUrl = trophyCaseUrl;
      gradientColors = 'linear-gradient(90deg, #8b5cf6 0%, #ec4899 100%)';
      break;
  }

  const text = `Hi ${recipientName},

${bodyText}

${ctaText}: ${ctaUrl}

Best regards,
DayZero.TEAM`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: white; border-radius: 12px; overflow: hidden;">
      <div style="background: ${gradientColors}; padding: 20px; text-align: center;">
        <h1 style="margin: 0; font-size: 24px; color: white;">DayZero.TEAM</h1>
        <p style="margin: 10px 0 0 0; color: rgba(255,255,255,0.9);">Activity Ring Challenge</p>
      </div>
      
      <div style="padding: 30px;">
        <div style="text-align: center; margin-bottom: 20px;">
          <span style="font-size: 48px;">⚔️</span>
        </div>
        
        <h2 style="color: #f97316; margin-top: 0; text-align: center;">${heading}</h2>
        
        <p style="color: #e2e8f0; font-size: 16px;">Hi ${recipientName},</p>
        
        <p style="color: #e2e8f0; line-height: 1.6;">${bodyText.replace(/\n/g, '<br>')}</p>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${ctaUrl}" style="display: inline-block; background: ${gradientColors}; color: white; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 6px rgba(0,0,0,0.2);">
            ${ctaText}
          </a>
        </div>
        
        <div style="border-top: 1px solid #374151; margin-top: 30px; padding-top: 20px; text-align: center; color: #64748b; font-size: 12px;">
          <p style="margin: 0;">This is an Activity Ring Challenge notification from DayZero.TEAM</p>
        </div>
      </div>
    </div>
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
  const subject = `You've been added to ${teamName} on DayZero.TEAM`;
  
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 8px 8px 0 0; text-align: center; }
            .header h1 { margin: 0; color: white; font-size: 24px; }
            .content { padding: 30px; background-color: #f8f9fa; }
            .highlight { 
                background-color: white; 
                padding: 20px; 
                border-radius: 8px; 
                margin: 20px 0;
                border-left: 4px solid #667eea;
            }
            .button { 
                display: inline-block; 
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white; 
                padding: 14px 28px; 
                text-decoration: none; 
                border-radius: 6px; 
                margin: 20px 0;
                font-weight: bold;
            }
            .footer { 
                padding: 20px; 
                text-align: center;
                font-size: 12px; 
                color: #666;
                background-color: #f1f1f1;
                border-radius: 0 0 8px 8px;
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>Welcome to the Team!</h1>
            </div>
            
            <div class="content">
                <p>Hi ${userName},</p>
                
                <p>Great news! <strong>${addedByName}</strong> has added you to the <strong>${teamName}</strong> team at ${companyName}.</p>
                
                <div class="highlight">
                    <p style="margin: 0;"><strong>Team:</strong> ${teamName}</p>
                    <p style="margin: 10px 0 0 0;"><strong>Organization:</strong> ${companyName}</p>
                </div>
                
                <p>You now have access to all team resources, including:</p>
                <ul>
                    <li>Team goals and metrics</li>
                    <li>Shared todos and projects</li>
                    <li>Team meetings and discussions</li>
                    <li>Scorecards and accountability tracking</li>
                </ul>
                
                <div style="text-align: center;">
                    <a href="${appUrl}" class="button">View Your Team</a>
                </div>
            </div>
            
            <div class="footer">
                <p>This notification was sent by DayZero.TEAM</p>
            </div>
        </div>
    </body>
    </html>
  `;
  
  const textContent = `Hi ${userName},

Great news! ${addedByName} has added you to the ${teamName} team at ${companyName}.

You now have access to all team resources, including team goals, shared todos, meetings, and scorecards.

Visit ${appUrl} to view your team.

- The DayZero.TEAM`;

  return sendEmail({
    to: userEmail,
    subject,
    html: htmlContent,
    text: textContent,
  });
}
