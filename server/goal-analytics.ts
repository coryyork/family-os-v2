import { db } from "./db";
import { goals, goalTeams, goalMilestones, todos, issues, teams, teamMembers, users } from "@shared/schema";
import { eq, and, or, lt, ne, count, sql, inArray } from "drizzle-orm";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "sk-missing-openai-key",
});

export interface TeamGoalAnalytics {
  totalGoals: number;
  statusBreakdown: {
    not_started: number;
    in_progress: number;
    completed: number;
    on_hold: number;
    on_track: number;
    off_track: number;
    failed: number;
    cancelled: number;
    archived: number;
  };
  completionPercentage: number;
  overdueGoals: Array<{
    id: string;
    title: string;
    dueDate: Date | null;
    status: string | null;
  }>;
  goalsWithOverdueMilestones: Array<{
    goalId: string;
    goalTitle: string;
    overdueMilestones: Array<{
      id: string;
      title: string;
      dueDate: Date | null;
    }>;
  }>;
  goalsWithOverdueTodos: Array<{
    goalId: string;
    goalTitle: string;
    overdueTodosCount: number;
  }>;
  openIssuesCount: number;
  openIssuesByGoal: Array<{
    goalId: string;
    goalTitle: string;
    openIssuesCount: number;
  }>;
  teamMemberStats: Array<{
    userId: string;
    userName: string;
    todosCompleted: number;
    overdueItemsCount: number;
  }>;
}

export interface GoalAnalysis {
  goal: {
    id: string;
    title: string;
    description: string | null;
    progress: number | null;
    status: string | null;
    dueDate: Date | null;
  };
  milestoneStats: {
    total: number;
    completed: number;
    overdue: Array<{
      id: string;
      title: string;
      dueDate: Date | null;
    }>;
  };
  todoStats: {
    total: number;
    completed: number;
    overdue: number;
    byStatus: {
      not_started: number;
      in_progress: number;
      completed: number;
      on_hold: number;
      blocked: number;
    };
  };
  issueStats: {
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
    cancelled: number;
  };
  assigneeStats: Array<{
    userId: string;
    userName: string;
    todosAssigned: number;
    todosCompleted: number;
    overdueTodos: number;
  }>;
}

