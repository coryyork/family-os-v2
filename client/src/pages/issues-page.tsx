import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Issue, InsertIssue, Team, User, Project } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Bug, Plus, AlertCircle, CheckCircle, Clock, Search, Filter, User as UserIcon } from "lucide-react";

const createIssueSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  priority: z.enum(["low", "medium", "high", "critical"]),
  assigneeId: z.string().optional(),
  projectId: z.string().optional(),
});

type CreateIssueFormData = z.infer<typeof createIssueSchema>;

export default function IssuesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");

  // Fetch user's teams for sidebar
  const { data: teams, isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ["/api/teams"],
  });

  // Fetch issues for selected team
  const { data: issues, isLoading: issuesLoading } = useQuery<Issue[]>({
    queryKey: ["/api/teams", selectedTeamId, "issues"],
    enabled: !!selectedTeamId,
  });

  // Fetch team members for assignee selection
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamId, "members"],
    enabled: !!selectedTeamId,
  });

  // Fetch team projects for project selection
  const { data: teamProjects } = useQuery<Project[]>({
    queryKey: ["/api/teams", selectedTeamId, "projects"],
    enabled: !!selectedTeamId,
  });

  // Auto-select first team if available
  if (teams?.length && !selectedTeamId) {
    setSelectedTeamId(teams[0].id);
  }

  const createIssueForm = useForm<CreateIssueFormData>({
    resolver: zodResolver(createIssueSchema),
    defaultValues: {
      title: "",
      description: "",
      priority: "medium",
      assigneeId: "unassigned",
      projectId: "no-project",
    },
  });

  const createIssueMutation = useMutation({
    mutationFn: async (data: CreateIssueFormData) => {
      const issueData = {
        ...data,
        teamId: selectedTeamId,
        reporterId: user?.id,
        assigneeId: data.assigneeId === "unassigned" ? undefined : data.assigneeId,
        projectId: data.projectId === "no-project" ? undefined : data.projectId,
      };
      const res = await apiRequest("POST", "/api/issues", issueData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      setShowCreateDialog(false);
      createIssueForm.reset();
      toast({
        title: "Success",
        description: "Issue created successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to create issue",
        variant: "destructive",
      });
    },
  });

  // Filter issues based on search and filters
  const filteredIssues = issues?.filter(issue => {
    const matchesSearch = issue.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (issue.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || issue.status === statusFilter;
    const matchesPriority = priorityFilter === "all" || issue.priority === priorityFilter;
    
    return matchesSearch && matchesStatus && matchesPriority;
  }) || [];

  const getPriorityBadgeVariant = (priority: string) => {
    switch (priority) {
      case "critical":
        return "destructive" as const;
      case "high":
        return "default" as const;
      case "medium":
        return "secondary" as const;
      default:
        return "outline" as const;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "open":
        return <AlertCircle className="h-4 w-4" />;
      case "in_progress":
        return <Clock className="h-4 w-4" />;
      case "resolved":
        return <CheckCircle className="h-4 w-4" />;
      default:
        return <Bug className="h-4 w-4" />;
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

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar 
        user={user} 
        teams={teams || []} 
        selectedTeamId={selectedTeamId} 
        onTeamChange={setSelectedTeamId}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header onNewItem={() => setShowCreateDialog(true)} />
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Issues</h1>
                <p className="text-muted-foreground mt-1 text-sm sm:text-base">
                  Track and manage team issues
                </p>
              </div>
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
                <div className="flex items-center space-x-2 text-muted-foreground">
                  <Bug className="h-5 w-5" />
                  <span className="text-sm font-medium">
                    {filteredIssues.length} issue{filteredIssues.length !== 1 ? 's' : ''}
                  </span>
                </div>
                
                <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-create-issue">
                      <Plus className="h-4 w-4 mr-2" />
                      New Issue
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Create New Issue</DialogTitle>
                      <DialogDescription>
                        Report a new issue for your team to track and resolve.
                      </DialogDescription>
                    </DialogHeader>
                    <Form {...createIssueForm}>
                      <form onSubmit={createIssueForm.handleSubmit((data) => createIssueMutation.mutate(data))} className="space-y-4">
                        <FormField
                          control={createIssueForm.control}
                          name="title"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Title</FormLabel>
                              <FormControl>
                                <Input placeholder="Enter issue title" {...field} data-testid="input-issue-title" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={createIssueForm.control}
                          name="description"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Description</FormLabel>
                              <FormControl>
                                <Textarea 
                                  placeholder="Describe the issue in detail"
                                  className="resize-none"
                                  rows={3}
                                  {...field}
                                  data-testid="textarea-issue-description"
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={createIssueForm.control}
                          name="priority"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Priority</FormLabel>
                              <FormControl>
                                <Select onValueChange={field.onChange} value={field.value}>
                                  <SelectTrigger data-testid="select-issue-priority">
                                    <SelectValue placeholder="Select priority" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="low">Low</SelectItem>
                                    <SelectItem value="medium">Medium</SelectItem>
                                    <SelectItem value="high">High</SelectItem>
                                    <SelectItem value="critical">Critical</SelectItem>
                                  </SelectContent>
                                </Select>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={createIssueForm.control}
                          name="assigneeId"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Assignee (Optional)</FormLabel>
                              <FormControl>
                                <Select onValueChange={field.onChange} value={field.value}>
                                  <SelectTrigger data-testid="select-issue-assignee">
                                    <SelectValue placeholder="Select assignee" />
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
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={createIssueForm.control}
                          name="projectId"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Project (Optional)</FormLabel>
                              <FormControl>
                                <Select onValueChange={field.onChange} value={field.value}>
                                  <SelectTrigger data-testid="select-issue-project">
                                    <SelectValue placeholder="Select project" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="no-project">No Project</SelectItem>
                                    {teamProjects?.map((project) => (
                                      <SelectItem key={project.id} value={project.id}>
                                        {project.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <div className="flex gap-3">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowCreateDialog(false)}
                            className="flex-1"
                            data-testid="button-cancel-issue"
                          >
                            Cancel
                          </Button>
                          <Button type="submit" className="flex-1" disabled={createIssueMutation.isPending} data-testid="button-submit-issue">
                            Create Issue
                          </Button>
                        </div>
                      </form>
                    </Form>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            {/* Search and Filters */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search issues..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                  data-testid="input-search-issues"
                />
              </div>
              <div className="flex gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-32" data-testid="select-status-filter">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="w-32" data-testid="select-priority-filter">
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Priority</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Issues List */}
            {issuesLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-muted-foreground">Loading issues...</div>
              </div>
            ) : filteredIssues.length > 0 ? (
              <div className="space-y-4">
                {filteredIssues.map((issue) => (
                  <Card key={issue.id} className="hover:shadow-md transition-shadow" data-testid={`card-issue-${issue.id}`}>
                    <CardContent className="p-4 sm:p-6">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="flex-1 space-y-3">
                          <div className="flex items-center gap-3">
                            {getStatusIcon(issue.status || "open")}
                            <h3 className="font-semibold text-foreground text-lg">{issue.title}</h3>
                            <Badge variant={getPriorityBadgeVariant(issue.priority || "medium")}>
                              {issue.priority}
                            </Badge>
                          </div>
                          
                          {issue.description && (
                            <p className="text-muted-foreground text-sm leading-relaxed">
                              {issue.description}
                            </p>
                          )}
                          
                          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <span className="font-medium">Status:</span>
                              <span>{formatStatus(issue.status || "open")}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <UserIcon className="h-4 w-4" />
                              <span>{getAssigneeName(issue.assigneeId || null)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium">Project:</span>
                              <span>{getProjectName(issue.projectId || null)}</span>
                            </div>
                            {issue.createdAt && (
                              <div className="flex items-center gap-2">
                                <span className="font-medium">Created:</span>
                                <span>{new Date(issue.createdAt).toLocaleDateString()}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-3">
                          <Button variant="outline" size="sm" data-testid={`button-edit-issue-${issue.id}`}>
                            Edit
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="text-center py-12">
                  <Bug className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No issues found</h3>
                  <p className="text-muted-foreground mb-4">
                    {searchQuery || statusFilter !== "all" || priorityFilter !== "all" 
                      ? "No issues match your current filters. Try adjusting your search criteria."
                      : "Great! This team has no open issues. Create one if you encounter any problems."
                    }
                  </p>
                  {(!searchQuery && statusFilter === "all" && priorityFilter === "all") && (
                    <Button onClick={() => setShowCreateDialog(true)} data-testid="button-create-first-issue">
                      <Plus className="h-4 w-4 mr-2" />
                      Create First Issue
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}