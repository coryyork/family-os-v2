import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { 
  Target, 
  Loader2, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  MessageCircle, 
  Plus,
  ListTodo,
  AlertTriangle,
  Send,
  User,
  Video,
  Camera,
  X,
  FileVideo,
  Image as ImageIcon,
  ChevronDown,
  ChevronRight,
  Play,
  Archive,
  Eye,
  EyeOff
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Helmet } from "react-helmet-async";
import { format, differenceInDays } from "date-fns";
import ScreenCapture from "@/components/screen-capture/ScreenCapture";

interface PublicGoalData {
  goal: {
    id: string;
    title: string;
    description: string | null;
    status: string;
    dueDate: string | null;
    progress: number | null;
    ownerName: string;
    publicSharedAt: string | null;
  };
  milestones: Array<{
    id: string;
    title: string;
    status: string;
    dueDate: string | null;
  }>;
  todos: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    createdAt: string | null;
    archived: boolean;
  }>;
  issues: Array<{
    id: string;
    title: string;
    description: string | null;
    status: string;
    priority: string;
    createdAt: string | null;
    createdByVisitorName: string | null;
    archived: boolean;
    files: Array<{
      id: string;
      fileName: string;
      originalFileName: string;
      fileSize: number;
      mimeType: string;
      objectPath: string;
    }>;
  }>;
  comments: Array<{
    id: string;
    content: string;
    createdAt: string;
    authorName: string;
    visitorEmail: string | null;
  }>;
}

interface VisitorInfo {
  visitorId: string;
  name: string;
  email: string;
}

