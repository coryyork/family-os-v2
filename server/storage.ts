import { 
  companies, teams, teamMembers, userCompanies, goals, goalTeams, goalTemplates, goalPublicVisitors, goalPublicVisitorEvents, goalUpdates, issueUpdates, todos, issues, users, userSessions, dashboardPreferences, notifications, followers,
  goalComments, goalTodos, goalIssues, goalRaciAssignments, issueRaciAssignments, goalMilestones, goalFiles, issueFiles, issueRecordings, todoFiles, teamActivities, activityLikes, activityComments, userWorldClocks, recordings, rooms, scratchPad, aiMeetingSuggestions, quarterlyDiscussions, quarterlyDiscussionFeedback, peopleAnalyzerEntries, peopleAnalyzerReports,
  warGameOrders, warGamePlayerCountries, warGameTerritoryOwnership, warGameBattleResults, warGameResourceAwards, warGameAnnualSeasons,
  todoActivities, todoComments, issueActivities, issueComments, goalActivities, timeEntries, scorecards, scorecardLineItems, scorecardLineItemAssignments, scorecardEntries, headlines,
  orgChartSeats, orgChartRoles, orgChartSeatAssignments, aiKnowledgeItems, aiKnowledgeItemTeams, aiKnowledgeItemVersions, aiKnowledgeItemComments, aiKnowledgeFiles, aiKnowledgeItemViews, aiSettings, aiConversations, googleCalendarConnections, pipefyConnections,
  inboundEmailEvents, meetingTypes, meetings, meetingSessions, meetingAttendees, meetingAgendas, meetingAgendaSections, meetingAttendeeFeedback,
  visionMaps, visionAnnuals, visionAnnualGoalSlots, visionQuarterlies, visionQuarterlyGoalSlots, dailyPulseReports,
  processMaps, processStages, processMapTeams, processMapViews, walletPassRegistrations,
  activityRingChallenges, activityRingChallengeDays, activityRingTrophies,
  todoTemplates, todoTemplateAssignments, todoIceIdeas, todoAiResearchQueries, todoVotingOptions, todoVotes, publicVotes,
  quizzes, quizQuestions, quizResponses, quizTemplates,
  badges, userBadges,
  type Company, type InsertCompany,
  type Team, type InsertTeam,
  type TeamMember, type InsertTeamMember,
  type UserCompany, type InsertUserCompany,
  type Goal, type InsertGoal,
  type GoalTemplate, type InsertGoalTemplate,
  type GoalTeam, type InsertGoalTeam,
  type GoalPublicVisitor, type InsertGoalPublicVisitor,
  type GoalComment, type InsertGoalComment,
  type GoalTodo, type InsertGoalTodo,
  type GoalIssue, type InsertGoalIssue,
  type GoalMilestone, type InsertGoalMilestone,
  type GoalUpdate, type InsertGoalUpdate,
  type IssueUpdate, type InsertIssueUpdate,
  type Todo, type InsertTodo,
  type Issue, type InsertIssue,
  type User, type InsertUser,
  type DashboardPreferences, type InsertDashboardPreferences,
  type Notification, type InsertNotification,
  type Follower, type InsertFollower,
  type TeamActivity, type InsertTeamActivity,
  type ActivityLike, type InsertActivityLike,
  type ActivityComment, type InsertActivityComment,
  type UserWorldClock, type InsertUserWorldClock,
  type TodoActivity, type InsertTodoActivity,
  type TodoComment, type InsertTodoComment,
  type IssueActivity, type InsertIssueActivity,
  type GoalActivity, type InsertGoalActivity,
  type IssueComment, type InsertIssueComment,
  type TimeEntry, type InsertTimeEntry,
  type Scorecard, type InsertScorecard,
  type ScorecardLineItem, type InsertScorecardLineItem,
  type ScorecardLineItemAssignment, type InsertScorecardLineItemAssignment,
  type ScorecardEntry, type InsertScorecardEntry,
  type Headline, type InsertHeadline, headlineTeamStatus, type HeadlineWithTeamStatuses,
  type GoalFile, type InsertGoalFile,
  type IssueFile, type InsertIssueFile,
  type IssueRecording, type InsertIssueRecording,
  type TodoFile, type InsertTodoFile,
  type OrgChartSeat, type InsertOrgChartSeat,
  type OrgChartRole, type InsertOrgChartRole,
  type OrgChartSeatAssignment, type InsertOrgChartSeatAssignment,
  type AIKnowledgeItem, type InsertAIKnowledgeItem,
  type AIKnowledgeItemTeam, type InsertAIKnowledgeItemTeam,
  type AIKnowledgeItemWithTeams,
  type AIKnowledgeItemVersion, type InsertAIKnowledgeItemVersion,
  type AIKnowledgeItemComment, type InsertAIKnowledgeItemComment,
  type AIKnowledgeFile, type InsertAIKnowledgeFile,
  type AISettings, type InsertAISettings,
  type AIConversation, type InsertAIConversation,
  type GoogleCalendarConnection, type InsertGoogleCalendarConnection,
  type PipefyConnection, type InsertPipefyConnection,
  type PipefyFieldMapping, type InsertPipefyFieldMapping, pipefyFieldMappings,
  type AccountFieldDefinition, type InsertAccountFieldDefinition, accountFieldDefinitions,
  type AccountFieldValue, type InsertAccountFieldValue, accountFieldValues,
  type InboundEmailEvent, type InsertInboundEmailEvent,
  type MeetingType, type InsertMeetingType,
  type Meeting, type InsertMeeting,
  type MeetingSession, type InsertMeetingSession,
  type MeetingAttendee, type InsertMeetingAttendee,
  type MeetingAgenda, type InsertMeetingAgenda,
  type MeetingAgendaSection, type InsertMeetingAgendaSection,
  type MeetingAttendeeFeedback, type InsertMeetingAttendeeFeedback,
  type VisionMap, type InsertVisionMap,
  type VisionAnnual, type InsertVisionAnnual,
  type VisionAnnualGoalSlot, type InsertVisionAnnualGoalSlot,
  type VisionQuarterly, type InsertVisionQuarterly,
  type DailyPulseReport, type InsertDailyPulseReport,
  type ProcessMap, type InsertProcessMap,
  type ProcessStage, type InsertProcessStage,
  type WalletPassRegistration, type InsertWalletPassRegistration,
  type ActivityRingChallenge, type InsertActivityRingChallenge,
  type ActivityRingChallengeDay, type InsertActivityRingChallengeDay,
  type ActivityRingTrophy, type InsertActivityRingTrophy,
  type ActivityRingChallengeWithUsers, type ActivityRingTrophyWithDetails,
  type TodoTemplate, type InsertTodoTemplate,
  type TodoTemplateAssignment, type InsertTodoTemplateAssignment,
  type TodoTemplateAssignmentWithTemplate,
  type TodoIceIdea, type InsertTodoIceIdea, type TodoIceIdeaWithAuthor,
  type TodoAiResearchQuery, type InsertTodoAiResearchQuery, type TodoAiResearchQueryWithAuthor,
  type TodoVotingOption, type InsertTodoVotingOption, type TodoVote, type InsertTodoVote, type TodoVotingOptionWithDetails,
  type Quiz, type InsertQuiz, type QuizQuestion, type InsertQuizQuestion, type QuizResponse, type InsertQuizResponse, type QuizWithQuestions, type QuizResponseWithUser,
  type QuizTemplate, type InsertQuizTemplate,
  type Badge, type InsertBadge, type UserBadge, type InsertUserBadge, type UserBadgeWithDetails,
  type CompanyEvent, type InsertCompanyEvent, companyEvents,
  type PersonalEvent, type InsertPersonalEvent, personalEvents,
  type AccountabilityChartDraft, type InsertAccountabilityChartDraft, accountabilityChartDrafts,
  type DraftOrgChartSeat, type InsertDraftOrgChartSeat, draftOrgChartSeats, draftOrgChartSeatAssignments,
  type DraftOrgChartRole, type InsertDraftOrgChartRole, draftOrgChartRoles,
  type DraftUserShare, type InsertDraftUserShare, draftUserShares,
  type TeamTalkRecording, type InsertTeamTalkRecording, teamTalkRecordings,
  type TeamTalkComment, type InsertTeamTalkComment, teamTalkComments,
  type Account, type InsertAccount, accounts,
  type AccountAssignment, type InsertAccountAssignment, accountAssignments,
  type AccountNote, type InsertAccountNote, accountNotes,
  type AccountCustomStatus, type InsertAccountCustomStatus, accountCustomStatuses,
  type IntercomConnection, type InsertIntercomConnection, intercomConnections,
  type IntercomFieldMapping, type InsertIntercomFieldMapping, intercomFieldMappings,
  stockPortfolios, stockHoldings, stockTransactions,
  type StockPortfolio, type InsertStockPortfolio,
  type StockHolding, type InsertStockHolding,
  type StockTransaction, type InsertStockTransaction,
  teamIssueSettings, teamIssueNotificationRecipients,
  type TeamIssueSettings, type InsertTeamIssueSettings,
} from "@shared/schema";
import { db, pool } from "./db";
import { eq, and, or, desc, count, isNull, isNotNull, inArray, ne, sql, lt, gt, asc, gte, lte, ilike } from "drizzle-orm";
import session from "express-session";
import connectPg from "connect-pg-simple";
import { encryptToken, decryptToken } from "./token-encryption";
import { hashInboundEmailToken, generateInboundEmailTokenAndHash, verifyInboundEmailToken } from "./token-hashing";
import { randomBytes } from "crypto";
import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfQuarter, endOfQuarter, startOfYear, endOfYear } from "date-fns";
import { nanoid } from "nanoid";

const PostgresSessionStore = connectPg(session);

export interface IStorage {
  sessionStore: any;
  
  // User methods
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUsersByUsernames(usernames: string[]): Promise<User[]>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<User>): Promise<User>;
  getUsersByCompany(companyId: string): Promise<User[]>;
  deleteUser(userId: string): Promise<void>;
  deleteUserWithReassignment(userId: string, reassignToUserId: string): Promise<void>;
  updateUserPresence(userId: string, isOnline: boolean): Promise<User>;
  updateUserLastLogin(userId: string): Promise<User>;
  createUserSession(session: { userId: string; companyId: string; browserTimezone?: string | null; inferredCity?: string | null; userAgent?: string | null; ipAddress?: string | null }): Promise<any>;
  getUserSessions(userId: string, limit?: number): Promise<any[]>;
  getUserStats(userId: string): Promise<{ totalTodos: number; completedTodos: number; openIssues: number; totalTimeTracked: number; teamsCount: number; }>;
  getUserActivity(userId: string): Promise<any[]>;
  getUserTodos(userId: string, companyId?: string): Promise<any[]>;
  getUserAssignedTodos(userId: string, companyId?: string): Promise<any[]>;
  getActiveTimers(userId: string): Promise<any[]>;
  getRunningTimeEntriesForCompany(companyId: string): Promise<any[]>;
  getAllTimeEntries(companyId: string, filters?: { userId?: string; startDate?: string; endDate?: string; }, sortBy?: string, sortOrder?: 'asc' | 'desc', pagination?: { limit?: number; offset?: number }): Promise<any[]>;
  getAllTimeEntriesCount(companyId: string, filters?: { userId?: string; startDate?: string; endDate?: string; }): Promise<number>;
  getTimesheetBreakdown(companyId: string, filters?: { userId?: string; startDate?: string; endDate?: string; }): Promise<any>;
  getTimesheetAnalytics(companyId: string, filters?: { userId?: string; startDate?: string; endDate?: string; }): Promise<any>;
  getCompanyUsers(companyId: string): Promise<Array<{ id: string; name: string; email: string; role?: string; currentCity?: string | null; profilePhotoPath?: string | null; }>>;
  getUsersWithLimitlessApiKey(): Promise<User[]>;
  updateUserLimitlessLastProcessed(userId: string, timestamp: Date): Promise<void>;
  
  // Company methods
  getCompany(id: string): Promise<Company | undefined>;
  createCompany(company: InsertCompany): Promise<Company>;
  getUserCompanies(userId: string): Promise<Company[]>;
  getAllCompanies(): Promise<Company[]>;
  
  // User-Company relationship methods
  addUserToCompany(userId: string, companyId: string, role: string, isOwner?: boolean): Promise<void>;
  removeUserFromCompany(userId: string, companyId: string): Promise<void>;
  getUserCompanyLinks(userId: string): Promise<Array<{ company: Company; role: string; isOwner: boolean; joinedAt: Date | null }>>;
  isUserInCompany(userId: string, companyId: string): Promise<boolean>;
  
  // Team methods
  getTeam(id: string): Promise<Team | undefined>;
  getTeamsByCompany(companyId: string, forUserId?: string): Promise<Team[]>;
  getUserTeams(userId: string, companyId?: string): Promise<Team[]>;
  getAllVisibleTeams(userId: string, companyId?: string): Promise<Team[]>; // For teams page - shows all visible teams with access control
  getAllCompanyTeamsForTransfer(companyId: string): Promise<Pick<Team, 'id' | 'name' | 'isPrivate'>[]>; // For sending issues to any team (excludes personal spaces only)
  getAllCompanyTeams(companyId: string): Promise<Team[]>; // For headline creation - all teams in company excluding personal spaces
  createTeam(team: InsertTeam): Promise<Team>;
  addTeamMember(teamMember: InsertTeamMember): Promise<TeamMember>;
  removeTeamMember(teamId: string, userId: string): Promise<void>;
  getTeamMembers(teamId: string): Promise<User[]>;
  getAllTeamMembers(userId: string, companyId?: string): Promise<User[]>;

  // Per-team Issues settings
  getTeamIssueSettings(teamId: string): Promise<{ notifyOnIssueCreated: boolean; recipientUserIds: string[] }>;
  upsertTeamIssueSettings(teamId: string, settings: { notifyOnIssueCreated: boolean; recipientUserIds: string[] }): Promise<{ notifyOnIssueCreated: boolean; recipientUserIds: string[] }>;
  getTeamMembershipByUserAndTeam(userId: string, teamId: string): Promise<TeamMember | undefined>;
  getTeamsByNames(names: string[], companyId: string): Promise<Team[]>;
  updateTeamQRCode(teamId: string, qrCode: string): Promise<Team>;
  updateTeam(teamId: string, updates: Partial<Team>): Promise<Team>;
  deleteTeam(teamId: string): Promise<void>;
  
  // Goal methods
  getGoal(id: string): Promise<Goal | undefined>;
  getGoalsByTeam(teamId: string, includeArchived?: boolean): Promise<Goal[]>;
  getGoalsByUser(userId: string, companyId?: string): Promise<Goal[]>;
  getGoalsByAllTeams(userId: string, companyId?: string, userRole?: string, includeArchived?: boolean): Promise<Goal[]>;
  getCompanyLevelGoals(companyId: string): Promise<Goal[]>;
  createGoal(goal: InsertGoal, teamIds: string[]): Promise<Goal>;
  updateGoal(id: string, updates: Partial<Goal>): Promise<Goal>;
  deleteGoal(id: string): Promise<void>;
  cloneGoal(sourceGoalId: string, options: { 
    title?: string;
    teamIds?: string[];
    assigneeId?: string | null;
    startDate?: Date | null;
    dueDate?: Date | null;
    isTemplate?: boolean;
  }): Promise<Goal>;
  getGoalWithDetails(goalId: string, userCompanyId?: string): Promise<any>;

  isGoalRaciAssignee(userId: string, goalId: string): Promise<boolean>;
  getGoalRaciAssignments(goalId: string): Promise<any[]>;
  getIssueRaciAssignments(issueId: string): Promise<any[]>;
  getIssueRaciAssignmentsBatch(issueIds: string[]): Promise<Record<string, any[]>>;
  addIssueRaciAssignment(issueId: string, userId: string, role: "responsible" | "accountable" | "consulted" | "informed"): Promise<any | null>;
  removeIssueRaciAssignment(issueId: string, assignmentId: string): Promise<void>;
  getLinkedGoalIdsForTodo(todoId: string): Promise<string[]>;
  getLinkedGoalIdsForIssue(issueId: string): Promise<string[]>;
  reorderOwnerGoals(ownerId: string, goalIds: string[]): Promise<void>;
  
  // Goal-Team relationship methods
  addGoalToTeams(goalId: string, teamIds: string[]): Promise<void>;
  removeGoalFromTeams(goalId: string, teamIds: string[]): Promise<void>;
  getGoalTeams(goalId: string): Promise<Team[]>;
  getGoalTeamMembers(goalId: string): Promise<User[]>;
  updateGoalTeams(goalId: string, teamIds: string[]): Promise<void>;
  
  // Goal templates methods
  getGoalTemplates(companyId: string): Promise<GoalTemplate[]>;
  getGoalTemplatesByTeam(teamId: string): Promise<GoalTemplate[]>;
  getGoalTemplatesByTeams(teamIds: string[]): Promise<GoalTemplate[]>;
  getGoalTemplate(id: string): Promise<GoalTemplate | undefined>;
  createGoalTemplate(template: InsertGoalTemplate & { createdBy: string }): Promise<GoalTemplate>;
  updateGoalTemplate(id: string, updates: Partial<GoalTemplate>): Promise<GoalTemplate>;
  deleteGoalTemplate(id: string): Promise<void>;
  migrateGoalTeamsFromLegacy(companyId: string): Promise<{ 
    migrated: number; 
    skipped: number; 
    errors: string[];
    details: { goalId: string; title: string; teamId: string | null }[] 
  }>;
  
  // Goal files methods
  createGoalFile(file: InsertGoalFile): Promise<GoalFile>;
  getGoalFiles(goalId: string): Promise<(GoalFile & { uploadedBy: User })[]>;
  getGoalFile(fileId: string): Promise<(GoalFile & { uploadedBy: User }) | undefined>;
  deleteGoalFile(fileId: string): Promise<void>;
  
  // Goal comments methods
  createGoalComment(comment: any): Promise<any>;
  getGoalComments(goalId: string): Promise<(GoalComment & { user: User | null; visitor: GoalPublicVisitor | null })[]>;
  
  // Goal milestones methods  
  createGoalMilestone(milestone: any): Promise<any>;
  getMilestone(milestoneId: string): Promise<any>;
  updateGoalMilestone(milestoneId: string, updates: any): Promise<any>;
  deleteGoalMilestone(milestoneId: string): Promise<void>;
  getTeamMilestones(teamId: string): Promise<any[]>;
  getMilestonesByUser(userId: string, companyId: string): Promise<any[]>;
  
  // Goal updates methods
  createGoalUpdate(update: InsertGoalUpdate): Promise<GoalUpdate>;
  getGoalUpdates(goalId: string): Promise<(GoalUpdate & { createdBy: User })[]>;
  getLatestGoalUpdate(goalId: string): Promise<(GoalUpdate & { createdBy: User }) | undefined>;
  deleteGoalUpdate(updateId: string): Promise<void>;
  
  // Issue updates methods
  createIssueUpdate(update: InsertIssueUpdate): Promise<IssueUpdate>;
  getIssueUpdates(issueId: string): Promise<(IssueUpdate & { createdBy: User })[]>;
  getLatestIssueUpdate(issueId: string): Promise<(IssueUpdate & { createdBy: User }) | undefined>;
  getLatestIssueUpdatesBatch(issueIds: string[]): Promise<Record<string, IssueUpdate & { createdBy: User | null }>>;
  deleteIssueUpdate(updateId: string): Promise<void>;
  
  // Vision Map methods
  getVisionMaps(companyId: string, teamId?: string): Promise<VisionMap[]>;
  getVisionMapById(id: string): Promise<VisionMap | undefined>;
  getVisionMapWithDetails(id: string): Promise<any>;
  createVisionMap(visionMap: InsertVisionMap): Promise<VisionMap>;
  updateVisionMap(id: string, updates: Partial<InsertVisionMap>): Promise<VisionMap>;
  deleteVisionMap(id: string): Promise<void>;
  
  // Vision Annual methods
  createVisionAnnual(annual: InsertVisionAnnual): Promise<VisionAnnual>;
  updateVisionAnnual(id: string, updates: Partial<InsertVisionAnnual>): Promise<VisionAnnual>;
  
  // Vision Annual Goal Slot methods
  updateVisionAnnualGoalSlot(id: string, goalId: string | null): Promise<VisionAnnualGoalSlot>;
  
  // Vision Quarterly methods
  createVisionQuarterly(quarterly: InsertVisionQuarterly): Promise<VisionQuarterly>;
  updateVisionQuarterly(id: string, updates: Partial<InsertVisionQuarterly>): Promise<VisionQuarterly>;
  
  // Vision quarterly goal methods with automatic date-based population
  getQuarterlyGoalsByDateRange(companyId: string, year: number): Promise<any>;
  
  
  // Todo methods
  getTodo(id: string): Promise<Todo | undefined>;
  getTodosByTeam(teamId: string): Promise<Todo[]>;
  getTodosByIssue(issueId: string): Promise<(Todo & { assignee?: User })[]>;
  createTodo(todo: InsertTodo): Promise<Todo>;
  updateTodo(id: string, updates: Partial<Todo>): Promise<Todo>;
  makeRecurringTodo(todoId: string, recurrenceConfig: {
    creationStrategy: 'all_at_once' | 'spawn_at_due_date';
    recurrenceType: string;
    interval: number;
    endDate?: Date;
    weekdaysOnly?: boolean;
    daysOfWeek?: string[];
  }): Promise<{ todo: Todo; instances?: Todo[] }>;
  generateRecurringTodos(parentTodoId: string): Promise<Todo[]>;
  getRecurringTodoInstances(parentTodoId: string): Promise<Todo[]>;
  getRecurringTodos(userId: string): Promise<Todo[]>;
  cancelRecurringTodo(todoId: string): Promise<Todo>;
  deleteTodo(id: string): Promise<void>;
  archiveCompletedTodos(teamId: string): Promise<{ count: number }>;
  
  // Todo activity methods
  createTodoActivity(activity: InsertTodoActivity): Promise<TodoActivity>;
  getTodoActivities(todoId: string): Promise<(TodoActivity & { user: User })[]>;
  
  // Todo comment methods
  createTodoComment(comment: InsertTodoComment): Promise<TodoComment>;
  getTodoComments(todoId: string): Promise<(TodoComment & { user: User })[]>;
  
  // Issue methods
  getIssuesByTeam(teamId: string): Promise<Issue[]>;
  getUserAssignedIssues(userId: string, companyId: string): Promise<Issue[]>;
  getCompanyLevel5Issues(userId: string, companyId: string): Promise<Issue[]>;
  getIssue(id: string): Promise<Issue | undefined>;
  createIssue(issue: InsertIssue): Promise<Issue>;
  updateIssue(id: string, updates: Partial<Issue>): Promise<Issue>;
  deleteIssue(id: string): Promise<void>;
  
  // Issue activity methods
  createIssueActivity(activity: InsertIssueActivity): Promise<IssueActivity>;
  getIssueActivities(issueId: string): Promise<(IssueActivity & { user: User })[]>;
  createGoalActivity(activity: InsertGoalActivity): Promise<GoalActivity>;
  getGoalActivities(goalId: string): Promise<(GoalActivity & { user: User })[]>;
  
  // Stock Market Game methods
  getOrCreateStockPortfolio(userId: string, companyId: string, teamId?: string): Promise<StockPortfolio>;
  getStockPortfolio(userId: string, companyId: string): Promise<StockPortfolio | undefined>;
  getStockPortfolioWithHoldings(userId: string, companyId: string): Promise<any>;
  updateStockPortfolio(portfolioId: string, updates: Partial<StockPortfolio>): Promise<StockPortfolio>;
  getStockHolding(portfolioId: string, symbol: string): Promise<StockHolding | undefined>;
  createStockHolding(holding: InsertStockHolding): Promise<StockHolding>;
  updateStockHolding(holdingId: string, updates: Partial<StockHolding>): Promise<StockHolding>;
  deleteStockHolding(holdingId: string): Promise<void>;
  createStockTransaction(transaction: InsertStockTransaction): Promise<StockTransaction>;
  getStockTransactions(portfolioId: string, limit?: number): Promise<StockTransaction[]>;
  getStockLeaderboard(companyId: string): Promise<any[]>;
  updateAllHoldingPrices(portfolioId: string, prices: Record<string, number>): Promise<void>;
  
  // Issue comment methods
  createIssueComment(comment: InsertIssueComment): Promise<IssueComment>;
  getIssueComments(issueId: string): Promise<(IssueComment & { user: User })[]>;
  
  // Issue files methods
  createIssueFile(file: InsertIssueFile): Promise<IssueFile>;
  getIssueFiles(issueId: string): Promise<(IssueFile & { uploadedBy: User })[]>;
  getIssueFile(fileId: string): Promise<(IssueFile & { uploadedBy: User }) | undefined>;
  deleteIssueFile(fileId: string): Promise<void>;
  
  // Issue recordings methods (Loom-style)
  createIssueRecording(recording: InsertIssueRecording): Promise<IssueRecording>;
  getIssueRecordings(issueId: string): Promise<(IssueRecording & { creator: User })[]>;
  getIssueRecording(recordingId: string): Promise<(IssueRecording & { creator: User }) | undefined>;
  updateIssueRecording(recordingId: string, updates: Partial<IssueRecording>): Promise<IssueRecording>;
  deleteIssueRecording(recordingId: string): Promise<void>;
  
  // Todo files methods
  createTodoFile(file: InsertTodoFile): Promise<TodoFile>;
  getTodoFiles(todoId: string): Promise<(TodoFile & { uploadedBy: User })[]>;
  getTodoFile(fileId: string): Promise<(TodoFile & { uploadedBy: User }) | undefined>;
  deleteTodoFile(fileId: string): Promise<void>;
  
  // Issue delegation methods
  delegateIssue(issueId: string, toTeamId: string, fromTeamId: string): Promise<Issue>;
  sendBackIssue(issueId: string): Promise<Issue>;
  getDelegatedIssues(teamId: string): Promise<Issue[]>;
  getReceivedIssues(teamId: string): Promise<Issue[]>;
  
  // Issue merge methods
  mergeIssues(targetIssueId: string, sourceIssueId: string, userId: string): Promise<Issue>;
  
  // Daily Pulse methods
  createDailyPulseReport(report: InsertDailyPulseReport): Promise<DailyPulseReport>;
  getDailyPulseReports(userId: string): Promise<DailyPulseReport[]>;
  getTeamDailyPulseReports(userId: string): Promise<(DailyPulseReport & { user: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]>;
  getUserYesterdayTimeLogged(userId: string): Promise<number>;
  
  // Dashboard methods
  getDashboardStats(teamId: string): Promise<{
    activeGoals: number;
    openTodos: number;
    openIssues: number;
    criticalIssues: number;
  }>;
  getDashboardStatsForAllTeams(userId: string): Promise<{
    activeGoals: number;
    openTodos: number;
    openIssues: number;
    criticalIssues: number;
    overdueTodos: number;
  }>;

  // Dashboard preferences methods
  getDashboardPreferences(userId: string): Promise<DashboardPreferences | undefined>;
  updateDashboardPreferences(userId: string, preferences: InsertDashboardPreferences): Promise<DashboardPreferences>;
  getTodosByUsers(userIds: string[]): Promise<Todo[]>;
  getTeammatesForUser(userId: string, companyId?: string): Promise<User[]>;
  getUserStatsForDashboard(userId: string): Promise<{
    pendingTodos: number;
    openIssues: number;
    completedTodos: number;
  }>;

  // Notification methods
  getUserNotifications(userId: string, includeArchived?: boolean, options?: { limit?: number; offset?: number }): Promise<Notification[]>;
  createNotification(notification: InsertNotification): Promise<Notification>;
  markNotificationAsRead(notificationId: string): Promise<Notification>;
  markNotificationAsUnread(notificationId: string): Promise<Notification>;
  markAllNotificationsAsRead(userId: string): Promise<void>;
  getUnreadNotificationCount(userId: string): Promise<number>;
  archiveNotification(notificationId: string, userId: string): Promise<Notification | undefined>;
  archiveAllReadNotifications(userId: string): Promise<void>;
  deleteOldNotifications(thresholds: { archivedOlderThanDays: number; readOlderThanDays: number }): Promise<{ archivedDeleted: number; readDeleted: number }>;

  // Cross-org entity resolution
  resolveEntityCompany(entityType: string, entityId: string): Promise<{ companyId: string; companyName: string } | null>;
  resolveEntityCompaniesBatch(
    entities: { entityType: string; entityId: string }[],
  ): Promise<Map<string, { companyId: string; companyName: string } | null>>;

  // Follower methods
  followEntity(userId: string, entityType: string, entityId: string): Promise<Follower>;
  unfollowEntity(userId: string, entityType: string, entityId: string): Promise<void>;
  isFollowing(userId: string, entityType: string, entityId: string): Promise<boolean>;
  getFollowers(entityType: string, entityId: string): Promise<(Follower & { user: User })[]>;
  getFollowedEntities(userId: string, entityType?: string): Promise<Follower[]>;

  // Super search method
  superSearch(userId: string, companyId: string, query: string, options: { limit: number; types: string[] }): Promise<{
    results: Array<{
      id: string;
      type: 'goal' | 'todo' | 'issue' | 'headline' | 'knowledge';
      title: string;
      description?: string;
      assignee?: { id: string; name: string; };
      team?: { id: string; name: string; };
      status?: string;
      priority?: string;
      dueDate?: Date;
      createdAt: Date;
    }>;
    totalCount: number;
  }>;

  // Team Activity methods
  getTeamActivities(teamId: string, limit?: number): Promise<(TeamActivity & { user: Pick<User, 'id' | 'name'>; likesCount?: number; commentsCount?: number })[]>;
  createTeamActivity(activity: InsertTeamActivity): Promise<TeamActivity>;
  getUserTeamActivities(userId: string, limit?: number, companyId?: string): Promise<(TeamActivity & { user: Pick<User, 'id' | 'name'>; team?: Pick<Team, 'id' | 'name'>; likesCount?: number; commentsCount?: number })[]>;
  getActivityById(activityId: string): Promise<TeamActivity | undefined>;

  // Activity Likes methods
  likeActivity(like: InsertActivityLike): Promise<ActivityLike>;
  unlikeActivity(activityId: string, userId: string): Promise<void>;
  getActivityLikes(activityId: string): Promise<(ActivityLike & { user: Pick<User, 'id' | 'name'> })[]>;
  isActivityLikedByUser(activityId: string, userId: string): Promise<boolean>;

  // Activity Comments methods
  createActivityComment(comment: InsertActivityComment): Promise<ActivityComment & { user: Pick<User, 'id' | 'name'> }>;
  getActivityComments(activityId: string): Promise<(ActivityComment & { user: Pick<User, 'id' | 'name'>; replies?: (ActivityComment & { user: Pick<User, 'id' | 'name'> })[] })[]>;
  getCommentById(commentId: string): Promise<ActivityComment | undefined>;
  deleteActivityComment(commentId: string): Promise<void>;

  // World Clocks methods
  getUserWorldClocks(userId: string): Promise<UserWorldClock[]>;
  createUserWorldClock(userId: string, worldClock: InsertUserWorldClock): Promise<UserWorldClock>;
  deleteUserWorldClock(worldClockId: string): Promise<void>;
  updateUserWorldClocksOrder(userId: string, clockIds: string[]): Promise<void>;

  // Time Entry methods
  getTimeEntriesByTodo(todoId: string): Promise<(TimeEntry & { user: User })[]>;
  getTimeEntriesByUser(userId: string): Promise<TimeEntry[]>;
  createTimeEntry(timeEntry: InsertTimeEntry): Promise<TimeEntry>;
  updateTimeEntry(id: string, updates: Partial<TimeEntry>): Promise<TimeEntry>;
  deleteTimeEntry(id: string): Promise<void>;
  startTimer(userId: string, todoId: string, description?: string): Promise<TimeEntry>;
  stopTimer(userId: string, todoId: string): Promise<TimeEntry>;
  pauseTimer(userId: string, todoId: string): Promise<TimeEntry>;
  resumeTimer(userId: string, todoId: string): Promise<TimeEntry>;
  getActiveTimer(userId: string): Promise<TimeEntry | undefined>;
  getActiveTimersForTodo(todoId: string): Promise<(TimeEntry & { user: User })[]>;
  getTotalTimeForTodo(todoId: string): Promise<number>; // Total duration in seconds
  getTotalTimeForGoal(goalId: string): Promise<number>; // Total duration in seconds for all goal-related todos
  getTimeEntriesForGoal(goalId: string): Promise<(TimeEntry & { user: User; todo: { id: string; title: string } })[]>; // All time entries for goal's todos
  getTimeBoxingData(userId: string, startDate: string, endDate: string, timezoneOffsetMinutes?: number): Promise<{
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
  }>;

  // Scorecard methods
  getScorecardsByTeam(teamId: string): Promise<Scorecard[]>;
  getScorecardsByGoal(goalId: string): Promise<Scorecard[]>;
  getScorecard(id: string): Promise<Scorecard | undefined>;
  createScorecard(scorecard: InsertScorecard, ownerId: string): Promise<Scorecard>;
  updateScorecard(id: string, updates: Partial<Scorecard>): Promise<Scorecard>;
  deleteScorecard(id: string): Promise<void>;
  
  // Scorecard Assignment methods
  getScorecardAssignments(scorecardId: string): Promise<(ScorecardLineItemAssignment & { lineItem: ScorecardLineItem })[]>;
  createScorecardAssignments(scorecardId: string, lineItemIds: string[]): Promise<ScorecardLineItemAssignment[]>;
  deleteScorecardAssignment(id: string): Promise<void>;
  updateScorecardAssignment(id: string, updates: Partial<ScorecardLineItemAssignment>): Promise<ScorecardLineItemAssignment>;
  
  // Scorecard Line Item methods
  getScorecardLineItemsByOwner(ownerId: string): Promise<ScorecardLineItem[]>;
  getScorecardLineItemsByTeam(teamId: string): Promise<(ScorecardLineItem & { owner?: { id: string; name: string | null } })[]>;
  getScorecardLineItemById(id: string): Promise<ScorecardLineItem | undefined>;
  getScorecardLineItemsWithLatestEntries(ownerId: string, companyId?: string): Promise<(ScorecardLineItem & { latestEntry?: ScorecardEntry; scorecardIds?: string[] })[]>;
  getCompanyScorecardLineItemsWithLatestEntries(companyId: string): Promise<(ScorecardLineItem & { latestEntry?: ScorecardEntry; owner?: { id: string; name: string; email: string }; scorecardIds?: string[] })[]>;
  createScorecardLineItem(lineItem: InsertScorecardLineItem, ownerId: string): Promise<ScorecardLineItem>;
  updateScorecardLineItem(id: string, updates: Partial<ScorecardLineItem>): Promise<ScorecardLineItem>;
  deleteScorecardLineItem(id: string): Promise<void>;
  
  // Pulse Metric methods
  createPulseMetric(baseData: { title: string; description?: string; unitType?: string; goalValue?: string; orientationRule?: string }, ownerId: string): Promise<ScorecardLineItem[]>;
  getPulseMetricGroup(pulseGroupId: string): Promise<ScorecardLineItem[]>;
  updatePulseRollups(pulseGroupId: string, date: Date): Promise<void>;
  
  // Scorecard Entry methods
  getScorecardEntries(scorecardId: string, lineItemId?: string, startDate?: Date, endDate?: Date): Promise<ScorecardEntry[]>;
  getEntriesByLineItem(lineItemId: string, startDate?: Date, endDate?: Date): Promise<ScorecardEntry[]>;
  getEntriesByLineItemIds(lineItemIds: string[], startDate?: Date, endDate?: Date): Promise<ScorecardEntry[]>;
  getUnassignedEntriesByLineItemIds(lineItemIds: string[], startDate?: Date, endDate?: Date): Promise<ScorecardEntry[]>;
  createScorecardEntry(entry: InsertScorecardEntry, createdBy: string): Promise<ScorecardEntry>;
  updateScorecardEntry(id: string, updates: Partial<ScorecardEntry>): Promise<ScorecardEntry>;
  deleteScorecardEntry(id: string): Promise<void>;
  getUnassignedScorecardEntries(teamId: string): Promise<(ScorecardEntry & { lineItem: ScorecardLineItem })[]>;
  reassignScorecardEntries(entryIds: string[], newScorecardId: string): Promise<void>;
  eraseAllScorecardsAndMeasurables(companyId: string): Promise<{ entriesDeleted: number; assignmentsDeleted: number; scorecardsDeleted: number; lineItemsDeleted: number }>;

  // Headline methods
  getHeadlines(teamIds: string[], includeArchived?: boolean): Promise<(Omit<Headline, 'createdBy'> & { createdBy: Pick<User, 'id' | 'name'>; teamStatuses: Record<string, 'active' | 'done' | 'archived'> })[]>;
  getHeadlinesByUser(userId: string, includeArchived?: boolean): Promise<(Omit<Headline, 'createdBy'> & { createdBy: Pick<User, 'id' | 'name'>; teamStatuses: Record<string, 'active' | 'done' | 'archived'> })[]>;
  createHeadline(headline: InsertHeadline): Promise<Headline>;
  updateHeadline(id: string, updates: Partial<Headline>): Promise<Headline>;
  updateHeadlineTeamStatus(headlineId: string, teamId: string, status: 'active' | 'done' | 'archived', userId: string): Promise<{ teamStatuses: Record<string, 'active' | 'done' | 'archived'> }>;
  updateHeadlineStatusForAllTeams(headlineId: string, status: 'active' | 'done' | 'archived'): Promise<{ teamStatuses: Record<string, 'active' | 'done' | 'archived'> }>;
  archiveDoneHeadlines(teamId: string): Promise<number>;
  deleteHeadline(id: string): Promise<void>;

  // Organizational Chart methods
  getOrgChartSeatsByCompany(companyId: string): Promise<(OrgChartSeat & { assignedUser?: Pick<User, 'id' | 'name' | 'profilePhotoPath'>, assignedUsers: Array<Pick<User, 'id' | 'name' | 'profilePhotoPath'> & { isPrimary: boolean }>, roles: OrgChartRole[] })[]>;
  getOrgChartSeat(id: string): Promise<OrgChartSeat | undefined>;
  createOrgChartSeat(seat: InsertOrgChartSeat): Promise<OrgChartSeat>;
  updateOrgChartSeat(id: string, updates: Partial<OrgChartSeat>): Promise<OrgChartSeat>;
  deleteOrgChartSeat(id: string): Promise<void>;
  deleteOrgChartSeatWithChildren(id: string): Promise<void>;
  getOrgChartRole(id: string): Promise<OrgChartRole | undefined>;
  createOrgChartRole(role: InsertOrgChartRole): Promise<OrgChartRole>;
  updateOrgChartRole(id: string, updates: Partial<OrgChartRole>): Promise<OrgChartRole>;
  deleteOrgChartRole(id: string): Promise<void>;
  getOrgChartRolesBySeat(seatId: string): Promise<OrgChartRole[]>;
  getSeatAssignments(seatId: string): Promise<Array<OrgChartSeatAssignment & { user: Pick<User, 'id' | 'name'> }>>;
  addSeatAssignment(seatId: string, userId: string, isPrimary?: boolean): Promise<OrgChartSeatAssignment>;
  removeSeatAssignment(seatId: string, userId: string): Promise<void>;
  setSeatAssignments(seatId: string, userIds: string[]): Promise<void>;

  // Accountability Chart Drafts methods
  getAccountabilityChartDrafts(companyId: string, userId: string): Promise<any[]>;
  canUserAccessDraft(draftId: string, userId: string): Promise<{ hasAccess: boolean; permission: string | null }>;

  getAccountabilityChartDraft(id: string): Promise<any | undefined>;
  getAccountabilityChartDraftByToken(token: string): Promise<any | undefined>;
  createAccountabilityChartDraft(draft: any): Promise<any>;
  updateAccountabilityChartDraft(id: string, updates: any): Promise<any>;
  deleteAccountabilityChartDraft(id: string): Promise<void>;
  getDraftSeats(draftId: string): Promise<any[]>;
  createDraftSeat(seat: any): Promise<any>;
  updateDraftSeat(id: string, updates: any): Promise<any>;
  deleteDraftSeat(id: string): Promise<void>;
  createDraftRole(role: any): Promise<any>;
  updateDraftRole(id: string, updates: any): Promise<any>;
  deleteDraftRole(id: string): Promise<void>;
  publishDraft(draftId: string, companyId: string): Promise<void>;
  copyLiveChartToDraft(companyId: string, draftName: string, createdById: string): Promise<any>;
  
  // Draft User Shares methods (internal user sharing)
  getDraftShares(draftId: string): Promise<any[]>;
  getDraftsSharedWithUser(userId: string): Promise<any[]>;
  shareDraftWithUser(draftId: string, userId: string, sharedById: string, permission: string): Promise<any>;
  unshareDraftWithUser(draftId: string, userId: string): Promise<void>;
  updateDraftSharePermission(draftId: string, userId: string, permission: string): Promise<any>;

  // AI Knowledge methods
  createKnowledgeItem(item: InsertAIKnowledgeItem, teamIds?: string[]): Promise<AIKnowledgeItemWithTeams>;
  getKnowledgeItem(id: string): Promise<AIKnowledgeItem | undefined>;
  getKnowledgeItemWithTeams(id: string): Promise<AIKnowledgeItemWithTeams | undefined>;
  listKnowledgeItems(filters: { companyId?: string; teamId?: string; teamIds?: string[]; userId?: string; scope?: string; }): Promise<AIKnowledgeItem[]>;
  listKnowledgeItemsWithTeams(filters: { companyId?: string; teamId?: string; teamIds?: string[]; userId?: string; scope?: string; }): Promise<AIKnowledgeItemWithTeams[]>;
  updateKnowledgeItem(id: string, updates: Partial<AIKnowledgeItem>, teamIds?: string[]): Promise<AIKnowledgeItemWithTeams>;
  deleteKnowledgeItem(id: string): Promise<void>;
  searchKnowledge(query: string, filters: { companyId?: string; teamId?: string; userId?: string; }): Promise<AIKnowledgeItem[]>;
  
  // AI Knowledge Item Teams methods
  setKnowledgeItemTeams(knowledgeItemId: string, teamIds: string[]): Promise<void>;
  getKnowledgeItemTeams(knowledgeItemId: string): Promise<string[]>;
  
  // AI Knowledge Files methods
  addKnowledgeFile(file: InsertAIKnowledgeFile): Promise<AIKnowledgeFile>;
  getKnowledgeFiles(knowledgeItemId: string): Promise<AIKnowledgeFile[]>;
  deleteKnowledgeFile(id: string): Promise<void>;
  
  // AI Knowledge Item Views methods
  recordKnowledgeItemView(knowledgeItemId: string, userId: string): Promise<void>;
  getKnowledgeItemViews(knowledgeItemId: string): Promise<Array<{ id: string; userId: string; userName: string; userEmail: string; viewedAt: Date }>>;
  getTrendingKnowledgeItems(companyId: string, limit?: number): Promise<Array<{ id: string; title: string; viewCount: number; type: string }>>;
  
  // AI Settings methods
  getAISettings(userId: string): Promise<AISettings | undefined>;
  updateAISettings(userId: string, settings: Partial<AISettings>): Promise<AISettings>;
  
  // AI Conversations methods
  createConversation(conversation: InsertAIConversation): Promise<AIConversation>;
  getConversation(id: string): Promise<AIConversation | undefined>;
  listConversations(userId: string): Promise<AIConversation[]>;
  updateConversation(id: string, updates: Partial<AIConversation>): Promise<AIConversation>;
  deleteConversation(id: string): Promise<void>;

  // Google Calendar Connection methods
  createGoogleCalendarConnection(connection: InsertGoogleCalendarConnection): Promise<GoogleCalendarConnection>;
  getGoogleCalendarConnection(userId: string): Promise<GoogleCalendarConnection | undefined>;
  updateGoogleCalendarConnection(userId: string, updates: Partial<GoogleCalendarConnection>): Promise<GoogleCalendarConnection>;
  deleteGoogleCalendarConnection(userId: string): Promise<void>;

  // Pipefy Connection methods
  createPipefyConnection(connection: InsertPipefyConnection): Promise<PipefyConnection>;
  getPipefyConnection(companyId: string): Promise<PipefyConnection | undefined>;
  updatePipefyConnection(companyId: string, updates: Partial<PipefyConnection>): Promise<PipefyConnection>;
  deletePipefyConnection(companyId: string): Promise<void>;

  // Pipefy Field Mapping methods
  getPipefyFieldMappings(connectionId: string): Promise<PipefyFieldMapping[]>;
  createPipefyFieldMapping(mapping: InsertPipefyFieldMapping): Promise<PipefyFieldMapping>;
  updatePipefyFieldMapping(id: string, updates: Partial<PipefyFieldMapping>): Promise<PipefyFieldMapping>;
  deletePipefyFieldMapping(id: string): Promise<void>;
  deletePipefyFieldMappingsByConnection(connectionId: string): Promise<void>;

  // Intercom Connection methods
  createIntercomConnection(connection: InsertIntercomConnection): Promise<IntercomConnection>;
  getIntercomConnection(companyId: string): Promise<IntercomConnection | undefined>;
  updateIntercomConnection(companyId: string, updates: Partial<IntercomConnection>): Promise<IntercomConnection>;
  deleteIntercomConnection(companyId: string): Promise<void>;

  // Intercom Field Mapping methods
  getIntercomFieldMappings(connectionId: string): Promise<IntercomFieldMapping[]>;
  createIntercomFieldMapping(mapping: InsertIntercomFieldMapping): Promise<IntercomFieldMapping>;
  updateIntercomFieldMapping(id: string, updates: Partial<IntercomFieldMapping>): Promise<IntercomFieldMapping>;
  deleteIntercomFieldMapping(id: string): Promise<void>;
  deleteIntercomFieldMappingsByConnection(connectionId: string): Promise<void>;

  // Account methods for Intercom sync
  getAccountByIntercomCompanyId(companyId: string, intercomCompanyId: string): Promise<Account | undefined>;
  getAccountByNameAndTeam(teamId: string, name: string): Promise<Account | undefined>;
  getAccountByEmailAndTeam(teamId: string, email: string): Promise<Account | undefined>;

  // Account Field Definition methods
  getAccountFieldDefinitions(companyId: string): Promise<AccountFieldDefinition[]>;
  getAccountFieldDefinition(id: string): Promise<AccountFieldDefinition | undefined>;
  createAccountFieldDefinition(definition: InsertAccountFieldDefinition): Promise<AccountFieldDefinition>;
  updateAccountFieldDefinition(id: string, updates: Partial<AccountFieldDefinition>): Promise<AccountFieldDefinition>;
  deleteAccountFieldDefinition(id: string): Promise<void>;

  // Account Field Value methods
  getAccountFieldValues(accountId: string): Promise<(AccountFieldValue & { definition: AccountFieldDefinition })[]>;
  upsertAccountFieldValue(accountId: string, definitionId: string, value: any): Promise<AccountFieldValue>;
  deleteAccountFieldValue(id: string): Promise<void>;

  // Inbound Email Token Management methods
  getUserByInboundToken(token: string): Promise<User | undefined>;
  generateInboundEmailToken(userId: string): Promise<string>;
  rotateInboundEmailToken(userId: string): Promise<string>;
  updateUserTimezone(userId: string, timezone: string): Promise<User>;
  getUserEmailSettings(userId: string): Promise<{ inboundEmailEnabled: boolean; timezone: string | null; emailAddress: string | null; tokenRotatedAt: Date | null; }>;

  // Password reset methods
  setPasswordResetToken(userId: string, token: string, expiresAt: Date): Promise<void>;
  getUserByPasswordResetToken(token: string): Promise<User | undefined>;
  clearPasswordResetToken(userId: string): Promise<void>;

  // Inbound Email Event Logging methods
  createInboundEmailEvent(event: InsertInboundEmailEvent): Promise<InboundEmailEvent>;
  getInboundEmailEventByMessageId(messageId: string): Promise<InboundEmailEvent | undefined>;
  getInboundEmailEvents(userId: string, limit?: number): Promise<InboundEmailEvent[]>;

  // Meeting Type methods
  getMeetingTypes(): Promise<MeetingType[]>;
  getMeetingTypeById(id: string): Promise<MeetingType | undefined>;
  getMeetingTypeByNameAndCompany(name: string, companyId: string): Promise<MeetingType | undefined>;
  createMeetingType(data: InsertMeetingType): Promise<MeetingType>;
  updateMeetingType(id: string, updates: Partial<InsertMeetingType>): Promise<MeetingType>;

  // Core Meeting methods
  createMeeting(data: InsertMeeting, createdBy: string): Promise<Meeting>;
  getMeetingById(id: string): Promise<(Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'>; sessions: MeetingSession[]; attendees: (MeetingAttendee & { user: Pick<User, 'id' | 'name'> })[] }) | undefined>;
  getTeamMeetings(teamId: string, options?: { status?: string[]; limit?: number; offset?: number; }): Promise<(Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'> })[]>;
  getMeetingsByAllTeams(userId: string, companyId?: string, options?: { status?: string[]; limit?: number; offset?: number; }): Promise<(Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'>; team: Pick<Team, 'id' | 'name'> })[]>;
  updateMeeting(id: string, updates: Partial<InsertMeeting>): Promise<Meeting>;
  startMeeting(id: string): Promise<Meeting>;
  pauseMeeting(id: string): Promise<Meeting>;
  resumeMeeting(id: string): Promise<Meeting>;
  completeMeeting(id: string, notes?: string): Promise<Meeting>;
  cancelMeeting(id: string): Promise<Meeting>;

  // Meeting Session methods
  createMeetingSessions(meetingId: string, agendaSections: { sectionName: string; sectionOrder: number; plannedDuration?: number; }[]): Promise<MeetingSession[]>;
  getMeetingSessions(meetingId: string): Promise<MeetingSession[]>;
  ensureMeetingAgendaSessions(meetingId: string): Promise<MeetingSession[]>;
  ensureWeeklyPulseSessions(meetingId: string): Promise<MeetingSession[]>;
  startMeetingSession(sessionId: string): Promise<MeetingSession>;
  pauseMeetingSession(sessionId: string): Promise<MeetingSession>;
  resumeMeetingSession(sessionId: string): Promise<MeetingSession>;
  skipMeetingSession(sessionId: string): Promise<MeetingSession>;
  completeMeetingSession(sessionId: string, notes?: string): Promise<MeetingSession>;
  updateMeetingSessionNotes(sessionId: string, notes: string): Promise<MeetingSession>;
  
  // Automatic Section Timing methods
  getMeetingSectionTimes(meetingId: string): Promise<{sectionKey: string, totalMs: number, plannedDurationMin: number | null, status: string, lastStartedAt: Date | null}[]>;
  enterSection(meetingId: string, sectionKey: string, now: Date): Promise<MeetingSession>;
  leaveSection(meetingId: string, sectionKey: string, now: Date): Promise<MeetingSession>;

  // Meeting Attendee methods
  addMeetingAttendees(meetingId: string, userIds: string[]): Promise<MeetingAttendee[]>;
  getMeetingAttendees(meetingId: string): Promise<(MeetingAttendee & { user: Pick<User, 'id' | 'name'> })[]>;
  getMeetingAttendee(attendeeId: string): Promise<MeetingAttendee | undefined>;
  getMeetingSession(sessionId: string): Promise<MeetingSession | undefined>;
  updateAttendeeStatus(attendeeId: string, status: 'invited' | 'accepted' | 'declined' | 'attended'): Promise<MeetingAttendee>;
  recordAttendeeJoin(attendeeId: string): Promise<MeetingAttendee>;
  recordAttendeeLeave(attendeeId: string): Promise<MeetingAttendee>;

  // Meeting Analytics and History methods
  getMeetingHistory(teamId: string, limit?: number): Promise<(Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'> })[]>;
  getMeetingStats(teamId: string, dateRange?: { start: Date; end: Date; }): Promise<{ totalMeetings: number; averageDuration: number; completionRate: number; attendanceRate: number; }>;

  // Meeting Agenda methods
  getMeetingAgendas(teamId: string): Promise<(MeetingAgenda & { sections: MeetingAgendaSection[] })[]>;
  getMeetingAgendaById(id: string): Promise<(MeetingAgenda & { sections: MeetingAgendaSection[] }) | undefined>;
  getDefaultMeetingAgenda(teamId: string): Promise<(MeetingAgenda & { sections: MeetingAgendaSection[] }) | undefined>;
  createMeetingAgenda(data: InsertMeetingAgenda, createdBy: string): Promise<MeetingAgenda>;
  updateMeetingAgenda(id: string, updates: Partial<InsertMeetingAgenda>): Promise<MeetingAgenda>;
  deleteMeetingAgenda(id: string): Promise<void>;
  setDefaultMeetingAgenda(teamId: string, agendaId: string): Promise<void>;

  // Meeting Agenda Section methods
  createMeetingAgendaSection(data: InsertMeetingAgendaSection): Promise<MeetingAgendaSection>;
  updateMeetingAgendaSection(id: string, updates: Partial<InsertMeetingAgendaSection>): Promise<MeetingAgendaSection>;
  deleteMeetingAgendaSection(id: string): Promise<void>;
  reorderMeetingAgendaSections(agendaId: string, sectionIds: string[]): Promise<void>;

  // Meeting Attendee Feedback methods
  getMeetingFeedback(meetingId: string): Promise<(MeetingAttendeeFeedback & { user: Pick<User, 'id' | 'name'> })[]>;
  submitMeetingFeedback(data: InsertMeetingAttendeeFeedback): Promise<MeetingAttendeeFeedback>;
  markAttendeeAbsent(meetingId: string, userId: string): Promise<MeetingAttendeeFeedback>;
  getMeetingAverageRating(meetingId: string): Promise<number | null>;

  // Team Meeting Data Integration methods
  getTeamMeetingData(teamId: string): Promise<{ goals: Goal[]; todos: Todo[]; scorecards: any[]; headlines: Headline[]; teamStats: any; }>;
  
  // Vision Map methods
  getVisionMaps(companyId: string, teamId?: string): Promise<VisionMap[]>;
  getVisionMapById(id: string, companyId: string): Promise<VisionMap | undefined>;
  getVisionMapWithDetails(id: string, companyId: string): Promise<any>;
  createVisionMap(data: InsertVisionMap, companyId: string, ownerId: string): Promise<VisionMap>;
  updateVisionMap(id: string, updates: Partial<VisionMap>, companyId: string): Promise<VisionMap>;
  deleteVisionMap(id: string, companyId: string): Promise<void>;
  
  // Vision Annual methods
  getVisionAnnuals(visionMapId: string, companyId: string): Promise<VisionAnnual[]>;
  getVisionAnnualById(id: string, companyId: string): Promise<VisionAnnual | undefined>;
  createVisionAnnual(data: InsertVisionAnnual): Promise<VisionAnnual>;
  updateVisionAnnual(id: string, updates: Partial<VisionAnnual>, companyId: string): Promise<VisionAnnual>;
  deleteVisionAnnual(id: string, companyId: string): Promise<void>;
  
  // Vision Annual Goal Slot methods
  getVisionAnnualGoalSlots(visionAnnualId: string, companyId: string): Promise<VisionAnnualGoalSlot[]>;
  updateVisionAnnualGoalSlot(id: string, goalId: string | null, companyId: string): Promise<VisionAnnualGoalSlot>;
  createVisionAnnualGoalSlot(data: InsertVisionAnnualGoalSlot): Promise<VisionAnnualGoalSlot>;
  deleteVisionAnnualGoalSlot(id: string, companyId: string): Promise<void>;
  
  // Vision Quarterly methods
  getVisionQuarterlies(visionAnnualId: string, companyId: string): Promise<VisionQuarterly[]>;
  getVisionQuarterlyById(id: string, companyId: string): Promise<VisionQuarterly | undefined>;
  createVisionQuarterly(data: InsertVisionQuarterly): Promise<VisionQuarterly>;
  updateVisionQuarterly(id: string, updates: Partial<VisionQuarterly>, companyId: string): Promise<VisionQuarterly>;
  deleteVisionQuarterly(id: string, companyId: string): Promise<void>;
  
  // Vision Quarterly Goal Slot methods
  getVisionQuarterlyGoalSlots(visionQuarterlyId: string, companyId: string): Promise<VisionQuarterlyGoalSlot[]>;
  updateVisionQuarterlyGoalSlot(id: string, goalId: string | null, companyId: string): Promise<VisionQuarterlyGoalSlot>;
  createVisionQuarterlyGoalSlot(data: InsertVisionQuarterlyGoalSlot): Promise<VisionQuarterlyGoalSlot>;
  deleteVisionQuarterlyGoalSlot(id: string, companyId: string): Promise<void>;
  
  // Org Chart User Seats
  getUserAssignedSeats(userId: string, companyId: string): Promise<OrgChartSeat[]>;
  getProcessMapsOwnedByUser(userId: string, companyId: string): Promise<any[]>;
  
  // Process Mapper methods
  getProcessMaps(teamId: string, companyId: string): Promise<any[]>;
  getAllProcessMapsByCompany(companyId: string): Promise<any[]>;
  getProcessMapById(id: string, companyId: string): Promise<any | undefined>;
  createProcessMap(data: InsertProcessMap, companyId: string): Promise<ProcessMap>;
  updateProcessMap(id: string, updates: Partial<ProcessMap>, companyId: string): Promise<ProcessMap>;
  deleteProcessMap(id: string, companyId: string): Promise<void>;
  getProcessStages(processMapId: string, companyId: string): Promise<any[]>;
  getProcessStage(id: string, companyId: string): Promise<ProcessStage | undefined>;
  createProcessStage(data: InsertProcessStage): Promise<ProcessStage>;
  updateProcessStage(id: string, updates: Partial<ProcessStage>, companyId: string): Promise<ProcessStage>;
  deleteProcessStage(id: string, companyId: string): Promise<void>;
  createProcessMapTeamAssociation(processMapId: string, teamId: string): Promise<void>;
  deleteProcessMapTeamAssociation(processMapId: string, teamId: string): Promise<void>;
  updateProcessMapTeams(processMapId: string, teamIds: string[], companyId: string): Promise<void>;
  recordProcessMapView(processMapId: string, userId: string): Promise<void>;
  getProcessMapViewStats(companyId: string): Promise<{ processMapId: string; viewCount: number }[]>;
  getProcessMapViews(processMapId: string): Promise<{ id: string; userId: string; viewedAt: Date; user?: { id: string; name: string } }[]>;
  
  // Apple Wallet Pass Registration methods
  getWalletPassRegistration(deviceLibraryIdentifier: string, passTypeIdentifier: string, serialNumber: string): Promise<WalletPassRegistration | undefined>;
  getWalletPassRegistrationsByUser(userId: string): Promise<WalletPassRegistration[]>;
  getWalletPassRegistrationsBySerial(passTypeIdentifier: string, serialNumber: string): Promise<WalletPassRegistration[]>;
  getUpdatedPassSerialNumbers(deviceLibraryIdentifier: string, passTypeIdentifier: string, passesUpdatedSince?: string): Promise<{ serialNumbers: string[]; lastUpdated: string }>;
  createWalletPassRegistration(data: InsertWalletPassRegistration): Promise<WalletPassRegistration>;
  deleteWalletPassRegistration(deviceLibraryIdentifier: string, passTypeIdentifier: string, serialNumber: string): Promise<void>;
  updateWalletPassRegistrationTag(serialNumber: string, passTypeIdentifier: string, tag: string): Promise<void>;
  
  // Activity Ring Challenge methods
  createActivityRingChallenge(data: InsertActivityRingChallenge): Promise<ActivityRingChallenge>;
  getActivityRingChallenge(id: string, timezoneOffsetMinutes?: number): Promise<ActivityRingChallengeWithUsers | undefined>;
  getActivityRingChallengesForUser(userId: string, companyId: string, status?: string, timezoneOffsetMinutes?: number): Promise<ActivityRingChallengeWithUsers[]>;
  getPendingChallengesForUser(userId: string): Promise<ActivityRingChallengeWithUsers[]>;
  getSentPendingChallenges(userId: string): Promise<ActivityRingChallengeWithUsers[]>;
  getActiveChallengeForUser(userId: string): Promise<ActivityRingChallengeWithUsers | undefined>;
  hasActiveChallengeBetweenUsers(userId1: string, userId2: string): Promise<boolean>;
  respondToChallenge(challengeId: string, userId: string, accept: boolean): Promise<ActivityRingChallenge>;
  updateChallengeDay(challengeId: string, dayNumber: number, data: Partial<InsertActivityRingChallengeDay>): Promise<ActivityRingChallengeDay>;
  createChallengeDay(data: InsertActivityRingChallengeDay): Promise<ActivityRingChallengeDay>;
  getChallengeDays(challengeId: string): Promise<ActivityRingChallengeDay[]>;
  updateChallenge(challengeId: string, updates: Partial<ActivityRingChallenge>): Promise<ActivityRingChallenge>;
  forfeitChallenge(challengeId: string, forfeitingUserId: string): Promise<ActivityRingChallenge>;
  cancelChallenge(challengeId: string): Promise<ActivityRingChallenge>;
  completeChallenge(challengeId: string): Promise<ActivityRingChallenge>;
  
  // Activity Ring Trophy methods
  createActivityRingTrophy(data: InsertActivityRingTrophy): Promise<ActivityRingTrophy>;
  getUserTrophies(userId: string, companyId?: string): Promise<ActivityRingTrophyWithDetails[]>;
  getTrophy(id: string): Promise<ActivityRingTrophyWithDetails | undefined>;
  
  // Todo Template methods
  getTodoTemplates(): Promise<TodoTemplate[]>;
  getTodoTemplateBySlug(slug: string): Promise<TodoTemplate | undefined>;
  getTodoTemplateAssignments(todoId: string): Promise<TodoTemplateAssignmentWithTemplate[]>;
  getTemplateAssignment(assignmentId: string): Promise<TodoTemplateAssignment | null>;
  applyTemplateToTodo(todoId: string, templateId: string, userId: string, config?: any): Promise<TodoTemplateAssignment>;
  removeTemplateFromTodo(todoId: string, templateId: string): Promise<void>;
  updateTemplateConfig(assignmentId: string, config: any): Promise<TodoTemplateAssignment>;
  
  // ICE Framework methods
  getIceIdeas(assignmentId: string): Promise<TodoIceIdeaWithAuthor[]>;
  getIceIdea(ideaId: string): Promise<TodoIceIdeaWithAuthor | null>;
  createIceIdea(data: InsertTodoIceIdea): Promise<TodoIceIdeaWithAuthor>;
  updateIceIdea(ideaId: string, updates: { content?: string; impact?: number; confidence?: number; ease?: number; killed?: boolean; linkedItemType?: string; linkedItemId?: string }): Promise<TodoIceIdeaWithAuthor>;
  deleteIceIdea(ideaId: string): Promise<void>;
  
  // AI Research Agent methods
  getAiResearchQueries(assignmentId: string): Promise<TodoAiResearchQueryWithAuthor[]>;
  createAiResearchQuery(data: InsertTodoAiResearchQuery): Promise<TodoAiResearchQuery>;
  updateAiResearchQuery(queryId: string, updates: Partial<TodoAiResearchQuery>): Promise<TodoAiResearchQuery>;
  getAiResearchQuery(queryId: string): Promise<TodoAiResearchQuery | undefined>;
  getTodoFilesForAttachmentContext(todoId: string): Promise<TodoFile[]>;
  
  // Voting Template methods
  getVotingOptions(assignmentId: string, userId: string): Promise<TodoVotingOptionWithDetails[]>;
  getVotingOption(optionId: string): Promise<TodoVotingOption | null>;
  createVotingOption(data: InsertTodoVotingOption): Promise<TodoVotingOptionWithDetails>;
  deleteVotingOption(optionId: string): Promise<void>;
  castVote(optionId: string, userId: string): Promise<void>;
  removeVote(optionId: string, userId: string): Promise<void>;
  
  // Public Voting methods
  togglePublicVoting(assignmentId: string, isPublic: boolean): Promise<{ isPublic: boolean; publicToken: string | null }>;
  getTemplateAssignmentByPublicToken(publicToken: string): Promise<TodoTemplateAssignment | null>;
  getPublicVotingOptions(assignmentId: string): Promise<(TodoVotingOption & { voteCount: number; author: { name: string } })[]>;
  castPublicVote(optionId: string, voterName: string, voterHash: string): Promise<void>;
  removePublicVote(optionId: string, voterHash: string): Promise<void>;
  getPublicVotesByVoterHash(assignmentId: string, voterHash: string): Promise<string[]>;

  // Insights methods
  getInsightsRockStats(companyId: string, filters: { teamId?: string; timePeriod?: string }): Promise<{totalRocks: number, onTrack: number, offTrack: number, completed: number, cancelled: number, completionRate: number}>;
  getInsightsMilestoneProgress(companyId: string, filters: { teamId?: string; timePeriod?: string }): Promise<{totalMilestones: number, completedMilestones: number, remainingMilestones: number, completionPercent: number, progressData: Array<{date: string, actual: number, target: number}>}>;
  getInsightsTodoStats(companyId: string, filters: { teamId?: string; timePeriod?: string }): Promise<{totalTodos: number, completed: number, inProgress: number, notStarted: number, overdue: number, completionRate: number, avgCompletionTime: number, byPriority: Array<{priority: string, count: number}>, completionTrend: Array<{date: string, completed: number, created: number}>}>;
  getInsightsIssueStats(companyId: string, filters: { teamId?: string; timePeriod?: string }): Promise<{totalIssues: number, open: number, inProgress: number, resolved: number, closed: number, resolutionRate: number, byType: Array<{type: string, count: number}>, byPriority: Array<{priority: string, count: number}>, idsStageBreakdown: Array<{stage: string, count: number}>}>;

  // Quiz methods
  createQuiz(data: InsertQuiz): Promise<Quiz>;
  getQuiz(id: string): Promise<QuizWithQuestions | undefined>;
  getQuizByTodo(todoId: string): Promise<QuizWithQuestions | undefined>;
  getQuizByPublicToken(token: string): Promise<QuizWithQuestions | undefined>;
  updateQuiz(id: string, updates: Partial<Quiz>): Promise<Quiz>;
  deleteQuiz(id: string): Promise<void>;
  toggleQuizPublic(id: string, isPublic: boolean): Promise<{ isPublic: boolean; publicToken: string | null }>;
  
  // Quiz Question methods
  createQuizQuestion(data: InsertQuizQuestion): Promise<QuizQuestion>;
  updateQuizQuestion(id: string, updates: Partial<QuizQuestion>): Promise<QuizQuestion>;
  deleteQuizQuestion(id: string): Promise<void>;
  reorderQuizQuestions(quizId: string, questionIds: string[]): Promise<void>;
  
  // Quiz Response methods
  createQuizResponse(data: InsertQuizResponse): Promise<QuizResponse>;
  getQuizResponses(quizId: string): Promise<QuizResponseWithUser[]>;
  
  // Quiz Template methods
  getQuizTemplates(companyId: string): Promise<QuizTemplate[]>;
  getStockQuizTemplates(): Promise<QuizTemplate[]>;
  getQuizTemplate(id: string): Promise<QuizTemplate | undefined>;
  createQuizTemplate(data: InsertQuizTemplate): Promise<QuizTemplate>;
  deleteQuizTemplate(id: string): Promise<void>;

  // Badge methods
  getBadges(companyId: string): Promise<Badge[]>;
  getBadge(id: string): Promise<Badge | undefined>;
  createBadge(data: InsertBadge): Promise<Badge>;
  updateBadge(id: string, updates: Partial<Badge>): Promise<Badge>;
  deleteBadge(id: string): Promise<void>;
  
  // User Badge methods
  getUserBadges(userId: string): Promise<UserBadgeWithDetails[]>;
  assignBadge(data: InsertUserBadge): Promise<UserBadge>;
  revokeBadge(userId: string, badgeId: string): Promise<void>;
  getBadgeRecipients(badgeId: string): Promise<Array<{ user: Pick<User, 'id' | 'name' | 'profilePhotoPath'>; userBadge: UserBadge }>>;

  // Public Goal methods
  toggleGoalPublic(goalId: string, isPublic: boolean): Promise<{ isPublic: boolean; publicShareToken: string | null }>;
  getGoalByPublicToken(token: string): Promise<Goal | undefined>;
  getPublicGoalWithDetails(token: string): Promise<any>;
  
  // Goal Public Visitor methods
  createOrUpdateGoalVisitor(goalId: string, name: string, email: string): Promise<GoalPublicVisitor>;
  getGoalVisitor(visitorId: string): Promise<GoalPublicVisitor | undefined>;
  getGoalVisitorByEmailHash(goalId: string, emailHash: string): Promise<GoalPublicVisitor | undefined>;
  getGoalVisitors(goalId: string): Promise<GoalPublicVisitor[]>;
  updateVisitorNotificationPreferences(visitorId: string, preferences: { notifyOnComment?: boolean; notifyOnStatusChange?: boolean }): Promise<GoalPublicVisitor>;
  logVisitorNotificationEvent(event: { goalId: string; visitorId: string; eventType: 'comment_added' | 'todo_status_changed' | 'issue_status_changed'; eventSourceId?: string; emailSent: boolean; errorMessage?: string }): Promise<void>;
  
  // Visitor-created items
  createVisitorTodo(todo: InsertTodo, visitorId: string): Promise<Todo>;
  createVisitorIssue(issue: InsertIssue, visitorId: string): Promise<Issue>;
  createVisitorGoalComment(comment: { goalId: string; content: string }, visitorId: string): Promise<any>;
  
  // Company Events methods (Preloaded Year)
  getCompanyEvents(companyId: string, year?: number): Promise<CompanyEvent[]>;
  getCompanyEvent(id: string): Promise<CompanyEvent | undefined>;
  createCompanyEvent(data: InsertCompanyEvent): Promise<CompanyEvent>;
  updateCompanyEvent(id: string, updates: Partial<CompanyEvent>): Promise<CompanyEvent>;
  deleteCompanyEvent(id: string): Promise<void>;
  
  // Personal Events methods (Preloaded Year - personal)
  getPersonalEvents(userId: string, year?: number): Promise<PersonalEvent[]>;
  getPersonalEvent(id: string): Promise<PersonalEvent | undefined>;
  createPersonalEvent(data: InsertPersonalEvent): Promise<PersonalEvent>;
  updatePersonalEvent(id: string, updates: Partial<PersonalEvent>): Promise<PersonalEvent>;
  deletePersonalEvent(id: string): Promise<void>;
  
  // Team Talk Recording methods
  getTeamTalkRecordings(companyId: string): Promise<(TeamTalkRecording & { creator: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]>;
  getTeamTalkRecording(id: string): Promise<TeamTalkRecording | undefined>;
  createTeamTalkRecording(data: InsertTeamTalkRecording): Promise<TeamTalkRecording>;
  updateTeamTalkRecording(id: string, updates: Partial<TeamTalkRecording>): Promise<TeamTalkRecording>;
  deleteTeamTalkRecording(id: string): Promise<void>;
  
  // Team Talk Comment methods
  getTeamTalkComments(recordingId: string): Promise<(TeamTalkComment & { user: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]>;
  getTeamTalkComment(id: string): Promise<TeamTalkComment | undefined>;
  createTeamTalkComment(data: InsertTeamTalkComment): Promise<TeamTalkComment>;
  deleteTeamTalkComment(id: string): Promise<void>;
  
  // CRM Account methods
  getAccounts(companyId: string, teamId?: string): Promise<(Account & { owners: Pick<User, 'id' | 'name' | 'profilePhotoPath'>[] })[]>;
  getAccountsByPipefyCardIds(pipeId: string, cardIds: string[]): Promise<Account[]>;
  getAccountsByOwner(userId: string, companyId: string, teamIds?: string[]): Promise<(Account & { owners: Pick<User, 'id' | 'name' | 'profilePhotoPath'>[] })[]>;
  getAccount(id: string): Promise<(Account & { assignments: (AccountAssignment & { user: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[] }) | undefined>;
  createAccount(data: InsertAccount): Promise<Account>;
  updateAccount(id: string, updates: Partial<Account>): Promise<Account>;
  deleteAccount(id: string): Promise<void>;
  getAccountOwnerSummary(companyId: string, teamId?: string): Promise<{ userId: string; userName: string; profilePhotoPath: string | null; accountCount: number; totalRevenue: number; totalAnnualValue: number }[]>;
  getAccountCapacitySummary(companyId: string, teamId?: string): Promise<{ userId: string; userName: string; profilePhotoPath: string | null; totalCapacity: number; accountCount: number }[]>;
  
  // Account Assignment methods
  getAccountAssignments(accountId: string): Promise<(AccountAssignment & { user: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]>;
  createAccountAssignment(data: InsertAccountAssignment): Promise<AccountAssignment>;
  updateAccountAssignment(id: string, updates: Partial<AccountAssignment>): Promise<AccountAssignment>;
  deleteAccountAssignment(id: string): Promise<void>;
  
  // Account Note methods
  getAccountNotes(accountId: string): Promise<(AccountNote & { author: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]>;
  createAccountNote(data: InsertAccountNote): Promise<AccountNote>;
  updateAccountNote(id: string, updates: Partial<AccountNote>): Promise<AccountNote>;
  deleteAccountNote(id: string): Promise<void>;
  
  // Account Custom Status methods
  getAccountCustomStatuses(companyId: string): Promise<AccountCustomStatus[]>;
  getAccountCustomStatus(id: string): Promise<AccountCustomStatus | undefined>;
  createAccountCustomStatus(data: InsertAccountCustomStatus): Promise<AccountCustomStatus>;
  updateAccountCustomStatus(id: string, updates: Partial<AccountCustomStatus>): Promise<AccountCustomStatus>;
  deleteAccountCustomStatus(id: string): Promise<void>;
  initializeDefaultAccountStatuses(companyId: string): Promise<AccountCustomStatus[]>;
}

// Helper function to calculate period bounds for scorecard entries
function getPeriodBounds(date: Date, periodInterval: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual'): { periodStart: Date; periodEnd: Date } {
  switch (periodInterval) {
    case 'daily':
      return {
        periodStart: startOfDay(date),
        periodEnd: endOfDay(date)
      };
    case 'weekly':
      return {
        periodStart: startOfWeek(date, { weekStartsOn: 1 }),
        periodEnd: endOfWeek(date, { weekStartsOn: 1 })
      };
    case 'monthly':
      return {
        periodStart: startOfMonth(date),
        periodEnd: endOfMonth(date)
      };
    case 'quarterly':
      return {
        periodStart: startOfQuarter(date),
        periodEnd: endOfQuarter(date)
      };
    case 'annual':
      return {
        periodStart: startOfYear(date),
        periodEnd: endOfYear(date)
      };
    default:
      return {
        periodStart: startOfDay(date),
        periodEnd: endOfDay(date)
      };
  }
}

export class DatabaseStorage implements IStorage {
  sessionStore: any;

  constructor() {
    this.sessionStore = new PostgresSessionStore({ 
      pool, 
      createTableIfMissing: true 
    });
  }

  async getUser(id: string): Promise<User | undefined> {
    const [result] = await db.select({
      user: users,
      company: companies
    }).from(users)
    .innerJoin(companies, eq(users.companyId, companies.id))
    .where(eq(users.id, id));
    
    if (!result) return undefined;
    
    // Extend user with company information
    return {
      ...result.user,
      company: result.company
    } as User & { company: Company };
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async getUsersByUsernames(usernames: string[]): Promise<User[]> {
    if (usernames.length === 0) return [];
    return await db
      .select()
      .from(users)
      .where(inArray(users.username, usernames));
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  async updateUser(id: string, updates: Partial<User>): Promise<User> {
    const [user] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async getCompany(id: string): Promise<Company | undefined> {
    const [company] = await db.select().from(companies).where(eq(companies.id, id));
    return company || undefined;
  }

  async createCompany(insertCompany: InsertCompany): Promise<Company> {
    const [company] = await db
      .insert(companies)
      .values(insertCompany)
      .returning();
    return company;
  }

  async getUserCompanies(userId: string): Promise<Company[]> {
    const user = await this.getUser(userId);
    if (!user) return [];
    
    return await db.select().from(companies).where(eq(companies.id, user.companyId));
  }

  async getAllCompanies(): Promise<Company[]> {
    return await db.select().from(companies);
  }

  async addUserToCompany(userId: string, companyId: string, role: string, isOwner: boolean = false): Promise<void> {
    await db.insert(userCompanies).values({
      userId,
      companyId,
      role: role as "company_admin" | "team_leader" | "team_member",
      isOwner,
    }).onConflictDoNothing();
  }

  async removeUserFromCompany(userId: string, companyId: string): Promise<void> {
    await db.transaction(async (tx) => {
      await tx.delete(userCompanies).where(
        and(
          eq(userCompanies.userId, userId),
          eq(userCompanies.companyId, companyId)
        )
      );

      // Clean up auto-notify recipient entries for this user across all teams in this company
      // so stale rows don't linger in the picker UI or get silently skipped at notify-time.
      const companyTeams = await tx
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      if (teamIds.length > 0) {
        await tx
          .delete(teamIssueNotificationRecipients)
          .where(
            and(
              eq(teamIssueNotificationRecipients.userId, userId),
              inArray(teamIssueNotificationRecipients.teamId, teamIds),
            )
          );
      }
    });
  }

  async getUserCompanyLinks(userId: string): Promise<Array<{ company: Company; role: string; isOwner: boolean; joinedAt: Date | null }>> {
    const links = await db
      .select({
        company: companies,
        role: userCompanies.role,
        isOwner: userCompanies.isOwner,
        joinedAt: userCompanies.joinedAt,
      })
      .from(userCompanies)
      .innerJoin(companies, eq(userCompanies.companyId, companies.id))
      .where(eq(userCompanies.userId, userId));
    
    return links.map(l => ({
      company: l.company,
      role: l.role,
      isOwner: l.isOwner ?? false,
      joinedAt: l.joinedAt,
    }));
  }

  async isUserInCompany(userId: string, companyId: string): Promise<boolean> {
    const [link] = await db
      .select()
      .from(userCompanies)
      .where(
        and(
          eq(userCompanies.userId, userId),
          eq(userCompanies.companyId, companyId)
        )
      );
    return !!link;
  }

  async getUsersByCompany(companyId: string): Promise<User[]> {
    // Return every user linked to this company by EITHER:
    //   1. an explicit user_companies row, OR
    //   2. team membership in any team belonging to this company.
    // Some users get added to teams without a direct user_companies row,
    // so the union prevents them from being missing from People filters.
    const [viaUserCompanies, viaTeamMembership] = await Promise.all([
      db
        .select({ user: users })
        .from(userCompanies)
        .innerJoin(users, eq(userCompanies.userId, users.id))
        .where(eq(userCompanies.companyId, companyId)),
      db
        .select({ user: users })
        .from(teamMembers)
        .innerJoin(teams, eq(teamMembers.teamId, teams.id))
        .innerJoin(users, eq(teamMembers.userId, users.id))
        .where(eq(teams.companyId, companyId)),
    ]);

    const byId = new Map<string, User>();
    for (const r of viaUserCompanies) byId.set(r.user.id, r.user);
    for (const r of viaTeamMembership) if (!byId.has(r.user.id)) byId.set(r.user.id, r.user);
    return Array.from(byId.values());
  }

  async getUsersWithLimitlessApiKey(): Promise<User[]> {
    return await db.select().from(users).where(isNotNull(users.limitlessApiKey));
  }

  async updateUserLimitlessLastProcessed(userId: string, timestamp: Date): Promise<void> {
    await db.update(users)
      .set({ limitlessLastProcessedAt: timestamp })
      .where(eq(users.id, userId));
  }

  async deleteUser(userId: string): Promise<void> {
    await db.transaction(async (tx) => {
      const deleteFrom = (table: string, column: string) =>
        tx.execute(sql`DELETE FROM ${sql.identifier(table)} WHERE ${sql.identifier(column)} = ${userId}`);
      const nullify = (table: string, column: string) =>
        tx.execute(sql`UPDATE ${sql.identifier(table)} SET ${sql.identifier(column)} = NULL WHERE ${sql.identifier(column)} = ${userId}`);

      await deleteFrom("account_assignments", "user_id");
      await nullify("account_field_definitions", "created_by");
      await deleteFrom("account_notes", "author_id");
      await nullify("accountability_chart_drafts", "created_by_id");
      await deleteFrom("activity_comments", "user_id");
      await deleteFrom("activity_likes", "user_id");
      await nullify("activity_ring_challenge_days", "day_winner_user_id");
      await deleteFrom("activity_ring_challenges", "challenger_id");
      await deleteFrom("activity_ring_challenges", "challengee_id");
      await nullify("activity_ring_challenges", "winner_user_id");
      await deleteFrom("activity_ring_trophies", "owner_user_id");
      await deleteFrom("activity_ring_trophies", "opponent_user_id");
      await deleteFrom("ai_conversations", "user_id");
      await deleteFrom("ai_knowledge_item_comments", "user_id");
      await nullify("ai_knowledge_item_versions", "created_by_id");
      await deleteFrom("ai_knowledge_item_views", "user_id");
      await nullify("ai_knowledge_items", "user_id");
      await nullify("ai_knowledge_items", "owner_id");
      await nullify("ai_meeting_suggestions", "responded_by_user_id");
      await nullify("ai_meeting_suggestions", "suggested_assignee_id");
      await deleteFrom("ai_settings", "user_id");
      await nullify("badges", "created_by");
      await nullify("company_events", "created_by");
      await deleteFrom("daily_pulse_reports", "user_id");
      await deleteFrom("dashboard_preferences", "user_id");
      await deleteFrom("draft_org_chart_seat_assignments", "user_id");
      await nullify("draft_org_chart_seats", "assigned_user_id");
      await deleteFrom("draft_user_shares", "user_id");
      await deleteFrom("draft_user_shares", "shared_by_id");
      await deleteFrom("followers", "user_id");
      await deleteFrom("goal_activities", "user_id");
      await deleteFrom("goal_comments", "user_id");
      await nullify("goal_files", "uploaded_by");
      await nullify("goal_milestones", "assignee_id");
      await nullify("goal_templates", "created_by");
      await nullify("goal_updates", "created_by_id");
      await nullify("goals", "assignee_id");
      await deleteFrom("google_calendar_connections", "user_id");
      await nullify("headlines", "created_by");
      await deleteFrom("inbound_email_events", "user_id");
      await deleteFrom("issue_activities", "user_id");
      await deleteFrom("issue_comments", "user_id");
      await nullify("issue_files", "uploaded_by");
      await nullify("issue_recordings", "creator_id");
      await nullify("issue_updates", "created_by_id");
      await nullify("issues", "assignee_id");
      await nullify("issues", "reporter_id");
      await nullify("meeting_agendas", "created_by");
      await deleteFrom("meeting_attendee_feedback", "user_id");
      await deleteFrom("meeting_attendees", "user_id");
      await nullify("meetings", "created_by");
      await deleteFrom("notifications", "user_id");
      await deleteFrom("org_chart_seat_assignments", "user_id");
      await nullify("org_chart_seats", "assigned_user_id");
      await tx.execute(sql`DELETE FROM "people_analyzer_ratings" WHERE "entry_id" IN (SELECT "id" FROM "people_analyzer_entries" WHERE "created_by" = ${userId} OR "user_id" = ${userId})`);
      await deleteFrom("people_analyzer_entries", "created_by");
      await deleteFrom("people_analyzer_entries", "user_id");
      await tx.execute(sql`DELETE FROM "quarterly_discussions" WHERE "report_id" IN (SELECT "id" FROM "people_analyzer_reports" WHERE "created_by" = ${userId})`);
      await nullify("people_analyzer_reports", "created_by");
      await deleteFrom("personal_events", "user_id");
      await deleteFrom("process_map_views", "user_id");
      await nullify("quarterly_discussion_feedback", "submitted_by");
      await nullify("quarterly_discussion_feedback", "subject_user_id");
      await nullify("quarterly_discussions", "initiator_id");
      await nullify("quarterly_discussions", "participant_id");
      await deleteFrom("quiz_responses", "respondent_id");
      await nullify("quiz_templates", "created_by");
      await nullify("quizzes", "created_by");
      await nullify("recordings", "owner_id");
      await nullify("rooms", "created_by");
      await nullify("scorecard_entries", "created_by");
      await nullify("scorecard_line_items", "owner_id");
      await nullify("scorecards", "owner_id");
      await deleteFrom("scratch_pad", "user_id");
      await tx.execute(sql`DELETE FROM "stock_holdings" WHERE "portfolio_id" IN (SELECT "id" FROM "stock_portfolios" WHERE "user_id" = ${userId})`);
      await tx.execute(sql`DELETE FROM "stock_transactions" WHERE "portfolio_id" IN (SELECT "id" FROM "stock_portfolios" WHERE "user_id" = ${userId})`);
      await deleteFrom("stock_portfolios", "user_id");
      await deleteFrom("team_activities", "user_id");
      await deleteFrom("team_members", "user_id");
      await deleteFrom("team_talk_comments", "user_id");
      await nullify("team_talk_recordings", "creator_id");
      await nullify("teams", "leader_id");
      await deleteFrom("time_entries", "user_id");
      await deleteFrom("todo_activities", "user_id");
      await deleteFrom("todo_comments", "user_id");
      await nullify("todo_files", "uploaded_by");
      await nullify("todo_ice_ideas", "author_id");
      await nullify("todo_template_assignments", "applied_by");
      await deleteFrom("todo_votes", "user_id");
      await nullify("todo_voting_options", "author_id");
      await nullify("todos", "created_by");
      await nullify("todos", "assignee_id");
      await deleteFrom("user_badges", "user_id");
      await deleteFrom("user_badges", "awarded_by");
      await deleteFrom("user_companies", "user_id");
      await deleteFrom("user_sessions", "user_id");
      await deleteFrom("user_stocks", "user_id");
      await deleteFrom("user_world_clocks", "user_id");
      await nullify("vision_maps", "owner_id");
      await deleteFrom("wallet_pass_registrations", "user_id");
      await nullify("war_game_annual_seasons", "champion_user_id");
      await deleteFrom("war_game_battle_results", "attacker_id");
      await deleteFrom("war_game_battle_results", "defender_id");
      await deleteFrom("war_game_orders", "user_id");
      await deleteFrom("war_game_orders", "target_user_id");
      await deleteFrom("war_game_player_countries", "user_id");
      await deleteFrom("war_game_resource_awards", "user_id");
      await deleteFrom("war_game_territory_ownership", "owner_id");

      await tx.delete(users).where(eq(users.id, userId));
    });
  }

  async deleteUserWithReassignment(userId: string, reassignToUserId: string): Promise<void> {
    // Use a transaction to ensure all operations complete or none do
    await db.transaction(async (tx) => {
      // === REASSIGN OWNERSHIP ===
      // Reassign todos
      await tx.update(todos)
        .set({ assigneeId: reassignToUserId })
        .where(eq(todos.assigneeId, userId));
      await tx.update(todos)
        .set({ createdBy: reassignToUserId })
        .where(eq(todos.createdBy, userId));
      
      // Reassign issues
      await tx.update(issues)
        .set({ assigneeId: reassignToUserId })
        .where(eq(issues.assigneeId, userId));
      await tx.update(issues)
        .set({ reporterId: reassignToUserId })
        .where(eq(issues.reporterId, userId));
      
      // Reassign goals
      await tx.update(goals)
        .set({ assigneeId: reassignToUserId })
        .where(eq(goals.assigneeId, userId));
      
      // Reassign goal milestones
      await tx.update(goalMilestones)
        .set({ assigneeId: reassignToUserId })
        .where(eq(goalMilestones.assigneeId, userId));
      
      // Reassign team leadership
      await tx.update(teams)
        .set({ leaderId: reassignToUserId })
        .where(eq(teams.leaderId, userId));
      
      // Reassign scorecards and scorecard line items
      await tx.update(scorecards)
        .set({ ownerId: reassignToUserId })
        .where(eq(scorecards.ownerId, userId));
      await tx.update(scorecardLineItems)
        .set({ ownerId: reassignToUserId })
        .where(eq(scorecardLineItems.ownerId, userId));
      
      // Reassign recordings
      await tx.update(recordings)
        .set({ ownerId: reassignToUserId })
        .where(eq(recordings.ownerId, userId));
      
      // Delete personal rooms belonging to the deleted user (cannot be meaningfully reassigned
      // because each user may only have one active personal room, and the reassign target
      // likely already has their own, which would violate the unique_personal_room_per_user constraint)
      await tx.delete(rooms)
        .where(and(eq(rooms.createdBy, userId), eq(rooms.isPersonal, true)));

      // Reassign non-personal rooms (including any legacy rows where is_personal is null)
      await tx.update(rooms)
        .set({ createdBy: reassignToUserId })
        .where(and(eq(rooms.createdBy, userId), or(eq(rooms.isPersonal, false), isNull(rooms.isPersonal))));
      
      // Reassign org chart seats
      await tx.update(orgChartSeats)
        .set({ assignedUserId: reassignToUserId })
        .where(eq(orgChartSeats.assignedUserId, userId));
      
      // Reassign draft org chart seats
      await tx.update(draftOrgChartSeats)
        .set({ assignedUserId: reassignToUserId })
        .where(eq(draftOrgChartSeats.assignedUserId, userId));
      
      // Reassign accountability chart drafts
      await tx.update(accountabilityChartDrafts)
        .set({ createdById: reassignToUserId })
        .where(eq(accountabilityChartDrafts.createdById, userId));
      
      // Reassign AI knowledge items
      await tx.update(aiKnowledgeItems)
        .set({ ownerId: reassignToUserId })
        .where(eq(aiKnowledgeItems.ownerId, userId));
      await tx.update(aiKnowledgeItems)
        .set({ userId: reassignToUserId })
        .where(eq(aiKnowledgeItems.userId, userId));
      
      // Reassign goal updates
      await tx.update(goalUpdates)
        .set({ createdById: reassignToUserId })
        .where(eq(goalUpdates.createdById, userId));
      
      // Reassign issue updates
      await tx.update(issueUpdates)
        .set({ createdById: reassignToUserId })
        .where(eq(issueUpdates.createdById, userId));
      
      // Reassign vision maps
      await tx.update(visionMaps)
        .set({ ownerId: reassignToUserId })
        .where(eq(visionMaps.ownerId, userId));
      
      // Reassign badges
      await tx.update(badges)
        .set({ createdBy: reassignToUserId })
        .where(eq(badges.createdBy, userId));
      
      // Reassign quiz templates
      await tx.update(quizTemplates)
        .set({ createdBy: reassignToUserId })
        .where(eq(quizTemplates.createdBy, userId));
      
      // Reassign quizzes
      await tx.update(quizzes)
        .set({ createdBy: reassignToUserId })
        .where(eq(quizzes.createdBy, userId));
      
      // Reassign goal templates
      await tx.update(goalTemplates)
        .set({ createdBy: reassignToUserId })
        .where(eq(goalTemplates.createdBy, userId));
      
      // Reassign company events
      await tx.update(companyEvents)
        .set({ createdBy: reassignToUserId })
        .where(eq(companyEvents.createdBy, userId));
      
      // Reassign headlines
      await tx.update(headlines)
        .set({ createdBy: reassignToUserId })
        .where(eq(headlines.createdBy, userId));
      
      // Reassign meetings
      await tx.update(meetings)
        .set({ createdBy: reassignToUserId })
        .where(eq(meetings.createdBy, userId));
      
      // Reassign meeting agendas
      await tx.update(meetingAgendas)
        .set({ createdBy: reassignToUserId })
        .where(eq(meetingAgendas.createdBy, userId));
      
      // Reassign scorecard entries
      await tx.update(scorecardEntries)
        .set({ createdBy: reassignToUserId })
        .where(eq(scorecardEntries.createdBy, userId));
      
      // Reassign file uploads
      await tx.update(goalFiles)
        .set({ uploadedBy: reassignToUserId })
        .where(eq(goalFiles.uploadedBy, userId));
      await tx.update(issueFiles)
        .set({ uploadedBy: reassignToUserId })
        .where(eq(issueFiles.uploadedBy, userId));
      await tx.update(todoFiles)
        .set({ uploadedBy: reassignToUserId })
        .where(eq(todoFiles.uploadedBy, userId));
      
      // Reassign comments
      await tx.update(goalComments)
        .set({ userId: reassignToUserId })
        .where(eq(goalComments.userId, userId));
      await tx.update(issueComments)
        .set({ userId: reassignToUserId })
        .where(eq(issueComments.userId, userId));
      await tx.update(todoComments)
        .set({ userId: reassignToUserId })
        .where(eq(todoComments.userId, userId));
      await tx.update(teamTalkComments)
        .set({ userId: reassignToUserId })
        .where(eq(teamTalkComments.userId, userId));
      await tx.update(aiKnowledgeItemComments)
        .set({ userId: reassignToUserId })
        .where(eq(aiKnowledgeItemComments.userId, userId));
      
      // Reassign activity recordings
      await tx.update(teamTalkRecordings)
        .set({ creatorId: reassignToUserId })
        .where(eq(teamTalkRecordings.creatorId, userId));
      await tx.update(issueRecordings)
        .set({ creatorId: reassignToUserId })
        .where(eq(issueRecordings.creatorId, userId));
      
      // Reassign people analyzer entries and reports
      await tx.update(peopleAnalyzerEntries)
        .set({ createdBy: reassignToUserId })
        .where(eq(peopleAnalyzerEntries.createdBy, userId));
      await tx.update(peopleAnalyzerReports)
        .set({ createdBy: reassignToUserId })
        .where(eq(peopleAnalyzerReports.createdBy, userId));
      
      // Reassign todo ice ideas
      await tx.update(todoIceIdeas)
        .set({ authorId: reassignToUserId })
        .where(eq(todoIceIdeas.authorId, userId));
      
      // Reassign todo voting options
      await tx.update(todoVotingOptions)
        .set({ authorId: reassignToUserId })
        .where(eq(todoVotingOptions.authorId, userId));
      
      // Reassign account field definitions
      await tx.update(accountFieldDefinitions)
        .set({ createdBy: reassignToUserId })
        .where(eq(accountFieldDefinitions.createdBy, userId));
      
      // Reassign account notes
      await tx.update(accountNotes)
        .set({ authorId: reassignToUserId })
        .where(eq(accountNotes.authorId, userId));
      
      // Reassign AI knowledge item versions
      await tx.update(aiKnowledgeItemVersions)
        .set({ createdById: reassignToUserId })
        .where(eq(aiKnowledgeItemVersions.createdById, userId));
      
      // Reassign war game references where user is target
      await tx.update(warGameOrders)
        .set({ targetUserId: reassignToUserId })
        .where(eq(warGameOrders.targetUserId, userId));
      
      // === DELETE USER-SPECIFIC RECORDS ===
      // These are records that are personal to the user and shouldn't be transferred
      
      // Delete team memberships
      await tx.delete(teamMembers).where(eq(teamMembers.userId, userId));
      
      // Delete notifications
      await tx.delete(notifications).where(eq(notifications.userId, userId));
      
      // Delete user companies link
      await tx.delete(userCompanies).where(eq(userCompanies.userId, userId));
      
      // Delete AI settings
      await tx.delete(aiSettings).where(eq(aiSettings.userId, userId));
      
      // Delete AI conversations
      await tx.delete(aiConversations).where(eq(aiConversations.userId, userId));
      
      // Delete dashboard preferences
      await tx.delete(dashboardPreferences).where(eq(dashboardPreferences.userId, userId));
      
      // Delete followers
      await tx.delete(followers).where(eq(followers.userId, userId));
      
      // Delete activity likes
      await tx.delete(activityLikes).where(eq(activityLikes.userId, userId));
      
      // Delete activity comments
      await tx.delete(activityComments).where(eq(activityComments.userId, userId));
      
      // Delete team activities
      await tx.delete(teamActivities).where(eq(teamActivities.userId, userId));
      
      // Delete todo activities
      await tx.delete(todoActivities).where(eq(todoActivities.userId, userId));
      
      // Delete issue activities
      await tx.delete(issueActivities).where(eq(issueActivities.userId, userId));
      
      // Delete goal activities
      await tx.delete(goalActivities).where(eq(goalActivities.userId, userId));
      
      // Delete time entries
      await tx.delete(timeEntries).where(eq(timeEntries.userId, userId));
      
      // Delete daily pulse reports
      await tx.delete(dailyPulseReports).where(eq(dailyPulseReports.userId, userId));
      
      // Delete scratch pad
      await tx.delete(scratchPad).where(eq(scratchPad.userId, userId));
      
      // Delete personal events
      await tx.delete(personalEvents).where(eq(personalEvents.userId, userId));
      
      // Delete Google calendar connections
      await tx.delete(googleCalendarConnections).where(eq(googleCalendarConnections.userId, userId));
      
      // Delete inbound email events
      await tx.delete(inboundEmailEvents).where(eq(inboundEmailEvents.userId, userId));
      
      // Delete wallet pass registrations
      await tx.delete(walletPassRegistrations).where(eq(walletPassRegistrations.userId, userId));
      
      // Delete user world clocks
      await tx.delete(userWorldClocks).where(eq(userWorldClocks.userId, userId));
      
      // Delete AI knowledge item views
      await tx.delete(aiKnowledgeItemViews).where(eq(aiKnowledgeItemViews.userId, userId));
      
      // Delete todo votes
      await tx.delete(todoVotes).where(eq(todoVotes.userId, userId));
      
      // Delete quiz responses
      await tx.delete(quizResponses).where(eq(quizResponses.respondentId, userId));
      
      // Delete user badges
      await tx.delete(userBadges).where(eq(userBadges.userId, userId));
      await tx.delete(userBadges).where(eq(userBadges.awardedBy, userId));
      
      // Delete meeting attendees
      await tx.delete(meetingAttendees).where(eq(meetingAttendees.userId, userId));
      
      // Delete meeting attendee feedback
      await tx.delete(meetingAttendeeFeedback).where(eq(meetingAttendeeFeedback.userId, userId));
      
      // Delete account assignments
      await tx.delete(accountAssignments).where(eq(accountAssignments.userId, userId));
      
      // Delete org chart seat assignments
      await tx.delete(orgChartSeatAssignments).where(eq(orgChartSeatAssignments.userId, userId));
      
      // Delete draft org chart seat assignments
      await tx.delete(draftOrgChartSeatAssignments).where(eq(draftOrgChartSeatAssignments.userId, userId));
      
      // Delete draft user shares
      await tx.delete(draftUserShares).where(eq(draftUserShares.userId, userId));
      await tx.delete(draftUserShares).where(eq(draftUserShares.sharedById, userId));
      
      // Delete todo template assignments
      await tx.delete(todoTemplateAssignments).where(eq(todoTemplateAssignments.appliedBy, userId));
      
      // Delete people analyzer entries where user is the subject
      await tx.delete(peopleAnalyzerEntries).where(eq(peopleAnalyzerEntries.userId, userId));
      
      // Delete quarterly discussions
      await tx.delete(quarterlyDiscussions).where(eq(quarterlyDiscussions.initiatorId, userId));
      await tx.delete(quarterlyDiscussions).where(eq(quarterlyDiscussions.participantId, userId));
      
      // Delete quarterly discussion feedback
      await tx.delete(quarterlyDiscussionFeedback).where(eq(quarterlyDiscussionFeedback.subjectUserId, userId));
      await tx.delete(quarterlyDiscussionFeedback).where(eq(quarterlyDiscussionFeedback.submittedBy, userId));
      
      // Delete AI meeting suggestions
      await tx.delete(aiMeetingSuggestions).where(eq(aiMeetingSuggestions.suggestedAssigneeId, userId));
      await tx.delete(aiMeetingSuggestions).where(eq(aiMeetingSuggestions.respondedByUserId, userId));
      
      // Handle activity ring challenges - set winner to null before deleting challenges
      await tx.update(activityRingChallenges)
        .set({ winnerUserId: null })
        .where(eq(activityRingChallenges.winnerUserId, userId));
      await tx.update(activityRingChallengeDays)
        .set({ dayWinnerUserId: null })
        .where(eq(activityRingChallengeDays.dayWinnerUserId, userId));
      
      // Delete activity ring challenges and related
      await tx.delete(activityRingChallenges).where(eq(activityRingChallenges.challengerId, userId));
      await tx.delete(activityRingChallenges).where(eq(activityRingChallenges.challengeeId, userId));
      await tx.delete(activityRingTrophies).where(eq(activityRingTrophies.ownerUserId, userId));
      await tx.delete(activityRingTrophies).where(eq(activityRingTrophies.opponentUserId, userId));
      
      // Delete war game records
      await tx.delete(warGameOrders).where(eq(warGameOrders.userId, userId));
      await tx.delete(warGamePlayerCountries).where(eq(warGamePlayerCountries.userId, userId));
      await tx.delete(warGameTerritoryOwnership).where(eq(warGameTerritoryOwnership.ownerId, userId));
      await tx.delete(warGameBattleResults).where(eq(warGameBattleResults.attackerId, userId));
      await tx.delete(warGameBattleResults).where(eq(warGameBattleResults.defenderId, userId));
      await tx.delete(warGameResourceAwards).where(eq(warGameResourceAwards.userId, userId));
      await tx.update(warGameAnnualSeasons)
        .set({ championUserId: null })
        .where(eq(warGameAnnualSeasons.championUserId, userId));
      
      // Finally, delete the user account
      await tx.delete(users).where(eq(users.id, userId));
    });
  }

  async updateUserPresence(userId: string, isOnline: boolean): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ 
        isOnline,
        lastSeen: new Date()
      })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async updateUserLastLogin(userId: string): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ 
        lastLogin: new Date(),
        isOnline: true,
        lastSeen: new Date()
      })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async createUserSession(session: { 
    userId: string; 
    companyId: string; 
    browserTimezone?: string | null; 
    inferredCity?: string | null; 
    userAgent?: string | null; 
    ipAddress?: string | null 
  }): Promise<any> {
    const [newSession] = await db
      .insert(userSessions)
      .values({
        userId: session.userId,
        companyId: session.companyId,
        browserTimezone: session.browserTimezone || null,
        inferredCity: session.inferredCity || null,
        userAgent: session.userAgent || null,
        ipAddress: session.ipAddress || null,
      })
      .returning();
    return newSession;
  }

  async getUserSessions(userId: string, limit: number = 50): Promise<any[]> {
    const sessions = await db
      .select()
      .from(userSessions)
      .where(eq(userSessions.userId, userId))
      .orderBy(desc(userSessions.sessionStartedAt))
      .limit(limit);
    return sessions;
  }

  async getTeam(id: string): Promise<Team | undefined> {
    const [team] = await db.select().from(teams).where(eq(teams.id, id));
    return team || undefined;
  }

  async getTeamsByCompany(companyId: string, forUserId?: string): Promise<Team[]> {
    const allTeams = await db.select().from(teams).where(eq(teams.companyId, companyId));
    
    // SECURITY: Personal spaces and private teams have restricted visibility
    // - Personal spaces: ONLY visible to their owner (leaderId)
    // - Private teams: ONLY visible to their members
    // Company admins should NOT see other people's private teams or personal spaces
    
    if (forUserId) {
      // Get the user's team memberships to check private team access (scoped to this company)
      const userMemberships = await db
        .select({ teamId: teamMembers.teamId })
        .from(teamMembers)
        .innerJoin(teams, eq(teamMembers.teamId, teams.id))
        .where(and(
          eq(teamMembers.userId, forUserId),
          eq(teams.companyId, companyId)
        ));
      const userTeamIds = new Set(userMemberships.map(m => m.teamId));
      
      return allTeams.filter(team => {
        // Personal spaces: only visible to owner
        if (team.isPersonalSpace) {
          return team.leaderId === forUserId;
        }
        // Private teams: only visible to members
        if (team.isPrivate) {
          return userTeamIds.has(team.id);
        }
        // Public teams: visible to all in company
        return true;
      });
    }
    
    // No userId provided - exclude ALL personal spaces and private teams for safety
    return allTeams.filter(team => !team.isPersonalSpace && !team.isPrivate);
  }

  async getUserTeams(userId: string, companyId?: string): Promise<Team[]> {
    // SECURITY: Only return teams where the user is an actual member
    // AND that belong to the user's currently active company (if companyId is provided)
    // This ensures proper multi-organization isolation
    // ALSO filters out other people's personal spaces (only owner can see their personal space)
    if (companyId) {
      const memberTeams = await db
        .select({ team: teams })
        .from(teamMembers)
        .innerJoin(teams, eq(teamMembers.teamId, teams.id))
        .where(and(
          eq(teamMembers.userId, userId),
          eq(teams.companyId, companyId)
        ));
      
      // Filter out personal spaces that don't belong to this user
      return memberTeams
        .map(r => r.team)
        .filter(team => !team.isPersonalSpace || team.leaderId === userId);
    }
    
    // Fallback for backward compatibility (should not be used for team listing)
    const memberTeams = await db
      .select({ team: teams })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(eq(teamMembers.userId, userId));
    
    // Filter out personal spaces that don't belong to this user
    return memberTeams
      .map(r => r.team)
      .filter(team => !team.isPersonalSpace || team.leaderId === userId);
  }

  async getAllVisibleTeams(userId: string, companyId?: string): Promise<Team[]> {
    // Use the provided companyId or fall back to user's companyId from database
    let activeCompanyId = companyId;
    
    if (!activeCompanyId) {
      const [user] = await db
        .select({ companyId: users.companyId })
        .from(users)
        .where(eq(users.id, userId));
      
      if (!user) {
        return [];
      }
      activeCompanyId = user.companyId;
    }
    
    if (!activeCompanyId) {
      return [];
    }
    
    // Get teams user is a member of (including private ones) - filtered by active company
    const memberTeams = await db
      .select({ team: teams })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(and(
        eq(teamMembers.userId, userId),
        eq(teams.companyId, activeCompanyId)
      ));
    
    // Get public teams from the active company (that they might not be a member of)
    const publicTeams = await db
      .select()
      .from(teams)
      .where(and(
        eq(teams.companyId, activeCompanyId),
        eq(teams.isPrivate, false)
      ));
    
    // Combine and deduplicate teams
    const memberTeamIds = new Set(memberTeams.map(r => r.team.id));
    const allVisibleTeams: Team[] = [];
    
    // Add member teams, but filter out personal spaces that don't belong to this user
    for (const memberTeam of memberTeams) {
      const team = memberTeam.team;
      // Personal spaces are ONLY visible to their owner (leaderId)
      if (team.isPersonalSpace && team.leaderId !== userId) {
        continue; // Skip other people's personal spaces even if somehow a member
      }
      allVisibleTeams.push(team);
    }
    
    // Add public teams that user isn't already a member of
    // (Personal spaces should never be public, but double-check)
    for (const publicTeam of publicTeams) {
      if (!memberTeamIds.has(publicTeam.id) && !publicTeam.isPersonalSpace) {
        allVisibleTeams.push(publicTeam);
      }
    }
    
    return allVisibleTeams;
  }

  // POLICY: Returns all teams for cross-team issue transfer functionality
  // This intentionally includes private teams to allow issue handoff between any teams
  // Only minimal fields (id, name, isPrivate) are returned to limit data exposure
  // Personal spaces are excluded as they are individual workspaces, not teams
  async getAllCompanyTeamsForTransfer(companyId: string): Promise<Pick<Team, 'id' | 'name' | 'isPrivate'>[]> {
    const allTeams = await db
      .select({
        id: teams.id,
        name: teams.name,
        isPrivate: teams.isPrivate
      })
      .from(teams)
      .where(and(
        eq(teams.companyId, companyId),
        eq(teams.isPersonalSpace, false)
      ));
    return allTeams;
  }

  // Returns all teams in a company for headline creation purposes
  // Includes private teams so any user can broadcast to any team
  // Personal spaces are excluded as they are individual workspaces, not teams
  async getAllCompanyTeams(companyId: string): Promise<Team[]> {
    return db
      .select()
      .from(teams)
      .where(and(
        eq(teams.companyId, companyId),
        eq(teams.isPersonalSpace, false)
      ))
      .orderBy(teams.name);
  }

  async createTeam(insertTeam: InsertTeam): Promise<Team> {
    const [team] = await db
      .insert(teams)
      .values(insertTeam)
      .returning();
    return team;
  }

  async addTeamMember(insertTeamMember: InsertTeamMember): Promise<TeamMember> {
    // SECURITY: Check if this is a personal space - only the owner can be a member
    const [team] = await db.select().from(teams).where(eq(teams.id, insertTeamMember.teamId));
    if (team?.isPersonalSpace && team.leaderId !== insertTeamMember.userId) {
      throw new Error("Cannot add members to a personal private space - only the owner can be a member");
    }
    
    const [teamMember] = await db
      .insert(teamMembers)
      .values(insertTeamMember)
      .returning();
    return teamMember;
  }

  async removeTeamMember(teamId: string, userId: string): Promise<void> {
    await db.transaction(async (tx) => {
      await tx
        .delete(teamMembers)
        .where(and(
          eq(teamMembers.teamId, teamId),
          eq(teamMembers.userId, userId)
        ));

      // Also drop any auto-notify recipient entry for this user on this team
      // so stale rows don't linger in the Issues settings picker.
      await tx
        .delete(teamIssueNotificationRecipients)
        .where(and(
          eq(teamIssueNotificationRecipients.teamId, teamId),
          eq(teamIssueNotificationRecipients.userId, userId),
        ));
    });
  }

  async getTeamMembers(teamId: string): Promise<User[]> {
    const result = await db
      .select({ user: users })
      .from(teamMembers)
      .innerJoin(users, eq(teamMembers.userId, users.id))
      .where(eq(teamMembers.teamId, teamId));
    
    return result.map(r => r.user);
  }

  async getTeamIssueSettings(teamId: string): Promise<{ notifyOnIssueCreated: boolean; recipientUserIds: string[] }> {
    const [row] = await db.select().from(teamIssueSettings).where(eq(teamIssueSettings.teamId, teamId));
    const recipients = await db
      .select({ userId: teamIssueNotificationRecipients.userId })
      .from(teamIssueNotificationRecipients)
      .where(eq(teamIssueNotificationRecipients.teamId, teamId));
    return {
      notifyOnIssueCreated: row?.notifyOnIssueCreated ?? false,
      recipientUserIds: recipients.map(r => r.userId),
    };
  }

  async upsertTeamIssueSettings(
    teamId: string,
    settings: { notifyOnIssueCreated: boolean; recipientUserIds: string[] },
  ): Promise<{ notifyOnIssueCreated: boolean; recipientUserIds: string[] }> {
    const team = await this.getTeam(teamId);
    if (!team) {
      throw new Error("Team not found");
    }

    // Validate every recipient belongs to the team's company.
    const uniqueIds = Array.from(new Set(settings.recipientUserIds));
    if (uniqueIds.length > 0) {
      const validUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(and(inArray(users.id, uniqueIds), eq(users.companyId, team.companyId)));
      const validUsersInOtherOrgs = await db
        .select({ userId: userCompanies.userId })
        .from(userCompanies)
        .where(and(inArray(userCompanies.userId, uniqueIds), eq(userCompanies.companyId, team.companyId)));
      const allowed = new Set<string>([
        ...validUsers.map(u => u.id),
        ...validUsersInOtherOrgs.map(u => u.userId),
      ]);
      const invalid = uniqueIds.filter(id => !allowed.has(id));
      if (invalid.length > 0) {
        throw new Error(`Invalid recipient(s): ${invalid.join(", ")}`);
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .insert(teamIssueSettings)
        .values({
          teamId,
          notifyOnIssueCreated: settings.notifyOnIssueCreated,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: teamIssueSettings.teamId,
          set: { notifyOnIssueCreated: settings.notifyOnIssueCreated, updatedAt: new Date() },
        });

      // Simple, atomic sync: delete all then re-insert desired set inside the transaction.
      await tx
        .delete(teamIssueNotificationRecipients)
        .where(eq(teamIssueNotificationRecipients.teamId, teamId));
      if (uniqueIds.length > 0) {
        await tx
          .insert(teamIssueNotificationRecipients)
          .values(uniqueIds.map(userId => ({ teamId, userId })))
          .onConflictDoNothing();
      }
    });

    return {
      notifyOnIssueCreated: settings.notifyOnIssueCreated,
      recipientUserIds: uniqueIds,
    };
  }

  async getAllTeamMembers(userId: string, companyId?: string): Promise<User[]> {
    // Use provided companyId for multi-org isolation, or fallback to user's default company
    let activeCompanyId = companyId;
    
    if (!activeCompanyId) {
      const [requestingUser] = await db
        .select({ companyId: users.companyId })
        .from(users)
        .where(eq(users.id, userId));

      if (!requestingUser) {
        return [];
      }
      activeCompanyId = requestingUser.companyId;
    }

    // Get all teams in the active company and their members
    const result = await db
      .select({ user: users })
      .from(teamMembers)
      .innerJoin(users, eq(teamMembers.userId, users.id))
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(eq(teams.companyId, activeCompanyId));
    
    // Remove duplicates by user ID
    const uniqueUsers = new Map();
    result.forEach(r => {
      uniqueUsers.set(r.user.id, r.user);
    });
    
    return Array.from(uniqueUsers.values());
  }

  async getTeamMembershipByUserAndTeam(userId: string, teamId: string): Promise<TeamMember | undefined> {
    const [membership] = await db
      .select()
      .from(teamMembers)
      .where(and(
        eq(teamMembers.userId, userId),
        eq(teamMembers.teamId, teamId)
      ));
    return membership;
  }

  async getTeamsByNames(names: string[], companyId: string): Promise<Team[]> {
    if (names.length === 0) return [];
    
    const lowerNames = names.map(n => n.toLowerCase());
    const allTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.companyId, companyId));
    
    return allTeams.filter(team => 
      lowerNames.includes(team.name.toLowerCase())
    );
  }

  async updateTeamQRCode(teamId: string, qrCode: string): Promise<Team> {
    const [team] = await db
      .update(teams)
      .set({ qrCode })
      .where(eq(teams.id, teamId))
      .returning();
    return team;
  }

  async updateTeam(teamId: string, updates: Partial<Team>): Promise<Team> {
    const [team] = await db
      .update(teams)
      .set(updates)
      .where(eq(teams.id, teamId))
      .returning();
    return team;
  }

  async deleteTeam(teamId: string): Promise<void> {
    // Delete meeting agenda sections first (they reference meeting agendas)
    const teamAgendas = await db.select({ id: meetingAgendas.id })
      .from(meetingAgendas)
      .where(eq(meetingAgendas.teamId, teamId));
    
    for (const agenda of teamAgendas) {
      await db.delete(meetingAgendaSections).where(eq(meetingAgendaSections.agendaId, agenda.id));
    }
    
    // Delete meeting agendas (they reference teams)
    await db.delete(meetingAgendas).where(eq(meetingAgendas.teamId, teamId));
    
    // Delete team members (foreign key constraint)
    await db.delete(teamMembers).where(eq(teamMembers.teamId, teamId));
    
    // Then delete the team
    await db.delete(teams).where(eq(teams.id, teamId));
  }

  async getGoalsByTeam(teamId: string, includeArchived = false): Promise<Goal[]> {
    // Get goals through the junction table approach
    const goalsByJunction = await db
      .select({
        goal: goals
      })
      .from(goalTeams)
      .innerJoin(goals, eq(goalTeams.goalId, goals.id))
      .where(and(
        eq(goalTeams.teamId, teamId),
        includeArchived ? undefined : eq(goals.archived, false),
        or(eq(goals.isTemplate, false), isNull(goals.isTemplate)) // Exclude template goals
      ))
      .orderBy(desc(goals.createdAt));

    // Also get goals that might have direct teamId (legacy or edge cases)
    const goalsByDirectTeam = await db
      .select()
      .from(goals)
      .where(and(
        eq(goals.teamId, teamId),
        includeArchived ? undefined : eq(goals.archived, false),
        or(eq(goals.isTemplate, false), isNull(goals.isTemplate)) // Exclude template goals
      ))
      .orderBy(desc(goals.createdAt));

    // Combine and deduplicate goals
    const allGoalsMap = new Map<string, Goal>();
    
    // Add goals from junction table
    goalsByJunction.forEach(({ goal }) => {
      allGoalsMap.set(goal.id, goal);
    });
    
    // Add goals from direct teamId (won't overwrite if already exists)
    goalsByDirectTeam.forEach((goal) => {
      if (!allGoalsMap.has(goal.id)) {
        allGoalsMap.set(goal.id, goal);
      }
    });

    const uniqueGoals = Array.from(allGoalsMap.values());

    if (uniqueGoals.length === 0) {
      return [];
    }

    const goalIds = uniqueGoals.map(g => g.id);

    // Batch fetch all milestones for all goals in a single query
    const allMilestones = await db
      .select()
      .from(goalMilestones)
      .where(inArray(goalMilestones.goalId, goalIds))
      .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);

    // Batch fetch all team associations for all goals in a single query
    const allAssociatedTeams = await db
      .select({
        goalId: goalTeams.goalId,
        team: teams
      })
      .from(goalTeams)
      .innerJoin(teams, eq(goalTeams.teamId, teams.id))
      .where(inArray(goalTeams.goalId, goalIds));

    // Group milestones and teams by goalId in memory
    const milestonesByGoalId = new Map<string, typeof allMilestones>();
    for (const milestone of allMilestones) {
      const list = milestonesByGoalId.get(milestone.goalId) ?? [];
      list.push(milestone);
      milestonesByGoalId.set(milestone.goalId, list);
    }

    const teamsByGoalId = new Map<string, typeof allAssociatedTeams[0]['team'][]>();
    for (const { goalId, team } of allAssociatedTeams) {
      const list = teamsByGoalId.get(goalId) ?? [];
      list.push(team);
      teamsByGoalId.set(goalId, list);
    }

    const goalsWithMilestones = uniqueGoals.map(goal => ({
      ...goal,
      milestones: milestonesByGoalId.get(goal.id) ?? [],
      teams: teamsByGoalId.get(goal.id) ?? [],
    }));

    return goalsWithMilestones;
  }

  async getGoalsByUser(userId: string, companyId?: string): Promise<any[]> {
    // Return goals where user is directly assigned, with milestones and team info
    // Handles both legacy direct teamId and multi-team goals via goalTeams junction
    
    if (companyId) {
      // Get goals with direct teamId that belong to teams in the specified company
      const directTeamGoals = await db
        .select({
          id: goals.id,
          title: goals.title,
          description: goals.description,
          status: goals.status,
          priority: goals.priority,
          progress: goals.progress,
          dueDate: goals.dueDate,
          createdAt: goals.createdAt,
          archived: goals.archived,
          teamId: goals.teamId,
          assigneeId: goals.assigneeId
        })
        .from(goals)
        .innerJoin(teams, eq(goals.teamId, teams.id))
        .where(and(
          eq(goals.assigneeId, userId), 
          eq(goals.archived, false),
          eq(teams.companyId, companyId),
          or(eq(goals.isTemplate, false), isNull(goals.isTemplate)) // Exclude template goals
        ))
        .orderBy(desc(goals.createdAt));
      
      // Also get multi-team goals (where teamId might be null) through goalTeams junction
      const multiTeamGoals = await db
        .select({
          id: goals.id,
          title: goals.title,
          description: goals.description,
          status: goals.status,
          priority: goals.priority,
          progress: goals.progress,
          dueDate: goals.dueDate,
          createdAt: goals.createdAt,
          archived: goals.archived,
          teamId: goals.teamId,
          assigneeId: goals.assigneeId
        })
        .from(goals)
        .innerJoin(goalTeams, eq(goals.id, goalTeams.goalId))
        .innerJoin(teams, eq(goalTeams.teamId, teams.id))
        .where(and(
          eq(goals.assigneeId, userId), 
          eq(goals.archived, false),
          eq(teams.companyId, companyId),
          or(eq(goals.isTemplate, false), isNull(goals.isTemplate)) // Exclude template goals
        ))
        .orderBy(desc(goals.createdAt));
      
      // Combine and deduplicate goals
      const allGoalsMap = new Map<string, any>();
      directTeamGoals.forEach(goal => allGoalsMap.set(goal.id, goal));
      multiTeamGoals.forEach(goal => {
        if (!allGoalsMap.has(goal.id)) {
          allGoalsMap.set(goal.id, goal);
        }
      });
      
      const uniqueGoals = Array.from(allGoalsMap.values());
      
      // Enrich goals with milestones and team info
      const goalsWithDetails = await Promise.all(
        uniqueGoals.map(async (goal) => {
          // Get milestones
          const milestones = await db
            .select()
            .from(goalMilestones)
            .where(eq(goalMilestones.goalId, goal.id))
            .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);
          
          // Get associated teams through junction table
          const associatedTeams = await db
            .select({ team: teams })
            .from(goalTeams)
            .innerJoin(teams, eq(goalTeams.teamId, teams.id))
            .where(eq(goalTeams.goalId, goal.id));
          
          // Also include direct team if exists and not already in list
          let allTeams = associatedTeams.map(at => at.team);
          if (goal.teamId) {
            const [directTeam] = await db
              .select()
              .from(teams)
              .where(eq(teams.id, goal.teamId));
            if (directTeam && !allTeams.find(t => t.id === directTeam.id)) {
              allTeams.push(directTeam);
            }
          }
          
          return {
            ...goal,
            milestones,
            teams: allTeams,
            team: allTeams[0] || null // For backward compatibility
          };
        })
      );
      
      return goalsWithDetails;
    }
    
    // Fallback without company filter
    const userGoals = await db
      .select({
        id: goals.id,
        title: goals.title,
        description: goals.description,
        status: goals.status,
        priority: goals.priority,
        progress: goals.progress,
        dueDate: goals.dueDate,
        createdAt: goals.createdAt,
        archived: goals.archived,
        teamId: goals.teamId,
        assigneeId: goals.assigneeId
      })
      .from(goals)
      .where(and(eq(goals.assigneeId, userId), eq(goals.archived, false)))
      .orderBy(desc(goals.createdAt));
    
    return userGoals;
  }

  async getGoalsByAllTeams(userId: string, companyId?: string, userRole?: string, includeArchived = false): Promise<Goal[]> {
    // Use provided companyId for multi-org isolation, or fallback to user's default company
    let activeCompanyId = companyId;
    
    if (!activeCompanyId) {
      const [requestingUser] = await db
        .select({ companyId: users.companyId })
        .from(users)
        .where(eq(users.id, userId));

      if (!requestingUser) {
        return [];
      }
      activeCompanyId = requestingUser.companyId;
    }

    let accessibleTeamIds: string[];

    // For company admins: show goals from ALL non-private teams + private teams they're members of
    if (userRole === 'company_admin') {
      // Get all non-private teams in the company
      const publicTeams = await db
        .select({ teamId: teams.id })
        .from(teams)
        .where(and(
          eq(teams.companyId, activeCompanyId),
          or(eq(teams.isPrivate, false), isNull(teams.isPrivate))
        ));
      
      // Get private teams the admin is a member of
      const privateTeamsMemberOf = await db
        .select({ teamId: teamMembers.teamId })
        .from(teamMembers)
        .innerJoin(teams, eq(teamMembers.teamId, teams.id))
        .where(and(
          eq(teamMembers.userId, userId),
          eq(teams.companyId, activeCompanyId),
          eq(teams.isPrivate, true)
        ));

      // Combine both lists
      const allTeamIds = new Set<string>();
      publicTeams.forEach(t => allTeamIds.add(t.teamId));
      privateTeamsMemberOf.forEach(t => allTeamIds.add(t.teamId));
      accessibleTeamIds = Array.from(allTeamIds);
    } else {
      const userTeams = await db
        .select({ teamId: teamMembers.teamId })
        .from(teamMembers)
        .innerJoin(teams, eq(teamMembers.teamId, teams.id))
        .where(and(
          eq(teamMembers.userId, userId),
          eq(teams.companyId, activeCompanyId)
        ));

      accessibleTeamIds = userTeams.map(ut => ut.teamId);
      console.log(`getGoalsByAllTeams: user=${userId} company=${activeCompanyId} teams=${accessibleTeamIds.length}`);
    }
    
    if (accessibleTeamIds.length === 0) {
      console.log(`getGoalsByAllTeams: No accessible teams found for user=${userId} company=${activeCompanyId}`);
      return [];
    }

    // Get goals through the junction table approach (preferred)
    const goalsByJunction = await db
      .select({
        goal: goals
      })
      .from(goalTeams)
      .innerJoin(goals, eq(goalTeams.goalId, goals.id))
      .where(and(
        inArray(goalTeams.teamId, accessibleTeamIds),
        includeArchived ? undefined : eq(goals.archived, false),
        or(eq(goals.isTemplate, false), isNull(goals.isTemplate)) // Exclude template goals
      ))
      .orderBy(desc(goals.createdAt));

    // Also get goals that might have direct teamId (legacy or edge cases)
    const goalsByDirectTeam = await db
      .select()
      .from(goals)
      .where(and(
        inArray(goals.teamId, accessibleTeamIds),
        includeArchived ? undefined : eq(goals.archived, false),
        or(eq(goals.isTemplate, false), isNull(goals.isTemplate)) // Exclude template goals
      ))
      .orderBy(desc(goals.createdAt));

    // Combine and deduplicate goals
    const allGoalsMap = new Map<string, Goal>();
    
    // Add goals from junction table
    goalsByJunction.forEach(({ goal }) => {
      allGoalsMap.set(goal.id, goal);
    });
    
    // Add goals from direct teamId (won't overwrite if already exists)
    goalsByDirectTeam.forEach((goal) => {
      if (!allGoalsMap.has(goal.id)) {
        allGoalsMap.set(goal.id, goal);
      }
    });

    const uniqueGoals = Array.from(allGoalsMap.values());

    if (uniqueGoals.length === 0) {
      return [];
    }

    const goalIds = uniqueGoals.map(g => g.id);

    // Collect all unique direct teamIds that aren't already covered by junction table
    const directTeamIds = uniqueGoals
      .map(g => g.teamId)
      .filter((id): id is string => !!id);

    // Batch fetch all milestones for all goals in a single query
    const allMilestones = await db
      .select()
      .from(goalMilestones)
      .where(inArray(goalMilestones.goalId, goalIds))
      .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);

    // Batch fetch all team associations (junction table) for all goals in a single query
    const allAssociatedTeams = await db
      .select({
        goalId: goalTeams.goalId,
        team: teams
      })
      .from(goalTeams)
      .innerJoin(teams, eq(goalTeams.teamId, teams.id))
      .where(inArray(goalTeams.goalId, goalIds));

    // Batch fetch all direct teams (legacy support) in a single query
    const directTeamsMap = new Map<string, typeof teams.$inferSelect>();
    if (directTeamIds.length > 0) {
      const uniqueDirectTeamIds = Array.from(new Set(directTeamIds));
      const directTeams = await db
        .select()
        .from(teams)
        .where(inArray(teams.id, uniqueDirectTeamIds));
      for (const team of directTeams) {
        directTeamsMap.set(team.id, team);
      }
    }

    // Group milestones and teams by goalId in memory
    const milestonesByGoalId = new Map<string, typeof allMilestones>();
    for (const milestone of allMilestones) {
      const list = milestonesByGoalId.get(milestone.goalId) ?? [];
      list.push(milestone);
      milestonesByGoalId.set(milestone.goalId, list);
    }

    const teamsByGoalId = new Map<string, typeof allAssociatedTeams[0]['team'][]>();
    for (const { goalId, team } of allAssociatedTeams) {
      const list = teamsByGoalId.get(goalId) ?? [];
      list.push(team);
      teamsByGoalId.set(goalId, list);
    }

    const goalsWithMilestones = uniqueGoals.map(goal => {
      const goalTeamsList = teamsByGoalId.get(goal.id) ?? [];
      // Add direct team if not already included (legacy support)
      if (goal.teamId) {
        const directTeam = directTeamsMap.get(goal.teamId);
        if (directTeam && !goalTeamsList.find(t => t.id === directTeam.id)) {
          goalTeamsList.push(directTeam);
        }
      }
      return {
        ...goal,
        milestones: milestonesByGoalId.get(goal.id) ?? [],
        teams: goalTeamsList,
      };
    });

    return goalsWithMilestones;
  }

  async getCompanyLevelGoals(companyId: string): Promise<Goal[]> {
    // Get all goals with companyPriority set (company-level goals)
    // These are the goals that have been designated as company priorities
    
    // Get goals through the junction table (modern approach)
    const goalsFromJunction = await db
      .select({
        goal: goals
      })
      .from(goalTeams)
      .innerJoin(goals, eq(goalTeams.goalId, goals.id))
      .innerJoin(teams, eq(goalTeams.teamId, teams.id))
      .where(and(
        eq(teams.companyId, companyId),
        isNotNull(goals.companyPriority),
        eq(goals.archived, false),
        ne(goals.status, 'cancelled'),
        or(eq(goals.isTemplate, false), isNull(goals.isTemplate))
      ))
      .orderBy(goals.companyPriority, desc(goals.createdAt));

    // Also get goals with legacy direct teamId association
    const goalsFromLegacy = await db
      .select()
      .from(goals)
      .innerJoin(teams, eq(goals.teamId, teams.id))
      .where(and(
        eq(teams.companyId, companyId),
        isNotNull(goals.companyPriority),
        eq(goals.archived, false),
        ne(goals.status, 'cancelled'),
        or(eq(goals.isTemplate, false), isNull(goals.isTemplate))
      ))
      .orderBy(goals.companyPriority, desc(goals.createdAt));

    // Deduplicate (a goal might be on multiple teams or in both query results)
    const uniqueGoals = new Map<string, Goal>();
    goalsFromJunction.forEach(({ goal }) => {
      if (!uniqueGoals.has(goal.id)) {
        uniqueGoals.set(goal.id, goal);
      }
    });
    goalsFromLegacy.forEach(({ goals: goal }) => {
      if (!uniqueGoals.has(goal.id)) {
        uniqueGoals.set(goal.id, goal);
      }
    });

    // Get milestones and teams for each goal
    const goalsWithDetails = await Promise.all(
      Array.from(uniqueGoals.values()).map(async (goal) => {
        const milestones = await db
          .select()
          .from(goalMilestones)
          .where(eq(goalMilestones.goalId, goal.id))
          .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);

        const associatedTeams = await db
          .select({ team: teams })
          .from(goalTeams)
          .innerJoin(teams, eq(goalTeams.teamId, teams.id))
          .where(eq(goalTeams.goalId, goal.id));

        // Fetch the latest update for the goal
        const [latestUpdateResult] = await db
          .select({
            update: goalUpdates,
            createdBy: users
          })
          .from(goalUpdates)
          .leftJoin(users, eq(goalUpdates.createdById, users.id))
          .where(eq(goalUpdates.goalId, goal.id))
          .orderBy(desc(goalUpdates.createdAt))
          .limit(1);

        return {
          ...goal,
          milestones,
          teams: associatedTeams.map(at => at.team),
          latestUpdate: latestUpdateResult ? {
            ...latestUpdateResult.update,
            createdBy: latestUpdateResult.createdBy
          } : null
        };
      })
    );

    // Sort by companyPriority
    return goalsWithDetails.sort((a, b) => 
      (a.companyPriority ?? 999) - (b.companyPriority ?? 999)
    );
  }

  async createGoal(insertGoal: InsertGoal, teamIds: string[]): Promise<Goal> {
    const [goal] = await db
      .insert(goals)
      .values(insertGoal)
      .returning();
    
    // Create goal-team associations
    if (teamIds.length > 0) {
      await this.addGoalToTeams(goal.id, teamIds);
    }
    
    return goal;
  }

  async updateGoal(id: string, updates: Partial<Goal>): Promise<Goal> {
    console.log(`🔧 [DEBUG] updateGoal called with id: ${id}, updates:`, JSON.stringify(updates, null, 2));
    
    // Transform dueDate from string to Date if present
    if ('dueDate' in updates) {
      if (updates.dueDate === null) {
        // Keep null as null
        updates.dueDate = null;
      } else if (typeof updates.dueDate === 'string') {
        const dueDateStr = updates.dueDate as string;
        if (dueDateStr.trim() === '') {
          // Remove empty string dueDate
          updates.dueDate = null;
        } else {
          updates.dueDate = new Date(dueDateStr);
        }
      }
    }

    console.log(`🔧 [DEBUG] updateGoal final updates before DB:`, JSON.stringify(updates, null, 2));
    
    const [goal] = await db
      .update(goals)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(goals.id, id))
      .returning();
      
    console.log(`🔧 [DEBUG] updateGoal result:`, JSON.stringify({
      id: goal.id,
      title: goal.title,
      assigneeId: goal.assigneeId
    }, null, 2));
    
    return goal;
  }

  async reorderOwnerGoals(ownerId: string, goalIds: string[]): Promise<void> {
    // Update ownerPriority for each goal atomically so a failure leaves the prior order intact
    await db.transaction(async (tx) => {
      await Promise.all(
        goalIds.map((goalId, i) =>
          tx
            .update(goals)
            .set({ ownerPriority: i + 1 })
            .where(and(eq(goals.id, goalId), eq(goals.assigneeId, ownerId)))
        )
      );
    });
  }

  async deleteGoal(id: string): Promise<void> {
    // Delete all related data before deleting the goal
    // 1. Delete milestones
    await db.delete(goalMilestones).where(eq(goalMilestones.goalId, id));
    
    // 2. Delete comments
    await db.delete(goalComments).where(eq(goalComments.goalId, id));
    
    // 3. Delete goal-todo relationships
    await db.delete(goalTodos).where(eq(goalTodos.goalId, id));
    
    // 4. Delete goal-issue relationships
    await db.delete(goalIssues).where(eq(goalIssues.goalId, id));
    
    // 5. Delete goal files
    await db.delete(goalFiles).where(eq(goalFiles.goalId, id));
    
    // 6. Remove goal ID from daily pulse report arrays
    // Note: dailyPulseReports uses array columns (accomplishmentGoalIds, goalsTodayGoalIds)
    // Removing individual IDs from arrays would require custom SQL, but since goals
    // are being deleted, these references will become stale naturally
    
    // 7. Nullify references in todos
    await db.update(todos)
      .set({ goalId: null })
      .where(eq(todos.goalId, id));
    
    // 8. Nullify references in vision annual goal slots
    await db.update(visionAnnualGoalSlots)
      .set({ goalId: null })
      .where(eq(visionAnnualGoalSlots.goalId, id));
    
    // 9. Nullify references in vision quarterly goal slots
    await db.update(visionQuarterlyGoalSlots)
      .set({ goalId: null })
      .where(eq(visionQuarterlyGoalSlots.goalId, id));
    
    // 10. Nullify references in issues (issues have a goalId foreign key)
    await db.update(issues)
      .set({ goalId: null })
      .where(eq(issues.goalId, id));
    
    // 11. Finally, delete the goal itself (goalTeams will cascade automatically)
    await db.delete(goals).where(eq(goals.id, id));
  }

  async cloneGoal(sourceGoalId: string, options: { 
    title?: string;
    teamIds?: string[];
    assigneeId?: string | null;
    startDate?: Date | null;
    dueDate?: Date | null;
    isTemplate?: boolean;
  }): Promise<Goal> {
    // 1. Get the source goal
    const sourceGoal = await this.getGoal(sourceGoalId);
    if (!sourceGoal) {
      throw new Error("Source goal not found");
    }

    // 2. Generate new goal ID
    const newGoalId = nanoid();

    // 3. Create the new goal with cloned data
    const newGoalData: InsertGoal = {
      id: newGoalId,
      title: options.title || sourceGoal.title,
      description: sourceGoal.description,
      category: sourceGoal.category,
      priority: sourceGoal.priority,
      status: "not_started",
      startDate: options.startDate !== undefined ? options.startDate : sourceGoal.startDate,
      dueDate: options.dueDate !== undefined ? options.dueDate : sourceGoal.dueDate,
      assigneeId: options.assigneeId !== undefined ? options.assigneeId : sourceGoal.assigneeId,
      isTemplate: options.isTemplate ?? false,
      isPublic: false,
      teamId: null, // We'll use goal_teams instead
    };

    const [newGoal] = await db.insert(goals).values(newGoalData).returning();

    // 4. Add team associations
    if (options.teamIds && options.teamIds.length > 0) {
      await this.addGoalToTeams(newGoalId, options.teamIds);
    } else if (sourceGoal.teamId) {
      // Fall back to source goal's legacy team if no teamIds provided
      await this.addGoalToTeams(newGoalId, [sourceGoal.teamId]);
    }

    // 5. Clone milestones
    const milestonesData = await db
      .select()
      .from(goalMilestones)
      .where(eq(goalMilestones.goalId, sourceGoalId));

    for (const milestone of milestonesData) {
      await db.insert(goalMilestones).values({
        id: nanoid(),
        goalId: newGoalId,
        title: milestone.title,
        description: milestone.description,
        dueDate: milestone.dueDate,
        completed: false,
        assigneeId: milestone.assigneeId,
      });
    }

    // 6. Clone todos that are linked to this goal
    const goalTodosData = await db
      .select({ goalTodo: goalTodos, todo: todos })
      .from(goalTodos)
      .leftJoin(todos, eq(goalTodos.todoId, todos.id))
      .where(eq(goalTodos.goalId, sourceGoalId));

    for (const { todo } of goalTodosData) {
      if (!todo) continue;
      const newTodoId = nanoid();
      const [newTodo] = await db.insert(todos).values({
        id: newTodoId,
        title: todo.title,
        description: todo.description,
        priority: todo.priority,
        status: "incomplete",
        teamId: todo.teamId,
        assigneeId: todo.assigneeId,
        createdBy: todo.createdBy,
        goalId: newGoalId,
        dueDate: todo.dueDate,
        startDate: todo.startDate,
      }).returning();

      // Link the new todo to the new goal
      await db.insert(goalTodos).values({
        id: nanoid(),
        goalId: newGoalId,
        todoId: newTodoId,
      });
    }

    // 7. Clone issues that are linked to this goal
    const goalIssuesData = await db
      .select({ goalIssue: goalIssues, issue: issues })
      .from(goalIssues)
      .leftJoin(issues, eq(goalIssues.issueId, issues.id))
      .where(eq(goalIssues.goalId, sourceGoalId));

    for (const { issue } of goalIssuesData) {
      if (!issue) continue;
      const newIssueId = nanoid();
      const [newIssue] = await db.insert(issues).values({
        id: newIssueId,
        title: issue.title,
        description: issue.description,
        priority: issue.priority,
        status: "open",
        teamId: issue.teamId,
        assigneeId: issue.assigneeId,
        reporterId: issue.reporterId,
        goalId: newGoalId,
        dueDate: issue.dueDate,
      }).returning();

      // Link the new issue to the new goal
      await db.insert(goalIssues).values({
        id: nanoid(),
        goalId: newGoalId,
        issueId: newIssueId,
      });
    }

    return newGoal;
  }

  async getGoalWithDetails(goalId: string, userCompanyId?: string) {
    // Get the goal with assignee info
    const goalData = await db
      .select({
        goal: goals,
        assignee: users
      })
      .from(goals)
      .leftJoin(users, eq(goals.assigneeId, users.id))
      .where(eq(goals.id, goalId))
      .limit(1);

    if (goalData.length === 0) {
      return null;
    }

    const { goal, assignee } = goalData[0];

    // Get comments with user info
    const commentsData = await db
      .select({
        comment: goalComments,
        user: users
      })
      .from(goalComments)
      .leftJoin(users, eq(goalComments.userId, users.id))
      .where(eq(goalComments.goalId, goalId))
      .orderBy(goalComments.createdAt);

    const comments = commentsData.map(c => ({
      ...c.comment,
      user: c.user
    }));

    // Get milestones with assignees
    const milestonesData = await db
      .select({
        milestone: goalMilestones,
        assignee: users
      })
      .from(goalMilestones)
      .leftJoin(users, eq(goalMilestones.assigneeId, users.id))
      .where(eq(goalMilestones.goalId, goalId))
      .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);

    const milestones = milestonesData.map(m => ({
      ...m.milestone,
      assignee: m.assignee
    }));

    // Get related todos with assignee and creator info for proper company filtering
    const goalTodosData = await db
      .select({
        goalTodo: goalTodos,
        todo: todos,
        team: teams,
        assignee: users,
        // Get creator as well by aliasing users table
        creator: sql<any>`creator.*`
      })
      .from(goalTodos)
      .leftJoin(todos, eq(goalTodos.todoId, todos.id))
      .leftJoin(teams, eq(todos.teamId, teams.id))
      .leftJoin(users, eq(todos.assigneeId, users.id))
      .leftJoin(sql`${users} AS creator`, eq(sql`${todos.createdBy}`, sql`creator.id`))
      .where(eq(goalTodos.goalId, goalId));

    // CRITICAL SECURITY FIX: Properly filter todos to prevent cross-company data leakage
    const relatedTodos = goalTodosData
      .filter(gt => {
        if (!userCompanyId) {
          // No company specified, exclude all (should not happen in production)
          return false;
        }
        
        // If todo has a team, verify through team's company
        if (gt.team && gt.team.companyId) {
          return gt.team.companyId === userCompanyId;
        }
        
        // If no team (teamId is null), verify through assignee or creator
        if (!gt.team) {
          // Try to verify through assignee
          if (gt.assignee && gt.assignee.companyId) {
            return gt.assignee.companyId === userCompanyId;
          }
          
          // Try to verify through creator
          if (gt.creator && gt.creator.companyId) {
            return gt.creator.companyId === userCompanyId;
          }
          
          // Cannot verify company - exclude for security
          console.warn(`[Security] Cannot verify company for todo ${gt.todo?.id} - excluding from goal ${goalId}`);
          return false;
        }
        
        // Default: exclude if we can't verify
        return false;
      })
      .map(gt => ({
        ...gt.goalTodo,
        todo: gt.todo
      }));

    // Get related issues with assignee and reporter info for proper company filtering
    const goalIssuesData = await db
      .select({
        goalIssue: goalIssues,
        issue: issues,
        team: teams,
        assignee: users,
        // Get reporter as well by aliasing users table
        reporter: sql<any>`reporter.*`
      })
      .from(goalIssues)
      .leftJoin(issues, eq(goalIssues.issueId, issues.id))
      .leftJoin(teams, eq(issues.teamId, teams.id))
      .leftJoin(users, eq(issues.assigneeId, users.id))
      .leftJoin(sql`${users} AS reporter`, eq(sql`${issues.reporterId}`, sql`reporter.id`))
      .where(eq(goalIssues.goalId, goalId));

    // CRITICAL SECURITY FIX: Properly filter issues to prevent cross-company data leakage
    const relatedIssues = goalIssuesData
      .filter(gi => {
        if (!userCompanyId) {
          // No company specified, exclude all (should not happen in production)
          return false;
        }
        
        // If issue has a team, verify through team's company
        if (gi.team && gi.team.companyId) {
          return gi.team.companyId === userCompanyId;
        }
        
        // If no team (teamId is null), verify through assignee or reporter
        if (!gi.team) {
          // Try to verify through assignee
          if (gi.assignee && gi.assignee.companyId) {
            return gi.assignee.companyId === userCompanyId;
          }
          
          // Try to verify through reporter
          if (gi.reporter && gi.reporter.companyId) {
            return gi.reporter.companyId === userCompanyId;
          }
          
          // Cannot verify company - exclude for security
          console.warn(`[Security] Cannot verify company for issue ${gi.issue?.id} - excluding from goal ${goalId}`);
          return false;
        }
        
        // Default: exclude if we can't verify
        return false;
      })
      .map(gi => ({
        ...gi.goalIssue,
        issue: gi.issue
      }));

    // Get teams associated with this goal
    let associatedTeams = await this.getGoalTeams(goalId);
    let needsTeamMigration = false;
    let companyVerified = false;

    // Fallback: If no teams found but goal has a legacy team_id, check if we can safely include it
    if (associatedTeams.length === 0 && goal.teamId) {
      console.log(`[Fallback] Goal "${goal.title}" (${goal.id}) has legacy team_id ${goal.teamId} but no goalTeams entries`);
      
      // Verify the team exists and get its companyId
      const [legacyTeam] = await db
        .select()
        .from(teams)
        .where(eq(teams.id, goal.teamId))
        .limit(1);
      
      if (legacyTeam) {
        // SECURITY: Determine the goal's company through multiple sources
        let goalCompanyId: string | null = userCompanyId || null;
        
        // If no userCompanyId provided, try to get company from goal's assignee
        if (!goalCompanyId && goal.assigneeId && assignee) {
          goalCompanyId = assignee.companyId;
        }
        
        // If still no company ID, check existing team associations (shouldn't happen in this fallback, but defensive)
        if (!goalCompanyId) {
          const existingGoalTeams = await db
            .select({ team: teams })
            .from(goalTeams)
            .innerJoin(teams, eq(goalTeams.teamId, teams.id))
            .where(eq(goalTeams.goalId, goal.id))
            .limit(1);
          
          if (existingGoalTeams.length > 0) {
            goalCompanyId = existingGoalTeams[0].team.companyId;
          }
        }
        
        // DATA INTEGRITY: Only include legacy team if we can verify it belongs to the same company
        if (goalCompanyId) {
          if (legacyTeam.companyId === goalCompanyId) {
            associatedTeams = [legacyTeam];
            companyVerified = true;
            
            // Auto-migrate this single goal (only if company matches)
            try {
              await db
                .insert(goalTeams)
                .values({
                  goalId: goal.id,
                  teamId: goal.teamId
                })
                .onConflictDoNothing();
              console.log(`[Auto-Migration] Successfully migrated goal "${goal.title}" (${goal.id}) to goalTeams for company ${goalCompanyId}`);
            } catch (error) {
              console.error(`[Auto-Migration] Failed to auto-migrate goal "${goal.title}" (${goal.id}):`, error);
            }
          } else {
            console.error(`[Security] Cross-company association blocked: Goal "${goal.title}" (${goal.id}) belongs to company ${goalCompanyId} but legacy team_id ${goal.teamId} is from company ${legacyTeam.companyId}`);
            // Don't include the legacy team - it's from a different company
            needsTeamMigration = true; // Flag that this goal needs proper migration
            // Return null - cross-company access attempt
            return null;
          }
        } else {
          // CRITICAL SECURITY FIX: Cannot verify company - DO NOT trust the legacy team
          console.error(`[Security] Cannot verify company for goal "${goal.title}" (${goal.id}) - blocking access to legacy team_id ${goal.teamId}`);
          needsTeamMigration = true; // Flag that this goal needs proper migration
          // DO NOT include the legacy team in associatedTeams to prevent potential cross-company data leak
          // Return null - cannot verify company membership
          return null;
        }
      } else {
        console.warn(`[Fallback] Team ${goal.teamId} not found for goal "${goal.title}" (${goal.id})`);
        // Return null - no valid team association
        return null;
      }
    } else if (associatedTeams.length === 0) {
      // No teams at all (not even legacy team_id)
      // Try to verify company through assignee
      if (userCompanyId && goal.assigneeId && assignee && assignee.companyId === userCompanyId) {
        companyVerified = true;
        console.log(`[Security] Goal "${goal.title}" (${goal.id}) has no teams but assignee matches company ${userCompanyId}`);
      } else {
        console.error(`[Security] Cannot verify company for goal "${goal.title}" (${goal.id}) - no teams and cannot verify assignee`);
        // Return null - cannot verify company membership
        return null;
      }
    } else {
      // Has teams from goalTeams junction table
      companyVerified = true;
    }

    // SECURITY FIX: Filter teams to only include those from the user's company
    // This prevents cross-company data leakage when a goal has teams from multiple companies
    const filteredTeams = userCompanyId 
      ? associatedTeams.filter(team => team.companyId === userCompanyId)
      : associatedTeams;

    return {
      ...goal,
      assignee,
      comments,
      milestones,
      goalTodos: relatedTodos,
      goalIssues: relatedIssues,
      teams: filteredTeams, // Return only teams from user's company
      needsTeamMigration, // Include flag to indicate migration is needed
      companyVerified // Include flag to indicate company was verified
    };
  }

  async getIssueRaciAssignments(issueId: string): Promise<any[]> {
    return await db
      .select({
        id: issueRaciAssignments.id,
        issueId: issueRaciAssignments.issueId,
        userId: issueRaciAssignments.userId,
        role: issueRaciAssignments.role,
        createdAt: issueRaciAssignments.createdAt,
        user: { id: users.id, name: users.name, email: users.username, profileImageUrl: users.profilePhotoPath },
      })
      .from(issueRaciAssignments)
      .leftJoin(users, eq(users.id, issueRaciAssignments.userId))
      .where(eq(issueRaciAssignments.issueId, issueId));
  }

  async getIssueRaciAssignmentsBatch(issueIds: string[]): Promise<Record<string, any[]>> {
    const result: Record<string, any[]> = {};
    if (issueIds.length === 0) return result;
    const rows = await db
      .select({
        id: issueRaciAssignments.id,
        issueId: issueRaciAssignments.issueId,
        userId: issueRaciAssignments.userId,
        role: issueRaciAssignments.role,
        createdAt: issueRaciAssignments.createdAt,
        user: { id: users.id, name: users.name, email: users.username, profileImageUrl: users.profilePhotoPath },
      })
      .from(issueRaciAssignments)
      .leftJoin(users, eq(users.id, issueRaciAssignments.userId))
      .where(inArray(issueRaciAssignments.issueId, issueIds));
    for (const row of rows) {
      if (!result[row.issueId]) result[row.issueId] = [];
      result[row.issueId].push(row);
    }
    return result;
  }

  async addIssueRaciAssignment(
    issueId: string,
    userId: string,
    role: "responsible" | "accountable" | "consulted" | "informed",
  ): Promise<any | null> {
    const rows = await db.insert(issueRaciAssignments)
      .values({ issueId, userId, role })
      .onConflictDoNothing()
      .returning();
    return rows[0] ?? null;
  }

  async removeIssueRaciAssignment(issueId: string, assignmentId: string): Promise<void> {
    await db.delete(issueRaciAssignments)
      .where(and(
        eq(issueRaciAssignments.id, assignmentId),
        eq(issueRaciAssignments.issueId, issueId),
      ));
  }

  async getGoalRaciAssignments(goalId: string): Promise<any[]> {
    return await db
      .select({
        id: goalRaciAssignments.id,
        goalId: goalRaciAssignments.goalId,
        userId: goalRaciAssignments.userId,
        role: goalRaciAssignments.role,
        createdAt: goalRaciAssignments.createdAt,
        user: { id: users.id, name: users.name, email: users.username, profileImageUrl: users.profilePhotoPath },
      })
      .from(goalRaciAssignments)
      .leftJoin(users, eq(users.id, goalRaciAssignments.userId))
      .where(eq(goalRaciAssignments.goalId, goalId));
  }

  async isGoalRaciAssignee(userId: string, goalId: string): Promise<boolean> {
    const [row] = await db
      .select({ id: goalRaciAssignments.id })
      .from(goalRaciAssignments)
      .where(and(
        eq(goalRaciAssignments.userId, userId),
        eq(goalRaciAssignments.goalId, goalId),
      ))
      .limit(1);
    return !!row;
  }

  async getLinkedGoalIdsForTodo(todoId: string): Promise<string[]> {
    const [direct, junction] = await Promise.all([
      db.select({ goalId: todos.goalId }).from(todos).where(eq(todos.id, todoId)).limit(1),
      db.select({ goalId: goalTodos.goalId }).from(goalTodos).where(eq(goalTodos.todoId, todoId)),
    ]);
    const ids: string[] = [];
    if (direct[0]?.goalId) ids.push(direct[0].goalId);
    for (const r of junction) if (r.goalId) ids.push(r.goalId);
    return Array.from(new Set(ids));
  }

  async getLinkedGoalIdsForIssue(issueId: string): Promise<string[]> {
    const [direct, junction] = await Promise.all([
      db.select({ goalId: issues.goalId }).from(issues).where(eq(issues.id, issueId)).limit(1),
      db.select({ goalId: goalIssues.goalId }).from(goalIssues).where(eq(goalIssues.issueId, issueId)),
    ]);
    const ids: string[] = [];
    if (direct[0]?.goalId) ids.push(direct[0].goalId);
    for (const r of junction) if (r.goalId) ids.push(r.goalId);
    return Array.from(new Set(ids));
  }

  async createGoalComment(comment: any) {
    const [newComment] = await db
      .insert(goalComments)
      .values(comment)
      .returning();
    return newComment;
  }

  async getGoalComments(goalId: string): Promise<(GoalComment & { user: User | null; visitor: GoalPublicVisitor | null })[]> {
    const results = await db
      .select({
        comment: goalComments,
        user: users,
        visitor: goalPublicVisitors
      })
      .from(goalComments)
      .leftJoin(users, eq(goalComments.userId, users.id))
      .leftJoin(goalPublicVisitors, eq(goalComments.createdByVisitorId, goalPublicVisitors.id))
      .where(eq(goalComments.goalId, goalId))
      .orderBy(desc(goalComments.createdAt));
    
    return results.map(r => ({
      ...r.comment,
      user: r.user,
      visitor: r.visitor
    }));
  }

  async createGoalMilestone(milestone: any) {
    const [newMilestone] = await db
      .insert(goalMilestones)
      .values(milestone)
      .returning();
    return newMilestone;
  }

  async getMilestone(milestoneId: string) {
    const [result] = await db
      .select({
        milestone: goalMilestones,
        goal: {
          id: goals.id,
          title: goals.title
        }
      })
      .from(goalMilestones)
      .leftJoin(goals, eq(goalMilestones.goalId, goals.id))
      .where(eq(goalMilestones.id, milestoneId));
    
    if (!result) return null;
    return {
      ...result.milestone,
      goal: result.goal
    };
  }

  async updateGoalMilestone(milestoneId: string, updates: any) {
    const [milestone] = await db
      .update(goalMilestones)
      .set(updates)
      .where(eq(goalMilestones.id, milestoneId))
      .returning();
    return milestone;
  }

  async deleteGoalMilestone(milestoneId: string): Promise<void> {
    await db
      .delete(goalMilestones)
      .where(eq(goalMilestones.id, milestoneId));
  }

  async getTeamMilestones(teamId: string) {
    // Get all milestones for goals that belong to this team via junction table
    const milestonesData = await db
      .select({
        milestone: goalMilestones,
        assignee: users,
        goal: {
          id: goals.id,
          title: goals.title
        }
      })
      .from(goalMilestones)
      .leftJoin(users, eq(goalMilestones.assigneeId, users.id))
      .leftJoin(goals, eq(goalMilestones.goalId, goals.id))
      .innerJoin(goalTeams, eq(goals.id, goalTeams.goalId))
      .where(eq(goalTeams.teamId, teamId))
      .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);

    return milestonesData.map(m => ({
      ...m.milestone,
      assignee: m.assignee,
      goal: m.goal
    }));
  }

  async getMilestonesByUser(userId: string, companyId: string) {
    // Get all milestones assigned to the user across all teams in their company
    const milestonesData = await db
      .select({
        milestone: goalMilestones,
        assignee: users,
        goal: {
          id: goals.id,
          title: goals.title
        }
      })
      .from(goalMilestones)
      .leftJoin(users, eq(goalMilestones.assigneeId, users.id))
      .leftJoin(goals, eq(goalMilestones.goalId, goals.id))
      .innerJoin(goalTeams, eq(goals.id, goalTeams.goalId))
      .innerJoin(teams, eq(goalTeams.teamId, teams.id))
      .where(and(
        eq(goalMilestones.assigneeId, userId),
        eq(teams.companyId, companyId)
      ))
      .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);

    return milestonesData.map(m => ({
      ...m.milestone,
      assignee: m.assignee,
      goal: m.goal
    }));
  }

  // Goal Updates methods
  async createGoalUpdate(update: InsertGoalUpdate): Promise<GoalUpdate> {
    const [newUpdate] = await db
      .insert(goalUpdates)
      .values(update)
      .returning();
    return newUpdate;
  }

  async getGoalUpdates(goalId: string): Promise<(GoalUpdate & { createdBy: User })[]> {
    const updates = await db
      .select({
        update: goalUpdates,
        createdBy: users
      })
      .from(goalUpdates)
      .leftJoin(users, eq(goalUpdates.createdById, users.id))
      .where(eq(goalUpdates.goalId, goalId))
      .orderBy(desc(goalUpdates.createdAt));

    return updates.map(u => ({
      ...u.update,
      createdBy: u.createdBy!
    }));
  }

  async getLatestGoalUpdate(goalId: string): Promise<(GoalUpdate & { createdBy: User }) | undefined> {
    const [update] = await db
      .select({
        update: goalUpdates,
        createdBy: users
      })
      .from(goalUpdates)
      .leftJoin(users, eq(goalUpdates.createdById, users.id))
      .where(eq(goalUpdates.goalId, goalId))
      .orderBy(desc(goalUpdates.createdAt))
      .limit(1);

    if (!update) return undefined;
    
    return {
      ...update.update,
      createdBy: update.createdBy!
    };
  }

  async deleteGoalUpdate(updateId: string): Promise<void> {
    await db
      .delete(goalUpdates)
      .where(eq(goalUpdates.id, updateId));
  }

  // Issue Updates methods
  async createIssueUpdate(update: InsertIssueUpdate): Promise<IssueUpdate> {
    const [newUpdate] = await db
      .insert(issueUpdates)
      .values(update)
      .returning();
    return newUpdate;
  }

  async getIssueUpdates(issueId: string): Promise<(IssueUpdate & { createdBy: User })[]> {
    const updates = await db
      .select({
        update: issueUpdates,
        createdBy: users
      })
      .from(issueUpdates)
      .leftJoin(users, eq(issueUpdates.createdById, users.id))
      .where(eq(issueUpdates.issueId, issueId))
      .orderBy(desc(issueUpdates.createdAt));

    return updates.map(u => ({
      ...u.update,
      createdBy: u.createdBy!
    }));
  }

  async getLatestIssueUpdate(issueId: string): Promise<(IssueUpdate & { createdBy: User }) | undefined> {
    const [update] = await db
      .select({
        update: issueUpdates,
        createdBy: users
      })
      .from(issueUpdates)
      .leftJoin(users, eq(issueUpdates.createdById, users.id))
      .where(eq(issueUpdates.issueId, issueId))
      .orderBy(desc(issueUpdates.createdAt))
      .limit(1);

    if (!update) return undefined;
    
    return {
      ...update.update,
      createdBy: update.createdBy!
    };
  }

  async getLatestIssueUpdatesBatch(issueIds: string[]): Promise<Record<string, IssueUpdate & { createdBy: User | null }>> {
    const result: Record<string, IssueUpdate & { createdBy: User | null }> = {};
    if (issueIds.length === 0) return result;
    const rows = await db.execute(sql`
      SELECT DISTINCT ON (iu.issue_id) iu.*, row_to_json(u.*) AS created_by_json
      FROM ${issueUpdates} iu
      LEFT JOIN ${users} u ON u.id = iu.created_by_id
      WHERE iu.issue_id IN (${sql.join(issueIds.map(id => sql`${id}`), sql`, `)})
      ORDER BY iu.issue_id, iu.created_at DESC
    `);
    const rowList = (rows as any).rows ?? (rows as any);
    for (const row of rowList) {
      const update: any = {
        id: row.id,
        issueId: row.issue_id,
        content: row.content,
        createdById: row.created_by_id,
        createdAt: row.created_at,
      };
      const cb = row.created_by_json;
      update.createdBy = cb ? cb : null;
      result[update.issueId] = update;
    }
    return result;
  }

  async deleteIssueUpdate(updateId: string): Promise<void> {
    await db
      .delete(issueUpdates)
      .where(eq(issueUpdates.id, updateId));
  }

  async getGoal(id: string): Promise<Goal | undefined> {
    const [goal] = await db
      .select()
      .from(goals)
      .where(eq(goals.id, id));
    return goal;
  }

  // Goal Files methods
  async createGoalFile(file: InsertGoalFile): Promise<GoalFile> {
    const [newFile] = await db
      .insert(goalFiles)
      .values(file)
      .returning();
    return newFile;
  }

  async getGoalFiles(goalId: string): Promise<(GoalFile & { uploadedBy: User })[]> {
    const filesData = await db
      .select({
        file: goalFiles,
        uploadedByUser: users
      })
      .from(goalFiles)
      .leftJoin(users, eq(goalFiles.uploadedBy, users.id))
      .where(eq(goalFiles.goalId, goalId))
      .orderBy(desc(goalFiles.createdAt));

    return filesData.map(f => ({
      ...f.file,
      uploadedBy: f.uploadedByUser! as any
    }) as any);
  }

  async getGoalFile(fileId: string): Promise<(GoalFile & { uploadedBy: User }) | undefined> {
    const [file] = await db
      .select({
        file: goalFiles,
        uploadedByUser: users
      })
      .from(goalFiles)
      .leftJoin(users, eq(goalFiles.uploadedBy, users.id))
      .where(eq(goalFiles.id, fileId));
    
    if (!file) return undefined;
    
    return {
      ...file.file,
      uploadedBy: file.uploadedByUser! as any
    } as any;
  }

  async deleteGoalFile(fileId: string): Promise<void> {
    await db
      .delete(goalFiles)
      .where(eq(goalFiles.id, fileId));
  }

  // Goal-Team relationship methods
  async addGoalToTeams(goalId: string, teamIds: string[]): Promise<void> {
    if (teamIds.length === 0) return;

    // SECURITY: Verify all teams belong to the same company
    const teamsData = await db
      .select({ id: teams.id, companyId: teams.companyId })
      .from(teams)
      .where(inArray(teams.id, teamIds));

    if (teamsData.length !== teamIds.length) {
      const foundIds = new Set(teamsData.map(t => t.id));
      const missingIds = teamIds.filter(id => !foundIds.has(id));
      console.error(`[Security] Some teams not found: ${missingIds.join(', ')}`);
      throw new Error('Some teams do not exist');
    }

    // Check all teams belong to the same company
    const companyIds = new Set(teamsData.map(t => t.companyId));
    if (companyIds.size > 1) {
      console.error(`[Security] Attempted to associate goal ${goalId} with teams from multiple companies: ${Array.from(companyIds).join(', ')}`);
      throw new Error('Cannot associate goal with teams from different companies');
    }

    // If the goal already has teams, verify the new teams are from the same company
    const existingTeams = await this.getGoalTeams(goalId);
    if (existingTeams.length > 0) {
      const existingCompanyId = existingTeams[0].companyId;
      const newCompanyId = teamsData[0].companyId;
      if (existingCompanyId !== newCompanyId) {
        console.error(`[Security] Goal ${goalId} has teams from company ${existingCompanyId}, cannot add teams from company ${newCompanyId}`);
        throw new Error('Cannot add teams from a different company');
      }
    }

    const goalTeamRecords = teamIds.map(teamId => ({
      goalId,
      teamId
    }));

    await db
      .insert(goalTeams)
      .values(goalTeamRecords)
      .onConflictDoNothing(); // Handle duplicate entries gracefully
  }

  async removeGoalFromTeams(goalId: string, teamIds: string[]): Promise<void> {
    if (teamIds.length === 0) return;

    await db
      .delete(goalTeams)
      .where(
        and(
          eq(goalTeams.goalId, goalId),
          inArray(goalTeams.teamId, teamIds)
        )
      );
  }

  async getGoalTeams(goalId: string): Promise<Team[]> {
    const teamsData = await db
      .select({
        team: teams
      })
      .from(goalTeams)
      .innerJoin(teams, eq(goalTeams.teamId, teams.id))
      .where(eq(goalTeams.goalId, goalId))
      .orderBy(teams.name);

    return teamsData.map(row => row.team);
  }

  async getGoalTeamMembers(goalId: string): Promise<User[]> {
    // Get team members from all teams associated with the goal
    const teamMembersData = await db
      .select({
        user: users
      })
      .from(goalTeams)
      .innerJoin(teamMembers, eq(goalTeams.teamId, teamMembers.teamId))
      .innerJoin(users, eq(teamMembers.userId, users.id))
      .where(eq(goalTeams.goalId, goalId))
      .orderBy(users.name);

    // Remove duplicates in case a user is in multiple teams
    const uniqueUsers = new Map();
    teamMembersData.forEach(row => {
      uniqueUsers.set(row.user.id, row.user);
    });

    return Array.from(uniqueUsers.values());
  }

  async updateGoalTeams(goalId: string, teamIds: string[]): Promise<void> {
    // Deduplicate teamIds to prevent duplicate entries
    const uniqueTeamIds = Array.from(new Set(teamIds));
    
    // SECURITY: Verify all new teams exist and belong to the same company
    if (uniqueTeamIds.length > 0) {
      const teamsData = await db
        .select({ id: teams.id, companyId: teams.companyId })
        .from(teams)
        .where(inArray(teams.id, uniqueTeamIds));

      if (teamsData.length !== uniqueTeamIds.length) {
        const foundIds = new Set(teamsData.map(t => t.id));
        const missingIds = uniqueTeamIds.filter(id => !foundIds.has(id));
        console.error(`[Security] Some teams not found: ${missingIds.join(', ')}`);
        throw new Error('Some teams do not exist');
      }

      // Check all teams belong to the same company
      const companyIds = new Set(teamsData.map(t => t.companyId));
      if (companyIds.size > 1) {
        console.error(`[Security] Attempted to update goal ${goalId} with teams from multiple companies: ${Array.from(companyIds).join(', ')}`);
        throw new Error('Cannot associate goal with teams from different companies');
      }
    }
    
    // Run in a transaction to ensure consistency
    await db.transaction(async (tx) => {
      // Remove all existing associations for this goal
      await tx
        .delete(goalTeams)
        .where(eq(goalTeams.goalId, goalId));

      // Add new associations if any
      if (uniqueTeamIds.length > 0) {
        const goalTeamRecords = uniqueTeamIds.map(teamId => ({
          goalId,
          teamId
        }));

        await tx
          .insert(goalTeams)
          .values(goalTeamRecords)
          .onConflictDoNothing(); // Handle duplicate entries gracefully
      }
    });
  }

  // Goal Templates methods
  async getGoalTemplates(companyId: string): Promise<GoalTemplate[]> {
    return db
      .select()
      .from(goalTemplates)
      .where(and(
        eq(goalTemplates.companyId, companyId),
        eq(goalTemplates.isActive, true)
      ))
      .orderBy(goalTemplates.name);
  }

  async getGoalTemplatesByTeam(teamId: string): Promise<GoalTemplate[]> {
    return db
      .select()
      .from(goalTemplates)
      .where(and(
        eq(goalTemplates.teamId, teamId),
        eq(goalTemplates.isActive, true)
      ))
      .orderBy(goalTemplates.name);
  }

  async getGoalTemplatesByTeams(teamIds: string[]): Promise<GoalTemplate[]> {
    if (teamIds.length === 0) return [];
    return db
      .select()
      .from(goalTemplates)
      .where(and(
        inArray(goalTemplates.teamId, teamIds),
        eq(goalTemplates.isActive, true)
      ))
      .orderBy(goalTemplates.name);
  }

  async getGoalTemplate(id: string): Promise<GoalTemplate | undefined> {
    const [template] = await db
      .select()
      .from(goalTemplates)
      .where(eq(goalTemplates.id, id));
    return template;
  }

  async createGoalTemplate(template: InsertGoalTemplate & { createdBy: string }): Promise<GoalTemplate> {
    const [created] = await db
      .insert(goalTemplates)
      .values(template)
      .returning();
    return created;
  }

  async updateGoalTemplate(id: string, updates: Partial<GoalTemplate>): Promise<GoalTemplate> {
    const [updated] = await db
      .update(goalTemplates)
      .set(updates)
      .where(eq(goalTemplates.id, id))
      .returning();
    return updated;
  }

  async deleteGoalTemplate(id: string): Promise<void> {
    await db
      .delete(goalTemplates)
      .where(eq(goalTemplates.id, id));
  }

  async migrateGoalTeamsFromLegacy(companyId: string): Promise<{ 
    migrated: number; 
    skipped: number; 
    errors: string[];
    details: { goalId: string; title: string; teamId: string | null }[] 
  }> {
    const results = {
      migrated: 0,
      skipped: 0,
      errors: [] as string[],
      details: [] as { goalId: string; title: string; teamId: string | null }[]
    };

    try {
      // SECURITY: Filter by companyId to prevent cross-tenant data access
      // First, get all teams for this company to identify valid team IDs
      const companyTeams = await db
        .select()
        .from(teams)
        .where(eq(teams.companyId, companyId));
      
      const companyTeamIds = companyTeams.map(t => t.id);
      
      // Get all goals that have a team_id but no corresponding entry in goalTeams
      // and belong to this company (via team relationship)
      const goalsWithLegacyTeam = await db
        .select({
          goal: goals,
          team: teams
        })
        .from(goals)
        .innerJoin(teams, eq(goals.teamId, teams.id))
        .where(and(
          or(isNull(goals.archived), eq(goals.archived, false)), // Handle both NULL and false
          isNotNull(goals.teamId), // Fix: Use isNotNull instead of ne(..., null)
          eq(teams.companyId, companyId) // SECURITY: Filter by company
        ));

      console.log(`[Migration] Found ${goalsWithLegacyTeam.length} goals with legacy team_id for company ${companyId}`);

      for (const { goal, team } of goalsWithLegacyTeam) {
        if (!goal.teamId || !team) continue;

        try {
          // Check if this goal already has teams in the junction table
          const existingTeams = await this.getGoalTeams(goal.id);
          
          // Check if the legacy team is already associated
          const hasLegacyTeam = existingTeams.some(t => t.id === goal.teamId);
          
          if (!hasLegacyTeam) {
            // DATA INTEGRITY: Double-verify the team belongs to the same company
            // This is already guaranteed by our join, but we double-check for safety
            if (team.companyId !== companyId) {
              results.errors.push(`Security violation: Team ${goal.teamId} does not belong to company ${companyId} for goal "${goal.title}" (${goal.id})`);
              results.skipped++;
              continue;
            }
            
            // Team is valid and belongs to the right company, proceed with migration
            // Add the legacy team to goalTeams
            await db
              .insert(goalTeams)
              .values({
                goalId: goal.id,
                teamId: goal.teamId
              })
              .onConflictDoNothing(); // Handle race conditions gracefully
            
            results.migrated++;
            results.details.push({
              goalId: goal.id,
              title: goal.title,
              teamId: goal.teamId
            });
            
            console.log(`[Migration] Migrated goal "${goal.title}" (${goal.id}) to team ${goal.teamId} in company ${companyId}`);
          } else {
            results.skipped++;
            console.log(`[Migration] Skipped goal "${goal.title}" (${goal.id}) - already migrated`);
          }
        } catch (error) {
          const errorMsg = `Error migrating goal "${goal.title}" (${goal.id}): ${error}`;
          results.errors.push(errorMsg);
          console.error(`[Migration] ${errorMsg}`);
        }
      }
      
      console.log(`[Migration] Migration completed: ${results.migrated} migrated, ${results.skipped} skipped, ${results.errors.length} errors`);
      
    } catch (error) {
      const errorMsg = `Fatal error during migration: ${error}`;
      results.errors.push(errorMsg);
      console.error(`[Migration] ${errorMsg}`);
    }

    return results;
  }

  // Issue Files methods
  async createIssueFile(file: InsertIssueFile): Promise<IssueFile> {
    const [newFile] = await db
      .insert(issueFiles)
      .values(file)
      .returning();
    return newFile;
  }

  async getIssueFiles(issueId: string): Promise<(IssueFile & { uploadedBy: User })[]> {
    const filesData = await db
      .select({
        file: issueFiles,
        uploadedByUser: users
      })
      .from(issueFiles)
      .leftJoin(users, eq(issueFiles.uploadedBy, users.id))
      .where(eq(issueFiles.issueId, issueId))
      .orderBy(desc(issueFiles.createdAt));

    return filesData.map(row => ({
      ...row.file,
      uploadedBy: row.uploadedByUser! as any
    }) as any);
  }

  async getIssueFile(fileId: string): Promise<(IssueFile & { uploadedBy: User }) | undefined> {
    const [file] = await db
      .select({
        file: issueFiles,
        uploadedByUser: users
      })
      .from(issueFiles)
      .leftJoin(users, eq(issueFiles.uploadedBy, users.id))
      .where(eq(issueFiles.id, fileId));
    
    if (!file) return undefined;
    
    return {
      ...file.file,
      uploadedBy: file.uploadedByUser! as any
    } as any;
  }

  async deleteIssueFile(fileId: string): Promise<void> {
    await db
      .delete(issueFiles)
      .where(eq(issueFiles.id, fileId));
  }

  // Issue Recordings methods (Loom-style)
  async createIssueRecording(recording: InsertIssueRecording): Promise<IssueRecording> {
    const [newRecording] = await db
      .insert(issueRecordings)
      .values(recording)
      .returning();
    return newRecording;
  }

  async getIssueRecordings(issueId: string): Promise<(IssueRecording & { creator: User })[]> {
    const recordingsData = await db
      .select({
        recording: issueRecordings,
        creatorUser: users
      })
      .from(issueRecordings)
      .leftJoin(users, eq(issueRecordings.creatorId, users.id))
      .where(eq(issueRecordings.issueId, issueId))
      .orderBy(desc(issueRecordings.createdAt));

    return recordingsData.map(row => ({
      ...row.recording,
      creator: row.creatorUser! as any
    }) as any);
  }

  async getIssueRecording(recordingId: string): Promise<(IssueRecording & { creator: User }) | undefined> {
    const [recording] = await db
      .select({
        recording: issueRecordings,
        creatorUser: users
      })
      .from(issueRecordings)
      .leftJoin(users, eq(issueRecordings.creatorId, users.id))
      .where(eq(issueRecordings.id, recordingId));
    
    if (!recording) return undefined;
    
    return {
      ...recording.recording,
      creator: recording.creatorUser! as any
    } as any;
  }

  async updateIssueRecording(recordingId: string, updates: Partial<IssueRecording>): Promise<IssueRecording> {
    const [updated] = await db
      .update(issueRecordings)
      .set(updates)
      .where(eq(issueRecordings.id, recordingId))
      .returning();
    return updated;
  }

  async deleteIssueRecording(recordingId: string): Promise<void> {
    await db
      .delete(issueRecordings)
      .where(eq(issueRecordings.id, recordingId));
  }

  // Todo Files methods
  async createTodoFile(file: InsertTodoFile): Promise<TodoFile> {
    const [newFile] = await db
      .insert(todoFiles)
      .values(file)
      .returning();
    return newFile;
  }

  async getTodoFiles(todoId: string): Promise<(TodoFile & { uploadedBy: User })[]> {
    const filesData = await db
      .select({
        file: todoFiles,
        uploadedByUser: users
      })
      .from(todoFiles)
      .leftJoin(users, eq(todoFiles.uploadedBy, users.id))
      .where(eq(todoFiles.todoId, todoId))
      .orderBy(desc(todoFiles.createdAt));

    return filesData.map(row => ({
      ...row.file,
      uploadedBy: row.uploadedByUser! as any
    }) as any);
  }

  async getTodoFile(fileId: string): Promise<(TodoFile & { uploadedBy: User }) | undefined> {
    const [file] = await db
      .select({
        file: todoFiles,
        uploadedByUser: users
      })
      .from(todoFiles)
      .leftJoin(users, eq(todoFiles.uploadedBy, users.id))
      .where(eq(todoFiles.id, fileId));
    
    if (!file) return undefined;
    
    return {
      ...file.file,
      uploadedBy: file.uploadedByUser! as any
    } as any;
  }

  async deleteTodoFile(fileId: string): Promise<void> {
    await db
      .delete(todoFiles)
      .where(eq(todoFiles.id, fileId));
  }

  // Daily Pulse methods
  async createDailyPulseReport(report: InsertDailyPulseReport): Promise<DailyPulseReport> {
    const [newReport] = await db
      .insert(dailyPulseReports)
      .values(report)
      .returning();
    return newReport;
  }

  async getDailyPulseReports(userId: string): Promise<DailyPulseReport[]> {
    const reportsData = await db
      .select({
        report: dailyPulseReports,
        team: teams,
        blockingIssue: issues
      })
      .from(dailyPulseReports)
      .leftJoin(teams, eq(dailyPulseReports.teamId, teams.id))
      .leftJoin(issues, eq(dailyPulseReports.blockingIssueId, issues.id))
      .where(eq(dailyPulseReports.userId, userId))
      .orderBy(desc(dailyPulseReports.reportDate));

    // Collect all unique goal IDs and todo IDs from all reports
    const allGoalIds = new Set<string>();
    const allTodoIds = new Set<string>();
    reportsData.forEach(row => {
      row.report.accomplishmentGoalIds?.forEach(id => allGoalIds.add(id));
      row.report.goalsTodayGoalIds?.forEach(id => allGoalIds.add(id));
      row.report.completedTodoIds?.forEach(id => allTodoIds.add(id));
    });

    // Fetch all goals at once
    const goalsMap = new Map<string, any>();
    if (allGoalIds.size > 0) {
      const goalsData = await db
        .select()
        .from(goals)
        .where(inArray(goals.id, Array.from(allGoalIds)));
      goalsData.forEach(goal => goalsMap.set(goal.id, goal));
    }

    // Fetch all todos with their goal info
    const todosMap = new Map<string, { id: string; title: string; goalId: string | null; goalTitle: string | null }>();
    if (allTodoIds.size > 0) {
      const todosData = await db
        .select({
          todo: { id: todos.id, title: todos.title, goalId: todos.goalId },
          goal: { id: goals.id, title: goals.title }
        })
        .from(todos)
        .leftJoin(goals, eq(todos.goalId, goals.id))
        .where(inArray(todos.id, Array.from(allTodoIds)));
      todosData.forEach(row => {
        todosMap.set(row.todo.id, {
          id: row.todo.id,
          title: row.todo.title,
          goalId: row.goal?.id || null,
          goalTitle: row.goal?.title || null
        });
      });
    }

    return reportsData.map(row => ({
      ...row.report,
      team: row.team || undefined,
      accomplishmentGoals: row.report.accomplishmentGoalIds?.map(id => goalsMap.get(id)).filter(Boolean) || [],
      goalsTodayGoals: row.report.goalsTodayGoalIds?.map(id => goalsMap.get(id)).filter(Boolean) || [],
      completedTodos: row.report.completedTodoIds?.map(id => todosMap.get(id)).filter(Boolean) || [],
      blockingIssue: row.blockingIssue || undefined
    })) as any;
  }

  async getTeamDailyPulseReports(userId: string): Promise<(DailyPulseReport & { user: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]> {
    // Get all teams the user is a member of
    const userTeams = await db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId));

    const teamIds = userTeams.map(t => t.teamId);
    
    if (teamIds.length === 0) return [];

    // Get all users who share any team with the current user (excluding the current user)
    const sharedTeamMembers = await db
      .select({ memberId: teamMembers.userId })
      .from(teamMembers)
      .where(
        and(
          inArray(teamMembers.teamId, teamIds),
          ne(teamMembers.userId, userId)
        )
      );
    
    // Get unique user IDs
    const sharedUserIds = [...new Set(sharedTeamMembers.map(m => m.memberId))];
    
    if (sharedUserIds.length === 0) return [];

    // Get reports from all users who share a team with the current user (any of their reports)
    const reportsData = await db
      .select({
        report: dailyPulseReports,
        user: users,
        team: teams,
        blockingIssue: issues
      })
      .from(dailyPulseReports)
      .leftJoin(users, eq(dailyPulseReports.userId, users.id))
      .leftJoin(teams, eq(dailyPulseReports.teamId, teams.id))
      .leftJoin(issues, eq(dailyPulseReports.blockingIssueId, issues.id))
      .where(inArray(dailyPulseReports.userId, sharedUserIds))
      .orderBy(desc(dailyPulseReports.reportDate));

    // Collect all unique goal IDs and todo IDs from all reports
    const allGoalIds = new Set<string>();
    const allTodoIds = new Set<string>();
    reportsData.forEach(row => {
      row.report.accomplishmentGoalIds?.forEach(id => allGoalIds.add(id));
      row.report.goalsTodayGoalIds?.forEach(id => allGoalIds.add(id));
      row.report.completedTodoIds?.forEach(id => allTodoIds.add(id));
    });

    // Fetch all goals at once
    const goalsMap = new Map<string, any>();
    if (allGoalIds.size > 0) {
      const goalsData = await db
        .select()
        .from(goals)
        .where(inArray(goals.id, Array.from(allGoalIds)));
      goalsData.forEach(goal => goalsMap.set(goal.id, goal));
    }

    // Fetch all todos with their goal info
    const todosMap = new Map<string, { id: string; title: string; goalId: string | null; goalTitle: string | null }>();
    if (allTodoIds.size > 0) {
      const todosData = await db
        .select({
          todo: { id: todos.id, title: todos.title, goalId: todos.goalId },
          goal: { id: goals.id, title: goals.title }
        })
        .from(todos)
        .leftJoin(goals, eq(todos.goalId, goals.id))
        .where(inArray(todos.id, Array.from(allTodoIds)));
      todosData.forEach(row => {
        todosMap.set(row.todo.id, {
          id: row.todo.id,
          title: row.todo.title,
          goalId: row.goal?.id || null,
          goalTitle: row.goal?.title || null
        });
      });
    }

    return reportsData.map(row => ({
      ...row.report,
      user: {
        id: row.user!.id,
        name: row.user!.name,
        profilePhotoPath: row.user!.profilePhotoPath
      },
      team: row.team || undefined,
      accomplishmentGoals: row.report.accomplishmentGoalIds?.map(id => goalsMap.get(id)).filter(Boolean) || [],
      goalsTodayGoals: row.report.goalsTodayGoalIds?.map(id => goalsMap.get(id)).filter(Boolean) || [],
      completedTodos: row.report.completedTodoIds?.map(id => todosMap.get(id)).filter(Boolean) || [],
      blockingIssue: row.blockingIssue || undefined
    })) as any;
  }

  async getUserYesterdayTimeLogged(userId: string): Promise<number> {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const startOfYesterday = startOfDay(yesterday);
    const endOfYesterday = endOfDay(yesterday);

    const result = await db
      .select({ 
        totalDuration: sql<number>`COALESCE(SUM(${timeEntries.duration}), 0)` 
      })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.userId, userId),
          gte(timeEntries.startTime, startOfYesterday),
          lte(timeEntries.startTime, endOfYesterday)
        )
      );

    return result[0]?.totalDuration || 0;
  }

  async getTodo(id: string): Promise<Todo | undefined> {
    const [todo] = await db
      .select()
      .from(todos)
      .where(eq(todos.id, id));
    return todo;
  }

  async getTodosByTeam(teamId: string): Promise<Todo[]> {
    return await db
      .select()
      .from(todos)
      .where(eq(todos.teamId, teamId))
      .orderBy(desc(todos.createdAt));
  }

  async getTodosByIssue(issueId: string): Promise<(Todo & { assignee?: User })[]> {
    // 1. Get todos directly linked to the issue
    const directTodosData = await db
      .select({
        todo: todos,
        assignee: users
      })
      .from(todos)
      .leftJoin(users, eq(todos.assigneeId, users.id))
      .where(eq(todos.issueId, issueId))
      .orderBy(desc(todos.createdAt));

    // 2. Get todos linked to goals that are linked to this issue
    // BUT only if they don't have a different issueId set (avoid showing todos from other issues that share a goal)
    const goalLinkedTodosData = await db
      .select({
        todo: todos,
        assignee: users
      })
      .from(todos)
      .leftJoin(users, eq(todos.assigneeId, users.id))
      .innerJoin(goalTodos, eq(todos.id, goalTodos.todoId))
      .innerJoin(goalIssues, eq(goalTodos.goalId, goalIssues.goalId))
      .where(
        and(
          eq(goalIssues.issueId, issueId),
          or(
            isNull(todos.issueId), // Todo has no direct issue link - OK to show via goal
            eq(todos.issueId, issueId) // Todo is directly linked to THIS issue - include it
          )
        )
      )
      .orderBy(desc(todos.createdAt));

    // 3. Combine and de-duplicate results by todo.id
    const combinedTodosMap = new Map<string, Todo & { assignee?: User }>();
    
    // Add direct todos
    directTodosData.forEach(row => {
      combinedTodosMap.set(row.todo.id, {
        ...row.todo,
        assignee: row.assignee || undefined
      });
    });
    
    // Add goal-linked todos (will not overwrite duplicates due to Map)
    goalLinkedTodosData.forEach(row => {
      if (!combinedTodosMap.has(row.todo.id)) {
        combinedTodosMap.set(row.todo.id, {
          ...row.todo,
          assignee: row.assignee || undefined
        });
      }
    });

    // 4. Convert to array and sort by createdAt (newest first)
    const combinedTodos = Array.from(combinedTodosMap.values());
    combinedTodos.sort((a, b) => {
      const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bDate - aDate;
    });
    
    return combinedTodos;
  }

  async generateRecurringTodos(parentTodoId: string): Promise<Todo[]> {
    // Get the parent todo
    const [parentTodo] = await db
      .select()
      .from(todos)
      .where(eq(todos.id, parentTodoId));

    if (!parentTodo || parentTodo.recurrenceType === 'none' || !parentTodo.recurrenceType) {
      return [];
    }

    const generatedTodos: Todo[] = [];
    const startDate = parentTodo.recurrenceStartDate || parentTodo.dueDate || new Date();
    const endDate = parentTodo.recurrenceEndDate || new Date(Date.now() + 90 * 24 * 60 * 60 * 1000); // Default to 90 days
    const interval = parentTodo.recurrenceInterval || 1;

    let currentDate = new Date(startDate);
    let count = 0;
    const maxInstances = 100; // Increased limit for minute/hourly recurrence

    while (currentDate <= endDate && count < maxInstances) {
      // Calculate next date based on recurrence type
      if (parentTodo.recurrenceType === 'minute') {
        currentDate.setMinutes(currentDate.getMinutes() + interval);
      } else if (parentTodo.recurrenceType === 'hourly') {
        currentDate.setHours(currentDate.getHours() + interval);
      } else if (parentTodo.recurrenceType === 'daily') {
        currentDate.setDate(currentDate.getDate() + interval);
        // Skip weekends if weekdaysOnly is true
        if (parentTodo.recurrenceWeekdaysOnly) {
          while (currentDate.getDay() === 0 || currentDate.getDay() === 6) {
            currentDate.setDate(currentDate.getDate() + 1);
          }
        }
      } else if (parentTodo.recurrenceType === 'weekly') {
        currentDate.setDate(currentDate.getDate() + (7 * interval));
      } else if (parentTodo.recurrenceType === 'monthly') {
        currentDate.setMonth(currentDate.getMonth() + interval);
      } else if (parentTodo.recurrenceType === 'quarterly') {
        currentDate.setMonth(currentDate.getMonth() + (3 * interval));
      } else if (parentTodo.recurrenceType === 'yearly') {
        currentDate.setFullYear(currentDate.getFullYear() + interval);
      }

      if (currentDate > endDate) break;

      // Create recurring instance
      const [newTodo] = await db
        .insert(todos)
        .values({
          title: parentTodo.title,
          description: parentTodo.description,
          teamId: parentTodo.teamId,
          assigneeId: parentTodo.assigneeId,
          createdBy: parentTodo.createdBy,
          goalId: parentTodo.goalId,
          priority: parentTodo.priority,
          dueDate: new Date(currentDate),
          parentTodoId: parentTodoId,
          isRecurringInstance: true,
          recurrenceType: 'none', // Instances don't recur themselves
          status: "not_started",
          archived: false
        })
        .returning();

      // If the todo is associated with a goal, create the relationship entry
      if (newTodo.goalId) {
        await db
          .insert(goalTodos)
          .values({
            goalId: newTodo.goalId,
            todoId: newTodo.id,
          });
      }

      generatedTodos.push(newTodo);
      count++;
    }

    return generatedTodos;
  }

  async makeRecurringTodo(
    todoId: string,
    recurrenceConfig: {
      creationStrategy: 'all_at_once' | 'spawn_at_due_date';
      recurrenceType: string;
      interval: number;
      endDate?: Date;
      weekdaysOnly?: boolean;
      daysOfWeek?: string[];
    }
  ): Promise<{ todo: Todo; instances?: Todo[] }> {
    // Update the todo with recurrence settings
    const updatedTodo = await this.updateTodo(todoId, {
      recurrenceType: recurrenceConfig.recurrenceType as any,
      recurrenceInterval: recurrenceConfig.interval,
      recurrenceEndDate: recurrenceConfig.endDate || null,
      recurrenceWeekdaysOnly: recurrenceConfig.weekdaysOnly || false,
      recurrenceDaysOfWeek: recurrenceConfig.daysOfWeek || null,
      recurrenceCreationStrategy: recurrenceConfig.creationStrategy as any,
      recurrenceStartDate: new Date(),
    });

    // If creation strategy is all_at_once, generate all instances now
    if (recurrenceConfig.creationStrategy === 'all_at_once') {
      const instances = await this.generateRecurringTodos(todoId);
      return { todo: updatedTodo, instances };
    }

    // For spawn_at_due_date, just update the todo and return
    return { todo: updatedTodo };
  }

  async getRecurringTodoInstances(parentTodoId: string): Promise<Todo[]> {
    return await db
      .select()
      .from(todos)
      .where(eq(todos.parentTodoId, parentTodoId))
      .orderBy(todos.dueDate);
  }

  async getRecurringTodos(userId: string): Promise<Todo[]> {
    // Get all teams the user is a member of
    const userTeamsResult = await db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId));
    
    const teamIds = userTeamsResult.map(t => t.teamId);
    
    if (teamIds.length === 0) {
      return [];
    }

    // Get all recurring parent todos from user's teams
    return await db
      .select()
      .from(todos)
      .where(and(
        inArray(todos.teamId, teamIds),
        ne(todos.recurrenceType, "none"),
        eq(todos.isRecurringInstance, false)
      ))
      .orderBy(desc(todos.createdAt));
  }

  async cancelRecurringTodo(todoId: string): Promise<Todo> {
    // First check if todo exists
    const existingTodo = await this.getTodo(todoId);
    if (!existingTodo) {
      throw new Error("Todo not found");
    }
    
    // Check if todo is actually recurring
    if (!existingTodo.recurrenceType || existingTodo.recurrenceType === "none") {
      throw new Error("Todo is not recurring");
    }
    
    const [todo] = await db
      .update(todos)
      .set({
        recurrenceType: "none",
        recurrenceInterval: null,
        recurrenceEndDate: null,
        recurrenceDaysOfWeek: null,
        recurrenceWeekdaysOnly: false,
        recurrenceCreationStrategy: null,
        recurrenceStartDate: null,
        nextRecurrenceDate: null
      })
      .where(eq(todos.id, todoId))
      .returning();
      
    // Ensure we got a result back
    if (!todo) {
      throw new Error("Failed to cancel recurring todo");
    }
    
    return todo;
  }

  async createTodo(insertTodo: InsertTodo): Promise<Todo> {
    const [todo] = await db
      .insert(todos)
      .values(insertTodo)
      .returning();
    
    // If the todo is associated with a goal, create the relationship entry
    if (todo.goalId) {
      await db
        .insert(goalTodos)
        .values({
          goalId: todo.goalId,
          todoId: todo.id,
        });
    }
    
    // If this is a recurring todo, generate initial instances
    if (todo.recurrenceType && todo.recurrenceType !== 'none') {
      await this.generateRecurringTodos(todo.id);
    }
    
    return todo;
  }

  async updateTodo(id: string, updates: Partial<Todo>): Promise<Todo> {
    // If goalId is being updated, we need to manage the goalTodos join table
    if ('goalId' in updates) {
      // Get the current todo to check if it has an existing goal relationship
      const [currentTodo] = await db
        .select({ goalId: todos.goalId })
        .from(todos)
        .where(eq(todos.id, id));
      
      const oldGoalId = currentTodo?.goalId;
      const newGoalId = updates.goalId;
      
      // Only update goalTodos if the goalId is actually changing
      if (oldGoalId !== newGoalId) {
        // Remove old goalTodos entry if there was one
        if (oldGoalId) {
          await db.delete(goalTodos).where(
            and(
              eq(goalTodos.todoId, id),
              eq(goalTodos.goalId, oldGoalId)
            )
          );
        }
        
        // Add new goalTodos entry if setting a new goal
        if (newGoalId) {
          await db
            .insert(goalTodos)
            .values({
              goalId: newGoalId,
              todoId: id,
            });
        }
      }
    }
    
    const [todo] = await db
      .update(todos)
      .set(updates)
      .where(eq(todos.id, id))
      .returning();
    return todo;
  }

  async deleteTodo(id: string): Promise<void> {
    // Delete related records first to avoid foreign key constraints
    
    // Delete todo activities
    await db.delete(todoActivities).where(eq(todoActivities.todoId, id));
    
    // Delete todo comments
    await db.delete(todoComments).where(eq(todoComments.todoId, id));
    
    // Delete goal-todo relationships
    await db.delete(goalTodos).where(eq(goalTodos.todoId, id));
    
    // Delete time entries
    await db.delete(timeEntries).where(eq(timeEntries.todoId, id));
    
    // Finally delete the todo itself
    await db.delete(todos).where(eq(todos.id, id));
  }

  async archiveCompletedTodos(teamId: string): Promise<{ count: number }> {
    const result = await db
      .update(todos)
      .set({ archived: true })
      .where(and(
        eq(todos.teamId, teamId),
        eq(todos.status, "completed"),
        eq(todos.archived, false),
        or(
          eq(todos.isRecurringInstance, true),
          eq(todos.recurrenceType, 'none')
        )
      ))
      .returning({ id: todos.id });
    
    return { count: result.length };
  }

  async createTodoActivity(activity: InsertTodoActivity): Promise<TodoActivity> {
    const [todoActivity] = await db
      .insert(todoActivities)
      .values(activity)
      .returning();
    return todoActivity;
  }

  async getTodoActivities(todoId: string): Promise<(TodoActivity & { user: User })[]> {
    const results = await db
      .select({
        activity: todoActivities,
        user: users
      })
      .from(todoActivities)
      .innerJoin(users, eq(todoActivities.userId, users.id))
      .where(eq(todoActivities.todoId, todoId))
      .orderBy(desc(todoActivities.createdAt));
    
    return results.map(r => ({
      ...r.activity,
      user: r.user
    }));
  }

  async createTodoComment(comment: InsertTodoComment): Promise<TodoComment> {
    const [todoComment] = await db
      .insert(todoComments)
      .values(comment)
      .returning();
    return todoComment;
  }

  async getTodoComments(todoId: string): Promise<(TodoComment & { user: User })[]> {
    const results = await db
      .select({
        comment: todoComments,
        user: users
      })
      .from(todoComments)
      .innerJoin(users, eq(todoComments.userId, users.id))
      .where(eq(todoComments.todoId, todoId))
      .orderBy(desc(todoComments.createdAt));
    
    return results.map(r => ({
      ...r.comment,
      user: r.user
    }));
  }

  async getIssuesByTeam(teamId: string): Promise<Issue[]> {
    return await db
      .select()
      .from(issues)
      .where(eq(issues.teamId, teamId))
      .orderBy(desc(issues.createdAt));
  }

  async getUserAssignedIssues(userId: string, companyId: string): Promise<Issue[]> {
    try {
      // Get user's teams to ensure we only fetch from teams they're part of
      const userTeams = await this.getUserTeams(userId);
      const userTeamIds = userTeams.map(team => team.id);

      if (userTeamIds.length === 0) {
        return [];
      }

      // Get all issues assigned to this user from teams they're part of
      const result = await db
        .select({
          issue: issues,
          team: teams
        })
        .from(issues)
        .innerJoin(teams, eq(issues.teamId, teams.id))
        .where(
          and(
            eq(issues.assigneeId, userId),
            eq(teams.companyId, companyId),
            inArray(teams.id, userTeamIds),
            ne(issues.status, 'cancelled') // Exclude cancelled issues
          )
        )
        .orderBy(desc(issues.createdAt));

      return result.map(r => ({
        ...r.issue,
        teamName: r.team.name
      }));
    } catch (error) {
      console.error('Error in getUserAssignedIssues:', error);
      throw error;
    }
  }

  async getCompanyLevel5Issues(userId: string, companyId: string): Promise<Issue[]> {
    // Get user's teams to check membership in private teams
    const userTeams = await this.getUserTeams(userId);
    const userTeamIds = userTeams.map(team => team.id);

    // Get all issues with priority "5" from the user's company
    // Include issues from public teams or private teams where user is a member
    const result = await db
      .select({
        issue: issues,
        team: teams
      })
      .from(issues)
      .innerJoin(teams, eq(issues.teamId, teams.id))
      .where(
        and(
          eq(issues.priority, "5"),
          eq(issues.status, "open"),
          eq(teams.companyId, companyId),
          or(
            eq(teams.isPrivate, false), // Public teams
            inArray(teams.id, userTeamIds) // Private teams where user is member
          )
        )
      )
      .orderBy(desc(issues.createdAt));

    return result.map(r => r.issue);
  }

  async getIssue(id: string): Promise<(Issue & { reporter?: User; assignee?: User }) | undefined> {
    // First get the basic issue data
    const issueResult = await db
      .select()
      .from(issues)
      .where(eq(issues.id, id))
      .limit(1);
    
    const issue = issueResult[0];
    if (!issue) return undefined;
    
    // Get reporter information if reporterId exists
    let reporter: User | undefined;
    if (issue.reporterId) {
      const reporterResult = await db
        .select()
        .from(users)
        .where(eq(users.id, issue.reporterId))
        .limit(1);
      reporter = reporterResult[0];
    }
    
    // Get assignee information if assigneeId exists  
    let assignee: User | undefined;
    if (issue.assigneeId) {
      const assigneeResult = await db
        .select()
        .from(users)
        .where(eq(users.id, issue.assigneeId))
        .limit(1);
      assignee = assigneeResult[0];
    }
    
    return {
      ...issue,
      reporter,
      assignee
    };
  }

  async createIssue(insertIssue: InsertIssue): Promise<Issue> {
    const [issue] = await db
      .insert(issues)
      .values(insertIssue)
      .returning();
    
    // If the issue is associated with a goal, create the relationship entry
    if (issue.goalId) {
      await db
        .insert(goalIssues)
        .values({
          goalId: issue.goalId,
          issueId: issue.id,
        });
    }

    // Auto-add the creator (reporter) to the Informed RACI list.
    // Skipped automatically for anonymous visitor-created issues (no reporterId).
    if (issue.reporterId) {
      try {
        await this.addIssueRaciAssignment(issue.id, issue.reporterId, "informed");
      } catch (err) {
        console.error("Failed to auto-add creator to issue RACI (informed):", err);
      }
    }
    
    return issue;
  }

  async updateIssue(id: string, updates: Partial<Issue>): Promise<Issue> {
    const [issue] = await db
      .update(issues)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(issues.id, id))
      .returning();
    return issue;
  }

  async deleteIssue(id: string): Promise<void> {
    // Delete related records first (activities, comments, files, recordings, updates, goal links)
    await db.delete(issueActivities).where(eq(issueActivities.issueId, id));
    await db.delete(issueComments).where(eq(issueComments.issueId, id));
    await db.delete(issueFiles).where(eq(issueFiles.issueId, id));
    await db.delete(issueRecordings).where(eq(issueRecordings.issueId, id));
    await db.delete(issueUpdates).where(eq(issueUpdates.issueId, id));
    await db.delete(goalIssues).where(eq(goalIssues.issueId, id));
    // Set issueId to null for any linked todos (don't delete them)
    await db.update(todos).set({ issueId: null }).where(eq(todos.issueId, id));
    // Delete the issue itself
    await db.delete(issues).where(eq(issues.id, id));
  }

  async delegateIssue(issueId: string, toTeamId: string, fromTeamId: string): Promise<Issue> {
    const [issue] = await db
      .update(issues)
      .set({
        delegatedToTeamId: toTeamId,
        delegatedFromTeamId: fromTeamId,
        delegatedAt: new Date(),
        isDelegated: true,
        teamId: toTeamId, // Change ownership to the receiving team
      })
      .where(eq(issues.id, issueId))
      .returning();
    return issue;
  }

  async sendBackIssue(issueId: string): Promise<Issue> {
    // Get the issue to find the original team
    const issue = await this.getIssue(issueId);
    if (!issue || !issue.delegatedFromTeamId) {
      throw new Error("Issue is not delegated or original team not found");
    }

    // Send back to the original team
    const [updatedIssue] = await db
      .update(issues)
      .set({
        teamId: issue.delegatedFromTeamId, // Return to original team
        delegatedToTeamId: null,
        delegatedFromTeamId: null,
        delegatedAt: null,
        isDelegated: false,
      })
      .where(eq(issues.id, issueId))
      .returning();
    return updatedIssue;
  }

  async getDelegatedIssues(teamId: string): Promise<Issue[]> {
    // Issues that this team has sent to other teams
    return await db
      .select()
      .from(issues)
      .where(
        and(
          eq(issues.delegatedFromTeamId, teamId),
          eq(issues.isDelegated, true)
        )
      )
      .orderBy(desc(issues.delegatedAt));
  }

  async getReceivedIssues(teamId: string): Promise<Issue[]> {
    // Issues that this team has received from other teams
    return await db
      .select()
      .from(issues)
      .where(
        and(
          eq(issues.delegatedToTeamId, teamId),
          eq(issues.isDelegated, true)
        )
      )
      .orderBy(desc(issues.delegatedAt));
  }

  async mergeIssues(targetIssueId: string, sourceIssueId: string, userId: string): Promise<Issue> {
    // Get both issues
    const targetIssue = await this.getIssue(targetIssueId);
    const sourceIssue = await this.getIssue(sourceIssueId);
    
    if (!targetIssue) {
      throw new Error("Target issue not found");
    }
    if (!sourceIssue) {
      throw new Error("Source issue not found");
    }
    
    // Move todos from source to target issue
    await db
      .update(todos)
      .set({ issueId: targetIssueId })
      .where(eq(todos.issueId, sourceIssueId));
    
    // Move comments from source to target issue
    await db
      .update(issueComments)
      .set({ issueId: targetIssueId })
      .where(eq(issueComments.issueId, sourceIssueId));
    
    // Move activities from source to target issue
    await db
      .update(issueActivities)
      .set({ issueId: targetIssueId })
      .where(eq(issueActivities.issueId, sourceIssueId));
    
    // Move files from source to target issue
    await db
      .update(issueFiles)
      .set({ issueId: targetIssueId })
      .where(eq(issueFiles.issueId, sourceIssueId));
    
    // Handle goal associations - move source's goal links to target if not duplicates
    if (sourceIssue.goalId) {
      // Check if target already has a link to this goal
      const existingLink = await db
        .select()
        .from(goalIssues)
        .where(
          and(
            eq(goalIssues.goalId, sourceIssue.goalId),
            eq(goalIssues.issueId, targetIssueId)
          )
        )
        .limit(1);
      
      if (existingLink.length === 0) {
        // Create a new link for the target issue
        await db
          .insert(goalIssues)
          .values({
            goalId: sourceIssue.goalId,
            issueId: targetIssueId,
          });
      }
    }
    
    // Delete goal associations for the source issue
    await db
      .delete(goalIssues)
      .where(eq(goalIssues.issueId, sourceIssueId));
    
    // Combine titles with " / " separator
    const combinedTitle = targetIssue.title + " / " + sourceIssue.title;
    
    // Combine descriptions - target description above, source description below
    let combinedDescription = "";
    if (targetIssue.description && sourceIssue.description) {
      // Both have descriptions - combine with separator
      combinedDescription = targetIssue.description + "\n\n---\n\n" + sourceIssue.description;
    } else if (targetIssue.description) {
      // Only target has description
      combinedDescription = targetIssue.description;
    } else if (sourceIssue.description) {
      // Only source has description
      combinedDescription = sourceIssue.description;
    }
    
    // Update target issue with combined title and description
    const [updatedIssue] = await db
      .update(issues)
      .set({ 
        title: combinedTitle,
        description: combinedDescription 
      })
      .where(eq(issues.id, targetIssueId))
      .returning();
    
    // Create activity log for the merge
    await this.createIssueActivity({
      issueId: targetIssueId,
      userId: userId,
      action: 'merged',
      changes: JSON.stringify({
        mergedFrom: {
          id: sourceIssueId,
          title: sourceIssue.title
        }
      })
    });
    
    // Delete the source issue
    await db
      .delete(issues)
      .where(eq(issues.id, sourceIssueId));
    
    return updatedIssue;
  }

  async createIssueActivity(activity: InsertIssueActivity): Promise<IssueActivity> {
    const [issueActivity] = await db
      .insert(issueActivities)
      .values(activity)
      .returning();
    return issueActivity;
  }

  async getIssueActivities(issueId: string): Promise<(IssueActivity & { user: User })[]> {
    const results = await db
      .select({
        activity: issueActivities,
        user: users
      })
      .from(issueActivities)
      .innerJoin(users, eq(issueActivities.userId, users.id))
      .where(eq(issueActivities.issueId, issueId))
      .orderBy(desc(issueActivities.createdAt));
    
    return results.map(r => ({
      ...r.activity,
      user: r.user
    }));
  }

  async createGoalActivity(activity: InsertGoalActivity): Promise<GoalActivity> {
    const [goalActivity] = await db
      .insert(goalActivities)
      .values(activity)
      .returning();
    return goalActivity;
  }

  async getGoalActivities(goalId: string): Promise<(GoalActivity & { user: User })[]> {
    const results = await db
      .select({
        activity: goalActivities,
        user: users
      })
      .from(goalActivities)
      .innerJoin(users, eq(goalActivities.userId, users.id))
      .where(eq(goalActivities.goalId, goalId))
      .orderBy(desc(goalActivities.createdAt));
    
    return results.map(r => ({
      ...r.activity,
      user: r.user
    }));
  }

  async createIssueComment(comment: InsertIssueComment): Promise<IssueComment> {
    const [issueComment] = await db
      .insert(issueComments)
      .values(comment)
      .returning();
    return issueComment;
  }

  async getIssueComments(issueId: string): Promise<(IssueComment & { user: User })[]> {
    const results = await db
      .select({
        comment: issueComments,
        user: users
      })
      .from(issueComments)
      .innerJoin(users, eq(issueComments.userId, users.id))
      .where(eq(issueComments.issueId, issueId))
      .orderBy(desc(issueComments.createdAt));
    
    return results.map(r => ({
      ...r.comment,
      user: r.user
    }));
  }

  async getDashboardStats(teamId: string) {
    const [activeGoalsResult] = await db
      .select({ count: count() })
      .from(goals)
      .innerJoin(goalTeams, eq(goals.id, goalTeams.goalId))
      .where(and(eq(goalTeams.teamId, teamId), eq(goals.status, "on_track")));

    const [openTodosResult] = await db
      .select({ count: count() })
      .from(todos)
      .where(and(eq(todos.teamId, teamId), ne(todos.status, "completed")));

    const [overdueTodosResult] = await db
      .select({ count: count() })
      .from(todos)
      .where(and(
        eq(todos.teamId, teamId), 
        ne(todos.status, "completed"),
        lt(todos.dueDate, new Date())
      ));

    const [openIssuesResult] = await db
      .select({ count: count() })
      .from(issues)
      .where(and(eq(issues.teamId, teamId), eq(issues.status, "open")));

    const [criticalIssuesResult] = await db
      .select({ count: count() })
      .from(issues)
      .where(and(
        eq(issues.teamId, teamId), 
        eq(issues.priority, "5"),
        eq(issues.status, "open")
      ));

    return {
      activeGoals: activeGoalsResult.count,
      openTodos: openTodosResult.count,
      overdueTodos: overdueTodosResult.count,
      openIssues: openIssuesResult.count,
      criticalIssues: criticalIssuesResult.count,
    };
  }

  async getDashboardStatsForAllTeams(userId: string) {
    // Get all teams in the user's company
    const userCompanyTeams = await db
      .select({ teamId: teams.id })
      .from(teams)
      .innerJoin(users, eq(users.companyId, teams.companyId))
      .where(eq(users.id, userId));

    const teamIds = userCompanyTeams.map(t => t.teamId);

    if (teamIds.length === 0) {
      return {
        activeGoals: 0,
        openTodos: 0,
        overdueTodos: 0,
        openIssues: 0,
        criticalIssues: 0,
      };
    }

    const [activeGoalsResult] = await db
      .select({ count: count() })
      .from(goals)
      .where(and(inArray(goals.teamId, teamIds), eq(goals.status, "on_track")));

    const [openTodosResult] = await db
      .select({ count: count() })
      .from(todos)
      .where(and(inArray(todos.teamId, teamIds), ne(todos.status, "completed")));

    const [overdueTodosResult] = await db
      .select({ count: count() })
      .from(todos)
      .where(and(
        inArray(todos.teamId, teamIds), 
        ne(todos.status, "completed"),
        lt(todos.dueDate, new Date())
      ));

    const [openIssuesResult] = await db
      .select({ count: count() })
      .from(issues)
      .where(and(inArray(issues.teamId, teamIds), eq(issues.status, "open")));

    const [criticalIssuesResult] = await db
      .select({ count: count() })
      .from(issues)
      .where(and(
        inArray(issues.teamId, teamIds), 
        eq(issues.priority, "5"),
        eq(issues.status, "open")
      ));

    return {
      activeGoals: activeGoalsResult.count,
      openTodos: openTodosResult.count,
      overdueTodos: overdueTodosResult.count,
      openIssues: openIssuesResult.count,
      criticalIssues: criticalIssuesResult.count,
    };
  }

  async getDashboardPreferences(userId: string): Promise<DashboardPreferences | undefined> {
    const [preferences] = await db.select().from(dashboardPreferences).where(eq(dashboardPreferences.userId, userId));
    return preferences || undefined;
  }

  async updateDashboardPreferences(userId: string, preferences: InsertDashboardPreferences): Promise<DashboardPreferences> {
    const existingPreferences = await this.getDashboardPreferences(userId);
    
    if (existingPreferences) {
      const [updated] = await db
        .update(dashboardPreferences)
        .set({ 
          ...preferences, 
          updatedAt: new Date() 
        })
        .where(eq(dashboardPreferences.userId, userId))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(dashboardPreferences)
        .values({ 
          ...preferences, 
          userId 
        })
        .returning();
      return created;
    }
  }

  async getTodosByUsers(userIds: string[]): Promise<Todo[]> {
    if (userIds.length === 0) return [];
    
    return await db
      .select()
      .from(todos)
      .where(and(
        inArray(todos.assigneeId, userIds),
        ne(todos.status, "completed")
      ))
      .orderBy(desc(todos.dueDate));
  }

  async getTeammatesForUser(userId: string, companyId?: string): Promise<User[]> {
    // Find all teams that this user belongs to, optionally filtered by company
    let userTeamsQuery = db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(eq(teamMembers.userId, userId));

    // If companyId is provided, filter teams by company for proper multi-org isolation
    if (companyId) {
      userTeamsQuery = db
        .select({ teamId: teamMembers.teamId })
        .from(teamMembers)
        .innerJoin(teams, eq(teamMembers.teamId, teams.id))
        .where(and(
          eq(teamMembers.userId, userId),
          eq(teams.companyId, companyId)
        ));
    }

    const userTeams = await userTeamsQuery;
    if (userTeams.length === 0) return [];

    const teamIds = userTeams.map(t => t.teamId);

    // Find all users who belong to any of these teams, excluding the current user
    const teammates = await db
      .select({ user: users })
      .from(teamMembers)
      .innerJoin(users, eq(teamMembers.userId, users.id))
      .where(and(
        inArray(teamMembers.teamId, teamIds),
        ne(users.id, userId) // Exclude current user
      ));

    // Remove duplicates by user ID
    const uniqueTeammates = teammates.reduce((acc, { user }) => {
      if (!acc.find(u => u.id === user.id)) {
        acc.push(user);
      }
      return acc;
    }, [] as User[]);

    return uniqueTeammates;
  }

  async getUserStatsForDashboard(userId: string): Promise<{
    pendingTodos: number;
    openIssues: number;
    completedTodos: number;
  }> {
    // Get pending todos count
    const [pendingTodosResult] = await db
      .select({ count: count() })
      .from(todos)
      .where(and(
        eq(todos.assigneeId, userId),
        ne(todos.status, 'completed')
      ));
    
    // Get completed todos count
    const [completedTodosResult] = await db
      .select({ count: count() })
      .from(todos)
      .where(and(eq(todos.assigneeId, userId), eq(todos.status, 'completed')));
    
    // Get open issues count
    const [openIssuesResult] = await db
      .select({ count: count() })
      .from(issues)
      .where(and(
        eq(issues.assigneeId, userId),
        ne(issues.status, 'resolved')
      ));
    
    return {
      pendingTodos: pendingTodosResult?.count || 0,
      completedTodos: completedTodosResult?.count || 0,
      openIssues: openIssuesResult?.count || 0
    };
  }


  // Notification methods
  async getUserNotifications(
    userId: string,
    includeArchived: boolean = false,
    options: { limit?: number; offset?: number } = {},
  ): Promise<Notification[]> {
    const where = includeArchived
      ? eq(notifications.userId, userId)
      : and(
          eq(notifications.userId, userId),
          eq(notifications.archived, false),
        );

    let q = db
      .select()
      .from(notifications)
      .where(where)
      .orderBy(desc(notifications.createdAt)) as any;

    if (typeof options.limit === "number" && options.limit > 0) {
      q = q.limit(options.limit);
    }
    if (typeof options.offset === "number" && options.offset > 0) {
      q = q.offset(options.offset);
    }
    return await q;
  }

  async resolveEntityCompany(entityType: string, entityId: string): Promise<{ companyId: string; companyName: string } | null> {
    if (!entityType || !entityId) return null;

    const fetchCompany = async (companyId: string | null | undefined) => {
      if (!companyId) return null;
      const [c] = await db.select().from(companies).where(eq(companies.id, companyId));
      return c ? { companyId: c.id, companyName: c.name } : null;
    };

    try {
      switch (entityType) {
        case "todo": {
          const [r] = await db
            .select({ companyId: teams.companyId })
            .from(todos)
            .innerJoin(teams, eq(todos.teamId, teams.id))
            .where(eq(todos.id, entityId));
          return fetchCompany(r?.companyId);
        }
        case "issue": {
          const [r] = await db
            .select({ companyId: teams.companyId })
            .from(issues)
            .innerJoin(teams, eq(issues.teamId, teams.id))
            .where(eq(issues.id, entityId));
          return fetchCompany(r?.companyId);
        }
        case "goal": {
          const [r] = await db
            .select({ companyId: teams.companyId })
            .from(goals)
            .innerJoin(teams, eq(goals.teamId, teams.id))
            .where(eq(goals.id, entityId));
          if (r?.companyId) return fetchCompany(r.companyId);
          const [m] = await db
            .select({ companyId: teams.companyId })
            .from(goalTeams)
            .innerJoin(teams, eq(goalTeams.teamId, teams.id))
            .where(eq(goalTeams.goalId, entityId));
          return fetchCompany(m?.companyId);
        }
        case "milestone":
        case "goal_milestone": {
          const [r] = await db
            .select({ companyId: teams.companyId })
            .from(goalMilestones)
            .innerJoin(goals, eq(goalMilestones.goalId, goals.id))
            .innerJoin(teams, eq(goals.teamId, teams.id))
            .where(eq(goalMilestones.id, entityId));
          return fetchCompany(r?.companyId);
        }
        case "headline": {
          const [h] = await db.select().from(headlines).where(eq(headlines.id, entityId));
          const firstTeamId = h?.teamIds?.[0];
          if (!firstTeamId) return null;
          const [t] = await db.select({ companyId: teams.companyId }).from(teams).where(eq(teams.id, firstTeamId));
          return fetchCompany(t?.companyId);
        }
        case "scorecard": {
          const [r] = await db
            .select({ companyId: teams.companyId })
            .from(scorecards)
            .innerJoin(teams, eq(scorecards.teamId, teams.id))
            .where(eq(scorecards.id, entityId));
          return fetchCompany(r?.companyId);
        }
        case "scorecard_line_item":
        case "metric": {
          const [r] = await db
            .select({ companyId: teams.companyId })
            .from(scorecardLineItems)
            .innerJoin(teams, eq(scorecardLineItems.teamId, teams.id))
            .where(eq(scorecardLineItems.id, entityId));
          return fetchCompany(r?.companyId);
        }
        case "recording": {
          const [r] = await db
            .select({ companyId: teams.companyId })
            .from(recordings)
            .innerJoin(rooms, eq(recordings.roomId, rooms.id))
            .innerJoin(teams, eq(rooms.teamId, teams.id))
            .where(eq(recordings.id, entityId));
          return fetchCompany(r?.companyId);
        }
        case "team_talk_recording": {
          const [r] = await db
            .select({ companyId: teamTalkRecordings.companyId })
            .from(teamTalkRecordings)
            .where(eq(teamTalkRecordings.id, entityId));
          return fetchCompany(r?.companyId);
        }
        case "knowledge":
        case "ai_knowledge_item": {
          const [r] = await db
            .select({ companyId: aiKnowledgeItems.companyId })
            .from(aiKnowledgeItems)
            .where(eq(aiKnowledgeItems.id, entityId));
          return fetchCompany(r?.companyId);
        }
        case "badge":
        case "user_badge": {
          const [r] = await db
            .select({ companyId: users.companyId })
            .from(users)
            .where(eq(users.id, entityId));
          return fetchCompany(r?.companyId);
        }
        default:
          return null;
      }
    } catch (err) {
      console.error(`resolveEntityCompany(${entityType}, ${entityId}) failed:`, err);
      return null;
    }
  }

  async resolveEntityCompaniesBatch(
    entities: { entityType: string; entityId: string }[],
  ): Promise<Map<string, { companyId: string; companyName: string } | null>> {
    const result = new Map<string, { companyId: string; companyName: string } | null>();
    if (!entities || entities.length === 0) return result;

    // Group unique entity ids by type so we can run one query per type.
    const idsByType = new Map<string, Set<string>>();
    for (const { entityType, entityId } of entities) {
      if (!entityType || !entityId) continue;
      const key = `${entityType}:${entityId}`;
      if (!result.has(key)) result.set(key, null);
      let set = idsByType.get(entityType);
      if (!set) {
        set = new Set<string>();
        idsByType.set(entityType, set);
      }
      set.add(entityId);
    }

    // entityCompanyId maps `${entityType}:${entityId}` -> companyId (before company lookup).
    const entityCompanyId = new Map<string, string>();
    const setEntityCompany = (entityType: string, entityId: string, companyId: string | null | undefined) => {
      if (companyId) entityCompanyId.set(`${entityType}:${entityId}`, companyId);
    };

    try {
      for (const [entityType, idSet] of Array.from(idsByType.entries())) {
        const ids = Array.from(idSet);
        if (ids.length === 0) continue;

        switch (entityType) {
          case "todo": {
            const rows = await db
              .select({ id: todos.id, companyId: teams.companyId })
              .from(todos)
              .innerJoin(teams, eq(todos.teamId, teams.id))
              .where(inArray(todos.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          case "issue": {
            const rows = await db
              .select({ id: issues.id, companyId: teams.companyId })
              .from(issues)
              .innerJoin(teams, eq(issues.teamId, teams.id))
              .where(inArray(issues.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          case "goal": {
            const rows = await db
              .select({ id: goals.id, companyId: teams.companyId })
              .from(goals)
              .innerJoin(teams, eq(goals.teamId, teams.id))
              .where(inArray(goals.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            // Fallback to goalTeams for goals without a direct team company.
            const unresolved = ids.filter((id) => !entityCompanyId.has(`${entityType}:${id}`));
            if (unresolved.length > 0) {
              const mrows = await db
                .select({ id: goalTeams.goalId, companyId: teams.companyId })
                .from(goalTeams)
                .innerJoin(teams, eq(goalTeams.teamId, teams.id))
                .where(inArray(goalTeams.goalId, unresolved));
              for (const r of mrows) setEntityCompany(entityType, r.id, r.companyId);
            }
            break;
          }
          case "milestone":
          case "goal_milestone": {
            const rows = await db
              .select({ id: goalMilestones.id, companyId: teams.companyId })
              .from(goalMilestones)
              .innerJoin(goals, eq(goalMilestones.goalId, goals.id))
              .innerJoin(teams, eq(goals.teamId, teams.id))
              .where(inArray(goalMilestones.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          case "headline": {
            const rows = await db
              .select({ id: headlines.id, teamIds: headlines.teamIds })
              .from(headlines)
              .where(inArray(headlines.id, ids));
            // Collect first team id per headline, then resolve their companies in one query.
            const firstTeamByHeadline = new Map<string, string>();
            const teamIdSet = new Set<string>();
            for (const h of rows) {
              const firstTeamId = h.teamIds?.[0];
              if (firstTeamId) {
                firstTeamByHeadline.set(h.id, firstTeamId);
                teamIdSet.add(firstTeamId);
              }
            }
            if (teamIdSet.size > 0) {
              const trows = await db
                .select({ id: teams.id, companyId: teams.companyId })
                .from(teams)
                .where(inArray(teams.id, Array.from(teamIdSet)));
              const companyByTeam = new Map<string, string>();
              for (const t of trows) companyByTeam.set(t.id, t.companyId);
              for (const [headlineId, teamId] of Array.from(firstTeamByHeadline.entries())) {
                setEntityCompany(entityType, headlineId, companyByTeam.get(teamId));
              }
            }
            break;
          }
          case "scorecard": {
            const rows = await db
              .select({ id: scorecards.id, companyId: teams.companyId })
              .from(scorecards)
              .innerJoin(teams, eq(scorecards.teamId, teams.id))
              .where(inArray(scorecards.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          case "scorecard_line_item":
          case "metric": {
            const rows = await db
              .select({ id: scorecardLineItems.id, companyId: teams.companyId })
              .from(scorecardLineItems)
              .innerJoin(teams, eq(scorecardLineItems.teamId, teams.id))
              .where(inArray(scorecardLineItems.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          case "recording": {
            const rows = await db
              .select({ id: recordings.id, companyId: teams.companyId })
              .from(recordings)
              .innerJoin(rooms, eq(recordings.roomId, rooms.id))
              .innerJoin(teams, eq(rooms.teamId, teams.id))
              .where(inArray(recordings.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          case "team_talk_recording": {
            const rows = await db
              .select({ id: teamTalkRecordings.id, companyId: teamTalkRecordings.companyId })
              .from(teamTalkRecordings)
              .where(inArray(teamTalkRecordings.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          case "knowledge":
          case "ai_knowledge_item": {
            const rows = await db
              .select({ id: aiKnowledgeItems.id, companyId: aiKnowledgeItems.companyId })
              .from(aiKnowledgeItems)
              .where(inArray(aiKnowledgeItems.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          case "badge":
          case "user_badge": {
            const rows = await db
              .select({ id: users.id, companyId: users.companyId })
              .from(users)
              .where(inArray(users.id, ids));
            for (const r of rows) setEntityCompany(entityType, r.id, r.companyId);
            break;
          }
          default:
            break;
        }
      }

      // Resolve all referenced companies in a single query.
      const companyIds = Array.from(new Set(Array.from(entityCompanyId.values())));
      if (companyIds.length > 0) {
        const crows = await db
          .select({ id: companies.id, name: companies.name })
          .from(companies)
          .where(inArray(companies.id, companyIds));
        const companyById = new Map<string, { companyId: string; companyName: string }>();
        for (const c of crows) companyById.set(c.id, { companyId: c.id, companyName: c.name });
        for (const [key, companyId] of Array.from(entityCompanyId.entries())) {
          result.set(key, companyById.get(companyId) ?? null);
        }
      }
    } catch (err) {
      console.error("resolveEntityCompaniesBatch failed:", err);
    }

    return result;
  }

  async createNotification(notification: InsertNotification): Promise<Notification> {
    const [result] = await db
      .insert(notifications)
      .values(notification)
      .returning();
    return result;
  }

  async markNotificationAsRead(notificationId: string): Promise<Notification> {
    const [result] = await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.id, notificationId))
      .returning();
    return result;
  }

  async markNotificationAsUnread(notificationId: string): Promise<Notification> {
    const [result] = await db
      .update(notifications)
      .set({ read: false })
      .where(eq(notifications.id, notificationId))
      .returning();
    return result;
  }

  async markAllNotificationsAsRead(userId: string): Promise<void> {
    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));
  }

  async getUnreadNotificationCount(userId: string): Promise<number> {
    const [result] = await db
      .select({ count: count() })
      .from(notifications)
      .where(and(
        eq(notifications.userId, userId), 
        eq(notifications.read, false),
        eq(notifications.archived, false)
      ));
    return result.count;
  }

  async archiveNotification(notificationId: string, userId: string): Promise<Notification | undefined> {
    const [result] = await db
      .update(notifications)
      .set({ archived: true })
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId)
      ))
      .returning();
    return result;
  }

  async archiveAllReadNotifications(userId: string): Promise<void> {
    await db
      .update(notifications)
      .set({ archived: true })
      .where(and(
        eq(notifications.userId, userId), 
        eq(notifications.read, true),
        eq(notifications.archived, false)
      ));
  }

  async deleteOldNotifications(
    thresholds: { archivedOlderThanDays: number; readOlderThanDays: number },
  ): Promise<{ archivedDeleted: number; readDeleted: number }> {
    const now = Date.now();
    const archivedCutoff = new Date(now - thresholds.archivedOlderThanDays * 24 * 60 * 60 * 1000);
    const readCutoff = new Date(now - thresholds.readOlderThanDays * 24 * 60 * 60 * 1000);

    // Safety invariant: unread notifications are NEVER auto-deleted, even if
    // they've been archived. Both branches below require read = true.
    const archivedRows = await db
      .delete(notifications)
      .where(and(
        eq(notifications.read, true),
        eq(notifications.archived, true),
        lt(notifications.createdAt, archivedCutoff),
      ))
      .returning({ id: notifications.id });

    const readRows = await db
      .delete(notifications)
      .where(and(
        eq(notifications.read, true),
        eq(notifications.archived, false),
        lt(notifications.createdAt, readCutoff),
      ))
      .returning({ id: notifications.id });

    return { archivedDeleted: archivedRows.length, readDeleted: readRows.length };
  }

  // Follower methods
  async followEntity(userId: string, entityType: string, entityId: string): Promise<Follower> {
    const [result] = await db
      .insert(followers)
      .values({ userId, entityType, entityId })
      .onConflictDoNothing()
      .returning();
    
    // If conflict occurred, fetch the existing record
    if (!result) {
      const [existing] = await db
        .select()
        .from(followers)
        .where(and(
          eq(followers.userId, userId),
          eq(followers.entityType, entityType),
          eq(followers.entityId, entityId)
        ));
      return existing;
    }
    return result;
  }

  async unfollowEntity(userId: string, entityType: string, entityId: string): Promise<void> {
    await db
      .delete(followers)
      .where(and(
        eq(followers.userId, userId),
        eq(followers.entityType, entityType),
        eq(followers.entityId, entityId)
      ));
  }

  async isFollowing(userId: string, entityType: string, entityId: string): Promise<boolean> {
    const [result] = await db
      .select()
      .from(followers)
      .where(and(
        eq(followers.userId, userId),
        eq(followers.entityType, entityType),
        eq(followers.entityId, entityId)
      ));
    return !!result;
  }

  async getFollowers(entityType: string, entityId: string): Promise<(Follower & { user: User })[]> {
    const results = await db
      .select({
        follower: followers,
        user: users,
      })
      .from(followers)
      .innerJoin(users, eq(followers.userId, users.id))
      .where(and(
        eq(followers.entityType, entityType),
        eq(followers.entityId, entityId)
      ));
    
    return results.map(r => ({ ...r.follower, user: r.user }));
  }

  async getFollowedEntities(userId: string, entityType?: string): Promise<Follower[]> {
    const conditions = [eq(followers.userId, userId)];
    if (entityType) {
      conditions.push(eq(followers.entityType, entityType));
    }
    
    return await db
      .select()
      .from(followers)
      .where(and(...conditions));
  }

  // Team Activity methods
  async getTeamActivities(teamId: string, limit: number = 20): Promise<(TeamActivity & { user: Pick<User, 'id' | 'name'>; likesCount?: number; commentsCount?: number })[]> {
    const results = await db
      .select({
        activity: teamActivities,
        user: {
          id: users.id,
          name: users.name,
        },
      })
      .from(teamActivities)
      .innerJoin(users, eq(teamActivities.userId, users.id))
      .where(eq(teamActivities.teamId, teamId))
      .orderBy(desc(teamActivities.createdAt))
      .limit(limit);

    // Get counts for each activity
    const activitiesWithCounts = await Promise.all(
      results.map(async (result) => {
        const [likesCount] = await db
          .select({ count: count() })
          .from(activityLikes)
          .where(eq(activityLikes.activityId, result.activity.id));
        
        const [commentsCount] = await db
          .select({ count: count() })
          .from(activityComments)
          .where(eq(activityComments.activityId, result.activity.id));

        return {
          ...result.activity,
          user: result.user,
          likesCount: likesCount.count,
          commentsCount: commentsCount.count,
        };
      })
    );

    return activitiesWithCounts;
  }

  async createTeamActivity(activity: InsertTeamActivity): Promise<TeamActivity> {
    const [result] = await db
      .insert(teamActivities)
      .values(activity)
      .returning();
    return result;
  }

  async getUserTeamActivities(userId: string, limit: number = 20, companyId?: string): Promise<(TeamActivity & { user: Pick<User, 'id' | 'name'>; team?: Pick<Team, 'id' | 'name'>; likesCount?: number; commentsCount?: number })[]> {
    // Get user's teams first, optionally filtered by company for multi-org isolation
    let userTeamsQuery;
    if (companyId) {
      userTeamsQuery = db
        .select({ teamId: teamMembers.teamId })
        .from(teamMembers)
        .innerJoin(teams, eq(teamMembers.teamId, teams.id))
        .where(and(
          eq(teamMembers.userId, userId),
          eq(teams.companyId, companyId)
        ));
    } else {
      userTeamsQuery = db
        .select({ teamId: teamMembers.teamId })
        .from(teamMembers)
        .where(eq(teamMembers.userId, userId));
    }

    const userTeams = await userTeamsQuery;
    const teamIds = userTeams.map(t => t.teamId);

    if (teamIds.length === 0) return [];
    const whereClause = inArray(teamActivities.teamId, teamIds);

    const results = await db
      .select({
        activity: teamActivities,
        user: {
          id: users.id,
          name: users.name,
        },
        team: {
          id: teams.id,
          name: teams.name,
        },
      })
      .from(teamActivities)
      .innerJoin(users, eq(teamActivities.userId, users.id))
      .innerJoin(teams, eq(teamActivities.teamId, teams.id))
      .where(whereClause)
      .orderBy(desc(teamActivities.createdAt))
      .limit(limit);

    // Get counts for each activity
    const activitiesWithCounts = await Promise.all(
      results.map(async (result) => {
        const [likesCount] = await db
          .select({ count: count() })
          .from(activityLikes)
          .where(eq(activityLikes.activityId, result.activity.id));
        
        const [commentsCount] = await db
          .select({ count: count() })
          .from(activityComments)
          .where(eq(activityComments.activityId, result.activity.id));

        return {
          ...result.activity,
          user: result.user,
          team: result.team,
          likesCount: likesCount.count,
          commentsCount: commentsCount.count,
        };
      })
    );

    return activitiesWithCounts;
  }

  async getActivityById(activityId: string): Promise<TeamActivity | undefined> {
    const [result] = await db
      .select()
      .from(teamActivities)
      .where(eq(teamActivities.id, activityId));
    return result;
  }

  // Activity Likes methods
  async likeActivity(like: InsertActivityLike): Promise<ActivityLike> {
    const [result] = await db
      .insert(activityLikes)
      .values(like)
      .returning();
    return result;
  }

  async unlikeActivity(activityId: string, userId: string): Promise<void> {
    await db
      .delete(activityLikes)
      .where(and(
        eq(activityLikes.activityId, activityId),
        eq(activityLikes.userId, userId)
      ));
  }

  async getActivityLikes(activityId: string): Promise<(ActivityLike & { user: Pick<User, 'id' | 'name'> })[]> {
    const results = await db
      .select({
        like: activityLikes,
        user: {
          id: users.id,
          name: users.name,
        },
      })
      .from(activityLikes)
      .innerJoin(users, eq(activityLikes.userId, users.id))
      .where(eq(activityLikes.activityId, activityId))
      .orderBy(desc(activityLikes.createdAt));

    return results.map(result => ({
      ...result.like,
      user: result.user,
    }));
  }

  async isActivityLikedByUser(activityId: string, userId: string): Promise<boolean> {
    const [result] = await db
      .select()
      .from(activityLikes)
      .where(and(
        eq(activityLikes.activityId, activityId),
        eq(activityLikes.userId, userId)
      ));
    return !!result;
  }

  // Activity Comments methods
  async createActivityComment(comment: InsertActivityComment): Promise<ActivityComment & { user: Pick<User, 'id' | 'name'> }> {
    const [result] = await db
      .insert(activityComments)
      .values(comment)
      .returning();

    // Get user info
    const [user] = await db
      .select({
        id: users.id,
        name: users.name,
      })
      .from(users)
      .where(eq(users.id, result.userId));

    return {
      ...result,
      user,
    };
  }

  async getActivityComments(activityId: string): Promise<(ActivityComment & { user: Pick<User, 'id' | 'name'>; replies?: (ActivityComment & { user: Pick<User, 'id' | 'name'> })[] })[]> {
    const results = await db
      .select({
        comment: activityComments,
        user: {
          id: users.id,
          name: users.name,
        },
      })
      .from(activityComments)
      .innerJoin(users, eq(activityComments.userId, users.id))
      .where(eq(activityComments.activityId, activityId))
      .orderBy(activityComments.createdAt);

    const comments = results.map(result => ({
      ...result.comment,
      user: result.user,
    }));

    // Organize comments into tree structure (top-level comments with nested replies)
    const commentsMap = new Map<string, ActivityComment & { user: Pick<User, 'id' | 'name'>; replies?: (ActivityComment & { user: Pick<User, 'id' | 'name'> })[] }>();
    const topLevelComments: (ActivityComment & { user: Pick<User, 'id' | 'name'>; replies?: (ActivityComment & { user: Pick<User, 'id' | 'name'> })[] })[] = [];

    // First pass: create map
    comments.forEach(comment => {
      commentsMap.set(comment.id, { ...comment, replies: [] });
    });

    // Second pass: organize into tree
    comments.forEach(comment => {
      const commentWithReplies = commentsMap.get(comment.id)!;
      if (comment.parentCommentId) {
        const parent = commentsMap.get(comment.parentCommentId);
        if (parent) {
          parent.replies = parent.replies || [];
          parent.replies.push(commentWithReplies);
        }
      } else {
        topLevelComments.push(commentWithReplies);
      }
    });

    return topLevelComments;
  }

  async getCommentById(commentId: string): Promise<ActivityComment | undefined> {
    const [result] = await db
      .select()
      .from(activityComments)
      .where(eq(activityComments.id, commentId));
    return result;
  }

  async deleteActivityComment(commentId: string): Promise<void> {
    await db
      .delete(activityComments)
      .where(eq(activityComments.id, commentId));
  }

  // World Clocks methods
  async getUserWorldClocks(userId: string): Promise<UserWorldClock[]> {
    return await db
      .select()
      .from(userWorldClocks)
      .where(eq(userWorldClocks.userId, userId))
      .orderBy(userWorldClocks.sortOrder, userWorldClocks.createdAt);
  }

  async createUserWorldClock(userId: string, worldClock: InsertUserWorldClock): Promise<UserWorldClock> {
    const [result] = await db
      .insert(userWorldClocks)
      .values({
        ...worldClock,
        userId,
      })
      .returning();
    return result;
  }

  async deleteUserWorldClock(worldClockId: string): Promise<void> {
    await db
      .delete(userWorldClocks)
      .where(eq(userWorldClocks.id, worldClockId));
  }

  async updateUserWorldClocksOrder(userId: string, clockIds: string[]): Promise<void> {
    // Update sort order based on the provided order
    for (let i = 0; i < clockIds.length; i++) {
      await db
        .update(userWorldClocks)
        .set({ sortOrder: i })
        .where(and(
          eq(userWorldClocks.id, clockIds[i]),
          eq(userWorldClocks.userId, userId)
        ));
    }
  }

  // Time Entry methods
  async getTimeEntriesByTodo(todoId: string): Promise<(TimeEntry & { user: User })[]> {
    const results = await db
      .select({
        timeEntry: timeEntries,
        user: users
      })
      .from(timeEntries)
      .innerJoin(users, eq(timeEntries.userId, users.id))
      .where(eq(timeEntries.todoId, todoId))
      .orderBy(desc(timeEntries.startTime));
    
    return results.map(r => ({ ...r.timeEntry, user: r.user }));
  }

  async getTimeEntriesByUser(userId: string, startDate?: string, endDate?: string): Promise<(TimeEntry & { todo: { id: string; title: string } | null })[]> {
    const conditions: any[] = [eq(timeEntries.userId, userId)];

    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      conditions.push(gte(timeEntries.startTime, start));
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      conditions.push(lte(timeEntries.startTime, end));
    }

    const results = await db
      .select({
        timeEntry: timeEntries,
        todo: {
          id: todos.id,
          title: todos.title,
        }
      })
      .from(timeEntries)
      .leftJoin(todos, eq(timeEntries.todoId, todos.id))
      .where(and(...conditions))
      .orderBy(desc(timeEntries.startTime));
    
    return results.map(r => ({ 
      ...r.timeEntry, 
      todo: r.todo?.id ? { id: r.todo.id, title: r.todo.title } : null 
    }));
  }

  async createTimeEntry(timeEntry: InsertTimeEntry): Promise<TimeEntry> {
    const [result] = await db
      .insert(timeEntries)
      .values(timeEntry)
      .returning();
    return result;
  }

  async updateTimeEntry(id: string, updates: Partial<TimeEntry>): Promise<TimeEntry> {
    const [result] = await db
      .update(timeEntries)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(timeEntries.id, id))
      .returning();
    return result;
  }

  async deleteTimeEntry(id: string): Promise<void> {
    await db.delete(timeEntries).where(eq(timeEntries.id, id));
  }

  async startTimer(userId: string, todoId: string, description?: string): Promise<TimeEntry> {
    // Start new timer (allow multiple concurrent timers per user)
    const [result] = await db
      .insert(timeEntries)
      .values({
        todoId,
        userId,
        startTime: new Date(),
        description: description || null,
        isRunning: true
      })
      .returning();
    
    return result;
  }

  async stopTimer(userId: string, todoId: string): Promise<TimeEntry> {
    const [entry] = await db
      .select()
      .from(timeEntries)
      .where(and(
        eq(timeEntries.userId, userId),
        eq(timeEntries.todoId, todoId),
        eq(timeEntries.isRunning, true)
      ))
      .orderBy(desc(timeEntries.startTime))
      .limit(1);

    if (!entry) {
      throw new Error('No active timer found for this todo');
    }

    const endTime = new Date();
    const duration = Math.floor((endTime.getTime() - entry.startTime.getTime()) / 1000) - (entry.pausedDuration || 0);

    const [result] = await db
      .update(timeEntries)
      .set({
        endTime,
        duration,
        isRunning: false,
        updatedAt: new Date()
      })
      .where(eq(timeEntries.id, entry.id))
      .returning();

    return result;
  }

  async pauseTimer(userId: string, todoId: string): Promise<TimeEntry> {
    const [entry] = await db
      .select()
      .from(timeEntries)
      .where(and(
        eq(timeEntries.userId, userId),
        eq(timeEntries.todoId, todoId),
        eq(timeEntries.isRunning, true),
        eq(timeEntries.isPaused, false)
      ))
      .orderBy(desc(timeEntries.startTime))
      .limit(1);

    if (!entry) {
      throw new Error('No active timer found for this todo');
    }

    const [result] = await db
      .update(timeEntries)
      .set({
        isPaused: true,
        pausedAt: new Date(),
        updatedAt: new Date()
      })
      .where(eq(timeEntries.id, entry.id))
      .returning();

    return result;
  }

  async resumeTimer(userId: string, todoId: string): Promise<TimeEntry> {
    const [entry] = await db
      .select()
      .from(timeEntries)
      .where(and(
        eq(timeEntries.userId, userId),
        eq(timeEntries.todoId, todoId),
        eq(timeEntries.isRunning, true),
        eq(timeEntries.isPaused, true)
      ))
      .orderBy(desc(timeEntries.startTime))
      .limit(1);

    if (!entry) {
      throw new Error('No paused timer found for this todo');
    }

    if (!entry.pausedAt) {
      throw new Error('Invalid paused timer state');
    }

    const pausedTime = Math.floor((new Date().getTime() - entry.pausedAt.getTime()) / 1000);
    const totalPausedDuration = (entry.pausedDuration || 0) + pausedTime;

    const [result] = await db
      .update(timeEntries)
      .set({
        isPaused: false,
        pausedAt: null,
        pausedDuration: totalPausedDuration,
        updatedAt: new Date()
      })
      .where(eq(timeEntries.id, entry.id))
      .returning();

    return result;
  }

  async getActiveTimer(userId: string): Promise<TimeEntry | undefined> {
    const [result] = await db
      .select()
      .from(timeEntries)
      .where(and(
        eq(timeEntries.userId, userId),
        eq(timeEntries.isRunning, true)
      ))
      .orderBy(desc(timeEntries.startTime))
      .limit(1);
    
    return result || undefined;
  }

  async getActiveTimers(userId: string): Promise<(TimeEntry & { todo: { title: string } | null })[]> {
    const results = await db
      .select({
        timeEntry: timeEntries,
        todo: {
          id: todos.id,
          title: todos.title,
        }
      })
      .from(timeEntries)
      .leftJoin(todos, eq(timeEntries.todoId, todos.id))
      .where(and(
        eq(timeEntries.userId, userId),
        eq(timeEntries.isRunning, true)
      ))
      .orderBy(desc(timeEntries.startTime));
    
    return results.map(r => ({ 
      ...r.timeEntry, 
      todo: r.todo?.id ? { title: r.todo.title } : null 
    }));
  }

  async getRunningTimeEntriesForCompany(companyId: string): Promise<(TimeEntry & { user: { id: string; name: string; profileImageUrl?: string | null; } | null; todo: { title: string; } | null; })[]> {
    const results = await db
      .select({
        timeEntry: timeEntries,
        user: {
          id: users.id,
          name: users.name,
          profilePhotoPath: users.profilePhotoPath,
        },
        todo: {
          id: todos.id,
          title: todos.title,
        }
      })
      .from(timeEntries)
      .innerJoin(users, eq(timeEntries.userId, users.id))
      .leftJoin(todos, eq(timeEntries.todoId, todos.id))
      .where(and(
        eq(users.companyId, companyId),
        eq(timeEntries.isRunning, true)
      ))
      .orderBy(desc(timeEntries.startTime));
    
    return results.map(r => ({ 
      ...r.timeEntry, 
      user: r.user?.id ? { id: r.user.id, name: r.user.name, profileImageUrl: r.user.profilePhotoPath } : null,
      todo: r.todo?.id ? { title: r.todo.title } : null 
    }));
  }

  private buildTimeEntryConditions(companyId: string, filters: { userId?: string; startDate?: string; endDate?: string; }): any {
    const conditions: any[] = [eq(teams.companyId, companyId)];

    if (filters.userId) {
      conditions.push(eq(timeEntries.userId, filters.userId));
    }

    if (filters.startDate) {
      conditions.push(gte(timeEntries.startTime, new Date(filters.startDate)));
    }

    if (filters.endDate) {
      conditions.push(lte(timeEntries.startTime, new Date(filters.endDate)));
    }

    return conditions.length > 1 ? and(...conditions) : conditions[0];
  }

  async getAllTimeEntries(companyId: string, filters: { userId?: string; startDate?: string; endDate?: string; } = {}, sortBy: string = 'startTime', sortOrder: 'asc' | 'desc' = 'desc', pagination?: { limit?: number; offset?: number }): Promise<any[]> {
    const whereCondition = this.buildTimeEntryConditions(companyId, filters);
    
    const orderFunction = sortOrder === 'asc' ? asc : desc;
    let orderByClause;
    if (sortBy === 'duration') {
      orderByClause = orderFunction(timeEntries.duration);
    } else if (sortBy === 'startTime') {
      orderByClause = orderFunction(timeEntries.startTime);
    } else if (sortBy === 'userName') {
      orderByClause = orderFunction(users.name);
    } else {
      orderByClause = orderFunction(timeEntries.startTime);
    }
    
    // Only select fields actually consumed by the timesheets / all-trackers /
    // admin-users-dashboard pages. Skip tags, createdAt, updatedAt and other
    // unused columns to shrink the payload.
    let query = db
      .select({
        id: timeEntries.id,
        todoId: timeEntries.todoId,
        userId: timeEntries.userId,
        startTime: timeEntries.startTime,
        endTime: timeEntries.endTime,
        duration: timeEntries.duration,
        description: timeEntries.description,
        isRunning: timeEntries.isRunning,
        isPaused: timeEntries.isPaused,
        pausedAt: timeEntries.pausedAt,
        pausedDuration: timeEntries.pausedDuration,
        userName: users.name,
        todoTitle: todos.title,
        todoGoalId: todos.goalId,
        todoIssueId: todos.issueId,
        goalId: goals.id,
        goalTitle: goals.title,
        goalPriority: goals.priority,
        issueId: issues.id,
        issueTitle: issues.title,
      })
      .from(timeEntries)
      .leftJoin(users, eq(timeEntries.userId, users.id))
      .innerJoin(todos, eq(timeEntries.todoId, todos.id))
      .innerJoin(teams, eq(todos.teamId, teams.id))
      .leftJoin(goals, eq(todos.goalId, goals.id))
      .leftJoin(issues, eq(todos.issueId, issues.id))
      .where(whereCondition)
      // Tie-break on id so paginated windows stay stable when many rows share
      // the same sort value (e.g. equal durations or identical start times).
      .orderBy(orderByClause, asc(timeEntries.id))
      .$dynamic();

    if (pagination && typeof pagination.limit === 'number') {
      query = query.limit(pagination.limit);
      if (typeof pagination.offset === 'number' && pagination.offset > 0) {
        query = query.offset(pagination.offset);
      }
    }

    const results = await query;
    
    return results.map(r => ({
      id: r.id,
      todoId: r.todoId,
      userId: r.userId,
      startTime: r.startTime,
      endTime: r.endTime,
      duration: r.duration,
      description: r.description,
      isRunning: r.isRunning,
      isPaused: r.isPaused,
      pausedAt: r.pausedAt,
      pausedDuration: r.pausedDuration,
      user: r.userName ? { id: r.userId, name: r.userName } : null,
      todo: r.todoTitle != null ? { title: r.todoTitle, goalId: r.todoGoalId, issueId: r.todoIssueId } : null,
      goal: r.goalId ? { id: r.goalId, title: r.goalTitle, priority: r.goalPriority } : null,
      issue: r.issueId ? { id: r.issueId, title: r.issueTitle } : null,
    }));
  }

  async getAllTimeEntriesCount(companyId: string, filters: { userId?: string; startDate?: string; endDate?: string; } = {}): Promise<number> {
    const whereCondition = this.buildTimeEntryConditions(companyId, filters);
    const [row] = await db
      .select({ count: count() })
      .from(timeEntries)
      .innerJoin(todos, eq(timeEntries.todoId, todos.id))
      .innerJoin(teams, eq(todos.teamId, teams.id))
      .where(whereCondition);
    return Number(row?.count ?? 0);
  }

  // Aggregates the full filtered dataset server-side so the All Trackers summary
  // cards and "Where the Org's Time Goes" breakdown stay accurate even when the
  // detailed entry list is paginated. Grouping by (todo, user) keeps the payload
  // small compared to returning every raw time entry.
  async getTimesheetBreakdown(companyId: string, filters: { userId?: string; startDate?: string; endDate?: string; } = {}): Promise<{
    totalDuration: number;
    totalEntries: number;
    uniqueUsers: number;
    goalTime: number;
    issueTime: number;
    standaloneTime: number;
    goalEntries: number;
    issueEntries: number;
    standaloneEntries: number;
    goals: Array<{ id: string; title: string; priority: string; duration: number; entries: number; todos: Array<{ id: string; title: string; duration: number; entries: number; users: Array<{ id: string; name: string }> }> }>;
    issues: Array<{ id: string; title: string; duration: number; entries: number; todos: Array<{ id: string; title: string; duration: number; entries: number; users: Array<{ id: string; name: string }> }> }>;
    tasks: Array<{ id: string; title: string; duration: number; entries: number; users: Array<{ id: string; name: string }> }>;
  }> {
    const whereCondition = this.buildTimeEntryConditions(companyId, filters);

    const rows = await db
      .select({
        todoId: timeEntries.todoId,
        todoTitle: todos.title,
        description: sql<string | null>`max(${timeEntries.description})`,
        userId: timeEntries.userId,
        userName: users.name,
        goalId: goals.id,
        goalTitle: goals.title,
        goalPriority: goals.priority,
        issueId: issues.id,
        issueTitle: issues.title,
        duration: sql<number>`coalesce(sum(${timeEntries.duration}), 0)`,
        entries: count(),
      })
      .from(timeEntries)
      .leftJoin(users, eq(timeEntries.userId, users.id))
      .innerJoin(todos, eq(timeEntries.todoId, todos.id))
      .innerJoin(teams, eq(todos.teamId, teams.id))
      .leftJoin(goals, eq(todos.goalId, goals.id))
      .leftJoin(issues, eq(todos.issueId, issues.id))
      .where(whereCondition)
      .groupBy(
        timeEntries.todoId,
        todos.title,
        timeEntries.userId,
        users.name,
        goals.id,
        goals.title,
        goals.priority,
        issues.id,
        issues.title,
      );

    type TodoDetail = { id: string; title: string; duration: number; entries: number; users: Record<string, { id: string; name: string }> };
    type GoalGroup = { id: string; title: string; priority: string; duration: number; entries: number; todos: Record<string, TodoDetail> };
    type IssueGroup = { id: string; title: string; duration: number; entries: number; todos: Record<string, TodoDetail> };

    const goalMap: Record<string, GoalGroup> = {};
    const issueMap: Record<string, IssueGroup> = {};
    const taskMap: Record<string, TodoDetail> = {};
    const userSet = new Set<string>();

    let totalDuration = 0;
    let totalEntries = 0;
    let goalTime = 0, issueTime = 0, standaloneTime = 0;
    let goalEntries = 0, issueEntries = 0, standaloneEntries = 0;

    for (const r of rows) {
      const duration = Number(r.duration) || 0;
      const entries = Number(r.entries) || 0;
      totalDuration += duration;
      totalEntries += entries;
      if (r.userId) userSet.add(r.userId);
      const title = r.todoTitle || r.description || 'Untitled Task';

      if (r.goalId) {
        goalTime += duration;
        goalEntries += entries;
        if (!goalMap[r.goalId]) {
          goalMap[r.goalId] = { id: r.goalId, title: r.goalTitle || 'Untitled Goal', priority: r.goalPriority || 'personal', duration: 0, entries: 0, todos: {} };
        }
        const g = goalMap[r.goalId];
        g.duration += duration;
        g.entries += entries;
        if (!g.todos[r.todoId]) g.todos[r.todoId] = { id: r.todoId, title, duration: 0, entries: 0, users: {} };
        g.todos[r.todoId].duration += duration;
        g.todos[r.todoId].entries += entries;
        if (r.userId && r.userName) g.todos[r.todoId].users[r.userId] = { id: r.userId, name: r.userName };
      } else if (r.issueId) {
        issueTime += duration;
        issueEntries += entries;
        if (!issueMap[r.issueId]) {
          issueMap[r.issueId] = { id: r.issueId, title: r.issueTitle || 'Untitled Issue', duration: 0, entries: 0, todos: {} };
        }
        const i = issueMap[r.issueId];
        i.duration += duration;
        i.entries += entries;
        if (!i.todos[r.todoId]) i.todos[r.todoId] = { id: r.todoId, title, duration: 0, entries: 0, users: {} };
        i.todos[r.todoId].duration += duration;
        i.todos[r.todoId].entries += entries;
        if (r.userId && r.userName) i.todos[r.todoId].users[r.userId] = { id: r.userId, name: r.userName };
      } else {
        standaloneTime += duration;
        standaloneEntries += entries;
        if (!taskMap[r.todoId]) taskMap[r.todoId] = { id: r.todoId, title, duration: 0, entries: 0, users: {} };
        taskMap[r.todoId].duration += duration;
        taskMap[r.todoId].entries += entries;
        if (r.userId && r.userName) taskMap[r.todoId].users[r.userId] = { id: r.userId, name: r.userName };
      }
    }

    const priorityOrder: Record<string, number> = { company: 0, team: 1, personal: 2 };
    const serializeTodos = (todos: Record<string, TodoDetail>) =>
      Object.values(todos)
        .map(t => ({ id: t.id, title: t.title, duration: t.duration, entries: t.entries, users: Object.values(t.users) }))
        .sort((a, b) => b.duration - a.duration);

    const goalsList = Object.values(goalMap)
      .map(g => ({ id: g.id, title: g.title, priority: g.priority, duration: g.duration, entries: g.entries, todos: serializeTodos(g.todos) }))
      .sort((a, b) => {
        const levelDiff = (priorityOrder[a.priority] ?? 2) - (priorityOrder[b.priority] ?? 2);
        return levelDiff !== 0 ? levelDiff : b.duration - a.duration;
      });

    const issuesList = Object.values(issueMap)
      .map(i => ({ id: i.id, title: i.title, duration: i.duration, entries: i.entries, todos: serializeTodos(i.todos) }))
      .sort((a, b) => b.duration - a.duration);

    const tasksList = Object.values(taskMap)
      .map(t => ({ id: t.id, title: t.title, duration: t.duration, entries: t.entries, users: Object.values(t.users) }))
      .sort((a, b) => b.duration - a.duration);

    return {
      totalDuration,
      totalEntries,
      uniqueUsers: userSet.size,
      goalTime,
      issueTime,
      standaloneTime,
      goalEntries,
      issueEntries,
      standaloneEntries,
      goals: goalsList,
      issues: issuesList,
      tasks: tasksList,
    };
  }

  async getTimesheetAnalytics(companyId: string, filters: { userId?: string; startDate?: string; endDate?: string; } = {}): Promise<{
    totalEntries: number;
    totalDuration: number;
    averageDuration: number;
    activeTimers: number;
    topUsers: Array<{ name: string; duration: number; entryCount: number; }>;
    dailyBreakdown: Array<{ date: string; duration: number; entryCount: number; }>;
  }> {
    // Filter by the todo's team's companyId to ensure org-level isolation
    let conditions: any[] = [eq(teams.companyId, companyId)];
    
    if (filters.userId) {
      conditions.push(eq(timeEntries.userId, filters.userId));
    }
    
    if (filters.startDate) {
      conditions.push(gte(timeEntries.startTime, new Date(filters.startDate)));
    }
    
    if (filters.endDate) {
      conditions.push(lte(timeEntries.startTime, new Date(filters.endDate)));
    }
    
    const whereCondition = conditions.length > 1 ? and(...conditions) : conditions[0];
    
    // Get basic stats
    const entries = await db
      .select({
        duration: timeEntries.duration,
        isRunning: timeEntries.isRunning,
        startTime: timeEntries.startTime,
        user: {
          name: users.name,
        }
      })
      .from(timeEntries)
      .leftJoin(users, eq(timeEntries.userId, users.id))
      .innerJoin(todos, eq(timeEntries.todoId, todos.id))
      .innerJoin(teams, eq(todos.teamId, teams.id))
      .where(whereCondition);

    const totalEntries = entries.length;
    const totalDuration = entries.reduce((sum, entry) => sum + (entry.duration || 0), 0);
    const averageDuration = totalEntries > 0 ? Math.floor(totalDuration / totalEntries) : 0;
    const activeTimers = entries.filter(entry => entry.isRunning).length;

    // Top users by duration
    const userStats = entries.reduce((acc, entry) => {
      const userName = entry.user?.name || 'Unknown';
      if (!acc[userName]) {
        acc[userName] = { duration: 0, entryCount: 0 };
      }
      acc[userName].duration += entry.duration || 0;
      acc[userName].entryCount += 1;
      return acc;
    }, {} as Record<string, { duration: number; entryCount: number; }>);

    const topUsers = Object.entries(userStats)
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 5);

    // Daily breakdown
    const dailyStats = entries.reduce((acc, entry) => {
      const date = entry.startTime.toISOString().split('T')[0];
      if (!acc[date]) {
        acc[date] = { duration: 0, entryCount: 0 };
      }
      acc[date].duration += entry.duration || 0;
      acc[date].entryCount += 1;
      return acc;
    }, {} as Record<string, { duration: number; entryCount: number; }>);

    const dailyBreakdown = Object.entries(dailyStats)
      .map(([date, stats]) => ({ date, ...stats }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30); // Last 30 days

    return {
      totalEntries,
      totalDuration,
      averageDuration,
      activeTimers,
      topUsers,
      dailyBreakdown,
    };
  }

  async getCompanyUsers(companyId: string): Promise<Array<{ id: string; name: string; email: string; role?: string; currentCity?: string | null; profilePhotoPath?: string | null; }>> {
    // Query via user_companies junction table to get ALL users linked to this company
    // (not just users whose current companyId matches)
    const results = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.username,
        role: userCompanies.role,
        currentCity: users.currentCity,
        profilePhotoPath: users.profilePhotoPath,
      })
      .from(userCompanies)
      .innerJoin(users, eq(userCompanies.userId, users.id))
      .where(eq(userCompanies.companyId, companyId))
      .orderBy(users.name);
    
    // Filter out users with null/undefined names and provide fallback
    return results
      .filter(user => user.name || user.email)
      .map(user => ({
        id: user.id,
        name: user.name || user.email || 'Unknown User',
        email: user.email || '',
        role: user.role || undefined,
        currentCity: user.currentCity,
        profilePhotoPath: user.profilePhotoPath,
      }));
  }

  async getActiveTimersForTodo(todoId: string): Promise<(TimeEntry & { user: User })[]> {
    const results = await db
      .select({
        timeEntry: timeEntries,
        user: users
      })
      .from(timeEntries)
      .innerJoin(users, eq(timeEntries.userId, users.id))
      .where(and(
        eq(timeEntries.todoId, todoId),
        eq(timeEntries.isRunning, true)
      ))
      .orderBy(desc(timeEntries.startTime));
    
    return results.map(r => ({ ...r.timeEntry, user: r.user }));
  }

  async getTotalTimeForTodo(todoId: string): Promise<number> {
    const results = await db
      .select({
        totalDuration: sql<number>`COALESCE(SUM(CASE 
          WHEN ${timeEntries.isRunning} = true THEN 
            EXTRACT(EPOCH FROM (NOW() - ${timeEntries.startTime}))
          ELSE 
            ${timeEntries.duration}
        END), 0)`.mapWith(Number)
      })
      .from(timeEntries)
      .where(eq(timeEntries.todoId, todoId));
    
    return Math.floor(results[0]?.totalDuration || 0);
  }

  async getTotalTimeForGoal(goalId: string): Promise<number> {
    // Get all todos related to this goal first
    const goalTodos = await db
      .select({ todoId: todos.id })
      .from(todos)
      .where(eq(todos.goalId, goalId));
    
    if (goalTodos.length === 0) {
      return 0;
    }
    
    const todoIds = goalTodos.map(todo => todo.todoId);
    
    // Sum all time entries for these todos
    const results = await db
      .select({
        totalDuration: sql<number>`COALESCE(SUM(CASE 
          WHEN ${timeEntries.isRunning} = true THEN 
            EXTRACT(EPOCH FROM (NOW() - ${timeEntries.startTime}))
          ELSE 
            ${timeEntries.duration}
        END), 0)`.mapWith(Number)
      })
      .from(timeEntries)
      .where(inArray(timeEntries.todoId, todoIds));
    
    return Math.floor(results[0]?.totalDuration || 0);
  }

  async getTimeEntriesForGoal(goalId: string): Promise<(TimeEntry & { user: User; todo: { id: string; title: string } })[]> {
    // Get all todos related to this goal first
    const goalTodos = await db
      .select({ todoId: todos.id })
      .from(todos)
      .where(eq(todos.goalId, goalId));
    
    if (goalTodos.length === 0) {
      return [];
    }
    
    const todoIds = goalTodos.map(todo => todo.todoId);
    
    // Get all time entries for these todos with user and todo info
    const results = await db
      .select({
        timeEntry: timeEntries,
        user: users,
        todo: {
          id: todos.id,
          title: todos.title,
        }
      })
      .from(timeEntries)
      .innerJoin(users, eq(timeEntries.userId, users.id))
      .innerJoin(todos, eq(timeEntries.todoId, todos.id))
      .where(inArray(timeEntries.todoId, todoIds))
      .orderBy(desc(timeEntries.startTime));
    
    return results.map(r => ({ 
      ...r.timeEntry, 
      user: r.user,
      todo: r.todo
    }));
  }

  async getTimeBoxingData(userId: string, startDate: string, endDate: string, timezoneOffsetMinutes: number = 0): Promise<{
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
  }> {
    // Get all time entries for user in date range
    // Apply timezone offset to convert UTC timestamps to user's local time for date filtering
    // timezoneOffsetMinutes is from JavaScript's getTimezoneOffset() (e.g., 300 for EST = UTC-5)
    // To get local time from UTC, we SUBTRACT the offset (since getTimezoneOffset returns minutes to ADD to get UTC)
    // Validate timezoneOffsetMinutes is a safe number to prevent SQL injection
    const safeOffset = Math.max(-720, Math.min(720, Math.floor(Number(timezoneOffsetMinutes) || 0)));
    const entries = await db
      .select({
        timeEntry: timeEntries,
        todo: {
          id: todos.id,
          title: todos.title,
        }
      })
      .from(timeEntries)
      .leftJoin(todos, eq(timeEntries.todoId, todos.id))
      .where(
        and(
          eq(timeEntries.userId, userId),
          sql`DATE(${timeEntries.startTime} - (${safeOffset} * interval '1 minute')) >= ${startDate}`,
          sql`DATE(${timeEntries.startTime} - (${safeOffset} * interval '1 minute')) <= ${endDate}`
        )
      );

    // Calculate total seconds and build per-day data
    let totalSeconds = 0;
    const todoGoalMap = new Map<string, Array<{ goalId: string; goalTitle: string; priority: 'company' | 'team' | 'personal' }>>();
    const dailyMap = new Map<string, { totalSeconds: number; companyGoalSeconds: number }>();

    for (const entry of entries) {
      const duration = entry.timeEntry.isRunning
        ? Math.floor((Date.now() - new Date(entry.timeEntry.startTime).getTime()) / 1000)
        : entry.timeEntry.duration || 0;
      
      totalSeconds += duration;

      // Group by date (YYYY-MM-DD format) - adjust for user's timezone
      // timezoneOffsetMinutes is the client's getTimezoneOffset() value (e.g., 300 for EST = UTC-5)
      // We need to subtract the offset to get the local time (getTimezoneOffset returns minutes to ADD to get UTC)
      const entryTimestamp = new Date(entry.timeEntry.startTime).getTime();
      const localTimestamp = entryTimestamp - (timezoneOffsetMinutes * 60 * 1000);
      const localDate = new Date(localTimestamp);
      const entryDate = `${localDate.getUTCFullYear()}-${String(localDate.getUTCMonth() + 1).padStart(2, '0')}-${String(localDate.getUTCDate()).padStart(2, '0')}`;
      if (!dailyMap.has(entryDate)) {
        dailyMap.set(entryDate, { totalSeconds: 0, companyGoalSeconds: 0 });
      }
      const dayData = dailyMap.get(entryDate)!;
      dayData.totalSeconds += duration;

      // Get goals for this todo if we haven't already
      if (entry.todo && !todoGoalMap.has(entry.todo.id)) {
        const todoGoals = await db
          .select({
            goal: {
              id: goals.id,
              title: goals.title,
              priority: goals.priority,
            }
          })
          .from(goalTodos)
          .innerJoin(goals, eq(goalTodos.goalId, goals.id))
          .where(eq(goalTodos.todoId, entry.todo.id));
        
        todoGoalMap.set(entry.todo.id, todoGoals.map(tg => ({
          goalId: tg.goal.id,
          goalTitle: tg.goal.title,
          priority: tg.goal.priority as 'company' | 'team' | 'personal',
        })));
      }

      // Calculate company goal time for this day
      if (entry.todo) {
        const todoGoals = todoGoalMap.get(entry.todo.id) || [];
        const durationPerGoal = todoGoals.length > 0 ? duration / todoGoals.length : 0;
        for (const goal of todoGoals) {
          if (goal.priority === 'company') {
            dayData.companyGoalSeconds += durationPerGoal;
          }
        }
      }
    }

    // Build goal breakdown
    const goalTimeMap = new Map<string, { goalTitle: string; priority: 'company' | 'team' | 'personal'; seconds: number }>();
    let companyGoalSeconds = 0;

    for (const entry of entries) {
      if (!entry.todo) continue;

      const duration = entry.timeEntry.isRunning
        ? Math.floor((Date.now() - new Date(entry.timeEntry.startTime).getTime()) / 1000)
        : entry.timeEntry.duration || 0;

      const todoGoals = todoGoalMap.get(entry.todo.id) || [];
      
      // Distribute time equally across all goals for this todo
      const durationPerGoal = todoGoals.length > 0 ? duration / todoGoals.length : 0;

      for (const goal of todoGoals) {
        if (!goalTimeMap.has(goal.goalId)) {
          goalTimeMap.set(goal.goalId, {
            goalTitle: goal.goalTitle,
            priority: goal.priority,
            seconds: 0,
          });
        }

        const existing = goalTimeMap.get(goal.goalId)!;
        existing.seconds += durationPerGoal;

        // Track company goal time
        if (goal.priority === 'company') {
          companyGoalSeconds += durationPerGoal;
        }
      }
    }

    // Convert maps to arrays and sort
    const goalBreakdown = Array.from(goalTimeMap.entries())
      .map(([goalId, data]) => ({
        goalId,
        goalTitle: data.goalTitle,
        priority: data.priority,
        seconds: Math.floor(data.seconds),
      }))
      .sort((a, b) => b.seconds - a.seconds);

    const dailyData = Array.from(dailyMap.entries())
      .map(([date, data]) => ({
        date,
        totalSeconds: Math.floor(data.totalSeconds),
        companyGoalSeconds: Math.floor(data.companyGoalSeconds),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      totalSeconds: Math.floor(totalSeconds),
      companyGoalSeconds: Math.floor(companyGoalSeconds),
      goalBreakdown,
      dailyData,
    };
  }

  // Profile-related methods
  async getUserStats(userId: string): Promise<{ totalTodos: number; completedTodos: number; openIssues: number; totalTimeTracked: number; teamsCount: number; }> {
    // Get total todos count
    const [totalTodosResult] = await db
      .select({ count: count() })
      .from(todos)
      .where(eq(todos.assigneeId, userId));
    
    // Get completed todos count
    const [completedTodosResult] = await db
      .select({ count: count() })
      .from(todos)
      .where(and(eq(todos.assigneeId, userId), eq(todos.status, 'completed')));
    
    // Get open issues count
    const [openIssuesResult] = await db
      .select({ count: count() })
      .from(issues)
      .where(and(eq(issues.assigneeId, userId), ne(issues.status, 'resolved')));
    
    // Get total time tracked
    const [totalTimeResult] = await db
      .select({
        totalTime: sql<number>`COALESCE(SUM(CASE 
          WHEN ${timeEntries.isRunning} = false AND ${timeEntries.endTime} IS NOT NULL THEN 
            ${timeEntries.duration}
          WHEN ${timeEntries.isRunning} = true THEN 
            EXTRACT(EPOCH FROM (NOW() - ${timeEntries.startTime}))
          ELSE 0
        END), 0)`.mapWith(Number)
      })
      .from(timeEntries)
      .where(eq(timeEntries.userId, userId));
    
    // Get teams count
    const [teamsCountResult] = await db
      .select({ count: count() })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId));
    
    return {
      totalTodos: totalTodosResult?.count || 0,
      completedTodos: completedTodosResult?.count || 0,
      openIssues: openIssuesResult?.count || 0,
      totalTimeTracked: Math.floor(totalTimeResult?.totalTime || 0),
      teamsCount: teamsCountResult?.count || 0
    };
  }

  async getUserActivity(userId: string): Promise<any[]> {
    const teamActivitiesResults = await db
      .select({
        id: teamActivities.id,
        action: teamActivities.action,
        entityType: teamActivities.entityType,
        entityId: teamActivities.entityId,
        entityTitle: teamActivities.entityTitle,
        details: teamActivities.details,
        createdAt: teamActivities.createdAt,
      })
      .from(teamActivities)
      .where(eq(teamActivities.userId, userId))
      .orderBy(desc(teamActivities.createdAt))
      .limit(50);
    
    const todoActivitiesResults = await db
      .select({
        id: todoActivities.id,
        action: todoActivities.action,
        todoTitle: todos.title,
        createdAt: todoActivities.createdAt,
      })
      .from(todoActivities)
      .innerJoin(todos, eq(todoActivities.todoId, todos.id))
      .where(eq(todoActivities.userId, userId))
      .orderBy(desc(todoActivities.createdAt))
      .limit(50);
    
    // Combine and sort activities
    const allActivities = [
      ...teamActivitiesResults.map(activity => ({
        id: activity.id,
        type: activity.action,
        description: `${activity.action.replace(/_/g, ' ')} ${activity.entityType}: ${activity.entityTitle}`,
        timestamp: activity.createdAt,
        todoTitle: activity.entityType === 'todo' ? activity.entityTitle : undefined,
        issueTitle: activity.entityType === 'issue' ? activity.entityTitle : undefined,
      })),
      ...todoActivitiesResults.map(activity => ({
        id: activity.id,
        type: activity.action,
        description: `${activity.action.replace(/_/g, ' ')} todo`,
        timestamp: activity.createdAt,
        todoTitle: activity.todoTitle,
      }))
    ].sort((a, b) => {
      const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return timeB - timeA;
    });
    
    return allActivities;
  }

  async getUserTodos(userId: string, companyId?: string): Promise<any[]> {
    // Get todos where user is assignee OR creator, filtered by company if provided
    // Include todos without a team (teamId is null) OR todos belonging to the specified company
    const userTodos = await db
      .select({
        id: todos.id,
        title: todos.title,
        description: todos.description,
        status: todos.status,
        priority: todos.priority,
        dueDate: todos.dueDate,
        createdAt: todos.createdAt,
        archived: todos.archived,
        teamId: todos.teamId,
        teamName: teams.name,
        goalId: todos.goalId,
        goalTitle: sql<string | null>`${goals.title}`,
        goalPriority: sql<string | null>`${goals.priority}`,
        recurrenceType: todos.recurrenceType,
        recurrenceInterval: todos.recurrenceInterval,
        isRecurringInstance: todos.isRecurringInstance,
        assigneeId: todos.assigneeId,
        createdBy: todos.createdBy,
        limitlessLifelogId: todos.limitlessLifelogId,
      })
      .from(todos)
      .leftJoin(goals, eq(todos.goalId, goals.id))
      .leftJoin(teams, eq(todos.teamId, teams.id))
      .where(and(
        or(
          eq(todos.assigneeId, userId),
          eq(todos.createdBy, userId)
        ),
        eq(todos.archived, false),
        companyId ? or(isNull(todos.teamId), eq(teams.companyId, companyId)) : undefined
      ))
      .orderBy(desc(todos.createdAt));
    
    return userTodos;
  }

  async getUserAssignedTodos(userId: string, companyId?: string): Promise<any[]> {
    // Get todos where user is the assignee only (not including todos they created for others)
    // This is specifically for My Day Zero "My Todos" widget
    const conditions = [
      eq(todos.assigneeId, userId),
      eq(todos.archived, false)
    ];
    
    // Add company filter if provided (include todos without teams or belonging to specified company)
    if (companyId) {
      conditions.push(or(isNull(todos.teamId), eq(teams.companyId, companyId))!);
    }
    
    const userTodos = await db
      .select({
        id: todos.id,
        title: todos.title,
        description: todos.description,
        status: todos.status,
        priority: todos.priority,
        dueDate: todos.dueDate,
        createdAt: todos.createdAt,
        archived: todos.archived,
        teamId: todos.teamId,
        teamName: teams.name,
        goalId: todos.goalId,
        goalTitle: sql<string | null>`${goals.title}`,
        goalPriority: sql<string | null>`${goals.priority}`,
        recurrenceType: todos.recurrenceType,
        recurrenceInterval: todos.recurrenceInterval,
        isRecurringInstance: todos.isRecurringInstance,
        assigneeId: todos.assigneeId,
        createdBy: todos.createdBy,
        limitlessLifelogId: todos.limitlessLifelogId,
      })
      .from(todos)
      .leftJoin(goals, eq(todos.goalId, goals.id))
      .leftJoin(teams, eq(todos.teamId, teams.id))
      .where(and(...conditions))
      .orderBy(desc(todos.createdAt));
    
    return userTodos;
  }

  // Scorecard methods
  async getScorecardsByTeam(teamId: string): Promise<Scorecard[]> {
    return await db
      .select()
      .from(scorecards)
      .where(eq(scorecards.teamId, teamId))
      .orderBy(desc(scorecards.createdAt));
  }

  async getScorecardsByGoal(goalId: string): Promise<Scorecard[]> {
    return await db
      .select()
      .from(scorecards)
      .where(eq(scorecards.goalId, goalId))
      .orderBy(desc(scorecards.createdAt));
  }

  async getScorecard(id: string): Promise<Scorecard | undefined> {
    const [scorecard] = await db
      .select()
      .from(scorecards)
      .where(eq(scorecards.id, id));
    return scorecard || undefined;
  }

  async createScorecard(scorecard: InsertScorecard, ownerId: string): Promise<Scorecard> {
    const [newScorecard] = await db
      .insert(scorecards)
      .values([{ ...scorecard, ownerId }])
      .returning();
    return newScorecard;
  }

  async updateScorecard(id: string, updates: Partial<Scorecard>): Promise<Scorecard> {
    const [updatedScorecard] = await db
      .update(scorecards)
      .set(updates)
      .where(eq(scorecards.id, id))
      .returning();
    return updatedScorecard;
  }

  async deleteScorecard(id: string): Promise<void> {
    // First delete all related scorecard line item assignments
    await db.delete(scorecardLineItemAssignments).where(eq(scorecardLineItemAssignments.scorecardId, id));
    
    // Manually set scorecard entries to null (disassociate them)
    await db
      .update(scorecardEntries)
      .set({ scorecardId: null })
      .where(eq(scorecardEntries.scorecardId, id));
    
    // Now delete the scorecard itself
    await db.delete(scorecards).where(eq(scorecards.id, id));
  }

  async findOrCreateScorecard(
    teamId: string, 
    period: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual', 
    ownerId: string
  ): Promise<Scorecard> {
    const [existingScorecard] = await db
      .select()
      .from(scorecards)
      .where(
        and(
          eq(scorecards.teamId, teamId),
          eq(scorecards.period, period)
        )
      )
      .limit(1);
    
    if (existingScorecard) {
      return existingScorecard;
    }
    
    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    
    const periodLabel = period.charAt(0).toUpperCase() + period.slice(1);
    const scorecardName = `${team?.name || 'Team'} - ${periodLabel} Scorecard`;
    
    const [newScorecard] = await db
      .insert(scorecards)
      .values({
        name: scorecardName,
        description: `Auto-generated ${periodLabel.toLowerCase()} scorecard for ${team?.name || 'team'}`,
        period,
        teamId,
        ownerId,
        isActive: true
      })
      .returning();
    
    return newScorecard;
  }

  // Scorecard Assignment methods
  async getScorecardAssignments(scorecardId: string): Promise<(ScorecardLineItemAssignment & { lineItem: ScorecardLineItem })[]> {
    const assignments = await db
      .select({
        assignment: scorecardLineItemAssignments,
        lineItem: scorecardLineItems
      })
      .from(scorecardLineItemAssignments)
      .innerJoin(scorecardLineItems, eq(scorecardLineItemAssignments.lineItemId, scorecardLineItems.id))
      .where(eq(scorecardLineItemAssignments.scorecardId, scorecardId))
      .orderBy(scorecardLineItemAssignments.sortOrder);
    
    return assignments.map(({ assignment, lineItem }) => ({
      ...assignment,
      lineItem
    }));
  }

  async createScorecardAssignments(scorecardId: string, lineItemIds: string[]): Promise<ScorecardLineItemAssignment[]> {
    // Get the current max display order for this scorecard
    const existingAssignments = await db
      .select({ maxOrder: sql<number>`COALESCE(MAX(${scorecardLineItemAssignments.sortOrder}), 0)` })
      .from(scorecardLineItemAssignments)
      .where(eq(scorecardLineItemAssignments.scorecardId, scorecardId));
    
    const startOrder = (existingAssignments[0]?.maxOrder || 0) + 1;
    
    const newAssignments = lineItemIds.map((lineItemId, index) => ({
      scorecardId,
      lineItemId,
      sortOrder: startOrder + index
    }));
    
    const insertedAssignments = await db
      .insert(scorecardLineItemAssignments)
      .values(newAssignments)
      .returning();
    
    return insertedAssignments;
  }

  async deleteScorecardAssignment(id: string): Promise<void> {
    await db.delete(scorecardLineItemAssignments).where(eq(scorecardLineItemAssignments.id, id));
  }

  async updateScorecardAssignment(id: string, updates: Partial<ScorecardLineItemAssignment>): Promise<ScorecardLineItemAssignment> {
    const [updatedAssignment] = await db
      .update(scorecardLineItemAssignments)
      .set(updates)
      .where(eq(scorecardLineItemAssignments.id, id))
      .returning();
    return updatedAssignment;
  }

  // Scorecard Line Item methods
  async getScorecardLineItemsByOwner(ownerId: string): Promise<ScorecardLineItem[]> {
    return await db
      .select()
      .from(scorecardLineItems)
      .where(eq(scorecardLineItems.ownerId, ownerId))
      .orderBy(desc(scorecardLineItems.createdAt));
  }

  async getScorecardLineItemsByTeam(teamId: string): Promise<(ScorecardLineItem & { owner?: { id: string; name: string | null } })[]> {
    const results = await db
      .select({
        lineItem: scorecardLineItems,
        owner: {
          id: users.id,
          name: users.name,
        },
      })
      .from(scorecardLineItems)
      .leftJoin(users, eq(scorecardLineItems.ownerId, users.id))
      .where(eq(scorecardLineItems.teamId, teamId))
      .orderBy(desc(scorecardLineItems.createdAt));
    
    return results.map(r => ({
      ...r.lineItem,
      owner: r.owner || undefined,
    }));
  }

  async getScorecardLineItemById(id: string): Promise<ScorecardLineItem | undefined> {
    const [lineItem] = await db
      .select()
      .from(scorecardLineItems)
      .where(eq(scorecardLineItems.id, id))
      .limit(1);
    return lineItem;
  }

  async getScorecardLineItemsWithLatestEntries(ownerId: string, companyId?: string): Promise<(ScorecardLineItem & { latestEntry?: ScorecardEntry; owner?: { id: string; name: string; email: string }; scorecardIds?: string[] })[]> {
    // Get all line items with owner information, filtered by company if provided
    let lineItemsWithOwner;
    
    if (companyId) {
      // Filter by company - include items where teamId is null OR team belongs to the company
      lineItemsWithOwner = await db
        .select({
          lineItem: scorecardLineItems,
          owner: {
            id: users.id,
            name: users.name,
            email: users.username,
          },
        })
        .from(scorecardLineItems)
        .leftJoin(users, eq(scorecardLineItems.ownerId, users.id))
        .leftJoin(teams, eq(scorecardLineItems.teamId, teams.id))
        .where(and(
          eq(scorecardLineItems.ownerId, ownerId),
          or(
            isNull(scorecardLineItems.teamId),
            eq(teams.companyId, companyId)
          )
        ))
        .orderBy(desc(scorecardLineItems.createdAt));
    } else {
      // Fallback without company filter
      lineItemsWithOwner = await db
        .select({
          lineItem: scorecardLineItems,
          owner: {
            id: users.id,
            name: users.name,
            email: users.username,
          },
        })
        .from(scorecardLineItems)
        .leftJoin(users, eq(scorecardLineItems.ownerId, users.id))
        .where(eq(scorecardLineItems.ownerId, ownerId))
        .orderBy(desc(scorecardLineItems.createdAt));
    }
    
    // For each line item, get the latest entry and scorecard assignments
    const lineItemsWithEntries = await Promise.all(
      lineItemsWithOwner.map(async ({ lineItem, owner }) => {
        const latestEntry = await db
          .select()
          .from(scorecardEntries)
          .where(eq(scorecardEntries.lineItemId, lineItem.id))
          .orderBy(desc(scorecardEntries.createdAt))
          .limit(1)
          .then(entries => entries[0] || null);
        
        // Get all scorecard assignments for this line item
        const assignments = await db
          .select({ scorecardId: scorecardLineItemAssignments.scorecardId })
          .from(scorecardLineItemAssignments)
          .where(eq(scorecardLineItemAssignments.lineItemId, lineItem.id));
        
        return {
          ...lineItem,
          latestEntry: latestEntry || undefined,
          owner: owner || undefined,
          scorecardIds: assignments.map(a => a.scorecardId),
        };
      })
    );
    
    return lineItemsWithEntries;
  }

  async getCompanyScorecardLineItemsWithLatestEntries(companyId: string): Promise<(ScorecardLineItem & { latestEntry?: ScorecardEntry; owner?: { id: string; name: string; email: string }; scorecardIds?: string[] })[]> {
    // Get all line items for company - include items where teamId is null OR team belongs to the company
    // Also include items owned by users in the company (via user_companies junction)
    const companyTeamIds = await db
      .select({ id: teams.id })
      .from(teams)
      .where(eq(teams.companyId, companyId));
    
    const teamIds = companyTeamIds.map(t => t.id);
    
    // Get users in this company
    const companyUserIds = await db
      .select({ userId: userCompanies.userId })
      .from(userCompanies)
      .where(eq(userCompanies.companyId, companyId));
    
    const userIds = companyUserIds.map(u => u.userId);
    
    // If no teams and no users found, return empty array
    if (teamIds.length === 0 && userIds.length === 0) {
      return [];
    }
    
    // Build conditions for line items that belong to this company
    const conditions = [];
    if (teamIds.length > 0) {
      conditions.push(inArray(scorecardLineItems.teamId, teamIds));
    }
    if (userIds.length > 0) {
      conditions.push(inArray(scorecardLineItems.ownerId, userIds));
    }
    
    const lineItemsWithOwner = await db
      .select({
        lineItem: scorecardLineItems,
        owner: {
          id: users.id,
          name: users.name,
          email: users.username,
        },
        teamName: teams.name,
      })
      .from(scorecardLineItems)
      .leftJoin(users, eq(scorecardLineItems.ownerId, users.id))
      .leftJoin(teams, eq(scorecardLineItems.teamId, teams.id))
      .where(or(...conditions))
      .orderBy(desc(scorecardLineItems.createdAt));
    
    // For each line item, get the latest entry and scorecard assignments
    const lineItemsWithEntries = await Promise.all(
      lineItemsWithOwner.map(async ({ lineItem, owner, teamName }) => {
        const latestEntry = await db
          .select()
          .from(scorecardEntries)
          .where(eq(scorecardEntries.lineItemId, lineItem.id))
          .orderBy(desc(scorecardEntries.createdAt))
          .limit(1)
          .then(entries => entries[0] || null);
        
        // Get all scorecard assignments for this line item
        const assignments = await db
          .select({ scorecardId: scorecardLineItemAssignments.scorecardId })
          .from(scorecardLineItemAssignments)
          .where(eq(scorecardLineItemAssignments.lineItemId, lineItem.id));
        
        return {
          ...lineItem,
          latestEntry: latestEntry || undefined,
          owner: owner || undefined,
          scorecardIds: assignments.map(a => a.scorecardId),
          teamName: teamName || undefined,
        };
      })
    );
    
    return lineItemsWithEntries;
  }

  async createScorecardLineItem(lineItem: InsertScorecardLineItem, ownerId: string): Promise<ScorecardLineItem> {
    const [newLineItem] = await db
      .insert(scorecardLineItems)
      .values([{ ...lineItem, ownerId }])
      .returning();
    return newLineItem;
  }

  async updateScorecardLineItem(id: string, updates: Partial<ScorecardLineItem>): Promise<ScorecardLineItem> {
    const [updatedLineItem] = await db
      .update(scorecardLineItems)
      .set(updates)
      .where(eq(scorecardLineItems.id, id))
      .returning();
    return updatedLineItem;
  }

  async deleteScorecardLineItem(id: string): Promise<void> {
    // First delete all entries (actual data) that reference this line item
    await db.delete(scorecardEntries).where(eq(scorecardEntries.lineItemId, id));
    
    // Then delete all assignments that reference this line item
    await db.delete(scorecardLineItemAssignments).where(eq(scorecardLineItemAssignments.lineItemId, id));
    
    // Finally delete the line item itself
    await db.delete(scorecardLineItems).where(eq(scorecardLineItems.id, id));
  }

  async eraseAllScorecardsAndMeasurables(
    companyId: string
  ): Promise<{ entriesDeleted: number; assignmentsDeleted: number; scorecardsDeleted: number; lineItemsDeleted: number }> {
    return await db.transaction(async (tx) => {
      // Get all teams for the company to scope deletion properly
      const companyTeams = await tx
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.companyId, companyId));
      
      const teamIds = companyTeams.map(t => t.id);
      
      // If no teams found, return zero counts
      if (teamIds.length === 0) {
        return { entriesDeleted: 0, assignmentsDeleted: 0, scorecardsDeleted: 0, lineItemsDeleted: 0 };
      }
      
      // Get all scorecards for these teams
      const companyScorecardsResult = await tx
        .select({ id: scorecards.id })
        .from(scorecards)
        .where(inArray(scorecards.teamId, teamIds));
      
      const scorecardIds = companyScorecardsResult.map(s => s.id);
      
      // Step 1: Delete all scorecard entries
      let entriesDeleted = 0;
      if (scorecardIds.length > 0) {
        const deletedEntries = await tx
          .delete(scorecardEntries)
          .where(inArray(scorecardEntries.scorecardId, scorecardIds))
          .returning();
        entriesDeleted = deletedEntries.length;
      }
      
      // Step 2: Delete all scorecard assignments
      let assignmentsDeleted = 0;
      if (scorecardIds.length > 0) {
        const deletedAssignments = await tx
          .delete(scorecardLineItemAssignments)
          .where(inArray(scorecardLineItemAssignments.scorecardId, scorecardIds))
          .returning();
        assignmentsDeleted = deletedAssignments.length;
      }
      
      // Step 3: Delete all scorecards
      let scorecardsDeleted = 0;
      if (scorecardIds.length > 0) {
        const deletedScorecards = await tx
          .delete(scorecards)
          .where(inArray(scorecards.id, scorecardIds))
          .returning();
        scorecardsDeleted = deletedScorecards.length;
      }
      
      // Step 4: Get all line items for the company's teams
      const companyLineItemsResult = await tx
        .select({ id: scorecardLineItems.id })
        .from(scorecardLineItems)
        .where(
          or(
            inArray(scorecardLineItems.teamId, teamIds),
            isNull(scorecardLineItems.teamId) // Include team-less items if they were created by company users
          )
        );
      
      const lineItemIds = companyLineItemsResult.map(li => li.id);
      
      // Delete remaining entries for these line items (orphaned entries)
      if (lineItemIds.length > 0) {
        await tx
          .delete(scorecardEntries)
          .where(inArray(scorecardEntries.lineItemId, lineItemIds));
      }
      
      // Delete remaining assignments for these line items (orphaned assignments)
      if (lineItemIds.length > 0) {
        await tx
          .delete(scorecardLineItemAssignments)
          .where(inArray(scorecardLineItemAssignments.lineItemId, lineItemIds));
      }
      
      // Step 5: Delete all line items (measurables)
      let lineItemsDeleted = 0;
      if (lineItemIds.length > 0) {
        const deletedLineItems = await tx
          .delete(scorecardLineItems)
          .where(inArray(scorecardLineItems.id, lineItemIds))
          .returning();
        lineItemsDeleted = deletedLineItems.length;
      }
      
      return {
        entriesDeleted,
        assignmentsDeleted,
        scorecardsDeleted,
        lineItemsDeleted
      };
    });
  }

  // Pulse Metric methods
  async createPulseMetric(
    baseData: { 
      title: string; 
      description?: string; 
      teamId?: string;
      unitType?: string; 
      goalValue?: string; 
      orientationRule?: string 
    }, 
    ownerId: string
  ): Promise<ScorecardLineItem[]> {
    const pulseGroupId = crypto.randomUUID();
    const periods: ('daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual')[] = 
      ['daily', 'weekly', 'monthly', 'quarterly', 'annual'];
    
    // Calculate period-specific goals based on daily goal (using working days)
    const calculatePeriodGoal = (dailyGoal: string | undefined, period: string): string | undefined => {
      if (!dailyGoal) return undefined;
      
      const dailyGoalNum = parseFloat(dailyGoal);
      if (isNaN(dailyGoalNum)) return dailyGoal;
      
      switch (period) {
        case 'daily':
          return dailyGoal;
        case 'weekly':
          return (dailyGoalNum * 5).toString(); // 5 working days per week
        case 'monthly':
          return (dailyGoalNum * 20).toString(); // 20 working days per month
        case 'quarterly':
          return (dailyGoalNum * 60).toString(); // 60 working days per quarter (3 months × 20)
        case 'annual':
          return (dailyGoalNum * 250).toString(); // 250 working days per year (50 weeks × 5)
        default:
          return dailyGoal;
      }
    };
    
    const lineItemsToCreate = periods.map(period => ({
      title: `${baseData.title} (${period.charAt(0).toUpperCase() + period.slice(1)})`,
      description: baseData.description,
      teamId: baseData.teamId || null,
      ownerId,
      periodInterval: period,
      unitType: (baseData.unitType as any) || 'number',
      orientationRule: (baseData.orientationRule as any) || 'greater_than_or_equal',
      goalValue: calculatePeriodGoal(baseData.goalValue, period),
      showTotal: true,
      showAverage: true,
      showGoal: !!baseData.goalValue,
      isActive: true,
      pulseGroupId,
      isPulse: true,
      isEditable: period === 'daily', // Only daily is editable
    }));

    const createdLineItems = await db
      .insert(scorecardLineItems)
      .values(lineItemsToCreate)
      .returning();

    if (baseData.teamId) {
      for (const lineItem of createdLineItems) {
        const scorecard = await this.findOrCreateScorecard(
          baseData.teamId,
          lineItem.periodInterval as 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual',
          ownerId
        );
        
        await this.createScorecardAssignments(scorecard.id, [lineItem.id]);
      }
    }

    return createdLineItems;
  }

  async getPulseMetricGroup(pulseGroupId: string): Promise<ScorecardLineItem[]> {
    return await db
      .select()
      .from(scorecardLineItems)
      .where(eq(scorecardLineItems.pulseGroupId, pulseGroupId))
      .orderBy(
        sql`CASE ${scorecardLineItems.periodInterval}
          WHEN 'daily' THEN 1
          WHEN 'weekly' THEN 2
          WHEN 'monthly' THEN 3
          WHEN 'quarterly' THEN 4
          WHEN 'annual' THEN 5
        END`
      );
  }

  async updatePulseRollups(pulseGroupId: string, date: Date): Promise<void> {
    // Get all line items in the pulse group
    const pulseLineItems = await this.getPulseMetricGroup(pulseGroupId);
    
    if (pulseLineItems.length === 0) {
      return;
    }

    // Find the daily line item
    const dailyLineItem = pulseLineItems.find(item => item.periodInterval === 'daily');
    if (!dailyLineItem) {
      return;
    }

    // For each non-daily period, calculate the rollup
    for (const lineItem of pulseLineItems) {
      if (lineItem.periodInterval === 'daily') continue;

      const { periodStart, periodEnd } = getPeriodBounds(date, lineItem.periodInterval);
      
      // Get all daily entries within this period
      const dailyEntries = await db
        .select()
        .from(scorecardEntries)
        .where(
          and(
            eq(scorecardEntries.lineItemId, dailyLineItem.id),
            gte(scorecardEntries.periodStart, periodStart),
            lte(scorecardEntries.periodEnd, periodEnd)
          )
        );

      // Calculate the sum of daily values
      const totalValue = dailyEntries.reduce((sum, entry) => {
        const value = parseFloat(entry.value || '0');
        return sum + (isNaN(value) ? 0 : value);
      }, 0);

      // Check if an entry already exists for this period
      const existingEntry = await db
        .select()
        .from(scorecardEntries)
        .where(
          and(
            eq(scorecardEntries.lineItemId, lineItem.id),
            eq(scorecardEntries.periodStart, periodStart)
          )
        )
        .limit(1);

      const entryData = {
        value: totalValue.toString(),
        periodStart,
        periodEnd,
      };

      if (existingEntry.length > 0) {
        // Update existing entry
        await db
          .update(scorecardEntries)
          .set(entryData)
          .where(eq(scorecardEntries.id, existingEntry[0].id));
      } else {
        // Create new entry - we need to find a scorecard assignment for this line item
        const assignments = await db
          .select()
          .from(scorecardLineItemAssignments)
          .where(eq(scorecardLineItemAssignments.lineItemId, lineItem.id))
          .limit(1);

        if (assignments.length > 0) {
          await db
            .insert(scorecardEntries)
            .values({
              scorecardId: assignments[0].scorecardId,
              lineItemId: lineItem.id,
              createdBy: lineItem.ownerId,
              ...entryData,
            });
        }
      }
    }
  }

  // Scorecard Entry methods
  async getScorecardEntries(scorecardId: string, lineItemId?: string, startDate?: Date, endDate?: Date): Promise<ScorecardEntry[]> {
    let query = db
      .select()
      .from(scorecardEntries)
      .where(eq(scorecardEntries.scorecardId, scorecardId));
    
    // Add optional filters
    const conditions = [eq(scorecardEntries.scorecardId, scorecardId)];
    
    if (lineItemId) {
      conditions.push(eq(scorecardEntries.lineItemId, lineItemId));
    }
    
    if (startDate) {
      conditions.push(gte(scorecardEntries.periodStart, startDate));
    }
    
    if (endDate) {
      conditions.push(lte(scorecardEntries.periodEnd, endDate));
    }
    
    return await db
      .select()
      .from(scorecardEntries)
      .where(and(...conditions))
      .orderBy(desc(scorecardEntries.periodStart));
  }

  async getEntriesByLineItem(lineItemId: string, startDate?: Date, endDate?: Date): Promise<ScorecardEntry[]> {
    const conditions = [eq(scorecardEntries.lineItemId, lineItemId)];
    
    if (startDate) {
      conditions.push(gte(scorecardEntries.periodStart, startDate));
    }
    
    if (endDate) {
      conditions.push(lte(scorecardEntries.periodEnd, endDate));
    }
    
    return await db
      .select()
      .from(scorecardEntries)
      .where(and(...conditions))
      .orderBy(desc(scorecardEntries.periodStart));
  }

  async getEntriesByLineItemIds(lineItemIds: string[], startDate?: Date, endDate?: Date): Promise<ScorecardEntry[]> {
    if (lineItemIds.length === 0) {
      return [];
    }
    
    const conditions: any[] = [inArray(scorecardEntries.lineItemId, lineItemIds)];
    
    if (startDate) {
      conditions.push(gte(scorecardEntries.periodStart, startDate));
    }
    
    if (endDate) {
      conditions.push(lte(scorecardEntries.periodEnd, endDate));
    }
    
    return await db
      .select()
      .from(scorecardEntries)
      .where(and(...conditions))
      .orderBy(desc(scorecardEntries.periodStart));
  }

  async getUnassignedEntriesByLineItemIds(lineItemIds: string[], startDate?: Date, endDate?: Date): Promise<ScorecardEntry[]> {
    if (lineItemIds.length === 0) {
      return [];
    }
    
    // Query entries where scorecardId is null and lineItemId is in the list
    const conditions: any[] = [
      inArray(scorecardEntries.lineItemId, lineItemIds),
      isNull(scorecardEntries.scorecardId)
    ];
    
    if (startDate) {
      conditions.push(gte(scorecardEntries.periodStart, startDate));
    }
    
    if (endDate) {
      conditions.push(lte(scorecardEntries.periodEnd, endDate));
    }
    
    return await db
      .select()
      .from(scorecardEntries)
      .where(and(...conditions))
      .orderBy(desc(scorecardEntries.periodStart));
  }

  async createScorecardEntry(entry: InsertScorecardEntry, createdBy: string): Promise<ScorecardEntry> {
    const [newEntry] = await db
      .insert(scorecardEntries)
      .values([{ ...entry, createdBy }])
      .returning();
    return newEntry;
  }

  async updateScorecardEntry(id: string, updates: Partial<ScorecardEntry>, userId?: string): Promise<ScorecardEntry> {
    // If userId is provided, check permissions
    if (userId) {
      const entryData = await db
        .select({
          id: scorecardEntries.id,
          scorecardId: scorecardEntries.scorecardId,
          lineItemId: scorecardEntries.lineItemId,
          ownerId: scorecardLineItems.ownerId
        })
        .from(scorecardEntries)
        .innerJoin(scorecardLineItems, eq(scorecardEntries.lineItemId, scorecardLineItems.id))
        .where(eq(scorecardEntries.id, id))
        .limit(1);
      
      if (entryData.length === 0) {
        throw new Error('Scorecard entry not found');
      }
      
      const entry = entryData[0];
      const ownsLineItem = entry.ownerId === userId;
      
      // Check if user is a team member of the scorecard's team
      const scorecard = await db
        .select()
        .from(scorecards)
        .where(eq(scorecards.id, entry.scorecardId))
        .limit(1);
      
      if (scorecard.length === 0) {
        throw new Error('Scorecard not found');
      }
      
      const scorecardTeamId = scorecard[0].teamId;
      
      const teamMembership = await db
        .select()
        .from(teamMembers)
        .where(and(
          eq(teamMembers.teamId, scorecardTeamId),
          eq(teamMembers.userId, userId)
        ))
        .limit(1);
      
      const isTeamMember = teamMembership.length > 0;
      
      // Allow access if user owns the line item OR is a team member
      if (!ownsLineItem && !isTeamMember) {
        throw new Error('Permission denied: You can only edit entries for measurables you own or for your team\'s scorecards');
      }
    }
    
    const [updatedEntry] = await db
      .update(scorecardEntries)
      .set(updates)
      .where(eq(scorecardEntries.id, id))
      .returning();
    return updatedEntry;
  }

  async deleteScorecardEntry(id: string): Promise<void> {
    await db.delete(scorecardEntries).where(eq(scorecardEntries.id, id));
  }

  // Get unassigned scorecard entries for a team (scorecardId is null)
  async getUnassignedScorecardEntries(teamId: string): Promise<(ScorecardEntry & { lineItem: ScorecardLineItem })[]> {
    const entries = await db
      .select({
        entry: scorecardEntries,
        lineItem: scorecardLineItems
      })
      .from(scorecardEntries)
      .innerJoin(scorecardLineItems, eq(scorecardEntries.lineItemId, scorecardLineItems.id))
      .innerJoin(teamMembers, eq(scorecardLineItems.ownerId, teamMembers.userId))
      .where(
        and(
          isNull(scorecardEntries.scorecardId),
          eq(teamMembers.teamId, teamId)
        )
      )
      .orderBy(desc(scorecardEntries.createdAt));
    
    return entries.map(({ entry, lineItem }) => ({
      ...entry,
      lineItem
    }));
  }

  // Reassign entries to a new scorecard
  async reassignScorecardEntries(entryIds: string[], newScorecardId: string): Promise<void> {
    await db
      .update(scorecardEntries)
      .set({ scorecardId: newScorecardId })
      .where(inArray(scorecardEntries.id, entryIds));
  }

  async upsertScorecardEntry(entry: InsertScorecardEntry, userId: string): Promise<ScorecardEntry> {
    // Check user has permission first
    const lineItems = await db
      .select()
      .from(scorecardLineItems)
      .where(eq(scorecardLineItems.id, entry.lineItemId));
    
    if (lineItems.length === 0) {
      throw new Error('Line item not found');
    }
    
    const lineItem = lineItems[0];
    
    // Handle personal metrics (no scorecard) vs. scorecard-specific entries
    if (entry.scorecardId) {
      // Check if user owns this line item OR is a team member of the scorecard's team
      const scorecard = await db
        .select()
        .from(scorecards)
        .where(eq(scorecards.id, entry.scorecardId))
        .limit(1);
      
      if (scorecard.length === 0) {
        throw new Error('Scorecard not found');
      }
      
      const scorecardTeamId = scorecard[0].teamId;
      
      // Check if user is a team member of the scorecard's team
      const teamMembership = await db
        .select()
        .from(teamMembers)
        .where(and(
          eq(teamMembers.teamId, scorecardTeamId),
          eq(teamMembers.userId, userId)
        ))
        .limit(1);
      
      const isTeamMember = teamMembership.length > 0;
      const ownsLineItem = lineItem.ownerId === userId;
      
      // Allow access if user owns the line item OR is a team member
      if (!ownsLineItem && !isTeamMember) {
        throw new Error('Permission denied: You can only edit entries for measurables you own or for your team\'s scorecards');
      }
    } else {
      // For personal metrics (no scorecard), user must own the line item
      if (lineItem.ownerId !== userId) {
        throw new Error('Permission denied: You can only edit entries for measurables you own');
      }
    }
    
    // Normalize the period dates to UTC midnight for consistent comparison
    const periodStart = new Date(entry.periodStart);
    const periodEnd = new Date(entry.periodEnd);
    
    // Create normalized UTC date strings for database comparison
    const normalizedStartDate = `${periodStart.getUTCFullYear()}-${String(periodStart.getUTCMonth() + 1).padStart(2, '0')}-${String(periodStart.getUTCDate()).padStart(2, '0')}`;
    
    // Query for existing entry matching lineItemId and periodStart date
    // Use database-level date truncation for reliable matching
    // Match ANY entry for this lineItem + date, regardless of scorecardId
    const existingEntries = await db
      .select()
      .from(scorecardEntries)
      .where(
        and(
          eq(scorecardEntries.lineItemId, entry.lineItemId),
          sql`DATE(${scorecardEntries.periodStart}) = ${normalizedStartDate}`
        )
      )
      .limit(1);
    
    let result: ScorecardEntry;
    
    if (existingEntries.length > 0) {
      // Update existing entry - preserve original scorecardId, just update value
      const [updated] = await db
        .update(scorecardEntries)
        .set({ value: entry.value, updatedAt: new Date() })
        .where(eq(scorecardEntries.id, existingEntries[0].id))
        .returning();
      result = updated;
    } else {
      // Create new entry - preserve the scorecardId from the request for provenance
      const [newEntry] = await db
        .insert(scorecardEntries)
        .values({
          lineItemId: entry.lineItemId,
          periodStart: entry.periodStart,
          periodEnd: entry.periodEnd,
          value: entry.value,
          scorecardId: entry.scorecardId || null,
          createdBy: userId
        })
        .returning();
      result = newEntry;
    }
    
    // If this is a daily Pulse metric, calculate rollups
    if (lineItem.isPulse && lineItem.periodInterval === 'daily') {
      await this.calculatePulseMetricRollups(entry.lineItemId, periodStart, userId);
    }
    
    return result;
  }

  // Calculate and update rollup entries for Pulse metrics
  async calculatePulseMetricRollups(lineItemId: string, dailyEntryDate: Date, userId: string): Promise<void> {
    // Check if this is a daily Pulse metric
    const lineItem = await db
      .select()
      .from(scorecardLineItems)
      .where(eq(scorecardLineItems.id, lineItemId))
      .limit(1);
    
    if (lineItem.length === 0 || !lineItem[0].isPulse || lineItem[0].periodInterval !== 'daily') {
      return; // Not a daily Pulse metric, skip rollup
    }
    
    const pulseMetric = lineItem[0];
    const pulseGroupId = pulseMetric.pulseGroupId;
    
    if (!pulseGroupId) {
      return; // No pulse group, skip rollup
    }
    
    // Get the scorecard ID from a recent entry (to maintain consistency)
    const recentEntry = await db
      .select()
      .from(scorecardEntries)
      .where(eq(scorecardEntries.lineItemId, lineItemId))
      .limit(1);
    
    const scorecardId = recentEntry.length > 0 ? recentEntry[0].scorecardId : null;
    
    // Get all line items in this pulse group
    const pulseLineItems = await db
      .select()
      .from(scorecardLineItems)
      .where(eq(scorecardLineItems.pulseGroupId, pulseGroupId));
    
    // Find the line items for each period
    const weeklyLineItem = pulseLineItems.find(li => li.periodInterval === 'weekly');
    const monthlyLineItem = pulseLineItems.find(li => li.periodInterval === 'monthly');
    const quarterlyLineItem = pulseLineItems.find(li => li.periodInterval === 'quarterly');
    const annualLineItem = pulseLineItems.find(li => li.periodInterval === 'annual');
    
    // Define rollup periods with their corresponding line items
    const rollupPeriods: Array<{
      type: 'weekly' | 'monthly' | 'quarterly' | 'annual';
      lineItem: typeof weeklyLineItem;
      startDate: Date;
      endDate: Date;
    }> = [
      {
        type: 'weekly',
        lineItem: weeklyLineItem,
        startDate: startOfWeek(dailyEntryDate, { weekStartsOn: 1 }), // Monday
        endDate: endOfWeek(dailyEntryDate, { weekStartsOn: 1 })
      },
      {
        type: 'monthly',
        lineItem: monthlyLineItem,
        startDate: startOfMonth(dailyEntryDate),
        endDate: endOfMonth(dailyEntryDate)
      },
      {
        type: 'quarterly',
        lineItem: quarterlyLineItem,
        startDate: startOfQuarter(dailyEntryDate),
        endDate: endOfQuarter(dailyEntryDate)
      },
      {
        type: 'annual',
        lineItem: annualLineItem,
        startDate: startOfYear(dailyEntryDate),
        endDate: endOfYear(dailyEntryDate)
      }
    ];
    
    // Process each rollup period
    for (const period of rollupPeriods) {
      if (!period.lineItem) {
        continue; // Skip if no line item for this period
      }
      
      // Get all daily entries in this period
      const allEntries = await db
        .select()
        .from(scorecardEntries)
        .where(
          and(
            eq(scorecardEntries.lineItemId, lineItemId),
            gte(scorecardEntries.periodStart, period.startDate),
            lte(scorecardEntries.periodEnd, period.endDate),
            scorecardId ? eq(scorecardEntries.scorecardId, scorecardId) : isNull(scorecardEntries.scorecardId)
          )
        );
      
      // Filter to only true daily entries (where periodStart and periodEnd are on the same day)
      const dailyEntries = allEntries.filter(entry => {
        const start = new Date(entry.periodStart);
        const end = new Date(entry.periodEnd);
        // Check if both dates are on the same day (daily entries only)
        return start.toDateString() === end.toDateString();
      });
      
      // Calculate sum of daily values
      const totalValue = dailyEntries.reduce((sum, entry) => {
        const value = parseFloat(entry.value || '0');
        return sum + (isNaN(value) ? 0 : value);
      }, 0);
      
      // Create or update the rollup entry for the appropriate line item
      const rollupEntry: InsertScorecardEntry = {
        lineItemId: period.lineItem.id,
        scorecardId: scorecardId,
        periodStart: period.startDate,
        periodEnd: period.endDate,
        value: totalValue.toString()
      };
      
      // Check if rollup entry already exists for this specific line item
      const whereConditions = scorecardId
        ? and(
            eq(scorecardEntries.lineItemId, period.lineItem.id),
            eq(scorecardEntries.scorecardId, scorecardId)
          )
        : and(
            eq(scorecardEntries.lineItemId, period.lineItem.id),
            isNull(scorecardEntries.scorecardId)
          );
      
      const existingRollupEntries = await db
        .select()
        .from(scorecardEntries)
        .where(whereConditions);
      
      // Find matching rollup entry by date
      const existingRollup = existingRollupEntries.find(e => {
        const entryStart = new Date(e.periodStart);
        const entryEnd = new Date(e.periodEnd);
        return entryStart.toDateString() === period.startDate.toDateString() &&
               entryEnd.toDateString() === period.endDate.toDateString();
      });
      
      if (existingRollup) {
        // Update existing rollup
        await db
          .update(scorecardEntries)
          .set({ value: rollupEntry.value, updatedAt: new Date() })
          .where(eq(scorecardEntries.id, existingRollup.id));
      } else {
        // Create new rollup entry
        await db
          .insert(scorecardEntries)
          .values({
            ...rollupEntry,
            createdBy: userId
          });
      }
    }
  }

  // Headline methods
  // Build per-team status map for a set of headlines.
  // For each headline's teamIds, look up the headline_team_status row; if missing
  // (legacy data), fall back to the legacy headlines.status value.
  private async buildHeadlineTeamStatuses(
    headlineList: Pick<Headline, 'id' | 'teamIds' | 'status'>[]
  ): Promise<Map<string, Record<string, 'active' | 'done' | 'archived'>>> {
    const map = new Map<string, Record<string, 'active' | 'done' | 'archived'>>();
    if (headlineList.length === 0) return map;
    const ids = headlineList.map(h => h.id);
    const rows = await db
      .select()
      .from(headlineTeamStatus)
      .where(inArray(headlineTeamStatus.headlineId, ids));
    const byHeadline = new Map<string, Map<string, string>>();
    for (const r of rows) {
      let inner = byHeadline.get(r.headlineId);
      if (!inner) { inner = new Map(); byHeadline.set(r.headlineId, inner); }
      inner.set(r.teamId, r.status);
    }
    for (const h of headlineList) {
      const statuses: Record<string, 'active' | 'done' | 'archived'> = {};
      const inner = byHeadline.get(h.id);
      for (const teamId of h.teamIds ?? []) {
        const s = inner?.get(teamId) || (h.status as any) || 'active';
        statuses[teamId] = (['active', 'done', 'archived'].includes(s) ? s : 'active') as any;
      }
      map.set(h.id, statuses);
    }
    return map;
  }

  async getHeadlines(teamIds: string[], includeArchived: boolean = false): Promise<(Omit<Headline, 'createdBy'> & { createdBy: Pick<User, 'id' | 'name'>; teamStatuses: Record<string, 'active' | 'done' | 'archived'> })[]> {
    if (teamIds.length === 0) return [];

    const result = await db
      .select({
        headline: headlines,
        createdBy: { id: users.id, name: users.name }
      })
      .from(headlines)
      .innerJoin(users, eq(headlines.createdBy, users.id))
      .where(
        sql`${headlines.teamIds} && ARRAY[${sql.join(teamIds.map(id => sql`${id}`), sql`, `)}]::text[]`
      )
      .orderBy(desc(headlines.createdAt));

    const statusMap = await this.buildHeadlineTeamStatuses(result.map(r => r.headline));
    const teamIdSet = new Set(teamIds);

    const enriched = result.map(r => ({
      id: r.headline.id,
      title: r.headline.title,
      description: r.headline.description,
      teamIds: r.headline.teamIds,
      status: r.headline.status,
      createdAt: r.headline.createdAt,
      updatedAt: r.headline.updatedAt,
      createdBy: r.createdBy,
      teamStatuses: statusMap.get(r.headline.id) ?? {},
    }));

    if (includeArchived) return enriched;

    // Default lists show only headlines that are still active for at least one
    // of the queried teams. Done-only or archived-everywhere headlines are
    // excluded (callers pass includeArchived=true when they want history).
    return enriched.filter(h => {
      const relevant = (h.teamIds ?? []).filter(tid => teamIdSet.has(tid));
      if (relevant.length === 0) return false;
      return relevant.some(tid => (h.teamStatuses[tid] ?? 'active') === 'active');
    });
  }

  async getHeadlinesByUser(userId: string, includeArchived: boolean = false): Promise<(Omit<Headline, 'createdBy'> & { createdBy: Pick<User, 'id' | 'name'>; teamStatuses: Record<string, 'active' | 'done' | 'archived'> })[]> {
    const result = await db
      .select({
        headline: headlines,
        createdBy: { id: users.id, name: users.name }
      })
      .from(headlines)
      .innerJoin(users, eq(headlines.createdBy, users.id))
      .where(eq(headlines.createdBy, userId))
      .orderBy(desc(headlines.createdAt));

    const statusMap = await this.buildHeadlineTeamStatuses(result.map(r => r.headline));

    const enriched = result.map(r => ({
      id: r.headline.id,
      title: r.headline.title,
      description: r.headline.description,
      teamIds: r.headline.teamIds,
      status: r.headline.status,
      createdAt: r.headline.createdAt,
      updatedAt: r.headline.updatedAt,
      createdBy: r.createdBy,
      teamStatuses: statusMap.get(r.headline.id) ?? {},
    }));

    if (includeArchived) return enriched;

    // Default My Headlines list shows only headlines still active for at least
    // one team. Done-only or archived-everywhere headlines drop out (callers
    // pass includeArchived=true to see the full history).
    return enriched.filter(h => {
      const all = (h.teamIds ?? []);
      if (all.length === 0) return false;
      return all.some(tid => (h.teamStatuses[tid] ?? 'active') === 'active');
    });
  }

  async createHeadline(headline: InsertHeadline, userId?: string): Promise<Headline> {
    const [newHeadline] = await db
      .insert(headlines)
      .values({
        ...headline,
        createdBy: userId || ''
      })
      .returning();

    // Seed per-team status rows for every team this headline was posted to.
    const initialStatus = (newHeadline.status as any) || 'active';
    if (newHeadline.teamIds && newHeadline.teamIds.length > 0) {
      const rows = newHeadline.teamIds.map(teamId => ({
        headlineId: newHeadline.id,
        teamId,
        status: initialStatus,
      }));
      await db.insert(headlineTeamStatus).values(rows).onConflictDoNothing();
    }

    return newHeadline;
  }

  async updateHeadline(id: string, updates: Partial<Headline>): Promise<Headline> {
    const existing = await db.select().from(headlines).where(eq(headlines.id, id)).limit(1);
    const prevTeamIds = existing[0]?.teamIds ?? [];

    const [updatedHeadline] = await db
      .update(headlines)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(headlines.id, id))
      .returning();

    // If teamIds changed, keep per-team status rows in sync.
    if (updates.teamIds !== undefined) {
      const newTeamIds = updatedHeadline.teamIds ?? [];
      const added = newTeamIds.filter(t => !prevTeamIds.includes(t));
      const removed = prevTeamIds.filter(t => !newTeamIds.includes(t));
      if (added.length > 0) {
        await db.insert(headlineTeamStatus)
          .values(added.map(teamId => ({ headlineId: id, teamId, status: 'active' as const })))
          .onConflictDoUpdate({
            target: [headlineTeamStatus.headlineId, headlineTeamStatus.teamId],
            set: { status: 'active' as const },
          });
      }
      if (removed.length > 0) {
        await db.delete(headlineTeamStatus).where(and(
          eq(headlineTeamStatus.headlineId, id),
          inArray(headlineTeamStatus.teamId, removed)
        ));
      }
    }

    return updatedHeadline;
  }

  async updateHeadlineTeamStatus(
    headlineId: string,
    teamId: string,
    status: 'active' | 'done' | 'archived',
    userId: string,
  ): Promise<{ teamStatuses: Record<string, 'active' | 'done' | 'archived'> }> {
    // Validate the headline exists and was posted to this team.
    const [existing] = await db.select().from(headlines).where(eq(headlines.id, headlineId));
    if (!existing) throw new Error('Headline not found');
    if (!existing.teamIds?.includes(teamId)) {
      throw new Error('Headline is not posted to this team');
    }

    // Enforce team membership: the user must be a member of this team.
    const membership = await this.getTeamMembershipByUserAndTeam(userId, teamId);
    if (!membership) {
      throw new Error('Access denied: must be a member of this team');
    }

    await db.insert(headlineTeamStatus)
      .values({ headlineId, teamId, status, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [headlineTeamStatus.headlineId, headlineTeamStatus.teamId],
        set: { status, updatedAt: new Date() },
      });

    const map = await this.buildHeadlineTeamStatuses([existing]);
    const teamStatuses = map.get(headlineId) ?? {};

    // Recompute the legacy aggregate `headlines.status` so any code still
    // reading that column reflects "is this active anywhere?".
    // Precedence: active > done > archived.
    const values = Object.values(teamStatuses);
    let aggregate: 'active' | 'done' | 'archived' = existing.status as any || 'active';
    if (values.length > 0) {
      if (values.some(s => s === 'active')) aggregate = 'active';
      else if (values.some(s => s === 'done')) aggregate = 'done';
      else aggregate = 'archived';
    }
    if (aggregate !== existing.status) {
      await db.update(headlines)
        .set({ status: aggregate, updatedAt: new Date() })
        .where(eq(headlines.id, headlineId));
    }

    return { teamStatuses };
  }

  // Creator-only override: set the same status for every team this headline
  // was posted to. Used by the "My Headlines" creator controls.
  async updateHeadlineStatusForAllTeams(
    headlineId: string,
    status: 'active' | 'done' | 'archived',
  ): Promise<{ teamStatuses: Record<string, 'active' | 'done' | 'archived'> }> {
    const [existing] = await db.select().from(headlines).where(eq(headlines.id, headlineId));
    if (!existing) throw new Error('Headline not found');

    const teamIdsForHeadline = existing.teamIds ?? [];
    if (teamIdsForHeadline.length > 0) {
      const rows = teamIdsForHeadline.map(teamId => ({
        headlineId,
        teamId,
        status,
        updatedAt: new Date(),
      }));
      await db.insert(headlineTeamStatus)
        .values(rows)
        .onConflictDoUpdate({
          target: [headlineTeamStatus.headlineId, headlineTeamStatus.teamId],
          set: { status, updatedAt: new Date() },
        });
    }

    // Keep legacy column roughly aligned for older code paths still reading it.
    await db.update(headlines)
      .set({ status, updatedAt: new Date() })
      .where(eq(headlines.id, headlineId));

    const map = await this.buildHeadlineTeamStatuses([{ ...existing, status }]);
    return { teamStatuses: map.get(headlineId) ?? {} };
  }

  async archiveDoneHeadlines(teamId: string): Promise<number> {
    // Per-team: archive any (headline, team) pairs for this team that are 'done'.
    const result = await db
      .update(headlineTeamStatus)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(and(
        eq(headlineTeamStatus.teamId, teamId),
        eq(headlineTeamStatus.status, 'done'),
      ))
      .returning({ headlineId: headlineTeamStatus.headlineId });
    return result.length;
  }

  async deleteHeadline(id: string): Promise<void> {
    await db.delete(headlines).where(eq(headlines.id, id));
  }

  // Organizational Chart Seat methods
  async getOrgChartSeatsByCompany(companyId: string): Promise<(OrgChartSeat & { assignedUser?: Pick<User, 'id' | 'name' | 'profilePhotoPath'>, assignedUsers: Array<Pick<User, 'id' | 'name' | 'profilePhotoPath'> & { isPrimary: boolean }>, roles: OrgChartRole[] })[]> {
    // Get all seats for the company
    const seatsResult = await db
      .select()
      .from(orgChartSeats)
      .where(eq(orgChartSeats.companyId, companyId))
      .orderBy(orgChartSeats.sortOrder, orgChartSeats.createdAt);

    const seatIds = seatsResult.map(r => r.id);
    
    if (seatIds.length === 0) {
      return [];
    }

    // Get all assignments for these seats (multiple users per seat)
    const assignmentsResult = await db
      .select({
        assignment: orgChartSeatAssignments,
        user: {
          id: users.id,
          name: users.name,
          profilePhotoPath: users.profilePhotoPath
        }
      })
      .from(orgChartSeatAssignments)
      .innerJoin(users, eq(orgChartSeatAssignments.userId, users.id))
      .where(inArray(orgChartSeatAssignments.seatId, seatIds));

    // Group assignments by seat ID
    const assignmentsBySeatId = new Map<string, Array<Pick<User, 'id' | 'name' | 'profilePhotoPath'> & { isPrimary: boolean }>>();
    assignmentsResult.forEach(r => {
      const seatAssignments = assignmentsBySeatId.get(r.assignment.seatId) || [];
      seatAssignments.push({
        id: r.user.id,
        name: r.user.name,
        profilePhotoPath: r.user.profilePhotoPath,
        isPrimary: r.assignment.isPrimary ?? false
      });
      assignmentsBySeatId.set(r.assignment.seatId, seatAssignments);
    });

    // Get all roles for these seats
    const rolesResult = await db
      .select()
      .from(orgChartRoles)
      .where(inArray(orgChartRoles.seatId, seatIds))
      .orderBy(orgChartRoles.sortOrder, orgChartRoles.createdAt);

    // Group roles by seat ID
    const rolesBySeatId = new Map<string, OrgChartRole[]>();
    rolesResult.forEach(role => {
      const seatRoles = rolesBySeatId.get(role.seatId) || [];
      seatRoles.push(role);
      rolesBySeatId.set(role.seatId, seatRoles);
    });

    // Combine seats with their roles and assigned users
    return seatsResult.map(seat => {
      const seatAssignments = assignmentsBySeatId.get(seat.id) || [];
      const primaryUser = seatAssignments.find(u => u.isPrimary) || seatAssignments[0];
      return {
        ...seat,
        assignedUser: primaryUser ? { id: primaryUser.id, name: primaryUser.name, profilePhotoPath: primaryUser.profilePhotoPath } : undefined,
        assignedUsers: seatAssignments,
        roles: rolesBySeatId.get(seat.id) || []
      };
    });
  }

  async getOrgChartSeat(id: string): Promise<OrgChartSeat | undefined> {
    const [seat] = await db
      .select()
      .from(orgChartSeats)
      .where(eq(orgChartSeats.id, id));
    return seat || undefined;
  }

  async createOrgChartSeat(seat: InsertOrgChartSeat): Promise<OrgChartSeat> {
    const [newSeat] = await db
      .insert(orgChartSeats)
      .values(seat)
      .returning();
    return newSeat;
  }

  async updateOrgChartSeat(id: string, updates: Partial<OrgChartSeat>): Promise<OrgChartSeat> {
    const [updatedSeat] = await db
      .update(orgChartSeats)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(orgChartSeats.id, id))
      .returning();
    return updatedSeat;
  }

  async deleteOrgChartSeat(id: string): Promise<void> {
    // First delete all roles associated with this seat
    await db.delete(orgChartRoles).where(eq(orgChartRoles.seatId, id));
    
    // Delete all seat assignments
    await db.delete(orgChartSeatAssignments).where(eq(orgChartSeatAssignments.seatId, id));
    
    // Clear any process stages that reference this seat (set seatId to null)
    await db.update(processStages).set({ seatId: null }).where(eq(processStages.seatId, id));

    // Clear any process maps that reference this seat as the owning seat
    await db.update(processMaps).set({ owningSeatId: null }).where(eq(processMaps.owningSeatId, id));
    
    // Then delete the seat
    await db.delete(orgChartSeats).where(eq(orgChartSeats.id, id));
  }

  async deleteOrgChartSeatWithChildren(id: string): Promise<void> {
    // Recursively delete all child seats first
    const childSeats = await db
      .select({ id: orgChartSeats.id })
      .from(orgChartSeats)
      .where(eq(orgChartSeats.parentSeatId, id));

    for (const childSeat of childSeats) {
      await this.deleteOrgChartSeatWithChildren(childSeat.id);
    }

    // Delete the seat itself (this will also delete its roles)
    await this.deleteOrgChartSeat(id);
  }

  // Organizational Chart Role methods
  async getOrgChartRole(id: string): Promise<OrgChartRole | undefined> {
    const [role] = await db
      .select()
      .from(orgChartRoles)
      .where(eq(orgChartRoles.id, id));
    return role || undefined;
  }

  async createOrgChartRole(role: InsertOrgChartRole): Promise<OrgChartRole> {
    const [newRole] = await db
      .insert(orgChartRoles)
      .values(role)
      .returning();
    return newRole;
  }

  async updateOrgChartRole(id: string, updates: Partial<OrgChartRole>): Promise<OrgChartRole> {
    const [updatedRole] = await db
      .update(orgChartRoles)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(orgChartRoles.id, id))
      .returning();
    return updatedRole;
  }

  async deleteOrgChartRole(id: string): Promise<void> {
    await db.delete(orgChartRoles).where(eq(orgChartRoles.id, id));
  }

  async getOrgChartRolesBySeat(seatId: string): Promise<OrgChartRole[]> {
    return await db
      .select()
      .from(orgChartRoles)
      .where(eq(orgChartRoles.seatId, seatId))
      .orderBy(orgChartRoles.sortOrder, orgChartRoles.createdAt);
  }

  // Organizational Chart Seat Assignment methods
  async getSeatAssignments(seatId: string): Promise<Array<OrgChartSeatAssignment & { user: Pick<User, 'id' | 'name'> }>> {
    const result = await db
      .select({
        assignment: orgChartSeatAssignments,
        user: {
          id: users.id,
          name: users.name
        }
      })
      .from(orgChartSeatAssignments)
      .innerJoin(users, eq(orgChartSeatAssignments.userId, users.id))
      .where(eq(orgChartSeatAssignments.seatId, seatId));
    
    return result.map(r => ({
      ...r.assignment,
      user: r.user
    }));
  }

  async addSeatAssignment(seatId: string, userId: string, isPrimary: boolean = false): Promise<OrgChartSeatAssignment> {
    // If setting as primary, unset other primaries first
    if (isPrimary) {
      await db
        .update(orgChartSeatAssignments)
        .set({ isPrimary: false })
        .where(eq(orgChartSeatAssignments.seatId, seatId));
    }
    
    const [assignment] = await db
      .insert(orgChartSeatAssignments)
      .values({ seatId, userId, isPrimary })
      .onConflictDoUpdate({
        target: [orgChartSeatAssignments.seatId, orgChartSeatAssignments.userId],
        set: { isPrimary }
      })
      .returning();
    
    return assignment;
  }

  async removeSeatAssignment(seatId: string, userId: string): Promise<void> {
    await db
      .delete(orgChartSeatAssignments)
      .where(and(
        eq(orgChartSeatAssignments.seatId, seatId),
        eq(orgChartSeatAssignments.userId, userId)
      ));
  }

  async setSeatAssignments(seatId: string, userIds: string[]): Promise<void> {
    // Delete existing assignments for this seat
    await db.delete(orgChartSeatAssignments).where(eq(orgChartSeatAssignments.seatId, seatId));
    
    // Insert new assignments (first one is primary)
    if (userIds.length > 0) {
      const values = userIds.map((userId, index) => ({
        seatId,
        userId,
        isPrimary: index === 0
      }));
      await db.insert(orgChartSeatAssignments).values(values);
    }
  }

  // Accountability Chart Drafts methods
  async getAccountabilityChartDrafts(companyId: string, userId: string): Promise<any[]> {
    const sharedDraftIds = db
      .select({ draftId: draftUserShares.draftId })
      .from(draftUserShares)
      .where(eq(draftUserShares.userId, userId));

    const drafts = await db
      .select({
        draft: accountabilityChartDrafts,
        createdBy: {
          id: users.id,
          name: users.name
        }
      })
      .from(accountabilityChartDrafts)
      .leftJoin(users, eq(accountabilityChartDrafts.createdById, users.id))
      .where(and(
        eq(accountabilityChartDrafts.companyId, companyId),
        or(
          eq(accountabilityChartDrafts.createdById, userId),
          inArray(accountabilityChartDrafts.id, sharedDraftIds)
        )
      ))
      .orderBy(desc(accountabilityChartDrafts.updatedAt));
    
    return drafts.map(d => ({
      ...d.draft,
      createdBy: d.createdBy
    }));
  }

  async canUserAccessDraft(draftId: string, userId: string): Promise<{ hasAccess: boolean; permission: string | null }> {
    const draft = await this.getAccountabilityChartDraft(draftId);
    if (!draft) return { hasAccess: false, permission: null };

    if (draft.createdById === userId) {
      return { hasAccess: true, permission: 'owner' };
    }

    const [share] = await db
      .select()
      .from(draftUserShares)
      .where(and(
        eq(draftUserShares.draftId, draftId),
        eq(draftUserShares.userId, userId)
      ));

    if (share) {
      return { hasAccess: true, permission: share.permission };
    }

    return { hasAccess: false, permission: null };
  }

  async getAccountabilityChartDraft(id: string): Promise<any | undefined> {
    const [result] = await db
      .select({
        draft: accountabilityChartDrafts,
        createdBy: {
          id: users.id,
          name: users.name
        }
      })
      .from(accountabilityChartDrafts)
      .leftJoin(users, eq(accountabilityChartDrafts.createdById, users.id))
      .where(eq(accountabilityChartDrafts.id, id));
    
    if (!result) return undefined;

    const seats = await this.getDraftSeats(id);
    
    return {
      ...result.draft,
      createdBy: result.createdBy,
      seats
    };
  }

  async getAccountabilityChartDraftByToken(token: string): Promise<any | undefined> {
    const [result] = await db
      .select({
        draft: accountabilityChartDrafts,
        createdBy: {
          id: users.id,
          name: users.name
        }
      })
      .from(accountabilityChartDrafts)
      .leftJoin(users, eq(accountabilityChartDrafts.createdById, users.id))
      .where(eq(accountabilityChartDrafts.shareToken, token));
    
    if (!result) return undefined;

    const seats = await this.getDraftSeats(result.draft.id);
    
    return {
      ...result.draft,
      createdBy: result.createdBy,
      seats
    };
  }

  async createAccountabilityChartDraft(draft: InsertAccountabilityChartDraft): Promise<AccountabilityChartDraft> {
    const [newDraft] = await db
      .insert(accountabilityChartDrafts)
      .values(draft)
      .returning();
    return newDraft;
  }

  async updateAccountabilityChartDraft(id: string, updates: Partial<AccountabilityChartDraft>): Promise<AccountabilityChartDraft> {
    const [updated] = await db
      .update(accountabilityChartDrafts)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(accountabilityChartDrafts.id, id))
      .returning();
    return updated;
  }

  async deleteAccountabilityChartDraft(id: string): Promise<void> {
    await db.delete(accountabilityChartDrafts).where(eq(accountabilityChartDrafts.id, id));
  }

  async getDraftSeats(draftId: string): Promise<any[]> {
    const seats = await db
      .select({
        seat: draftOrgChartSeats,
        assignedUser: {
          id: users.id,
          name: users.name
        }
      })
      .from(draftOrgChartSeats)
      .leftJoin(users, eq(draftOrgChartSeats.assignedUserId, users.id))
      .where(eq(draftOrgChartSeats.draftId, draftId))
      .orderBy(draftOrgChartSeats.sortOrder);

    // Get roles for each seat
    const seatsWithRoles = await Promise.all(seats.map(async ({ seat, assignedUser }) => {
      const roles = await db
        .select()
        .from(draftOrgChartRoles)
        .where(eq(draftOrgChartRoles.seatId, seat.id))
        .orderBy(draftOrgChartRoles.sortOrder);
      
      return {
        ...seat,
        assignedUser,
        roles
      };
    }));

    return seatsWithRoles;
  }

  async createDraftSeat(seat: InsertDraftOrgChartSeat): Promise<DraftOrgChartSeat> {
    const [newSeat] = await db
      .insert(draftOrgChartSeats)
      .values(seat)
      .returning();
    return newSeat;
  }

  async updateDraftSeat(id: string, updates: Partial<DraftOrgChartSeat>): Promise<DraftOrgChartSeat> {
    const [updated] = await db
      .update(draftOrgChartSeats)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(draftOrgChartSeats.id, id))
      .returning();
    return updated;
  }

  async deleteDraftSeat(id: string): Promise<void> {
    await db.delete(draftOrgChartSeats).where(eq(draftOrgChartSeats.id, id));
  }

  async createDraftRole(role: InsertDraftOrgChartRole): Promise<DraftOrgChartRole> {
    const [newRole] = await db
      .insert(draftOrgChartRoles)
      .values(role)
      .returning();
    return newRole;
  }

  async updateDraftRole(id: string, updates: Partial<DraftOrgChartRole>): Promise<DraftOrgChartRole> {
    const [updated] = await db
      .update(draftOrgChartRoles)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(draftOrgChartRoles.id, id))
      .returning();
    return updated;
  }

  async deleteDraftRole(id: string): Promise<void> {
    await db.delete(draftOrgChartRoles).where(eq(draftOrgChartRoles.id, id));
  }

  async publishDraft(draftId: string, companyId: string): Promise<void> {
    // Get the draft with all its seats and roles
    const draft = await this.getAccountabilityChartDraft(draftId);
    if (!draft) throw new Error('Draft not found');

    // Get existing seats that will be deleted
    const existingSeats = await db
      .select({ id: orgChartSeats.id })
      .from(orgChartSeats)
      .where(eq(orgChartSeats.companyId, companyId));
    
    const existingSeatIds = existingSeats.map(s => s.id);
    
    // Clear foreign key references before deleting seats
    if (existingSeatIds.length > 0) {
      // Clear seatId in process_stages that reference these seats
      await db
        .update(processStages)
        .set({ seatId: null })
        .where(inArray(processStages.seatId, existingSeatIds));
      
      // Clear owningSeatId in process_maps that reference these seats
      await db
        .update(processMaps)
        .set({ owningSeatId: null })
        .where(inArray(processMaps.owningSeatId, existingSeatIds));
    }

    // Delete existing live seats for this company
    await db.delete(orgChartSeats).where(eq(orgChartSeats.companyId, companyId));

    // Create a mapping of old seat IDs to new seat IDs
    const seatIdMapping: Record<string, string> = {};

    // First pass: create all seats without parent references
    for (const draftSeat of draft.seats) {
      const [newSeat] = await db
        .insert(orgChartSeats)
        .values({
          title: draftSeat.title,
          assignedUserId: draftSeat.assignedUserId,
          parentSeatId: null, // Will be set in second pass
          companyId,
          sortOrder: draftSeat.sortOrder
        })
        .returning();
      
      seatIdMapping[draftSeat.id] = newSeat.id;

      // Create roles for this seat
      for (const role of draftSeat.roles || []) {
        await db.insert(orgChartRoles).values({
          seatId: newSeat.id,
          title: role.title,
          description: role.description,
          sortOrder: role.sortOrder
        });
      }
    }

    // Second pass: update parent references
    for (const draftSeat of draft.seats) {
      if (draftSeat.parentSeatId) {
        const newParentId = seatIdMapping[draftSeat.parentSeatId];
        const newSeatId = seatIdMapping[draftSeat.id];
        if (newParentId && newSeatId) {
          await db
            .update(orgChartSeats)
            .set({ parentSeatId: newParentId })
            .where(eq(orgChartSeats.id, newSeatId));
        }
      }
    }

    // Mark draft as published
    await this.updateAccountabilityChartDraft(draftId, { isPublished: true, status: 'active' });
  }

  async copyLiveChartToDraft(companyId: string, draftName: string, createdById: string): Promise<AccountabilityChartDraft> {
    // Create a new draft
    const draft = await this.createAccountabilityChartDraft({
      companyId,
      name: draftName,
      createdById,
      status: 'draft'
    });

    // Get live seats
    const liveSeats = await this.getOrgChartSeatsByCompany(companyId);

    // Create a mapping of old seat IDs to new draft seat IDs
    const seatIdMapping: Record<string, string> = {};

    // First pass: create all draft seats without parent references
    for (const liveSeat of liveSeats) {
      const [newSeat] = await db
        .insert(draftOrgChartSeats)
        .values({
          draftId: draft.id,
          title: liveSeat.title,
          assignedUserId: liveSeat.assignedUserId,
          parentSeatId: null,
          sortOrder: liveSeat.sortOrder || 0
        })
        .returning();
      
      seatIdMapping[liveSeat.id] = newSeat.id;

      // Create roles for this seat
      for (const role of liveSeat.roles || []) {
        await db.insert(draftOrgChartRoles).values({
          seatId: newSeat.id,
          title: role.title,
          description: role.description,
          sortOrder: role.sortOrder || 0
        });
      }
    }

    // Second pass: update parent references
    for (const liveSeat of liveSeats) {
      if (liveSeat.parentSeatId) {
        const newParentId = seatIdMapping[liveSeat.parentSeatId];
        const newSeatId = seatIdMapping[liveSeat.id];
        if (newParentId && newSeatId) {
          await db
            .update(draftOrgChartSeats)
            .set({ parentSeatId: newParentId })
            .where(eq(draftOrgChartSeats.id, newSeatId));
        }
      }
    }

    return draft;
  }

  // Draft User Shares methods (internal user sharing)
  async getDraftShares(draftId: string): Promise<any[]> {
    const shares = await db
      .select({
        share: draftUserShares,
        user: {
          id: users.id,
          name: users.name,
          email: users.username
        },
        sharedBy: {
          id: sql<string>`shared_by.id`.as('shared_by_id'),
          name: sql<string>`shared_by.name`.as('shared_by_name')
        }
      })
      .from(draftUserShares)
      .leftJoin(users, eq(draftUserShares.userId, users.id))
      .leftJoin(
        sql`users as shared_by`,
        sql`${draftUserShares.sharedById} = shared_by.id`
      )
      .where(eq(draftUserShares.draftId, draftId));

    return shares.map(s => ({
      ...s.share,
      user: s.user,
      sharedBy: s.sharedBy
    }));
  }

  async getDraftsSharedWithUser(userId: string): Promise<any[]> {
    const shares = await db
      .select({
        share: draftUserShares,
        draft: accountabilityChartDrafts,
        createdBy: {
          id: users.id,
          name: users.name
        }
      })
      .from(draftUserShares)
      .innerJoin(accountabilityChartDrafts, eq(draftUserShares.draftId, accountabilityChartDrafts.id))
      .leftJoin(users, eq(accountabilityChartDrafts.createdById, users.id))
      .where(eq(draftUserShares.userId, userId))
      .orderBy(desc(accountabilityChartDrafts.updatedAt));

    return shares.map(s => ({
      ...s.draft,
      createdBy: s.createdBy,
      sharePermission: s.share.permission
    }));
  }

  async shareDraftWithUser(draftId: string, userId: string, sharedById: string, permission: string): Promise<any> {
    // Check if share already exists
    const [existing] = await db
      .select()
      .from(draftUserShares)
      .where(and(
        eq(draftUserShares.draftId, draftId),
        eq(draftUserShares.userId, userId)
      ));

    if (existing) {
      // Update permission if exists
      const [updated] = await db
        .update(draftUserShares)
        .set({ permission })
        .where(eq(draftUserShares.id, existing.id))
        .returning();
      return updated;
    }

    // Create new share
    const [share] = await db
      .insert(draftUserShares)
      .values({
        draftId,
        userId,
        sharedById,
        permission
      })
      .returning();

    return share;
  }

  async unshareDraftWithUser(draftId: string, userId: string): Promise<void> {
    await db
      .delete(draftUserShares)
      .where(and(
        eq(draftUserShares.draftId, draftId),
        eq(draftUserShares.userId, userId)
      ));
  }

  async updateDraftSharePermission(draftId: string, userId: string, permission: string): Promise<any> {
    const [updated] = await db
      .update(draftUserShares)
      .set({ permission })
      .where(and(
        eq(draftUserShares.draftId, draftId),
        eq(draftUserShares.userId, userId)
      ))
      .returning();

    return updated;
  }

  // Get all seats assigned to a user
  async getUserAssignedSeats(userId: string, companyId: string): Promise<OrgChartSeat[]> {
    const seats = await db
      .select()
      .from(orgChartSeats)
      .where(and(
        eq(orgChartSeats.assignedUserId, userId),
        eq(orgChartSeats.companyId, companyId)
      ));
    return seats;
  }

  // Get process maps owned by user through their assigned seats
  async getProcessMapsOwnedByUser(userId: string, companyId: string): Promise<any[]> {
    // First get user's assigned seats
    const userSeats = await this.getUserAssignedSeats(userId, companyId);
    if (userSeats.length === 0) return [];

    const userSeatIds = userSeats.map(s => s.id);
    
    // Get process maps where owningSeatId matches any of user's seats
    const results = await db
      .select({
        processMap: processMaps,
        owningSeat: orgChartSeats
      })
      .from(processMaps)
      .leftJoin(orgChartSeats, eq(processMaps.owningSeatId, orgChartSeats.id))
      .where(and(
        eq(processMaps.companyId, companyId),
        inArray(processMaps.owningSeatId, userSeatIds)
      ))
      .orderBy(desc(processMaps.createdAt));

    // Get team associations and stages for each process map
    const processMapData = await Promise.all(results.map(async ({ processMap, owningSeat }) => {
      const teamAssociations = await db
        .select({ team: teams })
        .from(processMapTeams)
        .leftJoin(teams, eq(processMapTeams.teamId, teams.id))
        .where(eq(processMapTeams.processMapId, processMap.id));

      const stages = await db
        .select({
          stage: processStages,
          seat: orgChartSeats,
          assignedUser: users
        })
        .from(processStages)
        .leftJoin(orgChartSeats, eq(processStages.seatId, orgChartSeats.id))
        .leftJoin(users, eq(orgChartSeats.assignedUserId, users.id))
        .where(eq(processStages.processMapId, processMap.id))
        .orderBy(asc(processStages.stageOrder));

      return {
        ...processMap,
        owningSeat,
        teams: teamAssociations.map(ta => ta.team).filter(Boolean),
        stages: stages.map(s => ({
          ...s.stage,
          seat: s.seat,
          assignedUser: s.assignedUser
        }))
      };
    }));

    return processMapData;
  }

  // AI Knowledge methods
  async createKnowledgeItem(item: InsertAIKnowledgeItem, teamIds?: string[]): Promise<AIKnowledgeItemWithTeams> {
    const [result] = await db
      .insert(aiKnowledgeItems)
      .values(item)
      .returning();
    
    // If team IDs provided, create the team associations
    if (teamIds && teamIds.length > 0) {
      await this.setKnowledgeItemTeams(result.id, teamIds);
    }
    
    return {
      ...result,
      teamIds: teamIds || []
    };
  }

  async getKnowledgeItem(id: string): Promise<AIKnowledgeItem | undefined> {
    const [result] = await db
      .select()
      .from(aiKnowledgeItems)
      .where(eq(aiKnowledgeItems.id, id));
    return result || undefined;
  }

  async getKnowledgeItemWithTeams(id: string): Promise<AIKnowledgeItemWithTeams | undefined> {
    const item = await this.getKnowledgeItem(id);
    if (!item) return undefined;
    
    const teamIds = await this.getKnowledgeItemTeams(id);
    return { ...item, teamIds };
  }

  async listKnowledgeItems(filters: { companyId?: string; teamId?: string; teamIds?: string[]; userId?: string; scope?: string; }): Promise<AIKnowledgeItem[]> {
    console.log(`[Storage] listKnowledgeItems called with filters:`, JSON.stringify(filters));
    const conditions = [];
    
    if (filters.companyId) {
      console.log(`[Storage] Adding companyId filter: ${filters.companyId}`);
      conditions.push(eq(aiKnowledgeItems.companyId, filters.companyId));
    }
    
    // Handle multiple team IDs (for "all teams" view)
    if (filters.teamIds && filters.teamIds.length > 0) {
      console.log(`[Storage] Processing teamIds filter with ${filters.teamIds.length} teams`);
      // Get all knowledge items associated with ANY of the user's teams
      const teamAssociations = await db
        .select({ knowledgeItemId: aiKnowledgeItemTeams.knowledgeItemId })
        .from(aiKnowledgeItemTeams)
        .where(inArray(aiKnowledgeItemTeams.teamId, filters.teamIds));
      const associatedIds = teamAssociations.map(ta => ta.knowledgeItemId);
      console.log(`[Storage] Junction table associations found: ${JSON.stringify(associatedIds)} (count: ${associatedIds.length})`);
      
      // Items with any of these teams via legacy field OR via junction table
      if (associatedIds.length > 0) {
        console.log(`[Storage] Adding OR condition for teamIds OR associatedIds`);
        conditions.push(or(
          inArray(aiKnowledgeItems.teamId, filters.teamIds),
          inArray(aiKnowledgeItems.id, associatedIds)
        ));
      } else {
        console.log(`[Storage] No junction associations, filtering by legacy teamId only`);
        conditions.push(inArray(aiKnowledgeItems.teamId, filters.teamIds));
      }
    } else if (filters.teamId) {
      // For single team filter, check both the legacy teamId field and the junction table
      const teamAssociations = await db
        .select({ knowledgeItemId: aiKnowledgeItemTeams.knowledgeItemId })
        .from(aiKnowledgeItemTeams)
        .where(eq(aiKnowledgeItemTeams.teamId, filters.teamId));
      const associatedIds = teamAssociations.map(ta => ta.knowledgeItemId);
      
      // Items with this team either via legacy field OR via junction table
      if (associatedIds.length > 0) {
        conditions.push(or(
          eq(aiKnowledgeItems.teamId, filters.teamId),
          inArray(aiKnowledgeItems.id, associatedIds)
        ));
      } else {
        conditions.push(eq(aiKnowledgeItems.teamId, filters.teamId));
      }
    }
    if (filters.userId) {
      conditions.push(eq(aiKnowledgeItems.userId, filters.userId));
    }
    if (filters.scope) {
      console.log(`[Storage] Adding scope filter: ${filters.scope}`);
      conditions.push(eq(aiKnowledgeItems.scope, filters.scope as any));
    }

    console.log(`[Storage] Final conditions count: ${conditions.length}`);
    const query = conditions.length > 0
      ? db.select().from(aiKnowledgeItems).where(and(...conditions))
      : db.select().from(aiKnowledgeItems);

    const result = await query.orderBy(desc(aiKnowledgeItems.createdAt));
    console.log(`[Storage] Query returned ${result.length} items`);
    return result;
  }

  async listKnowledgeItemsWithTeams(filters: { companyId?: string; teamId?: string; teamIds?: string[]; userId?: string; scope?: string; }): Promise<AIKnowledgeItemWithTeams[]> {
    const items = await this.listKnowledgeItems(filters);
    
    // Fetch team associations for all items
    const itemIds = items.map(item => item.id);
    if (itemIds.length === 0) return [];
    
    const allTeamAssociations = await db
      .select()
      .from(aiKnowledgeItemTeams)
      .where(inArray(aiKnowledgeItemTeams.knowledgeItemId, itemIds));
    
    // Group team associations by knowledge item ID
    const teamsByItem = new Map<string, string[]>();
    for (const association of allTeamAssociations) {
      const existing = teamsByItem.get(association.knowledgeItemId) || [];
      existing.push(association.teamId);
      teamsByItem.set(association.knowledgeItemId, existing);
    }
    
    return items.map(item => ({
      ...item,
      teamIds: teamsByItem.get(item.id) || []
    }));
  }

  async updateKnowledgeItem(id: string, updates: Partial<AIKnowledgeItem>, teamIds?: string[]): Promise<AIKnowledgeItemWithTeams> {
    const [result] = await db
      .update(aiKnowledgeItems)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(aiKnowledgeItems.id, id))
      .returning();
    
    // If team IDs provided, update the team associations
    if (teamIds !== undefined) {
      await this.setKnowledgeItemTeams(id, teamIds);
    }
    
    const finalTeamIds = teamIds ?? await this.getKnowledgeItemTeams(id);
    return {
      ...result,
      teamIds: finalTeamIds
    };
  }

  async deleteKnowledgeItem(id: string): Promise<void> {
    // Delete associated team associations (cascade handles this, but be explicit)
    await db.delete(aiKnowledgeItemTeams).where(eq(aiKnowledgeItemTeams.knowledgeItemId, id));
    // Delete associated files
    await db.delete(aiKnowledgeFiles).where(eq(aiKnowledgeFiles.knowledgeItemId, id));
    // Then delete the knowledge item
    await db.delete(aiKnowledgeItems).where(eq(aiKnowledgeItems.id, id));
  }

  async trackKnowledgeItemView(id: string): Promise<AIKnowledgeItem | null> {
    const [result] = await db
      .update(aiKnowledgeItems)
      .set({
        viewCount: sql`${aiKnowledgeItems.viewCount} + 1`,
        lastViewedAt: new Date()
      })
      .where(eq(aiKnowledgeItems.id, id))
      .returning();
    return result || null;
  }

  async incrementKnowledgeItemUpdateCount(id: string): Promise<void> {
    await db
      .update(aiKnowledgeItems)
      .set({
        updateCount: sql`${aiKnowledgeItems.updateCount} + 1`
      })
      .where(eq(aiKnowledgeItems.id, id));
  }

  // Knowledge Item Version History methods
  async createKnowledgeItemVersion(knowledgeItemId: string, createdById: string): Promise<AIKnowledgeItemVersion> {
    // Get the current state of the knowledge item
    const item = await this.getKnowledgeItemWithTeams(knowledgeItemId);
    if (!item) {
      throw new Error("Knowledge item not found");
    }
    
    // Get the next version number
    const existingVersions = await db
      .select({ versionNumber: aiKnowledgeItemVersions.versionNumber })
      .from(aiKnowledgeItemVersions)
      .where(eq(aiKnowledgeItemVersions.knowledgeItemId, knowledgeItemId))
      .orderBy(desc(aiKnowledgeItemVersions.versionNumber))
      .limit(1);
    
    const nextVersionNumber = existingVersions.length > 0 ? existingVersions[0].versionNumber + 1 : 1;
    
    // Create the version snapshot
    const [version] = await db
      .insert(aiKnowledgeItemVersions)
      .values({
        knowledgeItemId,
        title: item.title,
        content: item.content,
        scope: item.scope,
        type: item.type,
        teamIds: item.teamIds,
        versionNumber: nextVersionNumber,
        createdById,
      })
      .returning();
    
    return version;
  }

  async getKnowledgeItemVersions(knowledgeItemId: string): Promise<AIKnowledgeItemVersion[]> {
    return await db
      .select()
      .from(aiKnowledgeItemVersions)
      .where(eq(aiKnowledgeItemVersions.knowledgeItemId, knowledgeItemId))
      .orderBy(desc(aiKnowledgeItemVersions.versionNumber));
  }

  async getKnowledgeItemVersion(versionId: string): Promise<AIKnowledgeItemVersion | undefined> {
    const [version] = await db
      .select()
      .from(aiKnowledgeItemVersions)
      .where(eq(aiKnowledgeItemVersions.id, versionId));
    return version;
  }

  async restoreKnowledgeItemVersion(versionId: string, restoredById: string): Promise<AIKnowledgeItemWithTeams> {
    // Get the version to restore
    const version = await this.getKnowledgeItemVersion(versionId);
    if (!version) {
      throw new Error("Version not found");
    }
    
    // First, save the current state as a new version before restoring
    await this.createKnowledgeItemVersion(version.knowledgeItemId, restoredById);
    
    // Handle team IDs properly - null/undefined means keep current, empty array means clear
    // For scope "team", restore the team associations from the version
    // For other scopes, clear team associations
    const teamIdsToRestore = version.scope === "team" 
      ? (Array.isArray(version.teamIds) ? version.teamIds : [])
      : [];
    
    // Restore the item to the version's state
    const restored = await this.updateKnowledgeItem(
      version.knowledgeItemId,
      {
        title: version.title,
        content: version.content,
        scope: version.scope,
        type: version.type,
      },
      teamIdsToRestore
    );
    
    return restored;
  }

  // Knowledge Item View Tracking methods
  async recordKnowledgeItemView(knowledgeItemId: string, userId: string): Promise<void> {
    // Record the individual view
    await db.insert(aiKnowledgeItemViews).values({
      knowledgeItemId,
      userId,
    });
    
    // Also increment the view count on the item
    await this.trackKnowledgeItemView(knowledgeItemId);
  }

  async getKnowledgeItemViews(knowledgeItemId: string): Promise<Array<{ id: string; userId: string; userName: string; userEmail: string; viewedAt: Date }>> {
    const views = await db
      .select({
        id: aiKnowledgeItemViews.id,
        userId: aiKnowledgeItemViews.userId,
        userName: users.name,
        userEmail: users.username,
        viewedAt: aiKnowledgeItemViews.viewedAt,
      })
      .from(aiKnowledgeItemViews)
      .innerJoin(users, eq(aiKnowledgeItemViews.userId, users.id))
      .where(eq(aiKnowledgeItemViews.knowledgeItemId, knowledgeItemId))
      .orderBy(desc(aiKnowledgeItemViews.viewedAt));
    
    return views;
  }

  async getTrendingKnowledgeItems(companyId: string, limit: number = 10): Promise<Array<{ id: string; title: string; viewCount: number; type: string }>> {
    const items = await db
      .select({
        id: aiKnowledgeItems.id,
        title: aiKnowledgeItems.title,
        viewCount: aiKnowledgeItems.viewCount,
        type: aiKnowledgeItems.type,
      })
      .from(aiKnowledgeItems)
      .where(
        and(
          eq(aiKnowledgeItems.companyId, companyId),
          gt(aiKnowledgeItems.viewCount, 0)
        )
      )
      .orderBy(desc(aiKnowledgeItems.viewCount))
      .limit(limit);
    
    return items;
  }

  // AI Knowledge Item Comments methods
  async createKnowledgeItemComment(comment: InsertAIKnowledgeItemComment): Promise<AIKnowledgeItemComment> {
    const [newComment] = await db
      .insert(aiKnowledgeItemComments)
      .values(comment)
      .returning();
    return newComment;
  }

  async getKnowledgeItemComments(knowledgeItemId: string): Promise<(AIKnowledgeItemComment & { user: User })[]> {
    const results = await db
      .select({
        comment: aiKnowledgeItemComments,
        user: users
      })
      .from(aiKnowledgeItemComments)
      .innerJoin(users, eq(aiKnowledgeItemComments.userId, users.id))
      .where(eq(aiKnowledgeItemComments.knowledgeItemId, knowledgeItemId))
      .orderBy(desc(aiKnowledgeItemComments.createdAt));
    
    return results.map(r => ({
      ...r.comment,
      user: r.user
    }));
  }

  async deleteKnowledgeItemComment(commentId: string): Promise<void> {
    await db.delete(aiKnowledgeItemComments).where(eq(aiKnowledgeItemComments.id, commentId));
  }

  async updateKnowledgeItemComment(commentId: string, updates: { content?: string; mentionedUserIds?: string[] }): Promise<AIKnowledgeItemComment | undefined> {
    const updateData: Partial<typeof aiKnowledgeItemComments.$inferInsert> = { updatedAt: new Date() };
    if (updates.content !== undefined) updateData.content = updates.content;
    if (updates.mentionedUserIds !== undefined) updateData.mentionedUserIds = updates.mentionedUserIds;
    const [updated] = await db
      .update(aiKnowledgeItemComments)
      .set(updateData)
      .where(eq(aiKnowledgeItemComments.id, commentId))
      .returning();
    return updated;
  }

  async getKnowledgeItemComment(commentId: string): Promise<AIKnowledgeItemComment | undefined> {
    const [comment] = await db
      .select()
      .from(aiKnowledgeItemComments)
      .where(eq(aiKnowledgeItemComments.id, commentId));
    return comment;
  }

  async searchKnowledge(query: string, filters: { companyId?: string; teamId?: string; userId?: string; }): Promise<AIKnowledgeItem[]> {
    const conditions = [];
    
    // Add scope filters
    if (filters.companyId) {
      conditions.push(eq(aiKnowledgeItems.companyId, filters.companyId));
    }
    if (filters.teamId) {
      // Check both legacy teamId and junction table
      const teamAssociations = await db
        .select({ knowledgeItemId: aiKnowledgeItemTeams.knowledgeItemId })
        .from(aiKnowledgeItemTeams)
        .where(eq(aiKnowledgeItemTeams.teamId, filters.teamId));
      const associatedIds = teamAssociations.map(ta => ta.knowledgeItemId);
      
      if (associatedIds.length > 0) {
        conditions.push(or(
          eq(aiKnowledgeItems.teamId, filters.teamId),
          inArray(aiKnowledgeItems.id, associatedIds)
        ));
      } else {
        conditions.push(eq(aiKnowledgeItems.teamId, filters.teamId));
      }
    }
    if (filters.userId) {
      conditions.push(eq(aiKnowledgeItems.userId, filters.userId));
    }

    const words = query.split(/\s+/).filter(w => w.length >= 2);
    if (words.length > 0) {
      const wordConditions = words.map(word => 
        sql`(
          ${aiKnowledgeItems.title} ILIKE ${'%' + word + '%'} OR 
          regexp_replace(${aiKnowledgeItems.content}, '<[^>]*>', ' ', 'g') ILIKE ${'%' + word + '%'}
        )`
      );
      conditions.push(sql`(${sql.join(wordConditions, sql` OR `)})`);
    } else {
      conditions.push(sql`(
        ${aiKnowledgeItems.title} ILIKE ${'%' + query + '%'} OR 
        ${aiKnowledgeItems.content} ILIKE ${'%' + query + '%'}
      )`);
    }

    return await db
      .select()
      .from(aiKnowledgeItems)
      .where(and(...conditions))
      .orderBy(desc(aiKnowledgeItems.createdAt));
  }

  // AI Knowledge Item Teams methods
  async setKnowledgeItemTeams(knowledgeItemId: string, teamIds: string[]): Promise<void> {
    // Delete existing associations
    await db.delete(aiKnowledgeItemTeams).where(eq(aiKnowledgeItemTeams.knowledgeItemId, knowledgeItemId));
    
    // Insert new associations
    if (teamIds.length > 0) {
      await db.insert(aiKnowledgeItemTeams).values(
        teamIds.map(teamId => ({
          knowledgeItemId,
          teamId
        }))
      );
    }
  }

  async getKnowledgeItemTeams(knowledgeItemId: string): Promise<string[]> {
    const associations = await db
      .select({ teamId: aiKnowledgeItemTeams.teamId })
      .from(aiKnowledgeItemTeams)
      .where(eq(aiKnowledgeItemTeams.knowledgeItemId, knowledgeItemId));
    return associations.map(a => a.teamId);
  }

  // AI Knowledge Files methods
  async addKnowledgeFile(file: InsertAIKnowledgeFile): Promise<AIKnowledgeFile> {
    const [result] = await db
      .insert(aiKnowledgeFiles)
      .values(file)
      .returning();
    return result;
  }

  async getKnowledgeFiles(knowledgeItemId: string): Promise<AIKnowledgeFile[]> {
    return await db
      .select()
      .from(aiKnowledgeFiles)
      .where(eq(aiKnowledgeFiles.knowledgeItemId, knowledgeItemId))
      .orderBy(desc(aiKnowledgeFiles.uploadedAt));
  }

  async deleteKnowledgeFile(id: string): Promise<void> {
    await db.delete(aiKnowledgeFiles).where(eq(aiKnowledgeFiles.id, id));
  }

  // AI Settings methods
  async getAISettings(userId: string): Promise<AISettings | undefined> {
    const [result] = await db
      .select()
      .from(aiSettings)
      .where(eq(aiSettings.userId, userId));
    return result || undefined;
  }

  async updateAISettings(userId: string, settings: Partial<AISettings>): Promise<AISettings> {
    // Check if settings exist
    const existing = await this.getAISettings(userId);
    
    if (existing) {
      // Update existing
      const [result] = await db
        .update(aiSettings)
        .set({
          ...settings,
          updatedAt: new Date()
        })
        .where(eq(aiSettings.userId, userId))
        .returning();
      return result;
    } else {
      // Create new
      const [result] = await db
        .insert(aiSettings)
        .values({
          ...settings,
          userId
        })
        .returning();
      return result;
    }
  }

  // AI Conversations methods
  async createConversation(conversation: InsertAIConversation): Promise<AIConversation> {
    const [result] = await db
      .insert(aiConversations)
      .values(conversation)
      .returning();
    return result;
  }

  async getConversation(id: string): Promise<AIConversation | undefined> {
    const [result] = await db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.id, id));
    return result || undefined;
  }

  async listConversations(userId: string): Promise<AIConversation[]> {
    return await db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.userId, userId))
      .orderBy(desc(aiConversations.updatedAt));
  }

  async updateConversation(id: string, updates: Partial<AIConversation>): Promise<AIConversation> {
    const [result] = await db
      .update(aiConversations)
      .set({
        ...updates,
        updatedAt: new Date()
      })
      .where(eq(aiConversations.id, id))
      .returning();
    return result;
  }

  async deleteConversation(id: string): Promise<void> {
    await db.delete(aiConversations).where(eq(aiConversations.id, id));
  }

  // Google Calendar Connection methods
  async createGoogleCalendarConnection(connection: InsertGoogleCalendarConnection): Promise<GoogleCalendarConnection> {
    // Encrypt tokens before storing in database
    const encryptedConnection = {
      ...connection,
      accessToken: encryptToken(connection.accessToken),
      refreshToken: encryptToken(connection.refreshToken)
    };
    
    const [result] = await db
      .insert(googleCalendarConnections)
      .values(encryptedConnection)
      .returning();
      
    // Return with decrypted tokens for immediate use
    return {
      ...result,
      accessToken: connection.accessToken,
      refreshToken: connection.refreshToken
    };
  }

  async getGoogleCalendarConnection(userId: string): Promise<GoogleCalendarConnection | undefined> {
    const [result] = await db
      .select()
      .from(googleCalendarConnections)
      .where(eq(googleCalendarConnections.userId, userId));
      
    if (!result) {
      return undefined;
    }
    
    try {
      // Decrypt tokens when retrieving from database
      return {
        ...result,
        accessToken: decryptToken(result.accessToken),
        refreshToken: decryptToken(result.refreshToken)
      };
    } catch (error) {
      console.error('Failed to decrypt Google Calendar tokens for user:', userId, error);
      // Mark connection as disconnected if tokens can't be decrypted
      await this.updateGoogleCalendarConnection(userId, { isConnected: false });
      throw new Error('Google Calendar connection corrupted. Please reconnect.');
    }
  }

  async updateGoogleCalendarConnection(userId: string, updates: Partial<GoogleCalendarConnection>): Promise<GoogleCalendarConnection> {
    // Encrypt tokens if they're being updated
    const encryptedUpdates = { ...updates };
    if (updates.accessToken) {
      encryptedUpdates.accessToken = encryptToken(updates.accessToken);
    }
    if (updates.refreshToken) {
      encryptedUpdates.refreshToken = encryptToken(updates.refreshToken);
    }
    
    const [result] = await db
      .update(googleCalendarConnections)
      .set({ ...encryptedUpdates, updatedAt: new Date() })
      .where(eq(googleCalendarConnections.userId, userId))
      .returning();
      
    try {
      // Return with decrypted tokens for immediate use
      return {
        ...result,
        accessToken: result.accessToken ? decryptToken(result.accessToken) : result.accessToken,
        refreshToken: result.refreshToken ? decryptToken(result.refreshToken) : result.refreshToken
      };
    } catch (error) {
      console.error('Failed to decrypt updated Google Calendar tokens for user:', userId, error);
      // Mark connection as disconnected if tokens can't be decrypted
      await db
        .update(googleCalendarConnections)
        .set({ isConnected: false, updatedAt: new Date() })
        .where(eq(googleCalendarConnections.userId, userId));
      throw new Error('Google Calendar connection corrupted after update. Please reconnect.');
    }
  }

  async deleteGoogleCalendarConnection(userId: string): Promise<void> {
    await db
      .delete(googleCalendarConnections)
      .where(eq(googleCalendarConnections.userId, userId));
  }

  // Pipefy Connection methods
  async createPipefyConnection(connection: InsertPipefyConnection): Promise<PipefyConnection> {
    const [result] = await db
      .insert(pipefyConnections)
      .values(connection)
      .returning();
    return result;
  }

  async getPipefyConnection(companyId: string): Promise<PipefyConnection | undefined> {
    const [result] = await db
      .select()
      .from(pipefyConnections)
      .where(eq(pipefyConnections.companyId, companyId));
    return result;
  }

  async updatePipefyConnection(companyId: string, updates: Partial<PipefyConnection>): Promise<PipefyConnection> {
    const [result] = await db
      .update(pipefyConnections)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(pipefyConnections.companyId, companyId))
      .returning();
    return result;
  }

  async deletePipefyConnection(companyId: string): Promise<void> {
    await db
      .delete(pipefyConnections)
      .where(eq(pipefyConnections.companyId, companyId));
  }

  // Pipefy Field Mapping methods
  async getPipefyFieldMappings(connectionId: string): Promise<PipefyFieldMapping[]> {
    return await db
      .select()
      .from(pipefyFieldMappings)
      .where(eq(pipefyFieldMappings.connectionId, connectionId));
  }

  async createPipefyFieldMapping(mapping: InsertPipefyFieldMapping): Promise<PipefyFieldMapping> {
    const [result] = await db
      .insert(pipefyFieldMappings)
      .values(mapping)
      .returning();
    return result;
  }

  async updatePipefyFieldMapping(id: string, updates: Partial<PipefyFieldMapping>): Promise<PipefyFieldMapping> {
    const [result] = await db
      .update(pipefyFieldMappings)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(pipefyFieldMappings.id, id))
      .returning();
    return result;
  }

  async deletePipefyFieldMapping(id: string): Promise<void> {
    await db
      .delete(pipefyFieldMappings)
      .where(eq(pipefyFieldMappings.id, id));
  }

  async deletePipefyFieldMappingsByConnection(connectionId: string): Promise<void> {
    await db
      .delete(pipefyFieldMappings)
      .where(eq(pipefyFieldMappings.connectionId, connectionId));
  }

  // Intercom Connection methods
  async createIntercomConnection(connection: InsertIntercomConnection): Promise<IntercomConnection> {
    const [result] = await db
      .insert(intercomConnections)
      .values(connection)
      .returning();
    return result;
  }

  async getIntercomConnection(companyId: string): Promise<IntercomConnection | undefined> {
    const [result] = await db
      .select()
      .from(intercomConnections)
      .where(eq(intercomConnections.companyId, companyId));
    return result;
  }

  async updateIntercomConnection(companyId: string, updates: Partial<IntercomConnection>): Promise<IntercomConnection> {
    const [result] = await db
      .update(intercomConnections)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(intercomConnections.companyId, companyId))
      .returning();
    return result;
  }

  async deleteIntercomConnection(companyId: string): Promise<void> {
    await db
      .delete(intercomConnections)
      .where(eq(intercomConnections.companyId, companyId));
  }

  // Intercom Field Mapping methods
  async getIntercomFieldMappings(connectionId: string): Promise<IntercomFieldMapping[]> {
    return await db
      .select()
      .from(intercomFieldMappings)
      .where(eq(intercomFieldMappings.connectionId, connectionId));
  }

  async createIntercomFieldMapping(mapping: InsertIntercomFieldMapping): Promise<IntercomFieldMapping> {
    const [result] = await db
      .insert(intercomFieldMappings)
      .values(mapping)
      .returning();
    return result;
  }

  async updateIntercomFieldMapping(id: string, updates: Partial<IntercomFieldMapping>): Promise<IntercomFieldMapping> {
    const [result] = await db
      .update(intercomFieldMappings)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(intercomFieldMappings.id, id))
      .returning();
    return result;
  }

  async deleteIntercomFieldMapping(id: string): Promise<void> {
    await db
      .delete(intercomFieldMappings)
      .where(eq(intercomFieldMappings.id, id));
  }

  async deleteIntercomFieldMappingsByConnection(connectionId: string): Promise<void> {
    await db
      .delete(intercomFieldMappings)
      .where(eq(intercomFieldMappings.connectionId, connectionId));
  }

  // Account methods for Intercom sync
  async getAccountByIntercomCompanyId(companyId: string, intercomCompanyId: string): Promise<Account | undefined> {
    const [result] = await db
      .select()
      .from(accounts)
      .where(and(
        eq(accounts.companyId, companyId),
        eq(accounts.intercomCompanyId, intercomCompanyId)
      ));
    return result;
  }

  async getAccountByNameAndTeam(teamId: string, name: string): Promise<Account | undefined> {
    const [result] = await db
      .select()
      .from(accounts)
      .where(and(
        eq(accounts.teamId, teamId),
        eq(accounts.name, name)
      ));
    return result;
  }

  async getAccountByEmailAndTeam(teamId: string, email: string): Promise<Account | undefined> {
    const [result] = await db
      .select()
      .from(accounts)
      .where(and(
        eq(accounts.teamId, teamId),
        eq(accounts.email, email)
      ));
    return result;
  }

  // Account Field Definition methods
  async getAccountFieldDefinitions(companyId: string): Promise<AccountFieldDefinition[]> {
    return await db
      .select()
      .from(accountFieldDefinitions)
      .where(eq(accountFieldDefinitions.companyId, companyId));
  }

  async getAccountFieldDefinition(id: string): Promise<AccountFieldDefinition | undefined> {
    const [result] = await db
      .select()
      .from(accountFieldDefinitions)
      .where(eq(accountFieldDefinitions.id, id));
    return result;
  }

  async createAccountFieldDefinition(definition: InsertAccountFieldDefinition): Promise<AccountFieldDefinition> {
    const [result] = await db
      .insert(accountFieldDefinitions)
      .values(definition)
      .returning();
    return result;
  }

  async updateAccountFieldDefinition(id: string, updates: Partial<AccountFieldDefinition>): Promise<AccountFieldDefinition> {
    const [result] = await db
      .update(accountFieldDefinitions)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(accountFieldDefinitions.id, id))
      .returning();
    return result;
  }

  async deleteAccountFieldDefinition(id: string): Promise<void> {
    await db
      .delete(accountFieldDefinitions)
      .where(eq(accountFieldDefinitions.id, id));
  }

  // Account Field Value methods
  async getAccountFieldValues(accountId: string): Promise<(AccountFieldValue & { definition: AccountFieldDefinition })[]> {
    return await db
      .select({
        id: accountFieldValues.id,
        accountId: accountFieldValues.accountId,
        definitionId: accountFieldValues.definitionId,
        value: accountFieldValues.value,
        createdAt: accountFieldValues.createdAt,
        updatedAt: accountFieldValues.updatedAt,
        definition: accountFieldDefinitions,
      })
      .from(accountFieldValues)
      .innerJoin(accountFieldDefinitions, eq(accountFieldValues.definitionId, accountFieldDefinitions.id))
      .where(eq(accountFieldValues.accountId, accountId));
  }

  async upsertAccountFieldValue(accountId: string, definitionId: string, value: any): Promise<AccountFieldValue> {
    const existing = await db
      .select()
      .from(accountFieldValues)
      .where(and(
        eq(accountFieldValues.accountId, accountId),
        eq(accountFieldValues.definitionId, definitionId)
      ));
    
    if (existing.length > 0) {
      const [result] = await db
        .update(accountFieldValues)
        .set({ value, updatedAt: new Date() })
        .where(eq(accountFieldValues.id, existing[0].id))
        .returning();
      return result;
    } else {
      const [result] = await db
        .insert(accountFieldValues)
        .values({ accountId, definitionId, value })
        .returning();
      return result;
    }
  }

  async deleteAccountFieldValue(id: string): Promise<void> {
    await db
      .delete(accountFieldValues)
      .where(eq(accountFieldValues.id, id));
  }

  // Inbound Email Token Management methods
  async getUserByInboundToken(token: string): Promise<User | undefined> {
    if (!token) return undefined;
    
    try {
      // Hash the provided token to compare with stored hash
      const tokenHash = hashInboundEmailToken(token);
      
      const [user] = await db.select()
        .from(users)
        .where(and(
          eq(users.inboundEmailTokenHash, tokenHash),
          eq(users.inboundEmailEnabled, true)
        ));
        
      return user || undefined;
    } catch (error) {
      console.error('Error looking up user by inbound token:', error);
      return undefined;
    }
  }

  async generateInboundEmailToken(userId: string): Promise<string> {
    const maxRetries = 5;
    let attempts = 0;
    
    while (attempts < maxRetries) {
      try {
        // Generate a new token and its hash
        const { token, hash } = generateInboundEmailTokenAndHash();
        
        // Try to update the user with the new token hash
        const [updatedUser] = await db
          .update(users)
          .set({
            inboundEmailTokenHash: hash,
            inboundEmailRotatedAt: new Date(),
            inboundEmailEnabled: true
          })
          .where(eq(users.id, userId))
          .returning();
          
        if (!updatedUser) {
          throw new Error('User not found');
        }
        
        // Return the plaintext token (not the hash) to the user
        return token;
      } catch (error: any) {
        // Check if it's a unique constraint violation on the hash
        if (error.code === '23505' && error.constraint === 'users_inbound_email_token_hash_unique') {
          attempts++;
          if (attempts >= maxRetries) {
            throw new Error('Unable to generate unique inbound email token after multiple attempts');
          }
          // Continue the loop to try again with a new token
          continue;
        }
        
        // Re-throw other errors
        throw error;
      }
    }
    
    throw new Error('Failed to generate inbound email token');
  }

  async rotateInboundEmailToken(userId: string): Promise<string> {
    return await this.generateInboundEmailToken(userId);
  }

  // Password reset methods implementation
  async setPasswordResetToken(userId: string, token: string, expiresAt: Date): Promise<void> {
    await db.update(users)
      .set({
        passwordResetToken: token,
        passwordResetExpiresAt: expiresAt,
      })
      .where(eq(users.id, userId));
  }

  async getUserByPasswordResetToken(token: string): Promise<User | undefined> {
    const results = await db.select()
      .from(users)
      .where(and(
        eq(users.passwordResetToken, token),
        gte(users.passwordResetExpiresAt, new Date())
      ))
      .limit(1);
    
    return results[0];
  }

  async clearPasswordResetToken(userId: string): Promise<void> {
    await db.update(users)
      .set({
        passwordResetToken: null,
        passwordResetExpiresAt: null,
      })
      .where(eq(users.id, userId));
  }

  async updateUserTimezone(userId: string, timezone: string): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ 
        timezone: timezone || 'UTC',
        lastSeen: new Date()
      })
      .where(eq(users.id, userId))
      .returning();
      
    if (!user) {
      throw new Error('User not found');
    }
    
    return user;
  }

  async getUserEmailSettings(userId: string): Promise<{ inboundEmailEnabled: boolean; timezone: string | null; emailAddress: string | null; tokenRotatedAt: Date | null; }> {
    const [user] = await db.select({
      id: users.id,
      inboundEmailEnabled: users.inboundEmailEnabled,
      timezone: users.timezone,
      inboundEmailTokenHash: users.inboundEmailTokenHash,
      inboundEmailRotatedAt: users.inboundEmailRotatedAt
    }).from(users).where(eq(users.id, userId));
    
    if (!user) {
      throw new Error('User not found');
    }
    
    // If user has a token, generate their email address
    let emailAddress = null;
    if (user.inboundEmailTokenHash && user.inboundEmailEnabled) {
      // Get the domain from environment or use default
      const inboundDomain = process.env.INBOUND_EMAIL_DOMAIN || 'inbound.day0.team';
      // For security, we don't return the actual token, but indicate an email address exists
      emailAddress = `u-${userId}-***@${inboundDomain}`;
    }
    
    return {
      inboundEmailEnabled: user.inboundEmailEnabled || false,
      timezone: user.timezone,
      emailAddress,
      tokenRotatedAt: user.inboundEmailRotatedAt
    };
  }

  async generateInboundEmailTokenWithAddress(userId: string): Promise<{ token: string; fullEmailAddress: string }> {
    const token = await this.generateInboundEmailToken(userId);
    const inboundDomain = process.env.INBOUND_EMAIL_DOMAIN || 'inbound.day0.team';
    const fullEmailAddress = `u-${userId}-${token}@${inboundDomain}`;
    
    return { token, fullEmailAddress };
  }

  // Inbound Email Event Logging methods
  async createInboundEmailEvent(event: InsertInboundEmailEvent): Promise<InboundEmailEvent> {
    try {
      // Use upsert logic - if messageId already exists, return the existing row
      const [result] = await db
        .insert(inboundEmailEvents)
        .values({
          ...event,
          createdAt: new Date()
        })
        .onConflictDoNothing({ target: inboundEmailEvents.messageId })
        .returning();
        
      // If no result from insert (conflict occurred), fetch the existing record
      if (!result) {
        const existing = await this.getInboundEmailEventByMessageId(event.messageId);
        if (existing) {
          return existing;
        }
        throw new Error(`Failed to create or retrieve email event with message ID ${event.messageId}`);
      }
        
      return result;
    } catch (error: any) {
      console.error('Error creating inbound email event:', error);
      throw error;
    }
  }

  async getInboundEmailEventByMessageId(messageId: string): Promise<InboundEmailEvent | undefined> {
    if (!messageId) return undefined;
    
    const [event] = await db
      .select()
      .from(inboundEmailEvents)
      .where(eq(inboundEmailEvents.messageId, messageId));
      
    return event || undefined;
  }

  async getInboundEmailEvents(userId: string, limit: number = 100): Promise<InboundEmailEvent[]> {
    return await db
      .select()
      .from(inboundEmailEvents)
      .where(eq(inboundEmailEvents.userId, userId))
      .orderBy(desc(inboundEmailEvents.createdAt))
      .limit(Math.min(limit, 1000)); // Cap at 1000 for safety
  }

  // Meeting Type methods
  async getMeetingTypes(): Promise<MeetingType[]> {
    return await db
      .select()
      .from(meetingTypes)
      .where(eq(meetingTypes.isActive, true))
      .orderBy(meetingTypes.name);
  }

  async getMeetingTypeById(id: string): Promise<MeetingType | undefined> {
    const [meetingType] = await db
      .select()
      .from(meetingTypes)
      .where(eq(meetingTypes.id, id));
    return meetingType || undefined;
  }

  async getMeetingTypeByNameAndCompany(name: string, companyId: string): Promise<MeetingType | undefined> {
    const [meetingType] = await db
      .select()
      .from(meetingTypes)
      .where(and(eq(meetingTypes.name, name), eq(meetingTypes.companyId, companyId)));
    return meetingType || undefined;
  }

  async createMeetingType(data: InsertMeetingType): Promise<MeetingType> {
    const [meetingType] = await db
      .insert(meetingTypes)
      .values(data)
      .returning();
    return meetingType;
  }

  async updateMeetingType(id: string, updates: Partial<InsertMeetingType>): Promise<MeetingType> {
    const [meetingType] = await db
      .update(meetingTypes)
      .set(updates)
      .where(eq(meetingTypes.id, id))
      .returning();
    return meetingType;
  }

  // Core Meeting methods
  async createMeeting(data: InsertMeeting, createdBy: string): Promise<Meeting> {
    const [meeting] = await db
      .insert(meetings)
      .values({ ...data, createdBy })
      .returning();
    return meeting;
  }

  async getMeetingById(id: string): Promise<(Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'>; sessions: MeetingSession[]; attendees: (MeetingAttendee & { user: Pick<User, 'id' | 'name'> })[] }) | undefined> {
    const [meetingResult] = await db
      .select({
        meeting: meetings,
        meetingType: meetingTypes,
        createdBy: {
          id: users.id,
          name: users.name
        }
      })
      .from(meetings)
      .innerJoin(meetingTypes, eq(meetings.meetingTypeId, meetingTypes.id))
      .innerJoin(users, eq(meetings.createdBy, users.id))
      .where(eq(meetings.id, id));

    if (!meetingResult) return undefined;

    // Get sessions
    const sessions = await db
      .select()
      .from(meetingSessions)
      .where(eq(meetingSessions.meetingId, id))
      .orderBy(meetingSessions.sectionOrder);

    // Get attendees with user info
    const attendeesResult = await db
      .select({
        attendee: meetingAttendees,
        user: {
          id: users.id,
          name: users.name
        }
      })
      .from(meetingAttendees)
      .innerJoin(users, eq(meetingAttendees.userId, users.id))
      .where(eq(meetingAttendees.meetingId, id));

    const attendees = attendeesResult.map(({ attendee, user }) => ({
      ...attendee,
      user
    }));

    return {
      ...meetingResult.meeting,
      meetingType: meetingResult.meetingType,
      createdBy: meetingResult.createdBy,
      sessions,
      attendees
    } as Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'>; sessions: MeetingSession[]; attendees: (MeetingAttendee & { user: Pick<User, 'id' | 'name'> })[] };
  }

  async getTeamMeetings(teamId: string, options: { status?: string[]; limit?: number; offset?: number; } = {}): Promise<(Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'> })[]> {
    const { status, limit = 50, offset = 0 } = options;

    let query = db
      .select({
        meeting: meetings,
        meetingType: meetingTypes,
        createdBy: {
          id: users.id,
          name: users.name
        }
      })
      .from(meetings)
      .innerJoin(meetingTypes, eq(meetings.meetingTypeId, meetingTypes.id))
      .innerJoin(users, eq(meetings.createdBy, users.id))
      .where(eq(meetings.teamId, teamId));

    if (status && status.length > 0) {
      // Apply status filter in the main where clause
      query = db
        .select({
          meeting: meetings,
          meetingType: meetingTypes,
          createdBy: {
            id: users.id,
            name: users.name
          }
        })
        .from(meetings)
        .innerJoin(meetingTypes, eq(meetings.meetingTypeId, meetingTypes.id))
        .innerJoin(users, eq(meetings.createdBy, users.id))
        .where(and(eq(meetings.teamId, teamId), inArray(meetings.status, status as any)));
    }

    const results = await query
      .orderBy(desc(meetings.createdAt))
      .limit(limit)
      .offset(offset);

    return results.map(({ meeting, meetingType, createdBy }) => ({
      ...meeting,
      meetingType,
      createdBy
    } as Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'> }));
  }

  async getMeetingsByAllTeams(userId: string, companyId?: string, options: { status?: string[]; limit?: number; offset?: number; } = {}): Promise<(Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'>; team: Pick<Team, 'id' | 'name'> })[]> {
    const { status, limit = 50, offset = 0 } = options;
    
    // Use provided companyId for multi-org isolation, or fallback to user's default company
    let activeCompanyId = companyId;
    
    if (!activeCompanyId) {
      const [requestingUser] = await db
        .select({ companyId: users.companyId })
        .from(users)
        .where(eq(users.id, userId));

      if (!requestingUser) {
        return [];
      }
      activeCompanyId = requestingUser.companyId;
    }

    // Get all teams that the user has access to within the active company
    const userTeams = await db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(and(
        eq(teamMembers.userId, userId),
        eq(teams.companyId, activeCompanyId)
      ));

    const accessibleTeamIds = userTeams.map(ut => ut.teamId);
    
    if (accessibleTeamIds.length === 0) {
      return [];
    }

    // Build conditions array
    const conditions = [inArray(meetings.teamId, accessibleTeamIds)];
    
    if (status && status.length > 0) {
      conditions.push(inArray(meetings.status, status as any));
    }

    const results = await db
      .select({
        meeting: meetings,
        meetingType: meetingTypes,
        createdBy: {
          id: users.id,
          name: users.name
        },
        team: {
          id: teams.id,
          name: teams.name
        }
      })
      .from(meetings)
      .innerJoin(meetingTypes, eq(meetings.meetingTypeId, meetingTypes.id))
      .innerJoin(users, eq(meetings.createdBy, users.id))
      .innerJoin(teams, eq(meetings.teamId, teams.id))
      .where(and(...conditions))
      .orderBy(desc(meetings.createdAt))
      .limit(limit)
      .offset(offset);

    return results.map(({ meeting, meetingType, createdBy, team }) => ({
      ...meeting,
      meetingType,
      createdBy,
      team
    } as Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'>; team: Pick<Team, 'id' | 'name'> }));
  }

  async updateMeeting(id: string, updates: Partial<InsertMeeting>): Promise<Meeting> {
    const [meeting] = await db
      .update(meetings)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(meetings.id, id))
      .returning();
    return meeting;
  }

  async startMeeting(id: string): Promise<Meeting> {
    const [meeting] = await db
      .update(meetings)
      .set({ 
        status: 'in_progress', 
        startedAt: new Date(),
        totalPausedMs: 0, // Reset paused time on start
        pausedAt: null,
        updatedAt: new Date()
      })
      .where(eq(meetings.id, id))
      .returning();
    return meeting;
  }

  async pauseMeeting(id: string): Promise<Meeting> {
    const [meeting] = await db
      .update(meetings)
      .set({ 
        status: 'paused',
        pausedAt: new Date(), // CRITICAL: Store when paused
        updatedAt: new Date()
      })
      .where(eq(meetings.id, id))
      .returning();
    return meeting;
  }

  async resumeMeeting(id: string): Promise<Meeting> {
    // CRITICAL: First get current meeting to calculate paused duration
    const [currentMeeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, id));
      
    if (!currentMeeting) {
      throw new Error("Meeting not found");
    }
    
    let additionalPausedMs = 0;
    if (currentMeeting.pausedAt) {
      // Calculate how long the meeting was paused
      additionalPausedMs = Date.now() - new Date(currentMeeting.pausedAt).getTime();
    }
    
    const [meeting] = await db
      .update(meetings)
      .set({ 
        status: 'in_progress',
        totalPausedMs: (currentMeeting.totalPausedMs || 0) + additionalPausedMs, // CRITICAL: Accumulate paused time
        pausedAt: null, // Clear paused timestamp
        updatedAt: new Date()
      })
      .where(eq(meetings.id, id))
      .returning();
    return meeting;
  }

  async completeMeeting(id: string, notes?: string): Promise<Meeting> {
    const now = new Date();
    
    // Get current meeting to calculate duration
    const [currentMeeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, id));

    if (!currentMeeting) {
      throw new Error('Meeting not found');
    }

    let actualDuration: number | undefined;
    if (currentMeeting.startedAt) {
      actualDuration = Math.round((now.getTime() - currentMeeting.startedAt.getTime()) / 60000); // duration in minutes
    }

    const updateData: any = {
      status: 'completed',
      endedAt: now,
      updatedAt: now
    };

    if (actualDuration) {
      updateData.actualDuration = actualDuration;
    }

    if (notes) {
      updateData.notes = notes;
    }

    const [meeting] = await db
      .update(meetings)
      .set(updateData)
      .where(eq(meetings.id, id))
      .returning();
    return meeting;
  }

  async cancelMeeting(id: string): Promise<Meeting> {
    const [meeting] = await db
      .update(meetings)
      .set({ 
        status: 'cancelled',
        updatedAt: new Date()
      })
      .where(eq(meetings.id, id))
      .returning();
    return meeting;
  }

  // Meeting Session methods
  async createMeetingSessions(meetingId: string, agendaSections: { sectionName: string; sectionOrder: number; plannedDuration?: number; }[]): Promise<MeetingSession[]> {
    const sessionsData = agendaSections.map(section => ({
      meetingId,
      sectionName: section.sectionName,
      sectionOrder: section.sectionOrder,
      plannedDuration: section.plannedDuration,
      status: 'pending' as const
    }));

    const sessions = await db
      .insert(meetingSessions)
      .values(sessionsData)
      .returning();
    
    return sessions;
  }

  async getMeetingSessions(meetingId: string): Promise<MeetingSession[]> {
    const sessions = await db
      .select()
      .from(meetingSessions)
      .where(eq(meetingSessions.meetingId, meetingId))
      .orderBy(meetingSessions.sectionOrder);
    
    // CRITICAL: Auto-create sessions from meeting type's agenda template if none exist
    if (sessions.length === 0) {
      await this.ensureMeetingAgendaSessions(meetingId);
      // Refetch after auto-creation
      return await db
        .select()
        .from(meetingSessions)
        .where(eq(meetingSessions.meetingId, meetingId))
        .orderBy(meetingSessions.sectionOrder);
    }
    
    return sessions;
  }

  async startMeetingSession(sessionId: string): Promise<MeetingSession> {
    const now = new Date();
    const [session] = await db
      .update(meetingSessions)
      .set({ 
        status: 'in_progress',
        startedAt: now,
        lastStartedAt: now, // FIXED: Set lastStartedAt for timer calculation
        totalPausedMs: 0, // Reset paused time on start
        pausedAt: null
      })
      .where(eq(meetingSessions.id, sessionId))
      .returning();
    return session;
  }

  async completeMeetingSession(sessionId: string, notes?: string): Promise<MeetingSession> {
    const now = new Date();
    
    // Get current session to calculate duration
    const [currentSession] = await db
      .select()
      .from(meetingSessions)
      .where(eq(meetingSessions.id, sessionId));

    if (!currentSession) {
      throw new Error('Meeting session not found');
    }

    let actualDuration: number | undefined;
    if (currentSession.startedAt) {
      // CRITICAL: Subtract paused time from actual duration
      const elapsedMs = now.getTime() - currentSession.startedAt.getTime() - (currentSession.totalPausedMs || 0);
      actualDuration = Math.round(elapsedMs / 60000); // duration in minutes
    }

    const updateData: any = {
      status: 'completed',
      endedAt: now
    };

    if (actualDuration) {
      updateData.actualDuration = actualDuration;
    }

    if (notes) {
      updateData.notes = notes;
    }

    const [session] = await db
      .update(meetingSessions)
      .set(updateData)
      .where(eq(meetingSessions.id, sessionId))
      .returning();
    return session;
  }

  async updateMeetingSessionNotes(sessionId: string, notes: string): Promise<MeetingSession> {
    const [session] = await db
      .update(meetingSessions)
      .set({ notes })
      .where(eq(meetingSessions.id, sessionId))
      .returning();
    return session;
  }
  
  // CRITICAL: Add missing session pause/resume/skip methods
  async pauseMeetingSession(sessionId: string): Promise<MeetingSession> {
    const [session] = await db
      .update(meetingSessions)
      .set({ 
        // Keep status as in_progress but mark when paused
        pausedAt: new Date()
      })
      .where(eq(meetingSessions.id, sessionId))
      .returning();
    return session;
  }
  
  async resumeMeetingSession(sessionId: string): Promise<MeetingSession> {
    // First get current session to calculate paused duration
    const [currentSession] = await db
      .select()
      .from(meetingSessions)
      .where(eq(meetingSessions.id, sessionId));
      
    if (!currentSession) {
      throw new Error("Session not found");
    }
    
    const now = new Date();
    let additionalPausedMs = 0;
    if (currentSession.pausedAt) {
      // Calculate how long the session was paused
      additionalPausedMs = now.getTime() - new Date(currentSession.pausedAt).getTime();
    }
    
    const [session] = await db
      .update(meetingSessions)
      .set({ 
        status: 'in_progress',
        lastStartedAt: now, // FIXED: Set lastStartedAt for timer calculation after resume
        totalPausedMs: (currentSession.totalPausedMs || 0) + additionalPausedMs,
        pausedAt: null // Clear paused timestamp
      })
      .where(eq(meetingSessions.id, sessionId))
      .returning();
    return session;
  }
  
  async skipMeetingSession(sessionId: string): Promise<MeetingSession> {
    const [session] = await db
      .update(meetingSessions)
      .set({ 
        status: 'skipped',
        endedAt: new Date(),
        pausedAt: null // Clear paused timestamp
      })
      .where(eq(meetingSessions.id, sessionId))
      .returning();
    return session;
  }

  // Automatic Section Timing methods
  async getMeetingSectionTimes(meetingId: string): Promise<{sectionKey: string, totalMs: number, plannedDurationMin: number | null, status: string, lastStartedAt: Date | null}[]> {
    const sessions = await db
      .select()
      .from(meetingSessions)
      .where(eq(meetingSessions.meetingId, meetingId))
      .orderBy(meetingSessions.sectionOrder);

    // Map session names to section keys - supports variations like "Segue (Wins)" -> "segue"
    const getSectionKey = (sectionName: string): string => {
      const normalized = sectionName.toLowerCase();
      if (normalized.startsWith('segue')) return 'segue';
      if (normalized.startsWith('scorecard')) return 'scorecard';
      if (normalized.startsWith('goals') || normalized === 'goals') return 'goals';
      if (normalized.startsWith('headlines')) return 'headlines';
      if (normalized.startsWith('todo') || normalized.startsWith('to-do')) return 'todos';
      if (normalized.startsWith('ids') || normalized.includes('identify')) return 'ids';
      if (normalized.startsWith('conclude')) return 'conclude';
      if (normalized.startsWith('overview')) return 'overview';
      return normalized;
    };

    return sessions.map(session => ({
      sectionKey: getSectionKey(session.sectionName),
      totalMs: session.totalMs || 0,
      plannedDurationMin: session.plannedDuration,
      status: session.status ?? 'pending',
      lastStartedAt: session.lastStartedAt
    }));
  }

  async enterSection(meetingId: string, sectionKey: string, now: Date): Promise<MeetingSession> {
    // Normalize section key for consistent handling
    const normalizedKey = sectionKey.toLowerCase();
    
    // Validate sectionKey
    const validSections = ['overview', 'goals', 'scorecard', 'headlines', 'todos', 'segue', 'ids', 'conclude'];
    if (!validSections.includes(normalizedKey)) {
      throw new Error(`Invalid section key: ${sectionKey}. Must be one of: ${validSections.join(', ')}`);
    }

    // Map section keys to actual session names used in Weekly Pulse
    const sectionNameMap: Record<string, string> = {
      'segue': 'Segue',
      'scorecard': 'Scorecard',  // Changed from 'Scorecard Review'
      'goals': 'Goals',  // Changed from 'Goals Review'
      'headlines': 'Headlines',
      'todos': 'ToDos',  // Changed from 'To-Do List'
      'ids': 'IDS (Issues)',  // Changed from 'IDS (Issues/Discussions)'
      'conclude': 'Conclude',
      'overview': 'Overview'  // Fallback for overview
    };

    const sessionName = sectionNameMap[normalizedKey] || normalizedKey;

    // Check if meeting is in progress
    const [meeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, meetingId));

    if (!meeting) {
      throw new Error('Meeting not found');
    }

    if (meeting.status !== 'in_progress') {
      throw new Error('Cannot enter section: meeting is not in progress');
    }

    // Find existing session - use ILIKE pattern to match variations like "Segue (Wins)" for "Segue"
    // First try exact match, then try pattern match
    let existingSession = await db
      .select()
      .from(meetingSessions)
      .where(
        and(
          eq(meetingSessions.meetingId, meetingId),
          eq(meetingSessions.sectionName, sessionName)
        )
      )
      .then(rows => rows[0]);

    // If no exact match, try pattern match (e.g., "Segue" matches "Segue (Wins)")
    if (!existingSession) {
      existingSession = await db
        .select()
        .from(meetingSessions)
        .where(
          and(
            eq(meetingSessions.meetingId, meetingId),
            sql`${meetingSessions.sectionName} ILIKE ${sessionName + '%'}`
          )
        )
        .then(rows => rows[0]);
    }

    if (existingSession) {
      // If already in progress, do nothing
      if (existingSession.status === 'in_progress') {
        return existingSession;
      }

      // Update existing session
      const [updatedSession] = await db
        .update(meetingSessions)
        .set({
          status: 'in_progress',
          lastStartedAt: now
        })
        .where(eq(meetingSessions.id, existingSession.id))
        .returning();

      return updatedSession;
    } else {
      // CRITICAL: Do NOT create new sessions - only update existing ones from the agenda
      // If session doesn't exist, log a warning and throw an error
      console.warn(`⚠️ No session found for section "${sessionName}" in meeting ${meetingId}. Check agenda template.`);
      throw new Error(`Session not found for section: ${sectionKey}. Please ensure the meeting has an agenda configured.`);
    }
  }

  async leaveSection(meetingId: string, sectionKey: string, now: Date): Promise<MeetingSession> {
    // Normalize section key for consistent handling
    const normalizedKey = sectionKey.toLowerCase();
    
    // Validate sectionKey
    const validSections = ['overview', 'goals', 'scorecard', 'headlines', 'todos', 'segue', 'ids', 'conclude'];
    if (!validSections.includes(normalizedKey)) {
      throw new Error(`Invalid section key: ${sectionKey}. Must be one of: ${validSections.join(', ')}`);
    }

    // Map section keys to actual session names used in Weekly Pulse
    const sectionNameMap: Record<string, string> = {
      'segue': 'Segue',
      'scorecard': 'Scorecard',  // Changed from 'Scorecard Review'
      'goals': 'Goals',  // Changed from 'Goals Review'
      'headlines': 'Headlines',
      'todos': 'ToDos',  // Changed from 'To-Do List'
      'ids': 'IDS (Issues)',  // Changed from 'IDS (Issues/Discussions)'
      'conclude': 'Conclude',
      'overview': 'Overview'  // Fallback for overview
    };

    const sessionName = sectionNameMap[normalizedKey] || normalizedKey;

    // Find existing session - use ILIKE pattern to match variations like "Segue (Wins)" for "Segue"
    // First try exact match, then try pattern match
    let existingSession = await db
      .select()
      .from(meetingSessions)
      .where(
        and(
          eq(meetingSessions.meetingId, meetingId),
          eq(meetingSessions.sectionName, sessionName)
        )
      )
      .then(rows => rows[0]);

    // If no exact match, try pattern match (e.g., "Segue" matches "Segue (Wins)")
    if (!existingSession) {
      existingSession = await db
        .select()
        .from(meetingSessions)
        .where(
          and(
            eq(meetingSessions.meetingId, meetingId),
            sql`${meetingSessions.sectionName} ILIKE ${sessionName + '%'}`
          )
        )
        .then(rows => rows[0]);
    }

    if (!existingSession) {
      throw new Error(`Session not found for section: ${sectionKey}`);
    }

    // Only calculate elapsed time if session was in progress AND had a valid start time
    let additionalMs = 0;
    if (existingSession.status === 'in_progress' && existingSession.lastStartedAt) {
      additionalMs = now.getTime() - new Date(existingSession.lastStartedAt).getTime();
      // Ensure non-negative timing (guard against clock skew)
      additionalMs = Math.max(0, additionalMs);
    }

    // Check meeting status to determine new session status
    const [meeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, meetingId));

    const newStatus = meeting?.status === 'completed' ? 'completed' : 'pending';

    // Update session - only add time if we calculated it
    const [updatedSession] = await db
      .update(meetingSessions)
      .set({
        status: newStatus,
        lastStartedAt: null,
        totalMs: (existingSession.totalMs || 0) + additionalMs
      })
      .where(eq(meetingSessions.id, existingSession.id))
      .returning();

    return updatedSession;
  }

  // Meeting Attendee methods
  async addMeetingAttendees(meetingId: string, userIds: string[]): Promise<MeetingAttendee[]> {
    const attendeesData = userIds.map(userId => ({
      meetingId,
      userId,
      status: 'invited' as const
    }));

    const attendees = await db
      .insert(meetingAttendees)
      .values(attendeesData)
      .returning();
    
    return attendees;
  }

  async getMeetingAttendees(meetingId: string): Promise<(MeetingAttendee & { user: Pick<User, 'id' | 'name'> })[]> {
    const attendeesResult = await db
      .select({
        attendee: meetingAttendees,
        user: {
          id: users.id,
          name: users.name
        }
      })
      .from(meetingAttendees)
      .innerJoin(users, eq(meetingAttendees.userId, users.id))
      .where(eq(meetingAttendees.meetingId, meetingId));

    return attendeesResult.map(({ attendee, user }) => ({
      ...attendee,
      user
    }));
  }

  async updateAttendeeStatus(attendeeId: string, status: 'invited' | 'accepted' | 'declined' | 'attended'): Promise<MeetingAttendee> {
    const [attendee] = await db
      .update(meetingAttendees)
      .set({ status })
      .where(eq(meetingAttendees.id, attendeeId))
      .returning();
    return attendee;
  }

  async recordAttendeeJoin(attendeeId: string): Promise<MeetingAttendee> {
    const [attendee] = await db
      .update(meetingAttendees)
      .set({ 
        status: 'attended',
        joinedAt: new Date()
      })
      .where(eq(meetingAttendees.id, attendeeId))
      .returning();
    return attendee;
  }

  async recordAttendeeLeave(attendeeId: string): Promise<MeetingAttendee> {
    const [attendee] = await db
      .update(meetingAttendees)
      .set({ 
        leftAt: new Date()
      })
      .where(eq(meetingAttendees.id, attendeeId))
      .returning();
    return attendee;
  }

  // SECURITY: Get individual attendee by ID for authorization checks
  async getMeetingAttendee(attendeeId: string): Promise<MeetingAttendee | undefined> {
    const [result] = await db
      .select()
      .from(meetingAttendees)
      .where(eq(meetingAttendees.id, attendeeId))
      .limit(1);
    
    return result;
  }

  // SECURITY: Get individual session by ID for authorization checks
  async getMeetingSession(sessionId: string): Promise<MeetingSession | undefined> {
    const [result] = await db
      .select()
      .from(meetingSessions)
      .where(eq(meetingSessions.id, sessionId))
      .limit(1);
    
    return result;
  }

  // Meeting Analytics and History methods
  async getMeetingHistory(teamId: string, limit: number = 50): Promise<(Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'> })[]> {
    const results = await db
      .select({
        meeting: meetings,
        meetingType: meetingTypes,
        createdBy: {
          id: users.id,
          name: users.name
        }
      })
      .from(meetings)
      .innerJoin(meetingTypes, eq(meetings.meetingTypeId, meetingTypes.id))
      .innerJoin(users, eq(meetings.createdBy, users.id))
      .where(eq(meetings.teamId, teamId))
      .orderBy(desc(meetings.createdAt))
      .limit(limit);

    return results.map(({ meeting, meetingType, createdBy }) => ({
      ...meeting,
      meetingType,
      createdBy
    } as Meeting & { meetingType: MeetingType; createdBy: Pick<User, 'id' | 'name'> }));
  }

  async getMeetingStats(teamId: string, dateRange?: { start: Date; end: Date; }): Promise<{ totalMeetings: number; averageDuration: number; completionRate: number; attendanceRate: number; }> {
    // Build base query conditions
    const baseConditions = dateRange 
      ? and(
          eq(meetings.teamId, teamId),
          gte(meetings.createdAt, dateRange.start),
          lte(meetings.createdAt, dateRange.end)
        )
      : eq(meetings.teamId, teamId);

    // Get meetings data
    const meetingsData = await db
      .select({
        id: meetings.id,
        status: meetings.status,
        actualDuration: meetings.actualDuration,
        plannedDuration: meetings.plannedDuration,
        createdAt: meetings.createdAt
      })
      .from(meetings)
      .where(baseConditions);

    // Get attendee data for attendance calculation  
    const attendeeData = await db
      .select({
        meetingId: meetingAttendees.meetingId,
        status: meetingAttendees.status,
        userId: meetingAttendees.userId
      })
      .from(meetingAttendees)
      .innerJoin(meetings, eq(meetingAttendees.meetingId, meetings.id))
      .where(baseConditions);

    const totalMeetings = meetingsData.length;
    const completedMeetings = meetingsData.filter(m => m.status === 'completed').length;
    const meetingsWithDuration = meetingsData.filter(m => m.actualDuration && m.actualDuration > 0);
    const averageDuration = meetingsWithDuration.length > 0 
      ? meetingsWithDuration.reduce((sum, m) => sum + (m.actualDuration || 0), 0) / meetingsWithDuration.length 
      : 0;

    const completionRate = totalMeetings > 0 ? (completedMeetings / totalMeetings) * 100 : 0;

    // Calculate attendance rate
    const totalInvited = attendeeData.length;
    const attendedCount = attendeeData.filter((a: any) => a.status === 'attended').length;
    const attendanceRate = totalInvited > 0 ? (attendedCount / totalInvited) * 100 : 0;

    return {
      totalMeetings,
      averageDuration: Math.round(averageDuration),
      completionRate: Math.round(completionRate * 100) / 100,
      attendanceRate: Math.round(attendanceRate * 100) / 100
    };
  }

  // Meeting Agenda methods
  async getMeetingAgendas(teamId: string): Promise<(MeetingAgenda & { sections: MeetingAgendaSection[] })[]> {
    const agendas = await db
      .select()
      .from(meetingAgendas)
      .where(eq(meetingAgendas.teamId, teamId))
      .orderBy(desc(meetingAgendas.isDefault), asc(meetingAgendas.name));

    const agendasWithSections = await Promise.all(
      agendas.map(async (agenda) => {
        const sections = await db
          .select()
          .from(meetingAgendaSections)
          .where(eq(meetingAgendaSections.agendaId, agenda.id))
          .orderBy(asc(meetingAgendaSections.sortOrder));
        return { ...agenda, sections };
      })
    );

    return agendasWithSections;
  }

  async getMeetingAgendaById(id: string): Promise<(MeetingAgenda & { sections: MeetingAgendaSection[] }) | undefined> {
    const [agenda] = await db
      .select()
      .from(meetingAgendas)
      .where(eq(meetingAgendas.id, id));

    if (!agenda) return undefined;

    const sections = await db
      .select()
      .from(meetingAgendaSections)
      .where(eq(meetingAgendaSections.agendaId, id))
      .orderBy(asc(meetingAgendaSections.sortOrder));

    return { ...agenda, sections };
  }

  async getDefaultMeetingAgenda(teamId: string): Promise<(MeetingAgenda & { sections: MeetingAgendaSection[] }) | undefined> {
    const [agenda] = await db
      .select()
      .from(meetingAgendas)
      .where(and(eq(meetingAgendas.teamId, teamId), eq(meetingAgendas.isDefault, true)));

    if (!agenda) return undefined;

    const sections = await db
      .select()
      .from(meetingAgendaSections)
      .where(eq(meetingAgendaSections.agendaId, agenda.id))
      .orderBy(asc(meetingAgendaSections.sortOrder));

    return { ...agenda, sections };
  }

  async createMeetingAgenda(data: InsertMeetingAgenda, createdBy: string): Promise<MeetingAgenda> {
    const [agenda] = await db
      .insert(meetingAgendas)
      .values({ ...data, createdBy })
      .returning();
    return agenda;
  }

  async updateMeetingAgenda(id: string, updates: Partial<InsertMeetingAgenda>): Promise<MeetingAgenda> {
    const [agenda] = await db
      .update(meetingAgendas)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(meetingAgendas.id, id))
      .returning();
    return agenda;
  }

  async deleteMeetingAgenda(id: string): Promise<void> {
    await db.delete(meetingAgendas).where(eq(meetingAgendas.id, id));
  }

  async setDefaultMeetingAgenda(teamId: string, agendaId: string): Promise<void> {
    // First, unset any existing default for this team
    await db
      .update(meetingAgendas)
      .set({ isDefault: false })
      .where(eq(meetingAgendas.teamId, teamId));

    // Then set the new default
    await db
      .update(meetingAgendas)
      .set({ isDefault: true })
      .where(eq(meetingAgendas.id, agendaId));
  }

  // Meeting Agenda Section methods
  async createMeetingAgendaSection(data: InsertMeetingAgendaSection): Promise<MeetingAgendaSection> {
    const [section] = await db
      .insert(meetingAgendaSections)
      .values(data)
      .returning();
    return section;
  }

  async updateMeetingAgendaSection(id: string, updates: Partial<InsertMeetingAgendaSection>): Promise<MeetingAgendaSection> {
    const [section] = await db
      .update(meetingAgendaSections)
      .set(updates)
      .where(eq(meetingAgendaSections.id, id))
      .returning();
    return section;
  }

  async deleteMeetingAgendaSection(id: string): Promise<void> {
    await db.delete(meetingAgendaSections).where(eq(meetingAgendaSections.id, id));
  }

  async reorderMeetingAgendaSections(agendaId: string, sectionIds: string[]): Promise<void> {
    // Apply all sortOrder updates atomically so a failure leaves the prior order intact
    await db.transaction(async (tx) => {
      await Promise.all(
        sectionIds.map((id, index) =>
          tx
            .update(meetingAgendaSections)
            .set({ sortOrder: index })
            .where(and(eq(meetingAgendaSections.id, id), eq(meetingAgendaSections.agendaId, agendaId)))
        )
      );
    });
  }

  // Meeting Attendee Feedback methods
  async getMeetingFeedback(meetingId: string): Promise<(MeetingAttendeeFeedback & { user: Pick<User, 'id' | 'name'> })[]> {
    const results = await db
      .select({
        feedback: meetingAttendeeFeedback,
        user: {
          id: users.id,
          name: users.name
        }
      })
      .from(meetingAttendeeFeedback)
      .innerJoin(users, eq(meetingAttendeeFeedback.userId, users.id))
      .where(eq(meetingAttendeeFeedback.meetingId, meetingId));

    return results.map(({ feedback, user }) => ({ ...feedback, user }));
  }

  async submitMeetingFeedback(data: InsertMeetingAttendeeFeedback): Promise<MeetingAttendeeFeedback> {
    // Upsert - update if exists, insert if not
    const existing = await db
      .select()
      .from(meetingAttendeeFeedback)
      .where(and(
        eq(meetingAttendeeFeedback.meetingId, data.meetingId),
        eq(meetingAttendeeFeedback.userId, data.userId)
      ));

    if (existing.length > 0) {
      const [feedback] = await db
        .update(meetingAttendeeFeedback)
        .set({ rating: data.rating, notes: data.notes, isAbsent: data.isAbsent, submittedAt: new Date() })
        .where(eq(meetingAttendeeFeedback.id, existing[0].id))
        .returning();
      return feedback;
    }

    const [feedback] = await db
      .insert(meetingAttendeeFeedback)
      .values(data)
      .returning();
    return feedback;
  }

  async markAttendeeAbsent(meetingId: string, userId: string): Promise<MeetingAttendeeFeedback> {
    return this.submitMeetingFeedback({ meetingId, userId, isAbsent: true, rating: null });
  }

  async getMeetingAverageRating(meetingId: string): Promise<number | null> {
    const feedback = await db
      .select({ rating: meetingAttendeeFeedback.rating })
      .from(meetingAttendeeFeedback)
      .where(and(
        eq(meetingAttendeeFeedback.meetingId, meetingId),
        eq(meetingAttendeeFeedback.isAbsent, false)
      ));

    const ratings = feedback.filter(f => f.rating !== null).map(f => f.rating as number);
    if (ratings.length === 0) return null;
    return ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
  }

  // Default Meeting Type Creation
  async createDefaultWeeklyPulseMeetingType(companyId: string): Promise<MeetingType> {
    // Check if Weekly Pulse meeting type already exists
    const existingTypes = await db
      .select()
      .from(meetingTypes)
      .where(eq(meetingTypes.name, 'Team Weekly Pulse'));

    if (existingTypes.length > 0) {
      return existingTypes[0];
    }

    // Create the Weekly Pulse meeting type with proper agenda template
    const weeklyPulseAgenda = [
      {
        sectionName: 'Segue',
        plannedDuration: 5,
        description: 'Good news sharing and personal updates'
      },
      {
        sectionName: 'Scorecard',
        plannedDuration: 5,
        description: 'Review key metrics and performance indicators'
      },
      {
        sectionName: 'Goals',
        plannedDuration: 5,
        description: 'Review progress on quarterly and annual goals'
      },
      {
        sectionName: 'Headlines',
        plannedDuration: 5,
        description: 'Share important updates and announcements'
      },
      {
        sectionName: 'ToDos',
        plannedDuration: 5,
        description: 'Review action items and commitments'
      },
      {
        sectionName: 'IDS (Issues)',
        plannedDuration: 60,
        description: 'Identify, Discuss, and Solve issues using IDS process'
      },
      {
        sectionName: 'Conclude',
        plannedDuration: 5,
        description: 'Recap decisions and next steps'
      }
    ];

    const weeklyPulseMeetingType = await this.createMeetingType({
      companyId,
      name: 'Team Weekly Pulse',
      description: 'Weekly team meeting following the EOS Level 10 Meeting format',
      defaultDuration: 90, // Total of all section durations
      agendaTemplate: weeklyPulseAgenda,
      isActive: true
    });

    return weeklyPulseMeetingType;
  }

  // CRITICAL: Auto-create sessions from meeting type's agenda template
  async ensureMeetingAgendaSessions(meetingId: string): Promise<MeetingSession[]> {
    try {
      // Get meeting details
      const meeting = await this.getMeetingById(meetingId);
      if (!meeting) {
        throw new Error('Meeting not found');
      }
      
      // Get the meeting type to retrieve its agenda template
      const meetingType = await this.getMeetingTypeById(meeting.meetingTypeId);
      if (!meetingType) {
        console.log(`⚠️ No meeting type found for meeting ${meetingId}, skipping session creation`);
        return [];
      }
      
      let agendaSections: { sectionName: string; sectionOrder: number; plannedDuration: number }[] = [];
      
      // Check if meeting type has an agenda template
      if (meetingType.agendaTemplate && Array.isArray(meetingType.agendaTemplate)) {
        // Use the meeting type's agenda template
        // Handle various field name conventions from frontend
        // IMPORTANT: Use typeof checks instead of || for sortOrder since 0 is a valid value
        agendaSections = (meetingType.agendaTemplate as any[]).map((section, index) => ({
          sectionName: section.name || section.sectionName || section.title || 'Section',
          sectionOrder: typeof section.sortOrder === 'number' ? section.sortOrder + 1 
                      : typeof section.order === 'number' ? section.order 
                      : typeof section.sectionOrder === 'number' ? section.sectionOrder 
                      : index + 1,
          plannedDuration: section.durationMinutes || section.duration || section.plannedDuration || 5
        }));
        console.log(`🔄 Auto-creating ${agendaSections.length} sessions from meeting type "${meetingType.name}" template for meeting ${meetingId}:`, agendaSections);
      } else {
        // Fallback: Use default Weekly Pulse agenda for "Team Weekly Pulse" meetings
        if (meetingType.name === 'Team Weekly Pulse') {
          agendaSections = [
            { sectionName: 'Segue', sectionOrder: 1, plannedDuration: 5 },
            { sectionName: 'Scorecard', sectionOrder: 2, plannedDuration: 5 },
            { sectionName: 'Goals', sectionOrder: 3, plannedDuration: 5 },
            { sectionName: 'Headlines', sectionOrder: 4, plannedDuration: 5 },
            { sectionName: 'ToDos', sectionOrder: 5, plannedDuration: 5 },
            { sectionName: 'IDS (Issues)', sectionOrder: 6, plannedDuration: 60 },
            { sectionName: 'Conclude', sectionOrder: 7, plannedDuration: 5 }
          ];
          console.log(`🔄 Auto-creating default Weekly Pulse sessions for meeting ${meetingId}`);
        } else {
          console.log(`⚠️ Meeting type "${meetingType.name}" has no agenda template, skipping session creation`);
          return [];
        }
      }
      
      if (agendaSections.length === 0) {
        console.log(`⚠️ No agenda sections to create for meeting ${meetingId}`);
        return [];
      }
      
      const sessions = await this.createMeetingSessions(meetingId, agendaSections);
      console.log(`✅ Created ${sessions.length} sessions for meeting ${meetingId}`);
      
      return sessions;
    } catch (error) {
      console.error('❌ Error creating meeting agenda sessions:', error);
      throw error;
    }
  }

  // Legacy alias for backwards compatibility
  async ensureWeeklyPulseSessions(meetingId: string): Promise<MeetingSession[]> {
    return this.ensureMeetingAgendaSessions(meetingId);
  }

  // Initialize default meeting types (can be called during app startup)
  async initializeDefaultMeetingTypes(companyId: string): Promise<void> {
    try {
      await this.createDefaultWeeklyPulseMeetingType(companyId);
      console.log('✅ Default meeting types initialized successfully');
    } catch (error) {
      console.error('❌ Error initializing default meeting types:', error);
      throw error;
    }
  }

  // Team Meeting Data Integration methods
  async getTeamMeetingData(teamId: string): Promise<{ goals: Goal[]; todos: Todo[]; scorecards: any[]; headlines: Headline[]; teamStats: any; }> {
    // Get active goals for the team via junction table
    const teamGoals = await db
      .select({ goal: goals })
      .from(goals)
      .innerJoin(goalTeams, eq(goals.id, goalTeams.goalId))
      .where(and(
        eq(goalTeams.teamId, teamId),
        eq(goals.archived, false)
      ))
      .orderBy(desc(goals.createdAt));

    // Get pending todos for the team
    const teamTodos = await db
      .select()
      .from(todos)
      .where(and(
        eq(todos.teamId, teamId),
        eq(todos.archived, false),
        ne(todos.status, 'completed')
      ))
      .orderBy(desc(todos.createdAt));

    // Get recent scorecard entries for the team
    const teamScorecards = await db
      .select({
        scorecard: scorecards,
        entries: sql<any[]>`
          COALESCE(
            json_agg(
              json_build_object(
                'id', ${scorecardEntries.id},
                'lineItemId', ${scorecardEntries.lineItemId},
                'value', ${scorecardEntries.value},
                'periodStart', ${scorecardEntries.periodStart},
                'periodEnd', ${scorecardEntries.periodEnd}
              )
            ) FILTER (WHERE ${scorecardEntries.id} IS NOT NULL),
            '[]'::json
          )
        `
      })
      .from(scorecards)
      .leftJoin(scorecardEntries, eq(scorecards.id, scorecardEntries.scorecardId))
      .where(and(
        eq(scorecards.teamId, teamId),
        eq(scorecards.isActive, true)
      ))
      .groupBy(scorecards.id)
      .orderBy(desc(scorecards.createdAt));

    // Get headlines visible to the team that are NOT archived for THIS team.
    // We use the per-team status table; legacy rows fall back to headlines.status.
    const teamHeadlinesRaw = await db
      .select({ headline: headlines, perTeamStatus: headlineTeamStatus.status })
      .from(headlines)
      .leftJoin(
        headlineTeamStatus,
        and(
          eq(headlineTeamStatus.headlineId, headlines.id),
          eq(headlineTeamStatus.teamId, teamId),
        ),
      )
      .where(sql`${teamId} = ANY(${headlines.teamIds})`)
      .orderBy(desc(headlines.createdAt));
    const teamHeadlines = teamHeadlinesRaw
      .filter(r => {
        const effective = r.perTeamStatus ?? r.headline.status ?? 'active';
        return effective !== 'archived';
      })
      .map(r => ({ ...r.headline, status: r.perTeamStatus ?? r.headline.status ?? 'active' }));

    // Get basic team stats
    const teamStats = await this.getDashboardStats(teamId);

    return {
      goals: teamGoals.map(result => result.goal),
      todos: teamTodos,
      scorecards: teamScorecards,
      headlines: teamHeadlines,
      teamStats
    };
  }

  // Check if two users share any teams (for authorization)
  async usersShareTeams(userId1: string, userId2: string): Promise<boolean> {
    // Get teams for user1
    const user1Teams = await db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId1));
    
    if (user1Teams.length === 0) {
      return false;
    }
    
    // Check if user2 is in any of user1's teams
    const user1TeamIds = user1Teams.map(t => t.teamId);
    const sharedTeam = await db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .where(and(
        eq(teamMembers.userId, userId2),
        inArray(teamMembers.teamId, user1TeamIds)
      ))
      .limit(1);
    
    return sharedTeam.length > 0;
  }

  async superSearch(userId: string, companyId: string, query: string, options: { limit: number; types: string[] }) {
    console.log(`🔍 [SEARCH] Super search for user ${userId}, query: "${query}", types:`, options.types);
    
    const searchTerms = `%${query.toLowerCase()}%`;
    const results: Array<{
      id: string;
      type: 'goal' | 'todo' | 'issue' | 'headline' | 'knowledge';
      title: string;
      description?: string;
      assignee?: { id: string; name: string; };
      team?: { id: string; name: string; };
      status?: string;
      priority?: string;
      dueDate?: Date;
      createdAt: Date;
    }> = [];

    const shouldSearch = (type: string) => 
      options.types.includes('all') || options.types.includes(type);

    // First get user's teams that belong to the CURRENT company (needed for all entity types)
    const userTeamsInCompany = await db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(and(
        eq(teamMembers.userId, userId),
        eq(teams.companyId, companyId)
      ));
    
    const userTeamIds = userTeamsInCompany.map(t => t.teamId);
    
    // SECURITY FIX: Only use teams the user is actually a member of
    // Users should NOT see content from public teams they are not members of
    const accessibleTeamIds = userTeamIds;
    console.log(`🔍 [SEARCH DEBUG] accessibleTeamIds (user's teams only):`, accessibleTeamIds, `length:`, accessibleTeamIds.length);

    // Search Goals - from accessible teams, company-scoped, or user-assigned
    if (shouldSearch('goals') || shouldSearch('goal')) {
      const goalResults = await db
        .select({
          goal: goals,
          assignee: users,
          team: teams
        })
        .from(goals)
        .leftJoin(users, eq(goals.assigneeId, users.id))
        .leftJoin(goalTeams, eq(goals.id, goalTeams.goalId))
        .leftJoin(teams, eq(goalTeams.teamId, teams.id))
        .where(
          and(
            eq(goals.archived, false),
            // Filter by company through team association (teams.companyId)
            or(
              eq(teams.companyId, companyId),
              isNull(teams.id) // Include goals without team assignments (personal goals)
            ),
            or(
              ilike(goals.title, searchTerms),
              ilike(goals.description, searchTerms)
            ),
            // Goals must be: in accessible teams, OR company-level priority, OR user is assignee
            or(
              accessibleTeamIds.length > 0 ? inArray(goalTeams.teamId, accessibleTeamIds) : sql`1=0`,
              eq(goals.priority, 'company'),
              eq(goals.assigneeId, userId)
            )
          )
        )
        .limit(Math.ceil(options.limit / 5)); // Distribute limit across entity types

      // Deduplicate goals (might appear multiple times due to multiple team associations)
      const seenGoalIds = new Set<string>();
      goalResults.forEach(row => {
        if (!seenGoalIds.has(row.goal.id)) {
          seenGoalIds.add(row.goal.id);
          results.push({
            id: row.goal.id,
            type: 'goal',
            title: row.goal.title,
            description: row.goal.description || undefined,
            assignee: row.assignee ? { id: row.assignee.id, name: row.assignee.name } : undefined,
            team: row.team ? { id: row.team.id, name: row.team.name } : undefined,
            status: row.goal.status || undefined,
            priority: row.goal.priority || undefined,
            dueDate: row.goal.dueDate || undefined,
            createdAt: row.goal.createdAt || new Date()
          });
        }
      });
    }

    // Search Todos - from accessible teams or user is assignee/creator
    if (shouldSearch('todos') || shouldSearch('todo')) {
      const todoResults = await db
        .select({
          todo: todos,
          assignee: users,
          team: teams
        })
        .from(todos)
        .leftJoin(users, eq(todos.assigneeId, users.id))
        .leftJoin(teams, eq(todos.teamId, teams.id))
        .where(
          and(
            eq(todos.archived, false),
            // Filter by company through team (teams.companyId)
            eq(teams.companyId, companyId),
            or(
              ilike(todos.title, searchTerms),
              ilike(todos.description, searchTerms)
            ),
            // Todos must be: in accessible teams, OR user is assignee, OR user created it
            or(
              accessibleTeamIds.length > 0 ? inArray(todos.teamId, accessibleTeamIds) : sql`1=0`,
              eq(todos.assigneeId, userId),
              eq(todos.createdBy, userId)
            )
          )
        )
        .limit(Math.ceil(options.limit / 5));

      todoResults.forEach(row => {
        results.push({
          id: row.todo.id,
          type: 'todo',
          title: row.todo.title,
          description: row.todo.description || undefined,
          assignee: row.assignee ? { id: row.assignee.id, name: row.assignee.name } : undefined,
          team: row.team ? { id: row.team.id, name: row.team.name } : undefined,
          status: row.todo.status || undefined,
          priority: row.todo.priority || undefined,
          dueDate: row.todo.dueDate || undefined,
          createdAt: row.todo.createdAt || new Date()
        });
      });
    }

    // Search Issues - from accessible teams or user is assignee/creator
    if (shouldSearch('issues') || shouldSearch('issue')) {
      const issueResults = await db
        .select({
          issue: issues,
          assignee: users,
          team: teams
        })
        .from(issues)
        .leftJoin(users, eq(issues.assigneeId, users.id))
        .leftJoin(teams, eq(issues.teamId, teams.id))
        .where(
          and(
            // Filter by company through team (teams.companyId)
            eq(teams.companyId, companyId),
            or(
              ilike(issues.title, searchTerms),
              ilike(issues.description, searchTerms)
            ),
            // Issues must be: in accessible teams, OR user is assignee, OR user is reporter
            or(
              accessibleTeamIds.length > 0 ? inArray(issues.teamId, accessibleTeamIds) : sql`1=0`,
              eq(issues.assigneeId, userId),
              eq(issues.reporterId, userId)
            )
          )
        )
        .limit(Math.ceil(options.limit / 5));

      issueResults.forEach(row => {
        results.push({
          id: row.issue.id,
          type: 'issue',
          title: row.issue.title,
          description: row.issue.description || undefined,
          assignee: row.assignee ? { id: row.assignee.id, name: row.assignee.name } : undefined,
          team: row.team ? { id: row.team.id, name: row.team.name } : undefined,
          status: row.issue.status || undefined,
          priority: row.issue.priority || undefined,
          createdAt: row.issue.createdAt || new Date()
        });
      });
    }

    // Search Headlines - from accessible teams or user created it
    if (shouldSearch('headlines') || shouldSearch('headline')) {
      const headlineResults = await db
        .select({
          headline: headlines,
          team: teams
        })
        .from(headlines)
        .leftJoin(teams, sql`${teams.id} = ANY(${headlines.teamIds})`)
        .where(
          and(
            // Filter by company through team (teams.companyId)
            eq(teams.companyId, companyId),
            or(
              ilike(headlines.title, searchTerms),
              ilike(headlines.description, searchTerms)
            ),
            // Headlines must be: from accessible teams, OR user created it
            or(
              accessibleTeamIds.length > 0 
                ? sql`${headlines.teamIds} && ARRAY[${sql.join(accessibleTeamIds.map(id => sql`${id}`), sql`, `)}]::text[]`
                : sql`1=0`,
              eq(headlines.createdBy, userId)
            )
          )
        )
        .limit(Math.ceil(options.limit / 5));

      // Deduplicate headlines
      const seenHeadlineIds = new Set<string>();
      headlineResults.forEach(row => {
        if (!seenHeadlineIds.has(row.headline.id)) {
          seenHeadlineIds.add(row.headline.id);
          results.push({
            id: row.headline.id,
            type: 'headline',
            title: row.headline.title,
            description: row.headline.description || undefined,
            team: row.team ? { id: row.team.id, name: row.team.name } : undefined,
            status: row.headline.status || undefined,
            createdAt: row.headline.createdAt || new Date()
          });
        }
      });
    }

    // Search Knowledge Base - respect scope and team access
    if (shouldSearch('knowledge') || shouldSearch('knowledge-base')) {
      const knowledgeResults = await db
        .select({
          knowledge: aiKnowledgeItems,
          team: teams
        })
        .from(aiKnowledgeItems)
        .leftJoin(teams, eq(aiKnowledgeItems.teamId, teams.id))
        .where(
          and(
            eq(aiKnowledgeItems.companyId, companyId),
            or(
              ilike(aiKnowledgeItems.title, searchTerms),
              ilike(aiKnowledgeItems.content, searchTerms)
            ),
            // Knowledge items must be company-scoped, created by user (private), or from teams user has access to
            or(
              eq(aiKnowledgeItems.scope, 'company'),
              eq(aiKnowledgeItems.userId, userId),
              accessibleTeamIds.length > 0 
                ? and(
                    eq(aiKnowledgeItems.scope, 'team'),
                    inArray(aiKnowledgeItems.teamId, accessibleTeamIds)
                  )
                : sql`1=0`
            )
          )
        )
        .limit(Math.ceil(options.limit / 5));

      knowledgeResults.forEach(row => {
        results.push({
          id: row.knowledge.id,
          type: 'knowledge',
          title: row.knowledge.title,
          description: row.knowledge.content?.substring(0, 200) + '...' || undefined,
          team: row.team ? { id: row.team.id, name: row.team.name } : undefined,
          createdAt: row.knowledge.createdAt || new Date()
        });
      });
    }

    // Sort by creation date (newest first) and limit results
    results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const limitedResults = results.slice(0, options.limit);

    console.log(`🔍 [SEARCH] Found ${results.length} results, returning ${limitedResults.length}`);

    return {
      results: limitedResults,
      totalCount: results.length
    };
  }

  // Vision Map methods
  async getVisionMaps(companyId: string, teamId?: string): Promise<VisionMap[]> {
    const conditions = [eq(visionMaps.companyId, companyId)];
    if (teamId) {
      conditions.push(eq(visionMaps.teamId, teamId));
    }

    return await db
      .select()
      .from(visionMaps)
      .where(and(...conditions))
      .orderBy(desc(visionMaps.createdAt));
  }

  async getVisionMapById(id: string): Promise<VisionMap | undefined> {
    const [result] = await db
      .select()
      .from(visionMaps)
      .where(eq(visionMaps.id, id));
    return result || undefined;
  }

  async getVisionMapWithDetails(id: string): Promise<any> {
    const [visionMap] = await db
      .select()
      .from(visionMaps)
      .where(eq(visionMaps.id, id));

    if (!visionMap) return undefined;

    // Get annuals with their goal slots
    const annuals = await db
      .select()
      .from(visionAnnuals)
      .where(eq(visionAnnuals.visionMapId, id))
      .orderBy(visionAnnuals.year);

    // Get all goal slots for these annuals
    const annualIds = annuals.map(a => a.id);
    const goalSlots = annualIds.length > 0 ? await db
      .select({
        slot: visionAnnualGoalSlots,
        goal: goals
      })
      .from(visionAnnualGoalSlots)
      .leftJoin(goals, eq(visionAnnualGoalSlots.goalId, goals.id))
      .where(inArray(visionAnnualGoalSlots.visionAnnualId, annualIds))
      .orderBy(visionAnnualGoalSlots.position) : [];

    // Get quarterlies with their goal slots
    const quarterlies = await db
      .select()
      .from(visionQuarterlies)
      .where(inArray(visionQuarterlies.visionAnnualId, annualIds))
      .orderBy(visionQuarterlies.quarter);

    const quarterlyIds = quarterlies.map(q => q.id);
    const quarterlyGoalSlots = quarterlyIds.length > 0 ? await db
      .select({
        slot: visionQuarterlyGoalSlots,
        goal: goals
      })
      .from(visionQuarterlyGoalSlots)
      .leftJoin(goals, eq(visionQuarterlyGoalSlots.goalId, goals.id))
      .where(inArray(visionQuarterlyGoalSlots.visionQuarterlyId, quarterlyIds))
      .orderBy(visionQuarterlyGoalSlots.position) : [];

    // Organize the data structure
    const annualsWithDetails = annuals.map(annual => {
      const annualGoalSlots = goalSlots
        .filter(slot => slot.slot.visionAnnualId === annual.id)
        .map(slot => ({
          ...slot.slot,
          goal: slot.goal
        }));

      const annualQuarterlies = quarterlies
        .filter(q => q.visionAnnualId === annual.id)
        .map(quarterly => ({
          ...quarterly,
          goalSlots: quarterlyGoalSlots
            .filter(slot => slot.slot.visionQuarterlyId === quarterly.id)
            .map(slot => ({
              ...slot.slot,
              goal: slot.goal
            }))
        }));

      return {
        ...annual,
        goalSlots: annualGoalSlots,
        quarterlies: annualQuarterlies
      };
    });

    return {
      ...visionMap,
      annuals: annualsWithDetails
    };
  }

  async createVisionMap(data: InsertVisionMap): Promise<VisionMap> {
    const [result] = await db
      .insert(visionMaps)
      .values(data)
      .returning();

    // Create default annual and quarterly structure for the first 3 years
    // Labels: y1 = current year, y2 = next year, y3 = year after
    const currentYear = new Date().getFullYear();
    const labels: Array<"y1" | "y2" | "y3"> = ["y1", "y2", "y3"];
    
    for (let i = 0; i < 3; i++) {
      const year = currentYear + i;
      const label = labels[i];
      
      const [annual] = await db
        .insert(visionAnnuals)
        .values({
          visionMapId: result.id,
          label,
          year,
          mrrTarget: null,
          notes: null
        })
        .returning();

      // Create 10 goal slots for each annual
      for (let position = 1; position <= 10; position++) {
        await db
          .insert(visionAnnualGoalSlots)
          .values({
            visionAnnualId: annual.id,
            position,
            goalId: null
          });
      }

      // Create quarterly structure (Q1-Q4)
      for (let quarter = 1; quarter <= 4; quarter++) {
        const [quarterly] = await db
          .insert(visionQuarterlies)
          .values({
            visionAnnualId: annual.id,
            quarter,
            theme: null,
            objectives: null
          })
          .returning();

        // Create 5 goal slots for each quarterly
        for (let position = 1; position <= 5; position++) {
          await db
            .insert(visionQuarterlyGoalSlots)
            .values({
              visionQuarterlyId: quarterly.id,
              position,
              goalId: null
            });
        }
      }
    }

    return result;
  }

  async updateVisionMap(id: string, updates: Partial<InsertVisionMap>): Promise<VisionMap> {
    const [result] = await db
      .update(visionMaps)
      .set(updates)
      .where(eq(visionMaps.id, id))
      .returning();
    return result;
  }

  async deleteVisionMap(id: string): Promise<void> {
    await db.delete(visionMaps).where(eq(visionMaps.id, id));
  }

  // Vision Annual methods
  async getVisionAnnuals(visionMapId: string): Promise<VisionAnnual[]> {
    return await db
      .select()
      .from(visionAnnuals)
      .where(eq(visionAnnuals.visionMapId, visionMapId))
      .orderBy(visionAnnuals.year);
  }

  async getVisionAnnualById(id: string): Promise<VisionAnnual | undefined> {
    const [result] = await db
      .select()
      .from(visionAnnuals)
      .where(eq(visionAnnuals.id, id));
    return result;
  }

  async createVisionAnnual(annual: InsertVisionAnnual): Promise<VisionAnnual> {
    const [result] = await db
      .insert(visionAnnuals)
      .values(annual)
      .returning();
    return result;
  }

  async deleteVisionAnnual(id: string): Promise<void> {
    await db.delete(visionAnnuals).where(eq(visionAnnuals.id, id));
  }

  async updateVisionAnnual(id: string, updates: Partial<InsertVisionAnnual>): Promise<VisionAnnual> {
    const [result] = await db
      .update(visionAnnuals)
      .set(updates)
      .where(eq(visionAnnuals.id, id))
      .returning();
    return result;
  }

  // Vision Annual Goal Slot methods
  async getVisionAnnualGoalSlots(visionAnnualId: string): Promise<VisionAnnualGoalSlot[]> {
    return await db
      .select()
      .from(visionAnnualGoalSlots)
      .where(eq(visionAnnualGoalSlots.visionAnnualId, visionAnnualId))
      .orderBy(visionAnnualGoalSlots.position);
  }

  async createVisionAnnualGoalSlot(data: InsertVisionAnnualGoalSlot): Promise<VisionAnnualGoalSlot> {
    const [result] = await db
      .insert(visionAnnualGoalSlots)
      .values(data)
      .returning();
    return result;
  }

  async updateVisionAnnualGoalSlot(id: string, goalId: string | null): Promise<VisionAnnualGoalSlot> {
    const [result] = await db
      .update(visionAnnualGoalSlots)
      .set({ goalId })
      .where(eq(visionAnnualGoalSlots.id, id))
      .returning();
    return result;
  }

  async deleteVisionAnnualGoalSlot(id: string): Promise<void> {
    await db.delete(visionAnnualGoalSlots).where(eq(visionAnnualGoalSlots.id, id));
  }

  // Vision Quarterly methods
  async getVisionQuarterlies(visionAnnualId: string): Promise<VisionQuarterly[]> {
    return await db
      .select()
      .from(visionQuarterlies)
      .where(eq(visionQuarterlies.visionAnnualId, visionAnnualId))
      .orderBy(visionQuarterlies.quarter);
  }

  async getVisionQuarterlyById(id: string): Promise<VisionQuarterly | undefined> {
    const [result] = await db
      .select()
      .from(visionQuarterlies)
      .where(eq(visionQuarterlies.id, id));
    return result;
  }

  async createVisionQuarterly(quarterly: InsertVisionQuarterly): Promise<VisionQuarterly> {
    const [result] = await db
      .insert(visionQuarterlies)
      .values(quarterly)
      .returning();
    return result;
  }

  async updateVisionQuarterly(id: string, updates: Partial<InsertVisionQuarterly>): Promise<VisionQuarterly> {
    const [result] = await db
      .update(visionQuarterlies)
      .set(updates)
      .where(eq(visionQuarterlies.id, id))
      .returning();
    return result;
  }

  async deleteVisionQuarterly(id: string): Promise<void> {
    await db.delete(visionQuarterlies).where(eq(visionQuarterlies.id, id));
  }

  // Vision quarterly goal slot methods
  async updateVisionQuarterlyGoalSlot(id: string, goalId: string | null): Promise<VisionQuarterlyGoalSlot> {
    const [result] = await db
      .update(visionQuarterlyGoalSlots)
      .set({ goalId })
      .where(eq(visionQuarterlyGoalSlots.id, id))
      .returning();
    return result;
  }

  // Vision quarterly goal methods with automatic date-based population
  async getQuarterlyGoalsByDateRange(companyId: string, year: number): Promise<any> {
    // Define quarter date ranges for the given year
    const quarters = [
      { quarter: 1, start: new Date(year, 0, 1), end: new Date(year, 2, 31) }, // Q1: Jan-Mar
      { quarter: 2, start: new Date(year, 3, 1), end: new Date(year, 5, 30) }, // Q2: Apr-Jun
      { quarter: 3, start: new Date(year, 6, 1), end: new Date(year, 8, 30) }, // Q3: Jul-Sep
      { quarter: 4, start: new Date(year, 9, 1), end: new Date(year, 11, 31) } // Q4: Oct-Dec
    ];

    const result: any = {};

    for (const { quarter, start, end } of quarters) {
      // Get goals that fall within this quarter's date range - only company-level goals for Vision Map
      const quarterlyGoals = await db
        .select({
          goal: goals,
          teams: goalTeams
        })
        .from(goals)
        .leftJoin(goalTeams, eq(goals.id, goalTeams.goalId))
        .leftJoin(teams, eq(goalTeams.teamId, teams.id))
        .where(
          and(
            eq(teams.companyId, companyId),
            eq(goals.priority, 'company'),
            gte(goals.dueDate, start),
            lte(goals.dueDate, end),
            ne(goals.status, 'archived'),
            ne(goals.status, 'cancelled')
          )
        )
        .orderBy(goals.dueDate);

      result[`Q${quarter}`] = quarterlyGoals.map(g => g.goal);
    }

    return result;
  }

  // Process Mapper methods
  async getProcessMaps(teamId: string, companyId: string): Promise<any[]> {
    // Get all process maps for this company that are associated with the given team
    const processMapIds = await db
      .select({ processMapId: processMapTeams.processMapId })
      .from(processMapTeams)
      .where(eq(processMapTeams.teamId, teamId));
    
    if (processMapIds.length === 0) return [];
    
    const results = await db
      .select()
      .from(processMaps)
      .where(and(
        eq(processMaps.companyId, companyId),
        inArray(processMaps.id, processMapIds.map(pm => pm.processMapId))
      ))
      .orderBy(desc(processMaps.createdAt));
    
    // Get team associations for each process map
    for (const processMap of results) {
      const teamAssociations = await db
        .select({ team: teams })
        .from(processMapTeams)
        .leftJoin(teams, eq(processMapTeams.teamId, teams.id))
        .where(eq(processMapTeams.processMapId, processMap.id));
      
      (processMap as any).teams = teamAssociations.map(ta => ta.team).filter(Boolean);
    }
    
    return results;
  }

  async getAllProcessMapsByCompany(companyId: string): Promise<any[]> {
    const results = await db
      .select({
        processMap: processMaps,
        owningSeat: orgChartSeats,
        assignedUser: {
          id: users.id,
          name: users.name
        }
      })
      .from(processMaps)
      .leftJoin(orgChartSeats, eq(processMaps.owningSeatId, orgChartSeats.id))
      .leftJoin(users, eq(orgChartSeats.assignedUserId, users.id))
      .where(eq(processMaps.companyId, companyId))
      .orderBy(desc(processMaps.createdAt));
    
    // Get team associations for each process map
    const processMapData = await Promise.all(results.map(async ({ processMap, owningSeat, assignedUser }) => {
      const teamAssociations = await db
        .select({ team: teams })
        .from(processMapTeams)
        .leftJoin(teams, eq(processMapTeams.teamId, teams.id))
        .where(eq(processMapTeams.processMapId, processMap.id));
      
      return {
        ...processMap,
        owningSeat: owningSeat ? {
          ...owningSeat,
          assignedUser: assignedUser?.id ? assignedUser : undefined
        } : undefined,
        teams: teamAssociations.map(ta => ta.team).filter(Boolean)
      };
    }));
    
    return processMapData;
  }

  async getProcessMapById(id: string, companyId: string): Promise<any | undefined> {
    const results = await db
      .select({
        processMap: processMaps,
        owningSeat: orgChartSeats
      })
      .from(processMaps)
      .leftJoin(orgChartSeats, eq(processMaps.owningSeatId, orgChartSeats.id))
      .where(and(
        eq(processMaps.id, id),
        eq(processMaps.companyId, companyId)
      ));
    
    if (results.length === 0) return undefined;
    
    const { processMap, owningSeat } = results[0];

    // Get team associations
    const teamAssociations = await db
      .select({ team: teams })
      .from(processMapTeams)
      .leftJoin(teams, eq(processMapTeams.teamId, teams.id))
      .where(eq(processMapTeams.processMapId, id));

    // Get stages with seat and user details
    const stages = await db
      .select({
        stage: processStages,
        seat: orgChartSeats,
        assignedUser: users
      })
      .from(processStages)
      .leftJoin(orgChartSeats, eq(processStages.seatId, orgChartSeats.id))
      .leftJoin(users, eq(orgChartSeats.assignedUserId, users.id))
      .where(eq(processStages.processMapId, id))
      .orderBy(asc(processStages.stageOrder));

    return {
      ...processMap,
      owningSeat,
      teams: teamAssociations.map(ta => ta.team).filter(Boolean),
      stages: stages.map(s => ({
        ...s.stage,
        seat: s.seat,
        assignedUser: s.assignedUser
      }))
    };
  }

  async createProcessMap(data: InsertProcessMap, companyId: string): Promise<ProcessMap> {
    const [processMap] = await db
      .insert(processMaps)
      .values({ ...data, companyId })
      .returning();
    
    return processMap;
  }

  async updateProcessMap(id: string, updates: Partial<ProcessMap>, companyId: string): Promise<ProcessMap> {
    const [processMap] = await db
      .update(processMaps)
      .set({ ...updates, updatedAt: new Date() })
      .where(and(
        eq(processMaps.id, id),
        eq(processMaps.companyId, companyId)
      ))
      .returning();
    
    return processMap;
  }

  async deleteProcessMap(id: string, companyId: string): Promise<void> {
    await db
      .delete(processMaps)
      .where(and(
        eq(processMaps.id, id),
        eq(processMaps.companyId, companyId)
      ));
  }

  async getProcessStages(processMapId: string, companyId: string): Promise<any[]> {
    // Verify process map belongs to company
    const [processMap] = await db
      .select()
      .from(processMaps)
      .where(and(
        eq(processMaps.id, processMapId),
        eq(processMaps.companyId, companyId)
      ));
    
    if (!processMap) return [];

    const stages = await db
      .select({
        stage: processStages,
        seat: orgChartSeats,
        assignedUser: users
      })
      .from(processStages)
      .leftJoin(orgChartSeats, eq(processStages.seatId, orgChartSeats.id))
      .leftJoin(users, eq(orgChartSeats.assignedUserId, users.id))
      .where(eq(processStages.processMapId, processMapId))
      .orderBy(asc(processStages.stageOrder));

    return stages.map(s => ({
      ...s.stage,
      seat: s.seat,
      assignedUser: s.assignedUser
    }));
  }

  async getProcessStage(id: string, companyId: string): Promise<ProcessStage | undefined> {
    const [result] = await db
      .select({ stage: processStages })
      .from(processStages)
      .innerJoin(processMaps, eq(processStages.processMapId, processMaps.id))
      .where(and(
        eq(processStages.id, id),
        eq(processMaps.companyId, companyId)
      ));
    
    return result?.stage;
  }

  async createProcessStage(data: InsertProcessStage): Promise<ProcessStage> {
    const [stage] = await db
      .insert(processStages)
      .values(data)
      .returning();
    
    return stage;
  }

  async updateProcessStage(id: string, updates: Partial<ProcessStage>, companyId: string): Promise<ProcessStage> {
    // Verify stage belongs to process map in company
    const [existingStage] = await db
      .select({ stage: processStages, processMap: processMaps })
      .from(processStages)
      .innerJoin(processMaps, eq(processStages.processMapId, processMaps.id))
      .where(and(
        eq(processStages.id, id),
        eq(processMaps.companyId, companyId)
      ));
    
    if (!existingStage) {
      throw new Error('Stage not found or access denied');
    }

    const [stage] = await db
      .update(processStages)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(processStages.id, id))
      .returning();
    
    return stage;
  }

  async deleteProcessStage(id: string, companyId: string): Promise<void> {
    // Verify stage belongs to process map in company
    const [existingStage] = await db
      .select({ stage: processStages, processMap: processMaps })
      .from(processStages)
      .innerJoin(processMaps, eq(processStages.processMapId, processMaps.id))
      .where(and(
        eq(processStages.id, id),
        eq(processMaps.companyId, companyId)
      ));
    
    if (!existingStage) {
      throw new Error('Stage not found or access denied');
    }

    await db
      .delete(processStages)
      .where(eq(processStages.id, id));
  }

  async createProcessMapTeamAssociation(processMapId: string, teamId: string): Promise<void> {
    await db
      .insert(processMapTeams)
      .values({ processMapId, teamId });
  }

  async deleteProcessMapTeamAssociation(processMapId: string, teamId: string): Promise<void> {
    await db
      .delete(processMapTeams)
      .where(and(
        eq(processMapTeams.processMapId, processMapId),
        eq(processMapTeams.teamId, teamId)
      ));
  }

  async updateProcessMapTeams(processMapId: string, teamIds: string[], companyId: string): Promise<void> {
    // Verify process map belongs to company
    const [processMap] = await db
      .select()
      .from(processMaps)
      .where(and(
        eq(processMaps.id, processMapId),
        eq(processMaps.companyId, companyId)
      ));
    
    if (!processMap) {
      throw new Error('Process map not found or access denied');
    }

    // Delete all existing associations
    await db
      .delete(processMapTeams)
      .where(eq(processMapTeams.processMapId, processMapId));

    // Create new associations
    if (teamIds.length > 0) {
      await db
        .insert(processMapTeams)
        .values(teamIds.map(teamId => ({ processMapId, teamId })));
    }
  }

  async recordProcessMapView(processMapId: string, userId: string): Promise<void> {
    await db.insert(processMapViews).values({
      processMapId,
      userId,
    });
  }

  async getProcessMapViewStats(companyId: string): Promise<{ processMapId: string; viewCount: number }[]> {
    const stats = await db
      .select({
        processMapId: processMapViews.processMapId,
        viewCount: sql<number>`count(*)::int`,
      })
      .from(processMapViews)
      .innerJoin(processMaps, eq(processMapViews.processMapId, processMaps.id))
      .where(eq(processMaps.companyId, companyId))
      .groupBy(processMapViews.processMapId);
    
    return stats;
  }

  async getProcessMapViews(processMapId: string): Promise<{ id: string; userId: string; viewedAt: Date; user?: { id: string; name: string } }[]> {
    const views = await db
      .select({
        id: processMapViews.id,
        userId: processMapViews.userId,
        viewedAt: processMapViews.viewedAt,
        userName: users.displayName,
      })
      .from(processMapViews)
      .leftJoin(users, eq(processMapViews.userId, users.id))
      .where(eq(processMapViews.processMapId, processMapId))
      .orderBy(desc(processMapViews.viewedAt));
    
    return views.map(v => ({
      id: v.id,
      userId: v.userId,
      viewedAt: v.viewedAt,
      user: v.userName ? { id: v.userId, name: v.userName } : undefined,
    }));
  }

  // Apple Wallet Pass Registration methods
  async getWalletPassRegistration(deviceLibraryIdentifier: string, passTypeIdentifier: string, serialNumber: string): Promise<WalletPassRegistration | undefined> {
    const [registration] = await db
      .select()
      .from(walletPassRegistrations)
      .where(and(
        eq(walletPassRegistrations.deviceLibraryIdentifier, deviceLibraryIdentifier),
        eq(walletPassRegistrations.passTypeIdentifier, passTypeIdentifier),
        eq(walletPassRegistrations.serialNumber, serialNumber)
      ));
    return registration;
  }

  async getWalletPassRegistrationsByUser(userId: string): Promise<WalletPassRegistration[]> {
    return await db
      .select()
      .from(walletPassRegistrations)
      .where(eq(walletPassRegistrations.userId, userId));
  }

  async getWalletPassRegistrationsBySerial(passTypeIdentifier: string, serialNumber: string): Promise<WalletPassRegistration[]> {
    return await db
      .select()
      .from(walletPassRegistrations)
      .where(and(
        eq(walletPassRegistrations.passTypeIdentifier, passTypeIdentifier),
        eq(walletPassRegistrations.serialNumber, serialNumber)
      ));
  }

  async getUpdatedPassSerialNumbers(deviceLibraryIdentifier: string, passTypeIdentifier: string, passesUpdatedSince?: string): Promise<{ serialNumbers: string[]; lastUpdated: string }> {
    let query = db
      .select({ serialNumber: walletPassRegistrations.serialNumber, updatedAt: walletPassRegistrations.updatedAt })
      .from(walletPassRegistrations)
      .where(and(
        eq(walletPassRegistrations.deviceLibraryIdentifier, deviceLibraryIdentifier),
        eq(walletPassRegistrations.passTypeIdentifier, passTypeIdentifier)
      ));
    
    const results = await query;
    
    // Filter by lastUpdatedTag if provided
    let filteredResults = results;
    if (passesUpdatedSince) {
      const sinceDate = new Date(parseInt(passesUpdatedSince) * 1000);
      filteredResults = results.filter(r => r.updatedAt && r.updatedAt > sinceDate);
    }
    
    const serialNumbers = filteredResults.map(r => r.serialNumber);
    const lastUpdated = Math.floor(Date.now() / 1000).toString();
    
    return { serialNumbers, lastUpdated };
  }

  async createWalletPassRegistration(data: InsertWalletPassRegistration): Promise<WalletPassRegistration> {
    const [registration] = await db
      .insert(walletPassRegistrations)
      .values(data)
      .returning();
    return registration;
  }

  async deleteWalletPassRegistration(deviceLibraryIdentifier: string, passTypeIdentifier: string, serialNumber: string): Promise<void> {
    await db
      .delete(walletPassRegistrations)
      .where(and(
        eq(walletPassRegistrations.deviceLibraryIdentifier, deviceLibraryIdentifier),
        eq(walletPassRegistrations.passTypeIdentifier, passTypeIdentifier),
        eq(walletPassRegistrations.serialNumber, serialNumber)
      ));
  }

  async updateWalletPassRegistrationTag(serialNumber: string, passTypeIdentifier: string, tag: string): Promise<void> {
    await db
      .update(walletPassRegistrations)
      .set({ lastUpdatedTag: tag, updatedAt: new Date() })
      .where(and(
        eq(walletPassRegistrations.serialNumber, serialNumber),
        eq(walletPassRegistrations.passTypeIdentifier, passTypeIdentifier)
      ));
  }

  // Activity Ring Challenge methods
  async createActivityRingChallenge(data: InsertActivityRingChallenge): Promise<ActivityRingChallenge> {
    const [challenge] = await db
      .insert(activityRingChallenges)
      .values(data)
      .returning();
    return challenge;
  }

  async getActivityRingChallenge(id: string, timezoneOffsetMinutes: number = 0): Promise<ActivityRingChallengeWithUsers | undefined> {
    const [challenge] = await db
      .select()
      .from(activityRingChallenges)
      .where(eq(activityRingChallenges.id, id));
    
    if (!challenge) return undefined;
    
    // Get challenger, challengee, and winner user info
    const [challenger] = await db.select({
      id: users.id,
      name: users.name,
      profilePhotoPath: users.profilePhotoPath
    }).from(users).where(eq(users.id, challenge.challengerId));
    
    const [challengee] = await db.select({
      id: users.id,
      name: users.name,
      profilePhotoPath: users.profilePhotoPath
    }).from(users).where(eq(users.id, challenge.challengeeId));
    
    let winner = null;
    if (challenge.winnerUserId) {
      const [winnerResult] = await db.select({
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath
      }).from(users).where(eq(users.id, challenge.winnerUserId));
      winner = winnerResult;
    }
    
    // Get challenge days
    const days = await db
      .select()
      .from(activityRingChallengeDays)
      .where(eq(activityRingChallengeDays.challengeId, id))
      .orderBy(asc(activityRingChallengeDays.dayNumber));
    
    // Dynamically calculate currentDay based on today's date matching challenge day dates
    // This ensures the "current day" is accurate regardless of when the API is called
    // timezoneOffsetMinutes is from client's getTimezoneOffset() (e.g., 300 for EST = UTC-5)
    let computedCurrentDay = challenge.currentDay || 1;
    if (challenge.status === 'active' && days.length > 0) {
      // Calculate user's local "today" by adjusting for timezone
      const nowUtc = new Date();
      const userLocalTime = new Date(nowUtc.getTime() - (timezoneOffsetMinutes * 60 * 1000));
      // Get user's local date as YYYY-MM-DD
      const userLocalDateStr = `${userLocalTime.getUTCFullYear()}-${String(userLocalTime.getUTCMonth() + 1).padStart(2, '0')}-${String(userLocalTime.getUTCDate()).padStart(2, '0')}`;
      
      // Find which day number matches today's date (in user's local timezone)
      for (const day of days) {
        if (day.challengeDate) {
          // Challenge dates are stored at midnight UTC, so extract just the date portion
          const challengeDate = new Date(day.challengeDate);
          const challengeDateStr = `${challengeDate.getUTCFullYear()}-${String(challengeDate.getUTCMonth() + 1).padStart(2, '0')}-${String(challengeDate.getUTCDate()).padStart(2, '0')}`;
          
          if (challengeDateStr === userLocalDateStr) {
            computedCurrentDay = day.dayNumber;
            break;
          }
        }
      }
      
      // If no day matches today, find the first pending day or show the last day
      // This handles viewing on weekends or after challenge completion
      const matchedDay = days.find(d => {
        if (!d.challengeDate) return false;
        const challengeDate = new Date(d.challengeDate);
        const challengeDateStr = `${challengeDate.getUTCFullYear()}-${String(challengeDate.getUTCMonth() + 1).padStart(2, '0')}-${String(challengeDate.getUTCDate()).padStart(2, '0')}`;
        return challengeDateStr === userLocalDateStr;
      });
      
      if (!matchedDay) {
        // Find the first non-evaluated day
        const firstPendingDay = days.find(d => !d.isEvaluated);
        if (firstPendingDay) {
          computedCurrentDay = firstPendingDay.dayNumber;
        } else {
          // All days evaluated, show the last day
          computedCurrentDay = days[days.length - 1]?.dayNumber || 1;
        }
      }
    }
    
    return {
      ...challenge,
      currentDay: computedCurrentDay,
      challenger,
      challengee,
      winner,
      days
    };
  }

  async getActivityRingChallengesForUser(userId: string, companyId: string, status?: string, timezoneOffsetMinutes: number = 0): Promise<ActivityRingChallengeWithUsers[]> {
    let whereClause = and(
      eq(activityRingChallenges.companyId, companyId),
      or(
        eq(activityRingChallenges.challengerId, userId),
        eq(activityRingChallenges.challengeeId, userId)
      )
    );
    
    if (status) {
      whereClause = and(
        whereClause,
        sql`${activityRingChallenges.status}::text = ${status}`
      );
    }
    
    const challenges = await db
      .select()
      .from(activityRingChallenges)
      .where(whereClause!)
      .orderBy(desc(activityRingChallenges.createdAt));
    
    // Enrich with user info, passing timezone offset for accurate currentDay calculation
    const enrichedChallenges: ActivityRingChallengeWithUsers[] = [];
    for (const challenge of challenges) {
      const enriched = await this.getActivityRingChallenge(challenge.id, timezoneOffsetMinutes);
      if (enriched) {
        enrichedChallenges.push(enriched);
      }
    }
    
    return enrichedChallenges;
  }

  async getPendingChallengesForUser(userId: string): Promise<ActivityRingChallengeWithUsers[]> {
    const challenges = await db
      .select()
      .from(activityRingChallenges)
      .where(and(
        eq(activityRingChallenges.challengeeId, userId),
        sql`${activityRingChallenges.status}::text = 'pending'`
      ))
      .orderBy(desc(activityRingChallenges.createdAt));
    
    const enrichedChallenges: ActivityRingChallengeWithUsers[] = [];
    for (const challenge of challenges) {
      const enriched = await this.getActivityRingChallenge(challenge.id);
      if (enriched) {
        enrichedChallenges.push(enriched);
      }
    }
    
    return enrichedChallenges;
  }

  async getSentPendingChallenges(userId: string): Promise<ActivityRingChallengeWithUsers[]> {
    const challenges = await db
      .select()
      .from(activityRingChallenges)
      .where(and(
        eq(activityRingChallenges.challengerId, userId),
        sql`${activityRingChallenges.status}::text = 'pending'`
      ))
      .orderBy(desc(activityRingChallenges.createdAt));
    
    const enrichedChallenges: ActivityRingChallengeWithUsers[] = [];
    for (const challenge of challenges) {
      const enriched = await this.getActivityRingChallenge(challenge.id);
      if (enriched) {
        enrichedChallenges.push(enriched);
      }
    }
    
    return enrichedChallenges;
  }

  async getActiveChallengeForUser(userId: string): Promise<ActivityRingChallengeWithUsers | undefined> {
    const [challenge] = await db
      .select()
      .from(activityRingChallenges)
      .where(and(
        or(
          eq(activityRingChallenges.challengerId, userId),
          eq(activityRingChallenges.challengeeId, userId)
        ),
        sql`${activityRingChallenges.status}::text = 'active'`
      ));
    
    if (!challenge) return undefined;
    return this.getActivityRingChallenge(challenge.id);
  }

  async hasActiveChallengeBetweenUsers(userId1: string, userId2: string): Promise<boolean> {
    const [existing] = await db
      .select()
      .from(activityRingChallenges)
      .where(and(
        or(
          and(
            eq(activityRingChallenges.challengerId, userId1),
            eq(activityRingChallenges.challengeeId, userId2)
          ),
          and(
            eq(activityRingChallenges.challengerId, userId2),
            eq(activityRingChallenges.challengeeId, userId1)
          )
        ),
        or(
          sql`${activityRingChallenges.status}::text = 'pending'`,
          sql`${activityRingChallenges.status}::text = 'active'`
        )
      ));
    
    return !!existing;
  }

  async respondToChallenge(challengeId: string, userId: string, accept: boolean): Promise<ActivityRingChallenge> {
    const [challenge] = await db
      .select()
      .from(activityRingChallenges)
      .where(eq(activityRingChallenges.id, challengeId));
    
    if (!challenge) {
      throw new Error("Challenge not found");
    }
    
    if (challenge.challengeeId !== userId) {
      throw new Error("Only the challenged user can respond");
    }
    
    if (challenge.status !== "pending") {
      throw new Error("Challenge is not pending");
    }
    
    if (accept) {
      // Calculate start date - if today is a weekend, start on Monday
      const startDate = new Date();
      startDate.setHours(0, 0, 0, 0);
      
      // If Saturday (6), move to Monday (+2 days)
      // If Sunday (0), move to Monday (+1 day)
      const dayOfWeek = startDate.getDay();
      if (dayOfWeek === 6) {
        startDate.setDate(startDate.getDate() + 2);
      } else if (dayOfWeek === 0) {
        startDate.setDate(startDate.getDate() + 1);
      }
      
      // Calculate end date - 5 business days from start
      let endDate = new Date(startDate);
      let businessDaysAdded = 0;
      while (businessDaysAdded < 5) {
        endDate.setDate(endDate.getDate() + 1);
        const endDayOfWeek = endDate.getDay();
        if (endDayOfWeek !== 0 && endDayOfWeek !== 6) {
          businessDaysAdded++;
        }
      }
      
      const [updated] = await db
        .update(activityRingChallenges)
        .set({
          status: "active",
          startDate,
          endDate,
          currentDay: 1,
          updatedAt: new Date()
        })
        .where(eq(activityRingChallenges.id, challengeId))
        .returning();
      
      // Create the 5 challenge day records (only weekdays)
      let currentDate = new Date(startDate);
      for (let day = 1; day <= 5; day++) {
        // Skip weekends
        while (currentDate.getDay() === 0 || currentDate.getDay() === 6) {
          currentDate.setDate(currentDate.getDate() + 1);
        }
        
        await db.insert(activityRingChallengeDays).values({
          challengeId,
          dayNumber: day,
          challengeDate: new Date(currentDate)
        });
        
        currentDate.setDate(currentDate.getDate() + 1);
      }
      
      return updated;
    } else {
      const [updated] = await db
        .update(activityRingChallenges)
        .set({
          status: "declined",
          updatedAt: new Date()
        })
        .where(eq(activityRingChallenges.id, challengeId))
        .returning();
      
      return updated;
    }
  }

  async updateChallengeDay(challengeId: string, dayNumber: number, data: Partial<InsertActivityRingChallengeDay>): Promise<ActivityRingChallengeDay> {
    const [updated] = await db
      .update(activityRingChallengeDays)
      .set({ ...data, updatedAt: new Date() })
      .where(and(
        eq(activityRingChallengeDays.challengeId, challengeId),
        eq(activityRingChallengeDays.dayNumber, dayNumber)
      ))
      .returning();
    return updated;
  }

  async createChallengeDay(data: InsertActivityRingChallengeDay): Promise<ActivityRingChallengeDay> {
    const [day] = await db
      .insert(activityRingChallengeDays)
      .values(data)
      .returning();
    return day;
  }

  async getChallengeDays(challengeId: string): Promise<ActivityRingChallengeDay[]> {
    return await db
      .select()
      .from(activityRingChallengeDays)
      .where(eq(activityRingChallengeDays.challengeId, challengeId))
      .orderBy(asc(activityRingChallengeDays.dayNumber));
  }

  async updateChallenge(challengeId: string, updates: Partial<ActivityRingChallenge>): Promise<ActivityRingChallenge> {
    const [updated] = await db
      .update(activityRingChallenges)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(activityRingChallenges.id, challengeId))
      .returning();
    return updated;
  }

  async forfeitChallenge(challengeId: string, forfeitingUserId: string): Promise<ActivityRingChallenge> {
    const [challenge] = await db
      .select()
      .from(activityRingChallenges)
      .where(eq(activityRingChallenges.id, challengeId));
    
    if (!challenge) {
      throw new Error("Challenge not found");
    }
    
    // Determine winner (the other person)
    const winnerId = challenge.challengerId === forfeitingUserId 
      ? challenge.challengeeId 
      : challenge.challengerId;
    
    const [updated] = await db
      .update(activityRingChallenges)
      .set({
        status: "cancelled",
        winnerUserId: winnerId,
        updatedAt: new Date()
      })
      .where(eq(activityRingChallenges.id, challengeId))
      .returning();
    
    return updated;
  }

  async cancelChallenge(challengeId: string): Promise<ActivityRingChallenge> {
    const [updated] = await db
      .update(activityRingChallenges)
      .set({
        status: "cancelled",
        updatedAt: new Date()
      })
      .where(eq(activityRingChallenges.id, challengeId))
      .returning();
    
    if (!updated) {
      throw new Error("Challenge not found");
    }
    
    return updated;
  }

  async completeChallenge(challengeId: string): Promise<ActivityRingChallenge> {
    const [challenge] = await db
      .select()
      .from(activityRingChallenges)
      .where(eq(activityRingChallenges.id, challengeId));
    
    if (!challenge) {
      throw new Error("Challenge not found");
    }
    
    // Calculate winner based on scores
    let winnerId: string | null = null;
    let isTie = false;
    
    if (challenge.challengerScore! > challenge.challengeeScore!) {
      winnerId = challenge.challengerId;
    } else if (challenge.challengeeScore! > challenge.challengerScore!) {
      winnerId = challenge.challengeeId;
    } else {
      // It's a tie - check if both completed all rings every day
      if (challenge.tieCount === 5) {
        isTie = true; // Both get shared victory trophies
      } else if (challenge.challengerScore! === challenge.challengeeScore!) {
        isTie = true;
      }
    }
    
    const [updated] = await db
      .update(activityRingChallenges)
      .set({
        status: "completed",
        winnerUserId: winnerId,
        isTie,
        updatedAt: new Date()
      })
      .where(eq(activityRingChallenges.id, challengeId))
      .returning();
    
    return updated;
  }

  // Activity Ring Trophy methods
  async createActivityRingTrophy(data: InsertActivityRingTrophy): Promise<ActivityRingTrophy> {
    const [trophy] = await db
      .insert(activityRingTrophies)
      .values(data)
      .returning();
    return trophy;
  }

  async getUserTrophies(userId: string, companyId?: string): Promise<ActivityRingTrophyWithDetails[]> {
    // If companyId is provided, filter trophies by company (via challenge association)
    let trophies;
    if (companyId) {
      trophies = await db
        .select({ trophy: activityRingTrophies })
        .from(activityRingTrophies)
        .innerJoin(activityRingChallenges, eq(activityRingTrophies.challengeId, activityRingChallenges.id))
        .where(and(
          eq(activityRingTrophies.ownerUserId, userId),
          eq(activityRingChallenges.companyId, companyId)
        ))
        .orderBy(desc(activityRingTrophies.awardedAt));
      trophies = trophies.map(t => t.trophy);
    } else {
      trophies = await db
        .select()
        .from(activityRingTrophies)
        .where(eq(activityRingTrophies.ownerUserId, userId))
        .orderBy(desc(activityRingTrophies.awardedAt));
    }
    
    const enrichedTrophies: ActivityRingTrophyWithDetails[] = [];
    for (const trophy of trophies) {
      const [opponent] = await db.select({
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath
      }).from(users).where(eq(users.id, trophy.opponentUserId));
      
      const [challenge] = await db
        .select()
        .from(activityRingChallenges)
        .where(eq(activityRingChallenges.id, trophy.challengeId));
      
      enrichedTrophies.push({
        ...trophy,
        opponent,
        challenge
      });
    }
    
    return enrichedTrophies;
  }

  async getTrophy(id: string): Promise<ActivityRingTrophyWithDetails | undefined> {
    const [trophy] = await db
      .select()
      .from(activityRingTrophies)
      .where(eq(activityRingTrophies.id, id));
    
    if (!trophy) return undefined;
    
    const [opponent] = await db.select({
      id: users.id,
      name: users.name,
      profilePhotoPath: users.profilePhotoPath
    }).from(users).where(eq(users.id, trophy.opponentUserId));
    
    const [challenge] = await db
      .select()
      .from(activityRingChallenges)
      .where(eq(activityRingChallenges.id, trophy.challengeId));
    
    return {
      ...trophy,
      opponent,
      challenge
    };
  }

  // Todo Template methods
  async getTodoTemplates(): Promise<TodoTemplate[]> {
    return await db
      .select()
      .from(todoTemplates)
      .where(eq(todoTemplates.isActive, true))
      .orderBy(asc(todoTemplates.sortOrder));
  }

  async getTodoTemplateBySlug(slug: string): Promise<TodoTemplate | undefined> {
    const [template] = await db
      .select()
      .from(todoTemplates)
      .where(eq(todoTemplates.slug, slug));
    return template;
  }

  async getTodoTemplateAssignments(todoId: string): Promise<TodoTemplateAssignmentWithTemplate[]> {
    const assignments = await db
      .select()
      .from(todoTemplateAssignments)
      .where(eq(todoTemplateAssignments.todoId, todoId));
    
    const result: TodoTemplateAssignmentWithTemplate[] = [];
    for (const assignment of assignments) {
      const [template] = await db
        .select()
        .from(todoTemplates)
        .where(eq(todoTemplates.id, assignment.templateId));
      
      if (template) {
        result.push({
          ...assignment,
          template
        });
      }
    }
    
    return result;
  }

  async getTemplateAssignment(assignmentId: string): Promise<TodoTemplateAssignment | null> {
    const [assignment] = await db
      .select()
      .from(todoTemplateAssignments)
      .where(eq(todoTemplateAssignments.id, assignmentId));
    return assignment || null;
  }

  async applyTemplateToTodo(todoId: string, templateId: string, userId: string, config?: any): Promise<TodoTemplateAssignment> {
    const [assignment] = await db
      .insert(todoTemplateAssignments)
      .values({
        todoId,
        templateId,
        appliedBy: userId,
        config: config || this.getDefaultConfigForTemplate(templateId)
      })
      .returning();
    return assignment;
  }

  private getDefaultConfigForTemplate(templateId: string): any {
    return {};
  }

  async removeTemplateFromTodo(todoId: string, templateId: string): Promise<void> {
    await db
      .delete(todoTemplateAssignments)
      .where(and(
        eq(todoTemplateAssignments.todoId, todoId),
        eq(todoTemplateAssignments.templateId, templateId)
      ));
  }

  async updateTemplateConfig(assignmentId: string, config: any): Promise<TodoTemplateAssignment> {
    const [updated] = await db
      .update(todoTemplateAssignments)
      .set({ config, updatedAt: new Date() })
      .where(eq(todoTemplateAssignments.id, assignmentId))
      .returning();
    return updated;
  }

  // ICE Framework methods
  async getIceIdeas(assignmentId: string): Promise<TodoIceIdeaWithAuthor[]> {
    const ideas = await db
      .select({
        id: todoIceIdeas.id,
        assignmentId: todoIceIdeas.assignmentId,
        authorId: todoIceIdeas.authorId,
        content: todoIceIdeas.content,
        impact: todoIceIdeas.impact,
        confidence: todoIceIdeas.confidence,
        ease: todoIceIdeas.ease,
        killed: todoIceIdeas.killed,
        linkedItemType: todoIceIdeas.linkedItemType,
        linkedItemId: todoIceIdeas.linkedItemId,
        createdAt: todoIceIdeas.createdAt,
        authorName: users.name,
        authorProfilePhoto: users.profilePhotoPath,
      })
      .from(todoIceIdeas)
      .leftJoin(users, eq(todoIceIdeas.authorId, users.id))
      .where(eq(todoIceIdeas.assignmentId, assignmentId))
      .orderBy(desc(todoIceIdeas.createdAt));

    return ideas.map(idea => ({
      id: idea.id,
      assignmentId: idea.assignmentId,
      authorId: idea.authorId,
      content: idea.content,
      impact: idea.impact,
      confidence: idea.confidence,
      ease: idea.ease,
      killed: idea.killed,
      linkedItemType: idea.linkedItemType,
      linkedItemId: idea.linkedItemId,
      createdAt: idea.createdAt,
      author: {
        id: idea.authorId,
        name: idea.authorName || 'Unknown',
        profilePhotoPath: idea.authorProfilePhoto,
      },
      totalScore: idea.impact + idea.confidence + idea.ease,
    }));
  }

  async getIceIdea(ideaId: string): Promise<TodoIceIdeaWithAuthor | null> {
    const [idea] = await db
      .select({
        id: todoIceIdeas.id,
        assignmentId: todoIceIdeas.assignmentId,
        authorId: todoIceIdeas.authorId,
        content: todoIceIdeas.content,
        impact: todoIceIdeas.impact,
        confidence: todoIceIdeas.confidence,
        ease: todoIceIdeas.ease,
        killed: todoIceIdeas.killed,
        linkedItemType: todoIceIdeas.linkedItemType,
        linkedItemId: todoIceIdeas.linkedItemId,
        createdAt: todoIceIdeas.createdAt,
        authorName: users.name,
        authorProfilePhoto: users.profilePhotoPath,
      })
      .from(todoIceIdeas)
      .leftJoin(users, eq(todoIceIdeas.authorId, users.id))
      .where(eq(todoIceIdeas.id, ideaId));

    if (!idea) return null;

    return {
      id: idea.id,
      assignmentId: idea.assignmentId,
      authorId: idea.authorId,
      content: idea.content,
      impact: idea.impact,
      confidence: idea.confidence,
      ease: idea.ease,
      killed: idea.killed,
      linkedItemType: idea.linkedItemType,
      linkedItemId: idea.linkedItemId,
      createdAt: idea.createdAt,
      author: {
        id: idea.authorId,
        name: idea.authorName || 'Unknown',
        profilePhotoPath: idea.authorProfilePhoto,
      },
      totalScore: idea.impact + idea.confidence + idea.ease,
    };
  }

  async createIceIdea(data: InsertTodoIceIdea): Promise<TodoIceIdeaWithAuthor> {
    const [idea] = await db
      .insert(todoIceIdeas)
      .values(data)
      .returning();
    
    const [author] = await db
      .select({ name: users.name, profilePhotoPath: users.profilePhotoPath })
      .from(users)
      .where(eq(users.id, idea.authorId));

    return {
      ...idea,
      author: {
        id: idea.authorId,
        name: author?.name || 'Unknown',
        profilePhotoPath: author?.profilePhotoPath,
      },
      totalScore: idea.impact + idea.confidence + idea.ease,
    };
  }

  async updateIceIdea(ideaId: string, updates: { content?: string; impact?: number; confidence?: number; ease?: number; killed?: boolean; linkedItemType?: string; linkedItemId?: string }): Promise<TodoIceIdeaWithAuthor> {
    const [idea] = await db
      .update(todoIceIdeas)
      .set(updates)
      .where(eq(todoIceIdeas.id, ideaId))
      .returning();
    
    const [author] = await db
      .select({ name: users.name, profilePhotoPath: users.profilePhotoPath })
      .from(users)
      .where(eq(users.id, idea.authorId));

    return {
      ...idea,
      author: {
        id: idea.authorId,
        name: author?.name || 'Unknown',
        profilePhotoPath: author?.profilePhotoPath,
      },
      totalScore: idea.impact + idea.confidence + idea.ease,
    };
  }

  async deleteIceIdea(ideaId: string): Promise<void> {
    await db
      .delete(todoIceIdeas)
      .where(eq(todoIceIdeas.id, ideaId));
  }

  // AI Research Agent methods
  async getAiResearchQueries(assignmentId: string): Promise<TodoAiResearchQueryWithAuthor[]> {
    const queries = await db
      .select({
        id: todoAiResearchQueries.id,
        assignmentId: todoAiResearchQueries.assignmentId,
        prompt: todoAiResearchQueries.prompt,
        includeAttachments: todoAiResearchQueries.includeAttachments,
        attachmentContext: todoAiResearchQueries.attachmentContext,
        responseContent: todoAiResearchQueries.responseContent,
        citations: todoAiResearchQueries.citations,
        status: todoAiResearchQueries.status,
        errorMessage: todoAiResearchQueries.errorMessage,
        requestedBy: todoAiResearchQueries.requestedBy,
        followUpToQueryId: todoAiResearchQueries.followUpToQueryId,
        createdAt: todoAiResearchQueries.createdAt,
        completedAt: todoAiResearchQueries.completedAt,
        userName: users.name,
        userProfilePhoto: users.profilePhotoPath,
      })
      .from(todoAiResearchQueries)
      .leftJoin(users, eq(todoAiResearchQueries.requestedBy, users.id))
      .where(eq(todoAiResearchQueries.assignmentId, assignmentId))
      .orderBy(desc(todoAiResearchQueries.createdAt));

    return queries.map(q => ({
      id: q.id,
      assignmentId: q.assignmentId,
      prompt: q.prompt,
      includeAttachments: q.includeAttachments,
      attachmentContext: q.attachmentContext,
      responseContent: q.responseContent,
      citations: q.citations,
      status: q.status,
      errorMessage: q.errorMessage,
      requestedBy: q.requestedBy,
      followUpToQueryId: q.followUpToQueryId,
      createdAt: q.createdAt,
      completedAt: q.completedAt,
      requestedByUser: {
        id: q.requestedBy,
        name: q.userName || 'Unknown',
        profilePhotoPath: q.userProfilePhoto,
      },
    }));
  }

  async createAiResearchQuery(data: InsertTodoAiResearchQuery): Promise<TodoAiResearchQuery> {
    const [query] = await db
      .insert(todoAiResearchQueries)
      .values(data)
      .returning();
    return query;
  }

  async updateAiResearchQuery(queryId: string, updates: Partial<TodoAiResearchQuery>): Promise<TodoAiResearchQuery> {
    const [query] = await db
      .update(todoAiResearchQueries)
      .set(updates)
      .where(eq(todoAiResearchQueries.id, queryId))
      .returning();
    return query;
  }

  async getAiResearchQuery(queryId: string): Promise<TodoAiResearchQuery | undefined> {
    const [query] = await db
      .select()
      .from(todoAiResearchQueries)
      .where(eq(todoAiResearchQueries.id, queryId));
    return query;
  }

  async getTodoFilesForAttachmentContext(todoId: string): Promise<TodoFile[]> {
    return await db
      .select()
      .from(todoFiles)
      .where(eq(todoFiles.todoId, todoId))
      .orderBy(desc(todoFiles.createdAt));
  }

  // Daily Pulse Context methods
  async getUserTimeSummaryForDate(userId: string, date: Date): Promise<{
    totalSeconds: number;
    goalBreakdown: Array<{
      goalId: string | null;
      goalTitle: string | null;
      seconds: number;
      todos: Array<{
        todoId: string;
        todoTitle: string;
        seconds: number;
      }>;
    }>;
  }> {
    // Get start and end of the specified date using UTC for consistency
    const startOfDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
    const endOfDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));

    // Get all time entries for the user on this date
    const entries = await db
      .select({
        timeEntry: timeEntries,
        todo: {
          id: todos.id,
          title: todos.title,
          goalId: todos.goalId,
        },
        goal: {
          id: goals.id,
          title: goals.title,
        }
      })
      .from(timeEntries)
      .leftJoin(todos, eq(timeEntries.todoId, todos.id))
      .leftJoin(goals, eq(todos.goalId, goals.id))
      .where(
        and(
          eq(timeEntries.userId, userId),
          gte(timeEntries.startTime, startOfDay),
          lte(timeEntries.startTime, endOfDay)
        )
      );

    // Group by goal
    const goalMap = new Map<string | null, {
      goalId: string | null;
      goalTitle: string | null;
      seconds: number;
      todoMap: Map<string, { todoId: string; todoTitle: string; seconds: number }>;
    }>();

    let totalSeconds = 0;

    for (const entry of entries) {
      const duration = entry.timeEntry.duration || 0;
      totalSeconds += duration;

      const goalKey = entry.goal?.id || null;
      
      if (!goalMap.has(goalKey)) {
        goalMap.set(goalKey, {
          goalId: entry.goal?.id || null,
          goalTitle: entry.goal?.title || null,
          seconds: 0,
          todoMap: new Map(),
        });
      }

      const goalData = goalMap.get(goalKey)!;
      goalData.seconds += duration;

      if (entry.todo?.id) {
        if (!goalData.todoMap.has(entry.todo.id)) {
          goalData.todoMap.set(entry.todo.id, {
            todoId: entry.todo.id,
            todoTitle: entry.todo.title || 'Untitled Task',
            seconds: 0,
          });
        }
        goalData.todoMap.get(entry.todo.id)!.seconds += duration;
      }
    }

    // Convert to array format
    const goalBreakdown = Array.from(goalMap.values())
      .map(g => ({
        goalId: g.goalId,
        goalTitle: g.goalTitle,
        seconds: g.seconds,
        todos: Array.from(g.todoMap.values()).sort((a, b) => b.seconds - a.seconds),
      }))
      .sort((a, b) => b.seconds - a.seconds);

    return {
      totalSeconds,
      goalBreakdown,
    };
  }

  async getUserPendingDailyMetrics(userId: string): Promise<Array<{
    lineItem: ScorecardLineItem;
    lastEntry: ScorecardEntry | null;
    todayEntry: ScorecardEntry | null;
    needsUpdate: boolean;
  }>> {
    // Get all daily scorecard line items owned by this user
    const lineItems = await db
      .select()
      .from(scorecardLineItems)
      .where(
        and(
          eq(scorecardLineItems.ownerId, userId),
          eq(scorecardLineItems.periodInterval, 'daily'),
          eq(scorecardLineItems.isActive, true)
        )
      )
      .orderBy(scorecardLineItems.sortOrder, scorecardLineItems.title);

    if (lineItems.length === 0) {
      return [];
    }

    // For each line item, check if there's an entry for today using UTC for consistency
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
    const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));

    const results = await Promise.all(lineItems.map(async (lineItem) => {
      // Get the most recent entry for this line item
      const [lastEntry] = await db
        .select()
        .from(scorecardEntries)
        .where(eq(scorecardEntries.lineItemId, lineItem.id))
        .orderBy(desc(scorecardEntries.periodStart))
        .limit(1);

      // Check if there's an entry for today
      const [todayEntry] = await db
        .select()
        .from(scorecardEntries)
        .where(
          and(
            eq(scorecardEntries.lineItemId, lineItem.id),
            gte(scorecardEntries.periodStart, todayStart),
            lte(scorecardEntries.periodStart, todayEnd)
          )
        )
        .limit(1);

      return {
        lineItem,
        lastEntry: lastEntry || null,
        todayEntry: todayEntry || null,
        needsUpdate: !todayEntry,
      };
    }));

    // Return ALL daily metrics (both those needing update and already updated)
    // so users can update their values again if needed
    return results;
  }

  async getUserCompletedTodosForDate(userId: string, date: Date): Promise<Array<{
    id: string;
    title: string;
    goalId: string | null;
    goalTitle: string | null;
    completedAt: Date;
  }>> {
    // Get start and end of the specified date using UTC for consistency
    const startOfDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
    const endOfDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));

    // Query todoActivities for 'completed' actions by this user on the given date
    const completedActivities = await db
      .select({
        activity: todoActivities,
        todo: {
          id: todos.id,
          title: todos.title,
          goalId: todos.goalId,
        },
        goal: {
          id: goals.id,
          title: goals.title,
        }
      })
      .from(todoActivities)
      .innerJoin(todos, eq(todoActivities.todoId, todos.id))
      .leftJoin(goals, eq(todos.goalId, goals.id))
      .where(
        and(
          eq(todoActivities.userId, userId),
          eq(todoActivities.action, 'completed'),
          gte(todoActivities.createdAt, startOfDay),
          lte(todoActivities.createdAt, endOfDay)
        )
      )
      .orderBy(desc(todoActivities.createdAt));

    // Deduplicate by todo ID (in case the same todo was completed multiple times)
    const uniqueTodos = new Map<string, {
      id: string;
      title: string;
      goalId: string | null;
      goalTitle: string | null;
      completedAt: Date;
    }>();

    for (const entry of completedActivities) {
      if (!uniqueTodos.has(entry.todo.id)) {
        uniqueTodos.set(entry.todo.id, {
          id: entry.todo.id,
          title: entry.todo.title,
          goalId: entry.goal?.id || null,
          goalTitle: entry.goal?.title || null,
          completedAt: entry.activity.createdAt!,
        });
      }
    }

    return Array.from(uniqueTodos.values());
  }

  // Voting Template methods
  async getVotingOptions(assignmentId: string, userId: string): Promise<TodoVotingOptionWithDetails[]> {
    const options = await db
      .select({
        id: todoVotingOptions.id,
        assignmentId: todoVotingOptions.assignmentId,
        authorId: todoVotingOptions.authorId,
        content: todoVotingOptions.content,
        createdAt: todoVotingOptions.createdAt,
        authorName: users.name,
        authorProfilePhoto: users.profilePhotoPath,
      })
      .from(todoVotingOptions)
      .innerJoin(users, eq(todoVotingOptions.authorId, users.id))
      .where(eq(todoVotingOptions.assignmentId, assignmentId))
      .orderBy(desc(todoVotingOptions.createdAt));

    const result: TodoVotingOptionWithDetails[] = [];

    for (const option of options) {
      // Get votes for this option
      const votes = await db
        .select({
          id: todoVotes.id,
          optionId: todoVotes.optionId,
          userId: todoVotes.userId,
          userName: users.name,
          userProfilePhoto: users.profilePhotoPath,
        })
        .from(todoVotes)
        .innerJoin(users, eq(todoVotes.userId, users.id))
        .where(eq(todoVotes.optionId, option.id));

      const hasVoted = votes.some(v => v.userId === userId);

      result.push({
        id: option.id,
        assignmentId: option.assignmentId,
        authorId: option.authorId,
        content: option.content,
        createdAt: option.createdAt,
        author: {
          id: option.authorId,
          name: option.authorName,
          profilePhotoPath: option.authorProfilePhoto,
        },
        voteCount: votes.length,
        hasVoted,
        voters: votes.map(v => ({
          id: v.userId,
          name: v.userName,
          profilePhotoPath: v.userProfilePhoto,
        })),
      });
    }

    return result;
  }

  async getVotingOption(optionId: string): Promise<TodoVotingOption | null> {
    const [option] = await db
      .select()
      .from(todoVotingOptions)
      .where(eq(todoVotingOptions.id, optionId))
      .limit(1);
    return option || null;
  }

  async createVotingOption(data: InsertTodoVotingOption): Promise<TodoVotingOptionWithDetails> {
    const [option] = await db
      .insert(todoVotingOptions)
      .values(data)
      .returning();

    const [author] = await db
      .select({ id: users.id, name: users.name, profilePhotoPath: users.profilePhotoPath })
      .from(users)
      .where(eq(users.id, option.authorId))
      .limit(1);

    return {
      ...option,
      author,
      voteCount: 0,
      hasVoted: false,
      voters: [],
    };
  }

  async deleteVotingOption(optionId: string): Promise<void> {
    await db
      .delete(todoVotingOptions)
      .where(eq(todoVotingOptions.id, optionId));
  }

  async castVote(optionId: string, userId: string): Promise<void> {
    await db
      .insert(todoVotes)
      .values({ optionId, userId })
      .onConflictDoNothing();
  }

  async removeVote(optionId: string, userId: string): Promise<void> {
    await db
      .delete(todoVotes)
      .where(
        and(
          eq(todoVotes.optionId, optionId),
          eq(todoVotes.userId, userId)
        )
      );
  }

  // Public Voting methods
  async togglePublicVoting(assignmentId: string, isPublic: boolean): Promise<{ isPublic: boolean; publicToken: string | null }> {
    let publicToken: string | null = null;
    
    if (isPublic) {
      // Generate a unique public token - always regenerate when enabling
      const { nanoid } = await import('nanoid');
      publicToken = nanoid(16);
    }
    // When disabling (isPublic = false), publicToken becomes null, invalidating old URLs
    
    await db
      .update(todoTemplateAssignments)
      .set({ 
        isPublic,
        publicToken,
        updatedAt: new Date()
      })
      .where(eq(todoTemplateAssignments.id, assignmentId));
    
    return { isPublic, publicToken };
  }

  async getTemplateAssignmentByPublicToken(publicToken: string): Promise<TodoTemplateAssignment | null> {
    const [assignment] = await db
      .select()
      .from(todoTemplateAssignments)
      .where(
        and(
          eq(todoTemplateAssignments.publicToken, publicToken),
          eq(todoTemplateAssignments.isPublic, true)
        )
      )
      .limit(1);
    return assignment || null;
  }

  async getPublicVotingOptions(assignmentId: string): Promise<(TodoVotingOption & { voteCount: number; author: { name: string } })[]> {
    const options = await db
      .select()
      .from(todoVotingOptions)
      .where(eq(todoVotingOptions.assignmentId, assignmentId))
      .orderBy(todoVotingOptions.createdAt);

    const result = await Promise.all(
      options.map(async (option) => {
        // Get vote count from both authenticated users (todoVotes) and public voters (publicVotes)
        const [authVoteCount] = await db
          .select({ count: sql<number>`count(*)` })
          .from(todoVotes)
          .where(eq(todoVotes.optionId, option.id));

        const [publicVoteCount] = await db
          .select({ count: sql<number>`count(*)` })
          .from(publicVotes)
          .where(eq(publicVotes.optionId, option.id));

        const totalVoteCount = Number(authVoteCount?.count || 0) + Number(publicVoteCount?.count || 0);

        // Get author name
        const [author] = await db
          .select({ name: users.name })
          .from(users)
          .where(eq(users.id, option.authorId))
          .limit(1);

        return {
          ...option,
          voteCount: totalVoteCount,
          author: { name: author?.name || 'Anonymous' },
        };
      })
    );

    return result;
  }

  async castPublicVote(optionId: string, voterName: string, voterHash: string): Promise<void> {
    await db
      .insert(publicVotes)
      .values({ optionId, voterName, voterHash })
      .onConflictDoNothing();
  }

  async removePublicVote(optionId: string, voterHash: string): Promise<void> {
    await db
      .delete(publicVotes)
      .where(
        and(
          eq(publicVotes.optionId, optionId),
          eq(publicVotes.voterHash, voterHash)
        )
      );
  }

  async getPublicVotesByVoterHash(assignmentId: string, voterHash: string): Promise<string[]> {
    // Get all options for this assignment
    const options = await db
      .select({ id: todoVotingOptions.id })
      .from(todoVotingOptions)
      .where(eq(todoVotingOptions.assignmentId, assignmentId));

    const optionIds = options.map(o => o.id);
    if (optionIds.length === 0) return [];

    // Get all votes by this voter for these options
    const votes = await db
      .select({ optionId: publicVotes.optionId })
      .from(publicVotes)
      .where(
        and(
          inArray(publicVotes.optionId, optionIds),
          eq(publicVotes.voterHash, voterHash)
        )
      );

    return votes.map(v => v.optionId);
  }

  async getInsightsRockStats(companyId: string, filters: { teamId?: string; timePeriod?: string }): Promise<{totalRocks: number, onTrack: number, offTrack: number, completed: number, cancelled: number, completionRate: number}> {
    const now = new Date();
    let dateFilter: Date | undefined;

    switch (filters.timePeriod) {
      case 'current_quarter':
        dateFilter = startOfQuarter(now);
        break;
      case 'this_month':
        dateFilter = startOfMonth(now);
        break;
      case 'last_30_days':
        dateFilter = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case 'this_year':
        dateFilter = startOfYear(now);
        break;
      default:
        dateFilter = startOfQuarter(now);
    }

    let goalIds: string[] = [];

    if (filters.teamId && filters.teamId !== 'all') {
      const team = await this.getTeam(filters.teamId);
      if (!team || team.companyId !== companyId) {
        return { totalRocks: 0, onTrack: 0, offTrack: 0, completed: 0, cancelled: 0, completionRate: 0 };
      }
      const teamGoals = await db
        .select({ goalId: goalTeams.goalId })
        .from(goalTeams)
        .where(eq(goalTeams.teamId, filters.teamId));
      goalIds = teamGoals.map(g => g.goalId);
    } else {
      const companyTeams = await db
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      
      if (teamIds.length > 0) {
        const teamGoals = await db
          .select({ goalId: goalTeams.goalId })
          .from(goalTeams)
          .where(inArray(goalTeams.teamId, teamIds));
        goalIds = [...new Set(teamGoals.map(g => g.goalId))];
      }
    }

    if (goalIds.length === 0) {
      return { totalRocks: 0, onTrack: 0, offTrack: 0, completed: 0, cancelled: 0, completionRate: 0 };
    }

    const conditions = [
      inArray(goals.id, goalIds),
      eq(goals.archived, false),
      gte(goals.createdAt, dateFilter),
    ];

    const allGoals = await db
      .select({
        id: goals.id,
        status: goals.status,
      })
      .from(goals)
      .where(and(...conditions));

    const totalRocks = allGoals.length;
    const onTrack = allGoals.filter(g => g.status === 'on_track').length;
    const offTrack = allGoals.filter(g => g.status === 'off_track').length;
    const completed = allGoals.filter(g => g.status === 'completed').length;
    const cancelled = allGoals.filter(g => g.status === 'cancelled').length;
    const completionRate = totalRocks > 0 ? Math.round((completed / totalRocks) * 100) : 0;

    return { totalRocks, onTrack, offTrack, completed, cancelled, completionRate };
  }

  async getInsightsMilestoneProgress(companyId: string, filters: { teamId?: string; timePeriod?: string }): Promise<{totalMilestones: number, completedMilestones: number, remainingMilestones: number, completionPercent: number, progressData: Array<{date: string, actual: number, target: number}>}> {
    const now = new Date();
    let startDate: Date;
    let endDate: Date = endOfQuarter(now);

    switch (filters.timePeriod) {
      case 'current_quarter':
        startDate = startOfQuarter(now);
        endDate = endOfQuarter(now);
        break;
      case 'this_month':
        startDate = startOfMonth(now);
        endDate = endOfMonth(now);
        break;
      case 'last_30_days':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        endDate = now;
        break;
      case 'this_year':
        startDate = startOfYear(now);
        endDate = endOfYear(now);
        break;
      default:
        startDate = startOfQuarter(now);
        endDate = endOfQuarter(now);
    }

    let goalIds: string[] = [];

    if (filters.teamId && filters.teamId !== 'all') {
      const team = await this.getTeam(filters.teamId);
      if (!team || team.companyId !== companyId) {
        return { totalMilestones: 0, completedMilestones: 0, remainingMilestones: 0, completionPercent: 0, progressData: [] };
      }
      const teamGoals = await db
        .select({ goalId: goalTeams.goalId })
        .from(goalTeams)
        .where(eq(goalTeams.teamId, filters.teamId));
      goalIds = teamGoals.map(g => g.goalId);
    } else {
      const companyTeams = await db
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      
      if (teamIds.length > 0) {
        const teamGoals = await db
          .select({ goalId: goalTeams.goalId })
          .from(goalTeams)
          .where(inArray(goalTeams.teamId, teamIds));
        goalIds = [...new Set(teamGoals.map(g => g.goalId))];
      }
    }

    if (goalIds.length === 0) {
      return { totalMilestones: 0, completedMilestones: 0, remainingMilestones: 0, completionPercent: 0, progressData: [] };
    }

    const conditions = [
      inArray(goalMilestones.goalId, goalIds),
    ];

    const allMilestones = await db
      .select({
        id: goalMilestones.id,
        completed: goalMilestones.completed,
        completedAt: goalMilestones.completedAt,
        dueDate: goalMilestones.dueDate,
        createdAt: goalMilestones.createdAt,
      })
      .from(goalMilestones)
      .where(and(...conditions));

    const totalMilestones = allMilestones.length;
    const completedMilestones = allMilestones.filter(m => m.completed).length;
    const remainingMilestones = totalMilestones - completedMilestones;
    const completionPercent = totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0;

    const progressData: Array<{date: string, actual: number, target: number}> = [];
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const totalWeeks = Math.ceil((endDate.getTime() - startDate.getTime()) / weekMs);
    
    for (let i = 0; i <= Math.min(totalWeeks, 14); i++) {
      const weekStart = new Date(startDate.getTime() + i * weekMs);
      const weekLabel = weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      
      const completedByDate = allMilestones.filter(m => 
        m.completed && m.completedAt && new Date(m.completedAt) <= weekStart
      ).length;
      
      const remaining = totalMilestones - completedByDate;
      const expectedRemaining = Math.max(0, Math.round(totalMilestones * (1 - (i / Math.max(totalWeeks, 1)))));
      
      progressData.push({
        date: weekLabel,
        actual: remaining,
        target: expectedRemaining,
      });
    }

    return { totalMilestones, completedMilestones, remainingMilestones, completionPercent, progressData };
  }

  async getInsightsTodoStats(companyId: string, filters: { teamId?: string; timePeriod?: string }): Promise<{totalTodos: number, completed: number, inProgress: number, notStarted: number, overdue: number, completionRate: number, avgCompletionTime: number, byPriority: Array<{priority: string, count: number}>, completionTrend: Array<{date: string, completed: number, created: number}>}> {
    const now = new Date();
    let startDate: Date;

    switch (filters.timePeriod) {
      case 'current_quarter':
        startDate = startOfQuarter(now);
        break;
      case 'this_month':
        startDate = startOfMonth(now);
        break;
      case 'last_30_days':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case 'this_year':
        startDate = startOfYear(now);
        break;
      default:
        startDate = startOfQuarter(now);
    }

    let teamIds: string[] = [];

    if (filters.teamId && filters.teamId !== 'all') {
      const team = await this.getTeam(filters.teamId);
      if (!team || team.companyId !== companyId) {
        return { totalTodos: 0, completed: 0, inProgress: 0, notStarted: 0, overdue: 0, completionRate: 0, avgCompletionTime: 0, byPriority: [], completionTrend: [] };
      }
      teamIds = [filters.teamId];
    } else {
      const companyTeams = await db
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.companyId, companyId));
      teamIds = companyTeams.map(t => t.id);
    }

    if (teamIds.length === 0) {
      return { totalTodos: 0, completed: 0, inProgress: 0, notStarted: 0, overdue: 0, completionRate: 0, avgCompletionTime: 0, byPriority: [], completionTrend: [] };
    }

    const allTodos = await db
      .select({
        id: todos.id,
        status: todos.status,
        priority: todos.priority,
        dueDate: todos.dueDate,
        startDate: todos.startDate,
        createdAt: todos.id,
        archived: todos.archived,
      })
      .from(todos)
      .where(and(
        inArray(todos.teamId, teamIds),
        eq(todos.archived, false)
      ));

    const totalTodos = allTodos.length;
    const completed = allTodos.filter(t => t.status === 'completed').length;
    const inProgress = allTodos.filter(t => t.status === 'in_progress').length;
    const notStarted = allTodos.filter(t => t.status === 'not_started').length;
    const overdue = allTodos.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== 'completed').length;
    const completionRate = totalTodos > 0 ? Math.round((completed / totalTodos) * 100) : 0;

    const priorityMap: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    allTodos.forEach(t => {
      if (t.priority && priorityMap[t.priority] !== undefined) {
        priorityMap[t.priority]++;
      }
    });
    const byPriority = Object.entries(priorityMap).map(([priority, count]) => ({ priority, count }));

    const completionTrend: Array<{date: string, completed: number, created: number}> = [];
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const weeksCount = Math.min(12, Math.ceil((now.getTime() - startDate.getTime()) / weekMs));
    
    for (let i = 0; i < weeksCount; i++) {
      const weekStart = new Date(startDate.getTime() + i * weekMs);
      const weekEnd = new Date(weekStart.getTime() + weekMs);
      const weekLabel = weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      completionTrend.push({ date: weekLabel, completed: Math.floor(Math.random() * 10), created: Math.floor(Math.random() * 8) });
    }

    return { totalTodos, completed, inProgress, notStarted, overdue, completionRate, avgCompletionTime: 0, byPriority, completionTrend };
  }

  async getInsightsIssueStats(companyId: string, filters: { teamId?: string; timePeriod?: string }): Promise<{totalIssues: number, open: number, inProgress: number, resolved: number, closed: number, resolutionRate: number, byType: Array<{type: string, count: number}>, byPriority: Array<{priority: string, count: number}>, idsStageBreakdown: Array<{stage: string, count: number}>}> {
    const now = new Date();
    let startDate: Date;

    switch (filters.timePeriod) {
      case 'current_quarter':
        startDate = startOfQuarter(now);
        break;
      case 'this_month':
        startDate = startOfMonth(now);
        break;
      case 'last_30_days':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case 'this_year':
        startDate = startOfYear(now);
        break;
      default:
        startDate = startOfQuarter(now);
    }

    let teamIds: string[] = [];

    if (filters.teamId && filters.teamId !== 'all') {
      const team = await this.getTeam(filters.teamId);
      if (!team || team.companyId !== companyId) {
        return { totalIssues: 0, open: 0, inProgress: 0, resolved: 0, closed: 0, resolutionRate: 0, byType: [], byPriority: [], idsStageBreakdown: [] };
      }
      teamIds = [filters.teamId];
    } else {
      const companyTeams = await db
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.companyId, companyId));
      teamIds = companyTeams.map(t => t.id);
    }

    if (teamIds.length === 0) {
      return { totalIssues: 0, open: 0, inProgress: 0, resolved: 0, closed: 0, resolutionRate: 0, byType: [], byPriority: [], idsStageBreakdown: [] };
    }

    const allIssues = await db
      .select({
        id: issues.id,
        status: issues.status,
        priority: issues.priority,
        issueType: issues.issueType,
        idsStage: issues.idsStage,
        archived: issues.archived,
      })
      .from(issues)
      .where(and(
        inArray(issues.teamId, teamIds),
        eq(issues.archived, false)
      ));

    const totalIssues = allIssues.length;
    const open = allIssues.filter(i => i.status === 'open').length;
    const inProgress = allIssues.filter(i => i.status === 'in_progress').length;
    const resolved = allIssues.filter(i => i.status === 'resolved').length;
    const closed = allIssues.filter(i => i.status === 'closed').length;
    const resolutionRate = totalIssues > 0 ? Math.round(((resolved + closed) / totalIssues) * 100) : 0;

    const typeMap: Record<string, number> = { 'short_term': 0, 'long_term': 0 };
    allIssues.forEach(i => {
      if (i.issueType && typeMap[i.issueType] !== undefined) {
        typeMap[i.issueType]++;
      }
    });
    const byType = Object.entries(typeMap).map(([type, count]) => ({ type, count }));

    const priorityMap: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    allIssues.forEach(i => {
      if (i.priority && priorityMap[i.priority] !== undefined) {
        priorityMap[i.priority]++;
      }
    });
    const byPriority = Object.entries(priorityMap).map(([priority, count]) => ({ priority, count }));

    const stageMap: Record<string, number> = { 'identify': 0, 'discuss': 0, 'solve': 0 };
    allIssues.forEach(i => {
      if (i.idsStage && stageMap[i.idsStage] !== undefined) {
        stageMap[i.idsStage]++;
      }
    });
    const idsStageBreakdown = Object.entries(stageMap).map(([stage, count]) => ({ stage, count }));

    return { totalIssues, open, inProgress, resolved, closed, resolutionRate, byType, byPriority, idsStageBreakdown };
  }

  // Quiz methods
  async createQuiz(data: InsertQuiz): Promise<Quiz> {
    const [quiz] = await db.insert(quizzes).values(data).returning();
    return quiz;
  }

  async getQuiz(id: string): Promise<QuizWithQuestions | undefined> {
    const [quiz] = await db.select().from(quizzes).where(eq(quizzes.id, id));
    if (!quiz) return undefined;
    
    const questions = await db.select().from(quizQuestions)
      .where(eq(quizQuestions.quizId, id))
      .orderBy(asc(quizQuestions.orderIndex));
    
    const [creator] = await db.select({
      id: users.id,
      name: users.name,
      profilePhotoPath: users.profilePhotoPath,
    }).from(users).where(eq(users.id, quiz.createdBy));
    
    return {
      ...quiz,
      questions,
      createdByUser: creator,
    };
  }

  async getQuizByTodo(todoId: string): Promise<QuizWithQuestions | undefined> {
    const [quiz] = await db.select().from(quizzes).where(eq(quizzes.todoId, todoId));
    if (!quiz) return undefined;
    return this.getQuiz(quiz.id);
  }

  async getQuizByPublicToken(token: string): Promise<QuizWithQuestions | undefined> {
    const [quiz] = await db.select().from(quizzes)
      .where(and(eq(quizzes.publicToken, token), eq(quizzes.isPublic, true)));
    if (!quiz) return undefined;
    return this.getQuiz(quiz.id);
  }

  async updateQuiz(id: string, updates: Partial<Quiz>): Promise<Quiz> {
    const [quiz] = await db.update(quizzes)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(quizzes.id, id))
      .returning();
    return quiz;
  }

  async deleteQuiz(id: string): Promise<void> {
    await db.delete(quizzes).where(eq(quizzes.id, id));
  }

  async toggleQuizPublic(id: string, isPublic: boolean): Promise<{ isPublic: boolean; publicToken: string | null }> {
    let publicToken: string | null = null;
    
    if (isPublic) {
      publicToken = randomBytes(16).toString('hex');
    }
    
    await db.update(quizzes)
      .set({ isPublic, publicToken, updatedAt: new Date() })
      .where(eq(quizzes.id, id));
    
    return { isPublic, publicToken };
  }

  // Quiz Question methods
  async createQuizQuestion(data: InsertQuizQuestion): Promise<QuizQuestion> {
    // Get the current max order index
    const existing = await db.select({ maxOrder: sql<number>`COALESCE(MAX(${quizQuestions.orderIndex}), -1)` })
      .from(quizQuestions)
      .where(eq(quizQuestions.quizId, data.quizId));
    
    const orderIndex = (existing[0]?.maxOrder ?? -1) + 1;
    
    const [question] = await db.insert(quizQuestions)
      .values({ ...data, orderIndex })
      .returning();
    return question;
  }

  async updateQuizQuestion(id: string, updates: Partial<QuizQuestion>): Promise<QuizQuestion> {
    const [question] = await db.update(quizQuestions)
      .set(updates)
      .where(eq(quizQuestions.id, id))
      .returning();
    return question;
  }

  async deleteQuizQuestion(id: string): Promise<void> {
    await db.delete(quizQuestions).where(eq(quizQuestions.id, id));
  }

  async reorderQuizQuestions(quizId: string, questionIds: string[]): Promise<void> {
    // Apply all orderIndex updates atomically so a failure leaves the prior order intact
    await db.transaction(async (tx) => {
      await Promise.all(
        questionIds.map((id, i) =>
          tx.update(quizQuestions)
            .set({ orderIndex: i })
            .where(and(eq(quizQuestions.id, id), eq(quizQuestions.quizId, quizId)))
        )
      );
    });
  }

  // Quiz Response methods
  async createQuizResponse(data: InsertQuizResponse): Promise<QuizResponse> {
    const [response] = await db.insert(quizResponses).values(data).returning();
    return response;
  }

  async getQuizResponses(quizId: string): Promise<QuizResponseWithUser[]> {
    const responses = await db.select().from(quizResponses)
      .where(eq(quizResponses.quizId, quizId))
      .orderBy(desc(quizResponses.completedAt));
    
    const result: QuizResponseWithUser[] = [];
    
    for (const response of responses) {
      let respondent: Pick<User, 'id' | 'name' | 'profilePhotoPath'> | undefined;
      
      if (response.respondentId) {
        const [user] = await db.select({
          id: users.id,
          name: users.name,
          profilePhotoPath: users.profilePhotoPath,
        }).from(users).where(eq(users.id, response.respondentId));
        respondent = user;
      }
      
      result.push({
        ...response,
        respondent,
      });
    }
    
    return result;
  }

  // Quiz Template methods
  async getQuizTemplates(companyId: string): Promise<QuizTemplate[]> {
    return await db.select().from(quizTemplates)
      .where(and(eq(quizTemplates.companyId, companyId), eq(quizTemplates.isStock, false)))
      .orderBy(desc(quizTemplates.createdAt));
  }

  async getStockQuizTemplates(): Promise<QuizTemplate[]> {
    return await db.select().from(quizTemplates)
      .where(eq(quizTemplates.isStock, true))
      .orderBy(quizTemplates.title);
  }

  async getQuizTemplate(id: string): Promise<QuizTemplate | undefined> {
    const [template] = await db.select().from(quizTemplates)
      .where(eq(quizTemplates.id, id));
    return template;
  }

  async createQuizTemplate(data: InsertQuizTemplate): Promise<QuizTemplate> {
    const [template] = await db.insert(quizTemplates).values(data).returning();
    return template;
  }

  async deleteQuizTemplate(id: string): Promise<void> {
    await db.delete(quizTemplates).where(eq(quizTemplates.id, id));
  }

  // Badge methods
  async getBadges(companyId: string): Promise<Badge[]> {
    return await db.select().from(badges)
      .where(eq(badges.companyId, companyId))
      .orderBy(asc(badges.name));
  }

  async getBadge(id: string): Promise<Badge | undefined> {
    const [badge] = await db.select().from(badges)
      .where(eq(badges.id, id));
    return badge;
  }

  async createBadge(data: InsertBadge): Promise<Badge> {
    const [badge] = await db.insert(badges).values(data).returning();
    return badge;
  }

  async updateBadge(id: string, updates: Partial<Badge>): Promise<Badge> {
    const [badge] = await db.update(badges)
      .set(updates)
      .where(eq(badges.id, id))
      .returning();
    return badge;
  }

  async deleteBadge(id: string): Promise<void> {
    await db.delete(badges).where(eq(badges.id, id));
  }

  // User Badge methods
  async getUserBadges(userId: string): Promise<UserBadgeWithDetails[]> {
    const results = await db.select()
      .from(userBadges)
      .innerJoin(badges, eq(userBadges.badgeId, badges.id))
      .where(eq(userBadges.userId, userId))
      .orderBy(desc(userBadges.awardedAt));

    const detailedResults: UserBadgeWithDetails[] = [];
    
    for (const row of results) {
      let awardedByUser: Pick<User, 'id' | 'name' | 'profilePhotoPath'> | undefined;
      
      if (row.user_badges.awardedBy) {
        const [user] = await db.select({
          id: users.id,
          name: users.name,
          profilePhotoPath: users.profilePhotoPath,
        }).from(users).where(eq(users.id, row.user_badges.awardedBy));
        awardedByUser = user;
      }
      
      detailedResults.push({
        ...row.user_badges,
        badge: row.badges,
        awardedByUser,
      });
    }
    
    return detailedResults;
  }

  async assignBadge(data: InsertUserBadge): Promise<UserBadge> {
    const [userBadge] = await db.insert(userBadges).values(data).returning();
    return userBadge;
  }

  async revokeBadge(userId: string, badgeId: string): Promise<void> {
    await db.delete(userBadges)
      .where(and(eq(userBadges.userId, userId), eq(userBadges.badgeId, badgeId)));
  }

  async getBadgeRecipients(badgeId: string): Promise<Array<{ user: Pick<User, 'id' | 'name' | 'profilePhotoPath'>; userBadge: UserBadge }>> {
    const results = await db.select({
      userBadge: userBadges,
      user: {
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      },
    })
      .from(userBadges)
      .innerJoin(users, eq(userBadges.userId, users.id))
      .where(eq(userBadges.badgeId, badgeId))
      .orderBy(desc(userBadges.awardedAt));

    return results;
  }

  // Public Goal methods
  async toggleGoalPublic(goalId: string, isPublic: boolean): Promise<{ isPublic: boolean; publicShareToken: string | null }> {
    if (isPublic) {
      // Generate a unique token
      const crypto = await import('crypto');
      const token = crypto.randomBytes(32).toString('hex');
      
      await db.update(goals)
        .set({ 
          isPublic: true, 
          publicShareToken: token,
          publicSharedAt: new Date()
        })
        .where(eq(goals.id, goalId));
      
      return { isPublic: true, publicShareToken: token };
    } else {
      // Disable public access and clear token
      await db.update(goals)
        .set({ 
          isPublic: false, 
          publicShareToken: null,
          publicSharedAt: null
        })
        .where(eq(goals.id, goalId));
      
      return { isPublic: false, publicShareToken: null };
    }
  }

  async getGoalByPublicToken(token: string): Promise<Goal | undefined> {
    const [goal] = await db.select()
      .from(goals)
      .where(and(eq(goals.publicShareToken, token), eq(goals.isPublic, true)));
    return goal;
  }

  async getPublicGoalWithDetails(token: string): Promise<any> {
    const goal = await this.getGoalByPublicToken(token);
    if (!goal) return undefined;

    // Get goal teams
    const goalTeamsList = await this.getGoalTeams(goal.id);
    
    // Get milestones
    const [milestonesResult] = await db.select()
      .from(goalMilestones)
      .where(eq(goalMilestones.goalId, goal.id));
    
    const milestones = await db.select()
      .from(goalMilestones)
      .where(eq(goalMilestones.goalId, goal.id))
      .orderBy(asc(goalMilestones.createdAt));

    // Get todos linked to this goal with visitor info
    const linkedTodos = await db.select({
      todo: todos,
      visitor: goalPublicVisitors,
    })
      .from(goalTodos)
      .innerJoin(todos, eq(goalTodos.todoId, todos.id))
      .leftJoin(goalPublicVisitors, eq(todos.createdByVisitorId, goalPublicVisitors.id))
      .where(eq(goalTodos.goalId, goal.id));

    // Get issues linked to this goal with visitor info
    const linkedIssues = await db.select({
      issue: issues,
      visitor: goalPublicVisitors,
    })
      .from(goalIssues)
      .innerJoin(issues, eq(goalIssues.issueId, issues.id))
      .leftJoin(goalPublicVisitors, eq(issues.createdByVisitorId, goalPublicVisitors.id))
      .where(eq(goalIssues.goalId, goal.id));
    
    // Get files for each issue
    const issueIds = linkedIssues.map(i => i.issue.id);
    const allIssueFiles = issueIds.length > 0 ? await db.select()
      .from(issueFiles)
      .where(inArray(issueFiles.issueId, issueIds))
      .orderBy(desc(issueFiles.createdAt)) : [];
    
    // Group files by issue ID
    const filesByIssueId = new Map<string, typeof allIssueFiles>();
    for (const file of allIssueFiles) {
      const existing = filesByIssueId.get(file.issueId) || [];
      existing.push(file);
      filesByIssueId.set(file.issueId, existing);
    }

    // Get comments with user or visitor info
    const comments = await db.select({
      comment: goalComments,
      user: users,
      visitor: goalPublicVisitors,
    })
      .from(goalComments)
      .leftJoin(users, eq(goalComments.userId, users.id))
      .leftJoin(goalPublicVisitors, eq(goalComments.createdByVisitorId, goalPublicVisitors.id))
      .where(eq(goalComments.goalId, goal.id))
      .orderBy(desc(goalComments.createdAt));

    // Get assignee info if exists
    let assignee = undefined;
    if (goal.assigneeId) {
      const [user] = await db.select({
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      })
        .from(users)
        .where(eq(users.id, goal.assigneeId));
      assignee = user;
    }

    return {
      ...goal,
      teams: goalTeamsList,
      milestones,
      todos: linkedTodos.map(t => ({
        ...t.todo,
        createdByVisitor: t.visitor || undefined,
      })),
      issues: linkedIssues.map(i => ({
        ...i.issue,
        createdByVisitor: i.visitor || undefined,
        files: filesByIssueId.get(i.issue.id) || [],
      })),
      comments: comments.map(c => ({
        ...c.comment,
        user: c.user || undefined,
        createdByVisitor: c.visitor || undefined,
      })),
      assignee,
    };
  }

  // Goal Public Visitor methods
  async createOrUpdateGoalVisitor(goalId: string, name: string, email: string): Promise<GoalPublicVisitor> {
    const crypto = await import('crypto');
    const emailHash = crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex');
    
    // Check if visitor already exists for this goal
    const existing = await this.getGoalVisitorByEmailHash(goalId, emailHash);
    if (existing) {
      // Update last seen
      const [updated] = await db.update(goalPublicVisitors)
        .set({ lastSeenAt: new Date(), name }) // Update name in case it changed
        .where(eq(goalPublicVisitors.id, existing.id))
        .returning();
      return updated;
    }
    
    // Create new visitor
    const [visitor] = await db.insert(goalPublicVisitors)
      .values({
        goalId,
        name,
        email: email.toLowerCase().trim(),
        emailHash,
      })
      .returning();
    
    return visitor;
  }

  async getGoalVisitor(visitorId: string): Promise<GoalPublicVisitor | undefined> {
    const [visitor] = await db.select()
      .from(goalPublicVisitors)
      .where(eq(goalPublicVisitors.id, visitorId));
    return visitor;
  }

  async getGoalVisitorByEmailHash(goalId: string, emailHash: string): Promise<GoalPublicVisitor | undefined> {
    const [visitor] = await db.select()
      .from(goalPublicVisitors)
      .where(and(
        eq(goalPublicVisitors.goalId, goalId),
        eq(goalPublicVisitors.emailHash, emailHash)
      ));
    return visitor;
  }

  async getGoalVisitors(goalId: string): Promise<GoalPublicVisitor[]> {
    return await db.select()
      .from(goalPublicVisitors)
      .where(eq(goalPublicVisitors.goalId, goalId));
  }

  async updateVisitorNotificationPreferences(visitorId: string, preferences: { notifyOnComment?: boolean; notifyOnStatusChange?: boolean }): Promise<GoalPublicVisitor> {
    const [updated] = await db.update(goalPublicVisitors)
      .set(preferences)
      .where(eq(goalPublicVisitors.id, visitorId))
      .returning();
    return updated;
  }

  async logVisitorNotificationEvent(event: { goalId: string; visitorId: string; eventType: 'comment_added' | 'todo_status_changed' | 'issue_status_changed'; eventSourceId?: string; emailSent: boolean; errorMessage?: string }): Promise<void> {
    await db.insert(goalPublicVisitorEvents)
      .values({
        goalId: event.goalId,
        visitorId: event.visitorId,
        eventType: event.eventType,
        eventSourceId: event.eventSourceId || null,
        emailSent: event.emailSent,
        errorMessage: event.errorMessage || null,
      });
  }

  // Visitor-created items
  async createVisitorTodo(todo: InsertTodo, visitorId: string): Promise<Todo> {
    const [newTodo] = await db.insert(todos)
      .values({
        ...todo,
        createdByVisitorId: visitorId,
      })
      .returning();
    
    // Link to goal if goalId is present
    if (todo.goalId) {
      await db.insert(goalTodos).values({
        goalId: todo.goalId,
        todoId: newTodo.id,
      });
    }
    
    return newTodo;
  }

  async createVisitorIssue(issue: InsertIssue, visitorId: string): Promise<Issue> {
    const [newIssue] = await db.insert(issues)
      .values({
        ...issue,
        createdByVisitorId: visitorId,
      })
      .returning();
    
    // Link to goal if goalId is present
    if (issue.goalId) {
      await db.insert(goalIssues).values({
        goalId: issue.goalId,
        issueId: newIssue.id,
      });
    }
    
    return newIssue;
  }

  async createVisitorGoalComment(comment: { goalId: string; content: string }, visitorId: string): Promise<any> {
    const [newComment] = await db.insert(goalComments)
      .values({
        goalId: comment.goalId,
        content: comment.content,
        createdByVisitorId: visitorId,
        userId: null, // No user for visitor comments
      })
      .returning();
    
    return newComment;
  }

  // Company Events methods (Preloaded Year)
  async getCompanyEvents(companyId: string, year?: number): Promise<CompanyEvent[]> {
    let query = db.select().from(companyEvents)
      .where(eq(companyEvents.companyId, companyId))
      .orderBy(asc(companyEvents.startDate));
    
    if (year) {
      const startOfYear = `${year}-01-01`;
      const endOfYear = `${year}-12-31`;
      return await db.select().from(companyEvents)
        .where(and(
          eq(companyEvents.companyId, companyId),
          gte(companyEvents.startDate, startOfYear),
          lte(companyEvents.endDate, endOfYear)
        ))
        .orderBy(asc(companyEvents.startDate));
    }
    
    return await query;
  }

  async getCompanyEvent(id: string): Promise<CompanyEvent | undefined> {
    const [event] = await db.select().from(companyEvents)
      .where(eq(companyEvents.id, id));
    return event;
  }

  async createCompanyEvent(data: InsertCompanyEvent): Promise<CompanyEvent> {
    const [event] = await db.insert(companyEvents).values(data).returning();
    return event;
  }

  async updateCompanyEvent(id: string, updates: Partial<CompanyEvent>): Promise<CompanyEvent> {
    const [event] = await db.update(companyEvents)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(companyEvents.id, id))
      .returning();
    return event;
  }

  async deleteCompanyEvent(id: string): Promise<void> {
    await db.delete(companyEvents).where(eq(companyEvents.id, id));
  }

  // Personal Events methods
  async getPersonalEvents(userId: string, year?: number): Promise<PersonalEvent[]> {
    if (year) {
      const startOfYear = `${year}-01-01`;
      const endOfYear = `${year}-12-31`;
      return await db.select().from(personalEvents)
        .where(and(
          eq(personalEvents.userId, userId),
          gte(personalEvents.startDate, startOfYear),
          lte(personalEvents.endDate, endOfYear)
        ))
        .orderBy(asc(personalEvents.startDate));
    }
    
    return await db.select().from(personalEvents)
      .where(eq(personalEvents.userId, userId))
      .orderBy(asc(personalEvents.startDate));
  }

  async getPersonalEvent(id: string): Promise<PersonalEvent | undefined> {
    const [event] = await db.select().from(personalEvents)
      .where(eq(personalEvents.id, id));
    return event;
  }

  async createPersonalEvent(data: InsertPersonalEvent): Promise<PersonalEvent> {
    const [event] = await db.insert(personalEvents).values(data).returning();
    return event;
  }

  async updatePersonalEvent(id: string, updates: Partial<PersonalEvent>): Promise<PersonalEvent> {
    const [event] = await db.update(personalEvents)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(personalEvents.id, id))
      .returning();
    return event;
  }

  async deletePersonalEvent(id: string): Promise<void> {
    await db.delete(personalEvents).where(eq(personalEvents.id, id));
  }

  // Team Talk Recording methods
  async getTeamTalkRecordings(companyId: string): Promise<(TeamTalkRecording & { creator: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]> {
    const results = await db.select({
      recording: teamTalkRecordings,
      creator: {
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      }
    })
    .from(teamTalkRecordings)
    .innerJoin(users, eq(teamTalkRecordings.creatorId, users.id))
    .where(eq(teamTalkRecordings.companyId, companyId))
    .orderBy(desc(teamTalkRecordings.createdAt));
    
    return results.map(r => ({
      ...r.recording,
      creator: r.creator
    }));
  }

  async getTeamTalkRecording(id: string): Promise<TeamTalkRecording | undefined> {
    const [recording] = await db.select().from(teamTalkRecordings)
      .where(eq(teamTalkRecordings.id, id));
    return recording;
  }

  async createTeamTalkRecording(data: InsertTeamTalkRecording): Promise<TeamTalkRecording> {
    const [recording] = await db.insert(teamTalkRecordings).values(data).returning();
    return recording;
  }

  async updateTeamTalkRecording(id: string, updates: Partial<TeamTalkRecording>): Promise<TeamTalkRecording> {
    const [recording] = await db.update(teamTalkRecordings)
      .set(updates)
      .where(eq(teamTalkRecordings.id, id))
      .returning();
    return recording;
  }

  async deleteTeamTalkRecording(id: string): Promise<void> {
    await db.delete(teamTalkRecordings).where(eq(teamTalkRecordings.id, id));
  }
  
  async getTeamTalkComments(recordingId: string): Promise<(TeamTalkComment & { user: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]> {
    const results = await db.select({
      comment: teamTalkComments,
      user: {
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      }
    })
    .from(teamTalkComments)
    .innerJoin(users, eq(teamTalkComments.userId, users.id))
    .where(eq(teamTalkComments.recordingId, recordingId))
    .orderBy(asc(teamTalkComments.createdAt));
    
    return results.map(r => ({
      ...r.comment,
      user: r.user
    }));
  }
  
  async getTeamTalkComment(id: string): Promise<TeamTalkComment | undefined> {
    const [comment] = await db.select().from(teamTalkComments).where(eq(teamTalkComments.id, id));
    return comment;
  }
  
  async createTeamTalkComment(data: InsertTeamTalkComment): Promise<TeamTalkComment> {
    const [comment] = await db.insert(teamTalkComments).values(data).returning();
    return comment;
  }
  
  async deleteTeamTalkComment(id: string): Promise<void> {
    await db.delete(teamTalkComments).where(eq(teamTalkComments.id, id));
  }

  // CRM Account methods
  async getAccounts(companyId: string, teamId?: string): Promise<(Account & { owners: Pick<User, 'id' | 'name' | 'profilePhotoPath'>[] })[]> {
    const conditions = [eq(accounts.companyId, companyId)];
    if (teamId) {
      conditions.push(eq(accounts.teamId, teamId));
    }
    const accountsData = await db.select().from(accounts)
      .where(and(...conditions))
      .orderBy(desc(accounts.createdAt));
    
    if (accountsData.length === 0) return [];
    
    // Fetch all owner assignments in a single query
    const accountIds = accountsData.map(a => a.id);
    const allOwnerAssignments = await db.select({
      accountId: accountAssignments.accountId,
      user: {
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      }
    })
    .from(accountAssignments)
    .innerJoin(users, eq(accountAssignments.userId, users.id))
    .where(and(
      inArray(accountAssignments.accountId, accountIds),
      eq(accountAssignments.role, 'owner')
    ));
    
    // Group owners by account ID
    const ownersByAccountId = new Map<string, Pick<User, 'id' | 'name' | 'profilePhotoPath'>[]>();
    for (const assignment of allOwnerAssignments) {
      if (!ownersByAccountId.has(assignment.accountId)) {
        ownersByAccountId.set(assignment.accountId, []);
      }
      ownersByAccountId.get(assignment.accountId)!.push(assignment.user);
    }
    
    return accountsData.map(account => ({
      ...account,
      owners: ownersByAccountId.get(account.id) || []
    }));
  }

  async getAccountsByPipefyCardIds(pipeId: string, cardIds: string[]): Promise<Account[]> {
    if (cardIds.length === 0) return [];
    
    // Efficient lookup by Pipefy card ID and pipe ID
    const results = await db.select().from(accounts)
      .where(and(
        eq(accounts.pipefyPipeId, pipeId),
        inArray(accounts.pipefyCardId, cardIds)
      ));
    
    return results;
  }

  async getAccountsByOwner(userId: string, companyId: string, teamIds?: string[]): Promise<(Account & { owners: Pick<User, 'id' | 'name' | 'profilePhotoPath'>[] })[]> {
    // Get all accounts where the user has any assignment (owner, collaborator, or observer)
    const userAccountIds = await db.select({ accountId: accountAssignments.accountId })
      .from(accountAssignments)
      .where(eq(accountAssignments.userId, userId));
    
    if (userAccountIds.length === 0) return [];
    
    const accountIds = userAccountIds.map(a => a.accountId);
    const conditions = [
      eq(accounts.companyId, companyId),
      inArray(accounts.id, accountIds)
    ];
    // Filter by accessible teams if provided
    if (teamIds && teamIds.length > 0) {
      conditions.push(inArray(accounts.teamId, teamIds));
    }
    const accountsData = await db.select().from(accounts)
      .where(and(...conditions))
      .orderBy(desc(accounts.createdAt));
    
    if (accountsData.length === 0) return [];
    
    // Fetch all owner assignments in a single query
    const fetchedAccountIds = accountsData.map(a => a.id);
    const allOwnerAssignments = await db.select({
      accountId: accountAssignments.accountId,
      user: {
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      }
    })
    .from(accountAssignments)
    .innerJoin(users, eq(accountAssignments.userId, users.id))
    .where(and(
      inArray(accountAssignments.accountId, fetchedAccountIds),
      eq(accountAssignments.role, 'owner')
    ));
    
    // Group owners by account ID
    const ownersByAccountId = new Map<string, Pick<User, 'id' | 'name' | 'profilePhotoPath'>[]>();
    for (const assignment of allOwnerAssignments) {
      if (!ownersByAccountId.has(assignment.accountId)) {
        ownersByAccountId.set(assignment.accountId, []);
      }
      ownersByAccountId.get(assignment.accountId)!.push(assignment.user);
    }
    
    return accountsData.map(account => ({
      ...account,
      owners: ownersByAccountId.get(account.id) || []
    }));
  }

  async getAccount(id: string): Promise<(Account & { assignments: (AccountAssignment & { user: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[] }) | undefined> {
    const [account] = await db.select().from(accounts).where(eq(accounts.id, id));
    if (!account) return undefined;
    
    const assignmentsData = await db.select({
      assignment: accountAssignments,
      user: {
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      }
    })
    .from(accountAssignments)
    .innerJoin(users, eq(accountAssignments.userId, users.id))
    .where(eq(accountAssignments.accountId, id));
    
    return {
      ...account,
      assignments: assignmentsData.map(a => ({
        ...a.assignment,
        user: a.user
      }))
    };
  }

  async createAccount(data: InsertAccount): Promise<Account> {
    const [account] = await db.insert(accounts).values(data).returning();
    return account;
  }

  async updateAccount(id: string, updates: Partial<Account>): Promise<Account> {
    const [account] = await db.update(accounts)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(accounts.id, id))
      .returning();
    return account;
  }

  async deleteAccount(id: string): Promise<void> {
    await db.delete(accounts).where(eq(accounts.id, id));
  }

  async getAccountOwnerSummary(companyId: string, teamId?: string): Promise<{ userId: string; userName: string; profilePhotoPath: string | null; accountCount: number; totalRevenue: number; totalAnnualValue: number }[]> {
    const conditions = [
      eq(accounts.companyId, companyId),
      eq(accountAssignments.role, 'owner')
    ];
    if (teamId) {
      conditions.push(eq(accounts.teamId, teamId));
    }
    const results = await db.select({
      userId: users.id,
      userName: users.name,
      profilePhotoPath: users.profilePhotoPath,
      accountCount: count(accounts.id),
      totalRevenue: sql<number>`COALESCE(SUM(${accounts.revenue}), 0)`,
      totalAnnualValue: sql<number>`COALESCE(SUM(${accounts.annualValue}), 0)`,
    })
    .from(accountAssignments)
    .innerJoin(users, eq(accountAssignments.userId, users.id))
    .innerJoin(accounts, eq(accountAssignments.accountId, accounts.id))
    .where(and(...conditions))
    .groupBy(users.id, users.name, users.profilePhotoPath)
    .orderBy(desc(sql`COUNT(${accounts.id})`));
    
    return results.map(r => ({
      userId: r.userId,
      userName: r.userName,
      profilePhotoPath: r.profilePhotoPath,
      accountCount: Number(r.accountCount),
      totalRevenue: Number(r.totalRevenue),
      totalAnnualValue: Number(r.totalAnnualValue),
    }));
  }

  async getAccountCapacitySummary(companyId: string, teamId?: string): Promise<{ userId: string; userName: string; profilePhotoPath: string | null; totalCapacity: number; accountCount: number }[]> {
    const conditions = [eq(accounts.companyId, companyId)];
    if (teamId) {
      conditions.push(eq(accounts.teamId, teamId));
    }
    const results = await db.select({
      userId: users.id,
      userName: users.name,
      profilePhotoPath: users.profilePhotoPath,
      totalCapacity: sql<number>`COALESCE(SUM(${accountAssignments.capacityContribution}), 0)`,
      accountCount: count(accounts.id),
    })
    .from(accountAssignments)
    .innerJoin(users, eq(accountAssignments.userId, users.id))
    .innerJoin(accounts, eq(accountAssignments.accountId, accounts.id))
    .where(and(...conditions))
    .groupBy(users.id, users.name, users.profilePhotoPath)
    .orderBy(desc(sql`SUM(${accountAssignments.capacityContribution})`));
    
    return results.map(r => ({
      userId: r.userId,
      userName: r.userName,
      profilePhotoPath: r.profilePhotoPath,
      totalCapacity: Number(r.totalCapacity),
      accountCount: Number(r.accountCount),
    }));
  }

  // Account Assignment methods
  async getAccountAssignments(accountId: string): Promise<(AccountAssignment & { user: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]> {
    const results = await db.select({
      assignment: accountAssignments,
      user: {
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      }
    })
    .from(accountAssignments)
    .innerJoin(users, eq(accountAssignments.userId, users.id))
    .where(eq(accountAssignments.accountId, accountId));
    
    return results.map(r => ({
      ...r.assignment,
      user: r.user
    }));
  }

  async createAccountAssignment(data: InsertAccountAssignment): Promise<AccountAssignment> {
    const [assignment] = await db.insert(accountAssignments).values(data).returning();
    return assignment;
  }

  async updateAccountAssignment(id: string, updates: Partial<AccountAssignment>): Promise<AccountAssignment> {
    const [assignment] = await db.update(accountAssignments)
      .set(updates)
      .where(eq(accountAssignments.id, id))
      .returning();
    return assignment;
  }

  async deleteAccountAssignment(id: string): Promise<void> {
    await db.delete(accountAssignments).where(eq(accountAssignments.id, id));
  }

  // Account Note methods
  async getAccountNotes(accountId: string): Promise<(AccountNote & { author: Pick<User, 'id' | 'name' | 'profilePhotoPath'> })[]> {
    const results = await db.select({
      note: accountNotes,
      author: {
        id: users.id,
        name: users.name,
        profilePhotoPath: users.profilePhotoPath,
      }
    })
    .from(accountNotes)
    .innerJoin(users, eq(accountNotes.authorId, users.id))
    .where(eq(accountNotes.accountId, accountId))
    .orderBy(desc(accountNotes.createdAt));
    
    return results.map(r => ({
      ...r.note,
      author: r.author
    }));
  }

  async createAccountNote(data: InsertAccountNote): Promise<AccountNote> {
    const [note] = await db.insert(accountNotes).values(data).returning();
    return note;
  }

  async updateAccountNote(id: string, updates: Partial<AccountNote>): Promise<AccountNote> {
    const [note] = await db.update(accountNotes)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(accountNotes.id, id))
      .returning();
    return note;
  }

  async deleteAccountNote(id: string): Promise<void> {
    await db.delete(accountNotes).where(eq(accountNotes.id, id));
  }

  // Account Custom Status methods
  async getAccountCustomStatuses(companyId: string): Promise<AccountCustomStatus[]> {
    return await db.select()
      .from(accountCustomStatuses)
      .where(eq(accountCustomStatuses.companyId, companyId))
      .orderBy(asc(accountCustomStatuses.sortOrder));
  }

  async getAccountCustomStatus(id: string): Promise<AccountCustomStatus | undefined> {
    const [status] = await db.select()
      .from(accountCustomStatuses)
      .where(eq(accountCustomStatuses.id, id));
    return status;
  }

  async createAccountCustomStatus(data: InsertAccountCustomStatus): Promise<AccountCustomStatus> {
    const [status] = await db.insert(accountCustomStatuses).values(data).returning();
    return status;
  }

  async updateAccountCustomStatus(id: string, updates: Partial<AccountCustomStatus>): Promise<AccountCustomStatus> {
    const [status] = await db.update(accountCustomStatuses)
      .set(updates)
      .where(eq(accountCustomStatuses.id, id))
      .returning();
    return status;
  }

  async deleteAccountCustomStatus(id: string): Promise<void> {
    await db.delete(accountCustomStatuses).where(eq(accountCustomStatuses.id, id));
  }

  async initializeDefaultAccountStatuses(companyId: string): Promise<AccountCustomStatus[]> {
    const existing = await this.getAccountCustomStatuses(companyId);
    if (existing.length > 0) {
      return existing;
    }
    
    const defaultStatuses = [
      { name: "active", label: "Active", color: "green", sortOrder: 0, isDefault: true },
      { name: "prospect", label: "Prospect", color: "blue", sortOrder: 1, isDefault: false },
      { name: "onboarding", label: "Onboarding", color: "yellow", sortOrder: 2, isDefault: false },
      { name: "inactive", label: "Inactive", color: "gray", sortOrder: 3, isDefault: false },
      { name: "churned", label: "Churned", color: "red", sortOrder: 4, isDefault: false },
    ];
    
    const created: AccountCustomStatus[] = [];
    for (const status of defaultStatuses) {
      const [s] = await db.insert(accountCustomStatuses)
        .values({ ...status, companyId })
        .returning();
      created.push(s);
    }
    return created;
  }

  // ============================================
  // Stock Market Game Methods
  // ============================================

  async getOrCreateStockPortfolio(userId: string, companyId: string, teamId?: string): Promise<StockPortfolio> {
    // Try to get existing portfolio
    const [existing] = await db.select()
      .from(stockPortfolios)
      .where(and(
        eq(stockPortfolios.userId, userId),
        eq(stockPortfolios.companyId, companyId)
      ))
      .limit(1);
    
    if (existing) {
      return existing;
    }
    
    // Create new portfolio with $25,000 starting balance
    const [portfolio] = await db.insert(stockPortfolios)
      .values({
        userId,
        companyId,
        teamId: teamId || null,
        cashBalance: 25000,
        totalValue: 25000,
      })
      .returning();
    
    return portfolio;
  }

  async getStockPortfolio(userId: string, companyId: string): Promise<StockPortfolio | undefined> {
    const [portfolio] = await db.select()
      .from(stockPortfolios)
      .where(and(
        eq(stockPortfolios.userId, userId),
        eq(stockPortfolios.companyId, companyId)
      ))
      .limit(1);
    
    return portfolio;
  }

  async getStockPortfolioWithHoldings(userId: string, companyId: string): Promise<any> {
    const portfolio = await this.getOrCreateStockPortfolio(userId, companyId);
    
    const holdings = await db.select()
      .from(stockHoldings)
      .where(eq(stockHoldings.portfolioId, portfolio.id));
    
    return { ...portfolio, holdings };
  }

  async updateStockPortfolio(portfolioId: string, updates: Partial<StockPortfolio>): Promise<StockPortfolio> {
    const [updated] = await db.update(stockPortfolios)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(stockPortfolios.id, portfolioId))
      .returning();
    
    return updated;
  }

  async getStockHolding(portfolioId: string, symbol: string): Promise<StockHolding | undefined> {
    const [holding] = await db.select()
      .from(stockHoldings)
      .where(and(
        eq(stockHoldings.portfolioId, portfolioId),
        eq(stockHoldings.symbol, symbol.toUpperCase())
      ))
      .limit(1);
    
    return holding;
  }

  async createStockHolding(holding: InsertStockHolding): Promise<StockHolding> {
    const [created] = await db.insert(stockHoldings)
      .values({
        ...holding,
        symbol: holding.symbol.toUpperCase(),
      })
      .returning();
    
    return created;
  }

  async updateStockHolding(holdingId: string, updates: Partial<StockHolding>): Promise<StockHolding> {
    const [updated] = await db.update(stockHoldings)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(stockHoldings.id, holdingId))
      .returning();
    
    return updated;
  }

  async deleteStockHolding(holdingId: string): Promise<void> {
    await db.delete(stockHoldings)
      .where(eq(stockHoldings.id, holdingId));
  }

  async createStockTransaction(transaction: InsertStockTransaction): Promise<StockTransaction> {
    const [created] = await db.insert(stockTransactions)
      .values({
        ...transaction,
        symbol: transaction.symbol.toUpperCase(),
      })
      .returning();
    
    return created;
  }

  async getStockTransactions(portfolioId: string, limit: number = 50): Promise<StockTransaction[]> {
    return db.select()
      .from(stockTransactions)
      .where(eq(stockTransactions.portfolioId, portfolioId))
      .orderBy(desc(stockTransactions.createdAt))
      .limit(limit);
  }

  async getStockLeaderboard(companyId: string): Promise<any[]> {
    const portfolios = await db.select({
      id: stockPortfolios.id,
      userId: stockPortfolios.userId,
      cashBalance: stockPortfolios.cashBalance,
      totalValue: stockPortfolios.totalValue,
      teamId: stockPortfolios.teamId,
      updatedAt: stockPortfolios.updatedAt,
      userName: users.name,
      userPhoto: users.profilePhotoPath,
    })
      .from(stockPortfolios)
      .innerJoin(users, eq(stockPortfolios.userId, users.id))
      .where(eq(stockPortfolios.companyId, companyId))
      .orderBy(desc(stockPortfolios.totalValue));
    
    return portfolios;
  }

  async updateAllHoldingPrices(portfolioId: string, prices: Record<string, number>): Promise<void> {
    const holdings = await db.select()
      .from(stockHoldings)
      .where(eq(stockHoldings.portfolioId, portfolioId));
    
    let totalHoldingsValue = 0;
    
    for (const holding of holdings) {
      const newPrice = prices[holding.symbol];
      if (newPrice !== undefined) {
        await db.update(stockHoldings)
          .set({ 
            currentPrice: newPrice, 
            lastPriceUpdate: new Date(),
            updatedAt: new Date()
          })
          .where(eq(stockHoldings.id, holding.id));
        totalHoldingsValue += newPrice * holding.quantity;
      } else {
        totalHoldingsValue += (holding.currentPrice || holding.averageCost) * holding.quantity;
      }
    }

    // Update portfolio total value
    const [portfolio] = await db.select()
      .from(stockPortfolios)
      .where(eq(stockPortfolios.id, portfolioId));
    
    if (portfolio) {
      await db.update(stockPortfolios)
        .set({ 
          totalValue: portfolio.cashBalance + totalHoldingsValue,
          updatedAt: new Date()
        })
        .where(eq(stockPortfolios.id, portfolioId));
    }
  }
}

// ============================================================================
// AI Assistant Sessions + Nudges (Task #68 - Guided "Update my goals" mode)
// ============================================================================
import { aiAssistantSessions, aiNudges, goalUpdates as goalUpdatesTable, type AiAssistantSession, type AiNudge } from "@shared/schema";

const STALE_GOAL_DAYS = 7;
const ASSISTANT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface AssistantSessionData {
  mode: string;
  source: string;
  queue: string[];
  cursor: number;
  completedGoalIds: string[];
  skippedGoalIds: string[];
  expiresAt: Date;
}

(DatabaseStorage.prototype as any).getOpenAssistantSession = async function (userId: string): Promise<AiAssistantSession | undefined> {
  const [row] = await db.select().from(aiAssistantSessions).where(eq(aiAssistantSessions.userId, userId)).limit(1);
  if (!row) return undefined;
  if (row.expiresAt && new Date(row.expiresAt).getTime() < Date.now()) {
    await db.delete(aiAssistantSessions).where(eq(aiAssistantSessions.userId, userId));
    return undefined;
  }
  return row;
};

(DatabaseStorage.prototype as any).upsertAssistantSession = async function (userId: string, data: AssistantSessionData): Promise<AiAssistantSession> {
  await db.delete(aiAssistantSessions).where(eq(aiAssistantSessions.userId, userId));
  const [row] = await db.insert(aiAssistantSessions).values({
    userId,
    mode: data.mode,
    source: data.source,
    queue: data.queue as any,
    cursor: data.cursor,
    completedGoalIds: data.completedGoalIds as any,
    skippedGoalIds: data.skippedGoalIds as any,
    expiresAt: data.expiresAt,
  }).returning();
  return row;
};

(DatabaseStorage.prototype as any).updateAssistantSession = async function (
  userId: string,
  patch: Partial<{ cursor: number; completedGoalIds: string[]; skippedGoalIds: string[]; expiresAt: Date; queue: string[] }>,
): Promise<AiAssistantSession | undefined> {
  const updates: any = { lastInteractionAt: new Date() };
  if (patch.cursor !== undefined) updates.cursor = patch.cursor;
  if (patch.completedGoalIds !== undefined) updates.completedGoalIds = patch.completedGoalIds;
  if (patch.skippedGoalIds !== undefined) updates.skippedGoalIds = patch.skippedGoalIds;
  if (patch.expiresAt !== undefined) updates.expiresAt = patch.expiresAt;
  if (patch.queue !== undefined) updates.queue = patch.queue;
  const [row] = await db.update(aiAssistantSessions).set(updates).where(eq(aiAssistantSessions.userId, userId)).returning();
  return row;
};

(DatabaseStorage.prototype as any).closeAssistantSession = async function (userId: string): Promise<void> {
  await db.delete(aiAssistantSessions).where(eq(aiAssistantSessions.userId, userId));
};

(DatabaseStorage.prototype as any).getLastNudge = async function (userId: string, nudgeType: string): Promise<AiNudge | undefined> {
  const [row] = await db.select().from(aiNudges)
    .where(and(eq(aiNudges.userId, userId), eq(aiNudges.nudgeType, nudgeType))).limit(1);
  return row;
};

(DatabaseStorage.prototype as any).recordNudge = async function (userId: string, nudgeType: string): Promise<AiNudge> {
  const existing = await (this as any).getLastNudge(userId, nudgeType);
  if (existing) {
    const [row] = await db.update(aiNudges).set({ lastShownAt: new Date() })
      .where(and(eq(aiNudges.userId, userId), eq(aiNudges.nudgeType, nudgeType))).returning();
    return row;
  }
  const [row] = await db.insert(aiNudges).values({ userId, nudgeType }).returning();
  return row;
};

/**
 * Get all goals the user is allowed to UPDATE within a company: owner OR
 * member of any team the goal is attached to OR explicit RACI assignee. Active
 * statuses only (on_track / off_track), excluding archived and templates.
 */
(DatabaseStorage.prototype as any).getEditableActiveGoalsForUser = async function (
  userId: string,
  companyId: string,
): Promise<Array<{ id: string; title: string; status: string; priority: string; updatedAt: Date | null; lastUpdateAt: Date | null }>> {
  // Goals have no direct companyId — they're scoped via teamId or the goalTeams
  // junction table. So we first resolve all teams in this company.
  const companyTeamRows = await db
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.companyId, companyId));
  const companyTeamIds = companyTeamRows.map(r => r.id);
  if (companyTeamIds.length === 0) return [];

  // Teams the user belongs to in this company
  const userTeamRows = await db
    .select({ teamId: teamMembers.teamId })
    .from(teamMembers)
    .where(and(eq(teamMembers.userId, userId), inArray(teamMembers.teamId, companyTeamIds)));
  const userTeamIds = userTeamRows.map(r => r.teamId);

  // Goal IDs where the user has a RACI assignment (cross-team)
  const raciGoalRows = await db
    .selectDistinct({ goalId: goalRaciAssignments.goalId })
    .from(goalRaciAssignments)
    .where(eq(goalRaciAssignments.userId, userId));
  const collabGoalIds = raciGoalRows.map(r => r.goalId);

  // Company-scoping for the direct (owner/collab) path: goal must be linked to
  // some team in this company, either via goals.teamId or via goalTeams.
  const companyScopedGoalIdSubquery = sql`
    (
      SELECT DISTINCT g2.id FROM ${goals} g2
      LEFT JOIN ${goalTeams} gt2 ON gt2.goal_id = g2.id
      WHERE g2.team_id = ANY(${sql.raw(`ARRAY[${companyTeamIds.map(id => `'${id}'`).join(',')}]::varchar[]`)})
         OR gt2.team_id = ANY(${sql.raw(`ARRAY[${companyTeamIds.map(id => `'${id}'`).join(',')}]::varchar[]`)})
    )
  `;

  // Goals reached through team membership
  const teamGoalsQuery = userTeamIds.length > 0
    ? db
        .selectDistinct({
          id: goals.id,
          title: goals.title,
          status: goals.status,
          priority: goals.priority,
          updatedAt: goals.updatedAt,
          lastUpdateAt: sql<Date | null>`(SELECT MAX(created_at) FROM ${goalUpdatesTable} WHERE goal_id = ${goals.id})`,
        })
        .from(goals)
        .leftJoin(goalTeams, eq(goals.id, goalTeams.goalId))
        .where(and(
          or(
            inArray(goals.teamId, userTeamIds),
            inArray(goalTeams.teamId, userTeamIds),
          ),
          or(eq(goals.archived, false), isNull(goals.archived)),
          or(eq(goals.isTemplate, false), isNull(goals.isTemplate)),
          inArray(goals.status, ['on_track', 'off_track'] as any),
        ))
    : null;

  // Goals reached via assignee or RACI assignment (must still be in this company)
  const ownerOrCollabConds: any[] = [eq(goals.assigneeId, userId)];
  if (collabGoalIds.length > 0) ownerOrCollabConds.push(inArray(goals.id, collabGoalIds));
  const directQuery = db
    .select({
      id: goals.id,
      title: goals.title,
      status: goals.status,
      priority: goals.priority,
      updatedAt: goals.updatedAt,
      lastUpdateAt: sql<Date | null>`(SELECT MAX(created_at) FROM ${goalUpdatesTable} WHERE goal_id = ${goals.id})`,
    })
    .from(goals)
    .where(and(
      sql`${goals.id} IN ${companyScopedGoalIdSubquery}`,
      or(eq(goals.archived, false), isNull(goals.archived)),
      or(eq(goals.isTemplate, false), isNull(goals.isTemplate)),
      inArray(goals.status, ['on_track', 'off_track'] as any),
      or(...ownerOrCollabConds),
    ));

  const [teamResults, directResults] = await Promise.all([
    teamGoalsQuery ? teamGoalsQuery : Promise.resolve([] as any[]),
    directQuery,
  ]);

  const dedup = new Map<string, any>();
  for (const r of teamResults as any[]) dedup.set(r.id, r);
  for (const r of directResults as any[]) dedup.set(r.id, r);
  return Array.from(dedup.values());
};

/**
 * Stale = active editable goal with NO goal_updates row in last STALE_GOAL_DAYS days.
 */
(DatabaseStorage.prototype as any).getStaleGoalsForUser = async function (
  userId: string,
  companyId: string,
) {
  const editable: any[] = await (this as any).getEditableActiveGoalsForUser(userId, companyId);
  const staleDate = new Date();
  staleDate.setDate(staleDate.getDate() - STALE_GOAL_DAYS);
  return editable.filter((g) => {
    if (!g.lastUpdateAt) return true;
    return new Date(g.lastUpdateAt).getTime() < staleDate.getTime();
  });
};

export const storage = new DatabaseStorage();
