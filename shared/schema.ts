import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, boolean, pgEnum, json, jsonb, bigint, unique, date, real, index, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session table for connect-pg-simple (Express session storage)
export const sessions = pgTable("session", {
  sid: varchar("sid").primaryKey(),
  sess: json("sess").notNull(), // JSON session data
  expire: timestamp("expire", { precision: 6 }).notNull(),
});

// Enums
export const userRoleEnum = pgEnum("user_role", ["company_admin", "team_leader", "team_member"]);
export const priorityEnum = pgEnum("priority", ["1", "2", "3", "4", "5"]);
export const goalPriorityEnum = pgEnum("goal_priority", ["company", "team", "personal"]);
export const statusEnum = pgEnum("status", ["on_track", "off_track", "completed", "failed", "cancelled", "archived"]);
export const goalStatusEnum = pgEnum("goal_status", ["not_started", "in_progress", "completed", "on_hold"]);
export const issueStatusEnum = pgEnum("issue_status", ["open", "in_progress", "resolved", "cancelled"]);
export const issueTypeEnum = pgEnum("issue_type", ["short_term", "long_term"]);
export const recurrenceTypeEnum = pgEnum("recurrence_type", ["none", "minute", "hourly", "daily", "weekly", "monthly", "quarterly", "yearly"]);  
export const recurrenceCreationEnum = pgEnum("recurrence_creation", ["all_at_once", "spawn_at_due_date"]);
export const scorecardPeriodEnum = pgEnum("scorecard_period", ["daily", "weekly", "monthly", "quarterly", "annual"]);
export const unitTypeEnum = pgEnum("unit_type", ["number", "currency", "percentage", "yes_no", "time", "total"]);
export const orientationRuleEnum = pgEnum("orientation_rule", ["greater_than_or_equal", "less_than_or_equal", "equal_to"]);
export const metricVisibilityEnum = pgEnum("metric_visibility", ["company", "confidential"]);

// Meeting system enums
export const meetingStatusEnum = pgEnum("meeting_status", ["scheduled", "in_progress", "paused", "completed", "cancelled"]);
export const meetingSessionStatusEnum = pgEnum("meeting_session_status", ["pending", "in_progress", "completed", "skipped"]);
export const meetingAttendeeStatusEnum = pgEnum("meeting_attendee_status", ["invited", "accepted", "declined", "attended"]);
export const meetingBlockTypeEnum = pgEnum("meeting_block_type", ["segue", "scorecard", "goals", "headlines", "issues", "todos", "conclude", "custom"]);

// IDS (Identify, Discuss, Solve) framework enum
export const idsStageEnum = pgEnum("ids_stage", ["identify", "discuss", "solve"]);

// Process Mapper SLA unit enum
export const slaUnitEnum = pgEnum("sla_unit", ["minutes", "hours", "days"]);

// Companies table
export const companies = pgTable("companies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  timezone: text("timezone").default("America/New_York"), // IANA timezone string for org-wide time calculations
  mission: text("mission"),
  vision: text("vision"),
  coreValues: jsonb("core_values").default([]),
  coreFocusPurpose: text("core_focus_purpose"), // Purpose/Cause/Passion
  coreFocusNiche: text("core_focus_niche"), // Niche description
  coreTarget: text("core_target"), // Core Target (e.g., "$1B exit by 2029")
  targetMarket: text("target_market"), // Go to Market: Target Market
  threeUniques: text("three_uniques"), // Go to Market: Three Uniques™
  provenProcess: text("proven_process"), // Go to Market: Proven Process
  guarantee: text("guarantee"), // Go to Market: Guarantee
  createdAt: timestamp("created_at").defaultNow(),
});

// Users table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(), // email
  password: text("password").notNull(),
  name: text("name").notNull(),
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  role: userRoleEnum("role").default("team_member"),
  isSuperAdmin: boolean("is_super_admin").default(false), // Platform-level super admin
  profilePhotoPath: text("profile_photo_path"),
  phoneNumber: text("phone_number"),
  timezone: text("timezone"), // IANA timezone strings like "America/New_York"
  smsNotificationsEnabled: boolean("sms_notifications_enabled").default(true), // User can toggle SMS notifications on/off
  emailNotificationsEnabled: boolean("email_notifications_enabled").default(true), // User can toggle email notifications on/off
  inboundEmailTokenHash: text("inbound_email_token_hash"), // HMAC-SHA256 hash of inbound email token (uniqueness enforced by partial index)
  inboundEmailEnabled: boolean("inbound_email_enabled").default(true), // allow users to disable feature
  inboundEmailRotatedAt: timestamp("inbound_email_rotated_at"), // track when token was last rotated
  passwordResetToken: text("password_reset_token"), // Password reset token
  passwordResetExpiresAt: timestamp("password_reset_expires_at"), // When the password reset token expires
  lastLogin: timestamp("last_login"),
  isOnline: boolean("is_online").default(false),
  lastSeen: timestamp("last_seen").defaultNow(),
  limitlessApiKey: text("limitless_api_key"), // Limitless AI pendant API key
  limitlessLastProcessedAt: timestamp("limitless_last_processed_at"), // Last time Limitless transcripts were processed for this user
  limitlessTeamId: varchar("limitless_team_id").references(() => teams.id, { onDelete: "set null" }), // Default team for Limitless-created todos/issues
  currentCity: text("current_city"), // Detected city from browser geolocation
  currentCountry: text("current_country"), // Detected country from browser geolocation
  currentTimezone: text("current_timezone"), // Current browser timezone (IANA format)
  geoLatitude: text("geo_latitude"), // Last detected GPS latitude
  geoLongitude: text("geo_longitude"), // Last detected GPS longitude
  shareLocation: boolean("share_location").default(true), // Super admins can opt out of location sharing
  createdAt: timestamp("created_at").defaultNow(),
});

// User Sessions table - logs user session history with location data
export const userSessions = pgTable("user_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  browserTimezone: text("browser_timezone"), // IANA timezone from browser
  inferredCity: text("inferred_city"), // City inferred from timezone
  userAgent: text("user_agent"), // Browser/device info
  ipAddress: text("ip_address"), // For additional geo inference
  sessionStartedAt: timestamp("session_started_at").defaultNow(),
  sessionEndedAt: timestamp("session_ended_at"),
  lastActivityAt: timestamp("last_activity_at").defaultNow(),
});

// User Companies junction table - enables users to belong to multiple companies
export const userCompanies = pgTable("user_companies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  role: userRoleEnum("role").default("team_member").notNull(),
  isOwner: boolean("is_owner").default(false), // Whether user created/owns this company
  onboardingDismissedAt: timestamp("onboarding_dismissed_at"), // When user dismissed the onboarding wizard
  joinedAt: timestamp("joined_at").defaultNow(),
}, (table) => ({
  uniqueUserCompany: unique().on(table.userId, table.companyId),
  userIdIdx: sql`CREATE INDEX IF NOT EXISTS "user_companies_user_id_idx" ON "user_companies" ("user_id")`,
  companyIdIdx: sql`CREATE INDEX IF NOT EXISTS "user_companies_company_id_idx" ON "user_companies" ("company_id")`,
}));

// Teams table
export const teams = pgTable("teams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  leaderId: varchar("leader_id").references(() => users.id),
  qrCode: text("qr_code"),
  isPrivate: boolean("is_private").default(false),
  isPersonalSpace: boolean("is_personal_space").default(false),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  companyVisibilityIdx: index("teams_company_visibility_idx").on(
    table.companyId,
    table.isPersonalSpace,
    table.isPrivate,
  ),
}));

// Team members junction table
export const teamMembers = pgTable("team_members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  joinedAt: timestamp("joined_at").defaultNow(),
});

// Per-team Issues settings (one row per team)
export const teamIssueSettings = pgTable("team_issue_settings", {
  teamId: varchar("team_id").primaryKey().references(() => teams.id, { onDelete: "cascade" }),
  notifyOnIssueCreated: boolean("notify_on_issue_created").notNull().default(false),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Users to auto-notify when a new issue is created on a given team
export const teamIssueNotificationRecipients = pgTable("team_issue_notification_recipients", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueTeamUser: unique().on(table.teamId, table.userId),
}));

export const insertTeamIssueSettingsSchema = createInsertSchema(teamIssueSettings);
export type InsertTeamIssueSettings = z.infer<typeof insertTeamIssueSettingsSchema>;
export type TeamIssueSettings = typeof teamIssueSettings.$inferSelect;

export const insertTeamIssueNotificationRecipientSchema = createInsertSchema(teamIssueNotificationRecipients).omit({
  id: true,
  createdAt: true,
});
export type InsertTeamIssueNotificationRecipient = z.infer<typeof insertTeamIssueNotificationRecipientSchema>;
export type TeamIssueNotificationRecipient = typeof teamIssueNotificationRecipients.$inferSelect;

// Goal timeframe enum for annual vs quarterly goals
export const goalTimeframeEnum = pgEnum("goal_timeframe", ["annual", "quarterly"]);

// Goal RACI role enum
export const goalRaciRoleEnum = pgEnum("goal_raci_role", ["responsible", "accountable", "consulted", "informed"]);

// Issue RACI role enum
export const issueRaciRoleEnum = pgEnum("issue_raci_role", ["responsible", "accountable", "consulted", "informed"]);

// Goals table
export const goals = pgTable("goals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  outcome: text("outcome"), // Outcome statement (Card-based redesign)
  strategies: text("strategies").array(), // List of strategies to achieve the goal
  progress: integer("progress").default(0),
  startDate: timestamp("start_date"),
  dueDate: timestamp("due_date"),
  teamId: varchar("team_id").references(() => teams.id), // Made nullable for multi-team support
  assigneeId: varchar("assignee_id").references(() => users.id),
  status: statusEnum("status").default("on_track"),
  priority: goalPriorityEnum("priority").default("personal"),
  companyPriority: integer("company_priority"), // Numeric priority ranking for company-level goals (1 = highest)
  ownerPriority: integer("owner_priority"), // Display order within owner's section (1 = first, 2 = second, etc.)
  archived: boolean("archived").default(false),
  isPublic: boolean("is_public").default(false),
  isTemplate: boolean("is_template").default(false), // Template goals are not shown in regular goal lists
  publicShareToken: text("public_share_token"),
  publicSharedAt: timestamp("public_shared_at"),
  timeframe: goalTimeframeEnum("timeframe"), // 'annual' or 'quarterly' - null for legacy/personal goals
  parentGoalId: varchar("parent_goal_id"), // Links quarterly goals to their parent annual goal
  visionAnnualId: varchar("vision_annual_id"), // Links annual goals to vision map annual period (Y1, Y2, Y3)
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Goal Templates table - reusable templates for creating goals
export const goalTemplates = pgTable("goal_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category").default("general"),
  priority: goalPriorityEnum("priority").default("personal"),
  defaultDurationDays: integer("default_duration_days"),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  teamId: varchar("team_id").references(() => teams.id, { onDelete: "cascade" }),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "cascade" }), // Reference to the template goal for full configuration
  createdBy: varchar("created_by").references(() => users.id),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

// Goal Teams junction table - enables many-to-many relationship between goals and teams
export const goalTeams = pgTable("goal_teams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "cascade" }).notNull(),
  teamId: varchar("team_id").references(() => teams.id, { onDelete: "cascade" }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueGoalTeam: unique().on(table.goalId, table.teamId),
  goalIdIdx: sql`CREATE INDEX IF NOT EXISTS "goal_teams_goal_id_idx" ON "goal_teams" ("goal_id")`,
  teamIdIdx: sql`CREATE INDEX IF NOT EXISTS "goal_teams_team_id_idx" ON "goal_teams" ("team_id")`,
}));

// Goal Public Visitors table - tracks visitors who interact with public goals
export const goalPublicVisitors = pgTable("goal_public_visitors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  emailHash: text("email_hash").notNull(), // For deduplication
  notifyOnComment: boolean("notify_on_comment").default(true), // Receive notifications when comments are added
  notifyOnStatusChange: boolean("notify_on_status_change").default(true), // Receive notifications when todo/issue status changes
  unsubscribeToken: text("unsubscribe_token"), // Token for email unsubscribe links
  createdAt: timestamp("created_at").defaultNow(),
  lastSeenAt: timestamp("last_seen_at").defaultNow(),
});

// Goal Public Visitor Notification Events - tracks notifications sent to visitors
export const publicGoalNotificationEventTypeEnum = pgEnum("public_goal_notification_event_type", ["comment_added", "todo_status_changed", "issue_status_changed"]);

export const goalPublicVisitorEvents = pgTable("goal_public_visitor_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "cascade" }).notNull(),
  visitorId: varchar("visitor_id").references(() => goalPublicVisitors.id, { onDelete: "cascade" }).notNull(),
  eventType: publicGoalNotificationEventTypeEnum("event_type").notNull(),
  eventSourceId: varchar("event_source_id"), // ID of the comment, todo, or issue that triggered the event
  emailSent: boolean("email_sent").default(false),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Goal Updates table - weekly status updates from goal owners
export const goalUpdates = pgTable("goal_updates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "cascade" }).notNull(),
  content: text("content").notNull(), // Text content of the update
  videoUrl: text("video_url"), // Optional video recording URL
  videoThumbnailUrl: text("video_thumbnail_url"), // Optional video thumbnail
  createdById: varchar("created_by_id").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Issue Updates table - weekly status updates for issues
export const issueUpdates = pgTable("issue_updates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  issueId: varchar("issue_id").references(() => issues.id, { onDelete: "cascade" }).notNull(),
  content: text("content").notNull(), // Text content of the update
  videoUrl: text("video_url"), // Optional video recording URL
  videoThumbnailUrl: text("video_thumbnail_url"), // Optional video thumbnail
  createdById: varchar("created_by_id").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Todo status enum
export const todoStatusEnum = pgEnum("todo_status", ["not_started", "in_progress", "completed", "on_hold", "blocked"]);

// Todos table
export const todos = pgTable("todos", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  status: todoStatusEnum("status").default("not_started"),
  archived: boolean("archived").default(false),
  startDate: timestamp("start_date"),
  dueDate: timestamp("due_date"), // Using timestamp without timezone to match existing database
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  assigneeId: varchar("assignee_id").references(() => users.id),
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  createdByVisitorId: varchar("created_by_visitor_id").references(() => goalPublicVisitors.id, { onDelete: "set null" }), // For visitor-created todos
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "set null" }),
  issueId: varchar("issue_id").references(() => issues.id), // For todos created from issues
  limitlessLifelogId: text("limitless_lifelog_id"), // For todos created from Limitless recordings
  priority: priorityEnum("priority").default("3"),
  // Recurrence fields
  recurrenceType: recurrenceTypeEnum("recurrence_type").default("none"),
  recurrenceInterval: integer("recurrence_interval").default(1), // every X days/weeks/months
  recurrenceEndDate: timestamp("recurrence_end_date"), // when to stop creating recurring instances
  recurrenceDaysOfWeek: text("recurrence_days_of_week").array(), // for weekly recurrence ["monday", "wednesday", "friday"]
  recurrenceWeekdaysOnly: boolean("recurrence_weekdays_only").default(false), // for daily recurrence, true = weekdays only
  recurrenceCreationStrategy: recurrenceCreationEnum("recurrence_creation_strategy").default("all_at_once"), // how to create recurring todos
  parentTodoId: varchar("parent_todo_id"), // links recurring instances to their parent
  isRecurringInstance: boolean("is_recurring_instance").default(false), // true if this is a generated instance
  recurrenceStartDate: timestamp("recurrence_start_date"), // original start date for the recurrence
  nextRecurrenceDate: timestamp("next_recurrence_date"), // for spawn_at_due_date strategy
  generatedImageUrl: text("generated_image_url"), // Nano Banana AI-generated image URL
  generatedImagePrompt: text("generated_image_prompt"), // Prompt used to generate the image
  bulkBatchId: varchar("bulk_batch_id"), // Links todos created in bulk to the same batch
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  teamCreatedAtIdx: index("todos_team_created_at_idx").on(
    table.teamId,
    table.createdAt.desc(),
  ),
  createdAtIdx: index("todos_created_at_idx").on(table.createdAt.desc()),
}));

// Issues table
export const issues = pgTable("issues", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  priority: priorityEnum("priority"),
  status: issueStatusEnum("status").default("open"),
  archived: boolean("archived").default(false),
  dueDate: timestamp("due_date"),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  assigneeId: varchar("assignee_id").references(() => users.id),
  reporterId: varchar("reporter_id").references(() => users.id),
  createdByVisitorId: varchar("created_by_visitor_id").references(() => goalPublicVisitors.id, { onDelete: "set null" }), // For visitor-created issues
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "set null" }),
  issueType: issueTypeEnum("issue_type").default("short_term"),
  idsStage: idsStageEnum("ids_stage").default("identify"),
  initialSymptom: text("initial_symptom"),
  whyAnswers: json("why_answers"),
  coreIssue: text("core_issue"),
  coreIssueConfirmed: boolean("core_issue_confirmed").default(false),
  proposedSolutions: json("proposed_solutions"),
  selectedSolutionIds: text("selected_solution_ids").array(),
  recommendedSolutionId: text("recommended_solution_id"),
  // Delegation fields
  delegatedToTeamId: varchar("delegated_to_team_id").references(() => teams.id),
  delegatedFromTeamId: varchar("delegated_from_team_id").references(() => teams.id),
  delegatedAt: timestamp("delegated_at"),
  isDelegated: boolean("is_delegated").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  resolvedAt: timestamp("resolved_at"),
}, (table) => ({
  teamCreatedAtIdx: index("issues_team_created_at_idx").on(
    table.teamId,
    table.createdAt.desc(),
  ),
  createdAtIdx: index("issues_created_at_idx").on(table.createdAt.desc()),
}));

// Daily Pulse Reports table
export const dailyPulseReports = pgTable("daily_pulse_reports", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  reportDate: timestamp("report_date").notNull(), // Date this report is for
  accomplishmentsYesterday: text("accomplishments_yesterday"),
  accomplishmentGoalIds: text("accomplishment_goal_ids").array().default([]), // Array of goal IDs
  completedTodoIds: text("completed_todo_ids").array().default([]), // Array of todo IDs completed yesterday
  timeLoggedYesterday: integer("time_logged_yesterday").default(0), // Time in seconds
  goalsToday: text("goals_today"),
  goalsTodayGoalIds: text("goals_today_goal_ids").array().default([]), // Array of goal IDs
  isBlocked: boolean("is_blocked").default(false),
  blockingDescription: text("blocking_description"), // Text description of what's blocking
  blockingIssueId: varchar("blocking_issue_id").references(() => issues.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Dashboard preferences table  
export const dashboardPreferences = pgTable("dashboard_preferences", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  selectedTeamMemberIds: text("selected_team_member_ids").array().default([]),
  scorecardOrder: text("scorecard_order").array().default(sql`ARRAY['daily', 'weekly', 'monthly', 'quarterly', 'annual']::text[]`),
  widgetLayout: text("widget_layout"), // JSON string storing desktop widget positions, visibility, and sizes
  mobileWidgetLayout: text("mobile_widget_layout"), // JSON string storing mobile widget order and visibility
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Scratch pad for quick notes
export const scratchPad = pgTable("scratch_pad", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull().unique(),
  content: text("content").default(""),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Todo Activities table for tracking changes
export const todoActivities = pgTable("todo_activities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  todoId: varchar("todo_id").references(() => todos.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  action: text("action").notNull(), // 'created', 'updated', 'completed', 'reopened', 'assigned', 'priority_changed', etc.
  changes: text("changes"), // JSON string of what changed (e.g., {"assignee": {"from": "user1", "to": "user2"}})
  createdAt: timestamp("created_at").defaultNow(),
});

// Todo Comments table
export const todoComments = pgTable("todo_comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  todoId: varchar("todo_id").references(() => todos.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  content: text("content").notNull(),
  mentionedUserIds: text("mentioned_user_ids").array().default([]), // Array of user IDs mentioned in the comment
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Issue Activities table for tracking changes
export const issueActivities = pgTable("issue_activities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  issueId: varchar("issue_id").references(() => issues.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  action: text("action").notNull(), // 'created', 'updated', 'assigned', 'priority_changed', 'status_changed', 'description_updated', etc.
  changes: text("changes"), // JSON string of what changed (e.g., {"assignee": {"from": "user1", "to": "user2"}})
  createdAt: timestamp("created_at").defaultNow(),
});

// Goal Activities table for tracking goal changes
export const goalActivities = pgTable("goal_activities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  action: text("action").notNull(), // 'goal_created', 'title_changed', 'description_changed', 'status_changed', 'milestone_added', 'milestone_completed', 'milestone_removed', 'milestone_updated', 'todo_linked', 'todo_unlinked', 'issue_linked', 'issue_unlinked'
  changes: text("changes"), // JSON string of what changed (e.g., {"title": {"from": "Old Title", "to": "New Title"}})
  createdAt: timestamp("created_at").defaultNow(),
});

// Issue Comments table
export const issueComments = pgTable("issue_comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  issueId: varchar("issue_id").references(() => issues.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  content: text("content").notNull(),
  mentionedUserIds: text("mentioned_user_ids").array().default([]), // Array of user IDs mentioned in the comment
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// User World Clocks table
export const userWorldClocks = pgTable("user_world_clocks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  city: text("city").notNull(),
  timezone: text("timezone").notNull(),
  latitude: text("latitude").notNull(), // Store as text to preserve precision
  longitude: text("longitude").notNull(), // Store as text to preserve precision
  sortOrder: integer("sort_order").default(0), // For user-defined ordering
  createdAt: timestamp("created_at").defaultNow(),
});

// Notifications table
export const notifications = pgTable("notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  type: text("type").notNull(), // 'todo_assigned', 'todo_completed', 'todo_overdue', etc.
  title: text("title").notNull(),
  message: text("message").notNull(),
  read: boolean("read").default(false),
  archived: boolean("archived").default(false),
  relatedEntityId: varchar("related_entity_id"), // ID of the todo, issue, etc.
  relatedEntityType: text("related_entity_type"), // 'todo', 'issue', 'goal', etc.
  // NOTE: org context is resolved on read via `resolveEntityCompany` (see
  // GET /api/notifications) rather than persisted on this row. A previous
  // `company_id` column was declared here but never migrated into the DB,
  // which made `db.select().from(notifications)` fail with
  // `column "company_id" does not exist` and broke the bell popover.
  createdAt: timestamp("created_at").defaultNow(),
});

// Followers table - tracks users following todos, issues, goals, and metrics
export const followers = pgTable("followers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  entityType: text("entity_type").notNull(), // 'todo', 'issue', 'goal', 'metric'
  entityId: varchar("entity_id").notNull(), // ID of the followed entity
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueFollower: sql`UNIQUE(user_id, entity_type, entity_id)`,
}));

