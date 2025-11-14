const DAILY_API_KEY = process.env.DAILY_API_KEY?.trim();
const DAILY_API_BASE_URL = 'https://api.daily.co/v1';

interface DailyRoom {
  id: string;
  name: string;
  api_created: boolean;
  privacy: string;
  url: string;
  created_at: string;
  config?: Record<string, any>;
}

interface CreateRoomParams {
  name?: string;
  privacy?: 'public' | 'private';
  properties?: {
    enable_chat?: boolean;
    enable_screenshare?: boolean;
    enable_recording?: 'cloud' | 'local' | false;
    max_participants?: number;
    enable_knocking?: boolean;
  };
}

/**
 * Check if Daily.co API key is configured
 */
function isDailyConfigured(): boolean {
  if (!DAILY_API_KEY) {
    console.warn('⚠️ Daily.co API key not configured. Video rooms will not be available.');
    return false;
  }
  return true;
}

/**
 * Create a new Daily.co room
 */
export async function createDailyRoom(params: CreateRoomParams = {}): Promise<DailyRoom> {
  if (!isDailyConfigured()) {
    throw new Error('Daily.co API key is not configured - please set DAILY_API_KEY environment variable');
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${DAILY_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: params.name,
        privacy: params.privacy || 'public',
        properties: params.properties || {
          enable_chat: true,
          enable_screenshare: true,
          enable_recording: false,
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to create Daily.co room:', errorData);
      
      if (response.status === 401) {
        throw new Error('Invalid Daily.co API key - please verify your DAILY_API_KEY is correct');
      }
      
      throw new Error(`Daily.co API error: ${response.status}`);
    }

    const room: DailyRoom = await response.json();
    console.log(`✅ Daily.co room created: ${room.name} (${room.url})`);
    return room;
  } catch (error) {
    console.error('❌ Error creating Daily.co room:', error);
    // Re-throw the error so the route handler can provide specific error messaging
    throw error;
  }
}

/**
 * Delete a Daily.co room
 */
export async function deleteDailyRoom(roomName: string): Promise<boolean> {
  if (!isDailyConfigured()) {
    return false;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms/${roomName}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${DAILY_API_KEY}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to delete Daily.co room:', errorData);
      return false;
    }

    console.log(`🗑️ Daily.co room deleted: ${roomName}`);
    return true;
  } catch (error) {
    console.error('❌ Error deleting Daily.co room:', error);
    return false;
  }
}

/**
 * Get room details from Daily.co
 */
export async function getDailyRoom(roomName: string): Promise<DailyRoom | null> {
  if (!isDailyConfigured()) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms/${roomName}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${DAILY_API_KEY}`,
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        console.log(`ℹ️ Daily.co room not found: ${roomName}`);
        return null;
      }
      const errorData = await response.json();
      console.error('❌ Failed to get Daily.co room:', errorData);
      return null;
    }

    const room: DailyRoom = await response.json();
    return room;
  } catch (error) {
    console.error('❌ Error getting Daily.co room:', error);
    return null;
  }
}

/**
 * List all Daily.co rooms
 */
export async function listDailyRooms(): Promise<DailyRoom[]> {
  if (!isDailyConfigured()) {
    return [];
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${DAILY_API_KEY}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to list Daily.co rooms:', errorData);
      return [];
    }

    const data = await response.json();
    return data.data || [];
  } catch (error) {
    console.error('❌ Error listing Daily.co rooms:', error);
    return [];
  }
}
