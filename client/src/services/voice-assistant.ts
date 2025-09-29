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
    // Initialize audio context
    if (typeof window !== 'undefined' && 'AudioContext' in window) {
      this.audioContext = new AudioContext();
    }
  }

  async initialize(settings: VoiceSettings, userId: string, teamId: string) {
    if (this.isInitialized) {
      await this.disconnect();
    }

    this.settings = settings;
    this.userId = userId;
    this.currentTeamId = teamId;

    try {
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
            input_audio_format: 'webm-16',
            output_audio_format: 'mp3',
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
      // Convert base64 to ArrayBuffer
      const binaryString = atob(base64Audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      
      // Decode and play audio
      const audioBuffer = await this.audioContext.decodeAudioData(bytes.buffer);
      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioContext.destination);
      source.start();
    } catch (error) {
      console.error('Error playing audio:', error);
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
      
      // Create MediaRecorder to capture audio
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
        ? 'audio/webm;codecs=opus' 
        : 'audio/webm';
        
      this.mediaRecorder = new MediaRecorder(this.mediaStream, { mimeType });
      
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          // Convert audio blob to base64 and send to server
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64 = reader.result?.toString().split(',')[1];
            if (base64) {
              this.sendMessage({
                type: 'input_audio_buffer.append',
                audio: base64,
              });
            }
          };
          reader.readAsDataURL(event.data);
        }
      };
      
      // Start recording with 100ms chunks
      this.mediaRecorder.start(100);
      this.onStateChange?.('listening');
      
    } catch (error) {
      console.error('Error accessing microphone:', error);
      throw new Error('Failed to access microphone. Please check your permissions.');
    }
  }

  async stopListening() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
      this.mediaRecorder = null;
    }
    
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    
    // Send message to process the audio
    this.sendMessage({
      type: 'input_audio_buffer.commit',
    });
    
    this.onStateChange?.('processing');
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
}

// Export singleton instance
export const voiceAssistant = new VoiceAssistantService();