import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import type { AISettings, AIConversation } from "@shared/schema";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: string;
}

interface VoiceTranscript {
  type: "user" | "assistant";
  text: string;
  timestamp: string;
}

interface AIContextType {
  // Chat state
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  isMinimized: boolean;
  setIsMinimized: (minimized: boolean) => void;
  
  // Voice state
  isVoiceEnabled: boolean;
  setVoiceEnabled: (enabled: boolean) => void;
  isVoiceConnected: boolean;
  setVoiceConnected: (connected: boolean) => void;
  isVoiceMuted: boolean;
  setVoiceMuted: (muted: boolean) => void;
  voiceTranscripts: VoiceTranscript[];
  addVoiceTranscript: (transcript: VoiceTranscript) => void;
  clearVoiceTranscripts: () => void;
  
  // Settings
  settings: AISettings | null;
  updateSettings: (settings: Partial<AISettings>) => Promise<void>;
  
  // Conversation
  activeConversation: AIConversation | null;
  messages: Message[];
  sendMessage: (message: string) => void;
  clearConversation: () => void;
  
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
  const [isSending, setIsSending] = useState(false);
  
  // Voice state
  const [isVoiceEnabled, setIsVoiceEnabledState] = useState(false);
  const [isVoiceConnected, setIsVoiceConnected] = useState(false);
  const [isVoiceMuted, setIsVoiceMutedState] = useState(false);
  const [voiceTranscripts, setVoiceTranscripts] = useState<VoiceTranscript[]>([]);
  
  // Reset mute state when voice is disabled
  const setIsVoiceEnabled = (enabled: boolean) => {
    console.log('🎤 setIsVoiceEnabled called:', enabled, 'from:', new Error().stack?.split('\n')[2]);
    setIsVoiceEnabledState(enabled);
    if (!enabled) {
      setIsVoiceMutedState(false);
    }
  };
  
  // Chat state
  const [messages, setMessages] = useState<Message[]>([]);
  
  // Fetch AI settings with authentication error handling
  const { data: settings, isLoading: settingsLoading, error: settingsError } = useQuery({
    queryKey: ["/api/ai/settings"],
    enabled: !!user,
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
                    } else if (parsed.toolName === "update_goal_latest_update") {
                      // Invalidate goal updates and goals queries to refresh the UI
                      const goalId = parsed.result?.goalId;
                      if (goalId) {
                        queryClient.invalidateQueries({ queryKey: ["/api/goals", goalId, "updates"], type: "all" });
                        queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/updates`], type: "all" });
                        queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/updates/latest`], type: "all" });
                      }
                      queryClient.invalidateQueries({ queryKey: ["/api/goals"], type: "all" });
                      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"], type: "all" });
                      
                      toast({
                        title: "Goal update posted!",
                        description: `Update added to: ${parsed.result?.goalTitle || "Goal"}`,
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
  
  // Voice transcript functions
  const addVoiceTranscript = (transcript: VoiceTranscript) => {
    setVoiceTranscripts(prev => [...prev, transcript]);
  };
  
  const clearVoiceTranscripts = () => {
    setVoiceTranscripts([]);
  };
  
  const contextValue: AIContextType = {
    isOpen,
    setIsOpen,
    isMinimized,
    setIsMinimized,
    isVoiceEnabled,
    setVoiceEnabled: setIsVoiceEnabled,
    isVoiceConnected,
    setVoiceConnected: setIsVoiceConnected,
    isVoiceMuted,
    setVoiceMuted: setIsVoiceMutedState,
    voiceTranscripts,
    addVoiceTranscript,
    clearVoiceTranscripts,
    settings: (settings as AISettings) || null,
    updateSettings: async (updates: Partial<AISettings>) => {
      await updateSettingsMutation.mutateAsync(updates);
    },
    activeConversation: (activeConversation as AIConversation) || null,
    messages,
    sendMessage,
    clearConversation,
    isLoading: settingsLoading || conversationLoading,
    isSending,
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