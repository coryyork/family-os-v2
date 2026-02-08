import { google } from 'googleapis';
import { googleCalendarService } from './google-calendar-service';

export interface ChatSpace {
  name: string;
  displayName: string;
  type: string;
  singleUserBotDm?: boolean;
  spaceThreadingState?: string;
  memberCount?: number;
}

export interface ChatMessage {
  name: string;
  text: string;
  sender?: {
    name: string;
    displayName: string;
    type: string;
  };
  createTime: string;
  space?: {
    name: string;
    displayName?: string;
  };
}

export class GoogleChatService {
  async listSpaces(userId: string): Promise<ChatSpace[]> {
    const { oauth2Client } = await googleCalendarService.getValidConnection(userId);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    try {
      const response = await chat.spaces.list({
        pageSize: 100
      });

      const spaces = response.data.spaces || [];
      return spaces.map((s: any) => ({
        name: s.name || '',
        displayName: s.displayName || s.name || 'Direct Message',
        type: s.spaceType || s.type || 'UNKNOWN',
        singleUserBotDm: s.singleUserBotDm || false,
        spaceThreadingState: s.spaceThreadingState || '',
        memberCount: s.membershipCount || undefined
      }));
    } catch (error: any) {
      console.error('[Google Chat] Error listing spaces:', error?.message || error);
      throw this.wrapChatError(error);
    }
  }