export async function getTeamGoalAnalytics(teamId: string, companyId: string): Promise<TeamGoalAnalytics> {
  const now = new Date();

  // Get all goals for this team (using goalTeams junction or legacy teamId)
  const teamGoalIds = await db
    .select({ goalId: goalTeams.goalId })
    .from(goalTeams)
    .where(eq(goalTeams.teamId, teamId));

  const legacyGoals = await db
    .select({ id: goals.id })
    .from(goals)
    .where(eq(goals.teamId, teamId));

  const allGoalIds = [
    ...new Set([
      ...teamGoalIds.map(g => g.goalId),
      ...legacyGoals.map(g => g.id)
    ])
  ];

  if (allGoalIds.length === 0) {
    return {
      totalGoals: 0,
      statusBreakdown: {
        not_started: 0,
        in_progress: 0,
        completed: 0,
        on_hold: 0,
        on_track: 0,
        off_track: 0,
        failed: 0,
        cancelled: 0,
        archived: 0,
      },
      completionPercentage: 0,
      overdueGoals: [],
      goalsWithOverdueMilestones: [],
      goalsWithOverdueTodos: [],
      openIssuesCount: 0,
      openIssuesByGoal: [],
      teamMemberStats: [],
    };
  }

  // Fetch all goals
  const allGoals = await db
    .select()
    .from(goals)
    .where(inArray(goals.id, allGoalIds));

  // Status breakdown
  const statusBreakdown = {
    not_started: 0,
    in_progress: 0,
    completed: 0,
    on_hold: 0,
    on_track: 0,
    off_track: 0,
    failed: 0,
    cancelled: 0,
    archived: 0,
  };

  for (const goal of allGoals) {
    const status = goal.status || 'on_track';
    if (status in statusBreakdown) {
      statusBreakdown[status as keyof typeof statusBreakdown]++;
    }
  }

  // Completion percentage (completed goals / total goals)
  const completedCount = statusBreakdown.completed;
  const completionPercentage = allGoals.length > 0 
    ? Math.round((completedCount / allGoals.length) * 100) 
    : 0;

  // Overdue goals (dueDate < now AND status != completed)
  const overdueGoals = allGoals
    .filter(g => g.dueDate && g.dueDate < now && g.status !== 'completed')
    .map(g => ({
      id: g.id,
      title: g.title,
      dueDate: g.dueDate,
      status: g.status,
    }));

  // Overdue milestones
  const overdueMilestones = await db
    .select({
      id: goalMilestones.id,
      goalId: goalMilestones.goalId,
      title: goalMilestones.title,
      dueDate: goalMilestones.dueDate,
    })
    .from(goalMilestones)
    .where(
      and(
        inArray(goalMilestones.goalId, allGoalIds),
        eq(goalMilestones.completed, false),
        lt(goalMilestones.dueDate, now)
      )
    );

  const goalsWithOverdueMilestones: TeamGoalAnalytics['goalsWithOverdueMilestones'] = [];
  const milestonesByGoal = new Map<string, Array<{ id: string; title: string; dueDate: Date | null }>>();
  
  for (const m of overdueMilestones) {
    if (!milestonesByGoal.has(m.goalId)) {
      milestonesByGoal.set(m.goalId, []);
    }
    milestonesByGoal.get(m.goalId)!.push({
      id: m.id,
      title: m.title,
      dueDate: m.dueDate,
    });
  }

  for (const [goalId, milestones] of milestonesByGoal) {
    const goal = allGoals.find(g => g.id === goalId);
    if (goal) {
      goalsWithOverdueMilestones.push({
        goalId,
        goalTitle: goal.title,
        overdueMilestones: milestones,
      });
    }
  }

  // Overdue todos linked to goals
  const overdueTodos = await db
    .select({
      goalId: todos.goalId,
      count: count(),
    })
    .from(todos)
    .where(
      and(
        inArray(todos.goalId, allGoalIds),
        ne(todos.status, 'completed'),
        lt(todos.dueDate, now)
      )
    )
    .groupBy(todos.goalId);

  const goalsWithOverdueTodos: TeamGoalAnalytics['goalsWithOverdueTodos'] = [];
  for (const t of overdueTodos) {
    if (t.goalId) {
      const goal = allGoals.find(g => g.id === t.goalId);
      if (goal) {
        goalsWithOverdueTodos.push({
          goalId: t.goalId,
          goalTitle: goal.title,
          overdueTodosCount: Number(t.count),
        });
      }
    }
  }

  // Open issues linked to goals
  const openIssuesResult = await db
    .select({
      goalId: issues.goalId,
      count: count(),
    })
    .from(issues)
    .where(
      and(
        inArray(issues.goalId, allGoalIds),
        eq(issues.status, 'open')
      )
    )
    .groupBy(issues.goalId);

  let openIssuesCount = 0;
  const openIssuesByGoal: TeamGoalAnalytics['openIssuesByGoal'] = [];
  
  for (const i of openIssuesResult) {
    const issueCount = Number(i.count);
    openIssuesCount += issueCount;
    if (i.goalId) {
      const goal = allGoals.find(g => g.id === i.goalId);
      if (goal) {
        openIssuesByGoal.push({
          goalId: i.goalId,
          goalTitle: goal.title,
          openIssuesCount: issueCount,
        });
      }
    }
  }

  // Get team members
  const members = await db
    .select({
      userId: teamMembers.userId,
    })
    .from(teamMembers)
    .where(eq(teamMembers.teamId, teamId));

  const memberIds = members.map(m => m.userId);

  // Team member stats
  const teamMemberStats: TeamGoalAnalytics['teamMemberStats'] = [];
  
  if (memberIds.length > 0) {
    const memberUsers = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, memberIds));

    // Completed todos per member (for goals in this team)
    const completedTodosPerMember = await db
      .select({
        assigneeId: todos.assigneeId,
        count: count(),
      })
      .from(todos)
      .where(
        and(
          inArray(todos.goalId, allGoalIds),
          inArray(todos.assigneeId, memberIds),
          eq(todos.status, 'completed')
        )
      )
      .groupBy(todos.assigneeId);

    // Overdue todos per member
    const overdueTodosPerMember = await db
      .select({
        assigneeId: todos.assigneeId,
        count: count(),
      })
      .from(todos)
      .where(
        and(
          inArray(todos.goalId, allGoalIds),
          inArray(todos.assigneeId, memberIds),
          ne(todos.status, 'completed'),
          lt(todos.dueDate, now)
        )
      )
      .groupBy(todos.assigneeId);

    for (const user of memberUsers) {
      const completed = completedTodosPerMember.find(c => c.assigneeId === user.id);
      const overdue = overdueTodosPerMember.find(o => o.assigneeId === user.id);
      
      teamMemberStats.push({
        userId: user.id,
        userName: user.name,
        todosCompleted: completed ? Number(completed.count) : 0,
        overdueItemsCount: overdue ? Number(overdue.count) : 0,
      });
    }
  }

  return {
    totalGoals: allGoals.length,
    statusBreakdown,
    completionPercentage,
    overdueGoals,
    goalsWithOverdueMilestones,
    goalsWithOverdueTodos,
    openIssuesCount,
    openIssuesByGoal,
    teamMemberStats,
  };
}

