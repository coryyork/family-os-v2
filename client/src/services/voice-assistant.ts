// Voice Assistant Service v2 - Using WebSocket Proxy (Cache Bust: v2.1)
// Voice configuration interface
interface VoiceSettings {
  enabled?: boolean;
  voice?: string;
  assistantName?: string;
  introMessage?: string;
  speed?: number;
  language?: string;
}

// Tool function definitions for the voice assistant
export const voiceAssistantTools = [
  {
    type: "function" as const,
    name: "create_todo",
    description: "Create a new todo item",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "The title of the todo" },
        description: { type: "string", description: "Optional description" },
        dueDate: { type: "string", description: "Due date in ISO format" },
        assigneeId: { type: "string", description: "ID of the person to assign to" },
      },
      required: ["title"],
    },
  },
  {
    type: "function" as const,
    name: "create_goal",
    description: "Create a new goal",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "The title of the goal" },
        description: { type: "string", description: "Description of the goal" },
        dueDate: { type: "string", description: "Target date in ISO format" },
        teamIds: { type: "array", items: { type: "string" }, description: "Team IDs to associate with" },
      },
      required: ["title"],
    },
  },
  {
    type: "function" as const,
    name: "create_issue",
    description: "Create a new issue",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "The issue title" },
        description: { type: "string", description: "Issue description" },
        priority: { type: "string", enum: ["1", "2", "3", "4", "5"], description: "Priority level" },
        assigneeId: { type: "string", description: "ID of the person to assign to" },
      },
      required: ["title"],
    },
  },
  {
    type: "function" as const,
    name: "add_knowledge",
    description: "Add knowledge or information to the knowledge base",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "The knowledge item title" },
        content: { type: "string", description: "The knowledge content" },
        tags: { type: "array", items: { type: "string" }, description: "Tags for categorization" },
      },
      required: ["title", "content"],
    },
  },
  {
    type: "function" as const,
    name: "search_items",
    description: "Search for goals, todos, issues, or knowledge",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        type: { type: "string", enum: ["goal", "todo", "issue", "knowledge", "all"], description: "Type to search" },
      },
      required: ["query"],
    },
  },
];

class VoiceAssistantService {
  private ws: WebSocket | null = null;
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private audioChunks: Blob[] = [];
  private isInitialized = false;
  private settings: VoiceSettings = {};
  private onStateChange?: (state: 'idle' | 'listening' | 'processing' | 'speaking') => void;
  private currentTeamId?: string;
  private userId?: string;

  constructor() {
    // Don't initialize audio context here - it will be created when needed
  }

