import React, { useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { 
  ArrowLeft, 
  Edit, 
  Save, 
  X, 
  MessageCircle, 
  Target, 
  Calendar,
  CheckCircle2,
  Circle,
  Plus,
  Folder,
  Users,
  User as UserIcon,
  MoreVertical,
  Eye,
  Pencil
} from "lucide-react";
import { format } from "date-fns";
import type { Goal, GoalComment, GoalTodo, GoalIssue, GoalMilestone, Todo, Issue, User, Team } from "@shared/schema";

interface GoalWithDetails extends Goal {
  assignee?: User;
  comments?: (GoalComment & { user: User })[];
  goalTodos?: (GoalTodo & { todo: Todo })[];
  goalIssues?: (GoalIssue & { issue: Issue })[];
  milestones?: GoalMilestone[];
}

export default function GoalDetailsPage() {
  const params = useParams();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  
  // Manual extraction since useParams() isn't working
  const goalId = params.goalId || location.split('/').pop();
  
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editedDescription, setEditedDescription] = useState("");
  const [isEditingDueDate, setIsEditingDueDate] = useState(false);
  const [isEditingTeam, setIsEditingTeam] = useState(false);
  const [isEditingOwner, setIsEditingOwner] = useState(false);
  const [editedDueDate, setEditedDueDate] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>();
  const [newComment, setNewComment] = useState("");
  const [newMilestone, setNewMilestone] = useState({ title: "", description: "", dueDate: "" });
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [quickTodoTitle, setQuickTodoTitle] = useState("");
  const [quickTodoAssignee, setQuickTodoAssignee] = useState("unassigned");
  const [quickIssueTitle, setQuickIssueTitle] = useState("");
  const [quickIssueAssignee, setQuickIssueAssignee] = useState("unassigned");
  const [quickIssuePriority, setQuickIssuePriority] = useState("3");
  
  // @mention functionality
  const [showMentionSuggestions, setShowMentionSuggestions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [cursorPosition, setCursorPosition] = useState(0);


  // Fetch goal details
  const { data: goal, isLoading, error } = useQuery<GoalWithDetails>({
    queryKey: [`/api/goals/${goalId}/details`],
    queryFn: async () => {
      const res = await fetch(`/api/goals/${goalId}/details`, {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch goal: ${res.status}`);
      }
      return res.json();
    },
    enabled: !!goalId,
    retry: 1,
  });

  // Fetch team members for @mentions
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ['/api/teams', goal?.teamId, 'members'],
    enabled: !!goal?.teamId && !!goal.teamId,
  });

  // Fetch team information
  const { data: teams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Get the current team
  const currentTeam = teams?.find(team => team.id === goal?.teamId);

  // Toggle todo status
  const toggleTodoStatusMutation = useMutation({
    mutationFn: async ({ todoId, completed }: { todoId: string; completed: boolean }) => {
      return apiRequest('PATCH', `/api/todos/${todoId}`, { completed: !completed });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      toast({
        title: "Todo updated",
        description: "Todo status has been updated successfully."
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update todo status.",
        variant: "destructive"
      });
    }
  });

  const handleToggleTodoStatus = (todoId: string, completed: boolean) => {
    toggleTodoStatusMutation.mutate({ todoId, completed });
  };

  const handleQuickEditTodo = (todo: Todo) => {
    // Navigate to todos page with highlight to allow editing
    setLocation(`/todos?highlight=${todo.id}`);
  };

  // Update team mutation
  const updateTeamMutation = useMutation({
    mutationFn: async (teamId: string) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { teamId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditingTeam(false);
      toast({ title: "Goal team updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update goal team", variant: "destructive" });
    },
  });

  // Update owner mutation
  const updateOwnerMutation = useMutation({
    mutationFn: async (assigneeId: string) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { assigneeId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditingOwner(false);
      toast({ title: "Goal owner updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update goal owner", variant: "destructive" });
    },
  });

  // Handle @mention input
  const handleCommentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart;
    
    setNewComment(value);
    setCursorPosition(cursorPos);
    
    // Check if user is typing @mention
    const textBeforeCursor = value.slice(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');
    
    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
      
      // Check if there's no space after @ (valid mention)
      if (textAfterAt.indexOf(' ') === -1 && textAfterAt.length >= 0) {
        setMentionQuery(textAfterAt.toLowerCase());
        setShowMentionSuggestions(true);
      } else {
        setShowMentionSuggestions(false);
      }
    } else {
      setShowMentionSuggestions(false);
    }
  };

  // Insert mention into text
  const insertMention = (user: User) => {
    const textBeforeCursor = newComment.slice(0, cursorPosition);
    const textAfterCursor = newComment.slice(cursorPosition);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');
    
    const beforeAt = newComment.slice(0, lastAtIndex);
    const mention = `@${user.name} `;
    const newText = beforeAt + mention + textAfterCursor;
    
    setNewComment(newText);
    setShowMentionSuggestions(false);
    setMentionQuery("");
  };

  // Filter team members for mention suggestions
  const mentionSuggestions = teamMembers?.filter(member => 
    member.name.toLowerCase().includes(mentionQuery) ||
    member.username.toLowerCase().includes(mentionQuery)
  ) || [];


  // Update description mutation
  const updateDescriptionMutation = useMutation({
    mutationFn: async (description: string) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { description });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditingDescription(false);
      toast({ title: "Description updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update description", variant: "destructive" });
    },
  });

  // Update due date mutation
  const updateDueDateMutation = useMutation({
    mutationFn: async (dueDate: string | null) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { dueDate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditingDueDate(false);
      toast({ title: "Due date updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update due date", variant: "destructive" });
    },
  });

  // Add comment mutation
  const addCommentMutation = useMutation({
    mutationFn: async (content: string) => {
      return apiRequest('POST', `/api/goals/${goalId}/comments`, { content });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setNewComment("");
      toast({ title: "Comment added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to add comment", variant: "destructive" });
    },
  });

  // Add milestone mutation
  const addMilestoneMutation = useMutation({
    mutationFn: async (milestone: { title: string; description?: string; dueDate?: string }) => {
      return apiRequest('POST', `/api/goals/${goalId}/milestones`, {
        ...milestone,
        dueDate: milestone.dueDate ? new Date(milestone.dueDate).toISOString() : null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setNewMilestone({ title: "", description: "", dueDate: "" });
      setShowAddMilestone(false);
      toast({ title: "Milestone added successfully" });
    },
    onError: () => {
      toast({ title: "Failed to add milestone", variant: "destructive" });
    },
  });

  // Toggle milestone completion
  const toggleMilestoneMutation = useMutation({
    mutationFn: async ({ milestoneId, completed }: { milestoneId: string; completed: boolean }) => {
      return apiRequest('PATCH', `/api/milestones/${milestoneId}`, { 
        completed, 
        completedAt: completed ? new Date().toISOString() : null 
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
    },
  });

  // Update goal status mutation
  const updateStatusMutation = useMutation({
    mutationFn: async (status: string) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/teammates'] });
      toast({ title: "Goal status updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update goal status", variant: "destructive" });
    },
  });

  // Update goal priority mutation
  const updatePriorityMutation = useMutation({
    mutationFn: async (priority: string) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { priority });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/teammates'] });
      toast({ title: "Goal priority updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update goal priority", variant: "destructive" });
    },
  });

  const handleStartEditDescription = () => {
    setEditedDescription(goal?.description || "");
    setIsEditingDescription(true);
  };

  const handleSaveDescription = () => {
    updateDescriptionMutation.mutate(editedDescription);
  };

  const handleCancelEditDescription = () => {
    setIsEditingDescription(false);
    setEditedDescription("");
  };

  const handleStartEditDueDate = () => {
    setSelectedDate(goal?.dueDate ? new Date(goal.dueDate) : undefined);
    setEditedDueDate(goal?.dueDate ? format(new Date(goal.dueDate), 'yyyy-MM-dd') : "");
    setIsEditingDueDate(true);
  };

  const handleSaveDueDate = () => {
    const dateToSave = selectedDate ? selectedDate.toISOString() : null;
    updateDueDateMutation.mutate(dateToSave);
  };

  const handleCancelEditDueDate = () => {
    setIsEditingDueDate(false);
    setEditedDueDate("");
    setSelectedDate(undefined);
  };

  const handleAddComment = () => {
    if (newComment.trim()) {
      addCommentMutation.mutate(newComment);
    }
  };

  const handleAddMilestone = () => {
    if (newMilestone.title.trim()) {
      addMilestoneMutation.mutate(newMilestone);
    }
  };

  const handleStatusUpdate = (status: string) => {
    updateStatusMutation.mutate(status);
  };

  const handlePriorityUpdate = (priority: string) => {
    updatePriorityMutation.mutate(priority);
  };

  // Quick todo creation mutation
  const quickCreateTodoMutation = useMutation({
    mutationFn: async (title: string) => {
      const todoData = {
        title,
        description: "",
        priority: "3",
        teamId: goal?.teamId,
        assigneeId: quickTodoAssignee === "unassigned" ? undefined : quickTodoAssignee,
        goalId: goal?.id,
      };
      const res = await apiRequest("POST", "/api/todos", todoData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setQuickTodoTitle("");
      setQuickTodoAssignee(user?.id || "unassigned");
      toast({
        title: "Success",
        description: "Todo created and linked to goal successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create todo",
        variant: "destructive",
      });
    },
  });

  // Quick issue creation mutation
  const quickCreateIssueMutation = useMutation({
    mutationFn: async (title: string) => {
      const issueData = {
        title,
        description: "",
        priority: quickIssuePriority as "1" | "2" | "3" | "4" | "5",
        teamId: goal?.teamId,
        reporterId: user?.id,
        assigneeId: quickIssueAssignee === "unassigned" ? undefined : quickIssueAssignee,
        goalId: goal?.id,
      };
      const res = await apiRequest("POST", "/api/issues", issueData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setQuickIssueTitle("");
      setQuickIssueAssignee(user?.id || "unassigned");
      setQuickIssuePriority("3");
      toast({
        title: "Success",
        description: "Issue created and linked to goal successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create issue",
        variant: "destructive",
      });
    },
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case "on_track": return "bg-green-500 hover:bg-green-600 text-white";
      case "off_track": return "bg-orange-500 hover:bg-orange-600 text-white";
      case "completed": return "bg-blue-500 hover:bg-blue-600 text-white";
      case "failed": return "bg-red-500 hover:bg-red-600 text-white";
      case "archived": return "bg-gray-500 hover:bg-gray-600 text-white";
      default: return "bg-gray-500 hover:bg-gray-600 text-white";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "on_track": return "On Track";
      case "off_track": return "Off Track";
      case "completed": return "Completed";
      case "failed": return "Failed";
      case "archived": return "Archived";
      default: return status;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "company": return "bg-red-500 text-white";
      case "team": return "bg-orange-500 text-white";
      case "personal": return "bg-blue-500 text-white";
      default: return "bg-blue-500 text-white";
    }
  };

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case "company": return "Company";
      case "team": return "Team";
      case "personal": return "Personal";
      default: return "Personal";
    }
  };

  const priorityOptions = [
    { value: "company", label: "Company", color: "bg-red-500" },
    { value: "team", label: "Team", color: "bg-orange-500" },
    { value: "personal", label: "Personal", color: "bg-blue-500" }
  ];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400"></div>
      </div>
    );
  }

  if (error || !goal) {
    console.error('Goal fetch error:', error);
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Goal not found</h3>
          <p className="text-gray-600 dark:text-gray-400 mt-2">{error ? error.message : "The goal you're looking for doesn't exist."}</p>
          <Button 
            onClick={() => setLocation("/goals")} 
            variant="outline" 
            className="mt-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Goals
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={null}
        teams={[]}
        selectedTeamId=""
        onTeamChange={() => {}}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {}} 
          teams={[]}
          selectedTeamId=""
          onTeamChange={() => {}}
        />
        <main className="flex-1 overflow-auto p-6">
          <div className="space-y-6" data-testid="goal-details-page">
            {/* Header */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-sm">
              {/* Navigation */}
              <div className="mb-6">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setLocation("/goals")}
                  className="text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                  data-testid="button-back-to-goals"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Goals
                </Button>
              </div>

              {/* Goal Title */}
              <div className="mb-6">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2" data-testid="text-goal-title">
                  {goal.title}
                </h1>
                {goal.description && (
                  <p className="text-gray-600 dark:text-gray-400 text-lg leading-relaxed line-clamp-2">
                    {goal.description}
                  </p>
                )}
              </div>

              {/* Goal Metadata */}
              <div className="flex flex-wrap items-center gap-6">
                {/* Priority Dropdown */}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Priority:</span>
                  <Select 
                    value={goal.priority || 'personal'} 
                    onValueChange={handlePriorityUpdate}
                    disabled={updatePriorityMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-44 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-priority-trigger"
                    >
                      <SelectValue>
                        <span className={`font-medium ${
                          goal.priority === 'company' ? 'text-red-700 dark:text-red-300' :
                          goal.priority === 'team' ? 'text-orange-700 dark:text-orange-300' :
                          goal.priority === 'personal' ? 'text-blue-700 dark:text-blue-300' :
                          'text-blue-700 dark:text-blue-300'
                        }`}>
                          {getPriorityLabel(goal.priority || 'personal')}
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent data-testid="select-priority-content">
                      <SelectItem value="company" data-testid="select-priority-company">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-red-500"></div>
                          <span>Company</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="team" data-testid="select-priority-team">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-orange-500"></div>
                          <span>Team</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="personal" data-testid="select-priority-personal">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                          <span>Personal</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {/* Status Dropdown */}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Status:</span>
                  <Select 
                    value={goal.status || 'on_track'} 
                    onValueChange={handleStatusUpdate}
                    disabled={updateStatusMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-44 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-status-trigger"
                    >
                      <SelectValue>
                        <span className={`font-medium ${
                          goal.status === 'on_track' ? 'text-green-700 dark:text-green-300' :
                          goal.status === 'off_track' ? 'text-orange-700 dark:text-orange-300' :
                          goal.status === 'completed' ? 'text-blue-700 dark:text-blue-300' :
                          goal.status === 'failed' ? 'text-red-700 dark:text-red-300' :
                          'text-gray-700 dark:text-gray-300'
                        }`}>
                          {getStatusLabel(goal.status || 'on_track')}
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent data-testid="select-status-content">
                      <SelectItem value="on_track" data-testid="select-status-on-track">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-green-500"></div>
                          <span>On Track</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="off_track" data-testid="select-status-off-track">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-orange-500"></div>
                          <span>Off Track</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="completed" data-testid="select-status-completed">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                          <span>Completed</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="failed" data-testid="select-status-failed">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-red-500"></div>
                          <span>Failed</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="archived" data-testid="select-status-archived">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-gray-500"></div>
                          <span>Archived</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Progress Indicator */}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Progress:</span>
                  <div className="flex items-center gap-2">
                    <div className="w-20 bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                      <div 
                        className="bg-cyan-500 h-2 rounded-full transition-all"
                        style={{ width: `${goal.progress}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 min-w-[3rem]">
                      {goal.progress}%
                    </span>
                  </div>
                </div>

                {/* Due Date */}
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Due:</span>
                  <div className="flex items-center gap-1">
                    <Calendar className="h-4 w-4 text-gray-400" />
                    {isEditingDueDate ? (
                      <div className="flex items-center gap-2">
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-sm font-medium"
                              data-testid="button-open-calendar"
                            >
                              <Calendar className="mr-2 h-3 w-3" />
                              {selectedDate ? format(selectedDate, 'MMM d, yyyy') : 'Pick a date'}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <CalendarComponent
                              mode="single"
                              selected={selectedDate}
                              onSelect={setSelectedDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                        <Button 
                          size="sm" 
                          variant="ghost"
                          onClick={handleSaveDueDate}
                          disabled={updateDueDateMutation.isPending}
                          className="h-6 w-6 p-0"
                          data-testid="button-save-due-date"
                        >
                          <Save className="h-3 w-3" />
                        </Button>
                        <Button 
                          size="sm" 
                          variant="ghost"
                          onClick={handleCancelEditDueDate}
                          className="h-6 w-6 p-0"
                          data-testid="button-cancel-edit-due-date"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : (
                      <span 
                        className="text-sm font-medium text-gray-900 dark:text-gray-100 cursor-pointer hover:text-cyan-500 transition-colors"
                        onClick={handleStartEditDueDate}
                        data-testid="text-goal-due-date"
                      >
                        {goal.dueDate ? format(new Date(goal.dueDate), 'MMM d, yyyy') : 'Set due date'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Team */}
                {currentTeam && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Team:</span>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 bg-purple-500 rounded-full flex items-center justify-center text-white text-xs font-medium">
                        {currentTeam.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{currentTeam.name}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsEditingTeam(true)}
                        className="h-6 w-6 p-0 ml-1"
                        data-testid="button-edit-team-header"
                      >
                        <Edit className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                )}

                {/* Goal Owner */}
                {goal.assignee && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Owner:</span>
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 bg-cyan-500 rounded-full flex items-center justify-center text-white text-xs font-medium">
                        {goal.assignee.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{goal.assignee.name}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsEditingOwner(true)}
                        className="h-6 w-6 p-0 ml-1"
                        data-testid="button-edit-owner-header"
                      >
                        <Edit className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Main Content */}
              <div className="lg:col-span-2 space-y-6">
                {/* Description */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-5 w-5 text-cyan-400" />
                      Full Description
                    </CardTitle>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={handleStartEditDescription}
                      data-testid="button-edit-description"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {isEditingDescription ? (
                      <div className="space-y-4">
                        <Textarea
                          value={editedDescription}
                          onChange={(e) => setEditedDescription(e.target.value)}
                          placeholder="Enter goal description..."
                          className="min-h-32"
                          data-testid="textarea-edit-description"
                        />
                        <div className="flex gap-2">
                          <Button 
                            onClick={handleSaveDescription} 
                            disabled={updateDescriptionMutation.isPending}
                            data-testid="button-save-description"
                          >
                            <Save className="h-4 w-4 mr-2" />
                            Save
                          </Button>
                          <Button 
                            variant="outline" 
                            onClick={handleCancelEditDescription}
                            data-testid="button-cancel-description"
                          >
                            <X className="h-4 w-4 mr-2" />
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="prose dark:prose-invert max-w-none">
                        <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed" data-testid="text-goal-description">
                          {goal.description || "No detailed description provided. Click the edit button to add more details about this goal."}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Related Todos & Issues */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-5 w-5 text-blue-400" />
                      Related Todos & Issues
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-6">
                      {/* Quick Todo Creation */}
                      <div className="border-b pb-4">
                        <h4 className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                          <Plus className="h-4 w-4" />
                          Quick Add Todo
                        </h4>
                        <div className="space-y-3">
                          <div className="flex gap-2">
                            <Input
                              placeholder="Enter todo title and press Enter..."
                              value={quickTodoTitle}
                              onChange={(e) => setQuickTodoTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && quickTodoTitle.trim()) {
                                  quickCreateTodoMutation.mutate(quickTodoTitle.trim());
                                }
                              }}
                              disabled={quickCreateTodoMutation.isPending}
                              className="flex-1"
                              data-testid="input-quick-todo-goal"
                            />
                            <Button
                              onClick={() => quickCreateTodoMutation.mutate(quickTodoTitle.trim())}
                              disabled={!quickTodoTitle.trim() || quickCreateTodoMutation.isPending}
                              size="sm"
                              className="bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600"
                              data-testid="button-save-quick-todo-goal"
                            >
                              {quickCreateTodoMutation.isPending ? "Adding..." : <Plus className="h-4 w-4" />}
                            </Button>
                          </div>
                          <div className="flex gap-2">
                            <Select value={quickTodoAssignee} onValueChange={setQuickTodoAssignee}>
                              <SelectTrigger className="w-40" data-testid="select-quick-todo-assignee-goal">
                                <SelectValue placeholder="Assignee" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                {teamMembers?.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>

                      {/* Quick Issue Creation */}
                      <div className="border-b pb-4">
                        <h4 className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                          <Plus className="h-4 w-4" />
                          Quick Add Issue
                        </h4>
                        <div className="space-y-3">
                          <div className="flex gap-2">
                            <Input
                              placeholder="Enter issue title and press Enter..."
                              value={quickIssueTitle}
                              onChange={(e) => setQuickIssueTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && quickIssueTitle.trim()) {
                                  quickCreateIssueMutation.mutate(quickIssueTitle.trim());
                                }
                              }}
                              disabled={quickCreateIssueMutation.isPending}
                              className="flex-1"
                              data-testid="input-quick-issue-goal"
                            />
                            <Button
                              onClick={() => quickCreateIssueMutation.mutate(quickIssueTitle.trim())}
                              disabled={!quickIssueTitle.trim() || quickCreateIssueMutation.isPending}
                              size="sm"
                              className="bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-600 hover:to-orange-600"
                              data-testid="button-save-quick-issue-goal"
                            >
                              {quickCreateIssueMutation.isPending ? "Adding..." : <Plus className="h-4 w-4" />}
                            </Button>
                          </div>
                          <div className="flex gap-2">
                            <Select value={quickIssueAssignee} onValueChange={setQuickIssueAssignee}>
                              <SelectTrigger className="w-40" data-testid="select-quick-issue-assignee-goal">
                                <SelectValue placeholder="Assignee" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                {teamMembers?.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Select value={quickIssuePriority} onValueChange={setQuickIssuePriority}>
                              <SelectTrigger className="w-40" data-testid="select-quick-issue-priority-goal">
                                <SelectValue placeholder="Priority" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="1">Priority 1 (Lowest)</SelectItem>
                                <SelectItem value="2">Priority 2</SelectItem>
                                <SelectItem value="3">Priority 3</SelectItem>
                                <SelectItem value="4">Priority 4</SelectItem>
                                <SelectItem value="5">Priority 5 (Highest)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>

                      {/* Related Todos */}
                      {goal.goalTodos && goal.goalTodos.length > 0 && (
                        <div>
                          <h4 className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-2">Todos</h4>
                          <div className="space-y-2">
                            {goal.goalTodos.map((gt) => (
                              <div 
                                key={gt.id} 
                                className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors group"
                                data-testid={`related-todo-${gt.todo.id}`}
                              >
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className={cn(
                                    "h-5 w-5 p-0 shrink-0",
                                    gt.todo.status === 'completed' 
                                      ? "text-green-600 hover:text-green-700" 
                                      : "text-gray-400 hover:text-green-600"
                                  )}
                                  onClick={() => handleToggleTodoStatus(gt.todo.id, gt.todo.status === 'completed')}
                                  data-testid={`button-toggle-todo-${gt.todo.id}`}
                                >
                                  {gt.todo.status === 'completed' ? (
                                    <CheckCircle2 className="h-4 w-4" />
                                  ) : (
                                    <Circle className="h-4 w-4" />
                                  )}
                                </Button>
                                
                                <div 
                                  className="flex-1 cursor-pointer"
                                  onClick={() => setLocation(`/todos?highlight=${gt.todo.id}`)}
                                >
                                  <h5 className={cn(
                                    "font-medium text-sm",
                                    gt.todo.status === 'completed' 
                                      ? "line-through text-gray-500 dark:text-gray-400" 
                                      : "text-gray-900 dark:text-gray-100"
                                  )}>
                                    {gt.todo.title}
                                  </h5>
                                  {gt.todo.description && (
                                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                                      {gt.todo.description}
                                    </p>
                                  )}
                                  <div className="flex items-center gap-4 mt-2 text-xs text-gray-500 dark:text-gray-400">
                                    {gt.todo.dueDate && (
                                      <span className="flex items-center gap-1">
                                        <Calendar className="h-3 w-3" />
                                        {format(new Date(gt.todo.dueDate), 'MMM d')}
                                      </span>
                                    )}
                                    {gt.todo.assigneeId && (
                                      <span className="flex items-center gap-1">
                                        <UserIcon className="h-3 w-3" />
                                        {teamMembers?.find(m => m.id === gt.todo.assigneeId)?.name || 'Unknown'}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 w-6 p-0"
                                        data-testid={`button-todo-menu-${gt.todo.id}`}
                                      >
                                        <MoreVertical className="h-3 w-3" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem 
                                        onClick={() => setLocation(`/todos?highlight=${gt.todo.id}`)}
                                        data-testid={`menu-view-todo-${gt.todo.id}`}
                                      >
                                        <Eye className="mr-2 h-4 w-4" />
                                        View Details
                                      </DropdownMenuItem>
                                      <DropdownMenuItem 
                                        onClick={() => handleQuickEditTodo(gt.todo)}
                                        data-testid={`menu-edit-todo-${gt.todo.id}`}
                                      >
                                        <Pencil className="mr-2 h-4 w-4" />
                                        Quick Edit
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Related Issues - you'll need to add this part if needed */}
                    </div>
                  </CardContent>
                </Card>

                {/* Comments */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageCircle className="h-5 w-5 text-cyan-400" />
                      Comments ({goal.comments?.length || 0})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Add Comment */}
                    <div className="space-y-3 relative">
                      <div className="relative">
                        <Textarea
                          value={newComment}
                          onChange={handleCommentChange}
                          placeholder="Add a comment... (use @username to mention someone)"
                          className="min-h-20"
                          data-testid="textarea-new-comment"
                        />
                        
                        {/* @mention suggestions dropdown */}
                        {showMentionSuggestions && mentionSuggestions.length > 0 && (
                          <div className="absolute z-10 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-md shadow-lg max-h-48 overflow-y-auto">
                            {mentionSuggestions.map((member) => (
                              <div
                                key={member.id}
                                onClick={() => insertMention(member)}
                                className="flex items-center gap-3 p-3 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer transition-colors"
                              >
                                <div className="w-8 h-8 bg-cyan-500 rounded-full flex items-center justify-center text-white text-sm font-medium">
                                  {member.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <div className="font-medium text-sm text-gray-900 dark:text-gray-100">
                                    {member.name}
                                  </div>
                                  <div className="text-xs text-gray-500 dark:text-gray-400">
                                    @{member.username}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      
                      <Button 
                        onClick={handleAddComment}
                        disabled={!newComment.trim() || addCommentMutation.isPending}
                        data-testid="button-add-comment"
                      >
                        <MessageCircle className="h-4 w-4 mr-2" />
                        Add Comment
                      </Button>
                    </div>

                    <Separator />

                    {/* Comments List */}
                    <ScrollArea className="max-h-96">
                      <div className="space-y-4">
                        {goal.comments?.map((comment) => (
                          <div key={comment.id} className="flex gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg" data-testid={`comment-${comment.id}`}>
                            <div className="w-8 h-8 bg-cyan-500 rounded-full flex items-center justify-center text-white text-sm font-medium">
                              {comment.user.name.charAt(0)}
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="font-medium text-sm text-gray-900 dark:text-gray-100">
                                  {comment.user.name}
                                </span>
                                <span className="text-xs text-gray-500 dark:text-gray-400">
                                  {comment.createdAt ? format(new Date(comment.createdAt), 'MMM d, yyyy at h:mm a') : 'Just now'}
                                </span>
                              </div>
                              <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                                {comment.content}
                              </p>
                            </div>
                          </div>
                        ))}
                        {(!goal.comments || goal.comments.length === 0) && (
                          <p className="text-center text-gray-500 dark:text-gray-400 py-8" data-testid="text-no-comments">
                            No comments yet. Be the first to comment!
                          </p>
                        )}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>

              {/* Sidebar */}
              <div className="space-y-6">
                {/* Team Edit Dialog */}
                {isEditingTeam && (
                  <Card className="border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20">
                    <CardHeader>
                      <CardTitle className="text-lg text-purple-700 dark:text-purple-300">Edit Team Assignment</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Select 
                        value={goal?.teamId || ""} 
                        onValueChange={(teamId) => updateTeamMutation.mutate(teamId)}
                      >
                        <SelectTrigger data-testid="select-goal-team">
                          <SelectValue placeholder="Select team" />
                        </SelectTrigger>
                        <SelectContent>
                          {teams?.map((team) => (
                            <SelectItem key={team.id} value={team.id} data-testid={`team-option-${team.id}`}>
                              {team.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setIsEditingTeam(false)}
                          data-testid="button-cancel-team-edit"
                        >
                          Cancel
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Owner Edit Dialog */}
                {isEditingOwner && (
                  <Card className="border-cyan-200 dark:border-cyan-800 bg-cyan-50/50 dark:bg-cyan-950/20">
                    <CardHeader>
                      <CardTitle className="text-lg text-cyan-700 dark:text-cyan-300">Edit Goal Owner</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Select 
                        value={goal?.assigneeId || ""} 
                        onValueChange={(assigneeId) => updateOwnerMutation.mutate(assigneeId)}
                      >
                        <SelectTrigger data-testid="select-goal-owner">
                          <SelectValue placeholder="Select owner" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">Unassigned</SelectItem>
                          {teamMembers?.map((member) => (
                            <SelectItem key={member.id} value={member.id} data-testid={`owner-option-${member.id}`}>
                              {member.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setIsEditingOwner(false)}
                          data-testid="button-cancel-owner-edit"
                        >
                          Cancel
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Status Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Status Information</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Progress</label>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                          <div 
                            className="bg-cyan-500 h-2 rounded-full transition-all"
                            style={{ width: `${goal.progress}%` }}
                          />
                        </div>
                        <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                          {goal.progress}%
                        </span>
                      </div>
                    </div>
                    
                    <div>
                      <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Due Date</label>
                      <div className="flex items-center gap-2 mt-1">
                        <Calendar className="h-4 w-4 text-gray-400" />
                        <span className="text-sm text-gray-900 dark:text-gray-100">
                          {goal.dueDate ? format(new Date(goal.dueDate), 'MMM d, yyyy') : 'No due date set'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Created</label>
                      <div className="flex items-center gap-2 mt-1">
                        <Calendar className="h-4 w-4 text-gray-400" />
                        <span className="text-sm text-gray-900 dark:text-gray-100">
                          {goal.createdAt ? format(new Date(goal.createdAt), 'MMM d, yyyy') : 'Unknown'}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Milestones */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-lg">Milestones</CardTitle>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => setShowAddMilestone(true)}
                      data-testid="button-add-milestone"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {showAddMilestone && (
                      <div className="space-y-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
                        <Input
                          value={newMilestone.title}
                          onChange={(e) => setNewMilestone(prev => ({ ...prev, title: e.target.value }))}
                          placeholder="Milestone title"
                          data-testid="input-milestone-title"
                        />
                        <Textarea
                          value={newMilestone.description}
                          onChange={(e) => setNewMilestone(prev => ({ ...prev, description: e.target.value }))}
                          placeholder="Description (optional)"
                          rows={2}
                          data-testid="textarea-milestone-description"
                        />
                        <Input
                          type="date"
                          value={newMilestone.dueDate}
                          onChange={(e) => setNewMilestone(prev => ({ ...prev, dueDate: e.target.value }))}
                          data-testid="input-milestone-due-date"
                        />
                        <div className="flex gap-2">
                          <Button 
                            onClick={handleAddMilestone}
                            disabled={!newMilestone.title.trim() || addMilestoneMutation.isPending}
                            size="sm"
                            data-testid="button-save-milestone"
                          >
                            Save
                          </Button>
                          <Button 
                            variant="outline" 
                            onClick={() => setShowAddMilestone(false)}
                            size="sm"
                            data-testid="button-cancel-milestone"
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                    
                    <div className="space-y-2">
                      {goal.milestones?.map((milestone) => (
                        <div 
                          key={milestone.id} 
                          className="flex items-start gap-3 p-2 hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded-lg transition-colors"
                          data-testid={`milestone-${milestone.id}`}
                        >
                          <button
                            onClick={() => toggleMilestoneMutation.mutate({ 
                              milestoneId: milestone.id, 
                              completed: !milestone.completed 
                            })}
                            className="mt-0.5"
                            data-testid={`button-toggle-milestone-${milestone.id}`}
                          >
                            {milestone.completed ? (
                              <CheckCircle2 className="h-5 w-5 text-green-500" />
                            ) : (
                              <Circle className="h-5 w-5 text-gray-400" />
                            )}
                          </button>
                          <div className="flex-1">
                            <h4 className={`font-medium text-sm ${milestone.completed ? 'line-through text-gray-500' : 'text-gray-900 dark:text-gray-100'}`}>
                              {milestone.title}
                            </h4>
                            {milestone.description && (
                              <p className={`text-xs mt-1 ${milestone.completed ? 'line-through text-gray-400' : 'text-gray-600 dark:text-gray-400'}`}>
                                {milestone.description}
                              </p>
                            )}
                            {milestone.dueDate && (
                              <p className="text-xs text-gray-500 mt-1">
                                Due: {milestone.dueDate ? format(new Date(milestone.dueDate), 'MMM d, yyyy') : ''}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                      {(!goal.milestones || goal.milestones.length === 0) && !showAddMilestone && (
                        <p className="text-center text-gray-500 dark:text-gray-400 py-4 text-sm" data-testid="text-no-milestones">
                          No milestones yet.
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Related Todos & Issues */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-5 w-5 text-blue-400" />
                      Related Todos & Issues
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-6">
                      {/* Quick Todo Creation */}
                      <div className="border-b pb-4">
                        <h4 className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                          <Plus className="h-4 w-4" />
                          Quick Add Todo
                        </h4>
                        <div className="space-y-3">
                          <div className="flex gap-2">
                            <Input
                              placeholder="Enter todo title and press Enter..."
                              value={quickTodoTitle}
                              onChange={(e) => setQuickTodoTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && quickTodoTitle.trim()) {
                                  quickCreateTodoMutation.mutate(quickTodoTitle.trim());
                                }
                              }}
                              disabled={quickCreateTodoMutation.isPending}
                              className="flex-1"
                              data-testid="input-quick-todo-goal"
                            />
                            <Button
                              onClick={() => quickCreateTodoMutation.mutate(quickTodoTitle.trim())}
                              disabled={!quickTodoTitle.trim() || quickCreateTodoMutation.isPending}
                              size="sm"
                              className="bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600"
                              data-testid="button-save-quick-todo-goal"
                            >
                              {quickCreateTodoMutation.isPending ? "Adding..." : <Plus className="h-4 w-4" />}
                            </Button>
                          </div>
                          <div className="flex gap-2">
                            <Select value={quickTodoAssignee} onValueChange={setQuickTodoAssignee}>
                              <SelectTrigger className="w-40" data-testid="select-quick-todo-assignee-goal">
                                <SelectValue placeholder="Assignee" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                {teamMembers?.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>

                      {/* Quick Issue Creation */}
                      <div className="border-b pb-4">
                        <h4 className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                          <Plus className="h-4 w-4" />
                          Quick Add Issue
                        </h4>
                        <div className="space-y-3">
                          <div className="flex gap-2">
                            <Input
                              placeholder="Enter issue title and press Enter..."
                              value={quickIssueTitle}
                              onChange={(e) => setQuickIssueTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && quickIssueTitle.trim()) {
                                  quickCreateIssueMutation.mutate(quickIssueTitle.trim());
                                }
                              }}
                              disabled={quickCreateIssueMutation.isPending}
                              className="flex-1"
                              data-testid="input-quick-issue-goal"
                            />
                            <Button
                              onClick={() => quickCreateIssueMutation.mutate(quickIssueTitle.trim())}
                              disabled={!quickIssueTitle.trim() || quickCreateIssueMutation.isPending}
                              size="sm"
                              className="bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-600 hover:to-orange-600"
                              data-testid="button-save-quick-issue-goal"
                            >
                              {quickCreateIssueMutation.isPending ? "Adding..." : <Plus className="h-4 w-4" />}
                            </Button>
                          </div>
                          <div className="flex gap-2">
                            <Select value={quickIssueAssignee} onValueChange={setQuickIssueAssignee}>
                              <SelectTrigger className="w-40" data-testid="select-quick-issue-assignee-goal">
                                <SelectValue placeholder="Assignee" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                {teamMembers?.map((member) => (
                                  <SelectItem key={member.id} value={member.id}>
                                    {member.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Select value={quickIssuePriority} onValueChange={setQuickIssuePriority}>
                              <SelectTrigger className="w-40" data-testid="select-quick-issue-priority-goal">
                                <SelectValue placeholder="Priority" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="1">Priority 1 (Lowest)</SelectItem>
                                <SelectItem value="2">Priority 2</SelectItem>
                                <SelectItem value="3">Priority 3</SelectItem>
                                <SelectItem value="4">Priority 4</SelectItem>
                                <SelectItem value="5">Priority 5 (Highest)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>

                      {/* Related Todos */}
                      {goal.goalTodos && goal.goalTodos.length > 0 && (
                        <div>
                          <h4 className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-2">Todos</h4>
                          <div className="space-y-2">
                            {goal.goalTodos.map((gt) => (
                              <div 
                                key={gt.id} 
                                className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors group"
                                data-testid={`related-todo-${gt.todo.id}`}
                              >
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className={cn(
                                    "h-5 w-5 p-0 shrink-0",
                                    gt.todo.status === 'completed' 
                                      ? "text-green-600 hover:text-green-700" 
                                      : "text-gray-400 hover:text-green-600"
                                  )}
                                  onClick={() => handleToggleTodoStatus(gt.todo.id, gt.todo.status === 'completed')}
                                  data-testid={`button-toggle-todo-${gt.todo.id}`}
                                >
                                  {gt.todo.status === 'completed' ? (
                                    <CheckCircle2 className="h-4 w-4" />
                                  ) : (
                                    <Circle className="h-4 w-4" />
                                  )}
                                </Button>
                                
                                <div 
                                  className="flex-1 cursor-pointer"
                                  onClick={() => setLocation(`/todos?highlight=${gt.todo.id}`)}
                                >
                                  <h5 className={cn(
                                    "font-medium text-sm",
                                    gt.todo.status === 'completed' 
                                      ? "line-through text-gray-500 dark:text-gray-400" 
                                      : "text-gray-900 dark:text-gray-100"
                                  )}>
                                    {gt.todo.title}
                                  </h5>
                                  {gt.todo.description && (
                                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                                      {gt.todo.description}
                                    </p>
                                  )}
                                  <div className="flex items-center gap-4 mt-2 text-xs text-gray-500 dark:text-gray-400">
                                    {gt.todo.dueDate && (
                                      <span className="flex items-center gap-1">
                                        <Calendar className="h-3 w-3" />
                                        {format(new Date(gt.todo.dueDate), 'MMM d')}
                                      </span>
                                    )}
                                    {gt.todo.assigneeId && (
                                      <span className="flex items-center gap-1">
                                        <UserIcon className="h-3 w-3" />
                                        {teamMembers?.find(m => m.id === gt.todo.assigneeId)?.name || 'Unknown'}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 w-6 p-0"
                                        data-testid={`button-todo-menu-${gt.todo.id}`}
                                      >
                                        <MoreVertical className="h-3 w-3" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem 
                                        onClick={() => setLocation(`/todos?highlight=${gt.todo.id}`)}
                                        data-testid={`menu-view-todo-${gt.todo.id}`}
                                      >
                                        <Eye className="mr-2 h-4 w-4" />
                                        View Details
                                      </DropdownMenuItem>
                                      <DropdownMenuItem 
                                        onClick={() => handleQuickEditTodo(gt.todo)}
                                        data-testid={`menu-edit-todo-${gt.todo.id}`}
                                      >
                                        <Pencil className="mr-2 h-4 w-4" />
                                        Quick Edit
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {/* Related Issues */}
                      {goal.goalIssues && goal.goalIssues.length > 0 && (
                        <div>
                          <h4 className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-2">Issues</h4>
                          <div className="space-y-2">
                            {goal.goalIssues.map((gi) => (
                              <div 
                                key={gi.id} 
                                className="flex items-center gap-3 p-2 bg-gray-50 dark:bg-gray-800/50 rounded-lg"
                                data-testid={`related-issue-${gi.issue.id}`}
                              >
                                <Circle className="h-4 w-4 text-gray-400" />
                                <div>
                                  <h5 className="font-medium text-sm text-gray-900 dark:text-gray-100">
                                    {gi.issue.title}
                                  </h5>
                                  {gi.issue.description && (
                                    <p className="text-xs text-gray-600 dark:text-gray-400">
                                      {gi.issue.description}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {(!goal.goalTodos || goal.goalTodos.length === 0) && (!goal.goalIssues || goal.goalIssues.length === 0) && (
                        <p className="text-center text-gray-500 dark:text-gray-400 py-4 text-sm" data-testid="text-no-related-items">
                          No related todos or issues.
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}