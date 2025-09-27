import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { pwaSessionManager } from "@/lib/pwa-session-manager";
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
  isMuted: boolean;
  startListening: () => void;
  stopListening: () => void;
  muteVoice: () => void;
  unmuteVoice: () => void;
  voiceError: string | null;
  
  // Loading states
  isLoading: boolean;
  isSending: boolean;
}

const AIContext = createContext<AIContextType | undefined>(undefined);

export function AIProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const { user } = useAuth();
  
  // UI State
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceService, setVoiceService] = useState<any>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  
  // Chat state
  const [messages, setMessages] = useState<Message[]>([]);
  
  // Fetch AI settings with authentication error handling
  const { data: settings, isLoading: settingsLoading, error: settingsError } = useQuery({
    queryKey: ["/api/ai/settings"],
    enabled: true,
    retry: (failureCount, error: any) => {
      // Don't retry on authentication errors (401)
      if (error?.status === 401) {
        return false;
      }
      return failureCount < 3;
    },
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

  // PWA session management integration for Safari iOS
  useEffect(() => {
    // Update PWA session manager config with voice callbacks (don't re-initialize)
    pwaSessionManager.updateConfig({
      onAuthRefresh: (refreshedUser) => {
        console.log("🍎 [PWA Session] Auth refreshed in AI context:", {
          id: refreshedUser?.id,
          companyId: refreshedUser?.companyId
        });
        
        // Invalidate AI settings to ensure fresh data
        queryClient.invalidateQueries({ queryKey: ["/api/ai/settings"] });
      },
      onVoiceReconnect: () => {
        console.log("🍎 [PWA Session] Voice reconnection requested");
        
        // Attempt to reconnect voice service
        if (isVoiceMode) {
          console.log("🍎 [PWA Session] Attempting to reconnect voice service...");
          startListening();
        }
      },
      onVoiceReset: () => {
        console.log("🍎 [PWA Session] Voice reset requested - clearing stale voice service state");
        
        // Clear stale voice service state on fresh app launches
        if (voiceService) {
          console.log("🍎 [PWA Session] Disconnecting stale voice service...");
          voiceService.disconnect();
          setVoiceService(null);
        }
        
        // Reset voice states to clean state
        setIsListening(false);
        setIsConnecting(false);
        setVoiceError(null);
        setIsMuted(false);
        
        // Clear any lingering authentication issues
        queryClient.invalidateQueries({ queryKey: ["/api/ai/settings"] });
        queryClient.invalidateQueries({ queryKey: ["/api/user"] });
        
        console.log("🍎 [PWA Session] Voice service state reset complete");
      },
      onError: (error) => {
        console.error("🍎 [PWA Session] Session management error:", error);
        
        toast({
          title: "Session Error",
          description: "App session needs refresh. Please try again.",
          variant: "destructive",
        });
      }
    });
    
    // Track voice active state
    pwaSessionManager.setVoiceActive(isListening);
  }, [isVoiceMode, isListening, voiceService, toast]);
  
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
                    } else if (parsed.toolName === "create_knowledge") {
                      // Invalidate knowledge base queries to refresh the UI
                      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"], type: "all" });
                      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"], type: "all" });
                      
                      toast({
                        title: "Knowledge item created!",
                        description: `Successfully added to knowledge base: ${parsed.result?.title || "New item"}`,
                      });
                    } else if (parsed.toolName === "update_knowledge") {
                      // Invalidate knowledge base queries to refresh the UI
                      queryClient.invalidateQueries({ queryKey: ["/api/ai/knowledge"], type: "all" });
                      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"], type: "all" });
                      
                      toast({
                        title: "Knowledge item updated!",
                        description: `Successfully updated: ${parsed.result?.title || "Knowledge item"}`,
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
  
  // Voice functions using OpenAI Realtime API with WebSocket + Web Audio API
  const startListening = async () => {
    // Connection guard to prevent concurrent connection attempts
    if (isConnecting || isListening) {
      console.log("🔄 Voice service already connecting or listening, ignoring request");
      return;
    }

    console.log("🎯 START LISTENING CALLED!");
    setIsConnecting(true);
    
    // Check if this is a fresh app launch that might need special handling
    const isFreshLaunch = pwaSessionManager.isFreshLaunch();
    
    console.log("🔍 DEBUG: Current state:", {
      user: user ? { id: user.id, companyId: user.companyId } : null,
      settingsLoading,
      settingsError: settingsError ? (settingsError as any) : null,
      settings: settings ? { enableVoice: (settings as any)?.enableVoice } : null,
      isFreshLaunch
    });
    
    const aiSettings = settings as AISettings | null;
    console.log("📋 AI Settings:", aiSettings);
    
    // Check if settings failed to load due to authentication
    const errorStatus = (settingsError as any)?.status || (settingsError as any)?.response?.status;
    if (settingsError && (errorStatus === 401 || errorStatus === 403)) {
      console.log("❌ Authentication expired - cannot access voice settings");
      toast({
        title: "Session expired", 
        description: "Please refresh the page and log in again to use voice features.",
        variant: "destructive",
      });
      return;
    }
    
    // Check if settings are still loading
    if (settingsLoading) {
      console.log("⏳ Settings still loading...");
      toast({
        title: "Loading...", 
        description: "Please wait while voice settings are loaded.",
      });
      return;
    }
    
    // Check if voice is disabled in user settings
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
      console.log("📦 Importing WebSocketVoiceService...");
      // Import and initialize WebSocketVoiceService (correct architecture)
      const { WebSocketVoiceService } = await import('@/lib/websocket-voice');
      
      // FIXED: Always create a fresh service to prevent stale connection issues
      // Clean up any existing service first
      if (voiceService) {
        console.log("🧹 Cleaning up existing voice service...");
        await voiceService.disconnect();
      }
      
      // Always create a new service instance
      console.log("🔄 Creating fresh voice service instance...");
      const service = new WebSocketVoiceService();
      setVoiceService(service);
      
      console.log("🔌 Connecting to OpenAI Realtime API via WebSocket proxy...");
      console.log("🔍 [DEBUG] User authentication state:", {
        hasUser: !!user,
        userId: user?.id,
        companyId: user?.companyId,
        username: user?.username
      });
      
      // SAFARI iOS FIX: Get fresh user data from server if context is stale OR if fresh launch
      let authenticatedUser = user;
      if (!user?.id || !user?.companyId || isFreshLaunch) {
        const reason = isFreshLaunch ? "Fresh app launch" : "User context missing";
        console.log(`🍎 [Safari iOS] ${reason}, fetching fresh authentication...`);
        try {
          const userResponse = await fetch('/api/user', { 
            credentials: 'include',
            cache: 'no-cache' // Force fresh data on fresh launches
          });
          if (userResponse.ok) {
            authenticatedUser = await userResponse.json();
            console.log("🍎 [Safari iOS] Fresh user data fetched:", {
              id: authenticatedUser?.id,
              companyId: authenticatedUser?.companyId,
              reason
            });
          } else {
            throw new Error(`Failed to fetch user data: ${userResponse.status}`);
          }
        } catch (authError) {
          console.error("🍎 [Safari iOS] Failed to get fresh auth:", authError);
          
          // Provide better error messages for fresh launch scenarios
          if (isFreshLaunch) {
            throw new Error("Voice service needs authentication refresh after app restart. Please try again or refresh the page.");
          } else {
            throw new Error("Authentication required. Please refresh the page and log in again.");
          }
        }
      }

      // Final validation - if we still don't have auth data, bail out
      if (!authenticatedUser?.id || !authenticatedUser?.companyId) {
        console.log("❌ No valid authentication data available");
        toast({
          title: "Authentication required", 
          description: "Please refresh the page and log in to use voice features.",
          variant: "destructive",
        });
        return;
      }

      // Connect to OpenAI Realtime API through our backend WebSocket proxy
      await service.connect({
        userId: authenticatedUser.id,
        companyId: authenticatedUser.companyId,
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
        onInterruption: () => {
          // Handle user interruption silently
          console.log('🎤 Voice interruption detected - user took control');
          // Notification removed as requested by user
        },
        onError: (error: Error) => {
          console.error('Voice error:', error);
          setIsListening(false);
          setIsConnecting(false);
          setIsVoiceMode(false);
          
          // Show specific error messages with enhanced fresh launch detection
          let errorMessage = "Voice Connection Error";
          let description = error.message;
          const isFreshLaunchError = isFreshLaunch || error.message.includes('restart') || error.message.includes('refresh');
          
          if (error.message.includes('Microphone access')) {
            errorMessage = "Microphone Access Required";
            description = "Please allow microphone access to use voice chat.";
          } else if (error.message.includes('WebSocket connection') || error.message.includes('authentication')) {
            errorMessage = isFreshLaunchError ? "Fresh Launch Connection Error" : "Connection Error";
            if (isFreshLaunchError) {
              description = "Voice connection needs refresh after app restart. Please try connecting again.";
            } else {
              description = "Could not connect to voice service. Please check your internet connection.";
            }
          }
          
          toast({
            title: errorMessage,
            description: description,
            variant: "destructive",
          });
          
          // Check if this is likely a production/published environment issue
          const isPublishedApp = window.location.hostname.includes('.replit.app') || window.location.hostname.includes('.repl.co');
          const isWebSocketError = description.includes('WebSocket') || description.includes('connection') || description.includes('timeout') || description.includes('authentication');
          const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
          const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
          
          let userFriendlyMessage = description;
          if (isFreshLaunchError && (isSafari || isIOS)) {
            userFriendlyMessage = "Voice service needs reconnection after app restart. Please try again - no page refresh needed.";
          } else if (isWebSocketError && (isSafari || isIOS)) {
            userFriendlyMessage = "Voice connection failed. Safari/iOS may need a page refresh to reconnect properly.";
          } else if (isWebSocketError) {
            userFriendlyMessage = "Voice connection failed. Please check your internet connection and try again.";
          }
          
          setVoiceError(userFriendlyMessage);
          
          // CRITICAL FIX: Clear error faster for fresh launch issues to allow quicker retry
          const errorTimeout = isFreshLaunchError ? 3000 : (isPublishedApp ? 10000 : 5000);
          setTimeout(() => {
            console.log("🔄 Clearing voice error to allow retry");
            setVoiceError(null);
          }, errorTimeout);
        },
        onStatusChange: (status: string) => {
          console.log("📊 Voice status changed to:", status);
          const isActive = status === 'connected' || status === 'listening';
          setIsListening(isActive);
          
          // Clear connecting flag when connection is established
          if (isActive || status === 'connected') {
            setIsConnecting(false);
          }
        }
      });
      
      console.log("✅ WebSocket voice service connected!");
      
      // CRITICAL FIX: Sync mute state with service after connecting
      if (service && isMuted) {
        console.log("🔄 [MUTE] Syncing mute state with voice service after connect");
        service.setMuted(true);
      }
    } catch (error) {
      console.error('❌ Failed to start voice:', error);
      setIsConnecting(false);
      
      toast({
        title: "Voice Connection Failed",
        description: "Could not connect to voice service. Please try again.",
        variant: "destructive",
      });
      
      // Check if this is likely a production/published environment issue
      const isPublishedApp = window.location.hostname.includes('.replit.app') || window.location.hostname.includes('.repl.co');
      
      let userFriendlyMessage = "Failed to connect to voice service. Please try again.";
      
      setVoiceError(userFriendlyMessage);
      
      // CRITICAL FIX: Clear error after shorter time to allow quicker retry
      setTimeout(() => {
        console.log("🔄 Clearing voice connection error to allow retry");
        setVoiceError(null);
      }, isPublishedApp ? 10000 : 5000);
    } finally {
      // Always clear connecting flag in case of early returns
      if (isConnecting) {
        setIsConnecting(false);
      }
    }
  };
  
  const stopListening = () => {
    console.log("⏹️ STOP LISTENING CALLED! Voice service:", !!voiceService);
    setIsListening(false);
    setIsConnecting(false);
    
    // Clear mute state when stopping voice session for clean next session
    setIsMuted(false);
    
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

  const muteVoice = () => {
    console.log("🔇 MUTE VOICE CALLED! Current muted state:", isMuted);
    setIsMuted(true);
    
    // Tell the voice service to stop sending audio but keep listening for responses
    if (voiceService) {
      console.log("🔇 Setting voice service to muted mode...");
      voiceService.setMuted(true);
    }
  };

  const unmuteVoice = () => {
    console.log("🔊 UNMUTE VOICE CALLED! Current muted state:", isMuted);
    setIsMuted(false);
    
    // Tell the voice service to resume sending audio
    if (voiceService) {
      console.log("🔊 Setting voice service to unmuted mode...");
      voiceService.setMuted(false);
    }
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
    isMuted,
    startListening,
    stopListening,
    muteVoice,
    unmuteVoice,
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