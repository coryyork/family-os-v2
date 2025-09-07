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
  const { data: activities, isLoading, error } = useQuery<ActivityWithUser[]>({
    queryKey: ['/api/teams', teamId, 'activities'],
    enabled: !!teamId,
  });


  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };
  
  return (
    <div className="space-y-3">
      {/* Feed Header */}
      <div className="flex items-center justify-between pb-3 border-b border-border">
        <div className="flex items-center space-x-2">
          <Activity className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-semibold text-foreground">Team Activity</h2>
        </div>
        <span className="text-xs text-muted-foreground">
          {activities?.length || 0} updates
        </span>
      </div>

      {/* Activity Feed */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="p-6 bg-card border border-border rounded-lg">
            <div className="text-center">
              <Activity className="w-8 h-8 text-muted-foreground mx-auto mb-3 animate-pulse" />
              <p className="text-sm text-muted-foreground">Loading team activity...</p>
            </div>
          </div>
        ) : error ? (
          <div className="p-6 bg-card border border-border rounded-lg">
            <div className="text-center">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">Failed to load activity feed</p>
            </div>
          </div>
        ) : !activities || activities.length === 0 ? (
          <div className="p-6 bg-card border border-border rounded-lg">
            <div className="text-center">
              <Activity className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-foreground mb-2">No activity yet</h3>
              <p className="text-xs text-muted-foreground">When your team starts working, their activity will show up here.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {activities.map((activity) => {
              const IconComponent = getActivityIcon(activity.action);
              return (
                <div key={activity.id} className="p-3 bg-card border border-border rounded-lg hover:bg-muted/30 transition-colors">
                  <div className="flex items-start space-x-3">
                    <Avatar className="h-8 w-8 flex-shrink-0">
                      <AvatarFallback className="text-xs font-medium bg-muted text-muted-foreground">
                        {getUserInitials(activity.user.name)}
                      </AvatarFallback>
                    </Avatar>
                    
                    <div className="flex-1 min-w-0">
                      {/* User and Action */}
                      <div className="flex items-center space-x-2 mb-1">
                        <span className="font-medium text-foreground text-sm">
                          {activity.user.name}
                        </span>
                        <IconComponent className={`h-3 w-3 ${getActivityColor(activity.action)}`} />
                        <span className="text-muted-foreground text-sm">
                          {getActivityMessage(activity)}
                        </span>
                      </div>
                      
                      {/* Entity Details */}
                      {activity.details && (
                        <div className="bg-muted/20 rounded-md p-2 mb-2">
                          <p className="text-xs text-foreground">
                            {activity.details}
                          </p>
                        </div>
                      )}
                      
                      {/* Footer with timestamp */}
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">
                          {activity.createdAt ? formatTimeAgo(activity.createdAt.toString()) : 'Unknown time'}
                        </span>
                        
                        <Badge 
                          variant="secondary" 
                          className="text-xs px-2 py-0.5"
                        >
                          {activity.action.replace('_', ' ')}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
