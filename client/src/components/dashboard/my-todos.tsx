import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckSquare, Plus, Calendar as CalendarIcon, Clock, ExternalLink, MoreHorizontal, RefreshCw, Archive, Timer, Mic, Search, Users, Target, Building2, ChevronDown, ChevronUp } from "lucide-react";
import { Todo, Team, Company } from "@shared/schema";
import { Link } from "wouter";
import { format, addDays, addWeeks, setHours, setMinutes, nextMonday } from "date-fns";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { RecurringTodoDialog } from "@/components/forms/recurring-todo-dialog";
import { TimeTrackingModal } from "@/components/time-tracking-modal";
import { TodoImageThumbnail } from "@/components/todo-image-generator";
import { OrgFilter } from "@/components/dashboard/org-filter";
import { useOrgFilter } from "@/hooks/use-org-filter";
// @ts-ignore
import confetti from "canvas-confetti";

interface MyTodosProps {
  teamId: string;
}

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case "1": return "bg-red-500";
    case "2": return "bg-orange-500"; 
    case "3": return "bg-yellow-500";
    case "4": return "bg-green-500";
    case "5": return "bg-blue-500";
    default: return "bg-gray-500";
  }
};

const formatDueDate = (dueDate: string) => {
  const date = new Date(dueDate);
  const today = new Date();
  const tomorrow = addDays(today, 1);
  
  // Check if the time is not default (not 00:00)
  const hasTime = date.getHours() !== 0 || date.getMinutes() !== 0;
  const timeStr = hasTime ? ` ${format(date, "h:mm a")}` : "";
  
  if (date.toDateString() === today.toDateString()) {
    return `Today${timeStr}`;
  }
  if (date.toDateString() === tomorrow.toDateString()) {
    return `Tomorrow${timeStr}`;
  }
  if (date < today) {
    return `Overdue (${format(date, "MMM d")}${timeStr})`;
  }
  return `${format(date, "MMM d")}${timeStr}`;
};

