const DAILY_API_BASE_URL = 'https://api.daily.co/v1';

// Custom error class for Daily.co API errors
export class DailyAPIError extends Error {
  status: number;
  error: string;
  details: string;

  constructor(status: number, message: string, error: string, details: string) {
    super(message);
    this.name = 'DailyAPIError';
    this.status = status;
    this.error = error;
    this.details = details;
  }
}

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
    enable_transcription?: boolean;
    enable_transcription_storage?: boolean;
    max_participants?: number;
    enable_knocking?: boolean;
  };
}

/**
 * Get the Daily.co API key at runtime (not at module load time)
 */
function getDailyApiKey(): string | undefined {
  const apiKey = process.env.dailyco;
  
  if (!apiKey) {
    console.warn('⚠️ Daily.co API key not found (looking for "dailyco" environment variable)');
    return undefined;
  }
  
  // Clean the API key of any whitespace or newlines
  const cleaned = apiKey.replace(/[\r\n\t\s]/g, '').trim();
  console.log('✅ Daily.co API key found, length:', cleaned.length, 'first 8:', cleaned.substring(0, 8));
  return cleaned;
}

/**
 * Check if Daily.co API key is configured
 */
function isDailyConfigured(): boolean {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    console.warn('⚠️ Daily.co API key not configured. Video rooms will not be available.');
    return false;
  }
  return true;
}

/**
 * Test the Daily.co API key by listing rooms
 * This is a diagnostic function to verify API authentication
 */
export async function testDailyApiKey(): Promise<{ success: boolean; message: string; keyInfo?: string }> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return {
      success: false,
      message: 'dailyco environment variable is not set'
    };
  }

  try {
    console.log('🔍 Testing Daily.co API key...');
    console.log('🔑 API Key length:', apiKey.length);
    console.log('🔑 First 8 chars:', apiKey.substring(0, 8));
    console.log('🔑 Last 4 chars:', apiKey.substring(apiKey.length - 4));
    
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    console.log('📡 Daily.co API response status:', response.status);

    if (response.ok) {
      const data = await response.json();
      return {
        success: true,
        message: `API key is valid! Found ${data.data?.length || 0} rooms.`,
        keyInfo: `Length: ${apiKey.length}, First 8: ${apiKey.substring(0, 8)}...`
      };
    } else {
      const errorData = await response.json();
      console.error('❌ Daily.co API error:', errorData);
      return {
        success: false,
        message: `API returned ${response.status}: ${JSON.stringify(errorData)}`,
        keyInfo: `Length: ${apiKey.length}, First 8: ${apiKey.substring(0, 8)}...`
      };
    }
  } catch (error: any) {
    console.error('❌ Error testing Daily.co API:', error);
    return {
      success: false,
      message: `Network error: ${error.message}`
    };
  }
}

/**
 * Update an existing Daily.co room's settings
 */
export async function updateDailyRoom(roomName: string, properties: CreateRoomParams['properties'] = {}): Promise<DailyRoom | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    console.warn('⚠️ Cannot update room - Daily.co API key not configured');
    return null;
  }

  try {
    console.log(`📝 Updating Daily.co room ${roomName} with properties:`, properties);
    
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms/${roomName}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: {
          enable_recording: 'cloud',
          enable_transcription: true,
          enable_transcription_storage: true,
          ...properties,
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error(`❌ Failed to update Daily.co room ${roomName}:`, errorData);
      return null;
    }

    const room: DailyRoom = await response.json();
    console.log(`✅ Daily.co room updated: ${room.name} - recording enabled`);
    return room;
  } catch (error) {
    console.error('❌ Error updating Daily.co room:', error);
    return null;
  }
}

/**
 * Create a new Daily.co room
 */
