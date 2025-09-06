import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Plus, FolderKanban } from "lucide-react";
import { Project } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";

interface ActiveProjectsProps {
  teamId: string;
}

const getStatusColor = (status: string) => {
  switch (status) {
    case "in_progress": return "bg-blue-500";
    case "review": return "bg-green-500";
    case "completed": return "bg-gray-500";
    case "todo": return "bg-yellow-500";
    default: return "bg-gray-500";
  }
};

const getStatusLabel = (status: string) => {
  switch (status) {
    case "in_progress": return "In Progress";
    case "review": return "Review";
    case "completed": return "Completed";
    case "todo": return "Planning";
    default: return status;
  }
};

export default function ActiveProjects({ teamId }: ActiveProjectsProps) {
  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ["/api/teams", teamId, "projects"],
    enabled: !!teamId,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Active Projects</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="bg-muted rounded-lg p-6 border border-border">
                <Skeleton className="h-5 w-3/4 mb-2" />
                <Skeleton className="h-4 w-1/2 mb-4" />
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-2 w-full" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const activeProjects = projects?.filter(p => p.status !== "completed" && p.status !== "cancelled") || [];

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold text-card-foreground">Active Projects</CardTitle>
          <Button size="sm" data-testid="button-new-project">
            <Plus className="w-4 h-4 mr-2" />
            New Project
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        {activeProjects.length === 0 ? (
          <div className="text-center py-8">
            <FolderKanban className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No active projects</p>
            <p className="text-sm text-muted-foreground mt-1">Create your first project to get started</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {activeProjects.map((project, index) => (
              <div key={project.id} className="bg-muted rounded-lg p-6 border border-border" data-testid={`card-project-${index}`}>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h4 className="font-semibold text-card-foreground" data-testid={`text-project-name-${index}`}>
                      {project.name}
                    </h4>
                    <p className="text-muted-foreground text-sm">{project.description}</p>
                  </div>
                  <Badge className={`${getStatusColor(project.status || "todo")} text-white text-xs font-medium`}>
                    {getStatusLabel(project.status || "todo")}
                  </Badge>
                </div>
                
                <div className="space-y-3 mb-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="text-card-foreground font-medium" data-testid={`text-project-progress-${index}`}>
                      {project.progress || 0}%
                    </span>
                  </div>
                  <Progress value={project.progress || 0} className="w-full" />
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex -space-x-2">
                    {/* Team member avatars would require separate API call */}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {project.dueDate ? `Due: ${new Date(project.dueDate).toLocaleDateString()}` : "No due date"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
