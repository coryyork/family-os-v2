import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Bug, AlertTriangle, Building2, User, Calendar, Clock, CheckCircle, Play, CalendarIcon, ChevronDown, ChevronUp } from "lucide-react";
import { Issue } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { Link } from "wouter";
import { format, differenceInDays } from "date-fns";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { IssueRaciSummary } from "@/components/issues/raci-summary";

interface MyAssignedIssuesProps {
  teamId: string;
}

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case "1": return "bg-red-500";  // Critical
    case "2": return "bg-orange-500";  // High  
    case "3": return "bg-yellow-500";  // Medium
    case "4": return "bg-blue-500";   // Low
    case "5": return "bg-gray-500";   // Level 5
    default: return "bg-gray-500";
  }
};

const getPriorityBorderColor = (priority: string) => {
  switch (priority) {
    case "1": return "border-red-500";  // Critical
    case "2": return "border-orange-500";  // High
    case "3": return "border-yellow-500";  // Medium
    case "4": return "border-blue-500";   // Low
    case "5": return "border-gray-500";   // Level 5
    default: return "border-gray-500";
  }
};

const getPriorityLabel = (priority: string) => {
  switch (priority) {
    case "1": return "#1";
    case "2": return "#2";
    case "3": return "#3";
    case "4": return "#4";
    case "5": return "#5";
    default: return "Not Set";
  }
};

const getStatusConfig = (status: string) => {
  switch (status) {
    case "open":
      return {
        label: "Open",
        icon: Bug,
        className: "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
      };
    case "in_progress":
      return {
        label: "In Progress",
        icon: Play,
        className: "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
      };
    case "resolved":
      return {
        label: "Resolved",
        icon: CheckCircle,
        className: "bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800"
      };
    case "cancelled":
      return {
        label: "Cancelled",
        icon: Clock,
        className: "bg-gray-50 dark:bg-gray-950/30 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800"
      };
    default:
      return {
        label: "Unknown",
        icon: Bug,
        className: "bg-gray-50 dark:bg-gray-950/30 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800"
      };
  }
};

