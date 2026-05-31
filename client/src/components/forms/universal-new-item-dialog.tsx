import { useState, useEffect, memo, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CalendarIcon, CheckCircle, Clock, AlertCircle, Bug, RefreshCw, Target, Mic, Loader2, ExternalLink } from "lucide-react";
import { useVoiceInput, type VoiceInputResult } from "@/hooks/use-voice-input";
import { format, addDays, nextMonday, setHours, setMinutes } from "date-fns";
import { z } from "zod";
import { useLocation } from "wouter";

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
  type GoalTemplate,
} from "@shared/schema";

// Component types
type ItemType = "todo" | "issue" | "headline" | "goal";

interface UniversalNewItemDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (type: ItemType, item: any) => void;
  defaultType?: ItemType;
  selectedTeamId?: string;
  defaultAssigneeId?: string;
  defaultMakeRecurring?: boolean;
  companyId?: string;
}

// Form schemas for each type
const todoFormSchema = insertTodoSchema.extend({
  dueDate: z.date().optional().nullable(),
  teamId: z.string().min(1, "Team is required"),
  assigneeId: z.string().optional(), // Optional because we use selectedAssignees state for multi-select
});

const issueFormSchema = insertIssueSchema.extend({
  dueDate: z.date().optional().nullable(),
  teamId: z.string().min(1, "Team is required"),
  assigneeId: z.string().min(1, "Assignee is required"),
  issueType: z.enum(["short_term", "long_term"]),
  priority: z.enum(["1", "2", "3", "4", "5"]).optional().or(z.literal("")),
});

const headlineFormSchema = insertHeadlineSchema.extend({
  teamIds: z.array(z.string()).min(1, "At least one team must be selected"),
});

