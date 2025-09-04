import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity } from "lucide-react";

interface TeamActivityProps {
  teamId: string;
}

export default function TeamActivity({ teamId }: TeamActivityProps) {
  // This would need a separate API endpoint for activity feed
  // For now showing empty state
  
  return (
    <Card>
      <CardHeader className="border-b border-border">
        <CardTitle className="text-lg font-semibold text-card-foreground">Team Activity</CardTitle>
      </CardHeader>
      <CardContent className="p-6">
        <div className="text-center py-8">
          <Activity className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No recent activity</p>
          <p className="text-sm text-muted-foreground mt-1">Activity feed will appear here</p>
        </div>
      </CardContent>
    </Card>
  );
}
