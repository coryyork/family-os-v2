import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAI } from "@/contexts/ai-context";
import { useAuth } from "@/hooks/use-auth";
import { queryClient } from "@/lib/queryClient";

// Module-level singleton to prevent multiple instances (React StrictMode protection)
let globalVoiceInstance: {
  ws: WebSocket | null;
  audioContext: AudioContext | null;
  stream: MediaStream | null;
  processor: ScriptProcessorNode | null;
  source: MediaStreamAudioSourceNode | null;
  isActive: boolean;
  instanceId: number;
} = {
  ws: null,
  audioContext: null,
  stream: null,
  processor: null,
  source: null,
  isActive: false,
  instanceId: 0
};

// Force cleanup of any existing global instance
function forceGlobalCleanup() {
  console.log('🧹 Force cleaning global voice instance (id:', globalVoiceInstance.instanceId, ')');
  
  // Disconnect processor FIRST to stop audio processing immediately
  if (globalVoiceInstance.processor) {
    try {
      globalVoiceInstance.processor.disconnect();
      globalVoiceInstance.processor.onaudioprocess = null;
    } catch (e) {}
    globalVoiceInstance.processor = null;
  }
  
  if (globalVoiceInstance.source) {
    try {
      globalVoiceInstance.source.disconnect();
    } catch (e) {}
    globalVoiceInstance.source = null;
  }
  
  if (globalVoiceInstance.ws) {
    if (globalVoiceInstance.ws.readyState === WebSocket.OPEN || globalVoiceInstance.ws.readyState === WebSocket.CONNECTING) {
      globalVoiceInstance.ws.close(1000, 'force-cleanup');
    }
    globalVoiceInstance.ws = null;
  }
  if (globalVoiceInstance.stream) {
    globalVoiceInstance.stream.getTracks().forEach(track => track.stop());
    globalVoiceInstance.stream = null;
  }
  if (globalVoiceInstance.audioContext && globalVoiceInstance.audioContext.state !== 'closed') {
    globalVoiceInstance.audioContext.close().catch(() => {});
    globalVoiceInstance.audioContext = null;
  }
  globalVoiceInstance.isActive = false;
}

