import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, memo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ChevronDown, ChevronUp, Pencil } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { ArrowLeft, Calendar, User, Target, CheckCircle, Circle, Edit, Trash2, Save, X, Upload, File, Download, X as XIcon, Loader2, Library, Timer, MoreHorizontal, RefreshCw, Archive, Share2, AlertCircle, Clock } from "lucide-react";
import { format, addDays, addWeeks, nextMonday, setHours, setMinutes, differenceInDays, differenceInHours } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/queryClient";
import type { Todo, Team, User as UserType, TodoTemplateAssignmentWithTemplate } from "@shared/schema";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import TodoActivityFeed from "@/components/todo-activity-feed";
import { TimeTrackingModal } from "@/components/time-tracking-modal";
import { useToast } from "@/hooks/use-toast";
import UniversalNewItemDialog from "@/components/forms/universal-new-item-dialog";
import { TemplateLibraryDialog, AppliedTemplatesPanel } from "@/components/todo-templates";
import { FollowButton } from "@/components/follow-button";
import { FilePreviewDialog } from "@/components/file-preview-dialog";
import { useDeepLinkOrgSwitch } from "@/hooks/use-deep-link-org-switch";

// Isolated Todo Title Component - Shows edit button when clicked, then edit mode when edit button is clicked
const IsolatedTodoTitle = memo(({ 
  todoId, 
  initialTitle, 
  isCompleted,
  onTitleUpdate 
}: { 
  todoId: string; 
  initialTitle: string; 
  isCompleted: boolean;
  onTitleUpdate: (newTitle: string) => void; 
}) => {
  const [showEditButton, setShowEditButton] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(initialTitle);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Update local state when prop changes
  useEffect(() => {
    setEditedTitle(initialTitle);
  }, [initialTitle]);

  const handleTitleClick = useCallback(() => {
    setShowEditButton(true);
  }, []);

  const handleStartEdit = useCallback(() => {
    setEditedTitle(initialTitle);
    setIsEditing(true);
    setShowEditButton(false);
  }, [initialTitle]);

  const handleCancel = useCallback(() => {
    setIsEditing(false);
    setShowEditButton(false);
    setEditedTitle(initialTitle);
  }, [initialTitle]);

  const handleSave = useCallback(async () => {
    if (isSubmitting) return;
    
    const trimmed = editedTitle.trim();
    if (!trimmed || trimmed === initialTitle) {
      setIsEditing(false);
      setShowEditButton(false);
      return;
    }

    setIsSubmitting(true);
    
    try {
      await apiRequest('PATCH', `/api/todos/${todoId}`, { title: trimmed });
      
      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: [`/api/todos`, todoId] });
      queryClient.invalidateQueries({ queryKey: ['/api/todos'] });
      
      // Update parent component
      onTitleUpdate(trimmed);
      
      setIsEditing(false);
      setShowEditButton(false);
      toast({ title: "Todo title updated successfully" });
      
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
  }, [editedTitle, initialTitle, todoId, isSubmitting, onTitleUpdate, queryClient, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isSubmitting) {
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  }, [handleSave, handleCancel, isSubmitting]);

  if (isEditing) {
    return (
      <div className="flex items-center gap-2">
        <Input
          value={editedTitle}
          onChange={(e) => setEditedTitle(e.target.value)}
          className="text-3xl font-semibold border-0 p-0 focus-visible:ring-0 bg-transparent"
          placeholder="Enter todo title"
          data-testid="input-edit-todo-title"
          onKeyDown={handleKeyDown}
          autoFocus
          disabled={isSubmitting}
        />
        <Button
          size="sm"
          onClick={handleSave}
          disabled={isSubmitting || !editedTitle.trim()}
          data-testid="button-save-todo-title"
          className="h-8 px-2"
        >
          ✓
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleCancel}
          disabled={isSubmitting}
          className="h-8 px-2"
          data-testid="button-cancel-edit-todo-title"
        >
          ✕
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <h1 
        className={`text-3xl font-semibold cursor-pointer hover:bg-muted/30 rounded px-2 py-1 transition-colors ${
          isCompleted ? 'line-through text-muted-foreground' : ''
        }`}
        onClick={handleTitleClick}
        data-testid="text-todo-title-clickable"
      >
        {initialTitle}
      </h1>
      {showEditButton && (
        <Button
          variant="ghost"
          size="sm"
          onClick={handleStartEdit}
          className="h-8 w-8 p-0"
          data-testid="button-edit-todo-title"
        >
          <Edit className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
});

// Todo File Attachments Component
const TodoFileAttachments = memo(({ todoId, userId }: { todoId: string; userId: string }) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewFile, setPreviewFile] = useState<any>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  // Fetch files for this todo
  const { data: files = [], isLoading } = useQuery<any[]>({
    queryKey: ['/api/todos', todoId, 'files'],
    queryFn: () => fetch(`/api/todos/${todoId}/files`).then(res => res.json()),
  });

  // File upload handler
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file size (25MB limit)
    const maxSize = 25 * 1024 * 1024; // 25MB in bytes
    if (file.size > maxSize) {
      toast({
        title: "File too large",
        description: "Maximum file size is 25MB",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);

    try {
      // Step 1: Get upload URL
      const uploadUrlResponse = await apiRequest('POST', `/api/todos/${todoId}/files/upload-url`, {});
      const uploadData = await uploadUrlResponse.json();
      const { uploadURL } = uploadData;

      // Step 2: Upload file to object storage
      const uploadResponse = await fetch(uploadURL, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
        },
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload file to storage');
      }

      const fileUrl = uploadURL.split('?')[0]; // Remove query params to get actual URL
      
      // Step 3: Save file metadata
      await apiRequest('POST', `/api/todos/${todoId}/files`, {
        fileUrl,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
      });

      // Invalidate cache and show success
      queryClient.invalidateQueries({ queryKey: ['/api/todos', todoId, 'files'] });
      toast({
        title: "File uploaded successfully",
        description: `${file.name} has been attached to this todo`,
      });

      // Reset file input
      event.target.value = '';
    } catch (error: any) {
      console.error('File upload error:', error);
      toast({
        title: "Failed to upload file",
        description: error.message || "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  // Delete file mutation
  const deleteFileMutation = useMutation({
    mutationFn: async (fileId: string) => {
      await apiRequest('DELETE', `/api/todos/${todoId}/files/${fileId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/todos', todoId, 'files'] });
      toast({
        title: "File deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to delete file",
        description: error.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Get file icon based on mime type
  const getFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return '🖼️';
    if (mimeType.startsWith('video/')) return '🎥';
    if (mimeType.startsWith('audio/')) return '🎵';
    if (mimeType.includes('pdf')) return '📄';
    if (mimeType.includes('word') || mimeType.includes('document')) return '📝';
    if (mimeType.includes('sheet') || mimeType.includes('excel')) return '📊';
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return '📽️';
    if (mimeType.includes('zip') || mimeType.includes('archive')) return '🗜️';
    return '📎';
  };

  return (
    <div className="space-y-4 mt-8">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Attachments</h3>
        <div className="relative">
          <input
            type="file"
            id="file-upload"
            className="sr-only"
            onChange={handleFileUpload}
            disabled={isUploading}
            data-testid="input-file-upload"
            accept="*/*"
          />
          <label 
            htmlFor="file-upload" 
            className={`inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-9 px-3 cursor-pointer ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}
            data-testid="button-upload-file"
          >
            {isUploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="mr-2 h-4 w-4" />
                Upload File
              </>
            )}
          </label>
        </div>
      </div>

      {/* File List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : files.length > 0 ? (
        <div className="space-y-2">
          {files.map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/30 transition-colors cursor-pointer"
              data-testid={`file-item-${file.id}`}
              onClick={() => {
                const objectPath = file.objectPath || "";
                setPreviewFile({
                  fileName: file.originalFileName || file.fileName,
                  originalFileName: file.originalFileName,
                  objectPath: objectPath.startsWith("/objects") ? objectPath.slice("/objects".length) : objectPath,
                  mimeType: file.mimeType,
                  fileSize: file.fileSize,
                });
              }}
            >
              <div className="flex items-center gap-3 flex-1">
                <span className="text-2xl">{getFileIcon(file.mimeType)}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate" data-testid={`file-name-${file.id}`}>
                    {file.originalFileName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatFileSize(file.fileSize)} • Uploaded by {file.uploader?.name || 'Unknown'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    const objectPath = file.objectPath || "";
                    const fileUrl = objectPath.startsWith("/objects") ? objectPath : `/objects${objectPath}`;
                    const link = document.createElement("a");
                    link.href = fileUrl;
                    link.download = file.originalFileName || file.fileName;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                  }}
                  data-testid={`button-download-${file.id}`}
                >
                  <Download className="h-4 w-4" />
                </Button>
                {file.uploadedBy === userId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFileMutation.mutate(file.id);
                    }}
                    disabled={deleteFileMutation.isPending}
                    data-testid={`button-delete-${file.id}`}
                  >
                    <XIcon className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="border-2 border-dashed rounded-lg p-8 text-center">
          <File className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">No files attached yet</p>
          <p className="text-sm text-muted-foreground mt-1">Upload files to share with your team</p>
        </div>
      )}
      
      {/* File Preview Dialog */}
      <FilePreviewDialog
        open={!!previewFile}
        onOpenChange={(open) => !open && setPreviewFile(null)}
        file={previewFile}
      />
    </div>
  );
});

export default function TodoDetailsPage() {
  const params = useParams();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  // Manual extraction since useParams() might not be working consistently
  const [pathname, queryString] = location.split('?');
  const todoId = params.id || pathname.split('/').pop() || '';
  const searchParams = new URLSearchParams(queryString || '');
  const isEmbedded = searchParams.get('embedded') === 'true';
  
  // New Item Dialog state
  const [showNewItemDialog, setShowNewItemDialog] = useState(false);
  
  // Template Library Dialog state
  const [showTemplateLibrary, setShowTemplateLibrary] = useState(false);
  
  // Description editing state
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editedDescription, setEditedDescription] = useState("");
  
  // Date editing state
  const [isEditingDates, setIsEditingDates] = useState(false);
  const [selectedStartDate, setSelectedStartDate] = useState<Date | undefined>();
  const [selectedDueDate, setSelectedDueDate] = useState<Date | undefined>();
  const [startTime, setStartTime] = useState({ hours: "17", minutes: "00", period: "PM" });
  const [dueTime, setDueTime] = useState({ hours: "17", minutes: "00", period: "PM" });
  const [startDatePopoverOpen, setStartDatePopoverOpen] = useState(false);
  const [dueDatePopoverOpen, setDueDatePopoverOpen] = useState(false);

  // Timer state for live updates
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // Time tracking section state
  const [isTimeTrackingExpanded, setIsTimeTrackingExpanded] = useState(false);
  
  // Time entry editing state
  const [editingTimeEntry, setEditingTimeEntry] = useState<any | null>(null);
  const [editTimeEntryDialogOpen, setEditTimeEntryDialogOpen] = useState(false);
  const [deleteTimeEntryDialogOpen, setDeleteTimeEntryDialogOpen] = useState(false);
  const [editedStartTime, setEditedStartTime] = useState("");
  const [editedEndTime, setEditedEndTime] = useState("");
  const [editedTimeEntryDesc, setEditedTimeEntryDesc] = useState("");

  // Combobox open states
  const [goalComboboxOpen, setGoalComboboxOpen] = useState(false);
  const [issueComboboxOpen, setIssueComboboxOpen] = useState(false);

  // Quick reschedule state
  const [rescheduleLoading, setRescheduleLoading] = useState<string | null>(null);

  // Helper function for quick reschedule dates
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

  // Update timer every second for live display
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);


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
    queryFn: async () => {
      const res = await fetch(`/api/todos/${todoId}`, { credentials: "include" });
      if (!res.ok) {
        throw new Error(`Failed to fetch todo: ${res.status}`);
      }
      return res.json();
    },
    enabled: !!todoId,
    retry: 1,
  });

  // If the todo lives in a different org the user belongs to (e.g. they opened
  // a deep link from a notification or email), auto-switch the active org and
  // let the page refetch against the correct company.
  useDeepLinkOrgSwitch({
    entityType: "todo",
    entityId: todoId,
    hasError: !!error,
  });

  // Fetch applied templates for this todo
  const { data: appliedTemplates = [] } = useQuery<TodoTemplateAssignmentWithTemplate[]>({
    queryKey: ["/api/todos", todoId, "templates"],
    enabled: !!todoId,
  });

  // Fetch all users in the company for assignee selection
  const { data: allUsers = [] } = useQuery<UserType[]>({
    queryKey: ["/api/companies", user?.companyId, "users"],
    enabled: !!user?.companyId,
  });

  // Fetch all goals for the team (for goal selector)
  const { data: teamGoals = [], isLoading: goalsLoading } = useQuery<any[]>({
    queryKey: [`/api/teams/${todo?.teamId}/goals`],
    enabled: !!todo?.teamId,
  });

  // Fetch all issues for the team (for issue selector)
  const { data: teamIssues = [], isLoading: issuesLoading } = useQuery<any[]>({
    queryKey: [`/api/teams/${todo?.teamId}/issues`],
    enabled: !!todo?.teamId,
  });

  // Get active timers for this todo (all users)
  const { data: activeTimers = [] } = useQuery<any[]>({
    queryKey: [`/api/todos/${todoId}/active-timers`],
    refetchInterval: 5000, // Refetch every 5 seconds to stay in sync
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

  // Fetch related goal if todo has a goalId
  const { data: relatedGoal } = useQuery({
    queryKey: [`/api/goals/${todo?.goalId}/details`],
    enabled: !!todo?.goalId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch related issue if todo has an issueId
  const { data: relatedIssue } = useQuery({
    queryKey: [`/api/issues/${todo?.issueId}`],
    enabled: !!todo?.issueId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Update todo mutation (including status changes)  
  const updateTodoMutation = useMutation({
    mutationFn: async (data: { status?: string, [key: string]: any }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, data);
      return await res.json();
    },
    onSuccess: () => {
      // Invalidate the specific todo
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId] });
      
      // Invalidate all todo lists that might display this todo
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", todo?.teamId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users/calendar-data"] });
      
      toast({
        title: "Success",
        description: "Todo updated successfully",
      });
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
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", todo?.teamId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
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
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", todo?.teamId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users/calendar-data"] });
      setLocation("/todos");
    },
  });

  // Update time entry mutation
  const updateTimeEntryMutation = useMutation({
    mutationFn: async ({ id, startTime, endTime, description }: { id: string; startTime: Date; endTime?: Date; description?: string }) => {
      const duration = endTime ? Math.floor((endTime.getTime() - startTime.getTime()) / 1000) : undefined;
      const res = await apiRequest("PATCH", `/api/time-entries/${id}`, { 
        startTime: startTime.toISOString(), 
        endTime: endTime?.toISOString(),
        duration,
        description 
      });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/time-entries`] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/total-time`] });
      setEditTimeEntryDialogOpen(false);
      setEditingTimeEntry(null);
      toast({
        title: "Success",
        description: "Time entry updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update time entry",
        variant: "destructive",
      });
    },
  });

  // Delete time entry mutation
  const deleteTimeEntryMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/time-entries/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/time-entries`] });
      queryClient.invalidateQueries({ queryKey: [`/api/todos/${todoId}/total-time`] });
      setDeleteTimeEntryDialogOpen(false);
      setEditTimeEntryDialogOpen(false);
      setEditingTimeEntry(null);
      toast({
        title: "Success",
        description: "Time entry deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete time entry",
        variant: "destructive",
      });
    },
  });

  // Handle opening edit time entry dialog
  const handleEditTimeEntry = (entry: any) => {
    setEditingTimeEntry(entry);
    // Format times for input fields (datetime-local format: YYYY-MM-DDTHH:mm)
    const startDate = new Date(entry.startTime);
    const endDate = entry.endTime ? new Date(entry.endTime) : null;
    
    setEditedStartTime(format(startDate, "yyyy-MM-dd'T'HH:mm"));
    setEditedEndTime(endDate ? format(endDate, "yyyy-MM-dd'T'HH:mm") : "");
    setEditedTimeEntryDesc(entry.description || "");
    setEditTimeEntryDialogOpen(true);
  };

  // Handle saving time entry edits
  const handleSaveTimeEntry = () => {
    if (!editingTimeEntry) return;
    
    const startTime = new Date(editedStartTime);
    const endTime = editedEndTime ? new Date(editedEndTime) : undefined;
    
    if (endTime && endTime <= startTime) {
      toast({
        title: "Invalid time range",
        description: "End time must be after start time",
        variant: "destructive",
      });
      return;
    }
    
    updateTimeEntryMutation.mutate({
      id: editingTimeEntry.id,
      startTime,
      endTime,
      description: editedTimeEntryDesc || undefined,
    });
  };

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
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", todo?.teamId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users/calendar-data"] });
    },
  });

  // Update goal mutation
  const updateGoalMutation = useMutation({
    mutationFn: async (goalId: string | null) => {
      if (!todoId) throw new Error("No todo ID available");
      const oldGoalId = todo?.goalId;
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { goalId });
      return { updatedTodo: await res.json(), oldGoalId, newGoalId: goalId };
    },
    onSuccess: ({ updatedTodo, oldGoalId, newGoalId }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${todo?.teamId}/todos`] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      // Invalidate old and new goal detail queries
      if (oldGoalId) {
        queryClient.invalidateQueries({ queryKey: [`/api/goals/${oldGoalId}/details`] });
      }
      if (newGoalId) {
        queryClient.invalidateQueries({ queryKey: [`/api/goals/${newGoalId}/details`] });
      }
      toast({
        title: "Goal updated",
        description: "Todo goal relationship updated successfully",
      });
    },
  });

  // Update issue mutation
  const updateIssueMutation = useMutation({
    mutationFn: async (issueId: string | null) => {
      if (!todoId) throw new Error("No todo ID available");
      const oldIssueId = todo?.issueId;
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, { issueId });
      return { updatedTodo: await res.json(), oldIssueId, newIssueId: issueId };
    },
    onSuccess: ({ updatedTodo, oldIssueId, newIssueId }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/todos", todoId] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      queryClient.invalidateQueries({ queryKey: [`/api/teams/${todo?.teamId}/todos`] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/team-todos"] });
      // Invalidate old and new issue queries
      if (oldIssueId) {
        queryClient.invalidateQueries({ queryKey: [`/api/issues/${oldIssueId}`] });
      }
      if (newIssueId) {
        queryClient.invalidateQueries({ queryKey: [`/api/issues/${newIssueId}`] });
      }
      toast({
        title: "Issue updated",
        description: "Todo issue relationship updated successfully",
      });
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

  // Format running timer duration (pause-aware)
  const formatRunningTimer = (timer: any): string => {
    const start = new Date(timer.startTime);
    let elapsed = Math.floor((currentTime.getTime() - start.getTime()) / 1000);
    if (timer.pausedDuration) {
      elapsed -= timer.pausedDuration;
    }
    if (timer.isPaused && timer.pausedAt) {
      const pausedTime = Math.floor((currentTime.getTime() - new Date(timer.pausedAt).getTime()) / 1000);
      elapsed -= pausedTime;
    }
    elapsed = Math.max(0, elapsed);
    const hours = Math.floor(elapsed / 3600);
    const minutes = Math.floor((elapsed % 3600) / 60);
    const seconds = elapsed % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    if (minutes > 0) {
      return `${minutes}m`;
    }
    return `${secs}s`;
  };

  // Check if there are any active timers for this todo
  const hasActiveTimers = activeTimers && activeTimers.length > 0;

  const getCreatorName = (createdBy: string) => {
    const creator = allUsers.find(user => user.id === createdBy);
    return creator ? creator.name : "Unknown User";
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
    // Initialize start date and time
    if (todo?.startDate) {
      const startDate = new Date(todo.startDate);
      setSelectedStartDate(startDate);
      const startHours24 = startDate.getHours();
      const startPeriod = startHours24 >= 12 ? "PM" : "AM";
      let startHours12 = startHours24 % 12;
      if (startHours12 === 0) startHours12 = 12;
      setStartTime({
        hours: startHours12.toString(),
        minutes: startDate.getMinutes().toString().padStart(2, '0'),
        period: startPeriod
      });
    } else {
      setSelectedStartDate(undefined);
      setStartTime({ hours: "17", minutes: "00", period: "PM" });
    }

    // Initialize due date and time
    if (todo?.dueDate) {
      const dueDate = new Date(todo.dueDate);
      setSelectedDueDate(dueDate);
      const dueHours24 = dueDate.getHours();
      const duePeriod = dueHours24 >= 12 ? "PM" : "AM";
      let dueHours12 = dueHours24 % 12;
      if (dueHours12 === 0) dueHours12 = 12;
      setDueTime({
        hours: dueHours12.toString(),
        minutes: dueDate.getMinutes().toString().padStart(2, '0'),
        period: duePeriod
      });
    } else {
      setSelectedDueDate(undefined);
      setDueTime({ hours: "17", minutes: "00", period: "PM" });
    }

    setIsEditingDates(true);
  };

  const handleSaveDates = () => {
    const dateUpdates: any = {};
    
    // Combine start date with time
    if (selectedStartDate) {
      const combinedStartDate = new Date(selectedStartDate);
      let startHours = parseInt(startTime?.hours || "12");
      if ((startTime?.period || "PM") === "PM" && startHours !== 12) {
        startHours += 12;
      } else if ((startTime?.period || "PM") === "AM" && startHours === 12) {
        startHours = 0;
      }
      combinedStartDate.setHours(startHours, parseInt(startTime?.minutes || "00"), 0, 0);
      dateUpdates.startDate = combinedStartDate.toISOString();
    } else {
      dateUpdates.startDate = null;
    }

    // Combine due date with time
    if (selectedDueDate) {
      const combinedDueDate = new Date(selectedDueDate);
      let dueHours = parseInt(dueTime?.hours || "12");
      if ((dueTime?.period || "PM") === "PM" && dueHours !== 12) {
        dueHours += 12;
      } else if ((dueTime?.period || "PM") === "AM" && dueHours === 12) {
        dueHours = 0;
      }
      combinedDueDate.setHours(dueHours, parseInt(dueTime?.minutes || "00"), 0, 0);
      dateUpdates.dueDate = combinedDueDate.toISOString();
    } else {
      dateUpdates.dueDate = null;
    }
    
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

  // Embedded mode - simplified layout without sidebar/header for meeting view
  if (isEmbedded) {
    return (
      <div className="h-full bg-background overflow-y-auto">
        <main className="p-4">
          <div className="space-y-4" data-testid="todo-details-embedded">
            {/* Todo Header Card */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
              <div className="flex items-start gap-3 mb-3">
                <Checkbox
                  checked={todo.status === 'completed'}
                  onCheckedChange={(checked) => {
                    updateTodoMutation.mutate({
                      status: checked ? 'completed' : 'in_progress'
                    });
                  }}
                  className="mt-1"
                />
                <h2 className={`text-lg font-bold ${todo.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                  {todo.title}
                </h2>
              </div>
              
              {/* Quick Stats Row */}
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Badge variant={priorityDisplay.variant}>{priorityDisplay.text}</Badge>
                <Badge variant="outline" className="capitalize">{todo.status?.replace('_', ' ')}</Badge>
                {todo.dueDate && (
                  <div className={cn(
                    "flex items-center gap-1",
                    todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed" 
                      ? "text-red-600 font-medium" 
                      : "text-muted-foreground"
                  )}>
                    {todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed" && (
                      <AlertCircle className="h-3 w-3" />
                    )}
                    <Clock className="h-3 w-3" />
                    <span className="text-xs">{format(new Date(todo.dueDate), 'MMM d, yyyy')}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Overdue Banner */}
            {todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed" && (
              <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg p-4 flex items-center gap-3">
                <div className="bg-red-100 dark:bg-red-900/50 rounded-full p-2">
                  <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <div className="font-semibold text-red-700 dark:text-red-400 text-sm">OVERDUE</div>
                  <div className="text-red-600 dark:text-red-400 text-xs">
                    {(() => {
                      const days = differenceInDays(new Date(), new Date(todo.dueDate!));
                      if (days === 0) {
                        const hours = differenceInHours(new Date(), new Date(todo.dueDate!));
                        return `${hours} hour${hours !== 1 ? 's' : ''} past due`;
                      }
                      return `${days} day${days !== 1 ? 's' : ''} past due`;
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* Description */}
            {todo.description && (
              <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                <h4 className="text-sm font-semibold mb-2">Description</h4>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {todo.description}
                </p>
              </div>
            )}

            {/* Checklist Items */}
            {todo.checklistItems && todo.checklistItems.length > 0 && (
              <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                <h4 className="text-sm font-semibold mb-2">
                  Checklist ({todo.checklistItems.filter((i: any) => i.completed).length}/{todo.checklistItems.length})
                </h4>
                <div className="space-y-2">
                  {todo.checklistItems.map((item: any, index: number) => (
                    <div key={index} className="flex items-center gap-2">
                      <Checkbox checked={item.completed} disabled className="pointer-events-none" />
                      <span className={`text-sm ${item.completed ? 'line-through text-muted-foreground' : ''}`}>
                        {item.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Linked Goal/Issue */}
            {(todo.goalId || todo.issueId) && (
              <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                <h4 className="text-sm font-semibold mb-2">Linked Items</h4>
                <div className="space-y-2">
                  {todo.goalId && (
                    <div className="flex items-center gap-2 text-sm">
                      <Target className="h-4 w-4 text-orange-500" />
                      <span>Linked to Goal</span>
                    </div>
                  )}
                  {todo.issueId && (
                    <div className="flex items-center gap-2 text-sm">
                      <AlertCircle className="h-4 w-4 text-red-500" />
                      <span>Linked to Issue</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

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
            teams={teams}
            selectedTeamId={todo.teamId}
            onTeamChange={() => {}}
          />
          <main className="flex-1 p-6">
            <div className="max-w-7xl mx-auto">
              {/* Header */}
              <div className="flex items-center justify-between gap-4 mb-6">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setLocation("/todos")}
                  data-testid="button-back-to-todos"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Todos
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(window.location.href);
                      toast({ title: "Link copied", description: "Share this link with your team" });
                    }}
                    data-testid="button-share-todo"
                  >
                    <Share2 className="h-4 w-4 mr-2" />
                    Share
                  </Button>
                  <FollowButton
                    entityType="todo"
                    entityId={todoId}
                    entityTitle={todo.title}
                  />
                </div>
              </div>

              {/* Two-column layout */}
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                {/* Main Content */}
                <div className="lg:col-span-3 space-y-6">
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
                      <IsolatedTodoTitle
                        todoId={todoId}
                        initialTitle={todo.title}
                        isCompleted={todo.status === "completed"}
                        onTitleUpdate={(newTitle) => {
                          // Update the local todo data to reflect the change immediately
                          queryClient.setQueryData([`/api/todos`, todoId], (oldData: any) => {
                            if (oldData) {
                              return { ...oldData, title: newTitle };
                            }
                            return oldData;
                          });
                        }}
                      />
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
                          <div className={cn(
                            "text-sm font-medium mb-1",
                            todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed"
                              ? "text-red-600 dark:text-red-400"
                              : "text-muted-foreground"
                          )}>Due Date</div>
                          {isEditingDates ? (
                            <div className="flex items-center gap-1">
                              <Popover open={dueDatePopoverOpen} onOpenChange={setDueDatePopoverOpen}>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className={cn(
                                      "h-8 px-2 text-sm font-normal",
                                      !selectedDueDate && "text-muted-foreground"
                                    )}
                                  >
                                    {selectedDueDate ? `${format(selectedDueDate, "MMM dd")} at ${dueTime?.hours || "12"}:${dueTime?.minutes || "00"} ${dueTime?.period || "PM"}` : "Due"}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-72 p-0" align="start">
                                  <div className="p-3">
                                    <CalendarComponent
                                      mode="single"
                                      selected={selectedDueDate}
                                      onSelect={(date) => {
                                        setSelectedDueDate(date);
                                        // Auto-close popover on mobile after date selection
                                        if (date) setDueDatePopoverOpen(false);
                                      }}
                                      initialFocus
                                      className="max-w-64"
                                    />
                                    <div className="border-t pt-3 mt-3">
                                      <div className="flex items-center space-x-2">
                                        <span className="text-sm font-medium">Time:</span>
                                        <Select value={dueTime?.hours || "12"} onValueChange={(value) => setDueTime(prev => ({ ...prev, hours: value }))}>
                                          <SelectTrigger className="w-16">
                                            <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {Array.from({ length: 12 }, (_, i) => (
                                              <SelectItem key={i + 1} value={(i + 1).toString()}>
                                                {i + 1}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                        <span>:</span>
                                        <Select value={dueTime?.minutes || "00"} onValueChange={(value) => setDueTime(prev => ({ ...prev, minutes: value }))}>
                                          <SelectTrigger className="w-16">
                                            <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {Array.from({ length: 60 }, (_, i) => (
                                              <SelectItem key={i} value={i.toString().padStart(2, '0')}>
                                                {i.toString().padStart(2, '0')}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                        <Select value={dueTime?.period || "PM"} onValueChange={(value) => setDueTime(prev => ({ ...prev, period: value as "AM" | "PM" }))}>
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
                              {todo.dueDate ? (
                                <span className={cn(
                                  todo.dueDate && new Date(todo.dueDate) < new Date() && todo.status !== "completed" && "text-red-600 dark:text-red-400 font-medium"
                                )}>
                                  {format(new Date(todo.dueDate), "MMM dd 'at' h:mm a")}
                                  {new Date(todo.dueDate) < new Date() && todo.status !== "completed" && (
                                    <span className="ml-1 text-xs">
                                      ({differenceInDays(new Date(), new Date(todo.dueDate)) === 0
                                        ? `${differenceInHours(new Date(), new Date(todo.dueDate))}h overdue`
                                        : `${differenceInDays(new Date(), new Date(todo.dueDate))}d overdue`})
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">Set due date</span>
                              )}
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Quick Reschedule Shortcuts */}
                      <div className="flex items-center gap-2 py-2 px-1 bg-muted/30 rounded-lg">
                        <span className="text-xs text-muted-foreground font-medium mr-1">Quick:</span>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-9 w-9 p-0 text-lg font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900",
                            rescheduleLoading === 'today' && "bg-blue-100 dark:bg-blue-800 animate-pulse"
                          )}
                          onClick={async () => {
                            const newDate = getQuickRescheduleDate('today');
                            setRescheduleLoading('today');
                            try {
                              await apiRequest('PATCH', `/api/todos/${todoId}`, { dueDate: newDate.toISOString() });
                              queryClient.invalidateQueries({ queryKey: ['/api/todos', todoId] });
                              queryClient.invalidateQueries({ queryKey: ['/api/todos'] });
                              toast({ title: "Due date updated to today at 5 PM" });
                            } catch (e) {
                              toast({ title: "Failed to update date", variant: "destructive" });
                            }
                            setRescheduleLoading(null);
                          }}
                          disabled={rescheduleLoading === 'today'}
                          data-testid="button-reschedule-today"
                          title="Today 5PM"
                        >
                          {rescheduleLoading === 'today' ? '⏳' : 'N'}
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-9 w-9 p-0 text-lg font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900",
                            rescheduleLoading === 'tomorrow' && "bg-orange-100 dark:bg-orange-800 animate-pulse"
                          )}
                          onClick={async () => {
                            const newDate = getQuickRescheduleDate('tomorrow');
                            setRescheduleLoading('tomorrow');
                            try {
                              await apiRequest('PATCH', `/api/todos/${todoId}`, { dueDate: newDate.toISOString() });
                              queryClient.invalidateQueries({ queryKey: ['/api/todos', todoId] });
                              queryClient.invalidateQueries({ queryKey: ['/api/todos'] });
                              toast({ title: "Due date updated to tomorrow at 5 PM" });
                            } catch (e) {
                              toast({ title: "Failed to update date", variant: "destructive" });
                            }
                            setRescheduleLoading(null);
                          }}
                          disabled={rescheduleLoading === 'tomorrow'}
                          data-testid="button-reschedule-tomorrow"
                          title="Tomorrow 5PM"
                        >
                          {rescheduleLoading === 'tomorrow' ? '⏳' : 'T'}
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-9 w-9 p-0 text-lg font-semibold text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900",
                            rescheduleLoading === 'nextMonday' && "bg-green-100 dark:bg-green-800 animate-pulse"
                          )}
                          onClick={async () => {
                            const newDate = getQuickRescheduleDate('nextMonday');
                            setRescheduleLoading('nextMonday');
                            try {
                              await apiRequest('PATCH', `/api/todos/${todoId}`, { dueDate: newDate.toISOString() });
                              queryClient.invalidateQueries({ queryKey: ['/api/todos', todoId] });
                              queryClient.invalidateQueries({ queryKey: ['/api/todos'] });
                              toast({ title: "Due date updated to next Monday at 5 PM" });
                            } catch (e) {
                              toast({ title: "Failed to update date", variant: "destructive" });
                            }
                            setRescheduleLoading(null);
                          }}
                          disabled={rescheduleLoading === 'nextMonday'}
                          data-testid="button-reschedule-monday"
                          title="Next Monday 5PM"
                        >
                          {rescheduleLoading === 'nextMonday' ? '⏳' : 'M'}
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className={cn(
                            "h-9 w-9 p-0 text-lg font-semibold text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900",
                            rescheduleLoading === 'nextWeek' && "bg-purple-100 dark:bg-purple-800 animate-pulse"
                          )}
                          onClick={async () => {
                            const newDate = getQuickRescheduleDate('nextWeek');
                            setRescheduleLoading('nextWeek');
                            try {
                              await apiRequest('PATCH', `/api/todos/${todoId}`, { dueDate: newDate.toISOString() });
                              queryClient.invalidateQueries({ queryKey: ['/api/todos', todoId] });
                              queryClient.invalidateQueries({ queryKey: ['/api/todos'] });
                              toast({ title: "Due date updated to 1 week later at 5 PM" });
                            } catch (e) {
                              toast({ title: "Failed to update date", variant: "destructive" });
                            }
                            setRescheduleLoading(null);
                          }}
                          disabled={rescheduleLoading === 'nextWeek'}
                          data-testid="button-reschedule-week"
                          title="1 Week Later 5PM"
                        >
                          {rescheduleLoading === 'nextWeek' ? '⏳' : 'W'}
                        </Button>
                        
                        <TimeTrackingModal todoId={todoId} todoTitle={todo.title}>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-9 w-9 p-0 text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900"
                            data-testid="button-quick-time-track"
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
                              data-testid="button-more-options"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={async () => {
                              try {
                                await apiRequest('PATCH', `/api/todos/${todoId}`, { archived: true });
                                queryClient.invalidateQueries({ queryKey: ['/api/todos', todoId] });
                                queryClient.invalidateQueries({ queryKey: ['/api/todos'] });
                                toast({ title: "Todo archived successfully" });
                                setLocation('/todos');
                              } catch (e) {
                                toast({ title: "Failed to archive todo", variant: "destructive" });
                              }
                            }}>
                              <Archive className="h-4 w-4 mr-2" />
                              Archive
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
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

                      {/* Goal */}
                      <div className="flex items-center gap-3">
                        <Target className="h-4 w-4 text-muted-foreground" />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">Goal</div>
                          <Popover open={goalComboboxOpen} onOpenChange={setGoalComboboxOpen}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="ghost"
                                role="combobox"
                                aria-expanded={goalComboboxOpen}
                                className="h-8 text-sm border-0 bg-transparent hover:bg-muted p-0 justify-start font-normal w-full"
                                data-testid="select-goal"
                                disabled={updateGoalMutation.isPending}
                              >
                                {goalsLoading && todo.goalId ? "Loading goal..." : 
                                 todo.goalId ? (teamGoals.find((goal) => goal.id === todo.goalId)?.title || "No Goal") : 
                                 "No Goal"}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[300px] p-0" align="start">
                              <Command>
                                <CommandInput placeholder="Search goals..." />
                                <CommandEmpty>No goals found.</CommandEmpty>
                                <CommandGroup className="max-h-[200px] overflow-auto">
                                  <CommandItem
                                    value="__no_goal__"
                                    onSelect={() => {
                                      updateGoalMutation.mutate(null);
                                      setGoalComboboxOpen(false);
                                    }}
                                  >
                                    No Goal
                                  </CommandItem>
                                  {teamGoals.map((goal) => (
                                    <CommandItem
                                      key={goal.id}
                                      value={goal.title}
                                      onSelect={() => {
                                        updateGoalMutation.mutate(goal.id || null);
                                        setGoalComboboxOpen(false);
                                      }}
                                    >
                                      {goal.title}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </Command>
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>

                      {/* Issue */}
                      <div className="flex items-center gap-3">
                        <svg className="h-4 w-4 text-muted-foreground" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground mb-1">Issue</div>
                          <Popover open={issueComboboxOpen} onOpenChange={setIssueComboboxOpen}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="ghost"
                                role="combobox"
                                aria-expanded={issueComboboxOpen}
                                className="h-8 text-sm border-0 bg-transparent hover:bg-muted p-0 justify-start font-normal w-full"
                                data-testid="select-issue"
                                disabled={updateIssueMutation.isPending}
                              >
                                {issuesLoading && todo.issueId ? "Loading issue..." : 
                                 todo.issueId ? (teamIssues.find((issue) => issue.id === todo.issueId)?.title || "No Issue") : 
                                 "No Issue"}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[300px] p-0" align="start">
                              <Command>
                                <CommandInput placeholder="Search issues..." />
                                <CommandEmpty>No issues found.</CommandEmpty>
                                <CommandGroup className="max-h-[200px] overflow-auto">
                                  <CommandItem
                                    value="__no_issue__"
                                    onSelect={() => {
                                      updateIssueMutation.mutate(null);
                                      setIssueComboboxOpen(false);
                                    }}
                                  >
                                    No Issue
                                  </CommandItem>
                                  {teamIssues.map((issue) => (
                                    <CommandItem
                                      key={issue.id}
                                      value={issue.title}
                                      onSelect={() => {
                                        updateIssueMutation.mutate(issue.id || null);
                                        setIssueComboboxOpen(false);
                                      }}
                                    >
                                      {issue.title}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </Command>
                            </PopoverContent>
                          </Popover>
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
                                ({formatDuration(totalTimeData.totalTime)} total)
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
                              <Badge key={timer.id} variant={timer.isPaused ? "secondary" : "destructive"} className={timer.isPaused ? "" : "animate-pulse"}>
                                ⏱️ {timer.user.name}: {formatRunningTimer(timer)}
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

                  {/* Related Items Section */}
                  {(relatedGoal || relatedIssue) && (
                    <div className="bg-muted/10 rounded-lg p-4 mt-6">
                      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <Target className="h-5 w-5" />
                        Related Items
                      </h3>
                      <div className="space-y-3">
                        {relatedGoal && (
                          <div className="flex items-center justify-between p-3 bg-background rounded-md border border-border/50 hover:border-border transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-md bg-blue-100 dark:bg-blue-900/20">
                                <Target className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                              </div>
                              <div>
                                <div className="font-medium text-sm">Goal</div>
                                <div className="text-foreground font-medium">{relatedGoal.title}</div>
                                {relatedGoal.description && (
                                  <div className="text-muted-foreground text-sm mt-1 line-clamp-2">
                                    {relatedGoal.description}
                                  </div>
                                )}
                              </div>
                            </div>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => setLocation(`/goals/${relatedGoal.id}`)}
                              data-testid="button-goto-related-goal"
                              className="hover:bg-muted"
                            >
                              View Goal →
                            </Button>
                          </div>
                        )}
                        
                        {relatedIssue && (
                          <div className="flex items-center justify-between p-3 bg-background rounded-md border border-border/50 hover:border-border transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-md bg-red-100 dark:bg-red-900/20">
                                <svg className="h-4 w-4 text-red-600 dark:text-red-400" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                </svg>
                              </div>
                              <div>
                                <div className="font-medium text-sm">Issue</div>
                                <div className="text-foreground font-medium">{relatedIssue.title}</div>
                                {relatedIssue.description && (
                                  <div className="text-muted-foreground text-sm mt-1 line-clamp-2">
                                    {relatedIssue.description}
                                  </div>
                                )}
                              </div>
                            </div>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => setLocation(`/issues/${relatedIssue.id}`)}
                              data-testid="button-goto-related-issue"
                              className="hover:bg-muted"
                            >
                              View Issue →
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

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
                            <div key={entry.id} className="flex items-center justify-between p-3 bg-muted/30 rounded-md group">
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
                              <div className="flex items-center gap-2">
                                <div className="font-medium">
                                  {entry.isRunning ? (
                                    <Badge variant="secondary" className="animate-pulse">Running</Badge>
                                  ) : (
                                    <span>{formatDuration(entry.duration || 0)}</span>
                                  )}
                                </div>
                                {/* Edit button - only show for user's own entries and non-running entries */}
                                {entry.userId === user?.id && !entry.isRunning && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                                    onClick={() => handleEditTimeEntry(entry)}
                                    data-testid={`button-edit-time-entry-${entry.id}`}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                )}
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
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium text-muted-foreground">Description</h3>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowTemplateLibrary(true)}
                        className="gap-2"
                        data-testid="button-open-template-library"
                      >
                        <Library className="h-4 w-4" />
                        Templates
                      </Button>
                    </div>
                    {isEditingDescription ? (
                      <div className="space-y-3">
                        <Textarea
                          value={editedDescription}
                          onChange={(e) => setEditedDescription(e.target.value)}
                          placeholder="Write a comment or type '/' for commands"
                          className="min-h-[200px] resize-none border-0 p-0 focus-visible:ring-0 text-base"
                          data-testid="textarea-edit-description"
                        />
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

                  {/* Applied Templates */}
                  {appliedTemplates.length > 0 && (
                    <div className="mt-6">
                      <AppliedTemplatesPanel todoId={todoId} teamId={todo.teamId} assignments={appliedTemplates} />
                    </div>
                  )}

                  {/* File Attachments */}
                  <TodoFileAttachments todoId={todoId} userId={user!.id} />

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
                <div className="lg:col-span-2">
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

      {/* New Item Dialog */}
      <UniversalNewItemDialog
        isOpen={showNewItemDialog}
        onClose={() => setShowNewItemDialog(false)}
        onSuccess={() => {
          setShowNewItemDialog(false);
          queryClient.invalidateQueries({ queryKey: ["/api/todos"] });
        }}
        selectedTeamId={todo?.teamId}
      />

      {/* Template Library Dialog */}
      <TemplateLibraryDialog
        todoId={todoId}
        isOpen={showTemplateLibrary}
        onClose={() => setShowTemplateLibrary(false)}
        appliedTemplates={appliedTemplates}
      />

      {/* Edit Time Entry Dialog */}
      <Dialog open={editTimeEntryDialogOpen} onOpenChange={setEditTimeEntryDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit Time Entry</DialogTitle>
            <DialogDescription>
              Adjust the start and end times for this time entry.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="start-time">Start Time</Label>
              <Input
                id="start-time"
                type="datetime-local"
                value={editedStartTime}
                onChange={(e) => setEditedStartTime(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="end-time">End Time</Label>
              <Input
                id="end-time"
                type="datetime-local"
                value={editedEndTime}
                onChange={(e) => setEditedEndTime(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Input
                id="description"
                value={editedTimeEntryDesc}
                onChange={(e) => setEditedTimeEntryDesc(e.target.value)}
                placeholder="What were you working on?"
              />
            </div>
          </div>
          <DialogFooter className="flex justify-between sm:justify-between">
            <Button
              variant="destructive"
              onClick={() => setDeleteTimeEntryDialogOpen(true)}
              disabled={deleteTimeEntryMutation.isPending}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setEditTimeEntryDialogOpen(false);
                  setEditingTimeEntry(null);
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveTimeEntry}
                disabled={updateTimeEntryMutation.isPending}
              >
                {updateTimeEntryMutation.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Time Entry Confirmation Dialog */}
      <AlertDialog open={deleteTimeEntryDialogOpen} onOpenChange={setDeleteTimeEntryDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Time Entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this time entry. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (editingTimeEntry) {
                  deleteTimeEntryMutation.mutate(editingTimeEntry.id);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteTimeEntryMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}