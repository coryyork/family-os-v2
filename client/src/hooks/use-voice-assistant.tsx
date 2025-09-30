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
              console.log('✅ Session created - waiting for session.updated');
              // Don't mark ready yet - wait for session.updated from server
              break;

            case 'session.updated':
              console.log('✅ Session updated - NOW ready for audio!');
              setSessionReady(true);
              sessionReadyRef.current = true; // Update ref immediately
              console.log('💡 Session ready - user can now click button to start microphone');
              console.log('✅ Session ready - user can now click button to speak!');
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
    // Allow starting microphone even if session isn't ready yet
    // We'll buffer the audio until OpenAI is ready
    if (!state.isConnected) {
      console.log('🎙️ Starting mic early - will buffer audio until connected');
      // Don't block - we'll start the mic anyway
    }

    console.log('🎙️ Requesting microphone access...');
    try {
      // Get microphone access - let browser use native sample rate
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        } 
      });
      
      mediaStreamRef.current = stream;
      
      // DEBUG: Check stream tracks
      const audioTracks = stream.getAudioTracks();
      console.log('✅ Microphone access granted', {
        trackCount: audioTracks.length,
        tracks: audioTracks.map(t => ({
          id: t.id,
          label: t.label,
          enabled: t.enabled,
          readyState: t.readyState,
          muted: t.muted
        }))
      });
      
      // Get the stream's native sample rate FIRST
      const streamTrack = stream.getAudioTracks()[0];
      const streamSettings = streamTrack.getSettings();
      const nativeSampleRate = streamSettings.sampleRate || 48000;
      
      // Create AudioContext with the SAME sample rate as the stream to avoid resampling issues
      const audioContext = new AudioContext({ sampleRate: nativeSampleRate });
      audioContextRef.current = audioContext;
      
      console.log('🔊 AudioContext created - state:', audioContext.state, 'sampleRate:', audioContext.sampleRate, '(matched to stream)');
      
      const source = audioContext.createMediaStreamSource(stream);
      
      // DEBUG: Detailed audio stream analysis
      console.log('🎙️ MediaStreamSource created from stream');
      console.log('📊 Stream analysis:', {
        streamActive: stream.active,
        trackCount: stream.getTracks().length,
        audioTrackSettings: streamSettings,
        contextSampleRate: audioContext.sampleRate,
        contextState: audioContext.state
      });
      
      // Use ScriptProcessorNode (deprecated but proven to work in user's app)
      // 4096 samples @ 24kHz = ~170ms per chunk = ~6 messages/sec
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      console.log('✅ ScriptProcessorNode created with 4096 sample buffer');
      
      // CRITICAL: Connect nodes BEFORE defining callback (ensures audio graph is ready)
      source.connect(processor);
      processor.connect(audioContext.destination);
      console.log('🔗 Audio nodes connected: source -> processor -> destination');
      
      // Store the sample rate for downsampling
      const contextSampleRate = audioContext.sampleRate;
      
      // Skip the first few chunks to avoid initialization artifacts
      let chunksProcessed = 0;
      const CHUNKS_TO_SKIP = 3; // Skip first 3 chunks (~500ms) to let mic stabilize
      
      // NOW define the audio processing callback (after graph is connected)
      processor.onaudioprocess = (event) => {
        // Skip the first few chunks to avoid initialization noise
        if (chunksProcessed < CHUNKS_TO_SKIP) {
          chunksProcessed++;
          console.log(`⏩ Skipping initialization chunk ${chunksProcessed}/${CHUNKS_TO_SKIP}`);
          return;
        }
        
        // CRITICAL: Only send audio after OpenAI session is fully configured
        if (!sessionReadyRef.current) {
          return; // Silently drop frames until session is ready
        }
        
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          const inputBuffer = event.inputBuffer;
          let channelData = inputBuffer.getChannelData(0);  // Float32 samples
          
          // Calculate audio metrics
          let maxAmplitude = Math.max(...Array.from(channelData).map(Math.abs));
          const nonZeroCount = Array.from(channelData).filter(s => s !== 0).length;
          
          // Skip completely silent chunks (zeros from mic startup)
          if (maxAmplitude < 0.001) {
            console.warn('⚠️ Skipping zero chunk (mic starting)', { maxAmplitude });
            return;
          }
          
          // CRITICAL FIX: Boost audio gain if too quiet (microphone level too low)
          // If max amplitude is below 0.1, boost by 3x to make it audible to OpenAI
          if (maxAmplitude < 0.1) {
            const gainBoost = 3.0;
            for (let i = 0; i < channelData.length; i++) {
              channelData[i] *= gainBoost;
            }
            maxAmplitude = maxAmplitude * gainBoost; // Update max amplitude after boost
            console.log('🔊 Boosted audio by', gainBoost, 'x - new max:', maxAmplitude);
          }
          
          // After boost, check if audio is loud enough for OpenAI
          if (maxAmplitude < 0.01) {
            console.warn('⚠️ Skipping quiet chunk after boost', { 
              maxAmplitude,
              nonZeroCount: `${nonZeroCount}/${channelData.length}`
            });
            return;
          }
          
          // CRITICAL: OpenAI Realtime API requires EXACTLY 24kHz PCM16 audio
          // Resample from ANY sample rate to 24kHz
          const targetSampleRate = 24000;
          const sourceSampleRate = inputBuffer.sampleRate;
          
          let audioData = channelData;
          if (sourceSampleRate !== targetSampleRate) {
            // Calculate the number of output samples
            const outputLength = Math.floor(channelData.length * targetSampleRate / sourceSampleRate);
            const downsampled = new Float32Array(outputLength);
            
            // Linear interpolation resampling for any sample rate
            const step = sourceSampleRate / targetSampleRate;
            
            for (let i = 0; i < outputLength; i++) {
              const srcIndex = i * step;
              const srcIndexInt = Math.floor(srcIndex);
              const fraction = srcIndex - srcIndexInt;
              
              // Linear interpolation between samples
              if (srcIndexInt + 1 < channelData.length) {
                downsampled[i] = channelData[srcIndexInt] * (1 - fraction) + 
                                channelData[srcIndexInt + 1] * fraction;
              } else {
                downsampled[i] = channelData[srcIndexInt];
              }
            }
            
            audioData = downsampled;
            console.log(`✅ Resampled ${sourceSampleRate}Hz → 24kHz:`, {
              sourceSampleRate,
              originalSamples: channelData.length,
              downsampledSamples: downsampled.length,
              maxAmplitude
            });
          }
          
          // Convert Float32 to PCM16 - EXACT method from OpenAI official examples
          const pcm16Array = new Int16Array(audioData.length);
          
          for (let i = 0; i < audioData.length; i++) {
            // Clamp to [-1, 1] and convert to 16-bit signed integer
            const clampedValue = Math.max(-1, Math.min(1, audioData[i]));
            // Convert to 16-bit PCM (multiply by 32767)
            pcm16Array[i] = Math.max(-32768, Math.min(32767, Math.floor(clampedValue * 32767)));
          }
          
          // CRITICAL FIX: Create Uint8Array from the SAME buffer as Int16Array
          // This ensures correct byte alignment for base64 encoding
          const uint8Array = new Uint8Array(pcm16Array.buffer, pcm16Array.byteOffset, pcm16Array.byteLength);
          
          // Convert to base64 - handle large arrays properly
          // Split into chunks to avoid "Maximum call stack size exceeded" with spread operator
          const CHUNK_SIZE = 8192;
          let binaryString = '';
          for (let i = 0; i < uint8Array.length; i += CHUNK_SIZE) {
            const chunk = uint8Array.slice(i, Math.min(i + CHUNK_SIZE, uint8Array.length));
            binaryString += String.fromCharCode.apply(null, Array.from(chunk));
          }
          const base64Audio = btoa(binaryString);
          
          // Send PCM16 audio data to OpenAI
          // Only append audio here, commit happens when user stops speaking
          try {
            const message = {
              type: 'input_audio_buffer.append',
              audio: base64Audio
            };
            wsRef.current.send(JSON.stringify(message));
          } catch (sendError) {
            console.error('Failed to send audio:', sendError);
          }
        }
      };
      
      // CRITICAL: Prevent garbage collection by storing global references
      // Without this, browser GC kills the processor after first chunk!
      (window as any).voiceAudioContext = audioContext;
      (window as any).voiceProcessor = processor;
      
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