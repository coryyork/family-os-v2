import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { ArrowLeft, Calendar, User, Target, CheckCircle, Circle, Edit, Trash2, Save, X, Hash, List, CheckSquare, Code, Quote, Bold, Italic } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import type { Todo, Team, User as UserType } from "@shared/schema";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import TodoActivityFeed from "@/components/todo-activity-feed";
import { TimeTrackingModal } from "@/components/time-tracking-modal";

export default function TodoDetailsPage() {
  const params = useParams();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  
  // Manual extraction since useParams() might not be working consistently
  const todoId = params.id || location.split('/').pop() || '';
  
  // Title editing state
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");
  
  // Description editing state
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editedDescription, setEditedDescription] = useState("");
  
  // Slash command state
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [commandPalettePosition, setCommandPalettePosition] = useState({ x: 0, y: 0 });
  const [cursorPosition, setCursorPosition] = useState(0);
  const [selectedCommandIndex, setSelectedCommandIndex] = useState(0);
  const commandPaletteRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  // Date editing state
  const [isEditingDates, setIsEditingDates] = useState(false);
  const [selectedStartDate, setSelectedStartDate] = useState<Date | undefined>();
  const [selectedDueDate, setSelectedDueDate] = useState<Date | undefined>();

  // Timer state for live updates
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // Time tracking section state
  const [isTimeTrackingExpanded, setIsTimeTrackingExpanded] = useState(false);

  // Update timer every second for live display
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Handle clicks outside command palette
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (commandPaletteRef.current && !commandPaletteRef.current.contains(event.target as Node)) {
        setShowCommandPalette(false);
      }
    };

    if (showCommandPalette) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showCommandPalette]);

  // Command palette commands
  const commands = [
    { 
      id: 'heading1', 
      label: 'Heading 1', 
      icon: Hash, 
      shortcut: '# ',
      description: 'Large section heading'
    },
    { 
      id: 'heading2', 
      label: 'Heading 2', 
      icon: Hash, 
      shortcut: '## ',
      description: 'Medium section heading'
    },
    { 
      id: 'heading3', 
      label: 'Heading 3', 
      icon: Hash, 
      shortcut: '### ',
      description: 'Small section heading'
    },
    { 
      id: 'bullet-list', 
      label: 'Bullet List', 
      icon: List, 
      shortcut: '- ',
      description: 'Create a bullet list'
    },
    { 
      id: 'numbered-list', 
      label: 'Numbered List', 
      icon: List, 
      shortcut: '1. ',
      description: 'Create a numbered list'
    },
    { 
      id: 'todo-list', 
      label: 'Todo List', 
      icon: CheckSquare, 
      shortcut: '- [ ] ',
      description: 'Create a todo checklist'
    },
    { 
      id: 'code-block', 
      label: 'Code Block', 
      icon: Code, 
      shortcut: '```\n\n```',
      description: 'Insert a code block'
    },
    { 
      id: 'quote', 
      label: 'Quote', 
      icon: Quote, 
      shortcut: '> ',
      description: 'Insert a quote'
    },
    { 
      id: 'bold', 
      label: 'Bold Text', 
      icon: Bold, 
      shortcut: '**bold text**',
      description: 'Make text bold'
    },
    { 
      id: 'italic', 
      label: 'Italic Text', 
      icon: Italic, 
      shortcut: '*italic text*',
      description: 'Make text italic'
    }
  ];

  // Handle command insertion
  const insertCommand = (command: typeof commands[0], textareaRef: HTMLTextAreaElement) => {
    const start = cursorPosition;
    const textBefore = editedDescription.substring(0, start - 1); // Remove the "/"
    const textAfter = editedDescription.substring(start);
    
    let newText = textBefore + command.shortcut + textAfter;
    let newCursorPos = start - 1 + command.shortcut.length;
    
    // Special handling for code blocks
    if (command.id === 'code-block') {
      newText = textBefore + '```\n\n```' + textAfter;
      newCursorPos = start - 1 + 4; // Position cursor inside the code block
    }
    
    setEditedDescription(newText);
    setShowCommandPalette(false);
    
    // Set cursor position after state update
    setTimeout(() => {
      textareaRef.selectionStart = newCursorPos;
      textareaRef.selectionEnd = newCursorPos;
      textareaRef.focus();
    }, 0);
  };

  // Handle keyboard events for slash commands
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = e.target as HTMLTextAreaElement;
    
    if (showCommandPalette) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedCommandIndex(prev => 
          prev < commands.length - 1 ? prev + 1 : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedCommandIndex(prev => 
          prev > 0 ? prev - 1 : commands.length - 1
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        insertCommand(commands[selectedCommandIndex], textarea);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowCommandPalette(false);
      }
      return;
    }
    
    if (e.key === '/') {
      const cursorPos = textarea.selectionStart;
      const textBefore = editedDescription.substring(0, cursorPos);
      
      // Only show command palette if "/" is at start of line or after whitespace
      if (cursorPos === 0 || /\s$/.test(textBefore)) {
        setCursorPosition(cursorPos + 1);
        setSelectedCommandIndex(0);
        
        setTimeout(() => setShowCommandPalette(true), 50);
      }
    }
  };

  // Early return if no todoId
  if (!todoId) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex">
          <Sidebar 
            user={user!}
            teams={[]}
            selectedTeamId=""
            onTeamChange={() => {}}
          />
          <div className="flex-1 flex flex-col">
            <Header 
              onNewItem={() => {}}
              teams={[]}
              selectedTeamId=""
              onTeamChange={() => {}}
              user={user || undefined}
            />
            <main className="flex-1 p-6">
              <div className="max-w-7xl mx-auto">
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold text-muted-foreground mb-2">Invalid Todo URL</h2>
                  <p className="text-muted-foreground mb-4">No todo ID provided in the URL.</p>
                  <Button onClick={() => setLocation("/todos")} variant="outline">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Todos
                  </Button>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  // Fetch user's teams for sidebar
  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch todo details
  const { data: todo, isLoading, error } = useQuery<Todo>({
    queryKey: ["/api/todos", todoId],
    queryFn: () => fetch(`/api/todos/${todoId}`).then(res => res.json()),
    enabled: !!todoId,
  });

  // Fetch all users in the company for assignee selection
  const { data: allUsers = [] } = useQuery<UserType[]>({
    queryKey: ["/api/companies", user?.companyId, "users"],
    enabled: !!user?.companyId,
  });

  // Get active timers for this todo (all users)
  const { data: activeTimers = [] } = useQuery<any[]>({
    queryKey: [`/api/todos/${todoId}/active-timers`],
    refetchInterval: 30000, // Refetch every 30 seconds to stay in sync
    enabled: !!todoId,
  });

  // Get time entries for this todo
  const { data: timeEntriesData = [] } = useQuery<any[]>({
    queryKey: [`/api/todos/${todoId}/time-entries`],
    enabled: !!todoId,
  });

  // Get total time for this todo
  const { data: totalTimeData } = useQuery<{ totalTime: number }>({
    queryKey: [`/api/todos/${todoId}/total-time`],
    enabled: !!todoId,
  });

  // Update todo mutation (including status changes)  
  const updateTodoMutation = useMutation({
    mutationFn: async (data: { status?: string, [key: string]: any }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, data);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
    },
  });

  // Update description mutation
  const updateDescriptionMutation = useMutation({
    mutationFn: async (description: string) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { description });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/todos`, todoId] });
      setIsEditingDescription(false);
    },
  });

  // Delete todo mutation
  const deleteTodoMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/todos/${todoId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      setLocation("/todos");
    },
  });

  // Update assignee mutation
  const updateAssigneeMutation = useMutation({
    mutationFn: async (assigneeId: string | null) => {
      if (!todoId) throw new Error("No todo ID available");
      console.log('Updating assignee for todo:', todoId, 'to:', assigneeId);
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { assigneeId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
    },
  });

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    const assignee = allUsers.find(user => user.id === assigneeId);
    return assignee ? assignee.name : "Unknown User";
  };

  const getTeamName = (teamId: string | null) => {
    if (!teamId) return "No Team";
    const team = teams.find(team => team.id === teamId);
    return team ? team.name : "Unknown Team";
  };

  // Format running timer duration
  const formatRunningTimer = (startTime: string): string => {
    const start = new Date(startTime);
    const elapsed = Math.floor((currentTime.getTime() - start.getTime()) / 1000);
    const hours = Math.floor(elapsed / 3600);
    const minutes = Math.floor((elapsed % 3600) / 60);
    const seconds = elapsed % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  // Check if there are any active timers for this todo
  const hasActiveTimers = activeTimers && activeTimers.length > 0;

  const getCreatorName = (createdBy: string) => {
    const creator = allUsers.find(user => user.id === createdBy);
    return creator ? creator.name : "Unknown User";
  };

  // Title editing handlers
  const handleStartEditTitle = () => {
    setEditedTitle(todo?.title || "");
    setIsEditingTitle(true);
  };

  const handleSaveTitle = () => {
    updateTodoMutation.mutate({ title: editedTitle }, {
      onSuccess: () => {
        setIsEditingTitle(false);
        setEditedTitle("");
      }
    });
  };

  const handleCancelEditTitle = () => {
    setIsEditingTitle(false);
    setEditedTitle("");
  };

  const handleStartEditDescription = () => {
    setEditedDescription(todo?.description || "");
    setIsEditingDescription(true);
  };

  const handleSaveDescription = () => {
    updateDescriptionMutation.mutate(editedDescription);
  };

  const handleCancelEditDescription = () => {
    setIsEditingDescription(false);
    setEditedDescription("");
  };

  // Date editing handlers
  const handleStartEditDates = () => {
    setSelectedStartDate(todo?.startDate ? new Date(todo.startDate) : undefined);
    setSelectedDueDate(todo?.dueDate ? new Date(todo.dueDate) : undefined);
    setIsEditingDates(true);
  };

  const handleSaveDates = () => {
    const dateUpdates: any = {};
    
    // Always send both fields to ensure clearing works properly
    dateUpdates.startDate = selectedStartDate ? selectedStartDate.toISOString() : null;
    dateUpdates.dueDate = selectedDueDate ? selectedDueDate.toISOString() : null;
    
    console.log('Date updates being sent:', dateUpdates);
    updateTodoMutation.mutate(dateUpdates);
    setIsEditingDates(false);
  };

  const handleCancelEditDates = () => {
    setIsEditingDates(false);
    setSelectedStartDate(undefined);
    setSelectedDueDate(undefined);
  };

  const getPriorityDisplay = (priority: string) => {
    switch (priority) {
      case "1": return { text: "Urgent", variant: "destructive" as const };
      case "2": return { text: "High", variant: "secondary" as const };
      case "3": return { text: "Medium", variant: "outline" as const };
      case "4": return { text: "Low", variant: "outline" as const };
      default: return { text: "Medium", variant: "outline" as const };
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex">
          <Sidebar 
            user={user!}
            teams={teams}
            selectedTeamId=""
            onTeamChange={() => {}}
          />
          <div className="flex-1 flex flex-col">
            <Header 
              onNewItem={() => {}}
              teams={teams}
              selectedTeamId=""
              onTeamChange={() => {}}
            />
            <main className="flex-1 p-6">
              <div className="container mx-auto max-w-4xl">
                <div className="animate-pulse space-y-4">
                  <div className="h-8 bg-muted rounded w-1/4"></div>
                  <div className="h-64 bg-muted rounded"></div>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  if (error || !todo) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex">
          <Sidebar 
            user={user!}
            teams={teams}
            selectedTeamId=""
            onTeamChange={() => {}}
          />
          <div className="flex-1 flex flex-col">
            <Header 
              onNewItem={() => {}}
              teams={teams}
              selectedTeamId=""
              onTeamChange={() => {}}
            />
            <main className="flex-1 p-6">
              <div className="container mx-auto max-w-4xl">
                <div className="text-center py-12">
                  <h2 className="text-2xl font-bold text-muted-foreground mb-2">Todo Not Found</h2>
                  <p className="text-muted-foreground mb-4">The todo you're looking for doesn't exist or has been deleted.</p>
                  <Button onClick={() => setLocation("/todos")} variant="outline">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Todos
                  </Button>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  const priorityDisplay = getPriorityDisplay(todo.priority || "3");

  return (
    <div className="min-h-screen bg-background">
      <div className="flex">
        <Sidebar 
          user={user!}
          teams={teams}
          selectedTeamId={todo.teamId}
          onTeamChange={() => {}}
        />
        <div className="flex-1 flex flex-col">
          <Header 
            onNewItem={() => {}}
            teams={teams}
            selectedTeamId={todo.teamId}
            onTeamChange={() => {}}
          />
          <main className="flex-1 p-6">
            <div className="max-w-7xl mx-auto">
              {/* Header */}
              <div className="flex items-center gap-4 mb-6">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setLocation("/todos")}
                  data-testid="button-back-to-todos"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Todos
                </Button>
              </div>

              {/* Two-column layout */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main Content */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Task Title */}
                  <div className="space-y-4">
                    <div className="flex items-start gap-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => updateTodoMutation.mutate({ status: todo.status === "completed" ? "in_progress" : "completed" })}
                        disabled={updateTodoMutation.isPending}
                        data-testid="button-toggle-completion"
                        className="mt-1 p-1"
                      >
                        {todo.status === "completed" ? (
                          <CheckCircle className="h-5 w-5 text-green-600" />
                        ) : (
                          <Circle className="h-5 w-5 text-muted-foreground" />
                        )}
                      </Button>
                      {isEditingTitle ? (
                        <div className="flex items-center gap-2">
                          <Input
                            value={editedTitle}
                            onChange={(e) => setEditedTitle(e.target.value)}
                            className="text-3xl font-semibold border-0 p-0 focus-visible:ring-0 bg-transparent"
                            placeholder="Enter todo title"
                            data-testid="input-edit-title"
                          />
                          <Button
                            size="sm"
                            onClick={handleSaveTitle}
                            disabled={updateTodoMutation.isPending}
                            data-testid="button-save-title"
                            className="h-8 px-2"
                          >
                            ✓
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleCancelEditTitle}
                            disabled={updateTodoMutation.isPending}
                            className="h-8 px-2"
                          >
                            ✕
                          </Button>
                        </div>
                      ) : (
                        <h1 
                          className={`text-3xl font-semibold cursor-pointer hover:bg-muted/30 rounded px-2 py-1 transition-colors ${todo.status === "completed" ? 'line-through text-muted-foreground' : ''}`}
                          onClick={handleStartEditTitle}
                          data-testid="title-click-to-edit"
                        >
                          {todo.title}
                        </h1>
                      )}
                    </div>
                  </div>

                  {/* Compact Properties Grid */}
                  <div className="bg-muted/20 rounded-lg p-4">
                    <div className="grid grid-cols-2 gap-4">
                      {/* Status */}
                      <div className="flex items-center gap-3">
                        <CheckCircle className="h-4 w-4 text-muted-foreground" />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">Status</div>
                          <Select
                            value={todo.status || "not_started"}
                            onValueChange={(value) => {
                              updateTodoMutation.mutate({ status: value as any });
                            }}
                            disabled={updateTodoMutation.isPending}
                          >
                            <SelectTrigger className="h-8 text-sm border-0 bg-transparent hover:bg-muted p-0" data-testid="select-status">
                              <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="not_started">Waiting</SelectItem>
                              <SelectItem value="in_progress">IN PROGRESS</SelectItem>
                              <SelectItem value="completed">COMPLETED</SelectItem>
                              <SelectItem value="on_hold">ON HOLD</SelectItem>
                              <SelectItem value="blocked">BLOCKED</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {/* Assignees */}
                      <div className="flex items-center gap-3">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">Assignees</div>
                          <Select
                            value={todo.assigneeId || "unassigned"}
                            onValueChange={(value) => {
                              const assigneeId = value === "unassigned" ? null : value;
                              updateAssigneeMutation.mutate(assigneeId);
                            }}
                            disabled={updateAssigneeMutation.isPending}
                          >
                            <SelectTrigger className="h-8 text-sm border-0 bg-transparent hover:bg-muted p-0" data-testid="select-assignee">
                              <SelectValue placeholder="Unassigned" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="unassigned">Unassigned</SelectItem>
                              {allUsers.map((user) => (
                                <SelectItem key={user.id} value={user.id}>
                                  {user.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {/* Team */}
                      <div className="flex items-center gap-3">
                        <Target className="h-4 w-4 text-muted-foreground" />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">Team</div>
                          <Select
                            value={todo.teamId || "no_team"}
                            onValueChange={(value) => {
                              const teamId = value === "no_team" ? null : value;
                              updateTodoMutation.mutate({ teamId });
                            }}
                            disabled={updateTodoMutation.isPending}
                          >
                            <SelectTrigger className="h-8 text-sm border-0 bg-transparent hover:bg-muted p-0" data-testid="select-team">
                              <SelectValue placeholder="No Team" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="no_team">No Team</SelectItem>
                              {teams.map((team) => (
                                <SelectItem key={team.id} value={team.id}>
                                  {team.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {/* Dates */}
                      <div className="flex items-center gap-3">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">Dates</div>
                          {isEditingDates ? (
                            <div className="flex items-center gap-1">
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className={cn(
                                      "h-8 px-2 text-sm font-normal",
                                      !selectedStartDate && "text-muted-foreground"
                                    )}
                                  >
                                    {selectedStartDate ? format(selectedStartDate, "MMM dd") : "Start"}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                  <CalendarComponent
                                    mode="single"
                                    selected={selectedStartDate}
                                    onSelect={setSelectedStartDate}
                                    initialFocus
                                  />
                                </PopoverContent>
                              </Popover>
                              <span className="text-muted-foreground">-</span>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className={cn(
                                      "h-8 px-2 text-sm font-normal",
                                      !selectedDueDate && "text-muted-foreground"
                                    )}
                                  >
                                    {selectedDueDate ? format(selectedDueDate, "MMM dd") : "Due"}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                  <CalendarComponent
                                    mode="single"
                                    selected={selectedDueDate}
                                    onSelect={setSelectedDueDate}
                                    initialFocus
                                  />
                                </PopoverContent>
                              </Popover>
                              <Button
                                size="sm"
                                onClick={handleSaveDates}
                                disabled={updateTodoMutation.isPending}
                                data-testid="button-save-dates"
                                className="h-6 px-2"
                              >
                                ✓
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleCancelEditDates}
                                disabled={updateTodoMutation.isPending}
                                className="h-6 px-2"
                              >
                                ✕
                              </Button>
                            </div>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={handleStartEditDates}
                              className="h-8 p-0 text-sm font-normal hover:bg-muted justify-start"
                            >
                              {todo.startDate && (
                                <span>{format(new Date(todo.startDate), "MMM dd")} - </span>
                              )}
                              {todo.dueDate ? (
                                <span>{format(new Date(todo.dueDate), "MMM dd")}</span>
                              ) : (
                                <span className="text-muted-foreground">Add dates</span>
                              )}
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Priority */}
                      <div className="flex items-center gap-3">
                        <span className="text-lg">
                          {todo.priority === "1" ? "🔥" : 
                           todo.priority === "2" ? "⚠️" : 
                           todo.priority === "3" ? "📋" : 
                           todo.priority === "4" ? "📝" : "⬇️"}
                        </span>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">Priority</div>
                          <Select
                            value={todo.priority || "3"}
                            onValueChange={(value) => {
                              updateTodoMutation.mutate({ priority: value });
                            }}
                            disabled={updateTodoMutation.isPending}
                          >
                            <SelectTrigger className="h-8 text-sm border-0 bg-transparent hover:bg-muted p-0" data-testid="select-priority">
                              <SelectValue placeholder="Select priority" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1">Critical</SelectItem>
                              <SelectItem value="2">High</SelectItem>
                              <SelectItem value="3">Medium</SelectItem>
                              <SelectItem value="4">Low</SelectItem>
                              <SelectItem value="5">Lowest</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {/* Track Time */}
                      <div className="flex items-center gap-3">
                        <span className="text-sm">⏱️</span>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">
                            Track Time
                            {totalTimeData && totalTimeData.totalTime > 0 && (
                              <span className="ml-2 text-xs text-muted-foreground/70">
                                ({Math.floor(totalTimeData.totalTime / 3600)}h {Math.floor((totalTimeData.totalTime % 3600) / 60)}m total)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <TimeTrackingModal todoId={todoId} todoTitle={todo.title}>
                              <Button variant="ghost" size="sm" className="h-8 p-0 text-sm font-normal hover:bg-muted justify-start text-muted-foreground">
                                {hasActiveTimers ? (
                                  <Edit className="h-4 w-4" />
                                ) : (
                                  "Add time"
                                )}
                              </Button>
                            </TimeTrackingModal>
                            {hasActiveTimers && activeTimers.map((timer) => (
                              <Badge key={timer.id} variant="destructive" className="animate-pulse">
                                ⏱️ {timer.user.name}: {formatRunningTimer(timer.startTime)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Tags */}
                      <div className="flex items-center gap-3">
                        <span className="text-sm">🏷️</span>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">Tags</div>
                          <Button variant="ghost" size="sm" className="h-8 p-0 text-sm font-normal hover:bg-muted justify-start text-muted-foreground">
                            Empty
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Time Tracking Sessions */}
                  <div className="space-y-4 mt-8">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold">Time Tracking</h3>
                        {timeEntriesData && timeEntriesData.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsTimeTrackingExpanded(!isTimeTrackingExpanded)}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            {isTimeTrackingExpanded ? (
                              <>
                                <ChevronUp className="h-4 w-4 mr-1" />
                                Show less
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-4 w-4 mr-1" />
                                Show all ({timeEntriesData.length})
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                      <div className="space-y-2">
                        {timeEntriesData && timeEntriesData.length > 0 ? (
                          (isTimeTrackingExpanded ? timeEntriesData : timeEntriesData.slice(0, 1)).map((entry: any) => (
                            <div key={entry.id} className="flex items-center justify-between p-3 bg-muted/30 rounded-md">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{allUsers.find(u => u.id === entry.userId)?.name || "Unknown"}</span>
                                  {entry.description && (
                                    <span className="text-muted-foreground">- {entry.description}</span>
                                  )}
                                </div>
                                <div className="text-sm text-muted-foreground">
                                  {new Date(entry.startTime).toLocaleDateString()} {new Date(entry.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  {entry.endTime && (
                                    <span> - {new Date(entry.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="font-medium">
                                  {entry.isRunning ? (
                                    <Badge variant="secondary" className="animate-pulse">Running</Badge>
                                  ) : (
                                    <span>{Math.floor((entry.duration || 0) / 3600)}h {Math.floor(((entry.duration || 0) % 3600) / 60)}m</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="text-muted-foreground text-center py-4">No time entries yet</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-4 mt-8">
                    {isEditingDescription ? (
                      <div className="space-y-3 relative">
                        <Textarea
                          ref={textareaRef}
                          value={editedDescription}
                          onChange={(e) => setEditedDescription(e.target.value)}
                          onKeyDown={handleKeyDown}
                          placeholder="Write a comment or type '/' for commands"
                          className="min-h-[200px] resize-none border-0 p-0 focus-visible:ring-0 text-base"
                          data-testid="textarea-edit-description"
                        />
                        
                        {/* Command Palette */}
                        {showCommandPalette && (
                          <div 
                            ref={commandPaletteRef}
                            className="absolute z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg max-w-sm w-80 max-h-60 overflow-y-auto"
                            style={{ 
                              left: '0px',
                              top: '100px'
                            }}
                          >
                            <div className="p-2">
                              <div className="text-xs text-gray-500 dark:text-gray-400 mb-2 px-2">Commands</div>
                              {commands.map((command, index) => (
                                <div
                                  key={command.id}
                                  className={cn(
                                    "flex items-center gap-3 p-2 rounded-md cursor-pointer transition-colors",
                                    index === selectedCommandIndex 
                                      ? "bg-blue-100 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800" 
                                      : "hover:bg-gray-100 dark:hover:bg-gray-700"
                                  )}
                                  onClick={() => {
                                    if (textareaRef.current) insertCommand(command, textareaRef.current);
                                  }}
                                >
                                  <command.icon className={cn(
                                    "h-4 w-4",
                                    index === selectedCommandIndex 
                                      ? "text-blue-600 dark:text-blue-400" 
                                      : "text-gray-500 dark:text-gray-400"
                                  )} />
                                  <div className="flex-1">
                                    <div className={cn(
                                      "font-medium text-sm",
                                      index === selectedCommandIndex 
                                        ? "text-blue-900 dark:text-blue-100" 
                                        : "text-gray-900 dark:text-gray-100"
                                    )}>{command.label}</div>
                                    <div className="text-xs text-gray-500 dark:text-gray-400">{command.description}</div>
                                  </div>
                                  <div className="text-xs text-gray-400 font-mono">{command.shortcut.replace('\n', '\\n')}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        <div className="flex justify-end space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCancelEditDescription}
                            disabled={updateDescriptionMutation.isPending}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            onClick={handleSaveDescription}
                            disabled={updateDescriptionMutation.isPending}
                            data-testid="button-save-description"
                          >
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div
                        onClick={handleStartEditDescription}
                        className="cursor-pointer hover:bg-muted/30 p-4 rounded-md min-h-[200px] border-2 border-dashed border-muted-foreground/20 hover:border-muted-foreground/40 transition-all"
                        data-testid="description-click-to-edit"
                      >
                        {todo.description ? (
                          <p className="text-base whitespace-pre-wrap">{todo.description}</p>
                        ) : (
                          <p className="text-muted-foreground text-base">Write a comment or type '/' for commands</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Delete Button */}
                  <div className="pt-8">
                    <Button 
                      variant="destructive" 
                      size="sm"
                      onClick={() => deleteTodoMutation.mutate()}
                      disabled={deleteTodoMutation.isPending}
                      data-testid="button-delete-todo"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete Todo
                    </Button>
                  </div>
                </div>

                {/* Activity Panel */}
                <div className="lg:col-span-1">
                  <div className="sticky top-6">
                    <div className="bg-card rounded-lg border p-4">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold">Activity</h3>
                        <Button variant="ghost" size="sm">
                          <span className="text-muted-foreground">Show more</span>
                        </Button>
                      </div>
                      <div className="max-h-[calc(100vh-200px)] overflow-y-auto">
                        <TodoActivityFeed todoId={todoId} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}