export async function createDailyRoom(params: CreateRoomParams = {}): Promise<DailyRoom> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    throw new DailyAPIError(
      401,
      'Daily.co API key not configured',
      'Missing API Key',
      'The dailyco environment variable is not set. Please contact your administrator to configure Daily.co integration.'
    );
  }

  try {
    // Log API key info for debugging (first 8 chars only)
    console.log('🔑 Daily.co API Key (first 8 chars):', apiKey.substring(0, 8));
    console.log('🔑 API Key length:', apiKey.length);
    
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: params.name,
        privacy: params.privacy || 'public',
        properties: params.properties || {
          enable_chat: true,
          enable_screenshare: true,
          enable_recording: 'cloud', // Enable cloud recording by default
          enable_transcription: true, // Enable transcription by default
          enable_transcription_storage: true, // Store transcripts
        },
      }),
    });

    if (!response.ok) {
      let errorData;
      let errorMessage;
      
      try {
        errorData = await response.json();
        console.error('❌ Failed to create Daily.co room:', errorData);
        errorMessage = errorData.error || errorData.info || JSON.stringify(errorData);
      } catch (parseError) {
        errorMessage = `HTTP ${response.status} ${response.statusText}`;
      }
      
      if (response.status === 401) {
        throw new DailyAPIError(
          401, 
          'Daily.co authentication failed',
          'Invalid API Key',
          'The Daily.co API key is invalid or not configured properly. Please contact your administrator to update the dailyco secret.'
        );
      }
      
      if (response.status === 403) {
        throw new DailyAPIError(
          403,
          'Daily.co permission denied',
          'Insufficient Permissions',
          'The Daily.co API key lacks necessary permissions. Please check your Daily.co account settings.'
        );
      }
      
      throw new DailyAPIError(
        response.status,
        `Daily.co API error: ${errorMessage}`,
        'Service Error',
        errorMessage
      );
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
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return false;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms/${roomName}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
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
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms/${roomName}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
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
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return [];
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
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

/**
 * List recordings for a specific room
 */
export async function listRecordingsForRoom(roomName: string): Promise<Array<{ id: string; room_name: string; status: string; start_ts: number; duration?: number }>> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return [];
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/recordings?room_name=${encodeURIComponent(roomName)}&limit=20`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to list recordings for room:', errorData);
      return [];
    }

    const data = await response.json();
    return data.data || [];
  } catch (error) {
    console.error('❌ Error listing recordings for room:', error);
    return [];
  }
}

/**
 * Start recording in a Daily.co room
 * Returns the recording ID
 */
export async function startRecording(roomName: string): Promise<{ recordingId: string } | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    throw new DailyAPIError(
      401,
      'Daily.co API key not configured',
      'Missing API Key',
      'The dailyco environment variable is not set.'
    );
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/recordings`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        room_name: roomName,
        properties: {
          enable_chat: true,
        }
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to start recording:', errorData);
      throw new DailyAPIError(
        response.status,
        'Failed to start recording',
        'Recording Error',
        JSON.stringify(errorData)
      );
    }

    const data = await response.json();
    console.log(`✅ Recording started in room ${roomName}, ID: ${data.id}`);
    return { recordingId: data.id };
  } catch (error) {
    console.error('❌ Error starting recording:', error);
    throw error;
  }
}

/**
 * Stop recording in a Daily.co room
 */
export async function stopRecording(recordingId: string): Promise<boolean> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return false;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/recordings/${recordingId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to stop recording:', errorData);
      return false;
    }

    console.log(`✅ Recording stopped: ${recordingId}`);
    return true;
  } catch (error) {
    console.error('❌ Error stopping recording:', error);
    return false;
  }
}

/**
 * Get recording details from Daily.co
 */
export async function getRecording(recordingId: string): Promise<any | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/recordings/${recordingId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to get recording:', errorData);
      return null;
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('❌ Error getting recording:', error);
    return null;
  }
}

/**
 * Get access link for a recording
 */
export async function getRecordingAccessLink(recordingId: string): Promise<string | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/recordings/${recordingId}/access-link`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to get recording access link:', errorData);
      return null;
    }

    const data = await response.json();
    return data.download_link || null;
  } catch (error) {
    console.error('❌ Error getting recording access link:', error);
    return null;
  }
}

/**
 * Get transcripts for a room from Daily.co
 * Note: Daily.co transcripts are associated with rooms/sessions, not recordings
 */
export async function getTranscriptsForRoom(roomName: string): Promise<any[]> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return [];
  }

  try {
    // Daily.co transcript API uses /transcript endpoint (not /transcripts)
    const response = await fetch(`${DAILY_API_BASE_URL}/transcript?room_name=${roomName}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to get transcripts:', errorData);
      return [];
    }

    const data = await response.json();
    console.log(`📝 Found ${data.data?.length || 0} transcripts for room ${roomName}`);
    return data.data || [];
  } catch (error) {
    console.error('❌ Error getting transcripts:', error);
    return [];
  }
}