// Goal Comments table
export const goalComments = pgTable("goal_comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id).notNull(),
  userId: varchar("user_id").references(() => users.id), // Nullable for visitor comments
  createdByVisitorId: varchar("created_by_visitor_id").references(() => goalPublicVisitors.id, { onDelete: "set null" }), // For visitor-created comments
  content: text("content").notNull(),
  mentionedUserIds: text("mentioned_user_ids").array().default([]), // Array of user IDs mentioned in comment
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Goal-Todo relationships (many-to-many)
export const goalTodos = pgTable("goal_todos", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id).notNull(),
  todoId: varchar("todo_id").references(() => todos.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Goal-Issue relationships (many-to-many)
export const goalIssues = pgTable("goal_issues", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id).notNull(),
  issueId: varchar("issue_id").references(() => issues.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Goal Milestones table
export const goalMilestones = pgTable("goal_milestones", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  completed: boolean("completed").default(false),
  dueDate: timestamp("due_date"),
  assigneeId: varchar("assignee_id").references(() => users.id),
  reminderTodoId: varchar("reminder_todo_id").references(() => todos.id), // Links to the auto-created reminder todo
  linkedTodoId: varchar("linked_todo_id").references(() => todos.id), // Links to the synced todo (created when assignee is set)
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  goalIdIdx: sql`CREATE INDEX IF NOT EXISTS "goal_milestones_goal_id_idx" ON "goal_milestones" ("goal_id")`,
}));

// Goal Strategies — completable strategy items (Card-based redesign)
export const goalStrategies = pgTable("goal_strategies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "cascade" }).notNull(),
  text: text("text").notNull(),
  completed: boolean("completed").default(false).notNull(),
  position: integer("position").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  goalIdIdx: sql`CREATE INDEX IF NOT EXISTS "goal_strategies_goal_id_idx" ON "goal_strategies" ("goal_id")`,
}));

// Goal RACI assignments — Responsible/Accountable/Consulted/Informed (Card-based redesign)
export const goalRaciAssignments = pgTable("goal_raci_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  role: goalRaciRoleEnum("role").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  goalIdIdx: sql`CREATE INDEX IF NOT EXISTS "goal_raci_goal_id_idx" ON "goal_raci_assignments" ("goal_id")`,
  uniqueAssignment: sql`CREATE UNIQUE INDEX IF NOT EXISTS "goal_raci_unique_idx" ON "goal_raci_assignments" ("goal_id", "user_id", "role")`,
}));

// Goal Files table for file attachments
export const goalFiles = pgTable("goal_files", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id).notNull(),
  fileName: text("file_name").notNull(),
  originalFileName: text("original_file_name").notNull(),
  fileSize: integer("file_size").notNull(), // Size in bytes
  mimeType: text("mime_type").notNull(),
  objectPath: text("object_path").notNull(), // Path in object storage (e.g., "/objects/uploads/uuid")
  uploadedBy: varchar("uploaded_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Issue Files table for file attachments
export const issueFiles = pgTable("issue_files", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  issueId: varchar("issue_id").references(() => issues.id).notNull(),
  fileName: text("file_name").notNull(),
  originalFileName: text("original_file_name").notNull(),
  fileSize: integer("file_size").notNull(), // Size in bytes
  mimeType: text("mime_type").notNull(),
  objectPath: text("object_path").notNull(), // Path in object storage (e.g., "/objects/uploads/uuid")
  uploadedBy: varchar("uploaded_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Todo Files table for file attachments
export const todoFiles = pgTable("todo_files", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  todoId: varchar("todo_id").references(() => todos.id, { onDelete: "cascade" }).notNull(),
  fileName: text("file_name").notNull(),
  originalFileName: text("original_file_name").notNull(),
  fileSize: integer("file_size").notNull(), // Size in bytes
  mimeType: text("mime_type").notNull(),
  objectPath: text("object_path").notNull(), // Path in object storage (e.g., "/objects/uploads/uuid")
  uploadedBy: varchar("uploaded_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  // Composite index for efficient listing ordered by upload time
  todoIdCreatedAtIdx: sql`CREATE INDEX IF NOT EXISTS "todo_files_todo_id_created_at_idx" ON "todo_files" ("todo_id", "created_at" DESC)`,
}));

// Team Activities table
export const teamActivities = pgTable("team_activities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  action: text("action").notNull(), // 'created_todo', 'completed_todo', 'created_goal', 'completed_goal', 'created_issue', 'resolved_issue', 'joined_team', 'user_login'
  entityType: text("entity_type"), // 'todo', 'goal', 'issue', 'team', 'user'
  entityId: varchar("entity_id"), // ID of the related entity
  entityTitle: text("entity_title"), // Title/name of the entity for display
  details: text("details"), // Additional context or description
  createdAt: timestamp("created_at").defaultNow(),
});

// Activity Likes table (for My Day Zero feed social engagement)
export const activityLikes = pgTable("activity_likes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  activityId: varchar("activity_id").references(() => teamActivities.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  // Unique constraint to prevent duplicate likes
  uniqueActivityLike: unique().on(table.activityId, table.userId),
  // Index for efficient counting and querying
  activityIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_likes_activity_id_idx" ON "activity_likes" ("activity_id")`,
  userIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_likes_user_id_idx" ON "activity_likes" ("user_id")`,
}));

// Activity Comments table (for My Day Zero feed social engagement with nested replies)
export const activityComments = pgTable("activity_comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  activityId: varchar("activity_id").references(() => teamActivities.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  content: text("content").notNull(),
  parentCommentId: varchar("parent_comment_id"), // For nested replies - references another comment
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  // Index for efficient querying
  activityIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_comments_activity_id_idx" ON "activity_comments" ("activity_id")`,
  parentCommentIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_comments_parent_comment_id_idx" ON "activity_comments" ("parent_comment_id")`,
  userIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_comments_user_id_idx" ON "activity_comments" ("user_id")`,
}));

// Time Entries table
export const timeEntries = pgTable("time_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  todoId: varchar("todo_id").references(() => todos.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time"),
  duration: integer("duration"), // Duration in seconds
  description: text("description"),
  tags: text("tags").array().default([]),
  isRunning: boolean("is_running").default(false), // For active timers
  isPaused: boolean("is_paused").default(false), // For paused timers
  pausedAt: timestamp("paused_at"), // When the timer was paused
  pausedDuration: integer("paused_duration").default(0), // Total time paused in seconds
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Scorecard Line Items table (user-owned templates)
export const scorecardLineItems = pgTable("scorecard_line_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  teamId: varchar("team_id").references(() => teams.id),
  ownerId: varchar("owner_id").references(() => users.id).notNull(),
  periodInterval: scorecardPeriodEnum("period_interval").notNull(),
  unitType: unitTypeEnum("unit_type").default("number"),
  orientationRule: orientationRuleEnum("orientation_rule").default("greater_than_or_equal"),
  goalValue: text("goal_value"), // Target value as text to support various formats
  source: text("source"), // Where the metric data comes from (e.g., CRM, spreadsheet, manual entry)
  calculationMethodology: text("calculation_methodology"), // How the metric is calculated
  showTotal: boolean("show_total").default(true),
  showAverage: boolean("show_average").default(true),
  showGoal: boolean("show_goal").default(true),
  isActive: boolean("is_active").default(true),
  pulseGroupId: varchar("pulse_group_id"), // Links related pulse metrics (daily, weekly, monthly, quarterly, annual)
  isPulse: boolean("is_pulse").default(false), // Identifies if this is part of a pulse metric group
  isEditable: boolean("is_editable").default(true), // Only daily pulse metrics are editable; others auto-calculate
  sortOrder: integer("sort_order").default(0), // User's personal sort order for My Day Zero dashboard
  privateToTeam: boolean("private_to_team").default(false), // DEPRECATED: use visibility instead
  visibility: metricVisibilityEnum("visibility").default("company"), // 'company' = visible to all, 'confidential' = team members only
  isFormula: boolean("is_formula").default(false), // If true, this metric is calculated from a formula
  formula: jsonb("formula"), // Formula definition: array of tokens like [{type: 'metric', id: 'xxx'}, {type: 'operator', value: '+'}, {type: 'number', value: 10}]
  allowManualOverride: boolean("allow_manual_override").default(false), // If true, manually entered scores can override calculated scores
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Scorecards table
export const scorecards = pgTable("scorecards", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  period: scorecardPeriodEnum("period").notNull(),
  teamId: varchar("team_id").references(() => teams.id),
  ownerId: varchar("owner_id").references(() => users.id).notNull(),
  goalId: varchar("goal_id").references(() => goals.id),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Scorecard Line Item Assignments (linking scorecards to line items)
export const scorecardLineItemAssignments = pgTable("scorecard_line_item_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  scorecardId: varchar("scorecard_id").references(() => scorecards.id).notNull(),
  lineItemId: varchar("line_item_id").references(() => scorecardLineItems.id).notNull(),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

// Scorecard Entries table (actual data for time periods)
export const scorecardEntries = pgTable("scorecard_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  scorecardId: varchar("scorecard_id").references(() => scorecards.id, { onDelete: "set null" }),
  lineItemId: varchar("line_item_id").references(() => scorecardLineItems.id).notNull(),
  periodStart: timestamp("period_start").notNull(), // Start of the period (week, month, quarter, etc.)
  periodEnd: timestamp("period_end").notNull(), // End of the period
  value: text("value"), // Actual value as text to support various formats
  notes: text("notes"),
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Headlines table
export const headlines = pgTable("headlines", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  teamIds: text("team_ids").array().notNull(), // Array of team IDs that can see this headline
  status: text("status").notNull().default("active"), // legacy: 'active', 'done', 'archived' — kept for backward compat; per-team status is now in headline_team_status
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Per-team headline status: each (headline, team) pair has its own status so
// one team archiving a cross-posted headline doesn't hide it for the others.
export const headlineTeamStatus = pgTable("headline_team_status", {
  headlineId: varchar("headline_id")
    .references(() => headlines.id, { onDelete: "cascade" })
    .notNull(),
  teamId: varchar("team_id")
    .references(() => teams.id, { onDelete: "cascade" })
    .notNull(),
  status: text("status").notNull().default("active"), // 'active' | 'done' | 'archived'
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  pk: primaryKey({ columns: [table.headlineId, table.teamId] }),
}));

// Organizational Chart Seats table
export const orgChartSeats = pgTable("org_chart_seats", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  assignedUserId: varchar("assigned_user_id").references(() => users.id),
  parentSeatId: varchar("parent_seat_id"), // Self-reference handled in relations
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  sortOrder: integer("sort_order").default(0), // For ordering child seats
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Organizational Chart Roles and Responsibilities table
export const orgChartRoles = pgTable("org_chart_roles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seatId: varchar("seat_id").references(() => orgChartSeats.id).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  sortOrder: integer("sort_order").default(0), // For ordering roles within a seat
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Organizational Chart Seat Assignments - junction table for multiple users per seat
export const orgChartSeatAssignments = pgTable("org_chart_seat_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seatId: varchar("seat_id").references(() => orgChartSeats.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  isPrimary: boolean("is_primary").default(false), // Primary seat holder
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueSeatUser: unique().on(table.seatId, table.userId),
}));

// Meeting system tables

// Meeting Types table - defines meeting templates and configurations
export const meetingTypes = pgTable("meeting_types", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  defaultDuration: integer("default_duration"), // in minutes
  agendaTemplate: json("agenda_template"), // structured agenda sections
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueCompanyName: unique().on(table.companyId, table.name),
}));

// Meetings table - main meeting records
export const meetings = pgTable("meetings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  meetingTypeId: varchar("meeting_type_id").references(() => meetingTypes.id).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  status: meetingStatusEnum("status").default("scheduled"),
  startedAt: timestamp("started_at"),
  endedAt: timestamp("ended_at"),
  pausedAt: timestamp("paused_at"), // when meeting was last paused
  totalPausedMs: integer("total_paused_ms").default(0), // accumulated paused time in milliseconds
  plannedDuration: integer("planned_duration"), // in minutes
  actualDuration: integer("actual_duration"), // in minutes
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Meeting Sessions table - tracks agenda sections within meetings
export const meetingSessions = pgTable("meeting_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  meetingId: varchar("meeting_id").references(() => meetings.id).notNull(),
  sectionName: text("section_name").notNull(),
  sectionOrder: integer("section_order").notNull(),
  plannedDuration: integer("planned_duration"), // in minutes
  actualDuration: integer("actual_duration"), // in minutes
  startedAt: timestamp("started_at"), // first time section was started
  endedAt: timestamp("ended_at"),
  pausedAt: timestamp("paused_at"), // when section was last paused
  totalPausedMs: integer("total_paused_ms").default(0), // accumulated paused time for this section in milliseconds
  // New fields for automatic section timing
  totalMs: integer("total_ms").default(0), // accumulated time for this section in milliseconds
  lastStartedAt: timestamp("last_started_at"), // when current timing session started
  notes: text("notes"),
  status: meetingSessionStatusEnum("status").default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Meeting Attendees table - tracks who attends meetings
export const meetingAttendees = pgTable("meeting_attendees", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  meetingId: varchar("meeting_id").references(() => meetings.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  status: meetingAttendeeStatusEnum("status").default("invited"),
  joinedAt: timestamp("joined_at"),
  leftAt: timestamp("left_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Meeting Agendas table - reusable agenda templates per team
export const meetingAgendas = pgTable("meeting_agendas", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  isDefault: boolean("is_default").default(false), // Default agenda for the team
  createdBy: varchar("created_by").references(() => users.id), // Optional - null for system-seeded agendas
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Meeting Agenda Sections table - sections within an agenda template
export const meetingAgendaSections = pgTable("meeting_agenda_sections", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  agendaId: varchar("agenda_id").references(() => meetingAgendas.id, { onDelete: 'cascade' }).notNull(),
  blockType: meetingBlockTypeEnum("block_type").default("custom"), // Type of block (standard or custom)
  sectionKey: varchar("section_key"), // Machine-readable key (e.g., 'scorecard', 'goals', 'ids')
  label: text("label"), // Display label for the section
  title: text("title").notNull(), // Keep for backwards compatibility - also used as custom block name
  description: text("description"),
  durationMinutes: integer("duration_minutes").notNull(),
  sortOrder: integer("sort_order").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Meeting Attendee Feedback table - ratings submitted at end of meeting
export const meetingAttendeeFeedback = pgTable("meeting_attendee_feedback", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  meetingId: varchar("meeting_id").references(() => meetings.id, { onDelete: 'cascade' }).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  rating: integer("rating"), // 1-10 score
  isAbsent: boolean("is_absent").default(false),
  notes: text("notes"),
  submittedAt: timestamp("submitted_at").defaultNow(),
}, (table) => ({
  // Each user can only submit one rating per meeting
  uniqueUserMeetingRating: unique().on(table.meetingId, table.userId),
}));

// Recording status enum
export const recordingStatusEnum = pgEnum("recording_status", ["in_progress", "processing", "ready", "failed"]);

// Rooms table - Daily.co video conference rooms
export const rooms = pgTable("rooms", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  dailyRoomName: text("daily_room_name").notNull().unique(), // Daily.co room name
  dailyRoomUrl: text("daily_room_url").notNull(), // Full Daily.co room URL
  teamId: varchar("team_id").references(() => teams.id), // Nullable for personal rooms
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  isPersonal: boolean("is_personal").default(false), // Personal rooms are publicly accessible
  isActive: boolean("is_active").default(true), // Whether room is currently active
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  // Ensure each user can only have one active personal room
  uniquePersonalRoomPerUser: sql`CREATE UNIQUE INDEX IF NOT EXISTS "unique_personal_room_per_user" ON "rooms" ("created_by") WHERE "is_personal" = true AND "is_active" = true`,
}));

// Recordings table - stores Daily.co video recordings with transcripts
export const recordings = pgTable("recordings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  roomId: varchar("room_id").references(() => rooms.id).notNull(),
  ownerId: varchar("owner_id").references(() => users.id).notNull(), // User who started the recording
  dailyRecordingId: text("daily_recording_id"), // Daily.co recording ID
  dailyTranscriptId: text("daily_transcript_id"), // Daily.co transcript ID
  status: recordingStatusEnum("status").default("in_progress"),
  startedAt: timestamp("started_at").defaultNow(),
  endedAt: timestamp("ended_at"),
  durationSeconds: integer("duration_seconds"),
  videoUrl: text("video_url"), // URL to download/stream the recording
  transcriptUrl: text("transcript_url"), // URL to download the transcript (WebVTT format)
  thumbnailUrl: text("thumbnail_url"), // Thumbnail/preview image
  transcriptContent: text("transcript_content"), // Raw transcript content stored locally (VTT or JSON format)
  transcriptStatus: text("transcript_status"), // Status: pending, ready, no_audio, failed
  transcriptError: text("transcript_error"), // Error details if transcript failed
  createdAt: timestamp("created_at").defaultNow(),
  batchTranscriptJobId: text("batch_transcript_job_id"), // Daily.co batch processor job ID for transcription
});

// Live Meeting Sessions - Tracks active meetings for real-time AI assistance
export const liveMeetingSessions = pgTable("live_meeting_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  roomId: varchar("room_id").references(() => rooms.id).notNull(),
  dailyRoomName: text("daily_room_name").notNull(),
  startedAt: timestamp("started_at").defaultNow(),
  endedAt: timestamp("ended_at"),
  isActive: boolean("is_active").default(true),
  aiAssistantEnabled: boolean("ai_assistant_enabled").default(false),
  participantIds: text("participant_ids").array(), // Array of DayZero user IDs in the meeting
  recordingId: varchar("recording_id").references(() => recordings.id), // Link to recording if captured
  summary: text("summary"), // AI-generated meeting summary
  summaryGeneratedAt: timestamp("summary_generated_at"),
  totalTranscriptSegments: integer("total_transcript_segments"), // Stats
  totalSuggestions: integer("total_suggestions"),
  acceptedSuggestions: integer("accepted_suggestions"),
});

// Live Transcription Segments - Individual transcript chunks for real-time processing
export const liveTranscriptSegments = pgTable("live_transcript_segments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").references(() => liveMeetingSessions.id).notNull(),
  speakerId: varchar("speaker_id"), // DayZero user ID if identified
  speakerName: text("speaker_name"), // Display name from Daily.co
  text: text("text").notNull(),
  startTime: real("start_time"), // Timestamp in seconds from meeting start
  endTime: real("end_time"),
  confidence: real("confidence"), // Transcription confidence score
  createdAt: timestamp("created_at").defaultNow(),
  processedByAi: boolean("processed_by_ai").default(false),
});

// AI Meeting Suggestions - Real-time suggestions from the AI assistant
export const aiMeetingSuggestionStatusEnum = pgEnum("ai_meeting_suggestion_status", ["pending", "accepted", "rejected", "modified"]);
export const aiMeetingSuggestionTypeEnum = pgEnum("ai_meeting_suggestion_type", ["todo", "issue", "insight", "follow_up", "decision"]);

export const aiMeetingSuggestions = pgTable("ai_meeting_suggestions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").references(() => liveMeetingSessions.id).notNull(),
  type: aiMeetingSuggestionTypeEnum("type").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  suggestedAssigneeId: varchar("suggested_assignee_id").references(() => users.id),
  suggestedAssigneeName: text("suggested_assignee_name"),
  status: aiMeetingSuggestionStatusEnum("status").default("pending"),
  sourceSegmentIds: text("source_segment_ids").array(), // Transcript segments that triggered this suggestion
  createdTodoId: varchar("created_todo_id").references(() => todos.id),
  createdIssueId: varchar("created_issue_id").references(() => issues.id),
  priority: text("priority"),
  dueDate: timestamp("due_date"),
  confidence: real("confidence"), // AI confidence in the suggestion
  createdAt: timestamp("created_at").defaultNow(),
  respondedAt: timestamp("responded_at"),
  respondedByUserId: varchar("responded_by_user_id").references(() => users.id),
});

