import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { formatDistanceToNow } from "date-fns";
import { Clock, Target, AlertCircle, Users } from "lucide-react";

const dailyPulseSchema = z.object({
  teamId: z.string().min(1, "Team is required"),
  accomplishmentsYesterday: z.string().min(1, "Please describe what you accomplished yesterday"),
  accomplishmentGoalId: z.string().optional(),
  goalsToday: z.string().min(1, "Please describe your goals for today"),
  goalsTodayGoalId: z.string().optional(),
  isBlocked: z.boolean(),
  blockingIssueId: z.string().optional(),
});

type DailyPulseForm = z.infer<typeof dailyPulseSchema>;

export default function DailyPulsePage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("submit");

  // Fetch user's teams
  const { data: teams = [] } = useQuery({
    queryKey: ["/api/teams"],
  });

  // Fetch user's goals
  const { data: goals = [] } = useQuery({
    queryKey: ["/api/goals"],
  });

  // Fetch user's issues
  const { data: issues = [] } = useQuery({
    queryKey: ["/api/issues"],
  });

  // Fetch yesterday's logged hours
  const { data: yesterdayData } = useQuery({
    queryKey: ["/api/daily-pulse/yesterday-hours"],
  });

  // Fetch user's reports
  const { data: userReports = [] } = useQuery({
    queryKey: ["/api/daily-pulse"],
  });

  // Fetch team reports
  const { data: teamReports = [] } = useQuery({
    queryKey: ["/api/daily-pulse/team"],
  });

  const form = useForm<DailyPulseForm>({
    resolver: zodResolver(dailyPulseSchema),
    defaultValues: {
      teamId: "",
      accomplishmentsYesterday: "",
      accomplishmentGoalId: undefined,
      goalsToday: "",
      goalsTodayGoalId: undefined,
      isBlocked: false,
      blockingIssueId: undefined,
    },
  });

  const createReportMutation = useMutation({
    mutationFn: async (data: DailyPulseForm) => {
      // Convert empty strings to undefined for optional fields
      const payload = {
        ...data,
        accomplishmentGoalId: data.accomplishmentGoalId || undefined,
        goalsTodayGoalId: data.goalsTodayGoalId || undefined,
        blockingIssueId: data.blockingIssueId || undefined,
        reportDate: new Date().toISOString(),
      };
      return apiRequest("/api/daily-pulse", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      toast({
        title: "Daily Pulse submitted",
        description: "Your report has been saved successfully.",
      });
      form.reset();
      queryClient.invalidateQueries({ queryKey: ["/api/daily-pulse"] });
      queryClient.invalidateQueries({ queryKey: ["/api/daily-pulse/team"] });
      setActiveTab("my-reports");
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to submit Daily Pulse report.",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: DailyPulseForm) => {
    createReportMutation.mutate(data);
  };

  const isBlocked = form.watch("isBlocked");

  return (
    <div className="container mx-auto p-4 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold" data-testid="title-daily-pulse">Daily Pulse</h1>
        <p className="text-muted-foreground">Track your daily progress and share with your team</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="submit" data-testid="tab-submit">Submit Report</TabsTrigger>
          <TabsTrigger value="my-reports" data-testid="tab-my-reports">My Reports</TabsTrigger>
          <TabsTrigger value="team-reports" data-testid="tab-team-reports">Team Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="submit">
          <Card>
            <CardHeader>
              <CardTitle data-testid="title-submit-report">Submit Daily Pulse Report</CardTitle>
              <CardDescription>Answer these 3 questions to stay accountable</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="teamId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Team</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-team">
                              <SelectValue placeholder="Select a team" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {teams.map((team: any) => (
                              <SelectItem key={team.id} value={team.id} data-testid={`option-team-${team.id}`}>
                                {team.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {yesterdayData && (
                    <div className="flex items-center gap-2 p-3 bg-muted rounded-md" data-testid="display-yesterday-hours">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm">
                        Yesterday you logged <strong>{yesterdayData.hours} hours</strong>
                      </span>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="flex items-start gap-2">
                      <div className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-1">
                        1
                      </div>
                      <div className="flex-1 space-y-2">
                        <FormField
                          control={form.control}
                          name="accomplishmentsYesterday"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>What did you accomplish yesterday?</FormLabel>
                              <FormControl>
                                <Textarea
                                  placeholder="Describe your accomplishments from yesterday..."
                                  className="min-h-[100px]"
                                  data-testid="input-accomplishments"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="accomplishmentGoalId"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-sm text-muted-foreground">Link to Goal (optional)</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                  <SelectTrigger data-testid="select-accomplishment-goal">
                                    <SelectValue placeholder="Select a related goal" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {goals.map((goal: any) => (
                                    <SelectItem key={goal.id} value={goal.id} data-testid={`option-accomplishment-goal-${goal.id}`}>
                                      {goal.title}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <div className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-1">
                        2
                      </div>
                      <div className="flex-1 space-y-2">
                        <FormField
                          control={form.control}
                          name="goalsToday"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>What are your goals for today?</FormLabel>
                              <FormControl>
                                <Textarea
                                  placeholder="Describe what you plan to accomplish today..."
                                  className="min-h-[100px]"
                                  data-testid="input-goals-today"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="goalsTodayGoalId"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-sm text-muted-foreground">Link to Goal (optional)</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                  <SelectTrigger data-testid="select-goals-today-goal">
                                    <SelectValue placeholder="Select a related goal" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {goals.map((goal: any) => (
                                    <SelectItem key={goal.id} value={goal.id} data-testid={`option-goals-today-goal-${goal.id}`}>
                                      {goal.title}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <div className="bg-primary text-primary-foreground rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-1">
                        3
                      </div>
                      <div className="flex-1 space-y-2">
                        <FormField
                          control={form.control}
                          name="isBlocked"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value}
                                  onCheckedChange={field.onChange}
                                  data-testid="checkbox-blocked"
                                />
                              </FormControl>
                              <div className="space-y-1 leading-none">
                                <FormLabel>Are you blocked on anything?</FormLabel>
                              </div>
                            </FormItem>
                          )}
                        />
                        {isBlocked && (
                          <FormField
                            control={form.control}
                            name="blockingIssueId"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-sm text-muted-foreground">Link to Blocking Issue (optional)</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                  <FormControl>
                                    <SelectTrigger data-testid="select-blocking-issue">
                                      <SelectValue placeholder="Select a blocking issue" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    {issues.map((issue: any) => (
                                      <SelectItem key={issue.id} value={issue.id} data-testid={`option-blocking-issue-${issue.id}`}>
                                        {issue.title}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </FormItem>
                            )}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={createReportMutation.isPending}
                    data-testid="button-submit-report"
                  >
                    {createReportMutation.isPending ? "Submitting..." : "Submit Daily Pulse"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="my-reports">
          <Card>
            <CardHeader>
              <CardTitle data-testid="title-my-reports">My Reports</CardTitle>
              <CardDescription>Your Daily Pulse history</CardDescription>
            </CardHeader>
            <CardContent>
              {userReports.length === 0 ? (
                <p className="text-muted-foreground text-center py-8" data-testid="text-no-reports">
                  No reports submitted yet. Submit your first Daily Pulse!
                </p>
              ) : (
                <div className="space-y-4">
                  {userReports.map((report: any) => (
                    <Card key={report.id} data-testid={`card-report-${report.id}`}>
                      <CardHeader>
                        <div className="flex justify-between items-start">
                          <div>
                            <CardTitle className="text-lg" data-testid={`text-report-date-${report.id}`}>
                              {new Date(report.reportDate).toLocaleDateString()}
                            </CardTitle>
                            <CardDescription data-testid={`text-report-team-${report.id}`}>
                              {report.team?.name}
                            </CardDescription>
                          </div>
                          <span className="text-sm text-muted-foreground" data-testid={`text-report-time-${report.id}`}>
                            {formatDistanceToNow(new Date(report.createdAt), { addSuffix: true })}
                          </span>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <p className="font-medium">Yesterday's Accomplishments</p>
                          </div>
                          <p className="text-sm" data-testid={`text-accomplishments-${report.id}`}>
                            {report.accomplishmentsYesterday}
                          </p>
                          {report.accomplishmentGoal && (
                            <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                              <Target className="h-3 w-3" />
                              <span data-testid={`text-accomplishment-goal-${report.id}`}>
                                Linked to: {report.accomplishmentGoal.title}
                              </span>
                            </div>
                          )}
                          {report.timeLoggedYesterday > 0 && (
                            <p className="text-sm text-muted-foreground mt-1" data-testid={`text-time-logged-${report.id}`}>
                              Time logged: {(report.timeLoggedYesterday / 3600).toFixed(2)} hours
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Target className="h-4 w-4 text-muted-foreground" />
                            <p className="font-medium">Today's Goals</p>
                          </div>
                          <p className="text-sm" data-testid={`text-goals-today-${report.id}`}>
                            {report.goalsToday}
                          </p>
                          {report.goalsTodayGoal && (
                            <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                              <Target className="h-3 w-3" />
                              <span data-testid={`text-goals-today-goal-${report.id}`}>
                                Linked to: {report.goalsTodayGoal.title}
                              </span>
                            </div>
                          )}
                        </div>

                        {report.isBlocked && (
                          <div className="bg-destructive/10 p-3 rounded-md">
                            <div className="flex items-center gap-2 mb-2">
                              <AlertCircle className="h-4 w-4 text-destructive" />
                              <p className="font-medium text-destructive">Blocked</p>
                            </div>
                            {report.blockingIssue && (
                              <p className="text-sm" data-testid={`text-blocking-issue-${report.id}`}>
                                Issue: {report.blockingIssue.title}
                              </p>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team-reports">
          <Card>
            <CardHeader>
              <CardTitle data-testid="title-team-reports">Team Reports</CardTitle>
              <CardDescription>Daily Pulse from your team members</CardDescription>
            </CardHeader>
            <CardContent>
              {teamReports.length === 0 ? (
                <p className="text-muted-foreground text-center py-8" data-testid="text-no-team-reports">
                  No team reports available yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {teamReports.map((report: any) => (
                    <Card key={report.id} data-testid={`card-team-report-${report.id}`}>
                      <CardHeader>
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="flex items-center gap-2">
                              <Users className="h-4 w-4 text-muted-foreground" />
                              <CardTitle className="text-lg" data-testid={`text-team-report-user-${report.id}`}>
                                {report.user?.name}
                              </CardTitle>
                            </div>
                            <CardDescription data-testid={`text-team-report-date-${report.id}`}>
                              {new Date(report.reportDate).toLocaleDateString()} • {report.team?.name}
                            </CardDescription>
                          </div>
                          <span className="text-sm text-muted-foreground" data-testid={`text-team-report-time-${report.id}`}>
                            {formatDistanceToNow(new Date(report.createdAt), { addSuffix: true })}
                          </span>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <p className="font-medium">Yesterday's Accomplishments</p>
                          </div>
                          <p className="text-sm" data-testid={`text-team-accomplishments-${report.id}`}>
                            {report.accomplishmentsYesterday}
                          </p>
                          {report.accomplishmentGoal && (
                            <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                              <Target className="h-3 w-3" />
                              <span data-testid={`text-team-accomplishment-goal-${report.id}`}>
                                Linked to: {report.accomplishmentGoal.title}
                              </span>
                            </div>
                          )}
                          {report.timeLoggedYesterday > 0 && (
                            <p className="text-sm text-muted-foreground mt-1" data-testid={`text-team-time-logged-${report.id}`}>
                              Time logged: {(report.timeLoggedYesterday / 3600).toFixed(2)} hours
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <Target className="h-4 w-4 text-muted-foreground" />
                            <p className="font-medium">Today's Goals</p>
                          </div>
                          <p className="text-sm" data-testid={`text-team-goals-today-${report.id}`}>
                            {report.goalsToday}
                          </p>
                          {report.goalsTodayGoal && (
                            <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                              <Target className="h-3 w-3" />
                              <span data-testid={`text-team-goals-today-goal-${report.id}`}>
                                Linked to: {report.goalsTodayGoal.title}
                              </span>
                            </div>
                          )}
                        </div>

                        {report.isBlocked && (
                          <div className="bg-destructive/10 p-3 rounded-md">
                            <div className="flex items-center gap-2 mb-2">
                              <AlertCircle className="h-4 w-4 text-destructive" />
                              <p className="font-medium text-destructive">Blocked</p>
                            </div>
                            {report.blockingIssue && (
                              <p className="text-sm" data-testid={`text-team-blocking-issue-${report.id}`}>
                                Issue: {report.blockingIssue.title}
                              </p>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
