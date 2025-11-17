import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Clock, Target, TrendingUp } from "lucide-react";
import { useState } from "react";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay } from "date-fns";

interface TimeEntry {
  id: string;
  userId: string;
  todoId: string;
  startTime: string;
  endTime: string | null;
  duration: number | null;
  description: string | null;
  isRunning: boolean;
  todo?: {
    id: string;
    title: string;
    goals?: Array<{
      id: string;
      title: string;
      priority: 'company' | 'team' | 'personal';
    }>;
  };
}

interface TimeBoxingData {
  totalSeconds: number;
  companyGoalSeconds: number;
  goalBreakdown: Array<{
    goalId: string;
    goalTitle: string;
    priority: 'company' | 'team' | 'personal';
    seconds: number;
  }>;
  dailyData: Array<{
    date: string;
    totalSeconds: number;
    companyGoalSeconds: number;
  }>;
}

interface CircularProgressProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  label: string;
  sublabel: string;
}

function CircularProgress({ value, max, size = 160, strokeWidth = 12, color, label, sublabel }: CircularProgressProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const percentage = Math.min((value / max) * 100, 100);
  const offset = circumference - (percentage / 100) * circumference;

  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const displayTime = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  const goalHours = Math.floor(max / 3600);

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted opacity-20"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dy="-0.3em"
          className="text-2xl font-bold fill-current transform rotate-90"
          style={{ transformOrigin: 'center' }}
        >
          {displayTime}
        </text>
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dy="1.2em"
          className="text-sm fill-muted-foreground transform rotate-90"
          style={{ transformOrigin: 'center' }}
        >
          of {goalHours}h
        </text>
      </svg>
      <div className="mt-4 text-center">
        <div className="font-semibold text-sm">{label}</div>
        <div className="text-xs text-muted-foreground">{sublabel}</div>
        <div className="text-lg font-bold mt-1" style={{ color }}>
          {percentage.toFixed(0)}%
        </div>
      </div>
    </div>
  );
}

function getProgressColor(value: number, max: number): string {
  const percentage = (value / max) * 100;
  if (percentage >= 100) return '#00C7BE'; // Cyan - exceeded
  if (percentage >= 87.5) return '#7ED321'; // Green - close to goal
  if (percentage >= 50) return '#F5A623'; // Yellow/Orange - halfway
  return '#D0021B'; // Red - far from goal
}

