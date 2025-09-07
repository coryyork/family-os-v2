import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, boolean, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Enums
export const userRoleEnum = pgEnum("user_role", ["company_admin", "team_leader", "team_member"]);
export const priorityEnum = pgEnum("priority", ["1", "2", "3", "4", "5"]);
export const goalPriorityEnum = pgEnum("goal_priority", ["company", "team", "personal"]);
export const statusEnum = pgEnum("status", ["on_track", "off_track", "completed", "failed", "archived"]);
export const goalStatusEnum = pgEnum("goal_status", ["not_started", "in_progress", "completed", "on_hold"]);
export const issueStatusEnum = pgEnum("issue_status", ["open", "in_progress", "resolved", "cancelled"]);
export const recurrenceTypeEnum = pgEnum("recurrence_type", ["none", "daily", "weekly", "monthly", "yearly"]);

// Companies table
export const companies = pgTable("companies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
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
  profilePhotoPath: text("profile_photo_path"),
  phoneNumber: text("phone_number"),
  lastLogin: timestamp("last_login"),
  isOnline: boolean("is_online").default(false),
  lastSeen: timestamp("last_seen").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Teams table
export const teams = pgTable("teams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  companyId: varchar("company_id").references(() => companies.id).notNull(),
  leaderId: varchar("leader_id").references(() => users.id),
  qrCode: text("qr_code"),
  isPrivate: boolean("is_private").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Team members junction table
export const teamMembers = pgTable("team_members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
  joinedAt: timestamp("joined_at").defaultNow(),
});

// Goals table
export const goals = pgTable("goals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  progress: integer("progress").default(0),
  startDate: timestamp("start_date"),
  dueDate: timestamp("due_date"),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  assigneeId: varchar("assignee_id").references(() => users.id),
  status: statusEnum("status").default("on_track"),
  priority: goalPriorityEnum("priority").default("personal"),
  archived: boolean("archived").default(false),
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
  dueDate: timestamp("due_date"),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  assigneeId: varchar("assignee_id").references(() => users.id),
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  goalId: varchar("goal_id").references(() => goals.id),
  priority: priorityEnum("priority").default("3"),
  // Recurrence fields
  recurrenceType: recurrenceTypeEnum("recurrence_type").default("none"),
  recurrenceInterval: integer("recurrence_interval").default(1), // every X days/weeks/months
  recurrenceEndDate: timestamp("recurrence_end_date"), // when to stop creating recurring instances
  recurrenceDaysOfWeek: text("recurrence_days_of_week").array(), // for weekly recurrence ["monday", "wednesday", "friday"]
  parentTodoId: varchar("parent_todo_id"), // links recurring instances to their parent
  isRecurringInstance: boolean("is_recurring_instance").default(false), // true if this is a generated instance
  recurrenceStartDate: timestamp("recurrence_start_date"), // original start date for the recurrence
  createdAt: timestamp("created_at").defaultNow(),
});

// Issues table
export const issues = pgTable("issues", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  priority: priorityEnum("priority").default("3"),
  status: issueStatusEnum("status").default("open"),
  archived: boolean("archived").default(false),
  teamId: varchar("team_id").references(() => teams.id).notNull(),
  assigneeId: varchar("assignee_id").references(() => users.id),
  reporterId: varchar("reporter_id").references(() => users.id),
  goalId: varchar("goal_id").references(() => goals.id),
  createdAt: timestamp("created_at").defaultNow(),
});

// Dashboard preferences table  
export const dashboardPreferences = pgTable("dashboard_preferences", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  selectedTeamMemberIds: text("selected_team_member_ids").array().default([]),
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
  relatedEntityId: varchar("related_entity_id"), // ID of the todo, issue, etc.
  relatedEntityType: text("related_entity_type"), // 'todo', 'issue', 'goal', etc.
  createdAt: timestamp("created_at").defaultNow(),
});

// Goal Comments table
export const goalComments = pgTable("goal_comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  goalId: varchar("goal_id").references(() => goals.id).notNull(),
  userId: varchar("user_id").references(() => users.id).notNull(),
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
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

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
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Relations
export const companiesRelations = relations(companies, ({ many }) => ({
  users: many(users),
  teams: many(teams),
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
  parentTodo: one(todos, {
    fields: [todos.parentTodoId],
    references: [todos.id],
    relationName: "recurringInstances",
  }),
  recurringInstances: many(todos, {
    relationName: "recurringInstances",
  }),
  timeEntries: many(timeEntries),
}));

export const issuesRelations = relations(issues, ({ one }) => ({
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

export const insertGoalSchema = createInsertSchema(goals).omit({
  id: true,
  createdAt: true,
}).extend({
  dueDate: z.union([z.string(), z.date()]).optional().nullable().transform(val => {
    if (!val) return null;
    return typeof val === 'string' ? new Date(val) : val;
  }),
});

export const insertTodoSchema = createInsertSchema(todos).omit({
  id: true,
  createdAt: true,
});

export const insertIssueSchema = createInsertSchema(issues).omit({
  id: true,
  createdAt: true,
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

// Types
export type Company = typeof companies.$inferSelect;
export type InsertCompany = z.infer<typeof insertCompanySchema>;
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Team = typeof teams.$inferSelect;
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type TeamMember = typeof teamMembers.$inferSelect;
export type InsertTeamMember = z.infer<typeof insertTeamMemberSchema>;
export type Goal = typeof goals.$inferSelect;
export type InsertGoal = z.infer<typeof insertGoalSchema>;
export type Todo = typeof todos.$inferSelect;
export type InsertTodo = z.infer<typeof insertTodoSchema>;
export type Issue = typeof issues.$inferSelect;
export type InsertIssue = z.infer<typeof insertIssueSchema>;
export type DashboardPreferences = typeof dashboardPreferences.$inferSelect;
export type InsertDashboardPreferences = z.infer<typeof insertDashboardPreferencesSchema>;
export type UserWorldClock = typeof userWorldClocks.$inferSelect;
export type InsertUserWorldClock = z.infer<typeof insertUserWorldClockSchema>;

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

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;

// New table types
export type GoalComment = typeof goalComments.$inferSelect;
export type InsertGoalComment = z.infer<typeof insertGoalCommentSchema>;

export type GoalTodo = typeof goalTodos.$inferSelect;
export type InsertGoalTodo = z.infer<typeof insertGoalTodoSchema>;

export type GoalIssue = typeof goalIssues.$inferSelect;
export type InsertGoalIssue = z.infer<typeof insertGoalIssueSchema>;

export type GoalMilestone = typeof goalMilestones.$inferSelect;
export type InsertGoalMilestone = z.infer<typeof insertGoalMilestoneSchema>;

// Team Activities relations
export const teamActivitiesRelations = relations(teamActivities, ({ one }) => ({
  team: one(teams, {
    fields: [teamActivities.teamId],
    references: [teams.id],
  }),
  user: one(users, {
    fields: [teamActivities.userId],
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
