import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Issue, InsertIssue, Team, User, Goal } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useTeam } from "@/contexts/team-context";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Bug, Plus, AlertCircle, CheckCircle, Clock, Search, Filter, User as UserIcon, CheckCheck, Eye, ArrowRight, Undo2, Users, Merge, Building2, Calendar, TrendingDown, TrendingUp, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Timer, MessageSquare, Settings } from "lucide-react";
import { InlineIssueUpdates } from "@/components/issues/inline-issue-updates";
import { useLocation } from "wouter";
import { differenceInDays } from "date-fns";
import { CombineIssuesDialog } from "@/components/combine-issues-dialog";
import { TeamIssueSettingsDialog } from "@/components/issues/team-issue-settings-dialog";
import { IssueRaciSummary } from "@/components/issues/raci-summary";

const createIssueSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  priority: z.enum(["1", "2", "3", "4", "5"]).optional(),
  assigneeId: z.string().optional(),
  goalId: z.string().optional(),
  issueType: z.enum(["short_term", "long_term"]),
});

type CreateIssueFormData = z.infer<typeof createIssueSchema>;

interface PriorityBreakdown {
  priority: string;
  avgDays: number;
  count: number;
}

interface ActivePriorityBreakdown {
  priority: string;
  count: number;
}

interface QuarterlyStats {
  quarter: number;
  year: number;
  avgDaysOpen: number;
  totalResolved: number;
  priorityBreakdown: PriorityBreakdown[];
}

interface StatusBreakdown {
  status: string;
  count: number;
}

interface IssueStats {
  quarterlyStats: QuarterlyStats[];
  currentQuarter: number;
  currentYear: number;
  currentQuarterIndex: number;
  daysLeftInQuarter: number;
  activePriorityBreakdown: ActivePriorityBreakdown[];
  totalActive: number;
  statusBreakdown: StatusBreakdown[];
}

