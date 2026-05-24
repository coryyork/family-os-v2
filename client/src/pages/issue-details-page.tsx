import { useState, useEffect, useRef, memo, useCallback, useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTeam } from "@/contexts/team-context";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Issue, Team, User, IssueFile, Todo, Goal, insertTodoSchema, type InsertTodo } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Link, useLocation, useParams } from "wouter";
import { useDeepLinkOrgSwitch } from "@/hooks/use-deep-link-org-switch";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { 
  ArrowLeft, 
  Bug, 
  AlertCircle, 
  CheckCircle, 
  Clock, 
  CheckCheck, 
  User as UserIcon, 
  Edit, 
  Save, 
  X, 
  MessageCircle, 
  Plus, 
  CheckCircle2,
  CalendarIcon,
  RefreshCw,
  Download,
  FileText,
  MoreVertical,
  MoreHorizontal,
  Paperclip,
  Trash2,
  Upload,
  Lightbulb,
  Target,
  TrendingUp,
  Users,
  Sparkles,
  ThumbsUp,
  Star,
  ArrowRight,
  Share2,
  Maximize2,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Video,
  Mountain,
  ListTodo,
  Megaphone,
  Send,
  GitMerge,
  Timer,
  Archive,
  Link2
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import IssueActivityFeed from "@/components/issue-activity-feed";
import { ObjectUploader } from "@/components/ObjectUploader";
import { FollowButton } from "@/components/follow-button";
import { FilePreviewDialog } from "@/components/file-preview-dialog";
import { IssueRecorder } from "@/components/issue-recorder";
import { IssueUpdates } from "@/components/IssueUpdates";
import { IssueRaciCard } from "@/components/issues/raci-card";

interface IssueWithDetails extends Issue {
  assignee?: User;
  reporter?: User;
  updatedAt?: string;
}

interface LegacyAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  objectPath: string;
  isLegacy: true;
}

function parseLegacyAttachments(description: string): LegacyAttachment[] {
  if (!description) return [];
  
  const attachments: LegacyAttachment[] = [];
  const regex = /(?:Attached (?:Screenshot|Video|Recording)|---\s*"\s*Attached\s+\w+):\s*•?\s*File:\s*([^\s•]+)\s*•?\s*Type:\s*([^\s•]+)\s*•?\s*Path:\s*([^\s\n]+)/gi;
  
  let match;
  while ((match = regex.exec(description)) !== null) {
    const [, fileName, mimeType, objectPath] = match;
    if (fileName && mimeType && objectPath) {
      attachments.push({
        id: `legacy-${objectPath}`,
        fileName: fileName.trim(),
        mimeType: mimeType.trim(),
        objectPath: objectPath.trim(),
        isLegacy: true,
      });
    }
  }
  
  return attachments;
}

interface WhyAnswer {
  question: string;
  answer: string;
}

interface ProposedSolution {
  id: string;
  userId: string;
  userName: string;
  solution: string;
  createdAt: string;
}

// Custom comparison function for memo to prevent unnecessary re-renders
const areWhyPropsEqual = (prevProps: any, nextProps: any) => {
  return prevProps.whyCount === nextProps.whyCount &&
    prevProps.onAdd === nextProps.onAdd &&
    prevProps.onAISuggest === nextProps.onAISuggest &&
    prevProps.loadingAI === nextProps.loadingAI;
};

// Memoized WhyAnswerInput component to prevent focus loss during parent re-renders
const WhyAnswerInput = memo(({ 
  whyCount, 
  onAdd,
  onAISuggest,
  loadingAI
}: {
  whyCount: number;
  onAdd: (answer: string) => void;
  onAISuggest: (context: string) => void;
  loadingAI: boolean;
}) => {
  const [answer, setAnswer] = useState("");
  
  const handleAdd = useCallback(() => {
    if (answer.trim()) {
      onAdd(answer.trim());
      setAnswer("");
    }
  }, [answer, onAdd]);
  
  const handleAISuggest = useCallback(() => {
    onAISuggest(answer);
  }, [answer, onAISuggest]);
  
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder={`Why ${whyCount + 1}: ${whyCount === 0 ? "Describe the symptom or problem you're seeing..." : "Dig deeper - why is this happening?"}`}
          className="flex-1"
          rows={2}
          data-testid="textarea-why-answer"
        />
        <Button
          onClick={handleAdd}
          disabled={!answer.trim()}
          className="self-start"
          data-testid="button-add-why"
        >
          <Plus className="h-4 w-4 mr-2" />
          Add
        </Button>
      </div>
      
      {whyCount > 0 && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleAISuggest}
          disabled={loadingAI}
          className="w-full"
          data-testid="button-ai-suggest-why"
        >
          {loadingAI ? (
            <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4 mr-2" />
          )}
          AI: Ask me a better "why" question
        </Button>
      )}
    </div>
  );
}, areWhyPropsEqual);

WhyAnswerInput.displayName = 'WhyAnswerInput';

// Custom comparison for CoreIssueInput - ignore initialValue like WHY fields do
const areCoreIssuePropsEqual = (prevProps: any, nextProps: any) => {
  return prevProps.issueId === nextProps.issueId &&
    prevProps.onSave === nextProps.onSave &&
    prevProps.onAISuggest === nextProps.onAISuggest &&
    prevProps.loadingAI === nextProps.loadingAI &&
    prevProps.isSaving === nextProps.isSaving;
};

// Memoized CoreIssueInput component to prevent focus loss - uses internal state like WhyAnswerInput
const CoreIssueInput = memo(({ 
  issueId,
  initialValue,
  onSave, 
  onAISuggest, 
  loadingAI, 
  isSaving 
}: {
  issueId: string;
  initialValue: string;
  onSave: (value: string) => void;
  onAISuggest: (value: string) => void;
  loadingAI: boolean;
  isSaving: boolean;
}) => {
  const [value, setValue] = useState(initialValue);
  const prevIssueIdRef = useRef(issueId);
  
  // Only update local state when switching to a different issue
  useEffect(() => {
    if (prevIssueIdRef.current !== issueId) {
      setValue(initialValue);
      prevIssueIdRef.current = issueId;
    }
  }, [issueId, initialValue]);
  
  const handleSave = useCallback(() => {
    if (value.trim()) {
      onSave(value.trim());
    }
  }, [value, onSave]);
  
  const handleAISuggest = useCallback(() => {
    onAISuggest(value);
  }, [value, onAISuggest]);
  
  return (
    <div className="space-y-3">
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Based on your 5 Whys, what is the REAL core issue? Be specific and clear."
        rows={3}
        className="w-full"
        data-testid="textarea-core-issue"
      />
      
      <div className="flex gap-2">
        <Button
          onClick={handleSave}
          disabled={!value.trim() || isSaving}
          variant="outline"
          data-testid="button-save-core-issue"
        >
          <Save className="h-4 w-4 mr-2" />
          Save Core Issue
        </Button>
        
        <Button
          onClick={handleAISuggest}
          disabled={loadingAI}
          variant="outline"
          data-testid="button-ai-suggest-core-issue"
        >
          {loadingAI ? (
            <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4 mr-2" />
          )}
          AI: Suggest better phrasing
        </Button>
      </div>
    </div>
  );
}, areCoreIssuePropsEqual);

CoreIssueInput.displayName = 'CoreIssueInput';

// Custom comparison for DescriptionEditor - similar to other memoized inputs
const areDescriptionEditorPropsEqual = (prevProps: any, nextProps: any) => {
  return prevProps.issueId === nextProps.issueId &&
    prevProps.onSave === nextProps.onSave &&
    prevProps.onCancel === nextProps.onCancel &&
    prevProps.isSaving === nextProps.isSaving;
};

// Memoized DescriptionEditor component to prevent focus loss while typing
const DescriptionEditor = memo(({ 
  issueId,
  initialValue,
  onSave, 
  onCancel,
  isSaving 
}: {
  issueId: string;
  initialValue: string;
  onSave: (value: string) => void;
  onCancel: () => void;
  isSaving: boolean;
}) => {
  const [value, setValue] = useState(initialValue);
  const prevIssueIdRef = useRef(issueId);
  
  // Only update local state when switching to a different issue
  useEffect(() => {
    if (prevIssueIdRef.current !== issueId) {
      setValue(initialValue);
      prevIssueIdRef.current = issueId;
    }
  }, [issueId, initialValue]);
  
  const handleSave = useCallback(() => {
    const trimmed = value.trim();
    if (trimmed.length > 0 || initialValue.trim().length === 0) {
      onSave(trimmed);
    }
  }, [value, initialValue, onSave]);
  
  return (
    <div className="space-y-3">
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Add a description..."
        className="w-full min-h-[100px] text-lg"
        rows={3}
        autoFocus
        data-testid="textarea-issue-description"
      />
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={handleSave}
          disabled={isSaving}
          data-testid="button-save-description"
        >
          {isSaving ? (
            <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Save className="h-4 w-4 mr-2" />
          )}
          Save
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onCancel}
          disabled={isSaving}
          data-testid="button-cancel-description"
        >
          <X className="h-4 w-4 mr-2" />
          Cancel
        </Button>
      </div>
    </div>
  );
}, areDescriptionEditorPropsEqual);

DescriptionEditor.displayName = 'DescriptionEditor';

// Custom comparison for ProposedSolutionInput - ignore initialValue like WHY fields do
const areProposedSolutionPropsEqual = (prevProps: any, nextProps: any) => {
  return prevProps.issueId === nextProps.issueId &&
    prevProps.onPropose === nextProps.onPropose &&
    prevProps.onAISuggest === nextProps.onAISuggest &&
    prevProps.loadingAI === nextProps.loadingAI &&
    prevProps.isSaving === nextProps.isSaving;
};

