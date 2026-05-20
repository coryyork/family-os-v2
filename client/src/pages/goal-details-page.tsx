import { useState, memo, useCallback, useEffect, type ChangeEvent } from "react";
import jsPDF from "jspdf";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { 
  AlertCircle,
  Archive,
  ArrowLeft, 
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  Download,
  Edit, 
  Eye,
  FileText,
  Folder,
  Globe,
  Link,
  MessageCircle, 
  MoreVertical,
  Paperclip,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save, 
  Sparkles,
  Square,
  Target, 
  Trash2,
  Upload,
  User as UserIcon,
  Users,
  X,
  Share2
} from "lucide-react";
import { format } from "date-fns";
import type { Goal, GoalComment, GoalTodo, GoalIssue, GoalMilestone, GoalFile, Todo, Issue, User, Team, TimeEntry } from "@shared/schema";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import GoalActivityFeed from "@/components/goal-activity-feed";
import { ObjectUploader } from "@/components/ObjectUploader";
import { IsolatedGoalDescription } from "@/components/IsolatedGoalDescription";
import GoalScorecardSection from "@/components/goal-scorecard-section";
import { GoalUpdates } from "@/components/GoalUpdates";
import { useUIInteraction, useEditingGuard } from "@/contexts/ui-interaction-context";
import { useTeam } from "@/contexts/team-context";
import { FollowButton } from "@/components/follow-button";
import { GoalCollaborators } from "@/components/goal-collaborators";
import { FilePreviewDialog } from "@/components/file-preview-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SetupChecklistCard, type SetupStep } from "@/components/goals/setup-checklist-card";
import { OutcomeCard } from "@/components/goals/outcome-card";
import { StrategiesCard } from "@/components/goals/strategies-card";
import { RaciCard } from "@/components/goals/raci-card";
import { useQuery as useQueryAlias } from "@tanstack/react-query";
import type { GoalStrategy } from "@shared/schema";

// Utility function to format time duration  
const formatTimeDuration = (seconds: number): string => {
  if (seconds === 0) return "0h 0m";
  
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  
  if (hours === 0) {
    return `${minutes}m`;
  } else if (minutes === 0) {
    return `${hours}h`;
  } else {
    return `${hours}h ${minutes}m`;
  }
};