export async function getGoalAnalysis(goalId: string): Promise<GoalAnalysis | null> {
  const now = new Date();

  // Get the goal
  const [goal] = await db
    .select()
    .from(goals)
    .where(eq(goals.id, goalId));

  if (!goal) {
    return null;
  }

  // Get milestones
  const milestones = await db
    .select()
    .from(goalMilestones)
    .where(eq(goalMilestones.goalId, goalId));

  const completedMilestones = milestones.filter(m => m.completed);
  const overdueMilestones = milestones
    .filter(m => !m.completed && m.dueDate && m.dueDate < now)
    .map(m => ({
      id: m.id,
      title: m.title,
      dueDate: m.dueDate,
    }));

  // Get todos linked to this goal
  const goalTodos = await db
    .select()
    .from(todos)
    .where(eq(todos.goalId, goalId));

  const todosByStatus = {
    not_started: 0,
    in_progress: 0,
    completed: 0,
    on_hold: 0,
    blocked: 0,
  };

  let overdueTodosCount = 0;
  for (const todo of goalTodos) {
    const status = todo.status || 'not_started';
    if (status in todosByStatus) {
      todosByStatus[status as keyof typeof todosByStatus]++;
    }
    if (todo.status !== 'completed' && todo.dueDate && todo.dueDate < now) {
      overdueTodosCount++;
    }
  }

  // Get issues linked to this goal
  const goalIssues = await db
    .select()
    .from(issues)
    .where(eq(issues.goalId, goalId));

  const issueStats = {
    total: goalIssues.length,
    open: goalIssues.filter(i => i.status === 'open').length,
    inProgress: goalIssues.filter(i => i.status === 'in_progress').length,
    resolved: goalIssues.filter(i => i.status === 'resolved').length,
    cancelled: goalIssues.filter(i => i.status === 'cancelled').length,
  };

  // Assignee stats - group todos by assignee
  const assigneeMap = new Map<string, { 
    userId: string; 
    todosAssigned: number; 
    todosCompleted: number; 
    overdueTodos: number;
  }>();

  for (const todo of goalTodos) {
    if (!todo.assigneeId) continue;
    
    if (!assigneeMap.has(todo.assigneeId)) {
      assigneeMap.set(todo.assigneeId, {
        userId: todo.assigneeId,
        todosAssigned: 0,
        todosCompleted: 0,
        overdueTodos: 0,
      });
    }

    const stats = assigneeMap.get(todo.assigneeId)!;
    stats.todosAssigned++;
    
    if (todo.status === 'completed') {
      stats.todosCompleted++;
    }
    
    if (todo.status !== 'completed' && todo.dueDate && todo.dueDate < now) {
      stats.overdueTodos++;
    }
  }

  // Get user names for assignees
  const assigneeIds = Array.from(assigneeMap.keys());
  const assigneeStats: GoalAnalysis['assigneeStats'] = [];

  if (assigneeIds.length > 0) {
    const assigneeUsers = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, assigneeIds));

    for (const user of assigneeUsers) {
      const stats = assigneeMap.get(user.id);
      if (stats) {
        assigneeStats.push({
          userId: user.id,
          userName: user.name,
          todosAssigned: stats.todosAssigned,
          todosCompleted: stats.todosCompleted,
          overdueTodos: stats.overdueTodos,
        });
      }
    }
  }

  return {
    goal: {
      id: goal.id,
      title: goal.title,
      description: goal.description,
      progress: goal.progress,
      status: goal.status,
      dueDate: goal.dueDate,
    },
    milestoneStats: {
      total: milestones.length,
      completed: completedMilestones.length,
      overdue: overdueMilestones,
    },
    todoStats: {
      total: goalTodos.length,
      completed: todosByStatus.completed,
      overdue: overdueTodosCount,
      byStatus: todosByStatus,
    },
    issueStats,
    assigneeStats,
  };
}

