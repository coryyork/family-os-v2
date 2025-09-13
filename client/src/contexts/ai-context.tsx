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
  
  // Voice functions using OpenAI Realtime API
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
      // First, check if OpenAI Realtime API is accessible
      console.log("🩺 Checking OpenAI Realtime API access...");
      
      const healthResponse = await fetch("/api/ai/realtime-health", {
        method: "GET",
        credentials: "include",
      });

      if (!healthResponse.ok) {
        throw new Error("Failed to check Realtime API access");
      }

      const healthResult = await healthResponse.json();
      
      if (!healthResult.ok) {
        console.error("❌ Realtime API access check failed:", healthResult.error);
        
        let errorMessage = "OpenAI Realtime API access required.";
        let description = "Your OpenAI API key needs Realtime API permissions.";
        
        if (healthResult.error?.type === 'connection_error' || healthResult.error?.type === 'connection_closed') {
          errorMessage = "Realtime API Access Required";
          description = "Your OpenAI account doesn't have access to the Realtime API. Please enable this feature in your OpenAI account settings.";
        } else if (healthResult.error?.type === 'timeout') {
          errorMessage = "Connection Timeout";
          description = "Could not connect to OpenAI Realtime API. Please check your internet connection.";
        }
        
        toast({
          title: errorMessage,
          description: description,
          variant: "destructive",
        });
        
        setVoiceError(description);
        return;
      }

      console.log("✅ Realtime API access confirmed!");

      console.log("🔐 Getting realtime token...");
      // Get ephemeral token from server
      const tokenResponse = await fetch('/api/ai/realtime-token', {
        method: 'POST',
        credentials: 'include'
      });
      
      if (!tokenResponse.ok) {
        console.log("❌ Token request failed:", tokenResponse.status);
        throw new Error('Failed to get realtime token');
      }
      
      const { token } = await tokenResponse.json();
      console.log("✅ Got token:", token.substring(0, 10) + "...");
      
      console.log("📦 Importing RealtimeVoiceService...");
      // Import and initialize RealtimeVoiceService
      const { RealtimeVoiceService } = await import('@/lib/realtime-voice');
      const service = new RealtimeVoiceService();
      setVoiceService(service);
      
      console.log("🔌 Connecting to OpenAI Realtime API...");
      // Connect to OpenAI Realtime API
      await service.connect({
        token,
        onMessage: (message: string) => {
          // Handle voice transcription/response
          console.log('Voice message:', message);
        },
        onError: (error: Error) => {
          console.error('Voice error:', error);
          setIsListening(false);
          setIsVoiceMode(false);
          
          // Show specific error about OpenAI access
          if (error.message.includes('server_error')) {
            setVoiceError("Your OpenAI account doesn't have access to Realtime API features. Contact OpenAI support to enable voice functionality.");
          } else {
            setVoiceError(error.message);
          }
          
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
      
      console.log("✅ OpenAI Realtime service connected!");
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