// Isolated Goal Title Component - Decoupled from global context to prevent typing interruption
const IsolatedGoalTitle = memo(({ 
  goalId, 
  initialTitle, 
  onTitleUpdate 
}: { 
  goalId: string; 
  initialTitle: string; 
  onTitleUpdate: (newTitle: string) => void; 
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(initialTitle);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Update local state when prop changes
  useEffect(() => {
    setEditedTitle(initialTitle);
  }, [initialTitle]);

  const handleStartEdit = useCallback(() => {
    console.log("Starting to edit title:", initialTitle);
    setEditedTitle(initialTitle);
    setIsEditing(true);
  }, [initialTitle]);

  const handleCancel = useCallback(() => {
    setIsEditing(false);
    setEditedTitle(initialTitle);
  }, [initialTitle]);

  const handleSave = useCallback(async () => {
    if (isSubmitting) return;
    
    const trimmed = editedTitle.trim();
    if (!trimmed || trimmed === initialTitle) {
      setIsEditing(false);
      return;
    }

    setIsSubmitting(true);
    
    try {
      await apiRequest('PATCH', `/api/goals/${goalId}`, { title: trimmed });
      
      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      queryClient.invalidateQueries({ queryKey: ['/api/goals'] });
      
      // Update parent component
      onTitleUpdate(trimmed);
      
      setIsEditing(false);
      toast({ title: "Goal title updated successfully" });
      
    } catch (error: any) {
      console.error('Title update error:', error);
      toast({ 
        title: "Failed to update title", 
        description: error.message || "Please try again",
        variant: "destructive" 
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [editedTitle, initialTitle, goalId, isSubmitting, onTitleUpdate, queryClient, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isSubmitting) {
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  }, [handleSave, handleCancel, isSubmitting]);

  if (isEditing) {
    return (
      <div className="flex items-center gap-2 mb-2">
        <Input
          value={editedTitle}
          onChange={(e) => setEditedTitle(e.target.value)}
          className="text-3xl font-bold border-2 border-primary/50 focus:border-primary bg-background px-3 py-2"
          placeholder="Enter goal title..."
          data-testid="input-goal-title"
          onKeyDown={handleKeyDown}
          autoFocus
          disabled={isSubmitting}
        />
        <Button 
          size="sm" 
          variant="ghost"
          onClick={handleSave}
          disabled={isSubmitting || !editedTitle.trim()}
          className="h-8 w-8 p-0"
          data-testid="button-save-title"
        >
          <Save className="h-4 w-4" />
        </Button>
        <Button 
          size="sm" 
          variant="ghost"
          onClick={handleCancel}
          disabled={isSubmitting}
          className="h-8 w-8 p-0"
          data-testid="button-cancel-edit-title"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <h1 
      className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2 cursor-pointer hover:text-primary transition-colors flex items-center gap-2 group" 
      onClick={handleStartEdit}
      data-testid="text-goal-title"
    >
      {initialTitle}
      <Edit className="h-4 w-4 opacity-0 group-hover:opacity-50 transition-opacity" />
    </h1>
  );
});

// Isolated Milestone Title Component - Prevents focus loss during typing
const IsolatedMilestoneTitle = memo(({
  goalId,
  milestoneId,
  initialTitle,
  isCompleted,
  onDelete
}: {
  goalId: string;
  milestoneId: string;
  initialTitle: string;
  isCompleted: boolean | null;
  onDelete: () => void;
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(initialTitle);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Update local state when prop changes
  useEffect(() => {
    setEditedTitle(initialTitle);
  }, [initialTitle]);

  const handleStartEdit = useCallback(() => {
    setEditedTitle(initialTitle);
    setIsEditing(true);
  }, [initialTitle]);

  const handleCancel = useCallback(() => {
    setIsEditing(false);
    setEditedTitle(initialTitle);
  }, [initialTitle]);

  const handleSave = useCallback(async () => {
    if (isSubmitting) return;
    
    const trimmed = editedTitle.trim();
    if (!trimmed || trimmed === initialTitle) {
      setIsEditing(false);
      return;
    }

    setIsSubmitting(true);
    
    try {
      await apiRequest('PATCH', `/api/milestones/${milestoneId}`, { title: trimmed });
      
      // Invalidate both general goals query and specific goal details query
      queryClient.invalidateQueries({ queryKey: ['/api/goals'] });
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      
      setIsEditing(false);
      toast({ title: "Milestone title updated successfully" });
      
    } catch (error: any) {
      console.error('Milestone title update error:', error);
      toast({ 
        title: "Failed to update milestone title", 
        description: error.message || "Please try again",
        variant: "destructive" 
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [editedTitle, initialTitle, milestoneId, isSubmitting, queryClient, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isSubmitting) {
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  }, [handleSave, handleCancel, isSubmitting]);

  if (isEditing) {
    return (
      <div className="flex flex-col gap-2">
        <Input
          value={editedTitle}
          onChange={(e) => setEditedTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          className="text-center text-sm font-medium h-8"
          autoFocus
          disabled={isSubmitting}
          data-testid={`input-milestone-title-${milestoneId}`}
        />
        <div className="flex gap-1 justify-center">
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!editedTitle.trim() || isSubmitting}
            className="h-6 px-2 text-xs"
            data-testid={`button-save-milestone-title-${milestoneId}`}
          >
            <Save className="h-3 w-3" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleCancel}
            disabled={isSubmitting}
            className="h-6 px-2 text-xs"
            data-testid={`button-cancel-milestone-title-${milestoneId}`}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="group relative">
      <h4 
        className={`font-medium text-sm leading-tight cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 rounded px-2 py-1 transition-colors ${
          isCompleted 
            ? 'text-green-700 dark:text-green-300' 
            : 'text-gray-900 dark:text-gray-100'
        }`}
        onClick={handleStartEdit}
        data-testid={`text-milestone-title-${milestoneId}`}
      >
        {initialTitle}
      </h4>
      {/* Delete Button - Shows on hover */}
      <Button
        size="sm"
        variant="ghost"
        className="absolute -top-1 -right-1 h-5 w-5 p-0 opacity-0 group-hover:opacity-100 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-800 transition-all"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        data-testid={`button-delete-milestone-${milestoneId}`}
      >
        <Trash2 className="h-3 w-3 text-red-600 dark:text-red-400" />
      </Button>
    </div>
  );
});

// Isolated Milestone Description Component - Prevents focus loss during typing
const IsolatedMilestoneDescription = memo(({
  goalId,
  milestoneId,
  initialDescription
}: {
  goalId: string;
  milestoneId: string;
  initialDescription: string | null | undefined;
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedDescription, setEditedDescription] = useState(initialDescription || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Update local state when prop changes
  useEffect(() => {
    setEditedDescription(initialDescription || '');
  }, [initialDescription]);

  const handleStartEdit = useCallback(() => {
    setEditedDescription(initialDescription || '');
    setIsEditing(true);
  }, [initialDescription]);

  const handleCancel = useCallback(() => {
    setIsEditing(false);
    setEditedDescription(initialDescription || '');
  }, [initialDescription]);

  const handleSave = useCallback(async () => {
    if (isSubmitting) return;
    
    const trimmed = editedDescription.trim();
    // Allow saving empty string to clear description
    if (trimmed === (initialDescription || '')) {
      setIsEditing(false);
      return;
    }

    setIsSubmitting(true);
    
    try {
      await apiRequest('PATCH', `/api/milestones/${milestoneId}`, { description: trimmed || null });
      
      // Invalidate both general goals query and specific goal details query
      queryClient.invalidateQueries({ queryKey: ['/api/goals'] });
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      
      setIsEditing(false);
      toast({ title: "Milestone description updated" });
      
    } catch (error: any) {
      console.error('Milestone description update error:', error);
      toast({ 
        title: "Failed to update description", 
        description: error.message || "Please try again",
        variant: "destructive" 
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [editedDescription, initialDescription, milestoneId, goalId, isSubmitting, queryClient, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      handleCancel();
    }
    // Don't save on Enter for textarea - allow multiline
  }, [handleCancel]);

  if (isEditing) {
    return (
      <div className="flex flex-col gap-1 mt-1">
        <Textarea
          value={editedDescription}
          onChange={(e) => setEditedDescription(e.target.value)}
          onKeyDown={handleKeyDown}
          className="text-xs min-h-[60px] resize-none"
          placeholder="Add a description..."
          autoFocus
          disabled={isSubmitting}
          data-testid={`textarea-milestone-description-${milestoneId}`}
        />
        <div className="flex gap-1 justify-center">
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSubmitting}
            className="h-5 px-2 text-xs"
            data-testid={`button-save-milestone-description-${milestoneId}`}
          >
            <Save className="h-3 w-3" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleCancel}
            disabled={isSubmitting}
            className="h-5 px-2 text-xs"
            data-testid={`button-cancel-milestone-description-${milestoneId}`}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <p 
      className="text-xs text-gray-600 dark:text-gray-400 mt-1 leading-tight cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 rounded px-1 py-0.5 transition-colors group"
      onClick={handleStartEdit}
      data-testid={`text-milestone-description-${milestoneId}`}
    >
      {initialDescription ? (
        <>
          {initialDescription}
          <Edit className="h-2.5 w-2.5 inline-block ml-1 opacity-0 group-hover:opacity-50 transition-opacity" />
        </>
      ) : (
        <span className="text-gray-400 dark:text-gray-500 italic">
          + Add description
        </span>
      )}
    </p>
  );
});

interface GoalWithDetails extends Goal {
  assignee?: User;
  teams?: Team[];
  comments?: (GoalComment & { user: User })[];
  goalTodos?: (GoalTodo & { todo: Todo })[];
  goalIssues?: (GoalIssue & { issue: Issue })[];
  milestones?: GoalMilestone[];
}

// Memoized QuickAddTodo component to prevent remounting during parent re-renders
const QuickAddTodo = memo(({ goalId, goalTeamId, teamMembers, onTodoCreated }: {
  goalId: string;
  goalTeamId: string;
  teamMembers?: User[];
  onTodoCreated: () => void;
}) => {
  const [quickTodoTitle, setQuickTodoTitle] = useState("");
  const [quickTodoAssignee, setQuickTodoAssignee] = useState("unassigned");
  const editingGuard = useEditingGuard();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();

  // Create todo mutation
  const quickCreateTodoMutation = useMutation({
    mutationFn: async (title: string) => {
      const assigneeId = quickTodoAssignee === "unassigned" ? null : quickTodoAssignee;
      if (!goalTeamId) {
        throw new Error("No team associated with this goal");
      }
      return await apiRequest("POST", "/api/todos", {
        title,
        goalId,
        assigneeId,
        teamId: goalTeamId,
        createdBy: user?.id,
        status: "not_started",
        priority: "3"
      });
    },
    onSuccess: () => {
      setQuickTodoTitle("");
      setQuickTodoAssignee("unassigned");
      // Defer invalidations until after state is cleared
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
        onTodoCreated();
      }, 0);
      toast({
        title: "Todo created",
        description: "New todo has been added to this goal.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error creating todo",
        description: error.message || "Failed to create todo. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = useCallback(() => {
    if (quickTodoTitle.trim()) {
      quickCreateTodoMutation.mutate(quickTodoTitle.trim());
    }
  }, [quickTodoTitle, quickCreateTodoMutation]);

  return (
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
            disabled={quickCreateTodoMutation.isPending}
            className="flex-1"
            data-testid="input-quick-todo-goal"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && quickTodoTitle.trim()) {
                handleSubmit();
              }
            }}
          />
          <Button
            onClick={handleSubmit}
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
  );
});

QuickAddTodo.displayName = 'QuickAddTodo';

// Memoized MilestoneForm component to prevent remounting during parent re-renders
const MilestoneForm = memo(({ goalId, onMilestoneCreated, onCancel }: {
  goalId: string;
  onMilestoneCreated: () => void;
  onCancel: () => void;
}) => {
  const [newMilestone, setNewMilestone] = useState({ title: "", description: "", dueDate: "" });
  const [newMilestoneDate, setNewMilestoneDate] = useState<Date>();
  const editingGuard = useEditingGuard();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Add milestone mutation
  const addMilestoneMutation = useMutation({
    mutationFn: async (milestone: { title: string; description: string; dueDate: string }) => {
      return await apiRequest("POST", `/api/goals/${goalId}/milestones`, milestone);
    },
    onSuccess: () => {
      setNewMilestone({ title: "", description: "", dueDate: "" });
      setNewMilestoneDate(undefined);
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      onMilestoneCreated();
      toast({
        title: "Milestone created",
        description: "New milestone has been added to this goal.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error creating milestone",
        description: error.message || "Failed to create milestone. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleAddMilestone = useCallback(() => {
    if (newMilestone.title.trim()) {
      addMilestoneMutation.mutate(newMilestone);
    }
  }, [newMilestone, addMilestoneMutation]);

  const handleCancel = useCallback(() => {
    setNewMilestone({ title: "", description: "", dueDate: "" });
    setNewMilestoneDate(undefined);
    onCancel();
  }, [onCancel]);

  return (
    <div className="space-y-3 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600">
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
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "w-full justify-start text-left font-normal",
              !newMilestoneDate && "text-muted-foreground"
            )}
            data-testid="button-milestone-due-date"
          >
            <Calendar className="mr-2 h-4 w-4" />
            {newMilestoneDate ? format(newMilestoneDate, "PPP") : "Pick a due date"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <CalendarComponent
            mode="single"
            selected={newMilestoneDate}
            onSelect={(date) => {
              setNewMilestoneDate(date);
              setNewMilestone(prev => ({ 
                ...prev, 
                dueDate: date ? format(date, 'yyyy-MM-dd') : '' 
              }));
            }}
            initialFocus
            className="w-[280px]"
          />
        </PopoverContent>
      </Popover>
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
          onClick={handleCancel}
          size="sm"
          data-testid="button-cancel-milestone"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
});

MilestoneForm.displayName = 'MilestoneForm';

// Memoized QuickAddIssue component to prevent remounting during parent re-renders
const QuickAddIssue = memo(({ goalId, goalTeamId, teamMembers, onIssueCreated }: {
  goalId: string;
  goalTeamId: string;
  teamMembers?: User[];
  onIssueCreated: () => void;
}) => {
  const [quickIssueTitle, setQuickIssueTitle] = useState("");
  const [quickIssueAssignee, setQuickIssueAssignee] = useState("unassigned");
  const [quickIssuePriority, setQuickIssuePriority] = useState("3");
  const editingGuard = useEditingGuard();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();

  // Create issue mutation
  const quickCreateIssueMutation = useMutation({
    mutationFn: async (title: string) => {
      const assigneeId = quickIssueAssignee === "unassigned" ? null : quickIssueAssignee;
      if (!goalTeamId) {
        throw new Error("No team associated with this goal");
      }
      return await apiRequest("POST", "/api/issues", {
        title,
        description: "",
        priority: quickIssuePriority as "1" | "2" | "3" | "4" | "5",
        reporterId: user?.id,
        assigneeId,
        goalId,
        teamId: goalTeamId,
        status: "open"
      });
    },
    onSuccess: () => {
      setQuickIssueTitle("");
      setQuickIssueAssignee("unassigned");
      setQuickIssuePriority("3");
      // Defer invalidations until after state is cleared
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
        onIssueCreated();
      }, 0);
      toast({
        title: "Issue created",
        description: "New issue has been added to this goal.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error creating issue",
        description: error.message || "Failed to create issue. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = useCallback(() => {
    if (quickIssueTitle.trim()) {
      quickCreateIssueMutation.mutate(quickIssueTitle.trim());
    }
  }, [quickIssueTitle, quickCreateIssueMutation]);

  return (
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
            disabled={quickCreateIssueMutation.isPending}
            className="flex-1"
            data-testid="input-quick-issue-goal"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && quickIssueTitle.trim()) {
                handleSubmit();
              }
            }}
          />
          <Button
            onClick={handleSubmit}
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
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="5">Level 5 (Highest)</SelectItem>
              <SelectItem value="4">Level 4</SelectItem>
              <SelectItem value="3">Level 3</SelectItem>
              <SelectItem value="2">Level 2</SelectItem>
              <SelectItem value="1">Level 1 (Lowest)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
});

QuickAddIssue.displayName = 'QuickAddIssue';

export default function GoalDetailsPage() {
  const params = useParams();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const editingGuard = useEditingGuard();
  const { setIsEditingForm } = useUIInteraction();
  
  // Manual extraction since useParams() isn't working
  const [pathname, queryString] = location.split('?');
  const goalId = params.goalId || pathname.split('/').pop();
  const searchParams = new URLSearchParams(queryString || '');
  const isTemplateMode = searchParams.get('template') === 'true';
  const isEmbedded = searchParams.get('embedded') === 'true';
  
  const [isEditingStartDate, setIsEditingStartDate] = useState(false);
  const [isEditingDueDate, setIsEditingDueDate] = useState(false);
  const [isEditingTeam, setIsEditingTeam] = useState(false);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [isEditingOwner, setIsEditingOwner] = useState(false);
  const [editedDueDate, setEditedDueDate] = useState("");
  const [selectedStartDate, setSelectedStartDate] = useState<Date>();
  const [selectedDate, setSelectedDate] = useState<Date>();
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [editingMilestoneDueDate, setEditingMilestoneDueDate] = useState<string | null>(null);
  const [selectedMilestoneDate, setSelectedMilestoneDate] = useState<Date>();
  const [editingTodoDueDate, setEditingTodoDueDate] = useState<string | null>(null);
  const [selectedTodoDueDate, setSelectedTodoDueDate] = useState<Date>();
  const [selectedTodoDueTime, setSelectedTodoDueTime] = useState<string>("12:00");
  const [isDueDatePopoverOpen, setIsDueDatePopoverOpen] = useState(false);
  const [editingTodoStartDate, setEditingTodoStartDate] = useState<string | null>(null);
  const [selectedTodoStartDate, setSelectedTodoStartDate] = useState<Date>();
  const [selectedTodoStartTime, setSelectedTodoStartTime] = useState<string>("09:00");
  const [editingTodoAssignee, setEditingTodoAssignee] = useState<string | null>(null);
  const [editingIssueDueDate, setEditingIssueDueDate] = useState<string | null>(null);
  const [selectedIssueDueDate, setSelectedIssueDueDate] = useState<Date>();
  const [editingTodoPriority, setEditingTodoPriority] = useState<string | null>(null);
  const [editingMilestoneAssignee, setEditingMilestoneAssignee] = useState<string | null>(null);
  
  // File upload state
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  
  // File preview state
  const [previewFile, setPreviewFile] = useState<GoalFile | null>(null);
  
  // AI Analysis state
  const [showAiAnalysis, setShowAiAnalysis] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<string>("");
  const [aiAnalysisGeneratedAt, setAiAnalysisGeneratedAt] = useState<Date | null>(null);
  
  // Public sharing state
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // Strategies (for setup checklist completion calc) — Card-based redesign
  const { data: strategiesForChecklist = [] } = useQueryAlias<GoalStrategy[]>({
    queryKey: ["/api/goals", goalId, "strategies"],
    enabled: !!goalId,
  });
  
  // Archive state for related items
  const [showArchivedTodos, setShowArchivedTodos] = useState(false);
  const [showArchivedIssues, setShowArchivedIssues] = useState(false);
  const [issueSortBy, setIssueSortBy] = useState<"priority" | "dueDate" | "status" | "title" | "createdNewest" | "createdOldest">("priority");
  
  // Memoized callbacks for MilestoneForm to prevent focus loss during typing
  const handleMilestoneCreated = useCallback(() => {
    setShowAddMilestone(false);
  }, []);
  
  const handleMilestoneCancel = useCallback(() => {
    setShowAddMilestone(false);
  }, []);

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
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch total time spent on goal-related todos
  const { data: goalTotalTime } = useQuery<{ totalTime: number }>({
    queryKey: [`/api/goals/${goalId}/total-time`],
    enabled: !!goalId,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    staleTime: 2 * 60 * 1000, // 2 minutes - shorter since time tracking is more dynamic
  });

  // Fetch time entries (timesheets) for goal's todos
  const { data: goalTimeEntries, isLoading: isLoadingTimeEntries } = useQuery<(TimeEntry & { user: User; todo: { id: string; title: string } })[]>({
    queryKey: [`/api/goals/${goalId}/time-entries`],
    enabled: !!goalId,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    staleTime: 2 * 60 * 1000,
  });

  // State for timesheets collapsible section
  const [isTimesheetsOpen, setIsTimesheetsOpen] = useState(false);

  // Fetch team members from ALL teams related to this goal
  const { selectedTeamId } = useTeam();
  const teamsFromGoal = (goal?.teams ?? []).map(t => t.id).filter(Boolean);
  const goalTeamIds = teamsFromGoal.length > 0
    ? teamsFromGoal
    : (goal?.teamId ? [goal.teamId] : (selectedTeamId ? [selectedTeamId] : [])).filter(Boolean);
  
  // Fetch RACI assignments so the UI can grant edit access to RACI assignees
  // (mirrors the server-side checkUserAccessToGoal / checkUserCanEditGoal logic)
  const { data: raciAssignments } = useQuery<Array<{ userId: string }>>({
    queryKey: ["/api/goals", goalId, "raci"],
    enabled: !!goalId,
  });
  const isRaciAssignee = (raciAssignments ?? []).some(a => a.userId === user?.id);

  // Create a custom query that fetches and combines members from all teams
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ['/api/goal-team-members', goalTeamIds],
    queryFn: async (): Promise<User[]> => {
      if (!goalTeamIds.length) return [];
      
      // Fetch members from all teams in parallel
      const memberPromises = goalTeamIds.map(async (teamId) => {
        const res = await fetch(`/api/teams/${teamId}/members`, { credentials: 'include' });
        if (!res.ok) throw new Error(`Failed to fetch members for team ${teamId}`);
        return res.json() as Promise<User[]>;
      });
      
      const allTeamMembers = await Promise.all(memberPromises);
      
      // Combine and deduplicate members
      const allMembers: User[] = [];
      const seenIds = new Set<string>();
      
      allTeamMembers.flat().forEach(member => {
        if (!seenIds.has(member.id)) {
          seenIds.add(member.id);
          allMembers.push(member);
        }
      });
      
      return allMembers;
    },
    enabled: goalTeamIds.length > 0,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch team information
  const { data: teams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch all goals to count company goals for dynamic priority selector
  const { data: allGoals } = useQuery<Goal[]>({
    queryKey: ['/api/goals'],
    enabled: goal?.priority === 'company',
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000,
  });

  // Count company goals for dynamic priority range
  const companyGoalsCount = allGoals?.filter(g => g.priority === 'company' && !g.archived).length || 0;

  // Get goal teams - use teams array from goal details or fallback for compatibility
  const goalTeams = goal?.teams || [];

  // Fetch goal files
  const { data: goalFiles } = useQuery<(GoalFile & { uploadedBy: User })[]>({
    queryKey: [`/api/goals/${goalId}/files`],
    enabled: !!goalId,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch company-level goals to compute next available priority
  const { data: companyLevelGoals = [] } = useQuery<{ companyPriority?: number | null }[]>({
    queryKey: ['/api/goals/company-level'],
    refetchOnWindowFocus: false,
    staleTime: 2 * 60 * 1000,
  });

  // Active timer query - to show which todo has an active timer
  interface ActiveTimer {
    id: string;
    todoId: string;
    startTime: string;
    isRunning: boolean;
    isPaused?: boolean;
  }
  
  const { data: activeTimer } = useQuery<ActiveTimer | null>({
    queryKey: ['/api/timer/active'],
    refetchInterval: 1000, // Poll every second to update timer display
  });

  // File upload mutation
  const uploadFileMutation = useMutation({
    mutationFn: async (fileData: { fileUrl: string; fileName: string; fileSize: number; mimeType: string }) => {
      return apiRequest('POST', `/api/goals/${goalId}/files`, fileData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/files`] });
      toast({ title: "File uploaded successfully" });
    },
    onError: (error: any) => {
      console.error('File upload error:', error);
      toast({ 
        title: "Upload failed", 
        description: error.message || "Failed to save file information",
        variant: "destructive" 
      });
    },
  });

  // Delete file mutation
  const deleteFileMutation = useMutation({
    mutationFn: async (fileId: string) => {
      return apiRequest('DELETE', `/api/goals/${goalId}/files/${fileId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/files`] });
      toast({ title: "File deleted successfully" });
    },
    onError: (error: any) => {
      console.error('File delete error:', error);
      toast({ 
        title: "Delete failed", 
        description: error.message || "Failed to delete file",
        variant: "destructive" 
      });
    },
  });

  // AI Analysis mutation
  const generateAiAnalysisMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/goals/${goalId}/ai-analysis`);
      return await res.json();
    },
    onSuccess: (data) => {
      setAiAnalysis(data.summary);
      setAiAnalysisGeneratedAt(new Date(data.generatedAt));
      toast({
        title: "AI Analysis Generated",
        description: "Your goal analysis is ready",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to generate AI analysis",
        variant: "destructive",
      });
    },
  });

  // Delete goal mutation
  const deleteGoalMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/goals/${goalId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/goals"] });
      toast({ title: "Goal deleted" });
      setShowDeleteDialog(false);
      setLocation("/goals");
    },
    onError: (error: any) => {
      toast({
        title: "Failed to delete goal",
        description: error?.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  // Toggle public status mutation
  const togglePublicMutation = useMutation({
    mutationFn: async (isPublic: boolean) => {
      const res = await apiRequest("POST", `/api/goals/${goalId}/toggle-public`, { isPublic });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      if (data.isPublic) {
        toast({
          title: "Goal is now public",
          description: "Anyone with the link can view this goal and add contributions.",
        });
      } else {
        toast({
          title: "Goal is now private",
          description: "Only team members can access this goal.",
        });
      }
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update sharing settings",
        variant: "destructive",
      });
    },
  });

  // Generate public share URL
  const getPublicShareUrl = () => {
    if (!goal?.publicShareToken) return '';
    const baseUrl = window.location.origin;
    return `${baseUrl}/public/goal/${goal.publicShareToken}`;
  };

  // Toggle todo status - updated to use status field
  const toggleTodoStatusMutation = useMutation({
    mutationFn: async ({ todoId, completed }: { todoId: string; completed: boolean }) => {
      const newStatus = completed ? 'in_progress' : 'completed';
      return apiRequest('PATCH', `/api/todos/${todoId}`, { status: newStatus });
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

  // Quick start timer mutation - starts timer AND sets status to in_progress
  const quickStartTimerMutation = useMutation({
    mutationFn: async ({ todoId }: { todoId: string }) => {
      // Start the timer
      await apiRequest('POST', `/api/todos/${todoId}/timer/start`, {});
      // Update status to in_progress
      await apiRequest('PATCH', `/api/todos/${todoId}`, { status: 'in_progress' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/timer/active'] });
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      toast({
        title: "Timer started",
        description: "Timer is now running and todo is in progress."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to start timer.",
        variant: "destructive"
      });
    }
  });

  // Stop timer mutation
  const stopTimerMutation = useMutation({
    mutationFn: async ({ todoId }: { todoId: string }) => {
      return apiRequest('POST', `/api/todos/${todoId}/timer/stop`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/timer/active'] });
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      toast({
        title: "Timer stopped",
        description: "Time has been logged."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to stop timer.",
        variant: "destructive"
      });
    }
  });

  const handleQuickStartTimer = (todoId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    quickStartTimerMutation.mutate({ todoId });
  };

  const handleStopTimer = (todoId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    stopTimerMutation.mutate({ todoId });
  };

  // Format elapsed time for timer display
  const getElapsedTime = (startTime: string): string => {
    const start = new Date(startTime).getTime();
    const now = new Date().getTime();
    const elapsed = Math.floor((now - start) / 1000);
    const hours = Math.floor(elapsed / 3600);
    const minutes = Math.floor((elapsed % 3600) / 60);
    const seconds = elapsed % 60;
    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  };

  const handleQuickEditTodo = (todo: Todo) => {
    // Navigate to todos page with highlight to allow editing
    setLocation(`/todos?highlight=${todo.id}`);
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  // Helper functions for file upload
  const getUploadParameters = async () => {
    const response = await fetch(`/api/goals/${goalId}/files/upload-url`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!response.ok) {
      throw new Error('Failed to get upload URL');
    }
    const data = await response.json();
    return {
      method: 'PUT' as const,
      url: data.uploadURL,
    };
  };

  const handleFileUploadComplete = (result: any) => {
    // Handle Uppy result format
    if (result.successful && result.successful.length > 0) {
      result.successful.forEach((file: any) => {
        uploadFileMutation.mutate({
          fileUrl: file.uploadURL || file.response?.uploadURL,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type,
        });
      });
    }
  };

  // Update todo due date mutation
  const updateTodoDueDateMutation = useMutation({
    mutationFn: async ({ todoId, dueDate, time }: { todoId: string; dueDate: Date | null; time?: string }) => {
      let finalDate = dueDate;
      if (dueDate && time) {
        // Create a new Date object to avoid mutating the original
        finalDate = new Date(dueDate);
        const [hours, minutes] = time.split(':').map(Number);
        finalDate.setHours(hours, minutes, 0, 0);
      }
      return apiRequest('PATCH', `/api/todos/${todoId}`, { 
        dueDate: finalDate ? finalDate.toISOString() : null 
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setEditingTodoDueDate(null);
      setSelectedTodoDueDate(undefined);
      setSelectedTodoDueTime("12:00");
      toast({ title: "Todo due date updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update todo due date", variant: "destructive" });
    },
  });

  // Update todo start date mutation
  const updateTodoStartDateMutation = useMutation({
    mutationFn: async ({ todoId, startDate, time }: { todoId: string; startDate: Date | null; time?: string }) => {
      let finalDate = startDate;
      if (startDate && time) {
        // Create a new Date object to avoid mutating the original
        finalDate = new Date(startDate);
        const [hours, minutes] = time.split(':').map(Number);
        finalDate.setHours(hours, minutes, 0, 0);
      }
      return apiRequest('PATCH', `/api/todos/${todoId}`, { 
        startDate: finalDate ? finalDate.toISOString() : null 
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setEditingTodoStartDate(null);
      setSelectedTodoStartDate(undefined);
      setSelectedTodoStartTime("09:00");
      toast({ title: "Todo start date updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update todo start date", variant: "destructive" });
    },
  });

  // Update todo assignee mutation
  const updateTodoAssigneeMutation = useMutation({
    mutationFn: async ({ todoId, assigneeId }: { todoId: string; assigneeId: string | null }) => {
      return apiRequest('PATCH', `/api/todos/${todoId}`, { assigneeId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setEditingTodoAssignee(null);
      toast({ title: "Todo assignee updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update todo assignee", variant: "destructive" });
    },
  });

  // Update todo priority mutation
  const updateTodoPriorityMutation = useMutation({
    mutationFn: async ({ todoId, priority }: { todoId: string; priority: string }) => {
      return apiRequest('PATCH', `/api/todos/${todoId}`, { priority });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setEditingTodoPriority(null);
      toast({ title: "Todo priority updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update todo priority", variant: "destructive" });
    },
  });

  // Update issue due date mutation
  const updateIssueDueDateMutation = useMutation({
    mutationFn: async ({ issueId, dueDate }: { issueId: string; dueDate: Date | null }) => {
      let finalDate = dueDate;
      if (dueDate) {
        // Create a new Date object to avoid mutating the original and normalize to prevent timezone issues
        finalDate = new Date(dueDate);
        finalDate.setHours(12, 0, 0, 0); // Set to noon to avoid timezone shifting
      }
      return apiRequest('PATCH', `/api/issues/${issueId}`, { 
        dueDate: finalDate ? finalDate.toISOString() : null 
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setEditingIssueDueDate(null);
      setSelectedIssueDueDate(undefined);
      toast({ title: "Issue due date updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update issue due date", variant: "destructive" });
    },
  });

  const updateIssueInlineMutation = useMutation({
    mutationFn: async ({ issueId, updates }: { issueId: string; updates: Record<string, any> }) => {
      return apiRequest('PATCH', `/api/issues/${issueId}`, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
    },
    onError: () => {
      toast({ title: "Failed to update issue", variant: "destructive" });
    },
  });

  // Archive completed todos mutation
  const archiveCompletedTodosMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('POST', `/api/goals/${goalId}/archive-completed-todos`, {});
    },
    onSuccess: (data: { archivedCount: number }) => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      toast({ 
        title: `${data.archivedCount} completed todo(s) archived`,
        description: "Toggle 'Show archived' to view them"
      });
    },
    onError: () => {
      toast({ title: "Failed to archive completed todos", variant: "destructive" });
    },
  });

  // Archive resolved issues mutation
  const archiveResolvedIssuesMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('POST', `/api/goals/${goalId}/archive-resolved-issues`, {});
    },
    onSuccess: (data: { archivedCount: number }) => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      toast({ 
        title: `${data.archivedCount} resolved issue(s) archived`,
        description: "Toggle 'Show archived' to view them"
      });
    },
    onError: () => {
      toast({ title: "Failed to archive resolved issues", variant: "destructive" });
    },
  });

  const getPriorityBadgeColor = (priority: string) => {
    switch(priority) {
      case '5': return 'bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-300';
      case '4': return 'bg-orange-100 text-orange-700 dark:bg-orange-900/20 dark:text-orange-300';
      case '3': return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-300';
      case '2': return 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-300';
      case '1': return 'bg-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300';
      default: return 'bg-gray-100 text-gray-700 dark:bg-gray-900/20 dark:text-gray-300';
    }
  };

  // Update team mutation
  const updateGoalTeamsMutation = useMutation({
    mutationFn: async (teamIds: string[]) => {
      return apiRequest('POST', `/api/goals/${goalId}/teams`, { teamIds });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditingTeam(false);
      toast({ title: "Goal teams updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update goal teams", variant: "destructive" });
    },
  });

  // Update owner mutation
  const updateOwnerMutation = useMutation({
    mutationFn: async (assigneeId: string | null) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { assigneeId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditingOwner(false);
      toast({ 
        title: "Goal owner updated successfully",
        duration: 3000 
      });
    },
    onError: () => {
      toast({ title: "Failed to update goal owner", variant: "destructive" });
    },
  });




  // Update start date mutation
  const updateStartDateMutation = useMutation({
    mutationFn: async (startDate: string | null) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { startDate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setIsEditingStartDate(false);
      toast({ title: "Start date updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update start date", variant: "destructive" });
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
        completedAt: completed ? new Date() : null 
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
    },
  });

  // Update milestone due date mutation
  const updateMilestoneDueDateMutation = useMutation({
    mutationFn: async ({ milestoneId, dueDate }: { milestoneId: string; dueDate: Date | null }) => {
      return apiRequest('PATCH', `/api/milestones/${milestoneId}`, { 
        dueDate: dueDate
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setEditingMilestoneDueDate(null);
      setSelectedMilestoneDate(undefined);
      toast({ title: "Milestone due date updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update milestone due date", variant: "destructive" });
    },
  });


  // Update milestone assignee mutation
  const updateMilestoneAssigneeMutation = useMutation({
    mutationFn: async ({ milestoneId, assigneeId }: { milestoneId: string; assigneeId: string | null }) => {
      return apiRequest('PATCH', `/api/milestones/${milestoneId}`, { assigneeId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      setEditingMilestoneAssignee(null);
      toast({ title: "Milestone assignee updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update milestone assignee", variant: "destructive" });
    },
  });

  // Delete milestone mutation
  const deleteMilestoneMutation = useMutation({
    mutationFn: async (milestoneId: string) => {
      return apiRequest('DELETE', `/api/milestones/${milestoneId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      toast({ 
        title: "Milestone deleted successfully",
        description: "The milestone has been removed from this goal."
      });
    },
    onError: () => {
      toast({ 
        title: "Failed to delete milestone", 
        description: "Please try again later.",
        variant: "destructive" 
      });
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
      const updates: any = { priority };
      if (priority === 'company') {
        // Compute the next available companyPriority number
        const maxPriority = companyLevelGoals.reduce((max, g) => {
          const p = g.companyPriority ?? 0;
          return p > max ? p : max;
        }, 0);
        updates.companyPriority = maxPriority + 1;
      } else {
        updates.companyPriority = null;
      }
      return apiRequest('PATCH', `/api/goals/${goalId}`, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/teammates'] });
      queryClient.invalidateQueries({ queryKey: ['/api/goals/company-level'] });
      toast({ title: "Goal priority updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update goal priority", variant: "destructive" });
    },
  });

  // Update company priority mutation
  const updateCompanyPriorityMutation = useMutation({
    mutationFn: async (companyPriority: number | null) => {
      return apiRequest('PATCH', `/api/goals/${goalId}`, { companyPriority });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
      queryClient.invalidateQueries({ queryKey: ['/api/dashboard/teammates'] });
      toast({ title: "Company priority updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update company priority", variant: "destructive" });
    },
  });



  const handleStartEditStartDate = () => {
    setSelectedStartDate(goal?.startDate ? new Date(goal.startDate) : undefined);
    setIsEditingStartDate(true);
  };

  const handleSaveStartDate = () => {
    const dateToSave = selectedStartDate ? selectedStartDate.toISOString() : null;
    updateStartDateMutation.mutate(dateToSave);
  };

  const handleCancelEditStartDate = () => {
    setIsEditingStartDate(false);
    setSelectedStartDate(undefined);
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



  // Handle milestone due date editing
  const handleStartEditMilestoneDueDate = (milestoneId: string, currentDueDate?: Date | string | null) => {
    setEditingMilestoneDueDate(milestoneId);
    setSelectedMilestoneDate(currentDueDate ? new Date(currentDueDate) : undefined);
  };

  const handleSaveMilestoneDueDate = (milestoneId: string) => {
    updateMilestoneDueDateMutation.mutate({ milestoneId, dueDate: selectedMilestoneDate || null });
  };

  const handleCancelEditMilestoneDueDate = () => {
    setEditingMilestoneDueDate(null);
    setSelectedMilestoneDate(undefined);
  };

  const handleStatusUpdate = (status: string) => {
    updateStatusMutation.mutate(status);
  };

  const handlePriorityUpdate = (priority: string) => {
    updatePriorityMutation.mutate(priority);
  };


  // Stable callbacks to prevent re-renders
  const handleQuickTodoCreated = useCallback(() => {
    // Force refresh of goal details
    queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
  }, [goalId, queryClient]);

  const handleQuickIssueCreated = useCallback(() => {
    // Force refresh of goal details
    queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
  }, [goalId, queryClient]);



  const getStatusColor = (status: string) => {
    switch (status) {
      case "on_track": return "bg-green-500 hover:bg-green-600 text-white";
      case "off_track": return "bg-orange-500 hover:bg-orange-600 text-white";
      case "completed": return "bg-blue-500 hover:bg-blue-600 text-white";
      case "failed": return "bg-red-500 hover:bg-red-600 text-white";
      case "cancelled": return "bg-gray-500 hover:bg-gray-600 text-white";
      default: return "bg-gray-500 hover:bg-gray-600 text-white";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "on_track": return "On Track";
      case "off_track": return "Off Track";
      case "completed": return "Completed";
      case "failed": return "Failed";
      case "cancelled": return "Cancelled";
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

  const downloadGoalPDF = () => {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 48;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    const addText = (text: string, size: number, bold = false, color: [number, number, number] = [30, 30, 30]) => {
      doc.setFontSize(size);
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(text, contentWidth);
      if (y + size * lines.length > doc.internal.pageSize.getHeight() - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(lines, margin, y);
      y += size * 1.4 * lines.length;
    };

    const addSpacer = (h = 10) => { y += h; };
    const addDivider = () => {
      doc.setDrawColor(200, 200, 200);
      doc.line(margin, y, pageWidth - margin, y);
      y += 12;
    };

    // Title
    addText(goal.title, 22, true);
    addSpacer(4);

    // Status + Priority
    const statusLabel = goal.status ? goal.status.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "No Status";
    const priorityLabel = goal.priority ? goal.priority.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "";
    addText(`Status: ${statusLabel}${priorityLabel ? `   |   Priority: ${priorityLabel}` : ""}`, 11, false, [80, 80, 80]);
    addSpacer(4);

    // Progress
    const progress = goal.progress ?? 0;
    addText(`Progress: ${progress}%`, 11, false, [80, 80, 80]);
    addSpacer(8);
    addDivider();

    // Description
    if (goal.description) {
      addText("Description", 13, true);
      addSpacer(4);
      addText(goal.description, 10);
      addSpacer(8);
      addDivider();
    }

    // Timeline
    const startDate = goal.startDate ? format(new Date(goal.startDate), "MMM d, yyyy") : "Not set";
    const dueDate = goal.dueDate ? format(new Date(goal.dueDate), "MMM d, yyyy") : "Not set";
    addText("Timeline", 13, true);
    addSpacer(4);
    addText(`Start: ${startDate}   |   Due: ${dueDate}`, 10);
    addSpacer(8);
    addDivider();

    // Owner & Teams
    const ownerName = goal.assignee?.name || "Unassigned";
    const teamNames = (goal.teams && goal.teams.length > 0) ? goal.teams.map((t: any) => t.name).join(", ") : "No teams";
    addText("Owner & Teams", 13, true);
    addSpacer(4);
    addText(`Owner: ${ownerName}   |   Teams: ${teamNames}`, 10);
    addSpacer(8);
    addDivider();

    // Milestones
    const milestones = goal.milestones || [];
    if (milestones.length > 0) {
      addText("Milestones", 13, true);
      addSpacer(4);
      milestones.forEach((m: any, i: number) => {
        const status = m.completed ? "[x] Completed" : "[ ] Pending";
        const due = m.dueDate ? ` (Due: ${format(new Date(m.dueDate), "MMM d, yyyy")})` : "";
        addText(`${i + 1}. ${status} - ${m.title}${due}`, 10);
      });
      addSpacer(8);
      addDivider();
    }

    // Todos
    const todos = goal.goalTodos || [];
    if (todos.length > 0) {
      addText("Tasks", 13, true);
      addSpacer(4);
      todos.slice(0, 20).forEach((gt: any, i: number) => {
        const todo = gt.todo;
        const statusLabel = todo.status ? todo.status.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()) : "";
        addText(`${i + 1}. ${todo.title}${statusLabel ? ` — ${statusLabel}` : ""}`, 10);
      });
      if (todos.length > 20) addText(`...and ${todos.length - 20} more tasks`, 9, false, [120, 120, 120]);
      addSpacer(8);
      addDivider();
    }

    // Time tracking
    if (goalTotalTime && goalTotalTime.totalTime > 0) {
      addText("Time Tracked", 13, true);
      addSpacer(4);
      addText(formatTimeDuration(goalTotalTime.totalTime), 10);
      addSpacer(8);
      addDivider();
    }

    // Footer
    const now = format(new Date(), "MMM d, yyyy 'at' h:mm a");
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(150, 150, 150);
    doc.text(`Generated on ${now}`, margin, doc.internal.pageSize.getHeight() - 24);

    const safeName = goal.title.replace(/[^a-z0-9]/gi, "_").toLowerCase();
    doc.save(`${safeName}.pdf`);
  };

  // Embedded mode - simplified layout without sidebar/header
  if (isEmbedded) {
    return (
      <div className="h-full bg-background overflow-y-auto">
        <main className="p-4">
          <div className="space-y-4" data-testid="goal-details-embedded">
            {/* Goal Header Card - Compact for embedded */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
              {/* Goal Title */}
              <IsolatedGoalTitle 
                goalId={goalId!}
                initialTitle={goal?.title || ""}
                onTitleUpdate={(newTitle) => {
                  queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
                }}
              />
              
              {/* Quick Stats Row */}
              <div className="flex flex-wrap items-center gap-3 mt-3 text-sm">
                {/* Priority */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Priority:</span>
                  <Badge variant="outline" className="text-xs capitalize">
                    {goal?.priority || 'Personal'}
                  </Badge>
                </div>
                
                {/* Status */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Status:</span>
                  <Select 
                    value={goal?.status || 'on_track'}
                    onValueChange={(value) => updateGoalStatusMutation.mutate(value)}
                  >
                    <SelectTrigger className="h-7 w-[120px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="on_track">On Track</SelectItem>
                      <SelectItem value="at_risk">At Risk</SelectItem>
                      <SelectItem value="off_track">Off Track</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {/* Progress */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Progress:</span>
                  <span className="text-xs font-medium">{goal?.progress || 0}%</span>
                </div>
                
                {/* Due Date */}
                {goal?.dueDate && (
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3 w-3 text-muted-foreground" />
                    <span className="text-xs">{format(new Date(goal.dueDate), 'MMM d, yyyy')}</span>
                  </div>
                )}
              </div>
              
              {/* Progress Bar */}
              <div className="mt-3">
                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                  <div 
                    className="bg-orange-500 h-2 rounded-full transition-all duration-300" 
                    style={{ width: `${goal?.progress || 0}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Description Section */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 rounded-full bg-orange-500" />
                <h4 className="text-sm font-semibold">Outcome Goal</h4>
              </div>
              <IsolatedGoalDescription
                goalId={goalId!}
                initialDescription={goal?.description || ""}
                onDescriptionUpdate={() => {
                  queryClient.invalidateQueries({ queryKey: [`/api/goals/${goalId}/details`] });
                }}
              />
            </div>

            {/* Latest Updates */}
            <GoalUpdates goalId={goalId!} isTemplateMode={isTemplateMode} />

            {/* Strategies Section */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <h4 className="text-sm font-semibold">Strategies</h4>
              </div>
              {goal?.strategies && goal.strategies.length > 0 ? (
                <div className="space-y-2">
                  {goal.strategies.map((strategy: string, index: number) => (
                    <div key={index} className="flex items-start gap-2 p-2 bg-muted/30 rounded-md">
                      <span className="text-xs text-muted-foreground mt-0.5">{index + 1}.</span>
                      <p className="text-sm">{strategy}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No strategies defined yet.</p>
              )}
            </div>

            {/* Milestones Section */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <h4 className="text-sm font-semibold">Milestones</h4>
                </div>
                {milestones && milestones.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {milestones.filter((m: any) => m.completed).length}/{milestones.length}
                  </span>
                )}
              </div>
              
              {milestones && milestones.length > 0 ? (
                <div className="space-y-2">
                  {milestones.map((milestone: any) => (
                    <div 
                      key={milestone.id}
                      className={`p-2 rounded-lg border ${
                        milestone.completed 
                          ? 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800' 
                          : 'bg-muted/30 border-muted'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 ${
                          milestone.completed ? 'bg-green-500 text-white' : 'bg-gray-200 dark:bg-gray-700'
                        }`}>
                          {milestone.completed && <CheckCircle2 className="h-2.5 w-2.5" />}
                        </div>
                        <span className={`text-sm ${milestone.completed ? 'line-through text-muted-foreground' : ''}`}>
                          {milestone.title}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No milestones yet.</p>
              )}
            </div>
          </div>
        </main>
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
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <Header 
          teams={[]}
          selectedTeamId=""
          onTeamChange={() => {}}
        />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6">
          <div className="space-y-6 max-w-full" data-testid="goal-details-page">
            {/* Template Mode Banner */}
            {isTemplateMode && (
              <div className="bg-purple-100 dark:bg-purple-900/30 border border-purple-300 dark:border-purple-700 rounded-lg p-4 flex items-center gap-3" data-testid="template-mode-banner">
                <FileText className="h-5 w-5 text-purple-600 dark:text-purple-400 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-medium text-purple-900 dark:text-purple-100">Template Editing Mode</h3>
                  <p className="text-sm text-purple-700 dark:text-purple-300">
                    You're editing a goal template. Changes here define the structure that will be copied when users apply this template.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setLocation("/goals")}
                  className="border-purple-300 dark:border-purple-600 text-purple-700 dark:text-purple-300 hover:bg-purple-200 dark:hover:bg-purple-800"
                  data-testid="button-back-to-templates"
                >
                  Back to Goals
                </Button>
              </div>
            )}
            {/* Header */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-4 md:p-6 shadow-sm overflow-hidden">
              {/* Navigation */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setLocation("/goals")}
                  className="text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 w-fit"
                  data-testid="button-back-to-goals"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Goals
                </Button>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setShowAiAnalysis(true);
                      if (!aiAnalysis) {
                        generateAiAnalysisMutation.mutate();
                      }
                    }}
                    disabled={generateAiAnalysisMutation.isPending}
                    className="text-purple-600 border-purple-200 hover:bg-purple-50 dark:hover:bg-purple-950/50"
                    data-testid="button-ai-analysis"
                  >
                    {generateAiAnalysisMutation.isPending ? (
                      <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4 mr-2" />
                    )}
                    <span className="hidden sm:inline">AI Analysis</span>
                    <span className="sm:hidden">AI</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={downloadGoalPDF}
                    data-testid="button-download-pdf"
                  >
                    <Download className="h-4 w-4 sm:mr-2" />
                    <span className="hidden sm:inline">Download PDF</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowShareDialog(true)}
                    data-testid="button-share-goal"
                  >
                    <Share2 className="h-4 w-4 sm:mr-2" />
                    <span className="hidden sm:inline">Share</span>
                  </Button>
                  {(() => {
                    const canEditHeader = goal?.assigneeId === user?.id || (teamMembers?.some(m => m.id === user?.id) ?? false) || isRaciAssignee;
                    return (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" data-testid="button-goal-overflow">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <div className="px-2 py-1.5">
                            <FollowButton
                              entityType="goal"
                              entityId={goalId!}
                              entityTitle={goal.title}
                            />
                          </div>
                          {canEditHeader && (
                            <DropdownMenuItem
                              onClick={() => togglePublicMutation.mutate(!goal.isPublic)}
                              disabled={togglePublicMutation.isPending}
                              data-testid="menu-toggle-public-share"
                            >
                              <Share2 className="h-4 w-4 mr-2" />
                              {goal.isPublic ? "Disable public link" : "Enable public link"}
                            </DropdownMenuItem>
                          )}
                          {canEditHeader && (
                            <DropdownMenuItem
                              onClick={() => setShowDeleteDialog(true)}
                              className="text-red-600 dark:text-red-400 focus:text-red-700"
                              data-testid="menu-delete-goal"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete Goal
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    );
                  })()}
                </div>
                <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this goal?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently delete "{goal.title}" and all its milestones, comments, and linked references. This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel data-testid="button-cancel-delete-goal">Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => deleteGoalMutation.mutate()}
                        className="bg-red-600 hover:bg-red-700"
                        data-testid="button-confirm-delete-goal"
                      >
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>

              <div className="mt-4">
                <GoalCollaborators
                  goalId={goalId!}
                  canEdit={goal?.assigneeId === user?.id || (teamMembers?.some(m => m.id === user?.id) ?? false) || isRaciAssignee}
                />
              </div>

              {/* AI Analysis Dialog */}
              <Dialog open={showAiAnalysis} onOpenChange={setShowAiAnalysis}>
                <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <Sparkles className="h-5 w-5 text-purple-600" />
                      AI Goal Analysis
                      {aiAnalysisGeneratedAt && (
                        <span className="text-xs font-normal text-muted-foreground ml-2">
                          Generated {format(aiAnalysisGeneratedAt, 'MMM d, h:mm a')}
                        </span>
                      )}
                    </DialogTitle>
                  </DialogHeader>
                  <div className="mt-4">
                    {generateAiAnalysisMutation.isPending ? (
                      <div className="text-center py-8">
                        <RefreshCw className="h-10 w-10 text-purple-400 mx-auto mb-4 animate-spin" />
                        <p className="text-muted-foreground">Analyzing your goal...</p>
                      </div>
                    ) : aiAnalysis ? (
                      <div className="space-y-4">
                        <div className="prose prose-sm dark:prose-invert max-w-none">
                          <div className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                            {aiAnalysis}
                          </div>
                        </div>
                        <div className="flex justify-end pt-4 border-t">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => generateAiAnalysisMutation.mutate()}
                            disabled={generateAiAnalysisMutation.isPending}
                            className="text-purple-600"
                            data-testid="button-refresh-ai-analysis"
                          >
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Regenerate
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-8">
                        <Sparkles className="h-10 w-10 text-purple-300 mx-auto mb-4" />
                        <p className="text-muted-foreground mb-4">
                          Get AI-powered insights about this goal's performance
                        </p>
                        <Button
                          onClick={() => generateAiAnalysisMutation.mutate()}
                          className="bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600"
                          data-testid="button-generate-ai-analysis"
                        >
                          <Sparkles className="h-4 w-4 mr-2" />
                          Generate Analysis
                        </Button>
                      </div>
                    )}
                  </div>
                </DialogContent>
              </Dialog>

              {/* Share Dialog */}
              <Dialog open={showShareDialog} onOpenChange={setShowShareDialog}>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <Share2 className="h-5 w-5" />
                      Share Goal
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-6 pt-4">
                    {/* Internal Team Link */}
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <Link className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">Team Link</span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Share with team members who have access to this goal.
                      </p>
                      <div className="flex gap-2">
                        <Input 
                          value={window.location.href} 
                          readOnly 
                          className="text-sm"
                          data-testid="input-team-share-link"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            navigator.clipboard.writeText(window.location.href);
                            toast({ title: "Link copied", description: "Share this link with your team" });
                          }}
                          data-testid="button-copy-team-link"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <Separator />

                    {/* Public Sharing */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Globe className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">Public Sharing</span>
                        </div>
                        <Switch
                          checked={goal.isPublic || false}
                          onCheckedChange={(checked) => togglePublicMutation.mutate(checked)}
                          disabled={togglePublicMutation.isPending}
                          data-testid="switch-public-sharing"
                        />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Allow anyone with the link to view this goal and submit todos, issues, or comments.
                      </p>
                      
                      {goal.isPublic && goal.publicShareToken && (
                        <div className="space-y-2 pt-2">
                          <div className="flex gap-2">
                            <Input 
                              value={getPublicShareUrl()} 
                              readOnly 
                              className="text-sm"
                              data-testid="input-public-share-link"
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                navigator.clipboard.writeText(getPublicShareUrl());
                                toast({ title: "Public link copied", description: "Anyone with this link can view and contribute to your goal" });
                              }}
                              data-testid="button-copy-public-link"
                            >
                              <Copy className="h-4 w-4" />
                            </Button>
                          </div>
                          {goal.publicSharedAt && (
                            <p className="text-xs text-muted-foreground">
                              Shared on {format(new Date(goal.publicSharedAt), 'MMM d, yyyy')}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </DialogContent>
              </Dialog>

              {/* Goal Title */}
              <div className="mb-6">
                <IsolatedGoalTitle
                  goalId={goalId || ""}
                  initialTitle={goal.title}
                  onTitleUpdate={(newTitle) => {
                    // Update the local goal data to reflect the change immediately
                    queryClient.setQueryData([`/api/goals/${goalId}/details`], (oldData: any) => {
                      if (oldData) {
                        return { ...oldData, title: newTitle };
                      }
                      return oldData;
                    });
                  }}
                />
                {goal.description && (
                  <p className="text-gray-600 dark:text-gray-400 text-lg leading-relaxed line-clamp-2">
                    {goal.description}
                  </p>
                )}
              </div>

              {/* Goal Metadata */}
              <div className="flex flex-wrap items-center gap-3 md:gap-6">
                {/* Priority Dropdown */}
                <div className="flex items-center gap-2 md:gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Priority:</span>
                  <Select 
                    value={goal.priority || 'personal'} 
                    onValueChange={handlePriorityUpdate}
                    disabled={updatePriorityMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-28 md:w-44 h-9 md:h-10 font-medium border-2 shadow-sm text-sm"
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

                  {/* Company Priority Selector - only show for company-level goals */}
                  {goal.priority === 'company' && (
                    <Select 
                      value={(goal as any).companyPriority?.toString() || ""} 
                      onValueChange={(val) => updateCompanyPriorityMutation.mutate(val ? parseInt(val) : null)}
                      disabled={updateCompanyPriorityMutation.isPending}
                    >
                      <SelectTrigger 
                        className="w-20 h-9 md:h-10 font-bold border-2 shadow-sm text-sm"
                        data-testid="select-company-priority-trigger"
                      >
                        <SelectValue placeholder="#">
                          {(goal as any).companyPriority && (
                            <span className={`font-bold ${
                              (goal as any).companyPriority === 1 ? 'text-amber-500' :
                              (goal as any).companyPriority === 2 ? 'text-slate-400' :
                              (goal as any).companyPriority === 3 ? 'text-orange-600' :
                              'text-muted-foreground'
                            }`}>
                              #{(goal as any).companyPriority}
                            </span>
                          )}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent data-testid="select-company-priority-content">
                        {Array.from({ length: Math.max(companyGoalsCount, 5) }, (_, i) => i + 1).map((num) => (
                          <SelectItem key={num} value={num.toString()}>
                            <span className="flex items-center gap-1.5">
                              <span className={`font-bold ${
                                num === 1 ? 'text-amber-500' :
                                num === 2 ? 'text-slate-400' :
                                num === 3 ? 'text-orange-600' :
                                'text-muted-foreground'
                              }`}>#{num}</span>
                              {num === 1 && <span className="text-xs text-muted-foreground">Top Priority</span>}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                
                {/* Status Dropdown */}
                <div className="flex items-center gap-2 md:gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Status:</span>
                  <Select 
                    value={goal.status || 'on_track'} 
                    onValueChange={handleStatusUpdate}
                    disabled={updateStatusMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-28 md:w-44 h-9 md:h-10 font-medium border-2 shadow-sm text-sm"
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
                      <SelectItem value="cancelled" data-testid="select-status-cancelled">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-gray-500"></div>
                          <span>Cancelled</span>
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

                {/* Total Time Spent with Timesheets */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Time Spent:</span>
                    <div className="flex items-center gap-1">
                      <Clock className="h-4 w-4 text-gray-400" />
                      <span className="text-sm font-semibold text-gray-900 dark:text-gray-100" data-testid="text-goal-total-time">
                        {goalTotalTime ? formatTimeDuration(goalTotalTime.totalTime) : '0h 0m'}
                      </span>
                    </div>
                    {goalTimeEntries && goalTimeEntries.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsTimesheetsOpen(!isTimesheetsOpen)}
                        className="h-6 px-2 text-xs text-cyan-600 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300"
                        data-testid="button-toggle-timesheets"
                      >
                        {isTimesheetsOpen ? (
                          <>
                            <ChevronUp className="h-3 w-3 mr-1" />
                            Hide Details
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3 w-3 mr-1" />
                            View {goalTimeEntries.length} {goalTimeEntries.length === 1 ? 'Entry' : 'Entries'}
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                  
                  {/* Timesheets Collapsible Section */}
                  <Collapsible open={isTimesheetsOpen} onOpenChange={setIsTimesheetsOpen}>
                    <CollapsibleContent>
                      <div className="mt-2 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
                        <div className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Time Entries
                        </div>
                        {isLoadingTimeEntries ? (
                          <div className="text-sm text-gray-500 dark:text-gray-400">Loading...</div>
                        ) : goalTimeEntries && goalTimeEntries.length > 0 ? (
                          <div className="space-y-2 max-h-60 overflow-y-auto">
                            {goalTimeEntries.map((entry) => (
                              <div 
                                key={entry.id}
                                className="flex items-start gap-3 p-2 bg-white dark:bg-gray-800 rounded border border-gray-100 dark:border-gray-700"
                                data-testid={`timesheet-entry-${entry.id}`}
                              >
                                <Avatar className="h-6 w-6">
                                  <AvatarImage src={entry.user?.avatarUrl || undefined} />
                                  <AvatarFallback className="text-xs">
                                    {entry.user?.name?.slice(0, 2).toUpperCase() || '??'}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <span 
                                      className="text-sm font-medium text-gray-900 dark:text-gray-100 cursor-pointer hover:text-cyan-600 dark:hover:text-cyan-400 break-words"
                                      onClick={() => setLocation(`/todos/${entry.todoId}`)}
                                    >
                                      {entry.todo?.title || 'Unknown Todo'}
                                    </span>
                                    <Badge variant="secondary" className="text-xs shrink-0">
                                      {formatTimeDuration(entry.duration || 0)}
                                    </Badge>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                                    <span>{entry.user?.name || 'Unknown'}</span>
                                    <span>•</span>
                                    <span>{format(new Date(entry.startTime), 'MMM d, yyyy')}</span>
                                  </div>
                                  {entry.description && (
                                    <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 break-words">
                                      {entry.description}
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-sm text-gray-500 dark:text-gray-400">No time entries recorded.</div>
                        )}
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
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
                              className="w-[280px]"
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

                {/* Teams */}
                <div className="flex items-start gap-2">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400 mt-1">Teams:</span>
                  <div className="flex-1">
                    {goalTeams && goalTeams.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {goalTeams.map((team) => (
                          <div key={team.id} className="flex items-center gap-2 bg-purple-50 dark:bg-purple-950/30 rounded-lg px-3 py-1.5 border border-purple-200 dark:border-purple-800">
                            <div className="w-5 h-5 bg-purple-500 rounded-full flex items-center justify-center text-white text-xs font-medium">
                              {team.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="text-sm font-medium text-purple-900 dark:text-purple-100" data-testid={`text-team-${team.id}`}>
                              {team.name}
                            </span>
                          </div>
                        ))}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedTeamIds(goalTeams.map(t => t.id));
                            setIsEditingTeam(true);
                          }}
                          className="h-8 w-8 p-0 ml-1 hover:bg-purple-100 dark:hover:bg-purple-900/50"
                          data-testid="button-edit-teams-header"
                        >
                          <Edit className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-500 dark:text-gray-400 italic" data-testid="text-no-teams">
                          No teams assigned
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedTeamIds([]);
                            setIsEditingTeam(true);
                          }}
                          className="h-6 w-6 p-0 ml-1 hover:bg-purple-100 dark:hover:bg-purple-900/50"
                          data-testid="button-add-teams-header"
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Team Edit Dialog */}
                {isEditingTeam && (
                  <Card className="border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20">
                    <CardHeader>
                      <CardTitle className="text-lg text-purple-700 dark:text-purple-300 flex items-center gap-2">
                        <Users className="h-5 w-5" />
                        Edit Team Assignments
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-3 max-h-60 overflow-y-auto">
                        {teams && teams.length > 0 ? (
                          teams.map((team) => {
                            const isSelected = selectedTeamIds.includes(team.id);
                            return (
                              <div key={team.id} className="flex items-center space-x-3 p-3 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                <input
                                  type="checkbox"
                                  id={`team-checkbox-${team.id}`}
                                  checked={isSelected}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedTeamIds(prev => [...prev, team.id]);
                                    } else {
                                      setSelectedTeamIds(prev => prev.filter(id => id !== team.id));
                                    }
                                  }}
                                  className="h-4 w-4 text-purple-600 bg-gray-100 border-gray-300 rounded focus:ring-purple-500 dark:focus:ring-purple-600 dark:ring-offset-gray-800 focus:ring-2 dark:bg-gray-700 dark:border-gray-600"
                                  data-testid={`checkbox-team-${team.id}`}
                                />
                                <label
                                  htmlFor={`team-checkbox-${team.id}`}
                                  className="flex items-center gap-3 flex-1 cursor-pointer"
                                >
                                  <div className="w-8 h-8 bg-purple-500 rounded-full flex items-center justify-center text-white text-sm font-medium">
                                    {team.name.charAt(0).toUpperCase()}
                                  </div>
                                  <div className="flex-1">
                                    <div className="font-medium text-gray-900 dark:text-gray-100" data-testid={`text-team-name-${team.id}`}>
                                      {team.name}
                                    </div>
                                    {team.description && (
                                      <div className="text-sm text-gray-500 dark:text-gray-400 truncate" data-testid={`text-team-desc-${team.id}`}>
                                        {team.description}
                                      </div>
                                    )}
                                  </div>
                                </label>
                              </div>
                            );
                          })
                        ) : (
                          <div className="text-center py-6 text-gray-500 dark:text-gray-400" data-testid="text-no-teams-available">
                            <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                            <p className="text-sm">No teams available</p>
                            <p className="text-xs mt-1">Contact your administrator to create teams.</p>
                          </div>
                        )}
                      </div>
                      
                      {selectedTeamIds.length > 0 && (
                        <div className="bg-purple-100 dark:bg-purple-900/30 rounded-lg p-3 border border-purple-200 dark:border-purple-800">
                          <div className="text-sm font-medium text-purple-700 dark:text-purple-300 mb-2">
                            Selected Teams ({selectedTeamIds.length}):
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {selectedTeamIds.map((teamId) => {
                              const team = teams?.find(t => t.id === teamId);
                              return team ? (
                                <div key={teamId} className="inline-flex items-center gap-1 bg-purple-200 dark:bg-purple-800 text-purple-800 dark:text-purple-200 px-2 py-1 rounded text-xs font-medium" data-testid={`selected-team-${teamId}`}>
                                  {team.name}
                                </div>
                              ) : null;
                            })}
                          </div>
                        </div>
                      )}

                      <div className="flex gap-2 pt-2">
                        <Button
                          onClick={() => {
                            updateGoalTeamsMutation.mutate(selectedTeamIds);
                          }}
                          disabled={updateGoalTeamsMutation.isPending}
                          className="bg-purple-600 hover:bg-purple-700 text-white"
                          data-testid="button-save-teams"
                        >
                          {updateGoalTeamsMutation.isPending ? "Saving..." : "Save Changes"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setIsEditingTeam(false);
                            setSelectedTeamIds(goalTeams.map(t => t.id)); // Reset to current state
                          }}
                          data-testid="button-cancel-teams-edit"
                        >
                          Cancel
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                
                {/* Goal Owner - Always Visible */}
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Owner:</span>
                  <div className="flex items-center gap-2">
                    {goal.assignee ? (
                      <>
                        <div className="w-6 h-6 bg-cyan-500 rounded-full flex items-center justify-center text-white text-xs font-medium">
                          {goal.assignee.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{goal.assignee.name}</span>
                      </>
                    ) : (
                      <span className="text-sm text-gray-500 dark:text-gray-400 italic">Unassigned</span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsEditingOwner(true);
                      }}
                      className="h-8 w-8 p-0 ml-1"
                      data-testid="button-edit-owner"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              {/* Main Content */}
              <div className="space-y-6">
                {/* Goal Updates Section */}
                <GoalUpdates
                  goalId={goalId || ""}
                  goalPriority={goal?.priority || "personal"}
                  isOwner={goal?.assigneeId === user?.id || (teamMembers?.some(m => m.id === user?.id) ?? false) || isRaciAssignee}
                  currentUserId={user?.id || ""}
                />

                {/* Description */}
                <IsolatedGoalDescription 
                  goalId={goalId || ""} 
                  initialDescription={goal?.description || undefined} 
                />

                {/* New card-based redesign sections */}
                {(() => {
                  const canEditCards = goal?.assigneeId === user?.id || (teamMembers?.some(m => m.id === user?.id) ?? false) || isRaciAssignee;
                  const milestoneCount = goal?.milestones?.length ?? 0;
                  const linkedTodoCount = goal?.goalTodos?.length ?? 0;
                  const linkedIssueCount = goal?.goalIssues?.length ?? 0;
                  const strategyCount = strategiesForChecklist?.length ?? 0;
                  const setupSteps: SetupStep[] = [
                    { key: "outcome", label: "Define an outcome", done: !!(goal?.outcome && goal.outcome.trim().length > 0), targetId: "goal-card-outcome" },
                    { key: "strategies", label: "Add at least one strategy", done: strategyCount > 0, targetId: "goal-card-strategies" },
                    { key: "milestones", label: "Add at least one milestone", done: milestoneCount > 0, targetId: "goal-card-milestones" },
                    { key: "linked", label: "Link a todo or an issue", done: linkedTodoCount > 0 || linkedIssueCount > 0, targetId: "goal-card-linked-work" },
                  ];
                  return (
                    <>
                      <SetupChecklistCard steps={setupSteps} />
                      <OutcomeCard goalId={goalId!} outcome={goal?.outcome} canEdit={canEditCards} />
                      <StrategiesCard goalId={goalId!} canEdit={canEditCards} />
                      {/* RACI is intentionally more permissive than other goal edits:
                          anyone who can view this page can add / remove / AI-suggest RACI
                          assignees. (Newly-added RACI assignees then gain edit access to
                          the goal — see checkUserCanEditGoal on the server.) */}
                      <RaciCard goalId={goalId!} canManage={true} ownerId={goal?.assigneeId ?? undefined} teamMembers={teamMembers || []} />
                    </>
                  );
                })()}

                {/* Milestones Progress */}
                <Card id="goal-card-milestones" className="overflow-hidden">
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-4 md:p-6">
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-5 w-5 text-purple-400" />
                      <span className="hidden sm:inline">Milestones Progress</span>
                      <span className="sm:hidden">Milestones</span>
                    </CardTitle>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => setShowAddMilestone(!showAddMilestone)}
                      data-testid="button-add-milestone"
                    >
                      <Plus className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">Add Milestone</span>
                      <span className="sm:hidden">Add</span>
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {showAddMilestone && (
                      <MilestoneForm 
                        goalId={goalId || ""} 
                        onMilestoneCreated={handleMilestoneCreated}
                        onCancel={handleMilestoneCancel}
                      />
                    )}

                    {goal.milestones && goal.milestones.length > 0 ? (
                      <>
                        {/* Progress Summary */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 sm:p-4 bg-gradient-to-r from-purple-50 to-cyan-50 dark:from-purple-950/20 dark:to-cyan-950/20 rounded-lg border">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                            <div className="text-base sm:text-lg font-semibold text-purple-700 dark:text-purple-300">
                              {goal.milestones.filter(m => m.completed).length} of {goal.milestones.length} Complete
                            </div>
                            <div className="text-sm text-gray-600 dark:text-gray-400">
                              ({Math.round((goal.milestones.filter(m => m.completed).length / goal.milestones.length) * 100)}% progress)
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {goal.milestones.filter(m => m.completed).length === goal.milestones.length ? (
                              <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                                <CheckCircle2 className="h-5 w-5" />
                                <span className="font-medium">All Complete!</span>
                              </div>
                            ) : (
                              <div className="text-sm text-gray-600 dark:text-gray-400">
                                {goal.milestones.length - goal.milestones.filter(m => m.completed).length} remaining
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Horizontal Progress Timeline */}
                        <div className="relative overflow-x-auto pb-4">
                          {(() => {
                            // Sort milestones by due date (earliest to latest)
                            const sortedMilestones = goal.milestones?.slice().sort((a, b) => {
                              // Sort by due date, putting milestones without due dates last
                              if (!a.dueDate && !b.dueDate) return 0;
                              if (!a.dueDate) return 1;
                              if (!b.dueDate) return -1;
                              return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
                            }) || [];

                            return (
                              <div className="flex items-center min-w-max px-4" style={{ minWidth: `${Math.max(600, sortedMilestones.length * 180)}px` }}>
                                {sortedMilestones.map((milestone, index) => (
                                  <div key={milestone.id} className="flex items-center" style={{ width: index === sortedMilestones.length - 1 ? 'auto' : '180px' }}>
                                    {/* Milestone Node */}
                                    <div className="flex flex-col items-center relative">
                                      <button
                                        onClick={() => toggleMilestoneMutation.mutate({ 
                                          milestoneId: milestone.id, 
                                          completed: !milestone.completed 
                                        })}
                                        className="group relative z-10"
                                        data-testid={`button-toggle-milestone-${milestone.id}`}
                                      >
                                        <div className={`
                                          w-12 h-12 rounded-full border-4 flex items-center justify-center transition-all duration-300
                                          ${milestone.completed 
                                            ? 'bg-green-500 border-green-500 text-white shadow-lg scale-110' 
                                            : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-400 hover:border-purple-400 hover:scale-105'
                                          }
                                        `}>
                                          {milestone.completed ? (
                                            <CheckCircle2 className="h-6 w-6" />
                                          ) : (
                                            <Circle className="h-5 w-5" />
                                          )}
                                        </div>
                                      </button>

                                      {/* Milestone Info */}
                                      <div className="mt-3 text-center max-w-[160px]">
                                        <IsolatedMilestoneTitle
                                          goalId={goalId!}
                                          milestoneId={milestone.id}
                                          initialTitle={milestone.title}
                                          isCompleted={milestone.completed}
                                          onDelete={() => {
                                            if (window.confirm(`Are you sure you want to delete the milestone "${milestone.title}"? This action cannot be undone.`)) {
                                              deleteMilestoneMutation.mutate(milestone.id);
                                            }
                                          }}
                                        />
                                        <IsolatedMilestoneDescription
                                          goalId={goalId!}
                                          milestoneId={milestone.id}
                                          initialDescription={milestone.description}
                                        />
                                        {milestone.dueDate || editingMilestoneDueDate === milestone.id ? (
                                          <div className="text-xs text-gray-500 mt-1">
                                            {editingMilestoneDueDate === milestone.id ? (
                                              <div className="flex items-center gap-1">
                                                <Popover>
                                                  <PopoverTrigger asChild>
                                                    <Button
                                                      variant="outline"
                                                      size="sm"
                                                      className="h-6 text-xs font-medium px-2"
                                                      data-testid={`button-milestone-date-${milestone.id}`}
                                                    >
                                                      <Calendar className="mr-1 h-3 w-3" />
                                                      {selectedMilestoneDate ? format(selectedMilestoneDate, 'MMM d') : 'Set date'}
                                                    </Button>
                                                  </PopoverTrigger>
                                                  <PopoverContent className="w-auto p-0" align="start">
                                                    <CalendarComponent
                                                      mode="single"
                                                      selected={selectedMilestoneDate}
                                                      onSelect={setSelectedMilestoneDate}
                                                      initialFocus
                                                      className="w-[280px]"
                                                    />
                                                  </PopoverContent>
                                                </Popover>
                                                <Button 
                                                  size="sm" 
                                                  variant="ghost"
                                                  onClick={() => handleSaveMilestoneDueDate(milestone.id)}
                                                  disabled={updateMilestoneDueDateMutation.isPending}
                                                  className="h-5 w-5 p-0"
                                                  data-testid={`button-save-milestone-date-${milestone.id}`}
                                                >
                                                  <Save className="h-3 w-3" />
                                                </Button>
                                                <Button 
                                                  size="sm" 
                                                  variant="ghost"
                                                  onClick={handleCancelEditMilestoneDueDate}
                                                  className="h-5 w-5 p-0"
                                                  data-testid={`button-cancel-milestone-date-${milestone.id}`}
                                                >
                                                  <X className="h-3 w-3" />
                                                </Button>
                                              </div>
                                            ) : (
                                              <span 
                                                className="cursor-pointer hover:text-purple-500 transition-colors inline-flex items-center gap-1 max-w-fit text-nowrap"
                                                onClick={() => handleStartEditMilestoneDueDate(milestone.id, milestone.dueDate)}
                                                data-testid={`text-milestone-due-date-${milestone.id}`}
                                              >
                                                <Calendar className="h-3 w-3" />
                                                Due: {milestone.dueDate ? format(new Date(milestone.dueDate), 'MMM d, yyyy') : 'Set date'}
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <div className="text-xs text-gray-500 mt-1">
                                            <span 
                                              className="cursor-pointer hover:text-purple-500 transition-colors inline-flex items-center gap-1"
                                              onClick={() => handleStartEditMilestoneDueDate(milestone.id, null)}
                                              data-testid={`text-milestone-add-date-${milestone.id}`}
                                            >
                                              <Calendar className="h-3 w-3" />
                                              Add due date
                                            </span>
                                          </div>
                                        )}
                                        
                                        {/* Assignee - Inline Editable */}
                                        <div className="text-xs text-gray-500 mt-1">
                                          {editingMilestoneAssignee === milestone.id ? (
                                            <Select
                                              value={milestone.assigneeId || "unassigned"}
                                              onValueChange={(value) => {
                                                const assigneeId = value === "unassigned" ? null : value;
                                                updateMilestoneAssigneeMutation.mutate({ milestoneId: milestone.id, assigneeId });
                                              }}
                                            >
                                              <SelectTrigger className="h-6 w-32 text-xs">
                                                <SelectValue />
                                              </SelectTrigger>
                                              <SelectContent>
                                                <SelectItem value="unassigned">
                                                  <div className="flex items-center gap-2">
                                                    <Avatar className="h-4 w-4">
                                                      <AvatarFallback className="text-[10px]">?</AvatarFallback>
                                                    </Avatar>
                                                    <span>Unassigned</span>
                                                  </div>
                                                </SelectItem>
                                                {teamMembers?.map((member) => (
                                                  <SelectItem key={member.id} value={member.id}>
                                                    <div className="flex items-center gap-2">
                                                      <Avatar className="h-4 w-4">
                                                        <AvatarFallback className="text-[10px]">
                                                          {getUserInitials(member.name)}
                                                        </AvatarFallback>
                                                      </Avatar>
                                                      <span>{member.name}</span>
                                                    </div>
                                                  </SelectItem>
                                                ))}
                                              </SelectContent>
                                            </Select>
                                          ) : (
                                            <button
                                              onClick={() => setEditingMilestoneAssignee(milestone.id)}
                                              className="flex items-center gap-1 cursor-pointer hover:text-purple-500 transition-colors"
                                              data-testid={`button-edit-milestone-assignee-${milestone.id}`}
                                            >
                                              <Avatar className="h-4 w-4">
                                                <AvatarFallback className="text-[8px] bg-gray-200 dark:bg-gray-700">
                                                  {milestone.assigneeId 
                                                    ? getUserInitials(teamMembers?.find(m => m.id === milestone.assigneeId)?.name || 'Unknown')
                                                    : '?'}
                                                </AvatarFallback>
                                              </Avatar>
                                              <span>{milestone.assigneeId ? teamMembers?.find(m => m.id === milestone.assigneeId)?.name || 'Unknown' : 'Unassigned'}</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Connection Line */}
                                    {index < sortedMilestones.length - 1 && (
                                      <div className="flex-1 h-1 mx-4 relative">
                                        <div className="absolute inset-0 bg-gray-200 dark:bg-gray-700 rounded-full"></div>
                                        <div 
                                          className={`absolute inset-0 rounded-full transition-all duration-500 ${
                                            milestone.completed 
                                              ? 'bg-gradient-to-r from-green-400 to-purple-400' 
                                              : 'bg-gray-200 dark:bg-gray-700'
                                          }`}
                                          style={{ 
                                            width: milestone.completed ? '100%' : '0%'
                                          }}
                                        ></div>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      </>
                    ) : (
                      <div className="text-center py-12 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
                        <Target className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                        <h3 className="text-lg font-medium text-gray-700 dark:text-gray-300 mb-2">
                          No milestones yet
                        </h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                          Break down your goal into smaller, achievable milestones to track progress
                        </p>
                        <Button 
                          onClick={() => setShowAddMilestone(true)}
                          className="bg-gradient-to-r from-purple-500 to-cyan-500 hover:from-purple-600 hover:to-cyan-600"
                          data-testid="button-add-first-milestone"
                        >
                          <Plus className="h-4 w-4 mr-2" />
                          Add Your First Milestone
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Linked Work — Todos + Issues tabs (Card-based redesign) */}
                <Card id="goal-card-linked-work" data-testid="card-linked-work">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Link className="h-5 w-5 text-cyan-500" />
                      Linked Work
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Tabs defaultValue="todos" className="w-full">
                      <TabsList className="grid w-full grid-cols-2 max-w-sm">
                        <TabsTrigger value="todos" data-testid="tab-linked-todos">
                          Todos ({(goal.goalTodos?.filter(gt => showArchivedTodos || !gt.todo.archived) ?? []).length})
                        </TabsTrigger>
                        <TabsTrigger value="issues" data-testid="tab-linked-issues">
                          Issues ({(goal.goalIssues?.filter(gi => showArchivedIssues || !gi.issue.archived) ?? []).length})
                        </TabsTrigger>
                      </TabsList>
                      <TabsContent value="issues" className="mt-4">
                <div className="grid grid-cols-1 gap-6">
                  {/* Related Issues */}
                    <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <AlertCircle className="h-5 w-5 text-red-400" />
                        Related Issues ({(goal.goalIssues?.filter(gi => showArchivedIssues || !gi.issue.archived) ?? []).length})
                      </CardTitle>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Switch
                          id="show-archived-issues"
                          checked={showArchivedIssues}
                          onCheckedChange={setShowArchivedIssues}
                          className="h-4 w-8"
                          data-testid="switch-show-archived-issues"
                        />
                        <Label htmlFor="show-archived-issues" className="text-xs text-muted-foreground cursor-pointer">
                          Show archived
                        </Label>
                      </div>
                      <Select value={issueSortBy} onValueChange={(v) => setIssueSortBy(v as typeof issueSortBy)}>
                        <SelectTrigger className="h-7 w-auto min-w-[140px] text-xs" data-testid="select-issue-sort">
                          <SelectValue placeholder="Sort by" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="priority">Sort: Priority</SelectItem>
                          <SelectItem value="dueDate">Sort: Due Date</SelectItem>
                          <SelectItem value="status">Sort: Status</SelectItem>
                          <SelectItem value="title">Sort: Title</SelectItem>
                          <SelectItem value="createdNewest">Sort: Newest</SelectItem>
                          <SelectItem value="createdOldest">Sort: Oldest</SelectItem>
                        </SelectContent>
                      </Select>
                      {goal.goalIssues?.some(gi => (gi.issue.status === 'resolved' || gi.issue.status === 'cancelled') && !gi.issue.archived) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => archiveResolvedIssuesMutation.mutate()}
                          disabled={archiveResolvedIssuesMutation.isPending}
                          className="h-7 text-xs"
                          data-testid="button-archive-resolved-issues"
                        >
                          <Archive className="h-3 w-3 mr-1" />
                          Archive Resolved
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {/* Quick Issue Creation */}
                      <QuickAddIssue 
                        goalId={goalId || ""} 
                        goalTeamId={goal.teamId || goal.teams?.[0]?.id || ""}
                        teamMembers={teamMembers} 
                        onIssueCreated={handleQuickIssueCreated} 
                      />

                      {/* Related Issues List */}
                      {(() => {
                        const statusOrder: Record<string, number> = { open: 0, in_progress: 1, resolved: 2, cancelled: 3 };
                        const getCreated = (gi: GoalIssue & { issue: Issue }) =>
                          gi.issue.createdAt ? new Date(gi.issue.createdAt).getTime() : 0;
                        const sortedIssues = (goal.goalIssues ?? [])
                          .filter(gi => showArchivedIssues || !gi.issue.archived)
                          .slice()
                          .sort((a, b) => {
                            let cmp = 0;
                            switch (issueSortBy) {
                              case "priority": {
                                const ap = a.issue.priority ? parseInt(a.issue.priority) : Number.MAX_SAFE_INTEGER;
                                const bp = b.issue.priority ? parseInt(b.issue.priority) : Number.MAX_SAFE_INTEGER;
                                cmp = ap - bp;
                                break;
                              }
                              case "dueDate": {
                                const ad = a.issue.dueDate ? new Date(a.issue.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
                                const bd = b.issue.dueDate ? new Date(b.issue.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
                                cmp = ad - bd;
                                break;
                              }
                              case "status": {
                                cmp = (statusOrder[a.issue.status ?? "open"] ?? 99) - (statusOrder[b.issue.status ?? "open"] ?? 99);
                                break;
                              }
                              case "title": {
                                cmp = (a.issue.title ?? "").localeCompare(b.issue.title ?? "");
                                break;
                              }
                              case "createdNewest": {
                                cmp = getCreated(b) - getCreated(a);
                                break;
                              }
                              case "createdOldest": {
                                cmp = getCreated(a) - getCreated(b);
                                break;
                              }
                            }
                            if (cmp !== 0) return cmp;
                            return getCreated(a) - getCreated(b);
                          });
                        return sortedIssues.length > 0 ? (
                        <div className="space-y-2">
                          {sortedIssues.map((gi) => (
                            <div 
                              key={gi.id} 
                              className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors group"
                              data-testid={`related-issue-${gi.issue.id}`}
                            >
                              <div className="flex items-center gap-3 flex-1">
                                <AlertCircle className={cn(
                                  "h-4 w-4 shrink-0",
                                  gi.issue.status === 'resolved' ? "text-green-500" :
                                  gi.issue.status === 'cancelled' ? "text-gray-400" :
                                  gi.issue.priority === '1' ? "text-red-500" :
                                  gi.issue.priority === '2' ? "text-orange-500" :
                                  "text-yellow-500"
                                )} />
                                
                                <div 
                                  className="flex-1 cursor-pointer"
                                  onClick={() => setLocation(`/issues/${gi.issue.id}`)}
                                >
                                  <h5 className={cn(
                                    "font-medium text-sm",
                                    gi.issue.status === 'resolved' || gi.issue.status === 'cancelled'
                                      ? "line-through text-gray-500 dark:text-gray-400" 
                                      : "text-gray-900 dark:text-gray-100"
                                  )}>
                                    {gi.issue.title}
                                  </h5>
                                  {gi.issue.description && (
                                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                                      {gi.issue.description}
                                    </p>
                                  )}
                                  <div className="flex items-center gap-2 mt-2 text-xs text-gray-500 dark:text-gray-400 flex-wrap" onClick={(e) => e.stopPropagation()}>
                                    <Select
                                      value={gi.issue.status || 'open'}
                                      onValueChange={(value) => {
                                        updateIssueInlineMutation.mutate({ issueId: gi.issue.id, updates: { status: value } });
                                      }}
                                    >
                                      <SelectTrigger className={cn(
                                        "h-6 w-auto min-w-[90px] text-[11px] px-2 py-0 border-0 gap-1 font-medium rounded-full",
                                        gi.issue.status === 'open' ? "bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-300" :
                                        gi.issue.status === 'in_progress' ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-300" :
                                        gi.issue.status === 'resolved' ? "bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-300" :
                                        "bg-gray-100 text-gray-700 dark:bg-gray-900/20 dark:text-gray-300"
                                      )}>
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="open">Open</SelectItem>
                                        <SelectItem value="in_progress">In Progress</SelectItem>
                                        <SelectItem value="resolved">Resolved</SelectItem>
                                        <SelectItem value="cancelled">Cancelled</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    <Select
                                      value={gi.issue.priority || 'none'}
                                      onValueChange={(value) => {
                                        updateIssueInlineMutation.mutate({ 
                                          issueId: gi.issue.id, 
                                          updates: { priority: value === 'none' ? null : value } 
                                        });
                                      }}
                                    >
                                      <SelectTrigger className={cn(
                                        "h-6 w-auto min-w-[70px] text-[11px] px-2 py-0 border-0 gap-1 font-medium rounded-full",
                                        gi.issue.priority ? getPriorityBadgeColor(gi.issue.priority) : "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                                      )}>
                                        <SelectValue placeholder="Priority" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="none">Not Set</SelectItem>
                                        <SelectItem value="1">Level 1</SelectItem>
                                        <SelectItem value="2">Level 2</SelectItem>
                                        <SelectItem value="3">Level 3</SelectItem>
                                        <SelectItem value="4">Level 4</SelectItem>
                                        <SelectItem value="5">Level 5</SelectItem>
                                      </SelectContent>
                                    </Select>
                                    {gi.issue.archived && (
                                      <span className="px-2 py-0.5 rounded-full text-xs bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400 flex items-center gap-1">
                                        <Archive className="h-2.5 w-2.5" />
                                        Archived
                                      </span>
                                    )}
                                    <Select
                                      value={gi.issue.assigneeId || 'unassigned'}
                                      onValueChange={(value) => {
                                        updateIssueInlineMutation.mutate({ 
                                          issueId: gi.issue.id, 
                                          updates: { assigneeId: value === 'unassigned' ? null : value } 
                                        });
                                      }}
                                    >
                                      <SelectTrigger className="h-6 w-auto min-w-[100px] text-[11px] px-2 py-0 border-0 gap-1 rounded-full bg-gray-100 dark:bg-gray-800">
                                        <UserIcon className="h-3 w-3 shrink-0" />
                                        <SelectValue placeholder="Assign" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="unassigned">Unassigned</SelectItem>
                                        {teamMembers?.map((member) => (
                                          <SelectItem key={member.id} value={member.id}>
                                            {member.name || member.email}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                    
                                    {/* Due Date - Inline Editable */}
                                    <div onClick={(e) => e.stopPropagation()}>
                                      {editingIssueDueDate === gi.issue.id ? (
                                        <Popover open={true} onOpenChange={() => {
                                          // Prevent automatic closing - only Save/Cancel buttons should close
                                        }}>
                                          <PopoverTrigger asChild>
                                            <Button 
                                              variant="outline" 
                                              size="sm" 
                                              className="h-6 px-2 text-xs"
                                              onClick={(e) => e.stopPropagation()}
                                            >
                                              <Calendar className="h-3 w-3 mr-1" />
                                              {selectedIssueDueDate ? format(selectedIssueDueDate, 'MMM d') : 'Select due'}
                                            </Button>
                                          </PopoverTrigger>
                                          <PopoverContent 
                                            className="w-auto p-3" 
                                            align="start"
                                            side="top"
                                            sideOffset={10}
                                            onClick={(e) => e.stopPropagation()}
                                          >
                                            <div className="space-y-3">
                                              <CalendarComponent
                                                mode="single"
                                                selected={selectedIssueDueDate}
                                                onSelect={(date) => {
                                                  setSelectedIssueDueDate(date);
                                                }}
                                                initialFocus
                                                className="w-[280px]"
                                              />
                                              <div className="flex gap-2">
                                                <Button 
                                                  size="sm" 
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    updateIssueDueDateMutation.mutate({ 
                                                      issueId: gi.issue.id, 
                                                      dueDate: selectedIssueDueDate || null 
                                                    });
                                                  }}
                                                  disabled={updateIssueDueDateMutation.isPending}
                                                  className="h-7 text-xs"
                                                  data-testid={`button-save-issue-due-date-${gi.issue.id}`}
                                                >
                                                  Save
                                                </Button>
                                                <Button 
                                                  size="sm" 
                                                  variant="outline"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    updateIssueDueDateMutation.mutate({ 
                                                      issueId: gi.issue.id, 
                                                      dueDate: null 
                                                    });
                                                  }}
                                                  disabled={updateIssueDueDateMutation.isPending}
                                                  className="h-7 text-xs"
                                                  data-testid={`button-clear-issue-due-date-${gi.issue.id}`}
                                                >
                                                  Clear
                                                </Button>
                                                <Button 
                                                  size="sm" 
                                                  variant="outline"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setEditingIssueDueDate(null);
                                                    setSelectedIssueDueDate(undefined);
                                                  }}
                                                  className="h-7 text-xs"
                                                  data-testid={`button-cancel-issue-due-date-${gi.issue.id}`}
                                                >
                                                  Cancel
                                                </Button>
                                              </div>
                                            </div>
                                          </PopoverContent>
                                        </Popover>
                                      ) : (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingIssueDueDate(gi.issue.id);
                                            if (gi.issue.dueDate) {
                                              const dueDate = new Date(gi.issue.dueDate);
                                              setSelectedIssueDueDate(dueDate);
                                            } else {
                                              setSelectedIssueDueDate(undefined);
                                            }
                                          }}
                                          className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors cursor-pointer"
                                          data-testid={`button-edit-issue-due-date-${gi.issue.id}`}
                                        >
                                          <Calendar className="h-3 w-3" />
                                          {gi.issue.dueDate ? format(new Date(gi.issue.dueDate), 'MMM d, yyyy') : 'Set due date'}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-6 w-6 p-0"
                                      data-testid={`button-issue-menu-${gi.issue.id}`}
                                    >
                                      <MoreVertical className="h-3 w-3" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem 
                                      onClick={() => setLocation(`/issues/${gi.issue.id}`)}
                                      data-testid={`menu-view-issue-${gi.issue.id}`}
                                    >
                                      <Eye className="mr-2 h-4 w-4" />
                                      View Details
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center text-gray-500 dark:text-gray-400 py-8" data-testid="text-no-issues">
                          <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                          <p className="text-sm">No issues linked to this goal yet.</p>
                          <p className="text-xs mt-1">Use the quick add above to create your first issue!</p>
                        </div>
                        );
                      })()}
                    </div>
                  </CardContent>
                </Card>
                </div>
                      </TabsContent>
                      <TabsContent value="todos" className="mt-4">
                        <div className="grid grid-cols-1 gap-6">
                {/* Related Todos */}
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <Target className="h-5 w-5 text-cyan-400" />
                        Related Todos ({(goal.goalTodos?.filter(gt => showArchivedTodos || !gt.todo.archived) ?? []).length})
                      </CardTitle>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-3">
                      <div className="flex items-center gap-2">
                        <Switch
                          id="show-archived-todos"
                          checked={showArchivedTodos}
                          onCheckedChange={setShowArchivedTodos}
                          className="h-4 w-8"
                          data-testid="switch-show-archived-todos"
                        />
                        <Label htmlFor="show-archived-todos" className="text-xs text-muted-foreground cursor-pointer">
                          Show archived
                        </Label>
                      </div>
                      {goal.goalTodos?.some(gt => gt.todo.status === 'completed' && !gt.todo.archived) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => archiveCompletedTodosMutation.mutate()}
                          disabled={archiveCompletedTodosMutation.isPending}
                          className="h-7 text-xs"
                          data-testid="button-archive-completed-todos"
                        >
                          <Archive className="h-3 w-3 mr-1" />
                          Archive Completed
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {/* Quick Todo Creation */}
                      <QuickAddTodo 
                        goalId={goalId || ""} 
                        goalTeamId={goal.teamId || goal.teams?.[0]?.id || ""}
                        teamMembers={teamMembers} 
                        onTodoCreated={handleQuickTodoCreated} 
                      />

                      {/* Related Todos List */}
                      {goal.goalTodos && goal.goalTodos.filter(gt => showArchivedTodos || !gt.todo.archived).length > 0 ? (
                        <div className="space-y-2">
                          {goal.goalTodos.filter(gt => showArchivedTodos || !gt.todo.archived).map((gt) => (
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
                                onClick={() => setLocation(`/todos/${gt.todo.id}`)}
                              >
                                <div className="flex items-center gap-2">
                                  <h5 className={cn(
                                    "font-medium text-sm",
                                    gt.todo.status === 'completed' 
                                      ? "line-through text-gray-500 dark:text-gray-400" 
                                      : "text-gray-900 dark:text-gray-100"
                                  )}>
                                    {gt.todo.title}
                                  </h5>
                                  
                                  {/* Quick Start Timer Badge */}
                                  {gt.todo.status !== 'completed' && (
                                    activeTimer?.todoId === gt.todo.id ? (
                                      <Badge 
                                        variant="secondary"
                                        className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 hover:bg-red-200 dark:hover:bg-red-900/50 cursor-pointer flex items-center gap-1 px-2 py-0.5 text-xs font-mono"
                                        onClick={(e) => handleStopTimer(gt.todo.id, e)}
                                        data-testid={`badge-stop-timer-${gt.todo.id}`}
                                      >
                                        <Square className="h-3 w-3 fill-current" />
                                        {getElapsedTime(activeTimer.startTime)}
                                      </Badge>
                                    ) : (
                                      <Badge 
                                        variant="secondary"
                                        className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 hover:bg-green-200 dark:hover:bg-green-900/50 cursor-pointer flex items-center gap-1 px-2 py-0.5 text-xs"
                                        onClick={(e) => handleQuickStartTimer(gt.todo.id, e)}
                                        data-testid={`badge-quick-start-${gt.todo.id}`}
                                      >
                                        <Play className="h-3 w-3 fill-current" />
                                        Start
                                      </Badge>
                                    )
                                  )}
                                  
                                  {/* Archived Badge */}
                                  {gt.todo.archived && (
                                    <span className="px-2 py-0.5 rounded-full text-xs bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400 flex items-center gap-1">
                                      <Archive className="h-2.5 w-2.5" />
                                      Archived
                                    </span>
                                  )}
                                </div>
                                {gt.todo.description && (
                                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                                    {gt.todo.description}
                                  </p>
                                )}
                                <div 
                                  className="flex items-center gap-3 mt-2 flex-wrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {/* Due Date - Inline Editable */}
                                  {editingTodoDueDate === gt.todo.id ? (
                                    <Popover 
                                      open={isDueDatePopoverOpen} 
                                      onOpenChange={(open) => {
                                        // CRITICAL FIX: Prevent automatic closing - only Save/Cancel buttons should close the popover
                                        // Do nothing here - let only the Save/Cancel buttons control the popover state
                                        console.log("🔒 Popover onOpenChange triggered, but ignoring to prevent premature closure");
                                      }}
                                    >
                                      <PopoverTrigger asChild>
                                        <Button 
                                          variant="outline" 
                                          size="sm" 
                                          className="h-6 px-2 text-xs"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <Calendar className="h-3 w-3 mr-1" />
                                          {selectedTodoDueDate ? format(selectedTodoDueDate, 'MMM d') : 'Select due'}
                                        </Button>
                                      </PopoverTrigger>
                                      <PopoverContent 
                                        className="w-auto p-3" 
                                        align="start"
                                        side="top"
                                        sideOffset={10}
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <div className="space-y-3">
                                          <CalendarComponent
                                            mode="single"
                                            selected={selectedTodoDueDate}
                                            onSelect={(date) => {
                                              setSelectedTodoDueDate(date);
                                              // Prevent any potential event bubbling that might close the popover
                                              console.log("📅 Date selected:", date);
                                            }}
                                            initialFocus
                                            className="w-[280px]"
                                          />
                                          <div className="flex items-center gap-2">
                                            <Label className="text-xs">Time:</Label>
                                            <Input
                                              type="time"
                                              value={selectedTodoDueTime}
                                              onChange={(e) => setSelectedTodoDueTime(e.target.value)}
                                              onClick={(e) => e.stopPropagation()}
                    
                                              className="h-7 text-xs"
                                            />
                                          </div>
                                          <div className="flex gap-2 mt-3 pt-3 border-t">
                                            <div
                                              onMouseDown={() => {
                                                if (selectedTodoDueDate) {
                                                  updateTodoDueDateMutation.mutate({ 
                                                    todoId: gt.todo.id, 
                                                    dueDate: selectedTodoDueDate,
                                                    time: selectedTodoDueTime 
                                                  });
                                                }
                                                // Close the popover
                                                setIsDueDatePopoverOpen(false);
                                                setEditingTodoDueDate(null);
                                                setSelectedTodoDueDate(undefined);
                                                setSelectedTodoDueTime("12:00");
                                              }}
                                              className="h-8 px-4 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors cursor-pointer flex items-center justify-center font-medium"
                                              style={{ userSelect: 'none', pointerEvents: 'all' }}
                                            >
                                              💾 Save
                                            </div>
                                            <div
                                              onMouseDown={() => {
                                                setIsDueDatePopoverOpen(false);
                                                setEditingTodoDueDate(null);
                                                setSelectedTodoDueDate(undefined);
                                                setSelectedTodoDueTime("12:00");
                                              }}
                                              className="h-8 px-4 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300 transition-colors cursor-pointer flex items-center justify-center font-medium"
                                              style={{ userSelect: 'none', pointerEvents: 'all' }}
                                            >
                                              ❌ Cancel
                                            </div>
                                          </div>
                                        </div>
                                      </PopoverContent>
                                    </Popover>
                                  ) : (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingTodoDueDate(gt.todo.id);
                                        setIsDueDatePopoverOpen(true);
                                        if (gt.todo.dueDate) {
                                          const dueDate = new Date(gt.todo.dueDate);
                                          setSelectedTodoDueDate(dueDate);
                                          setSelectedTodoDueTime(
                                            `${String(dueDate.getHours()).padStart(2, '0')}:${String(dueDate.getMinutes()).padStart(2, '0')}`
                                          );
                                        }
                                      }}
                                      className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors cursor-pointer"
                                      data-testid={`button-edit-todo-due-date-${gt.todo.id}`}
                                    >
                                      <Calendar className="h-3 w-3" />
                                      {gt.todo.dueDate ? format(new Date(gt.todo.dueDate), 'MMM d h:mm a') : 'Set due'}
                                    </button>
                                  )}

                                  {/* Assignee - Inline Editable with Avatar */}
                                  {editingTodoAssignee === gt.todo.id ? (
                                    <Select
                                      value={gt.todo.assigneeId || "unassigned"}
                                      onValueChange={(value) => {
                                        const assigneeId = value === "unassigned" ? null : value;
                                        updateTodoAssigneeMutation.mutate({ todoId: gt.todo.id, assigneeId });
                                      }}
                                    >
                                      <SelectTrigger className="h-6 w-32 text-xs" onClick={(e) => e.stopPropagation()}>
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="unassigned">
                                          <div className="flex items-center gap-2">
                                            <Avatar className="h-4 w-4">
                                              <AvatarFallback className="text-[10px]">?</AvatarFallback>
                                            </Avatar>
                                            <span>Unassigned</span>
                                          </div>
                                        </SelectItem>
                                        {teamMembers?.map((member) => (
                                          <SelectItem key={member.id} value={member.id}>
                                            <div className="flex items-center gap-2">
                                              <Avatar className="h-4 w-4">
                                                <AvatarFallback className="text-[10px]">
                                                  {getUserInitials(member.name)}
                                                </AvatarFallback>
                                              </Avatar>
                                              <span>{member.name}</span>
                                            </div>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  ) : (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingTodoAssignee(gt.todo.id);
                                      }}
                                      className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors cursor-pointer"
                                      data-testid={`button-edit-todo-assignee-${gt.todo.id}`}
                                    >
                                      <Avatar className="h-5 w-5">
                                        <AvatarFallback className="text-[10px] bg-gray-200 dark:bg-gray-700">
                                          {gt.todo.assigneeId 
                                            ? getUserInitials(teamMembers?.find(m => m.id === gt.todo.assigneeId)?.name || 'Unknown')
                                            : '?'}
                                        </AvatarFallback>
                                      </Avatar>
                                      <span>{gt.todo.assigneeId ? teamMembers?.find(m => m.id === gt.todo.assigneeId)?.name || 'Unknown' : 'Unassigned'}</span>
                                    </button>
                                  )}

                                  {/* Priority - Inline Editable */}
                                  {editingTodoPriority === gt.todo.id ? (
                                    <Select
                                      value={gt.todo.priority || "3"}
                                      onValueChange={(value) => {
                                        updateTodoPriorityMutation.mutate({ todoId: gt.todo.id, priority: value });
                                      }}
                                    >
                                      <SelectTrigger className="h-6 w-24 text-xs" onClick={(e) => e.stopPropagation()}>
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="5">Level 5</SelectItem>
                                        <SelectItem value="4">Level 4</SelectItem>
                                        <SelectItem value="3">Level 3</SelectItem>
                                        <SelectItem value="2">Level 2</SelectItem>
                                        <SelectItem value="1">Level 1</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  ) : (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingTodoPriority(gt.todo.id);
                                      }}
                                      className="cursor-pointer"
                                      data-testid={`button-edit-todo-priority-${gt.todo.id}`}
                                    >
                                      <Badge className={cn("text-[10px] px-1.5 py-0 h-5", getPriorityBadgeColor(gt.todo.priority || "3"))}>
                                        Level {gt.todo.priority || "3"}
                                      </Badge>
                                    </button>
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
                                      onClick={() => setLocation(`/todos/${gt.todo.id}`)}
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
                      ) : (
                        <div className="text-center text-gray-500 dark:text-gray-400 py-8" data-testid="text-no-todos">
                          <Target className="h-8 w-8 mx-auto mb-2 opacity-50" />
                          <p className="text-sm">No todos linked to this goal yet.</p>
                          <p className="text-xs mt-1">Use the quick add above to create your first todo!</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
                        </div>
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>

                {/* Activity Feed - Full Width */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageCircle className="h-5 w-5 text-cyan-400" />
                      Activity & Comments
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <GoalActivityFeed goalId={goalId!} />
                  </CardContent>
                </Card>

                {/* Goal Scorecards */}
                {goal && (
                  <div className="my-6">
                    <GoalScorecardSection goalId={goalId!} teamId={goal.teamId || null} />
                  </div>
                )}

                {/* Goal Files */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Paperclip className="h-5 w-5 text-blue-400" />
                      Files & Attachments ({goalFiles?.length || 0})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {/* File Upload Section */}
                      <div className="border-b pb-4">
                        <h4 className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                          <Upload className="h-4 w-4" />
                          Upload Files
                        </h4>
                        <ObjectUploader
                          onComplete={handleFileUploadComplete}
                          onGetUploadParameters={getUploadParameters}
                          maxNumberOfFiles={5}
                          maxFileSize={50 * 1024 * 1024} // 50MB
                          buttonClassName="w-full"
                        >
                          <Upload className="h-4 w-4 mr-2" />
                          Upload Files
                        </ObjectUploader>
                        {uploadFileMutation.isPending && (
                          <div className="mt-2 text-sm text-blue-600 dark:text-blue-400">
                            Saving file information...
                          </div>
                        )}
                      </div>

                      {/* Files List */}
                      {goalFiles && goalFiles.length > 0 ? (
                        <div className="space-y-2">
                          {goalFiles.map((file) => (
                            <div 
                              key={file.id} 
                              className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors group cursor-pointer"
                              data-testid={`goal-file-${file.id}`}
                              onClick={() => setPreviewFile(file)}
                            >
                              <div className="flex items-center gap-3 flex-1">
                                <FileText className="h-4 w-4 shrink-0 text-blue-500" />
                                
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <h5 className="font-medium text-sm text-gray-900 dark:text-gray-100">
                                      {file.fileName}
                                    </h5>
                                    <span className="text-xs text-gray-500 dark:text-gray-400">
                                      ({Math.round(file.fileSize / 1024)} KB)
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
                                    <span className="flex items-center gap-1">
                                      <UserIcon className="h-3 w-3" />
                                      {file.uploadedBy?.name || 'Unknown'}
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <Calendar className="h-3 w-3" />
                                      {format(new Date(file.createdAt || Date.now()), 'MMM d, yyyy h:mm a')}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const objectPath = file.objectPath || "";
                                    const fileUrl = objectPath.startsWith("/objects") ? objectPath : `/objects${objectPath}`;
                                    const link = document.createElement("a");
                                    link.href = fileUrl;
                                    link.download = file.fileName;
                                    document.body.appendChild(link);
                                    link.click();
                                    document.body.removeChild(link);
                                  }}
                                  data-testid={`button-download-file-${file.id}`}
                                >
                                  <Download className="h-3 w-3" />
                                </Button>
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-6 w-6 p-0 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
                                      data-testid={`button-delete-file-${file.id}`}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Delete File</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        Are you sure you want to delete "{file.fileName}"? This action cannot be undone.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => deleteFileMutation.mutate(file.id)}
                                        className="bg-red-600 hover:bg-red-700"
                                        data-testid={`button-confirm-delete-file-${file.id}`}
                                      >
                                        Delete
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center text-gray-500 dark:text-gray-400 py-8" data-testid="text-no-files">
                          <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                          <p className="text-sm">No files attached to this goal yet.</p>
                          <p className="text-xs mt-1">Upload files to share documents, images, or other resources!</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

              </div>
            </div>

            {/* Sidebar */}
            <div className="space-y-6">

                
                {/* Owner Edit Dialog - Always mounted, controlled by open prop */}
                <Dialog open={isEditingOwner} onOpenChange={setIsEditingOwner}>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Edit Goal Owner</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <Select 
                        value={goal?.assigneeId || "unassigned"} 
                        onValueChange={(assigneeId) => {
                          const finalAssigneeId = assigneeId === "unassigned" ? null : assigneeId;
                          updateOwnerMutation.mutate(finalAssigneeId);
                        }}
                      >
                        <SelectTrigger data-testid="select-goal-owner">
                          <SelectValue placeholder="Select owner" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">Unassigned</SelectItem>
                          {teamMembers?.map((member) => (
                            <SelectItem key={member.id} value={member.id} data-testid={`owner-option-${member.id}`}>
                              {member.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex gap-2 justify-end">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setIsEditingOwner(false)}
                          data-testid="button-cancel-owner-edit"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>

            </div>
          </div>
        </main>
      </div>
      
      {/* File Preview Dialog */}
      <FilePreviewDialog
        open={!!previewFile}
        onOpenChange={(open) => !open && setPreviewFile(null)}
        file={previewFile}
      />
    </div>
  );
}