export interface AISummaryResult {
  summary: string;
  generatedAt: Date;
}

function formatTeamAnalyticsForPrompt(analytics: TeamGoalAnalytics): string {
  const lines: string[] = [];
  
  lines.push(`TEAM GOAL ANALYTICS OVERVIEW:`);
  lines.push(`- Total Goals: ${analytics.totalGoals}`);
  lines.push(`- Completion Rate: ${analytics.completionPercentage}%`);
  lines.push(``);
  
  lines.push(`GOAL STATUS BREAKDOWN:`);
  lines.push(`- Not Started: ${analytics.statusBreakdown.not_started}`);
  lines.push(`- In Progress: ${analytics.statusBreakdown.in_progress}`);
  lines.push(`- On Track: ${analytics.statusBreakdown.on_track}`);
  lines.push(`- Off Track: ${analytics.statusBreakdown.off_track}`);
  lines.push(`- Completed: ${analytics.statusBreakdown.completed}`);
  lines.push(`- On Hold: ${analytics.statusBreakdown.on_hold}`);
  lines.push(`- Failed: ${analytics.statusBreakdown.failed}`);
  lines.push(`- Cancelled: ${analytics.statusBreakdown.cancelled}`);
  lines.push(``);
  
  if (analytics.overdueGoals.length > 0) {
    lines.push(`OVERDUE GOALS (${analytics.overdueGoals.length}):`);
    for (const g of analytics.overdueGoals) {
      const dueStr = g.dueDate ? g.dueDate.toISOString().split('T')[0] : 'no due date';
      lines.push(`- "${g.title}" (status: ${g.status}, due: ${dueStr})`);
    }
    lines.push(``);
  }
  
  if (analytics.goalsWithOverdueMilestones.length > 0) {
    lines.push(`GOALS WITH OVERDUE MILESTONES:`);
    for (const g of analytics.goalsWithOverdueMilestones) {
      lines.push(`- Goal: "${g.goalTitle}"`);
      for (const m of g.overdueMilestones) {
        const dueStr = m.dueDate ? m.dueDate.toISOString().split('T')[0] : 'no due date';
        lines.push(`  • Milestone: "${m.title}" (due: ${dueStr})`);
      }
    }
    lines.push(``);
  }
  
  if (analytics.goalsWithOverdueTodos.length > 0) {
    lines.push(`GOALS WITH OVERDUE TASKS:`);
    for (const g of analytics.goalsWithOverdueTodos) {
      lines.push(`- "${g.goalTitle}": ${g.overdueTodosCount} overdue task(s)`);
    }
    lines.push(``);
  }
  
  lines.push(`OPEN ISSUES: ${analytics.openIssuesCount} total`);
  if (analytics.openIssuesByGoal.length > 0) {
    for (const g of analytics.openIssuesByGoal) {
      lines.push(`- "${g.goalTitle}": ${g.openIssuesCount} open issue(s)`);
    }
    lines.push(``);
  }
  
  if (analytics.teamMemberStats.length > 0) {
    lines.push(`TEAM MEMBER PERFORMANCE:`);
    for (const m of analytics.teamMemberStats) {
      const completionRate = m.todosCompleted > 0 ? 'active' : 'no completed tasks';
      lines.push(`- ${m.userName}: ${m.todosCompleted} tasks completed, ${m.overdueItemsCount} overdue items (${completionRate})`);
    }
  }
  
  return lines.join('\n');
}

