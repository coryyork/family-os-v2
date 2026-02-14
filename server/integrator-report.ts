import { db } from "./db";
import { teams, todos, goals, goalTeams, issues, scorecardLineItems, scorecardEntries, dailyPulseReports, teamMembers, users } from "@shared/schema";
import { eq, and, sql, desc, gte, lt, ne, count, inArray } from "drizzle-orm";
import OpenAI from "openai";

export interface IntegratorReport {
  generatedAt: string;
  companyId: string;
  healthScore: number;
  summary: string;
  priorities: { title: string; description: string; severity: 'critical' | 'warning' | 'info' }[];
  teamBreakdowns: {
    teamId: string;
    teamName: string;
    overdueTodos: number;
    openIssues: number;
    staleGoals: number;
    pulseParticipation: number;
    completionRate: number;
  }[];
  peopleNeedingFollowUp: {
    userId: string;
    userName: string;
    reasons: string[];
  }[];
  wins: string[];
  rawData: {
    totalOverdueTodos: number;
    totalOpenIssues: number;
    totalStaleGoals: number;
    avgPulseParticipation: number;
    avgCompletionRate: number;
    todosCompletedLast7Days: number;
    totalActiveTodos: number;
  };
}

interface SnapshotData {
  teamBreakdowns: IntegratorReport['teamBreakdowns'];
  rawData: IntegratorReport['rawData'];
  overdueTodoDetails: { teamId: string; teamName: string; assigneeId: string | null; assigneeName: string; count: number }[];
  staleGoalDetails: { teamId: string; teamName: string; goalTitle: string; assigneeId: string | null; assigneeName: string }[];
  openIssueDetails: { teamId: string; teamName: string; priority: string | null; count: number }[];
  missedScorecardDetails: { ownerId: string; ownerName: string; lineItemTitle: string; goalValue: string | null; actualValue: string | null }[];
  peopleWithOverdueTodos: { userId: string; userName: string; count: number }[];
  recentlyCompletedTodos: number;
}

function getBusinessDaysAgo(days: number): Date {
  const date = new Date();
  let counted = 0;
  while (counted < days) {
    date.setDate(date.getDate() - 1);
    const dayOfWeek = date.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      counted++;
    }
  }
  date.setHours(0, 0, 0, 0);
  return date;
}

