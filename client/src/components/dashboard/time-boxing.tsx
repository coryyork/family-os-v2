import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Clock, Target, TrendingUp, CheckSquare, ChevronDown, ChevronUp } from "lucide-react";
import { useState, useEffect } from "react";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, parseISO, startOfDay, endOfDay, isBefore, isEqual } from "date-fns";
import { useAuth } from "@/hooks/use-auth";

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

interface CombinedRingsProps {
  totalSeconds: number;
  companyGoalSeconds: number;
  totalGoalSeconds: number;
  companyGoalMax: number;
  todosCompleted: number;
  todosDueToday: number;
  size?: number;
}

function CombinedRings({ 
  totalSeconds, 
  companyGoalSeconds, 
  totalGoalSeconds, 
  companyGoalMax,
  todosCompleted,
  todosDueToday,
  size = 220 
}: CombinedRingsProps) {
  const centerX = size / 2;
  const centerY = size / 2;
  
  // Outer ring (Total Time - 8h goal) - Orange/Amber like Apple Watch Move ring
  const outerStrokeWidth = 14;
  const outerRadius = (size / 2) - (outerStrokeWidth / 2) - 10;
  const outerCircumference = 2 * Math.PI * outerRadius;
  const outerPercentage = Math.min((totalSeconds / totalGoalSeconds) * 100, 100);
  const outerOffset = outerCircumference - (outerPercentage / 100) * outerCircumference;
  
  // Middle ring (Company Goals - 4h goal) - Red/Pink like Apple Watch Exercise ring
  const middleStrokeWidth = 14;
  const middleRadius = outerRadius - outerStrokeWidth - 6;
  const middleCircumference = 2 * Math.PI * middleRadius;
  const middlePercentage = Math.min((companyGoalSeconds / companyGoalMax) * 100, 100);
  const middleOffset = middleCircumference - (middlePercentage / 100) * middleCircumference;
  
  // Inner ring (Todos Due Today) - Green like Apple Watch Stand ring
  const innerStrokeWidth = 14;
  const innerRadius = middleRadius - middleStrokeWidth - 6;
  const innerCircumference = 2 * Math.PI * innerRadius;
  // If no todos due, show as 100% complete (full ring)
  // Fill in 25% chunks for cleaner visual progression
  const rawPercentage = todosDueToday === 0 ? 100 : (todosCompleted / todosDueToday) * 100;
  const innerPercentage = rawPercentage >= 100 ? 100 : Math.floor(rawPercentage / 25) * 25;
  const innerOffset = innerCircumference - (innerPercentage / 100) * innerCircumference;
  
  // Calculate colors based on progress
  const outerColor = getProgressColor(totalSeconds, totalGoalSeconds);
  const middleColor = getProgressColor(companyGoalSeconds, companyGoalMax);
  // For todos: green when complete, yellow when partial, red when low
  const innerColor = todosDueToday === 0 ? '#7ED321' : getTodoProgressColor(todosCompleted, todosDueToday);
  
  // Format time display
  const totalHours = Math.floor(totalSeconds / 3600);
  const totalMinutes = Math.floor((totalSeconds % 3600) / 60);
  const totalDisplay = totalHours > 0 ? `${totalHours}h ${totalMinutes}m` : `${totalMinutes}m`;
  
  const companyHours = Math.floor(companyGoalSeconds / 3600);
  const companyMinutes = Math.floor((companyGoalSeconds % 3600) / 60);
  const companyDisplay = companyHours > 0 ? `${companyHours}h ${companyMinutes}m` : `${companyMinutes}m`;

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} className="transform -rotate-90">
        {/* Outer ring background (Total Time) */}
        <circle
          cx={centerX}
          cy={centerY}
          r={outerRadius}
          fill="none"
          stroke="currentColor"
          strokeWidth={outerStrokeWidth}
          className="text-muted opacity-20"
        />
        {/* Outer ring progress (Total Time) */}
        <circle
          cx={centerX}
          cy={centerY}
          r={outerRadius}
          fill="none"
          stroke={outerColor}
          strokeWidth={outerStrokeWidth}
          strokeDasharray={outerCircumference}
          strokeDashoffset={outerOffset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
        
        {/* Middle ring background (Company Goals) */}
        <circle
          cx={centerX}
          cy={centerY}
          r={middleRadius}
          fill="none"
          stroke="currentColor"
          strokeWidth={middleStrokeWidth}
          className="text-muted opacity-20"
        />
        {/* Middle ring progress (Company Goals) */}
        <circle
          cx={centerX}
          cy={centerY}
          r={middleRadius}
          fill="none"
          stroke={middleColor}
          strokeWidth={middleStrokeWidth}
          strokeDasharray={middleCircumference}
          strokeDashoffset={middleOffset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
        
        {/* Inner ring background (Todos Due Today) */}
        <circle
          cx={centerX}
          cy={centerY}
          r={innerRadius}
          fill="none"
          stroke="currentColor"
          strokeWidth={innerStrokeWidth}
          className="text-muted opacity-20"
        />
        {/* Inner ring progress (Todos Due Today) */}
        <circle
          cx={centerX}
          cy={centerY}
          r={innerRadius}
          fill="none"
          stroke={innerColor}
          strokeWidth={innerStrokeWidth}
          strokeDasharray={innerCircumference}
          strokeDashoffset={innerOffset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      
      {/* Legend below rings */}
      <div className="mt-6 space-y-3 w-full max-w-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: outerColor }} />
            <div>
              <div className="text-sm font-semibold">Total Time</div>
              <div className="text-xs text-muted-foreground">All work tracked</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-bold">{totalDisplay}</div>
            <div className="text-xs text-muted-foreground">of {Math.floor(totalGoalSeconds / 3600)}h</div>
            <div className="text-xs font-semibold" style={{ color: outerColor }}>
              {outerPercentage.toFixed(0)}%
            </div>
          </div>
        </div>
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: middleColor }} />
            <div>
              <div className="text-sm font-semibold">Company Goals</div>
              <div className="text-xs text-muted-foreground">Strategic work</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-bold">{companyDisplay}</div>
            <div className="text-xs text-muted-foreground">of {Math.floor(companyGoalMax / 3600)}h</div>
            <div className="text-xs font-semibold" style={{ color: middleColor }}>
              {middlePercentage.toFixed(0)}%
            </div>
          </div>
        </div>
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: innerColor }} />
            <div>
              <div className="text-sm font-semibold">Pending Todos</div>
              <div className="text-xs text-muted-foreground">{todosDueToday === 0 ? 'No tasks pending' : 'Due & overdue'}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-bold">{todosCompleted}/{todosDueToday}</div>
            <div className="text-xs text-muted-foreground">{todosDueToday === 0 ? 'All clear!' : 'completed'}</div>
            <div className="text-xs font-semibold" style={{ color: innerColor }}>
              {innerPercentage.toFixed(0)}%
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function getProgressColor(value: number, max: number): string {
  const percentage = (value / max) * 100;
  if (percentage >= 100) return '#FF6B35'; // Orange - exceeded
  if (percentage >= 87.5) return '#7ED321'; // Green - close to goal
  if (percentage >= 50) return '#FFD23F'; // Yellow - halfway
  return '#D0021B'; // Red - far from goal
}