export function TimeBoxing() {
  const [view, setView] = useState<'today' | 'week' | 'month'>('today');
  const today = new Date();

  // Calculate date range based on view
  const dateRange = {
    today: { start: format(today, 'yyyy-MM-dd'), end: format(today, 'yyyy-MM-dd') },
    week: {
      start: format(startOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      end: format(endOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
    },
    month: {
      start: format(startOfMonth(today), 'yyyy-MM-dd'),
      end: format(endOfMonth(today), 'yyyy-MM-dd'),
    },
  };

  const { data: timeBoxingData, isLoading } = useQuery<TimeBoxingData>({
    queryKey: ['/api/time-boxing', view, dateRange[view].start, dateRange[view].end],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: dateRange[view].start,
        endDate: dateRange[view].end,
      });
      const response = await fetch(`/api/time-boxing?${params}`);
      if (!response.ok) throw new Error('Failed to fetch time boxing data');
      return response.json();
    },
  });

  const totalSeconds = timeBoxingData?.totalSeconds || 0;
  const companyGoalSeconds = timeBoxingData?.companyGoalSeconds || 0;
  const goalBreakdown = timeBoxingData?.goalBreakdown || [];

  const TOTAL_GOAL_SECONDS = 8 * 3600; // 8 hours
  const COMPANY_GOAL_SECONDS = 4 * 3600; // 4 hours

  const totalColor = getProgressColor(totalSeconds, TOTAL_GOAL_SECONDS);
  const companyColor = getProgressColor(companyGoalSeconds, COMPANY_GOAL_SECONDS);

  return (
    <Card data-testid="time-boxing-widget">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          Time Boxing
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={view} onValueChange={(v) => setView(v as any)} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="today" data-testid="tab-today">Today</TabsTrigger>
            <TabsTrigger value="week" data-testid="tab-week">Week</TabsTrigger>
            <TabsTrigger value="month" data-testid="tab-month">Month</TabsTrigger>
          </TabsList>

          <TabsContent value="today" className="space-y-6 mt-6">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-muted-foreground">Loading...</div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 justify-items-center">
                  <CircularProgress
                    value={totalSeconds}
                    max={TOTAL_GOAL_SECONDS}
                    color={totalColor}
                    label="Total Time"
                    sublabel="All work tracked"
                  />
                  <CircularProgress
                    value={companyGoalSeconds}
                    max={COMPANY_GOAL_SECONDS}
                    color={companyColor}
                    label="Company Goals"
                    sublabel="Strategic work"
                  />
                </div>

                {goalBreakdown.length > 0 && (
                  <div className="mt-6 space-y-2">
                    <h3 className="font-semibold text-sm flex items-center gap-2">
                      <Target className="h-4 w-4" />
                      Goal Breakdown
                    </h3>
                    <div className="space-y-2">
                      {goalBreakdown.map((goal) => {
                        const hours = Math.floor(goal.seconds / 3600);
                        const minutes = Math.floor((goal.seconds % 3600) / 60);
                        const timeDisplay = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
                        const percentage = ((goal.seconds / totalSeconds) * 100).toFixed(0);

                        return (
                          <div
                            key={goal.goalId}
                            className="flex items-center justify-between p-2 rounded-md bg-muted/50"
                          >
                            <div className="flex items-center gap-2">
                              <div
                                className={`px-2 py-0.5 rounded text-xs font-medium ${
                                  goal.priority === 'company'
                                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200'
                                    : goal.priority === 'team'
                                    ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-200'
                                    : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200'
                                }`}
                              >
                                {goal.priority}
                              </div>
                              <span className="text-sm font-medium">{goal.goalTitle}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm text-muted-foreground">{percentage}%</span>
                              <span className="text-sm font-semibold">{timeDisplay}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {goalBreakdown.length === 0 && !isLoading && (
                  <div className="text-center py-8 text-muted-foreground">
                    <TrendingUp className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No time tracked today</p>
                    <p className="text-sm mt-1">Start a timer to track your work</p>
                  </div>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="week" className="mt-6">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-muted-foreground">Loading...</div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-4">
                {(() => {
                  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
                  const weekDays = eachDayOfInterval({
                    start: weekStart,
                    end: endOfWeek(today, { weekStartsOn: 1 }),
                  });

                  return weekDays.map((day, index) => {
                    const dateStr = format(day, 'yyyy-MM-dd');
                    const dayData = timeBoxingData?.dailyData.find(d => d.date === dateStr);
                    const totalSecs = dayData?.totalSeconds || 0;
                    const companySecs = dayData?.companyGoalSeconds || 0;
                    const isToday = isSameDay(day, today);

                    const totalColor = getProgressColor(totalSecs, TOTAL_GOAL_SECONDS);
                    const companyColor = getProgressColor(companySecs, COMPANY_GOAL_SECONDS);

                    const totalHours = Math.floor(totalSecs / 3600);
                    const totalMinutes = Math.floor((totalSecs % 3600) / 60);
                    const companyHours = Math.floor(companySecs / 3600);
                    const companyMinutes = Math.floor((companySecs % 3600) / 60);

                    return (
                      <div
                        key={dateStr}
                        className={`flex flex-col items-center p-3 rounded-lg ${
                          isToday ? 'bg-primary/5 border-2 border-primary' : 'bg-muted/30'
                        }`}
                        data-testid={`week-day-${index}`}
                      >
                        <div className="text-xs font-semibold mb-1">
                          {format(day, 'EEE')}
                        </div>
                        <div className="text-xs text-muted-foreground mb-2">
                          {format(day, 'MMM d')}
                        </div>

                        {/* Total Time Mini Ring */}
                        <div className="flex flex-col items-center mb-3">
                          <svg width={60} height={60} className="transform -rotate-90">
                            <circle
                              cx={30}
                              cy={30}
                              r={24}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={4}
                              className="text-muted opacity-20"
                            />
                            <circle
                              cx={30}
                              cy={30}
                              r={24}
                              fill="none"
                              stroke={totalColor}
                              strokeWidth={4}
                              strokeDasharray={2 * Math.PI * 24}
                              strokeDashoffset={
                                2 * Math.PI * 24 * (1 - Math.min(totalSecs / TOTAL_GOAL_SECONDS, 1))
                              }
                              strokeLinecap="round"
                              className="transition-all duration-500"
                            />
                          </svg>
                          <div className="text-[10px] font-semibold mt-1">
                            {totalHours > 0 ? `${totalHours}h ${totalMinutes}m` : `${totalMinutes}m`}
                          </div>
                          <div className="text-[9px] text-muted-foreground">Total</div>
                        </div>

                        {/* Company Goal Mini Ring */}
                        <div className="flex flex-col items-center">
                          <svg width={60} height={60} className="transform -rotate-90">
                            <circle
                              cx={30}
                              cy={30}
                              r={24}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={4}
                              className="text-muted opacity-20"
                            />
                            <circle
                              cx={30}
                              cy={30}
                              r={24}
                              fill="none"
                              stroke={companyColor}
                              strokeWidth={4}
                              strokeDasharray={2 * Math.PI * 24}
                              strokeDashoffset={
                                2 * Math.PI * 24 * (1 - Math.min(companySecs / COMPANY_GOAL_SECONDS, 1))
                              }
                              strokeLinecap="round"
                              className="transition-all duration-500"
                            />
                          </svg>
                          <div className="text-[10px] font-semibold mt-1">
                            {companyHours > 0
                              ? `${companyHours}h ${companyMinutes}m`
                              : `${companyMinutes}m`}
                          </div>
                          <div className="text-[9px] text-muted-foreground">Company</div>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            )}
          </TabsContent>

          <TabsContent value="month" className="mt-6">
            <div className="text-center text-muted-foreground py-12">
              Month view coming soon
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
