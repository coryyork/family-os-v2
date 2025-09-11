import { storage } from "./storage";
import { insertTodoSchema } from "@shared/schema";
import { createHmac, timingSafeEqual } from "crypto";

// SendGrid inbound email webhook payload structure
interface SendGridEmailWebhook {
  to: string;
  from: string;
  subject: string;
  text?: string;
  html?: string;
  attachments?: number;
  attachment_info?: any;
  envelope?: {
    to: string[];
    from: string;
  };
  charsets?: any;
  SPF?: string;
}

interface ProcessedEmailData {
  senderEmail: string;
  recipientEmail: string;
  subject: string;
  textBody?: string;
  htmlBody?: string;
}

export class EmailWebhookService {
  /**
   * Normalize email address (lowercase and trim)
   */
  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * Parse SendGrid inbound email webhook payload
   */
  parseEmailWebhook(payload: SendGridEmailWebhook): ProcessedEmailData {
    // Use envelope.to[0] when available for more reliable recipient detection
    const recipientEmail = payload.envelope?.to?.[0] || payload.to || '';
    
    return {
      senderEmail: this.normalizeEmail(payload.from || ''),
      recipientEmail: this.normalizeEmail(recipientEmail),
      subject: payload.subject || 'Untitled Email',
      textBody: payload.text,
      htmlBody: payload.html,
    };
  }

  /**
   * Create a due date for the same day at 5 PM
   */
  createDueDate(): Date {
    const now = new Date();
    const dueDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0, 0); // 5 PM today
    
    // If it's already past 5 PM today, set it for tomorrow at 5 PM
    if (now.getHours() >= 17) {
      dueDate.setDate(dueDate.getDate() + 1);
    }
    
    return dueDate;
  }

  /**
   * Extract todo description from email content
   */
  extractTodoDescription(textBody?: string, htmlBody?: string): string {
    if (textBody) {
      // Clean up common email artifacts
      return textBody
        .replace(/^\s*>.*$/gm, '') // Remove quoted text lines starting with >
        .replace(/On .* wrote:/g, '') // Remove "On [date] [person] wrote:" lines
        .replace(/-----Original Message-----[\s\S]*/i, '') // Remove forwarded email content
        .replace(/\n{3,}/g, '\n\n') // Collapse multiple newlines
        .trim();
    }
    
    if (htmlBody) {
      // For HTML, just use a simple cleanup - in production you'd want to use a proper HTML parser
      return htmlBody
        .replace(/<[^>]*>/g, '') // Strip HTML tags
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .trim();
    }
    
    return 'Email content not available';
  }

  /**
   * Determine todo priority based on email subject
   */
  determinePriority(subject: string): "1" | "2" | "3" | "4" | "5" {
    const urgentKeywords = ['urgent', 'asap', 'emergency', 'critical', 'immediate'];
    const highKeywords = ['important', 'priority', 'deadline'];
    
    const lowerSubject = subject.toLowerCase();
    
    if (urgentKeywords.some(keyword => lowerSubject.includes(keyword))) {
      return "1"; // Highest priority
    }
    
    if (highKeywords.some(keyword => lowerSubject.includes(keyword))) {
      return "2"; // High priority
    }
    
    return "3"; // Medium priority (default)
  }

  /**
   * Process incoming email and create a todo
   */
  async processEmailToTodo(emailData: ProcessedEmailData): Promise<{ success: boolean; todoId?: string; error?: string }> {
    try {
      // Find user by email (recipient - the person who received the email)
      const user = await storage.getUserByEmail(emailData.recipientEmail);
      
      if (!user) {
        console.log(`Email processing: User not found for email ${emailData.recipientEmail}`);
        return { 
          success: false, 
          error: `User not found for email address: ${emailData.recipientEmail}` 
        };
      }

      // Get user's teams to find their private team
      const userTeams = await storage.getUserTeams(user.id);
      
      if (userTeams.length === 0) {
        console.log(`Email processing: No teams found for user ${user.id}`);
        return { 
          success: false, 
          error: `No teams found for user ${user.name}` 
        };
      }

      // Find user's private team (contains user's name) or use the first team
      const privateTeam = userTeams.find(team => 
        team.name.includes(user.name) && team.name.includes('Private')
      ) || userTeams[0];

      // Extract and clean todo description
      const description = this.extractTodoDescription(emailData.textBody, emailData.htmlBody);
      
      // Create due date at 5 PM today (or tomorrow if past 5 PM)
      const dueDate = this.createDueDate();
      
      // Determine priority based on subject
      const priority = this.determinePriority(emailData.subject);

      // Create todo data
      const todoData = {
        title: `📧 ${emailData.subject}`,
        description: `Email from: ${emailData.senderEmail}\n\n${description}`,
        teamId: privateTeam.id,
        assigneeId: user.id,
        createdBy: user.id, // Required field - set to the email sender
        priority,
        status: "not_started" as const,
        dueDate,
        startDate: new Date(),
      };

      // Validate todo data
      const validatedTodo = insertTodoSchema.parse(todoData);
      
      // Create the todo
      const newTodo = await storage.createTodo(validatedTodo);
      
      // Create team activity for the new todo
      await storage.createTeamActivity({
        teamId: privateTeam.id,
        userId: user.id,
        action: 'todo_created',
        details: `Created todo from email: "${emailData.subject}"`,
        entityType: 'todo',
        entityId: newTodo.id,
        entityTitle: emailData.subject,
      });

      console.log(`✅ Email successfully processed into todo: ${newTodo.id} for user ${user.name}`);
      
      return { 
        success: true, 
        todoId: newTodo.id 
      };

    } catch (error) {
      console.error('❌ Error processing email to todo:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      };
    }
  }

  /**
   * Validate SendGrid webhook signature
   */
  validateWebhookSignature(payload: string, signature: string, timestamp?: string): boolean {
    try {
      const webhookSecret = process.env.SENDGRID_WEBHOOK_SECRET;
      
      if (!webhookSecret) {
        console.error('❌ SENDGRID_WEBHOOK_SECRET not configured - webhook security required');
        return false; // Reject requests when secret is not configured for security
      }

      if (!signature) {
        console.error('❌ Webhook signature missing');
        return false;
      }

      // SendGrid sends signature in format: sha256=<signature>
      const expectedSignature = signature.startsWith('sha256=') ? signature.substring(7) : signature;
      
      // Create HMAC signature using the payload
      const hmac = createHmac('sha256', webhookSecret);
      hmac.update(payload);
      const calculatedSignature = hmac.digest('hex');
      
      // Use timing-safe comparison
      const signatureMatch = timingSafeEqual(
        Buffer.from(expectedSignature, 'hex'),
        Buffer.from(calculatedSignature, 'hex')
      );
      
      if (!signatureMatch) {
        console.error('❌ Webhook signature validation failed');
        return false;
      }
      
      // Optional: Check timestamp to prevent replay attacks
      if (timestamp) {
        const requestTime = parseInt(timestamp);
        const currentTime = Math.floor(Date.now() / 1000);
        const timeDiff = Math.abs(currentTime - requestTime);
        
        // Reject requests older than 10 minutes (600 seconds)
        if (timeDiff > 600) {
          console.error('❌ Webhook timestamp too old, possible replay attack');
          return false;
        }
      }
      
      console.log('✅ Webhook signature validated successfully');
      return true;
    } catch (error) {
      console.error('❌ Error validating webhook signature:', error);
      return false;
    }
  }
}

export const emailWebhookService = new EmailWebhookService();