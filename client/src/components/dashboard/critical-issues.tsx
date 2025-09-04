import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bug, AlertTriangle } from "lucide-react";
import { Issue } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";

interface CriticalIssuesProps {
  teamId: string;
}

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case "critical": return "bg-red-500";
    case "high": return "bg-orange-500";
    case "medium": return "bg-yellow-500";
    case "low": return "bg-green-500";
    default: return "bg-gray-500";
  }
};

const getPriorityBorderColor = (priority: string) => {
  switch (priority) {
    case "critical": return "border-red-500";
    case "high": return "border-orange-500";
    case "medium": return "border-yellow-500";
    case "low": return "border-green-500";
    default: return "border-gray-500";
  }
};

export default function CriticalIssues({ teamId }: CriticalIssuesProps) {
  const { data: issues, isLoading } = useQuery<Issue[]>({
    queryKey: ["/api/teams", teamId, "issues"],
    enabled: !!teamId,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Critical Issues</CardTitle>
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

  const criticalIssues = issues?.filter(issue => 
    issue.status === "open" && (issue.priority === "critical" || issue.priority === "high")
  ).slice(0, 5) || [];

  const criticalCount = issues?.filter(issue => 
    issue.status === "open" && issue.priority === "critical"
  ).length || 0;

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold text-card-foreground">Critical Issues</CardTitle>
          {criticalCount > 0 && (
            <Badge variant="destructive" data-testid="badge-critical-count">
              {criticalCount} Critical
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-6">
        {criticalIssues.length === 0 ? (
          <div className="text-center py-8">
            <Bug className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No critical issues</p>
            <p className="text-sm text-muted-foreground mt-1">Your team is running smoothly!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {criticalIssues.map((issue, index) => (
              <div 
                key={issue.id} 
                className={`p-3 bg-muted rounded-lg border-l-4 ${getPriorityBorderColor(issue.priority || "medium")}`}
                data-testid={`card-issue-${index}`}
              >
                <div className="flex items-start space-x-3">
                  <div className={`w-6 h-6 ${issue.priority === "critical" ? "bg-red-500" : "bg-orange-500"} bg-opacity-10 rounded-full flex items-center justify-center flex-shrink-0 mt-1`}>
                    <AlertTriangle className={`text-xs ${issue.priority === "critical" ? "text-red-500" : "text-orange-500"}`} />
                  </div>
                  <div className="flex-1">
                    <p className="text-card-foreground font-medium" data-testid={`text-issue-title-${index}`}>
                      {issue.title}
                    </p>
                    <p className="text-xs text-muted-foreground mb-2">{issue.description}</p>
                    <div className="flex items-center space-x-2">
                      <Badge className={`${getPriorityColor(issue.priority || "medium")} text-white text-xs font-medium`}>
                        {(issue.priority || "medium").charAt(0).toUpperCase() + (issue.priority || "medium").slice(1)}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {issue.assigneeId ? "Assigned" : "Unassigned"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
