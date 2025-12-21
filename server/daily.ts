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
 * Get access link for a transcript
 */
export async function getTranscriptAccessLink(transcriptId: string): Promise<string | null> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/transcript/${transcriptId}/access-link`, {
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
    return data.link || data.download_link || null;
  } catch (error) {
    console.error('❌ Error getting transcript access link:', error);
    return null;
  }
}

/**
 * Start batch processing to generate transcript from a recording
 * This creates a transcript from an existing recording using Daily's batch processor
 */
export async function startBatchTranscription(recordingId: string): Promise<{ jobId: string | null; error?: string }> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return { jobId: null, error: 'Daily.co API key not configured' };
  }

  try {
    console.log(`📝 Starting batch transcription for recording: ${recordingId}`);
    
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
      return { jobId: null, error: errorData.error || errorData.info || 'Failed to start batch transcription' };
    }

    const data = await response.json();
    console.log(`✅ Batch transcription started, job ID: ${data.id}`);
    return { jobId: data.id };
  } catch (error) {
    console.error('❌ Error starting batch transcription:', error);
    return { jobId: null, error: String(error) };
  }
}

/**
 * Check batch processor job status
 */
export async function getBatchJobStatus(jobId: string): Promise<{ status: string; outputs?: any; error?: string } | null> {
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
      console.error('❌ Failed to get batch job status:', errorData);
      return null;
    }

    const data = await response.json();
    return {
      status: data.status,
      outputs: data.outputs,
      error: data.error,
    };
  } catch (error) {
    console.error('❌ Error getting batch job status:', error);
    return null;
  }
}

/**
 * Get batch job access links for downloading outputs
 */
export async function getBatchJobAccessLinks(jobId: string): Promise<{ transcription?: Array<{ format: string; link: string }>; summary?: { format: string; link: string } } | null> {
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
      console.error('❌ Failed to get batch job access links:', errorData);
      return null;
    }

    const data = await response.json();
    return {
      transcription: data.transcription,
      summary: data.summary,
    };
  } catch (error) {
    console.error('❌ Error getting batch job access links:', error);
    return null;
  }
}

/**
 * Get all transcripts (without room_name filter) to find available transcripts
 */
export async function listAllTranscripts(limit: number = 100): Promise<any[]> {
  const apiKey = getDailyApiKey();
  if (!apiKey) {
    return [];
  }

  try {
    const response = await fetch(`${DAILY_API_BASE_URL}/transcript?limit=${limit}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('❌ Failed to list transcripts:', errorData);
      return [];
    }

    const data = await response.json();
    console.log(`📝 Listed ${data.data?.length || 0} transcripts from Daily.co`);
    return data.data || [];
  } catch (error) {
    console.error('❌ Error listing transcripts:', error);
    return [];
  }
}
