import { useState, useRef, useEffect, useCallback } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  Bot,
  Send,
  X,
  Minimize2,
  Maximize2,
  Trash2,
  MessageSquare,
  Plus,
  Users,
  UserPlus,
  Sparkles,
  CheckCircle2,
  ChevronRight,
  Loader2,
} from "lucide-react";
import type { User, OrgChartSeat, OrgChartRole } from "@shared/schema";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  options?: ChatOption[];
  action?: any;
}

interface ChatOption {
  label: string;
  value: string;
  icon?: "seat" | "user" | "generate" | "manual";
}

type FlowStep = 
  | "idle"
  | "select_parent"
  | "select_owner"
  | "enter_name"
  | "enter_responsibilities"
  | "confirm_create";

interface PendingSeat {
  parentSeatId: string | null;
  parentSeatName: string | null;
  assignedUserId: string | null;
  assignedUserName: string | null;
  title: string;
  roles: { title: string; description: string }[];
}

interface SeatWithDetails extends OrgChartSeat {
  assignedUser?: User;
  assignedUsers?: { id: string; name: string; isPrimary: boolean }[];
  roles?: OrgChartRole[];
  childSeats?: SeatWithDetails[];
}

interface AccountabilityChartChatbotProps {
  isOpen: boolean;
  onClose: () => void;
  orgChart: SeatWithDetails[];
  companyUsers: User[];
}

const SUGGESTED_PROMPTS = [
  { icon: Plus, label: "Add Seat", prompt: "Add a new seat" },
  { icon: Sparkles, label: "Generate Chart", prompt: "Help me generate an org chart structure" },
  { icon: Users, label: "Suggest Roles", prompt: "Suggest roles for my existing seats" },
];