export default function IssuesPage({ embedded = false, teamId: propTeamId }: { embedded?: boolean; teamId?: string } = {}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { selectedTeamId: ctxTeamId, teams, teamsLoading, handleTeamChange } = useTeam();
  const selectedTeamId = propTeamId || ctxTeamId;
  const [quickIssueTitle, setQuickIssueTitle] = useState<string>("");
  const [quickIssueAssignee, setQuickIssueAssignee] = useState<string>("unassigned");
  const [quickIssuePriority, setQuickIssuePriority] = useState<string>("");
  const [quickIssueType, setQuickIssueType] = useState<string>("short_term");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [issueTypeFilter, setIssueTypeFilter] = useState<string>("short_term");
  const [sortBy, setSortBy] = useState<string>("level-high-to-low");
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [showCreateDialog, setShowCreateDialog] = useState<boolean>(false);
  const [delegateDialogOpen, setDelegateDialogOpen] = useState<boolean>(false);
  const [selectedIssueForDelegation, setSelectedIssueForDelegation] = useState<Issue | null>(null);
  const [selectedTargetTeam, setSelectedTargetTeam] = useState<string>("");
  const [combineDialogOpen, setCombineDialogOpen] = useState<boolean>(false);
  const [selectedIssueForCombine, setSelectedIssueForCombine] = useState<Issue | null>(null);
  const [settingsDialogOpen, setSettingsDialogOpen] = useState<boolean>(false);
  const [selectedQuarterIndex, setSelectedQuarterIndex] = useState<number>(0);
  const [groupBy, setGroupBy] = useState<string>("none");
  const [expandedUpdateIssueIds, setExpandedUpdateIssueIds] = useState<Set<string>>(new Set());
  const toggleIssueUpdatesExpanded = (issueId: string) => {
    setExpandedUpdateIssueIds(prev => {
      const next = new Set(prev);
      if (next.has(issueId)) next.delete(issueId);
      else next.add(issueId);
      return next;
    });
  };
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [selectedPeopleFilter, setSelectedPeopleFilter] = useState<Set<string>>(new Set());
  const [page, setPage] = useState<number>(0);
  const PAGE_SIZE = 100;
  const quickIssueInputRef = useRef<HTMLInputElement>(null);
  const issuesListRef = useRef<HTMLDivElement>(null);

  // Whenever a filter, sort, archived view, or selected team changes, jump
  // back to the first page so the user doesn't end up stranded on a now-empty
  // page after narrowing or switching context.
  useEffect(() => {
    setPage(0);
  }, [
    selectedTeamId,
    searchQuery,
    statusFilter,
    priorityFilter,
    issueTypeFilter,
    sortBy,
    showArchived,
    selectedPeopleFilter,
  ]);

  const togglePersonFilter = (personId: string) => {
    setSelectedPeopleFilter(prev => {
      const next = new Set(prev);
      if (next.has(personId)) {
        next.delete(personId);
      } else {
        next.add(personId);
      }
      return next;
    });
  };

  const clearPeopleFilter = () => {
    setSelectedPeopleFilter(new Set());
  };

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };


  // Build the server-side filter params from current UI state so the API can
  // narrow the list down before sending it to the client (important for orgs
  // with thousands of issues). Status count cards still come from the
  // separate /issues/stats endpoint which always returns org-wide totals.
  const issuesQueryParams = (() => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    if (showArchived) {
      params.set("archived", "true");
    } else {
      params.set("archived", "false");
      // statusFilter only makes sense in the non-archived view; the archived
      // view shows everything regardless of status.
      if (statusFilter && statusFilter !== "all") params.set("status", statusFilter);
    }
    if (priorityFilter && priorityFilter !== "all") params.set("priority", priorityFilter);
    if (issueTypeFilter && issueTypeFilter !== "all") params.set("issueType", issueTypeFilter);
    if (selectedPeopleFilter.size > 0) {
      params.set("assigneeIds", Array.from(selectedPeopleFilter).join(","));
    }
    if (sortBy) params.set("sortBy", sortBy);
    // Page through results instead of pulling everything: the server caps
    // limit at 2000 anyway, so the All Teams view on a multi-thousand-issue
    // org needs pagination to access the tail.
    params.set("limit", String(PAGE_SIZE));
    params.set("offset", String(page * PAGE_SIZE));
    return params.toString();
  })();

  // Fetch issues for selected team (server-filtered + server-sorted)
  const { data: issues, isLoading: issuesLoading } = useQuery<Issue[]>({
    queryKey: ["/api/teams", selectedTeamId, "issues", issuesQueryParams],
    queryFn: async () => {
      const res = await fetch(
        `/api/teams/${selectedTeamId}/issues?${issuesQueryParams}`,
        { credentials: "include" },
      );
      if (!res.ok) throw new Error("Failed to load issues");
      return res.json();
    },
    enabled: !!selectedTeamId,
  });

  // Fetch delegated issues (sent to other teams)
  const { data: delegatedIssues } = useQuery<Issue[]>({
    queryKey: ["/api/teams", selectedTeamId, "delegated-issues"],
    enabled: !!selectedTeamId,
  });

  // Fetch received issues (from other teams)
  const { data: receivedIssues } = useQuery<Issue[]>({
    queryKey: ["/api/teams", selectedTeamId, "received-issues"],
    enabled: !!selectedTeamId,
  });

  // Fetch team members for assignee selection
  const { data: teamMembers } = useQuery<User[]>({
    queryKey: ["/api/teams", selectedTeamId, "members"],
    enabled: !!selectedTeamId,
  });

  // Fetch company users for All Teams grouping by owner
  const { data: companyUsers } = useQuery<User[]>({
    queryKey: ["/api/companies/users"],
    enabled: selectedTeamId === "ALL",
  });

  // Fetch team goals for goal selection
  const { data: teamGoals } = useQuery<Goal[]>({
    queryKey: ["/api/teams", selectedTeamId, "goals"],
    enabled: !!selectedTeamId,
  });

  // Fetch all company teams for delegation (not filtered by membership)
  const { data: allCompanyTeams } = useQuery<{ id: string; name: string; isPrivate: boolean }[]>({
    queryKey: ["/api/teams/all"],
  });

  // Fetch quarterly issue stats
  const { data: issueStats } = useQuery<IssueStats>({
    queryKey: ["/api/teams", selectedTeamId, "issues", "stats"],
    enabled: !!selectedTeamId,
  });

  // Sync selected quarter to current quarter when data loads
  useEffect(() => {
    if (issueStats?.currentQuarterIndex !== undefined) {
      setSelectedQuarterIndex(issueStats.currentQuarterIndex);
    }
  }, [issueStats?.currentQuarterIndex]);

  // Set default assignee to current user
  if (user?.id && quickIssueAssignee === "unassigned") {
    setQuickIssueAssignee(user.id);
  }

  const createIssueForm = useForm<CreateIssueFormData>({
    resolver: zodResolver(createIssueSchema),
    defaultValues: {
      title: "",
      description: "",
      priority: undefined,
      assigneeId: "unassigned",
      goalId: "no-goal",
      issueType: "short_term",
    },
  });

  const quickCreateIssueMutation = useMutation({
    mutationFn: async (title: string) => {
      const issueData = {
        title,
        description: "",
        priority: quickIssuePriority ? quickIssuePriority as "1" | "2" | "3" | "4" | "5" : undefined,
        teamId: selectedTeamId,
        reporterId: user?.id,
        assigneeId: quickIssueAssignee === "unassigned" ? undefined : quickIssueAssignee,
        goalId: undefined,
        issueType: quickIssueType as "short_term" | "long_term",
      };
      const res = await apiRequest("POST", "/api/issues", issueData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      setQuickIssueTitle("");
      setQuickIssueAssignee("unassigned");
      setQuickIssuePriority("3");
      setQuickIssueType("short_term");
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

  const createIssueMutation = useMutation({
    mutationFn: async (data: CreateIssueFormData) => {
      const issueData = {
        title: data.title,
        description: data.description || "",
        priority: data.priority,
        teamId: selectedTeamId,
        reporterId: user?.id,
        assigneeId: data.assigneeId === "unassigned" ? undefined : data.assigneeId,
        goalId: data.goalId === "no-goal" ? undefined : data.goalId,
        issueType: data.issueType,
      };
      const res = await apiRequest("POST", "/api/issues", issueData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      createIssueForm.reset();
      setShowCreateDialog(false);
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

  const updateIssuePriorityMutation = useMutation({
    mutationFn: async ({ issueId, priority }: { issueId: string; priority: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { priority });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue priority updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update issue priority",
        variant: "destructive",
      });
    },
  });

  const archiveResolvedIssuesMutation = useMutation({
    mutationFn: async () => {
      const completedIssues = issues?.filter(issue => (issue.status === 'resolved' || issue.status === 'cancelled') && !(issue as any).archived) || [];
      const archivePromises = completedIssues.map(issue =>
        apiRequest("PATCH", `/api/issues/${issue.id}`, { archived: true })
      );
      await Promise.all(archivePromises);
      return completedIssues.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      toast({
        title: "Success",
        description: `Archived ${count} completed issue${count !== 1 ? 's' : ''}`,
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to archive completed issues",
        variant: "destructive",
      });
    },
  });

  // Mark issue as resolved with celebration
  const markResolvedMutation = useMutation({
    mutationFn: async (issueId: string) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { status: "resolved" });
      return await res.json();
    },
    onSuccess: (data, issueId) => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      toast({
        title: "🎉 Issue Resolved!",
        description: "Great job solving this issue!",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to mark issue as resolved",
        variant: "destructive",
      });
    },
  });

  // Update issue assignee mutation
  const updateIssueAssigneeMutation = useMutation({
    mutationFn: async ({ issueId, assigneeId }: { issueId: string; assigneeId: string | null }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { assigneeId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue assignee updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update issue assignee",
        variant: "destructive",
      });
    },
  });

  // Update issue status mutation
  const updateIssueStatusMutation = useMutation({
    mutationFn: async ({ issueId, status }: { issueId: string; status: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { status });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue status updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update issue status",
        variant: "destructive",
      });
    },
  });

  // Update issue type mutation
  const updateIssueTypeMutation = useMutation({
    mutationFn: async ({ issueId, issueType }: { issueId: string; issueType: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { issueType });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue type updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update issue type",
        variant: "destructive",
      });
    },
  });

  // Update issue team mutation
  const updateIssueTeamMutation = useMutation({
    mutationFn: async ({ issueId, teamId }: { issueId: string; teamId: string }) => {
      const res = await apiRequest("PATCH", `/api/issues/${issueId}`, { teamId });
      return await res.json();
    },
    onSuccess: (_, { teamId: newTeamId }) => {
      // Invalidate both old and new team queries
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", newTeamId, "issues"] });
      toast({
        title: "Success",
        description: "Issue moved to new team",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to change issue team",
        variant: "destructive",
      });
    },
  });

  // Delegate issue to another team
  const delegateIssueMutation = useMutation({
    mutationFn: async ({ issueId, toTeamId }: { issueId: string; toTeamId: string }) => {
      const res = await apiRequest("POST", `/api/issues/${issueId}/delegate`, { toTeamId });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "delegated-issues"] });
      setDelegateDialogOpen(false);
      setSelectedIssueForDelegation(null);
      setSelectedTargetTeam("");
      toast({
        title: "Success",
        description: "Issue delegated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to delegate issue",
        variant: "destructive",
      });
    },
  });

  // Send issue back to original team
  const sendBackIssueMutation = useMutation({
    mutationFn: async (issueId: string) => {
      const res = await apiRequest("POST", `/api/issues/${issueId}/send-back`, {});
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "issues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teams", selectedTeamId, "received-issues"] });
      toast({
        title: "Success",
        description: "Issue sent back to original team",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to send back issue",
        variant: "destructive",
      });
    },
  });

  // Filter and sort issues based on search, filters, and sort option
  const filteredIssues = issues?.filter(issue => {
    const matchesSearch = issue.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (issue.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = showArchived ||
                         statusFilter === "all" || 
                         (statusFilter === "active" && (issue.status === "open" || issue.status === "in_progress")) ||
                         issue.status === statusFilter;
    const matchesLevel = priorityFilter === "all" || issue.priority === priorityFilter;
    
    // Filter based on archive view mode
    const matchesArchiveView = showArchived 
      ? ((issue as any).archived === true) // Show only archived issues
      : ((issue as any).archived !== true); // Show only non-archived issues
    
    // Filter based on issue type (handle backward compatibility for undefined issueType)
    // Treat undefined/null issueType as "short_term" for legacy issues
    const issueType = issue.issueType || "short_term";
    const matchesIssueType = issueTypeFilter === "all" || issueType === issueTypeFilter;
    
    // Filter by selected people (only applies in All Teams view)
    const matchesPeople = selectedPeopleFilter.size === 0 || 
                          (issue.assigneeId && selectedPeopleFilter.has(issue.assigneeId));
    
    return matchesSearch && matchesStatus && matchesLevel && matchesArchiveView && matchesIssueType && matchesPeople;
  }).sort((a, b) => {
    switch (sortBy) {
      case "level-high-to-low":
        return parseInt(b.priority || "0") - parseInt(a.priority || "0");
      case "level-low-to-high":
        return parseInt(a.priority || "0") - parseInt(b.priority || "0");
      case "date-newest":
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      case "date-oldest":
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      case "status":
        const statusOrder = { "open": 0, "in_progress": 1, "resolved": 2, "cancelled": 3 };
        return (statusOrder[a.status as keyof typeof statusOrder] || 0) - (statusOrder[b.status as keyof typeof statusOrder] || 0);
      case "title":
        return a.title.localeCompare(b.title);
      default:
        return parseInt(b.priority || "0") - parseInt(a.priority || "0");
    }
  }) || [];

  // Count resolved and cancelled issues that are not archived
  const completedIssuesCount = issues?.filter(issue => (issue.status === 'resolved' || issue.status === 'cancelled') && !(issue as any).archived).length || 0;

  const getLevelBadgeVariant = (priority: string) => {
    switch (priority) {
      case "5":
        return "destructive" as const; // Highest priority
      case "4":
        return "default" as const;
      case "3":
        return "secondary" as const;
      case "2":
        return "outline" as const;
      case "1":
        return "outline" as const; // Lowest priority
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
        return <AlertCircle className="h-4 w-4" />;
      case "in_progress":
        return <Clock className="h-4 w-4" />;
      case "resolved":
        return <CheckCircle className="h-4 w-4" />;
      case "cancelled":
        return <CheckCheck className="h-4 w-4" />;
      default:
        return <Bug className="h-4 w-4" />;
    }
  };

  const formatStatus = (status: string) => {
    return status.split('_').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };

  const getStatusBadgeStyles = (status: string) => {
    switch (status) {
      case "open":
        return "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800";
      case "in_progress":
        return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800";
      case "resolved":
        return "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800";
      case "cancelled":
        return "bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800/50 dark:text-gray-400 dark:border-gray-700";
      default:
        return "bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800/50 dark:text-gray-400 dark:border-gray-700";
    }
  };

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned";
    const assignee = teamMembers?.find(member => member.id === assigneeId) || 
                     companyUsers?.find(member => member.id === assigneeId);
    return assignee?.name || "Unknown";
  };

  const getGoalTitle = (goalId: string | null) => {
    if (!goalId) return "No Goal";
    const goal = teamGoals?.find(g => g.id === goalId);
    return goal?.title || "Unknown Goal";
  };

  // Check if an issue is linked to a company-level goal
  const isCompanyGoalIssue = (issue: Issue): boolean => {
    if (!issue.goalId || !teamGoals) return false;
    const goal = teamGoals.find(g => g.id === issue.goalId);
    return goal?.priority === "company";
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const groupIssues = (issuesToGroup: Issue[]) => {
    if (groupBy === "none" || selectedTeamId !== "ALL") {
      return null;
    }

    const grouped: { [key: string]: { name: string; issues: Issue[] } } = {};

    issuesToGroup.forEach(issue => {
      if (groupBy === "team") {
        const teamId = issue.teamId || "unknown";
        const team = teams?.find(t => t.id === teamId);
        const teamName = team?.name || "Unknown Team";
        if (!grouped[teamId]) {
          grouped[teamId] = { name: teamName, issues: [] };
        }
        grouped[teamId].issues.push(issue);
      } else if (groupBy === "owner") {
        const ownerId = issue.assigneeId || "unassigned";
        const owner = companyUsers?.find(m => m.id === ownerId);
        const ownerName = owner?.name || (ownerId === "unassigned" ? "Unassigned" : "Unknown");
        if (!grouped[ownerId]) {
          grouped[ownerId] = { name: ownerName, issues: [] };
        }
        grouped[ownerId].issues.push(issue);
      }
    });

    return Object.entries(grouped).sort((a, b) => a[1].name.localeCompare(b[1].name));
  };

  const groupedIssues = groupIssues(filteredIssues);

  if (teamsLoading || !teams) {
    return (
      <div className={`flex items-center justify-center ${embedded ? "h-full" : "min-h-screen"} bg-background`}>
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  return (
    <div className={embedded ? "h-full" : "flex h-screen overflow-hidden bg-background"}>
      {!embedded && (
        <Sidebar 
          user={user} 
          teams={teams || []} 
          selectedTeamId={selectedTeamId} 
          onTeamChange={handleTeamChange}
        />
      )}
      
      <div className={embedded ? "h-full flex flex-col" : "flex-1 flex flex-col overflow-hidden"}>
        {!embedded && (
          <Header 
            teams={teams || []}
            selectedTeamId={selectedTeamId}
            onTeamChange={handleTeamChange}
          />
        )}
        
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="w-full space-y-4 sm:space-y-6">
            {/* Title at the very top */}
            <div className="border-b border-border pb-4">
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Issues</h1>
              <div className="flex items-center justify-between mt-2">
                <p className="text-muted-foreground text-sm sm:text-base">
                  Track and manage team issues
                </p>
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2 text-muted-foreground">
                    <Bug className="h-5 w-5" />
                    <span className="text-sm font-medium">
                      {showArchived ? 'Archived: ' : ''}
                      {issueTypeFilter !== 'all' ? `${issueTypeFilter === 'short_term' ? 'Short Term' : 'Long Term'}: ` : ''}
                      {filteredIssues.length} issue{filteredIssues.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    {!showArchived && completedIssuesCount > 0 && (
                      <Button
                        onClick={() => archiveResolvedIssuesMutation.mutate()}
                        disabled={archiveResolvedIssuesMutation.isPending}
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        data-testid="button-archive-resolved"
                      >
                        {archiveResolvedIssuesMutation.isPending ? 'Archiving...' : `Archive ${completedIssuesCount} Completed`}
                      </Button>
                    )}
                    
                    <div className="flex items-center space-x-2">
                      <label htmlFor="issue-archive-toggle" className="text-sm text-muted-foreground cursor-pointer">
                        Show Archived
                      </label>
                      <input
                        id="issue-archive-toggle"
                        type="checkbox"
                        checked={showArchived}
                        onChange={(e) => setShowArchived(e.target.checked)}
                        className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2 cursor-pointer"
                        data-testid="toggle-show-archived-issues"
                      />
                    </div>

                    {(() => {
                      if (!selectedTeamId || selectedTeamId === "ALL") return null;
                      const team = teams?.find((t) => t.id === selectedTeamId);
                      const isCompanyAdmin = (user as any)?.role === "company_admin";
                      const isLeader = !!team && (team as any).leaderId === user?.id;
                      const isMember = !!teamMembers?.some((m) => m.id === user?.id);
                      if (!isCompanyAdmin && !isLeader && !isMember) return null;
                      return (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSettingsDialogOpen(true)}
                          title="Issues settings for this team"
                          data-testid="button-team-issue-settings"
                        >
                          <Settings className="h-4 w-4" />
                        </Button>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>

            {selectedTeamId && selectedTeamId !== "ALL" && (
              <TeamIssueSettingsDialog
                teamId={selectedTeamId}
                teamName={teams?.find((t) => t.id === selectedTeamId)?.name}
                open={settingsDialogOpen}
                onOpenChange={setSettingsDialogOpen}
              />
            )}

            {selectedTeamId ? (
              <div className="space-y-6">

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
                <Select value={issueTypeFilter} onValueChange={setIssueTypeFilter}>
                  <SelectTrigger className="w-32" data-testid="select-issue-type-filter">
                    <SelectValue placeholder="Issue Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Issues</SelectItem>
                    <SelectItem value="short_term">Short Term</SelectItem>
                    <SelectItem value="long_term">Long Term</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-32" data-testid="select-status-filter">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="w-32" data-testid="select-priority-filter">
                    <SelectValue placeholder="Level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Level</SelectItem>
                    <SelectItem value="5">Level 5 (Highest)</SelectItem>
                    <SelectItem value="4">Level 4</SelectItem>
                    <SelectItem value="3">Level 3</SelectItem>
                    <SelectItem value="2">Level 2</SelectItem>
                    <SelectItem value="1">Level 1 (Lowest)</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="w-32" data-testid="select-sort-by">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="level-high-to-low">Level (High to Low)</SelectItem>
                    <SelectItem value="level-low-to-high">Level (Low to High)</SelectItem>
                    <SelectItem value="date-newest">Date (Newest)</SelectItem>
                    <SelectItem value="date-oldest">Date (Oldest)</SelectItem>
                    <SelectItem value="status">Status</SelectItem>
                    <SelectItem value="title">Title (A-Z)</SelectItem>
                  </SelectContent>
                </Select>
                {selectedTeamId === "ALL" && (
                  <>
                    <Select value={groupBy} onValueChange={setGroupBy}>
                      <SelectTrigger className="w-36" data-testid="select-group-by">
                        <SelectValue placeholder="Group by" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Grouping</SelectItem>
                        <SelectItem value="team">Group by Team</SelectItem>
                        <SelectItem value="owner">Group by Owner</SelectItem>
                      </SelectContent>
                    </Select>
                    
                    {/* People Filter */}
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className={`w-auto gap-2 ${selectedPeopleFilter.size > 0 ? 'border-primary bg-primary/5' : ''}`}
                        >
                          <Filter className="h-4 w-4" />
                          <span className="hidden sm:inline">People</span>
                          {selectedPeopleFilter.size > 0 && (
                            <Badge variant="secondary" className="h-5 px-1.5 text-xs">
                              {selectedPeopleFilter.size}
                            </Badge>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64 p-0" align="end">
                        <div className="p-3 border-b">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-medium">Filter by Person</h4>
                            {selectedPeopleFilter.size > 0 && (
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-auto py-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                onClick={clearPeopleFilter}
                              >
                                Clear all
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="max-h-64 overflow-y-auto p-2">
                          {companyUsers?.map(user => (
                            <label 
                              key={user.id}
                              className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-muted/50 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={selectedPeopleFilter.has(user.id)}
                                onChange={() => togglePersonFilter(user.id)}
                                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                              />
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-medium text-primary flex-shrink-0">
                                  {getUserInitials(user.name)}
                                </div>
                                <span className="text-sm truncate">{user.name}</span>
                              </div>
                            </label>
                          ))}
                          {(!companyUsers || companyUsers.length === 0) && (
                            <p className="text-sm text-muted-foreground text-center py-4">No users found</p>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </>
                )}
              </div>
            </div>

            {/* Always Visible Quick Issue Creation */}
            <Card className="hover:shadow-md transition-shadow">
              <CardContent className="p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  {/* Issue Title Input - Takes up most space */}
                  <div className="flex-1">
                    <Input
                      ref={quickIssueInputRef}
                      placeholder="Enter issue title and press Enter..."
                      value={quickIssueTitle}
                      onChange={(e) => setQuickIssueTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && quickIssueTitle.trim()) {
                          quickCreateIssueMutation.mutate(quickIssueTitle.trim());
                        }
                      }}
                      disabled={quickCreateIssueMutation.isPending}
                      className="text-base"
                      data-testid="input-quick-issue"
                    />
                  </div>

                  {/* Assignee Selection */}
                  <div className="w-full sm:w-48">
                    <Select value={quickIssueAssignee} onValueChange={setQuickIssueAssignee}>
                      <SelectTrigger data-testid="select-quick-issue-assignee">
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

                  {/* Level Selection */}
                  <div className="w-full sm:w-48">
                    <Select value={quickIssuePriority} onValueChange={setQuickIssuePriority}>
                      <SelectTrigger data-testid="select-quick-issue-priority">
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

                  {/* Issue Type Selection */}
                  <div className="w-full sm:w-48">
                    <Select value={quickIssueType} onValueChange={setQuickIssueType}>
                      <SelectTrigger data-testid="select-quick-issue-type">
                        <SelectValue placeholder="Issue Type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="short_term">Short Term</SelectItem>
                        <SelectItem value="long_term">Long Term</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Action Button */}
                  <Button
                    onClick={() => quickCreateIssueMutation.mutate(quickIssueTitle.trim())}
                    disabled={!quickIssueTitle.trim() || quickCreateIssueMutation.isPending}
                    className="bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-600 hover:to-orange-600"
                    data-testid="button-save-quick-issue"
                  >
                    {quickCreateIssueMutation.isPending ? "Adding..." : <Plus className="h-4 w-4" />}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Issue Statistics Dashboard - Day Zero Style */}
            {issueStats && (
              <Card className="border border-border/50 bg-card/50 backdrop-blur-sm">
                <CardContent className="p-4 sm:p-6 space-y-6">
                  {issueStats.statusBreakdown && issueStats.statusBreakdown.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-2 rounded-full bg-indigo-500" />
                        <h3 className="text-sm font-medium text-foreground">By Status</h3>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {issueStats.statusBreakdown.map((sb) => {
                          const isActive = statusFilter === sb.status;
                          return (
                            <button
                              key={sb.status}
                              type="button"
                              data-testid={`stat-status-${sb.status}`}
                              aria-pressed={isActive}
                              onClick={() => {
                                setStatusFilter(isActive ? "active" : sb.status);
                                requestAnimationFrame(() => {
                                  issuesListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                                });
                              }}
                              className={`text-left rounded-xl border px-3 py-3 transition-all hover:scale-105 cursor-pointer ${getStatusBadgeStyles(sb.status)} ${isActive ? "ring-2 ring-offset-2 ring-offset-background ring-indigo-500 shadow-md" : ""}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {getStatusIcon(sb.status)}
                                  <span className="text-[11px] font-semibold uppercase tracking-wider truncate">
                                    {formatStatus(sb.status)}
                                  </span>
                                </div>
                                <span className="text-xl font-bold flex-shrink-0">{sb.count}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Active Issues Section */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                          <h3 className="text-sm font-medium text-foreground">Active Issues</h3>
                        </div>
                        <span className="text-2xl font-bold text-foreground">{issueStats.totalActive}</span>
                      </div>
                      
                      <div className="flex gap-2">
                        {issueStats.activePriorityBreakdown.map((ap) => {
                          const priorityConfig: Record<string, { bg: string; text: string; ring: string }> = {
                            'L5': { bg: 'bg-red-500/10', text: 'text-red-600 dark:text-red-400', ring: 'ring-red-500/30' },
                            'L4': { bg: 'bg-orange-500/10', text: 'text-orange-600 dark:text-orange-400', ring: 'ring-orange-500/30' },
                            'L3': { bg: 'bg-amber-500/10', text: 'text-amber-600 dark:text-amber-400', ring: 'ring-amber-500/30' },
                            'L2': { bg: 'bg-blue-500/10', text: 'text-blue-600 dark:text-blue-400', ring: 'ring-blue-500/30' },
                            'L1': { bg: 'bg-slate-500/10', text: 'text-slate-600 dark:text-slate-400', ring: 'ring-slate-500/30' },
                          };
                          const config = priorityConfig[ap.priority] || priorityConfig['L1'];
                          return (
                            <div 
                              key={ap.priority}
                              className={`flex-1 rounded-xl ${config.bg} ring-1 ${config.ring} px-3 py-3 text-center transition-all hover:scale-105`}
                            >
                              <div className={`text-[10px] font-semibold uppercase tracking-wider ${config.text} opacity-70 mb-1`}>{ap.priority}</div>
                              <div className={`text-xl font-bold ${config.text}`}>{ap.count}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Resolution Stats Section */}
                    {issueStats.quarterlyStats.length > 0 && (() => {
                      const currentStat = issueStats.quarterlyStats[selectedQuarterIndex];
                      const isCurrentQuarter = currentStat && currentStat.quarter === issueStats.currentQuarter && currentStat.year === issueStats.currentYear;
                      
                      if (!currentStat) return null;
                      
                      const totalDaysInQuarter = 90;
                      const daysElapsed = totalDaysInQuarter - issueStats.daysLeftInQuarter;
                      const progressPercent = Math.min(100, Math.max(0, (daysElapsed / totalDaysInQuarter) * 100));
                      
                      return (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-2 rounded-full bg-emerald-500" />
                                <h3 className="text-sm font-medium text-foreground">Resolution</h3>
                              </div>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setSelectedQuarterIndex(Math.min(selectedQuarterIndex + 1, issueStats.quarterlyStats.length - 1))}
                                  disabled={selectedQuarterIndex >= issueStats.quarterlyStats.length - 1}
                                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                                >
                                  <ChevronLeft className="h-3 w-3" />
                                </Button>
                                <span className="text-xs font-medium text-muted-foreground min-w-[60px] text-center">
                                  Q{currentStat.quarter} {currentStat.year}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setSelectedQuarterIndex(Math.max(selectedQuarterIndex - 1, 0))}
                                  disabled={selectedQuarterIndex <= 0}
                                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                                >
                                  <ChevronRight className="h-3 w-3" />
                                </Button>
                                {isCurrentQuarter && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-medium">
                                    NOW
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              {isCurrentQuarter && (
                                <div className="flex items-center gap-2">
                                  <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                                    <div 
                                      className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full transition-all duration-500"
                                      style={{ width: `${progressPercent}%` }}
                                    />
                                  </div>
                                  <span className="text-xs text-muted-foreground font-medium">
                                    {issueStats.daysLeftInQuarter}d
                                  </span>
                                </div>
                              )}
                              <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{currentStat.totalResolved}</span>
                            </div>
                          </div>
                          
                          <div className="flex gap-2">
                            <div className="flex-1 bg-muted/50 rounded-xl px-3 py-2.5 text-center ring-1 ring-border/50">
                              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground mb-0.5">Avg</div>
                              <div className="text-lg font-bold text-foreground">{currentStat.avgDaysOpen}<span className="text-xs font-normal text-muted-foreground ml-0.5">d</span></div>
                            </div>
                            {currentStat.priorityBreakdown.map((pb) => (
                              <div 
                                key={pb.priority}
                                className="flex-1 bg-muted/50 rounded-xl px-3 py-2.5 text-center ring-1 ring-border/50"
                              >
                                <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground mb-0.5">{pb.priority}</div>
                                <div className="text-lg font-bold text-foreground">
                                  {pb.count > 0 ? pb.avgDays : '-'}
                                  {pb.count > 0 && <span className="text-xs font-normal text-muted-foreground ml-0.5">d</span>}
                                </div>
                                <div className="text-[9px] text-muted-foreground">{pb.count} done</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Issues List */}
            <div ref={issuesListRef} className="scroll-mt-4" />
            {issuesLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-muted-foreground">Loading issues...</div>
              </div>
            ) : filteredIssues.length > 0 ? (
              groupedIssues ? (
                <div className="space-y-6">
                  {groupedIssues.map(([groupKey, group]) => {
                    const isCollapsed = collapsedGroups.has(groupKey);
                    return (
                    <div key={groupKey} className="space-y-3">
                      <button 
                        onClick={() => toggleGroupCollapse(groupKey)}
                        className="w-full flex items-center gap-2 px-3 py-2 bg-muted/50 hover:bg-muted/80 rounded-lg transition-colors cursor-pointer"
                      >
                        <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${isCollapsed ? '' : 'rotate-90'}`} />
                        {groupBy === "team" ? (
                          <Users className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <UserIcon className="h-4 w-4 text-muted-foreground" />
                        )}
                        <h3 className="font-semibold text-foreground flex-1 text-left">{group.name}</h3>
                        <Badge variant="secondary" className="text-xs">{group.issues.length}</Badge>
                      </button>
                      {!isCollapsed && (
                      <div className="space-y-4 pl-2">
                        {group.issues.map((issue) => (
                          <Card 
                            key={issue.id} 
                            className={`hover:shadow-md transition-shadow ${isCompanyGoalIssue(issue) ? "border-l-4 border-l-purple-500 bg-purple-50/30 dark:bg-purple-900/10" : ""}`}
                            data-testid={`card-issue-${issue.id}`}
                          >
                            <CardContent className="p-4 sm:p-6">
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                <div className="flex items-start space-x-3 flex-1">
                                  <div className={`flex-shrink-0 mt-1 p-1.5 rounded-md border ${getStatusBadgeStyles(issue.status || "open")}`}>
                                    {getStatusIcon(issue.status || "open")}
                                  </div>
                                  
                                  <div className="flex-1 min-w-0">
                                    {isCompanyGoalIssue(issue) && (
                                      <div className="mb-2">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300" title={`Linked to company goal: ${getGoalTitle(issue.goalId || null)}`}>
                                          <Building2 className="h-3 w-3" />
                                          Company Goal Issue
                                        </span>
                                      </div>
                                    )}
                                    <div className="mb-2">
                                      <h3 className="font-medium text-card-foreground mb-1">
                                        {issue.title}
                                      </h3>
                                      <div className="flex flex-wrap items-center gap-2">
                                        <Select 
                                          value={issue.priority || ""} 
                                          onValueChange={(priority) => 
                                            updateIssuePriorityMutation.mutate({ issueId: issue.id, priority })
                                          }
                                        >
                                          <SelectTrigger className="w-auto h-auto p-0 border-0 bg-transparent hover:bg-muted/50 focus:ring-0">
                                            <Badge 
                                              variant={getLevelBadgeVariant(issue.priority || "")}
                                              className="cursor-pointer hover:bg-opacity-80 transition-colors"
                                            >
                                              {getLevelLabel(issue.priority || "")}
                                            </Badge>
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="5">Level 5 (Highest)</SelectItem>
                                            <SelectItem value="4">Level 4</SelectItem>
                                            <SelectItem value="3">Level 3</SelectItem>
                                            <SelectItem value="2">Level 2</SelectItem>
                                            <SelectItem value="1">Level 1 (Lowest)</SelectItem>
                                          </SelectContent>
                                        </Select>
                                        {issue.createdAt && (
                                          <Badge variant="outline" className="text-xs">
                                            Day {Math.floor((new Date().getTime() - new Date(issue.createdAt).getTime()) / (1000 * 60 * 60 * 24))}
                                          </Badge>
                                        )}
                                        {groupBy === "team" && issue.assigneeId && (
                                          <Badge variant="outline" className="text-xs">
                                            <UserIcon className="h-3 w-3 mr-1" />
                                            {companyUsers?.find(u => u.id === issue.assigneeId)?.name || "Unknown"}
                                          </Badge>
                                        )}
                                        {groupBy === "owner" && issue.teamId && (
                                          <Badge variant="outline" className="text-xs">
                                            <Users className="h-3 w-3 mr-1" />
                                            {teams?.find(t => t.id === issue.teamId)?.name || "Unknown Team"}
                                          </Badge>
                                        )}
                                        <IssueRaciSummary assignments={(issue as any).raciAssignments} />
                                      </div>
                                    </div>
                                    
                                    {issue.description && (
                                      <p className="text-muted-foreground text-sm mb-3 leading-relaxed line-clamp-2">
                                        {issue.description}
                                      </p>
                                    )}

                                    {/* Latest Update Section */}
                                    {(() => {
                                      const latestUpdate = (issue as any).latestUpdate;
                                      if (!latestUpdate) {
                                        return (
                                          <div className="mb-3 p-2 bg-red-50 dark:bg-red-900/20 rounded-md border border-red-200 dark:border-red-800">
                                            <span className="text-xs text-red-600 dark:text-red-400 italic flex items-center gap-1">
                                              <MessageSquare className="h-3 w-3" />
                                              No updates yet
                                            </span>
                                          </div>
                                        );
                                      }
                                      const daysSinceUpdate = differenceInDays(new Date(), new Date(latestUpdate.createdAt));
                                      const isOverdue = daysSinceUpdate >= 7;
                                      return (
                                        <div className={`mb-3 p-2 rounded-md border ${isOverdue ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800' : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'}`}>
                                          <div className="flex items-start gap-2">
                                            <MessageSquare className={`h-3 w-3 mt-0.5 flex-shrink-0 ${isOverdue ? 'text-red-500' : 'text-slate-400'}`} />
                                            <div className="flex-1 min-w-0">
                                              <p className={`text-xs line-clamp-2 ${isOverdue ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                                                {latestUpdate.content}
                                              </p>
                                              <span className={`text-[10px] ${isOverdue ? 'text-red-500 font-medium' : 'opacity-70'}`}>
                                                {isOverdue ? `⚠ ${daysSinceUpdate} days ago` : `${daysSinceUpdate}d ago`}
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* Status */}
                                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                                      <Select
                                        value={issue.status || "open"}
                                        onValueChange={(status) => updateIssueStatusMutation.mutate({ issueId: issue.id, status })}
                                      >
                                        <SelectTrigger className="w-auto h-auto p-0 border-0 bg-transparent hover:bg-muted/50 focus:ring-0">
                                          <div className={`flex items-center gap-1 px-2 py-1 rounded-md border cursor-pointer ${getStatusBadgeStyles(issue.status || "open")}`}>
                                            {getStatusIcon(issue.status || "open")}
                                            <span className="text-xs font-medium">{formatStatus(issue.status || "open")}</span>
                                          </div>
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="open">Open</SelectItem>
                                          <SelectItem value="in_progress">In Progress</SelectItem>
                                          <SelectItem value="resolved">Resolved</SelectItem>
                                          <SelectItem value="cancelled">Cancelled</SelectItem>
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  </div>
                                </div>
                                
                                <div className="flex items-start gap-2 flex-shrink-0">
                                  <Button 
                                    variant="outline" 
                                    size="sm" 
                                    className="text-xs px-3 py-1" 
                                    onClick={() => setLocation(`/issues/${issue.id}`)}
                                    data-testid={`button-view-issue-${issue.id}`}
                                  >
                                    <Eye className="h-3 w-3 mr-1" />
                                    View
                                  </Button>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                      )}
                    </div>
                  );
                  })}
                </div>
              ) : (
              <div className="space-y-4">
                {filteredIssues.map((issue) => (
                  <Card 
                    key={issue.id} 
                    className={`hover:shadow-md transition-shadow ${isCompanyGoalIssue(issue) ? "border-l-4 border-l-purple-500 bg-purple-50/30 dark:bg-purple-900/10" : ""}`}
                    data-testid={`card-issue-${issue.id}`}
                  >
                    <CardContent className="p-4 sm:p-6">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="flex items-start space-x-3 flex-1">
                          <div className={`flex-shrink-0 mt-1 p-1.5 rounded-md border ${getStatusBadgeStyles(issue.status || "open")}`}>
                            {getStatusIcon(issue.status || "open")}
                          </div>
                          
                          <div className="flex-1 min-w-0">
                            {isCompanyGoalIssue(issue) && (
                              <div className="mb-2">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300" title={`Linked to company goal: ${getGoalTitle(issue.goalId || null)}`}>
                                  <Building2 className="h-3 w-3" />
                                  Company Goal Issue
                                </span>
                              </div>
                            )}
                            <div className="mb-2">
                              <h3 className="font-medium text-card-foreground mb-1">
                                {issue.title}
                              </h3>
                              <div className="flex flex-wrap items-center gap-2">
                                <Select 
                                  value={issue.priority || ""} 
                                  onValueChange={(priority) => 
                                    updateIssuePriorityMutation.mutate({ issueId: issue.id, priority })
                                  }
                                >
                                  <SelectTrigger className="w-auto h-auto p-0 border-0 bg-transparent hover:bg-muted/50 focus:ring-0">
                                    <Badge 
                                      variant={getLevelBadgeVariant(issue.priority || "")}
                                      className="cursor-pointer hover:bg-opacity-80 transition-colors"
                                    >
                                      {getLevelLabel(issue.priority || "")}
                                    </Badge>
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="5">Level 5 (Highest)</SelectItem>
                                    <SelectItem value="4">Level 4</SelectItem>
                                    <SelectItem value="3">Level 3</SelectItem>
                                    <SelectItem value="2">Level 2</SelectItem>
                                    <SelectItem value="1">Level 1 (Lowest)</SelectItem>
                                  </SelectContent>
                                </Select>
                                {issue.createdAt && (
                                  <Badge variant="outline" className="text-xs">
                                    Day {Math.floor((new Date().getTime() - new Date(issue.createdAt).getTime()) / (1000 * 60 * 60 * 24))}
                                  </Badge>
                                )}
                                {/* Delegation Status Badge */}
                                {(issue as any).isDelegated && (issue as any).delegatedToTeamId && (
                                  <Badge variant="secondary" className="text-xs">
                                    {(issue as any).delegatedToTeamId === selectedTeamId 
                                      ? `From: ${teams?.find(t => t.id === (issue as any).delegatedFromTeamId)?.name || "Unknown"}`
                                      : `To: ${teams?.find(t => t.id === (issue as any).delegatedToTeamId)?.name || "Unknown"}`
                                    }
                                  </Badge>
                                )}
                                <IssueRaciSummary assignments={(issue as any).raciAssignments} />
                              </div>
                            </div>
                            
                            {issue.description && (
                              <p className="text-muted-foreground text-sm mb-3 leading-relaxed">
                                {issue.description}
                              </p>
                            )}
                            
                            {/* Latest Update Section */}
                            {(() => {
                              const latestUpdate = (issue as any).latestUpdate;
                              const isExpanded = expandedUpdateIssueIds.has(issue.id);
                              const ChevronIcon = isExpanded ? ChevronUp : ChevronDown;
                              if (!latestUpdate) {
                                return (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => toggleIssueUpdatesExpanded(issue.id)}
                                      aria-expanded={isExpanded}
                                      className="w-full text-left mb-3 p-2 bg-red-50 dark:bg-red-900/20 rounded-md border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
                                      data-testid={`toggle-updates-${issue.id}`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs text-red-600 dark:text-red-400 italic flex items-center gap-1">
                                          <MessageSquare className="h-3 w-3" />
                                          No updates yet
                                        </span>
                                        <ChevronIcon className="h-3 w-3 text-red-500 flex-shrink-0" />
                                      </div>
                                    </button>
                                    {isExpanded && (
                                      <InlineIssueUpdates
                                        issueId={issue.id}
                                        issuesQueryKey={["/api/teams", selectedTeamId, "issues", issuesQueryParams]}
                                      />
                                    )}
                                  </>
                                );
                              }
                              const daysSinceUpdate = differenceInDays(new Date(), new Date(latestUpdate.createdAt));
                              const isOverdue = daysSinceUpdate >= 7;
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => toggleIssueUpdatesExpanded(issue.id)}
                                    aria-expanded={isExpanded}
                                    className={`w-full text-left mb-3 p-2 rounded-md border transition-colors ${isOverdue ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/30' : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                    data-testid={`toggle-updates-${issue.id}`}
                                  >
                                    <div className="flex items-start gap-2">
                                      <MessageSquare className={`h-3 w-3 mt-0.5 flex-shrink-0 ${isOverdue ? 'text-red-500' : 'text-slate-400'}`} />
                                      <div className="flex-1 min-w-0">
                                        <p className={`text-xs line-clamp-2 ${isOverdue ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                                          {latestUpdate.content}
                                        </p>
                                        <div className="flex items-center gap-2 mt-1">
                                          <span className={`text-[10px] ${isOverdue ? 'text-red-500 font-medium' : 'opacity-70'}`}>
                                            {isOverdue ? `⚠ ${daysSinceUpdate} days ago` : `${daysSinceUpdate}d ago`}
                                          </span>
                                          {latestUpdate.createdBy && (
                                            <span className="text-[10px] text-muted-foreground">
                                              by {latestUpdate.createdBy.name}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <ChevronIcon className={`h-3 w-3 mt-0.5 flex-shrink-0 ${isOverdue ? 'text-red-500' : 'text-slate-400'}`} />
                                    </div>
                                  </button>
                                  {isExpanded && (
                                    <InlineIssueUpdates
                                      issueId={issue.id}
                                      issuesQueryKey={["/api/teams", selectedTeamId, "issues", issuesQueryParams]}
                                    />
                                  )}
                                </>
                              );
                            })()}
                            
                            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                              {/* Status Inline Edit */}
                              <div className="flex items-center gap-1">
                                {!showArchived ? (
                                  <Select 
                                    value={issue.status || "open"}
                                    onValueChange={(value) => updateIssueStatusMutation.mutate({ issueId: issue.id, status: value })}
                                  >
                                    <SelectTrigger className="h-auto border-none shadow-none p-0 hover:opacity-80" data-testid={`select-issue-status-${issue.id}`}>
                                      <Badge className={`text-xs font-medium px-2 py-0.5 border cursor-pointer ${getStatusBadgeStyles(issue.status || "open")}`}>
                                        {formatStatus(issue.status || "open")}
                                      </Badge>
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="open">Open</SelectItem>
                                      <SelectItem value="in_progress">In Progress</SelectItem>
                                      {/* Hide resolved/cancelled for received issues */}
                                      {!((issue as any).isDelegated && (issue as any).delegatedToTeamId === selectedTeamId) && (
                                        <>
                                          <SelectItem value="resolved">Resolved</SelectItem>
                                          <SelectItem value="cancelled">Cancelled</SelectItem>
                                        </>
                                      )}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Badge className={`text-xs font-medium px-2 py-0.5 border ${getStatusBadgeStyles(issue.status || "open")}`}>
                                    {formatStatus(issue.status || "open")}
                                  </Badge>
                                )}
                              </div>
                              
                              {/* Assignee Inline Edit */}
                              <div className="flex items-center gap-1">
                                <UserIcon className="h-3 w-3" />
                                {!showArchived ? (
                                  <Select 
                                    value={issue.assigneeId || "unassigned"}
                                    onValueChange={(value) => updateIssueAssigneeMutation.mutate({ 
                                      issueId: issue.id, 
                                      assigneeId: value === "unassigned" ? null : value 
                                    })}
                                  >
                                    <SelectTrigger className="h-5 text-xs border-none shadow-none p-0 text-muted-foreground hover:text-foreground" data-testid={`select-issue-assignee-${issue.id}`}>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="unassigned">Unassigned</SelectItem>
                                      {teamMembers?.map(member => (
                                        <SelectItem key={member.id} value={member.id}>
                                          {member.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <span>{getAssigneeName(issue.assigneeId || null)}</span>
                                )}
                              </div>
                              
                              <div className="flex items-center gap-1">
                                <span className="font-medium">Goal:</span>
                                <span>{getGoalTitle(issue.goalId || null)}</span>
                              </div>
                              
                              {/* Issue Type Inline Edit */}
                              <div className="flex items-center gap-1">
                                <span className="font-medium">Type:</span>
                                {!showArchived ? (
                                  <Select 
                                    value={(issue as any).issueType || "short_term"}
                                    onValueChange={(value) => updateIssueTypeMutation.mutate({ issueId: issue.id, issueType: value })}
                                  >
                                    <SelectTrigger className="h-5 text-xs border-none shadow-none p-0 text-muted-foreground hover:text-foreground" data-testid={`select-issue-type-${issue.id}`}>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="short_term">Short Term</SelectItem>
                                      <SelectItem value="long_term">Long Term</SelectItem>
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <span>{(issue as any).issueType === "long_term" ? "Long Term" : "Short Term"}</span>
                                )}
                              </div>

                              {/* Team Inline Edit */}
                              <div className="flex items-center gap-1">
                                <Users className="h-3 w-3" />
                                {!showArchived ? (
                                  <Select 
                                    value={issue.teamId || selectedTeamId}
                                    onValueChange={(value) => updateIssueTeamMutation.mutate({ issueId: issue.id, teamId: value })}
                                    disabled={updateIssueTeamMutation.isPending}
                                  >
                                    <SelectTrigger className="h-5 text-xs border-none shadow-none p-0 text-muted-foreground hover:text-foreground" data-testid={`select-issue-team-${issue.id}`}>
                                      <SelectValue>
                                        {teams?.find(t => t.id === issue.teamId)?.name || "Unknown Team"}
                                      </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      {teams?.map(team => (
                                        <SelectItem key={team.id} value={team.id}>
                                          {team.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <span>{teams?.find(t => t.id === issue.teamId)?.name || "Unknown Team"}</span>
                                )}
                              </div>
                              
                              {issue.createdAt && (
                                <span>{new Date(issue.createdAt).toLocaleDateString()}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex items-start gap-2 flex-shrink-0">
                          {/* Show Send Back button if this is a received issue */}
                          {(issue as any).isDelegated && (issue as any).delegatedToTeamId === selectedTeamId ? (
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="text-xs px-3 py-1" 
                              onClick={() => sendBackIssueMutation.mutate(issue.id)}
                              disabled={sendBackIssueMutation.isPending}
                              data-testid={`button-send-back-issue-${issue.id}`}
                            >
                              <Undo2 className="h-3 w-3 mr-1" />
                              Send Back
                            </Button>
                          ) : (
                            /* Show Send to Team button for regular issues */
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="text-xs px-3 py-1" 
                              onClick={() => {
                                setSelectedIssueForDelegation(issue);
                                setDelegateDialogOpen(true);
                              }}
                              data-testid={`button-delegate-issue-${issue.id}`}
                            >
                              <ArrowRight className="h-3 w-3 mr-1" />
                              Send to Team
                            </Button>
                          )}
                          {!showArchived && (
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="text-xs px-3 py-1" 
                              onClick={() => {
                                setSelectedIssueForCombine(issue);
                                setCombineDialogOpen(true);
                              }}
                              data-testid={`button-combine-issue-${issue.id}`}
                            >
                              <Merge className="h-3 w-3 mr-1" />
                              Combine
                            </Button>
                          )}
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="text-xs px-3 py-1" 
                            onClick={() => setLocation(`/issues/${issue.id}`)}
                            data-testid={`button-view-issue-${issue.id}`}
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            View
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              )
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

            {/* Pagination controls — the server returns up to PAGE_SIZE rows
                that match the current filters and sort. We don't know the
                total without an extra count query, so we show Next whenever
                this page is full (i.e. there may be more). */}
            {(page > 0 || (issues?.length ?? 0) >= PAGE_SIZE) && (
              <div className="flex items-center justify-between gap-3 pt-2">
                <div className="text-xs text-muted-foreground">
                  {issues && issues.length > 0
                    ? `Showing ${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + issues.length}`
                    : `Page ${page + 1}`}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPage(p => Math.max(0, p - 1));
                      requestAnimationFrame(() => {
                        issuesListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                      });
                    }}
                    disabled={page === 0 || issuesLoading}
                    data-testid="button-issues-prev-page"
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" /> Previous
                  </Button>
                  <span className="text-xs text-muted-foreground min-w-[60px] text-center">
                    Page {page + 1}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPage(p => p + 1);
                      requestAnimationFrame(() => {
                        issuesListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                      });
                    }}
                    disabled={(issues?.length ?? 0) < PAGE_SIZE || issuesLoading}
                    data-testid="button-issues-next-page"
                  >
                    Next <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}

            {/* Issues Sent to Other Teams Section */}
            {selectedTeamId && delegatedIssues && delegatedIssues.length > 0 && (
              <div className="mt-8">
                <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Issues Sent to Other Teams
                </h2>
                <div className="space-y-4">
                  {delegatedIssues.map(issue => (
                    <Card key={issue.id} className="hover:shadow-md transition-shadow" data-testid={`card-delegated-issue-${issue.id}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <h3 className="font-medium text-card-foreground">{issue.title}</h3>
                              <Badge variant={(issue as any).isDelegated ? "secondary" : "outline"} className="text-xs">
                                {getLevelLabel(issue.priority || "")}
                              </Badge>
                            </div>
                            {issue.description && (
                              <p className="text-sm text-muted-foreground mb-2">{issue.description}</p>
                            )}
                            <div className="flex items-center gap-4 text-xs text-muted-foreground">
                              <span>Status: {formatStatus(issue.status || "open")}</span>
                              <span>Delegated to: {teams?.find(t => t.id === (issue as any).delegatedToTeamId)?.name || "Unknown Team"}</span>
                            </div>
                          </div>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={() => setLocation(`/issues/${issue.id}`)}
                            data-testid={`button-view-delegated-issue-${issue.id}`}
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            View
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Issues Received from Other Teams Section */}
            {selectedTeamId && receivedIssues && receivedIssues.length > 0 && (
              <div className="mt-8">
                <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Issues Received from Other Teams
                </h2>
                <div className="space-y-4">
                  {receivedIssues.map(issue => (
                    <Card key={issue.id} className="hover:shadow-md transition-shadow" data-testid={`card-received-issue-${issue.id}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <h3 className="font-medium text-card-foreground">{issue.title}</h3>
                              <Badge variant="secondary" className="text-xs">
                                {getLevelLabel(issue.priority || "")}
                              </Badge>
                            </div>
                            {issue.description && (
                              <p className="text-sm text-muted-foreground mb-2">{issue.description}</p>
                            )}
                            <div className="flex items-center gap-4 text-xs text-muted-foreground">
                              <span>Status: {formatStatus(issue.status || "open")}</span>
                              <span>Received from: {teams?.find(t => t.id === (issue as any).delegatedFromTeamId)?.name || "Unknown Team"}</span>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button 
                              variant="outline" 
                              size="sm" 
                              onClick={() => sendBackIssueMutation.mutate(issue.id)}
                              disabled={sendBackIssueMutation.isPending}
                              data-testid={`button-send-back-received-issue-${issue.id}`}
                            >
                              <Undo2 className="h-3 w-3 mr-1" />
                              Send Back
                            </Button>
                            <Button 
                              variant="outline" 
                              size="sm" 
                              onClick={() => setLocation(`/issues/${issue.id}`)}
                              data-testid={`button-view-received-issue-${issue.id}`}
                            >
                              <Eye className="h-3 w-3 mr-1" />
                              View
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
              </div>
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <Bug className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                  <h2 className="text-xl font-semibold text-card-foreground mb-2">Select a Team</h2>
                  <p className="text-muted-foreground">Choose a team from the sidebar to manage issues</p>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Create Issue Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Create New Issue</DialogTitle>
            <DialogDescription>
              Add a new issue to track and resolve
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
                      <Input placeholder="Issue title" {...field} data-testid="input-issue-title" />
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
                    <FormLabel>Description (Optional)</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Issue description" {...field} data-testid="input-issue-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={createIssueForm.control}
                name="issueType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Issue Type</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-issue-type">
                          <SelectValue placeholder="Select issue type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="short_term">Short Term</SelectItem>
                        <SelectItem value="long_term">Long Term</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={createIssueForm.control}
                name="priority"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Priority Level</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-issue-priority">
                          <SelectValue placeholder="Select priority" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="5">Level 5 (Highest)</SelectItem>
                        <SelectItem value="4">Level 4</SelectItem>
                        <SelectItem value="3">Level 3</SelectItem>
                        <SelectItem value="2">Level 2</SelectItem>
                        <SelectItem value="1">Level 1 (Lowest)</SelectItem>
                      </SelectContent>
                    </Select>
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
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-issue-assignee">
                          <SelectValue placeholder="Select assignee" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="unassigned">Unassigned</SelectItem>
                        {teamMembers?.map((member) => (
                          <SelectItem key={member.id} value={member.id}>
                            {member.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={createIssueForm.control}
                name="goalId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Related Goal (Optional)</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-issue-goal">
                          <SelectValue placeholder="Select goal" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="no-goal">No Goal</SelectItem>
                        {teamGoals?.map((goal) => (
                          <SelectItem key={goal.id} value={goal.id}>
                            {goal.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-3">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setShowCreateDialog(false)}
                  data-testid="button-cancel-issue"
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={createIssueMutation.isPending}
                  data-testid="button-submit-issue"
                >
                  {createIssueMutation.isPending ? "Creating..." : "Create Issue"}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delegation Dialog */}
      <Dialog open={delegateDialogOpen} onOpenChange={setDelegateDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Delegate Issue to Another Team</DialogTitle>
            <DialogDescription>
              Select which team should work on this issue
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">
                Target Team
              </label>
              <Select 
                value={selectedTargetTeam} 
                onValueChange={setSelectedTargetTeam}
              >
                <SelectTrigger data-testid="select-target-team">
                  <SelectValue placeholder="Select a team" />
                </SelectTrigger>
                <SelectContent>
                  {allCompanyTeams?.filter(t => t.id !== selectedTeamId).map(team => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-3">
              <Button 
                variant="outline" 
                onClick={() => {
                  setDelegateDialogOpen(false);
                  setSelectedIssueForDelegation(null);
                  setSelectedTargetTeam("");
                }}
                data-testid="button-cancel-delegate"
              >
                Cancel
              </Button>
              <Button 
                onClick={() => {
                  if (selectedIssueForDelegation && selectedTargetTeam) {
                    delegateIssueMutation.mutate({
                      issueId: selectedIssueForDelegation.id,
                      toTeamId: selectedTargetTeam
                    });
                  }
                }}
                disabled={!selectedTargetTeam || delegateIssueMutation.isPending}
                data-testid="button-confirm-delegate"
              >
                {delegateIssueMutation.isPending ? "Delegating..." : "Delegate Issue"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Combine Issues Dialog */}
      <CombineIssuesDialog
        open={combineDialogOpen}
        onOpenChange={(open) => {
          setCombineDialogOpen(open);
          if (!open) setSelectedIssueForCombine(null);
        }}
        sourceIssue={selectedIssueForCombine}
        issues={issues || []}
        teamId={selectedTeamId}
      />
    </div>
  );
}