function formatGoalAnalysisForPrompt(analysis: GoalAnalysis): string {
  const lines: string[] = [];
  
  lines.push(`GOAL DETAILS:`);
  lines.push(`- Title: "${analysis.goal.title}"`);
  lines.push(`- Description: ${analysis.goal.description || 'No description'}`);
  lines.push(`- Progress: ${analysis.goal.progress ?? 0}%`);
  lines.push(`- Status: ${analysis.goal.status || 'unknown'}`);
  if (analysis.goal.dueDate) {
    lines.push(`- Due Date: ${analysis.goal.dueDate.toISOString().split('T')[0]}`);
  }
  lines.push(``);
  
  lines.push(`MILESTONES:`);
  lines.push(`- Total: ${analysis.milestoneStats.total}`);
  lines.push(`- Completed: ${analysis.milestoneStats.completed}`);
  lines.push(`- Overdue: ${analysis.milestoneStats.overdue.length}`);
  if (analysis.milestoneStats.overdue.length > 0) {
    for (const m of analysis.milestoneStats.overdue) {
      const dueStr = m.dueDate ? m.dueDate.toISOString().split('T')[0] : 'no due date';
      lines.push(`  • "${m.title}" (due: ${dueStr})`);
    }
  }
  lines.push(``);
  
  lines.push(`TASKS:`);
  lines.push(`- Total: ${analysis.todoStats.total}`);
  lines.push(`- Completed: ${analysis.todoStats.completed}`);
  lines.push(`- Overdue: ${analysis.todoStats.overdue}`);
  lines.push(`- By Status: Not Started(${analysis.todoStats.byStatus.not_started}), In Progress(${analysis.todoStats.byStatus.in_progress}), On Hold(${analysis.todoStats.byStatus.on_hold}), Blocked(${analysis.todoStats.byStatus.blocked})`);
  lines.push(``);
  
  lines.push(`ISSUES:`);
  lines.push(`- Total: ${analysis.issueStats.total}`);
  lines.push(`- Open: ${analysis.issueStats.open}`);
  lines.push(`- In Progress: ${analysis.issueStats.inProgress}`);
  lines.push(`- Resolved: ${analysis.issueStats.resolved}`);
  lines.push(``);
  
  if (analysis.assigneeStats.length > 0) {
    lines.push(`ASSIGNEE PERFORMANCE:`);
    for (const a of analysis.assigneeStats) {
      const completionRate = a.todosAssigned > 0 
        ? Math.round((a.todosCompleted / a.todosAssigned) * 100) 
        : 0;
      lines.push(`- ${a.userName}: ${a.todosCompleted}/${a.todosAssigned} tasks completed (${completionRate}%), ${a.overdueTodos} overdue`);
    }
  }
  
  return lines.join('\n');
}

export async function generateTeamGoalAISummary(analytics: TeamGoalAnalytics): Promise<AISummaryResult> {
  const dataPrompt = formatTeamAnalyticsForPrompt(analytics);
  
  const systemPrompt = `You are an expert business analyst providing insights on team goal performance. 
Generate a concise, actionable narrative summary based on the provided analytics data.

Your summary should include:
1. **Overall Health Score** (1-10) and brief team performance assessment
2. **Success Rate**: Percentage of goals on track or completed
3. **At-Risk Goals**: Which goals are off track and likely reasons why
4. **Overdue Milestones**: Goals with overdue milestones that need immediate attention
5. **Lingering Issues**: Open issues that may be blocking progress
6. **Top Performers**: Team members with high completion rates who are excelling
7. **Needs Support**: Team members who are behind and may need help

Keep the tone professional but supportive. Focus on actionable insights.
Format your response as clear sections with bullet points where appropriate.
Keep the total length under 500 words.`;

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: dataPrompt }
    ],
    temperature: 0.7,
    max_tokens: 1000,
  });

  const summary = completion.choices[0]?.message?.content || "Unable to generate summary.";
  
  return {
    summary,
    generatedAt: new Date(),
  };
}

export async function generateGoalAIAnalysis(analysis: GoalAnalysis): Promise<AISummaryResult> {
  const dataPrompt = formatGoalAnalysisForPrompt(analysis);
  
  const systemPrompt = `You are an expert project analyst providing insights on individual goal performance.
Generate a focused, actionable analysis based on the provided goal data.

Your analysis should include:
1. **Goal Health Assessment**: Overall status and likelihood of success (1-10 score)
2. **Progress Review**: Current progress vs expected, with context
3. **Milestone Status**: Which milestones are on track vs overdue
4. **Task Completion**: Analysis of task completion rates and bottlenecks
5. **Issue Impact**: How open issues are affecting goal progress
6. **Team Contribution**: Who is contributing most and who may need support
7. **Recommendations**: 2-3 specific actions to improve goal outcomes

Keep the tone professional and solution-oriented.
Format your response with clear sections and bullet points.
Keep the total length under 400 words.`;

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: dataPrompt }
    ],
    temperature: 0.7,
    max_tokens: 800,
  });

  const summary = completion.choices[0]?.message?.content || "Unable to generate analysis.";
  
  return {
    summary,
    generatedAt: new Date(),
  };
}