function cleanResponse(content: string): string {
  if (!content) return content;
  return content
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function AccountabilityChartChatbot({ isOpen, onClose, orgChart, companyUsers }: AccountabilityChartChatbotProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isMinimized, setIsMinimized] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [flowStep, setFlowStep] = useState<FlowStep>("idle");
  const [pendingSeat, setPendingSeat] = useState<PendingSeat>({
    parentSeatId: null,
    parentSeatName: null,
    assignedUserId: null,
    assignedUserName: null,
    title: "",
    roles: [],
  });
  const [isGeneratingRoles, setIsGeneratingRoles] = useState(false);
  
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, isMinimized]);

  const flattenSeats = useCallback((seats: SeatWithDetails[]): SeatWithDetails[] => {
    const result: SeatWithDetails[] = [];
    for (const seat of seats) {
      result.push(seat);
      if (seat.childSeats) {
        result.push(...flattenSeats(seat.childSeats));
      }
    }
    return result;
  }, []);

  const allSeats = flattenSeats(orgChart || []);

  const addAssistantMessage = useCallback((content: string, options?: ChatOption[]) => {
    setMessages(prev => [...prev, {
      role: "assistant",
      content,
      timestamp: new Date().toISOString(),
      options,
    }]);
  }, []);

  const addUserMessage = useCallback((content: string) => {
    setMessages(prev => [...prev, {
      role: "user",
      content,
      timestamp: new Date().toISOString(),
    }]);
  }, []);

  const createSeatMutation = useMutation({
    mutationFn: async (seatData: any) => {
      const res = await apiRequest("POST", "/api/org-chart/seats", seatData);
      return await res.json();
    },
    onSuccess: async (newSeat) => {
      if (pendingSeat.roles.length > 0) {
        for (const role of pendingSeat.roles) {
          try {
            await apiRequest("POST", `/api/org-chart/seats/${newSeat.id}/roles`, {
              seatId: newSeat.id,
              title: role.title,
              description: role.description,
              sortOrder: 0,
            });
          } catch (e) {
            console.error("Failed to add role:", e);
          }
        }
      }
      
      if (pendingSeat.assignedUserId) {
        try {
          await apiRequest("PUT", `/api/org-chart/seats/${newSeat.id}/assignments`, {
            userIds: [pendingSeat.assignedUserId],
          });
        } catch (e) {
          console.error("Failed to assign user:", e);
        }
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/org-chart"] });
      addAssistantMessage(
        `The seat "${pendingSeat.title}" has been created successfully!${pendingSeat.assignedUserName ? ` Assigned to ${pendingSeat.assignedUserName}.` : ''}${pendingSeat.parentSeatName ? ` Reports to ${pendingSeat.parentSeatName}.` : ''}${pendingSeat.roles.length > 0 ? ` ${pendingSeat.roles.length} role(s) added.` : ''}\n\nWould you like to add another seat or do anything else?`
      );
      toast({ title: "Seat created successfully" });
      resetFlow();
    },
    onError: () => {
      addAssistantMessage("Sorry, I couldn't create the seat. Please try again.");
      toast({ title: "Failed to create seat", variant: "destructive" });
    },
  });

  const resetFlow = () => {
    setFlowStep("idle");
    setPendingSeat({
      parentSeatId: null,
      parentSeatName: null,
      assignedUserId: null,
      assignedUserName: null,
      title: "",
      roles: [],
    });
  };

  const startAddSeatFlow = () => {
    setFlowStep("select_parent");
    const seatOptions: ChatOption[] = [
      { label: "No parent (Top-level)", value: "root", icon: "seat" },
      ...allSeats.map(seat => ({
        label: seat.title,
        value: seat.id,
        icon: "seat" as const,
      })),
    ];
    addAssistantMessage(
      "Let's add a new seat! First, who should this seat report to? Select the parent seat below, or choose 'No parent' for a top-level seat.",
      seatOptions
    );
  };

  const handleOptionSelect = (option: ChatOption) => {
    switch (flowStep) {
      case "select_parent":
        addUserMessage(option.label);
        if (option.value === "root") {
          setPendingSeat(prev => ({ ...prev, parentSeatId: null, parentSeatName: null }));
        } else {
          const parentSeat = allSeats.find(s => s.id === option.value);
          setPendingSeat(prev => ({ 
            ...prev, 
            parentSeatId: option.value, 
            parentSeatName: parentSeat?.title || option.label 
          }));
        }
        setFlowStep("select_owner");
        const userOptions: ChatOption[] = [
          { label: "No owner yet", value: "none", icon: "user" },
          ...companyUsers.map(u => ({
            label: u.name,
            value: u.id,
            icon: "user" as const,
          })),
        ];
        addAssistantMessage(
          "Got it! Now, who should own this seat? Select a team member or choose 'No owner yet'.",
          userOptions
        );
        break;
        
      case "select_owner":
        addUserMessage(option.label);
        if (option.value === "none") {
          setPendingSeat(prev => ({ ...prev, assignedUserId: null, assignedUserName: null }));
        } else {
          const selectedUser = companyUsers.find(u => u.id === option.value);
          setPendingSeat(prev => ({ 
            ...prev, 
            assignedUserId: option.value, 
            assignedUserName: selectedUser?.name || option.label 
          }));
        }
        setFlowStep("enter_name");
        addAssistantMessage("What should this seat be called? Type the seat name below.");
        break;
        
      case "enter_responsibilities":
        if (option.value === "generate") {
          handleGenerateResponsibilities();
        } else if (option.value === "manual") {
          addUserMessage("I'll add them manually");
          addAssistantMessage(
            "Type a responsibility title and description separated by a colon. For example: 'Revenue Growth: Drive quarterly revenue targets'\n\nType 'done' when finished adding responsibilities."
          );
        } else if (option.value === "skip") {
          addUserMessage("Skip for now");
          showConfirmation();
        }
        break;
    }
  };

  const handleGenerateResponsibilities = async () => {
    addUserMessage("Generate responsibilities with AI");
    setIsGeneratingRoles(true);
    addAssistantMessage("Generating responsibilities for this seat...");
    
    try {
      const res = await apiRequest("POST", "/api/org-chart/ai/generate-responsibilities", {
        seatName: pendingSeat.title,
        parentSeatName: pendingSeat.parentSeatName,
      });
      const data = await res.json();
      
      if (data.responsibilities && data.responsibilities.length > 0) {
        setPendingSeat(prev => ({ ...prev, roles: data.responsibilities }));
        
        const rolesText = data.responsibilities
          .map((r: any, i: number) => `${i + 1}. ${r.title}: ${r.description}`)
          .join('\n');
        
        setMessages(prev => prev.slice(0, -1));
        
        addAssistantMessage(
          `Here are the AI-generated responsibilities for "${pendingSeat.title}":\n\n${rolesText}\n\nWould you like to use these, regenerate, or add your own?`,
          [
            { label: "Use these responsibilities", value: "accept", icon: "generate" },
            { label: "Regenerate", value: "regenerate", icon: "generate" },
            { label: "Add my own instead", value: "manual", icon: "manual" },
          ]
        );
      } else {
        setMessages(prev => prev.slice(0, -1));
        addAssistantMessage("I couldn't generate responsibilities. Would you like to try again or add them manually?", [
          { label: "Try again", value: "generate", icon: "generate" },
          { label: "Add manually", value: "manual", icon: "manual" },
          { label: "Skip for now", value: "skip" },
        ]);
      }
    } catch (error) {
      setMessages(prev => prev.slice(0, -1));
      addAssistantMessage("Failed to generate responsibilities. Would you like to try again or add them manually?", [
        { label: "Try again", value: "generate", icon: "generate" },
        { label: "Add manually", value: "manual", icon: "manual" },
        { label: "Skip for now", value: "skip" },
      ]);
    } finally {
      setIsGeneratingRoles(false);
    }
  };

  const handleAcceptOrRegenerateRoles = (option: ChatOption) => {
    if (option.value === "accept") {
      addUserMessage("Use these responsibilities");
      showConfirmation();
    } else if (option.value === "regenerate") {
      addUserMessage("Regenerate");
      handleGenerateResponsibilities();
    } else if (option.value === "manual") {
      addUserMessage("Add my own instead");
      setPendingSeat(prev => ({ ...prev, roles: [] }));
      addAssistantMessage(
        "Type a responsibility title and description separated by a colon. For example: 'Revenue Growth: Drive quarterly revenue targets'\n\nType 'done' when finished adding responsibilities."
      );
    }
  };

  const showConfirmation = () => {
    setFlowStep("confirm_create");
    const summary = [
      `Seat Name: ${pendingSeat.title}`,
      `Reports To: ${pendingSeat.parentSeatName || 'Top-level (no parent)'}`,
      `Owner: ${pendingSeat.assignedUserName || 'Not assigned'}`,
      `Responsibilities: ${pendingSeat.roles.length > 0 ? pendingSeat.roles.map(r => r.title).join(', ') : 'None'}`,
    ].join('\n');
    
    addAssistantMessage(
      `Here's a summary of the new seat:\n\n${summary}\n\nShall I create this seat?`,
      [
        { label: "Yes, create it", value: "confirm", icon: "generate" },
        { label: "Cancel", value: "cancel" },
      ]
    );
  };

  const handleConfirmCreate = (option: ChatOption) => {
    if (option.value === "confirm") {
      addUserMessage("Yes, create it");
      createSeatMutation.mutate({
        title: pendingSeat.title,
        companyId: user!.companyId,
        assignedUserId: pendingSeat.assignedUserId,
        parentSeatId: pendingSeat.parentSeatId,
        sortOrder: 0,
      });
    } else {
      addUserMessage("Cancel");
      addAssistantMessage("No problem! The seat creation has been cancelled. What would you like to do?");
      resetFlow();
    }
  };

  const sendToAI = async (message: string) => {
    setIsSending(true);
    try {
      const res = await apiRequest("POST", "/api/org-chart/ai/chat", {
        message,
        context: {
          previousMessages: messages.slice(-10).map(m => ({
            role: m.role,
            content: m.content,
          })),
        },
      });
      const data = await res.json();
      
      if (data.action?.type === "create_seat") {
        const newPendingSeat = {
          parentSeatId: data.action.parentSeatId || null,
          parentSeatName: allSeats.find(s => s.id === data.action.parentSeatId)?.title || null,
          assignedUserId: data.action.assignedUserId || null,
          assignedUserName: companyUsers.find(u => u.id === data.action.assignedUserId)?.name || null,
          title: data.action.title || "",
          roles: data.action.roles || [],
        };
        setPendingSeat(newPendingSeat);
        setFlowStep("confirm_create");
        
        const summary = [
          `Seat Name: ${newPendingSeat.title}`,
          `Reports To: ${newPendingSeat.parentSeatName || 'Top-level (no parent)'}`,
          `Owner: ${newPendingSeat.assignedUserName || 'Not assigned'}`,
          `Responsibilities: ${newPendingSeat.roles.length > 0 ? newPendingSeat.roles.map((r: any) => r.title).join(', ') : 'None'}`,
        ].join('\n');
        
        addAssistantMessage(
          `${cleanResponse(data.reply)}\n\nHere's a summary:\n\n${summary}\n\nShall I create this seat?`,
          [
            { label: "Yes, create it", value: "confirm", icon: "generate" },
            { label: "Cancel", value: "cancel" },
          ]
        );
      } else {
        addAssistantMessage(cleanResponse(data.reply));
      }
    } catch (error) {
      addAssistantMessage("Sorry, I encountered an error. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    
    addUserMessage(trimmed);
    setInput("");
    
    const lowerMessage = trimmed.toLowerCase();

    if (lowerMessage === "add seat" || lowerMessage === "add a seat" || lowerMessage === "add a new seat" || lowerMessage === "new seat" || lowerMessage === "create seat") {
      startAddSeatFlow();
      return;
    }

    if (flowStep === "enter_name") {
      setPendingSeat(prev => ({ ...prev, title: trimmed }));
      setFlowStep("enter_responsibilities");
      addAssistantMessage(
        `Great! The seat will be called "${trimmed}". Now, let's add roles and responsibilities. What would you like to do?`,
        [
          { label: "AI Generate Responsibilities", value: "generate", icon: "generate" },
          { label: "Add Manually", value: "manual", icon: "manual" },
          { label: "Skip for now", value: "skip" },
        ]
      );
      return;
    }

    if (flowStep === "enter_responsibilities" && lowerMessage !== "done") {
      const parts = trimmed.split(':');
      const roleTitle = parts[0]?.trim() || trimmed;
      const roleDesc = parts[1]?.trim() || "";
      
      setPendingSeat(prev => ({
        ...prev,
        roles: [...prev.roles, { title: roleTitle, description: roleDesc }],
      }));
      
      addAssistantMessage(
        `Added responsibility: "${roleTitle}"${roleDesc ? ` - ${roleDesc}` : ''}. Add another one or type 'done' to finish.`
      );
      return;
    }

    if (flowStep === "enter_responsibilities" && lowerMessage === "done") {
      showConfirmation();
      return;
    }

    if (flowStep !== "idle") {
      sendToAI(trimmed);
      return;
    }

    if (lowerMessage.includes("add") && lowerMessage.includes("seat")) {
      startAddSeatFlow();
      return;
    }

    sendToAI(trimmed);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClear = () => {
    setMessages([]);
    resetFlow();
  };

  if (!isOpen) return null;

  if (isMinimized) {
    return (
      <div className="fixed bottom-6 right-6 z-50">
        <Card className="w-80 shadow-2xl">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-t-lg">
            <div className="flex items-center space-x-2">
              <Bot className="h-5 w-5" />
              <CardTitle className="text-base">Chart Assistant</CardTitle>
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
                onClick={onClose}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="fixed bottom-0 right-0 left-0 md:bottom-6 md:right-6 md:left-auto z-50 w-full md:w-[420px] h-[100dvh] md:h-[600px] flex flex-col">
      <Card className="h-full shadow-2xl flex flex-col rounded-none md:rounded-lg border-2 border-blue-200 dark:border-blue-800">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-none md:rounded-t-lg">
          <div className="flex items-center space-x-2">
            <Bot className="h-5 w-5" />
            <CardTitle className="text-base">Chart Assistant</CardTitle>
          </div>
          <div className="flex items-center space-x-1">
            {messages.length > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-white hover:bg-white/20"
                onClick={handleClear}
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
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="flex-1 p-0 min-h-0 overflow-hidden">
          <ScrollArea className="h-full px-4 py-2" ref={scrollAreaRef}>
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-6 px-4">
                <Bot className="h-12 w-12 mb-3 text-blue-500/50" />
                <p className="text-sm font-medium mb-1">Accountability Chart Assistant</p>
                <p className="text-xs text-muted-foreground mb-4 text-center">
                  I can help you add seats, assign roles, and generate responsibilities for your org chart.
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {SUGGESTED_PROMPTS.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={idx}
                        onClick={() => {
                          addUserMessage(item.prompt);
                          if (item.prompt.toLowerCase().includes("add")) {
                            startAddSeatFlow();
                          } else {
                            sendToAI(item.prompt);
                          }
                        }}
                        disabled={isSending}
                        className={cn(
                          "px-3 py-1.5 rounded-full",
                          "bg-gradient-to-r from-blue-600 to-indigo-600 text-white",
                          "hover:from-blue-700 hover:to-indigo-700",
                          "active:scale-95 transition-all duration-150",
                          "flex items-center gap-1.5",
                          "disabled:opacity-50 disabled:cursor-not-allowed",
                          "text-xs font-medium"
                        )}
                      >
                        <Icon className="h-3 w-3" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-4 py-4">
                {messages.map((msg, idx) => (
                  <div key={idx}>
                    <div
                      className={cn(
                        "flex items-start space-x-2",
                        msg.role === "user" && "flex-row-reverse space-x-reverse"
                      )}
                    >
                      <Avatar className="h-8 w-8 flex-shrink-0">
                        <AvatarFallback
                          className={cn(
                            msg.role === "assistant"
                              ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white"
                              : "bg-primary text-primary-foreground"
                          )}
                        >
                          {msg.role === "assistant" ? <Bot className="h-4 w-4" /> : "U"}
                        </AvatarFallback>
                      </Avatar>
                      <div
                        className={cn(
                          "rounded-lg px-3 py-2 max-w-[85%] overflow-hidden",
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        )}
                      >
                        <p className="text-sm whitespace-pre-wrap break-words" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                          {msg.content}
                        </p>
                        {msg.timestamp && (
                          <p className="text-xs opacity-50 mt-1">
                            {new Date(msg.timestamp).toLocaleTimeString()}
                          </p>
                        )}
                      </div>
                    </div>

                    {msg.options && msg.options.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2 ml-10">
                        {msg.options.map((option, optIdx) => (
                          <button
                            key={optIdx}
                            onClick={() => {
                              if (flowStep === "select_parent" || flowStep === "select_owner" || flowStep === "enter_responsibilities") {
                                if (option.value === "accept" || option.value === "regenerate" || option.value === "manual") {
                                  handleAcceptOrRegenerateRoles(option);
                                } else {
                                  handleOptionSelect(option);
                                }
                              } else if (flowStep === "confirm_create") {
                                handleConfirmCreate(option);
                              }
                            }}
                            disabled={isSending || createSeatMutation.isPending}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-xs font-medium",
                              "border border-blue-200 dark:border-blue-700",
                              "bg-white dark:bg-gray-800",
                              "hover:bg-blue-50 dark:hover:bg-blue-900/30",
                              "hover:border-blue-400 dark:hover:border-blue-500",
                              "transition-all duration-150",
                              "flex items-center gap-1.5",
                              "disabled:opacity-50 disabled:cursor-not-allowed"
                            )}
                          >
                            {option.icon === "seat" && <ChevronRight className="h-3 w-3 text-blue-500" />}
                            {option.icon === "user" && <UserPlus className="h-3 w-3 text-green-500" />}
                            {option.icon === "generate" && <Sparkles className="h-3 w-3 text-purple-500" />}
                            {option.icon === "manual" && <Plus className="h-3 w-3 text-gray-500" />}
                            {option.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {(isSending || createSeatMutation.isPending || isGeneratingRoles) && (
                  <div className="flex items-start space-x-2">
                    <Avatar className="h-8 w-8 flex-shrink-0">
                      <AvatarFallback className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
                        <Bot className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="rounded-lg px-3 py-2 bg-muted">
                      <div className="flex items-center space-x-2">
                        <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                        <span className="text-sm text-muted-foreground">
                          {createSeatMutation.isPending ? "Creating seat..." : isGeneratingRoles ? "Generating responsibilities..." : "Thinking..."}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </ScrollArea>
        </CardContent>

        {flowStep !== "idle" && (
          <div className="px-4 py-1 border-t bg-blue-50 dark:bg-blue-900/20">
            <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
              <div className="flex items-center gap-1">
                {flowStep === "select_parent" && <><span className="font-semibold">Step 1/4:</span> Select Parent</>}
                {flowStep === "select_owner" && <><span className="font-semibold">Step 2/4:</span> Select Owner</>}
                {flowStep === "enter_name" && <><span className="font-semibold">Step 3/4:</span> Seat Name</>}
                {flowStep === "enter_responsibilities" && <><span className="font-semibold">Step 4/4:</span> Responsibilities</>}
                {flowStep === "confirm_create" && <><CheckCircle2 className="h-3 w-3" /> Confirm</>}
              </div>
              <button 
                onClick={() => { 
                  addAssistantMessage("Seat creation cancelled. What would you like to do?");
                  resetFlow(); 
                }}
                className="ml-auto text-xs text-muted-foreground hover:text-destructive"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <CardFooter className="p-4 border-t">
          <div className="flex w-full space-x-2">
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={
                flowStep === "enter_name" ? "Enter seat name..." :
                flowStep === "enter_responsibilities" ? "Title: Description (or type 'done')..." :
                "Type a message..."
              }
              disabled={isSending || createSeatMutation.isPending || isGeneratingRoles}
              className="flex-1"
            />
            <Button
              size="icon"
              onClick={handleSend}
              disabled={!input.trim() || isSending || createSeatMutation.isPending || isGeneratingRoles}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}