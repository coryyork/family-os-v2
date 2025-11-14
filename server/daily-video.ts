const DAILY_API_KEY = process.env.DAILY_API_KEY;
const DAILY_API_BASE = 'https://api.daily.co/v1';

interface DailyRoom {
  name: string;
  url: string;
  created_at: string;
  config?: {
    max_participants?: number;
  };
}

interface DailyMeetingToken {
  token: string;
}

async function dailyApiRequest(
  endpoint: string,
  method: 'GET' | 'POST' | 'DELETE' = 'GET',
  body?: any
): Promise<any> {
  if (!DAILY_API_KEY) {
    throw new Error('DAILY_API_KEY not configured');
  }

  const response = await fetch(`${DAILY_API_BASE}${endpoint}`, {
    method,
    headers: {
      'Authorization': `Bearer ${DAILY_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Daily API error: ${response.status} - ${error}`);
  }

  return response.json();
}

export async function createDailyRoom(roomName: string, maxParticipants: number = 10): Promise<DailyRoom> {
  try {
    console.log(`📹 Creating Daily room: ${roomName}`);
    
    const room = await dailyApiRequest('/rooms', 'POST', {
      name: roomName,
      privacy: 'private',
      properties: {
        max_participants: maxParticipants,
        enable_screenshare: true,
        enable_chat: true,
        enable_knocking: false,
        enable_prejoin_ui: false,
        exp: Math.floor(Date.now() / 1000) + (60 * 60 * 24 * 365), // 1 year expiry
      },
    });

    console.log(`✅ Daily room created: ${room.url}`);
    return room;
  } catch (error) {
    console.error('❌ Failed to create Daily room:', error);
    throw error;
  }
}

export async function getDailyRoom(roomName: string): Promise<DailyRoom | null> {
  try {
    const room = await dailyApiRequest(`/rooms/${roomName}`);
    return room;
  } catch (error: any) {
    if (error.message?.includes('404')) {
      return null;
    }
    console.error('❌ Failed to get Daily room:', error);
    throw error;
  }
}

export async function getOrCreateDailyRoom(roomName: string): Promise<DailyRoom> {
  const existingRoom = await getDailyRoom(roomName);
  if (existingRoom) {
    console.log(`📹 Using existing Daily room: ${existingRoom.url}`);
    return existingRoom;
  }
  return createDailyRoom(roomName);
}

export async function createMeetingToken(
  roomName: string,
  userName: string,
  isOwner: boolean = false
): Promise<string> {
  try {
    console.log(`🎫 Creating meeting token for ${userName} in room ${roomName}`);
    
    const tokenData = await dailyApiRequest('/meeting-tokens', 'POST', {
      properties: {
        room_name: roomName,
        user_name: userName,
        is_owner: isOwner,
        exp: Math.floor(Date.now() / 1000) + (60 * 60 * 8), // 8 hour expiry
      },
    });

    console.log(`✅ Meeting token created for ${userName}`);
    return tokenData.token;
  } catch (error) {
    console.error('❌ Failed to create meeting token:', error);
    throw error;
  }
}

export async function deleteDailyRoom(roomName: string): Promise<boolean> {
  try {
    await dailyApiRequest(`/rooms/${roomName}`, 'DELETE');
    console.log(`✅ Daily room deleted: ${roomName}`);
    return true;
  } catch (error) {
    console.error('❌ Failed to delete Daily room:', error);
    return false;
  }
}
