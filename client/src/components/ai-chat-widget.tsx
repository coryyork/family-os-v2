import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAI } from "@/contexts/ai-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import useEmblaCarousel from "embla-carousel-react";
import { 
  Bot, 
  Send, 
  X, 
  Minimize2, 
  Maximize2, 
  Settings,
  Trash2,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Target,
  Brain,
  BarChart3,
  Lightbulb,
  ListTodo,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { cn } from "@/lib/utils";

const SUGGESTED_PROMPTS = [
  { icon: CheckCircle2, label: "Create a todo", prompt: "Help me create a new todo task", color: "from-amber-500 to-orange-500" },
  { icon: AlertCircle, label: "Create an issue", prompt: "Help me create a new issue to track", color: "from-red-500 to-pink-500" },
  { icon: Target, label: "Create a goal", prompt: "Help me create a new goal for my team", color: "from-green-500 to-emerald-500" },
  { icon: Brain, label: "Remember something", prompt: "I want you to remember something important for me", color: "from-purple-500 to-violet-500" },
  { icon: BarChart3, label: "Scorecard progress", prompt: "What's the progress on my team's scorecard metrics?", color: "from-blue-500 to-cyan-500" },
  { icon: Lightbulb, label: "Brainstorm ideas", prompt: "Help me brainstorm ideas for improving team productivity", color: "from-yellow-500 to-amber-500" },
  { icon: ListTodo, label: "What's due today?", prompt: "What tasks and items are due today?", color: "from-teal-500 to-green-500" },
];

function PromptCarousel({ onSelectPrompt, disabled }: { onSelectPrompt: (prompt: string) => void; disabled: boolean }) {
  const emblaOptions = useMemo(() => ({
    align: 'start' as const,
    containScroll: 'trimSnaps' as const,
    dragFree: true,
  }), []);
  
  const [emblaRef, emblaApi] = useEmblaCarousel(emblaOptions);
  
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);
  
  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
  }, [emblaApi]);
  
  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onSelect);
    return () => {
      emblaApi.off('select', onSelect);
      emblaApi.off('reInit', onSelect);
    };
  }, [emblaApi, onSelect]);
  
  return (
    <div className="flex-1 flex flex-col justify-center">
      <p className="text-xs font-medium text-muted-foreground mb-3 px-1">Try asking...</p>
      <div className="relative">
        <div className="overflow-hidden" ref={emblaRef}>
          <div className="flex gap-3 px-1">
            {SUGGESTED_PROMPTS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={idx}
                  onClick={() => onSelectPrompt(item.prompt)}
                  disabled={disabled}
                  className={cn(
                    "flex-shrink-0 w-28 p-3 rounded-xl border border-white/20",
                    "bg-gradient-to-br text-white shadow-lg",
                    "hover:scale-105 active:scale-95 transition-transform duration-150",
                    "flex flex-col items-center gap-2 text-center",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    item.color
                  )}
                  data-testid={`prompt-suggestion-${idx}`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-[10px] font-medium leading-tight">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        {canScrollPrev && (
          <button
            onClick={() => emblaApi?.scrollPrev()}
            className="absolute left-0 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-background/80 shadow-md flex items-center justify-center"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        {canScrollNext && (
          <button
            onClick={() => emblaApi?.scrollNext()}
            className="absolute right-0 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-background/80 shadow-md flex items-center justify-center"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
      <p className="text-[10px] text-muted-foreground mt-2 text-center">Swipe to see more</p>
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
    // Clean up excessive line breaks
    .replace(/\n{3,}/g, '\n\n')
    // Remove trailing whitespace
    .trim();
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
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        className="fixed bottom-6 right-6 z-50"
        data-testid="ai-chat-minimized"
      >
        <Card className="w-80 shadow-2xl">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-t-lg">
            <div className="flex items-center space-x-2">
              <Bot className="h-5 w-5" />
              <CardTitle className="text-base">Zero AI Assistant</CardTitle>
            </div>
            <div className="flex items-center space-x-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-white hover:bg-white/20"
                onClick={() => setIsMinimized(false)}
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-white hover:bg-white/20"
                onClick={() => setIsOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
        </Card>
      </motion.div>
    );
  }
  
  // Full chat interface
  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        className="fixed bottom-0 right-0 left-0 md:bottom-6 md:right-6 md:left-auto z-50 w-full md:w-96 h-[100dvh] md:h-[600px] flex flex-col"
        data-testid="ai-chat-widget"
      >
        <Card className="h-full shadow-2xl flex flex-col rounded-none md:rounded-lg">
          {/* Header */}
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-none md:rounded-t-lg">
            <div className="flex items-center space-x-2">
              <Bot className="h-5 w-5" />
              <CardTitle className="text-base">Zero AI Assistant</CardTitle>
            </div>
            <div className="flex items-center space-x-1">
              {messages.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-white hover:bg-white/20"
                  onClick={clearConversation}
                  title="Clear conversation"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-white hover:bg-white/20"
                onClick={() => setIsMinimized(true)}
              >
                <Minimize2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-white hover:bg-white/20"
                onClick={() => setIsOpen(false)}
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
                <div className="flex flex-col h-full py-4">
                  <div className="flex flex-col items-center text-center text-muted-foreground mb-6">
                    <MessageSquare className="h-10 w-10 mb-3 opacity-50" />
                    <p className="text-sm font-medium">Start a conversation</p>
                    <p className="text-xs mt-1">Tap a suggestion or type your own message</p>
                  </div>
                  
                  {/* Horizontally scrollable prompt suggestions with Embla Carousel */}
                  <PromptCarousel onSelectPrompt={sendMessage} disabled={isSending} />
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
                          {msg.role === "assistant" ? cleanAIResponse(msg.content) : msg.content}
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
  );
}