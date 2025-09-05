import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Issue, Team, User, Project } from "@shared/schema";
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
import { ArrowLeft, Bug, AlertCircle, CheckCircle, Clock, CheckCheck, User as UserIcon } from "lucide-react";

export default function IssueDetailsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const params = useParams();
  
  // Manual extraction since useParams() might not be working consistently
  const issueId = params.issueId || location.split('/').pop();
  
  console.log("IssueDetailsPage - location:", location);
  console.log("IssueDetailsPage - params:", params);
  console.log("IssueDetailsPage - issueId:", issueId);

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

  // Fetch team projects for project info
  const { data: teamProjects } = useQuery<Project[]>({
    queryKey: ["/api/teams", issue?.teamId, "projects"],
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

  const getPriorityBadgeVariant = (priority: string) => {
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

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case "5":
        return "Priority 5 (Highest)";
      case "4":
        return "Priority 4";
      case "3":
        return "Priority 3";
      case "2":
        return "Priority 2";
      case "1":
        return "Priority 1 (Lowest)";
      default:
        return "Priority 3";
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

  const getProjectName = (projectId: string | null) => {
    if (!projectId) return "No Project";
    const project = teamProjects?.find(proj => proj.id === projectId);
    return project?.name || "Unknown Project";
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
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
        selectedTeamId={issue.teamId} 
        onTeamChange={() => {}}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header 
          onNewItem={() => {}} 
          teams={teams || []}
          selectedTeamId={issue.teamId}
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
                {getStatusIcon(issue.status || "open")}
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
                  {issue.title}
                </h1>
              </div>
            </div>

            {/* Issue Details Card */}
            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <CardTitle className="flex items-center gap-2">
                    Issue Details
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <Select 
                      value={issue.priority || "3"} 
                      onValueChange={(priority) => 
                        updateIssuePriorityMutation.mutate({ priority })
                      }
                    >
                      <SelectTrigger className="w-auto h-auto p-0 border-0 bg-transparent hover:bg-muted/50 focus:ring-0">
                        <Badge 
                          variant={getPriorityBadgeVariant(issue.priority || "3")}
                          className="cursor-pointer hover:bg-opacity-80 transition-colors"
                        >
                          {getPriorityLabel(issue.priority || "3")}
                        </Badge>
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
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Description */}
                {issue.description && (
                  <div>
                    <h3 className="font-medium text-foreground mb-2">Description</h3>
                    <p className="text-muted-foreground leading-relaxed">
                      {issue.description}
                    </p>
                  </div>
                )}

                {/* Status, Assignee, Project Info */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <div>
                    <h3 className="font-medium text-foreground mb-2">Status</h3>
                    <Select 
                      value={issue.status || "open"}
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

                  <div>
                    <h3 className="font-medium text-foreground mb-2">Assignee</h3>
                    <Select 
                      value={issue.assigneeId || "unassigned"}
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

                  <div>
                    <h3 className="font-medium text-foreground mb-2">Project</h3>
                    <p className="text-muted-foreground">
                      {getProjectName(issue.projectId || null)}
                    </p>
                  </div>
                </div>

                {/* Created date */}
                <div>
                  <h3 className="font-medium text-foreground mb-2">Created</h3>
                  <p className="text-muted-foreground">
                    {issue.createdAt ? new Date(issue.createdAt).toLocaleDateString('en-US', {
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
        </main>
      </div>
    </div>
  );
}