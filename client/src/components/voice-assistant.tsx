import { useEffect, useRef, useState } from "react";
import { useAI } from "@/contexts/ai-context";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

export function VoiceAssistant() {
  const {
    isVoiceEnabled,
    setVoiceEnabled,
    isVoiceConnected,
    setVoiceConnected,
    addVoiceTranscript,
    voiceTranscripts,
    settings,
  } = useAI();
  
  const { user } = useAuth();
  
  const [isMuted, setIsMuted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeAudioSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const usingWorkletRef = useRef<boolean>(false);
  
  useEffect(() => {
    let isActive = true;
    
    const initialize = async () => {
      if (!isVoiceEnabled || !user) {
        await cleanup();
        return;
      }
      
      // Wait a brief moment after cleanup to ensure resources are fully released (iOS needs this)
      await new Promise(resolve => setTimeout(resolve, 100));
      
      if (isActive) {
        await initializeVoiceChat();
      }
    };
    
    initialize();
    
    return () => {
      isActive = false;
      cleanup();
    };
  }, [isVoiceEnabled, user]);
  
  const initializeVoiceChat = async () => {
    try {
      setError(null);
      await setupMicrophone();
      connectWebSocket();
    } catch (err: any) {
      console.error("Voice initialization error:", err);
      setError(err.message || "Failed to initialize voice assistant");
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
        // iOS needs a moment to fully release the context
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      
      // CRITICAL FOR iOS: Create AudioContext BEFORE getUserMedia
      // iOS Safari requires AudioContext to be created synchronously on user gesture
      // Creating it after async getUserMedia breaks the gesture chain
      const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      audioContextRef.current = new AudioContextClass({ 
        sampleRate: 24000,
        latencyHint: 'interactive'
      });
      console.log("🎵 Audio context created with sample rate:", audioContextRef.current.sampleRate);
      
      // Resume context if suspended (iOS Safari often starts suspended)
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
        console.log("🎵 AudioContext resumed from suspended state");
      }
      
      console.log("📱 Requesting microphone access...");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: { ideal: 24000, min: 16000, max: 48000 },
          channelCount: 1
        }
      });
      
      console.log("✅ Microphone access granted, audio tracks:", stream.getAudioTracks().length);
      streamRef.current = stream;
      
      sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);
      
      let audioChunksSent = 0;
      let lastInterruptTime = 0;
      const INTERRUPT_COOLDOWN = 200; // ms
      const RMS_THRESHOLD = 0.03;
      
      // Try to use AudioWorklet (modern, better for iOS) with fallback to ScriptProcessorNode
      const useAudioWorklet = typeof AudioWorkletNode !== 'undefined' && audioContextRef.current.audioWorklet;
      
      if (useAudioWorklet) {
        try {
          await audioContextRef.current.audioWorklet.addModule('/voice-processor-worklet.js');
          workletNodeRef.current = new AudioWorkletNode(audioContextRef.current, 'voice-processor-worklet');
          usingWorkletRef.current = true;
          console.log('🎵 Using AudioWorklet for audio processing (modern)');
          
          workletNodeRef.current.port.onmessage = (event) => {
            if (wsRef.current?.readyState === WebSocket.OPEN && !isMuted) {
              const { data: pcm16, rms, chunkNumber } = event.data;
              
              // Voice activity detection for interruption
              const now = Date.now();
              if (rms > RMS_THRESHOLD && 
                  (isSpeaking || activeAudioSourcesRef.current.length > 0) &&
                  (now - lastInterruptTime) > INTERRUPT_COOLDOWN) {
                console.log(`🚫 CLIENT INTERRUPT: User speaking (RMS: ${rms.toFixed(4)}) - stopping audio locally`);
                stopAllAudio();
                setIsSpeaking(false);
                lastInterruptTime = now;
              }
              
              // Send audio to server
              const uint8Array = new Uint8Array(pcm16.buffer);
              let binaryString = '';
              for (let i = 0; i < uint8Array.length; i++) {
                binaryString += String.fromCharCode(uint8Array[i]);
              }
              
              wsRef.current.send(JSON.stringify({
                type: "input_audio_buffer.append",
                audio: btoa(binaryString)
              }));
              
              if (chunkNumber % 50 === 0) {
                console.log(`🎤 Sent ${chunkNumber} audio chunks (AudioWorklet)`);
              }
              
              setIsListening(true);
            }
          };
          
          // Connect: source -> worklet -> destination (muted)
          const gainNode = audioContextRef.current.createGain();
          gainNode.gain.value = 0;
          sourceRef.current.connect(workletNodeRef.current);
          workletNodeRef.current.connect(gainNode);
          gainNode.connect(audioContextRef.current.destination);
          
        } catch (err) {
          console.log('⚠️ AudioWorklet failed, falling back to ScriptProcessorNode:', err);
          usingWorkletRef.current = false;
          setupScriptProcessor();
        }
      } else {
        console.log('🎵 Using ScriptProcessorNode for audio processing (fallback)');
        setupScriptProcessor();
      }
      
      function setupScriptProcessor() {
        processorRef.current = audioContextRef.current!.createScriptProcessor(1024, 1, 1);
        
        processorRef.current.onaudioprocess = (e) => {
          if (wsRef.current?.readyState === WebSocket.OPEN && !isMuted) {
            const inputData = e.inputBuffer.getChannelData(0);
            
            // Voice activity detection
            let sumSquares = 0;
            for (let i = 0; i < inputData.length; i++) {
              sumSquares += inputData[i] * inputData[i];
            }
            const rms = Math.sqrt(sumSquares / inputData.length);
            
            const now = Date.now();
            if (rms > RMS_THRESHOLD && 
                (isSpeaking || activeAudioSourcesRef.current.length > 0) &&
                (now - lastInterruptTime) > INTERRUPT_COOLDOWN) {
              console.log(`🚫 CLIENT INTERRUPT: User speaking (RMS: ${rms.toFixed(4)}) - stopping audio locally`);
              stopAllAudio();
              setIsSpeaking(false);
              lastInterruptTime = now;
            }
            
            const pcm16 = convertFloat32ToPCM16(inputData);
            const uint8Array = new Uint8Array(pcm16.buffer);
            
            let binaryString = '';
            for (let i = 0; i < uint8Array.length; i++) {
              binaryString += String.fromCharCode(uint8Array[i]);
            }
            
            wsRef.current.send(JSON.stringify({
              type: "input_audio_buffer.append",
              audio: btoa(binaryString)
            }));
            
            audioChunksSent++;
            if (audioChunksSent % 50 === 0) {
              console.log(`🎤 Sent ${audioChunksSent} audio chunks (ScriptProcessor)`);
            }
            
            setIsListening(true);
          }
        };
        
        const gainNode = audioContextRef.current!.createGain();
        gainNode.gain.value = 0;
        sourceRef.current!.connect(processorRef.current);
        processorRef.current.connect(gainNode);
        gainNode.connect(audioContextRef.current!.destination);
      }
      
    } catch (err: any) {
      throw new Error(`Microphone access denied: ${err.message}`);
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
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${wsProtocol}//${window.location.host}/api/voice/realtime`);
    
    let connectionSucceeded = false;
    
    ws.onopen = () => {
      console.log("Voice WebSocket connected");
      connectionSucceeded = true;
      setVoiceConnected(true);
      setError(null);
      // Server handles all session configuration
    };
    
    ws.onmessage = async (event) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === 'interrupted' || data.type === 'response_cancelled') {
          // User interrupted - stop all audio immediately
          console.log('🚫 Interruption detected - stopping audio playback');
          stopAllAudio();
          setIsSpeaking(false);
          setIsListening(true);
        } else if (data.type === 'audio') {
          await playAudioChunk(data.audio);
          setIsSpeaking(true);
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
          setIsSpeaking(false);
        }
      } catch (err) {
        console.error("Error handling WebSocket message:", err);
      }
    };
    
    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
      // Don't set error here if connection never succeeded - let onclose handle it
      if (connectionSucceeded) {
        setError("Connection interrupted. Please try again.");
      }
    };
    
    ws.onclose = (event) => {
      console.log("Voice WebSocket disconnected", event.code, event.reason);
      setVoiceConnected(false);
      setIsListening(false);
      setIsSpeaking(false);
      
      // If connection never succeeded, it's likely an auth issue
      if (!connectionSucceeded) {
        // Check if it's an authentication error (401)
        if (event.code === 1006 || event.code === 1002) {
          setError("Session expired. Please refresh the page and try again.");
        } else {
          setError("Could not connect. Please refresh the page and try again.");
        }
      }
    };
    
    wsRef.current = ws;
  };
  
  const playAudioChunk = async (base64Audio: string) => {
    if (!audioContextRef.current) return;
    
    try {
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
      
      const playTime = Math.max(nextPlayTimeRef.current, audioContextRef.current.currentTime);
      source.start(playTime);
      nextPlayTimeRef.current = playTime + audioBuffer.duration;
      
      source.onended = () => {
        // Remove from active sources list
        activeAudioSourcesRef.current = activeAudioSourcesRef.current.filter(s => s !== source);
        
        if (nextPlayTimeRef.current <= audioContextRef.current!.currentTime) {
          setIsSpeaking(false);
        }
      };
    } catch (err) {
      console.error("Error playing audio:", err);
    }
  };
  
  const cleanup = async () => {
    console.log('🧹 Starting voice assistant cleanup...');
    
    // Stop all active audio sources first
    stopAllAudio();
    
    // Disconnect audio nodes in reverse order of creation
    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
        console.log('🎵 AudioWorklet node disconnected');
      } catch (e) {
        console.log('Worklet already disconnected');
      }
      workletNodeRef.current = null;
    }
    
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null; // Remove handler first
        processorRef.current.disconnect();
        console.log('🎵 ScriptProcessor node disconnected');
      } catch (e) {
        console.log('Processor already disconnected');
      }
      processorRef.current = null;
    }
    
    usingWorkletRef.current = false;
    
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch (e) {
        console.log('Source already disconnected');
      }
      sourceRef.current = null;
    }
    
    // Stop all media tracks before closing context
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
        console.log('🎤 Stopped track:', track.kind);
      });
      streamRef.current = null;
    }
    
    // CRITICAL: Properly close AudioContext for iOS (4 context limit)
    if (audioContextRef.current) {
      try {
        const currentState = audioContextRef.current.state;
        console.log('🎵 Closing AudioContext, current state:', currentState);
        
        if (currentState !== 'closed') {
          // Suspend first to stop any processing
          if (currentState === 'running') {
            await audioContextRef.current.suspend();
          }
          // Then close
          await audioContextRef.current.close();
          console.log('✅ AudioContext closed successfully');
        }
      } catch (err) {
        console.error('Error closing AudioContext:', err);
      }
      audioContextRef.current = null;
    }
    
    // Ensure WebSocket is fully closed
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }
    
    setVoiceConnected(false);
    setIsListening(false);
    setIsSpeaking(false);
    console.log('✅ Voice assistant cleanup complete');
  };
  
  const toggleMute = () => {
    setIsMuted(!isMuted);
  };
  
  if (!isVoiceEnabled) return null;
  
  return (
    <div className="fixed bottom-6 right-6 z-50" data-testid="voice-assistant-widget">
      <Card className="p-4 shadow-lg bg-card/95 backdrop-blur-sm border-2 border-primary/20">
        <div className="flex items-center gap-4">
          <div className="relative">
            <div className={cn(
              "w-16 h-16 rounded-full flex items-center justify-center transition-all",
              isVoiceConnected ? "bg-primary" : "bg-muted",
              isSpeaking && "animate-pulse"
            )}>
              {isMuted ? (
                <MicOff className="w-8 h-8 text-primary-foreground" />
              ) : (
                <Mic className={cn(
                  "w-8 h-8",
                  isVoiceConnected ? "text-primary-foreground" : "text-muted-foreground"
                )} />
              )}
            </div>
            {isListening && (
              <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full animate-pulse" />
            )}
            {isSpeaking && (
              <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-blue-500 rounded-full animate-pulse" />
            )}
          </div>
          
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">
                {isVoiceConnected ? "Connected" : "Connecting..."}
              </span>
              <div className={cn(
                "w-2 h-2 rounded-full",
                isVoiceConnected ? "bg-green-500" : "bg-yellow-500 animate-pulse"
              )} />
            </div>
            
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={toggleMute}
                data-testid="button-toggle-mute"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setVoiceEnabled(false)}
                data-testid="button-stop-voice"
              >
                Stop
              </Button>
            </div>
          </div>
        </div>
        
        {error && (
          <div className="mt-3 text-sm text-destructive">
            {error}
          </div>
        )}
      </Card>
    </div>
  );
}