export function VoiceAssistant() {
  const {
    isVoiceEnabled,
    setVoiceEnabled,
    isVoiceConnected,
    setVoiceConnected,
    isVoiceMuted,
    setVoiceMuted,
    addVoiceTranscript,
    voiceTranscripts,
    settings,
  } = useAI();
  
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Detect mobile devices once at component level
  const isMobileDevice = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  
  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeAudioSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const isConnectingRef = useRef<boolean>(false);
  const isMutedRef = useRef<boolean>(false);
  const isSpeakingRef = useRef<boolean>(false);
  const sessionReadyRef = useRef<boolean>(false);
  const reconnectAttemptRef = useRef<number>(0);
  const maxReconnectAttempts = 3;
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const sessionStartTimeRef = useRef<number>(Date.now());
  const aiSpeechEndTimeRef = useRef<number>(0);
  const POST_SPEECH_COOLDOWN_MS = 600;
  const lastInterruptSentTimeRef = useRef<number>(0);
  const POST_INTERRUPT_SUPPRESSION_MS = 1500;
  
  const updateIsSpeaking = (value: boolean) => {
    const wasSpeaking = isSpeakingRef.current;
    setIsSpeaking(value);
    isSpeakingRef.current = value;
    if (wasSpeaking && !value) {
      aiSpeechEndTimeRef.current = Date.now();
      console.log('🔇 AI stopped speaking - post-speech cooldown started');
    }
  };
  
  // Sync mute ref with context state
  useEffect(() => {
    isMutedRef.current = isVoiceMuted;
    if (isVoiceMuted) {
      console.log('🔇 Muting microphone only - AI audio continues');
    } else if (isVoiceConnected) {
      console.log('🔊 Unmuting microphone - listening active');
    }
  }, [isVoiceMuted, isVoiceConnected]);
  
  // Store user ID in a ref to avoid effect re-runs when user object changes but ID stays the same
  const userIdRef = useRef<string | null>(null);
  
  // Track previous voice enabled state to detect transitions
  const prevVoiceEnabledRef = useRef<boolean | null>(null);
  
  // Cleanup on component unmount - this runs when voice is disabled (since component is conditionally rendered)
  useEffect(() => {
    return () => {
      console.log('🔄 Voice assistant unmounting - cleaning up all resources');
      globalVoiceInstance.isActive = false;
      forceGlobalCleanup();
      cleanupSync();
    };
  }, []);
  
  useEffect(() => {
    const currentUserId = user?.id || null;
    
    // Debug: Log when effect runs and why
    console.log('🔍 Voice effect running:', {
      isVoiceEnabled,
      prevVoiceEnabled: prevVoiceEnabledRef.current,
      currentUserId,
      prevUserId: userIdRef.current,
      wsState: wsRef.current?.readyState,
      voiceEnabledChanged: prevVoiceEnabledRef.current !== null && prevVoiceEnabledRef.current !== isVoiceEnabled,
      userIdChanged: userIdRef.current !== null && userIdRef.current !== currentUserId
    });
    
    prevVoiceEnabledRef.current = isVoiceEnabled;
    
    // CRITICAL: If user temporarily becomes undefined during refetch but we have a stored userId,
    // keep the connection alive - don't cleanup
    if (!currentUserId && userIdRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      console.log('⚠️ User temporarily undefined during refetch but connection active, keeping alive');
      return;
    }
    
    // Skip if user ID hasn't actually changed (prevents cleanup on user object reference changes)
    if (userIdRef.current === currentUserId && wsRef.current?.readyState === WebSocket.OPEN) {
      console.log('⚠️ User ID unchanged and connection active, skipping re-initialization');
      return;
    }
    
    // Only update userIdRef when we have a valid user ID (don't clear it on temporary undefined)
    if (currentUserId) {
      userIdRef.current = currentUserId;
    }
    
    let isActive = true;
    
    const initialize = async () => {
      // Use stored userId if current user is undefined (handles refetch timing)
      const effectiveUserId = currentUserId || userIdRef.current;
      
      if (!isVoiceEnabled) {
        // Voice explicitly disabled - cleanup
        console.log('🛑 Voice disabled - cleaning up');
        forceGlobalCleanup();
        cleanupSync();
        return;
      }
      
      if (!effectiveUserId) {
        // No user at all - wait for authentication
        console.log('⏳ Waiting for user authentication...');
        return;
      }
      
      // Check global singleton for existing active instance
      if (globalVoiceInstance.isActive) {
        console.log('⚠️ Global voice instance already active, cleaning up first');
        forceGlobalCleanup();
      }
      
      // Prevent duplicate connections
      if (isConnectingRef.current || wsRef.current?.readyState === WebSocket.OPEN) {
        console.log('⚠️ Connection already in progress or active, skipping duplicate');
        return;
      }
      
      // Mark global instance as active
      globalVoiceInstance.isActive = true;
      
      // Wait a brief moment after cleanup to ensure resources are fully released (iOS needs this)
      await new Promise(resolve => setTimeout(resolve, 100));
      
      if (isActive && globalVoiceInstance.isActive) {
        await initializeVoiceChat();
      }
    };
    
    initialize();
    
    return () => {
      isActive = false;
      // Effect re-running due to dependency change - DON'T cleanup here
      // The dedicated unmount effect handles cleanup when component unmounts
      // This prevents cleanup during user refetches when userId temporarily changes
      console.log('🔄 Voice effect cleanup (dependency change, keeping connection)');
    };
  }, [isVoiceEnabled, user?.id]); // Use user.id instead of user object to prevent spurious re-runs

  // Handle iOS/mobile visibility changes - pause/resume voice on background/foreground
  useEffect(() => {
    if (!isMobileDevice) return;
    
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // App went to background - iOS may kill WebSocket
        console.log('📱 App went to background');
        // Don't cleanup immediately, let iOS handle it
        // The WebSocket close handler will manage reconnection when coming back
      } else {
        // App came back to foreground
        console.log('📱 App came back to foreground');
        
        // Check if we need to reconnect (connection was lost while backgrounded)
        if (isVoiceEnabled && wsRef.current?.readyState !== WebSocket.OPEN && !isConnectingRef.current) {
          console.log('🔄 Reconnecting voice after returning from background...');
          // Resume AudioContext if it was suspended by iOS
          if (audioContextRef.current?.state === 'suspended') {
            audioContextRef.current.resume().then(() => {
              console.log('🎵 AudioContext resumed after background');
            }).catch(err => {
              console.error('Failed to resume AudioContext:', err);
            });
          }
          // Attempt to reconnect
          if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
            sessionStartTimeRef.current = Date.now();
            reconnectAttemptRef.current = 0;
            connectWebSocket();
          }
        }
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isVoiceEnabled, isMobileDevice]);
  
  const initializeVoiceChat = async () => {
    try {
      setError(null);
      
      // Reset session tracking
      sessionStartTimeRef.current = Date.now();
      reconnectAttemptRef.current = 0;
      
      // iOS requires AudioContext to be created from user gesture
      if (isMobileDevice) {
        console.log('📱 Mobile detected - using mobile-optimized voice settings');
      }
      
      await setupMicrophone();
      connectWebSocket();
    } catch (err: any) {
      console.error("Voice initialization error:", err);
      const errorMessage = isMobileDevice && err.message.includes('permissions')
        ? err.message
        : err.message || "Failed to initialize voice assistant";
      setError(errorMessage);
      setVoiceEnabled(false);
    }
  };
  
  const setupMicrophone = async () => {
    try {
      // CRITICAL: Ensure no existing AudioContext before creating a new one (iOS limit)
      if (audioContextRef.current) {
        console.log('⚠️ AudioContext already exists, cleaning up first...');
        if (audioContextRef.current.state !== 'closed') {
          await audioContextRef.current.close();
        }
        audioContextRef.current = null;
      }
      
      console.log("📱 Requesting microphone access...");
      
      // Mobile-specific microphone constraints
      const audioConstraints = isMobileDevice ? {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        // iOS prefers 48000, we'll let it choose
        sampleRate: { ideal: 24000 }
      } : {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: { ideal: 24000, min: 16000, max: 48000 }
      };
      
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints
      });
      
      console.log("✅ Microphone access granted, audio tracks:", stream.getAudioTracks().length);
      streamRef.current = stream;
      
      const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      audioContextRef.current = new AudioContextClass({ sampleRate: 24000 });
      console.log("🎵 Audio context created with sample rate:", audioContextRef.current.sampleRate);
      
      // iOS requires user gesture to resume AudioContext
      if (audioContextRef.current.state === 'suspended') {
        console.log('🎵 Resuming suspended AudioContext (iOS requirement)...');
        await audioContextRef.current.resume();
      }
      
      sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);
      // Reduced buffer size from 4096 to 1024 for ~40ms latency instead of ~170ms
      processorRef.current = audioContextRef.current.createScriptProcessor(1024, 1, 1);
      
      let audioChunksSent = 0;
      let lastInterruptTime = 0;
      let audioBufferQueue: Float32Array[] = [];
      const MIN_BUFFER_DURATION_MS = 120;
      
      const INTERRUPT_COOLDOWN = isMobileDevice ? 500 : 400;
      
      const MIN_SPEECH_DURATION_MS = 150;
      const SPEECH_HANGOVER_MS = 400;
      let speechStartTime: number | null = null;
      let lastSpeechTime: number | null = null;
      let isSustainedSpeech = false;
      
      let processorCallCount = 0;
      
      processorRef.current.onaudioprocess = (e) => {
        processorCallCount++;
        if (processorCallCount % 100 === 1) {
          console.log(`🔄 Audio processor running (call #${processorCallCount}), muted: ${isMutedRef.current}, speaking: ${isSpeakingRef.current}, sessionReady: ${sessionReadyRef.current}`);
        }
        
        if (isMutedRef.current) {
          return;
        }
        
        if (!sessionReadyRef.current) {
          return;
        }
        
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          const inputData = e.inputBuffer.getChannelData(0);
          
          let sumSquares = 0;
          for (let i = 0; i < inputData.length; i++) {
            sumSquares += inputData[i] * inputData[i];
          }
          const rms = Math.sqrt(sumSquares / inputData.length);
          
          const INTERRUPT_RMS_THRESHOLD = isMobileDevice ? 0.08 : 0.06;
          
          const now = Date.now();
          const aiCurrentlySpeaking = isSpeakingRef.current || activeAudioSourcesRef.current.length > 0;
          
          const timeSinceAIStopped = aiSpeechEndTimeRef.current > 0 ? (now - aiSpeechEndTimeRef.current) : Infinity;
          const inPostSpeechCooldown = timeSinceAIStopped < POST_SPEECH_COOLDOWN_MS;
          
          if (aiCurrentlySpeaking) {
            if (rms > INTERRUPT_RMS_THRESHOLD) {
              if (speechStartTime === null) {
                speechStartTime = now;
              }
              lastSpeechTime = now;
              if (now - speechStartTime >= MIN_SPEECH_DURATION_MS) {
                isSustainedSpeech = true;
              }
            } else {
              if (lastSpeechTime !== null && (now - lastSpeechTime) < SPEECH_HANGOVER_MS) {
              } else {
                speechStartTime = null;
                lastSpeechTime = null;
                isSustainedSpeech = false;
              }
            }
            
            if (isSustainedSpeech && (now - lastInterruptTime) > INTERRUPT_COOLDOWN) {
              console.log(`🚫 CLIENT INTERRUPT: User speaking over AI (RMS: ${rms.toFixed(4)}, threshold: ${INTERRUPT_RMS_THRESHOLD}) - stopping audio`);
              stopAllAudio();
              updateIsSpeaking(false);
              lastInterruptTime = now;
              lastInterruptSentTimeRef.current = now;
              if (wsRef.current?.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ type: 'interrupt' }));
              }
            }
            
            return;
          }
          
          const timeSinceInterruptSent = lastInterruptSentTimeRef.current > 0 ? (now - lastInterruptSentTimeRef.current) : Infinity;
          const inPostInterruptSuppression = timeSinceInterruptSent < POST_INTERRUPT_SUPPRESSION_MS;

          if (inPostInterruptSuppression) {
            return;
          }

          if (inPostSpeechCooldown) {
            if (rms > INTERRUPT_RMS_THRESHOLD) {
              console.log(`🎤 Strong voice during post-speech cooldown (RMS: ${rms.toFixed(4)}), ending cooldown early`);
              aiSpeechEndTimeRef.current = 0;
            } else {
              return;
            }
          }
          
          speechStartTime = null;
          lastSpeechTime = null;
          isSustainedSpeech = false;
          
          audioBufferQueue.push(new Float32Array(inputData));
          
          // Calculate total buffer duration
          const bufferDuration = (audioBufferQueue.length * inputData.length) / (audioContextRef.current?.sampleRate || 24000) * 1000;
          
          // Only send if we have enough buffered audio (prevents empty buffer errors on mobile)
          if (bufferDuration >= MIN_BUFFER_DURATION_MS || !isMobileDevice) {
            // Flatten the buffer queue
            const totalLength = audioBufferQueue.reduce((sum, buf) => sum + buf.length, 0);
            const flatBuffer = new Float32Array(totalLength);
            let offset = 0;
            for (const buf of audioBufferQueue) {
              flatBuffer.set(buf, offset);
              offset += buf.length;
            }
            
            const pcm16 = convertFloat32ToPCM16(flatBuffer);
            const uint8Array = new Uint8Array(pcm16.buffer);
            
            let binaryString = '';
            for (let i = 0; i < uint8Array.length; i++) {
              binaryString += String.fromCharCode(uint8Array[i]);
            }
            
            if (wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({
                type: "input_audio_buffer.append",
                audio: btoa(binaryString)
              }));
              
              audioChunksSent++;
              if (audioChunksSent % 25 === 0) {
                console.log(`🎤 Sent ${audioChunksSent} audio chunks (buffer: ${bufferDuration.toFixed(0)}ms, ${uint8Array.length} bytes, ws: OPEN)`);
              }
              // Log first audio chunk to confirm audio is flowing
              if (audioChunksSent === 1) {
                console.log(`🎤 First audio chunk sent! (${uint8Array.length} bytes)`);
              }
            } else {
              console.error(`❌ Cannot send audio - WebSocket not open (state: ${wsRef.current.readyState})`);
            }
            
            // Clear the buffer queue after sending
            audioBufferQueue = [];
            
            setIsListening(true);
          }
        }
      };
      
      // Create a gain node set to 0 to prevent audio feedback while still processing
      const gainNode = audioContextRef.current.createGain();
      gainNode.gain.value = 0; // Mute the input so we don't hear ourselves
      
      sourceRef.current.connect(processorRef.current);
      processorRef.current.connect(gainNode);
      gainNode.connect(audioContextRef.current.destination);
      
      // Store resources on global singleton for proper cleanup across React mounts
      globalVoiceInstance.stream = stream;
      globalVoiceInstance.audioContext = audioContextRef.current;
      globalVoiceInstance.processor = processorRef.current;
      globalVoiceInstance.source = sourceRef.current;
      globalVoiceInstance.instanceId++;
      console.log('📦 Stored resources on global instance (id:', globalVoiceInstance.instanceId, ')');
      
    } catch (err: any) {
      const errorMessage = isMobileDevice 
        ? `Microphone setup failed. On mobile, ensure you've granted microphone permissions in your browser settings.`
        : `Microphone access denied: ${err.message}`;
      throw new Error(errorMessage);
    }
  };
  
  const convertFloat32ToPCM16 = (float32Array: Float32Array): Int16Array => {
    const int16Array = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return int16Array;
  };
  
  const stopAllAudio = () => {
    // Stop all currently playing audio sources
    activeAudioSourcesRef.current.forEach(source => {
      try {
        source.stop();
      } catch (e) {
        // Source might already be stopped
      }
    });
    activeAudioSourcesRef.current = [];
    
    // Reset the playback queue
    if (audioContextRef.current) {
      nextPlayTimeRef.current = audioContextRef.current.currentTime;
    }
  };
  
  const connectWebSocket = () => {
    // Prevent duplicate connections
    if (isConnectingRef.current || wsRef.current?.readyState === WebSocket.OPEN) {
      console.log('⚠️ Skipping WebSocket connection - already connecting or connected');
      return;
    }
    
    isConnectingRef.current = true;
    
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // Include user's browser timezone in the connection for accurate time references
    const clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const wsUrl = `${wsProtocol}//${window.location.host}/api/voice/realtime?tz=${encodeURIComponent(clientTimezone)}`;
    console.log('🔗 Voice WebSocket URL:', wsUrl, '| Build: 2026-01-05-v4 | TZ:', clientTimezone);
    console.log('🔗 Attempting WebSocket connection at:', new Date().toISOString());
    
    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
      console.log('🔗 WebSocket object created, readyState:', ws.readyState);
    } catch (err) {
      console.error('❌ WebSocket constructor failed:', err);
      isConnectingRef.current = false;
      setError('Failed to create WebSocket connection');
      return;
    }
    
    let connectionSucceeded = false;
    
    // Connection timeout - if no open event within 10 seconds, something is wrong
    const connectionTimeout = setTimeout(() => {
      if (!connectionSucceeded) {
        console.error('❌ WebSocket connection timeout after 10s, readyState:', ws.readyState);
        ws.close();
        isConnectingRef.current = false;
        setError('Connection timeout - please try again');
      }
    }, 10000);
    
    ws.onopen = () => {
      clearTimeout(connectionTimeout);
      console.log("✅ Voice WebSocket connected | Host:", window.location.host, "| Time:", new Date().toISOString());
      connectionSucceeded = true;
      isConnectingRef.current = false;
      setVoiceConnected(true);
      setError(null);
      // Audio will be enabled when server sends session_ready event
    };
    
    // Track message types for production debugging
    const messageTypeCount: Record<string, number> = {};
    
    ws.onmessage = async (event) => {
      try {
        const msgLength = event.data?.length || 0;
        console.log(`📨 WS MSG [${msgLength} chars]:`, event.data.substring(0, 80));
        const data = JSON.parse(event.data);
        
        // Count message types to help debug production
        messageTypeCount[data.type] = (messageTypeCount[data.type] || 0) + 1;
        console.log('📦 Type:', data.type, data.type === 'audio' ? `(audio: ${data.audio?.length} chars, total audio msgs: ${messageTypeCount['audio']})` : `(count: ${messageTypeCount[data.type]})`);
        
        // Handle heartbeat ping from server - respond with pong
        if (data.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', timestamp: data.timestamp }));
            const sessionDuration = Math.floor((Date.now() - sessionStartTimeRef.current) / 1000);
            console.log(`💓 Heartbeat pong sent (session: ${sessionDuration}s)`);
          }
          return;
        }
        
        if (data.type === 'session_ready') {
          // Server confirms OpenAI session is fully configured (initial or after transparent reconnect)
          // Add small delay to ensure full bidirectional audio pipeline is established
          console.log('✅ Session ready - enabling audio input in 200ms...');
          // Reset reconnection attempts on successful session
          reconnectAttemptRef.current = 0;
          // Clear the "Reconnecting..." status if we were mid-reconnect
          setError(null);
          // Clear any pending reconnection timeout since session is now healthy
          if (reconnectTimeoutRef.current) {
            console.log('🔄 Clearing reconnection timeout - session healthy');
            clearTimeout(reconnectTimeoutRef.current);
            reconnectTimeoutRef.current = null;
          }
          setTimeout(() => {
            sessionReadyRef.current = true;
            console.log('🎤 Audio input now enabled');
          }, 200);
        } else if (data.type === 'speech_started') {
          // Server detected user speech via VAD - immediately stop AI audio
          console.log('🎤 Server VAD: user speech detected - stopping audio playback');
          stopAllAudio();
          updateIsSpeaking(false);
          setIsListening(true);
        } else if (data.type === 'interrupted' || data.type === 'response_cancelled') {
          // AI response was cancelled - ensure audio is stopped
          console.log('🚫 Response interrupted/cancelled - confirming audio stopped');
          stopAllAudio();
          updateIsSpeaking(false);
          setIsListening(true);
        } else if (data.type === 'audio') {
          console.log('🔊 AUDIO RECEIVED from AI, length:', data.audio?.length || 0, 'AudioContext state:', audioContextRef.current?.state);
          await playAudioChunk(data.audio);
          updateIsSpeaking(true);
        } else if (data.type === 'transcript_user') {
          addVoiceTranscript({
            type: "user",
            text: data.text,
            timestamp: new Date().toISOString()
          });
          setIsListening(false);
        } else if (data.type === 'transcript_assistant') {
          addVoiceTranscript({
            type: "assistant",
            text: data.text,
            timestamp: new Date().toISOString()
          });
        } else if (data.type === 'speech_stopped') {
          updateIsSpeaking(false);
        } else if (data.type === 'reconnecting') {
          // Server is transparently reconnecting to OpenAI — keep client alive
          console.log('🔄 Server reconnecting to AI backend — session continues...');
          // Pause audio input briefly until session_ready re-enables it
          sessionReadyRef.current = false;
          stopAllAudio();
          updateIsSpeaking(false);
          // Don't show an error — just a brief status
          setError('Reconnecting...');
        } else if (data.type === 'diagnostic') {
          // Diagnostic messages from server for debugging production issues
          console.log('🔬 DIAGNOSTIC:', data.message, data);
        } else if (data.type === 'tool_executed') {
          // Handle navigation actions from AI tools
          console.log('🔧 Tool executed:', data.toolName);
          console.log('🔧 Result object:', data.result);
          
          // Check if this is a navigation action (from navigate_to_page or search_and_navigate tools)
          if (data.result && data.result.action === 'navigate' && data.result.route) {
            const targetRoute = data.result.route;
            console.log('🧭 Navigation triggered for route:', targetRoute);
            
            // Small delay to let AI finish speaking about the navigation
            setTimeout(() => {
              console.log('🧭 Executing navigation to:', targetRoute);
              setLocation(targetRoute);
              console.log('✅ Navigation command sent');
            }, 500);
          }

          // Invalidate caches for goal update tool
          if (data.toolName === 'update_goal_latest_update' && data.result) {
            const goalId = data.result.goalId;
            if (goalId) {
              queryClient.invalidateQueries({ queryKey: ["/api/goals", goalId, "updates"], type: "all" });
              queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/updates`], type: "all" });
              queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/updates/latest`], type: "all" });
            }
            queryClient.invalidateQueries({ queryKey: ["/api/goals"], type: "all" });
          }
        }
      } catch (err) {
        console.error("Error handling WebSocket message:", err);
      }
    };
    
    ws.onerror = (error) => {
      clearTimeout(connectionTimeout);
      console.error("❌ WebSocket error:", error, "| readyState:", ws.readyState, "| connectionSucceeded:", connectionSucceeded);
      isConnectingRef.current = false;
      // Don't set error here if connection never succeeded - let onclose handle it
      if (connectionSucceeded) {
        setError("Connection interrupted. Please try again.");
      }
    };
    
    ws.onclose = (event) => {
      clearTimeout(connectionTimeout);
      const sessionDuration = Math.floor((Date.now() - sessionStartTimeRef.current) / 1000);
      console.log(`❌ Voice WebSocket disconnected (code: ${event.code}, reason: ${event.reason || 'none'}, duration: ${sessionDuration}s, wasConnected: ${connectionSucceeded})`);
      isConnectingRef.current = false;
      sessionReadyRef.current = false; // Reset session ready flag
      setVoiceConnected(false);
      setIsListening(false);
      updateIsSpeaking(false);
      
      // If connection never succeeded, it's likely an auth issue
      if (!connectionSucceeded) {
        // Check if it's an authentication error (401)
        if (event.code === 1006 || event.code === 1002) {
          const errorMsg = isMobileDevice 
            ? "Session expired. Please refresh the app and try again."
            : "Session expired. Please refresh the page and try again.";
          setError(errorMsg);
        } else {
          const errorMsg = isMobileDevice
            ? "Could not connect. Check your internet connection and try again."
            : "Could not connect. Please refresh the page and try again.";
          setError(errorMsg);
        }
        return;
      }
      
      // Connection was established but dropped unexpectedly - attempt auto-reconnect
      // Code 1000 = normal closure (user clicked stop), don't reconnect
      // Code 1001 = going away (page navigation), don't reconnect
      const isNormalClosure = event.code === 1000 || event.code === 1001;
      
      if (!isNormalClosure && reconnectAttemptRef.current < maxReconnectAttempts) {
        reconnectAttemptRef.current++;
        const delay = Math.min(1000 * reconnectAttemptRef.current, 3000); // 1s, 2s, 3s backoff
        console.log(`🔄 Connection dropped unexpectedly. Auto-reconnecting in ${delay}ms (attempt ${reconnectAttemptRef.current}/${maxReconnectAttempts})...`);
        
        setError(`Reconnecting... (${reconnectAttemptRef.current}/${maxReconnectAttempts})`);
        
        // Clear any existing reconnect timeout
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        
        reconnectTimeoutRef.current = setTimeout(() => {
          // Reset connection flag and reconnect
          wsRef.current = null;
          sessionStartTimeRef.current = Date.now(); // Reset session start time
          connectWebSocket();
        }, delay);
      } else if (!isNormalClosure) {
        // Max reconnect attempts reached
        console.log(`❌ Max reconnection attempts (${maxReconnectAttempts}) reached`);
        const errorMsg = isMobileDevice
          ? "Connection lost. Tap Stop and try again."
          : "Connection lost after multiple attempts. Please try again.";
        setError(errorMsg);
      }
    };
    
    wsRef.current = ws;
    globalVoiceInstance.ws = ws;
  };
  
  const playAudioChunk = async (base64Audio: string) => {
    if (!audioContextRef.current) {
      console.log('⚠️ No AudioContext available for playback');
      return;
    }
    
    // Note: We continue playing AI audio even when mic is muted
    // This allows users in noisy environments to mute their mic while still hearing the AI
    
    try {
      // CRITICAL: Resume AudioContext if suspended (can happen on production/mobile)
      if (audioContextRef.current.state === 'suspended') {
        console.log('🎵 AudioContext suspended during playback, resuming...');
        await audioContextRef.current.resume();
        console.log('🎵 AudioContext resumed, state:', audioContextRef.current.state);
      }
      
      const binaryString = atob(base64Audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      
      const int16Array = new Int16Array(bytes.buffer);
      const float32Array = new Float32Array(int16Array.length);
      for (let i = 0; i < int16Array.length; i++) {
        float32Array[i] = int16Array[i] / (int16Array[i] < 0 ? 0x8000 : 0x7FFF);
      }
      
      const audioBuffer = audioContextRef.current.createBuffer(1, float32Array.length, 24000);
      audioBuffer.getChannelData(0).set(float32Array);
      
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);
      
      // Track this audio source so we can stop it if interrupted
      activeAudioSourcesRef.current.push(source);
      
      // Add small buffer for first chunk to prevent choppy start
      const minStartTime = audioContextRef.current.currentTime + 0.05; // 50ms buffer
      const playTime = Math.max(nextPlayTimeRef.current, minStartTime);
      source.start(playTime);
      nextPlayTimeRef.current = playTime + audioBuffer.duration;
      
      source.onended = () => {
        // Remove from active sources list
        activeAudioSourcesRef.current = activeAudioSourcesRef.current.filter(s => s !== source);
        
        // Guard against cleanup happening during callback
        if (audioContextRef.current && nextPlayTimeRef.current <= audioContextRef.current.currentTime) {
          updateIsSpeaking(false);
        }
      };
    } catch (err) {
      console.error("Error playing audio:", err);
    }
  };
  
  const cleanupSync = () => {
    console.log('🧹 Starting IMMEDIATE voice assistant cleanup...');
    
    // Clear any pending reconnect timeout
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    
    // Reset reconnect attempts
    reconnectAttemptRef.current = 0;
    
    // Stop all active audio sources IMMEDIATELY
    stopAllAudio();
    
    // Disconnect audio processor IMMEDIATELY to stop microphone input
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null; // Remove handler immediately
      processorRef.current = null;
    }
    
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    
    // Stop microphone stream IMMEDIATELY
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
        console.log('🎤 Microphone track stopped');
      });
      streamRef.current = null;
    }
    
    // Close AudioContext (async but initiate immediately)
    if (audioContextRef.current) {
      try {
        if (audioContextRef.current.state !== 'closed') {
          console.log('🎵 Closing AudioContext, current state:', audioContextRef.current.state);
          audioContextRef.current.close().catch(err => {
            console.error('Error closing AudioContext:', err);
          });
        }
      } catch (err) {
        console.error('Error closing AudioContext:', err);
      }
      audioContextRef.current = null;
    }
    
    // Close WebSocket IMMEDIATELY with normal close code to prevent auto-reconnect
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
        // Use code 1000 (normal closure) to signal intentional close and prevent reconnection attempts
        wsRef.current.close(1000, 'cleanup');
        console.log('🔌 WebSocket closed (normal cleanup)');
      }
      wsRef.current = null;
    }
    
    // Reset connection flag
    isConnectingRef.current = false;
    
    // Update UI state
    setVoiceConnected(false);
    setIsListening(false);
    updateIsSpeaking(false);
    console.log('✅ Voice assistant IMMEDIATE cleanup complete');
  };
  
  // No UI - voice controls are now in the header
  // This component just handles the audio processing logic
  return null;
}
