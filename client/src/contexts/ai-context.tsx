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

interface DailyBriefingData {
  userName: string;
  userTimezone: string;
  date: string;
  todos: {
    overdue: Array<{ id: string; title: string; dueDate: string }>;
    today: Array<{ id: string; title: string; dueDate: string }>;
    tomorrow: Array<{ id: string; title: string; dueDate: string }>;
    thisWeek: Array<{ id: string; title: string; dueDate: string }>;
  };
  quarterlyGoals: Array<{
    id: string;
    title: string;
    status: string;
    progress: number;
    dueDate: string;
    isStale: boolean;
    latestStatusUpdate: { status: string; note: string; createdAt: string } | null;
  }>;
  staleGoalIds: string[];
  calendar: {
    hasIntegration: boolean;
    events: Array<{ id: string; title: string; start: string; end: string; location?: string }>;
  };
  weather: { city: string; temperature: number; condition: string; windSpeed: number } | null;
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
  
  // Daily Briefing
  needsBriefing: boolean;
  briefingData: DailyBriefingData | null;
  isBriefingLoading: boolean;
  requestDailyBriefing: () => void;
  dismissBriefing: () => void;
  markBriefingReceived: () => void;
  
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
  
  // Daily Briefing state
  const [needsBriefing, setNeedsBriefing] = useState(false);
  const [briefingData, setBriefingData] = useState<DailyBriefingData | null>(null);
  const [isBriefingLoading, setIsBriefingLoading] = useState(false);
  const [briefingCheckDone, setBriefingCheckDone] = useState(false);
  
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
  
  // Check if user needs daily briefing on first load
  useEffect(() => {
    if (!user || briefingCheckDone) return;
    
    const checkBriefingStatus = async () => {
      try {
        const res = await fetch('/api/ai/daily-briefing/status', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          if (data.needsBriefing) {
            setNeedsBriefing(true);
            // Auto-open the AI chat to show the briefing offer
            setIsOpen(true);
          }
        }
      } catch (error) {
        console.error('Error checking briefing status:', error);
      }
      setBriefingCheckDone(true);
    };
    
    checkBriefingStatus();
  }, [user, briefingCheckDone]);
  
  // Request daily briefing data
  const requestDailyBriefing = async () => {
    setIsBriefingLoading(true);
    try {
      const res = await fetch('/api/ai/daily-briefing/data', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setBriefingData(data);
        
        // Format and send as AI message
        const briefingMessage = formatBriefingMessage(data);
        
        // Add the briefing as an assistant message
        setMessages(prev => [...prev, {
          role: "assistant",
          content: briefingMessage,
          timestamp: new Date().toISOString(),
        }]);
        
        // Mark briefing as received
        await markBriefingReceived();
      }
    } catch (error) {
      console.error('Error fetching briefing data:', error);
      toast({
        title: "Error",
        description: "Could not load your daily briefing. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsBriefingLoading(false);
      setNeedsBriefing(false);
    }
  };
  
  // Format briefing data into a readable message
  const formatBriefingMessage = (data: DailyBriefingData): string => {
    const lines: string[] = [];
    
    lines.push(`Good morning, ${data.userName}! Here's your daily briefing for ${data.date}.\n`);
    
    // Weather
    if (data.weather) {
      lines.push(`Weather in ${data.weather.city}: ${data.weather.temperature}°F, ${data.weather.condition}\n`);
    }
    
    // Overdue todos
    if (data.todos.overdue.length > 0) {
      lines.push(`OVERDUE TASKS (${data.todos.overdue.length}):`);
      data.todos.overdue.forEach(t => lines.push(`  • ${t.title}`));
      lines.push('');
    }
    
    // Today's todos
    if (data.todos.today.length > 0) {
      lines.push(`DUE TODAY (${data.todos.today.length}):`);
      data.todos.today.forEach(t => lines.push(`  • ${t.title}`));
      lines.push('');
    }
    
    // Tomorrow's todos
    if (data.todos.tomorrow.length > 0) {
      lines.push(`DUE TOMORROW (${data.todos.tomorrow.length}):`);
      data.todos.tomorrow.forEach(t => lines.push(`  • ${t.title}`));
      lines.push('');
    }
    
    // This week's todos
    if (data.todos.thisWeek.length > 0) {
      lines.push(`COMING UP THIS WEEK (${data.todos.thisWeek.length}):`);
      data.todos.thisWeek.forEach(t => lines.push(`  • ${t.title}`));
      lines.push('');
    }
    
    // Calendar events
    if (data.calendar.hasIntegration && data.calendar.events.length > 0) {
      lines.push(`TODAY'S CALENDAR (${data.calendar.events.length}):`);
      data.calendar.events.forEach(e => {
        const time = new Date(e.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
        lines.push(`  • ${time} - ${e.title}`);
      });
      lines.push('');
    } else if (!data.calendar.hasIntegration) {
      lines.push('Tip: Connect Google Calendar in Settings to see your events here.\n');
    }
    
    // Quarterly goals
    if (data.quarterlyGoals.length > 0) {
      lines.push(`QUARTERLY GOALS (${data.quarterlyGoals.length}):`);
      data.quarterlyGoals.forEach(g => {
        const progressBar = `${Math.round(g.progress || 0)}%`;
        const staleWarning = g.isStale ? ' [Needs Update]' : '';
        lines.push(`  • ${g.title} - ${progressBar}${staleWarning}`);
        if (g.latestStatusUpdate?.note) {
          lines.push(`    Last update: "${g.latestStatusUpdate.note}"`);
        }
      });
      lines.push('');
    }
    
    // Prompt for stale goal updates
    if (data.staleGoalIds.length > 0) {
      const staleGoalNames = data.quarterlyGoals
        .filter(g => g.isStale)
        .map(g => g.title)
        .slice(0, 3);
      lines.push(`I noticed ${data.staleGoalIds.length} goal(s) haven't been updated recently: ${staleGoalNames.join(', ')}${data.staleGoalIds.length > 3 ? '...' : ''}`);
      lines.push('Would you like to provide a status update for any of them? Just tell me the goal and your update.');
      lines.push('');
    }
    
    // Closing with helpful suggestions
    lines.push('What would you like to do next? I can help you:');
    lines.push('  • Add a new task to your todo list');
    if (data.calendar.hasIntegration) {
      lines.push('  • Schedule a meeting or event on your calendar');
    }
    lines.push('  • Update progress on any of your goals');
    lines.push('  • Create a new goal or issue');
    lines.push('\nJust let me know what you need!');
    
    return lines.join('\n');
  };
  
  // Mark briefing as received
  const markBriefingReceived = async () => {
    try {
      await apiRequest('POST', '/api/ai/daily-briefing/mark-received', {});
    } catch (error) {
      console.error('Error marking briefing received:', error);
    }
  };
  
  // Dismiss briefing without viewing
  const dismissBriefing = async () => {
    setNeedsBriefing(false);
    await markBriefingReceived();
  };

  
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
    needsBriefing,
    briefingData,
    isBriefingLoading,
    requestDailyBriefing,
    dismissBriefing,
    markBriefingReceived,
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