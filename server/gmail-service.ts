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
      console.error('Error listing emails:', error?.message || error);
      throw this.wrapGmailError(error);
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

  private extractBodyFromParts(parts: any[]): string {
    let textBody = '';
    let htmlBody = '';

    for (const part of parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        textBody = Buffer.from(part.body.data, 'base64').toString('utf-8');
      } else if (part.mimeType === 'text/html' && part.body?.data) {
        htmlBody = Buffer.from(part.body.data, 'base64').toString('utf-8');
      } else if (part.parts) {
        const nested = this.extractBodyFromParts(part.parts);
        if (nested && !textBody) {
          textBody = nested;
        }
      }
    }

    return textBody || htmlBody;
  }

  private parseEmailResponse(data: any): GmailMessage {
    const headers = data.payload?.headers || [];
    const getHeader = (name: string) => headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    let body = '';
    const payload = data.payload;

    if (payload?.body?.data) {
      body = Buffer.from(payload.body.data, 'base64').toString('utf-8');
    } else if (payload?.parts) {
      body = this.extractBodyFromParts(payload.parts);
    }

    if (body.length > 3000) {
      body = body.substring(0, 3000) + '\n... (truncated)';
    }

    body = body.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

    return {
      id: data.id,
      threadId: data.threadId,
      subject: getHeader('Subject') || '(No Subject)',
      from: getHeader('From'),
      to: getHeader('To'),
      date: getHeader('Date'),
      snippet: data.snippet || '',
      body: body || data.snippet || '',
      isRead: !data.labelIds?.includes('UNREAD'),
      labels: data.labelIds || []
    };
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

      return this.parseEmailResponse(response.data);
    } catch (error: any) {
      const code = error?.code || error?.response?.status;
      if (code === 404 || (error?.message || '').includes('not found')) {
        console.warn(`[Gmail] Message ${messageId} not found with format:full, trying metadata fallback`);
        try {
          const metaResponse = await gmail.users.messages.get({
            userId: 'me',
            id: messageId,
            format: 'metadata',
            metadataHeaders: ['Subject', 'From', 'To', 'Date']
          });
          const metaData = metaResponse.data;
          const headers = metaData.payload?.headers || [];
          const getHeader = (name: string) => headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
          return {
            id: metaData.id || messageId,
            threadId: metaData.threadId || '',
            subject: getHeader('Subject') || '(No Subject)',
            from: getHeader('From'),
            to: getHeader('To'),
            date: getHeader('Date'),
            snippet: metaData.snippet || '',
            body: metaData.snippet || '(Full email body could not be loaded. This is the preview.)',
            isRead: !metaData.labelIds?.includes('UNREAD'),
            labels: metaData.labelIds || []
          };
        } catch (metaError: any) {
          console.error('[Gmail] Metadata fallback also failed:', metaError?.message);
        }
      }
      console.error('Error fetching email:', error?.message || error);
      throw this.wrapGmailError(error);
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
      console.error('Error sending email:', error?.message || error);
      throw this.wrapGmailError(error);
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
  private wrapGmailError(error: any): Error {
    const origMsg = error?.message || '';
    const origCode = error?.code;
    const apiError = error?.response?.data?.error;
    const details = apiError?.message || '';
    const reason = apiError?.errors?.[0]?.reason || '';
    const combined = [origMsg, details, reason].filter(Boolean).join(' | ');
    const wrapped = new Error(combined || 'Unknown Gmail error') as any;
    wrapped.code = origCode;
    return wrapped;
  }
}

export const gmailService = new GmailService();
