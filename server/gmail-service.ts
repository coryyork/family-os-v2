import { google } from 'googleapis';
import { googleCalendarService } from './google-calendar-service';

export interface GmailMessage {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  body?: string;
  isRead: boolean;
  labels: string[];
}

export interface GmailSendOptions {
  to: string;
  subject: string;
  body: string;
  cc?: string;
  bcc?: string;
}

export class GmailService {
  async listEmails(
    userId: string,
    options: {
      maxResults?: number;
      query?: string;
      labelIds?: string[];
    } = {}
  ): Promise<GmailMessage[]> {
    const { oauth2Client } = await googleCalendarService.getValidConnection(userId);
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    try {
      const response = await gmail.users.messages.list({
        userId: 'me',
        maxResults: options.maxResults || 10,
        q: options.query || '',
        labelIds: options.labelIds
      });

      if (!response.data.messages || response.data.messages.length === 0) {
        return [];
      }

      const messages = await Promise.all(
        response.data.messages.map(async (msg) => {
          return this.getEmailSummary(gmail, msg.id!);
        })
      );

      return messages.filter(Boolean) as GmailMessage[];
    } catch (error: any) {
      console.error('Error listing emails:', error);
      if (error.code === 403 || error.message?.includes('insufficient')) {
        throw new Error('Gmail access not authorized. Please reconnect your Google account in Settings > Integrations to grant email permissions.');
      }
      throw new Error('Failed to list emails from Gmail');
    }
  }

  private async getEmailSummary(gmail: any, messageId: string): Promise<GmailMessage | null> {
    try {
      const response = await gmail.users.messages.get({
        userId: 'me',
        id: messageId,
        format: 'metadata',
        metadataHeaders: ['Subject', 'From', 'To', 'Date']
      });

      const headers = response.data.payload?.headers || [];
      const getHeader = (name: string) => headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      return {
        id: response.data.id,
        threadId: response.data.threadId,
        subject: getHeader('Subject') || '(No Subject)',
        from: getHeader('From'),
        to: getHeader('To'),
        date: getHeader('Date'),
        snippet: response.data.snippet || '',
        isRead: !response.data.labelIds?.includes('UNREAD'),
        labels: response.data.labelIds || []
      };
    } catch (error) {
      console.error(`Error fetching email ${messageId}:`, error);
      return null;
    }
  }

  async getEmail(userId: string, messageId: string): Promise<GmailMessage | null> {
    const { oauth2Client } = await googleCalendarService.getValidConnection(userId);
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    try {
      const response = await gmail.users.messages.get({
        userId: 'me',
        id: messageId,
        format: 'full'
      });

      const headers = response.data.payload?.headers || [];
      const getHeader = (name: string) => headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      let body = '';
      const payload = response.data.payload;

      if (payload?.body?.data) {
        body = Buffer.from(payload.body.data, 'base64').toString('utf-8');
      } else if (payload?.parts) {
        const textPart = payload.parts.find((p: any) => p.mimeType === 'text/plain');
        const htmlPart = payload.parts.find((p: any) => p.mimeType === 'text/html');
        const part = textPart || htmlPart;
        if (part?.body?.data) {
          body = Buffer.from(part.body.data, 'base64').toString('utf-8');
        }
      }

      if (body.length > 3000) {
        body = body.substring(0, 3000) + '\n... (truncated)';
      }

      body = body.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

      return {
        id: response.data.id,
        threadId: response.data.threadId,
        subject: getHeader('Subject') || '(No Subject)',
        from: getHeader('From'),
        to: getHeader('To'),
        date: getHeader('Date'),
        snippet: response.data.snippet || '',
        body,
        isRead: !response.data.labelIds?.includes('UNREAD'),
        labels: response.data.labelIds || []
      };
    } catch (error: any) {
      console.error('Error fetching email:', error);
      if (error.code === 403 || error.message?.includes('insufficient')) {
        throw new Error('Gmail access not authorized. Please reconnect your Google account in Settings > Integrations to grant email permissions.');
      }
      throw new Error('Failed to fetch email from Gmail');
    }
  }

  async sendEmail(userId: string, options: GmailSendOptions): Promise<{ id: string; threadId: string }> {
    const { oauth2Client } = await googleCalendarService.getValidConnection(userId);
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    try {
      const messageParts = [
        `To: ${options.to}`,
        `Subject: ${options.subject}`,
        'Content-Type: text/plain; charset=utf-8',
        'MIME-Version: 1.0'
      ];

      if (options.cc) {
        messageParts.splice(1, 0, `Cc: ${options.cc}`);
      }
      if (options.bcc) {
        messageParts.splice(1, 0, `Bcc: ${options.bcc}`);
      }

      messageParts.push('', options.body);

      const rawMessage = Buffer.from(messageParts.join('\r\n'))
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      const response = await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: rawMessage
        }
      });

      return {
        id: response.data.id,
        threadId: response.data.threadId
      };
    } catch (error: any) {
      console.error('Error sending email:', error);
      if (error.code === 403 || error.message?.includes('insufficient')) {
        throw new Error('Gmail access not authorized. Please reconnect your Google account in Settings > Integrations to grant email permissions.');
      }
      throw new Error('Failed to send email via Gmail');
    }
  }

  async markAsRead(userId: string, messageId: string): Promise<void> {
    const { oauth2Client } = await googleCalendarService.getValidConnection(userId);
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    try {
      await gmail.users.messages.modify({
        userId: 'me',
        id: messageId,
        requestBody: {
          removeLabelIds: ['UNREAD']
        }
      });
    } catch (error: any) {
      console.error('Error marking email as read:', error);
      throw new Error('Failed to mark email as read');
    }
  }
}

export const gmailService = new GmailService();