// Memoized ProposedSolutionInput component to prevent focus loss - uses internal state like WhyAnswerInput
const ProposedSolutionInput = memo(({ 
  issueId,
  initialValue,
  onPropose, 
  onAISuggest, 
  loadingAI, 
  isSaving 
}: {
  issueId: string;
  initialValue: string;
  onPropose: (value: string) => void;
  onAISuggest: (value: string) => void;
  loadingAI: boolean;
  isSaving: boolean;
}) => {
  const [value, setValue] = useState(initialValue);
  const prevIssueIdRef = useRef(issueId);
  const prevInitialValueRef = useRef(initialValue);
  
  // Only update local state when switching to a different issue OR when parent clears it
  useEffect(() => {
    if (prevIssueIdRef.current !== issueId) {
      setValue(initialValue);
      prevIssueIdRef.current = issueId;
      prevInitialValueRef.current = initialValue;
    } else if (prevInitialValueRef.current !== "" && initialValue === "") {
      // Parent cleared it after proposing - clear local state too
      setValue("");
      prevInitialValueRef.current = "";
    }
  }, [issueId, initialValue]);
  
  const handlePropose = useCallback(() => {
    if (value.trim()) {
      onPropose(value.trim());
      setValue(""); // Clear after proposing
    }
  }, [value, onPropose]);
  
  const handleAISuggest = useCallback(() => {
    onAISuggest(value);
  }, [value, onAISuggest]);
  
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Propose a solution to address the core issue..."
          rows={2}
          className="flex-1"
          data-testid="textarea-proposed-solution"
        />
        <Button
          onClick={handlePropose}
          disabled={!value.trim() || isSaving}
          className="self-start"
          data-testid="button-propose-solution"
        >
          <Plus className="h-4 w-4 mr-2" />
          Propose
        </Button>
      </div>
      
      <Button
        variant="outline"
        size="sm"
        onClick={handleAISuggest}
        disabled={loadingAI}
        className="w-full"
        data-testid="button-ai-suggest-solution"
      >
        {loadingAI ? (
          <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4 mr-2" />
        )}
        AI: Suggest creative solutions
      </Button>
    </div>
  );
}, areProposedSolutionPropsEqual);

ProposedSolutionInput.displayName = 'ProposedSolutionInput';

