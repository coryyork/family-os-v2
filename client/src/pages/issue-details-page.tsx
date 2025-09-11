import React, { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Issue, Team, User, IssueFile } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useLocation, useParams } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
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
  Calendar,
  Download,
  FileText,
  MoreVertical,
  Paperclip,
  Trash2,
  Upload
} from "lucide-react";
import { format } from "date-fns";
import IssueActivityFeed from "@/components/issue-activity-feed";
import { ObjectUploader } from "@/components/ObjectUploader";

interface IssueWithDetails extends Issue {
  assignee?: User;
  reporter?: User;
  updatedAt?: string;
}

export default function IssueDetailsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const params = useParams();
  
  // Manual extraction since useParams() might not be working consistently
  const issueId = params.issueId || location.split('/').pop();
  
  // Edit states
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editedDescription, setEditedDescription] = useState("");
  
  // Todo creation states
  const [showCreateTodo, setShowCreateTodo] = useState(false);
  const [todoTitle, setTodoTitle] = useState("");
  const [todoDescription, setTodoDescription] = useState("");
  const [todoAssigneeId, setTodoAssigneeId] = useState("");

  // File upload state
  const [isUploadingFile, setIsUploadingFile] = useState(false);

  // Fetch user's teams for sidebar
  const { data: teams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      setIsEditingDescription(false);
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

  // Create todo from issue mutation
  const createTodoMutation = useMutation({
    mutationFn: async (todoData: { title: string; description?: string; assigneeId?: string }) => {
      const res = await apiRequest("POST", `/api/issues/${issueId}/todos`, todoData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issues", issueId, "activities"] });
      setShowCreateTodo(false);
      setTodoTitle("");
      setTodoDescription("");
      setTodoAssigneeId("");
      toast({
        title: "Success",
        description: "Todo created successfully from this issue",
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
        return "Level 3";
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
    const assignee = teamMembers?.find(member => member.id === assigneeId);
    return assignee?.name || "Unknown";
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  // Helper functions for file upload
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

  // Description edit handlers
  const handleStartEditDescription = () => {
    setEditedDescription(issue?.description || "");
    setIsEditingDescription(true);
  };

  const handleSaveDescription = () => {
    if (editedDescription.trim() !== (issue?.description || "")) {
      updateIssueDescriptionMutation.mutate({ description: editedDescription.trim() });
    } else {
      setIsEditingDescription(false);
    }
  };

  const handleCancelEditDescription = () => {
    setEditedDescription("");
    setIsEditingDescription(false);
  };

  const handleCreateTodo = () => {
    if (!todoTitle.trim()) return;
    
    createTodoMutation.mutate({
      title: todoTitle.trim(),
      description: todoDescription.trim() || undefined,
      assigneeId: todoAssigneeId || undefined,
    });
  };

  if (issueLoading) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-muted-foreground">Loading issue...</div>
        </div>
      </div>
    );
  }

  if (issueError) {
    console.error("Issue fetch error:", issueError);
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

  if (!issue && !issueLoading) {
    return (
      <div className="flex h-screen overflow-hidden bg-background">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <Bug className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-card-foreground mb-2">Issue Not Found</h2>
            <p className="text-muted-foreground mb-4">The issue you're looking for doesn't exist.</p>
            <Button onClick={() => setLocation("/issues")}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Issues
            </Button>
          </div>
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
          onNewItem={() => setLocation(`/todos?new=1&issueId=${issueId}`)} 
          teams={[]}
          selectedTeamId=""
          onTeamChange={() => {}}
        />
        <main className="flex-1 overflow-auto p-6">
          <div className="space-y-6" data-testid="issue-details-page">
            {/* Header */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-sm">
              {/* Navigation */}
              <div className="mb-6">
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
              </div>

              {/* Issue Title */}
              <div className="mb-6">
                <div className="flex items-start gap-3 mb-2">
                  <Bug className="h-8 w-8 text-red-500 mt-1" />
                  <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100" data-testid="text-issue-title">
                    {issue?.title || 'Unknown Issue'}
                  </h1>
                </div>
                {issue?.description && (
                  <p className="text-gray-600 dark:text-gray-400 text-lg leading-relaxed line-clamp-2 ml-11">
                    {issue?.description}
                  </p>
                )}
              </div>

              {/* Issue Metadata */}
              <div className="flex flex-wrap items-center gap-6 ml-11">
                {/* Status Badge */}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Status:</span>
                  <Select 
                    value={issue?.status || 'open'} 
                    onValueChange={(value) => updateIssueStatusMutation.mutate({ status: value })}
                    disabled={updateIssueStatusMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-44 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-status-trigger"
                    >
                      <SelectValue>
                        <div className="flex items-center gap-2">
                          {getStatusIcon(issue.status)}
                          <span className="font-medium">
                            {formatStatus(issue.status)}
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

                {/* Priority Badge */}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Priority:</span>
                  <Select 
                    value={issue?.priority || '3'} 
                    onValueChange={(value) => updateIssuePriorityMutation.mutate({ priority: value })}
                    disabled={updateIssuePriorityMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-44 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-priority-trigger"
                    >
                      <SelectValue>
                        <Badge variant={getLevelBadgeVariant(issue.priority || '3')} className="font-medium">
                          {getLevelLabel(issue.priority || '3')}
                        </Badge>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5" data-testid="select-priority-5">
                        <Badge variant="destructive" className="font-medium">Level 5 (Highest)</Badge>
                      </SelectItem>
                      <SelectItem value="4" data-testid="select-priority-4">
                        <Badge variant="default" className="font-medium">Level 4</Badge>
                      </SelectItem>
                      <SelectItem value="3" data-testid="select-priority-3">
                        <Badge variant="secondary" className="font-medium">Level 3</Badge>
                      </SelectItem>
                      <SelectItem value="2" data-testid="select-priority-2">
                        <Badge variant="outline" className="font-medium">Level 2</Badge>
                      </SelectItem>
                      <SelectItem value="1" data-testid="select-priority-1">
                        <Badge variant="outline" className="font-medium">Level 1 (Lowest)</Badge>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Assignee */}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Assignee:</span>
                  <Select 
                    value={issue?.assigneeId || "unassigned"} 
                    onValueChange={(value) => updateIssueAssigneeMutation.mutate({ 
                      assigneeId: value === "unassigned" ? null : value 
                    })}
                    disabled={updateIssueAssigneeMutation.isPending}
                  >
                    <SelectTrigger 
                      className="w-48 h-10 font-medium border-2 shadow-sm"
                      data-testid="select-assignee-trigger"
                    >
                      <SelectValue>
                        <div className="flex items-center gap-2">
                          {issue?.assigneeId ? (
                            <>
                              <Avatar className="h-6 w-6">
                                <AvatarImage src={issue?.assigneeId ? `/api/avatar/${issue.assigneeId}` : undefined} alt={getAssigneeName(issue?.assigneeId)} />
                                <AvatarFallback className="text-xs">
                                  {getUserInitials(getAssigneeName(issue?.assigneeId))}
                                </AvatarFallback>
                              </Avatar>
                              <span className="font-medium">{getAssigneeName(issue?.assigneeId)}</span>
                            </>
                          ) : (
                            <>
                              <UserIcon className="h-4 w-4" />
                              <span className="font-medium">Unassigned</span>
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
                            <Avatar className="h-6 w-6">
                              <AvatarImage src={`/api/avatar/${member.id}`} alt={member.name} />
                              <AvatarFallback className="text-xs">
                                {getUserInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                            {member.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Created Date */}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Created:</span>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-gray-500" />
                    <span className="text-sm text-gray-700 dark:text-gray-300" data-testid="text-created-date">
                      {issue?.createdAt ? format(new Date(issue.createdAt), 'MMM d, yyyy') : 'Unknown'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Two Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column - Description and Activity */}
              <div className="lg:col-span-2 space-y-6">
                {/* Description */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <Bug className="h-5 w-5 text-red-500" />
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
                          placeholder="Enter issue description..."
                          className="min-h-32"
                          data-testid="textarea-edit-description"
                        />
                        <div className="flex gap-2">
                          <Button 
                            onClick={handleSaveDescription} 
                            disabled={updateIssueDescriptionMutation.isPending}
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
                        <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed" data-testid="text-issue-description">
                          {issue?.description || "No detailed description provided. Click the edit button to add more details about this issue."}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Activity Feed */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageCircle className="h-5 w-5 text-blue-500" />
                      Activity
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <IssueActivityFeed issueId={issueId!} />
                  </CardContent>
                </Card>
              </div>

              {/* Right Column - Sidebar */}
              <div className="space-y-6">
                {/* Quick Actions */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Plus className="h-5 w-5 text-green-500" />
                      Quick Actions
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {!showCreateTodo ? (
                      <Button 
                        onClick={() => setShowCreateTodo(true)} 
                        className="w-full"
                        data-testid="button-create-todo"
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Create Todo from Issue
                      </Button>
                    ) : (
                      <div className="space-y-3">
                        <div>
                          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Todo Title</label>
                          <input
                            type="text"
                            value={todoTitle}
                            onChange={(e) => setTodoTitle(e.target.value)}
                            placeholder="Enter todo title..."
                            className="w-full mt-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                            data-testid="input-todo-title"
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Description (Optional)</label>
                          <Textarea
                            value={todoDescription}
                            onChange={(e) => setTodoDescription(e.target.value)}
                            placeholder="Enter todo description..."
                            className="w-full mt-1"
                            rows={2}
                            data-testid="textarea-todo-description"
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Assignee</label>
                          <Select value={todoAssigneeId} onValueChange={setTodoAssigneeId}>
                            <SelectTrigger className="w-full mt-1" data-testid="select-todo-assignee">
                              <SelectValue placeholder="Select assignee" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="">Unassigned</SelectItem>
                              {teamMembers?.map((member) => (
                                <SelectItem key={member.id} value={member.id}>
                                  {member.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex gap-2">
                          <Button 
                            onClick={handleCreateTodo} 
                            disabled={!todoTitle.trim() || createTodoMutation.isPending}
                            className="flex-1"
                            data-testid="button-save-todo"
                          >
                            <CheckCircle2 className="h-4 w-4 mr-2" />
                            Create
                          </Button>
                          <Button 
                            variant="outline" 
                            onClick={() => {
                              setShowCreateTodo(false);
                              setTodoTitle("");
                              setTodoDescription("");
                              setTodoAssigneeId("");
                            }}
                            data-testid="button-cancel-todo"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Files */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <Paperclip className="h-5 w-5 text-indigo-500" />
                      Files
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* File Upload */}
                    <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-4">
                      <ObjectUploader
                        onGetUploadParameters={getUploadParameters}
                        onUploadComplete={handleFileUploadComplete}
                        restrictions={{
                          maxFileSize: 50 * 1024 * 1024, // 50MB
                          maxNumberOfFiles: 10,
                        }}
                        uppy={{
                          autoProceed: false,
                          allowMultipleUploadBatches: true,
                        }}
                        dashboard={{
                          inline: true,
                          height: 200,
                          hideUploadButton: false,
                          hideCancelButton: false,
                          hideRetryButton: false,
                          hidePauseResumeButton: false,
                          showSelectedFiles: true,
                          showRemoveButtonAfterComplete: true,
                          note: 'Upload files related to this issue',
                        }}
                      />
                    </div>

                    {/* Uploaded Files List */}
                    {issueFiles && issueFiles.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          Uploaded Files ({issueFiles.length})
                        </h4>
                        <ScrollArea className="max-h-64">
                          <div className="space-y-2">
                            {issueFiles.map((file) => (
                              <div 
                                key={file.id} 
                                className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700"
                                data-testid={`file-item-${file.id}`}
                              >
                                <FileText className="h-5 w-5 text-blue-500 flex-shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                                    {file.originalFileName}
                                  </p>
                                  <p className="text-xs text-gray-500 dark:text-gray-400">
                                    {(file.fileSize / 1024 / 1024).toFixed(2)} MB • {file.uploadedBy.name} • {file.createdAt ? format(new Date(file.createdAt), 'MMM d, yyyy') : 'Unknown'}
                                  </p>
                                </div>
                                <div className="flex gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => window.open(`/objects${file.objectPath}`, '_blank')}
                                    data-testid={`button-download-${file.id}`}
                                  >
                                    <Download className="h-4 w-4" />
                                  </Button>
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button variant="ghost" size="sm" data-testid={`button-file-menu-${file.id}`}>
                                        <MoreVertical className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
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
                                </div>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      </div>
                    )}
                  </CardContent>
                </Card>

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
                            <AvatarImage src={issue?.reporter?.id ? `/api/avatar/${issue.reporter.id}` : undefined} alt={issue?.reporter?.name} />
                            <AvatarFallback className="text-xs">
                              {issue?.reporter ? getUserInitials(issue.reporter.name) : 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-gray-900 dark:text-gray-100" data-testid="text-reporter">
                            {issue?.reporter?.name || 'Unknown'}
                          </span>
                        </div>
                      </div>
                      <div>
                        <label className="font-medium text-gray-600 dark:text-gray-400">Created</label>
                        <p className="text-gray-900 dark:text-gray-100 mt-1" data-testid="text-created-full">
                          {issue?.createdAt ? format(new Date(issue.createdAt), 'MMM d, yyyy h:mm a') : 'Unknown'}
                        </p>
                      </div>
                      {issue?.updatedAt && (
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
    </div>
  );
}