/**
 * Start a batch transcription job for a recording
 * This generates a transcript from an existing recording
 */
export async function startBatchTranscription(recordingId: string): Promise<{ jobId: string } | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    console.log(`📝 Starting batch transcription for recording ${recordingId}`);
    
    const response = await fetch(`${DAILY_API_BASE_URL}/batch-processor`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        preset: 'transcript',
        inParams: {
          sourceType: 'recordingId',
          recordingId: recordingId,
        },
        outParams: {
          s3Config: {
            s3KeyTemplate: `transcript-${recordingId}`,
          },
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to start batch transcription:', errorData);
      return null;
    }

    const data = await response.json();
    console.log(`✅ Batch transcription job started: ${data.id}`);
    return { jobId: data.id };
  } catch (error) {
    console.error('❌ Error starting batch transcription:', error);
    return null;
  }
}

/**
 * Get the status of a batch processor job by job ID
 */
export async function getBatchProcessorJobStatus(jobId: string): Promise<{ status: string; transcriptUrl?: string; errorMessage?: string; isNoAudio?: boolean } | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/batch-processor/${jobId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to get batch processor job status:', errorData);
      return null;
    }

    const data = await response.json();
    console.log(`📝 Batch job ${jobId} status: ${data.status}`);
    
    // Status can be: "submitted", "pending", "running", "finished", "failed", "error"
    if (data.status === 'finished') {
      // Get access links for the transcript files
      const accessLink = await getBatchProcessorAccessLink(jobId);
      if (accessLink) {
        return { status: 'finished', transcriptUrl: accessLink };
      }
      return { status: 'finished' };
    }
    
    // Handle error status - extract error message and check for silent audio
    if (data.status === 'failed' || data.status === 'error') {
      const errorMessage = typeof data.error === 'string' ? data.error : data.error?.message || 'Unknown error';
      const isNoAudio = errorMessage.toLowerCase().includes('empty input') || 
                        errorMessage.toLowerCase().includes('silent audio') ||
                        errorMessage.toLowerCase().includes('no audio');
      console.error(`❌ Batch job ${jobId} failed with error:`, errorMessage);
      return { status: data.status, errorMessage, isNoAudio };
    }
    
    return { status: data.status };
  } catch (error) {
    console.error('❌ Error getting batch processor job status:', error);
    return null;
  }
}

/**
 * Get access links for batch processor job outputs
 */