// Relations
export const companiesRelations = relations(companies, ({ many }) => ({
  users: many(users),
  teams: many(teams),
  orgChartSeats: many(orgChartSeats),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  company: one(companies, {
    fields: [users.companyId],
    references: [companies.id],
  }),
  teamMemberships: many(teamMembers),
  ledTeams: many(teams),
  assignedGoals: many(goals),
  assignedTodos: many(todos),
  createdTodos: many(todos, { relationName: "creator" }),
  assignedIssues: many(issues),
  reportedIssues: many(issues, { relationName: "reporter" }),
  dashboardPreferences: many(dashboardPreferences),
  notifications: many(notifications),
  goalComments: many(goalComments),
  activities: many(teamActivities),
  worldClocks: many(userWorldClocks),
  ownedScorecardLineItems: many(scorecardLineItems),
  ownedScorecards: many(scorecards),
  scorecardEntries: many(scorecardEntries),
  createdHeadlines: many(headlines),
  assignedSeats: many(orgChartSeats),
  inboundEmailEvents: many(inboundEmailEvents),
  createdMeetings: many(meetings, { relationName: "creator" }),
  meetingAttendances: many(meetingAttendees),
  walletPassRegistrations: many(walletPassRegistrations),
}));

export const teamsRelations = relations(teams, ({ one, many }) => ({
  company: one(companies, {
    fields: [teams.companyId],
    references: [companies.id],
  }),
  leader: one(users, {
    fields: [teams.leaderId],
    references: [users.id],
  }),
  members: many(teamMembers),
  goals: many(goals),
  todos: many(todos),
  issues: many(issues),
  activities: many(teamActivities),
  scorecards: many(scorecards),
  meetings: many(meetings),
}));

export const teamMembersRelations = relations(teamMembers, ({ one }) => ({
  team: one(teams, {
    fields: [teamMembers.teamId],
    references: [teams.id],
  }),
  user: one(users, {
    fields: [teamMembers.userId],
    references: [users.id],
  }),
}));

export const goalsRelations = relations(goals, ({ one, many }) => ({
  team: one(teams, {
    fields: [goals.teamId],
    references: [teams.id],
  }),
  assignee: one(users, {
    fields: [goals.assigneeId],
    references: [users.id],
  }),
  comments: many(goalComments),
  goalTodos: many(goalTodos),
  goalIssues: many(goalIssues),
  milestones: many(goalMilestones),
  files: many(goalFiles),
  updates: many(goalUpdates),
  activities: many(goalActivities),
}));

export const goalActivitiesRelations = relations(goalActivities, ({ one }) => ({
  goal: one(goals, {
    fields: [goalActivities.goalId],
    references: [goals.id],
  }),
  user: one(users, {
    fields: [goalActivities.userId],
    references: [users.id],
  }),
}));

export const goalUpdatesRelations = relations(goalUpdates, ({ one }) => ({
  goal: one(goals, {
    fields: [goalUpdates.goalId],
    references: [goals.id],
  }),
  createdBy: one(users, {
    fields: [goalUpdates.createdById],
    references: [users.id],
  }),
}));

export const goalMilestonesRelations = relations(goalMilestones, ({ one }) => ({
  goal: one(goals, {
    fields: [goalMilestones.goalId],
    references: [goals.id],
  }),
  assignee: one(users, {
    fields: [goalMilestones.assigneeId],
    references: [users.id],
  }),
  reminderTodo: one(todos, {
    fields: [goalMilestones.reminderTodoId],
    references: [todos.id],
  }),
  linkedTodo: one(todos, {
    fields: [goalMilestones.linkedTodoId],
    references: [todos.id],
  }),
}));

export const goalFilesRelations = relations(goalFiles, ({ one }) => ({
  goal: one(goals, {
    fields: [goalFiles.goalId],
    references: [goals.id],
  }),
  uploadedBy: one(users, {
    fields: [goalFiles.uploadedBy],
    references: [users.id],
  }),
}));

export const issueFilesRelations = relations(issueFiles, ({ one }) => ({
  issue: one(issues, {
    fields: [issueFiles.issueId],
    references: [issues.id],
  }),
  uploadedBy: one(users, {
    fields: [issueFiles.uploadedBy],
    references: [users.id],
  }),
}));

export const todoFilesRelations = relations(todoFiles, ({ one }) => ({
  todo: one(todos, {
    fields: [todoFiles.todoId],
    references: [todos.id],
  }),
  uploadedBy: one(users, {
    fields: [todoFiles.uploadedBy],
    references: [users.id],
  }),
}));

export const todosRelations = relations(todos, ({ one, many }) => ({
  team: one(teams, {
    fields: [todos.teamId],
    references: [teams.id],
  }),
  assignee: one(users, {
    fields: [todos.assigneeId],
    references: [users.id],
  }),
  createdBy: one(users, {
    fields: [todos.createdBy],
    references: [users.id],
    relationName: "creator",
  }),
  goal: one(goals, {
    fields: [todos.goalId],
    references: [goals.id],
  }),
  issue: one(issues, {
    fields: [todos.issueId],
    references: [issues.id],
  }),
  parentTodo: one(todos, {
    fields: [todos.parentTodoId],
    references: [todos.id],
    relationName: "recurringInstances",
  }),
  recurringInstances: many(todos, {
    relationName: "recurringInstances",
  }),
  timeEntries: many(timeEntries),
  files: many(todoFiles),
}));

export const issuesRelations = relations(issues, ({ one, many }) => ({
  team: one(teams, {
    fields: [issues.teamId],
    references: [teams.id],
  }),
  assignee: one(users, {
    fields: [issues.assigneeId],
    references: [users.id],
  }),
  reporter: one(users, {
    fields: [issues.reporterId],
    references: [users.id],
    relationName: "reporter",
  }),
  goal: one(goals, {
    fields: [issues.goalId],
    references: [goals.id],
  }),
  activities: many(issueActivities),
  comments: many(issueComments),
  files: many(issueFiles),
  relatedTodos: many(todos), // Todos created from this issue
  updates: many(issueUpdates),
}));

export const issueUpdatesRelations = relations(issueUpdates, ({ one }) => ({
  issue: one(issues, {
    fields: [issueUpdates.issueId],
    references: [issues.id],
  }),
  createdBy: one(users, {
    fields: [issueUpdates.createdById],
    references: [users.id],
  }),
}));

export const goalTodosRelations = relations(goalTodos, ({ one }) => ({
  goal: one(goals, {
    fields: [goalTodos.goalId],
    references: [goals.id],
  }),
  todo: one(todos, {
    fields: [goalTodos.todoId],
    references: [todos.id],
  }),
}));

export const goalIssuesRelations = relations(goalIssues, ({ one }) => ({
  goal: one(goals, {
    fields: [goalIssues.goalId],
    references: [goals.id],
  }),
  issue: one(issues, {
    fields: [goalIssues.issueId],
    references: [issues.id],
  }),
}));

export const dashboardPreferencesRelations = relations(dashboardPreferences, ({ one }) => ({
  user: one(users, {
    fields: [dashboardPreferences.userId],
    references: [users.id],
  }),
}));

export const userWorldClocksRelations = relations(userWorldClocks, ({ one }) => ({
  user: one(users, {
    fields: [userWorldClocks.userId],
    references: [users.id],
  }),
}));

export const timeEntriesRelations = relations(timeEntries, ({ one }) => ({
  todo: one(todos, {
    fields: [timeEntries.todoId],
    references: [todos.id],
  }),
  user: one(users, {
    fields: [timeEntries.userId],
    references: [users.id],
  }),
}));

// Scorecard relations
export const scorecardLineItemsRelations = relations(scorecardLineItems, ({ one, many }) => ({
  team: one(teams, {
    fields: [scorecardLineItems.teamId],
    references: [teams.id],
  }),
  owner: one(users, {
    fields: [scorecardLineItems.ownerId],
    references: [users.id],
  }),
  assignments: many(scorecardLineItemAssignments),
  entries: many(scorecardEntries),
}));

export const scorecardsRelations = relations(scorecards, ({ one, many }) => ({
  team: one(teams, {
    fields: [scorecards.teamId],
    references: [teams.id],
  }),
  owner: one(users, {
    fields: [scorecards.ownerId],
    references: [users.id],
  }),
  lineItemAssignments: many(scorecardLineItemAssignments),
  entries: many(scorecardEntries),
}));

export const scorecardLineItemAssignmentsRelations = relations(scorecardLineItemAssignments, ({ one }) => ({
  scorecard: one(scorecards, {
    fields: [scorecardLineItemAssignments.scorecardId],
    references: [scorecards.id],
  }),
  lineItem: one(scorecardLineItems, {
    fields: [scorecardLineItemAssignments.lineItemId],
    references: [scorecardLineItems.id],
  }),
}));

export const scorecardEntriesRelations = relations(scorecardEntries, ({ one }) => ({
  scorecard: one(scorecards, {
    fields: [scorecardEntries.scorecardId],
    references: [scorecards.id],
  }),
  lineItem: one(scorecardLineItems, {
    fields: [scorecardEntries.lineItemId],
    references: [scorecardLineItems.id],
  }),
  createdBy: one(users, {
    fields: [scorecardEntries.createdBy],
    references: [users.id],
  }),
}));

export const headlinesRelations = relations(headlines, ({ one }) => ({
  createdBy: one(users, {
    fields: [headlines.createdBy],
    references: [users.id],
  }),
}));

export const issueActivitiesRelations = relations(issueActivities, ({ one }) => ({
  issue: one(issues, {
    fields: [issueActivities.issueId],
    references: [issues.id],
  }),
  user: one(users, {
    fields: [issueActivities.userId],
    references: [users.id],
  }),
}));

export const issueCommentsRelations = relations(issueComments, ({ one }) => ({
  issue: one(issues, {
    fields: [issueComments.issueId],
    references: [issues.id],
  }),
  user: one(users, {
    fields: [issueComments.userId],
    references: [users.id],
  }),
}));

// Meeting system relations
export const meetingTypesRelations = relations(meetingTypes, ({ many }) => ({
  meetings: many(meetings),
}));

export const meetingsRelations = relations(meetings, ({ one, many }) => ({
  team: one(teams, {
    fields: [meetings.teamId],
    references: [teams.id],
  }),
  meetingType: one(meetingTypes, {
    fields: [meetings.meetingTypeId],
    references: [meetingTypes.id],
  }),
  createdBy: one(users, {
    fields: [meetings.createdBy],
    references: [users.id],
  }),
  sessions: many(meetingSessions),
  attendees: many(meetingAttendees),
  feedback: many(meetingAttendeeFeedback),
}));

export const meetingSessionsRelations = relations(meetingSessions, ({ one }) => ({
  meeting: one(meetings, {
    fields: [meetingSessions.meetingId],
    references: [meetings.id],
  }),
}));

export const meetingAttendeesRelations = relations(meetingAttendees, ({ one }) => ({
  meeting: one(meetings, {
    fields: [meetingAttendees.meetingId],
    references: [meetings.id],
  }),
  user: one(users, {
    fields: [meetingAttendees.userId],
    references: [users.id],
  }),
}));

export const meetingAgendasRelations = relations(meetingAgendas, ({ one, many }) => ({
  team: one(teams, {
    fields: [meetingAgendas.teamId],
    references: [teams.id],
  }),
  createdBy: one(users, {
    fields: [meetingAgendas.createdBy],
    references: [users.id],
  }),
  sections: many(meetingAgendaSections),
}));

export const meetingAgendaSectionsRelations = relations(meetingAgendaSections, ({ one }) => ({
  agenda: one(meetingAgendas, {
    fields: [meetingAgendaSections.agendaId],
    references: [meetingAgendas.id],
  }),
}));

export const meetingAttendeeFeedbackRelations = relations(meetingAttendeeFeedback, ({ one }) => ({
  meeting: one(meetings, {
    fields: [meetingAttendeeFeedback.meetingId],
    references: [meetings.id],
  }),
  user: one(users, {
    fields: [meetingAttendeeFeedback.userId],
    references: [users.id],
  }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
});

export const insertCompanySchema = createInsertSchema(companies).omit({
  id: true,
  createdAt: true,
});

export const insertTeamSchema = createInsertSchema(teams).omit({
  id: true,
  createdAt: true,
});

export const insertTeamMemberSchema = createInsertSchema(teamMembers).omit({
  id: true,
  joinedAt: true,
});

// User Companies schema and types
export const insertUserCompanySchema = createInsertSchema(userCompanies).omit({
  id: true,
  joinedAt: true,
});

// User Sessions schema and types
export const insertUserSessionSchema = createInsertSchema(userSessions).omit({
  id: true,
  sessionStartedAt: true,
  lastActivityAt: true,
});
export type InsertUserSession = z.infer<typeof insertUserSessionSchema>;
export type UserSession = typeof userSessions.$inferSelect;

// Goal Teams schema and types
export const insertGoalTeamSchema = createInsertSchema(goalTeams).omit({
  id: true,
  createdAt: true,
});

export const insertGoalSchema = createInsertSchema(goals).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  teamId: true, // Remove teamId since we now use goalTeams junction table
}).extend({
  dueDate: z.union([z.string(), z.date()]).optional().nullable().transform(val => {
    if (!val) return null;
    return typeof val === 'string' ? new Date(val) : val;
  }),
});

// Goal Strategies + RACI schemas/types (Card-based redesign)
export const insertGoalStrategySchema = createInsertSchema(goalStrategies).omit({
  id: true,
  createdAt: true,
});
export type InsertGoalStrategy = z.infer<typeof insertGoalStrategySchema>;
export type GoalStrategy = typeof goalStrategies.$inferSelect;

export const insertGoalRaciAssignmentSchema = createInsertSchema(goalRaciAssignments).omit({
  id: true,
  createdAt: true,
});
export type InsertGoalRaciAssignment = z.infer<typeof insertGoalRaciAssignmentSchema>;
export type GoalRaciAssignment = typeof goalRaciAssignments.$inferSelect;

// Issue RACI assignments — mirrors goalRaciAssignments for issues.
export const issueRaciAssignments = pgTable("issue_raci_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  issueId: varchar("issue_id").references(() => issues.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  role: issueRaciRoleEnum("role").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  issueIdIdx: sql`CREATE INDEX IF NOT EXISTS "issue_raci_issue_id_idx" ON "issue_raci_assignments" ("issue_id")`,
  uniqueAssignment: sql`CREATE UNIQUE INDEX IF NOT EXISTS "issue_raci_unique_idx" ON "issue_raci_assignments" ("issue_id", "user_id", "role")`,
}));

export const insertIssueRaciAssignmentSchema = createInsertSchema(issueRaciAssignments).omit({
  id: true,
  createdAt: true,
});
export type InsertIssueRaciAssignment = z.infer<typeof insertIssueRaciAssignmentSchema>;
export type IssueRaciAssignment = typeof issueRaciAssignments.$inferSelect;

// Goal Template schema and types
export const insertGoalTemplateSchema = createInsertSchema(goalTemplates).omit({
  id: true,
  createdAt: true,
  createdBy: true,
});

export type InsertGoalTemplate = z.infer<typeof insertGoalTemplateSchema>;
export type GoalTemplate = typeof goalTemplates.$inferSelect;

export const insertTodoSchema = createInsertSchema(todos).omit({
  id: true,
  createdAt: true,
});

export const insertIssueSchema = createInsertSchema(issues).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Issue delegation schemas
export const delegateIssueSchema = z.object({
  toTeamId: z.string().min(1, "Target team is required"),
});

export const sendBackIssueSchema = z.object({
  // No fields needed - the issue knows where to go back to
});

export const insertDailyPulseReportSchema = createInsertSchema(dailyPulseReports).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDashboardPreferencesSchema = createInsertSchema(dashboardPreferences).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  userId: true, // We'll set this server-side
});

export const insertUserWorldClockSchema = createInsertSchema(userWorldClocks).omit({
  id: true,
  createdAt: true,
  userId: true, // We'll set this server-side
});

export const insertHeadlineSchema = createInsertSchema(headlines).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true, // We'll set this server-side
});

export const insertHeadlineTeamStatusSchema = createInsertSchema(headlineTeamStatus).omit({
  updatedAt: true,
});

export const insertIssueActivitySchema = createInsertSchema(issueActivities).omit({
  id: true,
  createdAt: true,
});

export const insertIssueCommentSchema = createInsertSchema(issueComments).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertGoalPublicVisitorSchema = createInsertSchema(goalPublicVisitors).omit({
  id: true,
  createdAt: true,
  lastSeenAt: true,
});

export const insertGoalPublicVisitorEventSchema = createInsertSchema(goalPublicVisitorEvents).omit({
  id: true,
  createdAt: true,
});

// Types
export type Company = typeof companies.$inferSelect;
export type InsertCompany = z.infer<typeof insertCompanySchema>;
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Team = typeof teams.$inferSelect;
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type TeamMember = typeof teamMembers.$inferSelect;
export type InsertTeamMember = z.infer<typeof insertTeamMemberSchema>;
export type UserCompany = typeof userCompanies.$inferSelect;
export type InsertUserCompany = z.infer<typeof insertUserCompanySchema>;
export type Goal = typeof goals.$inferSelect;
export type InsertGoal = z.infer<typeof insertGoalSchema>;
export type GoalTeam = typeof goalTeams.$inferSelect;
export type InsertGoalTeam = z.infer<typeof insertGoalTeamSchema>;
export type GoalPublicVisitor = typeof goalPublicVisitors.$inferSelect;
export type InsertGoalPublicVisitor = z.infer<typeof insertGoalPublicVisitorSchema>;
export type GoalPublicVisitorEvent = typeof goalPublicVisitorEvents.$inferSelect;
export type InsertGoalPublicVisitorEvent = z.infer<typeof insertGoalPublicVisitorEventSchema>;
export type Todo = typeof todos.$inferSelect;
export type InsertTodo = z.infer<typeof insertTodoSchema>;
export type Issue = typeof issues.$inferSelect;
export type InsertIssue = z.infer<typeof insertIssueSchema>;
export type DailyPulseReport = typeof dailyPulseReports.$inferSelect;
export type InsertDailyPulseReport = z.infer<typeof insertDailyPulseReportSchema>;
export type DashboardPreferences = typeof dashboardPreferences.$inferSelect;
export type InsertDashboardPreferences = z.infer<typeof insertDashboardPreferencesSchema>;
export type UserWorldClock = typeof userWorldClocks.$inferSelect;
export type InsertUserWorldClock = z.infer<typeof insertUserWorldClockSchema>;
export type Headline = typeof headlines.$inferSelect;
export type InsertHeadline = z.infer<typeof insertHeadlineSchema>;
export type HeadlineTeamStatus = typeof headlineTeamStatus.$inferSelect;
export type InsertHeadlineTeamStatus = z.infer<typeof insertHeadlineTeamStatusSchema>;
export type HeadlineWithTeamStatuses = Headline & { teamStatuses: Record<string, 'active' | 'done' | 'archived'> };
export type IssueActivity = typeof issueActivities.$inferSelect;
export type InsertIssueActivity = z.infer<typeof insertIssueActivitySchema>;

export const insertGoalActivitySchema = createInsertSchema(goalActivities).omit({
  id: true,
  createdAt: true,
});
export type GoalActivity = typeof goalActivities.$inferSelect;
export type InsertGoalActivity = z.infer<typeof insertGoalActivitySchema>;

export type IssueComment = typeof issueComments.$inferSelect;
export type InsertIssueComment = z.infer<typeof insertIssueCommentSchema>;

// Notifications relations
export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

// Notifications schema
export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
});

// New table insert schemas
export const insertTodoActivitySchema = createInsertSchema(todoActivities).omit({ id: true, createdAt: true });
export const insertTodoCommentSchema = createInsertSchema(todoComments).omit({ id: true, createdAt: true, updatedAt: true });
export const insertGoalCommentSchema = createInsertSchema(goalComments).omit({ id: true, createdAt: true, updatedAt: true });
export const insertGoalTodoSchema = createInsertSchema(goalTodos).omit({ id: true, createdAt: true });
export const insertGoalIssueSchema = createInsertSchema(goalIssues).omit({ id: true, createdAt: true });
export const insertGoalMilestoneSchema = createInsertSchema(goalMilestones).omit({ id: true, createdAt: true, updatedAt: true });
export const insertGoalFileSchema = createInsertSchema(goalFiles).omit({ id: true, createdAt: true });
export const insertIssueFileSchema = createInsertSchema(issueFiles).omit({ id: true, createdAt: true });
export const insertTodoFileSchema = createInsertSchema(todoFiles).omit({ id: true, createdAt: true });

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;

// Followers relations
export const followersRelations = relations(followers, ({ one }) => ({
  user: one(users, {
    fields: [followers.userId],
    references: [users.id],
  }),
}));

// Followers schema
export const insertFollowerSchema = createInsertSchema(followers).omit({
  id: true,
  createdAt: true,
});

export type Follower = typeof followers.$inferSelect;
export type InsertFollower = z.infer<typeof insertFollowerSchema>;

// New table types
export type GoalComment = typeof goalComments.$inferSelect;
export type InsertGoalComment = z.infer<typeof insertGoalCommentSchema>;

export type GoalTodo = typeof goalTodos.$inferSelect;
export type InsertGoalTodo = z.infer<typeof insertGoalTodoSchema>;

export type GoalIssue = typeof goalIssues.$inferSelect;
export type InsertGoalIssue = z.infer<typeof insertGoalIssueSchema>;


export type GoalMilestone = typeof goalMilestones.$inferSelect;
export type InsertGoalMilestone = z.infer<typeof insertGoalMilestoneSchema>;

export type GoalFile = typeof goalFiles.$inferSelect;
export type InsertGoalFile = z.infer<typeof insertGoalFileSchema>;

