import { useState, useEffect, memo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CalendarIcon, CheckCircle, Clock, AlertCircle, Bug, RefreshCw, Target } from "lucide-react";
import { format } from "date-fns";
import { z } from "zod";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";

import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";

import {
  insertTodoSchema,
  insertIssueSchema,
  insertHeadlineSchema,
  insertGoalSchema,
  type InsertTodo,
  type InsertIssue,
  type InsertHeadline,
  type InsertGoal,
  type Team,
  type User,
} from "@shared/schema";

// Component types
type ItemType = "todo" | "issue" | "headline" | "goal";

export interface VoiceFormData {
  itemType?: ItemType;
  title?: string;
  description?: string;
  priority?: string;
  dueDate?: string | null;
  teamName?: string | null;
  assigneeName?: string | null;
}

interface UniversalNewItemDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (type: ItemType, item: any) => void;
  defaultType?: ItemType;
  selectedTeamId?: string;
  defaultAssigneeId?: string;
  initialFormData?: VoiceFormData;
}

// Form schemas for each type
const todoFormSchema = insertTodoSchema.extend({
  dueDate: z.date().optional().nullable(),
  teamId: z.string().min(1, "Team is required"),
  assigneeId: z.string().min(1, "Assignee is required"),
});

const issueFormSchema = insertIssueSchema.extend({
  dueDate: z.date().optional().nullable(),
  teamId: z.string().min(1, "Team is required"),
  assigneeId: z.string().min(1, "Assignee is required"),
  issueType: z.enum(["short_term", "long_term"]),
});

const headlineFormSchema = insertHeadlineSchema.extend({
  teamIds: z.array(z.string()).min(1, "At least one team must be selected"),
});

const goalFormSchema = insertGoalSchema.extend({
  dueDate: z.date().optional().nullable(),
  teamIds: z.array(z.string()).min(1, "At least one team must be selected"),
  assigneeId: z.string().optional(),
});

type TodoFormData = z.infer<typeof todoFormSchema>;
type IssueFormData = z.infer<typeof issueFormSchema>;
type HeadlineFormData = z.infer<typeof headlineFormSchema>;
type GoalFormData = z.infer<typeof goalFormSchema>;

// Type mapping for forms
type FormDataMap = {
  todo: TodoFormData;
  issue: IssueFormData;
  headline: HeadlineFormData;
  goal: GoalFormData;
};