export default function PublicGoalPage() {
  const { token } = useParams<{ token: string }>();
  const { toast } = useToast();
  
  const [visitorInfo, setVisitorInfo] = useState<VisitorInfo | null>(null);
  const [visitorName, setVisitorName] = useState("");
  const [visitorEmail, setVisitorEmail] = useState("");
  
  const [todoTitle, setTodoTitle] = useState("");
  const [todoDescription, setTodoDescription] = useState("");
  const [todoPriority, setTodoPriority] = useState("medium");
  
  const [issueTitle, setIssueTitle] = useState("");
  const [issueDescription, setIssueDescription] = useState("");
  const [issuePriority, setIssuePriority] = useState("medium");
  const [showScreenCapture, setShowScreenCapture] = useState(false);
  const [issueAttachment, setIssueAttachment] = useState<{
    objectPath: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    attachmentType: 'video' | 'screenshot';
    previewUrl?: string;
  } | null>(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  
  const [commentContent, setCommentContent] = useState("");
  const [expandedIssues, setExpandedIssues] = useState<Set<string>>(new Set());
  const [showArchivedTodos, setShowArchivedTodos] = useState(false);
  const [showArchivedIssues, setShowArchivedIssues] = useState(false);
  
  // Helper function to calculate days since creation (Day 0, Day 1, etc.)
  const getDaysSinceCreation = (createdAt: string | null) => {
    if (!createdAt) return null;
    const days = differenceInDays(new Date(), new Date(createdAt));
    // Clamp to 0 to handle clock skew or future timestamps
    return `Day ${Math.max(0, days)}`;
  };
  
  // Toggle issue expansion
  const toggleIssueExpanded = (issueId: string) => {
    setExpandedIssues(prev => {
      const newSet = new Set(prev);
      if (newSet.has(issueId)) {
        newSet.delete(issueId);
      } else {
        newSet.add(issueId);
      }
      return newSet;
    });
  };

  useEffect(() => {
    const savedVisitor = localStorage.getItem(`public_goal_${token}_visitor`);
    if (savedVisitor) {
      try {
        setVisitorInfo(JSON.parse(savedVisitor));
      } catch (e) {
        localStorage.removeItem(`public_goal_${token}_visitor`);
      }
    }
  }, [token]);

  const { data: goalData, isLoading, error, refetch } = useQuery<PublicGoalData>({
    queryKey: ["/api/public/goals", token],
    queryFn: async () => {
      const res = await fetch(`/api/public/goals/${token}`);
      if (!res.ok) {
        throw new Error("Goal not found or no longer available");
      }
      return res.json();
    },
    enabled: !!token,
  });

  const registerVisitorMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/public/goals/${token}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: visitorName, email: visitorEmail }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to register");
      }
      return res.json();
    },
    onSuccess: (data) => {
      setVisitorInfo(data);
      localStorage.setItem(`public_goal_${token}_visitor`, JSON.stringify(data));
      toast({
        title: "Welcome!",
        description: "You can now contribute to this goal.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to register",
        variant: "destructive",
      });
    },
  });

  const createTodoMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/public/goals/${token}/todos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId: visitorInfo?.visitorId,
          title: todoTitle,
          description: todoDescription,
          priority: todoPriority,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to create todo");
      }
      return res.json();
    },
    onSuccess: () => {
      setTodoTitle("");
      setTodoDescription("");
      setTodoPriority("medium");
      refetch();
      toast({
        title: "Todo created!",
        description: "Your todo has been added to this goal.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to create todo",
        variant: "destructive",
      });
    },
  });

  // Handler for uploading screen captures to object storage
  const handleScreenCapture = async (file: File, type: 'video' | 'image') => {
    if (!visitorInfo) return;
    
    setIsUploadingAttachment(true);
    try {
      // Get upload URL and clean object path
      const uploadUrlRes = await fetch(`/api/public/goals/${token}/upload-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: visitorInfo.visitorId }),
      });
      
      if (!uploadUrlRes.ok) {
        throw new Error("Failed to get upload URL");
      }
      
      // Server returns both signedURL (for upload) and objectPath (for storage)
      const { uploadURL, objectPath } = await uploadUrlRes.json();
      
      // Upload the file using the signed URL
      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        body: file,
        headers: {
          "Content-Type": file.type,
        },
      });
      
      if (!uploadRes.ok) {
        throw new Error("Failed to upload file");
      }
      
      // Save attachment metadata using clean objectPath (NOT the signed URL)
      const attachmentRes = await fetch(`/api/public/goals/${token}/attachments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId: visitorInfo.visitorId,
          objectPath, // Clean path, not signed URL
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type,
          attachmentType: type === 'video' ? 'video' : 'screenshot',
        }),
      });
      
      if (!attachmentRes.ok) {
        const errorData = await attachmentRes.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to save attachment");
      }
      
      const attachmentData = await attachmentRes.json();
      
      // Create a preview URL for the file (local blob URL for display)
      const previewUrl = URL.createObjectURL(file);
      
      setIssueAttachment({
        ...attachmentData,
        previewUrl,
      });
      
      setShowScreenCapture(false);
      
      toast({
        title: type === 'video' ? "Recording attached!" : "Screenshot attached!",
        description: `Your ${type === 'video' ? 'screen recording' : 'annotated screenshot'} has been attached to the issue.`,
      });
    } catch (error: any) {
      console.error("Error uploading attachment:", error);
      toast({
        title: "Upload failed",
        description: error?.message || "Failed to upload your attachment. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const createIssueMutation = useMutation({
    mutationFn: async () => {
      // Build attachments array for proper file storage
      const attachments = issueAttachment ? [{
        fileName: issueAttachment.fileName,
        originalFileName: issueAttachment.fileName,
        fileSize: issueAttachment.fileSize || 0,
        mimeType: issueAttachment.mimeType,
        objectPath: issueAttachment.objectPath,
        attachmentType: issueAttachment.attachmentType,
      }] : [];
      
      const res = await fetch(`/api/public/goals/${token}/issues`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId: visitorInfo?.visitorId,
          title: issueTitle,
          description: issueDescription || '',
          priority: issuePriority,
          attachments,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to create issue");
      }
      return res.json();
    },
    onSuccess: () => {
      setIssueTitle("");
      setIssueDescription("");
      setIssuePriority("medium");
      // Clean up preview URL
      if (issueAttachment?.previewUrl) {
        URL.revokeObjectURL(issueAttachment.previewUrl);
      }
      setIssueAttachment(null);
      refetch();
      toast({
        title: "Issue created!",
        description: "Your issue has been reported.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to create issue",
        variant: "destructive",
      });
    },
  });

  const createCommentMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/public/goals/${token}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId: visitorInfo?.visitorId,
          content: commentContent,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to post comment");
      }
      return res.json();
    },
    onSuccess: () => {
      setCommentContent("");
      refetch();
      toast({
        title: "Comment posted!",
        description: "Your comment has been added.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to post comment",
        variant: "destructive",
      });
    },
  });

  const archiveTodosMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/public/goals/${token}/archive-completed-todos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId: visitorInfo?.visitorId,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to archive todos");
      }
      return res.json();
    },
    onSuccess: (data) => {
      refetch();
      toast({
        title: "Todos archived",
        description: data.message,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to archive todos",
        variant: "destructive",
      });
    },
  });

  const archiveIssuesMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/public/goals/${token}/archive-completed-issues`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visitorId: visitorInfo?.visitorId,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to archive issues");
      }
      return res.json();
    },
    onSuccess: (data) => {
      refetch();
      toast({
        title: "Issues archived",
        description: data.message,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error?.message || "Failed to archive issues",
        variant: "destructive",
      });
    },
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"><CheckCircle2 className="h-3 w-3 mr-1" /> Completed</Badge>;
      case "in_progress":
        return <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"><Clock className="h-3 w-3 mr-1" /> In Progress</Badge>;
      case "active":
        return <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"><Clock className="h-3 w-3 mr-1" /> Active</Badge>;
      case "open":
        return <Badge className="bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300"><AlertCircle className="h-3 w-3 mr-1" /> Open</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case "high":
        return <Badge variant="destructive">High</Badge>;
      case "medium":
        return <Badge variant="secondary">Medium</Badge>;
      case "low":
        return <Badge className="bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300">Low</Badge>;
      default:
        return <Badge variant="secondary">{priority}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !goalData) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Goal Not Found</h2>
            <p className="text-muted-foreground">
              This goal may no longer be publicly available.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { goal, milestones, todos, issues, comments } = goalData;

  return (
    <>
      <Helmet>
        <title>{goal.title} | Public Goal</title>
        <meta name="description" content={goal.description || `View and contribute to the goal: ${goal.title}`} />
      </Helmet>

      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 py-8 px-4">
        <div className="max-w-4xl mx-auto space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-start gap-4">
                <div className="p-3 bg-primary/10 rounded-full">
                  <Target className="h-8 w-8 text-primary" />
                </div>
                <div className="flex-1">
                  <CardTitle className="text-2xl mb-2" data-testid="text-goal-title">{goal.title}</CardTitle>
                  {goal.description && (
                    <CardDescription className="text-base" data-testid="text-goal-description">
                      {goal.description}
                    </CardDescription>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                {getStatusBadge(goal.status)}
                <div className="flex items-center gap-1">
                  <User className="h-4 w-4" />
                  <span>Owner: {goal.ownerName}</span>
                </div>
                {goal.dueDate && (
                  <div className="flex items-center gap-1">
                    <Clock className="h-4 w-4" />
                    <span>Due: {format(new Date(goal.dueDate), 'MMM d, yyyy')}</span>
                  </div>
                )}
                {goal.progress !== null && (
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-primary transition-all duration-300"
                        style={{ width: `${goal.progress}%` }}
                      />
                    </div>
                    <span>{goal.progress}%</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {!visitorInfo ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Join the Conversation
                </CardTitle>
                <CardDescription>
                  Enter your name and email to contribute todos, report issues, or leave comments.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="visitorName">Your Name</Label>
                      <Input
                        id="visitorName"
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                        placeholder="Enter your name"
                        data-testid="input-visitor-name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="visitorEmail">Email Address</Label>
                      <Input
                        id="visitorEmail"
                        type="email"
                        value={visitorEmail}
                        onChange={(e) => setVisitorEmail(e.target.value)}
                        placeholder="Enter your email"
                        data-testid="input-visitor-email"
                      />
                    </div>
                  </div>
                  <Button
                    onClick={() => registerVisitorMutation.mutate()}
                    disabled={!visitorName.trim() || !visitorEmail.trim() || registerVisitorMutation.isPending}
                    className="w-full sm:w-auto"
                    data-testid="button-register-visitor"
                  >
                    {registerVisitorMutation.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4 mr-2" />
                    )}
                    Start Contributing
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-5 w-5" />
                  Contribute
                </CardTitle>
                <CardDescription>
                  Contributing as <strong>{visitorInfo.name}</strong> ({visitorInfo.email})
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="todo" className="w-full">
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="todo" data-testid="tab-add-todo">
                      <ListTodo className="h-4 w-4 mr-2" />
                      Todo
                    </TabsTrigger>
                    <TabsTrigger value="issue" data-testid="tab-add-issue">
                      <AlertTriangle className="h-4 w-4 mr-2" />
                      Issue
                    </TabsTrigger>
                    <TabsTrigger value="comment" data-testid="tab-add-comment">
                      <MessageCircle className="h-4 w-4 mr-2" />
                      Comment
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="todo" className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="todoTitle">Todo Title</Label>
                      <Input
                        id="todoTitle"
                        value={todoTitle}
                        onChange={(e) => setTodoTitle(e.target.value)}
                        placeholder="What needs to be done?"
                        data-testid="input-todo-title"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="todoDescription">Description (optional)</Label>
                      <Textarea
                        id="todoDescription"
                        value={todoDescription}
                        onChange={(e) => setTodoDescription(e.target.value)}
                        placeholder="Add more details..."
                        rows={3}
                        data-testid="input-todo-description"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Priority</Label>
                      <Select value={todoPriority} onValueChange={setTodoPriority}>
                        <SelectTrigger data-testid="select-todo-priority">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="low">Low</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      onClick={() => createTodoMutation.mutate()}
                      disabled={!todoTitle.trim() || createTodoMutation.isPending}
                      data-testid="button-create-todo"
                    >
                      {createTodoMutation.isPending ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4 mr-2" />
                      )}
                      Create Todo
                    </Button>
                  </TabsContent>

                  <TabsContent value="issue" className="space-y-4 mt-4">
                    {showScreenCapture ? (
                      <ScreenCapture
                        onCapture={handleScreenCapture}
                        onCancel={() => setShowScreenCapture(false)}
                      />
                    ) : (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="issueTitle">Issue Title</Label>
                          <Input
                            id="issueTitle"
                            value={issueTitle}
                            onChange={(e) => setIssueTitle(e.target.value)}
                            placeholder="What's the issue?"
                            data-testid="input-issue-title"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="issueDescription">Description (optional)</Label>
                          <Textarea
                            id="issueDescription"
                            value={issueDescription}
                            onChange={(e) => setIssueDescription(e.target.value)}
                            placeholder="Describe the issue..."
                            rows={3}
                            data-testid="input-issue-description"
                          />
                        </div>
                        
                        {/* Screen Capture Section */}
                        <div className="space-y-2">
                          <Label>Visual Evidence (optional)</Label>
                          {!issueAttachment ? (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setShowScreenCapture(true)}
                                disabled={isUploadingAttachment}
                                className="flex-1 gap-2"
                                data-testid="button-add-screen-capture"
                              >
                                {isUploadingAttachment ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Camera className="h-4 w-4" />
                                )}
                                Screenshot or Recording
                              </Button>
                            </div>
                          ) : (
                            <div className="border rounded-lg p-3 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  {issueAttachment.attachmentType === 'video' ? (
                                    <FileVideo className="h-5 w-5 text-blue-500" />
                                  ) : (
                                    <ImageIcon className="h-5 w-5 text-green-500" />
                                  )}
                                  <span className="text-sm font-medium truncate max-w-[200px]">
                                    {issueAttachment.fileName}
                                  </span>
                                  <Badge variant="secondary" className="text-xs">
                                    {issueAttachment.attachmentType === 'video' ? 'Video' : 'Screenshot'}
                                  </Badge>
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    if (issueAttachment.previewUrl) {
                                      URL.revokeObjectURL(issueAttachment.previewUrl);
                                    }
                                    setIssueAttachment(null);
                                  }}
                                  data-testid="button-remove-attachment"
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                              {issueAttachment.previewUrl && (
                                <div className="rounded-md overflow-hidden bg-muted">
                                  {issueAttachment.attachmentType === 'video' ? (
                                    <video
                                      src={issueAttachment.previewUrl}
                                      controls
                                      className="w-full max-h-[200px]"
                                      data-testid="attachment-video-preview"
                                    />
                                  ) : (
                                    <img
                                      src={issueAttachment.previewUrl}
                                      alt="Screenshot preview"
                                      className="w-full max-h-[200px] object-contain"
                                      data-testid="attachment-image-preview"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground">
                            Record your screen or take a screenshot to show us exactly what you're seeing
                          </p>
                        </div>
                        
                        <div className="space-y-2">
                          <Label>Priority</Label>
                          <Select value={issuePriority} onValueChange={setIssuePriority}>
                            <SelectTrigger data-testid="select-issue-priority">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="low">Low</SelectItem>
                              <SelectItem value="medium">Medium</SelectItem>
                              <SelectItem value="high">High</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Button
                          onClick={() => createIssueMutation.mutate()}
                          disabled={!issueTitle.trim() || createIssueMutation.isPending}
                          data-testid="button-create-issue"
                        >
                          {createIssueMutation.isPending ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 mr-2" />
                          )}
                          Report Issue
                        </Button>
                      </>
                    )}
                  </TabsContent>

                  <TabsContent value="comment" className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="commentContent">Your Comment</Label>
                      <Textarea
                        id="commentContent"
                        value={commentContent}
                        onChange={(e) => setCommentContent(e.target.value)}
                        placeholder="Share your thoughts..."
                        rows={4}
                        data-testid="input-comment-content"
                      />
                    </div>
                    <Button
                      onClick={() => createCommentMutation.mutate()}
                      disabled={!commentContent.trim() || createCommentMutation.isPending}
                      data-testid="button-create-comment"
                    >
                      {createCommentMutation.isPending ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4 mr-2" />
                      )}
                      Post Comment
                    </Button>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          )}

          {milestones.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5" />
                  Milestones ({milestones.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {milestones.map((milestone) => (
                    <div key={milestone.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="font-medium">{milestone.title}</p>
                        {milestone.dueDate && (
                          <p className="text-sm text-muted-foreground">
                            Due: {format(new Date(milestone.dueDate), 'MMM d, yyyy')}
                          </p>
                        )}
                      </div>
                      {getStatusBadge(milestone.status)}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {todos.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <ListTodo className="h-5 w-5" />
                    Todos ({todos.filter(t => showArchivedTodos || !t.archived).length})
                  </CardTitle>
                  {visitorInfo && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowArchivedTodos(!showArchivedTodos)}
                        className="text-xs"
                        data-testid="toggle-archived-todos"
                      >
                        {showArchivedTodos ? (
                          <>
                            <EyeOff className="h-3 w-3 mr-1" />
                            Hide Archived
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3 mr-1" />
                            Show Archived ({todos.filter(t => t.archived).length})
                          </>
                        )}
                      </Button>
                      {todos.some(t => t.status === 'completed' && !t.archived) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => archiveTodosMutation.mutate()}
                          disabled={archiveTodosMutation.isPending}
                          className="text-xs"
                          data-testid="archive-completed-todos"
                        >
                          {archiveTodosMutation.isPending ? (
                            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                          ) : (
                            <Archive className="h-3 w-3 mr-1" />
                          )}
                          Archive Completed
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {todos
                    .filter(todo => showArchivedTodos || !todo.archived)
                    .map((todo) => {
                    const dayLabel = getDaysSinceCreation(todo.createdAt);
                    return (
                      <div key={todo.id} className={`flex items-center justify-between p-3 bg-muted/50 rounded-lg ${todo.archived ? 'opacity-60' : ''}`}>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{todo.title}</p>
                          {todo.dueDate && (
                            <p className="text-sm text-muted-foreground">
                              Due: {format(new Date(todo.dueDate), 'MMM d, yyyy')}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {todo.archived && (
                            <Badge variant="outline" className="text-xs">
                              <Archive className="h-3 w-3 mr-1" />
                              Archived
                            </Badge>
                          )}
                          {dayLabel && (
                            <Badge variant="secondary" className="text-xs">
                              {dayLabel}
                            </Badge>
                          )}
                          {getPriorityBadge(todo.priority)}
                          {getStatusBadge(todo.status)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {issues.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5" />
                    Issues ({issues.filter(i => showArchivedIssues || !i.archived).length})
                  </CardTitle>
                  {visitorInfo && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowArchivedIssues(!showArchivedIssues)}
                        className="text-xs"
                        data-testid="toggle-archived-issues"
                      >
                        {showArchivedIssues ? (
                          <>
                            <EyeOff className="h-3 w-3 mr-1" />
                            Hide Archived
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3 mr-1" />
                            Show Archived ({issues.filter(i => i.archived).length})
                          </>
                        )}
                      </Button>
                      {issues.some(i => i.status === 'resolved' && !i.archived) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => archiveIssuesMutation.mutate()}
                          disabled={archiveIssuesMutation.isPending}
                          className="text-xs"
                          data-testid="archive-completed-issues"
                        >
                          {archiveIssuesMutation.isPending ? (
                            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                          ) : (
                            <Archive className="h-3 w-3 mr-1" />
                          )}
                          Archive Resolved
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {issues
                    .filter(issue => showArchivedIssues || !issue.archived)
                    .map((issue) => {
                    const isExpanded = expandedIssues.has(issue.id);
                    const dayLabel = getDaysSinceCreation(issue.createdAt);
                    const hasContent = issue.description || issue.files.length > 0;
                    
                    return (
                      <Collapsible 
                        key={issue.id} 
                        open={isExpanded}
                        onOpenChange={() => toggleIssueExpanded(issue.id)}
                      >
                        <div className={`p-3 bg-muted/50 rounded-lg ${issue.archived ? 'opacity-60' : ''}`}>
                          <CollapsibleTrigger asChild>
                            <div 
                              className={`flex items-center justify-between ${hasContent ? 'cursor-pointer hover:bg-muted/70' : ''} -m-3 p-3 rounded-lg transition-colors`}
                            >
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                {hasContent && (
                                  isExpanded ? (
                                    <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                  )
                                )}
                                <p className="font-medium truncate">{issue.title}</p>
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                {issue.archived && (
                                  <Badge variant="outline" className="text-xs">
                                    <Archive className="h-3 w-3 mr-1" />
                                    Archived
                                  </Badge>
                                )}
                                {dayLabel && (
                                  <Badge variant="secondary" className="text-xs">
                                    {dayLabel}
                                  </Badge>
                                )}
                                {getPriorityBadge(issue.priority)}
                                {getStatusBadge(issue.status)}
                              </div>
                            </div>
                          </CollapsibleTrigger>
                          
                          <CollapsibleContent>
                            <div className="mt-3 pt-3 border-t space-y-3">
                              {issue.createdByVisitorName && (
                                <p className="text-sm text-muted-foreground">
                                  Reported by: <span className="font-medium">{issue.createdByVisitorName}</span>
                                </p>
                              )}
                              
                              {issue.description && (
                                <div>
                                  <p className="text-sm font-medium text-muted-foreground mb-1">Description:</p>
                                  <p className="text-sm whitespace-pre-wrap">{issue.description}</p>
                                </div>
                              )}
                              
                              {issue.files.length > 0 && (
                                <div>
                                  <p className="text-sm font-medium text-muted-foreground mb-2">Attachments:</p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {issue.files.map((file) => {
                                      const isVideo = file.mimeType.startsWith('video/');
                                      const isImage = file.mimeType.startsWith('image/');
                                      const fileUrl = file.objectPath.startsWith('http') 
                                        ? file.objectPath 
                                        : `/api/public/attachments${file.objectPath}`;
                                      
                                      return (
                                        <div key={file.id} className="rounded-lg overflow-hidden border bg-background">
                                          {isImage && (
                                            <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                                              <img 
                                                src={fileUrl} 
                                                alt={file.originalFileName}
                                                className="w-full h-32 object-cover hover:opacity-80 transition-opacity"
                                              />
                                            </a>
                                          )}
                                          {isVideo && (
                                            <div className="relative">
                                              <video 
                                                src={fileUrl}
                                                className="w-full h-32 object-cover"
                                                controls
                                                preload="metadata"
                                              />
                                            </div>
                                          )}
                                          {!isImage && !isVideo && (
                                            <a 
                                              href={fileUrl} 
                                              target="_blank" 
                                              rel="noopener noreferrer"
                                              className="flex items-center gap-2 p-3 hover:bg-muted transition-colors"
                                            >
                                              <FileVideo className="h-8 w-8 text-muted-foreground" />
                                              <div className="flex-1 min-w-0">
                                                <p className="text-sm font-medium truncate">{file.originalFileName}</p>
                                                <p className="text-xs text-muted-foreground">
                                                  {(file.fileSize / 1024).toFixed(1)} KB
                                                </p>
                                              </div>
                                            </a>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          </CollapsibleContent>
                        </div>
                      </Collapsible>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {comments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5" />
                  Comments ({comments.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {comments.map((comment) => (
                    <div key={comment.id} className="p-4 bg-muted/50 rounded-lg">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                          <User className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium text-sm">
                            {comment.authorName}
                            {comment.visitorEmail && (
                              <span className="text-muted-foreground font-normal"> (visitor)</span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {format(new Date(comment.createdAt), 'MMM d, yyyy h:mm a')}
                          </p>
                        </div>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{comment.content}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="text-center text-sm text-muted-foreground py-4">
            <a href="https://dayzero.replit.app" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">
              Powered by Family OS
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