// Isolated Issue Title Component - Decoupled from parent to prevent typing interruption
const IsolatedIssueTitle = memo(({ 
  issueId, 
  initialTitle, 
  onTitleUpdate 
}: { 
  issueId: string; 
  initialTitle: string; 
  onTitleUpdate: (newTitle: string) => void; 
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(initialTitle);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  // Only update local state when not editing
  useEffect(() => {
    if (!isEditing) {
      setEditedTitle(initialTitle);
    }
  }, [initialTitle, isEditing]);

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
    if (!trimmed) {
      toast({
        title: "Title required",
        description: "Please provide a title for the issue.",
        variant: "destructive",
      });
      return;
    }
    
    if (trimmed === initialTitle) {
      setIsEditing(false);
      return;
    }

    setIsSubmitting(true);
    
    try {
      await apiRequest('PATCH', `/api/issues/${issueId}`, { title: trimmed });
      
      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}`] });
      queryClient.invalidateQueries({ queryKey: ['/api/issues'] });
      
      // Update parent component
      onTitleUpdate(trimmed);
      
      setIsEditing(false);
      toast({ title: "Issue title updated successfully" });
      
    } catch (error: any) {
      toast({ 
        title: "Failed to update title", 
        description: error.message || "Please try again",
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [editedTitle, initialTitle, issueId, isSubmitting, onTitleUpdate, toast]);

  if (isEditing) {
    return (
      <div className="flex-1 space-y-3">
        <Input
          value={editedTitle}
          onChange={(e) => setEditedTitle(e.target.value)}
          placeholder="Issue title..."
          className="text-2xl font-bold h-12"
          autoFocus
          data-testid="input-issue-title"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            }
            if (e.key === 'Escape') {
              handleCancel();
            }
          }}
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSubmitting}
            data-testid="button-save-title"
          >
            {isSubmitting ? (
              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleCancel}
            disabled={isSubmitting}
            data-testid="button-cancel-title"
          >
            <X className="h-4 w-4 mr-2" />
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="group flex items-center gap-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg px-2 py-1 -mx-2 transition-colors flex-1"
      onClick={handleStartEdit}
      data-testid="text-issue-title"
    >
      <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
        {initialTitle}
      </h1>
      <Edit className="h-5 w-5 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
    </div>
  );
});

IsolatedIssueTitle.displayName = 'IsolatedIssueTitle';

export default function IssueDetailsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const params = useParams();
  
  const [pathname, queryString] = location.split('?');
  const issueId = params.issueId || pathname.split('/').pop();
  const searchParams = new URLSearchParams(queryString || '');
  const isEmbedded = searchParams.get('embedded') === 'true';
  
  // Edit states
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editedDescription, setEditedDescription] = useState("");
  
  // IDS workflow states
  const [idsExpanded, setIdsExpanded] = useState(false);
  const [whyAnswers, setWhyAnswers] = useState<WhyAnswer[]>([]);
  const [coreIssueStatement, setCoreIssueStatement] = useState("");
  const [proposedSolution, setProposedSolution] = useState("");
  const [aiSuggestion, setAiSuggestion] = useState("");
  const [loadingAI, setLoadingAI] = useState(false);
  
  // Track if IDS data has been initialized to prevent overwriting during typing
  const idsInitialized = useRef(false);
  
  // Use refs to access current state without causing callback recreation
  const whyAnswersRef = useRef<WhyAnswer[]>([]);
  const coreIssueStatementRef = useRef<string>("");
  const proposedSolutionRef = useRef<string>("");
  const issueRef = useRef<IssueWithDetails | undefined>(undefined);
  
  // Keep refs in sync with state
  useEffect(() => {
    whyAnswersRef.current = whyAnswers;
  }, [whyAnswers]);
  
  useEffect(() => {
    coreIssueStatementRef.current = coreIssueStatement;
  }, [coreIssueStatement]);
  
  useEffect(() => {
    proposedSolutionRef.current = proposedSolution;
  }, [proposedSolution]);
  
  // Todo creation states - inline add
  const [showInlineTodoInput, setShowInlineTodoInput] = useState(false);
  const [inlineTodoTitle, setInlineTodoTitle] = useState("");
  const [inlineTodoDueDate, setInlineTodoDueDate] = useState<Date | null>(null);
  const [inlineTodoDueTime, setInlineTodoDueTime] = useState("12:00");
  const [isInlineDatePickerOpen, setIsInlineDatePickerOpen] = useState(false);
  const [editingTodoDueDateId, setEditingTodoDueDateId] = useState<string | null>(null);
  const [editTodoSelectedDate, setEditTodoSelectedDate] = useState<Date | undefined>(undefined);
  const [editTodoSelectedTime, setEditTodoSelectedTime] = useState("12:00");

  // File upload state
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  
  // Image lightbox state
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  
  // File preview dialog state (for PDFs and other non-image files)
  const [previewFile, setPreviewFile] = useState<{
    fileName: string;
    originalFileName?: string;
    objectPath: string;
    mimeType?: string;
    fileSize?: number;
  } | null>(null);

  // Fetch user's teams for sidebar/header
  const { data: teams = [] } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch all teams in the company (for sending issue to other teams, including ones user may not have access to)
  const { data: allTeams } = useQuery<Pick<Team, 'id' | 'name' | 'isPrivate'>[]>({
    queryKey: ["/api/teams/all"],
  });

  // Fetch issue details
  const { data: issue, isLoading: issueLoading, error: issueError } = useQuery<IssueWithDetails>({
    queryKey: ["/api/issues", issueId],
    queryFn: async () => {
      const res = await fetch(`/api/issues/${issueId}`, {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch issue: ${res.status}`);
      }
      return res.json();
    },
    enabled: !!issueId,
    retry: 1,
    staleTime: 5 * 60 * 1000, // 5 minutes - prevent automatic refetches while typing
    refetchOnWindowFocus: false, // Don't refetch when window regains focus
  });

  // Auto-switch active org if this issue lives in a different one the user belongs to.
  useDeepLinkOrgSwitch({
    entityType: "issue",
    entityId: issueId,
    hasError: !!issueError,
  });

  // Fetch goals for the current team (for linking to issue)
  const { data: teamGoals } = useQuery<Goal[]>({
    queryKey: ["/api/teams", issue?.teamId, "goals"],
    enabled: !!issue?.teamId,
  });

  // Fetch team members for assignee info
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", issue?.teamId, "members"],
    enabled: !!issue?.teamId,
  });

  // Fetch issue files
  const { data: issueFiles } = useQuery<(IssueFile & { uploadedBy: User })[]>({
    queryKey: ["/api/issues", issueId, "files"],
    enabled: !!issueId,
  });

  // Fetch related todos
  const { data: relatedTodos, isLoading: todosLoading } = useQuery<(Todo & { assignee?: User })[]>({
    queryKey: ["/api/issues", issueId, "todos"],
    enabled: !!issueId,
  });

  // Keep issueRef in sync with issue data
  useEffect(() => {
    issueRef.current = issue;
  }, [issue]);
  
  // Initialize IDS workflow data from issue (only once on mount)
  useEffect(() => {
    if (issue && !idsInitialized.current) {
      if (issue.whyAnswers) {
        setWhyAnswers(issue.whyAnswers as WhyAnswer[]);
      }
      if (issue.coreIssue) {
        setCoreIssueStatement(issue.coreIssue);
      }
      idsInitialized.current = true;
    }
  }, [issue?.id]); // Only re-run if the issue ID changes, not the entire object
  
  // Reset initialization flag when navigating to a different issue
  useEffect(() => {
    idsInitialized.current = false;
  }, [issueId]);

  // File upload mutation
  const uploadFileMutation = useMutation({
    mutationFn: async (fileData: { fileUrl: string; fileName: string; fileSize: number; mimeType: string }) => {
      return apiRequest('POST', `/api/issues/${issueId}/files`, fileData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "files"] });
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
      return apiRequest('DELETE', `/api/issues/${issueId}/files/${fileId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "files"] });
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

  // Update issue mutation - with optimistic updates for IDS workflow
  const updateIssueMutation = useMutation({
    mutationFn: async (updates: Partial<Issue>) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, updates);
      return await res.json();
    },
    onSuccess: (data, variables) => {
      // For IDS workflow fields (whyAnswers, proposedSolutions, etc.), 
      // we update the cache directly to prevent refetch and focus loss
      const idsFields = ['whyAnswers', 'coreIssue', 'coreIssueConfirmed', 'proposedSolutions', 'selectedSolutionIds', 'recommendedSolutionId', 'idsStage'];
      const isOnlyIDSUpdate = Object.keys(variables).every(key => idsFields.includes(key));
      
      if (isOnlyIDSUpdate) {
        // IDS update - update cache directly without invalidating to prevent focus loss
        queryClient.setQueryData(["/api/issues", issueId], (oldData: any) => {
          // Return new object to ensure React Query detects the change
          return { ...oldData, ...data };
        });
        return;
      }
      
      // For non-IDS updates (status, priority, assignee), invalidate queries and show toast
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      
      toast({
        title: "Success",
        description: "Issue updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update issue",
        variant: "destructive",
      });
    },
  });
  
  // Store mutation mutate function in a ref to prevent callback recreation
  const updateIssueMutateRef = useRef(updateIssueMutation.mutate);
  
  useEffect(() => {
    updateIssueMutateRef.current = updateIssueMutation.mutate;
  }, [updateIssueMutation.mutate]);

  // AI assistance function
  const getAISuggestion = async (type: 'problem' | 'why' | 'solution', context: string) => {
    setLoadingAI(true);
    setAiSuggestion("");
    
    try {
      const currentCoreIssue = coreIssueStatementRef.current || issueRef.current?.coreIssue || '';
      const prompts = {
        problem: `Based on this issue description: "${context}", suggest a clearer problem statement that gets to the root cause. Keep it concise and specific.`,
        why: `I'm doing the 5 Whys analysis. Current context: ${whyAnswersRef.current.map((w, i) => `Why ${i + 1}: ${w.answer}`).join('. ')}. Last answer: "${context}". Ask a deeper "why" question to dig into the root cause. Use coaching questions like "What's the real challenge here?" or "What's preventing this from working?"`,
        solution: `Based on this core issue: "${currentCoreIssue}", suggest 3 creative solutions. Core issue context: ${context}. Provide actionable, specific ideas.`
      };

      const response = await fetch('/api/ai/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ 
          prompt: prompts[type],
          context: { issue: issue?.title, description: issue?.description }
        })
      });

      if (!response.ok) {
        throw new Error('AI suggestion failed');
      }

      const data = await response.json();
      setAiSuggestion(data.suggestion);
    } catch (error) {
      console.error('AI error:', error);
      toast({
        title: "AI Assistant",
        description: "Unable to generate suggestion at this time",
        variant: "destructive"
      });
    } finally {
      setLoadingAI(false);
    }
  };

  // IDS workflow handlers
  const handleAddWhy = useCallback((answer: string) => {
    const currentWhyAnswers = whyAnswersRef.current;
    const newWhy: WhyAnswer = {
      question: `Why ${currentWhyAnswers.length + 1}?`,
      answer: answer
    };
    const newWhyAnswers = [...currentWhyAnswers, newWhy];
    setWhyAnswers(newWhyAnswers);
    
    // Save to backend using stable ref
    if (updateIssueMutateRef.current) {
      updateIssueMutateRef.current({ whyAnswers: newWhyAnswers as any });
    }
  }, []);

  const handleRemoveWhy = (index: number) => {
    const newWhyAnswers = whyAnswers.filter((_, i) => i !== index);
    setWhyAnswers(newWhyAnswers);
    updateIssueMutation.mutate({ whyAnswers: newWhyAnswers as any });
  };
  
  const handleWhyAISuggest = useCallback((context: string) => {
    const currentWhyAnswers = whyAnswersRef.current;
    getAISuggestion('why', context || currentWhyAnswers[currentWhyAnswers.length - 1]?.answer || '');
  }, []);

  // Stable callbacks for Core Issue Input
  const handleSaveCoreIssue = useCallback((value: string) => {
    if (value.trim() && updateIssueMutateRef.current) {
      setCoreIssueStatement(value.trim()); // Update parent state
      updateIssueMutateRef.current({ 
        coreIssue: value.trim(),
        idsStage: 'discuss' as any
      });
    }
  }, []);

  const handleCoreIssueAISuggest = useCallback((value: string) => {
    const currentIssue = issueRef.current;
    getAISuggestion('problem', value || currentIssue?.description || '');
  }, []);

  const handleConfirmCoreIssue = () => {
    updateIssueMutation.mutate({ 
      coreIssueConfirmed: true,
      idsStage: 'discuss' as any
    });
  };

  // Stable callbacks for Proposed Solution Input
  const handleProposeSolution = useCallback((value: string) => {
    if (value.trim() && updateIssueMutateRef.current) {
      const currentIssue = issueRef.current;
      const currentSolutions = (currentIssue?.proposedSolutions as ProposedSolution[]) || [];
      const newSolution: ProposedSolution = {
        id: `sol-${Date.now()}`,
        userId: user!.id,
        userName: user!.name,
        solution: value.trim(),
        createdAt: new Date().toISOString()
      };
      
      const updatedSolutions = [...currentSolutions, newSolution];
      updateIssueMutateRef.current({ proposedSolutions: updatedSolutions as any });
      setProposedSolution(""); // Clear parent state after proposing
    }
  }, [user]);

  const handleProposedSolutionAISuggest = useCallback((value: string) => {
    // Use ref to get current core issue statement
    const currentCoreIssue = coreIssueStatementRef.current || issueRef.current?.coreIssue || '';
    if (!currentCoreIssue) {
      toast({
        title: "Missing Core Issue",
        description: "Please complete the 5 Whys and define the core issue first",
        variant: "destructive"
      });
      return;
    }
    getAISuggestion('solution', value || currentCoreIssue);
  }, []);

  const handleSelectSolutions = (solutionIds: string[]) => {
    if (solutionIds.length > 3) {
      toast({
        title: "Too many solutions",
        description: "Please select exactly 3 solutions",
        variant: "destructive"
      });
      return;
    }
    // Optimistic UI: Update local state immediately for instant visual feedback
    setLocalSelectedSolutionIds(solutionIds);
    // Then persist to server
    updateIssueMutation.mutate({ selectedSolutionIds: solutionIds });
  };

  const handleSetRecommendation = (solutionId: string) => {
    // Optimistic UI: Update local state immediately for instant visual feedback
    setLocalRecommendedSolutionId(solutionId);
    // Then persist to server
    updateIssueMutation.mutate({ 
      recommendedSolutionId: solutionId,
      idsStage: 'solve' as any
    });
  };

  // Update issue status mutation
  const updateIssueStatusMutation = useMutation({
    mutationFn: async ({ status }: { status: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { status });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue status updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update issue status",
        variant: "destructive",
      });
    },
  });

  // Update issue priority mutation
  const updateIssuePriorityMutation = useMutation({
    mutationFn: async ({ priority }: { priority: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { priority });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue priority updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error", 
        description: "Failed to update issue priority",
        variant: "destructive",
      });
    },
  });

  // Update issue assignee mutation
  const updateIssueAssigneeMutation = useMutation({
    mutationFn: async ({ assigneeId }: { assigneeId: string | null }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { assigneeId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue assignee updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update issue assignee",
        variant: "destructive",
      });
    },
  });

  // Update issue description mutation
  const updateIssueDescriptionMutation = useMutation({
    mutationFn: async ({ description }: { description: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { description });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      setIsEditingDescription(false);
      setEditedDescription(data.description || "");
      toast({
        title: "Success",
        description: "Issue description updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update issue description",
        variant: "destructive",
      });
    },
  });

  // Update issue team mutation
  const updateIssueTeamMutation = useMutation({
    mutationFn: async ({ teamId }: { teamId: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { teamId });
      return await res.json();
    },
    onSuccess: (data, variables) => {
      // Invalidate old team's issues list
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      // Invalidate new team's issues list
      queryClient.invalidateQueries({ queryKey: ["/api/teams", variables.teamId, "issues"] });
      // Invalidate issue details to refresh team members list
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      // Invalidate team members for the new team
      queryClient.invalidateQueries({ queryKey: ["/api/teams", variables.teamId, "members"] });
      toast({
        title: "Success",
        description: "Issue team updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update issue team",
        variant: "destructive",
      });
    },
  });

  // Update issue goal mutation
  const updateIssueGoalMutation = useMutation({
    mutationFn: async ({ goalId }: { goalId: string | null }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { goalId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue goal updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update issue goal",
        variant: "destructive",
      });
    },
  });

  // Archive issue mutation
  const archiveIssueMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { archived: true });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      toast({
        title: "Issue archived",
        description: "This issue has been archived",
      });
      setLocation(`/teams/${issue?.teamId}/issues`);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to archive issue",
        variant: "destructive",
      });
    },
  });

  // Update issue type mutation (short-term / long-term)
  const updateIssueTypeMutation = useMutation({
    mutationFn: async ({ issueType }: { issueType: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { issueType });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      toast({
        title: "Issue type updated",
        description: `Issue is now ${data.issueType === 'long_term' ? 'Long-Term' : 'Short-Term'}`,
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update issue type",
        variant: "destructive",
      });
    },
  });

  // Delete issue mutation
  const deleteIssueMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", `/api/issues/${issueId}`);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      toast({
        title: "Issue deleted",
        description: "This issue has been permanently deleted",
      });
      setLocation(`/teams/${issue?.teamId}/issues`);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete issue",
        variant: "destructive",
      });
    },
  });

  // Update issue title mutation
  const updateIssueTitleMutation = useMutation({
    mutationFn: async ({ title }: { title: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { title });
      return await res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      setIsEditingTitle(false);
      setEditedTitle(data.title || "");
      toast({
        title: "Success",
        description: "Issue title updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update issue title",
        variant: "destructive",
      });
    },
  });

  // Sync editedTitle when issue data changes (e.g. after refetch)
  useEffect(() => {
    if (issue?.title !== undefined && !isEditingTitle) {
      setEditedTitle(issue.title || "");
    }
  }, [issue?.title, isEditingTitle]);

  // Sync editedDescription when issue data changes (e.g. after refetch)
  useEffect(() => {
    if (issue?.description !== undefined && !isEditingDescription) {
      setEditedDescription(issue.description || "");
    }
  }, [issue?.description, isEditingDescription]);

  // Create todo from issue mutation (simplified for inline add)
  const createTodoMutation = useMutation({
    mutationFn: async (todoData: any) => {
      const res = await apiRequest("POST", "/api/todos", todoData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "activities"] });
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/users", user?.id, "todos"] });
      setShowInlineTodoInput(false);
      setInlineTodoTitle("");
      setInlineTodoDueDate(null);
      setInlineTodoDueTime("12:00");
      setIsInlineDatePickerOpen(false);
      toast({
        title: "Success",
        description: "Action item created",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create todo",
        variant: "destructive",
      });
    },
  });

  // Update todo mutation for inline editing
  const updateTodoMutation = useMutation({
    mutationFn: async ({ todoId, updates }: { todoId: string; updates: Partial<Todo> }) => {
      const res = await apiRequest("PATCH", `/api/todos/${todoId}`, updates);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "todos"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "todos"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update action item",
        variant: "destructive",
      });
    },
  });

  // Inline todo submission handler
  const handleInlineTodoSubmit = async () => {
    if (!inlineTodoTitle.trim() || !issue?.teamId) return;
    
    const payload = {
      title: inlineTodoTitle.trim(),
      teamId: issue.teamId,
      assigneeId: user?.id,
      priority: "3" as const,
      status: "not_started",
      issueId: issueId,
      dueDate: inlineTodoDueDate ? (() => {
        const dateWithTime = new Date(inlineTodoDueDate);
        const [hours, minutes] = inlineTodoDueTime.split(':').map(Number);
        dateWithTime.setHours(hours, minutes, 0, 0);
        return dateWithTime.toISOString();
      })() : undefined,
    };
    
    createTodoMutation.mutate(payload as any);
  };

  const getLevelBadgeVariant = (priority: string) => {
    switch (priority) {
      case "5":
        return "destructive" as const;
      case "4":
        return "default" as const;
      case "3":
        return "secondary" as const;
      case "2":
        return "outline" as const;
      case "1":
        return "outline" as const;
      default:
        return "secondary" as const;
    }
  };

  const getLevelLabel = (priority: string) => {
    switch (priority) {
      case "5":
        return "Level 5 (Highest)";
      case "4":
        return "Level 4";
      case "3":
        return "Level 3";
      case "2":
        return "Level 2";
      case "1":
        return "Level 1 (Lowest)";
      default:
        return "Not Set";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "open":
        return <AlertCircle className="h-5 w-5" />;
      case "in_progress":
        return <Clock className="h-5 w-5" />;
      case "resolved":
        return <CheckCircle className="h-5 w-5" />;
      case "cancelled":
        return <CheckCheck className="h-5 w-5" />;
      default:
        return <Bug className="h-5 w-5" />;
    }
  };

  const formatStatus = (status: string) => {
    return status.split('_').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    const assignee = teamMembers?.find((member: User) => member.id === assigneeId);
    return assignee?.name || "Unknown";
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getUploadParameters = async () => {
    const response = await fetch(`/api/issues/${issueId}/files/upload-url`, {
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

  // Local state for immediate visual feedback on solution selection (optimistic UI)
  const [localSelectedSolutionIds, setLocalSelectedSolutionIds] = useState<string[]>([]);
  const [localRecommendedSolutionId, setLocalRecommendedSolutionId] = useState<string | null>(null);
  
  // Sync local state with server data when it changes
  useEffect(() => {
    if (issue?.selectedSolutionIds) {
      setLocalSelectedSolutionIds(issue.selectedSolutionIds);
    }
  }, [issue?.selectedSolutionIds]);
  
  useEffect(() => {
    if (issue?.recommendedSolutionId !== undefined) {
      setLocalRecommendedSolutionId(issue.recommendedSolutionId);
    }
  }, [issue?.recommendedSolutionId]);
  
  // Memoize derived values to prevent unnecessary re-renders
  const proposedSolutions = useMemo(() => (issue?.proposedSolutions as ProposedSolution[]) || [], [issue?.proposedSolutions]);
  const selectedSolutionIds = localSelectedSolutionIds; // Use local state for immediate feedback
  const recommendedSolutionId = localRecommendedSolutionId; // Use local state for immediate feedback
  const selectedSolutions = useMemo(() => proposedSolutions.filter(s => selectedSolutionIds.includes(s.id)), [proposedSolutions, selectedSolutionIds]);
  const isOwner = useMemo(() => {
    // Owner can be the assignee, or if no assignee, the reporter (issue creator)
    if (!user?.id || !issue) return false;
    if (issue.assigneeId) return user.id === issue.assigneeId;
    if (issue.reporterId) return user.id === issue.reporterId;
    return false;
  }, [user?.id, issue?.assigneeId, issue?.reporterId, issue]);
  const coreIssueConfirmed = useMemo(() => issue?.coreIssueConfirmed, [issue?.coreIssueConfirmed]);

  if (issueLoading) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-muted-foreground">Loading issue...</div>
        </div>
      </div>
    );
  }

  if (issueError || !issue) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <Bug className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-card-foreground mb-2">Error Loading Issue</h2>
            <p className="text-muted-foreground mb-4">Failed to load issue details. Please try again.</p>
            <Button onClick={() => setLocation("/issues")}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Issues
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Embedded mode - simplified layout without sidebar/header for meeting view
  if (isEmbedded) {
    return (
      <div className="h-full bg-background overflow-y-auto">
        <main className="p-4">
          <div className="space-y-4" data-testid="issue-details-embedded">
            {/* Issue Header Card */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
              <h2 className="text-lg font-bold mb-2">{issue.title}</h2>
              
              {/* Quick Stats Row */}
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Badge variant={issue.status === 'resolved' ? 'default' : issue.status === 'open' ? 'destructive' : 'secondary'}>
                  {issue.status}
                </Badge>
                <Badge variant="outline">Priority {issue.priority || 'Not Set'}</Badge>
                {issue.issueType && (
                  <Badge variant="outline" className="capitalize">
                    {issue.issueType.replace('_', ' ')}
                  </Badge>
                )}
              </div>
            </div>

            {/* Description */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
              <h4 className="text-sm font-semibold mb-2">Description</h4>
              <p className="text-sm text-muted-foreground">
                {issue.description || 'No description provided.'}
              </p>
            </div>

            {/* IDS Analysis if available */}
            {(issue.coreIssueStatement || issue.proposedSolution) && (
              <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                <h4 className="text-sm font-semibold mb-3">IDS Analysis</h4>
                {issue.coreIssueStatement && (
                  <div className="mb-3">
                    <span className="text-xs text-muted-foreground">Core Issue:</span>
                    <p className="text-sm mt-1">{issue.coreIssueStatement}</p>
                  </div>
                )}
                {issue.proposedSolution && (
                  <div>
                    <span className="text-xs text-muted-foreground">Proposed Solution:</span>
                    <p className="text-sm mt-1">{issue.proposedSolution}</p>
                  </div>
                )}
              </div>
            )}

            {/* Linked Todos */}
            {issue.todos && issue.todos.length > 0 && (
              <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                <h4 className="text-sm font-semibold mb-2">Linked Todos ({issue.todos.length})</h4>
                <div className="space-y-2">
                  {issue.todos.map((todo: any) => (
                    <div key={todo.id} className="flex items-center gap-2 p-2 bg-muted/30 rounded">
                      <CheckCircle2 className={`h-4 w-4 ${todo.status === 'completed' ? 'text-green-500' : 'text-muted-foreground'}`} />
                      <span className={`text-sm ${todo.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                        {todo.title}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar 
        user={user}
        teams={teams || []}
        selectedTeamId={issue?.teamId || ""}
        onTeamChange={() => {}}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          teams={teams || []}
          selectedTeamId={issue?.teamId || ""}
          onTeamChange={() => {}}
        />
        <main className="flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          <div className="max-w-7xl mx-auto space-y-6" data-testid="issue-details-page">
            {/* Header */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setLocation("/issues")}
                  className="text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                  data-testid="button-back-to-issues"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Issues
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(window.location.href);
                      toast({ title: "Link copied", description: "Share this link with your team" });
                    }}
                    data-testid="button-share-issue"
                  >
                    <Share2 className="h-4 w-4 mr-2" />
                    Share
                  </Button>
                  <FollowButton
                    entityType="issue"
                    entityId={issueId!}
                    entityTitle={issue.title}
                  />
                  
                  {/* Options Dropdown Menu */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" data-testid="button-issue-options">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      {/* Create Linked Items Section */}
                      <DropdownMenuItem 
                        onClick={() => {
                          setLocation(`/teams/${issue.teamId}/goals?createFrom=issue&issueId=${issueId}&issueTitle=${encodeURIComponent(issue.title)}`);
                        }}
                        data-testid="menu-create-linked-rock"
                      >
                        <Mountain className="h-4 w-4 mr-2" />
                        Create linked Rock
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setShowInlineTodoInput(true)} data-testid="menu-create-linked-todo">
                        <ListTodo className="h-4 w-4 mr-2" />
                        Create linked To-Do
                      </DropdownMenuItem>
                      <DropdownMenuItem 
                        onClick={() => {
                          setLocation(`/teams/${issue.teamId}/issues?createFrom=${issueId}`);
                        }}
                        data-testid="menu-create-linked-issue"
                      >
                        <Bug className="h-4 w-4 mr-2" />
                        Create linked Issue
                      </DropdownMenuItem>
                      <DropdownMenuItem 
                        onClick={() => {
                          setLocation(`/teams/${issue.teamId}/headlines?createFrom=issue&issueId=${issueId}`);
                        }}
                        data-testid="menu-create-linked-headline"
                      >
                        <Megaphone className="h-4 w-4 mr-2" />
                        Create linked Headline
                      </DropdownMenuItem>
                      
                      <DropdownMenuSeparator />
                      
                      {/* Send to Another Team Submenu */}
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger data-testid="menu-send-to-team">
                          <Send className="h-4 w-4 mr-2" />
                          Send to Another Team
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          {allTeams?.filter(t => t.id !== issue.teamId && !t.isPersonalSpace).map((team) => (
                            <DropdownMenuItem 
                              key={team.id}
                              onClick={() => updateIssueTeamMutation.mutate({ teamId: team.id })}
                              data-testid={`menu-send-to-team-${team.id}`}
                            >
                              <Users className="h-4 w-4 mr-2" />
                              {team.name}
                              {team.isPrivate && <Badge variant="outline" className="ml-2 text-xs">Private</Badge>}
                            </DropdownMenuItem>
                          ))}
                          {(!allTeams || allTeams.filter(t => t.id !== issue.teamId && !t.isPersonalSpace).length === 0) && (
                            <DropdownMenuItem disabled>
                              No other teams available
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      
                      <DropdownMenuItem 
                        onClick={() => setLocation(`/teams/${issue.teamId}/issues?merge=${issueId}`)}
                        data-testid="menu-merge-issue"
                      >
                        <GitMerge className="h-4 w-4 mr-2" />
                        Merge into Another Issue
                      </DropdownMenuItem>
                      
                      <DropdownMenuItem 
                        onClick={() => {
                          const newType = issue.issueType === 'long_term' ? 'short_term' : 'long_term';
                          updateIssueTypeMutation.mutate({ issueType: newType });
                        }}
                        data-testid="menu-toggle-long-term"
                      >
                        <Timer className="h-4 w-4 mr-2" />
                        {issue.issueType === 'long_term' ? 'Make Short-Term Issue' : 'Make Long-Term Issue'}
                      </DropdownMenuItem>
                      
                      <DropdownMenuSeparator />
                      
                      <DropdownMenuItem 
                        onClick={() => archiveIssueMutation.mutate()}
                        data-testid="menu-archive-issue"
                      >
                        <Archive className="h-4 w-4 mr-2" />
                        Archive
                      </DropdownMenuItem>
                      
                      <DropdownMenuItem 
                        onClick={() => {
                          navigator.clipboard.writeText(window.location.href);
                          toast({ title: "Link copied", description: "Issue link copied to clipboard" });
                        }}
                        data-testid="menu-copy-link"
                      >
                        <Link2 className="h-4 w-4 mr-2" />
                        Copy Link
                      </DropdownMenuItem>
                      
                      <DropdownMenuSeparator />
                      
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <DropdownMenuItem 
                            onSelect={(e) => e.preventDefault()}
                            className="text-red-600 focus:text-red-600"
                            data-testid="menu-delete-issue"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Issue</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to permanently delete this issue? This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction 
                              onClick={() => deleteIssueMutation.mutate()}
                              className="bg-red-600 hover:bg-red-700"
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              <div className="mb-6">
                <div className="flex items-start gap-3 mb-2">
                  <Bug className="h-8 w-8 text-red-500 mt-1" />
                  <IsolatedIssueTitle
                    issueId={issueId!}
                    initialTitle={issue.title || ""}
                    onTitleUpdate={(newTitle) => {
                      // Update is handled internally by the component
                    }}
                  />
                </div>
                <div className="ml-11">
                  {isEditingDescription ? (
                    <DescriptionEditor
                      issueId={issueId!}
                      initialValue={issue.description || ""}
                      onSave={(description) => {
                        const existingDescription = (issue.description || "").trim();
                        
                        if (description === existingDescription) {
                          setIsEditingDescription(false);
                          return;
                        }
                        
                        if (description.length === 0 && existingDescription.length > 0) {
                          toast({
                            title: "Cannot save empty description",
                            description: "Please provide a description or cancel to keep the existing one.",
                            variant: "destructive",
                          });
                          return;
                        }
                        
                        updateIssueDescriptionMutation.mutate({ description });
                      }}
                      onCancel={() => setIsEditingDescription(false)}
                      isSaving={updateIssueDescriptionMutation.isPending}
                    />
                  ) : (
                    <div 
                      className="group flex items-start gap-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg p-2 -ml-2 transition-colors"
                      onClick={() => {
                        setEditedDescription(issue.description || "");
                        setIsEditingDescription(true);
                      }}
                      data-testid="div-issue-description"
                    >
                      {issue.description ? (
                        <p className="text-gray-600 dark:text-gray-400 text-lg leading-relaxed flex-1 whitespace-pre-wrap">
                          {issue.description}
                        </p>
                      ) : (
                        <p className="text-gray-400 dark:text-gray-500 text-lg italic flex-1">
                          No description provided. Click to add one.
                        </p>
                      )}
                      <Edit className="h-4 w-4 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity mt-1.5 flex-shrink-0" />
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-3 sm:gap-4 sm:ml-11">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400 min-w-fit shrink-0">Status:</span>
                  <Select 
                    value={issue.status || 'open'} 
                    onValueChange={(value) => updateIssueStatusMutation.mutate({ status: value })}
                    disabled={updateIssueStatusMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-full sm:w-44 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-status-trigger"
                    >
                      <SelectValue>
                        <div className="flex items-center gap-2">
                          {getStatusIcon(issue.status || "open")}
                          <span className="font-medium">
                            {formatStatus(issue.status || "open")}
                          </span>
                        </div>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open" data-testid="select-status-open">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="h-4 w-4" />
                          Open
                        </div>
                      </SelectItem>
                      <SelectItem value="in_progress" data-testid="select-status-in-progress">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4" />
                          In Progress
                        </div>
                      </SelectItem>
                      <SelectItem value="resolved" data-testid="select-status-resolved">
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4" />
                          Resolved
                        </div>
                      </SelectItem>
                      <SelectItem value="cancelled" data-testid="select-status-cancelled">
                        <div className="flex items-center gap-2">
                          <CheckCheck className="h-4 w-4" />
                          Cancelled
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Separator orientation="vertical" className="h-8 hidden sm:block" />

                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400 min-w-fit shrink-0">Priority:</span>
                  <Select 
                    value={issue.priority || ''} 
                    onValueChange={(value) => updateIssuePriorityMutation.mutate({ priority: value })}
                    disabled={updateIssuePriorityMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-full sm:w-36 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-priority-trigger"
                    >
                      <SelectValue placeholder="Select Level">
                        {issue.priority ? (
                          <Badge variant={getLevelBadgeVariant(issue.priority)} className="font-medium">
                            {getLevelLabel(issue.priority)}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">Select Level</span>
                        )}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {["5", "4", "3", "2", "1"].map((level) => (
                        <SelectItem key={level} value={level} data-testid={`select-priority-${level}`}>
                          <Badge variant={getLevelBadgeVariant(level)} className="font-medium">
                            {getLevelLabel(level)}
                          </Badge>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Separator orientation="vertical" className="h-8 hidden sm:block" />

                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400 min-w-fit shrink-0">Assignee:</span>
                  <Select 
                    value={issue.assigneeId || "unassigned"} 
                    onValueChange={(value) => updateIssueAssigneeMutation.mutate({ assigneeId: value === "unassigned" ? null : value })}
                    disabled={updateIssueAssigneeMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-full sm:w-44 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-assignee-trigger"
                    >
                      <SelectValue>
                        <div className="flex items-center gap-2">
                          {issue.assignee ? (
                            <>
                              <Avatar className="h-5 w-5">
                                <AvatarImage src={`/api/avatar/${issue.assignee.id}`} alt={issue.assignee.name} />
                                <AvatarFallback className="text-xs">
                                  {getUserInitials(issue.assignee.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span>{issue.assignee.name}</span>
                            </>
                          ) : (
                            <>
                              <UserIcon className="h-4 w-4" />
                              <span>Unassigned</span>
                            </>
                          )}
                        </div>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned" data-testid="select-assignee-unassigned">
                        <div className="flex items-center gap-2">
                          <UserIcon className="h-4 w-4" />
                          Unassigned
                        </div>
                      </SelectItem>
                      {teamMembers?.map((member) => (
                        <SelectItem key={member.id} value={member.id} data-testid={`select-assignee-${member.id}`}>
                          <div className="flex items-center gap-2">
                            <Avatar className="h-5 w-5">
                              <AvatarImage src={`/api/avatar/${member.id}`} alt={member.name} />
                              <AvatarFallback className="text-xs">
                                {getUserInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span>{member.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Separator orientation="vertical" className="h-8 hidden sm:block" />

                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400 min-w-fit shrink-0">Team:</span>
                  <Select 
                    value={issue.teamId || ""} 
                    onValueChange={(value) => updateIssueTeamMutation.mutate({ teamId: value })}
                    disabled={updateIssueTeamMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-full sm:w-44 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-team-trigger"
                    >
                      <SelectValue>
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4" />
                          <span className="truncate">
                            {teams?.find(t => t.id === issue.teamId)?.name || "Select Team"}
                          </span>
                        </div>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {teams?.map((team) => (
                        <SelectItem key={team.id} value={team.id} data-testid={`select-team-${team.id}`}>
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4" />
                            <span>{team.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Separator orientation="vertical" className="h-8 hidden sm:block" />

                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400 min-w-fit shrink-0">Goal:</span>
                  <Select 
                    value={issue.goalId || "none"} 
                    onValueChange={(value) => updateIssueGoalMutation.mutate({ goalId: value === "none" ? null : value })}
                    disabled={updateIssueGoalMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-full sm:w-52 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-goal-trigger"
                    >
                      <SelectValue>
                        <div className="flex items-center gap-2">
                          <Target className="h-4 w-4 text-purple-500" />
                          <span className="truncate">
                            {issue.goalId 
                              ? (teamGoals?.find(g => g.id === issue.goalId)?.title || "Loading...")
                              : "No Goal Linked"}
                          </span>
                        </div>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none" data-testid="select-goal-none">
                        <div className="flex items-center gap-2">
                          <Target className="h-4 w-4 text-gray-400" />
                          <span>No Goal Linked</span>
                        </div>
                      </SelectItem>
                      {teamGoals?.filter(g => g.status !== 'completed' && g.status !== 'failed' && g.status !== 'archived').map((goal) => (
                        <SelectItem key={goal.id} value={goal.id} data-testid={`select-goal-${goal.id}`}>
                          <div className="flex items-center gap-2">
                            <Target className="h-4 w-4 text-purple-500" />
                            <span className="truncate max-w-[200px]">{goal.title}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {issue.goalId && (
                    <Link
                      href={`/goals/${issue.goalId}`}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-purple-600 hover:text-purple-700 dark:text-purple-400 dark:hover:text-purple-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 rounded-md px-1 py-0.5"
                      data-testid="link-related-goal"
                    >
                      <Target className="h-4 w-4" />
                      <span className="truncate max-w-[200px]">
                        {teamGoals?.find(g => g.id === issue.goalId)?.title || "View goal"}
                      </span>
                    </Link>
                  )}
                </div>

                {issue.createdAt && (
                  <>
                    <Separator orientation="vertical" className="h-8 hidden sm:block" />
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-gray-500" />
                      <Badge variant="outline" className="font-medium" data-testid="badge-days-since-creation">
                        Day {Math.floor((new Date().getTime() - new Date(issue.createdAt).getTime()) / (1000 * 60 * 60 * 24))}
                      </Badge>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Issue Updates Section */}
            <div className="mb-6">
              <IssueUpdates
                issueId={issueId!}
                isOwner={issue?.assigneeId === user?.id || issue?.reporterId === user?.id}
                currentUserId={user?.id || ""}
              />
            </div>

            {/* RACI assignments */}
            <IssueRaciCard issueId={issueId || ''} canManage={true} />

            {/* IDS Workflow Section - Main Feature */}
            <Collapsible open={idsExpanded} onOpenChange={setIdsExpanded}>
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 border-2 border-blue-200 dark:border-blue-800 rounded-xl p-6 shadow-lg">
                <CollapsibleTrigger asChild>
                  <button 
                    className="flex items-center justify-between w-full text-left cursor-pointer hover:opacity-80 transition-opacity"
                    data-testid="button-toggle-ids-framework"
                  >
                    <div className="flex items-center gap-3">
                      <Target className="h-7 w-7 text-blue-600 dark:text-blue-400" />
                      <div>
                        <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                          IDS Framework
                        </h2>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          Identify • Discuss • Solve
                        </p>
                      </div>
                    </div>
                    {idsExpanded ? (
                      <ChevronUp className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <ChevronDown className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                    )}
                  </button>
                </CollapsibleTrigger>

                <CollapsibleContent className="mt-6">
                  <Accordion type="single" collapsible defaultValue="identify" className="space-y-4">
                {/* IDENTIFY STAGE */}
                <AccordionItem value="identify" className="bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                  <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-gray-50 dark:hover:bg-gray-700">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "flex items-center justify-center w-10 h-10 rounded-full",
                        coreIssueConfirmed 
                          ? "bg-green-100 dark:bg-green-900" 
                          : "bg-blue-100 dark:bg-blue-900"
                      )}>
                        {coreIssueConfirmed ? (
                          <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
                        ) : (
                          <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                        )}
                      </div>
                      <div className="text-left">
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                          1. Identify the Core Issue
                        </h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          Use 5 Whys to dig deeper and find the root cause
                        </p>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6">
                    <div className="space-y-6 pt-4">
                      {/* 5 Whys Process */}
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <Label className="text-base font-semibold flex items-center gap-2">
                            <Lightbulb className="h-4 w-4 text-yellow-500" />
                            The 5 Whys
                          </Label>
                          <Badge variant="secondary">{whyAnswers.length} / 5</Badge>
                        </div>
                        
                        {whyAnswers.length === 0 && (
                          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mb-4">
                            <p className="text-sm text-blue-900 dark:text-blue-300">
                              <strong>Start here:</strong> What's the initial symptom or problem you're seeing? 
                              Keep asking "why" to get to the root cause.
                            </p>
                          </div>
                        )}

                        {whyAnswers.map((why, index) => (
                          <div key={index} className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 mb-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1">
                                <div className="font-medium text-sm text-gray-600 dark:text-gray-400 mb-1">
                                  {why.question}
                                </div>
                                <div className="text-gray-900 dark:text-gray-100">
                                  {why.answer}
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveWhy(index)}
                                className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}

                        {whyAnswers.length < 5 && (
                          <>
                            <WhyAnswerInput
                              key="why-input"
                              whyCount={whyAnswers.length}
                              onAdd={handleAddWhy}
                              onAISuggest={handleWhyAISuggest}
                              loadingAI={loadingAI}
                            />
                            
                            {aiSuggestion && (
                              <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg p-4">
                                <div className="flex items-start gap-2">
                                  <Sparkles className="h-5 w-5 text-purple-600 dark:text-purple-400 flex-shrink-0 mt-0.5" />
                                  <div className="flex-1">
                                    <p className="text-sm font-medium text-purple-900 dark:text-purple-300 mb-1">
                                      AI Suggestion:
                                    </p>
                                    <p className="text-sm text-purple-800 dark:text-purple-200">
                                      {aiSuggestion}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <Separator />

                      {/* Core Issue Statement */}
                      <div>
                        <Label className="text-base font-semibold flex items-center gap-2 mb-3">
                          <Target className="h-4 w-4 text-red-500" />
                          Core Issue Statement
                        </Label>
                        
                        {!coreIssueConfirmed ? (
                          <>
                            <CoreIssueInput
                              issueId={issueId!}
                              initialValue={coreIssueStatement}
                              onSave={handleSaveCoreIssue}
                              onAISuggest={handleCoreIssueAISuggest}
                              loadingAI={loadingAI}
                              isSaving={updateIssueMutation.isPending}
                            />

                            {coreIssueStatement && (
                              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                                <p className="text-sm font-medium text-yellow-900 dark:text-yellow-300 mb-2">
                                  ⚠️ Team Consensus Required
                                </p>
                                <p className="text-sm text-yellow-800 dark:text-yellow-200 mb-3">
                                  Once everyone agrees this is the core issue, confirm to move forward.
                                </p>
                                <Button
                                  onClick={handleConfirmCoreIssue}
                                  disabled={updateIssueMutation.isPending}
                                  className="w-full"
                                >
                                  <Users className="h-4 w-4 mr-2" />
                                  Confirm Core Issue (Move to Discuss)
                                </Button>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="bg-green-50 dark:bg-green-900/20 border-2 border-green-200 dark:border-green-800 rounded-lg p-4">
                            <div className="flex items-start gap-3">
                              <CheckCircle className="h-6 w-6 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <p className="font-medium text-green-900 dark:text-green-300 mb-1">
                                  ✓ Core Issue Confirmed
                                </p>
                                <p className="text-green-800 dark:text-green-200 text-lg">
                                  {issue.coreIssue}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* DISCUSS STAGE */}
                <AccordionItem 
                  value="discuss" 
                  className="bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden"
                  disabled={!coreIssueConfirmed}
                >
                  <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-gray-50 dark:hover:bg-gray-700">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "flex items-center justify-center w-10 h-10 rounded-full",
                        recommendedSolutionId
                          ? "bg-green-100 dark:bg-green-900" 
                          : coreIssueConfirmed 
                          ? "bg-blue-100 dark:bg-blue-900"
                          : "bg-gray-100 dark:bg-gray-700"
                      )}>
                        {recommendedSolutionId ? (
                          <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
                        ) : (
                          <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                        )}
                      </div>
                      <div className="text-left">
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                          2. Discuss Solutions (3 + 1)
                        </h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          Team proposes • Owner picks 3 • Owner recommends 1
                        </p>
                      </div>
                      {!coreIssueConfirmed && (
                        <Badge variant="outline" className="ml-auto">Locked</Badge>
                      )}
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6">
                    <div className="space-y-6 pt-4">
                      {/* Core Issue Reference */}
                      {coreIssueConfirmed && issue.coreIssue && (
                        <div className="bg-blue-50 dark:bg-blue-900/20 border-2 border-blue-200 dark:border-blue-800 rounded-lg p-4">
                          <div className="flex items-start gap-3">
                            <Target className="h-5 w-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                            <div className="flex-1">
                              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide mb-1">
                                Core Issue We're Solving
                              </p>
                              <p className="text-blue-900 dark:text-blue-100 font-medium">
                                {issue.coreIssue}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Propose Solutions */}
                      <div>
                        <Label className="text-base font-semibold flex items-center gap-2 mb-3">
                          <Lightbulb className="h-4 w-4 text-yellow-500" />
                          Proposed Solutions
                          <Badge variant="secondary" className="ml-2">{proposedSolutions.length}</Badge>
                        </Label>

                        <div className="space-y-3 mb-4">
                          {proposedSolutions.map((solution) => (
                            <div 
                              key={solution.id} 
                              className={cn(
                                "bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border-2",
                                selectedSolutionIds.includes(solution.id)
                                  ? "border-blue-400 dark:border-blue-600 bg-blue-50 dark:bg-blue-900/20"
                                  : "border-gray-200 dark:border-gray-700",
                                recommendedSolutionId === solution.id &&
                                  "border-green-400 dark:border-green-600 bg-green-50 dark:bg-green-900/20"
                              )}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-2">
                                    <Avatar className="h-6 w-6">
                                      <AvatarFallback className="text-xs">
                                        {getUserInitials(solution.userName)}
                                      </AvatarFallback>
                                    </Avatar>
                                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                      {solution.userName}
                                    </span>
                                    <span className="text-xs text-gray-500 dark:text-gray-500">
                                      {format(new Date(solution.createdAt), 'MMM d')}
                                    </span>
                                    {recommendedSolutionId === solution.id && (
                                      <Badge variant="default" className="ml-auto">
                                        <Star className="h-3 w-3 mr-1" />
                                        Recommended
                                      </Badge>
                                    )}
                                    {selectedSolutionIds.includes(solution.id) && recommendedSolutionId !== solution.id && (
                                      <Badge variant="secondary" className="ml-auto">
                                        <ThumbsUp className="h-3 w-3 mr-1" />
                                        Selected
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-gray-900 dark:text-gray-100">
                                    {solution.solution}
                                  </p>
                                </div>
                                {isOwner && !recommendedSolutionId && (
                                  <div className="flex gap-1">
                                    {selectedSolutionIds.includes(solution.id) ? (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          const newSelected = selectedSolutionIds.filter(id => id !== solution.id);
                                          handleSelectSolutions(newSelected);
                                        }}
                                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                        title="Unselect this solution"
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                    ) : (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          if (selectedSolutionIds.length < 3) {
                                            handleSelectSolutions([...selectedSolutionIds, solution.id]);
                                          }
                                        }}
                                        disabled={selectedSolutionIds.length >= 3}
                                        title={selectedSolutionIds.length >= 3 ? "Already selected 3 solutions" : "Select this solution"}
                                      >
                                        <ThumbsUp className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Add Solution */}
                        <div className="space-y-3">
                          <ProposedSolutionInput
                            issueId={issueId!}
                            initialValue={proposedSolution}
                            onPropose={handleProposeSolution}
                            onAISuggest={handleProposedSolutionAISuggest}
                            loadingAI={loadingAI}
                            isSaving={updateIssueMutation.isPending}
                          />

                          {aiSuggestion && (
                            <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg p-4">
                              <div className="flex items-start gap-2">
                                <Sparkles className="h-5 w-5 text-purple-600 dark:text-purple-400 flex-shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <p className="text-sm font-medium text-purple-900 dark:text-purple-300 mb-1">
                                    AI Suggestions:
                                  </p>
                                  <p className="text-sm text-purple-800 dark:text-purple-200 whitespace-pre-line">
                                    {aiSuggestion}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Owner Actions */}
                      {isOwner && selectedSolutionIds.length === 3 && !recommendedSolutionId && (
                        <>
                          <Separator />
                          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                            <p className="text-sm font-medium text-blue-900 dark:text-blue-300 mb-3">
                              🎯 Select Your Recommended Solution
                            </p>
                            <p className="text-sm text-blue-800 dark:text-blue-200 mb-4">
                              You've selected 3 solutions. Now pick the one you recommend to solve the core issue.
                            </p>
                            <div className="space-y-2">
                              {selectedSolutions.map((solution) => (
                                <Button
                                  key={solution.id}
                                  variant="outline"
                                  className="w-full justify-start text-left h-auto py-3"
                                  onClick={() => handleSetRecommendation(solution.id)}
                                  disabled={updateIssueMutation.isPending}
                                >
                                  <Star className="h-4 w-4 mr-2 flex-shrink-0" />
                                  <span className="flex-1">{solution.solution}</span>
                                  <ArrowRight className="h-4 w-4 ml-2 flex-shrink-0" />
                                </Button>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {recommendedSolutionId && (
                        <div className="bg-green-50 dark:bg-green-900/20 border-2 border-green-200 dark:border-green-800 rounded-lg p-4">
                          <div className="flex items-start gap-3">
                            <Star className="h-6 w-6 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5 fill-current" />
                            <div className="flex-1">
                              <p className="font-medium text-green-900 dark:text-green-300 mb-1">
                                ⭐ Recommended Solution
                              </p>
                              <p className="text-green-800 dark:text-green-200 text-lg">
                                {proposedSolutions.find(s => s.id === recommendedSolutionId)?.solution}
                              </p>
                              <p className="text-sm text-green-700 dark:text-green-300 mt-2">
                                Ready to create action items in the Solve stage!
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>

                  </Accordion>
                </CollapsibleContent>
              </div>
            </Collapsible>

            {/* Action Items Section - Always visible, separate from IDS */}
            <Card className="mb-6">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                  Action Items
                  {relatedTodos && relatedTodos.length > 0 && (
                    <Badge variant="secondary">
                      {relatedTodos.length}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Inline Add Todo Input */}
                {showInlineTodoInput ? (
                  <div className="flex items-center gap-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                    <div className="h-5 w-5 rounded-full border-2 border-blue-300 dark:border-blue-600 flex-shrink-0" />
                    <Input
                      value={inlineTodoTitle}
                      onChange={(e) => setInlineTodoTitle(e.target.value)}
                      placeholder="What needs to be done?"
                      className="flex-1 border-0 bg-transparent focus-visible:ring-0 p-0 h-auto text-sm"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && inlineTodoTitle.trim()) {
                          handleInlineTodoSubmit();
                        } else if (e.key === 'Escape') {
                          setShowInlineTodoInput(false);
                          setInlineTodoTitle("");
                          setInlineTodoDueDate(null);
                          setInlineTodoDueTime("12:00");
                        }
                      }}
                      data-testid="input-inline-todo-title"
                    />
                    <Popover open={isInlineDatePickerOpen} onOpenChange={setIsInlineDatePickerOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className={cn(
                            "h-8 px-2 text-xs",
                            inlineTodoDueDate ? "text-blue-600 dark:text-blue-400" : "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="h-4 w-4 mr-1" />
                          {inlineTodoDueDate ? (() => {
                            const [h, m] = inlineTodoDueTime.split(':').map(Number);
                            const d = new Date(inlineTodoDueDate);
                            d.setHours(h, m);
                            return format(d, 'MMM d h:mm a');
                          })() : "Due"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-3" align="end" side="bottom" sideOffset={4} onClick={(e) => e.stopPropagation()}>
                        <Calendar
                          mode="single"
                          className="w-[280px]"
                          selected={inlineTodoDueDate || undefined}
                          onSelect={(date) => {
                            setInlineTodoDueDate(date || null);
                          }}
                          disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                        />
                        <div className="flex items-center gap-2 border-t pt-3">
                          <Label className="text-sm">Time:</Label>
                          <Input
                            type="time"
                            value={inlineTodoDueTime}
                            onChange={(e) => setInlineTodoDueTime(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            className="flex-1"
                          />
                        </div>
                        <div className="flex gap-2 border-t pt-3">
                          <Button
                            size="sm"
                            onClick={() => {
                              setIsInlineDatePickerOpen(false);
                            }}
                            disabled={!inlineTodoDueDate}
                            className="flex-1"
                          >
                            Done
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setInlineTodoDueDate(null);
                              setInlineTodoDueTime("12:00");
                              setIsInlineDatePickerOpen(false);
                            }}
                            className="flex-1"
                          >
                            Clear
                          </Button>
                        </div>
                      </PopoverContent>
                    </Popover>
                    <Button
                      size="sm"
                      onClick={handleInlineTodoSubmit}
                      disabled={!inlineTodoTitle.trim() || createTodoMutation.isPending}
                      className="h-8"
                      data-testid="button-add-inline-todo"
                    >
                      {createTodoMutation.isPending ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : (
                        "Add"
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShowInlineTodoInput(false);
                        setInlineTodoTitle("");
                        setInlineTodoDueDate(null);
                        setInlineTodoDueTime("12:00");
                      }}
                      className="h-8 px-2"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <button
                    onClick={() => setShowInlineTodoInput(true)}
                    className="w-full flex items-center gap-2 p-3 text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 transition-colors"
                    data-testid="button-create-todo"
                  >
                    <Plus className="h-4 w-4" />
                    <span className="text-sm">Add action item...</span>
                  </button>
                )}
                
                {/* Todo List */}
                {relatedTodos && relatedTodos.length > 0 && (
                  <div className="space-y-2">
                    {relatedTodos.map((todo) => (
                      <div 
                        key={todo.id}
                        className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700"
                        data-testid={`todo-item-${todo.id}`}
                      >
                        <div 
                          className="flex-shrink-0 mt-0.5 cursor-pointer"
                          onClick={() => todo.id && setLocation(`/todos/${todo.id}`)}
                        >
                          {todo.status === 'completed' ? (
                            <CheckCircle className="h-5 w-5 text-green-500" />
                          ) : todo.status === 'in_progress' ? (
                            <Clock className="h-5 w-5 text-blue-500" />
                          ) : todo.status === 'blocked' ? (
                            <AlertCircle className="h-5 w-5 text-red-500" />
                          ) : (
                            <div className="h-5 w-5 rounded-full border-2 border-gray-300 dark:border-gray-600" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 
                              className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate flex-1 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
                              onClick={() => todo.id && setLocation(`/todos/${todo.id}`)}
                            >
                              {todo.title}
                            </h4>
                            <Badge 
                              variant={getLevelBadgeVariant(todo.priority || "3")} 
                              className="text-xs px-2 py-0.5 flex-shrink-0"
                            >
                              {todo.priority || "3"}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 flex-wrap">
                            <span className="capitalize">
                              {(todo.status || 'not_started').replace('_', ' ')}
                            </span>
                            <span>•</span>
                            {/* Inline Assignee Selector */}
                            <Popover>
                              <PopoverTrigger asChild>
                                <button className="flex items-center gap-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded px-1 py-0.5 transition-colors">
                                  {todo.assignee ? (
                                    <>
                                      <Avatar className="h-4 w-4">
                                        <AvatarImage src={`/api/avatar/${todo.assignee.id}`} alt={todo.assignee.name} />
                                        <AvatarFallback className="text-xs">
                                          {getUserInitials(todo.assignee.name)}
                                        </AvatarFallback>
                                      </Avatar>
                                      <span>{todo.assignee.name}</span>
                                    </>
                                  ) : (
                                    <span className="text-muted-foreground">Unassigned</span>
                                  )}
                                </button>
                              </PopoverTrigger>
                              <PopoverContent className="w-48 p-1" align="start">
                                <div className="space-y-1">
                                  <button
                                    className={cn(
                                      "w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-800",
                                      !todo.assigneeId && "bg-gray-100 dark:bg-gray-800"
                                    )}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateTodoMutation.mutate({ todoId: todo.id, updates: { assigneeId: null } });
                                    }}
                                  >
                                    <UserIcon className="h-4 w-4 text-muted-foreground" />
                                    <span>Unassigned</span>
                                  </button>
                                  {teamMembers?.map((member) => (
                                    <button
                                      key={member.id}
                                      className={cn(
                                        "w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-800",
                                        todo.assigneeId === member.id && "bg-gray-100 dark:bg-gray-800"
                                      )}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        updateTodoMutation.mutate({ todoId: todo.id, updates: { assigneeId: member.id } });
                                      }}
                                    >
                                      <Avatar className="h-4 w-4">
                                        <AvatarImage src={`/api/avatar/${member.id}`} alt={member.name} />
                                        <AvatarFallback className="text-xs">
                                          {getUserInitials(member.name)}
                                        </AvatarFallback>
                                      </Avatar>
                                      <span>{member.name}</span>
                                    </button>
                                  ))}
                                </div>
                              </PopoverContent>
                            </Popover>
                            <span>•</span>
                            {/* Inline Due Date Picker */}
                            <Popover
                              open={editingTodoDueDateId === todo.id}
                              onOpenChange={(open) => {
                                if (open) {
                                  setEditingTodoDueDateId(todo.id);
                                  setEditTodoSelectedDate(todo.dueDate ? new Date(todo.dueDate) : undefined);
                                  setEditTodoSelectedTime(todo.dueDate ? format(new Date(todo.dueDate), 'HH:mm') : "12:00");
                                } else {
                                  setEditingTodoDueDateId(null);
                                }
                              }}
                            >
                              <PopoverTrigger asChild>
                                <button 
                                  className="flex items-center gap-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded px-1 py-0.5 transition-colors"
                                >
                                  <CalendarIcon className="h-3 w-3" />
                                  {todo.dueDate ? (
                                    <span className={cn(
                                      new Date(todo.dueDate) < new Date() && todo.status !== 'completed' && "text-red-500"
                                    )}>
                                      {format(new Date(todo.dueDate), 'MMM d h:mm a')}
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">No date</span>
                                  )}
                                </button>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-3" align="start" side="bottom" sideOffset={4} onClick={(e) => e.stopPropagation()}>
                                <Calendar
                                  mode="single"
                                  className="w-[280px]"
                                  selected={editTodoSelectedDate}
                                  onSelect={setEditTodoSelectedDate}
                                />
                                <div className="flex items-center gap-2 border-t pt-3">
                                  <Label className="text-sm">Time:</Label>
                                  <Input
                                    type="time"
                                    value={editTodoSelectedTime}
                                    onChange={(e) => setEditTodoSelectedTime(e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex-1"
                                  />
                                </div>
                                <div className="flex gap-2 border-t pt-3">
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      if (editTodoSelectedDate) {
                                        const [hours, minutes] = editTodoSelectedTime.split(':').map(Number);
                                        const dateWithTime = new Date(editTodoSelectedDate);
                                        dateWithTime.setHours(hours, minutes, 0, 0);
                                        updateTodoMutation.mutate({
                                          todoId: todo.id,
                                          updates: { dueDate: dateWithTime.toISOString() }
                                        });
                                      }
                                      setEditingTodoDueDateId(null);
                                    }}
                                    disabled={!editTodoSelectedDate}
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
                                      setEditingTodoDueDateId(null);
                                    }}
                                    className="flex-1"
                                  >
                                    Clear
                                  </Button>
                                </div>
                              </PopoverContent>
                            </Popover>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>


            {/* Files Section - Full Width for Better Preview */}
            {(() => {
              const legacyAttachments = issue?.description ? parseLegacyAttachments(issue.description) : [];
              const allFiles = [
                ...(issueFiles || []).map(f => ({ ...f, isLegacy: false as const })),
                ...legacyAttachments.filter(la => 
                  !(issueFiles || []).some(f => f.objectPath === la.objectPath)
                ),
              ];
              const fileCount = allFiles.length;
              
              return (
            <Card className={`mb-6 ${fileCount > 0 ? 'border-indigo-200 dark:border-indigo-800 bg-indigo-50/30 dark:bg-indigo-900/10' : ''}`}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Paperclip className="h-5 w-5 text-indigo-500" />
                  Files & Attachments
                  {fileCount > 0 && (
                    <Badge variant="secondary" className="ml-2 bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300">
                      {fileCount} file{fileCount !== 1 ? 's' : ''}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-4">
                  <ObjectUploader
                    onGetUploadParameters={getUploadParameters}
                    onComplete={handleFileUploadComplete}
                    maxFileSize={50 * 1024 * 1024}
                    maxNumberOfFiles={10}
                    buttonClassName="w-full"
                  >
                    <Upload className="h-4 w-4 mr-2" />
                    Upload Files
                  </ObjectUploader>
                </div>

                {fileCount > 0 && (
                  <div className="space-y-4">
                    <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Uploaded Files ({fileCount})
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {allFiles.map((file) => {
                        const isVideo = file.mimeType?.startsWith('video/');
                        const isImage = file.mimeType?.startsWith('image/');
                        const objectPath = file.objectPath || '';
                        const fileUrl = objectPath.startsWith('/objects') 
                          ? objectPath 
                          : `/objects${objectPath}`;
                        
                        return (
                          <div 
                            key={file.id} 
                            className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
                            data-testid={`file-item-${file.id}`}
                            onClick={() => {
                              if (isImage) {
                                setLightboxImage(fileUrl);
                              } else if (file.mimeType === 'application/pdf' || !isVideo) {
                                // Use FilePreviewDialog for PDFs and other non-video files
                                setPreviewFile({
                                  fileName: 'originalFileName' in file ? file.originalFileName : file.fileName,
                                  originalFileName: 'originalFileName' in file ? file.originalFileName : undefined,
                                  objectPath: objectPath.startsWith("/objects") ? objectPath.slice("/objects".length) : objectPath,
                                  mimeType: file.mimeType || undefined,
                                  fileSize: 'fileSize' in file ? file.fileSize || undefined : undefined,
                                });
                              }
                            }}
                          >
                            {isVideo && (
                              <div className="mb-3 rounded-lg overflow-hidden bg-black aspect-video">
                                <video 
                                  controls 
                                  className="w-full h-full object-contain"
                                  src={fileUrl}
                                  preload="metadata"
                                >
                                  Your browser does not support video playback.
                                </video>
                              </div>
                            )}
                            {isImage && (
                              <div 
                                className="mb-3 rounded-lg overflow-hidden aspect-video bg-gray-100 dark:bg-gray-900 cursor-pointer group relative"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setLightboxImage(fileUrl);
                                }}
                                data-testid={`image-preview-${file.id}`}
                              >
                                <img 
                                  src={fileUrl}
                                  alt={'originalFileName' in file ? file.originalFileName : file.fileName}
                                  className="w-full h-full object-contain"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                                  <div className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/60 rounded-full p-2">
                                    <Maximize2 className="h-5 w-5 text-white" />
                                  </div>
                                </div>
                              </div>
                            )}
                            <div className="flex items-center gap-3">
                              <FileText className="h-5 w-5 text-blue-500 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                                  {'originalFileName' in file ? file.originalFileName : file.fileName}
                                  {file.isLegacy && <Badge variant="outline" className="ml-2 text-xs">Legacy</Badge>}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                  {'fileSize' in file && file.fileSize ? `${(file.fileSize / 1024 / 1024).toFixed(2)} MB • ` : ''}
                                  {'uploadedBy' in file ? (file.uploadedBy?.name || 'Visitor') : 'Visitor'}
                                  {'createdAt' in file && file.createdAt ? ` • ${format(new Date(file.createdAt), 'MMM d, yyyy h:mm a')}` : ''}
                                </p>
                              </div>
                              <div className="flex gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const link = document.createElement("a");
                                    link.href = fileUrl;
                                    link.download = 'originalFileName' in file ? file.originalFileName : file.fileName;
                                    document.body.appendChild(link);
                                    link.click();
                                    document.body.removeChild(link);
                                  }}
                                  data-testid={`button-download-${file.id}`}
                                >
                                  <Download className="h-4 w-4" />
                                </Button>
                                {!file.isLegacy && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="sm" data-testid={`button-file-menu-${file.id}`}>
                                      <MoreVertical className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="z-50">
                                    <DropdownMenuItem
                                      className="text-red-600 dark:text-red-400"
                                      onClick={() => {
                                        if (confirm('Are you sure you want to delete this file?')) {
                                          deleteFileMutation.mutate(file.id);
                                        }
                                      }}
                                      data-testid={`button-delete-${file.id}`}
                                    >
                                      <Trash2 className="h-4 w-4 mr-2" />
                                      Delete
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
              );
            })()}

            {/* Recordings Section - Loom-style screen recordings */}
            <Card className="mb-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Video className="h-5 w-5 text-purple-500" />
                  Screen Recordings
                </CardTitle>
              </CardHeader>
              <CardContent>
                <IssueRecorder 
                  issueId={issueId || ''} 
                  issueTitle={issue?.title || 'Issue'} 
                />
              </CardContent>
            </Card>

            {/* Rest of the page: Activity Feed and Properties */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left column - Activity Feed */}
              <div className="lg:col-span-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageCircle className="h-5 w-5 text-blue-500" />
                      Activity Feed
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <IssueActivityFeed issueId={issueId || ''} />
                  </CardContent>
                </Card>
              </div>

              {/* Right column - Properties */}
              <div className="space-y-6">
                {/* Issue Properties */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Bug className="h-5 w-5 text-red-500" />
                      Issue Properties
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 text-sm">
                      <div>
                        <label className="font-medium text-gray-600 dark:text-gray-400">Reporter</label>
                        <div className="flex items-center gap-2 mt-1">
                          <Avatar className="h-6 w-6">
                            <AvatarImage src={issue.reporter?.id ? `/api/avatar/${issue.reporter.id}` : undefined} alt={issue.reporter?.name} />
                            <AvatarFallback className="text-xs">
                              {issue.reporter ? getUserInitials(issue.reporter.name) : 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-gray-900 dark:text-gray-100" data-testid="text-reporter">
                            {issue.reporter?.name || 'Unknown'}
                          </span>
                        </div>
                      </div>
                      <div>
                        <label className="font-medium text-gray-600 dark:text-gray-400">Created</label>
                        <p className="text-gray-900 dark:text-gray-100 mt-1" data-testid="text-created-full">
                          {issue.createdAt ? format(new Date(issue.createdAt), 'MMM d, yyyy h:mm a') : 'Unknown'}
                        </p>
                      </div>
                      {issue.updatedAt && (
                        <div>
                          <label className="font-medium text-gray-600 dark:text-gray-400">Last Updated</label>
                          <p className="text-gray-900 dark:text-gray-100 mt-1" data-testid="text-updated">
                            {format(new Date(issue.updatedAt), 'MMM d, yyyy h:mm a')}
                          </p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </main>
      </div>
      
      {/* Image Lightbox Modal */}
      <Dialog open={!!lightboxImage} onOpenChange={(open) => !open && setLightboxImage(null)}>
        <DialogContent className="max-w-[90vw] max-h-[90vh] p-0 bg-black/95 border-0">
          <div className="relative w-full h-full flex items-center justify-center p-4">
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2 z-10 text-white hover:bg-white/20"
              onClick={() => setLightboxImage(null)}
              data-testid="button-close-lightbox"
            >
              <X className="h-6 w-6" />
            </Button>
            {lightboxImage && (
              <img 
                src={lightboxImage}
                alt="Full size preview"
                className="max-w-full max-h-[85vh] object-contain"
                data-testid="image-lightbox-full"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* File Preview Dialog for PDFs and other files */}
      <FilePreviewDialog
        open={!!previewFile}
        onOpenChange={(open) => !open && setPreviewFile(null)}
        file={previewFile}
      />
    </div>
  );
}