export default function MyAssignedIssues({ teamId }: MyAssignedIssuesProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [showCompanyLevel5, setShowCompanyLevel5] = useState(false);
  const [editingField, setEditingField] = useState<{ issueId: string; field: 'priority' | 'status' | 'dueDate' } | null>(null);
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('myAssignedIssues_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });

  useEffect(() => {
    localStorage.setItem('myAssignedIssues_expanded', String(isExpanded));
  }, [isExpanded]);
  
  // Remove the useEffect since we're forcing fresh data with timestamp
  
  // Mutations for updating issue properties
  const updateIssueMutation = useMutation({
    mutationFn: async ({ issueId, updates }: { issueId: string; updates: Partial<Issue> }) => {
      return await apiRequest('PATCH', `/api/issues/${issueId}`, updates);
    },
    onSuccess: () => {
      // Invalidate both user assigned issues and company level 5 issues
      queryClient.invalidateQueries({ queryKey: ["/api/users/assigned-issues"] });
      queryClient.invalidateQueries({ queryKey: ["/api/company/level5-issues"] });
      setEditingField(null);
      toast({
        title: "Issue updated",
        description: "The issue has been successfully updated.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error updating issue",
        description: "Failed to update the issue. Please try again.",
        variant: "destructive",
      });
      console.error('Failed to update issue:', error);
    },
  });
  
  // Helper function to prevent Link navigation when editing
  const handleFieldClick = (e: React.MouseEvent, issueId: string, field: 'priority' | 'status' | 'dueDate') => {
    e.preventDefault();
    e.stopPropagation();
    setEditingField({ issueId, field });
  };
  
  // Helper function to update issue field
  const updateIssueField = (issueId: string, field: string, value: any) => {
    updateIssueMutation.mutate({
      issueId,
      updates: { [field]: value }
    });
  };
  
  const { data: userAssignedIssues, isLoading: userIssuesLoading } = useQuery<Issue[]>({
    queryKey: ["/api/users/assigned-issues"],
    enabled: !showCompanyLevel5,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    gcTime: 10 * 60 * 1000, // Keep in cache for 10 minutes
  });

  const { data: companyLevel5Issues, isLoading: companyIssuesLoading } = useQuery<Issue[]>({
    queryKey: ["/api/company/level5-issues"],
    enabled: showCompanyLevel5,
  });

  const issues = showCompanyLevel5 ? companyLevel5Issues : userAssignedIssues;
  const isLoading = showCompanyLevel5 ? companyIssuesLoading : userIssuesLoading;

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{showCompanyLevel5 ? "Company Level 5 Issues" : "My Assigned Issues"}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-3 bg-muted rounded-lg">
                <Skeleton className="h-5 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2 mb-3" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Filter issues based on current view
  const filteredIssues = (() => {
    if (showCompanyLevel5) {
      // For company level 5 view, show all level 5 issues (already filtered by API)
      return issues?.slice(0, 10) || [];
    } else {
      // For my assigned issues view, show open issues (already filtered by API to assigned issues)
      return issues?.filter(issue => issue.status === "open").slice(0, 5) || [];
    }
  })();

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={isExpanded ? "" : "h-fit"}>
        <CardHeader className="border-b border-border py-3 sm:py-4">
          <div className="flex items-center justify-between gap-2">
            <CollapsibleTrigger asChild>
              <button 
                className="flex items-center justify-between flex-1 gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer min-h-[44px] -mx-2 px-2 rounded-md"
                data-testid="toggle-my-assigned-issues"
              >
                <CardTitle className="text-sm sm:text-lg font-semibold text-card-foreground flex items-center gap-2">
                  {showCompanyLevel5 ? "Company L5 Issues" : "My Issues"}
                </CardTitle>
                <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
              </button>
            </CollapsibleTrigger>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCompanyLevel5(!showCompanyLevel5)}
              data-testid="toggle-issue-view"
              className="min-h-[44px] flex-shrink-0"
            >
              {showCompanyLevel5 ? (
                <>
                  <User className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">My Issues</span>
                </>
              ) : (
                <>
                  <Building2 className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Company L5</span>
                </>
              )}
            </Button>
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="p-6">
        {filteredIssues.length === 0 ? (
          <div className="text-center py-8">
            <Bug className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">
              {showCompanyLevel5 ? "No level 5 issues" : "No assigned issues"}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {showCompanyLevel5 ? "No level 5 issues found across the company" : "You're all caught up!"}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredIssues.map((issue, index) => (
              <Link key={issue.id} href={`/issues/${issue.id}`}>
                <div 
                  className={`p-4 bg-muted rounded-lg border-l-4 ${getPriorityBorderColor(issue.priority || "")} hover:bg-muted/80 transition-colors cursor-pointer`}
                  data-testid={`card-issue-${index}`}
                >
                  <div className="flex items-start gap-4">
                    <div className={`w-8 h-8 ${issue.priority === "1" ? "bg-red-500" : "bg-orange-500"} bg-opacity-10 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5`}>
                      <AlertTriangle className={`w-4 h-4 ${issue.priority === "1" ? "text-red-500" : "text-orange-500"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-card-foreground font-semibold text-sm mb-1" data-testid={`text-issue-title-${index}`}>
                        {issue.title}
                      </h4>
                      {issue.description && (
                        <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{issue.description}</p>
                      )}
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Issue Level (Priority) - Editable */}
                        {editingField?.issueId === issue.id && editingField?.field === 'priority' ? (
                          <Select
                            defaultValue={issue.priority || ""}
                            onValueChange={(value) => updateIssueField(issue.id, 'priority', value)}
                            onOpenChange={(open) => !open && setEditingField(null)}
                          >
                            <SelectTrigger className="w-24 h-6 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1">Critical</SelectItem>
                              <SelectItem value="2">High</SelectItem>
                              <SelectItem value="3">Medium</SelectItem>
                              <SelectItem value="4">Low</SelectItem>
                              <SelectItem value="5">Level 5</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge 
                            className={`${getPriorityColor(issue.priority || "")} text-white text-xs font-medium px-2 py-1 cursor-pointer hover:opacity-80`}
                            onClick={(e) => handleFieldClick(e, issue.id, 'priority')}
                          >
                            {getPriorityLabel(issue.priority || "")}
                          </Badge>
                        )}
                        
                        {/* Stage (Status) - Editable */}
                        {editingField?.issueId === issue.id && editingField?.field === 'status' ? (
                          <Select
                            defaultValue={issue.status || "open"}
                            onValueChange={(value) => updateIssueField(issue.id, 'status', value)}
                            onOpenChange={(open) => !open && setEditingField(null)}
                          >
                            <SelectTrigger className="w-32 h-6 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="open">Open</SelectItem>
                              <SelectItem value="in_progress">In Progress</SelectItem>
                              <SelectItem value="resolved">Resolved</SelectItem>
                              <SelectItem value="cancelled">Cancelled</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge 
                            className={`${getStatusConfig(issue.status || "open").className} text-xs flex items-center gap-1 px-2 py-1 cursor-pointer hover:opacity-80`}
                            onClick={(e) => handleFieldClick(e, issue.id, 'status')}
                          >
                            {(() => {
                              const statusConfig = getStatusConfig(issue.status || "open");
                              const StatusIcon = statusConfig.icon;
                              return (
                                <>
                                  <StatusIcon className="h-3 w-3" />
                                  {statusConfig.label}
                                </>
                              );
                            })()}
                          </Badge>
                        )}
                        
                        {/* Due Date - Editable */}
                        {editingField?.issueId === issue.id && editingField?.field === 'dueDate' ? (
                          <Popover open={true} onOpenChange={(open) => !open && setEditingField(null)}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                className="w-auto h-6 px-2 text-xs"
                                onClick={(e) => e.preventDefault()}
                              >
                                <CalendarIcon className="h-3 w-3 mr-1" />
                                {issue.dueDate ? format(new Date(issue.dueDate), 'MMM d') : 'Set date'}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <CalendarComponent
                                mode="single"
                                selected={issue.dueDate ? new Date(issue.dueDate) : undefined}
                                onSelect={(date) => {
                                  if (date) {
                                    updateIssueField(issue.id, 'dueDate', date.toISOString());
                                  }
                                }}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                        ) : (
                          <>
                            {issue.dueDate ? (
                              <Badge 
                                variant="outline" 
                                className="text-xs flex items-center gap-1 px-2 py-1 cursor-pointer hover:opacity-80"
                                onClick={(e) => handleFieldClick(e, issue.id, 'dueDate')}
                              >
                                <Calendar className="h-3 w-3" />
                                Due: {format(new Date(issue.dueDate), 'MMM d')}
                              </Badge>
                            ) : (
                              <Badge 
                                variant="outline" 
                                className="text-xs flex items-center gap-1 px-2 py-1 cursor-pointer hover:opacity-80 text-muted-foreground"
                                onClick={(e) => handleFieldClick(e, issue.id, 'dueDate')}
                              >
                                <Calendar className="h-3 w-3" />
                                Add due date
                              </Badge>
                            )}
                          </>
                        )}
                        
                        {/* Days Since Creation */}
                        {issue.createdAt && (
                          <Badge variant="outline" className="text-xs flex items-center gap-1 px-2 py-1">
                            <Clock className="h-3 w-3" />
                            Day {differenceInDays(new Date(), new Date(issue.createdAt)) + 1}
                          </Badge>
                        )}
                        
                        {/* Team Name */}
                        {(issue as any).teamName && (
                          <Badge variant="outline" className="text-xs flex items-center gap-1 px-2 py-1">
                            <Building2 className="h-3 w-3" />
                            {(issue as any).teamName}
                          </Badge>
                        )}
                        
                        {/* Assignment Status */}
                        <span className="text-xs text-muted-foreground ml-1">
                          {issue.assigneeId ? "Assigned" : "Unassigned"}
                        </span>

                        {/* RACI Summary */}
                        <IssueRaciSummary assignments={(issue as any).raciAssignments} />
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