async function aggregateData(companyId: string): Promise<SnapshotData> {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const threeBusinessDaysAgo = getBusinessDaysAgo(3);

  const companyTeams = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(eq(teams.companyId, companyId));

  if (companyTeams.length === 0) {
    return {
      teamBreakdowns: [],
      rawData: {
        totalOverdueTodos: 0,
        totalOpenIssues: 0,
        totalStaleGoals: 0,
        avgPulseParticipation: 0,
        avgCompletionRate: 0,
        todosCompletedLast7Days: 0,
        totalActiveTodos: 0,
      },
      overdueTodoDetails: [],
      staleGoalDetails: [],
      openIssueDetails: [],
      missedScorecardDetails: [],
      peopleWithOverdueTodos: [],
      recentlyCompletedTodos: 0,
    };
  }

  const teamIds = companyTeams.map(t => t.id);
  const teamMap = new Map(companyTeams.map(t => [t.id, t.name]));

  const [
    overdueTodosResult,
    openIssuesResult,
    staleGoalsResult,
    completedLast7Days,
    activeTodosResult,
    pulseReportsResult,
    teamMembersResult,
    missedScorecards,
  ] = await Promise.all([
    db
      .select({
        teamId: todos.teamId,
        assigneeId: todos.assigneeId,
        cnt: count(),
      })
      .from(todos)
      .where(
        and(
          inArray(todos.teamId, teamIds),
          lt(todos.dueDate, now),
          ne(todos.status, 'completed'),
          eq(todos.archived, false)
        )
      )
      .groupBy(todos.teamId, todos.assigneeId),

    db
      .select({
        teamId: issues.teamId,
        priority: issues.priority,
        cnt: count(),
      })
      .from(issues)
      .where(
        and(
          inArray(issues.teamId, teamIds),
          eq(issues.status, 'open'),
          eq(issues.archived, false)
        )
      )
      .groupBy(issues.teamId, issues.priority),

    db
      .select({
        goalId: goals.id,
        goalTitle: goals.title,
        assigneeId: goals.assigneeId,
        status: goals.status,
      })
      .from(goals)
      .innerJoin(goalTeams, eq(goals.id, goalTeams.goalId))
      .where(
        and(
          inArray(goalTeams.teamId, teamIds),
          eq(goals.archived, false),
          lt(goals.updatedAt, sevenDaysAgo),
          sql`${goals.status} IN ('on_track', 'at_risk')`
        )
      ),

    db
      .select({ cnt: count() })
      .from(todos)
      .where(
        and(
          inArray(todos.teamId, teamIds),
          eq(todos.status, 'completed'),
          gte(todos.dueDate, sevenDaysAgo),
          eq(todos.archived, false)
        )
      ),

    db
      .select({ cnt: count() })
      .from(todos)
      .where(
        and(
          inArray(todos.teamId, teamIds),
          ne(todos.status, 'completed'),
          eq(todos.archived, false)
        )
      ),

    db
      .select({
        teamId: dailyPulseReports.teamId,
        userId: dailyPulseReports.userId,
      })
      .from(dailyPulseReports)
      .where(
        and(
          inArray(dailyPulseReports.teamId, teamIds),
          gte(dailyPulseReports.reportDate, threeBusinessDaysAgo)
        )
      ),

    db
      .select({
        teamId: teamMembers.teamId,
        userId: teamMembers.userId,
      })
      .from(teamMembers)
      .where(inArray(teamMembers.teamId, teamIds)),

    db
      .select({
        ownerId: scorecardLineItems.ownerId,
        lineItemTitle: scorecardLineItems.title,
        goalValue: scorecardLineItems.goalValue,
        value: scorecardEntries.value,
        teamId: scorecardLineItems.teamId,
      })
      .from(scorecardEntries)
      .innerJoin(scorecardLineItems, eq(scorecardEntries.lineItemId, scorecardLineItems.id))
      .where(
        and(
          inArray(scorecardLineItems.teamId, teamIds),
          sql`${scorecardLineItems.goalValue} IS NOT NULL`,
          sql`${scorecardEntries.value} IS NOT NULL`
        )
      )
      .orderBy(desc(scorecardEntries.periodStart)),
  ]);

  const staleGoalsByTeam: { goalId: string; goalTitle: string; assigneeId: string | null; teamId: string }[] = [];
  const seenGoalIds = new Set<string>();
  for (const row of staleGoalsResult as any[]) {
    const goalId = row.goals?.id || row.id;
    const goalTitle = row.goals?.title || row.goalTitle;
    const assigneeId = row.goals?.assigneeId || row.assigneeId;
    const teamId = row.goal_teams?.teamId || row.teamId;
    if (goalId && !seenGoalIds.has(goalId)) {
      seenGoalIds.add(goalId);
      staleGoalsByTeam.push({ goalId, goalTitle, assigneeId, teamId });
    }
  }

  const allUserIds = new Set<string>();
  for (const r of overdueTodosResult) {
    if (r.assigneeId) allUserIds.add(r.assigneeId);
  }
  for (const g of staleGoalsByTeam) {
    if (g.assigneeId) allUserIds.add(g.assigneeId);
  }
  for (const s of missedScorecards) {
    if (s.ownerId) allUserIds.add(s.ownerId);
  }

  let userMap = new Map<string, string>();
  if (allUserIds.size > 0) {
    const userRows = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, Array.from(allUserIds)));
    userMap = new Map(userRows.map(u => [u.id, u.name]));
  }

  const memberCountByTeam = new Map<string, Set<string>>();
  for (const tm of teamMembersResult) {
    if (!memberCountByTeam.has(tm.teamId)) {
      memberCountByTeam.set(tm.teamId, new Set());
    }
    memberCountByTeam.get(tm.teamId)!.add(tm.userId);
  }

  const pulseByTeam = new Map<string, Set<string>>();
  for (const pr of pulseReportsResult) {
    if (!pulseByTeam.has(pr.teamId)) {
      pulseByTeam.set(pr.teamId, new Set());
    }
    pulseByTeam.get(pr.teamId)!.add(pr.userId);
  }

  const overdueByTeam = new Map<string, number>();
  const overdueTodoDetails: SnapshotData['overdueTodoDetails'] = [];
  const overdueByPerson = new Map<string, number>();

  for (const r of overdueTodosResult) {
    const c = Number(r.cnt);
    overdueByTeam.set(r.teamId, (overdueByTeam.get(r.teamId) || 0) + c);
    overdueTodoDetails.push({
      teamId: r.teamId,
      teamName: teamMap.get(r.teamId) || 'Unknown',
      assigneeId: r.assigneeId,
      assigneeName: r.assigneeId ? (userMap.get(r.assigneeId) || 'Unknown') : 'Unassigned',
      count: c,
    });
    if (r.assigneeId) {
      overdueByPerson.set(r.assigneeId, (overdueByPerson.get(r.assigneeId) || 0) + c);
    }
  }

  const openIssuesByTeam = new Map<string, number>();
  const openIssueDetails: SnapshotData['openIssueDetails'] = [];
  for (const r of openIssuesResult) {
    const c = Number(r.cnt);
    openIssuesByTeam.set(r.teamId, (openIssuesByTeam.get(r.teamId) || 0) + c);
    openIssueDetails.push({
      teamId: r.teamId,
      teamName: teamMap.get(r.teamId) || 'Unknown',
      priority: r.priority,
      count: c,
    });
  }

  const staleGoalsByTeamMap = new Map<string, number>();
  const staleGoalDetails: SnapshotData['staleGoalDetails'] = [];
  for (const g of staleGoalsByTeam) {
    staleGoalsByTeamMap.set(g.teamId, (staleGoalsByTeamMap.get(g.teamId) || 0) + 1);
    staleGoalDetails.push({
      teamId: g.teamId,
      teamName: teamMap.get(g.teamId) || 'Unknown',
      goalTitle: g.goalTitle,
      assigneeId: g.assigneeId,
      assigneeName: g.assigneeId ? (userMap.get(g.assigneeId) || 'Unknown') : 'Unassigned',
    });
  }

  const missedScorecardDetails: SnapshotData['missedScorecardDetails'] = [];
  const seenLineItems = new Set<string>();
  for (const s of missedScorecards) {
    const key = `${s.ownerId}-${s.lineItemTitle}`;
    if (seenLineItems.has(key)) continue;
    seenLineItems.add(key);

    const goalNum = parseFloat(s.goalValue || '0');
    const actualNum = parseFloat(s.value || '0');
    if (!isNaN(goalNum) && !isNaN(actualNum) && actualNum < goalNum) {
      missedScorecardDetails.push({
        ownerId: s.ownerId,
        ownerName: userMap.get(s.ownerId) || 'Unknown',
        lineItemTitle: s.lineItemTitle,
        goalValue: s.goalValue,
        actualValue: s.value,
      });
    }
  }

  const completedTodoCount = Number(completedLast7Days[0]?.cnt || 0);
  const activeTodoCount = Number(activeTodosResult[0]?.cnt || 0);

  const todosCompletedForRate = completedTodoCount;
  const totalForRate = completedTodoCount + activeTodoCount;

  const teamBreakdowns: IntegratorReport['teamBreakdowns'] = companyTeams.map(team => {
    const memberCount = memberCountByTeam.get(team.id)?.size || 0;
    const pulseCount = pulseByTeam.get(team.id)?.size || 0;
    const pulseParticipation = memberCount > 0 ? Math.round((pulseCount / memberCount) * 100) : 0;

    const overdue = overdueByTeam.get(team.id) || 0;
    const teamCompletedQuery = completedTodoCount;

    const completionRate = totalForRate > 0 ? Math.round((todosCompletedForRate / totalForRate) * 100) : 0;

    return {
      teamId: team.id,
      teamName: team.name,
      overdueTodos: overdue,
      openIssues: openIssuesByTeam.get(team.id) || 0,
      staleGoals: staleGoalsByTeamMap.get(team.id) || 0,
      pulseParticipation,
      completionRate,
    };
  });

  const totalOverdueTodos = Array.from(overdueByTeam.values()).reduce((a, b) => a + b, 0);
  const totalOpenIssues = Array.from(openIssuesByTeam.values()).reduce((a, b) => a + b, 0);
  const totalStaleGoals = staleGoalsByTeam.length;

  const pulseParticipations = teamBreakdowns.map(t => t.pulseParticipation);
  const avgPulseParticipation = pulseParticipations.length > 0
    ? Math.round(pulseParticipations.reduce((a, b) => a + b, 0) / pulseParticipations.length)
    : 0;

  const avgCompletionRate = totalForRate > 0 ? Math.round((todosCompletedForRate / totalForRate) * 100) : 0;

  const peopleWithOverdueTodos: SnapshotData['peopleWithOverdueTodos'] = [];
  for (const [userId, cnt] of overdueByPerson.entries()) {
    peopleWithOverdueTodos.push({
      userId,
      userName: userMap.get(userId) || 'Unknown',
      count: cnt,
    });
  }

  return {
    teamBreakdowns,
    rawData: {
      totalOverdueTodos,
      totalOpenIssues,
      totalStaleGoals,
      avgPulseParticipation,
      avgCompletionRate,
      todosCompletedLast7Days: completedTodoCount,
      totalActiveTodos: activeTodoCount,
    },
    overdueTodoDetails,
    staleGoalDetails,
    openIssueDetails,
    missedScorecardDetails,
    peopleWithOverdueTodos,
    recentlyCompletedTodos: completedTodoCount,
  };
}

