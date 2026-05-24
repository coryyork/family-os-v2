import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { useLocation } from "wouter";
import { 
  Calendar, 
  Plus, 
  Search, 
  CheckCircle, 
  Circle, 
  AlertCircle,
  Clock,
  User as UserIcon,
  MoreVertical,
  MoreHorizontal,
  Pencil,
  Trash2,
  Repeat,
  Archive,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Flag,
  Eye,
  ChevronDown,
  ChevronRight,
  Filter,
  ListTodo,
  Users,
  X
} from "lucide-react";

import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useTeam } from "@/contexts/team-context";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

import type { Todo, Team, User, Goal } from "@shared/schema";
import ManageRecurringDialog from "@/components/manage-recurring-dialog";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";

// Enhanced schema for comprehensive todo creation
const enhancedTodoSchema = z.object({
  title: z.string().min(1, "Title is required"),
  assigneeId: z.string().optional(),
  teamId: z.string().min(1, "Team is required"),
  dueDate: z.string().optional(),
  priority: z.string().optional(),
});

type EnhancedTodoFormData = z.infer<typeof enhancedTodoSchema>;

export default function TodosPage({ embedded = false, teamId: propTeamId }: { embedded?: boolean; teamId?: string } = {}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location, setLocation] = useLocation();
  const [localTeamId, setSelectedTeamId] = useState<string>(() => {
    return localStorage.getItem('selectedTeamId') || "";
  });
  const selectedTeamId = propTeamId || localTeamId;
  
  // Parse query parameters
  const urlParams = new URLSearchParams(location.split('?')[1] || '');
  const shouldShowNewTodo = urlParams.get('new') === '1';
  const sourceIssueId = urlParams.get('issueId');
  
  // Persisted filter/sort/group preferences (remembered across visits)
  const TODO_PREFS_KEY = "todosPagePrefs.v1";
  const loadPrefs = (): Partial<{
    searchQuery: string;
    statusFilter: string;
    priorityFilter: string;
    selectedUserIds: string[];
    showArchived: boolean;
    showOverdueOnly: boolean;
    sortBy: string;
    sortDirection: "asc" | "desc";
    groupBy: string;
  }> => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(TODO_PREFS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };
  const savedPrefs = loadPrefs();

  const [searchQuery, setSearchQuery] = useState<string>(savedPrefs.searchQuery ?? "");
  const [statusFilter, setStatusFilter] = useState<string>(savedPrefs.statusFilter ?? "all");
  const [priorityFilter, setPriorityFilter] = useState<string>(savedPrefs.priorityFilter ?? "all");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>(savedPrefs.selectedUserIds ?? []);
  const [userSearchQuery, setUserSearchQuery] = useState<string>("");
  const [showArchived, setShowArchived] = useState<boolean>(savedPrefs.showArchived ?? false);
  const [showOverdueOnly, setShowOverdueOnly] = useState<boolean>(savedPrefs.showOverdueOnly ?? false);

  // Sorting state
  const [sortBy, setSortBy] = useState<string>(savedPrefs.sortBy ?? "dueDate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">(savedPrefs.sortDirection ?? "asc");

  // Grouping state
  const [groupBy, setGroupBy] = useState<string>(savedPrefs.groupBy ?? "none");
  
  // Dialog state for creating todo from issue
  const [showCreateTodoDialog, setShowCreateTodoDialog] = useState(shouldShowNewTodo);
  
  // Inline editing state
  const [editingField, setEditingField] = useState<{ todoId: string; field: string } | null>(null);
  
  // Manage recurring dialog state
  const [showManageRecurringDialog, setShowManageRecurringDialog] = useState(false);
  const [showNewRecurringTodoDialog, setShowNewRecurringTodoDialog] = useState(false);
  
  // Quick todo collapsible state
  const [quickTodoExpanded, setQuickTodoExpanded] = useState(false);
  
  // Due date editing state
  const [editingDueDateTodoId, setEditingDueDateTodoId] = useState<string | null>(null);
  const [selectedDueDate, setSelectedDueDate] = useState<Date | undefined>(undefined);
  const [selectedDueTime, setSelectedDueTime] = useState<string>("12:00");
  
  const ITEMS_PER_PAGE = 30;
  const [displayLimit, setDisplayLimit] = useState(ITEMS_PER_PAGE);
  
  // Quick todo time picker state (matching universal-new-item-dialog)
  const [quickTodoSelectedTime, setQuickTodoSelectedTime] = useState<{
    hours: string;
    minutes: string;
    period: string;
  }>({ hours: "9", minutes: "00", period: "AM" });

  // Fetch source issue if issueId is provided - moved up to avoid reference errors
  const { data: sourceIssue } = useQuery<any>({
    queryKey: ["/api/issues", sourceIssueId],
    enabled: !!sourceIssueId,
  });

  // Handle closing create todo dialog and clearing URL params
  const handleCloseCreateDialog = () => {
    setShowCreateTodoDialog(false);
    // Clear URL parameters by navigating to clean /todos URL
    if (shouldShowNewTodo || sourceIssueId) {
      setLocation('/todos');
    }
  };

  // Handle successful todo creation from dialog
  const handleTodoCreated = (type: string, todo: any) => {
    queryClient.invalidateQueries({ queryKey: ["/api/teams", effectiveTeamId, "todos"] });
    toast({
      title: "Success",
      description: `Todo created successfully${sourceIssue ? ` from issue "${sourceIssue.title}"` : ''}`,
    });
    handleCloseCreateDialog();
  };
  
  // Fetch user's teams for sidebar
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  const effectiveTeamId = selectedTeamId || "ALL";

  useEffect(() => {
    setDisplayLimit(ITEMS_PER_PAGE);
  }, [searchQuery, statusFilter, priorityFilter, selectedUserIds, showArchived, showOverdueOnly, sortBy, sortDirection, groupBy, effectiveTeamId]);

  // Persist filter/sort/group preferences across visits
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        TODO_PREFS_KEY,
        JSON.stringify({
          searchQuery,
          statusFilter,
          priorityFilter,
          selectedUserIds,
          showArchived,
          showOverdueOnly,
          sortBy,
          sortDirection,
          groupBy,
        })
      );
    } catch {
      // ignore quota / serialization errors
    }
  }, [searchQuery, statusFilter, priorityFilter, selectedUserIds, showArchived, showOverdueOnly, sortBy, sortDirection, groupBy]);

  // Fetch todos for selected team (or all teams when none selected).
  // In the All Teams view we push the People filter to the server so that
  // matching todos beyond the first page aren't hidden by pagination.
  const isAllTeamsView = effectiveTeamId === "ALL";
  const serverAssigneeIds = isAllTeamsView && selectedUserIds.length > 0
    ? [...selectedUserIds].sort()
    : [];
  const { data: todos, isLoading: todosLoading } = useQuery<Todo[]>({
    queryKey: ["/api/teams", effectiveTeamId, "todos", { assigneeIds: serverAssigneeIds }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (serverAssigneeIds.length > 0) {
        params.set("assigneeIds", serverAssigneeIds.join(","));
      }
      const qs = params.toString();
      const url = `/api/teams/${encodeURIComponent(effectiveTeamId)}/todos${qs ? `?${qs}` : ""}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) {
        throw new Error(`Failed to load todos: ${res.status}`);
      }
      return res.json();
    },
  });

  // Fetch team members for assignee selection
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: selectedTeamId
      ? ["/api/teams", selectedTeamId, "members"]
      : ["/api/companies", user?.companyId, "users"],
    enabled: !!selectedTeamId || !!user?.companyId,
  });

  // Clear user filter when switching teams so stale selections don't hide the new team's todos
  useEffect(() => {
    setSelectedUserIds([]);
  }, [effectiveTeamId]);

  // Set team from source issue when available
  useEffect(() => {
    if (sourceIssue?.teamId && !selectedTeamId) {
      setSelectedTeamId(sourceIssue.teamId);
      localStorage.setItem('selectedTeamId', sourceIssue.teamId);
    }
  }, [sourceIssue, selectedTeamId]);

  // Get unique assignee IDs that aren't in team members
  const missingAssigneeIds = useMemo(() => {
    if (!todos || !teamMembers) return [];
    return todos.reduce((acc: string[], todo) => {
      if (todo.assigneeId && !teamMembers.find(m => m.id === todo.assigneeId)) {
        if (!acc.includes(todo.assigneeId)) {
          acc.push(todo.assigneeId);
        }
      }
      return acc;
    }, []);
  }, [todos, teamMembers]);

  // Fetch all missing users in a single query
  const { data: missingUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/users/batch", missingAssigneeIds],
    queryFn: async () => {
      if (!missingAssigneeIds.length) return [];
      
      const promises = missingAssigneeIds.map(async (id) => {
        try {
          const res = await apiRequest("GET", `/api/users/${id}`);
          return await res.json();
        } catch {
          return null;
        }
      });
      
      const results = await Promise.all(promises);
      return results.filter(Boolean) as User[];
    },
    enabled: missingAssigneeIds.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  // Combine team members with fetched users
  const allUsers = useMemo(() => [
    ...(teamMembers || []),
    ...missingUsers
  ], [teamMembers, missingUsers]);

  // Enhanced todo creation form
  const enhancedTodoForm = useForm<EnhancedTodoFormData>({
    resolver: zodResolver(enhancedTodoSchema),
    defaultValues: {
      title: "",
      assigneeId: user?.id || "",
      teamId: selectedTeamId || "",
      priority: "3",
    },
  });

  // Update form defaults when selectedTeamId changes
  useEffect(() => {
    if (selectedTeamId) {
      enhancedTodoForm.setValue("teamId", selectedTeamId);
    }
  }, [selectedTeamId, enhancedTodoForm]);

  // Auto-update assigneeId when user becomes available (for async user loading)
  useEffect(() => {
    if (user?.id) {
      const currentAssigneeId = enhancedTodoForm.getValues("assigneeId");
      // Only update if assigneeId is empty to avoid overriding user's manual selection
      if (!currentAssigneeId) {
        enhancedTodoForm.setValue("assigneeId", user.id);
      }
    }
  }, [user?.id, enhancedTodoForm]);

  // Enhanced todo creation mutation
  const enhancedCreateTodoMutation = useMutation({
    mutationFn: async (data: EnhancedTodoFormData) => {
      const todoData = {
        title: data.title,
        description: "",
        priority: data.priority || "3",
        teamId: data.teamId,
        assigneeId: data.assigneeId || user?.id || null,
        goalId: null,
        dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : null,
        createdBy: user?.id || "",
      };
      
      const res = await apiRequest("POST", "/api/todos", todoData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", effectiveTeamId, "todos"] });
      enhancedTodoForm.reset({
        title: "",
        assigneeId: user?.id || "",
        teamId: selectedTeamId || "",
        priority: "3",
      });
      toast({
        title: "Success",
        description: "Todo created successfully",
      });
    },
  });

  const handleEnhancedTodoSubmit = (data: EnhancedTodoFormData) => {
    enhancedCreateTodoMutation.mutate(data);
  };

  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, updates }: { todoId: string; updates: any }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", effectiveTeamId, "todos"] });
      setEditingField(null);
      toast({
        title: "Success",
        description: "Todo updated successfully",
      });
    },
  });

  const deleteTodoMutation = useMutation({
    mutationFn: async (todoId: string) => {
      const res = await apiRequest("DELETE", `/api/todos/${todoId}`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", effectiveTeamId, "todos"] });
      toast({
        title: "Success",
        description: "Todo deleted successfully",
      });
    },
  });

  // Bulk archive completed todos mutation
  const archiveCompletedTodosMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTeamId) {
        throw new Error("No team selected");
      }
      
      const res = await apiRequest("POST", `/api/teams/${selectedTeamId}/todos/archive-completed`);
      return await res.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", effectiveTeamId, "todos"] });
      toast({
        title: "Success",
        description: `Archived ${result.count} completed todo${result.count !== 1 ? 's' : ''}`,
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to archive completed todos",
        variant: "destructive",
      });
    },
  });

  // Helper function for getting assignee name - must be defined before sortTodos
  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    
    // Try to find in all available users (team + fetched)
    const assignee = allUsers?.find(user => user.id === assigneeId);
    if (assignee) return assignee.name;
    
    // If not found and still loading team members, show loading
    if (!teamMembers || teamMembers.length === 0) return "Loading...";
    
    // If we're still fetching missing users, show loading
    if (missingAssigneeIds.length > 0 && !missingUsers.length) return "Loading...";
    
    return "Unknown User";
  };

  // Sorting functions
  const sortTodos = (todos: Todo[]) => {
    return [...todos].sort((a, b) => {
      let comparison = 0;
      
      switch (sortBy) {
        case "dueDate":
          // Handle null values - put todos without due dates at the end
          if (!a.dueDate && !b.dueDate) comparison = 0;
          else if (!a.dueDate) comparison = 1;
          else if (!b.dueDate) comparison = -1;
          else comparison = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
          break;
          
        case "owner":
          const aOwner = getAssigneeName(a.assigneeId);
          const bOwner = getAssigneeName(b.assigneeId);
          // Put "Unassigned" at the end
          if (aOwner === "Unassigned" && bOwner !== "Unassigned") comparison = 1;
          else if (bOwner === "Unassigned" && aOwner !== "Unassigned") comparison = -1;
          else comparison = aOwner.localeCompare(bOwner);
          break;
          
        case "priority":
          // Lower number = higher priority (1=Critical, 5=Lowest)
          const aPriority = parseInt(a.priority || "3");
          const bPriority = parseInt(b.priority || "3");
          comparison = aPriority - bPriority;
          break;
          
        default:
          comparison = 0;
      }
      
      return sortDirection === "asc" ? comparison : -comparison;
    });
  };

  const filteredAndSortedTodos: Todo[] = sortTodos(
    todos?.filter(todo => {
      const matchesSearch = todo.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === "all" || todo.status === statusFilter;
      const matchesPriority = priorityFilter === "all" || todo.priority === priorityFilter;
      const matchesUser = selectedUserIds.length === 0 || (todo.assigneeId && selectedUserIds.includes(todo.assigneeId));
      const matchesArchiveView = showArchived 
        ? ((todo as any).archived === true)
        : ((todo as any).archived !== true);
      const matchesOverdue = !showOverdueOnly || (
        !!todo.dueDate &&
        new Date(todo.dueDate as any).getTime() < Date.now() &&
        todo.status !== "completed"
      );
      
      return matchesSearch && matchesStatus && matchesPriority && matchesUser && matchesArchiveView && matchesOverdue;
    }) || []
  );

  // Live analytics for the currently visible (filtered) todos
  const todoAnalytics = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endOfToday = startOfToday + 24 * 60 * 60 * 1000;
    const endOfWeek = startOfToday + 7 * 24 * 60 * 60 * 1000;

    let total = filteredAndSortedTodos.length;
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    let blocked = 0;
    let overdue = 0;
    let dueToday = 0;
    let dueThisWeek = 0;
    let noDueDate = 0;
    let unassigned = 0;
    let highPriority = 0; // priority 1 or 2

    for (const t of filteredAndSortedTodos) {
      if (t.status === "completed") completed++;
      else if (t.status === "in_progress") inProgress++;
      else if (t.status === "not_started") notStarted++;
      else if (t.status === "blocked") blocked++;

      const due = t.dueDate ? new Date(t.dueDate as any).getTime() : null;
      if (due === null) {
        noDueDate++;
      } else {
        if (t.status !== "completed" && due < now.getTime()) overdue++;
        if (due >= startOfToday && due < endOfToday) dueToday++;
        if (due >= startOfToday && due < endOfWeek) dueThisWeek++;
      }

      if (!t.assigneeId) unassigned++;

      const p = parseInt((t.priority as any) || "3");
      if (p === 1 || p === 2) highPriority++;
    }

    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      total,
      completed,
      inProgress,
      notStarted,
      blocked,
      overdue,
      dueToday,
      dueThisWeek,
      noDueDate,
      unassigned,
      highPriority,
      completionRate,
    };
  }, [filteredAndSortedTodos]);

  // Group todos by owner when groupBy is set
  // Groups are ordered based on the first appearance in filteredAndSortedTodos
  // This preserves the sort order - e.g., if sorting by due date asc, 
  // the owner with the earliest due date todo appears first
  const getTeamName = (teamId: string | null) => {
    if (!teamId) return "No Team";
    const team = teams?.find(t => t.id === teamId);
    return team?.name || "Unknown Team";
  };

  const groupedTodosData = (groupBy === "owner" || groupBy === "team")
    ? (() => {
        const groups: Record<string, Todo[]> = {};
        const orderedGroupNames: string[] = [];
        
        filteredAndSortedTodos.forEach(todo => {
          const groupKey = groupBy === "owner" 
            ? getAssigneeName(todo.assigneeId)
            : getTeamName(todo.teamId);
          if (!groups[groupKey]) {
            groups[groupKey] = [];
            orderedGroupNames.push(groupKey);
          }
          groups[groupKey].push(todo);
        });
        
        return { groups, groupNames: orderedGroupNames };
      })()
    : null;

  const groupedTodos = groupedTodosData?.groups ?? null;
  const sortedGroupNames = groupedTodosData?.groupNames ?? [];

  const limitedGroupedTodos = useMemo(() => {
    if (!groupedTodos) return null;
    let itemsRendered = 0;
    const result: Record<string, typeof filteredAndSortedTodos> = {};
    const visibleGroups: string[] = [];
    for (const groupName of sortedGroupNames) {
      if (itemsRendered >= displayLimit) break;
      const groupItems = groupedTodos[groupName];
      const remaining = displayLimit - itemsRendered;
      const itemsToShow = groupItems.slice(0, remaining);
      result[groupName] = itemsToShow;
      visibleGroups.push(groupName);
      itemsRendered += itemsToShow.length;
    }
    return { groups: result, visibleGroupNames: visibleGroups };
  }, [groupedTodos, sortedGroupNames, displayLimit, filteredAndSortedTodos]);

  // Map numeric priority to display text and badge variant
  const getPriorityDisplay = (priority: string) => {
    switch (priority) {
      case "1": return { text: "Critical", variant: "destructive" as const };
      case "2": return { text: "High", variant: "default" as const };
      case "3": return { text: "Medium", variant: "secondary" as const };
      case "4": return { text: "Low", variant: "outline" as const };
      case "5": return { text: "Lowest", variant: "outline" as const };
      default: return { text: "Medium", variant: "secondary" as const };
    }
  };

  const getAssignee = (assigneeId: string | null) => {
    if (!assigneeId) return null;
    return allUsers?.find(user => user.id === assigneeId) || null;
  };

  const getUserInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word.charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // Helper functions for inline editing
  const startEditing = (todoId: string, field: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingField({ todoId, field });
  };

  const cancelEditing = () => {
    setEditingField(null);
  };

  const handleInlineUpdate = (todoId: string, field: string, value: any) => {
    const updates = { [field]: value };
    updateTodoMutation.mutate({ todoId, updates });
  };

  const isEditing = (todoId: string, field: string) => {
    return editingField?.todoId === todoId && editingField?.field === field;
  };

  return (
    <div className={embedded ? "h-full" : "flex h-screen bg-background"}>
      {!embedded && (
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={setSelectedTeamId}
        />
      )}
      
      <div className={embedded ? "h-full flex flex-col" : "flex-1 flex flex-col min-h-0"}>
        {!embedded && (
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={setSelectedTeamId}
            user={user || undefined}
          />
        )}
        
        <main className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6">
          <div className="w-full space-y-3 sm:space-y-6">
            {/* Title at the very top */}
            <div className="border-b border-border pb-4">
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground flex items-center gap-3">
                <ListTodo className="h-8 w-8 text-cyan-500" />
                Todos
              </h1>
              <div className="flex items-center justify-between mt-3">
                <p className="text-muted-foreground text-base">
                  Manage tasks and track progress
                </p>
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2 text-muted-foreground">
                    <CheckCircle className="h-5 w-5" />
                    <span className="text-sm font-medium">
                      {showArchived ? 'Archived: ' : ''}{filteredAndSortedTodos.length} todo{filteredAndSortedTodos.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    {!showArchived && selectedTeamId && filteredAndSortedTodos.some(todo => todo.status === 'completed') && (
                      <Button
                        onClick={() => archiveCompletedTodosMutation.mutate()}
                        disabled={archiveCompletedTodosMutation.isPending}
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        data-testid="button-archive-completed-todos"
                      >
                        {archiveCompletedTodosMutation.isPending ? 'Archiving...' : 'Archive Completed'}
                      </Button>
                    )}
                    
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowManageRecurringDialog(true)}
                      data-testid="button-manage-recurring"
                      className="text-xs"
                    >
                      <Repeat className="h-3 w-3 mr-1" />
                      Recurring
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Analytics — reflects active filters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3" data-testid="todo-analytics">
              <div className="rounded-md border border-border bg-card p-3" data-testid="stat-total">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <ListTodo className="h-3 w-3" /> Total
                </div>
                <div className="text-2xl font-semibold mt-1">{todoAnalytics.total}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {todoAnalytics.completionRate}% complete
                </div>
              </div>
              <div className="rounded-md border border-border bg-card p-3" data-testid="stat-completed">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <CheckCircle className="h-3 w-3 text-emerald-500" /> Completed
                </div>
                <div className="text-2xl font-semibold mt-1 text-emerald-600 dark:text-emerald-400">{todoAnalytics.completed}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {todoAnalytics.inProgress} in progress
                </div>
              </div>
              <div className="rounded-md border border-border bg-card p-3" data-testid="stat-overdue">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 text-red-500" /> Overdue
                </div>
                <div className="text-2xl font-semibold mt-1 text-red-600 dark:text-red-400">{todoAnalytics.overdue}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">past due date</div>
              </div>
              <div className="rounded-md border border-border bg-card p-3" data-testid="stat-due-today">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3 text-amber-500" /> Due Today
                </div>
                <div className="text-2xl font-semibold mt-1 text-amber-600 dark:text-amber-400">{todoAnalytics.dueToday}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {todoAnalytics.dueThisWeek} this week
                </div>
              </div>
              <div className="rounded-md border border-border bg-card p-3" data-testid="stat-high-priority">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <Flag className="h-3 w-3 text-orange-500" /> High Priority
                </div>
                <div className="text-2xl font-semibold mt-1 text-orange-600 dark:text-orange-400">{todoAnalytics.highPriority}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">P1 + P2</div>
              </div>
              <div className="rounded-md border border-border bg-card p-3" data-testid="stat-unassigned">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <UserIcon className="h-3 w-3" /> Unassigned
                </div>
                <div className="text-2xl font-semibold mt-1">{todoAnalytics.unassigned}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {todoAnalytics.noDueDate} no due date
                </div>
              </div>
            </div>

            {/* Search and Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search todos..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                  data-testid="input-search-todos"
                />
              </div>
              
              {/* Filters Popover */}
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-1 h-10"
                    data-testid="button-toggle-filters"
                  >
                    <Filter className="h-4 w-4" />
                    Sort & Filter
                    {(statusFilter !== "all" || priorityFilter !== "all" || selectedUserIds.length > 0 || showOverdueOnly) && (
                      <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">
                        {[statusFilter !== "all", priorityFilter !== "all", selectedUserIds.length > 0, showOverdueOnly].filter(Boolean).length}
                      </Badge>
                    )}
                    <ChevronDown className="h-3 w-3" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-3" align="end">
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">Sort by</label>
                      <Select value={sortBy} onValueChange={setSortBy} data-testid="select-sort-by">
                        <SelectTrigger className="w-full h-8 text-xs">
                          <SelectValue placeholder="Sort by" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="dueDate">Due Date</SelectItem>
                          <SelectItem value="owner">Owner</SelectItem>
                          <SelectItem value="priority">Priority</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">Direction</label>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSortDirection(sortDirection === "asc" ? "desc" : "asc")}
                        className="w-full h-8 text-xs flex items-center gap-2"
                        data-testid="button-sort-direction"
                      >
                        {sortDirection === "asc" ? (
                          <>
                            <ArrowUp className="h-3 w-3" />
                            Ascending
                          </>
                        ) : (
                          <>
                            <ArrowDown className="h-3 w-3" />
                            Descending
                          </>
                        )}
                      </Button>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">Group by</label>
                      <Select value={groupBy} onValueChange={setGroupBy} data-testid="select-group-by">
                        <SelectTrigger className="w-full h-8 text-xs">
                          <SelectValue placeholder="Group by" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">None</SelectItem>
                          <SelectItem value="owner">Owner</SelectItem>
                          <SelectItem value="team">Team</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">Status</label>
                      <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-full h-8 text-xs">
                          <SelectValue placeholder="Filter by status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Statuses</SelectItem>
                          <SelectItem value="not_started">Not Started</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="on_hold">On Hold</SelectItem>
                          <SelectItem value="blocked">Blocked</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Separator />
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-muted-foreground">Overdue Only</label>
                      <input
                        type="checkbox"
                        checked={showOverdueOnly}
                        onChange={(e) => setShowOverdueOnly(e.target.checked)}
                        className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                        data-testid="toggle-overdue-only"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-muted-foreground">Show Archived</label>
                      <input
                        type="checkbox"
                        checked={showArchived}
                        onChange={(e) => setShowArchived(e.target.checked)}
                        className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                        data-testid="toggle-show-archived"
                      />
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* People filter - filter by one or more assignees */}
            {allUsers && allUsers.length > 0 && (
              <div className="space-y-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 text-xs gap-2">
                      <Users className="h-4 w-4" />
                      {selectedUserIds.length === 0 
                        ? "Filter by People" 
                        : `${selectedUserIds.length} ${selectedUserIds.length === 1 ? 'person' : 'people'} selected`}
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-72 p-0" align="start">
                    <div className="p-2 border-b">
                      <Input
                        placeholder="Search people..."
                        className="h-8 text-xs"
                        value={userSearchQuery}
                        onChange={(e) => setUserSearchQuery(e.target.value)}
                      />
                    </div>
                    <div className="max-h-60 overflow-y-auto p-1">
                      {allUsers
                        .filter(member => {
                          if (!userSearchQuery) return true;
                          const name = (member.fullName || member.username || '').toLowerCase();
                          return name.includes(userSearchQuery.toLowerCase());
                        })
                        .map((member) => (
                        <div
                          key={member.id}
                          className={cn(
                            "flex items-center gap-2 px-2 py-1.5 rounded-sm cursor-pointer text-xs hover:bg-accent",
                            selectedUserIds.includes(member.id) && "bg-accent"
                          )}
                          onClick={() => {
                            setSelectedUserIds(prev => 
                              prev.includes(member.id)
                                ? prev.filter(id => id !== member.id)
                                : [...prev, member.id]
                            );
                          }}
                        >
                          <Checkbox
                            checked={selectedUserIds.includes(member.id)}
                            className="h-3.5 w-3.5"
                          />
                          <Avatar className="h-5 w-5">
                            <AvatarImage src={member.avatarUrl || undefined} />
                            <AvatarFallback className="text-[9px]">
                              {(member.fullName || member.username || "?").split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate">{member.fullName || member.username}</span>
                        </div>
                      ))}
                    </div>
                    {selectedUserIds.length > 0 && (
                      <div className="p-2 border-t">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full h-7 text-xs"
                          onClick={() => setSelectedUserIds([])}
                        >
                          Clear selection
                        </Button>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
                {selectedUserIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedUserIds.map(uid => {
                      const u = allUsers.find(m => m.id === uid);
                      if (!u) return null;
                      return (
                        <Badge key={uid} variant="secondary" className="text-xs gap-1 pr-1">
                          <Avatar className="h-4 w-4">
                            <AvatarImage src={u.avatarUrl || undefined} />
                            <AvatarFallback className="text-[8px]">
                              {(u.fullName || u.username || "?").split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          {u.fullName || u.username}
                          <button
                            onClick={() => setSelectedUserIds(prev => prev.filter(id => id !== uid))}
                            className="ml-0.5 rounded-full hover:bg-muted-foreground/20 p-0.5"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {(selectedTeamId || effectiveTeamId === "ALL") ? (
              <div className="space-y-4">
                {/* Quick Todo - Collapsible */}
                {!showArchived && selectedTeamId && (
                  <Collapsible open={quickTodoExpanded} onOpenChange={setQuickTodoExpanded}>
                    <Card className="border-dashed border-2 border-muted-foreground/20 bg-muted/10 hover:bg-muted/20 transition-colors">
                      <CollapsibleTrigger asChild>
                        <div className="flex items-center justify-between p-4 cursor-pointer" data-testid="button-toggle-quick-todo">
                          <div className="flex items-center space-x-2 text-muted-foreground">
                            <Plus className="h-4 w-4" />
                            <span className="text-sm font-medium">Quick Todo</span>
                          </div>
                          {quickTodoExpanded ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          )}
                        </div>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <CardContent className="pt-0 pb-6 px-6">
                          <Form {...enhancedTodoForm}>
                            <form onSubmit={enhancedTodoForm.handleSubmit(handleEnhancedTodoSubmit)} className="flex flex-col gap-4">
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                                {/* Title Input - Takes 2 columns */}
                                <div className="lg:col-span-2">
                                  <FormField
                                    control={enhancedTodoForm.control}
                                    name="title"
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormControl>
                                          <Input
                                            {...field}
                                            placeholder="What needs to be done?"
                                            data-testid="input-todo-title"
                                            onKeyPress={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                enhancedTodoForm.handleSubmit(handleEnhancedTodoSubmit)();
                                              }
                                            }}
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                </div>

                                {/* Assignee Selection */}
                                <FormField
                                  control={enhancedTodoForm.control}
                                  name="assigneeId"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormControl>
                                        <Select
                                          value={field.value || ""}
                                          onValueChange={field.onChange}
                                          data-testid="select-assignee"
                                        >
                                          <SelectTrigger className="h-10">
                                            <SelectValue placeholder="Assignee">
                                              {field.value && teamMembers ? (
                                                <div className="flex items-center gap-2">
                                                  {(() => {
                                                    const assignee = teamMembers.find(m => m.id === field.value);
                                                    return assignee ? (
                                                      <>
                                                        {assignee.profilePhotoPath ? (
                                                          <img 
                                                            src={assignee.profilePhotoPath} 
                                                            alt={assignee.name}
                                                            className="w-5 h-5 rounded-full object-cover"
                                                          />
                                                        ) : (
                                                          <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-xs font-semibold">
                                                            {getUserInitials(assignee.name)}
                                                          </div>
                                                        )}
                                                        <span className="truncate">{assignee.name}</span>
                                                      </>
                                                    ) : (
                                                      <span>Assignee</span>
                                                    );
                                                  })()}
                                                </div>
                                              ) : (
                                                <span>Assignee</span>
                                              )}
                                            </SelectValue>
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="unassigned">Unassigned</SelectItem>
                                            {teamMembers?.map((member) => (
                                              <SelectItem key={member.id} value={member.id}>
                                                <div className="flex items-center gap-2">
                                                  {member.profilePhotoPath ? (
                                                    <img 
                                                      src={member.profilePhotoPath} 
                                                      alt={member.name}
                                                      className="w-5 h-5 rounded-full object-cover"
                                                    />
                                                  ) : (
                                                    <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-xs font-semibold">
                                                      {getUserInitials(member.name)}
                                                    </div>
                                                  )}
                                                  <span>{member.name}</span>
                                                </div>
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      </FormControl>
                                    </FormItem>
                                  )}
                                />

                                {/* Due Date */}
                                <FormField
                                  control={enhancedTodoForm.control}
                                  name="dueDate"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormControl>
                                        <Popover>
                                          <PopoverTrigger asChild>
                                            <Button
                                              type="button"
                                              variant="outline"
                                              className={cn(
                                                "h-10 w-full justify-start text-left font-normal",
                                                !field.value && "text-muted-foreground"
                                              )}
                                              data-testid="button-due-date"
                                            >
                                              <Calendar className="mr-2 h-4 w-4" />
                                              {field.value 
                                                ? format(new Date(field.value), "MMM d h:mm a")
                                                : "Due date"
                                              }
                                            </Button>
                                          </PopoverTrigger>
                                          <PopoverContent className="w-auto p-3" align="start" side="bottom" sideOffset={4}>
                                            <div className="space-y-3">
                                              <CalendarComponent
                                                mode="single"
                                                className="w-[280px]"
                                                selected={field.value ? new Date(field.value) : undefined}
                                                onSelect={(date) => {
                                                  if (date) {
                                                    // Combine date with selected time
                                                    const combinedDateTime = new Date(date);
                                                    let hours = parseInt(quickTodoSelectedTime.hours);
                                                    if (quickTodoSelectedTime.period === "PM" && hours !== 12) {
                                                      hours += 12;
                                                    } else if (quickTodoSelectedTime.period === "AM" && hours === 12) {
                                                      hours = 0;
                                                    }
                                                    combinedDateTime.setHours(hours, parseInt(quickTodoSelectedTime.minutes), 0, 0);
                                                    field.onChange(combinedDateTime.toISOString());
                                                  } else {
                                                    field.onChange("");
                                                  }
                                                }}
                                                disabled={(date) =>
                                                  date < new Date(new Date().setHours(0, 0, 0, 0))
                                                }
                                                initialFocus
                                              />
                                              
                                              {/* Remove due date button */}
                                              {field.value && (
                                                <div className="px-3 border-t pt-2">
                                                  <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
                                                    onClick={() => field.onChange("")}
                                                  >
                                                    Remove due date
                                                  </Button>
                                                </div>
                                              )}
                                              
                                              {/* Time Selection */}
                                              <div className="px-3 pb-3 space-y-2 border-t">
                                                <div className="text-sm font-medium pt-2">Time</div>
                                                <div className="flex items-center space-x-2">
                                                  <Select 
                                                    value={quickTodoSelectedTime.hours} 
                                                    onValueChange={(value) => {
                                                      setQuickTodoSelectedTime({...quickTodoSelectedTime, hours: value});
                                                      if (field.value) {
                                                        const date = new Date(field.value);
                                                        let hours = parseInt(value);
                                                        if (quickTodoSelectedTime.period === "PM" && hours !== 12) {
                                                          hours += 12;
                                                        } else if (quickTodoSelectedTime.period === "AM" && hours === 12) {
                                                          hours = 0;
                                                        }
                                                        date.setHours(hours, parseInt(quickTodoSelectedTime.minutes), 0, 0);
                                                        field.onChange(date.toISOString());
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
                                                    value={quickTodoSelectedTime.minutes} 
                                                    onValueChange={(value) => {
                                                      setQuickTodoSelectedTime({...quickTodoSelectedTime, minutes: value});
                                                      if (field.value) {
                                                        const date = new Date(field.value);
                                                        date.setMinutes(parseInt(value));
                                                        field.onChange(date.toISOString());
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
                                                    value={quickTodoSelectedTime.period} 
                                                    onValueChange={(value) => {
                                                      setQuickTodoSelectedTime({...quickTodoSelectedTime, period: value});
                                                      if (field.value) {
                                                        const date = new Date(field.value);
                                                        let hours = parseInt(quickTodoSelectedTime.hours);
                                                        if (value === "PM" && hours !== 12) {
                                                          hours += 12;
                                                        } else if (value === "AM" && hours === 12) {
                                                          hours = 0;
                                                        }
                                                        date.setHours(hours);
                                                        field.onChange(date.toISOString());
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
                                      </FormControl>
                                    </FormItem>
                                  )}
                                />

                                {/* Priority Selection */}
                                <FormField
                                  control={enhancedTodoForm.control}
                                  name="priority"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormControl>
                                        <Select
                                          value={field.value || "3"}
                                          onValueChange={field.onChange}
                                          data-testid="select-priority"
                                        >
                                          <SelectTrigger className="h-10">
                                            <SelectValue>
                                              {(() => {
                                                const { text, variant } = getPriorityDisplay(field.value || "3");
                                                return (
                                                  <div className="flex items-center gap-2">
                                                    <div className={cn(
                                                      "w-2 h-2 rounded-full",
                                                      variant === "destructive" ? "bg-red-500" :
                                                      variant === "default" ? "bg-orange-500" :
                                                      variant === "secondary" ? "bg-blue-500" :
                                                      "bg-gray-400"
                                                    )} />
                                                    <span>{text}</span>
                                                  </div>
                                                );
                                              })()}
                                            </SelectValue>
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="1">
                                              <div className="flex items-center gap-2">
                                                <div className="w-2 h-2 rounded-full bg-red-500" />
                                                <span>Critical</span>
                                              </div>
                                            </SelectItem>
                                            <SelectItem value="2">
                                              <div className="flex items-center gap-2">
                                                <div className="w-2 h-2 rounded-full bg-orange-500" />
                                                <span>High</span>
                                              </div>
                                            </SelectItem>
                                            <SelectItem value="3">
                                              <div className="flex items-center gap-2">
                                                <div className="w-2 h-2 rounded-full bg-blue-500" />
                                                <span>Medium</span>
                                              </div>
                                            </SelectItem>
                                            <SelectItem value="4">
                                              <div className="flex items-center gap-2">
                                                <div className="w-2 h-2 rounded-full bg-gray-400" />
                                                <span>Low</span>
                                              </div>
                                            </SelectItem>
                                            <SelectItem value="5">
                                              <div className="flex items-center gap-2">
                                                <div className="w-2 h-2 rounded-full bg-gray-300" />
                                                <span>Lowest</span>
                                              </div>
                                            </SelectItem>
                                          </SelectContent>
                                        </Select>
                                      </FormControl>
                                    </FormItem>
                                  )}
                                />

                                {/* Create Button */}
                                <Button
                                  type="submit"
                                  disabled={enhancedCreateTodoMutation.isPending}
                                  data-testid="button-create-todo"
                                  className="h-10"
                                >
                                  {enhancedCreateTodoMutation.isPending ? (
                                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                                  ) : (
                                    <Plus className="h-4 w-4" />
                                  )}
                                </Button>
                              </div>
                            </form>
                          </Form>
                        </CardContent>
                      </CollapsibleContent>
                    </Card>
                  </Collapsible>
                )}

                {/* Todos List - Show "No todos" or actual todos */}
                {filteredAndSortedTodos.length === 0 ? (
                  <Card className="p-6 text-center">
                    <p className="text-muted-foreground">
                      {showArchived 
                        ? "No archived todos found." 
                        : "No todos yet. Click 'Quick Todo' above to create one!"
                      }
                    </p>
                  </Card>
                ) : (groupBy === "owner" || groupBy === "team") && limitedGroupedTodos ? (
                  /* Grouped View */
                  <div className="space-y-6">
                    {limitedGroupedTodos.visibleGroupNames.map((groupName) => {
                      const itemsToShow = limitedGroupedTodos.groups[groupName];
                      const totalInGroup = groupedTodos?.[groupName]?.length ?? 0;
                      return (
                      <div key={groupName} className="space-y-1">
                        <div className="flex items-center gap-2 px-4 py-2 bg-muted/50 rounded-t-lg border-b">
                          {groupBy === "team" ? (
                            <Users className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <UserIcon className="h-4 w-4 text-muted-foreground" />
                          )}
                          <span className="font-semibold text-sm">{groupName}</span>
                          <Badge variant="secondary" className="text-xs">
                            {totalInGroup}
                          </Badge>
                          {(() => {
                            const overdueCount = (groupedTodos?.[groupName] ?? []).filter(
                              (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "completed"
                            ).length;
                            return overdueCount > 0 ? (
                              <Badge variant="destructive" className="text-xs">
                                {overdueCount} overdue
                              </Badge>
                            ) : null;
                          })()}
                        </div>
                        <div className="space-y-1">
                          {itemsToShow.map((todo) => {
                            const isOverdue = todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed";
                            const assignee = teamMembers?.find((m: User) => m.id === todo.assigneeId);
                            
                            return (
                              <div 
                                key={todo.id} 
                                className={cn(
                                  "flex items-start sm:items-center gap-2 sm:gap-4 px-4 py-3 rounded-lg hover:bg-muted/50 transition-colors border-b border-border/50",
                                  todo.status === "completed" && "opacity-60"
                                )}
                                data-testid={`card-todo-${todo.id}`}
                              >
                                {/* Completion checkbox */}
                                <div 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateTodoMutation.mutate({
                                      todoId: todo.id,
                                      updates: { status: todo.status === "completed" ? "pending" : "completed" }
                                    });
                                  }}
                                  className="cursor-pointer flex-shrink-0 mt-0.5 sm:mt-0"
                                >
                                  {todo.status === "completed" ? (
                                    <CheckCircle className="h-5 w-5 text-green-500" />
                                  ) : (
                                    <Circle className="h-5 w-5 text-muted-foreground hover:text-primary" />
                                  )}
                                </div>

                                {assignee && (
                                  <Avatar className="h-6 w-6 flex-shrink-0 mt-0.5 sm:mt-0" title={assignee.name || ''}>
                                    {assignee.profilePhotoPath && (
                                      <AvatarImage src={assignee.profilePhotoPath} />
                                    )}
                                    <AvatarFallback className="text-[9px]">
                                      {(assignee.name || "?").split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2)}
                                    </AvatarFallback>
                                  </Avatar>
                                )}

                                {/* Todo content - title and metadata */}
                                <div 
                                  className="flex-1 min-w-0 cursor-pointer"
                                  onClick={() => setLocation(`/todos/${todo.id}`)}
                                >
                                  {/* Title row */}
                                  <div className="flex items-center gap-2">
                                    <span className={cn(
                                      "font-medium line-clamp-2 sm:truncate flex-1 min-w-0",
                                      todo.status === "completed" && "line-through text-muted-foreground"
                                    )}>
                                      {todo.title}
                                    </span>
                                    {todo.priority && (
                                      <Badge variant={getPriorityDisplay(todo.priority).variant} className="text-xs flex-shrink-0">
                                        {getPriorityDisplay(todo.priority).text}
                                      </Badge>
                                    )}
                                  </div>
                                </div>

                                {/* Due Date - Clickable with popover */}
                                <Popover 
                                  open={editingDueDateTodoId === todo.id}
                                  onOpenChange={(open) => {
                                    if (open) {
                                      setEditingDueDateTodoId(todo.id);
                                      if (todo.dueDate) {
                                        const dueDate = new Date(todo.dueDate);
                                        setSelectedDueDate(dueDate);
                                        setSelectedDueTime(
                                          `${String(dueDate.getHours()).padStart(2, '0')}:${String(dueDate.getMinutes()).padStart(2, '0')}`
                                        );
                                      } else {
                                        setSelectedDueDate(undefined);
                                        setSelectedDueTime("12:00");
                                      }
                                    } else {
                                      setEditingDueDateTodoId(null);
                                      setSelectedDueDate(undefined);
                                      setSelectedDueTime("12:00");
                                    }
                                  }}
                                >
                                  <PopoverTrigger asChild>
                                    <button
                                      onClick={(e) => e.stopPropagation()}
                                      className={cn(
                                        "flex items-center gap-1 text-xs sm:text-sm px-1 sm:px-2 py-1 rounded hover:bg-muted transition-colors flex-shrink-0",
                                        isOverdue ? "text-red-500" : "text-muted-foreground"
                                      )}
                                      data-testid={`button-due-date-${todo.id}`}
                                    >
                                      {isOverdue && <AlertCircle className="h-3 w-3" />}
                                      <span className="hidden sm:inline">{todo.dueDate ? format(new Date(todo.dueDate), "MMM d h:mm a") : "No date"}</span>
                                      <span className="sm:hidden">{todo.dueDate ? format(new Date(todo.dueDate), "M/d") : "Date"}</span>
                                    </button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-3" align="center" onClick={(e) => e.stopPropagation()}>
                                    <div className="space-y-3">
                                      <CalendarComponent
                                        mode="single"
                                        selected={selectedDueDate}
                                        onSelect={setSelectedDueDate}
                                        initialFocus
                                        className="w-[280px]"
                                      />
                                      <div className="flex items-center gap-2 border-t pt-3">
                                        <Label className="text-sm">Time:</Label>
                                        <Input
                                          type="time"
                                          value={selectedDueTime}
                                          onChange={(e) => setSelectedDueTime(e.target.value)}
                                          onClick={(e) => e.stopPropagation()}
                                          className="flex-1"
                                        />
                                      </div>
                                      <div className="flex gap-2 border-t pt-3">
                                        <Button
                                          size="sm"
                                          onClick={() => {
                                            if (selectedDueDate) {
                                              const [hours, minutes] = selectedDueTime.split(':').map(Number);
                                              const dateWithTime = new Date(selectedDueDate);
                                              dateWithTime.setHours(hours, minutes, 0, 0);
                                              updateTodoMutation.mutate({
                                                todoId: todo.id,
                                                updates: { dueDate: dateWithTime.toISOString() }
                                              });
                                            }
                                            setEditingDueDateTodoId(null);
                                          }}
                                          disabled={!selectedDueDate}
                                          className="flex-1"
                                        >
                                          Save
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => {
                                            if (todo.dueDate) {
                                              updateTodoMutation.mutate({
                                                todoId: todo.id,
                                                updates: { dueDate: null }
                                              });
                                            }
                                            setEditingDueDateTodoId(null);
                                          }}
                                          className="flex-1"
                                        >
                                          Clear
                                        </Button>
                                      </div>
                                    </div>
                                  </PopoverContent>
                                </Popover>

                                {/* Actions dropdown */}
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0 flex-shrink-0 self-start sm:self-center">
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={(e) => {
                                      e.stopPropagation();
                                      setLocation(`/todos/${todo.id}`);
                                    }}>
                                      <Eye className="h-4 w-4 mr-2" />
                                      View Details
                                    </DropdownMenuItem>
                                    <DropdownMenuItem 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        updateTodoMutation.mutate({
                                          todoId: todo.id,
                                          updates: { archived: !(todo as any).archived }
                                        });
                                      }}
                                    >
                                      <Archive className="h-4 w-4 mr-2" />
                                      {(todo as any).archived ? "Unarchive" : "Archive"}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (confirm("Are you sure you want to delete this todo?")) {
                                          deleteTodoMutation.mutate(todo.id);
                                        }
                                      }}
                                      className="text-red-600"
                                    >
                                      <Trash2 className="h-4 w-4 mr-2" />
                                      Delete
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      );
                    })}
                    {filteredAndSortedTodos.length > displayLimit && (
                      <div className="flex justify-center pt-4 pb-2">
                        <Button
                          variant="outline"
                          onClick={() => setDisplayLimit(prev => prev + ITEMS_PER_PAGE)}
                          className="w-full max-w-xs"
                        >
                          Load More ({filteredAndSortedTodos.length - displayLimit} remaining)
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Flat View */
                  <div className="space-y-1">
                    {filteredAndSortedTodos.slice(0, displayLimit).map((todo) => {
                      const isOverdue = todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed";
                      const assignee = teamMembers?.find((m: User) => m.id === todo.assigneeId);
                      
                      return (
                        <div 
                          key={todo.id} 
                          className={cn(
                            "flex items-start sm:items-center gap-2 sm:gap-4 px-4 py-3 rounded-lg hover:bg-muted/50 transition-colors border-b border-border/50",
                            todo.status === "completed" && "opacity-60"
                          )}
                          data-testid={`card-todo-${todo.id}`}
                        >
                          {/* Completion checkbox */}
                          <div 
                            onClick={(e) => {
                              e.stopPropagation();
                              updateTodoMutation.mutate({
                                todoId: todo.id,
                                updates: { status: todo.status === "completed" ? "pending" : "completed" }
                              });
                            }}
                            className="cursor-pointer flex-shrink-0 mt-0.5 sm:mt-0"
                          >
                            {todo.status === "completed" ? (
                              <CheckCircle className="h-5 w-5 text-green-500" />
                            ) : (
                              <Circle className="h-5 w-5 text-muted-foreground hover:text-primary" />
                            )}
                          </div>

                          {assignee && (
                            <Avatar className="h-6 w-6 flex-shrink-0 mt-0.5 sm:mt-0" title={assignee.name || ''}>
                              {assignee.profilePhotoPath && (
                                <AvatarImage src={assignee.profilePhotoPath} />
                              )}
                              <AvatarFallback className="text-[9px]">
                                {(assignee.name || "?").split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2)}
                              </AvatarFallback>
                            </Avatar>
                          )}

                          {/* Todo content - title and metadata */}
                          <div 
                            className="flex-1 min-w-0 cursor-pointer"
                            onClick={() => setLocation(`/todos/${todo.id}`)}
                          >
                            {/* Title row */}
                            <div className="flex items-center gap-2">
                              <span className={cn(
                                "font-medium line-clamp-2 sm:truncate flex-1 min-w-0",
                                todo.status === "completed" && "line-through text-muted-foreground"
                              )}>
                                {todo.title}
                              </span>
                              {todo.priority && (
                                <Badge variant={getPriorityDisplay(todo.priority).variant} className="text-xs flex-shrink-0">
                                  {getPriorityDisplay(todo.priority).text}
                                </Badge>
                              )}
                            </div>
                          </div>

                          {/* Due Date - Clickable with popover */}
                          <Popover 
                            open={editingDueDateTodoId === todo.id}
                            onOpenChange={(open) => {
                              if (open) {
                                setEditingDueDateTodoId(todo.id);
                                if (todo.dueDate) {
                                  const dueDate = new Date(todo.dueDate);
                                  setSelectedDueDate(dueDate);
                                  setSelectedDueTime(
                                    `${String(dueDate.getHours()).padStart(2, '0')}:${String(dueDate.getMinutes()).padStart(2, '0')}`
                                  );
                                } else {
                                  setSelectedDueDate(undefined);
                                  setSelectedDueTime("12:00");
                                }
                              } else {
                                setEditingDueDateTodoId(null);
                                setSelectedDueDate(undefined);
                                setSelectedDueTime("12:00");
                              }
                            }}
                          >
                            <PopoverTrigger asChild>
                              <button
                                onClick={(e) => e.stopPropagation()}
                                className={cn(
                                  "flex items-center gap-1 text-xs sm:text-sm px-1 sm:px-2 py-1 rounded hover:bg-muted transition-colors flex-shrink-0",
                                  isOverdue ? "text-red-500" : "text-muted-foreground"
                                )}
                                data-testid={`button-due-date-${todo.id}`}
                              >
                                {isOverdue && <AlertCircle className="h-3 w-3" />}
                                <span className="hidden sm:inline">{todo.dueDate ? format(new Date(todo.dueDate), "MMM d h:mm a") : "No date"}</span>
                                <span className="sm:hidden">{todo.dueDate ? format(new Date(todo.dueDate), "M/d") : "Date"}</span>
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-3" align="center" onClick={(e) => e.stopPropagation()}>
                              <div className="space-y-3">
                                <CalendarComponent
                                  mode="single"
                                  selected={selectedDueDate}
                                  onSelect={setSelectedDueDate}
                                  initialFocus
                                  className="w-[280px]"
                                />
                                <div className="flex items-center gap-2 border-t pt-3">
                                  <Label className="text-sm">Time:</Label>
                                  <Input
                                    type="time"
                                    value={selectedDueTime}
                                    onChange={(e) => setSelectedDueTime(e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex-1"
                                  />
                                </div>
                                <div className="flex gap-2 border-t pt-3">
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      if (selectedDueDate) {
                                        const [hours, minutes] = selectedDueTime.split(':').map(Number);
                                        const dateWithTime = new Date(selectedDueDate);
                                        dateWithTime.setHours(hours, minutes, 0, 0);
                                        updateTodoMutation.mutate({
                                          todoId: todo.id,
                                          updates: { dueDate: dateWithTime.toISOString() }
                                        });
                                      }
                                      setEditingDueDateTodoId(null);
                                    }}
                                    disabled={!selectedDueDate}
                                    className="flex-1"
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      if (todo.dueDate) {
                                        updateTodoMutation.mutate({
                                          todoId: todo.id,
                                          updates: { dueDate: null }
                                        });
                                      }
                                      setEditingDueDateTodoId(null);
                                    }}
                                    className="flex-1"
                                  >
                                    Clear
                                  </Button>
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>

                          {/* Owner avatar - hidden on mobile */}
                          <div className="hidden sm:block flex-shrink-0 w-8">
                            {assignee ? (
                              <Avatar className="h-8 w-8">
                                <AvatarImage src={assignee.profilePhotoPath || undefined} />
                                <AvatarFallback className="text-xs">
                                  {assignee.name?.split(' ').map((n: string) => n[0]).join('').toUpperCase() || '?'}
                                </AvatarFallback>
                              </Avatar>
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                                <UserIcon className="h-4 w-4 text-muted-foreground" />
                              </div>
                            )}
                          </div>

                          {/* Actions dropdown */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0 flex-shrink-0 self-start sm:self-center">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={(e) => {
                                e.stopPropagation();
                                setLocation(`/todos/${todo.id}`);
                              }}>
                                <Eye className="h-4 w-4 mr-2" />
                                View Details
                              </DropdownMenuItem>
                              <DropdownMenuItem 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateTodoMutation.mutate({
                                    todoId: todo.id,
                                    updates: { archived: !(todo as any).archived }
                                  });
                                }}
                              >
                                <Archive className="h-4 w-4 mr-2" />
                                {(todo as any).archived ? "Unarchive" : "Archive"}
                              </DropdownMenuItem>
                              <DropdownMenuItem 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirm("Are you sure you want to delete this todo?")) {
                                    deleteTodoMutation.mutate(todo.id);
                                  }
                                }}
                                className="text-red-600"
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      );
                    })}
                    {filteredAndSortedTodos.length > displayLimit && (
                      <div className="flex justify-center pt-4 pb-2">
                        <Button
                          variant="outline"
                          onClick={() => setDisplayLimit(prev => prev + ITEMS_PER_PAGE)}
                          className="w-full max-w-xs"
                        >
                          Load More ({filteredAndSortedTodos.length - displayLimit} remaining)
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <CheckCircle className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                  <h2 className="text-xl font-semibold mb-2">Select a Team</h2>
                  <p className="text-muted-foreground">Choose a team from the sidebar to manage todos</p>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
      
      {/* Manage Recurring Dialog */}
      <ManageRecurringDialog
        isOpen={showManageRecurringDialog}
        onClose={() => setShowManageRecurringDialog(false)}
        onCreateNew={() => setShowNewRecurringTodoDialog(true)}
      />
      
      {/* Create New Recurring Todo Dialog */}
      <UniversalNewItemDialog
        isOpen={showNewRecurringTodoDialog}
        onClose={() => setShowNewRecurringTodoDialog(false)}
        onSuccess={(type, item) => {
          queryClient.invalidateQueries({ queryKey: ["/api/teams", effectiveTeamId, "todos"] });
          queryClient.invalidateQueries({ queryKey: ["/api/recurring-todos"] });
          toast({
            title: "Success",
            description: "Recurring todo created successfully",
          });
          setShowNewRecurringTodoDialog(false);
        }}
        defaultType="todo"
        selectedTeamId={selectedTeamId}
        defaultMakeRecurring={true}
      />
      
      {/* Create Todo from Issue Dialog */}
      <UniversalNewItemDialog
        isOpen={showCreateTodoDialog}
        onClose={handleCloseCreateDialog}
        onSuccess={handleTodoCreated}
        defaultType="todo"
        selectedTeamId={sourceIssue?.teamId || selectedTeamId}
      />
    </div>
  );
}