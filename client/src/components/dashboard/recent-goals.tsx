import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Target } from "lucide-react";
import { Goal } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";

interface RecentGoalsProps {
  teamId: string;
}

export default function RecentGoals({ teamId }: RecentGoalsProps) {
  const { user } = useAuth();
  
  const { data: goals, isLoading } = useQuery<Goal[]>({
    queryKey: ["/api/users", user?.id, "goals"],
    enabled: !!user?.id,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Recent Goals</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-4 bg-muted rounded-lg">
                <Skeleton className="h-5 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2 mb-3" />
                <Skeleton className="h-2 w-full" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const recentGoals = goals?.slice(0, 3) || [];

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold text-card-foreground">My Goals</CardTitle>
          <a href="/goals" className="text-primary hover:underline text-sm" data-testid="link-view-all-goals">
            View all
          </a>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="space-y-4">
          {recentGoals.length === 0 ? (
            <div className="text-center py-8">
              <Target className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No goals assigned to you</p>
              <p className="text-xs text-muted-foreground mt-2">Create goals or ask your team leader to assign you goals</p>
            </div>
          ) : (
            recentGoals.map((goal, index) => (
              <div key={goal.id} className="p-4 bg-muted rounded-lg" data-testid={`card-goal-${index}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 bg-blue-500 bg-opacity-10 rounded-lg flex items-center justify-center">
                      <Target className="text-blue-500" />
                    </div>
                    <div>
                      <h4 className="font-medium text-card-foreground" data-testid={`text-goal-title-${index}`}>
                        {goal.title}
                      </h4>
                      <p className="text-muted-foreground text-sm">
                        {goal.dueDate ? `Due: ${new Date(goal.dueDate).toLocaleDateString()}` : "No due date"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <Progress value={goal.progress || 0} className="w-20" />
                    <span className="text-sm font-medium text-card-foreground" data-testid={`text-goal-progress-${index}`}>
                      {goal.progress || 0}%
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