export async function getBatchProcessorAccessLink(jobId: string): Promise<string | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/batch-processor/${jobId}/access-link`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to get batch processor access link:', errorData);
      return null;
    }

    const data = await response.json();
    
    // The transcription field is an array of objects with format and link properties
    // e.g., [{"format":"json","link":"..."}, {"format":"vtt","link":"..."}]
    if (Array.isArray(data.transcription) && data.transcription.length > 0) {
      // Prefer VTT format for video captioning, then TXT, then JSON
      const vtt = data.transcription.find((t: { format: string; link: string }) => t.format === 'vtt');
      const txt = data.transcription.find((t: { format: string; link: string }) => t.format === 'txt');
      const json = data.transcription.find((t: { format: string; link: string }) => t.format === 'json');
      
      const transcriptEntry = vtt || txt || json || data.transcription[0];
      if (transcriptEntry?.link) {
        console.log(`✅ Got transcript URL (${transcriptEntry.format}) for job ${jobId}`);
        return transcriptEntry.link;
      }
    }
    
    console.log(`⚠️ No transcript URL found in access link response for job ${jobId}:`, JSON.stringify(data).substring(0, 300));
    return null;
  } catch (error) {
    console.error('❌ Error getting batch processor access link:', error);
    return null;
  }
}

/**
 * Get the status of a batch processor job by recording ID (legacy)
 */
export async function getBatchProcessorStatus(recordingId: string): Promise<{ status: string; transcriptId?: string } | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/batch-processor?recordingId=${recordingId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to get batch processor status:', errorData);
      return null;
    }

    const data = await response.json();
    // Return the most recent job status
    if (data.data && data.data.length > 0) {
      const job = data.data[0];
      return { 
        status: job.status, 
        transcriptId: job.output?.transcription?.id || job.output?.transcript?.id
      };
    }
    return { status: 'not_found' };
  } catch (error) {
    console.error('❌ Error getting batch processor status:', error);
    return null;
  }
}

/**
 * Meeting token properties for user identification
 */
interface MeetingTokenParams {
  roomName: string;
  userId: string;
  userName: string;
  userEmail?: string;
  isOwner?: boolean;
  enableRecording?: boolean;
  enableTranscription?: boolean;
  expirationMinutes?: number;
}

/**
 * Create a meeting token for a user to join a Daily.co room
 * This token embeds user identity for participant tracking
 */
export async function createMeetingToken(params: MeetingTokenParams): Promise<string | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    console.warn('⚠️ Cannot create meeting token - Daily.co API key not configured');
    return null;
  }

  try {
    const expirationTime = Math.floor(Date.now() / 1000) + (params.expirationMinutes || 120) * 60;
    
    const tokenProperties: Record<string, any> = {
      room_name: params.roomName,
      user_id: params.userId,
      user_name: params.userName,
      exp: expirationTime,
      is_owner: true, // Make all users owners so they can start transcription
      enable_recording: params.enableRecording ? 'cloud' : false,
      start_cloud_recording: false,
      start_video_off: false,
      start_audio_off: false,
    };

    if (params.userEmail) {
      tokenProperties.user_email = params.userEmail;
    }

    console.log(`🎫 Creating meeting token for user ${params.userName} (${params.userId}) in room ${params.roomName}`);

    const response = await fetch(`${DAILY_API_BASE_URL}/meeting-tokens`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: tokenProperties,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to create meeting token:', errorData);
      return null;
    }

    const data = await response.json();
    console.log(`✅ Meeting token created for user ${params.userName}`);
    return data.token;
  } catch (error) {
    console.error('❌ Error creating meeting token:', error);
    return null;
  }
}

/**
 * Participant presence information from Daily.co
 */
export interface RoomParticipant {
  id: string;
  user_id?: string;
  user_name?: string;
  join_time: number;
}

/**
 * Get live presence for a Daily.co room (who is currently in the room)
 */
const presenceCache = new Map<string, { data: { participants: RoomParticipant[]; isActive: boolean }; expiresAt: number }>();
const PRESENCE_CACHE_TTL_MS = 8000;
const PRESENCE_CACHE_MAX_SIZE = 500;

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of presenceCache) {
    if (now >= entry.expiresAt) {
      presenceCache.delete(key);
    }
  }
}, 30000);

export async function getRoomPresence(roomName: string): Promise<{ participants: RoomParticipant[]; isActive: boolean } | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  const now = Date.now();
  const cached = presenceCache.get(roomName);
  if (cached && now < cached.expiresAt) {
    return cached.data;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/rooms/${roomName}/presence`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        const emptyResult = { participants: [], isActive: false };
        if (presenceCache.size < PRESENCE_CACHE_MAX_SIZE) {
          presenceCache.set(roomName, { data: emptyResult, expiresAt: Date.now() + PRESENCE_CACHE_TTL_MS });
        }
        return emptyResult;
      }
      const errorData = await response.json().catch(() => ({}));
      console.error(`❌ Failed to get presence for room ${roomName}:`, errorData);
      return null;
    }

    const data = await response.json();
    const participants: RoomParticipant[] = data.data || [];
    
    // Log presence data for debugging stale presence issues
    if (participants.length > 0) {
      console.log(`📍 Room ${roomName} presence: ${participants.length} participant(s) -`, 
        participants.map(p => p.user_name || p.user_id || 'anonymous').join(', '));
    }
    
    const result = {
      participants,
      isActive: participants.length > 0
    };
    if (presenceCache.size < PRESENCE_CACHE_MAX_SIZE) {
      presenceCache.set(roomName, { data: result, expiresAt: Date.now() + PRESENCE_CACHE_TTL_MS });
    }
    return result;
  } catch (error) {
    console.error(`❌ Error getting presence for room ${roomName}:`, error);
    return null;
  }
}

/**
 * Get access link for a transcript
 */
export async function getTranscriptAccessLink(transcriptId: string): Promise<string | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/transcripts/${transcriptId}/access-link`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to get transcript access link:', errorData);
      return null;
    }

    const data = await response.json();
    return data.link || null;
  } catch (error) {
    console.error('❌ Error getting transcript access link:', error);
    return null;
  }
}
