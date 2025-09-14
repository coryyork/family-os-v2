import { createHmac, timingSafeEqual } from "crypto";
// Note: For proper timezone handling with date-fns-tz
// import { zonedTimeToUtc } from "date-fns-tz";

export interface ParsedEmail {
  recipient: string;
  sender: string;
  subject: string;
  textBody?: string;
  htmlBody?: string;
  messageId: string;
  timestamp: Date;
  provider: string;
}

export interface ExtractedToken {
  userId: string;
  token: string;
}

/**
 * Verify IP allowlist for SendGrid webhooks
 * SendGrid Inbound Parse uses IP allowlist, not HMAC signatures
 */
export function verifyInboundParseIP(clientIP: string): boolean {
  if (!clientIP) {
    console.warn("[SECURITY] No client IP provided for verification");
    return false;
  }
  
  // SendGrid IP ranges for Inbound Parse (as of 2024)
  // These should be updated based on SendGrid's current documentation
  const allowedIPs = [
    '149.72.172.0/24',
    '149.72.173.0/24', 
    '149.72.174.0/24',
    '149.72.175.0/24',
    '149.72.176.0/24',
    '149.72.177.0/24',
    '149.72.178.0/24',
    '149.72.179.0/24',
    // Add localhost for testing
    '127.0.0.1',
    '::1'
  ];
  
  try {
    // Simple IP check - in production, use a proper IP range checker
    for (const allowedRange of allowedIPs) {
      if (allowedRange.includes('/')) {
        // This is a simplified check - in production use proper CIDR matching
        const baseIP = allowedRange.split('/')[0];
        const subnet = baseIP.split('.').slice(0, 3).join('.');
        if (clientIP.startsWith(subnet)) {
          return true;
        }
      } else {
        if (clientIP === allowedRange) {
          return true;
        }
      }
    }
    
    console.warn(`[SECURITY] IP ${clientIP} not in allowlist`);
    return false;
  } catch (error) {
    console.error("Error verifying IP allowlist:", error);
    return false;
  }
}

/**
 * Extract Message-ID from email headers string
 */
export function extractMessageId(headers: string): string | null {
  if (!headers || typeof headers !== 'string') return null;
  
  try {
    // Headers can be folded across multiple lines
    // Unfold headers first by joining continuation lines
    const unfoldedHeaders = headers
      .replace(/\r?\n[ \t]+/g, ' ')  // Unfold folded headers
      .replace(/\r/g, '')           // Normalize line endings
      .split('\n');
    
    for (const line of unfoldedHeaders) {
      const trimmed = line.trim();
      // Check for Message-ID header (case insensitive)
      const messageIdMatch = trimmed.match(/^message-id:\s*(.+)$/i);
      if (messageIdMatch) {
        const messageId = messageIdMatch[1].trim();
        // Remove angle brackets if present and return
        return messageId.replace(/^<|>$/g, '');
      }
    }
    
    console.log("[MESSAGE_ID] No Message-ID found in headers");
    return null;
  } catch (error) {
    console.error("Error extracting Message-ID from headers:", error);
    return null;
  }
}

/**
 * Parse SendGrid Inbound Parse payload (multipart/form-data)
 */
