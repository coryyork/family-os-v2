import { useState, useRef, useCallback, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';

type AssistantMode = 'voice' | 'text';

interface VoiceAssistantState {
  isConnected: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  transcript: string;
  response: string;
  error: string | null;
  mode: AssistantMode;
  retryCount: number;
}

export function useVoiceAssistant() {
  const { toast } = useToast();
  const [state, setState] = useState<VoiceAssistantState>({
    isConnected: false,
    isListening: false,
    isSpeaking: false,
    transcript: '',
    response: '',
    error: null,
    mode: 'voice',
    retryCount: 0
  });

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const audioQueueRef = useRef<AudioBufferSourceNode[]>([]);
  const isProcessingAudioRef = useRef(false);
  const lastVoiceAttemptRef = useRef<number>(0);
  const maxRetriesRef = useRef<number>(3);

  // Circuit breaker logic
  const switchToTextMode = useCallback((error: string) => {
    setState(prev => ({
      ...prev,
      mode: 'text',
      retryCount: prev.retryCount + 1,
      error: `Voice mode unavailable (${error}). Switched to text mode.`,
      isConnected: false,
      isListening: false
    }));
    
    toast({
      title: "Voice Assistant",
      description: "Voice mode temporarily unavailable. Switched to text mode.",
      variant: "default"
    });
    
    lastVoiceAttemptRef.current = Date.now();
  }, [toast]);

  // Text-only chat fallback
  const sendTextMessage = useCallback(async (message: string) => {
    try {
      setState(prev => ({ ...prev, isSpeaking: true, error: null }));
      
      const response = await apiRequest('/api/voice/text-chat', {
        method: 'POST',
        body: JSON.stringify({ message }),
        headers: { 'Content-Type': 'application/json' }
      });
      
      if (response.success) {
        setState(prev => ({ 
          ...prev, 
          response: response.message,
          isSpeaking: false
        }));
      } else {
        throw new Error(response.error || 'Text chat failed');
      }
    } catch (error) {
      setState(prev => ({ 
        ...prev, 
        error: `Text chat failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        isSpeaking: false
      }));
      
      toast({
        title: "Error",
        description: "Failed to send text message",
        variant: "destructive"
      });
    }
  }, [toast]);

  // Connect to WebSocket
  const connect = useCallback(async () => {
    try {
      // Create WebSocket connection (session cookie will be sent automatically)
      // Use current page's origin but switch protocol to WebSocket
      let wsUrl: string;
      try {
        const currentOrigin = window.location.origin;
        wsUrl = currentOrigin.replace(/^http/, 'ws') + '/api/voice/realtime';
      } catch (error) {
        // Fallback for development environments
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = window.location.hostname + (window.location.port ? ':' + window.location.port : ':5000');
        wsUrl = `${protocol}//${host}/api/voice/realtime`;
      }
      
      console.log('Connecting to WebSocket:', wsUrl);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('Voice assistant connected');
        setState(prev => ({ ...prev, isConnected: true, error: null }));
        
        // Send initial configuration
        ws.send(JSON.stringify({
          type: 'session.update',
          session: {
            modalities: ['text', 'audio'],
            voice: 'alloy',
            instructions: 'You are a helpful AI assistant. Be concise and friendly.',
            input_audio_format: 'pcm16',
            output_audio_format: 'pcm16',
            turn_detection: {
              type: 'server_vad'
            }
          }
        }));
      };

      ws.onmessage = (event) => {
        try {
          // Handle binary data (audio) vs JSON messages
          if (event.data instanceof Blob || event.data instanceof ArrayBuffer) {
            // This is binary audio data, don't try to parse as JSON
            console.log('Received binary audio data');
            return;
          }
          
          const message = JSON.parse(event.data);
          console.log('Received message:', message.type);

          switch (message.type) {
            case 'session.created':
              console.log('Session created:', message.session);
              break;

            case 'response.audio_transcript.delta':
              setState(prev => ({
                ...prev,
                response: prev.response + message.delta
              }));
              break;

            case 'response.audio_transcript.done':
              setState(prev => ({
                ...prev,
                response: message.transcript,
                isSpeaking: false
              }));
              break;

            case 'input_audio_buffer.speech_started':
              setState(prev => ({
                ...prev,
                isListening: true,
                transcript: '',
                response: ''
              }));
              break;

            case 'input_audio_buffer.speech_stopped':
              setState(prev => ({
                ...prev,
                isListening: false
              }));
              break;

            case 'conversation.item.input_audio_transcription.completed':
              setState(prev => ({
                ...prev,
                transcript: message.transcript
              }));
              break;

            case 'response.audio.delta':
              if (message.delta) {
                // Decode base64 audio and play it
                playAudioDelta(message.delta).catch(console.error);
                setState(prev => ({ ...prev, isSpeaking: true }));
              }
              break;

            case 'response.audio.done':
              setState(prev => ({ ...prev, isSpeaking: false }));
              break;

            case 'error':
              console.error('Voice assistant error:', message.error);
              const errorMessage = message.error?.message || 'Unknown error';
              
              // Switch to text mode on server errors
              if (state.retryCount < maxRetriesRef.current) {
                switchToTextMode(errorMessage);
              } else {
                setState(prev => ({
                  ...prev,
                  error: errorMessage
                }));
                toast({
                  title: 'Voice Assistant Error',
                  description: errorMessage,
                  variant: 'destructive'
                });
              }
              break;
          }
        } catch (error) {
          console.error('Error processing voice message:', error);
          setState(prev => ({
            ...prev,
            error: 'Message processing error'
          }));
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        if (state.retryCount < maxRetriesRef.current) {
          switchToTextMode('Connection error');
        } else {
          setState(prev => ({
            ...prev,
            error: 'Connection error',
            isConnected: false
          }));
        }
      };

      ws.onclose = (event) => {
        console.log('Voice assistant disconnected');
        // If this was not a normal close, switch to text mode
        if (event.code !== 1000 && state.retryCount < maxRetriesRef.current) {
          switchToTextMode('Connection lost');
        } else {
          setState(prev => ({
            ...prev,
            isConnected: false,
            isListening: false,
            isSpeaking: false
          }));
        }
        stopAudioCapture();
      };
    } catch (error) {
      console.error('Failed to connect:', error);
      const errorMessage = error instanceof Error ? error.message : 'Connection failed';
      
      if (state.retryCount < maxRetriesRef.current) {
        switchToTextMode(errorMessage);
      } else {
        setState(prev => ({
          ...prev,
          error: errorMessage
        }));
        toast({
          title: 'Connection Failed',
          description: errorMessage,
          variant: 'destructive'
        });
      }
    }
  }, [toast, switchToTextMode, state.retryCount]);

  // Disconnect from WebSocket
  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    stopAudioCapture();
    setState({
      isConnected: false,
      isListening: false,
      isSpeaking: false,
      transcript: '',
      response: '',
      error: null,
      mode: 'voice',
      retryCount: 0
    });
  }, []);

  // Retry voice mode after timeout  
  const retryVoiceMode = useCallback(async () => {
    const timeSinceLastAttempt = Date.now() - lastVoiceAttemptRef.current;
    const minRetryDelay = 30000; // 30 seconds
    
    if (timeSinceLastAttempt < minRetryDelay) {
      toast({
        title: "Voice Assistant",
        description: `Please wait ${Math.ceil((minRetryDelay - timeSinceLastAttempt) / 1000)} seconds before retrying`,
        variant: "default"
      });
      return;
    }
    
    setState(prev => ({ 
      ...prev, 
      mode: 'voice', 
      error: null,
      retryCount: 0
    }));
    
    await connect();
  }, [connect, toast]);

  // Unified message sending function
  const sendMessage = useCallback(async (message: string) => {
    if (state.mode === 'text') {
      await sendTextMessage(message);
    } else {
      // For voice mode, just trigger recording - the actual message will be sent via audio
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        toast({
          title: 'Not Connected',
          description: 'Please connect to the voice assistant first',
          variant: 'destructive'
        });
        return;
      }
      
      // Send a conversation item if this is a text message in voice mode
      if (message.trim()) {
        wsRef.current.send(JSON.stringify({
          type: 'conversation.item.create',
          item: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text: message }]
          }
        }));
        
        wsRef.current.send(JSON.stringify({
          type: 'response.create'
        }));
      }
    }
  }, [state.mode, sendTextMessage, toast]);

  // Start audio capture
  const startListening = useCallback(async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      toast({
        title: 'Not Connected',
        description: 'Please connect to the voice assistant first',
        variant: 'destructive'
      });
      return;
    }

    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 24000
        } 
      });
      
      mediaStreamRef.current = stream;

      // Create audio context and processor
      const audioContext = new AudioContext({ sampleRate: 24000 });
      audioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

        const inputData = e.inputBuffer.getChannelData(0);
        
        // Convert Float32Array to PCM16
        const pcm16 = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }

        // Convert to base64 and send
        const base64 = btoa(String.fromCharCode(...new Uint8Array(pcm16.buffer)));
        
        wsRef.current.send(JSON.stringify({
          type: 'input_audio_buffer.append',
          audio: base64
        }));
      };

      source.connect(processor);
      processor.connect(audioContext.destination);

      setState(prev => ({ ...prev, isListening: true }));
    } catch (error) {
      console.error('Failed to start listening:', error);
      toast({
        title: 'Microphone Error',
        description: error instanceof Error ? error.message : 'Failed to access microphone',
        variant: 'destructive'
      });
    }
  }, [toast]);

  // Stop audio capture
  const stopListening = useCallback(() => {
    stopAudioCapture();
    setState(prev => ({ ...prev, isListening: false }));
    
    // Send commit and response.create to OpenAI to trigger response
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      // Commit the audio buffer
      wsRef.current.send(JSON.stringify({
        type: 'input_audio_buffer.commit'
      }));
      
      // Trigger AI response
      wsRef.current.send(JSON.stringify({
        type: 'response.create'
      }));
    }
  }, []);

  // Helper function to stop audio capture
  const stopAudioCapture = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
  };

  // Play audio delta from OpenAI
  const playAudioDelta = async (base64Audio: string) => {
    try {
      // Decode base64 to PCM16
      const binaryString = atob(base64Audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Convert PCM16 to Float32
      const pcm16 = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(pcm16.length);
      for (let i = 0; i < pcm16.length; i++) {
        float32[i] = pcm16[i] / (pcm16[i] < 0 ? 0x8000 : 0x7FFF);
      }

      // Create audio context if needed
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext({ sampleRate: 24000 });
      }

      const audioContext = audioContextRef.current;
      const audioBuffer = audioContext.createBuffer(1, float32.length, 24000);
      audioBuffer.copyToChannel(float32, 0);

      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      
      // Queue the audio for smooth playback
      audioQueueRef.current.push(source);
      
      if (!isProcessingAudioRef.current) {
        isProcessingAudioRef.current = true;
        processAudioQueue();
      }
    } catch (error) {
      console.error('Failed to play audio:', error);
    }
  };

  // Process audio queue for smooth playback
  const processAudioQueue = async () => {
    while (audioQueueRef.current.length > 0) {
      const source = audioQueueRef.current.shift();
      if (source) {
        source.start();
        await new Promise(resolve => {
          source.onended = resolve;
        });
      }
    }
    isProcessingAudioRef.current = false;
  };

  // Cleanup function - unified sendMessage has been moved to earlier in the file

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    ...state,
    connect,
    disconnect,
    startListening,
    stopListening,
    sendMessage,
    retryVoiceMode,
    sendTextMessage
  };
}