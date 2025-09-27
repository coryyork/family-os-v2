// Browser-based voice service using Web Speech API
// This provides immediate working voice functionality

import { SafariCacheWorkaround } from './safari-cache-workaround';

export type VoiceStatus = "disconnected" | "connecting" | "connected" | "listening" | "speaking" | "error";

export interface BrowserVoiceConfig {
  onStatusChange?: (status: VoiceStatus) => void;
  onMessage?: (message: string) => void;
  onError?: (error: Error) => void;
}

export class BrowserVoiceService {
  private recognition: any = null;
  private synthesis: SpeechSynthesis;
  private status: VoiceStatus = "disconnected";
  private config: BrowserVoiceConfig | null = null;
  private isListening = false;
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    this.synthesis = window.speechSynthesis;
  }

  async connect(config: BrowserVoiceConfig): Promise<void> {
    this.config = config;
    
    // Check if browser supports Web Speech API
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      throw new Error("Speech recognition not supported in this browser");
    }

    if (!this.synthesis) {
      throw new Error("Speech synthesis not supported in this browser");
    }

    this.setStatus("connecting");

    try {
      // Initialize speech recognition
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      this.recognition = new SpeechRecognition();
      
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = 'en-US';

      this.recognition.onstart = () => {
        console.log("🎤 Speech recognition started");
        this.setStatus("listening");
      };

      this.recognition.onresult = (event: any) => {
        let finalTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          }
        }

        if (finalTranscript.trim()) {
          console.log("🎯 Speech recognized:", finalTranscript);
          this.processSpeechInput(finalTranscript.trim());
        }
      };

      this.recognition.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        if (event.error === 'no-speech') {
          // Continue listening
          this.restartListening();
        } else {
          this.config?.onError?.(new Error(`Speech recognition error: ${event.error}`));
        }
      };

      this.recognition.onend = () => {
        console.log("🔇 Speech recognition ended");
        if (this.isListening && this.status === "listening") {
          // Automatically restart if we should still be listening
          this.restartListening();
        }
      };

      this.setStatus("connected");
      console.log("✅ Browser voice service ready");
      
    } catch (error) {
      console.error("Failed to initialize voice service:", error);
      this.setStatus("error");
      throw error;
    }
  }

  startListening(): void {
    if (!this.recognition || this.status === "listening") return;
    
    console.log("▶️ Starting speech recognition...");
    this.isListening = true;
    
    try {
      this.recognition.start();
    } catch (error) {
      console.error("Failed to start speech recognition:", error);
      this.restartListening();
    }
  }

  stopListening(): void {
    console.log("⏹️ Stopping speech recognition...");
    this.isListening = false;
    
    if (this.recognition) {
      this.recognition.stop();
    }
    
    if (this.status === "listening") {
      this.setStatus("connected");
    }
  }

  private restartListening(): void {
    if (!this.isListening) return;
    
    setTimeout(() => {
      if (this.isListening && this.recognition) {
        try {
          this.recognition.start();
        } catch (error) {
          console.error("Failed to restart speech recognition:", error);
          setTimeout(() => this.restartListening(), 1000);
        }
      }
    }, 100);
  }

  private async processSpeechInput(text: string): Promise<void> {
    try {
      console.log("📤 Sending message to AI:", text);
      
      // Send to existing chat API (handles SSE streaming)
      // SAFARI iOS LIVE SITE FIX: Aggressive cache prevention for Safari Mobile
      const safariParams = SafariCacheWorkaround.getCacheBustingParams();
      const queryParams = new URLSearchParams({
        nocache: Date.now().toString(),
        ...safariParams
      });
      
      const fetchOptions = SafariCacheWorkaround.getSafariFetchOptions({
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        },
        body: JSON.stringify({ message: text }),
        cache: 'no-store'
      });
      
      const response = await fetch(`/api/ai/chat?${queryParams}`, fetchOptions);

      if (!response.ok) {
        throw new Error(`Chat API error: ${response.status}`);
      }

      // Handle streaming response (SSE)
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let aiMessage = "";
      
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          
          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");
          
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data) {
                try {
                  const parsed = JSON.parse(data);
                  if (parsed.type === "message") {
                    aiMessage += parsed.content;
                  } else if (parsed.type === "done") {
                    // Stream finished
                    break;
                  }
                } catch (e) {
                  // Skip invalid JSON lines
                  continue;
                }
              }
            }
          }
        }
      }

      if (aiMessage.trim()) {
        console.log("📥 AI response:", aiMessage);
        this.config?.onMessage?.(aiMessage);
        
        // Speak the response
        this.speak(aiMessage);
      } else {
        throw new Error("No response received from AI");
      }
      
    } catch (error) {
      console.error("Error processing speech input:", error);
      this.config?.onError?.(error as Error);
    }
  }

  speak(text: string): void {
    if (!this.synthesis) return;

    // Stop any current speech
    if (this.currentUtterance) {
      this.synthesis.cancel();
    }

    console.log("🔊 Speaking:", text);
    this.setStatus("speaking");

    this.currentUtterance = new SpeechSynthesisUtterance(text);
    this.currentUtterance.rate = 1.0;
    this.currentUtterance.pitch = 1.0;
    this.currentUtterance.volume = 1.0;

    // Find a good voice (prefer female voices like Alloy)
    const voices = this.synthesis.getVoices();
    const preferredVoice = voices.find(voice => 
      voice.lang.startsWith('en') && voice.name.toLowerCase().includes('female')
    ) || voices.find(voice => voice.lang.startsWith('en')) || voices[0];

    if (preferredVoice) {
      this.currentUtterance.voice = preferredVoice;
    }

    this.currentUtterance.onend = () => {
      console.log("🔇 Speech ended");
      this.setStatus(this.isListening ? "listening" : "connected");
    };

    this.currentUtterance.onerror = (event) => {
      console.error("Speech synthesis error:", event);
      this.setStatus(this.isListening ? "listening" : "connected");
    };

    this.synthesis.speak(this.currentUtterance);
  }

  disconnect(): void {
    console.log("🧹 Disconnecting browser voice service...");
    
    this.isListening = false;
    
    if (this.recognition) {
      this.recognition.stop();
      this.recognition = null;
    }

    if (this.synthesis && this.currentUtterance) {
      this.synthesis.cancel();
      this.currentUtterance = null;
    }

    this.setStatus("disconnected");
  }

  private setStatus(status: VoiceStatus): void {
    if (this.status === status) return;
    
    this.status = status;
    console.log("📊 Voice status changed to:", status);
    this.config?.onStatusChange?.(status);
  }

  getStatus(): VoiceStatus {
    return this.status;
  }
}