  async findDirectMessage(userId: string, targetUserEmail: string): Promise<ChatSpace | null> {
    const { oauth2Client } = await googleCalendarService.getValidConnection(userId);

    try {
      const accessToken = (await oauth2Client.getAccessToken())?.token;
      if (!accessToken) {
        throw new Error('Could not get access token. Please reconnect your Google account.');
      }

      const url = `https://chat.googleapis.com/v1/spaces:findDirectMessage?name=users/${encodeURIComponent(targetUserEmail)}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        const errorBody = await response.text();
        throw { code: response.status, message: errorBody };
      }

      const data = await response.json();
      if (data?.name) {
        return {
          name: data.name,
          displayName: data.displayName || targetUserEmail,
          type: data.spaceType || 'DIRECT_MESSAGE',
          singleUserBotDm: data.singleUserBotDm || false
        };
      }
      return null;
    } catch (error: any) {
      if (error?.code === 404 || (error?.message || '').includes('not found') || (error?.message || '').includes('NOT_FOUND')) {
        return null;
      }
      console.error('[Google Chat] Error finding DM space:', error?.message || error);
      throw this.wrapChatError(error);
    }
  }

  async sendMessage(
    userId: string,
    spaceName: string,
    text: string
  ): Promise<ChatMessage> {
    const { oauth2Client } = await googleCalendarService.getValidConnection(userId);

    try {
      const accessToken = (await oauth2Client.getAccessToken())?.token;
      if (accessToken) {
        const tokenInfoRes = await fetch(`https://www.googleapis.com/oauth2/v1/tokeninfo?access_token=${accessToken}`);
        if (tokenInfoRes.ok) {
          const tokenInfo = await tokenInfoRes.json();
          const grantedScopes = (tokenInfo.scope || '').split(' ');
          const hasChatWrite = grantedScopes.some((s: string) => s.includes('chat.messages'));
          if (!hasChatWrite) {
            throw new Error('Google Chat message sending permission was not granted. Please disconnect and reconnect your Google account in Settings, and make sure to check ALL permission boxes during the Google approval screen.');
          }
        }
      }
    } catch (scopeError: any) {
      if (scopeError?.message?.includes('Chat message sending permission')) {
        throw scopeError;
      }
      console.warn('[Google Chat] Could not verify token scopes:', scopeError?.message);
    }

    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    try {
      console.log(`[Google Chat] Sending message to ${spaceName}, text length: ${text.length}`);
      const response = await chat.spaces.messages.create({
        parent: spaceName,
        requestBody: {
          text: text
        }
      });

      return {
        name: response.data.name || '',
        text: response.data.text || text,
        sender: response.data.sender ? {
          name: response.data.sender.name || '',
          displayName: response.data.sender.displayName || '',
          type: response.data.sender.type || ''
        } : undefined,
        createTime: response.data.createTime || new Date().toISOString(),
        space: response.data.space ? {
          name: response.data.space.name || '',
          displayName: response.data.space.displayName || ''
        } : undefined
      };
    } catch (error: any) {
      const errMsg = error?.message || '';
      console.error('[Google Chat] Error sending message via googleapis:', errMsg);
      
      if (errMsg.includes('Permission denied') || error?.code === 403) {
        console.log('[Google Chat] Trying direct REST API as fallback...');
        try {
          const accessToken = (await oauth2Client.getAccessToken())?.token;
          if (accessToken) {
            const url = `https://chat.googleapis.com/v1/${spaceName}/messages`;
            const response = await fetch(url, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ text })
            });
            
            if (response.ok) {
              const data = await response.json();
              console.log('[Google Chat] REST API fallback succeeded');
              return {
                name: data.name || '',
                text: data.text || text,
                sender: data.sender ? {
                  name: data.sender.name || '',
                  displayName: data.sender.displayName || '',
                  type: data.sender.type || ''
                } : undefined,
                createTime: data.createTime || new Date().toISOString(),
                space: data.space ? {
                  name: data.space.name || '',
                  displayName: data.space.displayName || ''
                } : undefined
              };
            }
            
            const errorBody = await response.text();
            console.error('[Google Chat] REST API fallback also failed:', response.status, errorBody);
            
            if (errorBody.includes('PERMISSION_DENIED') && errorBody.includes('Chat apps can only be used')) {
              throw new Error('Google Chat API requires the app to be properly configured as a Chat app in Google Cloud Console. Please update the Chat app HTTP endpoint URL to: ' + 
                `https://${process.env.REPLIT_DOMAINS?.split(',')[0] || 'your-domain'}/api/google-chat/webhook`);
            }
          }
        } catch (fallbackError: any) {
          if (fallbackError?.message?.includes('Chat app')) {
            throw fallbackError;
          }
          console.error('[Google Chat] REST fallback error:', fallbackError?.message);
        }
      }
      
      throw this.wrapChatError(error);
    }
  }

  async sendDirectMessage(
    userId: string,
    targetUserEmail: string,
    text: string
  ): Promise<ChatMessage> {
    let dmSpace = await this.findDirectMessage(userId, targetUserEmail);

    if (!dmSpace) {
      console.log(`[Google Chat] findDirectMessage returned null for ${targetUserEmail}, searching spaces list as fallback`);
      const spaces = await this.listSpaces(userId);
      const dmSpaces = spaces.filter(s =>
        s.type === 'DIRECT_MESSAGE' || s.type === 'DM'
      );
      const match = dmSpaces.find(s =>
        s.displayName?.toLowerCase().includes(targetUserEmail.split('@')[0].toLowerCase())
      );
      if (match) {
        dmSpace = match;
      }
    }

    if (!dmSpace) {
      throw new Error(`No existing Google Chat conversation found with ${targetUserEmail}. You may need to start a chat with this person in Google Chat first, or try using their space name from list_chat_spaces.`);
    }

    return this.sendMessage(userId, dmSpace.name, text);
  }

  private wrapChatError(error: any): Error {
    const msg = (error?.message || '').toLowerCase();
    const code = error?.code || error?.response?.status;

    if (msg.includes('no google calendar connection')) {
      return new Error('Google account is not connected. Please go to Settings > Integrations to connect your Google account.');
    }
    if (msg.includes('chat api has not been used') || msg.includes('accessnotconfigured') || (msg.includes('chat') && msg.includes('disabled')) || msg.includes('has not been used in project')) {
      return new Error('The Google Chat API is not enabled. To fix this: 1) Go to Google Cloud Console > APIs & Services > Library, 2) Search for "Google Chat API" and enable it, 3) Go to the Chat API Configuration tab and set up the Chat app (name, description, check "Receive 1:1 messages"), 4) Add the chat.spaces.readonly and chat.messages.create scopes to OAuth consent screen under Data Access, 5) Disconnect and reconnect your Google account in Settings.');
    }
    if (msg.includes('not a developer of') || msg.includes('chat app configuration') || msg.includes('app not configured') || (code === 403 && msg.includes('chat'))) {
      return new Error('The Google Chat API is enabled but the Chat app is not fully configured. Go to Google Cloud Console > Google Chat API > Configuration and ensure the app name, description, and functionality settings are filled in and saved.');
    }
    if (msg.includes('invalid_grant') || msg.includes('invalid_credential') || (msg.includes('token') && (msg.includes('expired') || msg.includes('revoked')))) {
      return new Error('Your Google login session has expired. Please disconnect and reconnect your Google account in Settings > Integrations.');
    }
    if (code === 401) {
      return new Error('Your Google login session has expired. Please disconnect and reconnect your Google account in Settings > Integrations.');
    }
    if (code === 403 || msg.includes('insufficient') || msg.includes('scope') || msg.includes('forbidden')) {
      return new Error('Google Chat permissions not granted. Please disconnect and reconnect your Google account in Settings > Integrations to grant Chat access.');
    }

    return new Error(`Google Chat error: ${error?.message || 'Unknown error'}`);
  }
}

export const googleChatService = new GoogleChatService();
