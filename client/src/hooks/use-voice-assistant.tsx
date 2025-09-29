import { useState, useRef, useCallback, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';

interface VoiceAssistantState {
  isConnected: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  transcript: string;
  response: string;
  error: string | null;
}

export function useVoiceAssistant() {
  const { toast } = useToast();
  const [state, setState] = useState<VoiceAssistantState>({
    isConnected: false,
    isListening: false,
    isSpeaking: false,
    transcript: '',
    response: '',
    error: null
  });
  const [sessionReady, setSessionReady] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<AudioWorkletNode | null>(null);
  const audioQueueRef = useRef<AudioBufferSourceNode[]>([]);
  const isProcessingAudioRef = useRef(false);
  const sessionReadyRef = useRef(false); // Track session ready in a ref too
  const startListeningRef = useRef<() => void>(() => {}); // Ref to hold startListening function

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
        
        // Don't send session.update here - let the server handle configuration
        // after receiving session.created from OpenAI to avoid race conditions
      };

      ws.onmessage = (event) => {
        console.log('📨 WS MESSAGE RECEIVED - type:', typeof event.data, 'data:', event.data);
        try {
          // Handle binary data (audio) vs JSON messages
          if (event.data instanceof Blob || event.data instanceof ArrayBuffer) {
            // This is binary audio data, don't try to parse as JSON
            console.log('Received binary audio data');
            return;
          }
          
          const message = JSON.parse(event.data);
          console.log('✅ PARSED MESSAGE:', message.type, 'Full message:', message);

          switch (message.type) {
            case 'session.created':
              console.log('✅ Session created and ready for audio (using OpenAI defaults)');
              console.log('Setting sessionReady to TRUE');
              // Session is ready immediately after creation now
              setSessionReady(true);
              sessionReadyRef.current = true; // Update ref immediately
              console.log('sessionReady state and ref updated');
              
              // Directly start audio capture after delay - bypass the sessionReady check
              console.log('⏰ Starting audio capture in 1500ms...');
              const toastFn = toast; // Capture toast from closure
              setTimeout(async () => {
                console.log('🚀 Auto-starting audio capture now!');
                
                // Check if WebSocket is still connected (not the state which hasn't updated)
                if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
                  console.log('❌ WebSocket not open, skipping audio start');
                  return;
                }
                
                console.log('🎙️ Requesting microphone access...');
                console.log('Navigator available:', !!navigator);
                console.log('MediaDevices available:', !!navigator.mediaDevices);
                console.log('getUserMedia available:', !!navigator.mediaDevices?.getUserMedia);
                console.log('Current origin:', window.location.origin);
                console.log('Is secure context:', window.isSecureContext);
                
                // Create a timeout promise
                const timeoutPromise = new Promise<never>((_, reject) => {
                  setTimeout(() => reject(new Error('Microphone access timeout - getUserMedia took too long')), 5000);
                });
                
                try {
                  console.log('Calling getUserMedia with timeout...');
                  // Race between getUserMedia and timeout
                  const stream = await Promise.race([
                    navigator.mediaDevices.getUserMedia({ audio: true }),
                    timeoutPromise
                  ]);
                  
                  mediaStreamRef.current = stream;
                  console.log('✅ Microphone access granted');
                  
                  // Create audio context
                  const audioContext = new AudioContext({ sampleRate: 24000 });
                  audioContextRef.current = audioContext;
                  
                  const source = audioContext.createMediaStreamSource(stream);
                  
                  // Create AudioWorkletNode
                  await audioContext.audioWorklet.addModule('/audio-processor.js?v=' + Date.now());
                  const processor = new AudioWorkletNode(audioContext, 'audio-processor');
                  processorRef.current = processor as any;
                  console.log('✅ AudioWorkletNode loaded successfully');
                  
                  processor.port.onmessage = (event) => {
                    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                      // Convert raw PCM16 buffer to base64
                      const uint8Array = new Uint8Array(event.data);
                      let binary = '';
                      const len = uint8Array.byteLength;
                      for (let i = 0; i < len; i++) {
                        binary += String.fromCharCode(uint8Array[i]);
                      }
                      const base64 = btoa(binary);
                      
                      // Send PCM16 audio data to OpenAI
                      wsRef.current.send(JSON.stringify({
                        type: 'input_audio_buffer.append',
                        audio: base64
                      }));
                    }
                  };
                  
                  source.connect(processor);
                  processor.connect(audioContext.destination);
                  
                  console.log('✅ Audio capture started successfully');
                  setState(prev => ({ ...prev, isListening: true }));
                  
                } catch (error) {
                  console.error('❌ Failed to start audio capture:', error);
                  console.error('Error details:', {
                    name: (error as any)?.name,
                    message: (error as any)?.message,
                    stack: (error as any)?.stack
                  });
                  
                  // Different error messages based on error type
                  let errorMessage = 'Microphone access failed';
                  if ((error as any)?.name === 'NotAllowedError') {
                    errorMessage = 'Microphone permission denied - please allow microphone access';
                  } else if ((error as any)?.name === 'NotFoundError') {
                    errorMessage = 'No microphone found on this device';
                  } else if ((error as any)?.name === 'NotReadableError') {
                    errorMessage = 'Microphone is being used by another application';
                  } else if ((error as any)?.name === 'OverconstrainedError') {
                    errorMessage = 'Microphone constraints cannot be satisfied';
                  }
                  
                  setState(prev => ({
                    ...prev,
                    error: errorMessage
                  }));
                  
                  // Show toast with error details
                  toastFn({
                    title: 'Microphone Access Failed',
                    description: errorMessage,
                    variant: 'destructive'
                  });
                }
              }, 1500);
              break;

            case 'session.updated':
              console.log('✅ Session updated');
              setSessionReady(true);
              sessionReadyRef.current = true; // Update ref immediately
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
              setState(prev => ({
                ...prev,
                error: message.error?.message || 'Unknown error'
              }));
              toast({
                title: 'Voice Assistant Error',
                description: message.error?.message || 'Connection failed',
                variant: 'destructive'
              });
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
        setState(prev => ({
          ...prev,
          error: 'Connection error',
          isConnected: false
        }));
      };

      ws.onclose = () => {
        console.log('Voice assistant disconnected');
        setState(prev => ({
          ...prev,
          isConnected: false,
          isListening: false,
          isSpeaking: false
        }));
        stopAudioCapture();
      };
    } catch (error) {
      console.error('Failed to connect:', error);
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Connection failed'
      }));
      toast({
        title: 'Connection Failed',
        description: error instanceof Error ? error.message : 'Failed to connect to voice assistant',
        variant: 'destructive'
      });
    }
  }, [toast]);

  // Disconnect from WebSocket
  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    stopAudioCapture();
    setSessionReady(false);
    sessionReadyRef.current = false;
    setState({
      isConnected: false,
      isListening: false,
      isSpeaking: false,
      transcript: '',
      response: '',
      error: null
    });
  }, []);

  // Start audio capture
  const startListening = useCallback(async () => {
    console.log('🎤 startListening called - sessionReady:', sessionReadyRef.current, 'isConnected:', state.isConnected);
    // Wait for session to be ready before starting audio
    if (!sessionReadyRef.current) {
      console.log('⏳ Waiting for session to be ready before starting audio');
      return;
    }
    if (!state.isConnected) {
      toast({
        title: 'Not Connected',
        description: 'Please connect to the voice assistant first',
        variant: 'destructive'
      });
      return;
    }

    console.log('🎙️ Requesting microphone access...');
    try {
      // Get microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          sampleRate: 24000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true
        } 
      });
      
      mediaStreamRef.current = stream;
      console.log('✅ Microphone access granted');
      
      // Create audio context
      const audioContext = new AudioContext({ sampleRate: 24000 });
      audioContextRef.current = audioContext;
      
      const source = audioContext.createMediaStreamSource(stream);
      
      // Create AudioWorkletNode (modern replacement for ScriptProcessorNode)
      let processor: AudioWorkletNode;
      try {
        await audioContext.audioWorklet.addModule('/audio-processor.js?v=' + Date.now());
        processor = new AudioWorkletNode(audioContext, 'audio-processor');
        processorRef.current = processor as any; // Type compatibility
        console.log('✅ AudioWorkletNode loaded successfully');
      } catch (workletError) {
        console.error('❌ AudioWorkletNode failed to load:', workletError);
        throw new Error('AudioWorkletNode not supported');
      }
      
      processor.port.onmessage = (event) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          // Convert raw PCM16 buffer to base64 (btoa is available in main thread)
          const uint8Array = new Uint8Array(event.data);
          
          // Use reduce to avoid spread operator issues with large arrays
          let binary = '';
          const len = uint8Array.byteLength;
          for (let i = 0; i < len; i++) {
            binary += String.fromCharCode(uint8Array[i]);
          }
          const base64 = btoa(binary);
          
          // Send PCM16 audio data to OpenAI
          wsRef.current.send(JSON.stringify({
            type: 'input_audio_buffer.append',
            audio: base64
          }));
        }
      };
      
      source.connect(processor);
      processor.connect(audioContext.destination);
      
      console.log('✅ Audio capture started successfully');
      setState(prev => ({ ...prev, isListening: true }));
      
    } catch (error) {
      console.error('❌ Failed to start audio capture:', error);
      setState(prev => ({
        ...prev,
        error: 'Microphone access denied or not available'
      }));
      toast({
        title: 'Microphone Access Required',
        description: 'Please allow microphone access to use voice features',
        variant: 'destructive'
      });
    }
  }, [state.isConnected, toast]); // Removed sessionReady to prevent recreation

  // Store startListening in ref so it can be called from message handler
  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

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

  // Send text message
  const sendMessage = useCallback((text: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      toast({
        title: 'Not Connected',
        description: 'Please connect to the voice assistant first',
        variant: 'destructive'
      });
      return;
    }

    setState(prev => ({
      ...prev,
      transcript: text,
      response: '',
      isSpeaking: false
    }));

    wsRef.current.send(JSON.stringify({
      type: 'conversation.item.create',
      item: {
        type: 'message',
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: text
          }
        ]
      }
    }));

    // Trigger response
    wsRef.current.send(JSON.stringify({
      type: 'response.create'
    }));
  }, [toast]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    ...state,
    sessionReady,
    connect,
    disconnect,
    startListening,
    stopListening,
    sendMessage
  };
}