const UniversalNewItemDialog = memo(({
  isOpen,
  onClose,
  onSuccess,
  defaultType = "todo",
  selectedTeamId,
  defaultAssigneeId,
  initialFormData,
}: UniversalNewItemDialogProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [itemType, setItemType] = useState<ItemType>(initialFormData?.itemType || defaultType);
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [selectedTime, setSelectedTime] = useState({ hours: "5", minutes: "00", period: "PM" });
  const [makeRecurring, setMakeRecurring] = useState(false);
  
  // Recurring configuration state
  const [recurringType, setRecurringType] = useState<"minute" | "hour" | "day" | "week" | "month" | "quarter" | "year">("day");
  const [recurringInterval, setRecurringInterval] = useState(1);
  const [creationStrategy, setCreationStrategy] = useState<"all_at_once" | "spawn_at_due_date">("spawn_at_due_date");
  const [weekdaysOnly, setWeekdaysOnly] = useState(false);
  const [recurringEndDate, setRecurringEndDate] = useState<Date | null>(null);

  // Fetch teams
  const { data: teams = [], isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
    enabled: isOpen,
  });

  // State to track if we've shown mismatch notifications
  const [shownTeamMismatch, setShownTeamMismatch] = useState(false);
  const [shownAssigneeMismatch, setShownAssigneeMismatch] = useState(false);

  // Tokenized fuzzy matching helper - extracts words and compares them
  const fuzzyMatchName = (searchName: string, targetName: string): boolean => {
    if (!searchName || !targetName) return false;
    
    // Normalize: lowercase, remove punctuation, split into words
    const normalize = (str: string) => 
      str.toLowerCase()
        .replace(/[^\w\s]/g, '') // Remove punctuation
        .split(/\s+/)
        .filter(word => word.length > 0);
    
    const searchTokens = normalize(searchName);
    const targetTokens = normalize(targetName);
    
    // Check if any search token matches any target token
    for (const searchWord of searchTokens) {
      for (const targetWord of targetTokens) {
        // Exact match or one contains the other (for partial names)
        if (searchWord === targetWord || 
            targetWord.includes(searchWord) || 
            searchWord.includes(targetWord)) {
          return true;
        }
      }
    }
    return false;
  };

  // Resolve team name to ID from voice input using fuzzy matching
  const { resolvedTeamId, teamMismatch } = (() => {
    if (initialFormData?.teamName && teams.length > 0) {
      // Try fuzzy token matching
      const matchedTeam = teams.find(t => fuzzyMatchName(initialFormData.teamName!, t.name));
      if (matchedTeam) return { resolvedTeamId: matchedTeam.id, teamMismatch: false };
      // Team name was provided but no match found
      return { resolvedTeamId: selectedTeamId || "", teamMismatch: true };
    }
    return { resolvedTeamId: selectedTeamId || "", teamMismatch: false };
  })();

  // Form setup based on current type
  const getDefaultValues = (): FormDataMap[ItemType] => {
    // Parse due date from initialFormData if provided
    const parsedDueDate = initialFormData?.dueDate ? new Date(initialFormData.dueDate) : null;
    
    const commonDefaults = {
      title: initialFormData?.title || "",
      description: initialFormData?.description || "",
      teamId: resolvedTeamId,
    };

    switch (itemType) {
      case "todo":
        return {
          ...commonDefaults,
          assigneeId: defaultAssigneeId || user?.id || "",
          createdBy: user?.id || "",
          priority: initialFormData?.priority || "3",
          status: "not_started",
          dueDate: parsedDueDate,
        } as TodoFormData;
      case "issue":
        return {
          ...commonDefaults,
          assigneeId: defaultAssigneeId || user?.id || "",
          reporterId: user?.id || "",
          createdBy: user?.id || "",
          priority: initialFormData?.priority || "3",
          status: "open",
          dueDate: parsedDueDate,
          issueType: "short_term",
        } as IssueFormData;
      case "headline":
        return {
          title: initialFormData?.title || "",
          description: initialFormData?.description || "",
          teamIds: selectedTeamId ? [selectedTeamId] : [],
          createdBy: user?.id || "",
          status: "active",
        } as HeadlineFormData;
      case "goal":
        return {
          title: initialFormData?.title || "",
          description: initialFormData?.description || "",
          teamIds: selectedTeamId ? [selectedTeamId] : [],
          assigneeId: defaultAssigneeId || user?.id || "",
          status: "on_track",
          priority: "personal",
          dueDate: parsedDueDate,
        } as GoalFormData;
    }
  };

  // Initialize form with proper resolver
  const form = useForm<FormDataMap[ItemType]>({
    resolver: zodResolver(
      itemType === "todo"
        ? todoFormSchema
        : itemType === "issue"
        ? issueFormSchema
        : itemType === "goal"
        ? goalFormSchema
        : headlineFormSchema
    ),
    defaultValues: getDefaultValues(),
  });

  // Get current team ID from form or prop (after form is initialized)
  const currentTeamId = form.watch("teamId") || selectedTeamId;
  
  // Fetch team members for the current team
  const { data: teamMembers = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/teams", currentTeamId, "members"],
    enabled: isOpen && !!currentTeamId,
  });

  // Reset form when type changes or dialog opens/closes
  useEffect(() => {
    if (isOpen) {
      // Use initialFormData type if provided, otherwise use defaultType
      const typeToUse = initialFormData?.itemType || defaultType;
      setItemType(typeToUse);
      form.reset(getDefaultValues());
      // Only pre-select team if it's not the "ALL" option
      if ((typeToUse === "headline" || typeToUse === "goal") && selectedTeamId && selectedTeamId !== "ALL") {
        setSelectedTeams([selectedTeamId]);
      }
    } else {
      form.reset();
      setSelectedTeams([]);
    }
  }, [isOpen, defaultType, selectedTeamId, initialFormData]);

  useEffect(() => {
    form.reset(getDefaultValues());
    if (itemType === "headline" || itemType === "goal") {
      // Only pre-select team if it's not the "ALL" option or if resolved from voice
      const teamIdToUse = resolvedTeamId || selectedTeamId;
      setSelectedTeams(teamIdToUse && teamIdToUse !== "ALL" ? [teamIdToUse] : []);
    }
  }, [itemType, resolvedTeamId]);

  // Re-resolve team when teams are loaded and we have voice data
  useEffect(() => {
    if (isOpen && initialFormData?.teamName && teams.length > 0 && resolvedTeamId) {
      form.setValue("teamId", resolvedTeamId);
      // Reset assignee mismatch flag so we can retry matching with correct team members
      setShownAssigneeMismatch(false);
      if (itemType === "headline" || itemType === "goal") {
        setSelectedTeams([resolvedTeamId]);
      }
    }
  }, [isOpen, teams.length, resolvedTeamId, initialFormData?.teamName]);

  // Show toast when voice-specified team could not be matched
  useEffect(() => {
    if (isOpen && teamMismatch && !shownTeamMismatch && initialFormData?.teamName) {
      toast({
        title: "Team not found",
        description: `Couldn't find team "${initialFormData.teamName}". Using current team instead.`,
        variant: "default",
      });
      setShownTeamMismatch(true);
    }
  }, [isOpen, teamMismatch, shownTeamMismatch, initialFormData?.teamName]);

  // Reset mismatch flags when dialog closes
  useEffect(() => {
    if (!isOpen) {
      setShownTeamMismatch(false);
      setShownAssigneeMismatch(false);
    }
  }, [isOpen]);

  // Update assignee when team changes and ensure current user is selected if they're a team member
  // Also resolve assignee name from voice input using fuzzy matching
  useEffect(() => {
    if (currentTeamId && teamMembers.length > 0 && (itemType === "todo" || itemType === "issue" || itemType === "goal")) {
      const currentAssignee = form.getValues("assigneeId");
      const isCurrentAssigneeInTeam = teamMembers.some(member => member.id === currentAssignee);
      
      // First check if there's a voice-provided assignee name to resolve
      if (initialFormData?.assigneeName) {
        // Use fuzzy token matching for assignee name
        const matchedMember = teamMembers.find(member => 
          member.name && fuzzyMatchName(initialFormData.assigneeName!, member.name)
        );
        if (matchedMember) {
          form.setValue("assigneeId", matchedMember.id);
          return; // Exit early if voice assignee was resolved
        } else if (!shownAssigneeMismatch) {
          // Assignee name was provided but no match found
          toast({
            title: "Person not found",
            description: `Couldn't find "${initialFormData.assigneeName}" on this team. Using default assignee.`,
            variant: "default",
          });
          setShownAssigneeMismatch(true);
        }
      }
      
      if (!isCurrentAssigneeInTeam) {
        // Priority: defaultAssigneeId > current user > first team member
        let defaultAssignee: string | undefined;
        
        if (defaultAssigneeId && teamMembers.some(member => member.id === defaultAssigneeId)) {
          defaultAssignee = defaultAssigneeId;
        } else {
          const userInTeam = teamMembers.find(member => member.id === user?.id);
          defaultAssignee = userInTeam ? user!.id : teamMembers[0]?.id;
        }
        
        if (defaultAssignee) {
          form.setValue("assigneeId", defaultAssignee);
        }
      }
    }
  }, [currentTeamId, teamMembers, itemType, user?.id, defaultAssigneeId, initialFormData?.assigneeName, shownAssigneeMismatch]);

  // Create mutations
  const createTodoMutation = useMutation({
    mutationFn: async (data: TodoFormData) => {
      const response = await apiRequest("POST", "/api/todos", data);
      return await response.json();
    },
    onSuccess: async (todo) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", todo.teamId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      
      // If makeRecurring is checked, create the recurring schedule directly
      if (makeRecurring) {
        try {
          const recurringData = {
            recurrenceType: recurringType === "day" ? "daily" : 
                           recurringType === "week" ? "weekly" :
                           recurringType === "month" ? "monthly" :
                           recurringType === "quarter" ? "quarterly" :
                           recurringType === "year" ? "yearly" :
                           recurringType,
            interval: recurringInterval,
            creationStrategy: creationStrategy,
            weekdaysOnly: recurringType === "day" ? weekdaysOnly : false,
            endDate: recurringEndDate?.toISOString() || null,
          };
          
          await apiRequest("POST", `/api/todos/${todo.id}/make-recurring`, recurringData);
          
          toast({
            title: "Success",
            description: `Todo created with ${recurringType}ly recurrence!`,
          });
        } catch (error: any) {
          toast({
            title: "Todo Created",
            description: "Todo created, but failed to set up recurrence. You can configure it later.",
            variant: "destructive",
          });
        }
      } else {
        toast({
          title: "Success",
          description: "Todo created successfully",
        });
      }
      
      onSuccess?.("todo", todo);
      handleClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create todo: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const createIssueMutation = useMutation({
    mutationFn: async (data: IssueFormData) => {
      const response = await apiRequest("POST", "/api/issues", data);
      return await response.json();
    },
    onSuccess: (issue) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue.teamId, "issues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users/assigned-issues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({
        title: "Success",
        description: "Issue created successfully",
      });
      onSuccess?.("issue", issue);
      handleClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create issue: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const createHeadlineMutation = useMutation({
    mutationFn: async (data: HeadlineFormData) => {
      const response = await apiRequest("POST", "/api/headlines", data);
      return await response.json();
    },
    onSuccess: (headline) => {
      queryClient.invalidateQueries({ queryKey: ["/api/headlines"] });
      toast({
        title: "Success",
        description: "Headline created successfully",
      });
      onSuccess?.("headline", headline);
      handleClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create headline: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const createGoalMutation = useMutation({
    mutationFn: async (data: GoalFormData) => {
      const response = await apiRequest("POST", "/api/goals", {
        ...data,
        teamIds: selectedTeams.length > 0 ? selectedTeams : data.teamIds
      });
      return await response.json();
    },
    onSuccess: (goal) => {
      // Invalidate goals queries for all associated teams
      const teamsToInvalidate = selectedTeams.length > 0 ? selectedTeams : [selectedTeamId].filter(Boolean);
      teamsToInvalidate.forEach(teamId => {
        queryClient.invalidateQueries({ queryKey: ["/api/teams", teamId, "goals"] });
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "goals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/goals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      
      toast({
        title: "Success",
        description: "Goal created successfully",
      });
      onSuccess?.("goal", goal);
      handleClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create goal: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const handleClose = () => {
    form.reset();
    setSelectedTeams([]);
    setMakeRecurring(false);
    setRecurringType("day");
    setRecurringInterval(1);
    setCreationStrategy("spawn_at_due_date");
    setWeekdaysOnly(false);
    setRecurringEndDate(null);
    onClose();
  };

  const handleSubmit = (data: FormDataMap[ItemType]) => {
    switch (itemType) {
      case "todo":
        createTodoMutation.mutate(data as TodoFormData);
        break;
      case "issue":
        createIssueMutation.mutate(data as IssueFormData);
        break;
      case "headline":
        createHeadlineMutation.mutate({
          ...data as HeadlineFormData,
          teamIds: selectedTeams,
        });
        break;
      case "goal":
        createGoalMutation.mutate({
          ...data as GoalFormData,
          teamIds: selectedTeams.length > 0 ? selectedTeams : (selectedTeamId ? [selectedTeamId] : []),
        });
        break;
    }
  };

  const isLoading = 
    createTodoMutation.isPending || 
    createIssueMutation.isPending || 
    createHeadlineMutation.isPending ||
    createGoalMutation.isPending;

  const getTypeIcon = (type: ItemType) => {
    switch (type) {
      case "todo":
        return <CheckCircle className="h-4 w-4" />;
      case "issue":
        return <Bug className="h-4 w-4" />;
      case "headline":
        return <AlertCircle className="h-4 w-4" />;
      case "goal":
        return <Target className="h-4 w-4" />;
    }
  };

  const getTypeColor = (type: ItemType) => {
    switch (type) {
      case "todo":
        return "text-green-600";
      case "issue":
        return "text-red-600";
      case "headline":
        return "text-blue-600";
      case "goal":
        return "text-purple-600";
    }
  };

  const getPriorityLabel = (value: string) => {
    const priorities = {
      "1": "Critical",
      "2": "High", 
      "3": "Medium",
      "4": "Low",
      "5": "Lowest",
    };
    return priorities[value as keyof typeof priorities] || "Medium";
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-universal-new-item">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {getTypeIcon(itemType)}
            <span className={getTypeColor(itemType)}>
              Create New {itemType.charAt(0).toUpperCase() + itemType.slice(1)}
            </span>
          </DialogTitle>
          <DialogDescription>
            Fill in the details below to create your new {itemType}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Type Selector */}
          <div>
            <label className="text-sm font-medium text-foreground mb-2 block">
              Item Type
            </label>
            <Select value={itemType} onValueChange={(value) => setItemType(value as ItemType)} data-testid="select-item-type">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todo" data-testid="option-todo">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    Todo
                  </div>
                </SelectItem>
                <SelectItem value="issue" data-testid="option-issue">
                  <div className="flex items-center gap-2">
                    <Bug className="h-4 w-4 text-red-600" />
                    Issue
                  </div>
                </SelectItem>
                <SelectItem value="headline" data-testid="option-headline">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-blue-600" />
                    Headline
                  </div>
                </SelectItem>
                <SelectItem value="goal" data-testid="option-goal">
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4 text-purple-600" />
                    Goal
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Form */}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
              {/* Common Fields */}
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title *</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={`Enter ${itemType} title...`}
                        data-testid="input-title"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder={`Add ${itemType} description...`}
                        rows={3}
                        data-testid="textarea-description"
                        {...field}
                        value={field.value || undefined}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Team Selection for Todo/Issue */}
              {(itemType === "todo" || itemType === "issue") && (
                <FormField
                  control={form.control}
                  name="teamId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Team *</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value || undefined}
                        data-testid="select-team"
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a team..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {teamsLoading ? (
                            <SelectItem value="loading-teams" disabled>
                              Loading teams...
                            </SelectItem>
                          ) : (
                            teams.map((team) => (
                              <SelectItem key={team.id} value={team.id} data-testid={`option-team-${team.id}`}>
                                {team.name}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {/* Teams Multi-Select for Headlines and Goals */}
              {(itemType === "headline" || itemType === "goal") && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    Teams *
                  </label>
                  <div className="space-y-2">
                    {teamsLoading ? (
                      <div className="text-sm text-muted-foreground">Loading teams...</div>
                    ) : (
                      teams.map((team) => (
                        <div key={team.id} className="flex items-center space-x-2">
                          <Checkbox
                            id={`team-${team.id}`}
                            checked={selectedTeams.includes(team.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedTeams([...selectedTeams, team.id]);
                              } else {
                                setSelectedTeams(selectedTeams.filter(id => id !== team.id));
                              }
                            }}
                            data-testid={`checkbox-team-${team.id}`}
                          />
                          <label
                            htmlFor={`team-${team.id}`}
                            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                          >
                            {team.name}
                          </label>
                        </div>
                      ))
                    )}
                  </div>
                  {selectedTeams.length === 0 && (
                    <p className="text-sm text-destructive">At least one team must be selected</p>
                  )}
                </div>
              )}

              {/* Assignee Selection for Todo/Issue */}
              {(itemType === "todo" || itemType === "issue") && (
                <FormField
                  control={form.control}
                  name="assigneeId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {itemType === "todo" ? "Assignee" : "Assigned To"}
                      </FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value || undefined}
                        data-testid="select-assignee"
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select assignee..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {usersLoading ? (
                            <SelectItem value="loading-users" disabled>
                              Loading users...
                            </SelectItem>
                          ) : (
                            teamMembers.map((teamMember) => (
                              <SelectItem 
                                key={teamMember.id} 
                                value={teamMember.id}
                                data-testid={`option-user-${teamMember.id}`}
                              >
                                {teamMember.name} {teamMember.id === user?.id && "(You)"}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {/* Priority for Todo/Issue */}
              {(itemType === "todo" || itemType === "issue") && (
                <FormField
                  control={form.control}
                  name="priority"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Priority</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value || "3"}
                        data-testid="select-priority"
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {["1", "2", "3", "4", "5"].map((priority) => (
                            <SelectItem 
                              key={priority} 
                              value={priority}
                              data-testid={`option-priority-${priority}`}
                            >
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant={
                                    priority === "1" ? "destructive" :
                                    priority === "2" ? "default" :
                                    priority === "3" ? "secondary" :
                                    "outline"
                                  }
                                >
                                  {getPriorityLabel(priority)}
                                </Badge>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {/* Issue Type for Issue only */}
              {itemType === "issue" && (
                <FormField
                  control={form.control}
                  name="issueType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Issue Type</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value || "short_term"}
                        data-testid="select-issue-type"
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="short_term" data-testid="option-issue-type-short-term">
                            Short Term
                          </SelectItem>
                          <SelectItem value="long_term" data-testid="option-issue-type-long-term">
                            Long Term
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {/* Status for Todo/Issue/Headline */}
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || (itemType === "todo" ? "not_started" : itemType === "issue" ? "open" : "active")}
                      data-testid="select-status"
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {itemType === "todo" && (
                          <>
                            <SelectItem value="not_started" data-testid="option-status-not-started">Not Started</SelectItem>
                            <SelectItem value="in_progress" data-testid="option-status-in-progress">In Progress</SelectItem>
                            <SelectItem value="completed" data-testid="option-status-completed">Completed</SelectItem>
                            <SelectItem value="on_hold" data-testid="option-status-on-hold">On Hold</SelectItem>
                            <SelectItem value="blocked" data-testid="option-status-blocked">Blocked</SelectItem>
                          </>
                        )}
                        {itemType === "issue" && (
                          <>
                            <SelectItem value="open" data-testid="option-status-open">Open</SelectItem>
                            <SelectItem value="in_progress" data-testid="option-status-in-progress">In Progress</SelectItem>
                            <SelectItem value="resolved" data-testid="option-status-resolved">Resolved</SelectItem>
                            <SelectItem value="cancelled" data-testid="option-status-cancelled">Cancelled</SelectItem>
                          </>
                        )}
                        {itemType === "headline" && (
                          <>
                            <SelectItem value="active" data-testid="option-status-active">Active</SelectItem>
                            <SelectItem value="done" data-testid="option-status-done">Done</SelectItem>
                            <SelectItem value="archived" data-testid="option-status-archived">Archived</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Due Date for Todo/Issue */}
              {(itemType === "todo" || itemType === "issue") && (
                <FormField
                  control={form.control}
                  name="dueDate"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Due Date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full pl-3 text-left font-normal",
                                !field.value && "text-muted-foreground"
                              )}
                              data-testid="button-due-date"
                            >
                              {field.value ? (
                                format(field.value, "PPP p")
                              ) : (
                                <span>Pick a date and time</span>
                              )}
                              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <div className="space-y-3">
                            <Calendar
                              mode="single"
                              selected={field.value || undefined}
                              onSelect={(date) => {
                                if (date) {
                                  // Combine date with selected time
                                  const combinedDateTime = new Date(date);
                                  let hours = parseInt(selectedTime.hours);
                                  if (selectedTime.period === "PM" && hours !== 12) {
                                    hours += 12;
                                  } else if (selectedTime.period === "AM" && hours === 12) {
                                    hours = 0;
                                  }
                                  combinedDateTime.setHours(hours, parseInt(selectedTime.minutes), 0, 0);
                                  field.onChange(combinedDateTime);
                                } else {
                                  field.onChange(null);
                                }
                              }}
                              disabled={(date) =>
                                date < new Date(new Date().setHours(0, 0, 0, 0))
                              }
                              initialFocus
                              data-testid="calendar-due-date"
                            />
                            
                            {/* Time Selection */}
                            <div className="px-3 pb-3 space-y-2 border-t">
                              <div className="text-sm font-medium">Time</div>
                              <div className="flex items-center space-x-2">
                                <Select 
                                  value={selectedTime.hours} 
                                  onValueChange={(value) => {
                                    setSelectedTime({...selectedTime, hours: value});
                                    if (field.value) {
                                      const date = new Date(field.value);
                                      let hours = parseInt(value);
                                      if (selectedTime.period === "PM" && hours !== 12) {
                                        hours += 12;
                                      } else if (selectedTime.period === "AM" && hours === 12) {
                                        hours = 0;
                                      }
                                      date.setHours(hours, parseInt(selectedTime.minutes), 0, 0);
                                      field.onChange(date);
                                    }
                                  }}
                                >
                                  <SelectTrigger className="w-16">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {Array.from({ length: 12 }, (_, i) => (
                                      <SelectItem key={i + 1} value={(i + 1).toString()}>
                                        {(i + 1).toString()}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <span className="text-muted-foreground">:</span>
                                <Select 
                                  value={selectedTime.minutes} 
                                  onValueChange={(value) => {
                                    setSelectedTime({...selectedTime, minutes: value});
                                    if (field.value) {
                                      const date = new Date(field.value);
                                      date.setMinutes(parseInt(value));
                                      field.onChange(date);
                                    }
                                  }}
                                >
                                  <SelectTrigger className="w-16">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {["00", "15", "30", "45"].map((minute) => (
                                      <SelectItem key={minute} value={minute}>
                                        {minute}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Select 
                                  value={selectedTime.period} 
                                  onValueChange={(value) => {
                                    setSelectedTime({...selectedTime, period: value});
                                    if (field.value) {
                                      const date = new Date(field.value);
                                      let hours = parseInt(selectedTime.hours);
                                      if (value === "PM" && hours !== 12) {
                                        hours += 12;
                                      } else if (value === "AM" && hours === 12) {
                                        hours = 0;
                                      }
                                      date.setHours(hours);
                                      field.onChange(date);
                                    }
                                  }}
                                >
                                  <SelectTrigger className="w-16">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="AM">AM</SelectItem>
                                    <SelectItem value="PM">PM</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                      <FormDescription>
                        Optional due date for this {itemType}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              
              {/* Make Recurring Checkbox for Todos */}
              {itemType === "todo" && form.watch("dueDate") && (
                <div className="space-y-4">
                  <div className="flex items-center space-x-2 p-3 bg-muted/50 rounded-lg">
                    <Checkbox 
                      id="makeRecurring"
                      checked={makeRecurring}
                      onCheckedChange={(checked) => setMakeRecurring(checked as boolean)}
                    />
                    <label
                      htmlFor="makeRecurring"
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 flex items-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Make this todo recurring
                    </label>
                  </div>
                  
                  {/* Recurring Configuration */}
                  {makeRecurring && (
                    <div className="space-y-4 p-4 border rounded-lg bg-background">
                      <h4 className="font-medium text-sm">Recurrence Configuration</h4>
                      
                      {/* Recurrence Type and Interval */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-2">
                          <label className="text-sm font-medium">Repeat every</label>
                          <div className="flex space-x-2">
                            <Input
                              type="number"
                              min="1"
                              max="999"
                              value={recurringInterval}
                              onChange={(e) => setRecurringInterval(Math.max(1, parseInt(e.target.value) || 1))}
                              className="w-20"
                            />
                            <Select value={recurringType} onValueChange={(value: any) => setRecurringType(value)}>
                              <SelectTrigger className="flex-1">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="minute">Minute(s)</SelectItem>
                                <SelectItem value="hour">Hour(s)</SelectItem>
                                <SelectItem value="day">Day(s)</SelectItem>
                                <SelectItem value="week">Week(s)</SelectItem>
                                <SelectItem value="month">Month(s)</SelectItem>
                                <SelectItem value="quarter">Quarter(s)</SelectItem>
                                <SelectItem value="year">Year(s)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        
                        {/* Weekdays Only for Daily */}
                        {recurringType === "day" && (
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Schedule</label>
                            <div className="flex items-center space-x-2">
                              <Checkbox 
                                id="weekdaysOnly"
                                checked={weekdaysOnly}
                                onCheckedChange={(checked) => setWeekdaysOnly(checked as boolean)}
                              />
                              <label htmlFor="weekdaysOnly" className="text-sm">
                                Weekdays only
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                      
                      {/* Creation Strategy */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Creation Strategy</label>
                        <Select value={creationStrategy} onValueChange={(value: any) => setCreationStrategy(value)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="spawn_at_due_date">Generate todos as they become due</SelectItem>
                            <SelectItem value="all_at_once">Create entire series now</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          {creationStrategy === "spawn_at_due_date" 
                            ? "Todos will be created automatically when they become due"
                            : "All recurring todos will be created immediately"
                          }
                        </p>
                      </div>
                      
                      {/* End Date */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium">
                          End Date {creationStrategy === "all_at_once" && (
                            <span className="text-red-500">*</span>
                          )}
                        </label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full pl-3 text-left font-normal",
                                !recurringEndDate && "text-muted-foreground"
                              )}
                            >
                              {recurringEndDate ? (
                                format(recurringEndDate, "PPP")
                              ) : (
                                <span>No end date</span>
                              )}
                              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={recurringEndDate || undefined}
                              onSelect={(date) => setRecurringEndDate(date || null)}
                              disabled={(date) => {
                                const today = new Date();
                                today.setHours(0, 0, 0, 0);
                                const dueDate = form.watch("dueDate");
                                return date < today || (dueDate ? date < new Date(dueDate) : false);
                              }}
                              initialFocus
                            />
                            {recurringEndDate && (
                              <div className="p-3 border-t">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setRecurringEndDate(null)}
                                  className="w-full"
                                >
                                  Clear End Date
                                </Button>
                              </div>
                            )}
                          </PopoverContent>
                        </Popover>
                        <p className="text-xs text-muted-foreground">
                          {creationStrategy === "all_at_once" 
                            ? "Required when creating entire series at once"
                            : "Leave empty to continue indefinitely"
                          }
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Footer */}
              <DialogFooter className="flex-col sm:flex-row gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  disabled={isLoading}
                  data-testid="button-cancel"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    isLoading || 
                    (itemType === "headline" && selectedTeams.length === 0) ||
                    (makeRecurring && creationStrategy === "all_at_once" && !recurringEndDate)
                  }
                  data-testid="button-create"
                >
                  {isLoading ? (
                    <>
                      <Clock className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    `Create ${itemType.charAt(0).toUpperCase() + itemType.slice(1)}`
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
});

UniversalNewItemDialog.displayName = "UniversalNewItemDialog";

export default UniversalNewItemDialog;