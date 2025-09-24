import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Bug, AlertTriangle, Building2, User, Calendar, Clock, CheckCircle, Play } from "lucide-react";
import { Issue } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { Link } from "wouter";
import { format, differenceInDays } from "date-fns";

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
    case "1": return "Critical";
    case "2": return "High";
    case "3": return "Medium";
    case "4": return "Low";
    case "5": return "Level 5";
    default: return "Unknown";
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
  const [showCompanyLevel5, setShowCompanyLevel5] = useState(false);
  
  const { data: teamIssues, isLoading: teamIssuesLoading } = useQuery<Issue[]>({
    queryKey: ["/api/teams", teamId, "issues"],
    enabled: !!teamId && !showCompanyLevel5,
  });

  const { data: companyLevel5Issues, isLoading: companyIssuesLoading } = useQuery<Issue[]>({
    queryKey: ["/api/company/level5-issues"],
    enabled: showCompanyLevel5,
  });

  const issues = showCompanyLevel5 ? companyLevel5Issues : teamIssues;
  const isLoading = showCompanyLevel5 ? companyIssuesLoading : teamIssuesLoading;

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
      // For my assigned issues view, filter by assignee
      return issues?.filter(issue => 
        issue.status === "open" && issue.assigneeId === user?.id
      ).slice(0, 5) || [];
    }
  })();

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold text-card-foreground">
            {showCompanyLevel5 ? "Company Level 5 Issues" : "My Assigned Issues"}
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowCompanyLevel5(!showCompanyLevel5)}
            data-testid="toggle-issue-view"
            className="ml-2"
          >
            {showCompanyLevel5 ? (
              <>
                <User className="h-4 w-4 mr-2" />
                My Issues
              </>
            ) : (
              <>
                <Building2 className="h-4 w-4 mr-2" />
                Company L5
              </>
            )}
          </Button>
        </div>
      </CardHeader>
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
                  className={`p-4 bg-muted rounded-lg border-l-4 ${getPriorityBorderColor(issue.priority || "3")} hover:bg-muted/80 transition-colors cursor-pointer`}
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
                        {/* Issue Level (Priority) */}
                        <Badge className={`${getPriorityColor(issue.priority || "3")} text-white text-xs font-medium px-2 py-1`}>
                          {getPriorityLabel(issue.priority || "3")}
                        </Badge>
                        
                        {/* Stage (Status) */}
                        {(() => {
                          const statusConfig = getStatusConfig(issue.status || "open");
                          const StatusIcon = statusConfig.icon;
                          return (
                            <Badge className={`${statusConfig.className} text-xs flex items-center gap-1 px-2 py-1`}>
                              <StatusIcon className="h-3 w-3" />
                              {statusConfig.label}
                            </Badge>
                          );
                        })()}
                        
                        {/* Due Date */}
                        {issue.dueDate && (
                          <Badge variant="outline" className="text-xs flex items-center gap-1 px-2 py-1">
                            <Calendar className="h-3 w-3" />
                            Due: {format(new Date(issue.dueDate), 'MMM d')}
                          </Badge>
                        )}
                        
                        {/* Days Since Creation */}
                        {issue.createdAt && (
                          <Badge variant="outline" className="text-xs flex items-center gap-1 px-2 py-1">
                            <Clock className="h-3 w-3" />
                            Day {differenceInDays(new Date(), new Date(issue.createdAt)) + 1}
                          </Badge>
                        )}
                        
                        {/* Assignment Status */}
                        <span className="text-xs text-muted-foreground ml-1">
                          {issue.assigneeId ? "Assigned" : "Unassigned"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
