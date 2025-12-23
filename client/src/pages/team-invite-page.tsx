import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Team, User } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Users, CheckCircle, AlertCircle, Loader2 } from "lucide-react";

const joinTeamSchema = z.object({
  name: z.string().min(1, "Name is required"),
  username: z.string().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type JoinTeamFormData = z.infer<typeof joinTeamSchema>;

export default function TeamInvitePage() {
  const { teamId } = useParams();
  const [location, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [isJoined, setIsJoined] = useState(false);

  // Fetch team information using public endpoint (doesn't require auth)
  const { data: team, isLoading: teamLoading, error: teamError } = useQuery<Team>({
    queryKey: ["/api/teams", teamId, "public-info"],
    enabled: !!teamId,
  });

  const joinForm = useForm<JoinTeamFormData>({
    resolver: zodResolver(joinTeamSchema),
    defaultValues: {
      name: "",
      username: "",
      password: "",
    },
  });

  const joinTeamMutation = useMutation({
    mutationFn: async (data: JoinTeamFormData) => {
      if (!team) throw new Error("Team not found");
      
      const res = await apiRequest("POST", "/api/join-team", {
        ...data,
        teamId: team.id,
        companyId: team.companyId,
      });
      return await res.json();
    },
    onSuccess: (data) => {
      setIsJoined(true);
      toast({
        title: "Welcome to the team!",
        description: `You've successfully joined ${team?.name}. Please sign in with your credentials.`,
      });
      
      // Redirect to login page
      setTimeout(() => {
        setLocation("/auth");
      }, 2000);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to join team",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onJoinTeam = (data: JoinTeamFormData) => {
    joinTeamMutation.mutate(data);
  };

  // If user is already logged in, try to join the team directly
  const joinExistingUserMutation = useMutation({
    mutationFn: async () => {
      if (!team || !user) throw new Error("Missing team or user");
      
      const res = await apiRequest("POST", "/api/join-existing-user", {
        teamId: team.id,
        userId: user.id,
      });
      return await res.json();
    },
    onSuccess: () => {
      setIsJoined(true);
      toast({
        title: "Joined team!",
        description: `You've been added to ${team?.name}`,
      });
      setTimeout(() => {
        setLocation("/");
      }, 2000);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to join team",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleExistingUserJoin = () => {
    joinExistingUserMutation.mutate();
  };

  if (teamLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading team information...</p>
        </div>
      </div>
    );
  }

  if (teamError || !team) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-8">
            <div className="text-center">
              <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                Team Not Found
              </h3>
              <p className="text-muted-foreground mb-4">
                The team invitation link you're trying to access is invalid or has expired.
              </p>
              <Button onClick={() => setLocation("/")}>
                Go to Homepage
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isJoined) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-8">
            <div className="text-center">
              <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                Welcome to {team.name}!
              </h3>
              <p className="text-muted-foreground mb-4">
                You've successfully joined the team. Redirecting you to the dashboard...
              </p>
              <div className="flex items-center justify-center">
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                <span className="text-sm text-muted-foreground">Redirecting...</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md mx-4 sm:mx-0">
        <CardHeader className="text-center px-4 sm:px-6">
          <div className="flex items-center justify-center space-x-2 mb-2">
            <Users className="h-6 w-6 text-primary" />
            <CardTitle className="text-xl sm:text-2xl">Join Team</CardTitle>
          </div>
          <CardDescription className="text-sm sm:text-base">
            You've been invited to join <strong>{team.name}</strong>
          </CardDescription>
          {team.description && (
            <p className="text-xs sm:text-sm text-muted-foreground mt-2">
              {team.description}
            </p>
          )}
        </CardHeader>
        
        <CardContent className="px-4 sm:px-6">
          {user ? (
            // User is already logged in
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-sm text-muted-foreground mb-4">
                  Welcome back, <strong>{user.name}</strong>!
                </p>
              </div>
              <Button
                onClick={handleExistingUserJoin}
                disabled={joinExistingUserMutation.isPending}
                className="w-full"
                data-testid="button-join-existing"
              >
                {joinExistingUserMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Join {team.name}
              </Button>
            </div>
          ) : (
            // User needs to create account
            <Form {...joinForm}>
              <form onSubmit={joinForm.handleSubmit(onJoinTeam)} className="space-y-4">
                <FormField
                  control={joinForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full Name</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="Enter your full name" 
                          data-testid="input-join-name"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={joinForm.control}
                  name="username"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email Address</FormLabel>
                      <FormControl>
                        <Input 
                          type="email"
                          placeholder="Enter your email address" 
                          data-testid="input-join-email"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={joinForm.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <Input 
                          type="password"
                          placeholder="Create a password" 
                          data-testid="input-join-password"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <Button 
                  type="submit" 
                  disabled={joinTeamMutation.isPending}
                  className="w-full"
                  data-testid="button-join-team"
                >
                  {joinTeamMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : null}
                  Join {team.name}
                </Button>
              </form>
            </Form>
          )}
          
          <div className="mt-4 pt-4 border-t border-border text-center">
            <p className="text-xs text-muted-foreground px-2">
              Already have an account?{" "}
              <Button 
                variant="link" 
                className="h-auto p-0 text-xs"
                onClick={() => setLocation("/auth")}
              >
                Sign in instead
              </Button>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}