import { Card, CardContent } from "@/components/ui/card";
import { Target, FolderKanban, CheckSquare, Bug, TrendingUp, AlertTriangle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface StatsCardsProps {
  stats?: {
    activeGoals: number;
    totalProjects: number;
    openTodos: number;
    openIssues: number;
    criticalIssues: number;
  };
  isLoading: boolean;
}

export default function StatsCards({ stats, isLoading }: StatsCardsProps) {
  if (isLoading || !stats) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-6">
              <Skeleton className="h-4 w-24 mb-2" />
              <Skeleton className="h-8 w-16 mb-2" />
              <Skeleton className="h-4 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const statsData = [
    {
      title: "Active Goals",
      value: stats.activeGoals,
      change: "+2 this week",
      changeType: "positive",
      icon: Target,
      color: "hsl(203.8863, 88.2845%, 53.1373%)",
    },
    {
      title: "Projects", 
      value: stats.totalProjects,
      change: "3 completed",
      changeType: "positive",
      icon: FolderKanban,
      color: "hsl(159.7826, 100%, 36.0784%)",
    },
    {
      title: "Open Todos",
      value: stats.openTodos,
      change: "5 due today",
      changeType: "neutral",
      icon: CheckSquare,
      color: "hsl(42.0290, 92.8251%, 56.2745%)",
    },
    {
      title: "Issues",
      value: stats.openIssues,
      change: `${stats.criticalIssues} critical`,
      changeType: "negative",
      icon: Bug,
      color: "hsl(356.3033, 90.5579%, 54.3137%)",
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {statsData.map((stat, index) => {
        const Icon = stat.icon;
        const ChangeIcon = stat.changeType === "positive" ? TrendingUp : 
                          stat.changeType === "negative" ? AlertTriangle : TrendingUp;
        
        return (
          <Card key={stat.title} data-testid={`card-stat-${index}`}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-muted-foreground text-sm font-medium">{stat.title}</p>
                  <p className="text-3xl font-bold text-card-foreground mt-1" data-testid={`text-stat-value-${index}`}>
                    {stat.value}
                  </p>
                  <p className={cn(
                    "text-sm mt-1 flex items-center",
                    stat.changeType === "positive" && "text-green-600",
                    stat.changeType === "negative" && "text-red-600",
                    stat.changeType === "neutral" && "text-yellow-600"
                  )}>
                    <ChangeIcon className="w-3 h-3 mr-1" />
                    {stat.change}
                  </p>
                </div>
                <div 
                  className="p-3 rounded-full opacity-10"
                  style={{ backgroundColor: stat.color }}
                >
                  <Icon className="text-lg" style={{ color: stat.color }} />
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