function getTodoProgressColor(completed: number, total: number): string {
  if (total === 0) return '#7ED321'; // Green - no todos = all done
  const percentage = (completed / total) * 100;
  if (percentage >= 100) return '#7ED321'; // Green - all complete
  if (percentage >= 75) return '#34D399'; // Light green - mostly done
  if (percentage >= 50) return '#FFD23F'; // Yellow - halfway
  return '#D0021B'; // Red - far from goal
}

interface Todo {
  id: string;
  status: string;
  dueDate?: string | null;
}

export function TimeBoxing() {
  const [view, setView] = useState<'today' | 'week' | 'month'>('today');
  const today = new Date();
  const { user } = useAuth();

  // Collapsible state with localStorage persistence
  const [isExpanded, setIsExpanded] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('timeBoxing_expanded');
      return saved !== null ? saved === 'true' : true;
    }
    return true;
  });

  useEffect(() => {
    localStorage.setItem('timeBoxing_expanded', String(isExpanded));
  }, [isExpanded]);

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

  // Get the user's timezone offset (in minutes)
  // getTimezoneOffset returns the difference between UTC and local time
  // e.g., EST (UTC-5) returns 300, meaning local time + 300 minutes = UTC
  const timezoneOffset = new Date().getTimezoneOffset();

  const { data: timeBoxingData, isLoading } = useQuery<TimeBoxingData>({
    queryKey: ['/api/time-boxing', view, dateRange[view].start, dateRange[view].end, timezoneOffset],
    queryFn: async () => {
      const params = new URLSearchParams({
        startDate: dateRange[view].start,
        endDate: dateRange[view].end,
        timezoneOffset: String(timezoneOffset),
      });
      const response = await fetch(`/api/time-boxing?${params}`);
      if (!response.ok) throw new Error('Failed to fetch time boxing data');
      return response.json();
    },
  });

  // Fetch user todos for todos due today ring
  const { data: userTodos = [] } = useQuery<Todo[]>({
    queryKey: ['/api/users', user?.id, 'todos'],
    queryFn: async () => {
      if (!user?.id) return [];
      const response = await fetch(`/api/users/${user.id}/todos`);
      if (!response.ok) throw new Error('Failed to fetch todos');
      return response.json();
    },
    enabled: !!user?.id,
  });

  // Calculate todos due today OR overdue (all pending work that needs attention)
  const todayEnd = endOfDay(today);
  const todosDueOrOverdue = userTodos.filter((todo) => {
    if (!todo.dueDate) return false;
    const dueDate = typeof todo.dueDate === 'string' ? parseISO(todo.dueDate) : todo.dueDate;
    // Include todos due today or earlier (overdue)
    return isBefore(dueDate, todayEnd) || isSameDay(dueDate, today);
  });
  const todosDueTodayCount = todosDueOrOverdue.length;
  const todosCompletedCount = todosDueOrOverdue.filter((todo) => todo.status === 'completed').length;

  const totalSeconds = timeBoxingData?.totalSeconds || 0;
  const companyGoalSeconds = timeBoxingData?.companyGoalSeconds || 0;
  const goalBreakdown = timeBoxingData?.goalBreakdown || [];

  const TOTAL_GOAL_SECONDS = 8 * 3600; // 8 hours
  const COMPANY_GOAL_SECONDS = 4 * 3600; // 4 hours

  const totalColor = getProgressColor(totalSeconds, TOTAL_GOAL_SECONDS);
  const companyColor = getProgressColor(companyGoalSeconds, COMPANY_GOAL_SECONDS);

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card data-testid="time-boxing-widget">
        <CardHeader className="py-3 sm:py-4">
          <CollapsibleTrigger asChild>
            <button 
              className="flex items-center justify-between gap-2 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer w-full min-h-[44px] -mx-2 px-2 rounded-md"
              data-testid="toggle-time-boxing"
            >
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Clock className="h-5 w-5" />
                Time Boxing
              </CardTitle>
              <div className="flex items-center justify-center h-8 w-8 rounded-full bg-muted/50">
                {isExpanded ? (
                  <ChevronUp className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
            </button>
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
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
                <div className="flex justify-center">
                  <CombinedRings
                    totalSeconds={totalSeconds}
                    companyGoalSeconds={companyGoalSeconds}
                    totalGoalSeconds={TOTAL_GOAL_SECONDS}
                    companyGoalMax={COMPANY_GOAL_SECONDS}
                    todosCompleted={todosCompletedCount}
                    todosDueToday={todosDueTodayCount}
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

                    // Calculate todos for this specific day
                    const dayTodos = userTodos.filter((todo) => {
                      if (!todo.dueDate) return false;
                      const dueDate = typeof todo.dueDate === 'string' ? parseISO(todo.dueDate) : todo.dueDate;
                      return isSameDay(dueDate, day);
                    });
                    const dayTodosTotal = dayTodos.length;
                    const dayTodosCompleted = dayTodos.filter((todo) => todo.status === 'completed').length;
                    const dayTodoPercentage = dayTodosTotal === 0 ? 100 : Math.min((dayTodosCompleted / dayTodosTotal) * 100, 100);
                    const dayTodoColor = dayTodosTotal === 0 ? '#7ED321' : getTodoProgressColor(dayTodosCompleted, dayTodosTotal);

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

                        {/* Combined Mini Rings */}
                        <div className="flex flex-col items-center">
                          <svg width={70} height={70} className="transform -rotate-90">
                            {/* Outer ring background (Total Time) */}
                            <circle
                              cx={35}
                              cy={35}
                              r={28}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={5}
                              className="text-muted opacity-20"
                            />
                            {/* Outer ring progress (Total Time) */}
                            <circle
                              cx={35}
                              cy={35}
                              r={28}
                              fill="none"
                              stroke={totalColor}
                              strokeWidth={5}
                              strokeDasharray={2 * Math.PI * 28}
                              strokeDashoffset={
                                2 * Math.PI * 28 * (1 - Math.min(totalSecs / TOTAL_GOAL_SECONDS, 1))
                              }
                              strokeLinecap="round"
                              className="transition-all duration-500"
                            />
                            
                            {/* Middle ring background (Company Goals) */}
                            <circle
                              cx={35}
                              cy={35}
                              r={21}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={5}
                              className="text-muted opacity-20"
                            />
                            {/* Middle ring progress (Company Goals) */}
                            <circle
                              cx={35}
                              cy={35}
                              r={21}
                              fill="none"
                              stroke={companyColor}
                              strokeWidth={5}
                              strokeDasharray={2 * Math.PI * 21}
                              strokeDashoffset={
                                2 * Math.PI * 21 * (1 - Math.min(companySecs / COMPANY_GOAL_SECONDS, 1))
                              }
                              strokeLinecap="round"
                              className="transition-all duration-500"
                            />
                            
                            {/* Inner ring background (Todos) */}
                            <circle
                              cx={35}
                              cy={35}
                              r={14}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={5}
                              className="text-muted opacity-20"
                            />
                            {/* Inner ring progress (Todos) */}
                            <circle
                              cx={35}
                              cy={35}
                              r={14}
                              fill="none"
                              stroke={dayTodoColor}
                              strokeWidth={5}
                              strokeDasharray={2 * Math.PI * 14}
                              strokeDashoffset={
                                2 * Math.PI * 14 * (1 - dayTodoPercentage / 100)
                              }
                              strokeLinecap="round"
                              className="transition-all duration-500"
                            />
                          </svg>
                          <div className="text-[10px] font-semibold mt-2">
                            {totalHours > 0 ? `${totalHours}h ${totalMinutes}m` : `${totalMinutes}m`}
                          </div>
                          <div className="text-[9px] text-muted-foreground">
                            {dayTodosCompleted}/{dayTodosTotal} tasks
                          </div>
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
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
