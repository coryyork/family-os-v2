import React, { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Issue, Team, User } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useLocation, useParams } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowLeft, Bug, AlertCircle, CheckCircle, Clock, CheckCheck, User as UserIcon, Edit, Save, X, MessageCircle, Plus, CheckCircle2 } from "lucide-react";
import IssueActivityFeed from "@/components/issue-activity-feed";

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
  const [newComment, setNewComment] = useState("");
  
  // Todo creation states
  const [showCreateTodo, setShowCreateTodo] = useState(false);
  const [todoTitle, setTodoTitle] = useState("");
  const [todoDescription, setTodoDescription] = useState("");
  const [todoAssigneeId, setTodoAssigneeId] = useState("");

  // Fetch user's teams for sidebar
  const { data: teams } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch issue details
  const { data: issue, isLoading: issueLoading, error: issueError } = useQuery<Issue>({
    queryKey: [`/api/issues/${issueId}`],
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


  // Update issue status mutation
  const updateIssueStatusMutation = useMutation({
    mutationFn: async ({ status }: { status: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { status });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}`] });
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
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}`] });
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
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}`] });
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

  // Update issue team mutation
  const updateIssueTeamMutation = useMutation({
    mutationFn: async ({ teamId }: { teamId: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { teamId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", issue?.teamId, "issues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams"] });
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

  // Update issue description mutation
  const updateIssueDescriptionMutation = useMutation({
    mutationFn: async ({ description }: { description: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { description });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}`] });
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


  // Create todo from issue mutation
  const createTodoMutation = useMutation({
    mutationFn: async (todoData: { title: string; description?: string; assigneeId?: string }) => {
      const res = await apiRequest("POST", `/api/issues/${issueId}/todos`, todoData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/issues/${issueId}/activities`] });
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

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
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
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={issue?.teamId || ""} 
        onTeamChange={() => {}}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {}} 
          teams={teams || []}
          selectedTeamId={issue?.teamId || ""}
          onTeamChange={() => {}}
        />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Header with back button */}
            <div className="flex items-center gap-4">
              <Button 
                variant="outline" 
                onClick={() => setLocation("/issues")}
                className="flex items-center gap-2"
                data-testid="button-back-to-issues"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Issues
              </Button>
              <div className="flex items-center gap-2">
                {getStatusIcon(issue?.status || "open")}
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
                  {issue?.title}
                </h1>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Main Content */}
              <div className="lg:col-span-2 space-y-6">
                {/* Description */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                      <Bug className="h-5 w-5 text-red-400" />
                      Description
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
                            data-testid="button-cancel-edit-description"
                          >
                            <X className="h-4 w-4 mr-2" />
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div 
                        className="text-gray-700 dark:text-gray-300 leading-relaxed cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 p-2 rounded transition-colors min-h-20 flex items-center"
                        onClick={handleStartEditDescription}
                        data-testid="text-issue-description"
                      >
                        {issue?.description || (
                          <span className="text-gray-400 italic">Click to add description...</span>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Activity Timeline */}
                <IssueActivityFeed issueId={issueId!} />
              </div>

              {/* Sidebar */}
              <div className="space-y-6">
                {/* Issue Properties */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Issue Properties</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Priority */}
                    <div>
                      <h3 className="font-medium text-foreground mb-2">Level</h3>
                      <Select 
                        value={issue?.priority || "3"} 
                        onValueChange={(priority) => 
                          updateIssuePriorityMutation.mutate({ priority })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">Level 1 (Lowest)</SelectItem>
                          <SelectItem value="2">Level 2</SelectItem>
                          <SelectItem value="3">Level 3</SelectItem>
                          <SelectItem value="4">Level 4</SelectItem>
                          <SelectItem value="5">Level 5 (Highest)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Status */}
                    <div>
                      <h3 className="font-medium text-foreground mb-2">Status</h3>
                      <Select 
                        value={issue?.status || "open"}
                        onValueChange={(value) => updateIssueStatusMutation.mutate({ status: value })}
                      >
                        <SelectTrigger data-testid="select-issue-status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="resolved">Resolved</SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Assignee */}
                    <div>
                      <h3 className="font-medium text-foreground mb-2">Assignee</h3>
                      <Select 
                        value={issue?.assigneeId || "unassigned"}
                        onValueChange={(value) => updateIssueAssigneeMutation.mutate({ 
                          assigneeId: value === "unassigned" ? null : value 
                        })}
                      >
                        <SelectTrigger data-testid="select-issue-assignee">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">Unassigned</SelectItem>
                          {teamMembers?.map(member => (
                            <SelectItem key={member.id} value={member.id}>
                              <div className="flex items-center gap-2">
                                <Avatar className="h-5 w-5">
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

                    {/* Team */}
                    <div>
                      <h3 className="font-medium text-foreground mb-2">Team</h3>
                      <Select 
                        value={issue?.teamId || ""}
                        onValueChange={(teamId) => updateIssueTeamMutation.mutate({ teamId })}
                      >
                        <SelectTrigger data-testid="select-issue-team">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {teams?.map(team => (
                            <SelectItem key={team.id} value={team.id}>
                              {team.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <Separator />

                    {/* Create Todo */}
                    <div>
                      <h3 className="font-medium text-foreground mb-2">Actions</h3>
                      {!showCreateTodo ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setShowCreateTodo(true)}
                          className="w-full"
                          data-testid="button-create-todo"
                        >
                          <CheckCircle2 className="h-4 w-4 mr-2" />
                          Create Todo from Issue
                        </Button>
                      ) : (
                        <div className="space-y-3 p-3 border rounded-lg">
                          <div>
                            <label className="text-sm font-medium mb-1 block">Todo Title</label>
                            <Textarea
                              value={todoTitle}
                              onChange={(e) => setTodoTitle(e.target.value)}
                              placeholder="Enter todo title..."
                              className="min-h-[60px]"
                              data-testid="input-todo-title"
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium mb-1 block">Description (Optional)</label>
                            <Textarea
                              value={todoDescription}
                              onChange={(e) => setTodoDescription(e.target.value)}
                              placeholder="Enter todo description..."
                              className="min-h-[60px]"
                              data-testid="input-todo-description"
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium mb-1 block">Assignee</label>
                            <Select 
                              value={todoAssigneeId || user?.id || ""}
                              onValueChange={setTodoAssigneeId}
                            >
                              <SelectTrigger data-testid="select-todo-assignee">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={user?.id || ""}>
                                  <div className="flex items-center gap-2">
                                    <Avatar className="h-5 w-5">
                                      <AvatarFallback className="text-xs">
                                        {getUserInitials(user?.name || "Me")}
                                      </AvatarFallback>
                                    </Avatar>
                                    {user?.name} (Me)
                                  </div>
                                </SelectItem>
                                {teamMembers?.filter(member => member.id !== user?.id).map(member => (
                                  <SelectItem key={member.id} value={member.id}>
                                    <div className="flex items-center gap-2">
                                      <Avatar className="h-5 w-5">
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
                          <div className="flex gap-2">
                            <Button
                              onClick={() => {
                                if (todoTitle.trim()) {
                                  createTodoMutation.mutate({
                                    title: todoTitle,
                                    description: todoDescription || undefined,
                                    assigneeId: todoAssigneeId || user?.id
                                  });
                                }
                              }}
                              disabled={!todoTitle.trim() || createTodoMutation.isPending}
                              size="sm"
                              data-testid="button-submit-todo"
                            >
                              {createTodoMutation.isPending ? "Creating..." : "Create Todo"}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setShowCreateTodo(false);
                                setTodoTitle("");
                                setTodoDescription("");
                                setTodoAssigneeId("");
                              }}
                              data-testid="button-cancel-todo"
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    <Separator />

                    {/* Created date */}
                    <div>
                      <h3 className="font-medium text-foreground mb-2">Created</h3>
                      <p className="text-muted-foreground text-sm">
                        {issue?.createdAt ? new Date(issue.createdAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long', 
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        }) : 'Unknown'}
                      </p>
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