  async initialize(settings: VoiceSettings, userId: string, teamId: string) {
    if (this.isInitialized) {
      await this.disconnect();
    }

    this.settings = settings;
    this.userId = userId;
    this.currentTeamId = teamId;

    try {
      // Initialize audio context if not already done
      if (!this.audioContext && typeof window !== 'undefined' && 'AudioContext' in window) {
        this.audioContext = new AudioContext();
      }
      
      // Connect to our backend WebSocket proxy
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      const url = `${protocol}//${host}/api/voice/realtime`;
      
      console.log('[Voice Assistant] Connecting to WebSocket proxy:', url);
      
      this.ws = new WebSocket(url);
      
      this.ws.onopen = () => {
        console.log('[Voice Assistant] WebSocket connected successfully');
        this.isInitialized = true;
        
        // Send initial configuration to OpenAI through our proxy
        this.sendMessage({
          type: 'session.update',
          session: {
            instructions: this.getInstructions(),
            voice: settings.voice || 'alloy',
            input_audio_format: 'pcm16',
            output_audio_format: 'pcm16',
            input_audio_transcription: {
              model: 'whisper-1',
            },
            turn_detection: {
              type: 'server_vad',
              threshold: 0.5,
              prefix_padding_ms: 300,
              silence_duration_ms: 500,
            },
            tools: voiceAssistantTools,
            tool_choice: 'auto',
            temperature: 0.8,
          }
        });

        // Play intro message if configured
        if (settings.introMessage) {
          this.speak(settings.introMessage);
        }
      };
      
      this.ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        this.handleMessage(message);
      };
      
      this.ws.onerror = (error) => {
        console.error('[Voice Assistant] WebSocket error:', error);
        this.onStateChange?.('idle');
      };
      
      this.ws.onclose = () => {
        console.log('[Voice Assistant] WebSocket disconnected');
        this.isInitialized = false;
        this.onStateChange?.('idle');
      };

      return true;
    } catch (error) {
      console.error('[Voice Assistant] Failed to initialize:', error);
      throw error;
    }
  }

  private getInstructions(): string {
    const name = this.settings.assistantName || 'Assistant';
    return `You are ${name}, a helpful AI assistant for a project management application. 
    You can help create todos, goals, issues, and add knowledge items. 
    You can also search for existing items and answer questions about them.
    Be concise and conversational. When creating items, confirm what was created.
    Current context: User ID is ${this.userId}, working in team ${this.currentTeamId}.`;
  }

  private sendMessage(message: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  private handleMessage(message: any) {
    switch (message.type) {
      case 'response.audio.delta':
        // Handle audio playback
        this.onStateChange?.('speaking');
        this.playAudioChunk(message.audio);
        break;
        
      case 'response.audio.done':
        this.onStateChange?.('idle');
        break;
        
      case 'response.function_call_arguments.done':
        // Handle function calls
        this.executeTool(message.name, JSON.parse(message.arguments))
          .then(result => {
            this.sendMessage({
              type: 'conversation.item.create',
              item: {
                type: 'function_call_output',
                call_id: message.call_id,
                output: JSON.stringify(result),
              },
            });
          });
        break;
        
      case 'conversation.item.created':
        if (message.item?.role === 'assistant') {
          this.onStateChange?.('processing');
        }
        break;
        
      case 'error':
        console.error('Voice assistant error:', message.error);
        this.onStateChange?.('idle');
        break;
    }
  }

  private async playAudioChunk(base64Audio: string) {
    if (!this.audioContext) return;
    
    try {
      // Convert base64 PCM16 to ArrayBuffer
      const binaryString = atob(base64Audio);
      const bytes = new Int16Array(binaryString.length / 2);
      
      for (let i = 0; i < bytes.length; i++) {
        const byte1 = binaryString.charCodeAt(i * 2);
        const byte2 = binaryString.charCodeAt(i * 2 + 1);
        bytes[i] = (byte2 << 8) | byte1; // Little-endian
      }
      
      // Create audio buffer from PCM16 data
      const audioBuffer = this.audioContext.createBuffer(1, bytes.length, 24000);
      const channelData = audioBuffer.getChannelData(0);
      
      // Convert Int16 to Float32 (-1 to 1 range)
      for (let i = 0; i < bytes.length; i++) {
        channelData[i] = bytes[i] / 32768.0;
      }
      
      // Play the audio
      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioContext.destination);
      source.start();
    } catch (error) {
      console.error('[Voice Assistant] Error playing audio:', error);
    }
  }

  async startListening() {
    try {
      // Request microphone access
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        } 
      });
      
      // Create MediaRecorder to capture audio in WAV format for easier PCM conversion
      const options = {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 16000,
      };
        
      this.mediaRecorder = new MediaRecorder(this.mediaStream, options);
      
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          // Store audio chunks for processing when recording stops
          this.audioChunks.push(event.data);
        }
      };
      
      this.mediaRecorder.onstop = async () => {
        if (this.audioChunks.length > 0) {
          const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
          this.audioChunks = [];
          
          // Convert to PCM16 format for OpenAI
          try {
            const arrayBuffer = await audioBlob.arrayBuffer();
            const tempAudioContext = new AudioContext({ sampleRate: 24000 });
            const audioBuffer = await tempAudioContext.decodeAudioData(arrayBuffer);
            
            // Convert to mono PCM16
            const pcm16 = this.audioBufferToPCM16(audioBuffer);
            const base64Audio = this.arrayBufferToBase64(pcm16);
            
            this.sendMessage({
              type: 'input_audio_buffer.append',
              audio: base64Audio,
            });
            
            tempAudioContext.close();
          } catch (error) {
            console.error('[Voice Assistant] Audio conversion error:', error);
          }
        }
      };
      
      // Start recording - we'll process on stop instead of chunks
      this.mediaRecorder.start();
      this.onStateChange?.('listening');
      
    } catch (error) {
      console.error('Error accessing microphone:', error);
      throw new Error('Failed to access microphone. Please check your permissions.');
    }
  }

  async stopListening() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop(); // This will trigger onstop callback
      this.mediaRecorder = null;
    }
    
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    
    this.onStateChange?.('processing');
    
    // Commit the audio buffer after a short delay to ensure chunks are processed
    setTimeout(() => {
      this.sendMessage({
        type: 'input_audio_buffer.commit',
      });
    }, 100);
  }

  async disconnect() {
    await this.stopListening();
    
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    
    this.isInitialized = false;
    this.onStateChange?.('idle');
  }

  speak(text: string) {
    // Use browser's speech synthesis as a fallback
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = this.settings.speed || 1.0;
      utterance.lang = this.settings.language || 'en-US';
      window.speechSynthesis.speak(utterance);
    }
  }

  setStateChangeHandler(handler: (state: 'idle' | 'listening' | 'processing' | 'speaking') => void) {
    this.onStateChange = handler;
  }

  updateContext(userId: string, teamId: string) {
    this.userId = userId;
    this.currentTeamId = teamId;
    
    // Update instructions if connected
    if (this.isInitialized && this.ws) {
      this.sendMessage({
        type: 'session.update',
        session: {
          instructions: this.getInstructions(),
        }
      });
    }
  }

  private async executeTool(name: string, args: any): Promise<any> {
    try {
      switch (name) {
        case 'create_todo':
          return await this.createTodo(args);
        case 'create_goal':
          return await this.createGoal(args);
        case 'create_issue':
          return await this.createIssue(args);
        case 'add_knowledge':
          return await this.addKnowledge(args);
        case 'search_items':
          return await this.searchItems(args);
        default:
          return { error: `Unknown tool: ${name}` };
      }
    } catch (error) {
      console.error(`Error executing tool ${name}:`, error);
      return { error: `Failed to execute ${name}: ${error}` };
    }
  }

  private async createTodo(args: any) {
    const response = await fetch('/api/todos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...args,
        teamId: this.currentTeamId,
        createdBy: this.userId,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Failed to create todo: ${response.statusText}`);
    }
    
    const todo = await response.json();
    return { success: true, todo };
  }

  private async createGoal(args: any) {
    const response = await fetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...args,
        teamIds: args.teamIds || [this.currentTeamId],
        createdBy: this.userId,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Failed to create goal: ${response.statusText}`);
    }
    
    const goal = await response.json();
    return { success: true, goal };
  }

  private async createIssue(args: any) {
    const response = await fetch('/api/issues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...args,
        teamId: this.currentTeamId,
        createdBy: this.userId,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Failed to create issue: ${response.statusText}`);
    }
    
    const issue = await response.json();
    return { success: true, issue };
  }

  private async addKnowledge(args: any) {
    const response = await fetch('/api/knowledge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...args,
        teamId: this.currentTeamId,
        createdBy: this.userId,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Failed to add knowledge: ${response.statusText}`);
    }
    
    const knowledge = await response.json();
    return { success: true, knowledge };
  }

  private async searchItems(args: any) {
    const params = new URLSearchParams({
      q: args.query,
      type: args.type || 'all',
      teamId: this.currentTeamId || '',
    });
    
    const response = await fetch(`/api/search?${params}`, {
      credentials: 'include',
    });
    
    if (!response.ok) {
      throw new Error(`Failed to search: ${response.statusText}`);
    }
    
    const results = await response.json();
    return { success: true, results };
  }

  // Helper function to convert AudioBuffer to PCM16 format
  private audioBufferToPCM16(audioBuffer: AudioBuffer): ArrayBuffer {
    const channelData = audioBuffer.getChannelData(0); // Use first channel (mono)
    const pcm16 = new Int16Array(channelData.length);
    
    for (let i = 0; i < channelData.length; i++) {
      // Convert from Float32 (-1 to 1) to Int16 (-32768 to 32767)
      const sample = Math.max(-1, Math.min(1, channelData[i]));
      pcm16[i] = sample < 0 ? sample * 32768 : sample * 32767;
    }
    
    return pcm16.buffer;
  }

  // Helper function to convert ArrayBuffer to base64
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}

// Export singleton instance
export const voiceAssistant = new VoiceAssistantService();