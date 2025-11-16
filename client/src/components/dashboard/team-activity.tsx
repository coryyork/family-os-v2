import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, CheckCircle, Target, AlertCircle, Users, Clock, Calendar } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { TeamActivity as TeamActivityType } from "@shared/schema";

interface TeamActivityProps {
  teamId: string;
}

type ActivityWithUser = TeamActivityType & {
  user: {
    id: string;
    name: string;
  };
  team?: {
    id: string;
    name: string;
  };
};

function getActivityIcon(action: string) {
  switch (action) {
    case 'created_todo':
    case 'completed_todo':
      return CheckCircle;
    case 'created_goal':
    case 'completed_goal':
      return Target;
    case 'created_issue':
    case 'resolved_issue':
      return AlertCircle;
    case 'joined_team':
      return Users;
    case 'user_login':
      return Clock;
    default:
      return Activity;
  }
}

function getActivityMessage(activity: ActivityWithUser): string {
  const { action, entityTitle, user } = activity;
  
  switch (action) {
    case 'created_todo':
      return `created todo "${entityTitle}"`;
    case 'completed_todo':
      return `completed todo "${entityTitle}"`;
    case 'created_goal':
      return `created goal "${entityTitle}"`;
    case 'completed_goal':
      return `completed goal "${entityTitle}"`;
    case 'created_issue':
      return `reported issue "${entityTitle}"`;
    case 'resolved_issue':
      return `resolved issue "${entityTitle}"`;
    case 'joined_team':
      return `joined the team`;
    case 'user_login':
      return `logged in`;
    default:
      return `performed ${action.replace('_', ' ')}`;
  }
}

function getActivityColor(action: string): string {
  switch (action) {
    case 'completed_todo':
    case 'completed_goal':
    case 'resolved_issue':
      return 'text-green-600';
    case 'created_todo':
    case 'created_goal':
      return 'text-blue-600';
    case 'created_issue':
      return 'text-red-600';
    case 'joined_team':
    case 'user_login':
      return 'text-purple-600';
    default:
      return 'text-gray-600';
  }
}

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
  
  if (diffInMinutes < 1) return 'just now';
  if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
  
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours}h ago`;
  
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 7) return `${diffInDays}d ago`;
  
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  });
}

export default function TeamActivity({ teamId }: TeamActivityProps) {
  // Use different API endpoint when "ALL" is selected
  const isAllTeams = teamId === "ALL";
  const queryKey = isAllTeams 
    ? ['/api/user/activities'] 
    : ['/api/teams', teamId, 'activities'];
  
  const { data: activities, isLoading, error } = useQuery<ActivityWithUser[]>({
    queryKey,
    enabled: !!teamId,
  });


  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };
  
  return (
    <Card className="h-[500px] flex flex-col">
      <CardHeader className="border-b border-border">
        <CardTitle className="text-lg font-semibold text-card-foreground">Team Activity</CardTitle>
      </CardHeader>
      <CardContent className="p-6 flex-1 flex flex-col min-h-0">
        {isLoading ? (
          <div className="text-center py-8">
            <Activity className="w-8 h-8 text-muted-foreground mx-auto mb-4 animate-pulse" />
            <p className="text-muted-foreground">Loading activity...</p>
          </div>
        ) : error ? (
          <div className="text-center py-8">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-4" />
            <p className="text-muted-foreground">Failed to load activity</p>
          </div>
        ) : !activities || activities.length === 0 ? (
          <div className="text-center py-8">
            <Activity className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">No recent activity</p>
            <p className="text-sm text-muted-foreground mt-1">Team activity will appear here</p>
          </div>
        ) : (
          <div className="space-y-4 flex-1 min-h-0 overflow-y-auto pr-2">
            {activities.map((activity) => {
              const IconComponent = getActivityIcon(activity.action);
              return (
                <div key={activity.id} className="flex items-start space-x-3 p-3 rounded-lg hover:bg-muted/50 transition-colors">
                  <Avatar className="h-8 w-8 flex-shrink-0">
                    <AvatarFallback className="text-xs font-medium">
                      {getUserInitials(activity.user.name)}
                    </AvatarFallback>
                  </Avatar>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2">
                      <IconComponent className={`h-4 w-4 ${getActivityColor(activity.action)}`} />
                      <span className="font-medium text-sm text-foreground">
                        {activity.user.name}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {getActivityMessage(activity)}
                      </span>
                    </div>
                    
                    {activity.details && (
                      <p className="text-xs text-muted-foreground mt-1 truncate">
                        {activity.details}
                      </p>
                    )}
                    
                    <div className="flex items-center space-x-2 mt-1">
                      {isAllTeams && activity.team && (
                        <>
                          <Badge variant="outline" className="text-xs px-2 py-0">
                            {activity.team.name}
                          </Badge>
                          <span className="text-muted-foreground">•</span>
                        </>
                      )}
                      <Calendar className="h-3 w-3 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">
                        {activity.createdAt ? formatTimeAgo(typeof activity.createdAt === 'string' ? activity.createdAt : activity.createdAt.toISOString()) : 'Unknown time'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
