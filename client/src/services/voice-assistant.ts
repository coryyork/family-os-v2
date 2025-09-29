import { RealtimeClient } from 'openai-realtime-api';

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
  private client: RealtimeClient | null = null;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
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
      // Initialize the OpenAI Realtime client via backend proxy
      // Connect through our backend WebSocket proxy to keep the API key secure
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      const url = `${protocol}//${host}/api/voice/realtime`;
      
      this.client = new RealtimeClient({
        url: url, // Use our backend proxy URL
        apiKey: 'proxy', // Not used when connecting via proxy
        dangerouslyAllowAPIKeyInBrowser: false,
      });

      // Configure the assistant
      await this.client.updateSession({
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
      });

      // Set up event handlers
      this.setupEventHandlers();

      // Connect to the service
      await this.client.connect();
      
      this.isInitialized = true;

      // Play intro message if configured
      if (settings.introMessage) {
        this.speak(settings.introMessage);
      }

      return true;
    } catch (error) {
      console.error('Failed to initialize voice assistant:', error);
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

  private setupEventHandlers() {
    if (!this.client) return;

    // Handle incoming audio
    this.client.on('conversation.item.appended', (event) => {
      if (event.item.type === 'message' && event.item.role === 'assistant') {
        this.onStateChange?.('speaking');
      }
    });

    // Handle tool calls
    this.client.on('response.function_call_arguments.done', async (event: any) => {
      const name = event.function_name;
      const args = event.arguments;
      const parsedArgs = JSON.parse(args);
      
      // Execute the tool function
      const result = await this.executeTool(name, parsedArgs);
      
      // Send the result back to the assistant
      if (this.client) {
        this.client.realtime.send('conversation.item.create', {
          item: {
            type: 'function_call_output',
            call_id: event.call_id,
            output: JSON.stringify(result),
          },
        });
      }
    });

    // Handle conversation updates
    this.client.on('conversation.updated', () => {
      this.onStateChange?.('idle');
    });

    // Handle errors
    this.client.on('error', (error) => {
      console.error('Voice assistant error:', error);
      this.onStateChange?.('idle');
    });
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
      throw new Error('Failed to create todo');
    }
    
    const todo = await response.json();
    return { success: true, todo, message: `Created todo: ${todo.title}` };
  }

  private async createGoal(args: any) {
    const response = await fetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...args,
        teamIds: args.teamIds || [this.currentTeamId],
      }),
    });
    
    if (!response.ok) {
      throw new Error('Failed to create goal');
    }
    
    const goal = await response.json();
    return { success: true, goal, message: `Created goal: ${goal.title}` };
  }

  private async createIssue(args: any) {
    const response = await fetch('/api/issues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...args,
        teamId: this.currentTeamId,
        reporterId: this.userId,
      }),
    });
    
    if (!response.ok) {
      throw new Error('Failed to create issue');
    }
    
    const issue = await response.json();
    return { success: true, issue, message: `Created issue: ${issue.title}` };
  }

  private async addKnowledge(args: any) {
    const response = await fetch('/api/ai/knowledge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        ...args,
        userId: this.userId,
        teamId: this.currentTeamId,
      }),
    });
    
    if (!response.ok) {
      throw new Error('Failed to add knowledge');
    }
    
    const knowledge = await response.json();
    return { success: true, knowledge, message: `Added knowledge: ${knowledge.title}` };
  }

  private async searchItems(args: any) {
    const response = await fetch(`/api/search?q=${encodeURIComponent(args.query)}&type=${args.type || 'all'}`, {
      credentials: 'include',
    });
    
    if (!response.ok) {
      throw new Error('Failed to search');
    }
    
    const results = await response.json();
    return { success: true, results, message: `Found ${results.length} results` };
  }

  async startListening() {
    if (!this.isInitialized || !this.client) {
      throw new Error('Voice assistant not initialized');
    }

    try {
      // Get user media
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        } 
      });

      // Set up audio processing
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(this.mediaStream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      
      processor.onaudioprocess = (e) => {
        if (!this.client) return;
        
        const inputData = e.inputBuffer.getChannelData(0);
        const int16Array = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          int16Array[i] = Math.max(-32768, Math.min(32767, inputData[i] * 32768));
        }
        
        this.client.appendInputAudio(int16Array);
      };
      
      source.connect(processor);
      processor.connect(audioContext.destination);
      
      this.onStateChange?.('listening');
    } catch (error) {
      console.error('Failed to start listening:', error);
      throw error;
    }
  }

  async stopListening() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    
    this.onStateChange?.('idle');
  }

  async speak(text: string) {
    if (!this.client) return;
    
    this.onStateChange?.('speaking');
    
    this.client.sendUserMessageContent([
      { type: 'input_text' as const, text }
    ]);
  }

  setStateChangeHandler(handler: (state: 'idle' | 'listening' | 'processing' | 'speaking') => void) {
    this.onStateChange = handler;
  }

  updateSettings(settings: VoiceSettings) {
    this.settings = { ...this.settings, ...settings };
    
    if (this.client && this.isInitialized) {
      this.client.updateSession({
        voice: settings.voice || this.settings.voice || 'alloy',
        instructions: this.getInstructions(),
      });
    }
  }

  updateContext(userId: string, teamId: string) {
    this.userId = userId;
    this.currentTeamId = teamId;
    
    if (this.client && this.isInitialized) {
      this.client.updateSession({
        instructions: this.getInstructions(),
      });
    }
  }

  async disconnect() {
    await this.stopListening();
    
    if (this.client) {
      this.client.disconnect();
      this.client = null;
    }
    
    if (this.audioContext) {
      await this.audioContext.close();
      this.audioContext = null;
    }
    
    this.isInitialized = false;
    this.onStateChange?.('idle');
  }

  isConnected(): boolean {
    return this.isInitialized;
  }
}

// Export singleton instance
export const voiceAssistant = new VoiceAssistantService();