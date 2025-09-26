import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
  Mic, 
  MicOff,
  Volume2,
  VolumeX,
  Settings,
  Trash2,
  MessageSquare,
  AlertCircle
} from "lucide-react";
import { cn } from "@/lib/utils";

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
    isVoiceMode,
    setIsVoiceMode,
    isListening,
    isMuted,
    startListening,
    stopListening,
    muteVoice,
    unmuteVoice,
    isLoading,
    isSending,
    settings,
    voiceError,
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
    if (isOpen && !isMinimized && !isVoiceMode) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, isMinimized, isVoiceMode]);
  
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
  
  const toggleVoiceMode = () => {
    console.log("🚨 [BUTTON-DEBUG] VOICE BUTTON CLICKED!");
    console.log("🎤 VOICE MODE TOGGLE CLICKED! Settings:", settings?.enableVoice, "Current voice mode:", isVoiceMode);
    console.log("🔍 TOGGLE DEBUG:", { isOpen, isMinimized, isSending });
    // Only block if settings are loaded and explicitly disable voice
    if (settings?.enableVoice === false) {
      console.log("❌ Voice explicitly disabled in settings, returning early");
      return;
    }
    
    const newVoiceMode = !isVoiceMode;
    console.log("🔄 Toggling voice mode from", isVoiceMode, "to", newVoiceMode);
    setIsVoiceMode(newVoiceMode);
    
    if (newVoiceMode) {
      console.log("▶️ Starting to listen...");
      startListening();
    } else {
      console.log("⏹️ Stopping listening...");
      stopListening();
    }
  };
  
  // FAB when closed
  if (!isOpen) {
    return (
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        exit={{ scale: 0 }}
        className="fixed bottom-6 right-6 z-50"
        data-testid="ai-chat-fab"
      >
        <Button
          size="lg"
          className="h-14 w-14 rounded-full shadow-lg hover:shadow-xl transition-shadow bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
          onClick={() => setIsOpen(true)}
        >
          <Bot className="h-6 w-6" />
        </Button>
      </motion.div>
    );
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
        className="fixed bottom-6 right-6 z-50 w-96 h-[600px] flex flex-col"
        data-testid="ai-chat-widget"
      >
        <Card className="h-full shadow-2xl flex flex-col">
          {/* Header */}
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-t-lg">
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
          
          {/* Voice service status banner */}
          {voiceError && (
            <div className="mx-4 mt-2 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg">
              <div className="flex items-center space-x-2 text-amber-800 dark:text-amber-200">
                <AlertCircle className="h-4 w-4" />
                <span className="text-sm font-medium">Voice temporarily unavailable</span>
              </div>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                {voiceError.includes("external service") 
                  ? "External service issues detected. Voice will return when service is restored."
                  : "Voice service is currently experiencing issues. Please try again later."}
              </p>
            </div>
          )}
          
          {/* Messages */}
          <CardContent className="flex-1 p-0 min-h-0">
            <ScrollArea className="h-[460px] px-4 py-2" ref={scrollAreaRef}>
              {isLoading ? (
                <div className="space-y-4 mt-4">
                  <Skeleton className="h-12 w-3/4" />
                  <Skeleton className="h-12 w-2/3 ml-auto" />
                  <Skeleton className="h-12 w-3/4" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground py-8">
                  <MessageSquare className="h-12 w-12 mb-4 opacity-50" />
                  <p className="text-sm font-medium">Start a conversation</p>
                  <p className="text-xs mt-2">Ask me anything about your tasks, goals, or team!</p>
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
                          "rounded-lg px-3 py-2 max-w-[80%] break-words",
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        )}
                      >
                        <p className="text-sm whitespace-pre-wrap">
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
            {isVoiceMode ? (
              <div className="flex flex-col items-center justify-center w-full space-y-4">
                {/* Main microphone button */}
                <div className="relative">
                  <div className={cn(
                    "absolute inset-0 rounded-full pointer-events-none",
                    isListening && !isMuted && "animate-pulse bg-red-500/20"
                  )} />
                  <Button
                    size="lg"
                    variant={isListening ? "destructive" : "outline"}
                    className="h-20 w-20 rounded-full"
                    onClick={(e) => {
                      console.log("🔴 VOICE INTERACTION BUTTON CLICKED!", { isListening, isMuted, isVoiceMode });
                      console.log("🔍 CLICK EVENT:", { type: e.type, target: e.target, currentTarget: e.currentTarget });
                      if (isListening) {
                        if (isMuted) {
                          console.log("🔊 Calling unmuteVoice...");
                          unmuteVoice();
                        } else {
                          console.log("🔇 Calling muteVoice...");
                          muteVoice();
                        }
                      } else {
                        console.log("▶️ Starting listening...");
                        startListening();
                      }
                    }}
                    data-testid="voice-listen-button"
                  >
                    {isListening ? (
                      isMuted ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />
                    ) : (
                      <MicOff className="h-8 w-8" />
                    )}
                  </Button>
                </div>
                
                
                <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                  <Volume2 className="h-4 w-4" />
                  <span>
                    {isListening 
                      ? (isMuted ? "Muted - not listening" : "Listening...") 
                      : "Tap to speak"
                    }
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsVoiceMode(false)}
                >
                  Switch to text
                </Button>
              </div>
            ) : (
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
                {(settings?.enableVoice !== false) && (
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={toggleVoiceMode}
                    disabled={isSending}
                    title="Switch to voice"
                    className="bg-blue-100 border-blue-300 hover:bg-blue-200"
                    data-testid="voice-mode-toggle"
                  >
                    <Mic className="h-4 w-4 text-blue-600" />
                  </Button>
                )}
                <Button
                  size="icon"
                  onClick={handleSend}
                  disabled={!input.trim() || isSending}
                  data-testid="ai-chat-send"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            )}
          </CardFooter>
        </Card>
      </motion.div>
    </AnimatePresence>
  );
}