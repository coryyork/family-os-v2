import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { AISettings, AIConversation } from "@shared/schema";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: string;
}

interface AIContextType {
  // Chat state
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  isMinimized: boolean;
  setIsMinimized: (minimized: boolean) => void;
  
  // Settings
  settings: AISettings | null;
  updateSettings: (settings: Partial<AISettings>) => Promise<void>;
  
  // Conversation
  activeConversation: AIConversation | null;
  messages: Message[];
  sendMessage: (message: string) => void;
  clearConversation: () => void;
  
  // Voice
  isVoiceMode: boolean;
  setIsVoiceMode: (voice: boolean) => void;
  isListening: boolean;
  startListening: () => void;
  stopListening: () => void;
  voiceError: string | null;
  
  // Loading states
  isLoading: boolean;
  isSending: boolean;
}

const AIContext = createContext<AIContextType | undefined>(undefined);

export function AIProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  
  // UI State
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceService, setVoiceService] = useState<any>(null);
  
  // Chat state
  const [messages, setMessages] = useState<Message[]>([]);
  
  // Fetch AI settings
  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ["/api/ai/settings"],
    enabled: true,
  });
  
  // Fetch active conversation
  const { data: activeConversation, isLoading: conversationLoading, refetch: refetchConversation } = useQuery({
    queryKey: ["/api/ai/conversation/active"],
    enabled: isOpen,
  });
  
  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: async (updates: Partial<AISettings>) => {
      const res = await apiRequest("PUT", "/api/ai/settings", updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai/settings"] });
      toast({
        title: "Settings updated",
        description: "Your AI settings have been saved.",
      });
    },
  });
  
  // Load messages from active conversation
  useEffect(() => {
    const conversation = activeConversation as AIConversation | null;
    if (conversation?.messages) {
      setMessages(conversation.messages as Message[]);
    }
  }, [activeConversation]);

  // Auto-cleanup voice service when voice mode is turned off
  useEffect(() => {
    if (!isVoiceMode && voiceService) {
      console.log("🔄 Voice mode turned off, auto-cleaning up voice service...");
      stopListening();
    }
  }, [isVoiceMode, voiceService]);
  
  // Send message function
  const sendMessage = async (message: string) => {
    if (!message.trim() || isSending) return;
    
    setIsSending(true);
    
    // Add user message immediately
    const userMessage: Message = {
      role: "user",
      content: message,
      timestamp: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMessage]);
    
    try {
      // Create an EventSource for SSE
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          message,
          conversationId: (activeConversation as AIConversation | null)?.id,
        }),
      });
      
      if (!response.ok) {
        throw new Error("Failed to send message");
      }
      
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let assistantMessage = "";
      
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
                    assistantMessage += parsed.content;
                    setMessages(prev => {
                      const newMessages = [...prev];
                      const lastMessage = newMessages[newMessages.length - 1];
                      if (lastMessage?.role === "assistant") {
                        lastMessage.content = assistantMessage;
                      } else {
                        newMessages.push({
                          role: "assistant",
                          content: assistantMessage,
                          timestamp: new Date().toISOString(),
                        });
                      }
                      return newMessages;
                    });
                  } else if (parsed.type === "tool_success") {
                    // Handle successful tool execution for cache invalidation
                    if (parsed.toolName === "create_todo") {
                      // Invalidate specific todo-related queries to refresh the UI
                      queryClient.invalidateQueries({ queryKey: ["/api/users"], type: "all" });
                      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"], type: "all" });
                      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"], type: "all" });
                      
                      toast({
                        title: "Todo created!",
                        description: `Successfully created: ${parsed.result?.title || "New todo"}`,
                      });
                    } else if (parsed.toolName === "update_todo") {
                      // Invalidate specific todo-related queries to refresh the UI
                      queryClient.invalidateQueries({ queryKey: ["/api/users"], type: "all" });
                      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"], type: "all" });
                      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"], type: "all" });
                      
                      toast({
                        title: "Todo updated!",
                        description: `Successfully updated: ${parsed.result?.title || "Todo"}`,
                      });
                    }
                  } else if (parsed.type === "done") {
                    // Stream finished, refetch conversation to ensure data consistency
                    refetchConversation();
                  }
                } catch (e) {
                  console.error("Error parsing SSE data:", e);
                }
              }
            }
          }
        }
      }
      
      // Refetch conversation to get updated messages
      refetchConversation();
    } catch (error) {
      console.error("Error sending message:", error);
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  };
  
  // Clear conversation
  const clearConversation = async () => {
    setMessages([]);
    const conversation = activeConversation as AIConversation | null;
    if (conversation) {
      await apiRequest("PATCH", `/api/ai/conversations/${conversation.id}`, { messages: [] });
      refetchConversation();
    }
  };
  
  // Voice functions using OpenAI Realtime API with WebRTC
  const startListening = async () => {
    console.log("🎯 START LISTENING CALLED!");
    const aiSettings = settings as AISettings | null;
    console.log("📋 AI Settings:", aiSettings);
    
    if (!aiSettings?.enableVoice) {
      console.log("❌ Voice disabled in settings");
      toast({
        title: "Voice disabled", 
        description: "Enable voice in AI settings to use this feature.",
        variant: "destructive",
      });
      return;
    }
    
    try {
      console.log("🔐 Getting ephemeral session token...");
      // Get ephemeral session token from server
      const sessionResponse = await fetch('/api/ai/realtime-session', {
        method: 'POST',
        credentials: 'include'
      });
      
      if (!sessionResponse.ok) {
        console.log("❌ Session request failed:", sessionResponse.status);
        const errorData = await sessionResponse.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to create realtime session');
      }
      
      const { session_token } = await sessionResponse.json();
      console.log("✅ Got ephemeral session token");
      
      console.log("📦 Importing WebRTCVoiceService...");
      // Import and initialize WebRTCVoiceService
      const { WebRTCVoiceService } = await import('@/lib/webrtc-voice');
      const service = new WebRTCVoiceService();
      setVoiceService(service);
      
      console.log("🔌 Connecting to OpenAI Realtime API via WebRTC...");
      // Connect to OpenAI Realtime API using WebRTC
      await service.connect({
        sessionToken: session_token,
        onMessage: (message: string) => {
          // Handle voice transcription/response
          console.log('Voice message:', message);
          
          // Add AI response to messages
          setMessages(prev => [...prev, {
            role: "assistant",
            content: message,
            timestamp: new Date().toISOString(),
          }]);
        },
        onError: (error: Error) => {
          console.error('Voice error:', error);
          setIsListening(false);
          setIsVoiceMode(false);
          
          // Show specific error messages
          let errorMessage = "Voice Connection Error";
          let description = error.message;
          
          if (error.message.includes('Microphone access')) {
            errorMessage = "Microphone Access Required";
            description = "Please allow microphone access to use voice chat.";
          } else if (error.message.includes('ephemeral')) {
            errorMessage = "OpenAI API Error";
            description = "Your OpenAI account may not have access to Realtime API features.";
          }
          
          toast({
            title: errorMessage,
            description: description,
            variant: "destructive",
          });
          
          setVoiceError(description);
          
          // Clear error after 30 seconds to allow retry
          setTimeout(() => {
            setVoiceError(null);
          }, 30000);
        },
        onStatusChange: (status) => {
          console.log("📊 Voice status changed to:", status);
          setIsListening(status === 'connected' || status === 'listening');
        }
      });
      
      console.log("✅ WebRTC voice service connected!");
    } catch (error) {
      console.error('❌ Failed to start voice:', error);
      
      toast({
        title: "Voice Connection Failed",
        description: "Could not connect to voice service. Please try again.",
        variant: "destructive",
      });
      
      setVoiceError("Failed to connect to voice service. Please try again.");
    }
  };
  
  const stopListening = () => {
    console.log("⏹️ STOP LISTENING CALLED! Voice service:", !!voiceService);
    setIsListening(false);
    
    // Properly disconnect and cleanup the voice service
    if (voiceService) {
      console.log("🧹 Calling voice service disconnect...");
      voiceService.disconnect();
      setVoiceService(null);
    }
    
    // Force cleanup any lingering microphone access
    navigator.mediaDevices.getUserMedia({ audio: false }).catch(() => {
      // Ignore errors - just trying to release microphone
    });
  };
  
  const contextValue: AIContextType = {
    isOpen,
    setIsOpen,
    isMinimized,
    setIsMinimized,
    settings: (settings as AISettings) || null,
    updateSettings: async (updates: Partial<AISettings>) => {
      await updateSettingsMutation.mutateAsync(updates);
    },
    activeConversation: (activeConversation as AIConversation) || null,
    messages,
    sendMessage,
    clearConversation,
    isVoiceMode,
    setIsVoiceMode,
    isListening,
    startListening,
    stopListening,
    isLoading: settingsLoading || conversationLoading,
    isSending,
    voiceError,
  };
  
  return <AIContext.Provider value={contextValue}>{children}</AIContext.Provider>;
}

export function useAI() {
  const context = useContext(AIContext);
  if (!context) {
    throw new Error("useAI must be used within an AIProvider");
  }
  return context;
}