export async function getIntegratorSnapshot(companyId: string): Promise<{
  teamBreakdowns: IntegratorReport['teamBreakdowns'];
  rawData: IntegratorReport['rawData'];
}> {
  const data = await aggregateData(companyId);
  return {
    teamBreakdowns: data.teamBreakdowns,
    rawData: data.rawData,
  };
}

export async function generateIntegratorReport(companyId: string): Promise<IntegratorReport> {
  const data = await aggregateData(companyId);

  const prompt = `You are an Integrator (COO-level executive) analyzing company health data. Based on the following metrics, produce a structured JSON analysis.

Company Data:
- Total Overdue Todos: ${data.rawData.totalOverdueTodos}
- Total Open Issues: ${data.rawData.totalOpenIssues}
- Total Stale Goals (no updates in 7+ days): ${data.rawData.totalStaleGoals}
- Average Pulse Participation: ${data.rawData.avgPulseParticipation}%
- Completion Rate: ${data.rawData.avgCompletionRate}%
- Todos Completed Last 7 Days: ${data.rawData.todosCompletedLast7Days}
- Total Active Todos: ${data.rawData.totalActiveTodos}

Team Breakdowns:
${data.teamBreakdowns.map(t => `- ${t.teamName}: ${t.overdueTodos} overdue todos, ${t.openIssues} open issues, ${t.staleGoals} stale goals, ${t.pulseParticipation}% pulse participation, ${t.completionRate}% completion rate`).join('\n')}

Overdue Todos by Person:
${data.peopleWithOverdueTodos.map(p => `- ${p.userName}: ${p.count} overdue todos`).join('\n') || 'None'}

Stale Goals:
${data.staleGoalDetails.map(g => `- "${g.goalTitle}" (${g.teamName}) - Owner: ${g.assigneeName}`).join('\n') || 'None'}

Open Issues by Priority:
${data.openIssueDetails.map(i => `- ${i.teamName}: ${i.count} issues at priority ${i.priority || 'unset'}`).join('\n') || 'None'}

Missed Scorecard Metrics:
${data.missedScorecardDetails.map(s => `- ${s.ownerName}: "${s.lineItemTitle}" goal=${s.goalValue}, actual=${s.actualValue}`).join('\n') || 'None'}

Respond with valid JSON only (no markdown, no code blocks):
{
  "healthScore": <number 1-10>,
  "summary": "<2-3 paragraph executive summary>",
  "priorities": [
    { "title": "<short title>", "description": "<why this matters>", "severity": "<critical|warning|info>" }
  ],
  "peopleNeedingFollowUp": [
    { "userId": "<user id>", "userName": "<name>", "reasons": ["<reason1>", "<reason2>"] }
  ],
  "wins": ["<win1>", "<win2>"]
}

For peopleNeedingFollowUp, use these user IDs and names:
${data.peopleWithOverdueTodos.map(p => `- userId: "${p.userId}", userName: "${p.userName}"`).join('\n') || 'No specific people identified'}
${data.staleGoalDetails.filter(g => g.assigneeId).map(g => `- userId: "${g.assigneeId}", userName: "${g.assigneeName}"`).join('\n')}
${data.missedScorecardDetails.map(s => `- userId: "${s.ownerId}", userName: "${s.ownerName}"`).join('\n')}

Limit to top 3 priorities and top 5 people needing follow-up. Include at least 1 win even if metrics look poor (e.g., "Team is tracking metrics which enables accountability").`;

  let healthScore = 5;
  let summary = "Unable to generate AI summary. Please review the raw data below for company health insights.";
  let priorities: IntegratorReport['priorities'] = [];
  let peopleNeedingFollowUp: IntegratorReport['peopleNeedingFollowUp'] = [];
  let wins: string[] = [];

  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a business operations analyst. Respond only with valid JSON.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 2000,
    });

    const content = response.choices[0]?.message?.content?.trim();
    if (content) {
      const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      const parsed = JSON.parse(cleaned);
      healthScore = parsed.healthScore || 5;
      summary = parsed.summary || summary;
      priorities = (parsed.priorities || []).slice(0, 3);
      peopleNeedingFollowUp = (parsed.peopleNeedingFollowUp || []).slice(0, 5);
      wins = parsed.wins || [];
    }
  } catch (error) {
    console.error('OpenAI error in integrator report:', error);

    if (data.rawData.totalOverdueTodos > 10) {
      priorities.push({ title: 'High Overdue Todo Count', description: `${data.rawData.totalOverdueTodos} todos are past due across the company.`, severity: 'critical' });
    }
    if (data.rawData.avgPulseParticipation < 50) {
      priorities.push({ title: 'Low Pulse Participation', description: `Only ${data.rawData.avgPulseParticipation}% average daily pulse participation.`, severity: 'warning' });
    }
    if (data.rawData.totalStaleGoals > 0) {
      priorities.push({ title: 'Stale Goals Need Updates', description: `${data.rawData.totalStaleGoals} goals haven't been updated in over 7 days.`, severity: 'warning' });
    }

    for (const p of data.peopleWithOverdueTodos.slice(0, 5)) {
      peopleNeedingFollowUp.push({
        userId: p.userId,
        userName: p.userName,
        reasons: [`${p.count} overdue todos`],
      });
    }

    wins.push('Team is actively tracking metrics and todos, enabling accountability.');
  }

  return {
    generatedAt: new Date().toISOString(),
    companyId,
    healthScore,
    summary,
    priorities,
    teamBreakdowns: data.teamBreakdowns,
    peopleNeedingFollowUp,
    wins,
    rawData: data.rawData,
  };
}