export type IssueFile = typeof issueFiles.$inferSelect;
export type InsertIssueFile = z.infer<typeof insertIssueFileSchema>;

export type TodoFile = typeof todoFiles.$inferSelect;
export type InsertTodoFile = z.infer<typeof insertTodoFileSchema>;

// Team Activities relations
export const teamActivitiesRelations = relations(teamActivities, ({ one, many }) => ({
  team: one(teams, {
    fields: [teamActivities.teamId],
    references: [teams.id],
  }),
  user: one(users, {
    fields: [teamActivities.userId],
    references: [users.id],
  }),
  likes: many(activityLikes),
  comments: many(activityComments),
}));

// Activity Likes relations
export const activityLikesRelations = relations(activityLikes, ({ one }) => ({
  activity: one(teamActivities, {
    fields: [activityLikes.activityId],
    references: [teamActivities.id],
  }),
  user: one(users, {
    fields: [activityLikes.userId],
    references: [users.id],
  }),
}));

// Activity Comments relations
export const activityCommentsRelations = relations(activityComments, ({ one, many }) => ({
  activity: one(teamActivities, {
    fields: [activityComments.activityId],
    references: [teamActivities.id],
  }),
  user: one(users, {
    fields: [activityComments.userId],
    references: [users.id],
  }),
  parentComment: one(activityComments, {
    fields: [activityComments.parentCommentId],
    references: [activityComments.id],
    relationName: "parentReply",
  }),
  replies: many(activityComments, {
    relationName: "parentReply",
  }),
}));

// Organizational Chart Seats relations
export const orgChartSeatsRelations = relations(orgChartSeats, ({ one, many }) => ({
  company: one(companies, {
    fields: [orgChartSeats.companyId],
    references: [companies.id],
  }),
  assignedUser: one(users, {
    fields: [orgChartSeats.assignedUserId],
    references: [users.id],
  }),
  parentSeat: one(orgChartSeats, {
    fields: [orgChartSeats.parentSeatId],
    references: [orgChartSeats.id],
    relationName: "parentChild",
  }),
  childSeats: many(orgChartSeats, {
    relationName: "parentChild",
  }),
  roles: many(orgChartRoles),
  assignments: many(orgChartSeatAssignments),
}));

// Organizational Chart Roles relations
export const orgChartRolesRelations = relations(orgChartRoles, ({ one }) => ({
  seat: one(orgChartSeats, {
    fields: [orgChartRoles.seatId],
    references: [orgChartSeats.id],
  }),
}));

// Organizational Chart Seat Assignments relations
export const orgChartSeatAssignmentsRelations = relations(orgChartSeatAssignments, ({ one }) => ({
  seat: one(orgChartSeats, {
    fields: [orgChartSeatAssignments.seatId],
    references: [orgChartSeats.id],
  }),
  user: one(users, {
    fields: [orgChartSeatAssignments.userId],
    references: [users.id],
  }),
}));

// Team Activities schema and types
export const insertTeamActivitySchema = createInsertSchema(teamActivities).omit({ 
  id: true, 
  createdAt: true 
});

export type TeamActivity = typeof teamActivities.$inferSelect;
export type InsertTeamActivity = z.infer<typeof insertTeamActivitySchema>;

// Activity Likes schema and types
export const insertActivityLikeSchema = createInsertSchema(activityLikes).omit({ 
  id: true, 
  createdAt: true 
});

export type ActivityLike = typeof activityLikes.$inferSelect;
export type InsertActivityLike = z.infer<typeof insertActivityLikeSchema>;

// Activity Comments schema and types
export const insertActivityCommentSchema = createInsertSchema(activityComments).omit({ 
  id: true, 
  createdAt: true,
  updatedAt: true 
});

export type ActivityComment = typeof activityComments.$inferSelect;
export type InsertActivityComment = z.infer<typeof insertActivityCommentSchema>;

// Organizational Chart Seats schema and types
export const insertOrgChartSeatSchema = createInsertSchema(orgChartSeats).omit({ 
  id: true, 
  createdAt: true,
  updatedAt: true
});

export type OrgChartSeat = typeof orgChartSeats.$inferSelect;
export type InsertOrgChartSeat = z.infer<typeof insertOrgChartSeatSchema>;

// Organizational Chart Seats update schema (partial for PATCH operations)
export const updateOrgChartSeatSchema = insertOrgChartSeatSchema.partial().omit({ 
  companyId: true // Prevent updating companyId
});
export type UpdateOrgChartSeat = z.infer<typeof updateOrgChartSeatSchema>;

// Organizational Chart Seat Assignments schema and types
export const insertOrgChartSeatAssignmentSchema = createInsertSchema(orgChartSeatAssignments).omit({ 
  id: true, 
  createdAt: true 
});
export type OrgChartSeatAssignment = typeof orgChartSeatAssignments.$inferSelect;
export type InsertOrgChartSeatAssignment = z.infer<typeof insertOrgChartSeatAssignmentSchema>;

// Organizational Chart Roles schema and types
export const insertOrgChartRoleSchema = createInsertSchema(orgChartRoles).omit({ 
  id: true, 
  createdAt: true,
  updatedAt: true
});

export type OrgChartRole = typeof orgChartRoles.$inferSelect;
export type InsertOrgChartRole = z.infer<typeof insertOrgChartRoleSchema>;

// Organizational Chart Roles update schema (partial for PATCH operations)
export const updateOrgChartRoleSchema = insertOrgChartRoleSchema.partial().omit({ 
  seatId: true // Prevent updating seatId
});
export type UpdateOrgChartRole = z.infer<typeof updateOrgChartRoleSchema>;

export type TodoActivity = typeof todoActivities.$inferSelect;
export type InsertTodoActivity = z.infer<typeof insertTodoActivitySchema>;

export type TodoComment = typeof todoComments.$inferSelect;
export type InsertTodoComment = z.infer<typeof insertTodoCommentSchema>;

// Time Entry schema and types
export const insertTimeEntrySchema = createInsertSchema(timeEntries).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  startTime: z.union([z.string(), z.date()]).transform(val => {
    return typeof val === 'string' ? new Date(val) : val;
  }),
  endTime: z.union([z.string(), z.date()]).optional().nullable().transform(val => {
    if (!val) return null;
    return typeof val === 'string' ? new Date(val) : val;
  }),
});

export type TimeEntry = typeof timeEntries.$inferSelect;
export type InsertTimeEntry = z.infer<typeof insertTimeEntrySchema>;

// Scorecard schemas and types
export const insertScorecardLineItemSchema = createInsertSchema(scorecardLineItems).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertScorecardSchema = createInsertSchema(scorecards).omit({
  id: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true,
});

export const insertScorecardLineItemAssignmentSchema = createInsertSchema(scorecardLineItemAssignments).omit({
  id: true,
  createdAt: true,
});

export const insertScorecardEntrySchema = createInsertSchema(scorecardEntries).omit({
  id: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  periodStart: z.union([z.string(), z.date()]).transform(val => {
    return typeof val === 'string' ? new Date(val) : val;
  }),
  periodEnd: z.union([z.string(), z.date()]).transform(val => {
    return typeof val === 'string' ? new Date(val) : val;
  }),
});

export type ScorecardLineItem = typeof scorecardLineItems.$inferSelect;
export type InsertScorecardLineItem = z.infer<typeof insertScorecardLineItemSchema>;
export type Scorecard = typeof scorecards.$inferSelect;
export type InsertScorecard = z.infer<typeof insertScorecardSchema>;
export type ScorecardLineItemAssignment = typeof scorecardLineItemAssignments.$inferSelect;
export type InsertScorecardLineItemAssignment = z.infer<typeof insertScorecardLineItemAssignmentSchema>;
export type ScorecardEntry = typeof scorecardEntries.$inferSelect;
export type InsertScorecardEntry = z.infer<typeof insertScorecardEntrySchema>;

// Meeting system insert schemas
export const insertMeetingTypeSchema = createInsertSchema(meetingTypes).omit({
  id: true,
  createdAt: true,
});

export const insertMeetingSchema = createInsertSchema(meetings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true, // We'll set this server-side
});

export const insertMeetingSessionSchema = createInsertSchema(meetingSessions).omit({
  id: true,
  createdAt: true,
  totalMs: true, // Server-managed
  lastStartedAt: true, // Server-managed
});

export const insertMeetingAttendeeSchema = createInsertSchema(meetingAttendees).omit({
  id: true,
  createdAt: true,
});

export const insertMeetingAgendaSchema = createInsertSchema(meetingAgendas).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true, // Set server-side
});

export const insertMeetingAgendaSectionSchema = createInsertSchema(meetingAgendaSections).omit({
  id: true,
  createdAt: true,
});

export const insertMeetingAttendeeFeedbackSchema = createInsertSchema(meetingAttendeeFeedback).omit({
  id: true,
  submittedAt: true,
});

// Meeting system types
export type MeetingType = typeof meetingTypes.$inferSelect;
export type InsertMeetingType = z.infer<typeof insertMeetingTypeSchema>;
export type Meeting = typeof meetings.$inferSelect;
export type InsertMeeting = z.infer<typeof insertMeetingSchema>;
export type MeetingSession = typeof meetingSessions.$inferSelect;
export type InsertMeetingSession = z.infer<typeof insertMeetingSessionSchema>;
export type MeetingAttendee = typeof meetingAttendees.$inferSelect;
export type InsertMeetingAttendee = z.infer<typeof insertMeetingAttendeeSchema>;
export type MeetingAgenda = typeof meetingAgendas.$inferSelect;
export type InsertMeetingAgenda = z.infer<typeof insertMeetingAgendaSchema>;
export type MeetingAgendaSection = typeof meetingAgendaSections.$inferSelect;
export type InsertMeetingAgendaSection = z.infer<typeof insertMeetingAgendaSectionSchema>;
export type MeetingAttendeeFeedback = typeof meetingAttendeeFeedback.$inferSelect;
export type InsertMeetingAttendeeFeedback = z.infer<typeof insertMeetingAttendeeFeedbackSchema>;

// AI Assistant Enums
export const knowledgeScopeEnum = pgEnum("knowledge_scope", ["company", "team", "private"]);
export const knowledgeTypeEnum = pgEnum("knowledge_type", ["faq", "document", "training"]);

// Vision Map Enums
export const visionPeriodLabelEnum = pgEnum("vision_period_label", ["today", "y1", "y2", "y3"]);

// AI Knowledge Items table
export const aiKnowledgeItems = pgTable("ai_knowledge_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  content: text("content").notNull(), // FAQ text or extracted document text
  scope: knowledgeScopeEnum("scope").notNull(),
  type: knowledgeTypeEnum("type").notNull(),
  companyId: varchar("company_id").references(() => companies.id),
  teamId: varchar("team_id").references(() => teams.id), // nullable
  userId: varchar("user_id").references(() => users.id), // for private items
  ownerId: varchar("owner_id").references(() => users.id), // assigned owner of the item
  coverImagePath: text("cover_image_path"), // Object storage path for cover image
  embedding: text("embedding"), // for vector search later
  metadata: json("metadata"), // for additional data
  viewCount: integer("view_count").default(0).notNull(), // Analytics: how many times accessed
  updateCount: integer("update_count").default(0).notNull(), // Analytics: how many times edited
  lastViewedAt: timestamp("last_viewed_at"), // Analytics: last access time
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// AI Knowledge Item Teams junction table (many-to-many for team scope)
export const aiKnowledgeItemTeams = pgTable("ai_knowledge_item_teams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  knowledgeItemId: varchar("knowledge_item_id").references(() => aiKnowledgeItems.id, { onDelete: 'cascade' }).notNull(),
  teamId: varchar("team_id").references(() => teams.id, { onDelete: 'cascade' }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// AI Knowledge Item Versions table (for version history like Google Docs)
export const aiKnowledgeItemVersions = pgTable("ai_knowledge_item_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  knowledgeItemId: varchar("knowledge_item_id").references(() => aiKnowledgeItems.id, { onDelete: 'cascade' }).notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  scope: knowledgeScopeEnum("scope").notNull(),
  type: knowledgeTypeEnum("type").notNull(),
  teamIds: text("team_ids").array(), // Store team IDs at time of version
  versionNumber: integer("version_number").notNull(),
  createdById: varchar("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
});

// AI Knowledge Item Comments table (for discussions on knowledge items)
export const aiKnowledgeItemComments = pgTable("ai_knowledge_item_comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  knowledgeItemId: varchar("knowledge_item_id").references(() => aiKnowledgeItems.id, { onDelete: 'cascade' }).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  content: text("content").notNull(),
  mentionedUserIds: text("mentioned_user_ids").array().default([]),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// AI Knowledge Files table
export const aiKnowledgeFiles = pgTable("ai_knowledge_files", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  knowledgeItemId: varchar("knowledge_item_id").references(() => aiKnowledgeItems.id).notNull(),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  mimeType: text("mime_type"),
  fileSize: integer("file_size"),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
});

// AI Knowledge Item Views table (for tracking who viewed each item and when)
export const aiKnowledgeItemViews = pgTable("ai_knowledge_item_views", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  knowledgeItemId: varchar("knowledge_item_id").references(() => aiKnowledgeItems.id, { onDelete: 'cascade' }).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  viewedAt: timestamp("viewed_at").defaultNow().notNull(),
});

// AI voice enum for voice assistant
export const aiVoiceEnum = pgEnum("ai_voice", ["alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse", "marin", "cedar"]);

// AI Settings table
export const aiSettings = pgTable("ai_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).unique().notNull(),
  customName: text("custom_name").default("Zero"),
  systemPrompt: text("system_prompt"),
  customIntro: text("custom_intro"),
  greeting: text("greeting"), // Greeting text for voice AI to say when session starts
  personalityTraits: text("personality_traits"), // comma-separated keywords for AI personality
  allowZeroWrite: boolean("allow_zero_write").default(true),
  defaultTeamId: varchar("default_team_id").references(() => teams.id), // nullable
  voice: aiVoiceEnum("voice").default("alloy"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// AI Conversations table
export const aiConversations = pgTable("ai_conversations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  title: text("title"),
  messages: json("messages").default([]), // array of messages
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Vision Map tables
export const visionMaps = pgTable("vision_maps", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  teamId: varchar("team_id").references(() => teams.id), // nullable - can be company-wide or team-specific
  ownerId: varchar("owner_id").references(() => users.id).notNull(),
  name: text("name").notNull(),
  referenceDate: timestamp("reference_date").defaultNow(), // When the vision starts from
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const visionAnnuals = pgTable("vision_annuals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  visionMapId: varchar("vision_map_id").references(() => visionMaps.id).notNull(),
  label: visionPeriodLabelEnum("label").notNull(), // 'today', 'y1', 'y2', 'y3'
  year: integer("year"), // actual year number for y1, y2, y3 (null for 'today')
  mrrTarget: bigint("mrr_target", { mode: "number" }), // MRR target in cents
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  uniqueVisionMapLabel: unique().on(table.visionMapId, table.label),
}));

export const visionAnnualGoalSlots = pgTable("vision_annual_goal_slots", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  visionAnnualId: varchar("vision_annual_id").references(() => visionAnnuals.id).notNull(),
  position: integer("position").notNull(), // 1, 2, or 3
  goalId: varchar("goal_id").references(() => goals.id), // nullable - slot can be empty
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueAnnualPosition: unique().on(table.visionAnnualId, table.position),
}));

export const visionQuarterlies = pgTable("vision_quarterlies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  visionAnnualId: varchar("vision_annual_id").references(() => visionAnnuals.id).notNull(),
  quarter: integer("quarter").notNull(), // 1, 2, 3, or 4
  mrrTarget: bigint("mrr_target", { mode: "number" }), // MRR target in cents
  hiresTarget: integer("hires_target"),
  budgetTarget: bigint("budget_target", { mode: "number" }), // Budget in cents
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  uniqueAnnualQuarter: unique().on(table.visionAnnualId, table.quarter),
}));

export const visionQuarterlyGoalSlots = pgTable("vision_quarterly_goal_slots", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  visionQuarterlyId: varchar("vision_quarterly_id").references(() => visionQuarterlies.id).notNull(),
  position: integer("position").notNull(), // 1-5 for the 5 goal slots
  goalId: varchar("goal_id").references(() => goals.id), // nullable - slot can be empty
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueQuarterlyPosition: unique().on(table.visionQuarterlyId, table.position),
}));

// Google Calendar Connections table
export const googleCalendarConnections = pgTable("google_calendar_connections", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).unique().notNull(),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token").notNull(),
  tokenExpiresAt: timestamp("token_expires_at").notNull(),
  selectedCalendarId: text("selected_calendar_id"), // primary calendar ID to display
  selectedCalendarName: text("selected_calendar_name"), // display name for the calendar
  isConnected: boolean("is_connected").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Inbound Email Events table for logging and deduplication
export const inboundEmailEvents = pgTable("inbound_email_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  provider: text("provider").notNull(), // email provider name like "sendgrid"
  messageId: text("message_id").unique().notNull(), // for deduplication
  receivedAt: timestamp("received_at").notNull(),
  recipient: text("recipient").notNull(), // the email address that received the message
  fromEmail: text("from_email").notNull(), // sender's email
  subject: text("subject"), // email subject
  status: text("status").default("processed"), // processing status
  error: text("error"), // any error message if processing failed
  createdAt: timestamp("created_at").defaultNow(),
});

// Apple Wallet Pass Registrations table
export const walletPassRegistrations = pgTable("wallet_pass_registrations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  deviceLibraryIdentifier: text("device_library_identifier").notNull(),
  pushToken: text("push_token").notNull(),
  passTypeIdentifier: text("pass_type_identifier").notNull(),
  serialNumber: text("serial_number").notNull(),
  authenticationToken: text("authentication_token").notNull(),
  lastUpdatedTag: text("last_updated_tag"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  uniqueDevicePass: unique().on(table.deviceLibraryIdentifier, table.passTypeIdentifier, table.serialNumber),
}));

// AI Knowledge Items schema and types
export const insertAIKnowledgeItemSchema = createInsertSchema(aiKnowledgeItems).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type AIKnowledgeItem = typeof aiKnowledgeItems.$inferSelect;
export type InsertAIKnowledgeItem = z.infer<typeof insertAIKnowledgeItemSchema>;

// AI Knowledge Item Teams schema and types (junction table)
export const insertAIKnowledgeItemTeamSchema = createInsertSchema(aiKnowledgeItemTeams).omit({
  id: true,
  createdAt: true,
});
export type AIKnowledgeItemTeam = typeof aiKnowledgeItemTeams.$inferSelect;
export type InsertAIKnowledgeItemTeam = z.infer<typeof insertAIKnowledgeItemTeamSchema>;

// Extended type for knowledge items with their team associations
export type AIKnowledgeItemWithTeams = AIKnowledgeItem & {
  teamIds: string[];
};

// AI Knowledge Item Versions schema and types
export const insertAIKnowledgeItemVersionSchema = createInsertSchema(aiKnowledgeItemVersions).omit({
  id: true,
  createdAt: true,
});
export type AIKnowledgeItemVersion = typeof aiKnowledgeItemVersions.$inferSelect;
export type InsertAIKnowledgeItemVersion = z.infer<typeof insertAIKnowledgeItemVersionSchema>;

// AI Knowledge Item Comments schema and types
export const insertAIKnowledgeItemCommentSchema = createInsertSchema(aiKnowledgeItemComments).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type AIKnowledgeItemComment = typeof aiKnowledgeItemComments.$inferSelect;
export type InsertAIKnowledgeItemComment = z.infer<typeof insertAIKnowledgeItemCommentSchema>;

// AI Knowledge Files schema and types
export const insertAIKnowledgeFileSchema = createInsertSchema(aiKnowledgeFiles).omit({
  id: true,
  uploadedAt: true,
});

export type AIKnowledgeFile = typeof aiKnowledgeFiles.$inferSelect;
export type InsertAIKnowledgeFile = z.infer<typeof insertAIKnowledgeFileSchema>;

// AI Knowledge Item Views schema and types
export const insertAIKnowledgeItemViewSchema = createInsertSchema(aiKnowledgeItemViews).omit({
  id: true,
  viewedAt: true,
});
export type AIKnowledgeItemView = typeof aiKnowledgeItemViews.$inferSelect;
export type InsertAIKnowledgeItemView = z.infer<typeof insertAIKnowledgeItemViewSchema>;

// Extended type for view with user info
export type AIKnowledgeItemViewWithUser = AIKnowledgeItemView & {
  user: { id: string; name: string; email: string };
};

// AI Settings schema and types
export const insertAISettingsSchema = createInsertSchema(aiSettings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  personalityTraits: z.union([z.string(), z.array(z.string())])
    .optional()
    .transform((val) => {
      // Handle empty/null/undefined
      if (!val || val === '') return '';
      
      // Normalize to array
      const traits = Array.isArray(val) 
        ? val 
        : val.split(',').map(t => t.trim()).filter(t => t.length > 0);
      
      // If empty array, return empty string immediately
      if (traits.length === 0) return '';
      
      return traits;
    })
    .pipe(
      z.union([
        z.string().transform(s => s), // Pass empty string through
        z.array(z.string()).superRefine((traits, ctx) => {
          // Validate each trait
          const validTokens: string[] = [];
          const seen = new Set<string>();
          
          for (let i = 0; i < traits.length && validTokens.length < 10; i++) {
            const trait = traits[i].trim();
            
            // Skip empty
            if (!trait) continue;
            
            // Check length
            if (trait.length > 20) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: `Trait "${trait}" is too long (max 20 characters)`,
                path: [i],
              });
              continue;
            }
            
            // Check allowed characters
            if (!/^[a-z0-9\s-]+$/i.test(trait)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: `Trait "${trait}" contains invalid characters (only letters, numbers, spaces, and hyphens allowed)`,
                path: [i],
              });
              continue;
            }
            
            // Check for duplicates (case-insensitive)
            const lower = trait.toLowerCase();
            if (seen.has(lower)) {
              continue; // Skip duplicates silently
            }
            
            seen.add(lower);
            validTokens.push(trait);
          }
          
          return validTokens;
        })
        .transform((validTokens) => {
          // Store as comma-separated string in DB
          return validTokens.join(', ');
        })
      ])
    )
});