export function parseSendGridInboundParse(formData: any): ParsedEmail | null {
  try {
    // Log detailed form data structure for debugging
    console.log("[PARSE] Form data structure:", {
      keys: Object.keys(formData || {}),
      hasFrom: !!formData?.from,
      hasTo: !!formData?.to,
      hasSubject: !!formData?.subject,
      hasText: !!formData?.text,
      hasHtml: !!formData?.html,
      hasHeaders: !!formData?.headers,
      textLength: formData?.text?.length || 0,
      htmlLength: formData?.html?.length || 0
    });
    
    // Validate that formData exists and has required fields
    if (!formData || typeof formData !== 'object') {
      console.error("[PARSE] Invalid or missing form data:", typeof formData);
      return null;
    }
    
    // Validate required fields for Inbound Parse
    if (!formData.from || !formData.to) {
      console.warn("[PARSE] Missing required fields in Inbound Parse data:", { 
        from: formData.from, 
        to: formData.to,
        allKeys: Object.keys(formData)
      });
      return null;
    }

    // Extract Message-ID from headers for idempotency
    const messageId = extractMessageId(formData.headers) || `inbound-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    
    // Handle subject - use first line of text if subject is empty
    let subject = formData.subject || formData.Subject || '';
    if (!subject.trim()) {
      const textContent = formData.text || '';
      const firstLine = textContent.split('\n')[0]?.trim();
      subject = firstLine ? `[No Subject] ${firstLine.substring(0, 50)}...` : '[No Subject]';
    }

    // Create the parsed email object
    const parsedEmail = {
      recipient: formData.to || formData.To,
      sender: formData.from || formData.From,
      subject: subject,
      textBody: formData.text || formData.Text || '',
      htmlBody: formData.html || formData.Html || '',
      messageId: messageId,
      timestamp: new Date(),
      provider: 'sendgrid'
    };
    
    console.log("[PARSE] Successfully parsed email:", {
      messageId: parsedEmail.messageId,
      recipient: parsedEmail.recipient,
      sender: parsedEmail.sender,
      subject: parsedEmail.subject,
      textLength: parsedEmail.textBody.length,
      htmlLength: parsedEmail.htmlBody.length
    });
    
    return parsedEmail;
  } catch (error) {
    console.error("Error parsing SendGrid Inbound Parse:", error);
    return null;
  }
}

/**
 * Extract user token from inbound email address format: u-{userId}-{token}@inbound.domain.com
 * Also supports plus addressing: u-{userId}-{token}+anything@inbound.domain.com
 */
export function extractTokenFromEmail(email: string): ExtractedToken | null {
  try {
    if (!email || typeof email !== 'string') {
      return null;
    }

    const emailParts = email.split('@');
    if (emailParts.length !== 2) {
      return null;
    }

    let localPart = emailParts[0];
    
    // Handle plus addressing - remove everything after + if present
    const plusIndex = localPart.indexOf('+');
    if (plusIndex !== -1) {
      localPart = localPart.substring(0, plusIndex);
    }
    
    // Match pattern: u-{userId}-{token}
    const tokenMatch = localPart.match(/^u-([a-f0-9-]+)-([a-f0-9]+)$/i);
    
    if (!tokenMatch) {
      console.warn("Invalid inbound email format:", email, "(local part:", localPart, ")");
      return null;
    }

    const [, userId, token] = tokenMatch;
    
    // Basic validation
    if (!userId || !token) {
      return null;
    }

    return { userId, token };
  } catch (error) {
    console.error("Error extracting token from email:", error);
    return null;
  }
}

/**
 * Convert HTML to plain text for todo descriptions
 */
export function htmlToText(html: string): string {
  if (!html) return '';
  
  try {
    return html
      // Remove script and style elements completely
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/(script|style)>/gi, '')
      // Convert common block elements to newlines
      .replace(/<\/(p|div|br|h[1-6]|li)>/gi, '\n')
      // Convert list items to bullet points
      .replace(/<li[^>]*>/gi, '• ')
      // Remove all remaining HTML tags
      .replace(/<[^>]*>/g, '')
      // Decode common HTML entities
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      // Normalize whitespace
      .replace(/\n\s*\n/g, '\n\n')  // Multiple newlines to double newline
      .replace(/[ \t]+/g, ' ')      // Multiple spaces/tabs to single space
      .trim();
  } catch (error) {
    console.error("Error converting HTML to text:", error);
    return html; // Fallback to original if conversion fails
  }
}

/**
 * Extract clean text content from email body
 */
export function extractTextContent(textBody?: string, htmlBody?: string): string {
  // Prefer plain text if available
  if (textBody && textBody.trim()) {
    return textBody.trim();
  }
  
  // Fall back to HTML conversion
  if (htmlBody && htmlBody.trim()) {
    return htmlToText(htmlBody);
  }
  
  return '';
}

/**
 * Create a due date for the same day at 5:00 PM in user's timezone, then convert to UTC for storage
 * Uses timezone offset approximation until date-fns-tz can be properly configured
 */
export function createTodoDueDate(receivedDate: Date, userTimezone: string = 'UTC'): Date {
  try {
    console.log(`[TIMEZONE] Creating due date for timezone: ${userTimezone}`);
    
    // Get the date components in the user's timezone
    // This uses the user's local date, not UTC date
    const localDate = new Date(receivedDate.toLocaleString('en-US', { timeZone: userTimezone }));
    const year = localDate.getFullYear();
    const month = localDate.getMonth();
    const date = localDate.getDate();
    
    // Create 5:00 PM in the user's timezone using toLocaleString for accuracy
    const dueDateString = `${year}-${(month + 1).toString().padStart(2, '0')}-${date.toString().padStart(2, '0')}T17:00:00`;
    
    // Parse this as if it's in the user's timezone, then get UTC
    // This is more accurate than manual offset calculations
    const localDueDate = new Date(dueDateString);
    
    // Get the timezone offset for the specific date (handles DST properly)
    const userTimezoneMsOffset = getTimezoneOffset(userTimezone, localDueDate);
    
    // Convert to UTC by subtracting the timezone offset
    const utcDueDate = new Date(localDueDate.getTime() - userTimezoneMsOffset);
    
    console.log("[TIMEZONE] Due date calculation:", {
      receivedDate: receivedDate.toISOString(),
      userTimezone,
      localDueDate: localDueDate.toISOString(),
      timezonOffset: userTimezoneMsOffset / (1000 * 60 * 60), // hours
      utcDueDate: utcDueDate.toISOString()
    });
    
    return utcDueDate;
  } catch (error) {
    console.error("Error creating todo due date:", error);
    // Fallback: same day at 5 PM UTC
    const fallbackDate = new Date(receivedDate);
    fallbackDate.setUTCHours(17, 0, 0, 0);
    return fallbackDate;
  }
}

/**
 * Get timezone offset in milliseconds for a specific date and timezone
 * This properly handles DST transitions
 */
function getTimezoneOffset(timezone: string, date: Date): number {
  try {
    // Create dates in both UTC and the target timezone
    const utcDate = new Date(date.getTime());
    const tzDate = new Date(date.toLocaleString('en-US', { timeZone: timezone }));
    
    // The difference is the timezone offset
    return tzDate.getTime() - utcDate.getTime();
  } catch (error) {
    console.error(`Error calculating timezone offset for ${timezone}:`, error);
    // Fallback to UTC offset
    return 0;
  }
}

/**
 * Sanitize email content to prevent XSS and other security issues
 */
export function sanitizeContent(content: string): string {
  if (!content) return '';
  
  try {
    return content
      // Remove potentially dangerous characters/sequences
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '')
      // Limit length to prevent DoS
      .slice(0, 10000) // Max 10k characters
      .trim();
  } catch (error) {
    console.error("Error sanitizing content:", error);
    return '';
  }
}

/**
 * Validate email data before processing
 */
export function validateEmailData(email: ParsedEmail): string[] {
  const errors: string[] = [];
  
  if (!email.recipient) {
    errors.push('Missing recipient address');
  }
  
  if (!email.sender) {
    errors.push('Missing sender address');
  }
  
  if (!email.messageId) {
    errors.push('Missing message ID');
  }
  
  if (!email.subject || email.subject.trim().length === 0) {
    errors.push('Missing or empty subject');
  }
  
  // Check recipient format
  if (email.recipient && !extractTokenFromEmail(email.recipient)) {
    errors.push('Invalid inbound email format');
  }
  
  return errors;
}

/**
 * Check if IP verification is enabled via environment
 */
export function isIPVerificationEnabled(): boolean {
  const enabled = process.env.SENDGRID_INBOUND_IP_VERIFICATION;
  return enabled === 'true' || enabled === '1';
}

/**
 * Get client IP from Express request (handles proxies)
 */
export function getClientIP(req: any): string {
  return req.ip || 
         req.connection?.remoteAddress || 
         req.socket?.remoteAddress ||
         req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
         'unknown';
}