const goalFormSchema = insertGoalSchema.extend({
  dueDate: z.date().optional().nullable(),
  teamIds: z.array(z.string()).min(1, "At least one team must be selected"),
  assigneeId: z.string().optional(),
  status: z.preprocess(
    (val) => (!val || val === "" ? "on_track" : val),
    z.enum(["on_track", "off_track", "completed", "failed", "cancelled", "archived"])
  ),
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
  defaultMakeRecurring = false,
  companyId,
}: UniversalNewItemDialogProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [itemType, setItemType] = useState<ItemType>(defaultType);
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
  const [selectedTime, setSelectedTime] = useState({ hours: "5", minutes: "00", period: "PM" });
  const [makeRecurring, setMakeRecurring] = useState(defaultMakeRecurring);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const [dialogOpenedAt, setDialogOpenedAt] = useState<Date | null>(null);
  const [openAfterCreate, setOpenAfterCreate] = useState(false);
  
  const { isRecording, isProcessing, error: voiceError, startRecording, stopRecording, cancelRecording } = useVoiceInput();
  
  const handleVoiceResult = (result: VoiceInputResult | null) => {
    if (!result) return;
    
    const { parsedData } = result;
    
    if (parsedData.title) {
      form.setValue("title", parsedData.title);
    }
    if (parsedData.description) {
      form.setValue("description", parsedData.description);
    }
    if (parsedData.itemType && ["todo", "issue", "headline", "goal"].includes(parsedData.itemType)) {
      setItemType(parsedData.itemType as ItemType);
    }
    if (parsedData.priority && (itemType === "todo" || itemType === "issue")) {
      form.setValue("priority", parsedData.priority);
    }
    if (parsedData.dueDate) {
      try {
        const dueDate = new Date(parsedData.dueDate);
        if (!isNaN(dueDate.getTime())) {
          form.setValue("dueDate", dueDate);
        }
      } catch (e) {
        console.error("Failed to parse due date:", e);
      }
    }
    
    toast({
      title: "Voice input processed",
      description: `Captured: "${parsedData.title}"`,
    });
  };
  
  const handleMicMouseDown = async () => {
    await startRecording();
  };
  
  const handleMicMouseUp = async () => {
    const result = await stopRecording();
    handleVoiceResult(result);
  };
  
  const handleMicMouseLeave = () => {
    if (isRecording) {
      cancelRecording();
    }
  };
  
  // Recurring configuration state
  const [recurringType, setRecurringType] = useState<"minute" | "hour" | "day" | "week" | "month" | "quarter" | "year">("day");
  const [recurringInterval, setRecurringInterval] = useState(1);
  const [creationStrategy, setCreationStrategy] = useState<"all_at_once" | "spawn_at_due_date">("spawn_at_due_date");
  const [weekdaysOnly, setWeekdaysOnly] = useState(false);
  const [recurringEndDate, setRecurringEndDate] = useState<Date | null>(null);

  // Goal template state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  // Fetch goal templates when item type is goal - filter by selected teams
  const { data: goalTemplates = [] } = useQuery<GoalTemplate[]>({
    queryKey: ["/api/goal-templates", { teamIds: selectedTeams.join(',') }],
    queryFn: async () => {
      // Only fetch templates for selected teams
      if (selectedTeams.length === 0) return [];
      const res = await fetch(`/api/goal-templates?teamIds=${selectedTeams.join(',')}`);
      if (!res.ok) throw new Error('Failed to fetch templates');
      return res.json();
    },
    enabled: itemType === "goal" && isOpen && selectedTeams.length > 0,
  });

  // Handle template selection - apply template values to form
  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplateId(templateId);
    if (!templateId) return;
    
    const template = goalTemplates.find(t => t.id === templateId);
    if (template) {
      // Apply template values to the form
      form.setValue("title", template.name);
      if (template.description) {
        form.setValue("description", template.description);
      }
      if (template.priority) {
        form.setValue("priority", template.priority);
      }
      if (template.defaultDurationDays) {
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + template.defaultDurationDays);
        form.setValue("dueDate", dueDate);
      }
      toast({
        title: "Template Applied",
        description: `"${template.name}" template has been applied. You can modify the values as needed.`,
      });
    }
  };

  // Reset makeRecurring when dialog opens with defaultMakeRecurring prop
  useEffect(() => {
    if (isOpen) {
      setMakeRecurring(defaultMakeRecurring);
    }
  }, [isOpen, defaultMakeRecurring]);

  // Fetch teams - if companyId is provided, scope to that org
  const teamsQueryKey = companyId ? ["/api/teams", { companyId }] : ["/api/teams"];
  const teamsQueryUrl = companyId ? `/api/teams?companyId=${encodeURIComponent(companyId)}` : "/api/teams";
  const { data: teams = [], isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: teamsQueryKey,
    queryFn: async () => {
      const res = await fetch(teamsQueryUrl, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch teams");
      return res.json();
    },
    enabled: isOpen,
  });

  // For headline creation, fetch all company teams so any user can post to any team.
  // Scope to the chosen org when creating cross-org from the header "+" menu.
  const companyTeamsQueryKey = companyId
    ? ["/api/teams/company-teams", { companyId }]
    : ["/api/teams/company-teams"];
  const companyTeamsQueryUrl = companyId
    ? `/api/teams/company-teams?companyId=${encodeURIComponent(companyId)}`
    : "/api/teams/company-teams";
  const { data: allCompanyTeams = [], isLoading: allCompanyTeamsLoading } = useQuery<Team[]>({
    queryKey: companyTeamsQueryKey,
    queryFn: async () => {
      const res = await fetch(companyTeamsQueryUrl, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch teams");
      return res.json();
    },
    enabled: isOpen && itemType === "headline",
  });

  // Form setup based on current type
  const getDefaultValues = (
    typeOverride?: ItemType,
    openedAtOverride?: Date | null,
  ): FormDataMap[ItemType] => {
    const effectiveType = typeOverride ?? itemType;
    // Get default team: use selectedTeamId if it's a valid team (not "ALL"), otherwise use first available team
    const defaultTeamId = (selectedTeamId && selectedTeamId !== "ALL") ? selectedTeamId : (teams.length > 0 ? teams[0].id : "");
    // Use the time the dialog was opened as default due date
    const defaultDueDate = (openedAtOverride ?? dialogOpenedAt) || new Date();
    
    const commonDefaults = {
      title: "",
      description: "",
      teamId: defaultTeamId,
    };

    switch (effectiveType) {
      case "todo":
        return {
          ...commonDefaults,
          assigneeId: defaultAssigneeId || user?.id || "",
          createdBy: user?.id || "",
          priority: "3",
          status: "not_started",
          dueDate: defaultDueDate,
        } as TodoFormData;
      case "issue":
        return {
          ...commonDefaults,
          assigneeId: defaultAssigneeId || user?.id || "",
          reporterId: user?.id || "",
          createdBy: user?.id || "",
          priority: "",
          status: "open",
          dueDate: null,
          issueType: "short_term",
        } as IssueFormData;
      case "headline":
        // Handle "ALL" team selection - use first team as default instead
        const headlineTeamId = selectedTeamId && selectedTeamId !== "ALL" ? selectedTeamId : null;
        return {
          title: "",
          description: "",
          teamIds: headlineTeamId ? [headlineTeamId] : (teams.length > 0 ? [teams[0].id] : []),
          createdBy: user?.id || "",
          status: "active",
        } as HeadlineFormData;
      case "goal":
        // Handle "ALL" team selection - use first team as default instead
        const validTeamId = selectedTeamId && selectedTeamId !== "ALL" ? selectedTeamId : null;
        const goalTeamIds = validTeamId ? [validTeamId] : (teams.length > 0 ? [teams[0].id] : []);
        return {
          title: "",
          description: "",
          teamIds: goalTeamIds,
          assigneeId: defaultAssigneeId || user?.id || "",
          status: "on_track",
          priority: "personal",
          dueDate: defaultDueDate,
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
  const watchedTeamId = form.watch("teamId");
  const currentTeamId = watchedTeamId || selectedTeamId;

  // For single-team items (todo/issue), block submission until a valid team from
  // the loaded (possibly org-scoped) list is selected, so items never land with
  // an empty/stale teamId — especially when creating cross-org from the header.
  const singleTeamNotReady =
    (itemType === "todo" || itemType === "issue") &&
    (teamsLoading || !watchedTeamId || !teams.some((t) => t.id === watchedTeamId));
  
  // Fetch team members for the current team
  const { data: teamMembers = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/teams", currentTeamId, "members"],
    enabled: isOpen && !!currentTeamId,
  });

  // Lifecycle: initialize defaults on open, clean up on close.
  // NOTE: this effect intentionally does NOT depend on `teams` so that the
  // asynchronous arrival of the teams list never re-runs it (which would wipe
  // out anything the user has already started typing). Team-dependent defaults
  // are applied separately in the effect below, field-by-field.
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      // --- Dialog just transitioned to open: establish a fresh baseline ---
      wasOpenRef.current = true;
      // Capture the time when dialog is opened for default due date
      const openTime = new Date();
      setDialogOpenedAt(openTime);
      setItemType(defaultType);
      // Explicitly reset the form to fresh defaults for THIS open session, so
      // reopening never restores stale values from a prior session (RHF's
      // internal defaultValues can be mutated by reset() calls during
      // item-type switching). This runs exactly once per open (guarded by
      // wasOpenRef) and does NOT depend on `teams`, so the async teams load
      // cannot re-trigger it and wipe in-progress typing.
      form.reset(getDefaultValues(defaultType, openTime));
      // Seed the multi-team selection for headline/goal from any teams already
      // available; the teams-load effect below fills it in if teams arrive later.
      if (defaultType === "headline" || defaultType === "goal") {
        const teamPool = defaultType === "headline" ? allCompanyTeams : teams;
        if (selectedTeamId && selectedTeamId !== "ALL") {
          setSelectedTeams([selectedTeamId]);
        } else if (teamPool.length > 0) {
          setSelectedTeams([teamPool[0].id]);
        } else {
          setSelectedTeams([]);
        }
      } else {
        setSelectedTeams([]);
      }
      setSelectedAssignees([]);
      setSelectedTemplateId("");
      // Focus the title input after a short delay to ensure the dialog is rendered
      setTimeout(() => {
        titleInputRef.current?.focus();
      }, 100);
    } else if (!isOpen && wasOpenRef.current) {
      // --- Dialog just closed: clean up ---
      wasOpenRef.current = false;
      form.reset();
      setSelectedTeams([]);
      setSelectedAssignees([]);
      setSelectedTemplateId("");
      setDialogOpenedAt(null);
    }
  }, [isOpen, defaultType]);

  // Apply team-dependent defaults once the teams list finishes loading.
  // Runs after the dialog is open (and whenever the teams data or item type
  // changes). Updates fields non-destructively — no full form.reset(), so it
  // never races against in-progress typing — while still validating the current
  // selection against the loaded, possibly org-scoped, teams. This guarantees a
  // valid teamId for cross-org creation without wiping a partially filled form.
  useEffect(() => {
    if (!isOpen || !dialogOpenedAt) return;

    if (itemType === "todo" || itemType === "issue") {
      if (teams.length === 0) return;
      // Fix the team field only if it's empty or not valid for this org.
      const currentTeamId = form.getValues("teamId");
      const isValid = !!currentTeamId && teams.some((t) => t.id === currentTeamId);
      if (!isValid) {
        const fallback =
          selectedTeamId && selectedTeamId !== "ALL" && teams.some((t) => t.id === selectedTeamId)
            ? selectedTeamId
            : teams[0].id;
        form.setValue("teamId", fallback, { shouldValidate: true });
      }
    } else {
      // headline pulls from allCompanyTeams, goal from the org-scoped teams.
      const teamPool = itemType === "headline" ? allCompanyTeams : teams;
      if (teamPool.length === 0) return;
      // Only populate if the current selection has no valid team for this org.
      setSelectedTeams((prev) => {
        const hasValid = prev.some((id) => teamPool.some((t) => t.id === id));
        if (hasValid) return prev;
        if (
          selectedTeamId &&
          selectedTeamId !== "ALL" &&
          teamPool.some((t) => t.id === selectedTeamId)
        ) {
          return [selectedTeamId];
        }
        return [teamPool[0].id];
      });
    }
  }, [teams, allCompanyTeams, dialogOpenedAt, isOpen, itemType, selectedTeamId]);

  useEffect(() => {
    // Preserve user-entered values when switching item types
    const currentValues = form.getValues();
    const newDefaults = getDefaultValues();
    
    // Only preserve values that are defined/non-empty to avoid overwriting defaults with undefined
    const preservedValues: Partial<typeof newDefaults> = {};
    if (currentValues.title) preservedValues.title = currentValues.title;
    if (currentValues.description) preservedValues.description = currentValues.description;
    if (currentValues.teamId) preservedValues.teamId = currentValues.teamId;
    if (currentValues.assigneeId) preservedValues.assigneeId = currentValues.assigneeId;
    
    form.reset({
      ...newDefaults,
      ...preservedValues,
    });
    
    if (itemType === "headline" || itemType === "goal") {
      // Pre-select team - use selected team if valid, otherwise use first available team
      if (selectedTeamId && selectedTeamId !== "ALL") {
        setSelectedTeams([selectedTeamId]);
      } else if (teams.length > 0) {
        setSelectedTeams([teams[0].id]);
      } else {
        setSelectedTeams([]);
      }
    }
    // Intentionally keyed only on `itemType` (not `teams`): this effect handles
    // item-type switching and must NOT re-run when the teams list loads, which
    // would reset the form and clobber in-progress input. Teams-load defaults
    // are applied non-destructively in the effect above.
  }, [itemType]);

  // Update assignee when team changes and ensure current user is selected if they're a team member
  useEffect(() => {
    if (currentTeamId && teamMembers.length > 0 && (itemType === "todo" || itemType === "issue" || itemType === "goal")) {
      const currentAssignee = form.getValues("assigneeId");
      const isCurrentAssigneeInTeam = teamMembers.some(member => member.id === currentAssignee);
      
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
  }, [currentTeamId, teamMembers, itemType, user?.id, defaultAssigneeId]);

  // Auto-select current user for todo assignees when team members load
  useEffect(() => {
    if (itemType === "todo" && teamMembers.length > 0 && selectedAssignees.length === 0 && isOpen) {
      // Auto-select current user if they're in the team, or defaultAssigneeId if provided
      if (defaultAssigneeId && teamMembers.some(m => m.id === defaultAssigneeId)) {
        setSelectedAssignees([defaultAssigneeId]);
      } else if (user?.id && teamMembers.some(m => m.id === user.id)) {
        setSelectedAssignees([user.id]);
      }
    }
  }, [itemType, teamMembers, user?.id, defaultAssigneeId, isOpen, selectedAssignees.length]);

  // Create mutations
  const createTodoMutation = useMutation({
    mutationFn: async (data: TodoFormData) => {
      const response = await apiRequest("POST", "/api/todos", companyId ? { ...data, companyId } : data);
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
      
      // If openAfterCreate is set, navigate to the todo details page
      if (openAfterCreate) {
        setLocation(`/todos/${todo.id}`);
        handleClose();
      } else {
        handleClose();
      }
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create todo: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  // Bulk create todos for multiple assignees
  const bulkCreateTodoMutation = useMutation({
    mutationFn: async (data: { assigneeIds: string[]; todoData: Omit<TodoFormData, 'assigneeId'> }) => {
      const response = await apiRequest("POST", "/api/todos/bulk", {
        ...data.todoData,
        assigneeIds: data.assigneeIds,
        ...(companyId ? { companyId } : {}),
      });
      return await response.json();
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      
      toast({
        title: "Success",
        description: `Created ${result.count} todos for ${result.count} team members`,
      });
      
      onSuccess?.("todo", result.todos[0]);
      setSelectedAssignees([]);
      handleClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create todos: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const createIssueMutation = useMutation({
    mutationFn: async (data: IssueFormData) => {
      const response = await apiRequest("POST", "/api/issues", companyId ? { ...data, companyId } : data);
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
      
      // If openAfterCreate is set, navigate to the issue details page
      if (openAfterCreate) {
        setLocation(`/issues/${issue.id}`);
        handleClose();
      } else {
        handleClose();
      }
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
      const response = await apiRequest("POST", "/api/headlines", companyId ? { ...data, companyId } : data);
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
        teamIds: selectedTeams.length > 0 ? selectedTeams : data.teamIds,
        ...(companyId ? { companyId } : {}),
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
      
      // If openAfterCreate is set, navigate to the goal details page
      if (openAfterCreate) {
        setLocation(`/goals/${goal.id}`);
        handleClose();
      } else {
        handleClose();
      }
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create goal: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  // Clone goal mutation for templates with backing goals
  const cloneGoalMutation = useMutation({
    mutationFn: async ({ sourceGoalId, data }: { sourceGoalId: string; data: GoalFormData }) => {
      const response = await apiRequest("POST", `/api/goals/${sourceGoalId}/clone`, {
        title: data.title,
        teamIds: selectedTeams.length > 0 ? selectedTeams : data.teamIds,
        assigneeId: data.assigneeId,
        startDate: data.startDate,
        dueDate: data.dueDate,
        ...(companyId ? { companyId } : {}),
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
        description: "Goal created from template with all milestones, todos, and issues",
      });
      onSuccess?.("goal", goal);
      
      // If openAfterCreate is set, navigate to the goal details page
      if (openAfterCreate) {
        setLocation(`/goals/${goal.id}`);
        handleClose();
      } else {
        handleClose();
      }
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to create goal from template: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const handleClose = () => {
    form.reset();
    setSelectedTeams([]);
    setSelectedAssignees([]);
    setSelectedTemplateId("");
    setMakeRecurring(false);
    setRecurringType("day");
    setRecurringInterval(1);
    setCreationStrategy("spawn_at_due_date");
    setWeekdaysOnly(false);
    setRecurringEndDate(null);
    setOpenAfterCreate(false);
    onClose();
  };
  
  const handleCreateAndOpen = () => {
    setOpenAfterCreate(true);
    form.handleSubmit(handleSubmit)();
  };
  
  const handleRegularSubmit = (data: FormDataMap[ItemType]) => {
    // Ensure openAfterCreate is false for regular submit
    setOpenAfterCreate(false);
    handleSubmit(data);
  };

  const handleSubmit = (data: FormDataMap[ItemType]) => {
    switch (itemType) {
      case "todo":
        // Validate at least one assignee is selected
        if (selectedAssignees.length === 0) {
          toast({
            title: "Assignee Required",
            description: "Please select at least one assignee for this todo.",
            variant: "destructive",
          });
          return;
        }
        // Use bulk creation if multiple assignees are selected
        if (selectedAssignees.length > 1) {
          const { assigneeId, ...todoData } = data as TodoFormData;
          bulkCreateTodoMutation.mutate({
            assigneeIds: selectedAssignees,
            todoData,
          });
        } else {
          // Single assignee - use normal creation
          const todoData = data as TodoFormData;
          // If one assignee selected via multi-select, use that instead of form value
          if (selectedAssignees.length === 1) {
            todoData.assigneeId = selectedAssignees[0];
          }
          createTodoMutation.mutate(todoData);
        }
        break;
      case "issue":
        const issueData = { ...(data as IssueFormData) };
        if (!issueData.priority) {
          issueData.priority = undefined as any;
        }
        createIssueMutation.mutate(issueData);
        break;
      case "headline":
        createHeadlineMutation.mutate({
          ...data as HeadlineFormData,
          teamIds: selectedTeams,
        });
        break;
      case "goal":
        // Check if a template with a backing goal is selected
        const selectedTemplate = goalTemplates.find(t => t.id === selectedTemplateId);
        if (selectedTemplate?.goalId) {
          // Clone the template's backing goal instead of creating from scratch
          cloneGoalMutation.mutate({
            sourceGoalId: selectedTemplate.goalId,
            data: {
              ...data as GoalFormData,
              teamIds: selectedTeams.length > 0 ? selectedTeams : (selectedTeamId ? [selectedTeamId] : []),
            },
          });
        } else {
          // Create goal from scratch (no template or template without backing goal)
          createGoalMutation.mutate({
            ...data as GoalFormData,
            teamIds: selectedTeams.length > 0 ? selectedTeams : (selectedTeamId ? [selectedTeamId] : []),
          });
        }
        break;
    }
  };

  const isLoading = 
    createTodoMutation.isPending || 
    bulkCreateTodoMutation.isPending ||
    createIssueMutation.isPending || 
    createHeadlineMutation.isPending ||
    createGoalMutation.isPending ||
    cloneGoalMutation.isPending;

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
      "5": "Critical",
      "4": "High", 
      "3": "Medium",
      "2": "Low",
      "1": "Lowest",
    };
    return priorities[value as keyof typeof priorities] || "Medium";
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent 
        className="max-w-2xl max-h-[90vh] overflow-y-auto transition-all duration-300 ease-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:slide-in-from-bottom-4" 
        data-testid="dialog-universal-new-item"
      >
        <DialogHeader>
          <div className="flex items-center justify-between pr-8">
            <DialogTitle className="flex items-center gap-2">
              {getTypeIcon(itemType)}
              <span className={getTypeColor(itemType)}>
                Create New {itemType.charAt(0).toUpperCase() + itemType.slice(1)}
              </span>
            </DialogTitle>
            <Button
              type="button"
              variant={isRecording ? "destructive" : "outline"}
              size="icon"
              className={cn(
                "relative transition-all",
                isRecording && "animate-pulse ring-2 ring-red-500",
                isProcessing && "opacity-75"
              )}
              onMouseDown={handleMicMouseDown}
              onMouseUp={handleMicMouseUp}
              onMouseLeave={handleMicMouseLeave}
              onTouchStart={handleMicMouseDown}
              onTouchEnd={handleMicMouseUp}
              disabled={isProcessing}
              data-testid="button-voice-input"
              title="Hold to speak"
            >
              {isProcessing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mic className={cn("h-4 w-4", isRecording && "text-white")} />
              )}
              {isRecording && (
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
              )}
            </Button>
          </div>
          <DialogDescription>
            Fill in the details below to create your new {itemType}.
            {voiceError && (
              <span className="block text-red-500 text-sm mt-1">{voiceError}</span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Form */}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleRegularSubmit)} className="space-y-4">
              {/* Title Field - First for immediate typing */}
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
                        ref={(el) => {
                          field.ref(el);
                          titleInputRef.current = el;
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Type Selector - Second field */}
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
                    {(itemType === "headline" ? allCompanyTeamsLoading : teamsLoading) ? (
                      <div className="text-sm text-muted-foreground">Loading teams...</div>
                    ) : (() => {
                      const teamList = itemType === "headline" ? allCompanyTeams : teams;
                      return (
                        <>
                          {/* All Teams option */}
                          <div className="flex items-center space-x-2 pb-1 border-b border-border mb-1">
                            <Checkbox
                              id="team-all"
                              checked={teamList.length > 0 && selectedTeams.length === teamList.length}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedTeams(teamList.map(t => t.id));
                                } else {
                                  setSelectedTeams([]);
                                }
                              }}
                              data-testid="checkbox-team-all"
                            />
                            <label
                              htmlFor="team-all"
                              className="text-sm font-semibold leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                            >
                              All Teams
                            </label>
                          </div>
                          {teamList.map((team) => (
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
                          ))}
                        </>
                      );
                    })()}
                  </div>
                  {selectedTeams.length === 0 && (
                    <p className="text-sm text-destructive">At least one team must be selected</p>
                  )}
                </div>
              )}

              {/* Goal Template Selector - shows after team selection */}
              {itemType === "goal" && selectedTeams.length > 0 && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    Apply Template (Optional)
                  </label>
                  {goalTemplates.length > 0 ? (
                    <>
                      <Select
                        value={selectedTemplateId}
                        onValueChange={handleTemplateSelect}
                      >
                        <SelectTrigger data-testid="select-goal-template">
                          <SelectValue placeholder="Select a template to pre-fill..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">No template</SelectItem>
                          {goalTemplates.map((template) => (
                            <SelectItem key={template.id} value={template.id} data-testid={`option-template-${template.id}`}>
                              {template.name}
                              {template.category && ` (${template.category})`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        Selecting a template will pre-fill the form with template values.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No templates available for the selected team(s). You can create templates from the Goals page.
                    </p>
                  )}
                </div>
              )}

              {/* Assignee Selection for Todo - Multi-select with checkboxes */}
              {itemType === "todo" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    Assignee(s) *
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Select multiple people to create separate copies of this todo for each person.
                  </p>
                  <div className="space-y-2 max-h-48 overflow-y-auto border rounded-md p-3">
                    {usersLoading ? (
                      <div className="text-sm text-muted-foreground">Loading team members...</div>
                    ) : teamMembers.length === 0 ? (
                      <div className="text-sm text-muted-foreground">No team members found</div>
                    ) : (
                      teamMembers.map((teamMember) => (
                        <div key={teamMember.id} className="flex items-center space-x-2">
                          <Checkbox
                            id={`assignee-${teamMember.id}`}
                            checked={selectedAssignees.includes(teamMember.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedAssignees([...selectedAssignees, teamMember.id]);
                              } else {
                                setSelectedAssignees(selectedAssignees.filter(id => id !== teamMember.id));
                              }
                            }}
                            data-testid={`checkbox-assignee-${teamMember.id}`}
                          />
                          <label
                            htmlFor={`assignee-${teamMember.id}`}
                            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                          >
                            {teamMember.name} {teamMember.id === user?.id && "(You)"}
                          </label>
                        </div>
                      ))
                    )}
                  </div>
                  {selectedAssignees.length === 0 && (
                    <p className="text-sm text-destructive">At least one assignee must be selected</p>
                  )}
                  {selectedAssignees.length > 1 && (
                    <div className="flex items-center gap-2 p-2 bg-blue-50 dark:bg-blue-950 rounded-md">
                      <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-900">
                        {selectedAssignees.length} people selected
                      </Badge>
                      <span className="text-xs text-blue-700 dark:text-blue-300">
                        This will create {selectedAssignees.length} separate todos
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Assignee Selection for Issue - Single select dropdown */}
              {itemType === "issue" && (
                <FormField
                  control={form.control}
                  name="assigneeId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assigned To</FormLabel>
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
                        value={field.value || (itemType === "todo" ? "3" : "")}
                        data-testid="select-priority"
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select Priority" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {["5", "4", "3", "2", "1"].map((priority) => (
                            <SelectItem 
                              key={priority} 
                              value={priority}
                              data-testid={`option-priority-${priority}`}
                            >
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant={
                                    priority === "5" ? "destructive" :
                                    priority === "4" ? "default" :
                                    priority === "3" ? "secondary" :
                                    "outline"
                                  }
                                >
                                  {priority} - {getPriorityLabel(priority)}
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

              {/* Status for Todo/Issue/Headline/Goal */}
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status{itemType === "goal" ? " (Optional)" : ""}</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || (itemType === "todo" ? "not_started" : itemType === "issue" ? "open" : itemType === "goal" ? "on_track" : "active")}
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
                        {itemType === "goal" && (
                          <>
                            <SelectItem value="on_track">On Track</SelectItem>
                            <SelectItem value="off_track">Off Track</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                            <SelectItem value="failed">Failed</SelectItem>
                            <SelectItem value="cancelled">Cancelled</SelectItem>
                            <SelectItem value="archived">Archived</SelectItem>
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
                        <PopoverContent className="w-[300px] p-0" align="start" sideOffset={4}>
                          <div className="space-y-3">
                            {/* Quick date buttons */}
                            <div className="p-3 border-b space-y-2">
                              <div className="text-sm font-medium text-muted-foreground">Quick select</div>
                              <div className="grid grid-cols-2 gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const date = setMinutes(setHours(new Date(), 17), 0);
                                    field.onChange(date);
                                    setSelectedTime({ hours: "5", minutes: "00", period: "PM" });
                                  }}
                                >
                                  Today
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const date = setMinutes(setHours(addDays(new Date(), 1), 17), 0);
                                    field.onChange(date);
                                    setSelectedTime({ hours: "5", minutes: "00", period: "PM" });
                                  }}
                                >
                                  Tomorrow
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const date = setMinutes(setHours(nextMonday(new Date()), 17), 0);
                                    field.onChange(date);
                                    setSelectedTime({ hours: "5", minutes: "00", period: "PM" });
                                  }}
                                >
                                  Next Monday
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const date = setMinutes(setHours(addDays(new Date(), 7), 17), 0);
                                    field.onChange(date);
                                    setSelectedTime({ hours: "5", minutes: "00", period: "PM" });
                                  }}
                                >
                                  Next Week
                                </Button>
                              </div>
                            </div>
                            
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
                            
                            {/* Remove due date button */}
                            {field.value && (
                              <div className="px-3 border-t pt-2">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
                                  onClick={() => field.onChange(null)}
                                  data-testid="button-remove-due-date"
                                >
                                  Remove due date
                                </Button>
                              </div>
                            )}
                            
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
                {(itemType === "todo" || itemType === "issue" || itemType === "goal") && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleCreateAndOpen}
                    disabled={
                      isLoading || 
                      singleTeamNotReady ||
                      (itemType === "todo" && makeRecurring && creationStrategy === "all_at_once" && !recurringEndDate) ||
                      (itemType === "goal" && selectedTeams.length === 0)
                    }
                    data-testid="button-create-and-open"
                  >
                    {isLoading && openAfterCreate ? (
                      <>
                        <Clock className="mr-2 h-4 w-4 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <ExternalLink className="mr-2 h-4 w-4" />
                        Create {itemType.charAt(0).toUpperCase() + itemType.slice(1)} and Open
                      </>
                    )}
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={
                    isLoading || 
                    singleTeamNotReady ||
                    ((itemType === "headline" || itemType === "goal") && selectedTeams.length === 0) ||
                    (makeRecurring && creationStrategy === "all_at_once" && !recurringEndDate)
                  }
                  data-testid="button-create"
                >
                  {isLoading && !openAfterCreate ? (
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