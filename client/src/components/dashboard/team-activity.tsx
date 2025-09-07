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
    <div className="space-y-4">
      {/* Feed Header */}
      <div className="bg-card rounded-lg border border-border p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
              <Activity className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-card-foreground">Team Activity Feed</h2>
              <p className="text-xs text-muted-foreground">Stay connected with your team's progress</p>
            </div>
          </div>
          <Badge variant="secondary" className="px-2 py-1 text-xs">
            {activities?.length || 0} updates
          </Badge>
        </div>
      </div>

      {/* Activity Feed */}
      <div className="space-y-3">
        {isLoading ? (
          <Card className="p-8">
            <div className="text-center">
              <Activity className="w-12 h-12 text-muted-foreground mx-auto mb-4 animate-pulse" />
              <p className="text-muted-foreground">Loading team activity...</p>
            </div>
          </Card>
        ) : error ? (
          <Card className="p-8">
            <div className="text-center">
              <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
              <p className="text-muted-foreground">Failed to load activity feed</p>
            </div>
          </Card>
        ) : !activities || activities.length === 0 ? (
          <Card className="p-8">
            <div className="text-center">
              <Activity className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-base font-semibold text-card-foreground mb-2">No activity yet</h3>
              <p className="text-sm text-muted-foreground">When your team starts working, their activity will show up here.</p>
            </div>
          </Card>
        ) : (
          <div className="space-y-3 max-h-[600px] overflow-y-auto">
            {activities.map((activity) => {
              const IconComponent = getActivityIcon(activity.action);
              return (
                <Card key={activity.id} className="p-4 hover:shadow-md transition-all duration-200 border-l-4 border-l-transparent hover:border-l-blue-500">
                  <div className="flex items-start space-x-4">
                    <Avatar className="h-12 w-12 flex-shrink-0 ring-2 ring-background">
                      <AvatarFallback className="text-sm font-semibold bg-gradient-to-br from-blue-500 to-purple-600 text-white">
                        {getUserInitials(activity.user.name)}
                      </AvatarFallback>
                    </Avatar>
                    
                    <div className="flex-1 min-w-0">
                      {/* User and Action */}
                      <div className="flex items-center space-x-2 mb-2">
                        <span className="font-semibold text-card-foreground">
                          {activity.user.name}
                        </span>
                        <IconComponent className={`h-4 w-4 ${getActivityColor(activity.action)}`} />
                        <span className="text-muted-foreground">
                          {getActivityMessage(activity)}
                        </span>
                      </div>
                      
                      {/* Entity Details */}
                      {activity.details && (
                        <div className="bg-muted/30 rounded-lg p-3 mb-3">
                          <p className="text-sm text-card-foreground">
                            {activity.details}
                          </p>
                        </div>
                      )}
                      
                      {/* Footer with timestamp and interaction */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2 text-xs text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          <span>
                            {activity.createdAt ? formatTimeAgo(activity.createdAt.toString()) : 'Unknown time'}
                          </span>
                        </div>
                        
                        <div className="flex items-center space-x-1">
                          <Badge 
                            variant="outline" 
                            className={`text-xs ${
                              activity.action.includes('completed') || activity.action.includes('resolved') 
                                ? 'border-green-200 text-green-700 bg-green-50' 
                                : activity.action.includes('created') 
                                ? 'border-blue-200 text-blue-700 bg-blue-50'
                                : 'border-purple-200 text-purple-700 bg-purple-50'
                            }`}
                          >
                            {activity.action.replace('_', ' ')}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