export default function MyTodos({ teamId }: MyTodosProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTodoTitle, setNewTodoTitle] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const today = new Date();
    today.setHours(17, 0, 0, 0); // Set to 5:00 PM today
    return today;
  });
  const [selectedTime, setSelectedTime] = useState({ hours: "17", minutes: "00" });
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingDueDate, setEditingDueDate] = useState<string | null>(null);
  const [editingPriority, setEditingPriority] = useState<string | null>(null);
  const [rescheduleLoading, setRescheduleLoading] = useState<{ [todoId: string]: string }>({});
  const [editingTime, setEditingTime] = useState({ hours: "5", minutes: "00", period: "PM" });
  const [recurringDialogOpen, setRecurringDialogOpen] = useState(false);
  const [selectedTodoForRecurring, setSelectedTodoForRecurring] = useState<Todo | null>(null);
  const [tempSelectedDate, setTempSelectedDate] = useState<Date | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<'all' | 'dueToday' | 'overdue' | 'noDueDate'>('all');
  
  // Collapsible state with localStorage persistence
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('myTodos_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });
  
  // Viewport detection for proper mobile/desktop separation
  const [isDesktop, setIsDesktop] = useState(() => {
    // Avoid hydration mismatch by checking if window exists
    if (typeof window !== 'undefined') {
      return window.matchMedia('(min-width: 640px)').matches;
    }
    return false;
  });
  
  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 640px)');
    setIsDesktop(mediaQuery.matches);
    
    const handleChange = (e: MediaQueryListEvent) => {
      setIsDesktop(e.matches);
    };
    
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Persist expanded state to localStorage
  useEffect(() => {
    localStorage.setItem('myTodos_expanded', String(isExpanded));
  }, [isExpanded]);

  const { data: userTodos, isLoading } = useQuery<Todo[]>({
    queryKey: [`/api/users/${user?.id}/assigned-todos`],
    enabled: !!user?.id,
    staleTime: 60000, // Cache for 1 minute to reduce API calls
  });

  // Fetch user's teams for team picker (current company only)
  const { data: userTeams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  // Fetch all teams across all companies for the teamId -> companyId mapping
  const { data: allUserTeams } = useQuery<Team[]>({
    queryKey: ["/api/user/all-teams"],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });

  // Fetch user's accounts (companies) for the org filter
  const { data: userCompanies } = useQuery<Company[]>({
    queryKey: ["/api/companies"],
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });

  // Org filter — uses accounts/companies the user belongs to
  const orgFilterItems = (userCompanies ?? []).map((c: Company) => ({ id: c.id, name: c.name }));
  const {
    selectedTeamIds: orgSelectedCompanyIds,
    toggleTeam: orgToggleCompany,
    selectAll: orgSelectAll,
    clearAll: orgClearAll,
    isAllSelected: orgIsAllSelected,
  } = useOrgFilter(orgFilterItems, "myTodos");

  // Map teamId -> companyId across ALL companies the user belongs to
  const teamCompanyMap = new Map<string, string>(
    (allUserTeams ?? []).map((t: Team) => [t.id, t.companyId])
  );

  // Set default team to user's private team when teams are loaded
  useEffect(() => {
    if (userTeams && userTeams.length > 0 && !selectedTeamId) {
      // Find user's private team or default to first team
      const privateTeam = userTeams.find((team: any) => team.name?.includes("Private") || team.isPrivate);
      const defaultTeam = privateTeam || userTeams[0];
      setSelectedTeamId(defaultTeam.id);
    }
  }, [userTeams, selectedTeamId]);

  const createTodoMutation = useMutation({
    mutationFn: (todoData: any) => apiRequest("POST", "/api/todos", todoData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/assigned-todos`] });
      setNewTodoTitle("");
      const today = new Date();
      today.setHours(17, 0, 0, 0);
      setSelectedDate(today);
      setSelectedTime({ hours: "17", minutes: "00" });
      // Reset to user's private team
      if (userTeams && userTeams.length > 0) {
        const privateTeam = userTeams.find((team: any) => team.name?.includes("Private") || team.isPrivate);
        const defaultTeam = privateTeam || userTeams[0];
        setSelectedTeamId(defaultTeam.id);
      }
      setShowCreateForm(false);
    },
  });

  const updateTodoMutation = useMutation({
    mutationFn: ({ todoId, updates }: { todoId: string; updates: any }) => 
      apiRequest("PATCH", `/api/todos/${todoId}`, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/assigned-todos`] });
      // Clear loading state for all reschedule operations
      setRescheduleLoading({});
    },
  });

  const archiveCompletedMutation = useMutation({
    mutationFn: async () => {
      const completedTodos = userTodos?.filter(todo => todo.status === "completed") || [];
      return Promise.all(
        completedTodos.map(todo => 
          apiRequest("PATCH", `/api/todos/${todo.id}`, { archived: true })
        )
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/assigned-todos`] });
      toast({
        title: "Success",
        description: `Archived ${completedTodosCount} completed todo${completedTodosCount !== 1 ? 's' : ''}.`,
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to archive completed todos. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleCreateTodo = () => {
    if (!newTodoTitle.trim() || !user?.id || !selectedTeamId) return;

    let dueDate: string | undefined;
    if (selectedDate) {
      // Combine date and time (already in 24-hour format)
      const combinedDateTime = new Date(selectedDate);
      combinedDateTime.setHours(parseInt(selectedTime.hours), parseInt(selectedTime.minutes), 0, 0);
      dueDate = combinedDateTime.toISOString();
    }

    createTodoMutation.mutate({
      title: newTodoTitle,
      description: "",
      teamId: selectedTeamId,
      assigneeId: user.id,
      priority: "3",
      status: "not_started",
      dueDate,
    });
  };

  const handleToggleComplete = (todo: Todo) => {
    const isCompleting = todo.status !== "completed";
    
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { status: todo.status === "completed" ? "not_started" : "completed" },
    });
    
    // Trigger celebration effect when completing a todo
    if (isCompleting) {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  };

  const handleReschedule = (todo: Todo, newDate: Date, type: string) => {
    console.log("Rescheduling todo:", todo.title, "to:", newDate.toISOString());
    
    // Set loading state
    setRescheduleLoading(prev => ({ ...prev, [todo.id]: type }));
    
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { dueDate: newDate.toISOString() },
    });
    
    // Show toast notification
    const formatDate = (date: Date) => {
      const today = new Date();
      const tomorrow = addDays(today, 1);
      
      if (date.toDateString() === today.toDateString()) {
        return 'today at 5PM';
      } else if (date.toDateString() === tomorrow.toDateString()) {
        return 'tomorrow at 5PM';
      } else {
        return format(date, 'MMM d \'at\' h:mm a');
      }
    };
    
    toast({
      title: "Todo Rescheduled",
      description: `"${todo.title}" has been rescheduled to ${formatDate(newDate)}`,
      duration: 3000,
    });
  };

  const getQuickRescheduleDate = (type: 'today' | 'tomorrow' | 'nextMonday' | 'nextWeek') => {
    const baseDate = new Date();
    
    let newDate: Date;
    switch (type) {
      case 'today':
        newDate = setMinutes(setHours(baseDate, 17), 0); // Today 5 PM
        break;
      case 'tomorrow':
        newDate = setMinutes(setHours(addDays(baseDate, 1), 17), 0); // Tomorrow 5 PM
        break;
      case 'nextMonday':
        newDate = setMinutes(setHours(nextMonday(baseDate), 17), 0); // Next Monday 5 PM
        break;
      case 'nextWeek':
        newDate = setMinutes(setHours(addWeeks(baseDate, 1), 17), 0); // 1 week later 5 PM
        break;
      default:
        newDate = setMinutes(setHours(baseDate, 17), 0);
    }
    
    return newDate;
  };

  const handleUpdatePriority = (todo: Todo, newPriority: string) => {
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { priority: newPriority },
    });
    setEditingPriority(null);
  };

  const handleUpdateDueDate = (todo: Todo, newDate: Date | undefined) => {
    if (!newDate) {
      updateTodoMutation.mutate({
        todoId: todo.id,
        updates: { dueDate: null },
      });
      setEditingDueDate(null);
      return;
    }

    // Combine the selected date with the selected time
    const combinedDateTime = new Date(newDate);
    let hours = parseInt(editingTime.hours);
    if (editingTime.period === "PM" && hours !== 12) {
      hours += 12;
    } else if (editingTime.period === "AM" && hours === 12) {
      hours = 0;
    }
    combinedDateTime.setHours(hours, parseInt(editingTime.minutes), 0, 0);
    
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { dueDate: combinedDateTime.toISOString() },
    });
    setEditingDueDate(null);
  };

  const handleStartEditDueDate = (todo: Todo) => {
    // First set up the date/time state
    if (todo.dueDate) {
      const currentDate = new Date(todo.dueDate);
      setTempSelectedDate(currentDate);
      const hours24 = currentDate.getHours();
      const period = hours24 >= 12 ? "PM" : "AM";
      let hours12 = hours24 % 12;
      if (hours12 === 0) hours12 = 12;
      setEditingTime({
        hours: hours12.toString(),
        minutes: currentDate.getMinutes().toString().padStart(2, '0'),
        period: period
      });
    } else {
      const today = new Date();
      today.setHours(17, 0, 0, 0);
      setTempSelectedDate(today);
      setEditingTime({ hours: "5", minutes: "00", period: "PM" });
    }
    
    // Then open the inline date picker by setting the state
    setEditingDueDate(todo.id);
  };

  const handleArchive = (todo: Todo) => {
    updateTodoMutation.mutate({
      todoId: todo.id,
      updates: { archived: true },
    });
    toast({
      title: "Todo Archived",
      description: `"${todo.title}" has been archived.`,
      duration: 3000,
    });
  };

  if (isLoading) {
    return (
      <Card className="flex flex-col">
        <CardHeader>
          <CardTitle>My Todos</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-3 bg-muted rounded-lg">
                <Skeleton className="h-5 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // First, filter by search query and sort (for badge counts - full dataset)
  const allSortedTodos = [...(userTodos ?? [])]
    .filter(todo => {
      // Filter by selected accounts/companies (only when user is in multiple accounts)
      if (orgFilterItems.length > 1) {
        const companyId = todo.teamId ? teamCompanyMap.get(todo.teamId) : undefined;
        if (!companyId || !orgSelectedCompanyIds.has(companyId)) return false;
      }
      // Filter by search query
      if (!searchQuery.trim()) return true;
      const query = searchQuery.toLowerCase();
      return todo.title.toLowerCase().includes(query) || 
             (todo.description && todo.description.toLowerCase().includes(query));
    })
    .sort((a, b) => {
      const now = new Date();
      const aDate = a.dueDate ? new Date(a.dueDate) : null;
      const bDate = b.dueDate ? new Date(b.dueDate) : null;
      
      // Both have no due date
      if (!aDate && !bDate) return 0;
      // Only a has no due date - goes to end
      if (!aDate) return 1;
      // Only b has no due date - goes to end
      if (!bDate) return -1;
      
      const aIsOverdue = aDate < now;
      const bIsOverdue = bDate < now;
      
      // Both overdue - earlier overdue items first
      if (aIsOverdue && bIsOverdue) return aDate.getTime() - bDate.getTime();
      // Only a is overdue - a comes first
      if (aIsOverdue && !bIsOverdue) return -1;
      // Only b is overdue - b comes first
      if (!aIsOverdue && bIsOverdue) return 1;
      
      // Both upcoming - earlier due dates first
      return aDate.getTime() - bDate.getTime();
    }) || [];

  // Calculate badge counts from full dataset
  const dueTodayCount = allSortedTodos.filter(todo => 
    todo.status !== "completed" &&
    todo.dueDate && 
    new Date(todo.dueDate).toDateString() === new Date().toDateString()
  ).length;

  const overdueTodosCount = allSortedTodos.filter(todo => {
    if (!todo.dueDate || todo.status === "completed") return false;
    const dueDate = new Date(todo.dueDate);
    const now = new Date();
    return dueDate < now;
  }).length;

  const totalNotArchivedCount = allSortedTodos.filter(todo => !todo.archived).length;

  const completedTodosCount = allSortedTodos.filter(todo => todo.status === "completed").length;

  const noDueDateCount = allSortedTodos.filter(todo => 
    !todo.dueDate && todo.status !== "completed"
  ).length;

  // Then apply active filter for display
  const sortedTodos = allSortedTodos.filter(todo => {
    const now = new Date();
    const dueDate = todo.dueDate ? new Date(todo.dueDate) : null;
    const isDueToday = dueDate && dueDate.toDateString() === now.toDateString() && todo.status !== "completed";
    const isOverdue = dueDate && dueDate < now && todo.status !== "completed";
    
    switch (activeFilter) {
      case 'dueToday':
        return isDueToday;
      case 'overdue':
        return isOverdue;
      case 'noDueDate':
        return !todo.dueDate && todo.status !== "completed";
      case 'all':
      default:
        return true;
    }
  });

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={isExpanded ? (userTodos && userTodos.length > 0 ? "relative h-[600px] max-h-[70vh] md:h-auto md:min-h-[400px] md:max-h-[600px] flex flex-col overflow-hidden" : "relative h-fit flex flex-col overflow-hidden") : "relative h-fit flex flex-col overflow-hidden"}>
        <CardHeader className="border-b border-border pb-3 sm:pb-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-col gap-2 min-w-0">
                <CollapsibleTrigger asChild>
                  <button className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -mx-2 px-2 rounded-md w-full sm:w-auto" data-testid="toggle-my-todos">
                    <CardTitle className="text-base sm:text-lg font-semibold text-card-foreground flex items-center gap-2">
                      My Todos
                    </CardTitle>
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50 sm:ml-2">
                      {isExpanded ? (
                        <ChevronUp className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-muted-foreground" />
                      )}
                    </div>
                  </button>
                </CollapsibleTrigger>
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <Badge 
                  variant="outline" 
                  className={cn(
                    "text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 whitespace-nowrap cursor-pointer transition-all",
                    activeFilter === 'dueToday' 
                      ? "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-400 dark:border-amber-600 ring-2 ring-amber-400 dark:ring-amber-600" 
                      : "hover:bg-muted"
                  )}
                  onClick={() => setActiveFilter(activeFilter === 'dueToday' ? 'all' : 'dueToday')}
                  data-testid="badge-due-today-stat"
                >
                  {dueTodayCount} Due Today
                </Badge>
                <Badge 
                  variant="outline" 
                  className={cn(
                    "text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 whitespace-nowrap cursor-pointer transition-all",
                    activeFilter === 'overdue'
                      ? "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 border-red-400 dark:border-red-600 ring-2 ring-red-400 dark:ring-red-600"
                      : "bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/30"
                  )}
                  onClick={() => setActiveFilter(activeFilter === 'overdue' ? 'all' : 'overdue')}
                  data-testid="badge-overdue-stat"
                >
                  {overdueTodosCount} Overdue
                </Badge>
                <Badge 
                  variant="outline" 
                  className={cn(
                    "text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 whitespace-nowrap cursor-pointer transition-all",
                    activeFilter === 'noDueDate'
                      ? "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-400 dark:border-gray-600 ring-2 ring-gray-400 dark:ring-gray-600"
                      : "bg-gray-50 dark:bg-gray-950/20 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-800 hover:bg-gray-100 dark:hover:bg-gray-800/50"
                  )}
                  onClick={() => setActiveFilter(activeFilter === 'noDueDate' ? 'all' : 'noDueDate')}
                  data-testid="badge-no-due-date-stat"
                >
                  {noDueDateCount} No Due Date
                </Badge>
                <Badge 
                  variant="outline" 
                  className={cn(
                    "text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 whitespace-nowrap cursor-pointer transition-all",
                    activeFilter === 'all'
                      ? "bg-primary/10 dark:bg-primary/20 text-primary border-primary ring-2 ring-primary/50"
                      : "hover:bg-muted"
                  )}
                  onClick={() => setActiveFilter('all')}
                  data-testid="badge-total-stat"
                >
                  {totalNotArchivedCount} Total
                </Badge>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <OrgFilter
                teams={orgFilterItems}
                selectedTeamIds={orgSelectedCompanyIds}
                onToggleTeam={orgToggleCompany}
                onSelectAll={orgSelectAll}
                onClearAll={orgClearAll}
                isAllSelected={orgIsAllSelected}
              />
              {completedTodosCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => archiveCompletedMutation.mutate()}
                  disabled={archiveCompletedMutation.isPending}
                  data-testid="button-archive-completed"
                  className="text-muted-foreground hover:text-foreground text-xs sm:text-sm h-8"
                >
                  <Archive className="h-3 w-3 sm:h-4 sm:w-4 sm:mr-1" />
                  <span className="hidden sm:inline">{archiveCompletedMutation.isPending ? "Archiving..." : `Archive ${completedTodosCount}`}</span>
                  <span className="sm:hidden">{completedTodosCount}</span>
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCreateForm(!showCreateForm)}
                data-testid="button-toggle-create-todo"
                className="text-xs sm:text-sm h-8"
              >
                <Plus className="h-3 w-3 sm:h-4 sm:w-4 sm:mr-1" />
                <span className="hidden sm:inline">Add Todo</span>
              </Button>
            </div>
          </div>
          {/* Search Input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search todos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9 text-sm"
              data-testid="input-search-todos"
            />
          </div>
        </div>
      </CardHeader>
      <CollapsibleContent className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <CardContent className="p-3 sm:p-6 flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Quick Create Form */}
        {showCreateForm && (
          <div className="mb-6 p-4 bg-muted rounded-lg border">
            <div className="space-y-3">
              <Input
                placeholder="What needs to be done?"
                value={newTodoTitle}
                onChange={(e) => setNewTodoTitle(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleCreateTodo()}
                data-testid="input-new-todo-title"
                autoFocus
              />
              <div className="space-y-3">
                {/* Team Selection */}
                <div>
                  <label className="text-sm font-medium mb-1 block">Team</label>
                  <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                    <SelectTrigger data-testid="select-team">
                      <SelectValue placeholder="Select team" />
                    </SelectTrigger>
                    <SelectContent>
                      {userTeams?.map((team: any) => (
                        <SelectItem key={team.id} value={team.id}>
                          {team.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Dialog open={showDatePicker} onOpenChange={setShowDatePicker}>
                    <DialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(
                          "justify-start text-left font-normal",
                          !selectedDate && "text-muted-foreground"
                        )}
                        data-testid="button-select-due-date"
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {selectedDate ? `${format(selectedDate, "PPP")} at ${selectedTime.hours}:${selectedTime.minutes}` : "Pick due date & time"}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[425px]">
                      <DialogHeader>
                        <DialogTitle>Set Due Date & Time</DialogTitle>
                        <DialogDescription>
                          Choose a date and time for this todo
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
                        <Calendar
                          mode="single"
                          selected={selectedDate}
                          onSelect={(date) => date && setSelectedDate(date)}
                          initialFocus
                          className="rounded-md border"
                        />
                        <div className="border-t pt-4">
                          <div className="flex items-center space-x-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium">Time:</span>
                            <Select value={selectedTime.hours} onValueChange={(value) => setSelectedTime(prev => ({ ...prev, hours: value }))}>
                              <SelectTrigger className="w-16">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Array.from({ length: 24 }, (_, i) => (
                                  <SelectItem key={i} value={i.toString().padStart(2, '0')}>
                                    {i.toString().padStart(2, '0')}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <span className="text-muted-foreground">:</span>
                            <Select value={selectedTime.minutes} onValueChange={(value) => setSelectedTime(prev => ({ ...prev, minutes: value }))}>
                              <SelectTrigger className="w-16">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {['00', '15', '30', '45'].map((minute) => (
                                  <SelectItem key={minute} value={minute}>
                                    {minute}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <Button onClick={() => setShowDatePicker(false)}>Done</Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                  <Button
                    size="sm"
                    onClick={handleCreateTodo}
                    disabled={!newTodoTitle.trim() || createTodoMutation.isPending}
                    data-testid="button-create-todo"
                  >
                    {createTodoMutation.isPending ? "Creating..." : "Create"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowCreateForm(false);
                      setNewTodoTitle("");
                      const today = new Date();
                      today.setHours(17, 0, 0, 0);
                      setSelectedDate(today);
                      setSelectedTime({ hours: "17", minutes: "00" });
                      // Reset to user's private team
                      if (userTeams && userTeams.length > 0) {
                        const privateTeam = userTeams.find((team: any) => team.name?.includes("Private") || team.isPrivate);
                        const defaultTeam = privateTeam || userTeams[0];
                        setSelectedTeamId(defaultTeam.id);
                      }
                    }}
                    data-testid="button-cancel-create-todo"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {sortedTodos.length === 0 ? (
          <div className="text-center py-8">
            <CheckSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No todos yet</p>
            <p className="text-sm text-muted-foreground mt-1">Create your first todo to get started!</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y space-y-2 sm:space-y-3" style={{ WebkitOverflowScrolling: 'touch' }}>
            {sortedTodos.map((todo, index) => {
              const isOverdue = todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed";
              const isDueToday = todo.dueDate && 
                new Date(todo.dueDate).toDateString() === new Date().toDateString();

              return (
                <div key={todo.id} className={cn(
                  "group border border-border/50 bg-card hover:bg-muted/30 rounded-lg transition-all duration-200",
                  isOverdue && "animate-pulse border-red-500 bg-red-50 dark:bg-red-950 dark:border-red-700",
                  isDueToday && !isOverdue && "border-green-400 bg-green-50/30 dark:bg-green-950/30 shadow-md shadow-green-300/30 dark:shadow-green-800/30 ring-1 ring-green-200 dark:ring-green-700"
                )} data-testid={`card-todo-${index}`}>
                  {/* Mobile: Clean vertical layout */}
                  <div className="block sm:hidden p-3 space-y-2">
                    {/* Row 1: Checkbox | Title | External Link */}
                    <div className="flex items-start gap-3">
                      <Checkbox 
                        checked={todo.status === "completed"}
                        onCheckedChange={() => handleToggleComplete(todo)}
                        className="text-blue-500 h-5 w-5 mt-0.5 flex-shrink-0"
                        data-testid={`checkbox-todo-mobile-${index}`}
                      />
                      <div className="flex-1 min-w-0">
                        <p className={cn(
                          "text-base font-medium leading-snug",
                          todo.status === "completed" ? "line-through text-muted-foreground" : 
                          isOverdue ? "text-card-foreground dark:text-white" : "text-card-foreground"
                        )} data-testid={`text-todo-title-mobile-${index}`}
                           title={todo.title}>
                          {todo.title}
                        </p>
                        {/* Badges row for Team/Goal/Company Goal/Limitless/Recurring */}
                        {((todo as any).teamName || (todo as any).goalTitle || (todo as any).goalPriority === "company" || todo.limitlessLifelogId || (todo.recurrenceType && todo.recurrenceType !== 'none')) && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {(todo as any).goalPriority === "company" && (
                              <Badge 
                                variant="default" 
                                className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs"
                                title="Company Goal"
                                data-testid={`badge-company-goal-mobile-${index}`}
                              >
                                <Building2 className="h-3 w-3" />
                                Company
                              </Badge>
                            )}
                            {(todo as any).teamName && (
                              <Badge 
                                variant="outline" 
                                className="flex items-center gap-1 text-sky-600 dark:text-sky-400 border-sky-300 dark:border-sky-700 text-xs"
                                title={`Team: ${(todo as any).teamName}`}
                                data-testid={`badge-team-mobile-${index}`}
                              >
                                <Users className="h-3 w-3" />
                                {(todo as any).teamName}
                              </Badge>
                            )}
                            {(todo as any).goalTitle && (
                              <Badge 
                                variant="outline" 
                                className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700 text-xs"
                                title={`Goal: ${(todo as any).goalTitle}`}
                                data-testid={`badge-goal-mobile-${index}`}
                              >
                                <Target className="h-3 w-3" />
                                {(todo as any).goalTitle}
                              </Badge>
                            )}
                            {todo.limitlessLifelogId && (
                              <Link href={`/limitless?lifelog=${todo.limitlessLifelogId}`}>
                                <Badge 
                                  variant="outline" 
                                  className="flex items-center gap-1 cursor-pointer hover:bg-purple-50 dark:hover:bg-purple-900/20 text-purple-600 dark:text-purple-400 border-purple-300 dark:border-purple-700 text-xs"
                                  title="From Limitless"
                                  data-testid={`badge-limitless-mobile-${index}`}
                                >
                                  <Mic className="h-3 w-3" />
                                  Limitless
                                </Badge>
                              </Link>
                            )}
                            {todo.recurrenceType && todo.recurrenceType !== 'none' && (
                              <Badge 
                                variant="outline" 
                                className="flex items-center gap-1 text-blue-600 dark:text-blue-400 border-blue-300 dark:border-blue-700 text-xs"
                                title={`Recurring ${todo.recurrenceType}`}
                              >
                                <RefreshCw className="h-3 w-3" />
                                {todo.recurrenceType}
                              </Badge>
                            )}
                          </div>
                        )}
                        {/* AI Generated Image Thumbnail - Mobile */}
                        {todo.generatedImageUrl && (
                          <div className="mt-2 max-w-[80px]">
                            <TodoImageThumbnail 
                              imageUrl={todo.generatedImageUrl} 
                              prompt={todo.generatedImagePrompt}
                            />
                          </div>
                        )}
                      </div>
                      <Link href={`/todos/${todo.id}`} data-testid={`link-todo-mobile-${index}`} className="flex-shrink-0">
                        <ExternalLink className="h-5 w-5 mt-0.5 text-muted-foreground" />
                      </Link>
                    </div>

                    {/* Row 2: Due Date (full width) */}
                    {editingDueDate === todo.id ? (
                      <Dialog open={true} onOpenChange={(open) => !open && setEditingDueDate(null)}>
                        <DialogContent className="w-[90vw] max-w-md p-0 gap-0">
                          <DialogHeader className="sr-only">
                            <DialogTitle>Edit Due Date</DialogTitle>
                          </DialogHeader>
                                  <div className="bg-card rounded-lg overflow-hidden">
                                    {/* Calendar */}
                                    <div className="p-3">
                                      <Calendar
                                        mode="single"
                                        selected={tempSelectedDate}
                                        onSelect={setTempSelectedDate}
                                        initialFocus
                                        className="rounded-md border-0 p-0 w-full"
                                        classNames={{
                                          months: "flex w-full flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0 flex-1",
                                          month: "space-y-4 w-full flex flex-col",
                                          caption: "flex justify-center pt-1 pb-3 relative items-center",
                                          caption_label: "text-sm font-medium text-foreground",
                                          caption_dropdowns: "flex justify-center gap-1",
                                          nav: "space-x-1 flex items-center",
                                          nav_button: "inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 border border-input bg-transparent shadow-sm hover:bg-accent hover:text-accent-foreground h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
                                          nav_button_previous: "absolute left-1",
                                          nav_button_next: "absolute right-1",
                                          table: "w-full border-collapse space-y-1",
                                          head_row: "flex",
                                          head_cell: "text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]",
                                          row: "flex w-full mt-2",
                                          cell: "relative p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([aria-selected])]:bg-accent [&:has([aria-selected].day-outside)]:bg-accent/50 [&:has([aria-selected].day-range-end)]:rounded-r-md",
                                          day: "inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 hover:bg-accent hover:text-accent-foreground h-8 w-8 p-0 font-normal aria-selected:opacity-100",
                                          day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                                          day_today: "bg-accent text-accent-foreground",
                                          day_outside: "day-outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30",
                                          day_disabled: "text-muted-foreground opacity-50",
                                          day_range_middle: "aria-selected:bg-accent aria-selected:text-accent-foreground",
                                          day_hidden: "invisible",
                                        }}
                                        components={{
                                          IconLeft: ({ ...props }) => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>,
                                          IconRight: ({ ...props }) => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>,
                                        }}
                                      />
                                    </div>
                                    
                                    {/* Time Selection */}
                                    <div className="px-3 py-3 border-t border-border bg-muted/20">
                                      <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                          <div className="flex items-center space-x-2">
                                            <Clock className="h-4 w-4 text-muted-foreground" />
                                            <span className="text-sm font-medium text-foreground">Time</span>
                                          </div>
                                          <div className="text-xs text-muted-foreground">
                                            {tempSelectedDate ? format(tempSelectedDate, "EEE, MMM d") : "Select date first"}
                                          </div>
                                        </div>
                                        <div className="flex items-center justify-center space-x-2">
                                          <Select value={editingTime.hours} onValueChange={(value) => setEditingTime({...editingTime, hours: value})}>
                                            <SelectTrigger className="w-20 h-10 text-center">
                                              <SelectValue placeholder="--" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {Array.from({ length: 12 }, (_, i) => (
                                                <SelectItem key={i + 1} value={(i + 1).toString()}>
                                                  {(i + 1).toString().padStart(2, '0')}
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                          <span className="text-lg font-medium text-muted-foreground">:</span>
                                          <Select value={editingTime.minutes} onValueChange={(value) => setEditingTime({...editingTime, minutes: value})}>
                                            <SelectTrigger className="w-20 h-10 text-center">
                                              <SelectValue placeholder="--" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {["00", "15", "30", "45"].map((minute) => (
                                                <SelectItem key={minute} value={minute}>
                                                  {minute}
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                          <Select value={editingTime.period} onValueChange={(value) => setEditingTime({...editingTime, period: value})}>
                                            <SelectTrigger className="w-20 h-10 text-center">
                                              <SelectValue placeholder="--" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              <SelectItem value="AM">AM</SelectItem>
                                              <SelectItem value="PM">PM</SelectItem>
                                            </SelectContent>
                                          </Select>
                                        </div>
                                      </div>
                                      
                                      {/* Action Buttons */}
                                      <div className="flex justify-between items-center space-x-2 pt-4">
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => {
                                            updateTodoMutation.mutate({
                                              todoId: todo.id,
                                              updates: { dueDate: null },
                                            });
                                            setEditingDueDate(null);
                                          }}
                                          className="text-muted-foreground hover:text-foreground"
                                        >
                                          Remove Date
                                        </Button>
                                        <div className="flex space-x-2">
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setEditingDueDate(null)}
                                          >
                                            Cancel
                                          </Button>
                                          <Button
                                            size="sm"
                                            onClick={() => handleUpdateDueDate(todo, tempSelectedDate)}
                                            disabled={!tempSelectedDate}
                                            className="min-w-16"
                                          >
                                            Save
                                          </Button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                        </DialogContent>
                      </Dialog>
                    ) : (
                      <button
                        onClick={() => handleStartEditDueDate(todo)}
                        className={cn(
                          "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                          isOverdue 
                            ? "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800" 
                            : isDueToday 
                            ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800"
                            : todo.dueDate
                            ? "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800"
                            : "text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                        )}
                        data-testid={`button-edit-due-date-mobile-${index}`}
                      >
                        <CalendarIcon className="h-4 w-4 flex-shrink-0" />
                        <span className="flex-1 text-left">
                          {todo.dueDate ? formatDueDate(typeof todo.dueDate === 'string' ? todo.dueDate : todo.dueDate.toISOString()) : "Set due date"}
                        </span>
                      </button>
                    )}
                    
                    {/* Row 3: Priority | Quick Actions | Timer */}
                    <div className="flex items-center gap-2">
                      {/* Priority */}
                      {editingPriority === todo.id ? (
                        <Select 
                          value={todo.priority || '3'} 
                          onValueChange={(value) => handleUpdatePriority(todo, value)}
                        >
                          <SelectTrigger className="h-9 text-sm px-3 w-auto min-w-24">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Critical</SelectItem>
                            <SelectItem value="2">High</SelectItem>
                            <SelectItem value="3">Medium</SelectItem>
                            <SelectItem value="4">Low</SelectItem>
                            <SelectItem value="5">Lowest</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <button
                          onClick={() => setEditingPriority(todo.id)}
                          className={cn(
                            "px-3 py-1.5 rounded-md text-sm font-medium",
                            todo.priority === "1" ? "text-white bg-red-500" :
                            todo.priority === "2" ? "text-white bg-orange-500" :
                            todo.priority === "3" ? "text-white bg-blue-500" :
                            todo.priority === "4" ? "text-white bg-green-500" :
                            "text-white bg-gray-500"
                          )}
                          data-testid={`button-edit-priority-mobile-${index}`}
                        >
                          {todo.priority === "1" ? "Critical" : 
                           todo.priority === "2" ? "High" : 
                           todo.priority === "3" ? "Medium" : 
                           todo.priority === "4" ? "Low" : "Lowest"}
                        </button>
                      )}
                      
                      {/* Quick Actions */}
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn(
                          "h-9 w-9 p-0 text-lg font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900",
                          rescheduleLoading[todo.id] === 'today' && "bg-blue-100 dark:bg-blue-800 animate-pulse"
                        )}
                        onClick={() => {
                          const newDate = getQuickRescheduleDate('today');
                          handleReschedule(todo, newDate, 'today');
                        }}
                        disabled={rescheduleLoading[todo.id] === 'today'}
                        data-testid={`button-reschedule-today-mobile-${index}`}
                        title="Today 5PM"
                      >
                        {rescheduleLoading[todo.id] === 'today' ? '⏳' : 'N'}
                      </Button>
                      
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn(
                          "h-9 w-9 p-0 text-lg font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900",
                          rescheduleLoading[todo.id] === 'tomorrow' && "bg-orange-100 dark:bg-orange-800 animate-pulse"
                        )}
                        onClick={() => {
                          const newDate = getQuickRescheduleDate('tomorrow');
                          handleReschedule(todo, newDate, 'tomorrow');
                        }}
                        disabled={rescheduleLoading[todo.id] === 'tomorrow'}
                        data-testid={`button-reschedule-tomorrow-mobile-${index}`}
                        title="Tomorrow 5PM"
                      >
                        {rescheduleLoading[todo.id] === 'tomorrow' ? '⏳' : 'T'}
                      </Button>
                      
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn(
                          "h-9 w-9 p-0 text-lg font-semibold text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900",
                          rescheduleLoading[todo.id] === 'nextMonday' && "bg-green-100 dark:bg-green-800 animate-pulse"
                        )}
                        onClick={() => {
                          const newDate = getQuickRescheduleDate('nextMonday');
                          handleReschedule(todo, newDate, 'nextMonday');
                        }}
                        disabled={rescheduleLoading[todo.id] === 'nextMonday'}
                        data-testid={`button-reschedule-monday-mobile-${index}`}
                        title="Next Monday 5PM"
                      >
                        {rescheduleLoading[todo.id] === 'nextMonday' ? '⏳' : 'M'}
                      </Button>
                      
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn(
                          "h-9 w-9 p-0 text-lg font-semibold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900",
                          rescheduleLoading[todo.id] === 'nextWeek' && "bg-purple-100 dark:bg-purple-800 animate-pulse"
                        )}
                        onClick={() => {
                          const newDate = getQuickRescheduleDate('nextWeek');
                          handleReschedule(todo, newDate, 'nextWeek');
                        }}
                        disabled={rescheduleLoading[todo.id] === 'nextWeek'}
                        data-testid={`button-reschedule-week-mobile-${index}`}
                        title="1 Week Later 5PM"
                      >
                        {rescheduleLoading[todo.id] === 'nextWeek' ? '⏳' : 'W'}
                      </Button>
                      
                      <TimeTrackingModal todoId={todo.id} todoTitle={todo.title}>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-9 w-9 p-0 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900"
                          data-testid={`button-time-track-mobile-${index}`}
                          title="Track Time"
                        >
                          <Timer className="h-4 w-4" />
                        </Button>
                      </TimeTrackingModal>
                      
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground hover:bg-muted"
                            data-testid={`button-more-mobile-${index}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => {
                            setSelectedTodoForRecurring(todo);
                            setRecurringDialogOpen(true);
                          }}>
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Make Recurring
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleArchive(todo)}>
                            <Archive className="h-4 w-4 mr-2" />
                            Archive
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  
                  {/* Desktop: Same vertical layout as mobile */}
                  <div className="hidden sm:block p-3 space-y-2">
                    {/* Row 1: Checkbox | Title | External Link */}
                    <div className="flex items-start gap-3">
                      <Checkbox 
                        checked={todo.status === "completed"}
                        onCheckedChange={() => handleToggleComplete(todo)}
                        className="text-blue-500 h-5 w-5 mt-0.5 flex-shrink-0"
                        data-testid={`checkbox-todo-${index}`}
                      />
                      <div className="flex-1 min-w-0">
                        <p className={cn(
                          "text-base font-medium leading-snug",
                          todo.status === "completed" ? "line-through text-muted-foreground" : 
                          isOverdue ? "text-card-foreground dark:text-white" : "text-card-foreground"
                        )} data-testid={`text-todo-title-${index}`}
                           title={todo.title}>
                          {todo.title}
                        </p>
                        {/* Badges row for Team/Goal/Company Goal/Limitless/Recurring */}
                        {((todo as any).teamName || (todo as any).goalTitle || (todo as any).goalPriority === "company" || todo.limitlessLifelogId || (todo.recurrenceType && todo.recurrenceType !== 'none')) && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {(todo as any).goalPriority === "company" && (
                              <Badge 
                                variant="default" 
                                className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs"
                                title="Company Goal"
                                data-testid={`badge-company-goal-${index}`}
                              >
                                <Building2 className="h-3 w-3" />
                                Company
                              </Badge>
                            )}
                            {(todo as any).teamName && (
                              <Badge 
                                variant="outline" 
                                className="flex items-center gap-1 text-sky-600 dark:text-sky-400 border-sky-300 dark:border-sky-700 text-xs"
                                title={`Team: ${(todo as any).teamName}`}
                                data-testid={`badge-team-${index}`}
                              >
                                <Users className="h-3 w-3" />
                                {(todo as any).teamName}
                              </Badge>
                            )}
                            {(todo as any).goalTitle && (
                              <Badge 
                                variant="outline" 
                                className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700 text-xs"
                                title={`Goal: ${(todo as any).goalTitle}`}
                                data-testid={`badge-goal-${index}`}
                              >
                                <Target className="h-3 w-3" />
                                {(todo as any).goalTitle}
                              </Badge>
                            )}
                            {todo.limitlessLifelogId && (
                              <Link href={`/limitless?lifelog=${todo.limitlessLifelogId}`}>
                                <Badge 
                                  variant="outline" 
                                  className="flex items-center gap-1 cursor-pointer hover:bg-purple-50 dark:hover:bg-purple-900/20 text-purple-600 dark:text-purple-400 border-purple-300 dark:border-purple-700 text-xs"
                                  title="From Limitless"
                                  data-testid={`badge-limitless-${index}`}
                                >
                                  <Mic className="h-3 w-3" />
                                  Limitless
                                </Badge>
                              </Link>
                            )}
                            {todo.recurrenceType && todo.recurrenceType !== 'none' && (
                              <Badge 
                                variant="outline" 
                                className="flex items-center gap-1 text-blue-600 dark:text-blue-400 border-blue-300 dark:border-blue-700 text-xs"
                                title={`Recurring ${todo.recurrenceType}`}
                              >
                                <RefreshCw className="h-3 w-3" />
                                {todo.recurrenceType}
                              </Badge>
                            )}
                          </div>
                        )}
                        {/* AI Generated Image Thumbnail */}
                        {todo.generatedImageUrl && (
                          <div className="mt-2 max-w-[120px]">
                            <TodoImageThumbnail 
                              imageUrl={todo.generatedImageUrl} 
                              prompt={todo.generatedImagePrompt}
                            />
                          </div>
                        )}
                      </div>
                      <Link href={`/todos/${todo.id}`} data-testid={`link-todo-${index}`} className="flex-shrink-0">
                        <ExternalLink className="h-5 w-5 mt-0.5 text-muted-foreground" />
                      </Link>
                    </div>

                    {/* Row 2: Due Date (full width) */}
                    <Dialog open={editingDueDate === todo.id} onOpenChange={(open) => !open && setEditingDueDate(null)}>
                      <DialogTrigger asChild>
                        <button
                          onClick={() => handleStartEditDueDate(todo)}
                          className={cn(
                            "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                            isOverdue 
                              ? "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800" 
                              : isDueToday 
                              ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800"
                              : todo.dueDate
                              ? "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800"
                              : "text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                          )}
                          data-testid={`button-edit-due-date-${index}`}
                        >
                          <CalendarIcon className="h-4 w-4 flex-shrink-0" />
                          <span className="flex-1 text-left">
                            {todo.dueDate ? formatDueDate(typeof todo.dueDate === 'string' ? todo.dueDate : todo.dueDate.toISOString()) : "Set due date"}
                          </span>
                        </button>
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-[425px]">
                        <DialogHeader>
                          <DialogTitle>Edit Due Date & Time</DialogTitle>
                          <DialogDescription>
                            {tempSelectedDate ? format(tempSelectedDate, "EEE, MMM d") : "Select a date and time"}
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                          {/* Calendar */}
                          <Calendar
                            mode="single"
                            selected={tempSelectedDate}
                            onSelect={setTempSelectedDate}
                            initialFocus
                            className="rounded-md border"
                          />
                          
                          {/* Time Selection */}
                          <div className="border-t pt-4">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                  <Clock className="h-4 w-4 text-muted-foreground" />
                                  <span className="text-sm font-medium text-foreground">Time</span>
                                </div>
                              </div>
                              <div className="flex items-center justify-center space-x-2">
                                <Select value={editingTime.hours} onValueChange={(value) => setEditingTime({...editingTime, hours: value})}>
                                  <SelectTrigger className="w-20 h-10 text-center">
                                    <SelectValue placeholder="--" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {Array.from({ length: 12 }, (_, i) => (
                                      <SelectItem key={i + 1} value={(i + 1).toString()}>
                                        {(i + 1).toString().padStart(2, '0')}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <span className="text-lg font-medium text-muted-foreground">:</span>
                                <Select value={editingTime.minutes} onValueChange={(value) => setEditingTime({...editingTime, minutes: value})}>
                                  <SelectTrigger className="w-20 h-10 text-center">
                                    <SelectValue placeholder="--" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {["00", "15", "30", "45"].map((minute) => (
                                      <SelectItem key={minute} value={minute}>
                                        {minute}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Select value={editingTime.period} onValueChange={(value) => setEditingTime({...editingTime, period: value})}>
                                  <SelectTrigger className="w-20 h-10 text-center">
                                    <SelectValue placeholder="--" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="AM">AM</SelectItem>
                                    <SelectItem value="PM">PM</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>
                            
                            {/* Action Buttons */}
                            <div className="flex justify-between items-center space-x-2 pt-4">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  updateTodoMutation.mutate({
                                    todoId: todo.id,
                                    updates: { dueDate: null },
                                  });
                                  setEditingDueDate(null);
                                }}
                                className="text-muted-foreground hover:text-foreground"
                              >
                                Remove Date
                              </Button>
                              <div className="flex space-x-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setEditingDueDate(null)}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => handleUpdateDueDate(todo, tempSelectedDate)}
                                  disabled={!tempSelectedDate}
                                  className="min-w-16"
                                >
                                  Save
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                    
                    {/* Row 3: Priority | Quick Actions | Timer */}
                    <div className="flex items-center gap-2">
                      {/* Priority */}
                      {editingPriority === todo.id ? (
                        <Select 
                          value={todo.priority || '3'} 
                          onValueChange={(value) => handleUpdatePriority(todo, value)}
                        >
                          <SelectTrigger className="h-9 text-sm px-3 w-auto min-w-24">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Critical</SelectItem>
                            <SelectItem value="2">High</SelectItem>
                            <SelectItem value="3">Medium</SelectItem>
                            <SelectItem value="4">Low</SelectItem>
                            <SelectItem value="5">Lowest</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <button
                          onClick={() => setEditingPriority(todo.id)}
                          className={cn(
                            "px-3 py-1.5 rounded-md text-sm font-medium",
                            todo.priority === "1" ? "text-white bg-red-500" :
                            todo.priority === "2" ? "text-white bg-orange-500" :
                            todo.priority === "3" ? "text-white bg-blue-500" :
                            todo.priority === "4" ? "text-white bg-green-500" :
                            "text-white bg-gray-500"
                          )}
                          data-testid={`button-edit-priority-${index}`}
                        >
                          {todo.priority === "1" ? "Critical" : 
                           todo.priority === "2" ? "High" : 
                           todo.priority === "3" ? "Medium" : 
                           todo.priority === "4" ? "Low" : "Lowest"}
                        </button>
                      )}
                      
                      {/* Quick Actions */}
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn(
                          "h-9 w-9 p-0 text-lg font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900",
                          rescheduleLoading[todo.id] === 'today' && "bg-blue-100 dark:bg-blue-800 animate-pulse"
                        )}
                        onClick={() => {
                          const newDate = getQuickRescheduleDate('today');
                          handleReschedule(todo, newDate, 'today');
                        }}
                        disabled={rescheduleLoading[todo.id] === 'today'}
                        data-testid={`button-reschedule-today-${index}`}
                        title="Today 5PM"
                      >
                        {rescheduleLoading[todo.id] === 'today' ? '⏳' : 'N'}
                      </Button>
                      
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn(
                          "h-9 w-9 p-0 text-lg font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900",
                          rescheduleLoading[todo.id] === 'tomorrow' && "bg-orange-100 dark:bg-orange-800 animate-pulse"
                        )}
                        onClick={() => {
                          const newDate = getQuickRescheduleDate('tomorrow');
                          handleReschedule(todo, newDate, 'tomorrow');
                        }}
                        disabled={rescheduleLoading[todo.id] === 'tomorrow'}
                        data-testid={`button-reschedule-tomorrow-${index}`}
                        title="Tomorrow 5PM"
                      >
                        {rescheduleLoading[todo.id] === 'tomorrow' ? '⏳' : 'T'}
                      </Button>
                      
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn(
                          "h-9 w-9 p-0 text-lg font-semibold text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900",
                          rescheduleLoading[todo.id] === 'nextMonday' && "bg-green-100 dark:bg-green-800 animate-pulse"
                        )}
                        onClick={() => {
                          const newDate = getQuickRescheduleDate('nextMonday');
                          handleReschedule(todo, newDate, 'nextMonday');
                        }}
                        disabled={rescheduleLoading[todo.id] === 'nextMonday'}
                        data-testid={`button-reschedule-monday-${index}`}
                        title="Next Monday 5PM"
                      >
                        {rescheduleLoading[todo.id] === 'nextMonday' ? '⏳' : 'M'}
                      </Button>
                      
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn(
                          "h-9 w-9 p-0 text-lg font-semibold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900",
                          rescheduleLoading[todo.id] === 'nextWeek' && "bg-purple-100 dark:bg-purple-800 animate-pulse"
                        )}
                        onClick={() => {
                          const newDate = getQuickRescheduleDate('nextWeek');
                          handleReschedule(todo, newDate, 'nextWeek');
                        }}
                        disabled={rescheduleLoading[todo.id] === 'nextWeek'}
                        data-testid={`button-reschedule-week-${index}`}
                        title="1 Week Later 5PM"
                      >
                        {rescheduleLoading[todo.id] === 'nextWeek' ? '⏳' : 'W'}
                      </Button>
                      
                      <TimeTrackingModal todoId={todo.id} todoTitle={todo.title}>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-9 w-9 p-0 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900"
                          data-testid={`button-time-track-${index}`}
                          title="Track Time"
                        >
                          <Timer className="h-4 w-4" />
                        </Button>
                      </TimeTrackingModal>
                      
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground hover:bg-muted"
                            data-testid={`button-more-${index}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => {
                            setSelectedTodoForRecurring(todo);
                            setRecurringDialogOpen(true);
                          }}>
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Make Recurring
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleArchive(todo)}>
                            <Archive className="h-4 w-4 mr-2" />
                            Archive
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        
        {/* Mobile Due Date Editor - Fixed positioning to prevent state resets */}
        {!isDesktop && editingDueDate && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setEditingDueDate(null)}>
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
              <div className="p-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">Set Due Date</h3>
                  <Button variant="ghost" size="sm" onClick={() => setEditingDueDate(null)}>×</Button>
                </div>
                <div className="space-y-4">
                  <Calendar
                    mode="single"
                    selected={tempSelectedDate}
                    onSelect={setTempSelectedDate}
                    initialFocus
                    className="rounded-md border w-full"
                  />
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Time</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Select value={editingTime.hours} onValueChange={(value) => setEditingTime({...editingTime, hours: value})}>
                        <SelectTrigger className="w-16" data-testid="select-hours">
                          <SelectValue placeholder="--" />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 12 }, (_, i) => (
                            <SelectItem key={i + 1} value={(i + 1).toString()}>
                              {(i + 1).toString().padStart(2, '0')}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span>:</span>
                      <Select value={editingTime.minutes} onValueChange={(value) => setEditingTime({...editingTime, minutes: value})}>
                        <SelectTrigger className="w-16" data-testid="select-minutes">
                          <SelectValue placeholder="--" />
                        </SelectTrigger>
                        <SelectContent>
                          {["00", "15", "30", "45"].map((minute) => (
                            <SelectItem key={minute} value={minute}>
                              {minute}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select value={editingTime.period} onValueChange={(value) => setEditingTime({...editingTime, period: value})}>
                        <SelectTrigger className="w-16" data-testid="select-period">
                          <SelectValue placeholder="--" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="AM">AM</SelectItem>
                          <SelectItem value="PM">PM</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex justify-between space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (editingDueDate) {
                          updateTodoMutation.mutate({
                            todoId: editingDueDate,
                            updates: { dueDate: null },
                          });
                        }
                        setEditingDueDate(null);
                      }}
                      data-testid="button-remove-date"
                    >
                      Remove
                    </Button>
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingDueDate(null)}
                        data-testid="button-cancel-date"
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          if (editingDueDate && tempSelectedDate) {
                            const selectedTodo = sortedTodos.find(t => t.id === editingDueDate);
                            if (selectedTodo) {
                              handleUpdateDueDate(selectedTodo, tempSelectedDate);
                            }
                          }
                          setEditingDueDate(null);
                        }}
                        disabled={!tempSelectedDate}
                        data-testid="button-save-date"
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Recurring Todo Dialog */}
        {selectedTodoForRecurring && (
          <RecurringTodoDialog
            isOpen={recurringDialogOpen}
            onClose={() => {
              setRecurringDialogOpen(false);
              setSelectedTodoForRecurring(null);
            }}
            todo={selectedTodoForRecurring}
          />
        )}
        </CardContent>
      </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}