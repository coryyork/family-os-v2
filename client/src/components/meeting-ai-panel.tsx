import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { format, addDays, addWeeks } from "date-fns";
import {
  Bot,
  Loader2,
  Sparkles,
  Check,
  X,
  AlertTriangle,
  Lightbulb,
  ListTodo,
  MessageSquare,
  User,
  CalendarIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface AISuggestion {
  id: string;
  sessionId: string;
  type: "todo" | "issue" | "insight" | "follow_up" | "decision";
  title: string;
  description?: string;
  suggestedAssigneeName?: string;
  status: "pending" | "accepted" | "rejected" | "modified";
  priority?: string;
  confidence: number;
  createdAt: string;
}

interface MeetingSession {
  id: string;
  roomId: string;
  isActive: boolean;
  aiAssistantEnabled: boolean;
  roomTeamId?: string | null;
}

interface TeamMember {
  id: string;
  name: string;
  email?: string;
}

interface MeetingAIPanelProps {
  sessionId: string;
  roomId: string;
  isAIEnabled: boolean;
  isTogglingAI?: boolean;
  onToggleAI: (enable: boolean) => void;
  onClose: () => void;
  className?: string;
}

function getSuggestionIcon(type: AISuggestion["type"]) {
  switch (type) {
    case "todo":
      return <ListTodo className="h-4 w-4" />;
    case "issue":
      return <AlertTriangle className="h-4 w-4" />;
    case "insight":
      return <Lightbulb className="h-4 w-4" />;
    case "follow_up":
      return <MessageSquare className="h-4 w-4" />;
    case "decision":
      return <Check className="h-4 w-4" />;
    default:
      return <Sparkles className="h-4 w-4" />;
  }
}

function getSuggestionColor(type: AISuggestion["type"]) {
  switch (type) {
    case "todo":
      return "bg-blue-500";
    case "issue":
      return "bg-red-500";
    case "insight":
      return "bg-yellow-500";
    case "follow_up":
      return "bg-purple-500";
    case "decision":
      return "bg-green-500";
    default:
      return "bg-gray-500";
  }
}

export function MeetingAIPanel({
  sessionId,
  roomId,
  isAIEnabled,
  isTogglingAI = false,
  onToggleAI,
  onClose,
  className,
}: MeetingAIPanelProps) {
  const { toast } = useToast();
  const [editedTitles, setEditedTitles] = useState<Record<string, string>>({});
  const [selectedAssignees, setSelectedAssignees] = useState<Record<string, string>>({});
  const [selectedDueDates, setSelectedDueDates] = useState<Record<string, Date | undefined>>({});

  const { data: session } = useQuery<MeetingSession>({
    queryKey: ["/api/rooms", roomId, "meeting-session"],
    enabled: !!roomId,
    refetchInterval: 10000,
  });

  const { data: suggestions = [] } = useQuery<AISuggestion[]>({
    queryKey: ["/api/meeting-sessions", sessionId, "suggestions"],
    enabled: !!sessionId && isAIEnabled,
    refetchInterval: 5000,
  });

  const hasRoomTeamId = session?.roomTeamId !== undefined && session?.roomTeamId !== null;
  const isPersonalRoom = session?.roomTeamId === null;

  const { data: teamMembers = [], isLoading: teamMembersLoading } = useQuery<TeamMember[]>({
    queryKey: ["/api/teams", session?.roomTeamId, "members"],
    enabled: hasRoomTeamId,
  });

  const { data: companyUsers = [], isLoading: companyUsersLoading } = useQuery<TeamMember[]>({
    queryKey: ["/api/companies/users"],
    enabled: isPersonalRoom,
  });

  const availableAssignees = hasRoomTeamId
    ? teamMembers
    : isPersonalRoom
    ? companyUsers
    : [];
  const isAssigneesLoading =
    !session ||
    session.roomTeamId === undefined ||
    (hasRoomTeamId ? teamMembersLoading : companyUsersLoading);

  const acceptSuggestionMutation = useMutation({
    mutationFn: async ({
      suggestionId,
      modifiedTitle,
      assigneeId,
      dueDate,
    }: {
      suggestionId: string;
      modifiedTitle?: string;
      assigneeId?: string;
      dueDate?: string;
    }) => {
      return apiRequest("POST", `/api/meeting-suggestions/${suggestionId}/accept`, {
        modifiedTitle: modifiedTitle || undefined,
        assigneeId: assigneeId || undefined,
        dueDate: dueDate || undefined,
      });
    },
    onSuccess: (data: any, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["/api/meeting-sessions", sessionId, "suggestions"],
      });
      setEditedTitles((prev) => {
        const updated = { ...prev };
        delete updated[variables.suggestionId];
        return updated;
      });
      setSelectedAssignees((prev) => {
        const updated = { ...prev };
        delete updated[variables.suggestionId];
        return updated;
      });
      setSelectedDueDates((prev) => {
        const updated = { ...prev };
        delete updated[variables.suggestionId];
        return updated;
      });
      const itemType =
        data?.type === "todo" ? "to-do" : data?.type === "issue" ? "issue" : "item";
      toast({
        title: `${itemType.charAt(0).toUpperCase() + itemType.slice(1)} created`,
        description: "Added to Family OS",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to create item",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const rejectSuggestionMutation = useMutation({
    mutationFn: async ({ suggestionId }: { suggestionId: string }) => {
      return apiRequest("POST", `/api/meeting-suggestions/${suggestionId}/reject`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["/api/meeting-sessions", sessionId, "suggestions"],
      });
    },
  });

  const visibleSuggestions = suggestions.filter((s) => s.status !== "rejected");

  return (
    <motion.div
      initial={{ opacity: 0, y: "100%" }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: "100%" }}
      className={
        className ??
        "fixed sm:absolute inset-x-0 bottom-0 sm:inset-auto sm:top-16 sm:right-2 md:right-4 sm:bottom-24 w-full sm:w-72 md:w-80 max-h-[70vh] sm:max-h-none z-[60]"
      }
      data-testid="meeting-ai-panel"
    >
      <Card className="h-full flex flex-col bg-background/95 backdrop-blur shadow-xl border-2 rounded-b-none sm:rounded-b-lg rounded-t-2xl sm:rounded-t-lg">
        <CardHeader className="pb-2 px-3 sm:px-6 pt-3 sm:pt-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br ${
                  isAIEnabled
                    ? "from-blue-500 to-cyan-500"
                    : "from-gray-400 to-gray-500"
                } flex items-center justify-center`}
              >
                <Bot className="h-3 w-3 sm:h-4 sm:w-4 text-white" />
              </div>
              <div>
                <CardTitle className="text-xs sm:text-sm">Zero</CardTitle>
                <p className="text-[9px] sm:text-[10px] text-foreground/60">AI Assistant</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant={isAIEnabled ? "default" : "outline"}
                size="sm"
                onClick={() => onToggleAI(!isAIEnabled)}
                disabled={isTogglingAI}
                className="h-6 sm:h-7 text-[10px] sm:text-xs px-2 sm:px-3"
                data-testid="button-toggle-ai-listening"
              >
                {isTogglingAI ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : isAIEnabled ? (
                  <>
                    <Sparkles className="h-3 w-3 mr-1" />
                    <span className="hidden sm:inline">Active</span>
                    <span className="sm:hidden">On</span>
                  </>
                ) : (
                  "Enable"
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="h-6 w-6 sm:h-7 sm:w-7 p-0"
                data-testid="button-close-ai-panel"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
          {!isAIEnabled && (
            <p className="text-[10px] sm:text-xs text-foreground/70 mt-1">
              Enable Zero to listen and suggest action items during your meeting.
            </p>
          )}
        </CardHeader>
        <CardContent className="flex-1 overflow-hidden pt-0 px-3 sm:px-6 pb-3 sm:pb-6">
          {isAIEnabled ? (
            <ScrollArea className="h-full max-h-[60vh] sm:max-h-[60vh]">
              <div className="space-y-2">
                {visibleSuggestions.length === 0 ? (
                  <div className="text-center py-6 sm:py-8 text-foreground/70 text-xs sm:text-sm">
                    <Sparkles className="h-6 w-6 sm:h-8 sm:w-8 mx-auto mb-2 opacity-50" />
                    <p>Zero is listening...</p>
                    <p className="text-[10px] sm:text-xs mt-1">
                      Suggestions will appear here
                    </p>
                  </div>
                ) : (
                  visibleSuggestions.map((suggestion) => (
                    <motion.div
                      key={suggestion.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -100 }}
                      className={`rounded-xl border-2 shadow-sm overflow-hidden transition-all ${
                        suggestion.status === "pending"
                          ? "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 hover:border-primary/50"
                          : "bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-700"
                      }`}
                    >
                      <div
                        className={`px-4 py-2.5 flex items-center justify-between ${getSuggestionColor(
                          suggestion.type
                        )}`}
                      >
                        <div className="flex items-center gap-2">
                          <div className="text-white">{getSuggestionIcon(suggestion.type)}</div>
                          <span className="text-white font-medium text-sm capitalize">
                            {suggestion.type.replace("_", " ")}
                          </span>
                        </div>
                        {suggestion.priority && (
                          <Badge
                            variant="secondary"
                            className="text-xs bg-white/20 text-white border-white/30"
                          >
                            {suggestion.priority}
                          </Badge>
                        )}
                      </div>

                      <div className="p-4">
                        {suggestion.status === "pending" ? (
                          <input
                            type="text"
                            value={editedTitles[suggestion.id] ?? suggestion.title}
                            onChange={(e) =>
                              setEditedTitles((prev) => ({
                                ...prev,
                                [suggestion.id]: e.target.value,
                              }))
                            }
                            className="font-semibold text-base w-full bg-transparent border-b-2 border-dashed border-gray-300 dark:border-zinc-600 focus:border-primary focus:outline-none py-1 text-foreground"
                            data-testid={`input-suggestion-title-${suggestion.id}`}
                          />
                        ) : (
                          <p className="font-semibold text-base text-foreground">
                            {suggestion.title}
                          </p>
                        )}

                        {suggestion.description && (
                          <p className="text-sm text-muted-foreground mt-2 leading-relaxed line-clamp-2">
                            {suggestion.description}
                          </p>
                        )}

                        {suggestion.suggestedAssigneeName &&
                          !selectedAssignees[suggestion.id] && (
                            <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                              <User className="h-3 w-3" />
                              Suggested for:{" "}
                              <span className="font-medium">
                                {suggestion.suggestedAssigneeName}
                              </span>
                            </p>
                          )}

                        {suggestion.status === "pending" && suggestion.type === "todo" && (
                          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-zinc-800">
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-xs text-muted-foreground mb-1 block">
                                  Assign to
                                </label>
                                <Select
                                  value={selectedAssignees[suggestion.id] || ""}
                                  onValueChange={(value) =>
                                    setSelectedAssignees((prev) => ({
                                      ...prev,
                                      [suggestion.id]: value === "unassigned" ? "" : value,
                                    }))
                                  }
                                  disabled={isAssigneesLoading}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    {isAssigneesLoading ? (
                                      <span className="text-muted-foreground">Loading...</span>
                                    ) : (
                                      <SelectValue placeholder="Select person" />
                                    )}
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="unassigned">Unassigned</SelectItem>
                                    {availableAssignees.map((member) => (
                                      <SelectItem key={member.id} value={member.id}>
                                        {member.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>

                              <div>
                                <label className="text-xs text-muted-foreground mb-1 block">
                                  Due date
                                </label>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      className="h-8 w-full justify-start text-xs font-normal"
                                    >
                                      <CalendarIcon className="mr-1.5 h-3 w-3" />
                                      {selectedDueDates[suggestion.id]
                                        ? format(selectedDueDates[suggestion.id]!, "MMM d")
                                        : "Set date"}
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-0" align="start">
                                    <div className="p-2 border-b space-y-1">
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="w-full justify-start text-xs h-7"
                                        onClick={() =>
                                          setSelectedDueDates((prev) => ({
                                            ...prev,
                                            [suggestion.id]: new Date(),
                                          }))
                                        }
                                      >
                                        Today
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="w-full justify-start text-xs h-7"
                                        onClick={() =>
                                          setSelectedDueDates((prev) => ({
                                            ...prev,
                                            [suggestion.id]: addDays(new Date(), 1),
                                          }))
                                        }
                                      >
                                        Tomorrow
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="w-full justify-start text-xs h-7"
                                        onClick={() =>
                                          setSelectedDueDates((prev) => ({
                                            ...prev,
                                            [suggestion.id]: addWeeks(new Date(), 1),
                                          }))
                                        }
                                      >
                                        Next week
                                      </Button>
                                    </div>
                                    <Calendar
                                      mode="single"
                                      selected={selectedDueDates[suggestion.id]}
                                      onSelect={(date) =>
                                        setSelectedDueDates((prev) => ({
                                          ...prev,
                                          [suggestion.id]: date,
                                        }))
                                      }
                                      initialFocus
                                    />
                                  </PopoverContent>
                                </Popover>
                              </div>
                            </div>
                          </div>
                        )}

                        {suggestion.status === "pending" && suggestion.type === "issue" && (
                          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-zinc-800">
                            <div>
                              <label className="text-xs text-muted-foreground mb-1 block">
                                Assign to
                              </label>
                              <Select
                                value={selectedAssignees[suggestion.id] || ""}
                                onValueChange={(value) =>
                                  setSelectedAssignees((prev) => ({
                                    ...prev,
                                    [suggestion.id]: value === "unassigned" ? "" : value,
                                  }))
                                }
                                disabled={isAssigneesLoading}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  {isAssigneesLoading ? (
                                    <span className="text-muted-foreground">Loading...</span>
                                  ) : (
                                    <SelectValue placeholder="Select person" />
                                  )}
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="unassigned">Unassigned</SelectItem>
                                  {availableAssignees.map((member) => (
                                    <SelectItem key={member.id} value={member.id}>
                                      {member.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        )}
                      </div>

                      {suggestion.status === "pending" && (
                        <div className="px-4 py-3 bg-gray-50 dark:bg-zinc-800/50 flex justify-between items-center border-t border-gray-100 dark:border-zinc-800">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              rejectSuggestionMutation.mutate({ suggestionId: suggestion.id })
                            }
                            disabled={
                              rejectSuggestionMutation.isPending ||
                              acceptSuggestionMutation.isPending
                            }
                            data-testid={`button-reject-suggestion-${suggestion.id}`}
                          >
                            <X className="h-3.5 w-3.5 mr-1" />
                            Dismiss
                          </Button>
                          <Button
                            size="sm"
                            className="h-8 text-xs bg-primary hover:bg-primary/90"
                            onClick={() =>
                              acceptSuggestionMutation.mutate({
                                suggestionId: suggestion.id,
                                modifiedTitle: editedTitles[suggestion.id] || undefined,
                                assigneeId: selectedAssignees[suggestion.id] || undefined,
                                dueDate:
                                  selectedDueDates[suggestion.id]?.toISOString() || undefined,
                              })
                            }
                            disabled={
                              acceptSuggestionMutation.isPending ||
                              rejectSuggestionMutation.isPending
                            }
                            data-testid={`button-accept-suggestion-${suggestion.id}`}
                          >
                            {acceptSuggestionMutation.isPending ? (
                              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5 mr-1" />
                            )}
                            Add to Family OS
                          </Button>
                        </div>
                      )}

                      {suggestion.status === "accepted" && (
                        <div className="px-4 py-3 bg-green-100 dark:bg-green-900/30 flex justify-center">
                          <Badge className="text-xs bg-green-600 text-white">
                            <Check className="h-3 w-3 mr-1" />
                            Added to Family OS
                          </Badge>
                        </div>
                      )}
                    </motion.div>
                  ))
                )}
              </div>
            </ScrollArea>
          ) : (
            <div className="text-center py-8 text-foreground/70 text-sm">
              <Bot className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>Click "Enable" to start</p>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
