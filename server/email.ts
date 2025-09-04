import { MailService } from '@sendgrid/mail';

if (!process.env.SENDGRID_API_KEY) {
  throw new Error("SENDGRID_API_KEY environment variable must be set");
}

const mailService = new MailService();
mailService.setApiKey(process.env.SENDGRID_API_KEY!);

interface EmailParams {
  to: string;
  from: string;
  subject: string;
  text?: string;
  html?: string;
}

export async function sendEmail(params: EmailParams): Promise<boolean> {
  try {
    await mailService.send({
      to: params.to,
      from: params.from,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return true;
  } catch (error) {
    console.error('SendGrid email error:', error);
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
    from: 'noreply@dayzero.team', // You might want to make this configurable
    subject,
    text: textContent,
    html: htmlContent,
  });
}