export type AISettings = typeof aiSettings.$inferSelect;
export type InsertAISettings = z.infer<typeof insertAISettingsSchema>;

// AI Conversations schema and types
export const insertAIConversationSchema = createInsertSchema(aiConversations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type AIConversation = typeof aiConversations.$inferSelect;
export type InsertAIConversation = z.infer<typeof insertAIConversationSchema>;

// Google Calendar Connections schema and types
export const insertGoogleCalendarConnectionSchema = createInsertSchema(googleCalendarConnections).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type GoogleCalendarConnection = typeof googleCalendarConnections.$inferSelect;
export type InsertGoogleCalendarConnection = z.infer<typeof insertGoogleCalendarConnectionSchema>;

// Inbound Email Events relations
export const inboundEmailEventsRelations = relations(inboundEmailEvents, ({ one }) => ({
  user: one(users, {
    fields: [inboundEmailEvents.userId],
    references: [users.id],
  }),
}));

// Inbound Email Events schema and types
export const insertInboundEmailEventSchema = createInsertSchema(inboundEmailEvents).omit({
  id: true,
  createdAt: true,
});

export type InboundEmailEvent = typeof inboundEmailEvents.$inferSelect;
export type InsertInboundEmailEvent = z.infer<typeof insertInboundEmailEventSchema>;

// Wallet Pass Registrations relations
export const walletPassRegistrationsRelations = relations(walletPassRegistrations, ({ one }) => ({
  user: one(users, {
    fields: [walletPassRegistrations.userId],
    references: [users.id],
  }),
}));

// Wallet Pass Registrations schema and types
export const insertWalletPassRegistrationSchema = createInsertSchema(walletPassRegistrations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type WalletPassRegistration = typeof walletPassRegistrations.$inferSelect;
export type InsertWalletPassRegistration = z.infer<typeof insertWalletPassRegistrationSchema>;

// Vision Map relations
export const visionMapsRelations = relations(visionMaps, ({ one, many }) => ({
  company: one(companies, {
    fields: [visionMaps.companyId],
    references: [companies.id],
  }),
  team: one(teams, {
    fields: [visionMaps.teamId],
    references: [teams.id],
  }),
  owner: one(users, {
    fields: [visionMaps.ownerId],
    references: [users.id],
  }),
  annuals: many(visionAnnuals),
}));

export const visionAnnualsRelations = relations(visionAnnuals, ({ one, many }) => ({
  visionMap: one(visionMaps, {
    fields: [visionAnnuals.visionMapId],
    references: [visionMaps.id],
  }),
  goalSlots: many(visionAnnualGoalSlots),
  quarterlies: many(visionQuarterlies),
}));

export const visionAnnualGoalSlotsRelations = relations(visionAnnualGoalSlots, ({ one }) => ({
  visionAnnual: one(visionAnnuals, {
    fields: [visionAnnualGoalSlots.visionAnnualId],
    references: [visionAnnuals.id],
  }),
  goal: one(goals, {
    fields: [visionAnnualGoalSlots.goalId],
    references: [goals.id],
  }),
}));

export const visionQuarterliesRelations = relations(visionQuarterlies, ({ one, many }) => ({
  visionAnnual: one(visionAnnuals, {
    fields: [visionQuarterlies.visionAnnualId],
    references: [visionAnnuals.id],
  }),
  goalSlots: many(visionQuarterlyGoalSlots),
}));

export const visionQuarterlyGoalSlotsRelations = relations(visionQuarterlyGoalSlots, ({ one }) => ({
  visionQuarterly: one(visionQuarterlies, {
    fields: [visionQuarterlyGoalSlots.visionQuarterlyId],
    references: [visionQuarterlies.id],
  }),
  goal: one(goals, {
    fields: [visionQuarterlyGoalSlots.goalId],
    references: [goals.id],
  }),
}));

// Process Mapper tables
export const processMaps = pgTable("process_maps", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  teamId: varchar("team_id").references(() => teams.id), // Deprecated - use process_map_teams junction table instead
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  owningSeatId: varchar("owning_seat_id").references(() => orgChartSeats.id), // Seat that owns the entire process
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Junction table for many-to-many relationship between process maps and teams
export const processMapTeams = pgTable("process_map_teams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  processMapId: varchar("process_map_id").references(() => processMaps.id, { onDelete: "cascade" }).notNull(),
  teamId: varchar("team_id").references(() => teams.id, { onDelete: "cascade" }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Track process map views
export const processMapViews = pgTable("process_map_views", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  processMapId: varchar("process_map_id").references(() => processMaps.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  viewedAt: timestamp("viewed_at").defaultNow().notNull(),
});

export const processStages = pgTable("process_stages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  processMapId: varchar("process_map_id").references(() => processMaps.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  seatId: varchar("seat_id").references(() => orgChartSeats.id), // Seat owner (nullable)
  slaValue: integer("sla_value"), // SLA numeric value
  slaUnit: slaUnitEnum("sla_unit"), // minutes, hours, days
  touchpoints: text("touchpoints").array(), // Array of touchpoint strings
  emotions: text("emotions").array(), // Array of emotion strings
  painPoints: text("pain_points").array(), // Array of pain point strings
  attachments: jsonb("attachments").default([]), // Array of {id, fileName, fileType, fileSize, storagePath, uploadedAt}
  stageOrder: integer("stage_order").notNull().default(0), // For ordering stages left-to-right
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Process Mapper relations
export const processMapsRelations = relations(processMaps, ({ one, many }) => ({
  team: one(teams, {
    fields: [processMaps.teamId],
    references: [teams.id],
  }),
  company: one(companies, {
    fields: [processMaps.companyId],
    references: [companies.id],
  }),
  owningSeat: one(orgChartSeats, {
    fields: [processMaps.owningSeatId],
    references: [orgChartSeats.id],
  }),
  stages: many(processStages),
  processMapTeams: many(processMapTeams),
  views: many(processMapViews),
}));

export const processMapViewsRelations = relations(processMapViews, ({ one }) => ({
  processMap: one(processMaps, {
    fields: [processMapViews.processMapId],
    references: [processMaps.id],
  }),
  user: one(users, {
    fields: [processMapViews.userId],
    references: [users.id],
  }),
}));

export const processMapTeamsRelations = relations(processMapTeams, ({ one }) => ({
  processMap: one(processMaps, {
    fields: [processMapTeams.processMapId],
    references: [processMaps.id],
  }),
  team: one(teams, {
    fields: [processMapTeams.teamId],
    references: [teams.id],
  }),
}));

export const processStagesRelations = relations(processStages, ({ one }) => ({
  processMap: one(processMaps, {
    fields: [processStages.processMapId],
    references: [processMaps.id],
  }),
  seat: one(orgChartSeats, {
    fields: [processStages.seatId],
    references: [orgChartSeats.id],
  }),
}));

// Vision Map schemas and types
export const insertVisionMapSchema = createInsertSchema(visionMaps).omit({
  id: true,
  companyId: true, // Set server-side
  ownerId: true, // Set server-side
  createdAt: true,
  updatedAt: true,
});

export const insertVisionAnnualSchema = createInsertSchema(visionAnnuals).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertVisionAnnualGoalSlotSchema = createInsertSchema(visionAnnualGoalSlots).omit({
  id: true,
  createdAt: true,
});

export const insertVisionQuarterlySchema = createInsertSchema(visionQuarterlies).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertVisionQuarterlyGoalSlotSchema = createInsertSchema(visionQuarterlyGoalSlots).omit({
  id: true,
  createdAt: true,
});

export type VisionMap = typeof visionMaps.$inferSelect;
export type InsertVisionMap = z.infer<typeof insertVisionMapSchema>;
export type VisionAnnual = typeof visionAnnuals.$inferSelect;
export type InsertVisionAnnual = z.infer<typeof insertVisionAnnualSchema>;
export type VisionAnnualGoalSlot = typeof visionAnnualGoalSlots.$inferSelect;
export type InsertVisionAnnualGoalSlot = z.infer<typeof insertVisionAnnualGoalSlotSchema>;
export type VisionQuarterly = typeof visionQuarterlies.$inferSelect;
export type InsertVisionQuarterly = z.infer<typeof insertVisionQuarterlySchema>;
export type VisionQuarterlyGoalSlot = typeof visionQuarterlyGoalSlots.$inferSelect;
export type InsertVisionQuarterlyGoalSlot = z.infer<typeof insertVisionQuarterlyGoalSlotSchema>;

// Process Mapper schemas and types
export const insertProcessMapSchema = createInsertSchema(processMaps).omit({
  id: true,
  companyId: true, // Set server-side
  createdAt: true,
  updatedAt: true,
});

export const insertProcessStageSchema = createInsertSchema(processStages).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type ProcessMap = typeof processMaps.$inferSelect;
export type InsertProcessMap = z.infer<typeof insertProcessMapSchema>;
export type ProcessStage = typeof processStages.$inferSelect;
export type InsertProcessStage = z.infer<typeof insertProcessStageSchema>;
export type ProcessMapTeam = typeof processMapTeams.$inferSelect;
export type InsertProcessMapTeam = typeof processMapTeams.$inferInsert;
export type ProcessMapView = typeof processMapViews.$inferSelect;
export type InsertProcessMapView = typeof processMapViews.$inferInsert;

// Rooms schemas and types
export const insertRoomSchema = createInsertSchema(rooms).omit({
  id: true,
  dailyRoomName: true, // Generated server-side
  dailyRoomUrl: true, // Generated server-side
  createdBy: true, // Set server-side
  isActive: true,
  createdAt: true,
});

export type Room = typeof rooms.$inferSelect;
export type InsertRoom = z.infer<typeof insertRoomSchema>;

// Recordings schemas and types
export const insertRecordingSchema = createInsertSchema(recordings).omit({
  id: true,
  createdAt: true,
});

export type Recording = typeof recordings.$inferSelect;
export type InsertRecording = z.infer<typeof insertRecordingSchema>;

// Activity Ring Challenge Enums
export const challengeStatusEnum = pgEnum("challenge_status", ["pending", "active", "declined", "cancelled", "completed"]);
export const trophyTypeEnum = pgEnum("trophy_type", ["win", "shared_victory"]);

// Activity Ring Challenges table
export const activityRingChallenges = pgTable("activity_ring_challenges", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  challengerId: varchar("challenger_id").references(() => users.id).notNull(), // User who initiated the challenge
  challengeeId: varchar("challengee_id").references(() => users.id).notNull(), // User who was challenged
  status: challengeStatusEnum("status").default("pending").notNull(),
  startDate: timestamp("start_date"), // Set when challenge is accepted
  endDate: timestamp("end_date"), // 5 business days from start
  currentDay: integer("current_day").default(0), // 1-5, tracking which business day
  challengerScore: integer("challenger_score").default(0), // Days won
  challengeeScore: integer("challengee_score").default(0), // Days won
  tieCount: integer("tie_count").default(0), // Days where both closed all rings
  winnerUserId: varchar("winner_user_id").references(() => users.id), // Set when challenge completes
  isTie: boolean("is_tie").default(false), // True if both users completed all rings every day
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  // Index for efficient querying by participants
  challengerIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_ring_challenges_challenger_id_idx" ON "activity_ring_challenges" ("challenger_id")`,
  challengeeIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_ring_challenges_challengee_id_idx" ON "activity_ring_challenges" ("challengee_id")`,
  statusIdx: sql`CREATE INDEX IF NOT EXISTS "activity_ring_challenges_status_idx" ON "activity_ring_challenges" ("status")`,
}));

// Activity Ring Challenge Days table - tracks daily results
export const activityRingChallengeDays = pgTable("activity_ring_challenge_days", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  challengeId: varchar("challenge_id").references(() => activityRingChallenges.id, { onDelete: "cascade" }).notNull(),
  dayNumber: integer("day_number").notNull(), // 1-5
  challengeDate: timestamp("challenge_date").notNull(), // The actual date this day represents
  // Challenger ring data (percentage 0-100 for each ring)
  challengerTotalTimePercent: integer("challenger_total_time_percent").default(0),
  challengerCompanyGoalsPercent: integer("challenger_company_goals_percent").default(0),
  challengerTodosPercent: integer("challenger_todos_percent").default(0),
  challengerClosedAll: boolean("challenger_closed_all").default(false), // True if all 3 rings at 100%
  // Challengee ring data
  challengeeTotalTimePercent: integer("challengee_total_time_percent").default(0),
  challengeeCompanyGoalsPercent: integer("challengee_company_goals_percent").default(0),
  challengeeTodosPercent: integer("challengee_todos_percent").default(0),
  challengeeClosedAll: boolean("challengee_closed_all").default(false), // True if all 3 rings at 100%
  // Winner for this day
  dayWinnerUserId: varchar("day_winner_user_id").references(() => users.id), // null if tie
  isTie: boolean("is_tie").default(false), // True if both closed all rings
  isEvaluated: boolean("is_evaluated").default(false), // True once day has been scored
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  // Unique constraint - one record per challenge per day
  uniqueChallengeDay: unique().on(table.challengeId, table.dayNumber),
  challengeIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_ring_challenge_days_challenge_id_idx" ON "activity_ring_challenge_days" ("challenge_id")`,
}));

// Activity Ring Trophies table - awarded to winners
export const activityRingTrophies = pgTable("activity_ring_trophies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ownerUserId: varchar("owner_user_id").references(() => users.id).notNull(),
  challengeId: varchar("challenge_id").references(() => activityRingChallenges.id, { onDelete: "cascade" }).notNull(),
  opponentUserId: varchar("opponent_user_id").references(() => users.id).notNull(),
  opponentName: text("opponent_name").notNull(), // Snapshot of opponent's name at time of challenge
  trophyType: trophyTypeEnum("trophy_type").default("win").notNull(),
  finalScore: text("final_score").notNull(), // e.g., "4-1" or "5-5 (shared victory)"
  awardedAt: timestamp("awarded_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  ownerUserIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_ring_trophies_owner_user_id_idx" ON "activity_ring_trophies" ("owner_user_id")`,
  challengeIdIdx: sql`CREATE INDEX IF NOT EXISTS "activity_ring_trophies_challenge_id_idx" ON "activity_ring_trophies" ("challenge_id")`,
}));

// Activity Ring Challenge Relations
export const activityRingChallengesRelations = relations(activityRingChallenges, ({ one, many }) => ({
  company: one(companies, {
    fields: [activityRingChallenges.companyId],
    references: [companies.id],
  }),
  challenger: one(users, {
    fields: [activityRingChallenges.challengerId],
    references: [users.id],
    relationName: "challengerRelation",
  }),
  challengee: one(users, {
    fields: [activityRingChallenges.challengeeId],
    references: [users.id],
    relationName: "challengeeRelation",
  }),
  winner: one(users, {
    fields: [activityRingChallenges.winnerUserId],
    references: [users.id],
    relationName: "winnerRelation",
  }),
  days: many(activityRingChallengeDays),
  trophies: many(activityRingTrophies),
}));

export const activityRingChallengeDaysRelations = relations(activityRingChallengeDays, ({ one }) => ({
  challenge: one(activityRingChallenges, {
    fields: [activityRingChallengeDays.challengeId],
    references: [activityRingChallenges.id],
  }),
  dayWinner: one(users, {
    fields: [activityRingChallengeDays.dayWinnerUserId],
    references: [users.id],
  }),
}));

export const activityRingTrophiesRelations = relations(activityRingTrophies, ({ one }) => ({
  owner: one(users, {
    fields: [activityRingTrophies.ownerUserId],
    references: [users.id],
    relationName: "trophyOwnerRelation",
  }),
  challenge: one(activityRingChallenges, {
    fields: [activityRingTrophies.challengeId],
    references: [activityRingChallenges.id],
  }),
  opponent: one(users, {
    fields: [activityRingTrophies.opponentUserId],
    references: [users.id],
    relationName: "trophyOpponentRelation",
  }),
}));

// Activity Ring Challenge schemas and types
export const insertActivityRingChallengeSchema = createInsertSchema(activityRingChallenges).omit({
  id: true,
  status: true,
  startDate: true,
  endDate: true,
  currentDay: true,
  challengerScore: true,
  challengeeScore: true,
  tieCount: true,
  winnerUserId: true,
  isTie: true,
  createdAt: true,
  updatedAt: true,
});

export const insertActivityRingChallengeDaySchema = createInsertSchema(activityRingChallengeDays).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertActivityRingTrophySchema = createInsertSchema(activityRingTrophies).omit({
  id: true,
  awardedAt: true,
  createdAt: true,
});

export type ActivityRingChallenge = typeof activityRingChallenges.$inferSelect;
export type InsertActivityRingChallenge = z.infer<typeof insertActivityRingChallengeSchema>;
export type ActivityRingChallengeDay = typeof activityRingChallengeDays.$inferSelect;
export type InsertActivityRingChallengeDay = z.infer<typeof insertActivityRingChallengeDaySchema>;
export type ActivityRingTrophy = typeof activityRingTrophies.$inferSelect;
export type InsertActivityRingTrophy = z.infer<typeof insertActivityRingTrophySchema>;

// Extended types for challenges with user info
export type ActivityRingChallengeWithUsers = ActivityRingChallenge & {
  challenger: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
  challengee: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
  winner?: Pick<User, 'id' | 'name' | 'profilePhotoPath'> | null;
  days?: ActivityRingChallengeDay[];
};

export type ActivityRingTrophyWithDetails = ActivityRingTrophy & {
  opponent: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
  challenge?: ActivityRingChallenge;
};

// ==========================================
// Todo Templates System
// ==========================================

// Todo Templates catalog - defines available template types
export const todoTemplates = pgTable("todo_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  slug: text("slug").notNull().unique(), // Unique identifier like "checklist", "meeting-notes"
  name: text("name").notNull(),
  description: text("description"),
  icon: text("icon").notNull(), // Lucide icon name
  category: text("category").default("productivity"), // Category for grouping
  configSchema: json("config_schema"), // JSON schema for template-specific configuration
  isActive: boolean("is_active").default(true), // Whether template is available
  sortOrder: integer("sort_order").default(0), // Display order
  createdAt: timestamp("created_at").defaultNow(),
});

// Todo Template Assignments - tracks which templates are applied to which todos
export const todoTemplateAssignments = pgTable("todo_template_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  todoId: varchar("todo_id").references(() => todos.id, { onDelete: "cascade" }).notNull(),
  templateId: varchar("template_id").references(() => todoTemplates.id, { onDelete: "cascade" }).notNull(),
  config: json("config"), // Template-specific data (checklist items, meeting notes, etc.)
  appliedBy: varchar("applied_by").references(() => users.id).notNull(),
  appliedAt: timestamp("applied_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  // Public voting fields
  isPublic: boolean("is_public").default(false),
  publicToken: varchar("public_token"), // Unique token for public URL access
}, (table) => ({
  uniqueTodoTemplate: unique().on(table.todoId, table.templateId), // Each template can only be applied once per todo
}));

// Todo Template Relations
export const todoTemplatesRelations = relations(todoTemplates, ({ many }) => ({
  assignments: many(todoTemplateAssignments),
}));

export const todoTemplateAssignmentsRelations = relations(todoTemplateAssignments, ({ one }) => ({
  todo: one(todos, {
    fields: [todoTemplateAssignments.todoId],
    references: [todos.id],
  }),
  template: one(todoTemplates, {
    fields: [todoTemplateAssignments.templateId],
    references: [todoTemplates.id],
  }),
  appliedByUser: one(users, {
    fields: [todoTemplateAssignments.appliedBy],
    references: [users.id],
  }),
}));

// ICE Framework Ideas - stores individual brainstorming ideas with Impact/Confidence/Ease scores
export const todoIceIdeas = pgTable("todo_ice_ideas", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  assignmentId: varchar("assignment_id").references(() => todoTemplateAssignments.id, { onDelete: "cascade" }).notNull(),
  authorId: varchar("author_id").references(() => users.id).notNull(),
  content: text("content").notNull(),
  impact: integer("impact").default(5).notNull(), // 1-10 scale
  confidence: integer("confidence").default(5).notNull(), // 1-10 scale
  ease: integer("ease").default(5).notNull(), // 1-10 scale
  killed: boolean("killed").default(false).notNull(), // Struck-through items
  linkedItemType: varchar("linked_item_type"), // 'issue', 'todo', or 'goal'
  linkedItemId: varchar("linked_item_id"), // ID of the linked issue, todo, or goal
  createdAt: timestamp("created_at").defaultNow(),
});

// ICE Ideas Relations
export const todoIceIdeasRelations = relations(todoIceIdeas, ({ one }) => ({
  assignment: one(todoTemplateAssignments, {
    fields: [todoIceIdeas.assignmentId],
    references: [todoTemplateAssignments.id],
  }),
  author: one(users, {
    fields: [todoIceIdeas.authorId],
    references: [users.id],
  }),
}));

// Todo Template Schemas and Types
export const insertTodoTemplateSchema = createInsertSchema(todoTemplates).omit({
  id: true,
  createdAt: true,
});

export const insertTodoTemplateAssignmentSchema = createInsertSchema(todoTemplateAssignments).omit({
  id: true,
  appliedAt: true,
  updatedAt: true,
});

export const insertTodoIceIdeaSchema = createInsertSchema(todoIceIdeas).omit({
  id: true,
  createdAt: true,
});

export type TodoTemplate = typeof todoTemplates.$inferSelect;
export type InsertTodoTemplate = z.infer<typeof insertTodoTemplateSchema>;
export type TodoTemplateAssignment = typeof todoTemplateAssignments.$inferSelect;
export type InsertTodoTemplateAssignment = z.infer<typeof insertTodoTemplateAssignmentSchema>;
export type TodoIceIdea = typeof todoIceIdeas.$inferSelect;
export type InsertTodoIceIdea = z.infer<typeof insertTodoIceIdeaSchema>;

// Extended type for assignments with template info
export type TodoTemplateAssignmentWithTemplate = TodoTemplateAssignment & {
  template: TodoTemplate;
};

// Extended type for ICE ideas with author info
export type TodoIceIdeaWithAuthor = TodoIceIdea & {
  author: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
  totalScore: number;
};

// AI Research Agent - stores research queries and responses with Perplexity
export const todoAiResearchQueries = pgTable("todo_ai_research_queries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  assignmentId: varchar("assignment_id").references(() => todoTemplateAssignments.id, { onDelete: "cascade" }).notNull(),
  prompt: text("prompt").notNull(),
  includeAttachments: boolean("include_attachments").default(false),
  attachmentContext: text("attachment_context"), // Extracted text from attachments for context
  responseContent: text("response_content"), // The AI response
  citations: json("citations").$type<string[]>(), // URLs from Perplexity
  status: text("status").default("pending").notNull(), // pending, processing, completed, error
  errorMessage: text("error_message"),
  requestedBy: varchar("requested_by").references(() => users.id).notNull(),
  followUpToQueryId: varchar("follow_up_to_query_id"), // For threaded follow-up questions
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

// AI Research Queries Relations
export const todoAiResearchQueriesRelations = relations(todoAiResearchQueries, ({ one }) => ({
  assignment: one(todoTemplateAssignments, {
    fields: [todoAiResearchQueries.assignmentId],
    references: [todoTemplateAssignments.id],
  }),
  requestedByUser: one(users, {
    fields: [todoAiResearchQueries.requestedBy],
    references: [users.id],
  }),
  followUpTo: one(todoAiResearchQueries, {
    fields: [todoAiResearchQueries.followUpToQueryId],
    references: [todoAiResearchQueries.id],
  }),
}));

// AI Research Query Schemas and Types
export const insertTodoAiResearchQuerySchema = createInsertSchema(todoAiResearchQueries).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export type TodoAiResearchQuery = typeof todoAiResearchQueries.$inferSelect;
export type InsertTodoAiResearchQuery = z.infer<typeof insertTodoAiResearchQuerySchema>;

// Extended type for AI research queries with author info
export type TodoAiResearchQueryWithAuthor = TodoAiResearchQuery & {
  requestedByUser: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
};

// ==========================================
// Voting Template System
// ==========================================

// Voting Options - stores individual options that can be voted on
export const todoVotingOptions = pgTable("todo_voting_options", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  assignmentId: varchar("assignment_id").references(() => todoTemplateAssignments.id, { onDelete: "cascade" }).notNull(),
  authorId: varchar("author_id").references(() => users.id).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Votes - tracks individual votes cast by users
export const todoVotes = pgTable("todo_votes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  optionId: varchar("option_id").references(() => todoVotingOptions.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueVote: unique().on(table.optionId, table.userId), // Each user can only vote once per option
}));

// Voting Options Relations
export const todoVotingOptionsRelations = relations(todoVotingOptions, ({ one, many }) => ({
  assignment: one(todoTemplateAssignments, {
    fields: [todoVotingOptions.assignmentId],
    references: [todoTemplateAssignments.id],
  }),
  author: one(users, {
    fields: [todoVotingOptions.authorId],
    references: [users.id],
  }),
  votes: many(todoVotes),
}));

// Votes Relations
export const todoVotesRelations = relations(todoVotes, ({ one }) => ({
  option: one(todoVotingOptions, {
    fields: [todoVotes.optionId],
    references: [todoVotingOptions.id],
  }),
  user: one(users, {
    fields: [todoVotes.userId],
    references: [users.id],
  }),
}));

// Public Votes Table (for anonymous/external voters on public polls)
export const publicVotes = pgTable("public_votes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  optionId: varchar("option_id").references(() => todoVotingOptions.id, { onDelete: "cascade" }).notNull(),
  voterName: text("voter_name").notNull(),
  voterHash: text("voter_hash").notNull(), // Hash of normalized voter name + token to prevent duplicate votes
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniquePublicVote: unique().on(table.optionId, table.voterHash), // Each voter can only vote once per option
}));

export const publicVotesRelations = relations(publicVotes, ({ one }) => ({
  option: one(todoVotingOptions, {
    fields: [publicVotes.optionId],
    references: [todoVotingOptions.id],
  }),
}));

// Voting Schemas and Types
export const insertTodoVotingOptionSchema = createInsertSchema(todoVotingOptions).omit({
  id: true,
  createdAt: true,
});

export const insertTodoVoteSchema = createInsertSchema(todoVotes).omit({
  id: true,
  createdAt: true,
});

export const insertPublicVoteSchema = createInsertSchema(publicVotes).omit({
  id: true,
  createdAt: true,
});

export type TodoVotingOption = typeof todoVotingOptions.$inferSelect;
export type InsertTodoVotingOption = z.infer<typeof insertTodoVotingOptionSchema>;
export type TodoVote = typeof todoVotes.$inferSelect;
export type InsertTodoVote = z.infer<typeof insertTodoVoteSchema>;
export type PublicVote = typeof publicVotes.$inferSelect;
export type InsertPublicVote = z.infer<typeof insertPublicVoteSchema>;

// Extended type for voting options with author and vote count
export type TodoVotingOptionWithDetails = TodoVotingOption & {
  author: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
  voteCount: number;
  hasVoted: boolean;
  voters: Pick<User, 'id' | 'name' | 'profilePhotoPath'>[];
};

// ==========================================
// People Analyzer System
// ==========================================

// Rating value enum for People Analyzer: +, +/-, -
export const peopleAnalyzerRatingEnum = pgEnum("people_analyzer_rating", ["plus", "plus_minus", "minus"]);

// Action enum for People Analyzer: keep, coach, change
export const peopleAnalyzerActionEnum = pgEnum("people_analyzer_action", ["keep", "coach", "change"]);

// People Analyzer entries - individual people being analyzed
export const peopleAnalyzerEntries = pgTable("people_analyzer_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }), // Link to actual user for batch discussions
  createdBy: varchar("created_by").references(() => users.id, { onDelete: "cascade" }), // Who created this entry (for privacy filtering)
  name: text("name").notNull(),
  position: text("position"), // Optional role/position
  action: peopleAnalyzerActionEnum("action"), // keep, coach, or change decision
  createdAt: timestamp("created_at").defaultNow(),
});

// People Analyzer ratings - stores the rating for each person and each value
export const peopleAnalyzerRatings = pgTable("people_analyzer_ratings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  entryId: varchar("entry_id").references(() => peopleAnalyzerEntries.id, { onDelete: "cascade" }).notNull(),
  valueKey: text("value_key").notNull(), // The value column key (e.g., "core_values", "gets_it", "wants_it", "capacity")
  rating: peopleAnalyzerRatingEnum("rating"), // plus, plus_minus, minus (nullable for unrated)
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  uniqueEntryValue: unique().on(table.entryId, table.valueKey), // Each entry can only have one rating per value
}));

// People Analyzer Relations
export const peopleAnalyzerEntriesRelations = relations(peopleAnalyzerEntries, ({ one, many }) => ({
  company: one(companies, {
    fields: [peopleAnalyzerEntries.companyId],
    references: [companies.id],
  }),
  ratings: many(peopleAnalyzerRatings),
}));

export const peopleAnalyzerRatingsRelations = relations(peopleAnalyzerRatings, ({ one }) => ({
  entry: one(peopleAnalyzerEntries, {
    fields: [peopleAnalyzerRatings.entryId],
    references: [peopleAnalyzerEntries.id],
  }),
}));

// People Analyzer Schemas and Types
export const insertPeopleAnalyzerEntrySchema = createInsertSchema(peopleAnalyzerEntries).omit({
  id: true,
  createdAt: true,
});

export const insertPeopleAnalyzerRatingSchema = createInsertSchema(peopleAnalyzerRatings).omit({
  id: true,
  updatedAt: true,
});

export type PeopleAnalyzerEntry = typeof peopleAnalyzerEntries.$inferSelect;
export type InsertPeopleAnalyzerEntry = z.infer<typeof insertPeopleAnalyzerEntrySchema>;
export type PeopleAnalyzerRating = typeof peopleAnalyzerRatings.$inferSelect;
export type InsertPeopleAnalyzerRating = z.infer<typeof insertPeopleAnalyzerRatingSchema>;

// Extended type for entries with their ratings
export type PeopleAnalyzerEntryWithRatings = PeopleAnalyzerEntry & {
  ratings: PeopleAnalyzerRating[];
};

// ==========================================
// People Analyzer Reports & Quarterly Discussions
// ==========================================

// Discussion status enum
export const quarterlyDiscussionStatusEnum = pgEnum("quarterly_discussion_status", ["pending", "in_progress", "completed"]);

// Saved People Analyzer Reports - snapshots of evaluations
export const peopleAnalyzerReports = pgTable("people_analyzer_reports", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  createdBy: varchar("created_by").references(() => users.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  reportData: jsonb("report_data").$type<{
    entries: Array<{
      id: string;
      userId?: string; // Link to actual user for batch discussions
      name: string;
      position?: string;
      action?: string;
      ratings: Array<{ valueKey: string; rating: string }>;
    }>;
  }>().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Quarterly Discussions - 1-on-1 feedback sessions initiated from a report
export const quarterlyDiscussions = pgTable("quarterly_discussions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  reportId: varchar("report_id").references(() => peopleAnalyzerReports.id, { onDelete: "cascade" }).notNull(),
  initiatorId: varchar("initiator_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  participantId: varchar("participant_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  status: quarterlyDiscussionStatusEnum("status").default("pending").notNull(),
  quarter: text("quarter").notNull(), // e.g., "Q1 2025"
  dueDate: timestamp("due_date"),
  snapshotReportData: jsonb("snapshot_report_data").$type<{
    entries: Array<{
      id: string;
      userId?: string;
      name: string;
      position?: string;
      action?: string;
      ratings: Array<{ valueKey: string; rating: string }>;
    }>;
  }>(), // 2-person mini-report snapshot (initiator + participant)
  dataRevealedAt: timestamp("data_revealed_at"), // When initiator revealed the data to participant
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

// Quarterly Discussion Feedback - stores the two-way feedback from both parties
export const quarterlyDiscussionFeedback = pgTable("quarterly_discussion_feedback", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  discussionId: varchar("discussion_id").references(() => quarterlyDiscussions.id, { onDelete: "cascade" }).notNull(),
  submittedBy: varchar("submitted_by").references(() => users.id, { onDelete: "cascade" }).notNull(),
  subjectUserId: varchar("subject_user_id").references(() => users.id, { onDelete: "cascade" }).notNull(), // Who is being evaluated
  selfAssessment: boolean("self_assessment").default(false).notNull(), // True if evaluating self
  feedbackData: jsonb("feedback_data").$type<{
    ratings: Array<{ valueKey: string; rating: string }>;
    strengths?: string;
    improvements?: string;
    comments?: string;
  }>().notNull(),
  submittedAt: timestamp("submitted_at").defaultNow(),
});

// Relations for People Analyzer Reports
export const peopleAnalyzerReportsRelations = relations(peopleAnalyzerReports, ({ one, many }) => ({
  company: one(companies, {
    fields: [peopleAnalyzerReports.companyId],
    references: [companies.id],
  }),
  createdByUser: one(users, {
    fields: [peopleAnalyzerReports.createdBy],
    references: [users.id],
  }),
  discussions: many(quarterlyDiscussions),
}));

// Relations for Quarterly Discussions
export const quarterlyDiscussionsRelations = relations(quarterlyDiscussions, ({ one, many }) => ({
  report: one(peopleAnalyzerReports, {
    fields: [quarterlyDiscussions.reportId],
    references: [peopleAnalyzerReports.id],
  }),
  initiator: one(users, {
    fields: [quarterlyDiscussions.initiatorId],
    references: [users.id],
    relationName: "discussionInitiator",
  }),
  participant: one(users, {
    fields: [quarterlyDiscussions.participantId],
    references: [users.id],
    relationName: "discussionParticipant",
  }),
  feedback: many(quarterlyDiscussionFeedback),
}));

// Relations for Quarterly Discussion Feedback
export const quarterlyDiscussionFeedbackRelations = relations(quarterlyDiscussionFeedback, ({ one }) => ({
  discussion: one(quarterlyDiscussions, {
    fields: [quarterlyDiscussionFeedback.discussionId],
    references: [quarterlyDiscussions.id],
  }),
  submitter: one(users, {
    fields: [quarterlyDiscussionFeedback.submittedBy],
    references: [users.id],
    relationName: "feedbackSubmitter",
  }),
  subject: one(users, {
    fields: [quarterlyDiscussionFeedback.subjectUserId],
    references: [users.id],
    relationName: "feedbackSubject",
  }),
}));

// Schemas and Types for Reports
export const insertPeopleAnalyzerReportSchema = createInsertSchema(peopleAnalyzerReports).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertQuarterlyDiscussionSchema = createInsertSchema(quarterlyDiscussions).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export const insertQuarterlyDiscussionFeedbackSchema = createInsertSchema(quarterlyDiscussionFeedback).omit({
  id: true,
  submittedAt: true,
});

export type PeopleAnalyzerReport = typeof peopleAnalyzerReports.$inferSelect;
export type InsertPeopleAnalyzerReport = z.infer<typeof insertPeopleAnalyzerReportSchema>;
export type QuarterlyDiscussion = typeof quarterlyDiscussions.$inferSelect;
export type InsertQuarterlyDiscussion = z.infer<typeof insertQuarterlyDiscussionSchema>;
export type QuarterlyDiscussionFeedback = typeof quarterlyDiscussionFeedback.$inferSelect;
export type InsertQuarterlyDiscussionFeedback = z.infer<typeof insertQuarterlyDiscussionFeedbackSchema>;

// Extended types with relations
export type QuarterlyDiscussionWithDetails = QuarterlyDiscussion & {
  initiator: User;
  participant: User;
  report: PeopleAnalyzerReport;
  feedback: QuarterlyDiscussionFeedback[];
};

// ==========================================
// Quiz System
// ==========================================

// Quiz question type enum
export const quizQuestionTypeEnum = pgEnum("quiz_question_type", ["multiple_choice", "true_false", "text"]);

// Quizzes table - linked to todos via template assignments
export const quizzes = pgTable("quizzes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  todoId: varchar("todo_id").references(() => todos.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  isPublic: boolean("is_public").default(false),
  publicToken: text("public_token").unique(),
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Quiz questions table
export const quizQuestions = pgTable("quiz_questions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  quizId: varchar("quiz_id").references(() => quizzes.id, { onDelete: "cascade" }).notNull(),
  questionText: text("question_text").notNull(),
  questionType: quizQuestionTypeEnum("question_type").notNull(),
  options: jsonb("options").$type<string[]>(), // Array of options for multiple choice
  correctAnswer: text("correct_answer"),
  orderIndex: integer("order_index").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

// Quiz responses table - stores submitted quiz responses
export const quizResponses = pgTable("quiz_responses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  quizId: varchar("quiz_id").references(() => quizzes.id, { onDelete: "cascade" }).notNull(),
  respondentName: text("respondent_name"),
  respondentId: varchar("respondent_id").references(() => users.id),
  answers: jsonb("answers").$type<Record<string, string>>().notNull(), // Map of questionId -> answer
  score: integer("score"),
  totalQuestions: integer("total_questions"),
  completedAt: timestamp("completed_at").defaultNow(),
});

// Quiz Relations
export const quizzesRelations = relations(quizzes, ({ one, many }) => ({
  todo: one(todos, {
    fields: [quizzes.todoId],
    references: [todos.id],
  }),
  createdByUser: one(users, {
    fields: [quizzes.createdBy],
    references: [users.id],
  }),
  questions: many(quizQuestions),
  responses: many(quizResponses),
}));

export const quizQuestionsRelations = relations(quizQuestions, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [quizQuestions.quizId],
    references: [quizzes.id],
  }),
}));

export const quizResponsesRelations = relations(quizResponses, ({ one }) => ({
  quiz: one(quizzes, {
    fields: [quizResponses.quizId],
    references: [quizzes.id],
  }),
  respondent: one(users, {
    fields: [quizResponses.respondentId],
    references: [users.id],
  }),
}));

// Quiz Schemas
export const insertQuizSchema = createInsertSchema(quizzes).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertQuizQuestionSchema = createInsertSchema(quizQuestions).omit({
  id: true,
  createdAt: true,
});

export const insertQuizResponseSchema = createInsertSchema(quizResponses).omit({
  id: true,
  completedAt: true,
});

// Quiz Types
export type Quiz = typeof quizzes.$inferSelect;
export type InsertQuiz = z.infer<typeof insertQuizSchema>;
export type QuizQuestion = typeof quizQuestions.$inferSelect;
export type InsertQuizQuestion = z.infer<typeof insertQuizQuestionSchema>;
export type QuizResponse = typeof quizResponses.$inferSelect;
export type InsertQuizResponse = z.infer<typeof insertQuizResponseSchema>;

// Extended types
export type QuizWithQuestions = Quiz & {
  questions: QuizQuestion[];
  createdByUser?: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
};

export type QuizResponseWithUser = QuizResponse & {
  respondent?: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
};

// ==========================================
// Quiz Templates (Saved/Stock Quizzes)
// ==========================================

// Quiz template question structure (stored as JSON)
export type QuizTemplateQuestion = {
  questionText: string;
  questionType: 'multiple_choice' | 'true_false' | 'text';
  options?: string[];
  correctAnswer?: string;
  correctFeedback?: string;
  incorrectFeedback?: string;
};

// Quiz templates table - saved quizzes that can be loaded
export const quizTemplates = pgTable("quiz_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  questions: jsonb("questions").$type<QuizTemplateQuestion[]>().notNull(),
  passingScore: integer("passing_score"), // Percentage required to pass (e.g., 80)
  isStock: boolean("is_stock").default(false), // True for preset/system templates
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }), // Null for stock templates
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Quiz Templates Relations
export const quizTemplatesRelations = relations(quizTemplates, ({ one }) => ({
  company: one(companies, {
    fields: [quizTemplates.companyId],
    references: [companies.id],
  }),
  createdByUser: one(users, {
    fields: [quizTemplates.createdBy],
    references: [users.id],
  }),
}));

// Quiz Templates Schemas
export const insertQuizTemplateSchema = createInsertSchema(quizTemplates).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Quiz Template Types
export type QuizTemplate = typeof quizTemplates.$inferSelect;
export type InsertQuizTemplate = z.infer<typeof insertQuizTemplateSchema>;

// ==========================================
// Badges System (Trophy Case)
// ==========================================

// Badge category enum for different badge types
export const badgeCategoryEnum = pgEnum("badge_category", ["custom", "rock_completion"]);

// Badges table - defines available badges
export const badges = pgTable("badges", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  icon: text("icon").default("award"), // Lucide icon name
  color: text("color").default("#FFD700"), // Badge color (hex)
  imagePath: text("image_path"), // Custom graphic for badge (object storage path)
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  // Rock completion trophy fields
  category: badgeCategoryEnum("category").default("custom"),
  goalId: varchar("goal_id").references(() => goals.id, { onDelete: "set null" }), // Link to completed rock
  quarter: integer("quarter"), // 1-4 for Q1-Q4
  year: integer("year"), // e.g., 2024
});

// User badges junction table - badges assigned to users
export const userBadges = pgTable("user_badges", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  badgeId: varchar("badge_id").references(() => badges.id, { onDelete: "cascade" }).notNull(),
  awardedBy: varchar("awarded_by").references(() => users.id),
  awardedAt: timestamp("awarded_at").defaultNow(),
  note: text("note"), // Optional note about why badge was awarded
}, (table) => ({
  uniqueUserBadge: unique().on(table.userId, table.badgeId),
}));

// Badge Relations
export const badgesRelations = relations(badges, ({ one, many }) => ({
  company: one(companies, {
    fields: [badges.companyId],
    references: [companies.id],
  }),
  createdByUser: one(users, {
    fields: [badges.createdBy],
    references: [users.id],
  }),
  userBadges: many(userBadges),
}));

export const userBadgesRelations = relations(userBadges, ({ one }) => ({
  user: one(users, {
    fields: [userBadges.userId],
    references: [users.id],
  }),
  badge: one(badges, {
    fields: [userBadges.badgeId],
    references: [badges.id],
  }),
  awardedByUser: one(users, {
    fields: [userBadges.awardedBy],
    references: [users.id],
  }),
}));

// Badge Schemas
export const insertBadgeSchema = createInsertSchema(badges).omit({
  id: true,
  createdAt: true,
});

export const insertUserBadgeSchema = createInsertSchema(userBadges).omit({
  id: true,
  awardedAt: true,
});

// Badge Types
export type Badge = typeof badges.$inferSelect;
export type InsertBadge = z.infer<typeof insertBadgeSchema>;
export type UserBadge = typeof userBadges.$inferSelect;
export type InsertUserBadge = z.infer<typeof insertUserBadgeSchema>;

// Extended types
export type BadgeWithCreator = Badge & {
  createdByUser?: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
};

export type UserBadgeWithDetails = UserBadge & {
  badge: Badge;
  awardedByUser?: Pick<User, 'id' | 'name' | 'profilePhotoPath'>;
};

// ==========================================
// Company Events (Preloaded Year Calendar)
// ==========================================

export const companyEventTypeEnum = pgEnum("company_event_type", [
  "board_meeting",
  "annual_planning",
  "quarterly_planning",
  "town_hall",
  "custom"
]);

export const companyEvents = pgTable("company_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  eventType: companyEventTypeEnum("event_type").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#3B82F6"),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Company Events Relations
export const companyEventsRelations = relations(companyEvents, ({ one }) => ({
  company: one(companies, {
    fields: [companyEvents.companyId],
    references: [companies.id],
  }),
  createdByUser: one(users, {
    fields: [companyEvents.createdBy],
    references: [users.id],
  }),
}));

// Company Events Schemas
export const insertCompanyEventSchema = createInsertSchema(companyEvents).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Company Events Types
export type CompanyEvent = typeof companyEvents.$inferSelect;
export type InsertCompanyEvent = z.infer<typeof insertCompanyEventSchema>;

// Personal Events (user-specific events like vacations)
export const personalEventTypeEnum = pgEnum("personal_event_type", [
  "vacation",
  "personal",
  "appointment",
  "travel",
  "custom"
]);

export const personalEvents = pgTable("personal_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  eventType: personalEventTypeEnum("event_type").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#8B5CF6"),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Personal Events Relations
export const personalEventsRelations = relations(personalEvents, ({ one }) => ({
  user: one(users, {
    fields: [personalEvents.userId],
    references: [users.id],
  }),
}));

// Personal Events Schemas
export const insertPersonalEventSchema = createInsertSchema(personalEvents).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Personal Events Types
export type PersonalEvent = typeof personalEvents.$inferSelect;
export type InsertPersonalEvent = z.infer<typeof insertPersonalEventSchema>;

// Accountability Chart Drafts - for creating/managing/sharing chart versions
export const accountabilityChartDrafts = pgTable("accountability_chart_drafts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").notNull().default("draft"), // 'draft', 'active', 'archived'
  createdById: varchar("created_by_id").references(() => users.id).notNull(),
  shareToken: text("share_token"), // unique token for sharing
  sharePermission: text("share_permission").default("view"), // 'view', 'edit', or null if not shared
  isPublished: boolean("is_published").default(false), // whether this is the active/live chart
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Accountability Chart Draft Seats - seats belonging to a draft
export const draftOrgChartSeats = pgTable("draft_org_chart_seats", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  draftId: varchar("draft_id").references(() => accountabilityChartDrafts.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  assignedUserId: varchar("assigned_user_id").references(() => users.id),
  parentSeatId: varchar("parent_seat_id"), // Self-reference handled in relations
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Draft Org Chart Seat Assignments - junction table for multiple users per draft seat
export const draftOrgChartSeatAssignments = pgTable("draft_org_chart_seat_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seatId: varchar("seat_id").references(() => draftOrgChartSeats.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  isPrimary: boolean("is_primary").default(false),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueDraftSeatUser: unique().on(table.seatId, table.userId),
}));

// Draft Org Chart Roles
export const draftOrgChartRoles = pgTable("draft_org_chart_roles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seatId: varchar("seat_id").references(() => draftOrgChartSeats.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Accountability Chart Drafts Relations
export const accountabilityChartDraftsRelations = relations(accountabilityChartDrafts, ({ one, many }) => ({
  company: one(companies, {
    fields: [accountabilityChartDrafts.companyId],
    references: [companies.id],
  }),
  createdBy: one(users, {
    fields: [accountabilityChartDrafts.createdById],
    references: [users.id],
  }),
  seats: many(draftOrgChartSeats),
}));

export const draftOrgChartSeatsRelations = relations(draftOrgChartSeats, ({ one, many }) => ({
  draft: one(accountabilityChartDrafts, {
    fields: [draftOrgChartSeats.draftId],
    references: [accountabilityChartDrafts.id],
  }),
  assignedUser: one(users, {
    fields: [draftOrgChartSeats.assignedUserId],
    references: [users.id],
  }),
  parentSeat: one(draftOrgChartSeats, {
    fields: [draftOrgChartSeats.parentSeatId],
    references: [draftOrgChartSeats.id],
    relationName: "parentChild",
  }),
  childSeats: many(draftOrgChartSeats, {
    relationName: "parentChild",
  }),
  roles: many(draftOrgChartRoles),
  assignments: many(draftOrgChartSeatAssignments),
}));

export const draftOrgChartRolesRelations = relations(draftOrgChartRoles, ({ one }) => ({
  seat: one(draftOrgChartSeats, {
    fields: [draftOrgChartRoles.seatId],
    references: [draftOrgChartSeats.id],
  }),
}));

export const draftOrgChartSeatAssignmentsRelations = relations(draftOrgChartSeatAssignments, ({ one }) => ({
  seat: one(draftOrgChartSeats, {
    fields: [draftOrgChartSeatAssignments.seatId],
    references: [draftOrgChartSeats.id],
  }),
  user: one(users, {
    fields: [draftOrgChartSeatAssignments.userId],
    references: [users.id],
  }),
}));

// Accountability Chart Drafts Schemas
export const insertAccountabilityChartDraftSchema = createInsertSchema(accountabilityChartDrafts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDraftOrgChartSeatSchema = createInsertSchema(draftOrgChartSeats).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDraftOrgChartRoleSchema = createInsertSchema(draftOrgChartRoles).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Accountability Chart Drafts Types
export type AccountabilityChartDraft = typeof accountabilityChartDrafts.$inferSelect;
export type InsertAccountabilityChartDraft = z.infer<typeof insertAccountabilityChartDraftSchema>;
export type DraftOrgChartSeat = typeof draftOrgChartSeats.$inferSelect;
export type InsertDraftOrgChartSeat = z.infer<typeof insertDraftOrgChartSeatSchema>;
export type DraftOrgChartRole = typeof draftOrgChartRoles.$inferSelect;
export type InsertDraftOrgChartRole = z.infer<typeof insertDraftOrgChartRoleSchema>;

// Draft Org Chart Seat Assignments schema and types
export const insertDraftOrgChartSeatAssignmentSchema = createInsertSchema(draftOrgChartSeatAssignments).omit({ 
  id: true, 
  createdAt: true 
});
export type DraftOrgChartSeatAssignment = typeof draftOrgChartSeatAssignments.$inferSelect;
export type InsertDraftOrgChartSeatAssignment = z.infer<typeof insertDraftOrgChartSeatAssignmentSchema>;

// Draft User Shares - for sharing drafts with internal organization users
export const draftUserShares = pgTable("draft_user_shares", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  draftId: varchar("draft_id").references(() => accountabilityChartDrafts.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  sharedById: varchar("shared_by_id").references(() => users.id).notNull(),
  permission: text("permission").notNull().default("view"), // 'view' or 'edit'
  sharedAt: timestamp("shared_at").defaultNow(),
});

// Draft User Shares Relations
export const draftUserSharesRelations = relations(draftUserShares, ({ one }) => ({
  draft: one(accountabilityChartDrafts, {
    fields: [draftUserShares.draftId],
    references: [accountabilityChartDrafts.id],
  }),
  user: one(users, {
    fields: [draftUserShares.userId],
    references: [users.id],
  }),
  sharedBy: one(users, {
    fields: [draftUserShares.sharedById],
    references: [users.id],
  }),
}));

// Draft User Shares Schema
export const insertDraftUserShareSchema = createInsertSchema(draftUserShares).omit({
  id: true,
  sharedAt: true,
});

// Draft User Shares Types
export type DraftUserShare = typeof draftUserShares.$inferSelect;
export type InsertDraftUserShare = z.infer<typeof insertDraftUserShareSchema>;

// =============================================
// TEAM TALK RECORDINGS
// =============================================

// Team Talk recording type enum
export const teamTalkRecordingTypeEnum = pgEnum("team_talk_recording_type", ["screen", "camera", "upload"]);
export const teamTalkRecordingStatusEnum = pgEnum("team_talk_recording_status", ["processing", "ready", "failed"]);

// Team Talk recordings table
export const teamTalkRecordings = pgTable("team_talk_recordings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  creatorId: varchar("creator_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  recordingType: teamTalkRecordingTypeEnum("recording_type").notNull(),
  status: teamTalkRecordingStatusEnum("status").default("processing").notNull(),
  durationSeconds: integer("duration_seconds"),
  fileUrl: text("file_url"),
  thumbnailUrl: text("thumbnail_url"),
  fileSize: integer("file_size"), // In bytes
  mentionedUserIds: text("mentioned_user_ids").array(), // Users tagged to notify when video is ready
  createdAt: timestamp("created_at").defaultNow(),
});

// Team Talk Relations
export const teamTalkRecordingsRelations = relations(teamTalkRecordings, ({ one }) => ({
  company: one(companies, {
    fields: [teamTalkRecordings.companyId],
    references: [companies.id],
  }),
  creator: one(users, {
    fields: [teamTalkRecordings.creatorId],
    references: [users.id],
  }),
}));

// Team Talk Insert Schemas
export const insertTeamTalkRecordingSchema = createInsertSchema(teamTalkRecordings).omit({
  id: true,
  createdAt: true,
});

// Team Talk Types
export type TeamTalkRecording = typeof teamTalkRecordings.$inferSelect;
export type InsertTeamTalkRecording = z.infer<typeof insertTeamTalkRecordingSchema>;

// Team Talk Comments (timestamped comments on recordings)
export const teamTalkCommentTypeEnum = pgEnum("team_talk_comment_type", ["text", "video"]);

export const teamTalkComments = pgTable("team_talk_comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  recordingId: varchar("recording_id").references(() => teamTalkRecordings.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  commentType: teamTalkCommentTypeEnum("comment_type").default("text").notNull(),
  content: text("content"), // For text comments
  videoUrl: text("video_url"), // For video replies
  videoDurationSeconds: integer("video_duration_seconds"), // For video replies
  timestampSeconds: integer("timestamp_seconds").notNull(), // When in the video this comment was made
  createdAt: timestamp("created_at").defaultNow(),
});

export const teamTalkCommentsRelations = relations(teamTalkComments, ({ one }) => ({
  recording: one(teamTalkRecordings, {
    fields: [teamTalkComments.recordingId],
    references: [teamTalkRecordings.id],
  }),
  user: one(users, {
    fields: [teamTalkComments.userId],
    references: [users.id],
  }),
}));

export const insertTeamTalkCommentSchema = createInsertSchema(teamTalkComments).omit({
  id: true,
  createdAt: true,
});

export type TeamTalkComment = typeof teamTalkComments.$inferSelect;
export type InsertTeamTalkComment = z.infer<typeof insertTeamTalkCommentSchema>;

// =============================================
// ISSUE RECORDINGS (Loom-style recordings on issues)
// =============================================

// Issue recording type and status enums
export const issueRecordingTypeEnum = pgEnum("issue_recording_type", ["screen", "camera", "screen_camera"]);
export const issueRecordingStatusEnum = pgEnum("issue_recording_status", ["processing", "ready", "failed"]);

// Issue recordings table - stores Loom-style recordings attached to issues
export const issueRecordings = pgTable("issue_recordings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  issueId: varchar("issue_id").references(() => issues.id, { onDelete: "cascade" }).notNull(),
  creatorId: varchar("creator_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  recordingType: issueRecordingTypeEnum("recording_type").notNull(),
  status: issueRecordingStatusEnum("status").default("processing").notNull(),
  durationSeconds: integer("duration_seconds"),
  fileUrl: text("file_url"),
  thumbnailUrl: text("thumbnail_url"),
  fileSize: integer("file_size"), // In bytes
  pendingObjectPath: text("pending_object_path"), // Tracks expected upload path for security binding
  // Annotations stored as JSON array of draw actions with timestamps
  annotations: jsonb("annotations").default([]),
  createdAt: timestamp("created_at").defaultNow(),
});

// Issue Recordings Relations
export const issueRecordingsRelations = relations(issueRecordings, ({ one }) => ({
  issue: one(issues, {
    fields: [issueRecordings.issueId],
    references: [issues.id],
  }),
  creator: one(users, {
    fields: [issueRecordings.creatorId],
    references: [users.id],
  }),
}));

// Issue Recording Insert Schema
export const insertIssueRecordingSchema = createInsertSchema(issueRecordings).omit({
  id: true,
  createdAt: true,
});

// Issue Recording Types
export type IssueRecording = typeof issueRecordings.$inferSelect;
export type InsertIssueRecording = z.infer<typeof insertIssueRecordingSchema>;

// =============================================
// WORLD AT WORK - WAR GAME SYSTEM
// =============================================

// War game enums
export const warGameOrderTypeEnum = pgEnum("war_game_order_type", ["reinforce", "attack", "support", "transfer"]);
export const warGameSeasonStatusEnum = pgEnum("war_game_season_status", ["upcoming", "active", "completed"]);

// War game seasons (quarterly)
export const warGameSeasons = pgTable("war_game_seasons", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  year: integer("year").notNull(), // e.g., 2025
  quarter: integer("quarter").notNull(), // 1-4 for Q1-Q4
  status: warGameSeasonStatusEnum("status").default("upcoming").notNull(),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  // Final scores computed at season end
  finalScores: jsonb("final_scores").default({}), // { [userId]: totalScore }
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

// Fixed world map territories
export const warGameTerritories = pgTable("war_game_territories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  // Adjacency: list of territory IDs this territory borders
  adjacentTerritoryIds: text("adjacent_territory_ids").array().default([]),
  // Visual position for map rendering (x, y as percentages 0-100)
  mapX: integer("map_x").default(50),
  mapY: integer("map_y").default(50),
  // Base troop production bonus for controlling this territory
  baseValue: integer("base_value").default(1),
  createdAt: timestamp("created_at").defaultNow(),
});

// Player countries - links users to territories in a season
export const warGamePlayerCountries = pgTable("war_game_player_countries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seasonId: varchar("season_id").references(() => warGameSeasons.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  countryName: text("country_name"), // Custom name for their "country"
  // Resources
  troops: integer("troops").default(0).notNull(),
  orders: integer("orders").default(0).notNull(),
  influence: integer("influence").default(0).notNull(),
  // Daily tracking for caps
  troopsEarnedToday: integer("troops_earned_today").default(0),
  ordersEarnedToday: integer("orders_earned_today").default(0),
  lastDailyReset: timestamp("last_daily_reset"),
  // Stats
  totalTroopsEarned: integer("total_troops_earned").default(0),
  totalOrdersSpent: integer("total_orders_spent").default(0),
  territoriesConquered: integer("territories_conquered").default(0),
  battlesWon: integer("battles_won").default(0),
  battlesLost: integer("battles_lost").default(0),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueSeasonUser: unique().on(table.seasonId, table.userId),
}));

// Territory ownership per season
export const warGameTerritoryOwnership = pgTable("war_game_territory_ownership", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seasonId: varchar("season_id").references(() => warGameSeasons.id, { onDelete: "cascade" }).notNull(),
  territoryId: varchar("territory_id").references(() => warGameTerritories.id, { onDelete: "cascade" }).notNull(),
  ownerId: varchar("owner_id").references(() => users.id, { onDelete: "set null" }), // null = unclaimed
  defenseStrength: integer("defense_strength").default(0), // Troops reinforcing this territory
  claimedAt: timestamp("claimed_at"),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  uniqueSeasonTerritory: unique().on(table.seasonId, table.territoryId),
}));

// War game orders (player actions)
export const warGameOrders = pgTable("war_game_orders", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seasonId: varchar("season_id").references(() => warGameSeasons.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  orderType: warGameOrderTypeEnum("order_type").notNull(),
  // For reinforce/attack/support - source territory
  sourceTerritoryId: varchar("source_territory_id").references(() => warGameTerritories.id),
  // For attack/support - target territory
  targetTerritoryId: varchar("target_territory_id").references(() => warGameTerritories.id),
  // For support - target ally user
  targetUserId: varchar("target_user_id").references(() => users.id),
  // Troops committed to this order
  troopsCommitted: integer("troops_committed").default(0),
  // Result after processing
  processed: boolean("processed").default(false),
  success: boolean("success"),
  resultMessage: text("result_message"),
  createdAt: timestamp("created_at").defaultNow(),
  processedAt: timestamp("processed_at"),
});

// Battle results for historical record
export const warGameBattleResults = pgTable("war_game_battle_results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seasonId: varchar("season_id").references(() => warGameSeasons.id, { onDelete: "cascade" }).notNull(),
  orderId: varchar("order_id").references(() => warGameOrders.id, { onDelete: "cascade" }).notNull(),
  attackerId: varchar("attacker_id").references(() => users.id).notNull(),
  defenderId: varchar("defender_id").references(() => users.id),
  territoryId: varchar("territory_id").references(() => warGameTerritories.id).notNull(),
  // Combat details
  attackerTroops: integer("attacker_troops").notNull(),
  defenderTroops: integer("defender_troops").notNull(),
  attackerLosses: integer("attacker_losses").notNull(),
  defenderLosses: integer("defender_losses").notNull(),
  attackerWon: boolean("attacker_won").notNull(),
  // Dice rolls for transparency
  attackerRolls: integer("attacker_rolls").array().default([]),
  defenderRolls: integer("defender_rolls").array().default([]),
  createdAt: timestamp("created_at").defaultNow(),
});

// Resource awards log - tracks how resources were earned
export const warGameResourceAwards = pgTable("war_game_resource_awards", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  seasonId: varchar("season_id").references(() => warGameSeasons.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  // Source of resources
  sourceType: text("source_type").notNull(), // "time_tracking", "goal_completion", "daily_bonus", "territory_bonus"
  sourceId: varchar("source_id"), // Reference to timeEntry, goal, etc.
  goalLevel: text("goal_level"), // "company", "team", "personal"
  // Resources awarded
  troopsAwarded: integer("troops_awarded").default(0),
  ordersAwarded: integer("orders_awarded").default(0),
  influenceAwarded: integer("influence_awarded").default(0),
  // Time tracked (for time_tracking source)
  hoursTracked: integer("hours_tracked"), // In minutes for precision
  createdAt: timestamp("created_at").defaultNow(),
});

// Annual meta-season tracking
export const warGameAnnualSeasons = pgTable("war_game_annual_seasons", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  year: integer("year").notNull(),
  status: warGameSeasonStatusEnum("status").default("active").notNull(),
  // Aggregated scores from all 4 quarters
  aggregatedScores: jsonb("aggregated_scores").default({}), // { [userId]: { q1: score, q2: score, q3: score, q4: score, total: score } }
  championUserId: varchar("champion_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
}, (table) => ({
  uniqueCompanyYear: unique().on(table.companyId, table.year),
}));

// War Game Relations
export const warGameSeasonsRelations = relations(warGameSeasons, ({ one, many }) => ({
  company: one(companies, {
    fields: [warGameSeasons.companyId],
    references: [companies.id],
  }),
  playerCountries: many(warGamePlayerCountries),
  territoryOwnerships: many(warGameTerritoryOwnership),
  orders: many(warGameOrders),
  battleResults: many(warGameBattleResults),
  resourceAwards: many(warGameResourceAwards),
}));

export const warGameTerritoriesRelations = relations(warGameTerritories, ({ one, many }) => ({
  company: one(companies, {
    fields: [warGameTerritories.companyId],
    references: [companies.id],
  }),
  ownerships: many(warGameTerritoryOwnership),
}));

export const warGamePlayerCountriesRelations = relations(warGamePlayerCountries, ({ one }) => ({
  season: one(warGameSeasons, {
    fields: [warGamePlayerCountries.seasonId],
    references: [warGameSeasons.id],
  }),
  user: one(users, {
    fields: [warGamePlayerCountries.userId],
    references: [users.id],
  }),
}));

export const warGameTerritoryOwnershipRelations = relations(warGameTerritoryOwnership, ({ one }) => ({
  season: one(warGameSeasons, {
    fields: [warGameTerritoryOwnership.seasonId],
    references: [warGameSeasons.id],
  }),
  territory: one(warGameTerritories, {
    fields: [warGameTerritoryOwnership.territoryId],
    references: [warGameTerritories.id],
  }),
  owner: one(users, {
    fields: [warGameTerritoryOwnership.ownerId],
    references: [users.id],
  }),
}));

export const warGameOrdersRelations = relations(warGameOrders, ({ one }) => ({
  season: one(warGameSeasons, {
    fields: [warGameOrders.seasonId],
    references: [warGameSeasons.id],
  }),
  user: one(users, {
    fields: [warGameOrders.userId],
    references: [users.id],
  }),
  sourceTerritory: one(warGameTerritories, {
    fields: [warGameOrders.sourceTerritoryId],
    references: [warGameTerritories.id],
  }),
  targetTerritory: one(warGameTerritories, {
    fields: [warGameOrders.targetTerritoryId],
    references: [warGameTerritories.id],
  }),
  targetUser: one(users, {
    fields: [warGameOrders.targetUserId],
    references: [users.id],
  }),
}));

export const warGameBattleResultsRelations = relations(warGameBattleResults, ({ one }) => ({
  season: one(warGameSeasons, {
    fields: [warGameBattleResults.seasonId],
    references: [warGameSeasons.id],
  }),
  order: one(warGameOrders, {
    fields: [warGameBattleResults.orderId],
    references: [warGameOrders.id],
  }),
  attacker: one(users, {
    fields: [warGameBattleResults.attackerId],
    references: [users.id],
  }),
  territory: one(warGameTerritories, {
    fields: [warGameBattleResults.territoryId],
    references: [warGameTerritories.id],
  }),
}));

export const warGameResourceAwardsRelations = relations(warGameResourceAwards, ({ one }) => ({
  season: one(warGameSeasons, {
    fields: [warGameResourceAwards.seasonId],
    references: [warGameSeasons.id],
  }),
  user: one(users, {
    fields: [warGameResourceAwards.userId],
    references: [users.id],
  }),
}));

export const warGameAnnualSeasonsRelations = relations(warGameAnnualSeasons, ({ one }) => ({
  company: one(companies, {
    fields: [warGameAnnualSeasons.companyId],
    references: [companies.id],
  }),
  champion: one(users, {
    fields: [warGameAnnualSeasons.championUserId],
    references: [users.id],
  }),
}));

// War Game Insert Schemas
export const insertWarGameSeasonSchema = createInsertSchema(warGameSeasons).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export const insertWarGameTerritorySchema = createInsertSchema(warGameTerritories).omit({
  id: true,
  createdAt: true,
});

export const insertWarGamePlayerCountrySchema = createInsertSchema(warGamePlayerCountries).omit({
  id: true,
  createdAt: true,
});

export const insertWarGameTerritoryOwnershipSchema = createInsertSchema(warGameTerritoryOwnership).omit({
  id: true,
  updatedAt: true,
});

export const insertWarGameOrderSchema = createInsertSchema(warGameOrders).omit({
  id: true,
  createdAt: true,
  processedAt: true,
});

export const insertWarGameBattleResultSchema = createInsertSchema(warGameBattleResults).omit({
  id: true,
  createdAt: true,
});

export const insertWarGameResourceAwardSchema = createInsertSchema(warGameResourceAwards).omit({
  id: true,
  createdAt: true,
});

export const insertWarGameAnnualSeasonSchema = createInsertSchema(warGameAnnualSeasons).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

// War Game Types
export type WarGameSeason = typeof warGameSeasons.$inferSelect;
export type InsertWarGameSeason = z.infer<typeof insertWarGameSeasonSchema>;
export type WarGameTerritory = typeof warGameTerritories.$inferSelect;
export type InsertWarGameTerritory = z.infer<typeof insertWarGameTerritorySchema>;
export type WarGamePlayerCountry = typeof warGamePlayerCountries.$inferSelect;
export type InsertWarGamePlayerCountry = z.infer<typeof insertWarGamePlayerCountrySchema>;
export type WarGameTerritoryOwnership = typeof warGameTerritoryOwnership.$inferSelect;
export type InsertWarGameTerritoryOwnership = z.infer<typeof insertWarGameTerritoryOwnershipSchema>;
export type WarGameOrder = typeof warGameOrders.$inferSelect;
export type InsertWarGameOrder = z.infer<typeof insertWarGameOrderSchema>;
export type WarGameBattleResult = typeof warGameBattleResults.$inferSelect;
export type InsertWarGameBattleResult = z.infer<typeof insertWarGameBattleResultSchema>;
export type WarGameResourceAward = typeof warGameResourceAwards.$inferSelect;
export type InsertWarGameResourceAward = z.infer<typeof insertWarGameResourceAwardSchema>;
export type WarGameAnnualSeason = typeof warGameAnnualSeasons.$inferSelect;
export type InsertWarGameAnnualSeason = z.infer<typeof insertWarGameAnnualSeasonSchema>;

// Goal Updates schemas and types
export const insertGoalUpdateSchema = createInsertSchema(goalUpdates).omit({
  id: true,
  createdAt: true,
});

export type GoalUpdate = typeof goalUpdates.$inferSelect;
export type InsertGoalUpdate = z.infer<typeof insertGoalUpdateSchema>;

// Issue Updates schemas and types
export const insertIssueUpdateSchema = createInsertSchema(issueUpdates).omit({
  id: true,
  createdAt: true,
});

export type IssueUpdate = typeof issueUpdates.$inferSelect;
export type InsertIssueUpdate = z.infer<typeof insertIssueUpdateSchema>;

// ==================== CRM ACCOUNTS ====================

// Account status enum
export const accountStatusEnum = pgEnum("account_status", ["active", "inactive", "churned", "prospect", "onboarding"]);

// Account tier enum
export const accountTierEnum = pgEnum("account_tier", ["enterprise", "mid_market", "smb", "startup", "free"]);

// Account assignment role enum
export const accountRoleEnum = pgEnum("account_role", ["owner", "collaborator", "observer"]);

// Account note visibility enum
export const accountNoteVisibilityEnum = pgEnum("account_note_visibility", ["private", "team", "company"]);

// Accounts table - CRM accounts linked to company and team
export const accounts = pgTable("accounts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  teamId: varchar("team_id").references(() => teams.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  status: accountStatusEnum("status").default("active"),
  tier: accountTierEnum("tier").default("smb"),
  healthScore: integer("health_score").default(100),
  capacityWeight: integer("capacity_weight").default(1),
  revenue: real("revenue").default(0),
  annualValue: real("annual_value").default(0),
  pipelineAmount: real("pipeline_amount").default(0),
  website: text("website"),
  email: text("email"),
  industry: text("industry"),
  description: text("description"),
  tags: jsonb("tags").default([]),
  nextReviewDate: timestamp("next_review_date"),
  pipefyCardId: text("pipefy_card_id"),
  pipefyPipeId: text("pipefy_pipe_id"),
  intercomCompanyId: text("intercom_company_id"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Account assignments - links users to accounts with roles
export const accountAssignments = pgTable("account_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  accountId: varchar("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  role: accountRoleEnum("role").default("collaborator").notNull(),
  capacityContribution: integer("capacity_contribution").default(1),
  isPrimary: boolean("is_primary").default(false),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueAccountUser: unique().on(table.accountId, table.userId),
}));

// Account notes - CRM-style activity notes
export const accountNotes = pgTable("account_notes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  accountId: varchar("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  authorId: varchar("author_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  content: text("content").notNull(),
  visibility: accountNoteVisibilityEnum("visibility").default("team"),
  isPinned: boolean("is_pinned").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Account relations
export const accountsRelations = relations(accounts, ({ one, many }) => ({
  company: one(companies, {
    fields: [accounts.companyId],
    references: [companies.id],
  }),
  team: one(teams, {
    fields: [accounts.teamId],
    references: [teams.id],
  }),
  assignments: many(accountAssignments),
  notes: many(accountNotes),
}));

export const accountAssignmentsRelations = relations(accountAssignments, ({ one }) => ({
  account: one(accounts, {
    fields: [accountAssignments.accountId],
    references: [accounts.id],
  }),
  user: one(users, {
    fields: [accountAssignments.userId],
    references: [users.id],
  }),
}));

export const accountNotesRelations = relations(accountNotes, ({ one }) => ({
  account: one(accounts, {
    fields: [accountNotes.accountId],
    references: [accounts.id],
  }),
  author: one(users, {
    fields: [accountNotes.authorId],
    references: [users.id],
  }),
}));

// Account Insert Schemas
export const insertAccountSchema = createInsertSchema(accounts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertAccountAssignmentSchema = createInsertSchema(accountAssignments).omit({
  id: true,
  createdAt: true,
});

export const insertAccountNoteSchema = createInsertSchema(accountNotes).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Account Types
export type Account = typeof accounts.$inferSelect;
export type InsertAccount = z.infer<typeof insertAccountSchema>;
export type AccountAssignment = typeof accountAssignments.$inferSelect;
export type InsertAccountAssignment = z.infer<typeof insertAccountAssignmentSchema>;
export type AccountNote = typeof accountNotes.$inferSelect;
export type InsertAccountNote = z.infer<typeof insertAccountNoteSchema>;

// ==================== ACCOUNT SETTINGS ====================

// Custom account statuses - company-level configuration
export const accountCustomStatuses = pgTable("account_custom_statuses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  label: text("label").notNull(),
  color: text("color").notNull().default("gray"),
  sortOrder: integer("sort_order").default(0),
  isDefault: boolean("is_default").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const accountCustomStatusesRelations = relations(accountCustomStatuses, ({ one }) => ({
  company: one(companies, {
    fields: [accountCustomStatuses.companyId],
    references: [companies.id],
  }),
}));

export const insertAccountCustomStatusSchema = createInsertSchema(accountCustomStatuses).omit({
  id: true,
  createdAt: true,
});

export type AccountCustomStatus = typeof accountCustomStatuses.$inferSelect;
export type InsertAccountCustomStatus = z.infer<typeof insertAccountCustomStatusSchema>;

// ==================== PIPEFY INTEGRATION ====================

// Pipefy connections - stores encrypted API tokens and selected pipe
export const pipefyConnections = pgTable("pipefy_connections", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).unique().notNull(),
  encryptedApiToken: text("encrypted_api_token").notNull(),
  selectedPipeId: text("selected_pipe_id"),
  selectedPipeName: text("selected_pipe_name"),
  selectedTeamId: varchar("selected_team_id").references(() => teams.id, { onDelete: "set null" }),
  isConnected: boolean("is_connected").default(true),
  lastSyncAt: timestamp("last_sync_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const pipefyConnectionsRelations = relations(pipefyConnections, ({ one }) => ({
  company: one(companies, {
    fields: [pipefyConnections.companyId],
    references: [companies.id],
  }),
  team: one(teams, {
    fields: [pipefyConnections.selectedTeamId],
    references: [teams.id],
  }),
}));

export const insertPipefyConnectionSchema = createInsertSchema(pipefyConnections).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type PipefyConnection = typeof pipefyConnections.$inferSelect;
export type InsertPipefyConnection = z.infer<typeof insertPipefyConnectionSchema>;

// Pipefy field mappings - maps Pipefy pipe fields to CRM account fields
export const mappingTargetTypeEnum = pgEnum("mapping_target_type", ["standard", "custom", "special"]);
export const specialMappingTypeEnum = pgEnum("special_mapping_type", ["accountManager"]);

export const pipefyFieldMappings = pgTable("pipefy_field_mappings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  connectionId: varchar("connection_id").references(() => pipefyConnections.id, { onDelete: "cascade" }).notNull(),
  pipefyFieldId: text("pipefy_field_id").notNull(),
  pipefyFieldLabel: text("pipefy_field_label").notNull(),
  pipefyFieldType: text("pipefy_field_type"),
  targetType: mappingTargetTypeEnum("target_type").notNull(),
  standardFieldName: text("standard_field_name"),
  customFieldDefinitionId: varchar("custom_field_definition_id"),
  specialMappingType: specialMappingTypeEnum("special_mapping_type"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const pipefyFieldMappingsRelations = relations(pipefyFieldMappings, ({ one }) => ({
  connection: one(pipefyConnections, {
    fields: [pipefyFieldMappings.connectionId],
    references: [pipefyConnections.id],
  }),
}));

export const insertPipefyFieldMappingSchema = createInsertSchema(pipefyFieldMappings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type PipefyFieldMapping = typeof pipefyFieldMappings.$inferSelect;
export type InsertPipefyFieldMapping = z.infer<typeof insertPipefyFieldMappingSchema>;

// Account custom field definitions - schema for custom fields at company level
export const customFieldDataTypeEnum = pgEnum("custom_field_data_type", ["text", "number", "currency", "date", "boolean", "enum"]);

export const accountFieldDefinitions = pgTable("account_field_definitions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  fieldKey: text("field_key").notNull(),
  label: text("label").notNull(),
  dataType: customFieldDataTypeEnum("data_type").notNull(),
  enumOptions: jsonb("enum_options").default([]),
  isRequired: boolean("is_required").default(false),
  createdBy: varchar("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const accountFieldDefinitionsRelations = relations(accountFieldDefinitions, ({ one, many }) => ({
  company: one(companies, {
    fields: [accountFieldDefinitions.companyId],
    references: [companies.id],
  }),
  creator: one(users, {
    fields: [accountFieldDefinitions.createdBy],
    references: [users.id],
  }),
  values: many(accountFieldValues),
}));

export const insertAccountFieldDefinitionSchema = createInsertSchema(accountFieldDefinitions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type AccountFieldDefinition = typeof accountFieldDefinitions.$inferSelect;
export type InsertAccountFieldDefinition = z.infer<typeof insertAccountFieldDefinitionSchema>;

// Account custom field values - actual values for custom fields per account
export const accountFieldValues = pgTable("account_field_values", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  accountId: varchar("account_id").references(() => accounts.id, { onDelete: "cascade" }).notNull(),
  definitionId: varchar("definition_id").references(() => accountFieldDefinitions.id, { onDelete: "cascade" }).notNull(),
  value: jsonb("value"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const accountFieldValuesRelations = relations(accountFieldValues, ({ one }) => ({
  account: one(accounts, {
    fields: [accountFieldValues.accountId],
    references: [accounts.id],
  }),
  definition: one(accountFieldDefinitions, {
    fields: [accountFieldValues.definitionId],
    references: [accountFieldDefinitions.id],
  }),
}));

export const insertAccountFieldValueSchema = createInsertSchema(accountFieldValues).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type AccountFieldValue = typeof accountFieldValues.$inferSelect;
export type InsertAccountFieldValue = z.infer<typeof insertAccountFieldValueSchema>;

// ==================== INTERCOM INTEGRATION ====================

// Intercom connections - stores encrypted API tokens and match configuration
export const intercomConnections = pgTable("intercom_connections", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).unique().notNull(),
  encryptedAccessToken: text("encrypted_access_token").notNull(),
  workspaceId: text("workspace_id"),
  workspaceName: text("workspace_name"),
  selectedTeamId: varchar("selected_team_id").references(() => teams.id, { onDelete: "set null" }),
  matchFieldType: text("match_field_type").default("name"), // 'name', 'email', 'custom'
  matchFieldKey: text("match_field_key"), // for custom field matching
  isConnected: boolean("is_connected").default(true),
  lastSyncAt: timestamp("last_sync_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const intercomConnectionsRelations = relations(intercomConnections, ({ one }) => ({
  company: one(companies, {
    fields: [intercomConnections.companyId],
    references: [companies.id],
  }),
  team: one(teams, {
    fields: [intercomConnections.selectedTeamId],
    references: [teams.id],
  }),
}));

export const insertIntercomConnectionSchema = createInsertSchema(intercomConnections).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type IntercomConnection = typeof intercomConnections.$inferSelect;
export type InsertIntercomConnection = z.infer<typeof insertIntercomConnectionSchema>;

// Intercom field mappings - maps Intercom company fields to CRM account fields
export const intercomFieldMappings = pgTable("intercom_field_mappings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  connectionId: varchar("connection_id").references(() => intercomConnections.id, { onDelete: "cascade" }).notNull(),
  intercomFieldKey: text("intercom_field_key").notNull(),
  intercomFieldLabel: text("intercom_field_label").notNull(),
  intercomFieldType: text("intercom_field_type"),
  targetType: mappingTargetTypeEnum("target_type").notNull(),
  standardFieldName: text("standard_field_name"),
  customFieldDefinitionId: varchar("custom_field_definition_id"),
  specialMappingType: specialMappingTypeEnum("special_mapping_type"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const intercomFieldMappingsRelations = relations(intercomFieldMappings, ({ one }) => ({
  connection: one(intercomConnections, {
    fields: [intercomFieldMappings.connectionId],
    references: [intercomConnections.id],
  }),
}));

export const insertIntercomFieldMappingSchema = createInsertSchema(intercomFieldMappings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type IntercomFieldMapping = typeof intercomFieldMappings.$inferSelect;
export type InsertIntercomFieldMapping = z.infer<typeof insertIntercomFieldMappingSchema>;

// ============================================
// Stock Market Game Tables
// ============================================

export const stockTransactionTypeEnum = pgEnum("stock_transaction_type", ["buy", "sell"]);

// Portfolio for each user in the stock game
export const stockPortfolios = pgTable("stock_portfolios", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  companyId: varchar("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  teamId: varchar("team_id").references(() => teams.id, { onDelete: "cascade" }),
  cashBalance: real("cash_balance").default(25000).notNull(), // Starting with $25,000
  totalValue: real("total_value").default(25000).notNull(), // Cash + holdings value
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Stock holdings in user portfolios
export const stockHoldings = pgTable("stock_holdings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  portfolioId: varchar("portfolio_id").references(() => stockPortfolios.id, { onDelete: "cascade" }).notNull(),
  symbol: text("symbol").notNull(), // Stock ticker symbol (e.g., AAPL)
  companyName: text("company_name"), // Company name
  quantity: integer("quantity").notNull(),
  averageCost: real("average_cost").notNull(), // Average cost basis per share
  currentPrice: real("current_price"), // Last known price
  lastPriceUpdate: timestamp("last_price_update"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Transaction history for audit trail
export const stockTransactions = pgTable("stock_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  portfolioId: varchar("portfolio_id").references(() => stockPortfolios.id, { onDelete: "cascade" }).notNull(),
  symbol: text("symbol").notNull(),
  companyName: text("company_name"),
  transactionType: stockTransactionTypeEnum("transaction_type").notNull(),
  quantity: integer("quantity").notNull(),
  pricePerShare: real("price_per_share").notNull(),
  totalAmount: real("total_amount").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Relations
export const stockPortfoliosRelations = relations(stockPortfolios, ({ one, many }) => ({
  user: one(users, {
    fields: [stockPortfolios.userId],
    references: [users.id],
  }),
  company: one(companies, {
    fields: [stockPortfolios.companyId],
    references: [companies.id],
  }),
  team: one(teams, {
    fields: [stockPortfolios.teamId],
    references: [teams.id],
  }),
  holdings: many(stockHoldings),
  transactions: many(stockTransactions),
}));

export const stockHoldingsRelations = relations(stockHoldings, ({ one }) => ({
  portfolio: one(stockPortfolios, {
    fields: [stockHoldings.portfolioId],
    references: [stockPortfolios.id],
  }),
}));

export const stockTransactionsRelations = relations(stockTransactions, ({ one }) => ({
  portfolio: one(stockPortfolios, {
    fields: [stockTransactions.portfolioId],
    references: [stockPortfolios.id],
  }),
}));

// Insert schemas
export const insertStockPortfolioSchema = createInsertSchema(stockPortfolios).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertStockHoldingSchema = createInsertSchema(stockHoldings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertStockTransactionSchema = createInsertSchema(stockTransactions).omit({
  id: true,
  createdAt: true,
});

// Types
export type StockPortfolio = typeof stockPortfolios.$inferSelect;
export type InsertStockPortfolio = z.infer<typeof insertStockPortfolioSchema>;
export type StockHolding = typeof stockHoldings.$inferSelect;
export type InsertStockHolding = z.infer<typeof insertStockHoldingSchema>;
export type StockTransaction = typeof stockTransactions.$inferSelect;
export type InsertStockTransaction = z.infer<typeof insertStockTransactionSchema>;

// API Keys table
export const apiKeys = pgTable("api_keys", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull(),
  keyPrefix: text("key_prefix").notNull(),
  permissions: text("permissions").array(),
  isActive: boolean("is_active").default(true),
  lastUsedAt: timestamp("last_used_at"),
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  expiresAt: timestamp("expires_at"),
});

export const insertApiKeySchema = createInsertSchema(apiKeys).omit({ id: true, createdAt: true, lastUsedAt: true });

// Types
export type ApiKey = typeof apiKeys.$inferSelect;
export type InsertApiKey = z.infer<typeof insertApiKeySchema>;

// AI Assistant Sessions - tracks open conversational modes (e.g. guided goal updates)
export const aiAssistantSessions = pgTable("ai_assistant_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull().unique(),
  mode: text("mode").notNull(),
  source: text("source").notNull(),
  queue: jsonb("queue").default([]).notNull(),
  cursor: integer("cursor").default(0).notNull(),
  completedGoalIds: jsonb("completed_goal_ids").default([]).notNull(),
  skippedGoalIds: jsonb("skipped_goal_ids").default([]).notNull(),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  lastInteractionAt: timestamp("last_interaction_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

export const insertAiAssistantSessionSchema = createInsertSchema(aiAssistantSessions).omit({
  id: true,
  startedAt: true,
  lastInteractionAt: true,
});
export type AiAssistantSession = typeof aiAssistantSessions.$inferSelect;
export type InsertAiAssistantSession = z.infer<typeof insertAiAssistantSessionSchema>;

// AI Nudges - frequency cap for proactive assistant suggestions
export const aiNudges = pgTable("ai_nudges", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  nudgeType: text("nudge_type").notNull(),
  lastShownAt: timestamp("last_shown_at").defaultNow().notNull(),
}, (t) => ({
  uniqUserNudge: unique().on(t.userId, t.nudgeType),
}));

export const insertAiNudgeSchema = createInsertSchema(aiNudges).omit({
  id: true,
  lastShownAt: true,
});
export type AiNudge = typeof aiNudges.$inferSelect;
export type InsertAiNudge = z.infer<typeof insertAiNudgeSchema>;
