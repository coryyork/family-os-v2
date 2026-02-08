import { google } from 'googleapis';
import { storage } from './storage';
import type { GoogleCalendarConnection } from '@shared/schema';

// Google scopes - Calendar + Gmail + Chat access
const SCOPES = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.messages.create'
];

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  location?: string;
  attendees?: Array<{
    email: string;
    displayName?: string;
    responseStatus?: string;
  }>;
  creator?: {
    email: string;
    displayName?: string;
  };
  htmlLink?: string;
  status?: string;
}

export interface GoogleCalendar {
  id: string;
  summary: string;
  description?: string;
  primary?: boolean;
  accessRole?: string;
  backgroundColor?: string;
}

export class GoogleCalendarService {
  constructor() {
    // No shared state - everything is created per-request
  }

  /**
   * Create a fresh OAuth2 client for each request to prevent credential mixing
   */
  private createOAuth2Client() {
    const redirectUri = this.getSmartRedirectUri();
    
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    
    if (!clientId || !clientSecret) {
      console.error('❌ Missing Google OAuth credentials:', {
        hasClientId: !!clientId,
        hasClientSecret: !!clientSecret
      });
      throw new Error('Google Calendar OAuth is not properly configured. Please ensure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.');
    }
    
    console.log('🔧 Creating OAuth2 client with:', {
      clientId: clientId.substring(0, 10) + '...',
      clientSecret: clientSecret ? 'SET' : 'NOT SET',
      redirectUri
    });
    
    return new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri
    );
  }

  /**
   * Get smart redirect URI that automatically uses the correct domain for each environment.
   * In development (NODE_ENV=development), always uses the current Replit domain.
   * In production, uses GOOGLE_REDIRECT_URI if set, otherwise computes from domain.
   */
  private getSmartRedirectUri(): string {
    const isDevelopment = process.env.NODE_ENV === 'development';
    const envRedirectUri = process.env.GOOGLE_REDIRECT_URI;
    
    // In development mode, ALWAYS use the current Replit domain to avoid redirect_uri_mismatch
    if (isDevelopment && process.env.REPLIT_DOMAINS) {
      const domains = process.env.REPLIT_DOMAINS.split(',');
      const devRedirectUri = `https://${domains[0]}/api/google-calendar/callback`;
      console.log('🔧 Development mode: using current domain for redirect URI:', devRedirectUri);
      return devRedirectUri;
    }
    
    // In production or when REPLIT_DOMAINS not available, use env var if set
    if (envRedirectUri && envRedirectUri !== 'GOOGLE_REDIRECT_URI') {
      return envRedirectUri;
    }
    
    // Fallback: compute from REPLIT_DOMAINS or use localhost
    return this.getDefaultRedirectUri();
  }

  /**
   * Get default redirect URI based on current environment
   */
  private getDefaultRedirectUri(): string {
    // For Replit, use the current domain
    if (process.env.REPLIT_DOMAINS) {
      const domains = process.env.REPLIT_DOMAINS.split(',');
      return `https://${domains[0]}/api/google-calendar/callback`;
    }
    
    // Fallback for local development
    return `http://localhost:5000/api/google-calendar/callback`;
  }

  /**
   * Get the current redirect URI for setup information
   */
  public getCurrentRedirectUri(): string {
    return this.getSmartRedirectUri();
  }

  /**
   * Generate OAuth2 authorization URL for user to connect their Google Calendar
   */
  generateAuthUrl(state?: string): string {
    try {
      const oauth2Client = this.createOAuth2Client();
      const redirectUri = this.getSmartRedirectUri();
      
      console.log('🔗 Using redirect URI for Google OAuth:', redirectUri);
      console.log('🌍 Environment Details:', {
        NODE_ENV: process.env.NODE_ENV,
        REPLIT_DOMAINS: process.env.REPLIT_DOMAINS,
        GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
        actualRedirectUri: redirectUri
      });
      
      const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: SCOPES,
        prompt: 'consent', // Force consent to get refresh token
        state: state // Pass user ID or other state data
      });
      
      console.log('🚀 Generated Google OAuth URL (first 500 chars):', authUrl.substring(0, 500));
      
      return authUrl;
    } catch (error) {
      console.error('❌ Error generating OAuth URL:', error);
      throw error;
    }
  }

  /**
   * Exchange authorization code for access and refresh tokens
   */
  async exchangeCodeForTokens(code: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresAt: Date;
  }> {
    const oauth2Client = this.createOAuth2Client();
    
    try {
      const { tokens } = await oauth2Client.getToken(code);
      
      console.log('🔑 Google OAuth tokens received:', {
        hasAccessToken: !!tokens.access_token,
        hasRefreshToken: !!tokens.refresh_token,
        scope: tokens.scope || 'not returned',
        expiryDate: tokens.expiry_date
      });

      if (tokens.scope) {
        const grantedScopes = tokens.scope.split(' ');
        const chatReadGranted = grantedScopes.some(s => s.includes('chat.spaces'));
        const chatWriteGranted = grantedScopes.some(s => s.includes('chat.messages'));
        console.log(`🔑 Chat scopes: read=${chatReadGranted}, write=${chatWriteGranted}`);
        if (!chatWriteGranted) {
          console.warn('⚠️ Google Chat message sending scope was NOT granted by user');
        }
      }

      if (!tokens.access_token || !tokens.refresh_token) {
        throw new Error('Failed to get tokens from Google');
      }

      const expiresAt = new Date(Date.now() + (tokens.expiry_date || 3600000));

      return {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt
      };
    } catch (error) {
      console.error('Error exchanging code for tokens:', error);
      throw new Error('Failed to authenticate with Google Calendar');
    }
  }

  /**
   * Create OAuth2 client with user credentials and refresh token if needed
   */
  private async createAuthenticatedClient(connection: GoogleCalendarConnection): Promise<{ oauth2Client: any; connection: GoogleCalendarConnection }> {
    const oauth2Client = this.createOAuth2Client();
    const now = new Date();
    const tokenExpiresAt = new Date(connection.tokenExpiresAt);

    // Check if token needs refreshing (expires within 5 minutes)
    if (tokenExpiresAt.getTime() - now.getTime() < 5 * 60 * 1000) {
      try {
        // Set refresh token to get new access token
        oauth2Client.setCredentials({
          refresh_token: connection.refreshToken
        });

        // Use modern getAccessToken method which handles token refresh automatically
        const { token } = await oauth2Client.getAccessToken();
        
        if (!token) {
          throw new Error('Failed to refresh access token');
        }

        // Get the updated credentials with new expiry time
        const credentials = oauth2Client.credentials;
        const newExpiresAt = new Date(credentials.expiry_date || Date.now() + 3600000);

        // Update connection in database with new access token AND ensure isConnected is true
        const updatedConnection = await storage.updateGoogleCalendarConnection(connection.userId, {
          accessToken: token,
          tokenExpiresAt: newExpiresAt,
          isConnected: true  // Ensure connection stays marked as connected after successful refresh
        });
        
        console.log(`✅ Google Calendar token refreshed successfully for user ${connection.userId}`);

        return { oauth2Client, connection: updatedConnection };
      } catch (error) {
        console.error('Error refreshing token:', error);
        // Mark connection as disconnected if refresh fails
        await storage.updateGoogleCalendarConnection(connection.userId, {
          isConnected: false
        });
        throw new Error('Google Calendar connection expired. Please reconnect.');
      }
    }

    // Token is still valid, set existing credentials
    oauth2Client.setCredentials({
      access_token: connection.accessToken,
      refresh_token: connection.refreshToken
    });

    return { oauth2Client, connection };
  }

  /**
   * Get user's Google Calendar connection with valid tokens and authenticated OAuth client
   * This checks for valid tokens (not just isConnected flag) to support connection recovery
   */
  async getValidConnection(userId: string): Promise<{ oauth2Client: any; connection: GoogleCalendarConnection }> {
    const connection = await storage.getGoogleCalendarConnection(userId);
    
    // Check if we have valid tokens (accessToken AND refreshToken are required)
    // Don't rely solely on isConnected flag - tokens might still work even if flag is false
    if (!connection || !connection.accessToken || !connection.refreshToken) {
      throw new Error('No Google Calendar connection found');
    }

    return await this.createAuthenticatedClient(connection);
  }

  /**
   * List user's calendars
   */
  async listCalendars(userId: string): Promise<GoogleCalendar[]> {
    const { oauth2Client } = await this.getValidConnection(userId);
    const calendar = google.calendar('v3');

    try {
      const response = await calendar.calendarList.list({
        auth: oauth2Client,
        minAccessRole: 'reader'
      });

      return response.data.items?.map((calendar: any) => ({
        id: calendar.id,
        summary: calendar.summary,
        description: calendar.description,
        primary: calendar.primary,
        accessRole: calendar.accessRole,
        backgroundColor: calendar.backgroundColor
      })) || [];
    } catch (error) {
      console.error('Error listing calendars:', error);
      throw new Error('Failed to fetch calendars from Google');
    }
  }

  /**
   * Get events from user's selected calendar within date range
   */
  async getEvents(
    userId: string, 
    startDate: Date, 
    endDate: Date,
    calendarId?: string
  ): Promise<GoogleCalendarEvent[]> {
    const { oauth2Client, connection } = await this.getValidConnection(userId);
    const calendar = google.calendar('v3');
    
    // Use selected calendar ID, fallback to primary calendar like the working implementation
    const targetCalendarId = calendarId || connection.selectedCalendarId || 'primary';

    try {
      const response = await calendar.events.list({
        auth: oauth2Client,
        calendarId: targetCalendarId,
        timeMin: startDate.toISOString(),
        timeMax: endDate.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: 250 // Google Calendar API limit
      });

      return response.data.items?.map((event: any) => ({
        id: event.id,
        summary: event.summary || 'Untitled Event',
        description: event.description,
        start: {
          dateTime: event.start?.dateTime,
          date: event.start?.date,
          timeZone: event.start?.timeZone
        },
        end: {
          dateTime: event.end?.dateTime,
          date: event.end?.date,
          timeZone: event.end?.timeZone
        },
        location: event.location,
        attendees: event.attendees,
        creator: event.creator,
        htmlLink: event.htmlLink,
        status: event.status
      })) || [];
    } catch (error) {
      console.error('Error fetching events:', error);
      throw new Error('Failed to fetch events from Google Calendar');
    }
  }

  /**
   * Get details of a specific calendar
   */
  async getCalendarDetails(userId: string, calendarId: string): Promise<GoogleCalendar> {
    const { oauth2Client } = await this.getValidConnection(userId);
    const calendar = google.calendar('v3');

    try {
      const response = await calendar.calendars.get({
        auth: oauth2Client,
        calendarId: calendarId
      });

      return {
        id: response.data.id!,
        summary: response.data.summary!,
        description: response.data.description || undefined,
        backgroundColor: undefined // Not available in calendar details
      };
    } catch (error) {
      console.error('Error fetching calendar details:', error);
      throw new Error('Failed to fetch calendar details');
    }
  }

  /**
   * Test connection by fetching user's primary calendar
   */
  async testConnection(userId: string): Promise<boolean> {
    try {
      const { oauth2Client } = await this.getValidConnection(userId);
      const calendar = google.calendar('v3');
      
      // Try to fetch primary calendar
      const response = await calendar.calendarList.get({
        auth: oauth2Client,
        calendarId: 'primary'
      });

      return !!response.data;
    } catch (error) {
      console.error('Connection test failed:', error);
      return false;
    }
  }

  /**
   * Create a new event on user's calendar
   */
  async createEvent(
    userId: string,
    eventData: {
      summary: string;
      description?: string;
      location?: string;
      start: { dateTime?: string; date?: string; timeZone?: string };
      end: { dateTime?: string; date?: string; timeZone?: string };
      attendees?: Array<{ email: string }>;
    },
    calendarId?: string
  ): Promise<GoogleCalendarEvent> {
    const { oauth2Client, connection } = await this.getValidConnection(userId);
    const calendar = google.calendar('v3');
    const targetCalendarId = calendarId || connection.selectedCalendarId || 'primary';

    try {
      const response = await calendar.events.insert({
        auth: oauth2Client,
        calendarId: targetCalendarId,
        requestBody: {
          summary: eventData.summary,
          description: eventData.description,
          location: eventData.location,
          start: eventData.start,
          end: eventData.end,
          attendees: eventData.attendees
        }
      });

      const event = response.data;
      return {
        id: event.id!,
        summary: event.summary || 'Untitled Event',
        description: event.description || undefined,
        start: {
          dateTime: event.start?.dateTime || undefined,
          date: event.start?.date || undefined,
          timeZone: event.start?.timeZone || undefined
        },
        end: {
          dateTime: event.end?.dateTime || undefined,
          date: event.end?.date || undefined,
          timeZone: event.end?.timeZone || undefined
        },
        location: event.location || undefined,
        attendees: event.attendees?.map(a => ({
          email: a.email!,
          displayName: a.displayName || undefined,
          responseStatus: a.responseStatus || undefined
        })),
        htmlLink: event.htmlLink || undefined,
        status: event.status || undefined
      };
    } catch (error) {
      console.error('Error creating event:', error);
      throw new Error('Failed to create event on Google Calendar');
    }
  }

  /**
   * Update an existing event on user's calendar
   */
  async updateEvent(
    userId: string,
    eventId: string,
    updates: {
      summary?: string;
      description?: string;
      location?: string;
      start?: { dateTime?: string; date?: string; timeZone?: string };
      end?: { dateTime?: string; date?: string; timeZone?: string };
      attendees?: Array<{ email: string }>;
    },
    calendarId?: string
  ): Promise<GoogleCalendarEvent> {
    const { oauth2Client, connection } = await this.getValidConnection(userId);
    const calendar = google.calendar('v3');
    const targetCalendarId = calendarId || connection.selectedCalendarId || 'primary';

    try {
      // First get the existing event to merge with updates
      const existingEvent = await calendar.events.get({
        auth: oauth2Client,
        calendarId: targetCalendarId,
        eventId: eventId
      });

      const response = await calendar.events.patch({
        auth: oauth2Client,
        calendarId: targetCalendarId,
        eventId: eventId,
        requestBody: {
          summary: updates.summary ?? existingEvent.data.summary,
          description: updates.description ?? existingEvent.data.description,
          location: updates.location ?? existingEvent.data.location,
          start: updates.start ?? existingEvent.data.start,
          end: updates.end ?? existingEvent.data.end,
          attendees: updates.attendees ?? existingEvent.data.attendees
        }
      });

      const event = response.data;
      return {
        id: event.id!,
        summary: event.summary || 'Untitled Event',
        description: event.description || undefined,
        start: {
          dateTime: event.start?.dateTime || undefined,
          date: event.start?.date || undefined,
          timeZone: event.start?.timeZone || undefined
        },
        end: {
          dateTime: event.end?.dateTime || undefined,
          date: event.end?.date || undefined,
          timeZone: event.end?.timeZone || undefined
        },
        location: event.location || undefined,
        attendees: event.attendees?.map(a => ({
          email: a.email!,
          displayName: a.displayName || undefined,
          responseStatus: a.responseStatus || undefined
        })),
        htmlLink: event.htmlLink || undefined,
        status: event.status || undefined
      };
    } catch (error) {
      console.error('Error updating event:', error);
      throw new Error('Failed to update event on Google Calendar');
    }
  }

  /**
   * Delete an event from user's calendar
   */
  async deleteEvent(
    userId: string,
    eventId: string,
    calendarId?: string
  ): Promise<{ success: boolean; message: string }> {
    const { oauth2Client, connection } = await this.getValidConnection(userId);
    const calendar = google.calendar('v3');
    const targetCalendarId = calendarId || connection.selectedCalendarId || 'primary';

    try {
      await calendar.events.delete({
        auth: oauth2Client,
        calendarId: targetCalendarId,
        eventId: eventId
      });

      return { success: true, message: 'Event deleted successfully' };
    } catch (error) {
      console.error('Error deleting event:', error);
      throw new Error('Failed to delete event from Google Calendar');
    }
  }

  /**
   * Get a specific event by ID
   */
  async getEvent(
    userId: string,
    eventId: string,
    calendarId?: string
  ): Promise<GoogleCalendarEvent> {
    const { oauth2Client, connection } = await this.getValidConnection(userId);
    const calendar = google.calendar('v3');
    const targetCalendarId = calendarId || connection.selectedCalendarId || 'primary';

    try {
      const response = await calendar.events.get({
        auth: oauth2Client,
        calendarId: targetCalendarId,
        eventId: eventId
      });

      const event = response.data;
      return {
        id: event.id!,
        summary: event.summary || 'Untitled Event',
        description: event.description || undefined,
        start: {
          dateTime: event.start?.dateTime || undefined,
          date: event.start?.date || undefined,
          timeZone: event.start?.timeZone || undefined
        },
        end: {
          dateTime: event.end?.dateTime || undefined,
          date: event.end?.date || undefined,
          timeZone: event.end?.timeZone || undefined
        },
        location: event.location || undefined,
        attendees: event.attendees?.map(a => ({
          email: a.email!,
          displayName: a.displayName || undefined,
          responseStatus: a.responseStatus || undefined
        })),
        htmlLink: event.htmlLink || undefined,
        status: event.status || undefined
      };
    } catch (error) {
      console.error('Error fetching event:', error);
      throw new Error('Failed to fetch event from Google Calendar');
    }
  }
}

// Export singleton instance
export const googleCalendarService = new GoogleCalendarService();