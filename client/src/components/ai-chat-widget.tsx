import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { motion, AnimatePresence, useDragControls } from "framer-motion";
import { useAI } from "@/contexts/ai-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { 
  Bot, 
  Send, 
  X, 
  Minimize2, 
  Maximize2, 
  Trash2,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Target,
  Lightbulb,
  ListTodo,
  CalendarPlus,
  Calendar,
  GripVertical,
  Network
} from "lucide-react";
import { cn } from "@/lib/utils";

const SUGGESTED_PROMPTS = [
  { icon: CheckCircle2, label: "Todo", prompt: "Help me create a new todo task" },
  { icon: AlertCircle, label: "Issue", prompt: "Help me create a new issue to track" },
  { icon: Target, label: "Goal", prompt: "Help me create a new goal for my team" },
  { icon: CalendarPlus, label: "Event", prompt: "Help me schedule a new event or meeting" },
  { icon: Calendar, label: "Calendar", prompt: "What's on my calendar for today?" },
  { icon: ListTodo, label: "Due today", prompt: "What tasks and items are due today?" },
  { icon: Network, label: "Org Chart", prompt: "Help me update the accountability chart - add a new seat with roles and responsibilities" },
];

function ProactiveSuggestions({ onAccept, disabled }: { onAccept: (prompt: string) => void; disabled: boolean }) {
  const { data, isLoading } = useQuery<{ suggestions: Array<{ type: string; message: string; prompt: string; count?: number }> }>({
    queryKey: ["/api/ai/proactive-suggestions"],
    staleTime: 60_000,
  });

  if (isLoading || !data?.suggestions?.length) return null;

  const handleAccept = async (s: { type: string; prompt: string }) => {
    try {
      await apiRequest("POST", "/api/ai/proactive-suggestions/dismiss", { type: s.type });
    } catch {}
    queryClient.invalidateQueries({ queryKey: ["/api/ai/proactive-suggestions"] });
    onAccept(s.prompt);
  };

  const handleDismiss = async (type: string) => {
    try {
      await apiRequest("POST", "/api/ai/proactive-suggestions/dismiss", { type });
    } catch {}
    queryClient.invalidateQueries({ queryKey: ["/api/ai/proactive-suggestions"] });
  };

  return (
    <div className="w-full mb-4 space-y-2">
      {data.suggestions.map((s) => (
        <div
          key={s.type}
          className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700 p-3 flex items-start gap-2"
          data-testid={`proactive-suggestion-${s.type}`}
        >
          <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-amber-900 dark:text-amber-200 mb-2">{s.message}</p>
            <div className="flex gap-2">
              <button
                onClick={() => handleAccept(s)}
                disabled={disabled}
                className="text-xs font-medium px-3 py-1 rounded-md bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50"
                data-testid={`accept-suggestion-${s.type}`}
              >
                Let's do it
              </button>
              <button
                onClick={() => handleDismiss(s.type)}
                className="text-xs px-2 py-1 rounded-md text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                data-testid={`dismiss-suggestion-${s.type}`}
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function PromptBadges({ onSelectPrompt, disabled }: { onSelectPrompt: (prompt: string) => void; disabled: boolean }) {
  return (
    <div className="flex flex-wrap gap-2 justify-center px-2">
      {SUGGESTED_PROMPTS.map((item, idx) => {
        const Icon = item.icon;
        return (
          <button
            key={idx}
            onClick={() => onSelectPrompt(item.prompt)}
            disabled={disabled}
            className={cn(
              "px-3 py-1.5 rounded-full",
              "bg-gradient-to-r from-blue-600 to-purple-600 text-white",
              "hover:from-blue-700 hover:to-purple-700",
              "active:scale-95 transition-all duration-150",
              "flex items-center gap-1.5",
              "disabled:opacity-50 disabled:cursor-not-allowed",
              "text-xs font-medium"
            )}
            data-testid={`prompt-suggestion-${idx}`}
          >
            <Icon className="h-3 w-3" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// Clean up AI response formatting by removing excessive markdown symbols
function cleanAIResponse(content: string): string {
  if (!content) return content;
  
  return content
    // Remove excessive hash symbols (convert ### Header to Header)
    .replace(/^#{1,6}\s+/gm, '')
    // Remove bullet point dashes at start of lines and replace with bullets
    .replace(/^[\s]*[-*]\s+/gm, '• ')
    // Remove numbered list formatting and make cleaner
    .replace(/^\d+\.\s+/gm, '• ')
    // Remove emphasis markers but keep the text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    // Remove code block markers
    .replace(/```[\s\S]*?```/g, (match) => {
      return match.replace(/```\w*\n?/g, '').replace(/```/g, '');
    })
    // Remove inline code markers
    .replace(/`([^`]+)`/g, '$1')
    // Convert markdown links [text](url) to just the URL (rendered as clickable link later)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\)]+)\)/g, '$2')
    // Remove URL wrapping parentheses but keep the URL itself
    .replace(/\((https?:\/\/[^\)]+)\)/g, '$1')
    // Clean up excessive line breaks
    .replace(/\n{3,}/g, '\n\n')
    // Remove trailing whitespace
    .trim();
}

function renderMessageContent(content: string): JSX.Element {
  const cleaned = cleanAIResponse(content);
  const urlPattern = /(https?:\/\/[^\s]+)/g;
  const parts = cleaned.split(urlPattern);
  
  if (parts.length === 1) {
    return <>{cleaned}</>;
  }
  
  return (
    <>
      {parts.map((part, index) => {
        if (/^https?:\/\//.test(part)) {
          return (
            <a
              key={index}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 dark:text-blue-400 underline hover:text-blue-800 dark:hover:text-blue-300 break-all"
            >
              {part}
            </a>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

export function AIChatWidget() {
  const {
    isOpen,
    setIsOpen,
    isMinimized,
    setIsMinimized,
    messages,
    sendMessage,
    clearConversation,
    isLoading,
    isSending,
    settings,
  } = useAI();
  const { toast } = useToast();
  
  const [input, setInput] = useState("");
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragControls = useDragControls();
  const constraintsRef = useRef<HTMLDivElement>(null);
  
  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [messages]);
  
  // Focus input when opening
  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, isMinimized]);
  
  const handleSend = () => {
    if (input.trim() && !isSending) {
      sendMessage(input);
      setInput("");
    }
  };
  
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };
  
  
  // When closed, don't render anything (button is in header)
  if (!isOpen) {
    return null;
  }
  
  // Minimized state
  if (isMinimized) {
    return (
      <>
        <div ref={constraintsRef} className="fixed inset-0 pointer-events-none z-40" />
        <motion.div
          drag
          dragControls={dragControls}
          dragListener={false}
          dragMomentum={false}
          dragElastic={0}
          dragConstraints={constraintsRef}
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          className="fixed bottom-6 right-6 z-50 touch-none"
          data-testid="ai-chat-minimized"
        >
          <Card className="w-80 shadow-2xl">
            <CardHeader 
              className="flex flex-row items-center justify-between space-y-0 p-4 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-t-lg cursor-grab active:cursor-grabbing select-none"
              onPointerDown={(e) => dragControls.start(e)}
            >
              <div className="flex items-center space-x-2">
                <GripVertical className="h-4 w-4 opacity-60" />
                <Bot className="h-5 w-5" />
                <CardTitle className="text-base">Zero AI</CardTitle>
              </div>
              <div className="flex items-center space-x-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-white hover:bg-white/20"
                  onClick={(e) => { e.stopPropagation(); setIsMinimized(false); }}
                >
                  <Maximize2 className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-white hover:bg-white/20"
                  onClick={(e) => { e.stopPropagation(); setIsOpen(false); }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
          </Card>
        </motion.div>
      </>
    );
  }
  
  // Full chat interface
  return (
    <>
      <div ref={constraintsRef} className="fixed inset-0 pointer-events-none z-40" />
      <AnimatePresence>
        <motion.div
          drag
          dragControls={dragControls}
          dragMomentum={false}
          dragElastic={0}
          dragConstraints={constraintsRef}
          dragListener={false}
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          className="fixed bottom-0 right-0 left-0 md:bottom-6 md:right-6 md:left-auto z-50 w-full md:w-96 h-[100dvh] md:h-[600px] flex flex-col touch-none"
          data-testid="ai-chat-widget"
        >
          <Card className="h-full shadow-2xl flex flex-col rounded-none md:rounded-lg">
            {/* Header - Draggable handle */}
            <CardHeader 
              className="flex flex-row items-center justify-between space-y-0 p-4 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-none md:rounded-t-lg cursor-grab active:cursor-grabbing select-none"
              onPointerDown={(e) => dragControls.start(e)}
            >
              <div className="flex items-center space-x-2">
                <GripVertical className="h-4 w-4 opacity-60" />
                <Bot className="h-5 w-5" />
                <CardTitle className="text-base">Zero AI</CardTitle>
              </div>
              <div className="flex items-center space-x-1">
                {messages.length > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-white hover:bg-white/20"
                    onClick={(e) => { e.stopPropagation(); clearConversation(); }}
                    title="Clear conversation"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-white hover:bg-white/20"
                  onClick={(e) => { e.stopPropagation(); setIsMinimized(true); }}
                >
                  <Minimize2 className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-white hover:bg-white/20"
                  onClick={(e) => { e.stopPropagation(); setIsOpen(false); }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
          
          
          {/* Messages */}
          <CardContent className="flex-1 p-0 min-h-0 overflow-hidden">
            <ScrollArea className="h-full md:h-[460px] px-4 py-2" ref={scrollAreaRef}>
              {isLoading ? (
                <div className="space-y-4 mt-4">
                  <Skeleton className="h-12 w-3/4" />
                  <Skeleton className="h-12 w-2/3 ml-auto" />
                  <Skeleton className="h-12 w-3/4" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full py-6 px-4">
                  <MessageSquare className="h-10 w-10 mb-3 text-muted-foreground/50" />
                  <p className="text-sm font-medium mb-1">How can I help?</p>
                  <p className="text-xs text-muted-foreground mb-4">Tap a quick action or type a message</p>
                  
                  <ProactiveSuggestions onAccept={(prompt) => sendMessage(prompt)} disabled={isSending} />
                  <PromptBadges onSelectPrompt={sendMessage} disabled={isSending} />
                </div>
              ) : (
                <div className="space-y-4 py-4">
                  {messages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        "flex items-start space-x-2",
                        msg.role === "user" && "flex-row-reverse space-x-reverse"
                      )}
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarFallback
                          className={cn(
                            msg.role === "assistant" 
                              ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white" 
                              : "bg-primary text-primary-foreground"
                          )}
                        >
                          {msg.role === "assistant" ? "Z" : "U"}
                        </AvatarFallback>
                      </Avatar>
                      <div
                        className={cn(
                          "rounded-lg px-3 py-2 max-w-[85%] md:max-w-[80%] overflow-hidden",
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        )}
                      >
                        <p className="text-sm whitespace-pre-wrap break-words overflow-wrap-anywhere" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                          {msg.role === "assistant" ? renderMessageContent(msg.content) : msg.content}
                        </p>
                        {msg.timestamp && (
                          <p className="text-xs opacity-50 mt-1">
                            {new Date(msg.timestamp).toLocaleTimeString()}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                  {isSending && (
                    <div className="flex items-start space-x-2">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-gradient-to-r from-blue-600 to-purple-600 text-white">
                          Z
                        </AvatarFallback>
                      </Avatar>
                      <div className="rounded-lg px-3 py-2 bg-muted">
                        <div className="flex space-x-1">
                          <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                          <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                          <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </ScrollArea>
          </CardContent>
          
          {/* Input */}
          <CardFooter className="p-4 border-t">
            <div className="flex w-full space-x-2">
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Type your message..."
                disabled={isSending}
                className="flex-1"
                data-testid="ai-chat-input"
              />
              <Button
                size="icon"
                onClick={handleSend}
                disabled={!input.trim() || isSending}
                data-testid="ai-chat-send"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </CardFooter>
        </Card>
      </motion.div>
    </AnimatePresence>
    </>
  );
}