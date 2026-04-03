import type { Express } from "express";
import express from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { webSocketBroadcaster } from "./websocket-broadcaster";
import multer from 'multer';
import { setupAuth, invalidateUserCache } from "./auth";
import { storage } from "./storage";
import { db } from "./db";
import { eq, and, inArray, ne, desc, sql, or, isNull, gte, lte } from "drizzle-orm";
import { insertTeamSchema, insertGoalSchema, insertTodoSchema, insertIssueSchema, delegateIssueSchema, sendBackIssueSchema, insertCompanySchema, insertUserSchema, insertDashboardPreferencesSchema, insertUserWorldClockSchema, insertTimeEntrySchema, insertScorecardSchema, insertScorecardLineItemSchema, insertScorecardEntrySchema, insertHeadlineSchema, insertGoalFileSchema, insertIssueFileSchema, insertOrgChartSeatSchema, insertOrgChartRoleSchema, updateOrgChartSeatSchema, updateOrgChartRoleSchema, insertAIKnowledgeItemSchema, insertAIKnowledgeFileSchema, insertAISettingsSchema, insertAIConversationSchema, insertMeetingTypeSchema, insertMeetingSchema, insertMeetingSessionSchema, insertMeetingAttendeeSchema, insertVisionMapSchema, visionMaps, visionAnnuals, visionQuarterlies, visionAnnualGoalSlots, visionQuarterlyGoalSlots, insertProcessMapSchema, insertProcessStageSchema, insertRoomSchema, insertRecordingSchema, User, Todo, Issue, issues, teams, meetings, meetingAttendees, meetingSessions, todos, todoComments, todoActivities, goals, goalTeams, goalMilestones, goalTodos, dailyPulseReports, scorecardEntries, scorecardLineItems, timeEntries, processMaps, processStages, teamMembers, aiKnowledgeItems, dashboardPreferences, aiSettings, users, companies, rooms, recordings, todoIceIdeas, peopleAnalyzerEntries, peopleAnalyzerRatings, userCompanies, quizQuestions, peopleAnalyzerReports, quarterlyDiscussions, quarterlyDiscussionFeedback, warGamePlayerCountries, warGameOrders, warGameResourceAwards, warGameTerritoryOwnership, insertTeamTalkCommentSchema, accounts, accountAssignments, accountNotes, scratchPad } from "@shared/schema";
import { createDailyRoom, deleteDailyRoom, getDailyRoom, testDailyApiKey, DailyAPIError, startRecording, stopRecording, getRecording, getRecordingAccessLink, updateDailyRoom, getTranscriptsForRoom, getTranscriptAccessLink, getBatchProcessorAccessLink, listRecordingsForRoom, createMeetingToken, getRoomPresence } from "./daily";
import { z } from "zod";
import { scrypt, randomBytes, timingSafeEqual, createHmac } from "crypto";
import { promisify } from "util";
import * as QRCode from "qrcode";
import { sendInvitationEmail, sendWelcomeEmail, sendRingChallengeEmail, sendTeamAddedEmail, sendGoalVisitorActionEmail, sendBadgeNotificationEmail, sendTeamTalkCommentEmail } from "./email";
import { notifyFollowers } from "./follower-notifications";
import { notifyPublicGoalEvent } from "./public-goal-notifications";
import { milestoneReminderScheduler } from "./milestone-reminder-scheduler";
import { metricReminderScheduler } from "./metric-reminder-scheduler";
import { ringChallengeScheduler } from "./ring-challenge-scheduler";
import { dailyPulseReminderScheduler } from "./daily-pulse-reminder-scheduler";
import { recurringTodoScheduler } from "./recurring-todo-scheduler";
import { evaluateChallengeDay } from "./ring-challenge-evaluator";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { ObjectPermission } from "./objectAcl";
import OpenAI from "openai";
import { getToolDefinitions, executeTool } from "./ai-tools";
import { googleCalendarService } from "./google-calendar-service";
import { registerApiV1Routes } from "./api-v1-routes";
import { handleIncomingSMS, sendSMS } from "./twilio-sms-service";
import { handleVoiceWebSocket } from "./voice-proxy";
import { sessionMiddleware } from "./auth";
import { generateIntegratorReport, getIntegratorSnapshot } from "./integrator-report";
import { 
  parseSendGridInboundParse, 
  extractTokenFromEmail, 
  extractTextContent, 
  createTodoDueDate, 
  sanitizeContent, 
  validateEmailData, 
  verifyInboundParseIP,
  isIPVerificationEnabled,
  getClientIP
} from "./email-inbound";
import { insertInboundEmailEventSchema } from "@shared/schema";
import { 
  generateWalletPass, 
  generateUpdatedPass, 
  isWalletPassConfigured, 
  sendPassUpdateNotification, 
  getPassTypeIdentifier 
} from "./wallet-pass-service";
import { getTeamGoalAnalytics, getGoalAnalysis, generateTeamGoalAISummary, generateGoalAIAnalysis } from "./goal-analytics";
import * as warGameEngine from "./war-game-engine";
import { meetingAssistant } from "./meeting-assistant";
import { liveMeetingSessions, liveTranscriptSegments, aiMeetingSuggestions } from "@shared/schema";

const scryptAsync = promisify(scrypt);

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function comparePasswords(supplied: string, stored: string) {
  const [hashedPassword, salt] = stored.split(".");
  const hashedPasswordBuf = Buffer.from(hashedPassword, "hex");
  const suppliedPasswordBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedPasswordBuf, suppliedPasswordBuf);
}

// HMAC verification for Daily.co webhooks
// Per Daily.co docs: signature = HMAC-SHA256(base64_decode(secret), timestamp + '.' + JSON.stringify(body))
function verifyDailyWebhookSignature(
  rawBody: string | Buffer,
  signature: string | undefined,
  timestamp: string | undefined,
  secret: string
): boolean {
  if (!signature || !timestamp) {
    return false;
  }

  try {
    // Decode the BASE-64 secret
    const secretBuffer = Buffer.from(secret, 'base64');
    
    // The signature is computed as: timestamp + '.' + JSON.stringify(event)
    const signaturePayload = timestamp + '.' + rawBody.toString();
    
    // Compute HMAC-SHA256
    const hmac = createHmac('sha256', secretBuffer);
    const computedSignature = hmac.update(signaturePayload).digest('base64');
    
    // Compare signatures using timing-safe comparison
    const signatureBuffer = Buffer.from(signature, 'base64');
    const computedBuffer = Buffer.from(computedSignature, 'base64');
    
    if (signatureBuffer.length !== computedBuffer.length) {
      return false;
    }
    
    return timingSafeEqual(signatureBuffer, computedBuffer);
  } catch (error) {
    console.error('Error verifying Daily.co webhook signature:', error);
    return false;
  }
}

// Helper function to convert IANA timezone to city name
// Maps common timezones to human-readable city names
function timezoneToCity(timezone: string): string {
  const timezoneMap: Record<string, string> = {
    // North America
    'America/New_York': 'New York',
    'America/Chicago': 'Chicago',
    'America/Denver': 'Denver',
    'America/Los_Angeles': 'Los Angeles',
    'America/Phoenix': 'Phoenix',
    'America/Anchorage': 'Anchorage',
    'America/Toronto': 'Toronto',
    'America/Vancouver': 'Vancouver',
    'America/Montreal': 'Montreal',
    'America/Halifax': 'Halifax',
    'America/Winnipeg': 'Winnipeg',
    'America/Edmonton': 'Edmonton',
    'America/Calgary': 'Calgary',
    'America/Mexico_City': 'Mexico City',
    'America/Tijuana': 'Tijuana',
    'America/Detroit': 'Detroit',
    'America/Indianapolis': 'Indianapolis',
    'America/Boise': 'Boise',
    'America/Juneau': 'Juneau',
    'Pacific/Honolulu': 'Honolulu',
    // Europe
    'Europe/London': 'London',
    'Europe/Paris': 'Paris',
    'Europe/Berlin': 'Berlin',
    'Europe/Amsterdam': 'Amsterdam',
    'Europe/Rome': 'Rome',
    'Europe/Madrid': 'Madrid',
    'Europe/Lisbon': 'Lisbon',
    'Europe/Brussels': 'Brussels',
    'Europe/Vienna': 'Vienna',
    'Europe/Stockholm': 'Stockholm',
    'Europe/Oslo': 'Oslo',
    'Europe/Copenhagen': 'Copenhagen',
    'Europe/Helsinki': 'Helsinki',
    'Europe/Dublin': 'Dublin',
    'Europe/Athens': 'Athens',
    'Europe/Istanbul': 'Istanbul',
    'Europe/Moscow': 'Moscow',
    'Europe/Zurich': 'Zurich',
    'Europe/Warsaw': 'Warsaw',
    'Europe/Prague': 'Prague',
    'Europe/Budapest': 'Budapest',
    // Asia Pacific
    'Asia/Tokyo': 'Tokyo',
    'Asia/Shanghai': 'Shanghai',
    'Asia/Hong_Kong': 'Hong Kong',
    'Asia/Singapore': 'Singapore',
    'Asia/Seoul': 'Seoul',
    'Asia/Taipei': 'Taipei',
    'Asia/Bangkok': 'Bangkok',
    'Asia/Jakarta': 'Jakarta',
    'Asia/Manila': 'Manila',
    'Asia/Kuala_Lumpur': 'Kuala Lumpur',
    'Asia/Ho_Chi_Minh': 'Ho Chi Minh',
    'Asia/Dubai': 'Dubai',
    'Asia/Kolkata': 'Mumbai',
    'Asia/Karachi': 'Karachi',
    'Asia/Dhaka': 'Dhaka',
    'Asia/Jerusalem': 'Jerusalem',
    'Asia/Tel_Aviv': 'Tel Aviv',
    'Australia/Sydney': 'Sydney',
    'Australia/Melbourne': 'Melbourne',
    'Australia/Brisbane': 'Brisbane',
    'Australia/Perth': 'Perth',
    'Australia/Adelaide': 'Adelaide',
    'Pacific/Auckland': 'Auckland',
    'Pacific/Fiji': 'Fiji',
    // South America
    'America/Sao_Paulo': 'São Paulo',
    'America/Buenos_Aires': 'Buenos Aires',
    'America/Lima': 'Lima',
    'America/Santiago': 'Santiago',
    'America/Bogota': 'Bogotá',
    'America/Caracas': 'Caracas',
    // Africa
    'Africa/Johannesburg': 'Johannesburg',
    'Africa/Cairo': 'Cairo',
    'Africa/Lagos': 'Lagos',
    'Africa/Nairobi': 'Nairobi',
    'Africa/Casablanca': 'Casablanca',
  };
  
  // Try direct lookup first
  if (timezoneMap[timezone]) {
    return timezoneMap[timezone];
  }
  
  // Fallback: extract city from timezone string (e.g., "America/New_York" -> "New York")
  const parts = timezone.split('/');
  if (parts.length >= 2) {
    return parts[parts.length - 1].replace(/_/g, ' ');
  }
  
  return timezone;
}

// Helper function to sanitize user objects before sending to clients
// Removes sensitive fields like API keys that should never be exposed
function sanitizeUser<T extends User>(user: T): Omit<T, 'limitlessApiKey'> {
  const { limitlessApiKey, ...sanitizedUser } = user;
  return sanitizedUser;
}

// Helper function to sanitize an array of users
function sanitizeUsers<T extends User>(users: T[]): Omit<T, 'limitlessApiKey'>[] {
  return users.map(sanitizeUser);
}

// Helper function to sanitize objects with nested user objects (like comments/activities)
// Handles null users gracefully (e.g., when user was deleted)
function sanitizeWithUser<T extends { user: User | null }>(item: T): Omit<T, 'user'> & { user: Omit<User, 'limitlessApiKey'> | null } {
  return {
    ...item,
    user: item.user ? sanitizeUser(item.user) : null
  };
}

// Helper function to sanitize arrays of objects with nested user objects
function sanitizeWithUsers<T extends { user: User | null }>(items: T[]): (Omit<T, 'user'> & { user: Omit<User, 'limitlessApiKey'> | null })[] {
  return items.map(sanitizeWithUser);
}

// Helper function to parse @mentions from content and resolve both user and team mentions
// Returns an array of unique user IDs that should be notified
// SECURITY: Only resolves mentions within the specified companyId to prevent cross-tenant leakage
async function parseMentionsToUserIds(
  content: string, 
  companyId: string,
  allowedUserIds?: Set<string> // Optional set to filter which users can be mentioned
): Promise<{ mentionedUserIds: string[]; mentionedTeamIds: string[]; mentionedTeamNames: string[] }> {
  const mentionPattern = /@([a-zA-Z0-9._@\s-]+?)(?=\s|$|[,.!?;:]|@)/g;
  const matches = content.match(mentionPattern) || [];
  const mentionedNames = matches.map((m: string) => m.substring(1).trim());
  
  if (mentionedNames.length === 0) {
    return { mentionedUserIds: [], mentionedTeamIds: [], mentionedTeamNames: [] };
  }
  
  const mentionedUserIds: string[] = [];
  const mentionedTeamIds: string[] = [];
  const mentionedTeamNames: string[] = [];
  
  // First check for team mentions (teams in the company only - enforced by getTeamsByNames)
  const teams = await storage.getTeamsByNames(mentionedNames, companyId);
  const teamNamesSet = new Set(teams.map(t => t.name.toLowerCase()));
  
  for (const team of teams) {
    if (!mentionedTeamIds.includes(team.id)) {
      mentionedTeamIds.push(team.id);
      mentionedTeamNames.push(team.name);
      
      // Get all team members and add them to mentionedUserIds
      // SECURITY: Filter members to only include those in the same company
      const teamMembers = await storage.getTeamMembers(team.id);
      for (const member of teamMembers) {
        // Only notify users in the same company (cross-tenant protection)
        if (member.companyId !== companyId) {
          continue;
        }
        
        if (!mentionedUserIds.includes(member.id)) {
          // If allowedUserIds is provided, only include users in that set
          if (!allowedUserIds || allowedUserIds.has(member.id)) {
            mentionedUserIds.push(member.id);
          }
        }
      }
    }
  }
  
  // Filter out names that matched teams, then check for user mentions
  const userMentionNames = mentionedNames.filter(name => !teamNamesSet.has(name.toLowerCase()));
  
  if (userMentionNames.length > 0) {
    const mentionedUsers = await storage.getUsersByUsernames(userMentionNames);
    
    for (const user of mentionedUsers) {
      // SECURITY: Only notify users in the same company
      if (user.companyId !== companyId) {
        continue;
      }
      
      if (!mentionedUserIds.includes(user.id)) {
        // If allowedUserIds is provided, only include users in that set
        if (!allowedUserIds || allowedUserIds.has(user.id)) {
          mentionedUserIds.push(user.id);
        }
      }
    }
  }
  
  return { mentionedUserIds, mentionedTeamIds, mentionedTeamNames };
}

export function registerRoutes(app: Express): Server {
  // Configure multer for handling multipart/form-data from SendGrid
  const upload = multer({ 
    limits: { 
      fileSize: 10 * 1024 * 1024, // 10MB limit
      fieldSize: 1024 * 1024,     // 1MB per field
      fields: 50                  // Max 50 fields
    }
  });
  
  // Setup authentication routes
  setupAuth(app);

  // Register public API v1 routes (API key authenticated)
  registerApiV1Routes(app);

  // Health check endpoint for deployment readiness verification
  app.get("/health", (req, res) => {
    res.status(200).json({ 
      status: "healthy", 
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || "development"
    });
  });

  // Dedicated readiness endpoint for deployment systems
  app.get("/ready", (req, res) => {
    res.status(200).json({ 
      status: "ready",
      timestamp: new Date().toISOString(),
      server: "ready"
    });
  });

  app.get("/api/config/google-maps-key", (_req: any, res: any) => {
    const key = process.env.GOOGLE_MAPS_API_KEY;
    if (!key) {
      return res.status(500).json({ message: "Google Maps API key is not configured" });
    }
    res.json({ apiKey: key });
  });


  // Middleware to ensure user is authenticated
  const requireAuth = (req: any, res: any, next: any) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Authentication required" });
    }
    next();
  };

  // SECURITY: Authorization helpers to prevent cross-tenant data access
  async function checkUserAccessToTeam(userId: string, teamId: string, userCompanyId: string): Promise<boolean> {
    try {
      // First check if team belongs to user's company
      const team = await storage.getTeam(teamId);
      if (!team || team.companyId !== userCompanyId) {
        return false;
      }
      
      // For personal spaces, allow access if user is the leader/owner
      if (team.isPersonalSpace && team.leaderId === userId) {
        return true;
      }
      
      // Then check if user is a member of the team
      const userTeams = await storage.getUserTeams(userId);
      return userTeams.some(userTeam => userTeam.id === teamId);
    } catch (error) {
      console.error('Error checking team access:', error);
      return false;
    }
  }

  // Check if a user can access an issue, accounting for delegation.
  // Uses the lenient checkPrivateTeamAccess logic (non-private teams open to all company users).
  // For delegated issues, also grants access via the original (delegatedFrom) team so the sender
  // can still view issue details after they've sent it.
  async function checkIssueAccess(userId: string, issue: { teamId: string; isDelegated?: boolean | null; delegatedFromTeamId?: string | null }, userCompanyId: string): Promise<boolean> {
    const currentTeamAccess = await checkPrivateTeamAccess(userId, issue.teamId, userCompanyId);
    if (currentTeamAccess.allowed) return true;

    if (issue.isDelegated && issue.delegatedFromTeamId) {
      const originalTeamAccess = await checkPrivateTeamAccess(userId, issue.delegatedFromTeamId, userCompanyId);
      if (originalTeamAccess.allowed) return true;
    }

    return false;
  }

  // PRIVACY: Check if user can access a private team (must be a member)
  // For non-private teams, allows access to all company users
  // For private teams, only allows access to members
  async function checkPrivateTeamAccess(userId: string, teamId: string, userCompanyId: string): Promise<{ allowed: boolean; reason?: string }> {
    try {
      const team = await storage.getTeam(teamId);
      if (!team) {
        return { allowed: false, reason: "Team not found" };
      }
      
      // Verify user belongs to the team's company (supports multi-org users).
      // Uses userCompanies table so non-primary org memberships are correctly resolved.
      const belongsToTeamCompany = await storage.isUserInCompany(userId, team.companyId);
      if (!belongsToTeamCompany) {
        return { allowed: false, reason: "Access denied" };
      }

      // PERSONAL SPACES: Only the owner (leaderId) can access - no exceptions
      // Even company admins and super admins cannot access someone else's personal space
      if (team.isPersonalSpace) {
        if (team.leaderId !== userId) {
          return { allowed: false, reason: "Access denied. This is a personal private space." };
        }
        return { allowed: true };
      }
      
      // For non-private teams, allow all members of the team's company
      if (!team.isPrivate) {
        return { allowed: true };
      }
      
      // For private teams (not personal spaces), only allow team members.
      // Use team.companyId (not session userCompanyId) so multi-org users can access
      // private teams in non-primary orgs they also belong to.
      const userTeams = await storage.getUserTeams(userId, team.companyId);
      const isMember = userTeams.some(userTeam => userTeam.id === teamId);
      
      if (!isMember) {
        return { allowed: false, reason: "Access denied. This is a private team space." };
      }
      
      return { allowed: true };
    } catch (error) {
      console.error('Error checking private team access:', error);
      return { allowed: false, reason: "Access check failed" };
    }
  }

  async function checkUserAccessToMeeting(userId: string, meetingId: string, userCompanyId: string): Promise<boolean> {
    try {
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return false;
      }
      
      // CRITICAL: First ensure meeting's team belongs to user's company
      const team = await storage.getTeam(meeting.teamId);
      if (!team || team.companyId !== userCompanyId) {
        return false;
      }
      
      // Check if user has access to the meeting's team
      const hasTeamAccess = await checkUserAccessToTeam(userId, meeting.teamId, userCompanyId);
      if (hasTeamAccess) {
        return true;
      }
      
      // Check if user is an attendee of the meeting (only if team is in same company)
      const attendees = await storage.getMeetingAttendees(meetingId);
      return attendees.some(attendee => attendee.userId === userId);
    } catch (error) {
      console.error('Error checking meeting access:', error);
      return false;
    }
  }

  // EDIT PERMISSION: Check if user can EDIT a goal (must be a MEMBER of at least one of its teams)
  // This is stricter than view access - even if a goal is in a public team, only members can edit
  async function checkUserCanEditGoal(userId: string, goalId: string, userCompanyId: string): Promise<{ allowed: boolean; reason?: string }> {
    try {
      // First verify company-level access using getGoalWithDetails
      const verifiedGoal = await storage.getGoalWithDetails(goalId, userCompanyId);
      if (!verifiedGoal) {
        return { allowed: false, reason: "Goal not found or access denied" };
      }

      // Get the goal's teams
      const goalTeams = verifiedGoal.teams || [];
      
      // If goal has no teams (e.g., personal goal), only the assignee can edit
      if (goalTeams.length === 0) {
        if (verifiedGoal.assigneeId === userId) {
          return { allowed: true };
        }
        return { allowed: false, reason: "Only the goal assignee can edit this goal." };
      }

      // Get user's teams in this company
      const userTeams = await storage.getUserTeams(userId, userCompanyId);
      const userTeamIds = userTeams.map(t => t.id);

      // Check if user is a MEMBER of at least one of the goal's teams
      // Unlike view access, this requires actual membership - not just public team access
      for (const team of goalTeams) {
        if (userTeamIds.includes(team.id)) {
          return { allowed: true };
        }
      }

      // User is not a member of any of the goal's teams
      return { allowed: false, reason: "You can only edit goals for teams you're a member of." };
    } catch (error) {
      console.error('Error checking goal edit permission:', error);
      return { allowed: false, reason: "Permission check failed" };
    }
  }

  // PRIVACY: Check if user can access a goal (must have access to at least one of its teams)
  // For goals with private teams or personal spaces, verifies membership
  async function checkUserAccessToGoal(userId: string, goalId: string, userCompanyId: string): Promise<{ allowed: boolean; reason?: string }> {
    try {
      // First verify company-level access using getGoalWithDetails
      const verifiedGoal = await storage.getGoalWithDetails(goalId, userCompanyId);
      if (!verifiedGoal) {
        return { allowed: false, reason: "Goal not found or access denied" };
      }

      // Get the goal's teams
      const goalTeams = verifiedGoal.teams || [];
      
      // If goal has no teams (e.g., personal goal), only the assignee can access
      if (goalTeams.length === 0) {
        if (verifiedGoal.assigneeId === userId) {
          return { allowed: true };
        }
        // For teamless goals, deny access to non-assignees for privacy
        return { allowed: false, reason: "Access denied. Only the goal assignee can access this goal." };
      }

      // Check if user has access to at least one of the goal's teams
      // checkPrivateTeamAccess internally fetches team details and checks isPrivate/isPersonalSpace
      for (const team of goalTeams) {
        const teamAccess = await checkPrivateTeamAccess(userId, team.id, userCompanyId);
        if (teamAccess.allowed) {
          return { allowed: true };
        }
      }

      // User doesn't have access to any of the goal's teams
      return { allowed: false, reason: "Access denied. You don't have access to this goal's teams." };
    } catch (error) {
      console.error('Error checking goal access:', error);
      return { allowed: false, reason: "Access check failed" };
    }
  }

  // SECURITY: Centralized middleware for meeting authorization
  async function loadMeetingAndAuthorize(req: any, res: any, next: any) {
    try {
      const meetingId = req.params.id || req.params.meetingId;
      if (!meetingId) {
        return res.status(400).json({ message: "Meeting ID is required" });
      }

      const userId = req.user?.id;
      const userCompanyId = req.user?.companyId;
      
      if (!userId || !userCompanyId) {
        return res.status(401).json({ message: "Authentication required" });
      }

      // Check authorization with company boundary enforcement
      const hasAccess = await checkUserAccessToMeeting(userId, meetingId, userCompanyId);
      if (!hasAccess) {
        return res.status(403).json({ 
          message: "Access denied. You can only access meetings within your company." 
        });
      }

      // Load the meeting for use in the route handler
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }

      req.meeting = meeting;
      next();
    } catch (error) {
      console.error('Authorization error:', error);
      res.status(500).json({ message: "Authorization check failed" });
    }
  }

  // SECURITY: Middleware for session authorization (resolves session -> meeting)
  async function loadSessionAndAuthorize(req: any, res: any, next: any) {
    try {
      const sessionId = req.params.sessionId;
      if (!sessionId) {
        return res.status(400).json({ message: "Session ID is required" });
      }

      const session = await storage.getMeetingSession(sessionId);
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }

      const userId = req.user?.id;
      const userCompanyId = req.user?.companyId;
      
      if (!userId || !userCompanyId) {
        return res.status(401).json({ message: "Authentication required" });
      }

      // Check meeting access (which enforces company boundaries)
      const hasAccess = await checkUserAccessToMeeting(userId, session.meetingId, userCompanyId);
      if (!hasAccess) {
        return res.status(403).json({ 
          message: "Access denied. You can only access sessions within your company." 
        });
      }

      req.session = session;
      next();
    } catch (error) {
      console.error('Session authorization error:', error);
      res.status(500).json({ message: "Session authorization check failed" });
    }
  }

  // SECURITY: Middleware for attendee authorization (resolves attendee -> meeting)
  async function loadAttendeeAndAuthorize(req: any, res: any, next: any) {
    try {
      const attendeeId = req.params.attendeeId;
      if (!attendeeId) {
        return res.status(400).json({ message: "Attendee ID is required" });
      }

      const attendee = await storage.getMeetingAttendee(attendeeId);
      if (!attendee) {
        return res.status(404).json({ message: "Attendee not found" });
      }

      const userId = req.user?.id;
      const userCompanyId = req.user?.companyId;
      
      if (!userId || !userCompanyId) {
        return res.status(401).json({ message: "Authentication required" });
      }

      // Check meeting access (which enforces company boundaries)
      const hasAccess = await checkUserAccessToMeeting(userId, attendee.meetingId, userCompanyId);
      if (!hasAccess) {
        return res.status(403).json({ 
          message: "Access denied. You can only access attendees within your company." 
        });
      }

      req.attendee = attendee;
      next();
    } catch (error) {
      console.error('Attendee authorization error:', error);
      res.status(500).json({ message: "Attendee authorization check failed" });
    }
  }

  // SECURITY: State transition validation helpers
  function validateMeetingStateTransition(currentStatus: string, targetStatus: string, action: string): { valid: boolean; error?: string } {
    const validTransitions: Record<string, string[]> = {
      'start': ['scheduled'],
      'pause': ['in_progress'],
      'resume': ['paused'],
      'complete': ['in_progress', 'paused'], // Only complete meetings that were actually started
      'cancel': ['scheduled', 'in_progress', 'paused']
    };
    
    const allowedFromStates = validTransitions[action];
    if (!allowedFromStates || !allowedFromStates.includes(currentStatus)) {
      return {
        valid: false,
        error: `Cannot ${action} meeting from '${currentStatus}' status. Valid states: ${allowedFromStates?.join(', ') || 'none'}`
      };
    }
    
    return { valid: true };
  }

  // Dashboard stats
  app.get("/api/dashboard/stats/:teamId", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      if (teamId === "ALL") {
        // For company admins requesting ALL teams data
        const stats = await storage.getDashboardStatsForAllTeams(userId);
        res.json(stats);
      } else {
        // PRIVACY: Check access for private teams
        const accessCheck = await checkPrivateTeamAccess(userId, teamId, userCompanyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ message: accessCheck.reason || "Access denied" });
        }
        
        const stats = await storage.getDashboardStats(teamId);
        res.json(stats);
      }
    } catch (error) {
      next(error);
    }
  });

  // Companies
  app.post("/api/companies", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertCompanySchema.parse(req.body);
      const company = await storage.createCompany(validatedData);
      res.status(201).json(company);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/companies", requireAuth, async (req, res, next) => {
    try {
      // Get companies from user_companies junction table
      const userCompanyLinks = await storage.getUserCompanyLinks(req.user!.id);
      
      // If user has no linked companies, also check their current companyId (for backward compatibility)
      // and create the link if needed
      if (userCompanyLinks.length === 0 && req.user!.companyId) {
        await storage.addUserToCompany(req.user!.id, req.user!.companyId, req.user!.role || "team_member", true);
        const updatedLinks = await storage.getUserCompanyLinks(req.user!.id);
        const companies = updatedLinks.map(l => l.company);
        return res.json(companies);
      }
      
      const companies = userCompanyLinks.map(l => l.company);
      res.json(companies);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/switch-company", requireAuth, async (req, res, next) => {
    try {
      const { companyId } = req.body;
      const userId = req.user!.id;
      
      // Verify user has access to this company via user_companies table
      const hasAccess = await storage.isUserInCompany(userId, companyId);
      
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this company" });
      }
      
      // Get the user's role in this company
      const userCompanyLinks = await storage.getUserCompanyLinks(userId);
      const companyLink = userCompanyLinks.find(l => l.company.id === companyId);
      
      // Update user's current company and role
      await storage.updateUser(userId, { 
        companyId,
        role: companyLink?.role as "company_admin" | "team_leader" | "team_member" || "team_member"
      });
      invalidateUserCache(userId);
      
      // Get updated user data
      const updatedUser = await storage.getUser(userId);
      res.json(updatedUser);
    } catch (error) {
      next(error);
    }
  });

  // Create a new organization/account for the current user
  app.post("/api/create-organization", requireAuth, async (req, res, next) => {
    try {
      const { name } = req.body;
      const userId = req.user!.id;
      
      if (!name || name.trim().length === 0) {
        return res.status(400).json({ message: "Organization name is required" });
      }
      
      // Check if company with same name exists
      const existingCompanies = await storage.getAllCompanies();
      const exists = existingCompanies.some(c => c.name.toLowerCase() === name.toLowerCase());
      
      if (exists) {
        return res.status(400).json({ message: "An organization with this name already exists" });
      }
      
      // Create the new company
      const company = await storage.createCompany({ name: name.trim() });
      
      // Link the current user to this new company as owner/admin
      await storage.addUserToCompany(userId, company.id, "company_admin", true);
      
      // Create a private team for the user in the new organization
      const privateTeam = await storage.createTeam({
        name: `${req.user!.name}'s Private Space`,
        description: `Private workspace for ${req.user!.name}`,
        companyId: company.id,
        leaderId: userId,
        isPrivate: true,
        isPersonalSpace: true,
      });

      // Add the user to their private team
      await storage.addTeamMember({
        teamId: privateTeam.id,
        userId: userId,
      });
      
      // Switch user to the new company
      await storage.updateUser(userId, { 
        companyId: company.id,
        role: "company_admin"
      });
      invalidateUserCache(userId);
      
      // Get updated user data
      const updatedUser = await storage.getUser(userId);
      
      res.status(201).json({ 
        company, 
        user: updatedUser,
        message: "Organization created successfully" 
      });
    } catch (error) {
      next(error);
    }
  });

  // Get organization settings (timezone, etc.) - only for company admins
  app.get("/api/organization/settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Re-verify user membership in this company via user_companies junction table
      // This protects against session manipulation attacks
      const hasAccess = await storage.isUserInCompany(userId, companyId);
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this organization" });
      }
      
      // Only company admins can view organization settings
      // Re-fetch the user's role from user_companies to ensure it's current
      const userCompanyLinks = await storage.getUserCompanyLinks(userId);
      const companyLink = userCompanyLinks.find(l => l.company.id === companyId);
      
      if (!companyLink || companyLink.role !== "company_admin") {
        return res.status(403).json({ message: "Only company admins can view organization settings" });
      }
      
      const company = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
      
      if (company.length === 0) {
        return res.status(404).json({ message: "Company not found" });
      }
      
      res.json({
        id: company[0].id,
        name: company[0].name,
        timezone: company[0].timezone || "America/New_York",
      });
    } catch (error) {
      next(error);
    }
  });

  // Update organization settings - only for company admins
  app.patch("/api/organization/settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Re-verify user membership in this company via user_companies junction table
      // This protects against session manipulation attacks
      const hasAccess = await storage.isUserInCompany(userId, companyId);
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this organization" });
      }
      
      // Only company admins can update organization settings
      // Re-fetch the user's role from user_companies to ensure it's current
      const userCompanyLinks = await storage.getUserCompanyLinks(userId);
      const companyLink = userCompanyLinks.find(l => l.company.id === companyId);
      
      if (!companyLink || companyLink.role !== "company_admin") {
        return res.status(403).json({ message: "Only company admins can update organization settings" });
      }
      
      const { timezone } = req.body;
      
      if (timezone) {
        // Validate timezone is a valid IANA timezone
        try {
          Intl.DateTimeFormat(undefined, { timeZone: timezone });
        } catch (e) {
          return res.status(400).json({ message: "Invalid timezone" });
        }
      }
      
      await db.update(companies)
        .set({ timezone })
        .where(eq(companies.id, companyId));
      
      const updatedCompany = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
      
      res.json({
        id: updatedCompany[0].id,
        name: updatedCompany[0].name,
        timezone: updatedCompany[0].timezone || "America/New_York",
      });
    } catch (error) {
      next(error);
    }
  });

  // Get mission, vision, and core values for user's company
  app.get("/api/mission-vision-values", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify user membership in this company
      const hasAccess = await storage.isUserInCompany(userId, companyId);
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this organization" });
      }
      
      const company = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
      
      if (company.length === 0) {
        return res.status(404).json({ message: "Company not found" });
      }
      
      res.json({
        id: company[0].id,
        companyId: company[0].id,
        mission: company[0].mission,
        vision: company[0].vision,
        coreValues: company[0].coreValues || [],
        coreFocusPurpose: company[0].coreFocusPurpose,
        coreFocusNiche: company[0].coreFocusNiche,
        coreTarget: company[0].coreTarget,
        targetMarket: company[0].targetMarket,
        threeUniques: company[0].threeUniques,
        provenProcess: company[0].provenProcess,
        guarantee: company[0].guarantee,
      });
    } catch (error) {
      next(error);
    }
  });

  // Update mission, vision, and core values - only for company admins
  app.patch("/api/mission-vision-values", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify user membership in this company
      const hasAccess = await storage.isUserInCompany(userId, companyId);
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this organization" });
      }
      
      // Only company admins can update mission/vision/values
      const userCompanyLinks = await storage.getUserCompanyLinks(userId);
      const companyLink = userCompanyLinks.find(l => l.company.id === companyId);
      
      if (!companyLink || companyLink.role !== "company_admin") {
        return res.status(403).json({ message: "Only company admins can update mission, vision, and values" });
      }
      
      const { mission, vision, coreValues, coreFocusPurpose, coreFocusNiche, coreTarget, targetMarket, threeUniques, provenProcess, guarantee } = req.body;
      
      const updateData: Record<string, any> = {};
      if (mission !== undefined) updateData.mission = mission;
      if (vision !== undefined) updateData.vision = vision;
      if (coreValues !== undefined) updateData.coreValues = coreValues;
      if (coreFocusPurpose !== undefined) updateData.coreFocusPurpose = coreFocusPurpose;
      if (coreFocusNiche !== undefined) updateData.coreFocusNiche = coreFocusNiche;
      if (coreTarget !== undefined) updateData.coreTarget = coreTarget;
      if (targetMarket !== undefined) updateData.targetMarket = targetMarket;
      if (threeUniques !== undefined) updateData.threeUniques = threeUniques;
      if (provenProcess !== undefined) updateData.provenProcess = provenProcess;
      if (guarantee !== undefined) updateData.guarantee = guarantee;
      
      await db.update(companies)
        .set(updateData)
        .where(eq(companies.id, companyId));
      
      const updatedCompany = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
      
      res.json({
        id: updatedCompany[0].id,
        companyId: updatedCompany[0].id,
        mission: updatedCompany[0].mission,
        vision: updatedCompany[0].vision,
        coreValues: updatedCompany[0].coreValues || [],
        coreFocusPurpose: updatedCompany[0].coreFocusPurpose,
        coreFocusNiche: updatedCompany[0].coreFocusNiche,
        coreTarget: updatedCompany[0].coreTarget,
        targetMarket: updatedCompany[0].targetMarket,
        threeUniques: updatedCompany[0].threeUniques,
        provenProcess: updatedCompany[0].provenProcess,
        guarantee: updatedCompany[0].guarantee,
      });
    } catch (error) {
      next(error);
    }
  });

  // ==========================================
  // Onboarding Status API
  // ==========================================

  // Get onboarding status for company admins - checks completion of each setup step
  app.get("/api/onboarding/status", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const userRole = req.user!.role;
      
      // Verify user membership in this company
      const hasAccess = await storage.isUserInCompany(userId, companyId);
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this organization" });
      }
      
      // Get company data for mission/vision/values check
      const [company] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
      if (!company) {
        return res.status(404).json({ message: "Company not found" });
      }
      
      // Check each onboarding step
      const steps = [];
      
      // Step 1: Mission/Vision/Values
      const hasMission = !!company.mission && company.mission.trim().length > 0;
      const hasVision = !!company.vision && company.vision.trim().length > 0;
      const hasCoreValues = Array.isArray(company.coreValues) && company.coreValues.length > 0;
      steps.push({
        id: "mission-vision-values",
        step: 1,
        title: "Define Mission, Vision & Values",
        description: "Set your organization's purpose, direction, and core values",
        completed: hasMission && hasVision && hasCoreValues,
        route: "/mission-vision-values",
        icon: "Target"
      });
      
      // Step 2: AI Assistant Setup (Knowledge Items)
      const knowledgeItems = await storage.listKnowledgeItems({ companyId });
      steps.push({
        id: "ai-assistant",
        step: 2,
        title: "Set Up AI Assistant",
        description: "Add knowledge to train your AI assistant",
        completed: knowledgeItems.length > 0,
        route: "/settings/ai",
        icon: "Bot"
      });
      
      // Step 3: Create Team & Add Teammates
      const companyTeams = await storage.getTeamsByCompany(companyId, userId);
      let hasTeamWithMembers = false;
      for (const team of companyTeams) {
        const members = await storage.getTeamMembers(team.id);
        if (members.length > 1) { // More than just the creator
          hasTeamWithMembers = true;
          break;
        }
      }
      steps.push({
        id: "create-team",
        step: 3,
        title: "Create Team & Add Teammates",
        description: "Set up your first team and invite colleagues",
        completed: companyTeams.length > 0 && hasTeamWithMembers,
        route: "/teams",
        icon: "Users"
      });
      
      // Step 4: Accountability Chart (Org Chart)
      const orgChartSeats = await storage.getOrgChartSeatsByCompany(companyId);
      steps.push({
        id: "accountability-chart",
        step: 4,
        title: "Build Accountability Chart",
        description: "Define roles and reporting structure",
        completed: orgChartSeats.length > 0,
        route: "/accountability-chart",
        icon: "Network"
      });
      
      // Step 5: 3-Year Vision / 1-Year Plan
      const visionMapsData = await storage.getVisionMaps(companyId);
      steps.push({
        id: "vision-plan",
        step: 5,
        title: "Set Vision & Goals",
        description: "Create your 3-year vision and 1-year plan",
        completed: visionMapsData.length > 0,
        route: "/vision-map",
        icon: "Compass"
      });
      
      // Step 6: Add Goals
      // Query goals through goalTeams joined with teams filtered by companyId
      const companyGoals = await db
        .selectDistinct({ goalId: goalTeams.goalId })
        .from(goalTeams)
        .innerJoin(teams, eq(goalTeams.teamId, teams.id))
        .where(eq(teams.companyId, companyId));
      steps.push({
        id: "add-goals",
        step: 6,
        title: "Add Goals",
        description: "Set quarterly and annual goals for your teams",
        completed: companyGoals.length > 0,
        route: "/goals",
        icon: "Flag"
      });
      
      // Step 7: Process Map
      const processMapsData = await storage.getAllProcessMapsByCompany(companyId);
      steps.push({
        id: "process-map",
        step: 7,
        title: "Create Process Map",
        description: "Document your core business processes",
        completed: processMapsData.length > 0,
        route: "/process-maps",
        icon: "GitBranch"
      });
      
      // Step 8: Scorecard
      const scorecardItems = await storage.getCompanyScorecardLineItemsWithLatestEntries(companyId);
      steps.push({
        id: "scorecard",
        step: 8,
        title: "Set Up Scorecard",
        description: "Define key metrics to track weekly",
        completed: scorecardItems.length > 0,
        route: "/scorecards",
        icon: "BarChart3"
      });
      
      // Step 9: First Weekly Meeting
      // Query meetings with status='completed' for teams in the company
      const completedMeetings = await db
        .select({ meetingId: meetings.id })
        .from(meetings)
        .innerJoin(teams, eq(meetings.teamId, teams.id))
        .where(and(
          eq(teams.companyId, companyId),
          eq(meetings.status, "completed")
        ))
        .limit(1);
      steps.push({
        id: "first-meeting",
        step: 9,
        title: "Run First Meeting",
        description: "Complete your first weekly team meeting",
        completed: completedMeetings.length > 0,
        route: "/meetings",
        icon: "Calendar"
      });
      
      // Step 10: SMS Assistant Setup (user phone number)
      const [currentUser] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      const hasPhoneNumber = !!currentUser?.phoneNumber && currentUser.phoneNumber.trim().length > 0;
      steps.push({
        id: "sms-assistant",
        step: 10,
        title: "Set Up SMS Assistant",
        description: "Add your phone number and save Zero's contact to text the AI assistant",
        completed: hasPhoneNumber,
        route: "/settings",
        icon: "MessageSquare"
      });
      
      // Calculate overall progress
      const completedCount = steps.filter(s => s.completed).length;
      const totalSteps = steps.length;
      const progressPercent = Math.round((completedCount / totalSteps) * 100);
      const isFullyCompleted = completedCount === totalSteps;
      
      // Check if user has dismissed onboarding for this company
      const [userCompanyLink] = await db.select()
        .from(userCompanies)
        .where(and(
          eq(userCompanies.userId, userId),
          eq(userCompanies.companyId, companyId)
        ))
        .limit(1);
      
      const isDismissed = !!userCompanyLink?.onboardingDismissedAt;
      
      res.json({
        steps,
        progress: {
          completed: completedCount,
          total: totalSteps,
          percent: progressPercent
        },
        isFullyCompleted,
        isDismissed,
        isCompanyAdmin: userRole === "company_admin"
      });
    } catch (error) {
      next(error);
    }
  });

  // Dismiss onboarding wizard for this user/company
  app.post("/api/onboarding/dismiss", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify user membership in this company
      const hasAccess = await storage.isUserInCompany(userId, companyId);
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this organization" });
      }
      
      // Update the user_companies record to set onboardingDismissedAt
      await db.update(userCompanies)
        .set({ onboardingDismissedAt: new Date() })
        .where(and(
          eq(userCompanies.userId, userId),
          eq(userCompanies.companyId, companyId)
        ));
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Reset onboarding dismissed state (to show wizard again)
  app.post("/api/onboarding/reset", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify user membership in this company
      const hasAccess = await storage.isUserInCompany(userId, companyId);
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this organization" });
      }
      
      // Clear the onboardingDismissedAt timestamp
      await db.update(userCompanies)
        .set({ onboardingDismissedAt: null })
        .where(and(
          eq(userCompanies.userId, userId),
          eq(userCompanies.companyId, companyId)
        ));
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // ==========================================
  // People Analyzer API
  // ==========================================

  // Get all people analyzer entries created by the current user
  app.get("/api/people-analyzer", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Only show entries created by this user (privacy filtering)
      const entries = await db.select()
        .from(peopleAnalyzerEntries)
        .where(and(
          eq(peopleAnalyzerEntries.companyId, companyId),
          eq(peopleAnalyzerEntries.createdBy, userId)
        ))
        .orderBy(peopleAnalyzerEntries.name);
      
      // Get ratings for all entries
      const entryIds = entries.map(e => e.id);
      const ratings = entryIds.length > 0 
        ? await db.select()
            .from(peopleAnalyzerRatings)
            .where(inArray(peopleAnalyzerRatings.entryId, entryIds))
        : [];
      
      // Combine entries with their ratings
      const entriesWithRatings = entries.map(entry => ({
        ...entry,
        ratings: ratings.filter(r => r.entryId === entry.id),
      }));
      
      res.json(entriesWithRatings);
    } catch (error) {
      next(error);
    }
  });

  // Add a new person to the people analyzer
  app.post("/api/people-analyzer", requireAuth, async (req, res, next) => {
    try {
      const currentUserId = req.user!.id;
      const companyId = req.user!.companyId;
      const { name, position, userId } = req.body;
      
      if (!name || typeof name !== "string") {
        return res.status(400).json({ message: "Name is required" });
      }
      
      const [newEntry] = await db.insert(peopleAnalyzerEntries)
        .values({
          companyId,
          createdBy: currentUserId,
          userId: userId || null,
          name: name.trim(),
          position: position?.trim() || null,
        })
        .returning();
      
      res.status(201).json({ ...newEntry, ratings: [] });
    } catch (error) {
      next(error);
    }
  });

  // Update rating for a person
  app.patch("/api/people-analyzer/:entryId/rating", requireAuth, async (req, res, next) => {
    try {
      const { entryId } = req.params;
      const { valueKey, rating } = req.body;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify entry belongs to user (createdBy check for privacy)
      const [entry] = await db.select()
        .from(peopleAnalyzerEntries)
        .where(and(
          eq(peopleAnalyzerEntries.id, entryId),
          eq(peopleAnalyzerEntries.companyId, companyId),
          eq(peopleAnalyzerEntries.createdBy, userId)
        ))
        .limit(1);
      
      if (!entry) {
        return res.status(404).json({ message: "Entry not found" });
      }
      
      if (!valueKey || typeof valueKey !== "string") {
        return res.status(400).json({ message: "valueKey is required" });
      }
      
      // Upsert the rating
      if (rating === null) {
        // Delete the rating if set to null
        await db.delete(peopleAnalyzerRatings)
          .where(and(
            eq(peopleAnalyzerRatings.entryId, entryId),
            eq(peopleAnalyzerRatings.valueKey, valueKey)
          ));
      } else {
        // Upsert the rating
        await db.insert(peopleAnalyzerRatings)
          .values({
            entryId,
            valueKey,
            rating,
          })
          .onConflictDoUpdate({
            target: [peopleAnalyzerRatings.entryId, peopleAnalyzerRatings.valueKey],
            set: { rating, updatedAt: new Date() },
          });
      }
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Update action (keep/coach/change) for a person
  app.patch("/api/people-analyzer/:entryId/action", requireAuth, async (req, res, next) => {
    try {
      const { entryId } = req.params;
      const { action } = req.body;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify entry belongs to user (createdBy check for privacy)
      const [entry] = await db.select()
        .from(peopleAnalyzerEntries)
        .where(and(
          eq(peopleAnalyzerEntries.id, entryId),
          eq(peopleAnalyzerEntries.companyId, companyId),
          eq(peopleAnalyzerEntries.createdBy, userId)
        ))
        .limit(1);
      
      if (!entry) {
        return res.status(404).json({ message: "Entry not found" });
      }
      
      // Valid actions are: keep, coach, change, or null
      const validActions = ["keep", "coach", "change", null];
      if (!validActions.includes(action)) {
        return res.status(400).json({ message: "Invalid action value" });
      }
      
      await db.update(peopleAnalyzerEntries)
        .set({ action: action as "keep" | "coach" | "change" | null })
        .where(eq(peopleAnalyzerEntries.id, entryId));
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Delete a person from the people analyzer
  app.delete("/api/people-analyzer/:entryId", requireAuth, async (req, res, next) => {
    try {
      const { entryId } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify entry belongs to user (createdBy check for privacy)
      const [entry] = await db.select()
        .from(peopleAnalyzerEntries)
        .where(and(
          eq(peopleAnalyzerEntries.id, entryId),
          eq(peopleAnalyzerEntries.companyId, companyId),
          eq(peopleAnalyzerEntries.createdBy, userId)
        ))
        .limit(1);
      
      if (!entry) {
        return res.status(404).json({ message: "Entry not found" });
      }
      
      // Delete entry (ratings will cascade)
      await db.delete(peopleAnalyzerEntries)
        .where(eq(peopleAnalyzerEntries.id, entryId));
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // ==========================================
  // People Analyzer Reports & Quarterly Discussions
  // ==========================================

  // Get reports visible to the current user (creator OR involved in discussions)
  app.get("/api/people-analyzer/reports", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      console.log(`📊 Fetching people analyzer reports for user: ${userId} in company: ${companyId}`);
      
      // Get report IDs where user is involved in discussions (as initiator or participant)
      const discussionReportIds = await db.selectDistinct({ reportId: quarterlyDiscussions.reportId })
        .from(quarterlyDiscussions)
        .where(or(
          eq(quarterlyDiscussions.initiatorId, userId),
          eq(quarterlyDiscussions.participantId, userId)
        ));
      
      const reportIdsFromDiscussions = discussionReportIds.map(d => d.reportId);
      
      // Get reports where user is creator OR involved in discussions
      const rawReports = await db.select({
        id: peopleAnalyzerReports.id,
        title: peopleAnalyzerReports.title,
        description: peopleAnalyzerReports.description,
        reportData: peopleAnalyzerReports.reportData,
        createdAt: peopleAnalyzerReports.createdAt,
        updatedAt: peopleAnalyzerReports.updatedAt,
        createdById: users.id,
        createdByName: users.name,
        createdByAvatarUrl: users.profilePhotoPath,
      })
        .from(peopleAnalyzerReports)
        .leftJoin(users, eq(peopleAnalyzerReports.createdBy, users.id))
        .where(and(
          eq(peopleAnalyzerReports.companyId, companyId),
          or(
            eq(peopleAnalyzerReports.createdBy, userId),
            reportIdsFromDiscussions.length > 0 
              ? inArray(peopleAnalyzerReports.id, reportIdsFromDiscussions)
              : sql`false`
          )
        ))
        .orderBy(desc(peopleAnalyzerReports.createdAt));
      
      // Transform to expected format with nested createdBy object
      const reports = rawReports.map(r => ({
        id: r.id,
        title: r.title,
        description: r.description,
        reportData: r.reportData,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        createdBy: r.createdById ? {
          id: r.createdById,
          name: r.createdByName,
          avatarUrl: r.createdByAvatarUrl,
        } : null,
      }));
      
      console.log(`📊 Found ${reports.length} reports for user ${userId}`);
      res.json(reports);
    } catch (error) {
      next(error);
    }
  });

  // Save a new people analyzer report
  app.post("/api/people-analyzer/reports", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      const { title, description, reportData } = req.body;
      
      if (!title || !reportData) {
        return res.status(400).json({ message: "Title and report data are required" });
      }
      
      const [report] = await db.insert(peopleAnalyzerReports)
        .values({
          companyId,
          createdBy: userId,
          title,
          description,
          reportData,
        })
        .returning();
      
      res.status(201).json(report);
    } catch (error) {
      next(error);
    }
  });

  // Get a single report by ID
  app.get("/api/people-analyzer/reports/:reportId", requireAuth, async (req, res, next) => {
    try {
      const { reportId } = req.params;
      const companyId = req.user!.companyId;
      
      const [rawReport] = await db.select({
        id: peopleAnalyzerReports.id,
        title: peopleAnalyzerReports.title,
        description: peopleAnalyzerReports.description,
        reportData: peopleAnalyzerReports.reportData,
        createdAt: peopleAnalyzerReports.createdAt,
        updatedAt: peopleAnalyzerReports.updatedAt,
        createdById: users.id,
        createdByName: users.name,
        createdByAvatarUrl: users.profilePhotoPath,
      })
        .from(peopleAnalyzerReports)
        .leftJoin(users, eq(peopleAnalyzerReports.createdBy, users.id))
        .where(and(
          eq(peopleAnalyzerReports.id, reportId),
          eq(peopleAnalyzerReports.companyId, companyId)
        ))
        .limit(1);
      
      if (!rawReport) {
        return res.status(404).json({ message: "Report not found" });
      }
      
      // Transform to expected format with nested createdBy object
      const report = {
        id: rawReport.id,
        title: rawReport.title,
        description: rawReport.description,
        reportData: rawReport.reportData,
        createdAt: rawReport.createdAt,
        updatedAt: rawReport.updatedAt,
        createdBy: rawReport.createdById ? {
          id: rawReport.createdById,
          name: rawReport.createdByName,
          avatarUrl: rawReport.createdByAvatarUrl,
        } : null,
      };
      
      res.json(report);
    } catch (error) {
      next(error);
    }
  });

  // Delete a report
  app.delete("/api/people-analyzer/reports/:reportId", requireAuth, async (req, res, next) => {
    try {
      const { reportId } = req.params;
      const companyId = req.user!.companyId;
      
      const [report] = await db.select()
        .from(peopleAnalyzerReports)
        .where(and(
          eq(peopleAnalyzerReports.id, reportId),
          eq(peopleAnalyzerReports.companyId, companyId)
        ))
        .limit(1);
      
      if (!report) {
        return res.status(404).json({ message: "Report not found" });
      }
      
      await db.delete(peopleAnalyzerReports)
        .where(eq(peopleAnalyzerReports.id, reportId));
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Update an existing report (PATCH)
  app.patch("/api/people-analyzer/reports/:reportId", requireAuth, async (req, res, next) => {
    try {
      const { reportId } = req.params;
      const companyId = req.user!.companyId;
      const { title, description, reportData } = req.body;
      
      // Verify report exists and belongs to company
      const [existingReport] = await db.select()
        .from(peopleAnalyzerReports)
        .where(and(
          eq(peopleAnalyzerReports.id, reportId),
          eq(peopleAnalyzerReports.companyId, companyId)
        ))
        .limit(1);
      
      if (!existingReport) {
        return res.status(404).json({ message: "Report not found" });
      }
      
      // If trying to update reportData, check if report is locked (has active discussions)
      if (reportData !== undefined) {
        const activeDiscussions = await db.select()
          .from(quarterlyDiscussions)
          .where(and(
            eq(quarterlyDiscussions.reportId, reportId),
            or(
              eq(quarterlyDiscussions.status, "pending"),
              eq(quarterlyDiscussions.status, "in_progress")
            )
          ))
          .limit(1);
        
        if (activeDiscussions.length > 0) {
          return res.status(403).json({ 
            message: "This report is locked because a quarterly discussion is in progress. Complete or cancel the discussion to edit ratings." 
          });
        }
      }
      
      // Build update object with only provided fields
      const updateData: any = { updatedAt: new Date() };
      if (title !== undefined) updateData.title = title;
      if (description !== undefined) updateData.description = description;
      if (reportData !== undefined) updateData.reportData = reportData;
      
      const [updatedReport] = await db.update(peopleAnalyzerReports)
        .set(updateData)
        .where(eq(peopleAnalyzerReports.id, reportId))
        .returning();
      
      res.json(updatedReport);
    } catch (error) {
      next(error);
    }
  });

  // Start a quarterly discussion from a report
  app.post("/api/people-analyzer/reports/:reportId/discussions", requireAuth, async (req, res, next) => {
    try {
      const { reportId } = req.params;
      const companyId = req.user!.companyId;
      const initiatorId = req.user!.id;
      const { participantId, quarter, dueDate } = req.body;
      
      // Verify report exists and belongs to company
      const [report] = await db.select()
        .from(peopleAnalyzerReports)
        .where(and(
          eq(peopleAnalyzerReports.id, reportId),
          eq(peopleAnalyzerReports.companyId, companyId)
        ))
        .limit(1);
      
      if (!report) {
        return res.status(404).json({ message: "Report not found" });
      }
      
      if (!participantId || !quarter) {
        return res.status(400).json({ message: "Participant and quarter are required" });
      }
      
      // Create the quarterly discussion
      const [discussion] = await db.insert(quarterlyDiscussions)
        .values({
          reportId,
          initiatorId,
          participantId,
          quarter,
          dueDate: dueDate ? new Date(dueDate) : null,
          status: "pending",
        })
        .returning();
      
      res.status(201).json(discussion);
    } catch (error) {
      next(error);
    }
  });

  // Batch start 1-on-1 discussions for all users in a report
  app.post("/api/people-analyzer/reports/:reportId/batch-discussions", requireAuth, async (req, res, next) => {
    try {
      const { reportId } = req.params;
      const companyId = req.user!.companyId;
      const initiatorId = req.user!.id;
      const { quarter, dueDate } = req.body;
      
      // Verify report exists and belongs to company
      const [report] = await db.select()
        .from(peopleAnalyzerReports)
        .where(and(
          eq(peopleAnalyzerReports.id, reportId),
          eq(peopleAnalyzerReports.companyId, companyId)
        ))
        .limit(1);
      
      if (!report) {
        return res.status(404).json({ message: "Report not found" });
      }
      
      if (!quarter) {
        return res.status(400).json({ message: "Quarter is required" });
      }
      
      // Get all entries in the report that have a userId
      const reportData = report.reportData as { entries: Array<{ id: string; userId?: string; name: string; position?: string; action?: string; ratings: Array<{ valueKey: string; rating: string }> }> };
      
      // Dedupe entries by userId to prevent duplicate discussions from duplicate report entries
      const seenUserIds = new Set<string>();
      const deduplicatedEntriesWithUserId: typeof reportData.entries = [];
      for (const entry of reportData.entries) {
        if (entry.userId && entry.userId !== initiatorId && !seenUserIds.has(entry.userId)) {
          seenUserIds.add(entry.userId);
          deduplicatedEntriesWithUserId.push(entry);
        }
      }
      
      const entriesWithoutUserId = reportData.entries.filter(e => !e.userId);
      
      if (deduplicatedEntriesWithUserId.length === 0) {
        return res.status(400).json({ message: "No users with linked accounts found in this report" });
      }
      
      // Check for existing active discussions for the same quarter to prevent duplicates
      const existingDiscussions = await db.select()
        .from(quarterlyDiscussions)
        .where(and(
          eq(quarterlyDiscussions.reportId, reportId),
          eq(quarterlyDiscussions.quarter, quarter),
          inArray(quarterlyDiscussions.status, ["pending", "in_progress"])
        ));
      
      const processedParticipantIds = new Set(existingDiscussions.map(d => d.participantId));
      
      // Find the initiator's entry in the report (for snapshotReportData)
      const initiatorEntry = reportData.entries.find(e => e.userId === initiatorId);
      
      // If initiator is not in the report, we can't create valid 2-person snapshots
      if (!initiatorEntry) {
        return res.status(400).json({ 
          message: "You must be included in this report to start batch discussions. Please add yourself to the report first.",
          error: "INITIATOR_NOT_IN_REPORT"
        });
      }
      
      // Create discussions for each user (skip duplicates)
      const createdDiscussions = [];
      const skippedUsers: Array<{ name: string; reason: string }> = [];
      
      // Define required GWC rating keys for normalization
      const requiredRatingKeys = ["gets_it", "wants_it", "capacity"];
      
      // Helper to normalize ratings - ensures required GWC keys exist with defaults
      const normalizeRatings = (ratings: Array<{ valueKey: string; rating: string }> | undefined) => {
        const ratingMap = new Map((ratings || []).map(r => [r.valueKey, r.rating]));
        const normalizedRatings = [...(ratings || [])];
        
        // Ensure all required GWC keys exist
        for (const key of requiredRatingKeys) {
          if (!ratingMap.has(key)) {
            normalizedRatings.push({ valueKey: key, rating: "" });
          }
        }
        return normalizedRatings;
      };
      
      for (const entry of deduplicatedEntriesWithUserId) {
        // Skip if a discussion already exists for this participant in this quarter
        if (processedParticipantIds.has(entry.userId!)) {
          skippedUsers.push({ name: entry.name, reason: "Discussion already exists for this quarter" });
          continue;
        }
        
        // Normalize ratings for both initiator and participant
        const normalizedInitiatorEntry = {
          ...initiatorEntry,
          ratings: normalizeRatings(initiatorEntry.ratings)
        };
        const normalizedParticipantEntry = {
          ...entry,
          ratings: normalizeRatings(entry.ratings)
        };
        
        // Create 2-person snapshot: initiator + this participant (initiator is guaranteed to exist)
        const snapshotReportData = { entries: [normalizedInitiatorEntry, normalizedParticipantEntry] };
        
        const [discussion] = await db.insert(quarterlyDiscussions)
          .values({
            reportId,
            initiatorId,
            participantId: entry.userId!,
            quarter,
            dueDate: dueDate ? new Date(dueDate) : null,
            status: "pending",
            snapshotReportData,
          })
          .returning();
        
        createdDiscussions.push(discussion);
        
        // Add to processed set to prevent duplicates within same batch
        processedParticipantIds.add(entry.userId!);
      }
      
      // Add entries without userId to skipped list
      for (const entry of entriesWithoutUserId) {
        skippedUsers.push({ name: entry.name, reason: "Not linked to user account" });
      }
      
      res.status(201).json({ 
        message: createdDiscussions.length > 0 
          ? `Created ${createdDiscussions.length} discussions` 
          : "No new discussions created",
        discussions: createdDiscussions,
        skipped: skippedUsers,
        summary: {
          created: createdDiscussions.length,
          skipped: skippedUsers.length,
          total: deduplicatedEntriesWithUserId.length + entriesWithoutUserId.length
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Get all quarterly discussions for the current user (both as initiator and participant)
  app.get("/api/quarterly-discussions", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Get discussions where user is initiator or participant
      const rawDiscussions = await db.select({
        id: quarterlyDiscussions.id,
        reportId: quarterlyDiscussions.reportId,
        status: quarterlyDiscussions.status,
        quarter: quarterlyDiscussions.quarter,
        dueDate: quarterlyDiscussions.dueDate,
        createdAt: quarterlyDiscussions.createdAt,
        completedAt: quarterlyDiscussions.completedAt,
        initiatorId: users.id,
        initiatorName: users.name,
        initiatorAvatarUrl: users.profilePhotoPath,
      })
        .from(quarterlyDiscussions)
        .leftJoin(users, eq(quarterlyDiscussions.initiatorId, users.id))
        .where(or(
          eq(quarterlyDiscussions.initiatorId, userId),
          eq(quarterlyDiscussions.participantId, userId)
        ))
        .orderBy(desc(quarterlyDiscussions.createdAt));
      
      // Transform to expected format with nested initiator object
      const discussions = rawDiscussions.map(d => ({
        id: d.id,
        reportId: d.reportId,
        status: d.status,
        quarter: d.quarter,
        dueDate: d.dueDate,
        createdAt: d.createdAt,
        completedAt: d.completedAt,
        initiator: d.initiatorId ? {
          id: d.initiatorId,
          name: d.initiatorName,
          avatarUrl: d.initiatorAvatarUrl,
        } : null,
      }));
      
      // Enrich with participant info and report details
      const enrichedDiscussions = await Promise.all(discussions.map(async (d) => {
        // Get participant
        const [rawParticipant] = await db.select({
          participantId: users.id,
          participantName: users.name,
          participantAvatarUrl: users.profilePhotoPath,
        })
          .from(quarterlyDiscussions)
          .leftJoin(users, eq(quarterlyDiscussions.participantId, users.id))
          .where(eq(quarterlyDiscussions.id, d.id))
          .limit(1);
        
        const participant = rawParticipant?.participantId ? {
          id: rawParticipant.participantId,
          name: rawParticipant.participantName,
          avatarUrl: rawParticipant.participantAvatarUrl,
        } : null;
        
        // Get report title
        const [report] = await db.select({
          id: peopleAnalyzerReports.id,
          title: peopleAnalyzerReports.title,
        })
          .from(peopleAnalyzerReports)
          .where(eq(peopleAnalyzerReports.id, d.reportId))
          .limit(1);
        
        // Get feedback count
        const feedbackList = await db.select()
          .from(quarterlyDiscussionFeedback)
          .where(eq(quarterlyDiscussionFeedback.discussionId, d.id));
        
        return {
          ...d,
          participant,
          report,
          feedbackCount: feedbackList.length,
          isInitiator: d.initiator?.id === userId,
        };
      }));
      
      res.json(enrichedDiscussions);
    } catch (error) {
      next(error);
    }
  });

  // Get active (pending/in_progress) discussions where user needs to respond
  app.get("/api/quarterly-discussions/active", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Get discussions where user is participant and status is pending or in_progress
      const discussions = await db.select({
        id: quarterlyDiscussions.id,
        reportId: quarterlyDiscussions.reportId,
        status: quarterlyDiscussions.status,
        quarter: quarterlyDiscussions.quarter,
        dueDate: quarterlyDiscussions.dueDate,
        createdAt: quarterlyDiscussions.createdAt,
        initiatorId: quarterlyDiscussions.initiatorId,
        participantId: quarterlyDiscussions.participantId,
      })
        .from(quarterlyDiscussions)
        .where(and(
          or(
            eq(quarterlyDiscussions.participantId, userId),
            eq(quarterlyDiscussions.initiatorId, userId)
          ),
          or(
            eq(quarterlyDiscussions.status, "pending"),
            eq(quarterlyDiscussions.status, "in_progress")
          )
        ))
        .orderBy(desc(quarterlyDiscussions.createdAt));
      
      // Enrich with user info and check what feedback has been submitted
      const enrichedDiscussions = await Promise.all(discussions.map(async (d) => {
        // Get initiator
        const [initiator] = await db.select({
          id: users.id,
          name: users.name,
          avatarUrl: users.profilePhotoPath,
        })
          .from(users)
          .where(eq(users.id, d.initiatorId))
          .limit(1);
        
        // Get participant
        const [participant] = await db.select({
          id: users.id,
          name: users.name,
          avatarUrl: users.profilePhotoPath,
        })
          .from(users)
          .where(eq(users.id, d.participantId))
          .limit(1);
        
        // Get report title
        const [report] = await db.select({
          id: peopleAnalyzerReports.id,
          title: peopleAnalyzerReports.title,
        })
          .from(peopleAnalyzerReports)
          .where(eq(peopleAnalyzerReports.id, d.reportId))
          .limit(1);
        
        // Get user's feedback submissions
        const userFeedback = await db.select()
          .from(quarterlyDiscussionFeedback)
          .where(and(
            eq(quarterlyDiscussionFeedback.discussionId, d.id),
            eq(quarterlyDiscussionFeedback.submittedBy, userId)
          ));
        
        const hasSelfAssessment = userFeedback.some(f => f.selfAssessment);
        const hasOtherAssessment = userFeedback.some(f => !f.selfAssessment);
        
        return {
          ...d,
          initiator,
          participant,
          report,
          isInitiator: d.initiatorId === userId,
          hasSelfAssessment,
          hasOtherAssessment,
          needsAction: !hasSelfAssessment || !hasOtherAssessment,
        };
      }));
      
      res.json(enrichedDiscussions);
    } catch (error) {
      next(error);
    }
  });

  // Get a single discussion with all details
  app.get("/api/quarterly-discussions/:discussionId", requireAuth, async (req, res, next) => {
    try {
      const { discussionId } = req.params;
      const userId = req.user!.id;
      
      const [discussion] = await db.select()
        .from(quarterlyDiscussions)
        .where(eq(quarterlyDiscussions.id, discussionId))
        .limit(1);
      
      if (!discussion) {
        return res.status(404).json({ message: "Discussion not found" });
      }
      
      // Verify user is part of this discussion
      if (discussion.initiatorId !== userId && discussion.participantId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Get initiator and participant
      const [initiator] = await db.select({
        id: users.id,
        name: users.name,
        avatarUrl: users.profilePhotoPath,
      })
        .from(users)
        .where(eq(users.id, discussion.initiatorId))
        .limit(1);
      
      const [participant] = await db.select({
        id: users.id,
        name: users.name,
        avatarUrl: users.profilePhotoPath,
      })
        .from(users)
        .where(eq(users.id, discussion.participantId))
        .limit(1);
      
      // Get report
      const [report] = await db.select()
        .from(peopleAnalyzerReports)
        .where(eq(peopleAnalyzerReports.id, discussion.reportId))
        .limit(1);
      
      // Get all feedback
      const feedback = await db.select()
        .from(quarterlyDiscussionFeedback)
        .where(eq(quarterlyDiscussionFeedback.discussionId, discussionId));
      
      res.json({
        ...discussion,
        initiator,
        participant,
        report,
        feedback,
        isInitiator: discussion.initiatorId === userId,
      });
    } catch (error) {
      next(error);
    }
  });

  // Submit feedback for a quarterly discussion
  app.post("/api/quarterly-discussions/:discussionId/feedback", requireAuth, async (req, res, next) => {
    try {
      const { discussionId } = req.params;
      const userId = req.user!.id;
      const { subjectUserId, selfAssessment, feedbackData } = req.body;
      
      // Get discussion
      const [discussion] = await db.select()
        .from(quarterlyDiscussions)
        .where(eq(quarterlyDiscussions.id, discussionId))
        .limit(1);
      
      if (!discussion) {
        return res.status(404).json({ message: "Discussion not found" });
      }
      
      // Verify user is part of this discussion
      if (discussion.initiatorId !== userId && discussion.participantId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (!feedbackData) {
        return res.status(400).json({ message: "Feedback data is required" });
      }
      
      // Check if feedback already exists
      const existing = await db.select()
        .from(quarterlyDiscussionFeedback)
        .where(and(
          eq(quarterlyDiscussionFeedback.discussionId, discussionId),
          eq(quarterlyDiscussionFeedback.submittedBy, userId),
          eq(quarterlyDiscussionFeedback.subjectUserId, subjectUserId)
        ))
        .limit(1);
      
      if (existing.length > 0) {
        // Update existing feedback
        const [updated] = await db.update(quarterlyDiscussionFeedback)
          .set({ feedbackData })
          .where(eq(quarterlyDiscussionFeedback.id, existing[0].id))
          .returning();
        
        res.json(updated);
      } else {
        // Create new feedback
        const [feedback] = await db.insert(quarterlyDiscussionFeedback)
          .values({
            discussionId,
            submittedBy: userId,
            subjectUserId,
            selfAssessment: selfAssessment || false,
            feedbackData,
          })
          .returning();
        
        res.status(201).json(feedback);
      }
      
      // Check if discussion should be marked as completed
      // Both parties need to submit 2 feedbacks each (self + other)
      const allFeedback = await db.select()
        .from(quarterlyDiscussionFeedback)
        .where(eq(quarterlyDiscussionFeedback.discussionId, discussionId));
      
      const initiatorFeedback = allFeedback.filter(f => f.submittedBy === discussion.initiatorId);
      const participantFeedback = allFeedback.filter(f => f.submittedBy === discussion.participantId);
      
      // Update status based on progress
      if (initiatorFeedback.length >= 2 && participantFeedback.length >= 2) {
        // Both have submitted all feedback - mark as completed
        await db.update(quarterlyDiscussions)
          .set({ status: "completed", completedAt: new Date() })
          .where(eq(quarterlyDiscussions.id, discussionId));
      } else if (allFeedback.length > 0 && discussion.status === "pending") {
        // At least one feedback submitted - mark as in_progress
        await db.update(quarterlyDiscussions)
          .set({ status: "in_progress" })
          .where(eq(quarterlyDiscussions.id, discussionId));
      }
      
    } catch (error) {
      next(error);
    }
  });

  // Reveal discussion data to participant (initiator only)
  app.post("/api/quarterly-discussions/:discussionId/reveal", requireAuth, async (req, res, next) => {
    try {
      const { discussionId } = req.params;
      const userId = req.user!.id;
      
      // Get discussion
      const [discussion] = await db.select()
        .from(quarterlyDiscussions)
        .where(eq(quarterlyDiscussions.id, discussionId))
        .limit(1);
      
      if (!discussion) {
        return res.status(404).json({ message: "Discussion not found" });
      }
      
      // Only initiator can reveal the data
      if (discussion.initiatorId !== userId) {
        return res.status(403).json({ message: "Only the initiator can reveal the evaluation data" });
      }
      
      // Check if already revealed
      if (discussion.dataRevealedAt) {
        return res.status(400).json({ message: "Data has already been revealed" });
      }
      
      // Reveal the data
      const [updated] = await db.update(quarterlyDiscussions)
        .set({ dataRevealedAt: new Date() })
        .where(eq(quarterlyDiscussions.id, discussionId))
        .returning();
      
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // All teams across all companies the user belongs to — used for client-side org filtering
  app.get("/api/user/all-teams", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const allTeams = await storage.getUserTeams(userId);
      res.json(allTeams);
    } catch (error) {
      next(error);
    }
  });

  // Teams - filtered by user's currently active company for multi-org isolation
  // Company admins see ALL teams in the organization
  app.get("/api/teams", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      let companyId = req.user!.companyId;

      // If ?companyId= is provided, validate membership before using it
      if (req.query.companyId && typeof req.query.companyId === 'string') {
        const requestedCompanyId = req.query.companyId;
        const isMember = await storage.isUserInCompany(userId, requestedCompanyId);
        if (!isMember) {
          return res.status(403).json({ message: "Access denied to this company" });
        }
        companyId = requestedCompanyId;
      }
      
      // Check if user is a company admin
      const userCompanyLinks = await storage.getUserCompanyLinks(userId);
      const companyLink = userCompanyLinks.find(l => l.company.id === companyId);
      const isCompanyAdmin = companyLink?.role === "company_admin";
      
      // Company admins see all teams in the organization EXCEPT other people's personal spaces
      if (isCompanyAdmin) {
        // Pass userId to properly filter out other people's personal spaces
        const visibleTeams = await storage.getTeamsByCompany(companyId, userId);
        return res.json(visibleTeams);
      }
      
      // Regular users see only teams they're members of
      const teams = await storage.getUserTeams(userId, companyId);
      
      // If user has no teams in this company, create a default private team for them
      if (teams.length === 0) {
        console.log(`Creating default team for user ${userId} (${req.user!.name}) in company ${companyId}`);
        
        const privateTeam = await storage.createTeam({
          name: `${req.user!.name}'s Private Space`,
          description: `Private workspace for ${req.user!.name}`,
          companyId: companyId,
          leaderId: userId,
          isPrivate: true,
          isPersonalSpace: true,
        });

        // Add the user to their private team
        await storage.addTeamMember({
          teamId: privateTeam.id,
          userId: userId,
        });
        
        // Return the newly created team - pass companyId for proper filtering
        const updatedTeams = await storage.getUserTeams(userId, companyId);
        res.json(updatedTeams);
      } else {
        res.json(teams);
      }
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/companies/:companyId/teams", requireAuth, async (req, res, next) => {
    try {
      const { companyId } = req.params;
      // PRIVACY: Use getAllVisibleTeams to properly filter private teams
      // Users can only see: teams they're members of + non-private teams
      const teams = await storage.getAllVisibleTeams(req.user!.id, companyId);
      res.json(teams);
    } catch (error) {
      next(error);
    }
  });

  // Get all visible teams (member teams + public non-private company teams)
  // Used for features like headlines where users can post to any non-private team
  // Filtered by active company for multi-org isolation
  app.get("/api/teams/visible", requireAuth, async (req, res, next) => {
    try {
      const teams = await storage.getAllVisibleTeams(req.user!.id, req.user!.companyId);
      res.json(teams);
    } catch (error) {
      next(error);
    }
  });

  // Get all teams in the company for issue transfer purposes
  // POLICY: Any authenticated user can transfer issues to any team (including private teams)
  // This is intentional to allow cross-team issue handoff without requiring membership
  // Only minimal fields (id, name, isPrivate) are returned to limit exposure
  // Personal spaces are excluded as they are individual workspaces, not teams
  app.get("/api/teams/all", requireAuth, async (req, res, next) => {
    try {
      if (!req.user!.companyId) {
        return res.status(400).json({ message: "No company associated with user" });
      }
      const teams = await storage.getAllCompanyTeamsForTransfer(req.user!.companyId);
      res.json(teams);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/companies/:companyId/users", requireAuth, async (req, res, next) => {
    try {
      const { companyId } = req.params;
      const users = await storage.getUsersByCompany(companyId);
      res.json(sanitizeUsers(users));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/invite-user", requireAuth, async (req, res, next) => {
    try {
      const { name, username, role, password, companyId, teamIds } = req.body;
      
      // Check if user already exists
      const existingUser = await storage.getUserByUsername(username);
      
      // Get company details for the email
      const company = await storage.getCompany(companyId);
      const loginUrl = `${req.protocol}://${req.get('host')}/auth`;
      const inviterUser = req.user;
      
      if (existingUser) {
        // User exists - check if already in this company
        const alreadyInCompany = await storage.isUserInCompany(existingUser.id, companyId);
        if (alreadyInCompany) {
          return res.status(400).json({ message: "User is already a member of this organization" });
        }
        
        // Add existing user to the new company
        await storage.addUserToCompany(existingUser.id, companyId, role, false);
        
        // Create a private team for the user in this company
        const privateTeam = await storage.createTeam({
          name: `${existingUser.name}'s Private Space`,
          description: `Private workspace for ${existingUser.name}`,
          companyId,
          leaderId: existingUser.id,
          isPrivate: true,
          isPersonalSpace: true,
        });

        // Add the user to their private team
        await storage.addTeamMember({
          teamId: privateTeam.id,
          userId: existingUser.id,
        });

        // Add user to selected teams if any
        if (teamIds && Array.isArray(teamIds)) {
          for (const teamId of teamIds) {
            await storage.addTeamMember({
              teamId,
              userId: existingUser.id,
            });
          }
        }
        
        // Send email notifying they've been added to a new org
        try {
          const emailSent = await sendInvitationEmail(
            username,
            existingUser.name,
            inviterUser?.name || 'Unknown',
            company?.name || 'Your Company',
            '(use your existing password)',
            loginUrl
          );
          if (emailSent) {
            console.log(`Organization invitation email sent to ${username}`);
          }
        } catch (emailError) {
          console.error('Error sending org invitation email:', emailError);
        }
        
        return res.status(201).json({ 
          message: "User added to organization successfully", 
          user: { id: existingUser.id, name: existingUser.name, username: existingUser.username },
          existingUser: true,
          emailSent: true
        });
      }

      // Create the new user
      const hashedPassword = await hashPassword(password);
      const newUser = await storage.createUser({
        name,
        username,
        role,
        companyId,
        password: hashedPassword,
      });

      // Create a private team for the new user
      const privateTeam = await storage.createTeam({
        name: `${name}'s Private Space`,
        description: `Private workspace for ${name}`,
        companyId,
        leaderId: newUser.id,
        isPrivate: true,
        isPersonalSpace: true,
      });

      // Add the user to their private team
      await storage.addTeamMember({
        teamId: privateTeam.id,
        userId: newUser.id,
      });

      // Add user to selected teams if any
      if (teamIds && Array.isArray(teamIds)) {
        for (const teamId of teamIds) {
          await storage.addTeamMember({
            teamId,
            userId: newUser.id,
          });
        }
      }

      // Send invitation email
      try {
        const emailSent = await sendInvitationEmail(
          username, // email
          name,     // user name
          inviterUser?.name || 'Unknown', // inviter name
          company?.name || 'Your Company', // company name
          password, // temporary password
          loginUrl  // login URL
        );
        
        if (emailSent) {
          console.log(`Invitation email sent successfully to ${username}`);
        } else {
          console.error(`Failed to send invitation email to ${username}`);
        }
        
        // Also send welcome email with onboarding info
        const welcomeEmailSent = await sendWelcomeEmail(
          username,
          name,
          company?.name || 'Your Company'
        );
        
        if (welcomeEmailSent) {
          console.log(`Welcome email sent successfully to ${username}`);
        } else {
          console.error(`Failed to send welcome email to ${username}`);
        }
      } catch (emailError) {
        console.error('Error sending invitation/welcome email:', emailError);
        // Don't fail the request if email fails - user was still created
      }
      
      res.status(201).json({ 
        message: "User invited successfully", 
        user: { id: newUser.id, name: newUser.name, username: newUser.username },
        emailSent: true // We'll assume it worked for now
      });
    } catch (error) {
      next(error);
    }
  });

  // Delete user endpoint with reassignment
  app.delete("/api/users/:userId", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const { reassignTo } = req.body;
      const currentUser = req.user;
      
      // Check if current user exists and is a company admin
      if (!currentUser) {
        return res.status(401).json({ message: "Authentication required" });
      }
      
      if (currentUser.role !== "company_admin") {
        return res.status(403).json({ message: "Only company admins can delete users" });
      }
      
      // Prevent users from deleting themselves
      if (currentUser.id === userId) {
        return res.status(400).json({ message: "You cannot delete your own account" });
      }
      
      // Validate reassignment user is provided
      if (!reassignTo) {
        return res.status(400).json({ message: "Must specify a user to reassign work to" });
      }
      
      // Get the user to be deleted to check if they're in the same company
      const userToDelete = await storage.getUser(userId);
      if (!userToDelete) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Get the reassignment target user
      const reassignUser = await storage.getUser(reassignTo);
      if (!reassignUser) {
        return res.status(404).json({ message: "Reassignment target user not found" });
      }
      
      // Check if both users are in the same company
      if (userToDelete.companyId !== currentUser!.companyId || reassignUser.companyId !== currentUser!.companyId) {
        return res.status(403).json({ message: "You can only manage users from your own company" });
      }
      
      // Delete the user with reassignment
      await storage.deleteUserWithReassignment(userId, reassignTo);
      
      res.status(200).json({ message: "User deleted successfully and work reassigned" });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/teams", requireAuth, async (req, res, next) => {
    try {
      // Only company admins can create teams
      if (req.user!.role !== 'company_admin') {
        return res.status(403).json({ error: "Only company admins can create teams" });
      }
      
      const validatedData = insertTeamSchema.parse({
        ...req.body,
        companyId: req.user!.companyId,
      });
      const team = await storage.createTeam(validatedData);
      
      // Add creator as team member
      await storage.addTeamMember({
        teamId: team.id,
        userId: req.user!.id,
      });
      
      // Generate QR code for the team - use the actual request URL to ensure it works in both dev and production
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.get('host') || process.env.REPLIT_DEV_DOMAIN || 'localhost:5000';
      const baseUrl = `${protocol}://${host}`;
      const qrData = `${baseUrl}/team-invite/${team.id}`;
      const qrCodeDataURL = await QRCode.toDataURL(qrData);
      
      // Update team with QR code
      const updatedTeam = await storage.updateTeamQRCode(team.id, qrCodeDataURL);
      
      res.status(201).json(updatedTeam);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/teams/:teamId", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      
      // Check if user is company admin
      if (req.user!.role !== 'company_admin') {
        return res.status(403).json({ error: "Only company admins can delete teams" });
      }
      
      // Verify team exists and belongs to user's company
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Team not found" });
      }
      
      if (team.companyId !== req.user!.companyId) {
        return res.status(403).json({ error: "Not authorized to delete this team" });
      }
      
      await storage.deleteTeam(teamId);
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/teams/:teamId", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      
      // Verify team exists and belongs to user's company
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ error: "Team not found" });
      }
      
      if (team.companyId !== req.user!.companyId) {
        return res.status(403).json({ error: "Not authorized to update this team" });
      }
      
      // Check if user is company admin or team leader
      if (req.user!.role !== 'company_admin' && team.leaderId !== req.user!.id) {
        return res.status(403).json({ error: "Only company admins and team leaders can update teams" });
      }
      
      // Validate updates - only allow name, description, and isPrivate
      const updateSchema = z.object({
        name: z.string().min(1).optional(),
        description: z.string().optional(),
        isPrivate: z.boolean().optional(),
      });
      
      const validatedUpdates = updateSchema.parse(req.body);
      
      const updatedTeam = await storage.updateTeam(teamId, validatedUpdates);
      res.json(updatedTeam);
    } catch (error) {
      next(error);
    }
  });

  // Public endpoint for team invite page - returns basic team info without requiring authentication
  // This allows the invite link to display team name before user signs up/logs in
  app.get("/api/teams/:teamId/public-info", async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const team = await storage.getTeam(teamId);
      
      if (!team) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      // Don't expose personal spaces publicly
      if (team.isPersonalSpace) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      // Return only safe, public information
      res.json({
        id: team.id,
        name: team.name,
        description: team.description,
        companyId: team.companyId,
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/teams/:teamId/qr", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const team = await storage.getTeam(teamId);
      
      if (!team) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      // Check if user has access to this team
      const teamMembers = await storage.getTeamMembers(teamId);
      const hasAccess = teamMembers.some(member => member.id === req.user?.id) || 
                       team.companyId === req.user?.companyId;
      
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Always regenerate QR code based on the current request URL
      // This ensures the QR code always points to the correct environment (dev or production)
      console.log(`Generating QR code for team: ${teamId}`);
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.get('host') || process.env.REPLIT_DEV_DOMAIN || 'localhost:5000';
      const baseUrl = `${protocol}://${host}`;
      const qrData = `${baseUrl}/team-invite/${team.id}`;
      console.log(`QR data URL: ${qrData}`);
      
      try {
        const qrCodeDataURL = await QRCode.toDataURL(qrData);
        console.log(`QR code generated successfully, length: ${qrCodeDataURL.length}`);
        
        res.json({ qrCode: qrCodeDataURL });
      } catch (qrError) {
        const qrErrorMessage = qrError instanceof Error ? qrError.message : String(qrError);
        console.error(`QR code generation failed for team ${teamId}:`, qrErrorMessage);
        res.status(500).json({ 
          message: "QR code generation failed", 
          error: qrErrorMessage,
          teamId,
          qrData
        });
      }
    } catch (error) {
      console.error(`QR endpoint error for team ${req.params.teamId}:`, error);
      next(error);
    }
  });

  app.get("/api/teams/:teamId/members", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      if (teamId === "ALL") {
        // For company admins requesting ALL teams' members - use active company for multi-org isolation
        const members = await storage.getAllTeamMembers(userId, userCompanyId);
        res.json(sanitizeUsers(members));
      } else {
        // PRIVACY: Check access for private teams
        const accessCheck = await checkPrivateTeamAccess(userId, teamId, userCompanyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ message: accessCheck.reason || "Access denied" });
        }
        
        const members = await storage.getTeamMembers(teamId);
        res.json(sanitizeUsers(members));
      }
    } catch (error) {
      next(error);
    }
  });

  // Add team member - for company admins and team leaders only
  app.post("/api/teams/:teamId/members", requireAuth, async (req, res, next) => {
    try {
      // Validate path parameters
      const paramsSchema = z.object({
        teamId: z.string().uuid("Invalid team ID format"),
      });
      
      // Validate request body
      const bodySchema = z.object({
        userId: z.string().uuid("Invalid user ID format"),
      });
      
      const { teamId } = paramsSchema.parse(req.params);
      const { userId } = bodySchema.parse(req.body);
      const currentUser = req.user!;
      
      // Verify the team exists and get team details
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      // Check if team belongs to user's company
      if (team.companyId !== currentUser.companyId) {
        return res.status(403).json({ message: "Not authorized to manage this team" });
      }
      
      // PERSONAL SPACES: Cannot add members - they are exclusive to the owner
      if (team.isPersonalSpace) {
        return res.status(403).json({ message: "Cannot add members to a personal private space" });
      }
      
      // Authorization: only company admins or team leaders can add members
      if (currentUser.role !== 'company_admin' && 
          (currentUser.role !== 'team_leader' || team.leaderId !== currentUser.id)) {
        return res.status(403).json({ message: "Only company admins and team leaders can add members" });
      }
      
      // Verify the user to add exists and belongs to same company
      const userToAdd = await storage.getUser(userId);
      if (!userToAdd) {
        return res.status(404).json({ message: "User not found" });
      }
      
      if (userToAdd.companyId !== currentUser.companyId) {
        return res.status(403).json({ message: "Cannot add users from different companies" });
      }
      
      // Check if user is already a member
      const teamMembers = await storage.getTeamMembers(teamId);
      const isAlreadyMember = teamMembers.some(member => member.id === userId);
      
      if (isAlreadyMember) {
        return res.status(400).json({ message: "User is already a member of this team" });
      }
      
      // Add user to the team
      await storage.addTeamMember({
        teamId,
        userId,
      });
      
      // Send email notification to the added user (respecting their email preferences)
      if (userToAdd.emailNotificationsEnabled !== false && userToAdd.username) {
        const company = await storage.getCompany(currentUser.companyId);
        const appUrl = `${req.protocol}://${req.get('host')}`;
        
        try {
          await sendTeamAddedEmail(
            userToAdd.username,
            userToAdd.name || 'Team Member',
            team.name,
            currentUser.name || 'A team admin',
            company?.name || 'Your Organization',
            appUrl
          );
          console.log(`📧 Team added email sent to ${userToAdd.username} for team ${team.name}`);
        } catch (emailError) {
          console.error('Failed to send team added email:', emailError);
          // Don't fail the request if email fails
        }
      } else {
        console.log(`📧 Skipped team added email for ${userToAdd.username} - notifications disabled`);
      }
      
      res.status(201).json({ message: "Member added successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Remove team member - for company admins and team leaders only
  app.delete("/api/teams/:teamId/members/:userId", requireAuth, async (req, res, next) => {
    try {
      // Validate path parameters
      const paramsSchema = z.object({
        teamId: z.string().uuid("Invalid team ID format"),
        userId: z.string().uuid("Invalid user ID format"),
      });
      
      const { teamId, userId } = paramsSchema.parse(req.params);
      const currentUser = req.user!;
      
      // Verify the team exists and get team details
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      // Check if team belongs to user's company
      if (team.companyId !== currentUser.companyId) {
        return res.status(403).json({ message: "Not authorized to manage this team" });
      }
      
      // Authorization: only company admins or team leaders can remove members
      if (currentUser.role !== 'company_admin' && 
          (currentUser.role !== 'team_leader' || team.leaderId !== currentUser.id)) {
        return res.status(403).json({ message: "Only company admins and team leaders can remove members" });
      }
      
      // Prevent removing the team leader
      if (userId === team.leaderId) {
        return res.status(400).json({ message: "Cannot remove the team leader. Transfer leadership first." });
      }
      
      // Prevent users from removing themselves (they should leave the team instead)
      if (userId === currentUser.id) {
        return res.status(400).json({ message: "Use the leave team feature to remove yourself" });
      }
      
      // Check if user is actually a member
      const teamMembers = await storage.getTeamMembers(teamId);
      const isMember = teamMembers.some(member => member.id === userId);
      
      if (!isMember) {
        return res.status(404).json({ message: "User is not a member of this team" });
      }
      
      // Remove user from the team
      await storage.removeTeamMember(teamId, userId);
      
      res.json({ message: "Member removed successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Get available users to add to team - for company admins and team leaders only
  app.get("/api/teams/:teamId/available-users", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const currentUser = req.user!;
      
      // Verify the team exists and get team details
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      // Check if team belongs to user's company
      if (team.companyId !== currentUser.companyId) {
        return res.status(403).json({ message: "Not authorized to access this team" });
      }
      
      // Authorization: only company admins or team leaders can view available users
      if (currentUser.role !== 'company_admin' && 
          (currentUser.role !== 'team_leader' || team.leaderId !== currentUser.id)) {
        return res.status(403).json({ message: "Only company admins and team leaders can view available users" });
      }
      
      // Get all company users and current team members
      const allCompanyUsers = await storage.getUsersByCompany(currentUser.companyId);
      const teamMembers = await storage.getTeamMembers(teamId);
      
      // Filter out users who are already team members
      const teamMemberIds = new Set(teamMembers.map(member => member.id));
      const availableUsers = allCompanyUsers.filter(user => !teamMemberIds.has(user.id));
      
      // Return only necessary user info for security
      const sanitizedUsers = availableUsers.map(user => ({
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role
      }));
      
      res.json(sanitizedUsers);
    } catch (error) {
      next(error);
    }
  });

  // Team Activity routes
  app.get("/api/teams/:teamId/activities", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // PRIVACY: Check access for private teams
      const accessCheck = await checkPrivateTeamAccess(userId, teamId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.reason || "Access denied" });
      }
      
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;
      const activities = await storage.getTeamActivities(teamId, limit);
      res.json(activities);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/user/activities", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;
      // Filter activities by active company for proper multi-org isolation
      const activities = await storage.getUserTeamActivities(userId, limit, companyId);
      res.json(activities);
    } catch (error) {
      next(error);
    }
  });

  // Like an activity
  app.post("/api/activities/:activityId/like", requireAuth, async (req, res, next) => {
    try {
      const { activityId } = req.params;
      const userId = req.user!.id;
      
      // Check if already liked to make this endpoint idempotent
      const alreadyLiked = await storage.isActivityLikedByUser(activityId, userId);
      if (alreadyLiked) {
        // Already liked, return success without creating duplicate
        return res.json({ success: true, alreadyLiked: true });
      }
      
      const like = await storage.likeActivity({ activityId, userId });
      
      // Get the activity to find the owner for notification
      const activity = await storage.getActivityById(activityId);
      if (activity && activity.userId !== userId) {
        await storage.createNotification({
          userId: activity.userId,
          type: "activity_liked",
          title: "Activity Liked",
          message: `${req.user!.name} liked your activity`,
          metadata: { activityId, likedBy: userId }
        });
      }
      
      res.json(like);
    } catch (error) {
      next(error);
    }
  });

  // Unlike an activity
  app.delete("/api/activities/:activityId/like", requireAuth, async (req, res, next) => {
    try {
      const { activityId } = req.params;
      const userId = req.user!.id;
      
      await storage.unlikeActivity(activityId, userId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Get likes for an activity
  app.get("/api/activities/:activityId/likes", requireAuth, async (req, res, next) => {
    try {
      const { activityId } = req.params;
      const likes = await storage.getActivityLikes(activityId);
      res.json(likes);
    } catch (error) {
      next(error);
    }
  });

  // Get comments for an activity (unified - fetches from appropriate table based on entityType)
  app.get("/api/activities/:activityId/comments", requireAuth, async (req, res, next) => {
    try {
      const { activityId } = req.params;
      
      // Get the activity to determine entityType
      const activity = await storage.getActivityById(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Activity not found" });
      }
      
      let comments;
      
      // Fetch comments from the appropriate table based on entityType
      if (activity.entityType === 'todo' && activity.entityId) {
        comments = await storage.getTodoComments(activity.entityId);
      } else if (activity.entityType === 'issue' && activity.entityId) {
        comments = await storage.getIssueComments(activity.entityId);
      } else {
        // For other activity types, use activity comments
        comments = await storage.getActivityComments(activityId);
      }
      
      res.json(comments);
    } catch (error) {
      next(error);
    }
  });

  // Create a comment on an activity (unified - saves to appropriate table based on entityType)
  app.post("/api/activities/:activityId/comments", requireAuth, async (req, res, next) => {
    try {
      const { activityId } = req.params;
      const userId = req.user!.id;
      const { content, parentCommentId } = req.body;
      
      // Get the activity to determine entityType
      const activity = await storage.getActivityById(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Activity not found" });
      }
      
      let comment;
      
      // Save comment to the appropriate table based on entityType
      if (activity.entityType === 'todo' && activity.entityId) {
        comment = await storage.createTodoComment({
          todoId: activity.entityId,
          userId,
          content,
          mentionedUserIds: [] // We can add mention parsing later if needed
        });
      } else if (activity.entityType === 'issue' && activity.entityId) {
        comment = await storage.createIssueComment({
          issueId: activity.entityId,
          userId,
          content,
          mentionedUserIds: []
        });
      } else {
        // For other activity types, use activity comments
        comment = await storage.createActivityComment({
          activityId,
          userId,
          content,
          parentCommentId: parentCommentId || null
        });
      }
      
      // Send notification based on entity type
      if (activity.entityType === 'todo' || activity.entityType === 'issue') {
        // For todos/issues, notify the owner/reporter
        if (activity.userId !== userId) {
          await storage.createNotification({
            userId: activity.userId,
            type: "activity_commented",
            title: "New Comment",
            message: `${req.user!.name} commented on your ${activity.entityType}`,
            metadata: { activityId, commentId: comment.id, entityType: activity.entityType, entityId: activity.entityId }
          });
        }
      } else {
        // For activity comments, handle replies
        if (parentCommentId) {
          const parentComment = await storage.getCommentById(parentCommentId);
          if (parentComment && parentComment.userId !== userId) {
            await storage.createNotification({
              userId: parentComment.userId,
              type: "comment_replied",
              title: "Comment Reply",
              message: `${req.user!.name} replied to your comment`,
              metadata: { activityId, commentId: comment.id, parentCommentId }
            });
          }
        } else if (activity.userId !== userId) {
          await storage.createNotification({
            userId: activity.userId,
            type: "activity_commented",
            title: "New Comment",
            message: `${req.user!.name} commented on your activity`,
            metadata: { activityId, commentId: comment.id }
          });
        }
      }
      
      res.json(comment);
    } catch (error) {
      next(error);
    }
  });

  // Delete a comment
  app.delete("/api/comments/:commentId", requireAuth, async (req, res, next) => {
    try {
      const { commentId } = req.params;
      const userId = req.user!.id;
      
      // Get the comment to check ownership
      const comment = await storage.getCommentById(commentId);
      if (!comment) {
        return res.status(404).json({ message: "Comment not found" });
      }
      
      // Only the comment author can delete it
      if (comment.userId !== userId) {
        return res.status(403).json({ message: "You can only delete your own comments" });
      }
      
      await storage.deleteActivityComment(commentId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Get team info - requires auth for private teams, public access for invite pages
  app.get("/api/teams/:teamId", async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const team = await storage.getTeam(teamId);
      
      if (!team) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      // PRIVACY: If team is private, require authentication and membership
      if (team.isPrivate) {
        if (!req.isAuthenticated() || !req.user) {
          return res.status(401).json({ message: "Authentication required" });
        }
        
        const accessCheck = await checkPrivateTeamAccess(req.user.id, teamId, req.user.companyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ message: accessCheck.reason || "Access denied" });
        }
      }
      
      res.json(team);
    } catch (error) {
      next(error);
    }
  });

  // Join team as new user
  app.post("/api/join-team", async (req, res, next) => {
    try {
      const { name, username, password, teamId, companyId } = req.body;
      
      // Check if user already exists
      const existingUser = await storage.getUserByUsername(username);
      if (existingUser) {
        return res.status(400).json({ message: "User with this email already exists" });
      }

      // Create the new user
      const hashedPassword = await hashPassword(password);
      const newUser = await storage.createUser({
        name,
        username,
        role: "team_member",
        companyId,
        password: hashedPassword,
      });

      // Create a private team for the new user
      const privateTeam = await storage.createTeam({
        name: `${name}'s Private Space`,
        description: `Private workspace for ${name}`,
        companyId,
        leaderId: newUser.id,
        isPrivate: true,
        isPersonalSpace: true,
      });

      // Add the user to their private team
      await storage.addTeamMember({
        teamId: privateTeam.id,
        userId: newUser.id,
      });

      // Add user to the invited team
      await storage.addTeamMember({
        teamId,
        userId: newUser.id,
      });

      // Send welcome email to the new user
      try {
        const team = await storage.getTeam(teamId);
        const company = await storage.getCompany(companyId);
        
        const welcomeEmailSent = await sendWelcomeEmail(
          username,
          name,
          company?.name || 'Your Team'
        );
        
        if (welcomeEmailSent) {
          console.log(`Welcome email sent successfully to ${username}`);
        } else {
          console.error(`Failed to send welcome email to ${username}`);
        }
      } catch (emailError) {
        console.error('Error sending welcome email:', emailError);
        // Don't fail the request if email fails - user was still created
      }

      res.status(201).json({ 
        message: "Successfully joined team", 
        user: { id: newUser.id, name: newUser.name, username: newUser.username, companyId: newUser.companyId }
      });
    } catch (error) {
      next(error);
    }
  });

  // Join team as existing user
  app.post("/api/join-existing-user", requireAuth, async (req, res, next) => {
    try {
      const { teamId, userId } = req.body;
      
      // Verify the team exists
      const team = await storage.getTeam(teamId);
      if (!team) {
        return res.status(404).json({ message: "Team not found" });
      }
      
      // Check if user is already a member
      const teamMembers = await storage.getTeamMembers(teamId);
      const isAlreadyMember = teamMembers.some(member => member.id === userId);
      
      if (isAlreadyMember) {
        return res.status(400).json({ message: "You are already a member of this team" });
      }
      
      // Add user to the team
      await storage.addTeamMember({
        teamId,
        userId,
      });
      
      res.json({ message: "Successfully joined team" });
    } catch (error) {
      next(error);
    }
  });

  // Regenerate all QR codes (for fixing URL issues)
  app.post("/api/regenerate-qr-codes", requireAuth, async (req, res, next) => {
    try {
      // Clear all existing QR codes so they get regenerated with correct URLs
      const teams = await storage.getTeamsByCompany(req.user!.companyId, req.user!.id);
      
      for (const team of teams) {
        await storage.updateTeamQRCode(team.id, ""); // Clear QR code
      }
      
      res.json({ message: "QR codes will be regenerated on next access" });
    } catch (error) {
      next(error);
    }
  });

  // Test Daily.co API key (diagnostic endpoint)
  // Temporarily removing auth to test API key
  app.get("/api/rooms/test-api-key", async (req, res, next) => {
    try {
      const result = await testDailyApiKey();
      if (result.success) {
        res.json(result);
      } else {
        res.status(401).json(result);
      }
    } catch (error) {
      next(error);
    }
  });

  // Get or create personal room for the current user
  app.get("/api/rooms/personal", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const userName = req.user!.name;
      
      // Check if user already has a personal room (with explicit ordering for consistency)
      const existingRoom = await db
        .select()
        .from(rooms)
        .where(
          and(
            eq(rooms.createdBy, userId),
            eq(rooms.isPersonal, true),
            eq(rooms.isActive, true)
          )
        )
        .orderBy(desc(rooms.createdAt))
        .limit(1);
      
      if (existingRoom.length > 0) {
        return res.json(existingRoom[0]);
      }
      
      // Room not in database, check if it exists in Daily.co
      const dailyRoomName = `personal-${userId}`;
      const roomName = `${userName}'s Personal Room`;
      
      let dailyRoom;
      
      // First, try to fetch existing room from Daily.co
      dailyRoom = await getDailyRoom(dailyRoomName);
      
      if (dailyRoom) {
        // Room exists in Daily.co but not in database - sync it
        console.log('✅ Found existing room in Daily.co, syncing to database:', dailyRoomName);
        
        try {
          const [syncedRoom] = await db
            .insert(rooms)
            .values({
              name: roomName,
              dailyRoomName: dailyRoom.name,
              dailyRoomUrl: dailyRoom.url,
              teamId: null,
              createdBy: userId,
              isPersonal: true,
              isActive: true,
            })
            .returning();
          
          return res.json(syncedRoom);
        } catch (insertError: any) {
          // Insert failed - likely because room already exists in DB
          // Query for ANY existing personal room for this user (even if inactive)
          console.log('⚠️ Sync insert failed, querying for existing room:', insertError.message);
          
          const existingRoomRetry = await db
            .select()
            .from(rooms)
            .where(
              and(
                eq(rooms.createdBy, userId),
                eq(rooms.isPersonal, true)
                // Don't filter by isActive - room might be inactive
              )
            )
            .orderBy(desc(rooms.createdAt))
            .limit(1);
          
          if (existingRoomRetry.length > 0) {
            const room = existingRoomRetry[0];
            
            // If room is inactive, reactivate it
            if (!room.isActive) {
              console.log('🔄 Reactivating inactive personal room');
              const [reactivatedRoom] = await db
                .update(rooms)
                .set({ isActive: true })
                .where(eq(rooms.id, room.id))
                .returning();
              
              return res.json(reactivatedRoom);
            }
            
            console.log('✅ Found existing room in database after sync failure');
            return res.json(room);
          }
          
          // If still not found, something is seriously wrong
          console.error('❌ Room exists in Daily.co but cannot sync or find in database');
          throw insertError;
        }
      }
      
      // Room doesn't exist in Daily.co, proceed to create it
      console.log('ℹ️ Room does not exist in Daily.co, will create new one:', dailyRoomName);
      
      // Room doesn't exist anywhere, create it
      try {
        // Create Daily.co room
        dailyRoom = await createDailyRoom({
          name: dailyRoomName,
          privacy: 'public', // Public so anyone can join with the link
          properties: {
            enable_chat: true,
            enable_screenshare: true,
            enable_recording: 'cloud', // Enable cloud recording
            enable_transcription: true, // Enable transcription
            enable_transcription_storage: true, // Store transcripts
          }
        });
      } catch (dailyError: any) {
        console.error('❌ Daily.co room creation failed:', dailyError);
        
        if (dailyError instanceof DailyAPIError || dailyError.name === 'DailyAPIError') {
          return res.status(dailyError.status || 500).json({
            message: dailyError.message,
            error: dailyError.error,
            details: dailyError.details
          });
        }
        
        const errorMessage = dailyError?.message || "Unknown error";
        return res.status(500).json({ 
          message: `Failed to create Daily.co room: ${errorMessage}`,
          error: String(dailyError)
        });
      }
      
      // Save room to database with explicit user ownership
      const [newRoom] = await db
        .insert(rooms)
        .values({
          name: roomName,
          dailyRoomName: dailyRoom.name,
          dailyRoomUrl: dailyRoom.url,
          teamId: null, // Personal rooms don't belong to a team
          createdBy: userId,
          isPersonal: true,
          isActive: true,
        })
        .returning();
      
      // Verify ownership by re-querying with user constraint
      const verifiedRoom = await db
        .select()
        .from(rooms)
        .where(
          and(
            eq(rooms.id, newRoom.id),
            eq(rooms.createdBy, userId)
          )
        )
        .limit(1);
      
      if (verifiedRoom.length === 0) {
        // This should never happen, but if it does, it's a critical security issue
        console.error('❌ SECURITY: Personal room ownership verification failed for user', userId);
        return res.status(500).json({ 
          message: 'Failed to verify room ownership',
        });
      }
      
      res.json(verifiedRoom[0]);
    } catch (error) {
      next(error);
    }
  });

  // Update personal room settings (target team for storing items)
  app.patch("/api/rooms/personal", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { teamId } = req.body;
      
      // Find user's personal room
      const [personalRoom] = await db
        .select()
        .from(rooms)
        .where(
          and(
            eq(rooms.createdBy, userId),
            eq(rooms.isPersonal, true),
            eq(rooms.isActive, true)
          )
        )
        .limit(1);
      
      if (!personalRoom) {
        return res.status(404).json({ message: "Personal room not found" });
      }
      
      // If teamId is provided, verify user has access to that team
      if (teamId) {
        const [teamMembership] = await db
          .select()
          .from(teamMembers)
          .where(
            and(
              eq(teamMembers.teamId, teamId),
              eq(teamMembers.userId, userId)
            )
          )
          .limit(1);
        
        if (!teamMembership) {
          return res.status(403).json({ message: "You don't have access to this team" });
        }
      }
      
      // Update the room's teamId
      const [updatedRoom] = await db
        .update(rooms)
        .set({ teamId: teamId || null })
        .where(eq(rooms.id, personalRoom.id))
        .returning();
      
      res.json(updatedRoom);
    } catch (error) {
      next(error);
    }
  });

  // Recreate personal room (delete old one and create new one with updated settings)
  app.post("/api/rooms/personal/recreate", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Find and delete existing personal room
      const existingRooms = await db
        .select()
        .from(rooms)
        .where(
          and(
            eq(rooms.createdBy, userId),
            eq(rooms.isPersonal, true),
            eq(rooms.isActive, true)
          )
        );
      
      // Delete all existing personal rooms (should only be one, but just in case)
      for (const room of existingRooms) {
        // Delete from Daily.co
        await deleteDailyRoom(room.dailyRoomName);
        
        // Mark as inactive in database
        await db
          .update(rooms)
          .set({ isActive: false })
          .where(eq(rooms.id, room.id));
      }
      
      // Now when they call GET /api/rooms/personal, it will create a new one with recording enabled
      res.json({ message: "Personal room will be recreated with updated settings" });
    } catch (error) {
      next(error);
    }
  });

  // Sync existing personal room from Daily.co to database
  app.post("/api/rooms/personal/sync", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const userName = req.user!.name;
      
      // Check if user already has a personal room in database
      const existingRoom = await db
        .select()
        .from(rooms)
        .where(
          and(
            eq(rooms.createdBy, userId),
            eq(rooms.isPersonal, true),
            eq(rooms.isActive, true)
          )
        )
        .limit(1);
      
      if (existingRoom.length > 0) {
        return res.json({ 
          message: "Personal room already exists in database",
          room: existingRoom[0]
        });
      }
      
      // Try to fetch existing room from Daily.co
      const dailyRoomName = `personal-${userId}`;
      const dailyRoom = await getDailyRoom(dailyRoomName);
      
      if (!dailyRoom) {
        return res.status(404).json({ 
          message: "No personal room found in Daily.co. Please create one first.",
        });
      }
      
      // Save room to database
      const [newRoom] = await db
        .insert(rooms)
        .values({
          name: `${userName}'s Personal Room`,
          dailyRoomName: dailyRoom.name,
          dailyRoomUrl: dailyRoom.url,
          teamId: null,
          createdBy: userId,
          isPersonal: true,
          isActive: true,
        })
        .returning();
      
      res.json({ 
        message: "Personal room synced successfully from Daily.co",
        room: newRoom
      });
    } catch (error) {
      next(error);
    }
  });

  // Rooms - Daily.co video conference rooms (filtered by active company)
  app.get("/api/rooms", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Get all rooms for teams the user belongs to - filtered by active company
      const userTeams = await storage.getUserTeams(userId, companyId);
      const teamIds = userTeams.map(team => team.id);
      
      if (teamIds.length === 0) {
        return res.json([]);
      }
      
      const allRooms = await db
        .select()
        .from(rooms)
        .where(
          and(
            inArray(rooms.teamId, teamIds),
            eq(rooms.isActive, true),
            eq(rooms.isPersonal, false) // Explicitly exclude personal rooms from team rooms list
          )
        )
        .orderBy(desc(rooms.createdAt));
      
      res.json(allRooms);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/rooms", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const validatedData = insertRoomSchema.parse(req.body);
      
      // Verify user has access to the team - filtered by active company
      const userTeams = await storage.getUserTeams(userId, companyId);
      const hasAccess = userTeams.some(team => team.id === validatedData.teamId);
      
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      // Generate unique room name for Daily.co
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(7);
      const dailyRoomName = `room-${timestamp}-${randomStr}`;
      
      let dailyRoom;
      try {
        // Create Daily.co room
        dailyRoom = await createDailyRoom({
          name: dailyRoomName,
          privacy: 'public',
          properties: {
            enable_chat: true,
            enable_screenshare: true,
            enable_recording: 'cloud', // Enable cloud recording
            enable_transcription: true, // Enable transcription
            enable_transcription_storage: true, // Store transcripts
          }
        });
      } catch (dailyError: any) {
        // Handle specific Daily.co errors with structured error responses
        console.error('❌ Daily.co room creation failed:', dailyError);
        
        // Check if it's a DailyAPIError with structured data
        if (dailyError instanceof DailyAPIError || dailyError.name === 'DailyAPIError') {
          return res.status(dailyError.status || 500).json({
            message: dailyError.message,
            error: dailyError.error,
            details: dailyError.details
          });
        }
        
        // Fallback for other error types
        const errorMessage = dailyError?.message || "Unknown error";
        
        if (errorMessage.includes("Invalid Daily.co API key") || errorMessage.includes("authentication")) {
          return res.status(401).json({ 
            message: "Daily.co authentication failed",
            error: "Invalid API Key",
            details: "The Daily.co API key is invalid or not configured properly. Please contact your administrator."
          });
        }
        
        return res.status(503).json({ 
          message: "Video service temporarily unavailable",
          error: "Service Error",
          details: errorMessage
        });
      }
      
      try {
        // Create room in database
        const [newRoom] = await db
          .insert(rooms)
          .values({
            name: validatedData.name,
            dailyRoomName: dailyRoom.name,
            dailyRoomUrl: dailyRoom.url,
            teamId: validatedData.teamId,
            createdBy: userId,
            isActive: true,
          })
          .returning();
        
        res.status(201).json(newRoom);
      } catch (dbError) {
        // Rollback: Delete the Daily.co room if database insert fails
        console.error('Failed to save room to database, rolling back Daily.co room:', dbError);
        await deleteDailyRoom(dailyRoom.name);
        throw dbError;
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid room data", errors: error.errors });
      }
      next(error);
    }
  });

  app.delete("/api/rooms/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Get the room
      const [room] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, id))
        .limit(1);
      
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }
      
      // Verify user has access to the team
      const userTeams = await storage.getUserTeams(userId);
      const hasAccess = userTeams.some(team => team.id === room.teamId);
      
      if (!hasAccess && room.createdBy !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Delete from Daily.co (best effort - continue even if it fails)
      await deleteDailyRoom(room.dailyRoomName);
      
      // Mark as inactive in database
      await db
        .update(rooms)
        .set({ isActive: false })
        .where(eq(rooms.id, id));
      
      res.json({ message: "Room deleted successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Meeting Token - Get a Daily.co meeting token for joining a room with user identity
  app.post("/api/rooms/:id/meeting-token", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Get user details for the token
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Get the room
      const [room] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, id))
        .limit(1);
      
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }
      
      // Verify user has access to the room
      if (room.isPersonal) {
        // For personal rooms, only the creator can join
        if (room.createdBy !== userId) {
          return res.status(403).json({ message: "Access denied to this personal room" });
        }
      } else {
        // For team rooms, user must be a member of the team
        const userTeams = await storage.getUserTeams(userId);
        const hasAccess = userTeams.some(team => team.id === room.teamId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied - you must be a team member" });
        }
      }
      
      // Generate meeting token with user identity
      const isOwner = room.createdBy === userId;
      const userName = user.username || user.email?.split('@')[0] || 'Guest';
      
      const token = await createMeetingToken({
        roomName: room.dailyRoomName,
        userId: userId,
        userName: userName,
        userEmail: user.email || undefined,
        isOwner: isOwner,
        enableRecording: true,
        enableTranscription: true,
        expirationMinutes: 240, // 4 hours
      });
      
      if (!token) {
        return res.status(500).json({ message: "Failed to create meeting token" });
      }
      
      res.json({ 
        token,
        roomUrl: room.dailyRoomUrl,
        roomName: room.dailyRoomName,
        userName,
        userId,
        isOwner
      });
    } catch (error) {
      next(error);
    }
  });

  // Daily.co API key validation endpoint (admin only)
  app.get("/api/daily/validate", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const user = await storage.getUser(userId);
      
      // Only allow company admins to check API key status
      if (!user || user.role !== 'company_admin') {
        return res.status(403).json({ message: "Admin access required" });
      }
      
      const validationResult = await testDailyApiKey();
      res.json(validationResult);
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Get active session for a room
  app.get("/api/rooms/:id/meeting-session", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Get the room
      const [room] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, id))
        .limit(1);
      
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Verify access - must be room creator or team member
      if (room.isPersonal) {
        if (room.createdBy !== userId) {
          return res.status(403).json({ message: "Access denied to this personal room" });
        }
      } else {
        const userTeams = await storage.getUserTeams(userId);
        const hasAccess = userTeams.some(team => team.id === room.teamId);
        if (!hasAccess && room.createdBy !== userId) {
          return res.status(403).json({ message: "Access denied - you must be a team member" });
        }
      }
      
      const session = await meetingAssistant.getSessionByRoomName(room.dailyRoomName);
      
      if (!session) {
        return res.status(404).json({ message: "No active meeting session" });
      }
      
      // Include room's teamId in the response for team member filtering
      res.json({
        ...session,
        roomTeamId: room.teamId,
      });
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Start a live meeting session when user joins
  app.post("/api/rooms/:id/start-session", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Get the room
      const [room] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, id))
        .limit(1);
      
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Verify access - must be room creator or team member
      if (room.isPersonal) {
        if (room.createdBy !== userId) {
          return res.status(403).json({ message: "Access denied to this personal room" });
        }
      } else {
        const userTeams = await storage.getUserTeams(userId);
        const hasAccess = userTeams.some(team => team.id === room.teamId);
        if (!hasAccess && room.createdBy !== userId) {
          return res.status(403).json({ message: "Access denied - you must be a team member" });
        }
      }
      
      // Start or get existing session
      const sessionId = await meetingAssistant.startSession(room.dailyRoomName);
      const session = await meetingAssistant.getSessionByRoomName(room.dailyRoomName);
      
      // Add this user as a participant
      const user = await storage.getUser(userId);
      if (user) {
        await meetingAssistant.addParticipant({
          sessionId,
          participantId: `user-${userId}`,
          userId,
          userName: `${user.firstName} ${user.lastName}`.trim() || user.email,
        });
      }
      
      console.log(`🎬 Started/joined meeting session ${sessionId} for room ${room.dailyRoomName} by user ${userId}`);
      
      res.json({ sessionId, session });
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - End a live meeting session when user leaves
  app.post("/api/rooms/:id/end-session", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Get the room
      const [room] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, id))
        .limit(1);
      
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Verify access - must be room creator or team member
      if (room.isPersonal) {
        if (room.createdBy !== userId) {
          return res.status(403).json({ message: "Access denied to this personal room" });
        }
      } else {
        const userTeams = await storage.getUserTeams(userId);
        const hasAccess = userTeams.some(team => team.id === room.teamId);
        if (!hasAccess && room.createdBy !== userId) {
          return res.status(403).json({ message: "Access denied - you must be a team member" });
        }
      }
      
      // End the session (generates summary if there was transcript data)
      await meetingAssistant.endSession(room.dailyRoomName, true);
      
      console.log(`🔚 Ended meeting session for room ${room.dailyRoomName} by user ${userId}`);
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Get live presence for all rooms the user has access to
  app.get("/api/rooms/presence", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Get all rooms user has access to (personal + team rooms)
      const userTeams = await storage.getUserTeams(userId, companyId);
      const teamIds = userTeams.map(team => team.id);
      
      // Get personal room
      const [personalRoom] = await db
        .select()
        .from(rooms)
        .where(
          and(
            eq(rooms.createdBy, userId),
            eq(rooms.isPersonal, true),
            eq(rooms.isActive, true)
          )
        )
        .limit(1);
      
      // Get team rooms
      let teamRooms: { id: string; dailyRoomName: string }[] = [];
      if (teamIds.length > 0) {
        teamRooms = await db
          .select({ id: rooms.id, dailyRoomName: rooms.dailyRoomName })
          .from(rooms)
          .where(
            and(
              inArray(rooms.teamId, teamIds),
              eq(rooms.isActive, true),
              eq(rooms.isPersonal, false)
            )
          );
      }
      
      // Combine all rooms
      const allRooms = [
        ...(personalRoom ? [{ id: personalRoom.id, dailyRoomName: personalRoom.dailyRoomName }] : []),
        ...teamRooms
      ];
      
      // Fetch presence for each room in parallel
      const presenceResults: { 
        roomId: string; 
        isActive: boolean; 
        participants: { id: string; userName: string | null; userId: string | null; profilePhotoPath: string | null }[] 
      }[] = [];
      
      await Promise.all(
        allRooms.map(async (room) => {
          const presence = await getRoomPresence(room.dailyRoomName);
          if (presence) {
            // Get user IDs from participants to look up their profile info
            const participantUserIds = presence.participants
              .map(p => p.user_id)
              .filter((id): id is string => !!id);
            
            // Look up user profile info from database (scoped to user's company for tenant isolation)
            let userProfiles: Map<string, { name: string; profilePhotoPath: string | null }> = new Map();
            if (participantUserIds.length > 0) {
              const usersData = await db
                .select({ id: users.id, name: users.name, profilePhotoPath: users.profilePhotoPath })
                .from(users)
                .where(and(
                  inArray(users.id, participantUserIds),
                  eq(users.companyId, companyId)
                ));
              usersData.forEach(u => userProfiles.set(u.id, { name: u.name, profilePhotoPath: u.profilePhotoPath }));
            }
            
            presenceResults.push({
              roomId: room.id,
              isActive: presence.isActive,
              participants: presence.participants.map(p => {
                const userProfile = p.user_id ? userProfiles.get(p.user_id) : null;
                return {
                  id: p.id,
                  userName: userProfile?.name || p.user_name || null,
                  userId: p.user_id || null,
                  profilePhotoPath: userProfile?.profilePhotoPath 
                    ? userProfile.profilePhotoPath 
                    : (p.user_id ? `/api/avatar/${p.user_id}` : null)
                };
              })
            });
          } else {
            presenceResults.push({
              roomId: room.id,
              isActive: false,
              participants: []
            });
          }
        })
      );
      
      res.json(presenceResults);
    } catch (error) {
      next(error);
    }
  });

  // Helper to verify meeting session access with tenant isolation
  async function verifySessionAccess(sessionId: string, userId: string, userCompanyId: string): Promise<{ allowed: boolean; message?: string }> {
    if (!userCompanyId) {
      return { allowed: false, message: "Company context required" };
    }

    const sessionWithContext = await db
      .select({
        session: liveMeetingSessions,
        room: rooms,
        team: teams,
        roomOwner: users,
      })
      .from(liveMeetingSessions)
      .innerJoin(rooms, eq(liveMeetingSessions.roomId, rooms.id))
      .leftJoin(teams, eq(rooms.teamId, teams.id))
      .leftJoin(users, eq(rooms.createdBy, users.id))
      .where(eq(liveMeetingSessions.id, sessionId))
      .limit(1);
    
    if (sessionWithContext.length === 0) {
      return { allowed: false, message: "Session not found" };
    }

    const { session, room, team, roomOwner } = sessionWithContext[0];

    if (room.isPersonal) {
      if (room.createdBy !== userId) {
        return { allowed: false, message: "Access denied to this personal room session" };
      }
      if (roomOwner && roomOwner.companyId !== userCompanyId) {
        return { allowed: false, message: "Access denied - session belongs to different organization" };
      }
    } else {
      if (team && team.companyId !== userCompanyId) {
        return { allowed: false, message: "Access denied - session belongs to different organization" };
      }
      const userTeams = await storage.getUserTeams(userId);
      const hasAccess = userTeams.some(t => t.id === room.teamId);
      if (!hasAccess && room.createdBy !== userId) {
        return { allowed: false, message: "Access denied - you must be a team member" };
      }
    }

    return { allowed: true };
  }

  // Meeting Assistant - Enable/disable AI assistant for a session
  app.post("/api/meeting-sessions/:sessionId/ai-assistant", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const { enabled } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      const accessCheck = await verifySessionAccess(sessionId, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }
      
      await meetingAssistant.enableAIAssistant(sessionId, enabled === true);
      
      res.json({ success: true, aiAssistantEnabled: enabled === true });
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Get suggestions for a session
  app.get("/api/meeting-sessions/:sessionId/suggestions", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      const accessCheck = await verifySessionAccess(sessionId, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }
      
      const suggestions = await meetingAssistant.getSessionSuggestions(sessionId);
      
      res.json(suggestions);
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Get session summary
  app.get("/api/meeting-sessions/:sessionId/summary", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      const accessCheck = await verifySessionAccess(sessionId, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }

      const summaryData = await meetingAssistant.getSessionSummary(sessionId);
      
      if (!summaryData) {
        return res.status(404).json({ message: "Session not found" });
      }

      res.json(summaryData);
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Regenerate session summary
  app.post("/api/meeting-sessions/:sessionId/summary/regenerate", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      const accessCheck = await verifySessionAccess(sessionId, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }

      const summary = await meetingAssistant.generateMeetingSummary(sessionId);
      
      if (!summary) {
        return res.status(400).json({ message: "Failed to generate summary - no transcript found" });
      }

      res.json({ summary });
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Update suggestion status (accept/reject/modify)
  app.patch("/api/meeting-suggestions/:suggestionId", requireAuth, async (req, res, next) => {
    try {
      const { suggestionId } = req.params;
      const { status, createdItemId } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      if (!['accepted', 'rejected', 'modified'].includes(status)) {
        return res.status(400).json({ message: "Invalid status" });
      }

      // Get the suggestion's session and verify access
      const [suggestion] = await db
        .select()
        .from(aiMeetingSuggestions)
        .where(eq(aiMeetingSuggestions.id, suggestionId))
        .limit(1);

      if (!suggestion) {
        return res.status(404).json({ message: "Suggestion not found" });
      }

      const accessCheck = await verifySessionAccess(suggestion.sessionId, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }
      
      await meetingAssistant.updateSuggestionStatus(suggestionId, status, userId, createdItemId);
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Accept suggestion (creates todo/issue)
  app.post("/api/meeting-suggestions/:suggestionId/accept", requireAuth, async (req, res, next) => {
    try {
      const { suggestionId } = req.params;
      const { assigneeId, modifiedTitle, modifiedDescription, dueDate } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      // Use leftJoin for teams since personal rooms don't have a teamId
      const suggestionWithContext = await db
        .select({
          suggestion: aiMeetingSuggestions,
          session: liveMeetingSessions,
          room: rooms,
          team: teams,
        })
        .from(aiMeetingSuggestions)
        .innerJoin(liveMeetingSessions, eq(aiMeetingSuggestions.sessionId, liveMeetingSessions.id))
        .innerJoin(rooms, eq(liveMeetingSessions.roomId, rooms.id))
        .leftJoin(teams, eq(rooms.teamId, teams.id))
        .where(eq(aiMeetingSuggestions.id, suggestionId))
        .limit(1);

      if (suggestionWithContext.length === 0) {
        return res.status(404).json({ message: "Suggestion not found" });
      }

      const { suggestion, session, room, team } = suggestionWithContext[0];

      if (suggestion.status === 'accepted') {
        return res.status(400).json({ message: "Suggestion already accepted" });
      }

      if (session.dailyRoomName !== room.dailyRoomName) {
        console.error(`⚠️ SECURITY: Session dailyRoomName mismatch - session: ${session.dailyRoomName}, room: ${room.dailyRoomName}`);
        return res.status(403).json({ message: "Security validation failed" });
      }

      const accessCheck = await verifySessionAccess(session.id, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }

      // For personal rooms (no team), use user's first team or create item without team
      let teamId: string | null = null;
      
      if (team) {
        // Room has a team - verify access
        if (team.companyId !== userCompanyId) {
          return res.status(403).json({ message: "Access denied - team belongs to different organization" });
        }
        const hasTeamAccess = await checkUserAccessToTeam(userId, team.id, userCompanyId);
        if (!hasTeamAccess) {
          return res.status(403).json({ message: "You don't have access to this team" });
        }
        teamId = team.id;
      } else {
        // Personal room - verify user owns this room before using their personal space
        if (room.isPersonal) {
          if (room.createdBy !== userId) {
            // User is a guest in someone else's personal room - don't allow adding to their space
            return res.status(403).json({ message: "Only the room owner can add items from personal rooms" });
          }
          
          // Check if room has a configured target team
          if (room.teamId) {
            // Verify user still has access to this team
            const [teamMembership] = await db
              .select()
              .from(teamMembers)
              .where(and(
                eq(teamMembers.teamId, room.teamId),
                eq(teamMembers.userId, userId)
              ))
              .limit(1);
            
            if (teamMembership) {
              teamId = room.teamId;
            } else {
              // User lost access to the configured team, fall back to personal space
              const [personalTeam] = await db
                .select({ id: teams.id })
                .from(teams)
                .where(and(
                  eq(teams.companyId, userCompanyId),
                  eq(teams.isPersonalSpace, true),
                  eq(teams.leaderId, userId)
                ))
                .limit(1);
              
              if (personalTeam) {
                teamId = personalTeam.id;
              } else {
                return res.status(400).json({ message: "No team found to assign this item to" });
              }
            }
          } else {
            // No target team configured - use personal team space
            const [personalTeam] = await db
              .select({ id: teams.id })
              .from(teams)
              .where(and(
                eq(teams.companyId, userCompanyId),
                eq(teams.isPersonalSpace, true),
                eq(teams.leaderId, userId)
              ))
              .limit(1);
            
            if (personalTeam) {
              teamId = personalTeam.id;
            } else {
              return res.status(400).json({ message: "Personal team space not found" });
            }
          }
        } else {
          // Non-personal room without a team - shouldn't happen but handle gracefully
          return res.status(400).json({ message: "Room is not associated with a team" });
        }
      }
      const title = modifiedTitle || suggestion.title;
      const description = modifiedDescription !== undefined ? modifiedDescription : suggestion.description;
      
      // Map AI priority strings to database enum values
      const mapPriorityToEnum = (aiPriority: string | null | undefined): "1" | "2" | "3" | "4" | "5" => {
        if (!aiPriority) return "3"; // Default to medium
        const lower = aiPriority.toLowerCase();
        if (lower === 'high' || lower === 'urgent' || lower === '1' || lower === '2') return "2";
        if (lower === 'low' || lower === '4' || lower === '5') return "4";
        return "3"; // medium
      };
      
      const priority = mapPriorityToEnum(suggestion.priority);

      let result: { type: string; item: any } | null = null;

      await db.transaction(async (tx) => {
        const lockResult = await tx.execute(sql`
          SELECT * FROM ai_meeting_suggestions 
          WHERE id = ${suggestionId} AND status = 'pending'
          FOR UPDATE SKIP LOCKED
        `);

        if (!lockResult.rows || lockResult.rows.length === 0) {
          throw new Error('Suggestion already processed');
        }

        const lockedSuggestion = lockResult.rows[0] as any;

        if (suggestion.type === 'todo') {
          const [createdTodo] = await tx
            .insert(todos)
            .values({
              title,
              description,
              teamId,
              createdBy: userId,
              assigneeId: assigneeId || null,
              status: 'not_started',
              priority,
              dueDate: dueDate ? new Date(dueDate) : null,
            })
            .returning();

          await tx
            .update(aiMeetingSuggestions)
            .set({
              status: 'accepted',
              respondedAt: new Date(),
              respondedByUserId: userId,
              createdTodoId: createdTodo.id,
            })
            .where(eq(aiMeetingSuggestions.id, suggestionId));

          result = { type: 'todo', item: createdTodo };

        } else if (suggestion.type === 'issue') {
          const [createdIssue] = await tx
            .insert(issues)
            .values({
              title,
              description,
              teamId,
              reporterId: userId,
              assigneeId: assigneeId || null,
              status: 'open',
              priority,
            })
            .returning();

          await tx
            .update(aiMeetingSuggestions)
            .set({
              status: 'accepted',
              respondedAt: new Date(),
              respondedByUserId: userId,
              createdIssueId: createdIssue.id,
            })
            .where(eq(aiMeetingSuggestions.id, suggestionId));

          result = { type: 'issue', item: createdIssue };

        } else {
          await tx
            .update(aiMeetingSuggestions)
            .set({
              status: 'accepted',
              respondedAt: new Date(),
              respondedByUserId: userId,
            })
            .where(eq(aiMeetingSuggestions.id, suggestionId));

          result = { type: suggestion.type, item: null };
        }
      });

      if (result?.item) {
        // Auto-follow: Creator automatically becomes a follower
        try {
          await storage.followEntity(userId, result.type, result.item.id);
          console.log(`👁️ Auto-follow: Creator ${userId} now following ${result.type} ${result.item.id} (from AI suggestion)`);
        } catch (followError) {
          console.error('Failed to auto-follow AI-created item for creator:', followError);
        }
        
        try {
          if (result.type === 'todo') {
            await storage.createTodoActivity({
              todoId: result.item.id,
              userId: userId,
              action: 'created',
              changes: JSON.stringify({ created: true, source: 'ai_meeting_assistant' })
            });
          }
          await storage.createTeamActivity({
            teamId,
            userId,
            action: result.type === 'todo' ? 'created_todo' : 'created_issue',
            entityType: result.type as 'todo' | 'issue',
            entityId: result.item.id,
            entityTitle: title,
            details: 'Created from AI Meeting Assistant suggestion',
          });
        } catch (activityError) {
          console.error('Failed to create activity:', activityError);
        }
      }

      res.json({ 
        success: true, 
        type: result?.type,
        item: result?.item 
      });

    } catch (error: any) {
      if (error.message === 'Suggestion already processed') {
        return res.status(400).json({ message: error.message });
      }
      next(error);
    }
  });

  // Meeting Assistant - Reject suggestion
  app.post("/api/meeting-suggestions/:suggestionId/reject", requireAuth, async (req, res, next) => {
    try {
      const { suggestionId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      const [suggestion] = await db
        .select()
        .from(aiMeetingSuggestions)
        .where(eq(aiMeetingSuggestions.id, suggestionId))
        .limit(1);

      if (!suggestion) {
        return res.status(404).json({ message: "Suggestion not found" });
      }

      const accessCheck = await verifySessionAccess(suggestion.sessionId, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }

      await meetingAssistant.updateSuggestionStatus(suggestionId, 'rejected', userId);
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Receive live transcript from frontend
  app.post("/api/meeting-sessions/:sessionId/transcript", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const { text, timestamp, userId: speakerId, userName, participantId } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      if (!text || text.trim().length === 0) {
        return res.status(400).json({ message: "Transcript text is required" });
      }

      const accessCheck = await verifySessionAccess(sessionId, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }
      
      // Add transcript to meeting assistant for AI processing
      await meetingAssistant.addTranscriptSegment(sessionId, {
        text: text.trim(),
        userId: speakerId || userId,
        userName: userName || req.user!.username || "Unknown",
        timestamp: timestamp || Date.now(),
        confidence: 0.9,
      });
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Meeting Assistant - Get transcript segments for a session
  app.get("/api/meeting-sessions/:sessionId/transcript", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      const accessCheck = await verifySessionAccess(sessionId, userId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.message });
      }
      
      const segments = await db
        .select()
        .from(liveTranscriptSegments)
        .where(eq(liveTranscriptSegments.sessionId, sessionId))
        .orderBy(liveTranscriptSegments.createdAt);
      
      res.json(segments);
    } catch (error) {
      next(error);
    }
  });

  // Recordings - Create a recording record (called when recording-started event fires on frontend)
  app.post("/api/recordings/create", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { roomId, dailyRecordingId } = req.body;

      if (!roomId) {
        return res.status(400).json({ message: "roomId is required" });
      }

      // Get the room
      const [room] = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .limit(1);

      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Verify room access - must be owner of personal room or team member for team rooms
      if (room.isPersonal) {
        // For personal rooms, only the creator can start recording
        if (room.createdBy !== userId) {
          return res.status(403).json({ message: "Only the room owner can start recording in personal rooms" });
        }
      } else {
        // For team rooms, user must be a member of the team
        const userTeams = await storage.getUserTeams(userId);
        const hasAccess = userTeams.some(team => team.id === room.teamId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied - you must be a team member to record in this room" });
        }
      }

      // Create recording record in database
      const [recording] = await db
        .insert(recordings)
        .values({
          roomId: room.id,
          ownerId: userId,
          dailyRecordingId: dailyRecordingId || null,
          status: "in_progress",
          startedAt: new Date(),
        })
        .returning();

      res.json(recording);
    } catch (error) {
      next(error);
    }
  });

  // Recordings - Stop a recording (update database record when recording-stopped event fires)
  app.patch("/api/recordings/:id/stop", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;

      // Get the recording with room info
      const [result] = await db
        .select({
          recording: recordings,
          room: rooms,
        })
        .from(recordings)
        .leftJoin(rooms, eq(recordings.roomId, rooms.id))
        .where(eq(recordings.id, id))
        .limit(1);

      if (!result || !result.recording) {
        return res.status(404).json({ message: "Recording not found" });
      }

      const recording = result.recording;
      const room = result.room;

      // Verify access - must be owner or team admin
      if (recording.ownerId !== userId) {
        // Check if user is team admin for team rooms
        if (room && !room.isPersonal && room.teamId) {
          const user = await storage.getUser(userId);
          const userTeams = await storage.getUserTeams(userId);
          const hasAccess = userTeams.some(team => team.id === room.teamId);
          
          if (!hasAccess || user?.role !== 'company_admin') {
            return res.status(403).json({ message: "Only the recording owner or company admin can stop it" });
          }
        } else {
          return res.status(403).json({ message: "Only the recording owner can stop it" });
        }
      }

      // Calculate duration in seconds
      const durationMs = recording.startedAt ? new Date().getTime() - new Date(recording.startedAt).getTime() : 0;
      const durationSeconds = Math.floor(durationMs / 1000);

      // If recording doesn't have a Daily recording ID, try to find it from Daily.co
      let dailyRecordingId = recording.dailyRecordingId;
      if (!dailyRecordingId && room?.dailyRoomName) {
        console.log(`🔍 Recording ${id} missing Daily ID, looking up from room ${room.dailyRoomName}`);
        try {
          const dailyRecordings = await listRecordingsForRoom(room.dailyRoomName);
          // Find the most recent recording that started around the same time
          const recordingStartTime = recording.startedAt ? new Date(recording.startedAt).getTime() / 1000 : 0;
          const matchingRecording = dailyRecordings.find(dr => {
            const timeDiff = Math.abs(dr.start_ts - recordingStartTime);
            return timeDiff < 120; // Within 2 minutes
          });
          if (matchingRecording) {
            dailyRecordingId = matchingRecording.id;
            console.log(`✅ Found matching Daily recording: ${dailyRecordingId}`);
          } else {
            console.log(`⚠️ No matching Daily recording found. Available:`, dailyRecordings.map(r => ({ id: r.id, start_ts: r.start_ts })));
          }
        } catch (err) {
          console.error('❌ Error looking up Daily recording:', err);
        }
      }

      // Update recording status to processing (will be updated to "ready" by webhook when processing completes)
      const [updatedRecording] = await db
        .update(recordings)
        .set({
          status: "processing",
          endedAt: new Date(),
          durationSeconds,
          dailyRecordingId: dailyRecordingId || recording.dailyRecordingId,
        })
        .where(eq(recordings.id, id))
        .returning();

      res.json(updatedRecording);
    } catch (error) {
      next(error);
    }
  });

  // Recordings - Get all recordings for the current user
  app.get("/api/recordings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { type } = req.query; // 'personal' or 'team'

      let query = db
        .select({
          recording: recordings,
          room: rooms,
        })
        .from(recordings)
        .leftJoin(rooms, eq(recordings.roomId, rooms.id))
        .where(eq(recordings.ownerId, userId));

      const allRecordings = await query.orderBy(desc(recordings.startedAt));

      // Filter by type if specified
      let filteredRecordings = allRecordings;
      if (type === 'personal') {
        filteredRecordings = allRecordings.filter(r => r.room?.isPersonal === true);
      } else if (type === 'team') {
        filteredRecordings = allRecordings.filter(r => r.room?.isPersonal === false);
      }

      res.json(filteredRecordings);
    } catch (error) {
      next(error);
    }
  });

  // Recordings - Get a single recording
  app.get("/api/recordings/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;

      const [result] = await db
        .select({
          recording: recordings,
          room: rooms,
        })
        .from(recordings)
        .leftJoin(rooms, eq(recordings.roomId, rooms.id))
        .where(eq(recordings.id, id))
        .limit(1);

      if (!result) {
        return res.status(404).json({ message: "Recording not found" });
      }

      // Verify access (owner or team member for team rooms)
      if (result.recording.ownerId !== userId) {
        if (result.room && result.room.teamId) {
          const userTeams = await storage.getUserTeams(userId);
          const hasAccess = userTeams.some(team => team.id === result.room!.teamId);
          if (!hasAccess) {
            return res.status(403).json({ message: "Access denied" });
          }
        } else {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  // Recordings - Refresh status from Daily.co for stuck recordings
  // This manually polls Daily.co API to update recording status and fetch transcripts
  app.post("/api/recordings/refresh-status", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Get all processing recordings for this user
      const processingRecordings = await db
        .select()
        .from(recordings)
        .where(
          and(
            eq(recordings.ownerId, userId),
            eq(recordings.status, 'processing')
          )
        );
      
      // Also get ready recordings without transcripts to check for available transcripts
      const readyRecordingsWithoutTranscript = await db
        .select({
          recording: recordings,
          room: rooms,
        })
        .from(recordings)
        .leftJoin(rooms, eq(recordings.roomId, rooms.id))
        .where(
          and(
            eq(recordings.ownerId, userId),
            eq(recordings.status, 'ready'),
            sql`${recordings.transcriptUrl} IS NULL`
          )
        );
      
      console.log(`🔄 Refreshing status for ${processingRecordings.length} processing recordings`);
      console.log(`🔄 Checking transcripts for ${readyRecordingsWithoutTranscript.length} ready recordings`);
      
      const updates: Array<{ id: string; status: string; videoUrl?: string; transcriptUrl?: string }> = [];
      
      // Process recordings that are still processing
      for (const recording of processingRecordings) {
        if (!recording.dailyRecordingId) {
          console.log(`⏭️ Recording ${recording.id} has no Daily recording ID, skipping`);
          continue;
        }
        
        try {
          // Get recording info from Daily.co
          const dailyRecording = await getRecording(recording.dailyRecordingId);
          
          if (!dailyRecording) {
            console.log(`❌ Could not fetch Daily recording ${recording.dailyRecordingId}`);
            continue;
          }
          
          console.log(`📹 Daily recording status for ${recording.dailyRecordingId}:`, dailyRecording.status);
          
          // If recording is ready, get access link and update
          if (dailyRecording.status === 'ready' || dailyRecording.download_link) {
            let downloadLink = dailyRecording.download_link;
            
            // If no download_link in response, try to get access link
            if (!downloadLink) {
              downloadLink = await getRecordingAccessLink(recording.dailyRecordingId);
            }
            
            if (downloadLink) {
              // Update the recording in our database
              await db
                .update(recordings)
                .set({
                  status: 'ready',
                  videoUrl: downloadLink,
                  durationSeconds: dailyRecording.duration || null,
                })
                .where(eq(recordings.id, recording.id));
              
              updates.push({
                id: recording.id,
                status: 'ready',
                videoUrl: downloadLink,
              });
              
              console.log(`✅ Updated recording ${recording.id} to ready with video URL`);
            }
          } else if (dailyRecording.status === 'failed' || dailyRecording.status === 'error') {
            // Mark as failed
            await db
              .update(recordings)
              .set({ status: 'failed' })
              .where(eq(recordings.id, recording.id));
            
            updates.push({
              id: recording.id,
              status: 'failed',
            });
            
            console.log(`❌ Recording ${recording.id} marked as failed`);
          }
        } catch (err) {
          console.error(`Error checking recording ${recording.id}:`, err);
        }
      }
      
      // Check for transcripts for ready recordings that don't have one yet
      for (const { recording, room } of readyRecordingsWithoutTranscript) {
        if (!room?.dailyRoomName) {
          console.log(`⏭️ Recording ${recording.id} has no Daily room name, skipping transcript check`);
          continue;
        }
        
        try {
          console.log(`📝 Checking transcripts for room ${room.dailyRoomName}`);
          const transcripts = await getTranscriptsForRoom(room.dailyRoomName);
          
          if (transcripts && transcripts.length > 0) {
            // Get the most recent transcript
            const latestTranscript = transcripts[transcripts.length - 1];
            console.log(`📝 Found transcript ${latestTranscript.transcriptId || latestTranscript.id}`);
            
            const transcriptId = latestTranscript.transcriptId || latestTranscript.id;
            let transcriptUrl = latestTranscript.link;
            
            // If no link in the response, try to get access link
            if (!transcriptUrl && transcriptId) {
              transcriptUrl = await getTranscriptAccessLink(transcriptId);
            }
            
            if (transcriptUrl) {
              await db
                .update(recordings)
                .set({
                  transcriptUrl: transcriptUrl,
                  dailyTranscriptId: transcriptId,
                })
                .where(eq(recordings.id, recording.id));
              
              updates.push({
                id: recording.id,
                status: 'ready',
                transcriptUrl: transcriptUrl,
              });
              
              console.log(`✅ Updated recording ${recording.id} with transcript URL`);
            }
          } else {
            console.log(`📝 No transcripts found for room ${room.dailyRoomName} yet`);
          }
        } catch (err) {
          console.error(`Error checking transcript for recording ${recording.id}:`, err);
        }
      }
      
      res.json({
        message: `Checked ${processingRecordings.length} processing recordings and ${readyRecordingsWithoutTranscript.length} for transcripts, updated ${updates.length}`,
        updates,
      });
    } catch (error) {
      next(error);
    }
  });

  // Recordings - Get fresh video URL (Daily.co access links expire after ~24 hours)
  app.get("/api/recordings/:id/video-url", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;

      // Get the recording
      const [result] = await db
        .select({
          recording: recordings,
          room: rooms,
        })
        .from(recordings)
        .leftJoin(rooms, eq(recordings.roomId, rooms.id))
        .where(eq(recordings.id, id))
        .limit(1);

      if (!result) {
        return res.status(404).json({ message: "Recording not found" });
      }

      // Verify access (owner or team member for team rooms)
      if (result.recording.ownerId !== userId) {
        if (result.room && result.room.teamId) {
          const userTeams = await storage.getUserTeams(userId);
          const hasAccess = userTeams.some(team => team.id === result.room!.teamId);
          if (!hasAccess) {
            return res.status(403).json({ message: "Access denied" });
          }
        } else {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      // Check if recording is ready
      if (result.recording.status !== 'ready') {
        return res.status(400).json({ message: "Recording is not ready yet" });
      }

      // Get the Daily recording ID
      const dailyRecordingId = result.recording.dailyRecordingId;
      if (!dailyRecordingId) {
        return res.status(400).json({ message: "No Daily recording ID found" });
      }

      // Get a fresh access link from Daily.co
      console.log(`🔄 Getting fresh access link for recording ${id} (Daily ID: ${dailyRecordingId})`);
      const freshVideoUrl = await getRecordingAccessLink(dailyRecordingId);

      if (!freshVideoUrl) {
        return res.status(500).json({ message: "Failed to get video URL from Daily.co" });
      }

      // Update the stored URL for future reference
      await db
        .update(recordings)
        .set({ videoUrl: freshVideoUrl })
        .where(eq(recordings.id, id));

      console.log(`✅ Fresh video URL obtained for recording ${id}`);
      res.json({ videoUrl: freshVideoUrl });
    } catch (error) {
      next(error);
    }
  });

  // Recordings - Get fresh transcript URL (S3 signed URLs expire after ~1 hour)
  app.get("/api/recordings/:id/transcript-url", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;

      // Get the recording
      const [result] = await db
        .select({
          recording: recordings,
          room: rooms,
        })
        .from(recordings)
        .leftJoin(rooms, eq(recordings.roomId, rooms.id))
        .where(eq(recordings.id, id))
        .limit(1);

      if (!result) {
        return res.status(404).json({ message: "Recording not found" });
      }

      // Verify access (owner or team member for team rooms)
      if (result.recording.ownerId !== userId) {
        if (result.room && result.room.teamId) {
          const userTeams = await storage.getUserTeams(userId);
          const hasAccess = userTeams.some(team => team.id === result.room!.teamId);
          if (!hasAccess) {
            return res.status(403).json({ message: "Access denied" });
          }
        } else {
          return res.status(403).json({ message: "Access denied" });
        }
      }

      // Check transcript status first
      const transcriptStatus = result.recording.transcriptStatus;
      
      // If marked as no_audio, return that status
      if (transcriptStatus === 'no_audio') {
        console.log(`🔇 Recording ${id} has no audio - returning no_audio status`);
        return res.json({ 
          status: 'no_audio',
          message: 'This recording has no audio content to transcribe'
        });
      }
      
      // If marked as failed, return that status
      if (transcriptStatus === 'failed') {
        console.log(`❌ Recording ${id} transcript failed - returning failed status`);
        return res.json({ 
          status: 'failed',
          message: result.recording.transcriptError || 'Transcription failed'
        });
      }

      // If we have transcript content stored locally (preferred - never expires)
      if (result.recording.transcriptContent) {
        console.log(`✅ Serving locally stored transcript for recording ${id}`);
        return res.json({ 
          status: 'ready',
          transcriptContent: result.recording.transcriptContent,
          source: 'local'
        });
      }

      // Fallback: Check if we have a batch job ID to get fresh URL from Daily.co
      const batchJobId = result.recording.batchTranscriptJobId;
      if (!batchJobId) {
        // No batch job yet - transcript is pending
        return res.json({ 
          status: 'pending',
          message: "Transcript is being processed, please check back later"
        });
      }

      // Get a fresh access link from Daily.co
      console.log(`🔄 Getting fresh transcript URL for recording ${id} (Job ID: ${batchJobId})`);
      const freshTranscriptUrl = await getBatchProcessorAccessLink(batchJobId);

      if (!freshTranscriptUrl) {
        return res.status(404).json({ message: "Transcript not ready yet - please try again later" });
      }

      // Try to download and store the content for future use
      try {
        const transcriptResponse = await fetch(freshTranscriptUrl);
        if (transcriptResponse.ok) {
          const transcriptContent = await transcriptResponse.text();
          await db
            .update(recordings)
            .set({ 
              transcriptUrl: freshTranscriptUrl,
              transcriptContent: transcriptContent,
              transcriptStatus: 'ready'
            })
            .where(eq(recordings.id, id));
          
          console.log(`✅ Downloaded and stored transcript for recording ${id}`);
          return res.json({ 
            status: 'ready',
            transcriptContent: transcriptContent,
            source: 'downloaded'
          });
        }
      } catch (downloadError) {
        console.warn(`⚠️ Failed to download transcript, falling back to URL: ${downloadError}`);
      }

      // Last resort: return the URL (may expire)
      await db
        .update(recordings)
        .set({ transcriptUrl: freshTranscriptUrl })
        .where(eq(recordings.id, id));

      console.log(`✅ Fresh transcript URL obtained for recording ${id} (content not stored)`);
      res.json({ status: 'ready', transcriptUrl: freshTranscriptUrl, source: 'url' });
    } catch (error) {
      next(error);
    }
  });

  // Daily.co Webhook Handler
  // This endpoint receives webhooks from Daily.co when recordings and transcripts are ready
  // HMAC verification middleware: use raw body for signature verification
  app.post("/api/webhooks/daily",
    express.raw({ type: 'application/json' }),
    async (req, res, next) => {
    try {
      const webhookSecret = process.env.DAILY_WEBHOOK_SECRET;
      const signature = req.get('X-Webhook-Signature');
      const timestamp = req.get('X-Webhook-Timestamp');
      
      // Require webhook secret in production
      if (!webhookSecret) {
        console.error('❌ DAILY_WEBHOOK_SECRET not configured - webhook rejected');
        return res.status(500).json({ message: 'Webhook verification not configured' });
      }
      
      // Validate timestamp to prevent replay attacks (allow 5 minute skew)
      if (timestamp) {
        const webhookTime = parseInt(timestamp);
        const currentTime = Math.floor(Date.now() / 1000);
        const timeDiff = Math.abs(currentTime - webhookTime);
        const maxSkew = 300; // 5 minutes in seconds
        
        if (timeDiff > maxSkew) {
          console.error(`❌ Webhook timestamp too old: ${timeDiff}s difference (max ${maxSkew}s)`);
          return res.status(401).json({ message: 'Webhook timestamp invalid' });
        }
      }
      
      // Verify HMAC signature
      if (!verifyDailyWebhookSignature(req.body, signature, timestamp, webhookSecret)) {
        console.error('❌ Invalid Daily.co webhook signature');
        return res.status(401).json({ message: 'Invalid signature' });
      }
      
      console.log('✅ Daily.co webhook signature verified');

      // Parse the JSON body (since we used raw parser)
      const body = JSON.parse(req.body.toString());
      const eventType = body.type;

      console.log('📥 Received Daily.co webhook:', eventType);
      
      // Respond immediately to avoid timeout
      res.status(200).send('OK');

      // Process the webhook event asynchronously
      if (eventType === 'recording.ready-to-download') {
        const payload = body.payload;
        const dailyRecordingId = payload.recording_id;
        const roomName = payload.room_name;
        const duration = payload.duration; // Duration in seconds
        const downloadLink = payload.download_link;

        console.log(`📹 Recording ready for room: ${roomName}, duration: ${duration}s`);

        // Find the recording in our database by Daily recording ID
        const [recording] = await db
          .select()
          .from(recordings)
          .where(eq(recordings.dailyRecordingId, dailyRecordingId))
          .limit(1);

        if (recording) {
          // Update the recording with video URL and status
          await db
            .update(recordings)
            .set({
              status: 'ready',
              videoUrl: downloadLink,
              durationSeconds: duration,
            })
            .where(eq(recordings.id, recording.id));

          console.log(`✅ Updated recording ${recording.id} with video URL`);
        } else {
          console.warn(`⚠️ Recording not found for Daily recording ID: ${dailyRecordingId}`);
        }
      } else if (eventType === 'transcript.ready-to-download') {
        const payload = body.payload;
        const transcriptId = payload.transcript_id;
        const roomName = payload.room_name;
        const downloadLink = payload.download_link;

        console.log(`📝 Transcript ready for room: ${roomName}`);

        // Find the recording by room name and update with transcript
        // Note: We may need to correlate transcript with recording differently
        // For now, we'll find the most recent "processing" recording for this room
        const [room] = await db
          .select()
          .from(rooms)
          .where(eq(rooms.dailyRoomName, roomName))
          .limit(1);

        if (room) {
          // Look for recordings that are either 'processing' or 'ready' (since recording webhook may arrive first)
          const [recording] = await db
            .select()
            .from(recordings)
            .where(
              and(
                eq(recordings.roomId, room.id),
                or(
                  eq(recordings.status, 'processing'),
                  eq(recordings.status, 'ready')
                ),
                isNull(recordings.transcriptUrl) // Only recordings without a transcript
              )
            )
            .orderBy(desc(recordings.startedAt))
            .limit(1);

          if (recording) {
            await db
              .update(recordings)
              .set({
                transcriptUrl: downloadLink,
                dailyTranscriptId: transcriptId,
              })
              .where(eq(recordings.id, recording.id));

            console.log(`✅ Updated recording ${recording.id} with transcript URL`);
          }
        }
      } else if (eventType === 'recording.error' || eventType === 'transcript.error') {
        const payload = body.payload;
        const errorMessage = payload.error || 'Unknown error';
        
        console.error(`❌ Daily.co error: ${eventType} - ${errorMessage}`);
        
        // If we have a recording ID, mark it as failed
        if (payload.recording_id) {
          const [recording] = await db
            .select()
            .from(recordings)
            .where(eq(recordings.dailyRecordingId, payload.recording_id))
            .limit(1);

          if (recording) {
            await db
              .update(recordings)
              .set({
                status: 'failed',
              })
              .where(eq(recordings.id, recording.id));

            console.log(`⚠️ Marked recording ${recording.id} as failed`);
          }
        }
      } else if (eventType === 'meeting.started') {
        const payload = body.payload;
        const roomName = payload.room;
        
        console.log(`🎬 Meeting started in room: ${roomName}`);
        
        try {
          await meetingAssistant.startSession(roomName);
        } catch (error) {
          console.error('Error starting meeting session:', error);
        }
      } else if (eventType === 'meeting.ended') {
        const payload = body.payload;
        const roomName = payload.room;
        
        console.log(`🔚 Meeting ended in room: ${roomName}`);
        
        try {
          await meetingAssistant.endSession(roomName);
        } catch (error) {
          console.error('Error ending meeting session:', error);
        }
      } else if (eventType === 'participant.joined') {
        const payload = body.payload;
        const roomName = payload.room;
        const participant = payload.participant;
        
        console.log(`👤 Participant joined ${roomName}: ${participant.user_name || 'Anonymous'}`);
        
        const session = await meetingAssistant.getSessionByRoomName(roomName);
        if (session) {
          await meetingAssistant.addParticipant({
            sessionId: session.id,
            participantId: participant.participant_id || participant.session_id,
            userId: participant.user_id, // From meeting token
            userName: participant.user_name || 'Anonymous',
          });
        }
      } else if (eventType === 'participant.left') {
        const payload = body.payload;
        const roomName = payload.room;
        const participant = payload.participant;
        
        console.log(`👋 Participant left ${roomName}: ${participant.user_name || 'Anonymous'}`);
        
        const session = await meetingAssistant.getSessionByRoomName(roomName);
        if (session) {
          await meetingAssistant.removeParticipant(session.id, participant.participant_id || participant.session_id);
        }
      } else if (eventType === 'transcription-message') {
        const payload = body.payload;
        const roomName = payload.room;
        
        const session = await meetingAssistant.getSessionByRoomName(roomName);
        if (session) {
          await meetingAssistant.processTranscriptMessage(session.id, {
            userId: payload.user_id,
            userName: payload.user_name || 'Speaker',
            text: payload.text || '',
            timestamp: payload.timestamp || Date.now() / 1000,
            confidence: payload.confidence,
            isFinal: payload.is_final || true,
          });
        }
      }
    } catch (error) {
      console.error('❌ Error processing Daily.co webhook:', error);
      // Don't call next(error) since we already responded
    }
  });

  // Goals
  app.get("/api/teams/:teamId/goals", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      let goals;
      if (teamId === "ALL") {
        // For company admins requesting ALL teams' goals - filtered by active company
        // Pass user role: admins see all non-private teams + private teams they're members of
        goals = await storage.getGoalsByAllTeams(userId, companyId, req.user!.role);
      } else {
        // PRIVACY: Check access for private teams
        const accessCheck = await checkPrivateTeamAccess(userId, teamId, companyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ message: accessCheck.reason || "Access denied" });
        }
        
        goals = await storage.getGoalsByTeam(teamId);
      }
      
      // Fetch latest update and parent goal info for each goal
      const goalsWithUpdates = await Promise.all(
        goals.map(async (goal) => {
          const latestUpdate = await storage.getLatestGoalUpdate(goal.id);
          
          // Fetch parent goal info if this is a quarterly goal linked to an annual goal
          let parentGoal = null;
          if (goal.parentGoalId) {
            const parent = await storage.getGoal(goal.parentGoalId);
            if (parent) {
              parentGoal = {
                id: parent.id,
                title: parent.title,
                timeframe: parent.timeframe,
              };
            }
          }
          
          return {
            ...goal,
            parentGoal,
            latestUpdate: latestUpdate ? {
              id: latestUpdate.id,
              content: latestUpdate.content,
              createdAt: latestUpdate.createdAt,
              createdBy: latestUpdate.createdBy ? { 
                id: latestUpdate.createdBy.id, 
                name: latestUpdate.createdBy.name 
              } : null
            } : null
          };
        })
      );
      
      res.json(goalsWithUpdates);
    } catch (error) {
      next(error);
    }
  });

  // Get team goal analytics summary
  app.get("/api/teams/:teamId/goals/summary", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;

      // PRIVACY: Check access for private teams
      const accessCheck = await checkPrivateTeamAccess(userId, teamId, companyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.reason || "Access denied" });
      }

      const analytics = await getTeamGoalAnalytics(teamId, companyId);
      res.json(analytics);
    } catch (error) {
      console.error("Error fetching team goal analytics:", error);
      next(error);
    }
  });

  // Generate AI summary for team goals
  app.post("/api/teams/:teamId/goals/ai-summary", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;

      // PRIVACY: Check access for private teams
      const accessCheck = await checkPrivateTeamAccess(userId, teamId, companyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.reason || "Access denied" });
      }

      const team = await storage.getTeam(teamId);

      // Get analytics data
      const analytics = await getTeamGoalAnalytics(teamId, companyId);
      
      // Generate AI summary
      const aiSummary = await generateTeamGoalAISummary(analytics);
      
      res.json({
        teamId,
        teamName: team?.name,
        analytics,
        aiSummary: aiSummary.summary,
        generatedAt: aiSummary.generatedAt,
      });
    } catch (error) {
      console.error("Error generating team goal AI summary:", error);
      next(error);
    }
  });

  // Insights API endpoints
  app.get("/api/insights/rocks", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const { teamId, timePeriod } = req.query;
      const stats = await storage.getInsightsRockStats(companyId, {
        teamId: teamId as string | undefined,
        timePeriod: timePeriod as string | undefined,
      });
      res.json(stats);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/insights/milestones", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const { teamId, timePeriod } = req.query;
      const progress = await storage.getInsightsMilestoneProgress(companyId, {
        teamId: teamId as string | undefined,
        timePeriod: timePeriod as string | undefined,
      });
      res.json(progress);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/insights/todos", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const { teamId, timePeriod } = req.query;
      const stats = await storage.getInsightsTodoStats(companyId, {
        teamId: teamId as string | undefined,
        timePeriod: timePeriod as string | undefined,
      });
      res.json(stats);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/insights/issues", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const { teamId, timePeriod } = req.query;
      const stats = await storage.getInsightsIssueStats(companyId, {
        teamId: teamId as string | undefined,
        timePeriod: timePeriod as string | undefined,
      });
      res.json(stats);
    } catch (error) {
      next(error);
    }
  });

  // Goal Templates routes
  app.get("/api/goal-templates", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const { teamId, teamIds } = req.query;
      
      // If teamIds query param is provided, get templates for those teams
      if (teamIds && typeof teamIds === 'string') {
        const teamIdArray = teamIds.split(',').filter(id => id.trim());
        if (teamIdArray.length > 0) {
          const templates = await storage.getGoalTemplatesByTeams(teamIdArray);
          // Filter to ensure all templates belong to user's company
          const safeTemplates = templates.filter(t => t.companyId === companyId);
          return res.json(safeTemplates);
        }
      }
      
      // If single teamId is provided, get templates for that team
      if (teamId && typeof teamId === 'string') {
        const templates = await storage.getGoalTemplatesByTeam(teamId);
        // Filter to ensure all templates belong to user's company
        const safeTemplates = templates.filter(t => t.companyId === companyId);
        return res.json(safeTemplates);
      }
      
      // Otherwise get all company templates
      const templates = await storage.getGoalTemplates(companyId);
      res.json(templates);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/goal-templates/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const template = await storage.getGoalTemplate(id);
      if (!template) {
        return res.status(404).json({ message: "Goal template not found" });
      }
      // Verify template belongs to user's company
      if (template.companyId !== req.user!.companyId) {
        return res.status(403).json({ message: "Access denied" });
      }
      res.json(template);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/goal-templates", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      const { teamId, name, description, priority, defaultDurationDays } = req.body;
      
      // Verify teamId belongs to user's company (teamId is required now)
      if (!teamId) {
        return res.status(400).json({ message: "Team is required for templates" });
      }
      
      const team = await storage.getTeam(teamId);
      if (!team || team.companyId !== companyId) {
        return res.status(403).json({ message: "Invalid team" });
      }
      
      // Create the underlying template goal first
      const templateGoal = await storage.createGoal({
        title: name,
        description: description || null,
        priority: priority || "personal",
        status: "on_track",
        isTemplate: true,
        assigneeId: userId,
      }, [teamId]);
      
      // Create the goal_template record linked to the template goal
      const template = await storage.createGoalTemplate({
        ...req.body,
        companyId,
        createdBy: userId,
        goalId: templateGoal.id,
      });
      
      res.status(201).json(template);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/goal-templates/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const existingTemplate = await storage.getGoalTemplate(id);
      if (!existingTemplate) {
        return res.status(404).json({ message: "Goal template not found" });
      }
      // Verify template belongs to user's company
      if (existingTemplate.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // If teamId is being updated, verify it belongs to user's company
      if (req.body.teamId && req.body.teamId !== existingTemplate.teamId) {
        const team = await storage.getTeam(req.body.teamId);
        if (!team || team.companyId !== companyId) {
          return res.status(403).json({ message: "Invalid team" });
        }
      }
      
      const template = await storage.updateGoalTemplate(id, req.body);
      res.json(template);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/goal-templates/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const existingTemplate = await storage.getGoalTemplate(id);
      if (!existingTemplate) {
        return res.status(404).json({ message: "Goal template not found" });
      }
      // Verify template belongs to user's company
      if (existingTemplate.companyId !== req.user!.companyId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Delete the underlying template goal if it exists
      if (existingTemplate.goalId) {
        await storage.deleteGoal(existingTemplate.goalId);
      }
      
      await storage.deleteGoalTemplate(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/integrator/snapshot", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const snapshot = await getIntegratorSnapshot(companyId);
      res.json(snapshot);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/integrator/report", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const report = await generateIntegratorReport(companyId);
      res.json(report);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/integrator/meeting-prep/:teamId", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;

      const team = await storage.getTeam(teamId);
      if (!team) return res.status(404).json({ error: "Team not found" });

      const [teamTodos, teamGoals, teamIssues, members] = await Promise.all([
        storage.getTodosByTeam(teamId),
        storage.getGoalsByTeam(teamId),
        storage.getIssuesByTeam(teamId),
        storage.getTeamMembers(teamId),
      ]);

      const now = new Date();
      const overdueTodos = teamTodos.filter((t: any) => !t.completed && t.dueDate && new Date(t.dueDate) < now);
      const recentlyCompleted = teamTodos.filter((t: any) => {
        if (!t.completed || !t.completedAt) return false;
        const completedDate = new Date(t.completedAt);
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return completedDate >= weekAgo;
      });

      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const staleGoals = teamGoals.filter((g: any) => {
        if (g.status === 'completed') return false;
        const updated = g.updatedAt ? new Date(g.updatedAt) : null;
        return !updated || updated < sevenDaysAgo;
      });

      const openIssues = teamIssues.filter((i: any) => i.status !== 'closed' && i.status !== 'resolved');

      const memberUsers = await Promise.all(
        members.map(async (m: any) => {
          const u = await storage.getUser(m.userId);
          return u ? { id: u.id, name: u.name } : null;
        })
      );
      const memberNames = memberUsers.filter(Boolean).map((u: any) => u.name);

      const briefing = {
        teamName: team.name,
        generatedAt: now.toISOString(),
        summary: {
          totalOpenTodos: teamTodos.filter((t: any) => !t.completed).length,
          overdueTodos: overdueTodos.length,
          recentlyCompleted: recentlyCompleted.length,
          activeGoals: teamGoals.filter((g: any) => g.status !== 'completed').length,
          staleGoals: staleGoals.length,
          openIssues: openIssues.length,
          teamMembers: memberNames.length,
        },
        attentionItems: [
          ...overdueTodos.slice(0, 5).map((t: any) => ({
            type: 'overdue_todo' as const,
            title: t.title,
            assignee: memberUsers.find((u: any) => u?.id === t.assigneeId)?.name || 'Unassigned',
            dueDate: t.dueDate,
          })),
          ...staleGoals.slice(0, 5).map((g: any) => ({
            type: 'stale_goal' as const,
            title: g.title,
            assignee: memberUsers.find((u: any) => u?.id === g.ownerId)?.name || 'Unassigned',
            lastUpdated: g.updatedAt,
          })),
          ...openIssues.slice(0, 5).map((i: any) => ({
            type: 'open_issue' as const,
            title: i.title,
            priority: i.priority,
            assignee: memberUsers.find((u: any) => u?.id === i.assigneeId)?.name || 'Unassigned',
          })),
        ],
        wins: recentlyCompleted.slice(0, 5).map((t: any) => ({
          title: t.title,
          completedBy: memberUsers.find((u: any) => u?.id === t.assigneeId)?.name || 'Someone',
        })),
        discussionTopics: [
          ...(overdueTodos.length > 0 ? [`${overdueTodos.length} overdue todo${overdueTodos.length > 1 ? 's' : ''} need attention`] : []),
          ...(staleGoals.length > 0 ? [`${staleGoals.length} goal${staleGoals.length > 1 ? 's' : ''} haven't been updated in 7+ days`] : []),
          ...(openIssues.length > 3 ? [`${openIssues.length} open issues - consider prioritizing the top ones`] : []),
          ...(recentlyCompleted.length > 0 ? [`Celebrate: ${recentlyCompleted.length} todo${recentlyCompleted.length > 1 ? 's' : ''} completed this week`] : []),
        ],
        teamMembers: memberNames,
      };

      res.json(briefing);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/goals", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const userRole = req.user!.role;
      const goals = await storage.getGoalsByAllTeams(userId, companyId, userRole);
      
      // Fetch latest update and parent goal info for each goal
      const goalsWithUpdates = await Promise.all(
        goals.map(async (goal) => {
          const latestUpdate = await storage.getLatestGoalUpdate(goal.id);
          
          // Fetch parent goal info if this is a quarterly goal linked to an annual goal
          let parentGoal = null;
          if (goal.parentGoalId) {
            const parent = await storage.getGoal(goal.parentGoalId);
            if (parent) {
              parentGoal = {
                id: parent.id,
                title: parent.title,
                timeframe: parent.timeframe,
              };
            }
          }
          
          return {
            ...goal,
            parentGoal,
            latestUpdate: latestUpdate ? {
              id: latestUpdate.id,
              content: latestUpdate.content,
              createdAt: latestUpdate.createdAt,
              createdBy: latestUpdate.createdBy ? { 
                id: latestUpdate.createdBy.id, 
                name: latestUpdate.createdBy.name 
              } : null
            } : null
          };
        })
      );
      
      res.json(goalsWithUpdates);
    } catch (error) {
      next(error);
    }
  });

  // Get company-level goals (goals with companyPriority set)
  app.get("/api/goals/company-level", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const companyGoals = await storage.getCompanyLevelGoals(companyId);
      
      // Fetch latest update for each goal
      const goalsWithUpdates = await Promise.all(
        companyGoals.map(async (goal) => {
          const latestUpdate = await storage.getLatestGoalUpdate(goal.id);
          return {
            ...goal,
            latestUpdate: latestUpdate ? {
              id: latestUpdate.id,
              content: latestUpdate.content,
              createdAt: latestUpdate.createdAt,
              createdBy: latestUpdate.createdBy ? { 
                id: latestUpdate.createdBy.id, 
                name: latestUpdate.createdBy.name 
              } : null
            } : null
          };
        })
      );
      
      res.json(goalsWithUpdates);
    } catch (error) {
      next(error);
    }
  });

  // Get issues from all teams the current user is a member of (filtered by active company)
  // Supports pagination via ?limit=100&offset=0 query params
  app.get("/api/issues", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);
      const offset = parseInt(req.query.offset as string) || 0;
      
      // Get user's teams - filtered by active company for multi-org isolation
      const userTeams = await storage.getUserTeams(userId, companyId);
      const userTeamIds = userTeams.map(team => team.id);

      if (userTeamIds.length === 0) {
        return res.json([]);
      }

      // Get issues from teams user is a member of (not cancelled) with pagination
      const allIssues = await db
        .select()
        .from(issues)
        .innerJoin(teams, eq(issues.teamId, teams.id))
        .where(
          and(
            inArray(issues.teamId, userTeamIds),
            eq(teams.companyId, companyId),
            ne(issues.status, 'cancelled')
          )
        )
        .orderBy(desc(issues.createdAt))
        .limit(limit)
        .offset(offset);

      res.json(allIssues.map(r => r.issues));
    } catch (error) {
      next(error);
    }
  });

  // Get goals for a specific user (filtered by active company)
  app.get("/api/users/:userId/goals", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const companyId = req.user!.companyId;
      const goals = await storage.getGoalsByUser(userId, companyId);
      res.json(goals);
    } catch (error) {
      next(error);
    }
  });

  // Get user's assigned issues across all teams
  app.get("/api/users/assigned-issues", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const issues = await storage.getUserAssignedIssues(userId, companyId);
      res.json(issues);
    } catch (error) {
      next(error);
    }
  });

  // Get issues for a specific user (filtered by active company)
  app.get("/api/users/:userId/issues", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const companyId = req.user!.companyId;
      const issues = await storage.getUserAssignedIssues(userId, companyId);
      res.json(issues);
    } catch (error) {
      next(error);
    }
  });

  // Get user's full calendar data across all teams (filtered by active company)
  app.get("/api/users/calendar-data", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      console.log('📅 Calendar data request:', { userId, companyId });
      
      // Fetch all calendar-related data for the user across all teams - filtered by company
      const [todos, goals, issues, milestones] = await Promise.all([
        storage.getUserTodos(userId, companyId),
        storage.getGoalsByUser(userId, companyId),
        storage.getUserAssignedIssues(userId, companyId),
        storage.getMilestonesByUser(userId, companyId)
      ]);

      console.log('📅 Calendar data fetched:', { 
        todoCount: todos.length, 
        goalCount: goals.length, 
        issueCount: issues.length, 
        milestoneCount: milestones.length 
      });

      res.json({
        todos,
        goals,
        issues,
        milestones
      });
    } catch (error) {
      next(error);
    }
  });

  // Profile routes
  
  // Get user profile details
  app.get("/api/users/:userId", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Check if user has access (same company or is the user themselves)
      if (user.companyId !== req.user!.companyId && user.id !== req.user!.id) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      res.json(user);
    } catch (error) {
      next(error);
    }
  });
  
  // Get user statistics
  app.get("/api/users/:userId/stats", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Check if user has access (same company)
      if (user.companyId !== req.user!.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const stats = await storage.getUserStats(userId);
      res.json(stats);
    } catch (error) {
      next(error);
    }
  });
  
  // Get user activity
  app.get("/api/users/:userId/activity", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Check if user has access (same company)
      if (user.companyId !== req.user!.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const activities = await storage.getUserActivity(userId);
      res.json(activities);
    } catch (error) {
      next(error);
    }
  });
  
  // Get user's assigned todos only (for My Day Zero - only shows todos where user is assignee)
  app.get("/api/users/:userId/assigned-todos", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const currentUserId = req.user!.id;
      const companyId = req.user!.activeCompanyId || undefined;
      
      // Allow users to see their own assigned todos
      if (userId === currentUserId) {
        const todos = await storage.getUserAssignedTodos(userId, companyId);
        return res.json(todos);
      }
      
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Check if user has access (same company)
      if (user.companyId !== req.user!.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // SECURITY: Check if users share any teams
      const shareTeams = await storage.usersShareTeams(currentUserId, userId);
      if (!shareTeams) {
        return res.status(403).json({ error: "Access denied - users must share at least one team" });
      }
      
      const todos = await storage.getUserAssignedTodos(userId, companyId);
      res.json(todos);
    } catch (error) {
      next(error);
    }
  });

  // Get user's related todos (where they are assignee OR creator - for managers/dashboards)
  app.get("/api/users/:userId/todos", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const currentUserId = req.user!.id;
      const companyId = req.user!.activeCompanyId || undefined;
      
      // Allow users to see their own todos
      if (userId === currentUserId) {
        const todos = await storage.getUserTodos(userId, companyId);
        return res.json(todos);
      }
      
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Check if user has access (same company)
      if (user.companyId !== req.user!.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // SECURITY FIX: Check if users share any teams
      const shareTeams = await storage.usersShareTeams(currentUserId, userId);
      if (!shareTeams) {
        return res.status(403).json({ error: "Access denied - users must share at least one team" });
      }
      
      const todos = await storage.getUserTodos(userId, companyId);
      res.json(todos);
    } catch (error) {
      next(error);
    }
  });
  
  // Get user's team memberships (filtered by requesting user's active company)
  app.get("/api/users/:userId/teams", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Check if user has access (same company)
      if (user.companyId !== req.user!.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Filter by requesting user's active company for multi-org isolation
      const teams = await storage.getUserTeams(userId, req.user!.companyId);
      res.json(teams);
    } catch (error) {
      next(error);
    }
  });
  
  // Email Settings endpoints
  
  // Get current user's email settings
  app.get("/api/user/email-settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const emailSettings = await storage.getUserEmailSettings(userId);
      res.json(emailSettings);
    } catch (error) {
      next(error);
    }
  });

  // Update user's notification preferences
  app.patch("/api/user/notification-preferences", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Create Zod schema for notification preferences updates
      const notificationPreferencesSchema = z.object({
        emailNotificationsEnabled: z.boolean().optional(),
        smsNotificationsEnabled: z.boolean().optional(),
        phoneNumber: z.string().regex(/^\+[1-9]\d{1,14}$/, { message: "Phone number must be in E.164 format (e.g., +15551234567)" }).optional().nullable(),
      });
      
      const validatedData = notificationPreferencesSchema.parse(req.body);
      
      if (Object.keys(validatedData).length === 0) {
        return res.status(400).json({ error: "No valid updates provided" });
      }
      
      const updates: Partial<User> = validatedData;
      const updatedUser = await storage.updateUser(userId, updates);
      invalidateUserCache(userId);
      
      // Return updated preferences
      res.json({
        emailNotificationsEnabled: updatedUser.emailNotificationsEnabled,
        smsNotificationsEnabled: updatedUser.smsNotificationsEnabled,
        phoneNumber: updatedUser.phoneNumber,
      });
    } catch (error) {
      next(error);
    }
  });

  // Update user's email settings (legacy endpoint, kept for backward compatibility)
  app.patch("/api/user/email-settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Create Zod schema for email settings updates
      const emailSettingsUpdateSchema = z.object({
        inboundEmailEnabled: z.boolean().optional(),
        timezone: z.string().min(1).max(100).optional(),
      });
      
      const validatedData = emailSettingsUpdateSchema.parse(req.body);
      
      if (Object.keys(validatedData).length === 0) {
        return res.status(400).json({ error: "No valid updates provided" });
      }
      
      const updates: Partial<User> = validatedData;
      const updatedUser = await storage.updateUser(userId, updates);
      invalidateUserCache(userId);
      
      // Return updated email settings
      const emailSettings = await storage.getUserEmailSettings(userId);
      res.json(emailSettings);
    } catch (error) {
      next(error);
    }
  });

  // Get user's timezone preference
  app.get("/api/user/timezone", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      res.json({
        timezone: user.timezone || null,
        // Also return org timezone for reference
        orgTimezone: (await db.select({ timezone: companies.timezone })
          .from(companies)
          .where(eq(companies.id, user.companyId))
          .limit(1))[0]?.timezone || "America/New_York",
      });
    } catch (error) {
      next(error);
    }
  });

  // Update user's timezone preference
  app.patch("/api/user/timezone", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { timezone } = req.body;
      
      // Validate timezone is a valid IANA timezone
      if (timezone) {
        try {
          Intl.DateTimeFormat(undefined, { timeZone: timezone });
        } catch (e) {
          return res.status(400).json({ error: "Invalid timezone" });
        }
      }
      
      const updatedUser = await storage.updateUser(userId, { timezone: timezone || null });
      invalidateUserCache(userId);
      
      res.json({
        timezone: updatedUser.timezone || null,
      });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/user/location-sharing", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const requestingUser = await storage.getUser(userId);
      if (!requestingUser?.isSuperAdmin) {
        return res.status(403).json({ error: "Only super admins can change location sharing settings" });
      }
      const { shareLocation } = req.body;
      if (typeof shareLocation !== "boolean") {
        return res.status(400).json({ error: "shareLocation must be a boolean" });
      }
      const updatedUser = await storage.updateUser(userId, { shareLocation });
      invalidateUserCache(userId);
      res.json({ shareLocation: updatedUser.shareLocation });
    } catch (error) {
      next(error);
    }
  });

  // Regenerate user's inbound email token
  app.post("/api/user/regenerate-email-token", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Generate new token and get full email address
      const { token, fullEmailAddress } = await storage.generateInboundEmailTokenWithAddress(userId);
      
      // Get updated email settings
      const emailSettings = await storage.getUserEmailSettings(userId);
      
      res.json({ 
        message: "Email token regenerated successfully",
        emailSettings,
        fullEmailAddress // Return the actual usable email address
      });
    } catch (error) {
      next(error);
    }
  });

  // Get company users for dropdown
  app.get("/api/companies/users", requireAuth, async (req, res, next) => {
    try {
      const users = await storage.getCompanyUsers(req.user!.companyId);
      res.json(users);
    } catch (error) {
      next(error);
    }
  });

  // Update user role (company admins only)
  app.patch("/api/users/:userId/role", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const { role } = req.body;
      const requestingUserId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Validate role
      const validRoles = ["company_admin", "team_leader", "team_member"];
      if (!role || !validRoles.includes(role)) {
        return res.status(400).json({ error: "Invalid role. Must be company_admin, team_leader, or team_member" });
      }
      
      // Check if requesting user is a company admin
      const requestingUserLinks = await storage.getUserCompanyLinks(requestingUserId);
      const requestingUserLink = requestingUserLinks.find(l => l.company.id === companyId);
      
      if (!requestingUserLink || requestingUserLink.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can change user roles" });
      }
      
      // Verify target user belongs to same company
      const targetUser = await storage.getUser(userId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const targetUserLinks = await storage.getUserCompanyLinks(userId);
      const targetUserLink = targetUserLinks.find(l => l.company.id === companyId);
      
      if (!targetUserLink) {
        return res.status(403).json({ error: "User does not belong to this company" });
      }
      
      // Prevent demoting the last company admin
      if (targetUserLink.role === "company_admin" && role !== "company_admin") {
        const companyUsers = await storage.getCompanyUsers(companyId);
        const adminCount = companyUsers.filter(u => u.role === "company_admin").length;
        if (adminCount <= 1) {
          return res.status(400).json({ error: "Cannot demote the last company admin" });
        }
      }
      
      // Update the role in user_companies table
      await db.update(userCompanies)
        .set({ role })
        .where(and(
          eq(userCompanies.userId, userId),
          eq(userCompanies.companyId, companyId)
        ));
      
      // Also update the legacy role field in users table for compatibility
      await db.update(users)
        .set({ role })
        .where(eq(users.id, userId));
      
      res.json({ success: true, role });
    } catch (error) {
      next(error);
    }
  });
  
  // Admin reset user password endpoint
  app.post("/api/users/:userId/reset-password", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const { password } = req.body;
      const requestingUserId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Validate password
      if (!password || typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters" });
      }
      
      // Check if requesting user is a company admin or super admin
      const requestingUser = await storage.getUser(requestingUserId);
      if (!requestingUser) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      const requestingUserLinks = await storage.getUserCompanyLinks(requestingUserId);
      console.log(`[RESET_PASSWORD] User ${requestingUserId} links:`, JSON.stringify(requestingUserLinks.map(l => ({ companyId: l.company.id, role: l.role }))));
      console.log(`[RESET_PASSWORD] Current companyId from session: ${companyId}`);
      const requestingUserLink = requestingUserLinks.find(l => l.company.id === companyId);
      console.log(`[RESET_PASSWORD] Found link: ${JSON.stringify(requestingUserLink ? { role: requestingUserLink.role } : null)}`);
      
      const isCompanyAdmin = requestingUserLink?.role === "company_admin";
      const isSuperAdmin = requestingUser.role === "super_admin";
      console.log(`[RESET_PASSWORD] isCompanyAdmin: ${isCompanyAdmin}, isSuperAdmin: ${isSuperAdmin}, userRole: ${requestingUser.role}`);
      
      if (!isCompanyAdmin && !isSuperAdmin) {
        return res.status(403).json({ error: "Only company admins or super admins can reset user passwords" });
      }
      
      // Verify target user exists and belongs to same company
      const targetUser = await storage.getUser(userId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Can't reset own password through this endpoint (use regular password change for that)
      if (userId === requestingUserId) {
        return res.status(400).json({ error: "Cannot reset your own password through this endpoint" });
      }
      
      const targetUserLinks = await storage.getUserCompanyLinks(userId);
      const targetUserLink = targetUserLinks.find(l => l.company.id === companyId);
      
      if (!targetUserLink && !isSuperAdmin) {
        return res.status(403).json({ error: "User does not belong to this company" });
      }
      
      // Hash the new password and update
      const hashedPassword = await hashPassword(password);
      await db.update(users)
        .set({ password: hashedPassword })
        .where(eq(users.id, userId));
      
      console.log(`Password reset for user ${userId} by admin ${requestingUserId}`);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });
  
  // User self-service password change
  app.post("/api/user/change-password", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { currentPassword, newPassword } = req.body;
      
      // Validate inputs
      if (!currentPassword || typeof currentPassword !== 'string') {
        return res.status(400).json({ error: "Current password is required" });
      }
      
      if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
        return res.status(400).json({ error: "New password must be at least 6 characters" });
      }
      
      // Get the user's current password hash
      const user = await storage.getUser(userId);
      if (!user || !user.password) {
        return res.status(400).json({ error: "Unable to change password for this account type" });
      }
      
      // Verify current password
      const isValid = await comparePasswords(currentPassword, user.password);
      if (!isValid) {
        return res.status(401).json({ error: "Current password is incorrect" });
      }
      
      // Hash and save new password
      const hashedPassword = await hashPassword(newPassword);
      await db.update(users)
        .set({ password: hashedPassword })
        .where(eq(users.id, userId));
      
      console.log(`Password changed by user ${userId}`);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });
  
  // Get all timesheets for company (with filtering and sorting)
  app.get("/api/timesheets", requireAuth, async (req, res, next) => {
    try {
      const { userId, startDate, endDate, sortBy, sortOrder } = req.query;
      
      const filters: { userId?: string; startDate?: string; endDate?: string; } = {};
      if (userId && typeof userId === 'string') filters.userId = userId;
      if (startDate && typeof startDate === 'string') filters.startDate = startDate;
      if (endDate && typeof endDate === 'string') filters.endDate = endDate;
      
      const sort = sortBy && typeof sortBy === 'string' ? sortBy : 'startTime';
      const order = sortOrder === 'asc' ? 'asc' : 'desc';
      
      const timeEntries = await storage.getAllTimeEntries(req.user!.companyId, filters, sort, order as 'asc' | 'desc');
      
      res.json(timeEntries);
    } catch (error) {
      next(error);
    }
  });
  
  // Get timesheets analytics
  app.get("/api/timesheets/analytics", requireAuth, async (req, res, next) => {
    try {
      const { userId, startDate, endDate } = req.query;
      
      const filters: { userId?: string; startDate?: string; endDate?: string; } = {};
      if (userId && typeof userId === 'string') filters.userId = userId;
      if (startDate && typeof startDate === 'string') filters.startDate = startDate;
      if (endDate && typeof endDate === 'string') filters.endDate = endDate;
      
      const analytics = await storage.getTimesheetAnalytics(req.user!.companyId, filters);
      
      res.json(analytics);
    } catch (error) {
      next(error);
    }
  });
  
  // Get all active timers across the company (admin only)
  app.get("/api/timesheets/active-timers", requireAuth, async (req, res, next) => {
    try {
      // Only company admins and super admins can view all active timers
      if (req.user!.role !== 'company_admin' && req.user!.role !== 'super_admin') {
        return res.status(403).json({ error: "Only company administrators can view all active timers" });
      }
      
      // Get all running time entries for the company
      const runningEntries = await storage.getRunningTimeEntriesForCompany(req.user!.companyId);
      
      // Format the response to include user info
      const activeTimers = runningEntries.map(entry => ({
        id: entry.id,
        todoId: entry.todoId,
        todoTitle: entry.todo?.title || 'Unknown',
        startTime: entry.startTime,
        description: entry.description,
        isRunning: entry.isRunning,
        isPaused: entry.isPaused,
        pausedAt: entry.pausedAt,
        pausedDuration: entry.pausedDuration,
        userId: entry.userId,
        userName: entry.user?.name || 'Unknown',
        userAvatar: entry.user?.profileImageUrl,
      }));
      
      res.json(activeTimers);
    } catch (error) {
      next(error);
    }
  });
  
  // Get per-user summary for company admin dashboard (one row per user)
  app.get("/api/admin/users-summary", requireAuth, async (req, res, next) => {
    try {
      if (req.user!.role !== 'company_admin' && req.user!.role !== 'super_admin') {
        return res.status(403).json({ error: "Only company administrators can access this resource" });
      }

      const companyId = req.user!.companyId;
      const { startDate, endDate } = req.query;

      const filters: { startDate?: string; endDate?: string } = {};
      if (startDate && typeof startDate === 'string') filters.startDate = startDate;
      if (endDate && typeof endDate === 'string') filters.endDate = endDate;

      // 1. Get all users in the company
      const companyUsers = await storage.getUsersByCompany(companyId);

      // 2. Get all time entries for the company (scoped by company, optionally date-filtered)
      const allEntries = await storage.getAllTimeEntries(companyId, filters);

      // 3. Query all todos assigned to company users within the company (all-time counts)
      const userIds = companyUsers.map(u => u.id);
      let todosQuery;
      if (userIds.length > 0) {
        todosQuery = await db
          .select({ assigneeId: todos.assigneeId, status: todos.status })
          .from(todos)
          .innerJoin(teams, eq(todos.teamId, teams.id))
          .where(and(
            eq(teams.companyId, companyId),
            inArray(todos.assigneeId, userIds),
          ));
      } else {
        todosQuery = [];
      }

      // 4. Aggregate per user
      const timeByUser: Record<string, number> = {};
      for (const entry of allEntries) {
        if (entry.userId && entry.duration) {
          timeByUser[entry.userId] = (timeByUser[entry.userId] || 0) + entry.duration;
        }
      }

      // Get the most recent time-entry date per user via a direct MAX query
      const lastEntryByUser: Record<string, string> = {};
      if (userIds.length > 0) {
        const dateConditions: any[] = [
          eq(teams.companyId, companyId),
          inArray(timeEntries.userId, userIds),
        ];
        if (filters.startDate) dateConditions.push(gte(timeEntries.startTime, new Date(filters.startDate)));
        if (filters.endDate)   dateConditions.push(lte(timeEntries.startTime, new Date(filters.endDate)));

        const maxDates = await db
          .select({
            userId: timeEntries.userId,
            maxDate: sql<string>`MAX(${timeEntries.startTime})`,
          })
          .from(timeEntries)
          .innerJoin(todos, eq(timeEntries.todoId, todos.id))
          .innerJoin(teams, eq(todos.teamId, teams.id))
          .where(and(...dateConditions))
          .groupBy(timeEntries.userId);

        for (const row of maxDates) {
          if (row.userId && row.maxDate) {
            lastEntryByUser[row.userId] = row.maxDate;
          }
        }
      }

      const tasksByUser: Record<string, { total: number; completed: number }> = {};
      for (const todo of todosQuery) {
        if (!todo.assigneeId) continue;
        if (!tasksByUser[todo.assigneeId]) tasksByUser[todo.assigneeId] = { total: 0, completed: 0 };
        tasksByUser[todo.assigneeId].total++;
        if (todo.status === 'completed') tasksByUser[todo.assigneeId].completed++;
      }

      // 5. Build one row per user
      const result = companyUsers.map(u => ({
        id: u.id,
        name: u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        email: u.email,
        profileImage: (u as any).profileImageUrl || (u as any).profilePhotoPath || null,
        role: u.role,
        totalTime: timeByUser[u.id] || 0,
        totalTasks: tasksByUser[u.id]?.total || 0,
        completedTasks: tasksByUser[u.id]?.completed || 0,
        lastEntryDate: lastEntryByUser[u.id] || null,
      }));

      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  // Get user's active timers
  app.get("/api/users/:userId/active-timers", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Check if user has access (same company or is the user themselves)
      if (user.companyId !== req.user!.companyId && user.id !== req.user!.id) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const activeTimers = await storage.getActiveTimers(userId);
      
      // Format the response to match the component's expected structure
      const formattedTimers = activeTimers.map(timer => ({
        id: timer.id,
        todoId: timer.todoId,
        todoTitle: timer.todo?.title || 'Unknown Todo',
        startTime: timer.startTime,
        description: timer.description,
        isRunning: timer.isRunning,
        isPaused: timer.isPaused,
        pausedAt: timer.pausedAt,
        pausedDuration: timer.pausedDuration,
      }));
      
      // Disable HTTP caching for real-time timer data
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.json(formattedTimers);
    } catch (error) {
      next(error);
    }
  });
  
  // Get user's time tracking entries
  app.get("/api/users/:userId/time-entries", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Check if user has access (same company)
      if (user.companyId !== req.user!.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const timeEntries = await storage.getTimeEntriesByUser(userId);
      res.json(timeEntries);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/goals", requireAuth, async (req, res, next) => {
    try {
      const { teamIds, companyId: bodyCompanyId, ...goalData } = req.body;

      // Handle optional companyId: validate membership and enforce teamIds belong to that company
      if (bodyCompanyId) {
        const isMember = await storage.isUserInCompany(req.user!.id, bodyCompanyId);
        if (!isMember) {
          return res.status(403).json({ message: "Access denied to this company" });
        }
      }

      const validatedData = insertGoalSchema.parse(goalData);
      
      // Ensure teamIds is provided and is an array
      const teamIdsArray = Array.isArray(teamIds) ? teamIds : (teamIds ? [teamIds] : []);
      if (teamIdsArray.length === 0) {
        return res.status(400).json({ error: "At least one team must be selected" });
      }

      // If companyId was provided, enforce all teamIds belong to that company
      if (bodyCompanyId) {
        for (const teamId of teamIdsArray) {
          const team = await storage.getTeam(teamId);
          if (!team || team.companyId !== bodyCompanyId) {
            return res.status(400).json({ message: "Team does not belong to the specified company" });
          }
        }
      }
      
      const goal = await storage.createGoal(validatedData, teamIdsArray);
      
      // Create goal activity for creation (goal-level activity feed)
      if (req.user) {
        try {
          await storage.createGoalActivity({
            goalId: goal.id,
            userId: req.user.id,
            action: 'goal_created',
            changes: JSON.stringify({ title: goal.title, description: goal.description }),
          });
        } catch (activityError) {
          console.error('Failed to create goal activity:', activityError);
        }
      }
      
      // Create activity entries for goal creation in all associated teams
      if (req.user) {
        try {
          const activityPromises = teamIdsArray.map(teamId => 
            storage.createTeamActivity({
              teamId,
              userId: req.user!.id,
              action: 'created_goal',
              entityType: 'goal',
              entityId: goal.id,
              entityTitle: goal.title,
              details: goal.description || undefined,
            })
          );
          await Promise.all(activityPromises);
        } catch (activityError) {
          console.error('Failed to create goal activity entries:', activityError);
        }
      }
      
      res.status(201).json(goal);
    } catch (error) {
      next(error);
    }
  });

  // Clone a goal with all its children (milestones, todos, issues)
  app.post("/api/goals/:goalId/clone", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const { title, teamIds, assigneeId, startDate, dueDate, companyId: bodyCompanyId } = req.body;
      const userCompanyId = req.user!.companyId;

      // If an explicit companyId was provided, validate user membership there
      let effectiveCompanyId = userCompanyId;
      if (bodyCompanyId) {
        const isMember = await storage.isUserInCompany(req.user!.id, bodyCompanyId);
        if (!isMember) {
          return res.status(403).json({ error: "Access denied to this company" });
        }
        effectiveCompanyId = bodyCompanyId;
      }

      // Verify source goal exists and user has access
      const sourceGoal = await storage.getGoal(goalId);
      if (!sourceGoal) {
        return res.status(404).json({ error: "Source goal not found" });
      }

      // SECURITY: Verify company access - check goal teams first, then legacy teamId, then assignee
      // Source goal must belong to any company the user has access to (either active or effective)
      const goalTeams = await storage.getGoalTeams(goalId);
      let hasAccess = false;
      
      if (goalTeams.length > 0) {
        hasAccess = goalTeams.some(team => team.companyId === userCompanyId || team.companyId === effectiveCompanyId);
      } else if (sourceGoal.teamId) {
        const goalTeam = await storage.getTeam(sourceGoal.teamId);
        hasAccess = goalTeam?.companyId === userCompanyId || goalTeam?.companyId === effectiveCompanyId;
      } else if (sourceGoal.assigneeId) {
        // For goals without teams, verify via assignee's company
        const goalAssignee = await storage.getUser(sourceGoal.assigneeId);
        hasAccess = goalAssignee?.companyId === userCompanyId || goalAssignee?.companyId === effectiveCompanyId;
      }
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied - cannot clone goal from another company" });
      }

      // Validate target teams belong to the effective company
      const targetTeamIds = Array.isArray(teamIds) ? teamIds : (teamIds ? [teamIds] : []);
      if (targetTeamIds.length > 0) {
        for (const teamId of targetTeamIds) {
          const team = await storage.getTeam(teamId);
          if (!team || team.companyId !== effectiveCompanyId) {
            return res.status(403).json({ error: "Invalid target team" });
          }
        }
      }

      // SECURITY: Validate assignee belongs to effective company if specified
      if (assigneeId) {
        const targetAssignee = await storage.getUser(assigneeId);
        if (!targetAssignee || targetAssignee.companyId !== effectiveCompanyId) {
          return res.status(403).json({ error: "Invalid assignee - user not in the selected company" });
        }
      }

      // Clone the goal
      const clonedGoal = await storage.cloneGoal(goalId, {
        title,
        teamIds: targetTeamIds.length > 0 ? targetTeamIds : undefined,
        assigneeId: assigneeId !== undefined ? assigneeId : undefined,
        startDate: startDate ? new Date(startDate) : undefined,
        dueDate: dueDate ? new Date(dueDate) : undefined,
        isTemplate: false,
      });

      // Create activity entries for goal creation from template
      if (req.user && targetTeamIds.length > 0) {
        try {
          const activityPromises = targetTeamIds.map(teamId => 
            storage.createTeamActivity({
              teamId,
              userId: req.user!.id,
              action: 'created_goal',
              entityType: 'goal',
              entityId: clonedGoal.id,
              entityTitle: clonedGoal.title,
              details: `Created from template: ${sourceGoal.title}`,
            })
          );
          await Promise.all(activityPromises);
        } catch (activityError) {
          console.error('Failed to create clone goal activity entries:', activityError);
        }
      }

      res.status(201).json(clonedGoal);
    } catch (error) {
      next(error);
    }
  });

  // Reorder goals within an owner's section
  app.post("/api/goals/reorder", requireAuth, async (req, res, next) => {
    try {
      const { ownerId, goalIds } = req.body;
      
      if (!ownerId || !Array.isArray(goalIds)) {
        return res.status(400).json({ message: "ownerId and goalIds array are required" });
      }
      
      await storage.reorderOwnerGoals(ownerId, goalIds);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/goals/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Security: Verify EDIT permission - requires team MEMBERSHIP, not just view access
      // Users can view company-level goals but can only edit if they're a member of the goal's teams
      const editCheck = await checkUserCanEditGoal(userId, id, userCompanyId);
      if (!editCheck.allowed) {
        const basicGoal = await storage.getGoal(id);
        if (!basicGoal) {
          return res.status(404).json({ message: "Goal not found" });
        }
        return res.status(403).json({ message: editCheck.reason || "You can only edit goals for teams you're a member of." });
      }
      
      // Validate strategies field if present - must be an array of strings
      if ('strategies' in updates) {
        if (updates.strategies !== null && !Array.isArray(updates.strategies)) {
          return res.status(400).json({ message: "strategies must be an array of strings" });
        }
        if (Array.isArray(updates.strategies)) {
          const allStrings = updates.strategies.every((s: unknown) => typeof s === 'string');
          if (!allStrings) {
            return res.status(400).json({ message: "strategies must be an array of strings" });
          }
        }
      }
      
      // Get original goal to track changes
      const originalGoal = await storage.getGoal(id);
      
      const goal = await storage.updateGoal(id, updates);
      
      // Notify followers about the update if there were changes
      if (originalGoal && req.user) {
        const changes: string[] = [];
        if (originalGoal.status !== goal.status) changes.push('status');
        if (originalGoal.title !== goal.title) changes.push('title');
        if (originalGoal.description !== goal.description) changes.push('description');
        
        if (changes.length > 0) {
          try {
            const action = goal.status === 'completed' ? 'completed' : 'updated';
            await notifyFollowers({
              entityType: 'goal',
              entityId: id,
              entityTitle: goal.title,
              action: action as any,
              actorName: req.user.name,
              actorId: req.user.id,
              details: changes.join(', ') + ' changed',
            });
          } catch (notifyError) {
            console.error('Failed to notify goal followers:', notifyError);
          }
        }
        
        // Create goal-level activities for each type of change
        try {
          if (originalGoal.title !== goal.title) {
            await storage.createGoalActivity({
              goalId: id,
              userId: req.user.id,
              action: 'title_changed',
              changes: JSON.stringify({ from: originalGoal.title, to: goal.title }),
            });
          }
          if (originalGoal.description !== goal.description) {
            await storage.createGoalActivity({
              goalId: id,
              userId: req.user.id,
              action: 'description_changed',
              changes: JSON.stringify({ from: originalGoal.description || '', to: goal.description || '' }),
            });
          }
          if (originalGoal.status !== goal.status) {
            await storage.createGoalActivity({
              goalId: id,
              userId: req.user.id,
              action: 'status_changed',
              changes: JSON.stringify({ from: originalGoal.status, to: goal.status }),
            });
          }
        } catch (activityError) {
          console.error('Failed to create goal activity:', activityError);
        }
        
        // Create activity feed entries when goal status changes
        if (originalGoal.status !== goal.status) {
          try {
            const goalTeams = await storage.getGoalTeams(id);
            const statusDisplay = goal.status.replace('_', ' ');
            const activityAction = goal.status === 'completed' ? 'completed_goal' : 
                                   goal.status === 'failed' ? 'failed_goal' :
                                   goal.status === 'cancelled' ? 'cancelled_goal' : 'updated_goal';
            
            const activityPromises = goalTeams.map(team => 
              storage.createTeamActivity({
                teamId: team.id,
                userId: req.user!.id,
                action: activityAction,
                entityType: 'goal',
                entityId: goal.id,
                entityTitle: goal.title,
                details: `Status changed to ${statusDisplay}`,
              })
            );
            await Promise.all(activityPromises);
          } catch (activityError) {
            console.error('Failed to create goal status change activity entries:', activityError);
          }
        }
        
        // Create activity feed entries for title changes
        if (originalGoal.title !== goal.title) {
          try {
            const goalTeams = await storage.getGoalTeams(id);
            const activityPromises = goalTeams.map(team => 
              storage.createTeamActivity({
                teamId: team.id,
                userId: req.user!.id,
                action: 'updated_goal_title',
                entityType: 'goal',
                entityId: goal.id,
                entityTitle: goal.title,
                details: `Title changed from "${originalGoal.title}" to "${goal.title}"`,
              })
            );
            await Promise.all(activityPromises);
          } catch (activityError) {
            console.error('Failed to create goal title change activity entries:', activityError);
          }
        }
        
        // Create activity feed entries for due date changes
        if (originalGoal.dueDate?.toString() !== goal.dueDate?.toString()) {
          try {
            const goalTeams = await storage.getGoalTeams(id);
            const oldDate = originalGoal.dueDate ? new Date(originalGoal.dueDate).toLocaleDateString() : 'none';
            const newDate = goal.dueDate ? new Date(goal.dueDate).toLocaleDateString() : 'none';
            const activityPromises = goalTeams.map(team => 
              storage.createTeamActivity({
                teamId: team.id,
                userId: req.user!.id,
                action: 'updated_goal_due_date',
                entityType: 'goal',
                entityId: goal.id,
                entityTitle: goal.title,
                details: `Due date changed from ${oldDate} to ${newDate}`,
              })
            );
            await Promise.all(activityPromises);
          } catch (activityError) {
            console.error('Failed to create goal due date change activity entries:', activityError);
          }
        }
        
        // Auto-generate trophy badge when rock is completed
        if (originalGoal.status !== 'completed' && goal.status === 'completed' && goal.assigneeId) {
          // Get the company ID from the goal's teams - needed for both badge and war game
          const goalTeams = await storage.getGoalTeams(id);
          const goalCompanyId = goalTeams.length > 0 ? goalTeams[0].companyId : null;
          
          try {
            if (goalCompanyId) {
              // Calculate quarter and year from completion date
              const now = new Date();
              const quarter = Math.ceil((now.getMonth() + 1) / 3);
              const year = now.getFullYear();
              
              // Create the trophy badge
              const trophyBadge = await storage.createBadge({
                name: goal.title,
                description: `Rock completed successfully - Q${quarter} ${year}`,
                icon: 'mountain',
                color: '#FFD700', // Gold color for trophies
                companyId: goalCompanyId,
                createdBy: req.user.id,
                category: 'rock_completion',
                goalId: goal.id,
                quarter: quarter,
                year: year,
              });
              
              // Award the trophy to the assignee
              await storage.assignBadge({
                userId: goal.assigneeId,
                badgeId: trophyBadge.id,
                awardedBy: req.user.id,
                note: `Completed rock: ${goal.title}`,
              });
              
              console.log(`Trophy badge awarded to ${goal.assigneeId} for completing rock: ${goal.title}`);
              
              // Get recipient user details for notification
              const badgeRecipient = await storage.getUser(goal.assigneeId);
              if (badgeRecipient) {
                // Create in-app notification
                try {
                  await storage.createNotification({
                    userId: badgeRecipient.id,
                    type: 'badge_awarded',
                    title: 'You earned a trophy!',
                    message: `Congratulations! You completed the rock "${goal.title}" and earned a trophy badge.`,
                    relatedEntityId: trophyBadge.id,
                    relatedEntityType: 'badge',
                  });
                } catch (notifyError) {
                  console.error('Failed to create badge notification:', notifyError);
                }
                
                // Send email notification
                if (badgeRecipient.email && badgeRecipient.emailNotificationsEnabled !== false) {
                  try {
                    const baseUrl = process.env.REPLIT_DOMAINS 
                      ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}`
                      : 'https://dayzero.team';
                    const trophyCaseUrl = `${baseUrl}/?tab=trophy-case`;
                    
                    await sendBadgeNotificationEmail({
                      recipientEmail: badgeRecipient.email,
                      recipientName: badgeRecipient.name || 'Team Member',
                      badgeName: goal.title,
                      badgeDescription: `Rock completed - Q${quarter} ${year}`,
                      badgeType: 'trophy',
                      trophyCaseUrl,
                    });
                  } catch (emailError) {
                    console.error('Failed to send badge email:', emailError);
                  }
                }
              }
            }
          } catch (badgeError) {
            console.error('Failed to create trophy badge for completed rock:', badgeError);
            // Don't fail the goal update if badge creation fails
          }
          
          // Award war game bonus for completing goal
          const warGameCompanyId = goalCompanyId || req.user!.companyId;
          if (warGameCompanyId) {
            try {
              const goalLevel: "company" | "team" | "personal" = 
                (goal.priority === "company" || goal.priority === "team" || goal.priority === "personal") 
                  ? goal.priority 
                  : "personal";
              await warGameEngine.applyGoalCompletionBonus(
                goal.id,
                goal.assigneeId,
                warGameCompanyId,
                goalLevel
              );
              console.log(`War game bonus awarded to ${goal.assigneeId} for completing goal: ${goal.title} (${goalLevel})`);
            } catch (warGameError) {
              console.error('Failed to award war game bonus for completed goal:', warGameError);
              // Don't fail the goal update if war game bonus fails
            }
          }
        }
      }
      
      res.json(goal);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/goals/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Security: Verify EDIT permission - requires team MEMBERSHIP
      const editCheck = await checkUserCanEditGoal(userId, id, userCompanyId);
      if (!editCheck.allowed) {
        const basicGoal = await storage.getGoal(id);
        if (!basicGoal) {
          return res.status(404).json({ message: "Goal not found" });
        }
        return res.status(403).json({ message: editCheck.reason || "You can only delete goals for teams you're a member of." });
      }
      
      await storage.deleteGoal(id);
      res.json({ success: true, message: "Goal deleted successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Update goal team associations
  app.post("/api/goals/:id/teams", requireAuth, async (req, res, next) => {
    try {
      const { id: goalId } = req.params;
      const { teamIds } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      // Validate input
      if (!Array.isArray(teamIds)) {
        return res.status(400).json({ error: "teamIds must be an array" });
      }

      // Verify the goal exists
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      // Security: Verify EDIT permission - requires team MEMBERSHIP
      const editCheck = await checkUserCanEditGoal(userId, goalId, userCompanyId);
      if (!editCheck.allowed) {
        return res.status(403).json({ error: editCheck.reason || "You can only modify team associations for goals where you're a team member." });
      }

      // Validate that all provided teamIds belong to the user's company
      if (teamIds.length > 0) {
        const teamsToAdd = await Promise.all(
          teamIds.map(async (teamId: string) => {
            const team = await storage.getTeam(teamId);
            if (!team) {
              throw new Error(`Team ${teamId} not found`);
            }
            if (team.companyId !== userCompanyId) {
              throw new Error(`Access denied - team ${teamId} belongs to different company`);
            }
            return team;
          })
        );

        // Verify user has access to all teams they're trying to assign
        const userTeams = await storage.getUserTeams(userId);
        const userTeamIds = userTeams.map(team => team.id);
        
        for (const teamId of teamIds) {
          if (!userTeamIds.includes(teamId)) {
            return res.status(403).json({ 
              error: `Access denied - you are not a member of team ${teamId}` 
            });
          }
        }
      }

      // Update goal team associations
      await storage.updateGoalTeams(goalId, teamIds);

      // Get updated team associations
      const updatedTeams = await storage.getGoalTeams(goalId);
      
      res.json({ 
        success: true, 
        message: "Goal team associations updated successfully",
        teams: updatedTeams
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return res.status(404).json({ error: error.message });
      }
      if (error instanceof Error && error.message.includes('Access denied')) {
        return res.status(403).json({ error: error.message });
      }
      next(error);
    }
  });

  // Get goal team associations
  app.get("/api/goals/:id/teams", requireAuth, async (req, res, next) => {
    try {
      const { id: goalId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      // Verify the goal exists and user has access to it
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      // Check if goal belongs to user's company
      const goalTeams = await storage.getGoalTeams(goalId);
      if (goalTeams.length > 0) {
        const hasAccess = goalTeams.some(team => team.companyId === userCompanyId);
        if (!hasAccess) {
          return res.status(403).json({ error: "Access denied" });
        }
      } else if (goal.teamId) {
        const goalTeam = await storage.getTeam(goal.teamId);
        if (!goalTeam || goalTeam.companyId !== userCompanyId) {
          return res.status(403).json({ error: "Access denied" });
        }
      }

      res.json(goalTeams);
    } catch (error) {
      next(error);
    }
  });

  // Toggle goal public status
  app.post("/api/goals/:id/toggle-public", requireAuth, async (req, res, next) => {
    try {
      const { id: goalId } = req.params;
      const { isPublic } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      // Verify the goal exists
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      // Security: Verify EDIT permission - requires team MEMBERSHIP
      const editCheck = await checkUserCanEditGoal(userId, goalId, userCompanyId);
      if (!editCheck.allowed) {
        return res.status(403).json({ error: editCheck.reason || "You can only change public status for goals where you're a team member." });
      }

      // Toggle public status
      const result = await storage.toggleGoalPublic(goalId, isPublic);
      
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  // Archive completed todos for a goal
  app.post("/api/goals/:id/archive-completed-todos", requireAuth, async (req, res, next) => {
    try {
      const { id: goalId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      // Security: Verify EDIT permission - requires team MEMBERSHIP
      const editCheck = await checkUserCanEditGoal(userId, goalId, userCompanyId);
      if (!editCheck.allowed) {
        return res.status(403).json({ error: editCheck.reason || "You can only archive todos for goals where you're a team member." });
      }

      // Archive all completed todos for this goal
      const result = await db
        .update(todos)
        .set({ archived: true })
        .where(
          and(
            eq(todos.goalId, goalId),
            eq(todos.status, 'completed'),
            eq(todos.archived, false)
          )
        )
        .returning({ id: todos.id });

      res.json({ 
        success: true, 
        archivedCount: result.length,
        message: `${result.length} completed todo(s) archived` 
      });
    } catch (error) {
      console.error("Error archiving completed todos:", error);
      next(error);
    }
  });

  // Archive resolved issues for a goal
  app.post("/api/goals/:id/archive-resolved-issues", requireAuth, async (req, res, next) => {
    try {
      const { id: goalId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      // Security: Verify EDIT permission - requires team MEMBERSHIP
      const editCheck = await checkUserCanEditGoal(userId, goalId, userCompanyId);
      if (!editCheck.allowed) {
        return res.status(403).json({ error: editCheck.reason || "You can only archive issues for goals where you're a team member." });
      }

      // Archive all resolved/cancelled issues for this goal
      const result = await db
        .update(issues)
        .set({ archived: true })
        .where(
          and(
            eq(issues.goalId, goalId),
            or(eq(issues.status, 'resolved'), eq(issues.status, 'cancelled')),
            eq(issues.archived, false)
          )
        )
        .returning({ id: issues.id });

      res.json({ 
        success: true, 
        archivedCount: result.length,
        message: `${result.length} resolved issue(s) archived` 
      });
    } catch (error) {
      console.error("Error archiving resolved issues:", error);
      next(error);
    }
  });

  // Get goal with details (comments, milestones, related todos and issues)
  app.get("/api/goals/:goalId/details", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      const goalWithDetails = await storage.getGoalWithDetails(req.params.goalId, userCompanyId);
      
      // SECURITY: Check if goal was returned (null means company membership could not be verified)
      if (!goalWithDetails) {
        // Try to get basic goal info to distinguish between 404 and 403
        const basicGoal = await storage.getGoal(req.params.goalId);
        
        if (!basicGoal) {
          return res.status(404).json({ error: 'Goal not found' });
        } else {
          // Goal exists but company membership could not be verified
          return res.status(403).json({ 
            error: 'Access denied. Goal company membership could not be verified.',
            message: 'This goal requires proper team associations. Company administrators can run migration to fix orphaned goals.'
          });
        }
      }
      
      // SECURITY: Check if user is a member of at least one of the goal's teams
      if (goalWithDetails.teams && goalWithDetails.teams.length > 0) {
        // Use checkUserAccessToTeam helper for consistent authorization
        const accessChecks = await Promise.all(
          goalWithDetails.teams.map((team: any) => checkUserAccessToTeam(userId, team.id, userCompanyId))
        );
        const isMemberOfGoalTeam = accessChecks.some(hasAccess => hasAccess);
        
        if (!isMemberOfGoalTeam) {
          return res.status(403).json({ 
            error: 'Access denied',
            message: 'You must be a member of this goal\'s team to view it.'
          });
        }
      }
      
      res.json(goalWithDetails);
    } catch (error) {
      console.error('Error fetching goal details:', error);
      res.status(500).json({ error: 'Failed to fetch goal details' });
    }
  });

  // Get goal analysis with detailed stats
  app.get("/api/goals/:goalId/analysis", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const userCompanyId = req.user!.companyId;

      // First verify the goal exists and user has access
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      // Check if goal belongs to user's company via goalTeams or legacy teamId
      const goalTeamsList = await storage.getGoalTeams(goalId);
      if (goalTeamsList.length > 0) {
        const hasAccess = goalTeamsList.some(team => team.companyId === userCompanyId);
        if (!hasAccess) {
          return res.status(403).json({ error: "Access denied" });
        }
      } else if (goal.teamId) {
        const goalTeam = await storage.getTeam(goal.teamId);
        if (!goalTeam || goalTeam.companyId !== userCompanyId) {
          return res.status(403).json({ error: "Access denied" });
        }
      }

      const analysis = await getGoalAnalysis(goalId);
      if (!analysis) {
        return res.status(404).json({ error: "Goal not found" });
      }

      res.json(analysis);
    } catch (error) {
      console.error("Error fetching goal analysis:", error);
      next(error);
    }
  });

  // Generate AI analysis for a single goal
  app.post("/api/goals/:goalId/ai-analysis", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const userCompanyId = req.user!.companyId;

      // First verify the goal exists and user has access
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      // Check if goal belongs to user's company via goalTeams or legacy teamId
      const goalTeamsList = await storage.getGoalTeams(goalId);
      if (goalTeamsList.length > 0) {
        const hasAccess = goalTeamsList.some(team => team.companyId === userCompanyId);
        if (!hasAccess) {
          return res.status(403).json({ error: "Access denied" });
        }
      } else if (goal.teamId) {
        const goalTeam = await storage.getTeam(goal.teamId);
        if (!goalTeam || goalTeam.companyId !== userCompanyId) {
          return res.status(403).json({ error: "Access denied" });
        }
      }

      // Get goal analysis data
      const analysis = await getGoalAnalysis(goalId);
      if (!analysis) {
        return res.status(404).json({ error: "Goal not found" });
      }

      // Generate AI analysis
      const aiAnalysis = await generateGoalAIAnalysis(analysis);

      res.json({
        goalId,
        goalTitle: analysis.goal.title,
        analysis,
        aiAnalysis: aiAnalysis.summary,
        generatedAt: aiAnalysis.generatedAt,
      });
    } catch (error) {
      console.error("Error generating goal AI analysis:", error);
      next(error);
    }
  });

  // Get team members for a goal (for mentions)
  app.get("/api/goals/:goalId/team-members", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const userCompanyId = req.user!.companyId;
      const userId = req.user!.id;
      
      // First verify the goal exists and user has access
      const goalWithDetails = await storage.getGoalWithDetails(goalId, userCompanyId);
      if (!goalWithDetails) {
        return res.status(404).json({ error: 'Goal not found' });
      }
      
      // Verify user is a member of at least one of the goal's teams
      const goalTeams = goalWithDetails.teams || [];
      const userTeams = await storage.getUserTeams(userId);
      const userTeamIds = new Set(userTeams.map((t: any) => t.id));
      
      const hasTeamAccess = goalTeams.some((team: any) => userTeamIds.has(team.id));
      if (!hasTeamAccess) {
        return res.status(403).json({ 
          error: 'Access denied',
          message: 'You must be a member of one of this goal\'s teams to view team members.'
        });
      }
      
      // Get team members for the goal
      const teamMembers = await storage.getGoalTeamMembers(goalId);
      res.json(teamMembers);
    } catch (error) {
      console.error('Error fetching goal team members:', error);
      res.status(500).json({ error: 'Failed to fetch goal team members' });
    }
  });

  // Goal comments endpoints
  app.get("/api/goals/:goalId/comments", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const comments = await storage.getGoalComments(goalId);
      res.json(sanitizeWithUsers(comments));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/goals/:goalId/comments", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const { content, mentionedUserIds: clientMentionedUserIds } = req.body;
      const userId = req.user?.id;
      const userCompanyId = req.user!.companyId;
      
      if (!content?.trim()) {
        return res.status(400).json({ error: 'Comment content is required' });
      }

      // Verify user has access to this goal
      const goalWithDetails = await storage.getGoalWithDetails(goalId, userCompanyId);
      if (!goalWithDetails) {
        return res.status(404).json({ error: 'Goal not found' });
      }

      // Verify user is a member of at least one of the goal's teams
      const goalTeams = goalWithDetails.teams || [];
      const userTeams = await storage.getUserTeams(userId!);
      const userTeamIds = new Set(userTeams.map((t: any) => t.id));
      
      const hasTeamAccess = goalTeams.some((team: any) => userTeamIds.has(team.id));
      if (!hasTeamAccess) {
        return res.status(403).json({ 
          error: 'Access denied',
          message: 'You must be a member of one of this goal\'s teams to comment.'
        });
      }

      // Get allowed users (goal team members) for validation
      const allowedUsers = await storage.getGoalTeamMembers(goalId);
      const allowedUserIds = new Set(allowedUsers.map(u => u.id));
      
      // Use client-provided mentionedUserIds if available, otherwise parse from content
      let mentionedUserIds: string[] = [];
      let mentionedTeamNames: string[] = [];
      
      if (Array.isArray(clientMentionedUserIds) && clientMentionedUserIds.length > 0) {
        // Validate that all mentioned user IDs are allowed (members of goal teams)
        mentionedUserIds = clientMentionedUserIds.filter((id: string) => 
          typeof id === 'string' && allowedUserIds.has(id)
        );
        console.log(`📝 Goal comment: Using ${mentionedUserIds.length} validated mentions from client (${clientMentionedUserIds.length} provided)`);
      } else {
        // Fallback: parse @mentions from content (supports both user and team mentions)
        const parsed = await parseMentionsToUserIds(
          content,
          userCompanyId,
          allowedUserIds
        );
        mentionedUserIds = parsed.mentionedUserIds;
        mentionedTeamNames = parsed.mentionedTeamNames;
        console.log(`📝 Goal comment: Parsed ${mentionedUserIds.length} mentions from content`);
      }
      
      if (mentionedTeamNames.length > 0) {
        console.log(`📢 Team mentions resolved in goal comment: ${mentionedTeamNames.join(', ')}`);
      }

      const comment = await storage.createGoalComment({
        goalId,
        userId: userId!,
        content: content.trim(),
        mentionedUserIds,
      });
      
      // Create notifications for mentioned users and auto-follow them
      if (mentionedUserIds.length > 0) {
        // Get the goal details for the notification
        const userCompanyId = req.user!.companyId;
        const goal = await storage.getGoalWithDetails(goalId, userCompanyId);
        const commenter = await storage.getUser(userId!);
        
        // Create a notification for each mentioned user (excluding self-mentions)
        for (const mentionedUserId of mentionedUserIds) {
          if (mentionedUserId !== userId) {
            // Auto-follow the goal for mentioned users
            try {
              await storage.followEntity(mentionedUserId, 'goal', goalId);
              console.log(`👥 Auto-followed goal ${goalId} for mentioned user ${mentionedUserId}`);
            } catch (followError) {
              // Ignore if already following
              console.log(`ℹ️ User ${mentionedUserId} may already be following goal ${goalId}`);
            }
            
            await storage.createNotification({
              userId: mentionedUserId,
              type: 'mention',
              title: `${commenter?.name || 'Someone'} mentioned you in a comment`,
              message: `You were mentioned in a comment on goal "${goal?.title || 'Unknown Goal'}"`,
              relatedEntityId: goalId,
              relatedEntityType: 'goal',
              read: false,
            });

            // Send email and SMS notifications
            const mentionedUser = await storage.getUser(mentionedUserId);
            if (mentionedUser && commenter && goal) {
              // Send email if enabled
              if (mentionedUser.emailNotificationsEnabled) {
                const { sendGoalMentionEmail } = await import('./email');
                const emailSent = await sendGoalMentionEmail(
                  mentionedUser.username, // Using username as email (system design)
                  mentionedUser.name,
                  commenter.name,
                  goal.title,
                  content.trim(),
                  goalId
                );
                console.log(`📧 Goal mention email notification result for ${mentionedUser.name}: ${emailSent ? 'SUCCESS' : 'FAILED'}`);
              }
              
              // Send SMS if enabled
              if (mentionedUser.smsNotificationsEnabled && mentionedUser.phoneNumber) {
                const { sendGoalMentionSMS } = await import('./sms');
                const smsSent = await sendGoalMentionSMS(
                  mentionedUser.phoneNumber,
                  mentionedUser.name,
                  commenter.name,
                  goal.title,
                  goalId
                );
                console.log(`📱 Goal mention SMS notification result for ${mentionedUser.name}: ${smsSent ? 'SUCCESS' : 'FAILED'}`);
              }
              
              // Send Apple Wallet push notification if configured
              if (isWalletPassConfigured()) {
                const walletSent = await sendPassUpdateNotification(mentionedUserId);
                console.log(`📲 Goal mention wallet notification result for ${mentionedUser.name}: ${walletSent ? 'SUCCESS' : 'FAILED'}`);
              }
            }
          }
        }
      }
      
      // Notify followers about the comment
      try {
        const goal = await storage.getGoal(goalId);
        if (goal) {
          await notifyFollowers({
            entityType: 'goal',
            entityId: goalId,
            entityTitle: goal.title,
            action: 'commented',
            actorName: req.user!.name,
            actorId: req.user!.id,
            details: content.substring(0, 100) + (content.length > 100 ? '...' : ''),
            excludeUserIds: mentionedUserIds,
          });
          
          // Notify public goal visitors when authenticated user comments
          if (goal.isPublic && goal.publicShareToken) {
            notifyPublicGoalEvent({
              goalId: goal.id,
              publicToken: goal.publicShareToken,
              goalTitle: goal.title,
              eventType: 'comment_added',
              actorName: req.user!.name,
              actorId: req.user!.id,
              content: content.substring(0, 100) + (content.length > 100 ? '...' : ''),
              eventSourceId: comment.id,
            }).catch(err => console.error('Error notifying public goal visitors of comment:', err));
          }
        }
      } catch (notifyError) {
        console.error('Failed to notify goal followers about comment:', notifyError);
      }
      
      // Create team activity for the My Day Zero feed
      try {
        for (const team of goalTeams) {
          await storage.createTeamActivity({
            teamId: team.id,
            userId: req.user!.id,
            action: 'commented_goal',
            entityType: 'goal',
            entityId: goalId,
            entityTitle: goalWithDetails.title,
            details: content.substring(0, 150) + (content.length > 150 ? '...' : ''),
          });
        }
      } catch (activityError) {
        console.error('Failed to create goal comment activity:', activityError);
      }
      
      res.status(201).json(comment);
    } catch (error) {
      next(error);
    }
  });

  // Goal activities endpoints - activity feed tracking all goal changes
  app.get("/api/goals/:goalId/activities", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const userCompanyId = req.user!.companyId;
      
      // Verify user has access to this goal
      const goal = await storage.getGoalWithDetails(goalId, userCompanyId);
      if (!goal) {
        return res.status(404).json({ error: 'Goal not found' });
      }
      
      const activities = await storage.getGoalActivities(goalId);
      
      // Sort activities so goal_created is always first, then by newest
      const sortedActivities = activities.sort((a, b) => {
        // goal_created always first
        if (a.action === 'goal_created' && b.action !== 'goal_created') return -1;
        if (b.action === 'goal_created' && a.action !== 'goal_created') return 1;
        // Then by date (newest first)
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return bTime - aTime;
      });
      
      res.json(sanitizeWithUsers(sortedActivities));
    } catch (error) {
      next(error);
    }
  });

  // Goal updates endpoints - weekly status updates from goal owners
  app.get("/api/goals/:goalId/updates", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const updates = await storage.getGoalUpdates(goalId);
      // Sanitize createdBy user object to remove sensitive fields
      const sanitized = updates.map(u => {
        const { createdBy, ...rest } = u;
        return {
          ...rest,
          createdBy: createdBy ? sanitizeUser(createdBy) : null
        };
      });
      res.json(sanitized);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/goals/:goalId/updates/latest", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const update = await storage.getLatestGoalUpdate(goalId);
      if (!update) {
        return res.json(null);
      }
      const { createdBy, ...rest } = update;
      res.json({
        ...rest,
        createdBy: createdBy ? sanitizeUser(createdBy) : null
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/goals/:goalId/updates", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const { content, videoUrl, videoThumbnailUrl } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      if (!content?.trim() && !videoUrl) {
        return res.status(400).json({ error: 'Update content or video is required' });
      }

      // Verify user has access to this goal
      const goalWithDetails = await storage.getGoalWithDetails(goalId, userCompanyId);
      if (!goalWithDetails) {
        return res.status(404).json({ error: 'Goal not found' });
      }

      // Goal owner/assignee can always post updates
      const isGoalOwner = goalWithDetails.goal?.assigneeId === userId;
      
      // Team members can also post updates
      const goalTeams = goalWithDetails.teams || [];
      const userTeams = await storage.getUserTeams(userId);
      const userTeamIds = new Set(userTeams.map((t: any) => t.id));
      const hasTeamAccess = goalTeams.some((team: any) => userTeamIds.has(team.id));
      
      if (!isGoalOwner && !hasTeamAccess) {
        return res.status(403).json({ 
          error: 'Access denied',
          message: 'You must be the goal owner or a member of at least one of the teams associated with this goal'
        });
      }

      const update = await storage.createGoalUpdate({
        goalId,
        content: content?.trim() || '',
        videoUrl: videoUrl || null,
        videoThumbnailUrl: videoThumbnailUrl || null,
        createdById: userId,
      });
      
      // Create activity for update
      try {
        const goal = await storage.getGoal(goalId);
        if (goal) {
          const activityPromises = goalTeams.map((team: any) => 
            storage.createTeamActivity({
              teamId: team.id,
              userId,
              action: 'added_update',
              entityType: 'goal',
              entityId: goalId,
              entityTitle: goal.title,
              details: content ? content.substring(0, 100) + (content.length > 100 ? '...' : '') : 'Video update',
            })
          );
          await Promise.all(activityPromises);
        }
      } catch (activityError) {
        console.error('Failed to create goal update activity:', activityError);
      }
      
      // Fetch the user who created the update for the response
      const createdByUser = await storage.getUser(userId);
      res.status(201).json({
        ...update,
        createdBy: createdByUser ? sanitizeUser(createdByUser) : null
      });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/goals/:goalId/updates/:updateId", requireAuth, async (req, res, next) => {
    try {
      const { goalId, updateId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      // Verify user has access to this goal
      const goalWithDetails = await storage.getGoalWithDetails(goalId, userCompanyId);
      if (!goalWithDetails) {
        return res.status(404).json({ error: 'Goal not found' });
      }

      // Get the update to verify ownership
      const updates = await storage.getGoalUpdates(goalId);
      const updateToDelete = updates.find(u => u.id === updateId);
      
      if (!updateToDelete) {
        return res.status(404).json({ error: 'Update not found' });
      }

      // Only the creator of the update can delete it
      if (updateToDelete.createdById !== userId) {
        return res.status(403).json({ error: 'You can only delete your own updates' });
      }

      await storage.deleteGoalUpdate(updateId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Goal milestones endpoints
  app.post("/api/goals/:goalId/milestones", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const { title, description, dueDate, assigneeId } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      if (!title?.trim()) {
        return res.status(400).json({ error: 'Milestone title is required' });
      }

      // Security: Verify EDIT permission - requires team MEMBERSHIP
      const editCheck = await checkUserCanEditGoal(userId, goalId, userCompanyId);
      if (!editCheck.allowed) {
        return res.status(403).json({ error: editCheck.reason || "You can only add milestones to goals for teams you're a member of." });
      }

      // Get goal details for todo creation
      const goal = await storage.getGoal(goalId);
      const goalTeams = await storage.getGoalTeams(goalId);
      const primaryTeamId = goalTeams[0]?.id;

      // Use transaction to ensure atomicity of milestone + todo creation
      const milestone = await db.transaction(async (tx) => {
        // Create the milestone
        const [newMilestone] = await tx
          .insert(goalMilestones)
          .values({
            goalId,
            title: title.trim(),
            description: description?.trim() || null,
            dueDate: dueDate ? new Date(dueDate) : null,
            assigneeId: assigneeId || null,
          })
          .returning();

        // If assignee is set, create a linked todo atomically
        if (assigneeId && primaryTeamId) {
          const todoPriority = goal?.priority === "company" ? "1" : 
                              goal?.priority === "team" ? "2" : "3";
          
          const [linkedTodo] = await tx
            .insert(todos)
            .values({
              title: `[Milestone] ${title.trim()}`,
              description: description?.trim() || `Milestone from goal: ${goal?.title || 'Unknown Goal'}`,
              assigneeId,
              createdBy: userId,
              teamId: primaryTeamId,
              goalId: goal?.id,
              dueDate: dueDate ? new Date(dueDate) : null,
              priority: todoPriority,
              status: 'not_started',
            })
            .returning();

          // Also create the goal-todo relationship so it shows in Related Todos
          if (goal?.id) {
            await tx.insert(goalTodos).values({
              goalId: goal.id,
              todoId: linkedTodo.id,
            });
          }

          // Update milestone with linked todo ID within same transaction
          const [updatedMilestone] = await tx
            .update(goalMilestones)
            .set({ linkedTodoId: linkedTodo.id })
            .where(eq(goalMilestones.id, newMilestone.id))
            .returning();

          console.log(`✅ Created linked todo for milestone "${title.trim()}" linked to goal "${goal?.title}"`);
          return updatedMilestone;
        }

        return newMilestone;
      });
      
      // Create goal-level activity for milestone addition
      try {
        await storage.createGoalActivity({
          goalId,
          userId: req.user!.id,
          action: 'milestone_added',
          changes: JSON.stringify({ milestoneId: milestone.id, title: title.trim() }),
        });
      } catch (activityError) {
        console.error('Failed to create goal milestone activity:', activityError);
      }
      
      // Create activity for milestone creation (outside transaction - non-critical)
      try {
        if (goal) {
          const activityPromises = goalTeams.map(team => 
            storage.createTeamActivity({
              teamId: team.id,
              userId: req.user!.id,
              action: 'added_milestone',
              entityType: 'goal',
              entityId: goalId,
              entityTitle: goal.title,
              details: `Added milestone "${title.trim()}"`,
            })
          );
          await Promise.all(activityPromises);
        }
      } catch (activityError) {
        console.error('Failed to create milestone addition activity:', activityError);
      }

      // Send notification and email for milestone-linked todo assignment
      if (assigneeId && milestone.linkedTodoId && primaryTeamId) {
        console.log(`🔔 Milestone todo assigned to ${assigneeId}, sending notification...`);
        try {
          const { notifyTodoAssignment } = await import('./email');
          await notifyTodoAssignment(
            assigneeId,
            milestone.linkedTodoId,
            `[Milestone] ${title.trim()}`,
            req.user!.name,
            primaryTeamId,
            req.user!.companyId,
            dueDate ? new Date(dueDate).toISOString() : undefined,
            false,
            storage
          );

          if (isWalletPassConfigured()) {
            const walletSent = await sendPassUpdateNotification(assigneeId);
            console.log(`📲 Milestone todo assignment wallet notification result: ${walletSent ? 'SUCCESS' : 'FAILED'}`);
          }
        } catch (emailError) {
          console.error('❌ Failed to send milestone todo assignment notification:', emailError);
        }
      }
      
      res.status(201).json(milestone);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/milestones/:milestoneId", requireAuth, async (req, res, next) => {
    try {
      const { milestoneId } = req.params;
      const updates = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Get original milestone to track changes
      const originalMilestone = await storage.getMilestone(milestoneId);
      if (!originalMilestone) {
        return res.status(404).json({ error: 'Milestone not found' });
      }
      
      // Security: Verify EDIT permission on the parent goal - requires team MEMBERSHIP
      const editCheck = await checkUserCanEditGoal(userId, originalMilestone.goalId, userCompanyId);
      if (!editCheck.allowed) {
        return res.status(403).json({ error: editCheck.reason || "You can only update milestones for goals where you're a team member." });
      }
      
      // Convert dueDate string to Date object if present
      if (updates.dueDate !== undefined) {
        updates.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
      }
      
      // Convert completedAt string to Date object if present
      if (updates.completedAt !== undefined) {
        updates.completedAt = updates.completedAt ? new Date(updates.completedAt) : null;
      }
      
      // Get goal details for todo creation
      const goal = await storage.getGoal(originalMilestone.goalId);
      const goalTeams = await storage.getGoalTeams(originalMilestone.goalId);
      const primaryTeamId = goalTeams[0]?.id;
      
      // Use transaction for atomic milestone update + todo sync
      const milestone = await db.transaction(async (tx) => {
        // Lock the milestone row to prevent race conditions (SELECT FOR UPDATE)
        const [currentMilestone] = await tx
          .select()
          .from(goalMilestones)
          .where(eq(goalMilestones.id, milestoneId))
          .limit(1)
          .for('update');
        
        if (!currentMilestone) {
          throw new Error('Milestone not found');
        }
        
        // Build milestone update values
        const milestoneUpdateValues: any = {};
        if (updates.title !== undefined) milestoneUpdateValues.title = updates.title;
        if (updates.description !== undefined) milestoneUpdateValues.description = updates.description;
        if (updates.dueDate !== undefined) milestoneUpdateValues.dueDate = updates.dueDate;
        if (updates.completed !== undefined) milestoneUpdateValues.completed = updates.completed;
        if (updates.completedAt !== undefined) milestoneUpdateValues.completedAt = updates.completedAt;
        if (updates.assigneeId !== undefined) milestoneUpdateValues.assigneeId = updates.assigneeId;
        milestoneUpdateValues.updatedAt = new Date();
        
        // Update the milestone
        const [updatedMilestone] = await tx
          .update(goalMilestones)
          .set(milestoneUpdateValues)
          .where(eq(goalMilestones.id, milestoneId))
          .returning();
        
        // Case 1: Assignee is being set and no linked todo exists - create new todo atomically
        if (updates.assigneeId && !currentMilestone.linkedTodoId && primaryTeamId) {
          const todoPriority = goal?.priority === "company" ? "1" : 
                              goal?.priority === "team" ? "2" : "3";
          
          const [linkedTodo] = await tx
            .insert(todos)
            .values({
              title: `[Milestone] ${updatedMilestone.title}`,
              description: updatedMilestone.description || `Milestone from goal: ${goal?.title || 'Unknown Goal'}`,
              assigneeId: updates.assigneeId,
              createdBy: userId,
              teamId: primaryTeamId,
              goalId: goal?.id,
              dueDate: updatedMilestone.dueDate,
              priority: todoPriority,
              status: 'not_started',
            })
            .returning();
          
          // Also create the goal-todo relationship so it shows in Related Todos
          if (goal?.id) {
            await tx.insert(goalTodos).values({
              goalId: goal.id,
              todoId: linkedTodo.id,
            });
          }
          
          // Update milestone with linked todo ID
          const [finalMilestone] = await tx
            .update(goalMilestones)
            .set({ linkedTodoId: linkedTodo.id })
            .where(eq(goalMilestones.id, milestoneId))
            .returning();
          
          console.log(`✅ Created linked todo for milestone "${updatedMilestone.title}" linked to goal "${goal?.title}"`);
          return finalMilestone;
        }
        // Case 2: Linked todo exists - sync changes to it
        else if (currentMilestone.linkedTodoId) {
          const todoUpdates: any = {};
          
          if (updates.title !== undefined) {
            todoUpdates.title = `[Milestone] ${updates.title}`;
          }
          if (updates.dueDate !== undefined) {
            todoUpdates.dueDate = updates.dueDate;
          }
          if (updates.completed !== undefined) {
            todoUpdates.status = updates.completed ? 'completed' : 'not_started';
            todoUpdates.completedAt = updates.completed ? new Date() : null;
          }
          if (updates.assigneeId !== undefined) {
            todoUpdates.assigneeId = updates.assigneeId;
          }
          
          if (Object.keys(todoUpdates).length > 0) {
            await tx
              .update(todos)
              .set(todoUpdates)
              .where(eq(todos.id, currentMilestone.linkedTodoId));
            console.log(`🔄 Synced milestone changes to linked todo ${currentMilestone.linkedTodoId}`);
          }
        }
        
        return updatedMilestone;
      });
      
      // Create goal-level activity for milestone update/completion
      try {
        if (updates.completed !== undefined && updates.completed !== originalMilestone.completed) {
          const action = updates.completed ? 'milestone_completed' : 'milestone_reopened';
          await storage.createGoalActivity({
            goalId: originalMilestone.goalId,
            userId: req.user!.id,
            action,
            changes: JSON.stringify({ milestoneId, title: originalMilestone.title }),
          });
        } else if (updates.title !== undefined && updates.title !== originalMilestone.title) {
          await storage.createGoalActivity({
            goalId: originalMilestone.goalId,
            userId: req.user!.id,
            action: 'milestone_updated',
            changes: JSON.stringify({ milestoneId, from: originalMilestone.title, to: updates.title }),
          });
        }
      } catch (activityError) {
        console.error('Failed to create goal milestone activity:', activityError);
      }
      
      // Create activity for milestone update (outside transaction - non-critical)
      if (originalMilestone && originalMilestone.goal) {
        try {
          let changeDetails = '';
          if (updates.completed !== undefined && updates.completed !== originalMilestone.completed) {
            changeDetails = updates.completed ? `Completed milestone "${originalMilestone.title}"` : `Reopened milestone "${originalMilestone.title}"`;
          } else if (updates.title !== undefined && updates.title !== originalMilestone.title) {
            changeDetails = `Updated milestone "${originalMilestone.title}"`;
          } else {
            changeDetails = `Updated milestone "${originalMilestone.title}"`;
          }
          
          const activityAction = updates.completed ? 'completed_milestone' : 'updated_milestone';
          
          const activityPromises = goalTeams.map(team => 
            storage.createTeamActivity({
              teamId: team.id,
              userId: req.user!.id,
              action: activityAction,
              entityType: 'goal',
              entityId: originalMilestone.goalId,
              entityTitle: originalMilestone.goal.title,
              details: changeDetails,
            })
          );
          await Promise.all(activityPromises);
        } catch (activityError) {
          console.error('Failed to create milestone update activity:', activityError);
        }
      }

      // Send notification and email when milestone todo is assigned or reassigned
      if (updates.assigneeId !== undefined && updates.assigneeId !== originalMilestone.assigneeId) {
        const newAssigneeId = updates.assigneeId;
        const linkedTodoId = milestone.linkedTodoId || originalMilestone.linkedTodoId;
        const todoTitle = `[Milestone] ${milestone.title || originalMilestone.title}`;
        const isReassignment = !!originalMilestone.assigneeId;

        if (newAssigneeId && linkedTodoId && primaryTeamId) {
          console.log(`🔔 Milestone ${isReassignment ? 'reassigned' : 'assigned'} to ${newAssigneeId}, sending notification...`);
          try {
            const { notifyTodoAssignment } = await import('./email');
            await notifyTodoAssignment(
              newAssigneeId,
              linkedTodoId,
              todoTitle,
              req.user!.name,
              primaryTeamId,
              req.user!.companyId,
              milestone.dueDate?.toISOString?.() || originalMilestone.dueDate?.toISOString?.() || undefined,
              isReassignment,
              storage
            );

            if (isWalletPassConfigured()) {
              const walletSent = await sendPassUpdateNotification(newAssigneeId);
              console.log(`📲 Milestone todo ${isReassignment ? 'reassignment' : 'assignment'} wallet notification result: ${walletSent ? 'SUCCESS' : 'FAILED'}`);
            }
          } catch (emailError) {
            console.error(`❌ Failed to send milestone todo ${isReassignment ? 'reassignment' : 'assignment'} notification:`, emailError);
          }
        }
      }
      
      res.json(milestone);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/milestones/:milestoneId", requireAuth, async (req, res, next) => {
    try {
      const { milestoneId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Get milestone info before deletion for activity logging
      const milestone = await storage.getMilestone(milestoneId);
      if (!milestone) {
        return res.status(404).json({ error: 'Milestone not found' });
      }
      
      // Security: Verify EDIT permission on the parent goal - requires team MEMBERSHIP
      const editCheck = await checkUserCanEditGoal(userId, milestone.goalId, userCompanyId);
      if (!editCheck.allowed) {
        return res.status(403).json({ error: editCheck.reason || "You can only delete milestones for goals where you're a team member." });
      }
      
      await storage.deleteGoalMilestone(milestoneId);
      
      // Create goal-level activity for milestone removal
      try {
        await storage.createGoalActivity({
          goalId: milestone.goalId,
          userId: req.user!.id,
          action: 'milestone_removed',
          changes: JSON.stringify({ milestoneId, title: milestone.title }),
        });
      } catch (activityError) {
        console.error('Failed to create goal milestone removal activity:', activityError);
      }
      
      // Create activity for milestone deletion
      if (milestone && milestone.goal) {
        try {
          const goalTeams = await storage.getGoalTeams(milestone.goalId);
          const activityPromises = goalTeams.map(team => 
            storage.createTeamActivity({
              teamId: team.id,
              userId: req.user!.id,
              action: 'removed_milestone',
              entityType: 'goal',
              entityId: milestone.goalId,
              entityTitle: milestone.goal.title,
              details: `Removed milestone "${milestone.title}"`,
            })
          );
          await Promise.all(activityPromises);
        } catch (activityError) {
          console.error('Failed to create milestone deletion activity:', activityError);
        }
      }
      
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Todos - supports pagination via ?limit=100&offset=0 query params
  app.get("/api/teams/:teamId/todos", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);
      const offset = parseInt(req.query.offset as string) || 0;
      
      let todosList: Todo[];
      
      if (teamId === "ALL") {
        // Check if user is admin for full access or regular user for their own todos
        const userCompanyLinks = await storage.getUserCompanyLinks(userId);
        const userCompanyLink = userCompanyLinks.find(link => link.company.id === userCompanyId);
        const isCompanyAdmin = userCompanyLink?.role === "company_admin";
        const isSuperAdmin = req.user?.role === "super_admin";
        
        if (isCompanyAdmin || isSuperAdmin) {
          // Admins can see all todos from all teams in the company (excluding personal spaces and private teams)
          todosList = await db
            .select({
              todo: todos
            })
            .from(todos)
            .innerJoin(teams, eq(todos.teamId, teams.id))
            .where(
              and(
                eq(teams.companyId, userCompanyId),
                eq(teams.isPersonalSpace, false),
                eq(teams.isPrivate, false)
              )
            )
            .orderBy(desc(todos.createdAt))
            .limit(limit)
            .offset(offset)
            .then(results => results.map(r => r.todo));
        } else {
          // Regular users see todos from all teams they're a member of
          todosList = await storage.getUserAssignedTodos(userId, userCompanyId);
        }
      } else {
        // PRIVACY: Check access for private teams
        const accessCheck = await checkPrivateTeamAccess(userId, teamId, userCompanyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ message: accessCheck.reason || "Access denied" });
        }
        
        todosList = await storage.getTodosByTeam(teamId);
      }
      
      res.json(todosList);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/todos/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      const todo = await storage.getTodo(id);
      
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      // SECURITY: Check if user is a member of the todo's team
      const hasTeamAccess = todo.teamId ? await checkUserAccessToTeam(userId, todo.teamId, userCompanyId) : false;
      
      if (!hasTeamAccess) {
        return res.status(403).json({ error: "Access denied. You must be a member of this team." });
      }
      
      res.json(todo);
    } catch (error) {
      next(error);
    }
  });

  // Voice intake endpoint for transcribing audio and parsing into form fields
  // Use memory storage for audio uploads to get buffer directly
  const voiceUpload = multer({ 
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
  });
  
  app.post("/api/voice-intake", requireAuth, voiceUpload.single('audio'), async (req, res, next) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ message: 'No audio file provided' });
      }

      console.log('Voice intake: Received audio file', { size: file.size, mimeType: file.mimetype });

      // Transcribe audio using Whisper
      const audioBuffer = file.buffer;
      const audioFile = new File([audioBuffer], 'audio.webm', { type: file.mimetype || 'audio/webm' });
      
      const transcriptionResponse = await openai.audio.transcriptions.create({
        file: audioFile,
        model: 'whisper-1',
        language: 'en',
      });
      
      const transcript = transcriptionResponse.text;
      console.log('Voice intake: Transcription:', transcript);

      if (!transcript || transcript.trim().length === 0) {
        return res.status(400).json({ message: 'Could not transcribe audio. Please try speaking more clearly.' });
      }

      // Parse the transcript using GPT to extract form fields
      const parseResponse = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are a helpful assistant that extracts structured data from natural language descriptions of tasks or items. 
            
Extract the following fields from the user's description:
- title: A concise title for the task/item (required, max 100 characters)
- description: Any additional details or context (optional)
- itemType: The type of item - one of "todo", "issue", "headline", or "goal". Default to "todo" if unclear.
- priority: Priority level - "1" (highest), "2" (high), "3" (normal/default), "4" (low), "5" (lowest). For todos, default to "3" if not mentioned. For issues, leave null if not mentioned.
- dueDate: If a date or time is mentioned (like "tomorrow", "next week", "Friday"), return it as an ISO date string. If no date mentioned, return null.

Return ONLY a valid JSON object with these fields. Do not include any other text or explanation.`
          },
          {
            role: 'user',
            content: transcript
          }
        ],
        temperature: 0.1,
        response_format: { type: 'json_object' }
      });

      let parsedData: {
        title?: string;
        description?: string;
        itemType?: string;
        priority?: string;
        dueDate?: string | null;
      } = {};

      try {
        const content = parseResponse.choices[0]?.message?.content;
        if (content) {
          parsedData = JSON.parse(content);
        }
      } catch (parseError) {
        console.error('Voice intake: Failed to parse GPT response:', parseError);
        // Fall back to using transcript as title
        parsedData = { title: transcript };
      }

      // Ensure title exists
      if (!parsedData.title) {
        parsedData.title = transcript.slice(0, 100);
      }

      console.log('Voice intake: Parsed data:', parsedData);

      res.json({
        transcript,
        parsedData: {
          title: parsedData.title,
          description: parsedData.description || '',
          itemType: parsedData.itemType || 'todo',
          priority: parsedData.priority || '3',
          dueDate: parsedData.dueDate || null,
        }
      });
    } catch (error) {
      console.error('Voice intake error:', error);
      next(error);
    }
  });

  app.post("/api/todos", requireAuth, async (req, res, next) => {
    try {
      // Transform dates from string to Date if present, or remove if empty
      const body = { ...req.body };

      // Handle optional companyId: validate membership and enforce team belongs to that company
      if (body.companyId) {
        const isMember = await storage.isUserInCompany(req.user!.id, body.companyId);
        if (!isMember) {
          return res.status(403).json({ message: "Access denied to this company" });
        }
        // Enforce that the submitted teamId belongs to the requested company
        if (body.teamId) {
          const team = await storage.getTeam(body.teamId);
          if (!team || team.companyId !== body.companyId) {
            return res.status(400).json({ message: "Team does not belong to the specified company" });
          }
        }
        // Strip from body - companyId is not stored on todos
        delete body.companyId;
      }

      if (body.dueDate) {
        if (typeof body.dueDate === 'string') {
          if (body.dueDate.trim() === '') {
            // Remove empty string dueDate
            delete body.dueDate;
          } else {
            body.dueDate = new Date(body.dueDate);
          }
        }
      }
      
      if (body.startDate) {
        if (typeof body.startDate === 'string') {
          if (body.startDate.trim() === '') {
            // Remove empty string startDate
            delete body.startDate;
          } else {
            body.startDate = new Date(body.startDate);
          }
        }
      }
      
      // Handle recurrence dates
      if (body.recurrenceStartDate) {
        body.recurrenceStartDate = new Date(body.recurrenceStartDate);
      }
      if (body.recurrenceEndDate) {
        body.recurrenceEndDate = new Date(body.recurrenceEndDate);
      }
      
      const validatedData = insertTodoSchema.parse({
        ...body,
        createdBy: req.user!.id,
      });
      const todo = await storage.createTodo(validatedData);
      
      // Auto-follow: Creator automatically becomes a follower
      try {
        await storage.followEntity(req.user!.id, 'todo', todo.id);
        console.log(`👁️ Auto-follow: Creator ${req.user!.id} now following todo ${todo.id}`);
      } catch (followError) {
        console.error('Failed to auto-follow todo for creator:', followError);
      }
      
      // Auto-follow: If todo is linked to a goal, make the goal owner a follower
      if (todo.goalId) {
        try {
          const goal = await storage.getGoal(todo.goalId);
          if (goal?.assigneeId && goal.assigneeId !== req.user!.id) {
            await storage.followEntity(goal.assigneeId, 'todo', todo.id);
            console.log(`👁️ Auto-follow: Goal owner ${goal.assigneeId} now following todo ${todo.id} (linked to goal ${todo.goalId})`);
          }
        } catch (goalFollowError) {
          console.error('Failed to auto-follow todo for goal owner:', goalFollowError);
        }
      }
      
      // Create todo activity for creation
      try {
        await storage.createTodoActivity({
          todoId: todo.id,
          userId: req.user!.id,
          action: 'created',
          changes: JSON.stringify({ created: true })
        });
      } catch (activityError) {
        console.error('Failed to create todo activity:', activityError);
      }
      
      // Create team activity entry for todo creation
      try {
        await storage.createTeamActivity({
          teamId: todo.teamId,
          userId: req.user!.id,
          action: 'created_todo',
          entityType: 'todo',
          entityId: todo.id,
          entityTitle: todo.title,
          details: todo.description || undefined,
        });
      } catch (activityError) {
        console.error('Failed to create activity entry:', activityError);
      }
      
      // Send notification and email if there's an assignee
      if (todo.assigneeId && todo.assigneeId !== req.user!.id) {
        console.log(`🔔 Todo assigned to different user (${todo.assigneeId}), sending notification...`);
        try {
          const { notifyTodoAssignment } = await import('./email');
          await notifyTodoAssignment(
            todo.assigneeId,
            todo.id,
            todo.title,
            req.user!.name,
            todo.teamId,
            req.user!.companyId,
            todo.dueDate?.toISOString(),
            false, // isReassignment
            storage
          );
          
          // Send Apple Wallet push notification if configured
          if (isWalletPassConfigured()) {
            const walletSent = await sendPassUpdateNotification(todo.assigneeId);
            console.log(`📲 Todo assignment wallet notification result: ${walletSent ? 'SUCCESS' : 'FAILED'}`);
          }
        } catch (emailError) {
          console.error('❌ Failed to send todo assignment notification:', emailError);
          // Don't fail the todo creation if notification fails
        }
      } else {
        console.log(`ℹ️ No email notification needed - todo assigned to creator or no assignee`);
      }
      
      res.status(201).json(todo);
    } catch (error) {
      next(error);
    }
  });

  // Bulk create todos for multiple assignees
  app.post("/api/todos/bulk", requireAuth, async (req, res, next) => {
    try {
      const { assigneeIds, companyId: bodyCompanyId, ...todoData } = req.body;

      // Handle optional companyId: validate membership and enforce team belongs to that company
      if (bodyCompanyId) {
        const isMember = await storage.isUserInCompany(req.user!.id, bodyCompanyId);
        if (!isMember) {
          return res.status(403).json({ message: "Access denied to this company" });
        }
        if (todoData.teamId) {
          const team = await storage.getTeam(todoData.teamId);
          if (!team || team.companyId !== bodyCompanyId) {
            return res.status(400).json({ message: "Team does not belong to the specified company" });
          }
        }
      }
      
      // Validate assigneeIds is an array with at least one ID
      if (!Array.isArray(assigneeIds) || assigneeIds.length === 0) {
        return res.status(400).json({ error: "assigneeIds must be a non-empty array" });
      }
      
      // Generate a batch ID to link all created todos
      const batchId = crypto.randomUUID();
      
      // Transform dates from string to Date if present
      const body = { ...todoData };
      if (body.dueDate) {
        if (typeof body.dueDate === 'string') {
          if (body.dueDate.trim() === '') {
            delete body.dueDate;
          } else {
            body.dueDate = new Date(body.dueDate);
          }
        }
      }
      
      if (body.startDate) {
        if (typeof body.startDate === 'string') {
          if (body.startDate.trim() === '') {
            delete body.startDate;
          } else {
            body.startDate = new Date(body.startDate);
          }
        }
      }
      
      // Handle recurrence dates
      if (body.recurrenceStartDate) {
        body.recurrenceStartDate = new Date(body.recurrenceStartDate);
      }
      if (body.recurrenceEndDate) {
        body.recurrenceEndDate = new Date(body.recurrenceEndDate);
      }
      
      const createdTodos = [];
      
      // Create a todo for each assignee
      for (const assigneeId of assigneeIds) {
        const validatedData = insertTodoSchema.parse({
          ...body,
          assigneeId,
          bulkBatchId: batchId,
          createdBy: req.user!.id,
        });
        
        const todo = await storage.createTodo(validatedData);
        createdTodos.push(todo);
        
        // Auto-follow: Creator automatically becomes a follower
        try {
          await storage.followEntity(req.user!.id, 'todo', todo.id);
        } catch (followError) {
          console.error('Failed to auto-follow bulk todo for creator:', followError);
        }
        
        // Auto-follow: If todo is linked to a goal, make the goal owner a follower
        if (todo.goalId) {
          try {
            const goal = await storage.getGoal(todo.goalId);
            if (goal?.assigneeId && goal.assigneeId !== req.user!.id) {
              await storage.followEntity(goal.assigneeId, 'todo', todo.id);
            }
          } catch (goalFollowError) {
            console.error('Failed to auto-follow bulk todo for goal owner:', goalFollowError);
          }
        }
        
        // Create todo activity for creation
        try {
          await storage.createTodoActivity({
            todoId: todo.id,
            userId: req.user!.id,
            action: 'created',
            changes: JSON.stringify({ created: true, bulkBatchId: batchId })
          });
        } catch (activityError) {
          console.error('Failed to create todo activity:', activityError);
        }
        
        // Create team activity entry for todo creation
        try {
          await storage.createTeamActivity({
            teamId: todo.teamId,
            userId: req.user!.id,
            action: 'created_todo',
            entityType: 'todo',
            entityId: todo.id,
            entityTitle: todo.title,
            details: `Bulk created (${assigneeIds.length} copies)`,
          });
        } catch (activityError) {
          console.error('Failed to create activity entry:', activityError);
        }
        
        // Send notification and email if assignee is not the creator
        if (assigneeId !== req.user!.id) {
          try {
            const { notifyTodoAssignment } = await import('./email');
            await notifyTodoAssignment(
              assigneeId,
              todo.id,
              todo.title,
              req.user!.name,
              todo.teamId,
              req.user!.companyId,
              todo.dueDate?.toISOString(),
              false,
              storage
            );
            
            // Send Apple Wallet push notification if configured
            if (isWalletPassConfigured()) {
              const walletSent = await sendPassUpdateNotification(assigneeId);
              console.log(`📲 Bulk todo assignment wallet notification result: ${walletSent ? 'SUCCESS' : 'FAILED'}`);
            }
          } catch (emailError) {
            console.error('❌ Failed to send todo assignment notification:', emailError);
          }
        }
      }
      
      console.log(`✅ Bulk created ${createdTodos.length} todos with batch ID: ${batchId}`);
      res.status(201).json({ 
        todos: createdTodos, 
        batchId,
        count: createdTodos.length 
      });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/todos/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      console.log('📝 PATCH /api/todos/:id - Request body:', JSON.stringify(req.body));
      
      const updates = { ...req.body };
      
      // Handle date fields - convert ISO strings to Date objects for Drizzle
      if ('dueDate' in updates) {
        if (updates.dueDate === null || updates.dueDate === '') {
          updates.dueDate = null;
        } else if (typeof updates.dueDate === 'string') {
          updates.dueDate = new Date(updates.dueDate);
        }
      }

      if ('startDate' in updates) {
        if (updates.startDate === null || updates.startDate === '') {
          updates.startDate = null;
        } else if (typeof updates.startDate === 'string') {
          updates.startDate = new Date(updates.startDate);
        }
      }

      // Filter out any invalid fields - only allow fields that exist in the todos table
      const allowedFields = ['title', 'description', 'status', 'archived', 'startDate', 'dueDate', 
                            'teamId', 'assigneeId', 'goalId', 'issueId', 'priority', 'recurrenceType', 
                            'recurrenceInterval', 'recurrenceEndDate', 'parentTodoId', 'instanceDate',
                            'generatedImageUrl', 'generatedImagePrompt'];
      const filteredUpdates: any = {};
      for (const key of Object.keys(updates)) {
        if (allowedFields.includes(key)) {
          filteredUpdates[key] = updates[key];
        } else {
          console.warn(`⚠️ Ignoring invalid field in todo update: ${key}`);
        }
      }
      
      console.log('📝 Filtered updates:', JSON.stringify(filteredUpdates));
      
      // Get original todo to track changes
      const originalTodo = await storage.getTodo(id);
      if (!originalTodo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      // Validate goalId belongs to same team/company as the todo
      if ('goalId' in filteredUpdates && filteredUpdates.goalId !== null) {
        const goal = await storage.getGoal(filteredUpdates.goalId);
        if (!goal) {
          return res.status(404).json({ error: "Goal not found" });
        }
        // Check if goal belongs to one of the todo's team OR same company
        const goalTeams = await storage.getGoalTeams(filteredUpdates.goalId);
        const todoTeam = await storage.getTeam(originalTodo.teamId);
        if (!todoTeam) {
          return res.status(404).json({ error: "Todo team not found" });
        }
        // Goal must either be associated with the todo's team OR belong to the same company
        const isGoalInTodoTeam = goalTeams.some(gt => gt.id === originalTodo.teamId);
        const isGoalInSameCompany = goalTeams.some(gt => gt.companyId === todoTeam.companyId);
        if (!isGoalInTodoTeam && !isGoalInSameCompany) {
          return res.status(403).json({ error: "Goal must belong to the same team or company as the todo" });
        }
        // Also check if user has access to the goal
        const userTeams = await storage.getUserTeams(req.user!.id);
        const hasUserAccess = goalTeams.some(gt => userTeams.some(ut => ut.id === gt.id));
        if (!hasUserAccess) {
          return res.status(403).json({ error: "You don't have access to this goal" });
        }
      }
      
      // Validate issueId belongs to same team/company as the todo
      if ('issueId' in filteredUpdates && filteredUpdates.issueId !== null) {
        const issue = await storage.getIssue(filteredUpdates.issueId);
        if (!issue) {
          return res.status(404).json({ error: "Issue not found" });
        }
        // Check if issue belongs to the same team or company as the todo
        const todoTeam = await storage.getTeam(originalTodo.teamId);
        if (!todoTeam) {
          return res.status(404).json({ error: "Todo team not found" });
        }
        const issueTeam = await storage.getTeam(issue.teamId);
        if (!issueTeam) {
          return res.status(404).json({ error: "Issue team not found" });
        }
        // Issue must belong to the same team or company
        const isSameTeam = issue.teamId === originalTodo.teamId;
        const isSameCompany = issueTeam.companyId === todoTeam.companyId;
        if (!isSameTeam && !isSameCompany) {
          return res.status(403).json({ error: "Issue must belong to the same team or company as the todo" });
        }
        // Also check if user has access to the issue
        const userTeams = await storage.getUserTeams(req.user!.id);
        const hasUserAccess = userTeams.some(ut => ut.id === issue.teamId);
        if (!hasUserAccess) {
          return res.status(403).json({ error: "You don't have access to this issue" });
        }
      }
      
      const todo = await storage.updateTodo(id, filteredUpdates);
      
      // Track changes in todo activity
      const changes: any = {};
      let action = 'updated';
      
      if (originalTodo.status !== todo.status) {
        if (todo.status === 'completed') {
          action = 'completed';
        } else if (originalTodo.status === 'completed' && (todo.status as any) !== 'completed') {
          action = 'reopened';
        } else {
          action = 'status_changed';
        }
        changes.status = { from: originalTodo.status, to: todo.status };
      }
      
      if (originalTodo.assigneeId !== todo.assigneeId) {
        action = 'reassigned';
        changes.assignee = { from: originalTodo.assigneeId, to: todo.assigneeId };
        
        // Send notification and email for reassignment if there's a new assignee (and it's different from requester)
        if (todo.assigneeId && todo.assigneeId !== req.user!.id) {
          console.log(`🔔 Todo reassigned to different user (${todo.assigneeId}), sending notification...`);
          try {
            const { notifyTodoAssignment } = await import('./email');
            await notifyTodoAssignment(
              todo.assigneeId,
              todo.id,
              todo.title,
              req.user!.name,
              todo.teamId,
              req.user!.companyId,
              todo.dueDate?.toISOString(),
              true, // isReassignment
              storage
            );
            
            // Send Apple Wallet push notification if configured
            if (isWalletPassConfigured()) {
              const walletSent = await sendPassUpdateNotification(todo.assigneeId);
              console.log(`📲 Todo reassignment wallet notification result: ${walletSent ? 'SUCCESS' : 'FAILED'}`);
            }
          } catch (emailError) {
            console.error('❌ Failed to send todo reassignment notification:', emailError);
            // Don't fail the todo update if notification fails
          }
        } else {
          console.log(`ℹ️ No reassignment email notification needed - todo assigned to updater or unassigned`);
        }
      }
      
      if (originalTodo.priority !== todo.priority) {
        action = 'priority_changed';
        changes.priority = { from: originalTodo.priority, to: todo.priority };
      }
      
      if (originalTodo.title !== todo.title) {
        changes.title = { from: originalTodo.title, to: todo.title };
      }
      
      if (originalTodo.description !== todo.description) {
        changes.description = { from: originalTodo.description, to: todo.description };
      }
      
      if (originalTodo.dueDate?.getTime() !== todo.dueDate?.getTime()) {
        changes.dueDate = { from: originalTodo.dueDate, to: todo.dueDate };
      }
      
      // Track goalId changes and create goal activity
      if (originalTodo.goalId !== todo.goalId) {
        changes.goalId = { from: originalTodo.goalId, to: todo.goalId };
        
        // Create goal activity when todo is linked to a goal
        if (todo.goalId) {
          try {
            const goal = await storage.getGoal(todo.goalId);
            if (goal) {
              // Create goal-level activity for the activity feed
              await storage.createGoalActivity({
                goalId: todo.goalId,
                userId: req.user!.id,
                action: 'todo_linked',
                changes: JSON.stringify({ todoId: todo.id, title: todo.title }),
              });
              
              const goalTeams = await storage.getGoalTeams(todo.goalId);
              const activityPromises = goalTeams.map(team => 
                storage.createTeamActivity({
                  teamId: team.id,
                  userId: req.user!.id,
                  action: 'linked_todo',
                  entityType: 'goal',
                  entityId: todo.goalId!,
                  entityTitle: goal.title,
                  details: `Linked todo "${todo.title}"`,
                })
              );
              await Promise.all(activityPromises);
              
              // Notify goal owner if they're not the person linking the todo
              if (goal.assigneeId && goal.assigneeId !== req.user!.id) {
                await storage.createNotification({
                  userId: goal.assigneeId,
                  type: 'goal_todo_linked',
                  title: 'Todo linked to your goal',
                  message: `${req.user!.name} linked todo "${todo.title}" to goal "${goal.title}"`,
                  relatedEntityId: goal.id,
                  relatedEntityType: 'goal'
                });
              }
              
              // Notify goal followers
              await notifyFollowers({
                entityType: 'goal',
                entityId: todo.goalId!,
                entityTitle: goal.title,
                action: 'updated',
                actorName: req.user!.name,
                actorId: req.user!.id,
                details: `Todo "${todo.title}" was linked`,
                excludeUserIds: [req.user!.id, goal.assigneeId].filter(Boolean) as string[],
              });
            }
          } catch (goalActivityError) {
            console.error('Failed to create goal-todo link activity:', goalActivityError);
          }
        }
        
        // Create goal activity when todo is unlinked from a goal
        if (originalTodo.goalId && !todo.goalId) {
          try {
            const goal = await storage.getGoal(originalTodo.goalId);
            if (goal) {
              // Create goal-level activity for the activity feed
              await storage.createGoalActivity({
                goalId: originalTodo.goalId,
                userId: req.user!.id,
                action: 'todo_unlinked',
                changes: JSON.stringify({ todoId: todo.id, title: todo.title }),
              });
              
              const goalTeams = await storage.getGoalTeams(originalTodo.goalId);
              const activityPromises = goalTeams.map(team => 
                storage.createTeamActivity({
                  teamId: team.id,
                  userId: req.user!.id,
                  action: 'unlinked_todo',
                  entityType: 'goal',
                  entityId: originalTodo.goalId!,
                  entityTitle: goal.title,
                  details: `Unlinked todo "${todo.title}"`,
                })
              );
              await Promise.all(activityPromises);
            }
          } catch (goalActivityError) {
            console.error('Failed to create goal-todo unlink activity:', goalActivityError);
          }
        }
      }
      
      // Create todo activity entry
      if (Object.keys(changes).length > 0) {
        try {
          await storage.createTodoActivity({
            todoId: id,
            userId: req.user!.id,
            action,
            changes: JSON.stringify(changes)
          });
        } catch (activityError) {
          console.error('Failed to create todo activity:', activityError);
        }
      }
      
      // Track activity if todo was just completed (keeping existing team activity)
      if (originalTodo && originalTodo.status !== 'completed' && todo.status === 'completed' && req.user) {
        try {
          await storage.createTeamActivity({
            teamId: todo.teamId,
            userId: req.user.id,
            action: 'completed_todo',
            entityType: 'todo',
            entityId: todo.id,
            entityTitle: todo.title,
            details: `Marked todo as completed`,
          });
        } catch (activityError) {
          console.error('Failed to create completion activity entry:', activityError);
        }
      }
      
      // Notify followers about the update
      if (Object.keys(changes).length > 0 && req.user) {
        try {
          const notificationAction = action === 'completed' ? 'completed' 
            : action === 'status_changed' ? 'status_changed' 
            : 'updated';
          const details = Object.keys(changes).map(k => k).join(', ') + ' changed';
          await notifyFollowers({
            entityType: 'todo',
            entityId: id,
            entityTitle: todo.title,
            action: notificationAction as any,
            actorName: req.user.name,
            actorId: req.user.id,
            details,
            excludeUserIds: [todo.assigneeId].filter(Boolean) as string[],
          });
        } catch (notifyError) {
          console.error('Failed to notify followers:', notifyError);
        }
      }
      
      // Notify public goal visitors when todo status changes
      if (originalTodo.status !== todo.status && todo.goalId && req.user) {
        try {
          const linkedGoal = await storage.getGoal(todo.goalId);
          if (linkedGoal && linkedGoal.isPublic && linkedGoal.publicShareToken) {
            notifyPublicGoalEvent({
              goalId: linkedGoal.id,
              publicToken: linkedGoal.publicShareToken,
              goalTitle: linkedGoal.title,
              eventType: 'todo_status_changed',
              actorName: req.user.name,
              actorId: req.user.id,
              content: todo.title,
              newStatus: todo.status,
              eventSourceId: todo.id,
            }).catch(err => console.error('Error notifying public goal visitors of todo status change:', err));
          }
        } catch (goalError) {
          console.error('Failed to check goal for public visitor notifications:', goalError);
        }
      }
      
      // Notify goal owner and followers when linked todo status changes
      if (originalTodo.status !== todo.status && todo.goalId && req.user) {
        try {
          const linkedGoal = await storage.getGoal(todo.goalId);
          if (linkedGoal) {
            const statusLabel = todo.status === 'completed' ? 'completed' : `changed to ${todo.status}`;
            
            // Notify goal owner if they're not the person making the change
            if (linkedGoal.assigneeId && linkedGoal.assigneeId !== req.user.id) {
              await storage.createNotification({
                userId: linkedGoal.assigneeId,
                type: 'goal_todo_status_changed',
                title: 'Todo status changed on your goal',
                message: `${req.user.name} ${statusLabel} todo "${todo.title}" on goal "${linkedGoal.title}"`,
                relatedEntityId: linkedGoal.id,
                relatedEntityType: 'goal'
              });
            }
            
            // Notify goal followers
            await notifyFollowers({
              entityType: 'goal',
              entityId: todo.goalId,
              entityTitle: linkedGoal.title,
              action: todo.status === 'completed' ? 'completed' : 'status_changed',
              actorName: req.user.name,
              actorId: req.user.id,
              details: `Todo "${todo.title}" was ${statusLabel}`,
              excludeUserIds: [req.user.id, linkedGoal.assigneeId].filter(Boolean) as string[],
            });
          }
        } catch (goalNotifyError) {
          console.error('Failed to notify goal owner/followers of todo status change:', goalNotifyError);
        }
      }
      
      res.json(todo);
    } catch (error) {
      next(error);
    }
  });

  // Todo Activities
  app.get("/api/todos/:todoId/activities", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const activities = await storage.getTodoActivities(todoId);
      res.json(sanitizeWithUsers(activities));
    } catch (error) {
      next(error);
    }
  });

  // Todo Comments
  app.get("/api/todos/:todoId/comments", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const comments = await storage.getTodoComments(todoId);
      res.json(sanitizeWithUsers(comments));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/todos/:todoId/comments", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const { content, mentionedUserIds: frontendMentionedUserIds = [] } = req.body;
      const userCompanyId = req.user!.companyId;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Comment content is required" });
      }
      
      // Parse team mentions from content and merge with frontend-provided user mentions
      const { mentionedUserIds: teamMentionedUserIds, mentionedTeamNames } = await parseMentionsToUserIds(
        content,
        userCompanyId
      );
      
      // Merge frontend user mentions with team-resolved mentions (deduplicated)
      const allMentionedUserIds = [...new Set([...frontendMentionedUserIds, ...teamMentionedUserIds])];
      
      if (mentionedTeamNames.length > 0) {
        console.log(`📢 Team mentions resolved in todo comment: ${mentionedTeamNames.join(', ')}`);
      }
      
      // Create the comment
      const comment = await storage.createTodoComment({
        todoId,
        userId: req.user!.id,
        content,
        mentionedUserIds: allMentionedUserIds
      });
      
      // Note: We no longer create a separate activity entry for comments
      // since the comment itself appears in the activity feed, avoiding duplicate entries
      
      // Send notifications to mentioned users and auto-follow them
      if (allMentionedUserIds.length > 0) {
        const todo = await storage.getTodo(todoId);
        const commenter = req.user!;
        
        for (const mentionedUserId of allMentionedUserIds) {
          if (mentionedUserId !== req.user!.id) { // Don't notify self
            try {
              // Auto-follow the todo for mentioned users
              try {
                await storage.followEntity(mentionedUserId, 'todo', todoId);
                console.log(`👥 Auto-followed todo ${todoId} for mentioned user ${mentionedUserId}`);
              } catch (followError) {
                // Ignore if already following
                console.log(`ℹ️ User ${mentionedUserId} may already be following todo ${todoId}`);
              }
              
              // Create in-app notification
              await storage.createNotification({
                userId: mentionedUserId,
                type: 'todo_mention',
                title: 'You were mentioned in a comment',
                message: `${commenter.name} mentioned you in a comment on "${todo?.title}"`,
                relatedEntityId: todoId,
                relatedEntityType: 'todo'
              });

              // Send email and SMS notifications
              const mentionedUser = await storage.getUser(mentionedUserId);
              if (mentionedUser && todo) {
                // Send email if enabled
                if (mentionedUser.emailNotificationsEnabled) {
                  const { sendMentionEmail } = await import('./email');
                  const emailSent = await sendMentionEmail(
                    mentionedUser.username, // email
                    mentionedUser.name,
                    commenter.name,
                    todo.title,
                    content,
                    todoId
                  );
                  console.log(`📧 Mention email notification result: ${emailSent ? 'SUCCESS' : 'FAILED'} to ${mentionedUser.username}`);
                }
                
                // Send SMS if enabled
                if (mentionedUser.smsNotificationsEnabled && mentionedUser.phoneNumber) {
                  const { sendTodoMentionSMS } = await import('./sms');
                  const smsSent = await sendTodoMentionSMS(
                    mentionedUser.phoneNumber,
                    mentionedUser.name,
                    commenter.name,
                    todo.title,
                    todoId
                  );
                  console.log(`📱 Todo mention SMS notification result: ${smsSent ? 'SUCCESS' : 'FAILED'} to ${mentionedUser.username}`);
                }
                
                // Send Apple Wallet push notification if configured
                if (isWalletPassConfigured()) {
                  const walletSent = await sendPassUpdateNotification(mentionedUserId);
                  console.log(`📲 Todo mention wallet notification result: ${walletSent ? 'SUCCESS' : 'FAILED'} to ${mentionedUser.username}`);
                }
              }
            } catch (notifError) {
              console.error('Failed to create mention notification:', notifError);
            }
          }
        }
      }
      
      // Notify followers about the comment
      try {
        const todo = await storage.getTodo(todoId);
        if (todo) {
          await notifyFollowers({
            entityType: 'todo',
            entityId: todoId,
            entityTitle: todo.title,
            action: 'commented',
            actorName: req.user!.name,
            actorId: req.user!.id,
            details: content.substring(0, 100) + (content.length > 100 ? '...' : ''),
            excludeUserIds: [...allMentionedUserIds, todo.assigneeId].filter(Boolean) as string[],
          });
          
          // Create team activity for the My Day Zero feed
          if (todo.teamId) {
            await storage.createTeamActivity({
              teamId: todo.teamId,
              userId: req.user!.id,
              action: 'commented_todo',
              entityType: 'todo',
              entityId: todoId,
              entityTitle: todo.title,
              details: content.substring(0, 150) + (content.length > 150 ? '...' : ''),
            });
          }
        }
      } catch (notifyError) {
        console.error('Failed to notify followers about comment:', notifyError);
      }
      
      res.status(201).json(comment);
    } catch (error) {
      next(error);
    }
  });

  // Make todo recurring
  app.post("/api/todos/:id/make-recurring", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { creationStrategy, recurrenceType, interval, endDate, weekdaysOnly, daysOfWeek } = req.body;
      
      // Check if todo exists and user has access
      const todo = await storage.getTodo(id);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      // Validate todo has a due date
      if (!todo.dueDate) {
        return res.status(400).json({ error: "Todo must have a due date to make it recurring" });
      }
      
      // Make the todo recurring
      const result = await storage.makeRecurringTodo(id, {
        creationStrategy,
        recurrenceType,
        interval,
        endDate: endDate ? new Date(endDate) : undefined,
        weekdaysOnly,
        daysOfWeek,
      });
      
      // Create activity for making recurring
      try {
        await storage.createTodoActivity({
          todoId: id,
          userId: req.user!.id,
          action: 'made_recurring',
          changes: JSON.stringify({
            recurrenceType,
            interval,
            strategy: creationStrategy,
            instances: result.instances?.length || 0
          })
        });
      } catch (activityError) {
        console.error('Failed to create todo activity:', activityError);
      }
      
      // Create team activity
      try {
        await storage.createTeamActivity({
          teamId: todo.teamId,
          userId: req.user!.id,
          action: 'made_todo_recurring',
          entityType: 'todo',
          entityId: todo.id,
          entityTitle: todo.title,
          details: `Made recurring: ${recurrenceType} every ${interval} ${recurrenceType}(s)`,
        });
      } catch (activityError) {
        console.error('Failed to create team activity:', activityError);
      }
      
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  // Get all recurring todos for the current user
  app.get("/api/recurring-todos", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const recurringTodos = await storage.getRecurringTodos(userId);
      res.json(recurringTodos);
    } catch (error) {
      next(error);
    }
  });

  // Cancel recurrence for a recurring todo
  app.delete("/api/recurring-todos/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Check if todo exists
      const todo = await storage.getTodo(id);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      // SECURITY: Verify user is a member of the todo's team
      const teamMembers = await storage.getTeamMembers(todo.teamId);
      const hasAccess = teamMembers.some(member => member.id === userId);
      
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied. You must be a member of the todo's team to cancel its recurrence." });
      }
      
      // Verify todo is actually recurring
      if (!todo.recurrenceType || todo.recurrenceType === "none") {
        return res.status(400).json({ error: "Todo is not recurring" });
      }
      
      // Cancel the recurrence
      const updatedTodo = await storage.cancelRecurringTodo(id);
      
      // Create activity for cancelling recurrence
      try {
        await storage.createTodoActivity({
          todoId: id,
          userId: req.user!.id,
          action: 'cancelled_recurrence',
          changes: JSON.stringify({ recurrenceCancelled: true })
        });
      } catch (activityError) {
        console.error('Failed to create todo activity:', activityError);
      }
      
      // Create team activity
      try {
        await storage.createTeamActivity({
          teamId: todo.teamId,
          userId: req.user!.id,
          action: 'cancelled_todo_recurrence',
          entityType: 'todo',
          entityId: todo.id,
          entityTitle: todo.title,
          details: 'Cancelled recurring schedule',
        });
      } catch (activityError) {
        console.error('Failed to create team activity:', activityError);
      }
      
      res.json(updatedTodo);
    } catch (error) {
      next(error);
    }
  });

  // Delete todo
  app.delete("/api/todos/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      
      // Get todo to create activity
      const todo = await storage.getTodo(id);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      // Delete the todo
      await storage.deleteTodo(id);
      
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Bulk archive completed todos for a team
  app.post("/api/teams/:teamId/todos/archive-completed", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      
      // Archive all completed todos for the team
      const result = await storage.archiveCompletedTodos(teamId);
      
      // Create team activity entry for bulk archive
      if (result.count > 0) {
        try {
          await storage.createTeamActivity({
            teamId,
            userId: req.user!.id,
            action: 'archived_todos',
            entityType: 'todo',
            entityId: null,
            entityTitle: `${result.count} completed todos`,
            details: `Archived ${result.count} completed todos`,
          });
        } catch (activityError) {
          console.error('Failed to create activity entry:', activityError);
        }
      }
      
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  // Time Tracking Routes
  // Get time entries for a specific todo
  app.get("/api/todos/:todoId/time-entries", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const timeEntries = await storage.getTimeEntriesByTodo(todoId);
      res.json(timeEntries);
    } catch (error) {
      next(error);
    }
  });

  // Get total time tracked for a todo
  app.get("/api/todos/:todoId/total-time", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const totalTime = await storage.getTotalTimeForTodo(todoId);
      res.json({ totalTime });
    } catch (error) {
      next(error);
    }
  });

  // Get total time tracked for all todos related to a goal
  app.get("/api/goals/:goalId/total-time", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const totalTime = await storage.getTotalTimeForGoal(goalId);
      res.json({ totalTime });
    } catch (error) {
      next(error);
    }
  });

  // Get all time entries for a goal's todos (timesheets)
  app.get("/api/goals/:goalId/time-entries", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const timeEntries = await storage.getTimeEntriesForGoal(goalId);
      // Sanitize user data to remove sensitive fields
      const sanitizedEntries = timeEntries.map(entry => ({
        ...entry,
        user: sanitizeUser(entry.user)
      }));
      res.json(sanitizedEntries);
    } catch (error) {
      next(error);
    }
  });

  // Create a new time entry (manual entry)
  app.post("/api/time-entries", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertTimeEntrySchema.parse({
        ...req.body,
        userId: req.user!.id,
      });
      
      const timeEntry = await storage.createTimeEntry(validatedData);
      
      // Award war game resources for manual time entry
      if (validatedData.todoId && validatedData.duration) {
        try {
          const todo = await storage.getTodo(validatedData.todoId);
          if (todo) {
            const team = await storage.getTeam(todo.teamId);
            const companyId = team?.companyId || req.user!.companyId;
            if (companyId) {
              // Determine goal level based on todo's associated goal
              let goalLevel: "company" | "team" | "personal" = "personal";
              if (todo.goalId) {
                const goal = await storage.getGoal(todo.goalId);
                if (goal?.priority === "company") {
                  goalLevel = "company";
                } else if (goal?.priority === "team") {
                  goalLevel = "team";
                }
              }
              
              // Award resources (duration is in seconds, convert to minutes)
              const durationMins = Math.max(1, Math.ceil(validatedData.duration / 60));
              await warGameEngine.awardResourcesFromTimeEntry(
                timeEntry.id,
                req.user!.id,
                companyId,
                durationMins,
                goalLevel
              );
            }
          }
        } catch (warGameError) {
          console.error("Failed to award war game resources:", warGameError);
          // Don't fail the time entry if war game award fails
        }
      }
      
      res.status(201).json(timeEntry);
    } catch (error) {
      next(error);
    }
  });

  // Create a manual time entry for a specific todo (convenience endpoint)
  app.post("/api/todos/:todoId/time", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const { duration, description, date } = req.body;

      // Parse duration string (e.g., "2h", "1.5h", "90m", "2h 30m", "1h30m")
      let durationSeconds = 0;
      if (typeof duration === 'string') {
        // Match hours with optional decimal (e.g., "2h", "1.5h", "2 h")
        const hourMatches = duration.matchAll(/(\d+(?:\.\d+)?)\s*h/gi);
        for (const match of hourMatches) {
          durationSeconds += parseFloat(match[1]) * 3600;
        }
        
        // Match minutes (e.g., "30m", "30 m")
        const minMatches = duration.matchAll(/(\d+)\s*m/gi);
        for (const match of minMatches) {
          durationSeconds += parseInt(match[1]) * 60;
        }
      } else if (typeof duration === 'number') {
        durationSeconds = duration;
      }

      // Validate duration is positive
      if (durationSeconds <= 0) {
        return res.status(400).json({ error: 'Invalid duration: must be a positive value (e.g., "2h", "90m", "1h 30m")' });
      }

      // Calculate start and end times based on the provided date
      const entryDate = date ? new Date(date) : new Date();
      const endTime = new Date(entryDate);
      endTime.setHours(12, 0, 0, 0); // Set to noon
      const startTime = new Date(endTime.getTime() - (durationSeconds * 1000));

      const validatedData = insertTimeEntrySchema.parse({
        userId: req.user!.id,
        todoId,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        duration: Math.floor(durationSeconds),
        description: description || null,
        isRunning: false,
        isPaused: false,
        pausedAt: null,
        pausedDuration: 0,
      });
      
      const timeEntry = await storage.createTimeEntry(validatedData);
      
      // Award war game resources for manual time entry
      try {
        const todo = await storage.getTodo(todoId);
        if (todo) {
          const team = await storage.getTeam(todo.teamId);
          const companyId = team?.companyId || req.user!.companyId;
          if (companyId) {
            // Determine goal level based on todo's associated goal
            let goalLevel: "company" | "team" | "personal" = "personal";
            if (todo.goalId) {
              const goal = await storage.getGoal(todo.goalId);
              if (goal?.priority === "company") {
                goalLevel = "company";
              } else if (goal?.priority === "team") {
                goalLevel = "team";
              }
            }
            
            // Award resources (durationSeconds converted to minutes)
            const durationMins = Math.max(1, Math.ceil(durationSeconds / 60));
            await warGameEngine.awardResourcesFromTimeEntry(
              timeEntry.id,
              req.user!.id,
              companyId,
              durationMins,
              goalLevel
            );
          }
        }
      } catch (warGameError) {
        console.error("Failed to award war game resources for manual entry:", warGameError);
        // Don't fail the time entry if war game award fails
      }
      
      res.status(201).json(timeEntry);
    } catch (error) {
      next(error);
    }
  });

  // Start a timer
  app.post("/api/todos/:todoId/timer/start", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const { description } = req.body;
      
      const timeEntry = await storage.startTimer(req.user!.id, todoId, description);
      res.status(201).json(timeEntry);
    } catch (error) {
      next(error);
    }
  });

  // Stop a timer
  app.post("/api/todos/:todoId/timer/stop", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      
      const timeEntry = await storage.stopTimer(req.user!.id, todoId);
      
      // Create activity feed entry for stopping timer
      const duration = timeEntry.endTime && timeEntry.startTime 
        ? Math.round((new Date(timeEntry.endTime).getTime() - new Date(timeEntry.startTime).getTime()) / 1000)
        : 0;
      const durationHours = Math.floor(duration / 3600);
      const durationMinutes = Math.floor((duration % 3600) / 60);
      const durationDisplay = durationHours > 0 
        ? `${durationHours}h ${durationMinutes}m`
        : `${durationMinutes}m`;
      
      await storage.createTodoActivity({
        todoId,
        userId: req.user!.id,
        action: "time_tracked",
        changes: `logged ${durationDisplay} of work`,
      });
      
      // Award war game resources for time tracked
      try {
        const todo = await storage.getTodo(todoId);
        if (todo) {
          const team = await storage.getTeam(todo.teamId);
          const companyId = team?.companyId || req.user!.companyId;
          if (companyId) {
            // Determine goal level based on todo's associated goal
            let goalLevel: "company" | "team" | "personal" = "personal";
            if (todo.goalId) {
              const goal = await storage.getGoal(todo.goalId);
              if (goal?.priority === "company") {
                goalLevel = "company";
              } else if (goal?.priority === "team") {
                goalLevel = "team";
              }
            }
            
            // Award resources (duration is in seconds, convert to minutes with minimum of 1)
            const durationMins = Math.max(1, Math.ceil(duration / 60));
            await warGameEngine.awardResourcesFromTimeEntry(
              timeEntry.id,
              req.user!.id,
              companyId,
              durationMins,
              goalLevel
            );
          }
        }
      } catch (warGameError) {
        console.error("Failed to award war game resources:", warGameError);
        // Don't fail the time entry if war game award fails
      }
      
      res.json(timeEntry);
    } catch (error) {
      next(error);
    }
  });

  // Pause a timer
  app.post("/api/todos/:todoId/timer/pause", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const timeEntry = await storage.pauseTimer(req.user!.id, todoId);
      res.json(timeEntry);
    } catch (error) {
      next(error);
    }
  });

  // Resume a timer
  app.post("/api/todos/:todoId/timer/resume", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const timeEntry = await storage.resumeTimer(req.user!.id, todoId);
      res.json(timeEntry);
    } catch (error) {
      next(error);
    }
  });

  // Get active timer for current user
  app.get("/api/timer/active", requireAuth, async (req, res, next) => {
    try {
      const activeTimer = await storage.getActiveTimer(req.user!.id);
      res.json(activeTimer ?? null);
    } catch (error) {
      next(error);
    }
  });

  // Get all active timers for a specific todo
  app.get("/api/todos/:todoId/active-timers", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const activeTimers = await storage.getActiveTimersForTodo(todoId);
      res.json(activeTimers);
    } catch (error) {
      next(error);
    }
  });

  // Update a time entry
  app.patch("/api/time-entries/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = { ...req.body };
      
      // Handle date fields
      if (updates.startTime && typeof updates.startTime === 'string') {
        updates.startTime = new Date(updates.startTime);
      }
      if (updates.endTime && typeof updates.endTime === 'string') {
        updates.endTime = new Date(updates.endTime);
      }
      
      const timeEntry = await storage.updateTimeEntry(id, updates);
      res.json(timeEntry);
    } catch (error) {
      next(error);
    }
  });

  // Delete a time entry
  app.delete("/api/time-entries/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      await storage.deleteTimeEntry(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Get time entries for current user
  app.get("/api/time-entries", requireAuth, async (req, res, next) => {
    try {
      const { startDate, endDate } = req.query;
      const timeEntries = await storage.getTimeEntriesByUser(
        req.user!.id,
        startDate as string | undefined,
        endDate as string | undefined
      );
      res.json(timeEntries);
    } catch (error) {
      next(error);
    }
  });

  // Get time boxing data with goal breakdown (supports querying for teammates)
  app.get("/api/time-boxing", requireAuth, async (req, res, next) => {
    try {
      const { startDate, endDate, userId: queryUserId, timezoneOffset } = req.query;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ error: "startDate and endDate are required" });
      }
      
      const currentUserId = req.user!.id;
      let targetUserId = currentUserId;
      
      // If querying for another user, verify they are teammates (same company)
      if (queryUserId && queryUserId !== currentUserId) {
        const targetUser = await storage.getUser(queryUserId as string);
        if (!targetUser || targetUser.companyId !== req.user!.companyId) {
          return res.status(403).json({ error: "Not authorized to view this user's data" });
        }
        targetUserId = queryUserId as string;
      }
      
      // Parse timezone offset (in minutes, e.g., -300 for EST)
      const tzOffset = timezoneOffset ? parseInt(timezoneOffset as string, 10) : 0;
      
      const timeBoxingData = await storage.getTimeBoxingData(
        targetUserId, 
        startDate as string, 
        endDate as string,
        tzOffset
      );
      
      res.json(timeBoxingData);
    } catch (error) {
      next(error);
    }
  });

  // Issues - supports pagination via ?limit=100&offset=0 query params
  app.get("/api/teams/:teamId/issues", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);
      const offset = parseInt(req.query.offset as string) || 0;
      
      let issuesList: Issue[];
      
      if (teamId === "ALL") {
        // For company admins requesting ALL teams data
        // Verify the user is a company admin
        const userCompanyLinks = await storage.getUserCompanyLinks(userId);
        const userCompanyLink = userCompanyLinks.find(link => link.company.id === userCompanyId);
        const isCompanyAdmin = userCompanyLink?.role === "company_admin";
        const isSuperAdmin = req.user?.role === "super_admin";
        
        if (!isCompanyAdmin && !isSuperAdmin) {
          return res.status(403).json({ message: "Only company admins can view all teams' issues" });
        }
        
        // Get all issues from all teams in the company (excluding personal spaces only - company admins can see private teams)
        issuesList = await db
          .select({
            issue: issues
          })
          .from(issues)
          .innerJoin(teams, eq(issues.teamId, teams.id))
          .where(
            and(
              eq(teams.companyId, userCompanyId),
              eq(teams.isPersonalSpace, false)
            )
          )
          .orderBy(desc(issues.createdAt))
          .limit(limit)
          .offset(offset)
          .then(results => results.map(r => r.issue));
      } else {
        // PRIVACY: Check access for private teams
        const accessCheck = await checkPrivateTeamAccess(userId, teamId, userCompanyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ message: accessCheck.reason || "Access denied" });
        }
        
        issuesList = await storage.getIssuesByTeam(teamId);
      }
      
      // Fetch latest update for each issue
      const issuesWithUpdates = await Promise.all(
        issuesList.map(async (issue) => {
          const latestUpdate = await storage.getLatestIssueUpdate(issue.id);
          return {
            ...issue,
            latestUpdate: latestUpdate ? {
              id: latestUpdate.id,
              content: latestUpdate.content,
              createdAt: latestUpdate.createdAt,
              createdBy: latestUpdate.createdBy ? { 
                id: latestUpdate.createdBy.id, 
                name: latestUpdate.createdBy.name 
              } : null
            } : null
          };
        })
      );
      
      res.json(issuesWithUpdates);
    } catch (error) {
      next(error);
    }
  });

  // Get quarterly issue resolution stats for a team
  app.get("/api/teams/:teamId/issues/stats", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      let issuesList: Issue[];
      
      if (teamId === "ALL") {
        // For company admins requesting ALL teams data
        const userCompanyLinks = await storage.getUserCompanyLinks(userId);
        const userCompanyLink = userCompanyLinks.find(link => link.company.id === userCompanyId);
        const isCompanyAdmin = userCompanyLink?.role === "company_admin";
        const isSuperAdmin = req.user?.role === "super_admin";
        
        if (!isCompanyAdmin && !isSuperAdmin) {
          return res.status(403).json({ message: "Only company admins can view all teams' stats" });
        }
        
        // Get all issues from all teams in the company (excluding personal spaces only - company admins can see private teams)
        issuesList = await db
          .select({
            issue: issues
          })
          .from(issues)
          .innerJoin(teams, eq(issues.teamId, teams.id))
          .where(
            and(
              eq(teams.companyId, userCompanyId),
              eq(teams.isPersonalSpace, false)
            )
          )
          .orderBy(desc(issues.createdAt))
          .then(results => results.map(r => r.issue));
      } else {
        // PRIVACY: Check access for private teams
        const accessCheck = await checkPrivateTeamAccess(userId, teamId, userCompanyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ message: accessCheck.reason || "Access denied" });
        }
        
        // Get all issues for this team
        issuesList = await storage.getIssuesByTeam(teamId);
      }
      
      // Separate resolved and active issues
      const resolvedIssues = issuesList.filter(issue => 
        issue.status === 'resolved' && issue.createdAt
      );
      const activeIssues = issuesList.filter(issue => 
        issue.status !== 'resolved' && issue.status !== 'cancelled'
      );
      
      // Calculate active issues by priority (current snapshot, not time-based)
      const activePriorityBreakdown: { priority: string; count: number }[] = [];
      const priorities = ['5', '4', '3', '2', '1'];
      priorities.forEach(priority => {
        const count = activeIssues.filter(i => i.priority === priority).length;
        activePriorityBreakdown.push({ priority: `L${priority}`, count });
      });
      const totalActive = activeIssues.length;
      
      // Helper function to calculate days open
      const calculateDaysOpen = (issue: typeof resolvedIssues[0]) => {
        if (!issue.createdAt) return 0;
        const createdAt = new Date(issue.createdAt);
        const resolvedAt = issue.resolvedAt ? new Date(issue.resolvedAt) : new Date();
        return Math.max(0, Math.round((resolvedAt.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24)));
      };
      
      // Get current quarter info first
      const now = new Date();
      const currentQuarter = Math.ceil((now.getMonth() + 1) / 3);
      const currentYear = now.getFullYear();
      
      // Group issues by quarter
      const issuesByQuarter = new Map<string, typeof resolvedIssues>();
      
      // Always ensure current quarter exists in the map
      const currentKey = `${currentQuarter}-${currentYear}`;
      issuesByQuarter.set(currentKey, []);
      
      resolvedIssues.forEach(issue => {
        const resolvedDate = issue.resolvedAt || new Date();
        const quarter = Math.ceil((resolvedDate.getMonth() + 1) / 3);
        const year = resolvedDate.getFullYear();
        const key = `${quarter}-${year}`;
        
        if (!issuesByQuarter.has(key)) {
          issuesByQuarter.set(key, []);
        }
        issuesByQuarter.get(key)!.push(issue);
      });
      
      // Calculate stats for each quarter with priority breakdown
      const quarterlyStats: { 
        quarter: number; 
        year: number;
        avgDaysOpen: number; 
        totalResolved: number;
        priorityBreakdown: {
          priority: string;
          avgDays: number;
          count: number;
        }[];
      }[] = [];
      
      issuesByQuarter.forEach((quarterIssues, key) => {
        const [q, y] = key.split('-');
        const quarter = parseInt(q);
        const year = parseInt(y);
        
        // Overall average for the quarter (resolved issues only)
        let totalDays = 0;
        quarterIssues.forEach(issue => {
          totalDays += calculateDaysOpen(issue);
        });
        const avgDaysOpen = quarterIssues.length > 0 ? Math.round(totalDays / quarterIssues.length) : 0;
        
        // Priority breakdown (L5, L4, L3, L2, L1)
        const priorityBreakdown: { priority: string; avgDays: number; count: number }[] = [];
        const priorities = ['5', '4', '3', '2', '1'];
        
        priorities.forEach(priority => {
          const priorityIssues = quarterIssues.filter(i => i.priority === priority);
          if (priorityIssues.length > 0) {
            let priorityTotalDays = 0;
            priorityIssues.forEach(issue => {
              priorityTotalDays += calculateDaysOpen(issue);
            });
            priorityBreakdown.push({
              priority: `L${priority}`,
              avgDays: Math.round(priorityTotalDays / priorityIssues.length),
              count: priorityIssues.length,
            });
          } else {
            priorityBreakdown.push({
              priority: `L${priority}`,
              avgDays: 0,
              count: 0,
            });
          }
        });
        
        quarterlyStats.push({
          quarter,
          year,
          avgDaysOpen,
          totalResolved: quarterIssues.length,
          priorityBreakdown,
        });
      });
      
      // Sort by year and quarter (most recent first)
      quarterlyStats.sort((a, b) => {
        if (a.year !== b.year) return b.year - a.year;
        return b.quarter - a.quarter;
      });
      
      // Find index of current quarter
      const currentQuarterIndex = quarterlyStats.findIndex(
        stat => stat.quarter === currentQuarter && stat.year === currentYear
      );
      
      // Calculate days left in current quarter
      const quarterEndMonth = currentQuarter * 3;
      const quarterEndDate = new Date(currentYear, quarterEndMonth, 0); // Last day of quarter end month
      const daysLeftInQuarter = Math.max(0, Math.ceil((quarterEndDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
      
      res.json({
        quarterlyStats,
        currentQuarter,
        currentYear,
        currentQuarterIndex: currentQuarterIndex >= 0 ? currentQuarterIndex : 0,
        daysLeftInQuarter,
        activePriorityBreakdown,
        totalActive,
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/company/level5-issues", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const issues = await storage.getCompanyLevel5Issues(userId, companyId);
      res.json(issues);
    } catch (error) {
      next(error);
    }
  });

  // Get all users in the current user's company (for owner selection dropdowns)
  app.get("/api/company-users", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const users = await storage.getCompanyUsers(companyId);
      res.json(users);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/teams/:teamId/milestones", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // PRIVACY: Check access for private teams
      const accessCheck = await checkPrivateTeamAccess(userId, teamId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.reason || "Access denied" });
      }
      
      const milestones = await storage.getTeamMilestones(teamId);
      res.json(milestones);
    } catch (error) {
      next(error);
    }
  });

  // AI Assistance endpoint for IDS workflow
  app.post("/api/ai/suggest", requireAuth, async (req, res, next) => {
    try {
      const { prompt, context } = req.body;
      
      if (!process.env.OPENAI_API_KEY) {
        return res.status(503).json({ error: "AI service not configured" });
      }

      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: "You are a helpful assistant helping teams solve problems using the IDS (Identify, Discuss, Solve) framework from the book Traction by Gino Wickman. Provide clear, actionable, and specific advice. Keep responses concise and practical."
          },
          {
            role: "user",
            content: prompt + (context ? `\n\nContext: ${JSON.stringify(context)}` : '')
          }
        ],
        temperature: 0.7,
        max_tokens: 500
      });

      const suggestion = completion.choices[0]?.message?.content || "Unable to generate suggestion";
      res.json({ suggestion });
    } catch (error) {
      console.error('AI suggestion error:', error);
      res.status(500).json({ error: "Failed to generate AI suggestion" });
    }
  });

  // AI SMART Goal Review endpoint
  app.post("/api/ai/smart-review", requireAuth, async (req, res, next) => {
    try {
      const { goalDescription, goalId } = req.body;
      const userCompanyId = req.user!.companyId;
      
      if (!goalDescription || typeof goalDescription !== 'string') {
        return res.status(400).json({ error: "Goal description is required" });
      }

      // Security: Verify goal access if goalId provided, including private team checks
      if (goalId) {
        const accessCheck = await checkUserAccessToGoal(req.user!.id, goalId, userCompanyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ error: accessCheck.reason || "Access denied" });
        }
      }

      if (!process.env.OPENAI_API_KEY) {
        return res.status(503).json({ error: "AI service not configured" });
      }

      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

      const systemPrompt = `You are an expert in the SMART goal framework from the EOS/Traction methodology by Gino Wickman. 
Analyze the provided goal description and evaluate it against each SMART criterion:

- **Specific**: Is the goal clearly defined? Does it answer who, what, where, when, and why?
- **Measurable**: Can progress be tracked? Are there quantifiable metrics or clear indicators of success?
- **Achievable**: Is the goal realistic given available resources and constraints?
- **Relevant**: Does the goal align with broader objectives? Is it worthwhile?
- **Timely**: Is there a clear deadline or timeframe?

Return your analysis as a JSON object with this exact structure:
{
  "overall": "A 1-2 sentence summary of the goal's SMART compliance",
  "specific": { "score": "good" or "needs_work", "feedback": "Specific feedback about this criterion" },
  "measurable": { "score": "good" or "needs_work", "feedback": "Specific feedback about this criterion" },
  "achievable": { "score": "good" or "needs_work", "feedback": "Specific feedback about this criterion" },
  "relevant": { "score": "good" or "needs_work", "feedback": "Specific feedback about this criterion" },
  "timely": { "score": "good" or "needs_work", "feedback": "Specific feedback about this criterion" },
  "suggestions": ["Array of 2-4 specific suggestions to improve the goal"]
}

Be constructive and helpful. Provide actionable feedback.`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Please analyze this goal description:\n\n"${goalDescription}"` }
        ],
        temperature: 0.3,
        max_tokens: 1000,
        response_format: { type: "json_object" }
      });

      const responseContent = completion.choices[0]?.message?.content;
      if (!responseContent) {
        return res.status(500).json({ error: "Failed to generate analysis" });
      }

      const analysis = JSON.parse(responseContent);
      res.json(analysis);
    } catch (error) {
      console.error('SMART review error:', error);
      res.status(500).json({ error: "Failed to analyze goal" });
    }
  });

  // AI Strategy Suggestions endpoint
  app.post("/api/ai/strategy-suggestions", requireAuth, async (req, res, next) => {
    try {
      const { goalDescription, goalId, existingStrategies } = req.body;
      const userCompanyId = req.user!.companyId;
      
      if (!goalDescription || typeof goalDescription !== 'string') {
        return res.status(400).json({ error: "Goal description is required" });
      }

      // Security: Verify goal access if goalId provided, including private team checks
      if (goalId) {
        const accessCheck = await checkUserAccessToGoal(req.user!.id, goalId, userCompanyId);
        if (!accessCheck.allowed) {
          return res.status(403).json({ error: accessCheck.reason || "Access denied" });
        }
      }

      if (!process.env.OPENAI_API_KEY) {
        return res.status(503).json({ error: "AI service not configured" });
      }

      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

      const existingList = existingStrategies && existingStrategies.length > 0
        ? `\n\nThe user already has these strategies:\n${existingStrategies.map((s: string, i: number) => `${i + 1}. ${s}`).join('\n')}\n\nSuggest NEW strategies that complement but don't duplicate the existing ones.`
        : '';

      const systemPrompt = `You are a strategic planning expert helping teams achieve their goals using proven methodologies from EOS/Traction.
Given a goal description, suggest 3-5 actionable strategies that would help achieve this goal.

Each strategy should be:
- Specific and actionable (not vague platitudes)
- Practical to implement
- Directly contributing to the goal outcome
- Based on best practices from business management and team productivity

Return your response as a JSON object with this exact structure:
{
  "suggestions": ["Strategy 1", "Strategy 2", "Strategy 3", ...]
}

Keep each strategy to 1-2 sentences. Focus on quality over quantity.`;

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Please suggest strategies for achieving this goal:\n\n"${goalDescription}"${existingList}` }
        ],
        temperature: 0.7,
        max_tokens: 800,
        response_format: { type: "json_object" }
      });

      const responseContent = completion.choices[0]?.message?.content;
      if (!responseContent) {
        return res.status(500).json({ error: "Failed to generate suggestions" });
      }

      const result = JSON.parse(responseContent);
      res.json(result);
    } catch (error) {
      console.error('Strategy suggestions error:', error);
      res.status(500).json({ error: "Failed to generate strategy suggestions" });
    }
  });

  app.get("/api/issues/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      const issue = await storage.getIssue(id);
      if (!issue) {
        return res.status(404).json({ message: "Issue not found" });
      }
      
      // SECURITY: Check if user can access this issue (respects delegation)
      const hasIssueAccess = issue.teamId ? await checkIssueAccess(userId, issue, userCompanyId) : false;
      
      if (!hasIssueAccess) {
        return res.status(403).json({ message: "Access denied." });
      }
      
      res.json(issue);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/issues", requireAuth, async (req, res, next) => {
    try {
      // Transform dates from string to Date if present, or remove if empty
      const body = { ...req.body };

      // Handle optional companyId: validate membership and enforce team belongs to that company
      if (body.companyId) {
        const isMember = await storage.isUserInCompany(req.user!.id, body.companyId);
        if (!isMember) {
          return res.status(403).json({ message: "Access denied to this company" });
        }
        if (body.teamId) {
          const team = await storage.getTeam(body.teamId);
          if (!team || team.companyId !== body.companyId) {
            return res.status(400).json({ message: "Team does not belong to the specified company" });
          }
        }
        delete body.companyId;
      }

      if (body.dueDate) {
        if (typeof body.dueDate === 'string') {
          if (body.dueDate.trim() === '') {
            // Remove empty string dueDate
            delete body.dueDate;
          } else {
            body.dueDate = new Date(body.dueDate);
          }
        }
      }

      const validatedData = insertIssueSchema.parse({
        ...body,
        reporterId: req.user!.id,
      });
      const issue = await storage.createIssue(validatedData);
      
      // Auto-follow: Creator automatically becomes a follower
      try {
        await storage.followEntity(req.user!.id, 'issue', issue.id);
        console.log(`👁️ Auto-follow: Creator ${req.user!.id} now following issue ${issue.id}`);
      } catch (followError) {
        console.error('Failed to auto-follow issue for creator:', followError);
      }
      
      // Auto-follow: If issue is linked to a goal, make the goal owner a follower
      if (issue.goalId) {
        try {
          const goal = await storage.getGoal(issue.goalId);
          if (goal?.assigneeId && goal.assigneeId !== req.user!.id) {
            await storage.followEntity(goal.assigneeId, 'issue', issue.id);
            console.log(`👁️ Auto-follow: Goal owner ${goal.assigneeId} now following issue ${issue.id} (linked to goal ${issue.goalId})`);
          }
        } catch (goalFollowError) {
          console.error('Failed to auto-follow issue for goal owner:', goalFollowError);
        }
      }
      
      // Create team activity entry for issue creation
      try {
        await storage.createTeamActivity({
          teamId: issue.teamId,
          userId: req.user!.id,
          action: 'created_issue',
          entityType: 'issue',
          entityId: issue.id,
          entityTitle: issue.title,
          details: issue.description || undefined,
        });
      } catch (activityError) {
        console.error('Failed to create issue activity entry:', activityError);
      }
      
      res.status(201).json(issue);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/issues/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      
      // Create a partial validation schema for updates
      const updateIssueSchema = insertIssueSchema.partial().omit({
        reporterId: true, // Reporter shouldn't be changed
      });
      
      // Validate the updates
      const validatedUpdates = updateIssueSchema.parse(req.body);
      
      // Get original issue to track changes
      const originalIssue = await storage.getIssue(id);
      if (!originalIssue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check if user can access (and therefore update) this issue
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      if (!await checkIssueAccess(userId, originalIssue, userCompanyId)) {
        return res.status(403).json({ error: "Access denied." });
      }
      
      // Prevent receiving team from closing/completing delegated issues
      // Only users who are members of the ORIGINAL team (delegatedFromTeamId) can close delegated issues
      if (originalIssue.isDelegated && originalIssue.delegatedFromTeamId) {
        if (validatedUpdates.status && (validatedUpdates.status === 'resolved' || validatedUpdates.status === 'cancelled')) {
          // Check if user is a member of the original team that delegated the issue
          const originalTeamMembers = await storage.getTeamMembers(originalIssue.delegatedFromTeamId);
          const isOriginalTeamMember = originalTeamMembers.some(m => m.userId === req.user!.id);
          
          if (!isOriginalTeamMember) {
            return res.status(403).json({ 
              error: "Cannot close a delegated issue. Please send it back to the original team to close it." 
            });
          }
        }
      }
      
      // Set resolvedAt when status changes to resolved or cancelled
      const updatesToApply = { ...validatedUpdates };
      if (validatedUpdates.status && (validatedUpdates.status === 'resolved' || validatedUpdates.status === 'cancelled')) {
        if (originalIssue.status !== 'resolved' && originalIssue.status !== 'cancelled') {
          (updatesToApply as any).resolvedAt = new Date();
        }
      } else if (validatedUpdates.status && originalIssue.status !== validatedUpdates.status) {
        // If reopening an issue, clear the resolvedAt
        if ((originalIssue.status === 'resolved' || originalIssue.status === 'cancelled') && 
            (validatedUpdates.status === 'open' || validatedUpdates.status === 'in_progress')) {
          (updatesToApply as any).resolvedAt = null;
        }
      }
      
      const issue = await storage.updateIssue(id, updatesToApply);
      
      // Track changes in issue activity
      const changes: any = {};
      let action = 'updated';
      
      if (originalIssue.status !== issue.status) {
        if (issue.status === 'resolved' as any) {
          action = 'resolved';
        } else if (originalIssue.status === 'resolved' && issue.status !== 'resolved') {
          action = 'reopened';
        } else {
          action = 'status_changed';
        }
        changes.status = { from: originalIssue.status, to: issue.status };
      }
      
      if (originalIssue.assigneeId !== issue.assigneeId) {
        action = 'reassigned';
        changes.assignee = { from: originalIssue.assigneeId, to: issue.assigneeId };
      }
      
      if (originalIssue.priority !== issue.priority) {
        action = 'priority_changed';
        changes.priority = { from: originalIssue.priority, to: issue.priority };
      }
      
      if (originalIssue.title !== issue.title) {
        changes.title = { from: originalIssue.title, to: issue.title };
      }
      
      if (originalIssue.description !== issue.description) {
        changes.description = { from: originalIssue.description, to: issue.description };
      }
      
      if (originalIssue.issueType !== issue.issueType) {
        action = 'issue_type_changed';
        changes.issueType = { from: originalIssue.issueType, to: issue.issueType };
      }
      
      // Track goalId changes and create goal activity
      if (originalIssue.goalId !== issue.goalId) {
        changes.goalId = { from: originalIssue.goalId, to: issue.goalId };
        
        // Create goal activity when issue is linked to a goal
        if (issue.goalId) {
          try {
            const goal = await storage.getGoal(issue.goalId);
            if (goal) {
              // Create goal-level activity for the activity feed
              await storage.createGoalActivity({
                goalId: issue.goalId,
                userId: req.user!.id,
                action: 'issue_linked',
                changes: JSON.stringify({ issueId: issue.id, title: issue.title }),
              });
              
              const goalTeams = await storage.getGoalTeams(issue.goalId);
              const activityPromises = goalTeams.map(team => 
                storage.createTeamActivity({
                  teamId: team.id,
                  userId: req.user!.id,
                  action: 'linked_issue',
                  entityType: 'goal',
                  entityId: issue.goalId!,
                  entityTitle: goal.title,
                  details: `Linked issue "${issue.title}"`,
                })
              );
              await Promise.all(activityPromises);
              
              // Notify goal owner if they're not the person linking the issue
              if (goal.assigneeId && goal.assigneeId !== req.user!.id) {
                await storage.createNotification({
                  userId: goal.assigneeId,
                  type: 'goal_issue_linked',
                  title: 'Issue linked to your goal',
                  message: `${req.user!.name} linked issue "${issue.title}" to goal "${goal.title}"`,
                  relatedEntityId: goal.id,
                  relatedEntityType: 'goal'
                });
              }
              
              // Notify goal followers
              await notifyFollowers({
                entityType: 'goal',
                entityId: issue.goalId!,
                entityTitle: goal.title,
                action: 'updated',
                actorName: req.user!.name,
                actorId: req.user!.id,
                details: `Issue "${issue.title}" was linked`,
                excludeUserIds: [req.user!.id, goal.assigneeId].filter(Boolean) as string[],
              });
            }
          } catch (goalActivityError) {
            console.error('Failed to create goal-issue link activity:', goalActivityError);
          }
        }
        
        // Create goal activity when issue is unlinked from a goal
        if (originalIssue.goalId && !issue.goalId) {
          try {
            const goal = await storage.getGoal(originalIssue.goalId);
            if (goal) {
              // Create goal-level activity for the activity feed
              await storage.createGoalActivity({
                goalId: originalIssue.goalId,
                userId: req.user!.id,
                action: 'issue_unlinked',
                changes: JSON.stringify({ issueId: issue.id, title: issue.title }),
              });
              
              const goalTeams = await storage.getGoalTeams(originalIssue.goalId);
              const activityPromises = goalTeams.map(team => 
                storage.createTeamActivity({
                  teamId: team.id,
                  userId: req.user!.id,
                  action: 'unlinked_issue',
                  entityType: 'goal',
                  entityId: originalIssue.goalId!,
                  entityTitle: goal.title,
                  details: `Unlinked issue "${issue.title}"`,
                })
              );
              await Promise.all(activityPromises);
            }
          } catch (goalActivityError) {
            console.error('Failed to create goal-issue unlink activity:', goalActivityError);
          }
        }
      }
      
      // Create issue activity entry
      if (Object.keys(changes).length > 0) {
        try {
          await storage.createIssueActivity({
            issueId: id,
            userId: req.user!.id,
            action,
            changes: JSON.stringify(changes)
          });
        } catch (activityError) {
          console.error('Failed to create issue activity:', activityError);
        }

        // Create team activity feed entry for status changes
        if (originalIssue.status !== issue.status) {
          try {
            const teamAction = action === 'resolved' ? 'resolved_issue'
              : action === 'reopened' ? 'reopened_issue'
              : 'status_changed_issue';
            const statusLabel = issue.status.replace('_', ' ');
            await storage.createTeamActivity({
              teamId: issue.teamId,
              userId: req.user!.id,
              action: teamAction,
              entityType: 'issue',
              entityId: issue.id,
              entityTitle: issue.title,
              details: `status changed to ${statusLabel}`,
            });
          } catch (teamActivityError) {
            console.error('Failed to create team activity for issue status change:', teamActivityError);
          }
        }
        
        // Notify followers about the update
        try {
          const notificationAction = action === 'resolved' ? 'completed' 
            : action === 'status_changed' ? 'status_changed' 
            : 'updated';
          const details = Object.keys(changes).map(k => k).join(', ') + ' changed';
          await notifyFollowers({
            entityType: 'issue',
            entityId: id,
            entityTitle: issue.title,
            action: notificationAction as any,
            actorName: req.user!.name,
            actorId: req.user!.id,
            details,
            excludeUserIds: [issue.assigneeId, issue.reporterId].filter(Boolean) as string[],
          });
        } catch (notifyError) {
          console.error('Failed to notify issue followers:', notifyError);
        }
      }
      
      // Notify public goal visitors when issue status changes
      if (originalIssue.status !== issue.status && issue.goalId && req.user) {
        try {
          const linkedGoal = await storage.getGoal(issue.goalId);
          if (linkedGoal && linkedGoal.isPublic && linkedGoal.publicShareToken) {
            notifyPublicGoalEvent({
              goalId: linkedGoal.id,
              publicToken: linkedGoal.publicShareToken,
              goalTitle: linkedGoal.title,
              eventType: 'issue_status_changed',
              actorName: req.user.name,
              actorId: req.user.id,
              content: issue.title,
              newStatus: issue.status,
              eventSourceId: issue.id,
            }).catch(err => console.error('Error notifying public goal visitors of issue status change:', err));
          }
        } catch (goalError) {
          console.error('Failed to check goal for public visitor notifications:', goalError);
        }
      }
      
      // Notify goal owner and followers when linked issue status changes
      if (originalIssue.status !== issue.status && issue.goalId && req.user) {
        try {
          const linkedGoal = await storage.getGoal(issue.goalId);
          if (linkedGoal) {
            const statusLabel = issue.status === 'resolved' ? 'resolved' : `changed to ${issue.status}`;
            
            // Notify goal owner if they're not the person making the change
            if (linkedGoal.assigneeId && linkedGoal.assigneeId !== req.user.id) {
              await storage.createNotification({
                userId: linkedGoal.assigneeId,
                type: 'goal_issue_status_changed',
                title: 'Issue status changed on your goal',
                message: `${req.user.name} ${statusLabel} issue "${issue.title}" on goal "${linkedGoal.title}"`,
                relatedEntityId: linkedGoal.id,
                relatedEntityType: 'goal'
              });
            }
            
            // Notify goal followers
            await notifyFollowers({
              entityType: 'goal',
              entityId: issue.goalId,
              entityTitle: linkedGoal.title,
              action: issue.status === 'resolved' ? 'completed' : 'status_changed',
              actorName: req.user.name,
              actorId: req.user.id,
              details: `Issue "${issue.title}" was ${statusLabel}`,
              excludeUserIds: [req.user.id, linkedGoal.assigneeId].filter(Boolean) as string[],
            });
          }
        } catch (goalNotifyError) {
          console.error('Failed to notify goal owner/followers of issue status change:', goalNotifyError);
        }
      }
      
      res.json(issue);
    } catch (error) {
      next(error);
    }
  });

  // Delete issue
  app.delete("/api/issues/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      
      // Get the issue to verify it exists
      const issue = await storage.getIssue(id);
      if (!issue) {
        return res.status(404).json({ message: "Issue not found" });
      }
      
      // Delete the issue
      await storage.deleteIssue(id);
      
      res.json({ success: true, message: "Issue deleted successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Delegate issue to another team
  app.post("/api/issues/:id/delegate", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const validatedData = delegateIssueSchema.parse(req.body);
      
      // Get the issue to verify it exists
      const issue = await storage.getIssue(id);
      if (!issue) {
        return res.status(404).json({ message: "Issue not found" });
      }
      
      // Verify the target team exists and belongs to the same company, and is not a personal space
      const targetTeam = await storage.getTeam(validatedData.toTeamId);
      if (!targetTeam) {
        return res.status(404).json({ message: "Target team not found" });
      }
      if (targetTeam.companyId !== req.user!.companyId) {
        return res.status(403).json({ message: "Cannot delegate issues to a team in another company" });
      }
      if (targetTeam.isPersonalSpace) {
        return res.status(403).json({ message: "Cannot delegate issues to a personal space" });
      }
      
      // Delegate the issue
      const delegatedIssue = await storage.delegateIssue(id, validatedData.toTeamId, issue.teamId);
      
      // Create activity log
      try {
        await storage.createIssueActivity({
          issueId: id,
          userId: req.user!.id,
          action: 'delegated',
          changes: JSON.stringify({ 
            delegatedTo: validatedData.toTeamId,
            delegatedFrom: issue.teamId 
          })
        });
      } catch (activityError) {
        console.error('Failed to create issue activity:', activityError);
      }
      
      res.json(delegatedIssue);
    } catch (error) {
      next(error);
    }
  });

  // Send issue back to original team
  app.post("/api/issues/:id/send-back", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      
      // Get the issue to verify it's delegated
      const issue = await storage.getIssue(id);
      if (!issue) {
        return res.status(404).json({ message: "Issue not found" });
      }
      
      if (!issue.isDelegated || !issue.delegatedFromTeamId) {
        return res.status(400).json({ message: "Issue is not delegated" });
      }
      
      // Verify the user can access the team that currently holds the issue
      const sendBackAccess = await checkPrivateTeamAccess(req.user!.id, issue.teamId, req.user!.companyId);
      if (!sendBackAccess.allowed) {
        return res.status(403).json({ message: "Not authorized to send back this issue" });
      }
      
      // Send back the issue
      const sentBackIssue = await storage.sendBackIssue(id);
      
      // Create activity log
      try {
        await storage.createIssueActivity({
          issueId: id,
          userId: req.user!.id,
          action: 'sent_back',
          changes: JSON.stringify({ 
            sentBackTo: issue.delegatedFromTeamId,
            sentBackFrom: issue.teamId 
          })
        });
      } catch (activityError) {
        console.error('Failed to create issue activity:', activityError);
      }
      
      res.json(sentBackIssue);
    } catch (error) {
      next(error);
    }
  });

  // Merge two issues into one
  app.post("/api/issues/:targetId/merge", requireAuth, async (req, res, next) => {
    try {
      const { targetId } = req.params;
      const { sourceIssueId } = req.body;
      
      if (!sourceIssueId) {
        return res.status(400).json({ message: "Source issue ID is required" });
      }
      
      if (targetId === sourceIssueId) {
        return res.status(400).json({ message: "Cannot merge an issue with itself" });
      }
      
      // Get both issues to verify they exist and are in the same team
      const targetIssue = await storage.getIssue(targetId);
      const sourceIssue = await storage.getIssue(sourceIssueId);
      
      if (!targetIssue) {
        return res.status(404).json({ message: "Target issue not found" });
      }
      if (!sourceIssue) {
        return res.status(404).json({ message: "Source issue not found" });
      }
      
      // Verify both issues are in the same team
      if (targetIssue.teamId !== sourceIssue.teamId) {
        return res.status(400).json({ message: "Issues must be in the same team to merge" });
      }
      
      // Verify user has access to the team
      const userTeams = await storage.getUserTeams(req.user!.id);
      const hasAccess = userTeams.some(t => t.id === targetIssue.teamId) || req.user!.role === 'company_admin';
      
      if (!hasAccess) {
        return res.status(403).json({ message: "Not authorized to merge issues in this team" });
      }
      
      // Merge the issues
      const mergedIssue = await storage.mergeIssues(targetId, sourceIssueId, req.user!.id);
      
      // Create team activity for the merge
      try {
        await storage.createTeamActivity({
          teamId: targetIssue.teamId,
          userId: req.user!.id,
          action: 'merged_issues',
          entityType: 'issue',
          entityId: targetId,
          entityTitle: targetIssue.title,
          details: `Merged "${sourceIssue.title}" into "${targetIssue.title}"`,
        });
      } catch (activityError) {
        console.error('Failed to create team activity for merge:', activityError);
      }
      
      res.json(mergedIssue);
    } catch (error) {
      next(error);
    }
  });

  // Get issues delegated by this team to other teams
  app.get("/api/teams/:teamId/delegated-issues", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      
      // Verify user has access to this team
      const userTeams = await storage.getUserTeams(req.user!.id);
      const hasAccess = userTeams.some(t => t.id === teamId) || req.user!.role === 'company_admin';
      
      if (!hasAccess) {
        return res.status(403).json({ message: "Not authorized to access this team" });
      }
      
      const delegatedIssues = await storage.getDelegatedIssues(teamId);
      res.json(delegatedIssues);
    } catch (error) {
      next(error);
    }
  });

  // Get issues received by this team from other teams
  app.get("/api/teams/:teamId/received-issues", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      
      // Verify user has access to this team
      const userTeams = await storage.getUserTeams(req.user!.id);
      const hasAccess = userTeams.some(t => t.id === teamId) || req.user!.role === 'company_admin';
      
      if (!hasAccess) {
        return res.status(403).json({ message: "Not authorized to access this team" });
      }
      
      const receivedIssues = await storage.getReceivedIssues(teamId);
      res.json(receivedIssues);
    } catch (error) {
      next(error);
    }
  });

  // Issue Activities
  app.get("/api/issues/:issueId/activities", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      const issue = await storage.getIssue(issueId);
      if (!issue) return res.status(404).json({ error: "Issue not found" });
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }
      const activities = await storage.getIssueActivities(issueId);
      res.json(sanitizeWithUsers(activities));
    } catch (error) {
      next(error);
    }
  });

  // Issue Comments
  app.get("/api/issues/:issueId/comments", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      const issue = await storage.getIssue(issueId);
      if (!issue) return res.status(404).json({ error: "Issue not found" });
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }
      const comments = await storage.getIssueComments(issueId);
      res.json(sanitizeWithUsers(comments));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/issues/:issueId/comments", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const { content, mentionedUserIds: frontendMentionedUserIds = [] } = req.body;
      const userCompanyId = req.user!.companyId;
      const userId = req.user!.id;

      // SECURITY: Check issue access before allowing comment
      const commentIssue = await storage.getIssue(issueId);
      if (!commentIssue) return res.status(404).json({ error: "Issue not found" });
      if (!await checkIssueAccess(userId, commentIssue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Comment content is required" });
      }
      
      // Parse team mentions from content and merge with frontend-provided user mentions
      const { mentionedUserIds: teamMentionedUserIds, mentionedTeamNames } = await parseMentionsToUserIds(
        content,
        userCompanyId
      );
      
      // Merge frontend user mentions with team-resolved mentions (deduplicated)
      const allMentionedUserIds = [...new Set([...frontendMentionedUserIds, ...teamMentionedUserIds])];
      
      if (mentionedTeamNames.length > 0) {
        console.log(`📢 Team mentions resolved in issue comment: ${mentionedTeamNames.join(', ')}`);
      }
      
      // Create the comment
      const comment = await storage.createIssueComment({
        issueId,
        userId: req.user!.id,
        content,
        mentionedUserIds: allMentionedUserIds
      });
      
      // Note: We no longer create a separate activity entry for comments
      // since the comment itself appears in the activity feed, avoiding duplicate entries
      
      // Send notifications to mentioned users and auto-follow them
      if (allMentionedUserIds.length > 0) {
        const issue = await storage.getIssue(issueId);
        const commenter = req.user!;
        
        for (const mentionedUserId of allMentionedUserIds) {
          if (mentionedUserId !== req.user!.id) { // Don't notify self
            try {
              // Auto-follow the issue for mentioned users
              try {
                await storage.followEntity(mentionedUserId, 'issue', issueId);
                console.log(`👥 Auto-followed issue ${issueId} for mentioned user ${mentionedUserId}`);
              } catch (followError) {
                // Ignore if already following
                console.log(`ℹ️ User ${mentionedUserId} may already be following issue ${issueId}`);
              }
              
              // Create in-app notification
              await storage.createNotification({
                userId: mentionedUserId,
                type: 'issue_mention',
                title: 'You were mentioned in a comment',
                message: `${commenter.name} mentioned you in a comment on issue "${issue?.title}"`,
                relatedEntityId: issueId,
                relatedEntityType: 'issue'
              });

              // Send email and SMS notifications
              const mentionedUser = await storage.getUser(mentionedUserId);
              if (mentionedUser && issue) {
                // Send email if enabled
                if (mentionedUser.emailNotificationsEnabled) {
                  const { sendIssueMentionEmail } = await import('./email');
                  const emailSent = await sendIssueMentionEmail(
                    mentionedUser.username,
                    mentionedUser.name,
                    commenter.name,
                    issue.title,
                    issueId,
                    content
                  );
                  console.log(`📧 Issue mention email notification result: ${emailSent ? 'SUCCESS' : 'FAILED'} to ${mentionedUser.username}`);
                }
                
                // Send SMS if enabled
                if (mentionedUser.smsNotificationsEnabled && mentionedUser.phoneNumber) {
                  const { sendIssueMentionSMS } = await import('./sms');
                  const smsSent = await sendIssueMentionSMS(
                    mentionedUser.phoneNumber,
                    mentionedUser.name,
                    commenter.name,
                    issue.title,
                    issueId
                  );
                  console.log(`📱 Issue mention SMS notification result: ${smsSent ? 'SUCCESS' : 'FAILED'} to ${mentionedUser.username}`);
                }
                
                // Send Apple Wallet push notification if configured
                if (isWalletPassConfigured()) {
                  const walletSent = await sendPassUpdateNotification(mentionedUserId);
                  console.log(`📲 Issue mention wallet notification result: ${walletSent ? 'SUCCESS' : 'FAILED'} to ${mentionedUser.username}`);
                }
              }
            } catch (notifError) {
              console.error('Failed to create mention notification:', notifError);
            }
          }
        }
      }
      
      // Notify followers about the comment
      try {
        const issue = await storage.getIssue(issueId);
        if (issue) {
          await notifyFollowers({
            entityType: 'issue',
            entityId: issueId,
            entityTitle: issue.title,
            action: 'commented',
            actorName: req.user!.name,
            actorId: req.user!.id,
            details: content.substring(0, 100) + (content.length > 100 ? '...' : ''),
            excludeUserIds: [...allMentionedUserIds, issue.assigneeId, issue.reporterId].filter(Boolean) as string[],
          });
          
          // Create team activity for the My Day Zero feed
          if (issue.teamId) {
            await storage.createTeamActivity({
              teamId: issue.teamId,
              userId: req.user!.id,
              action: 'commented_issue',
              entityType: 'issue',
              entityId: issueId,
              entityTitle: issue.title,
              details: content.substring(0, 150) + (content.length > 150 ? '...' : ''),
            });
          }
        }
      } catch (notifyError) {
        console.error('Failed to notify issue followers about comment:', notifyError);
      }
      
      res.status(201).json(comment);
    } catch (error) {
      next(error);
    }
  });

  // Create todo from issue
  app.post("/api/issues/:issueId/todos", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const { title, description, assigneeId, priority, dueDate, teamId } = req.body;
      
      if (!title || title.trim() === '') {
        return res.status(400).json({ error: "Todo title is required" });
      }
      
      // Get the issue to extract default team information
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check issue access before allowing todo creation
      if (!await checkIssueAccess(req.user!.id, issue, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied." });
      }
      
      // Use provided teamId or default to issue's teamId
      const finalTeamId = teamId || issue.teamId;
      
      // Validate assignee belongs to the team if provided
      if (assigneeId && finalTeamId) {
        const teamMembers = await storage.getTeamMembers(finalTeamId);
        const isValidAssignee = teamMembers.some(member => member.id === assigneeId);
        if (!isValidAssignee) {
          return res.status(400).json({ error: "Assignee must be a member of the selected team" });
        }
      }
      
      // Create the todo linked to the issue
      const todo = await storage.createTodo({
        title,
        description: description || `Related to issue: ${issue.title}`,
        teamId: finalTeamId,
        assigneeId: assigneeId || req.user!.id,
        createdBy: req.user!.id,
        issueId: issueId,
        priority,
        dueDate: dueDate ? new Date(dueDate) : null,
        status: "not_started"
      });
      
      // Create an activity for the issue
      await storage.createIssueActivity({
        issueId,
        userId: req.user!.id,
        action: 'todo_created',
        changes: JSON.stringify({ 
          todoId: todo.id, 
          todoTitle: title 
        })
      });
      
      res.status(201).json(todo);
    } catch (error) {
      next(error);
    }
  });

  // Profile Photo Upload Routes
  app.post("/api/profile-photo/upload", requireAuth, async (req, res, next) => {
    try {
      const { ObjectStorageService } = await import('./objectStorage');
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      console.error('Error getting profile photo upload URL:', error);
      next(error);
    }
  });

  app.put("/api/profile-photo", requireAuth, async (req, res, next) => {
    try {
      if (!req.body.profilePhotoURL) {
        return res.status(400).json({ error: "profilePhotoURL is required" });
      }

      const userId = req.user!.id;
      const { ObjectStorageService } = await import('./objectStorage');
      const objectStorageService = new ObjectStorageService();
      
      // Set ACL policy for the uploaded profile photo
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(
        req.body.profilePhotoURL,
        {
          owner: userId,
          visibility: "public", // Profile photos are public
        }
      );

      // Update user's profile photo path in database
      await storage.updateUser(userId, { profilePhotoPath: objectPath });
      invalidateUserCache(userId);

      res.json({ profilePhotoPath: objectPath });
    } catch (error) {
      console.error('Error updating profile photo:', error);
      next(error);
    }
  });

  // Update user phone number
  app.put("/api/user/phone", requireAuth, async (req, res, next) => {
    try {
      const { phoneNumber } = req.body;
      
      if (!phoneNumber || typeof phoneNumber !== 'string') {
        return res.status(400).json({ error: "Phone number is required" });
      }

      // Basic phone number validation - remove non-digits and check length
      const cleanPhone = phoneNumber.replace(/\D/g, '');
      if (cleanPhone.length < 10 || cleanPhone.length > 15) {
        return res.status(400).json({ error: "Please enter a valid phone number" });
      }

      const userId = req.user!.id;
      await storage.updateUser(userId, { phoneNumber });
      invalidateUserCache(userId);

      res.json({ message: "Phone number updated successfully" });
    } catch (error) {
      console.error('Error updating phone number:', error);
      next(error);
    }
  });

  app.put("/api/admin/users/:userId/phone", requireAuth, async (req, res, next) => {
    try {
      if (req.user!.role !== 'company_admin' && req.user!.role !== 'super_admin') {
        return res.status(403).json({ error: "Only company admins can update other users' phone numbers" });
      }

      const { userId } = req.params;
      const { phoneNumber } = req.body;

      if (phoneNumber !== null && phoneNumber !== '') {
        if (typeof phoneNumber !== 'string') {
          return res.status(400).json({ error: "Invalid phone number format" });
        }
        const cleanPhone = phoneNumber.replace(/\D/g, '');
        if (cleanPhone.length < 10 || cleanPhone.length > 15) {
          return res.status(400).json({ error: "Please enter a valid phone number (10-15 digits)" });
        }
      }

      const targetUser = await storage.getUser(userId);
      if (!targetUser || targetUser.companyId !== req.user!.companyId) {
        return res.status(404).json({ error: "User not found" });
      }

      await storage.updateUser(userId, { phoneNumber: phoneNumber || null });
      invalidateUserCache(userId);

      res.json({ message: "Phone number updated successfully" });
    } catch (error) {
      console.error('Error updating user phone number (admin):', error);
      next(error);
    }
  });

  // Serve profile photos
  app.get("/objects/:objectPath(*)", async (req, res, next) => {
    try {
      const { ObjectStorageService, ObjectNotFoundError } = await import('./objectStorage');
      const objectStorageService = new ObjectStorageService();
      
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error serving object:", error);
      const { ObjectNotFoundError } = await import('./objectStorage');
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // Serve user avatar by userId - returns profile photo or redirects to generated avatar
  app.get("/api/avatar/:userId", async (req, res, next) => {
    try {
      const { userId } = req.params;
      
      // Get user's profile photo path
      const user = await storage.getUser(userId);
      
      // If user doesn't exist or has no profile photo, redirect to a generated avatar
      if (!user || !user.profilePhotoPath) {
        const name = user?.name || 'User';
        const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
        // Use ui-avatars.com to generate a placeholder avatar
        const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(initials)}&background=10b981&color=fff&size=128&bold=true`;
        return res.redirect(avatarUrl);
      }
      
      // Serve the profile photo from object storage
      const { ObjectStorageService, ObjectNotFoundError } = await import('./objectStorage');
      const objectStorageService = new ObjectStorageService();
      
      // profilePhotoPath may or may not include /objects/ prefix depending on when it was saved
      const objectPath = user.profilePhotoPath.startsWith('/objects/') 
        ? user.profilePhotoPath 
        : `/objects/${user.profilePhotoPath}`;
      const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error serving avatar:", error);
      const { ObjectNotFoundError } = await import('./objectStorage');
      if (error instanceof ObjectNotFoundError) {
        // On object storage error, redirect to generated avatar as fallback
        const user = await storage.getUser(req.params.userId);
        const name = user?.name || 'User';
        const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
        const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(initials)}&background=10b981&color=fff&size=128&bold=true`;
        return res.redirect(avatarUrl);
      }
      return res.sendStatus(500);
    }
  });

  // Daily Pulse routes
  app.post("/api/daily-pulse", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      const { reportDate, accomplishmentsYesterday, accomplishmentGoalId, goalsToday, goalsTodayGoalId, isBlocked, blockingIssueId } = req.body;
      
      // Automatically use the user's first team from the active company
      const userTeams = await storage.getUserTeams(userId, userCompanyId);
      if (userTeams.length === 0) {
        return res.status(400).json({ error: "User has no teams in this organization" });
      }
      
      const teamId = userTeams[0].id;
      
      // Get yesterday's time logged
      const timeLoggedYesterday = await storage.getUserYesterdayTimeLogged(userId);
      
      const report = await storage.createDailyPulseReport({
        userId,
        teamId,
        reportDate: new Date(reportDate),
        accomplishmentsYesterday,
        accomplishmentGoalIds: accomplishmentGoalId ? [accomplishmentGoalId] : undefined,
        timeLoggedYesterday,
        goalsToday,
        goalsTodayGoalIds: goalsTodayGoalId ? [goalsTodayGoalId] : undefined,
        isBlocked: isBlocked || false,
        blockingIssueId
      });
      
      res.status(201).json(report);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/daily-pulse", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const reports = await storage.getDailyPulseReports(userId);
      res.json(reports);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/daily-pulse/team", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const reports = await storage.getTeamDailyPulseReports(userId);
      res.json(reports);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/daily-pulse/yesterday-hours", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const totalSeconds = await storage.getUserYesterdayTimeLogged(userId);
      const hours = (totalSeconds / 3600).toFixed(2); // Convert seconds to hours
      res.json({ hours: parseFloat(hours), seconds: totalSeconds });
    } catch (error) {
      next(error);
    }
  });

  // Daily Pulse context - combines yesterday's work summary, pending metrics, and completed todos
  app.get("/api/daily-pulse/context", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Get yesterday's date and today's boundaries using UTC for consistency
      const now = new Date();
      const yesterday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
      const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
      const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));
      
      // Fetch all datasets in parallel
      const [timeSummary, pendingMetrics, completedTodos] = await Promise.all([
        storage.getUserTimeSummaryForDate(userId, yesterday),
        storage.getUserPendingDailyMetrics(userId),
        storage.getUserCompletedTodosForDate(userId, yesterday)
      ]);
      
      res.json({
        yesterdayDate: yesterday.toISOString().split('T')[0],
        todayStart: todayStart.toISOString(),
        todayEnd: todayEnd.toISOString(),
        timeSummary,
        pendingMetrics,
        completedTodos
      });
    } catch (error) {
      next(error);
    }
  });

  // Dashboard preferences
  app.get("/api/dashboard/preferences", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const preferences = await storage.getDashboardPreferences(userId);
      res.json(preferences);
    } catch (error) {
      next(error);
    }
  });

  app.put("/api/dashboard/preferences", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const validatedData = insertDashboardPreferencesSchema.parse(req.body);
      const preferences = await storage.updateDashboardPreferences(userId, validatedData);
      res.json(preferences);
    } catch (error) {
      next(error);
    }
  });

  app.put("/api/dashboard/preferences/widget-layout", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { widgetLayout } = req.body;
      if (typeof widgetLayout !== 'string') {
        return res.status(400).json({ message: "widgetLayout must be a JSON string" });
      }
      
      // Validate the widget layout structure
      try {
        const parsed = JSON.parse(widgetLayout);
        if (!parsed.widgets || !Array.isArray(parsed.widgets)) {
          return res.status(400).json({ message: "widgetLayout must contain a widgets array" });
        }
        
        const widgetSchema = z.object({
          id: z.string(),
          name: z.string(),
          visible: z.boolean(),
          colSpan: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
          column: z.enum(["left", "right", "full"]).optional(),
          order: z.number(),
        }).refine(
          (widget) => widget.colSpan !== undefined || widget.column !== undefined,
          { message: "Widget must have either colSpan or column" }
        );
        
        const layoutSchema = z.object({
          widgets: z.array(widgetSchema),
        });
        
        layoutSchema.parse(parsed);
      } catch (parseError) {
        return res.status(400).json({ message: "Invalid widget layout format" });
      }
      
      const preferences = await storage.updateDashboardPreferences(userId, { widgetLayout });
      res.json(preferences);
    } catch (error) {
      next(error);
    }
  });

  app.put("/api/dashboard/preferences/mobile-widget-layout", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { mobileWidgetLayout } = req.body;
      if (typeof mobileWidgetLayout !== 'string') {
        return res.status(400).json({ message: "mobileWidgetLayout must be a JSON string" });
      }
      
      try {
        const parsed = JSON.parse(mobileWidgetLayout);
        if (!parsed.widgets || !Array.isArray(parsed.widgets)) {
          return res.status(400).json({ message: "mobileWidgetLayout must contain a widgets array" });
        }
        
        const mobileWidgetSchema = z.object({
          id: z.string(),
          name: z.string(),
          visible: z.boolean(),
          order: z.number(),
        });
        
        const mobileLayoutSchema = z.object({
          widgets: z.array(mobileWidgetSchema),
        });
        
        mobileLayoutSchema.parse(parsed);
      } catch (parseError) {
        return res.status(400).json({ message: "Invalid mobile widget layout format" });
      }
      
      const preferences = await storage.updateDashboardPreferences(userId, { mobileWidgetLayout });
      res.json(preferences);
    } catch (error) {
      next(error);
    }
  });

  // Scratch pad routes
  app.get("/api/scratch-pad", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const [note] = await db
        .select()
        .from(scratchPad)
        .where(eq(scratchPad.userId, userId))
        .limit(1);
      
      if (note) {
        res.json({ content: note.content || "", updatedAt: note.updatedAt });
      } else {
        res.json({ content: "", updatedAt: null });
      }
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/scratch-pad", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { content } = req.body;
      
      if (typeof content !== 'string') {
        return res.status(400).json({ message: "content must be a string" });
      }
      
      const [existing] = await db
        .select()
        .from(scratchPad)
        .where(eq(scratchPad.userId, userId))
        .limit(1);
      
      if (existing) {
        const [updated] = await db
          .update(scratchPad)
          .set({ content, updatedAt: new Date() })
          .where(eq(scratchPad.userId, userId))
          .returning();
        res.json({ content: updated.content, updatedAt: updated.updatedAt });
      } else {
        const [created] = await db
          .insert(scratchPad)
          .values({ userId, content })
          .returning();
        res.json({ content: created.content, updatedAt: created.updatedAt });
      }
    } catch (error) {
      next(error);
    }
  });

  // World Clocks routes
  app.get("/api/world-clocks", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const worldClocks = await storage.getUserWorldClocks(userId);
      res.json(worldClocks);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/world-clocks", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const validatedData = insertUserWorldClockSchema.parse(req.body);
      const worldClock = await storage.createUserWorldClock(userId, validatedData);
      res.status(201).json(worldClock);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/world-clocks/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      await storage.deleteUserWorldClock(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.put("/api/world-clocks/order", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { clockIds } = req.body;
      
      if (!Array.isArray(clockIds)) {
        return res.status(400).json({ message: "clockIds must be an array" });
      }
      
      await storage.updateUserWorldClocksOrder(userId, clockIds);
      res.status(200).json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/dashboard/team-todos", requireAuth, async (req, res, next) => {
    try {
      let userIds = req.query.userIds || req.query['userIds[]'];
      
      // Handle both userIds and userIds[] formats
      if (typeof userIds === 'string') {
        userIds = [userIds];
      }
      
      if (!userIds || !Array.isArray(userIds)) {
        return res.status(400).json({ message: "userIds query parameter is required and must be an array" });
      }
      
      const todos = await storage.getTodosByUsers(userIds as string[]);
      res.json(todos);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/dashboard/teammates", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      // Filter teammates by active company for proper multi-org isolation
      const teammates = await storage.getTeammatesForUser(userId, companyId);
      
      // Get stats for each teammate
      const teammatesWithStats = await Promise.all(
        teammates.map(async (teammate) => {
          const stats = await storage.getUserStats(teammate.id);
          return { ...teammate, stats };
        })
      );
      
      res.json(teammatesWithStats);
    } catch (error) {
      next(error);
    }
  });

  // Notifications
  app.get("/api/notifications", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const includeArchived = req.query.includeArchived === 'true';
      const notifications = await storage.getUserNotifications(userId, includeArchived);
      res.json(notifications);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/notifications/unread-count", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const count = await storage.getUnreadNotificationCount(userId);
      res.json({ count });
    } catch (error) {
      next(error);
    }
  });

  // Super search endpoint - searches across goals, todos, issues, headlines, and knowledge base
  app.get("/api/search", requireAuth, async (req, res, next) => {
    try {
      const { q: query, limit = '20', types = 'all' } = req.query as {
        q: string;
        limit: string;
        types: string;
      };

      if (!query || query.trim().length < 2) {
        return res.json({
          results: [],
          totalCount: 0,
          message: "Query must be at least 2 characters long"
        });
      }

      const searchResults = await storage.superSearch(req.user!.id, req.user!.companyId, query.trim(), {
        limit: parseInt(limit, 10),
        types: types.split(',').filter(t => t.trim())
      });

      res.json(searchResults);
    } catch (error) {
      console.error('Super search error:', error);
      next(error);
    }
  });

  app.patch("/api/notifications/:id/read", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const notification = await storage.markNotificationAsRead(id);
      res.json(notification);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/notifications/:id/unread", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const notification = await storage.markNotificationAsUnread(id);
      res.json(notification);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/notifications/mark-all-read", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      await storage.markAllNotificationsAsRead(userId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/notifications/archive-all-read", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      await storage.archiveAllReadNotifications(userId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/notifications/:id/archive", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const notification = await storage.archiveNotification(id, userId);
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }
      res.json(notification);
    } catch (error) {
      next(error);
    }
  });

  // Follower routes - for following todos, issues, goals, and metrics
  app.post("/api/follow", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { entityType, entityId } = req.body;
      
      if (!entityType || !entityId) {
        return res.status(400).json({ message: "entityType and entityId are required" });
      }
      
      if (!['todo', 'issue', 'goal', 'metric'].includes(entityType)) {
        return res.status(400).json({ message: "entityType must be one of: todo, issue, goal, metric" });
      }
      
      const follower = await storage.followEntity(userId, entityType, entityId);
      res.json(follower);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/follow", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { entityType, entityId } = req.body;
      
      if (!entityType || !entityId) {
        return res.status(400).json({ message: "entityType and entityId are required" });
      }
      
      await storage.unfollowEntity(userId, entityType, entityId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/follow/status", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { entityType, entityId } = req.query as { entityType: string; entityId: string };
      
      if (!entityType || !entityId) {
        return res.status(400).json({ message: "entityType and entityId are required" });
      }
      
      const isFollowing = await storage.isFollowing(userId, entityType, entityId);
      res.json({ isFollowing });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/follow/followers", requireAuth, async (req, res, next) => {
    try {
      const { entityType, entityId } = req.query as { entityType: string; entityId: string };
      
      if (!entityType || !entityId) {
        return res.status(400).json({ message: "entityType and entityId are required" });
      }
      
      const followers = await storage.getFollowers(entityType, entityId);
      res.json(followers);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/follow/my-followed", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { entityType } = req.query as { entityType?: string };
      
      const followed = await storage.getFollowedEntities(userId, entityType);
      res.json(followed);
    } catch (error) {
      next(error);
    }
  });

  // Create HTTP server - this will be the one that actually listens
  const httpServer = createServer(app);
  
  // Scorecard Routes
  app.get("/api/teams/:teamId/scorecards", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // PRIVACY: Check access for private teams
      const accessCheck = await checkPrivateTeamAccess(userId, teamId, userCompanyId);
      if (!accessCheck.allowed) {
        return res.status(403).json({ message: accessCheck.reason || "Access denied" });
      }
      
      const scorecards = await storage.getScorecardsByTeam(teamId);
      res.json(scorecards);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/goals/:goalId/scorecards", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const scorecards = await storage.getScorecardsByGoal(goalId);
      res.json(scorecards);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/scorecards", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertScorecardSchema.parse(req.body);
      const scorecard = await storage.createScorecard({
        ...validatedData,
        ownerId: req.user!.id
      } as any, req.user!.id);
      res.status(201).json(scorecard);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/scorecards/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const scorecard = await storage.updateScorecard(id, updates);
      res.json(scorecard);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/scorecards/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const scorecard = await storage.getScorecard(id);
      if (!scorecard) {
        return res.status(404).json({ error: "Scorecard not found" });
      }
      res.json(scorecard);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/scorecards/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      await storage.deleteScorecard(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Scorecard Assignment Routes
  app.get("/api/scorecards/:scorecardId/assignments", requireAuth, async (req, res, next) => {
    try {
      const { scorecardId } = req.params;
      const assignments = await storage.getScorecardAssignments(scorecardId);
      res.json(assignments);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/scorecards/:scorecardId/assignments", requireAuth, async (req, res, next) => {
    try {
      const { scorecardId } = req.params;
      const { lineItemIds } = req.body;
      
      if (!Array.isArray(lineItemIds) || lineItemIds.length === 0) {
        return res.status(400).json({ error: "lineItemIds must be a non-empty array" });
      }
      
      const assignments = await storage.createScorecardAssignments(scorecardId, lineItemIds);
      res.status(201).json(assignments);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/scorecard-assignments/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      await storage.deleteScorecardAssignment(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/scorecard-assignments/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const assignment = await storage.updateScorecardAssignment(id, updates);
      res.json(assignment);
    } catch (error) {
      next(error);
    }
  });

  // Batch update sortOrder for assignments
  app.patch("/api/scorecards/:scorecardId/assignments/reorder", requireAuth, async (req, res, next) => {
    try {
      const { scorecardId } = req.params;
      const { assignmentIds } = req.body as { assignmentIds: string[] };
      
      if (!Array.isArray(assignmentIds) || assignmentIds.length === 0) {
        return res.status(400).json({ error: "assignmentIds must be a non-empty array" });
      }
      
      // Update each assignment's sortOrder based on its position in the array
      await Promise.all(
        assignmentIds.map((assignmentId, index) =>
          storage.updateScorecardAssignment(assignmentId, { sortOrder: index })
        )
      );
      
      res.json({ message: "Sort order updated successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Scorecard Line Item Routes (filtered by active company for multi-org isolation)
  // This endpoint returns only line items owned by the specified user
  app.get("/api/users/:userId/scorecard-line-items", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const companyId = req.user!.companyId;
      // Get all company line items and filter to only those owned by the specified user
      const allLineItems = await storage.getCompanyScorecardLineItemsWithLatestEntries(companyId);
      const userOwnedLineItems = allLineItems.filter(item => item.ownerId === userId);
      res.json(userOwnedLineItems);
    } catch (error) {
      next(error);
    }
  });

  // Get all accessible scorecard line items for adding to any scorecard
  // Returns: all company metrics that are either:
  // 1. visibility = 'company' (visible to everyone), OR
  // 2. visibility = 'confidential' but user is a member of that team
  app.get("/api/company/accessible-scorecard-line-items", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      // Get all company line items
      const allLineItems = await storage.getCompanyScorecardLineItemsWithLatestEntries(companyId);
      
      // Get user's team memberships
      const userTeamMemberships = await storage.getUserTeamMemberships(userId);
      const userTeamIds = new Set(userTeamMemberships.map(m => m.teamId));
      
      // Filter line items based on visibility setting
      const accessibleLineItems = allLineItems.filter(item => {
        // Company-wide visibility: anyone in the company can access
        if (item.visibility === 'company') {
          return true;
        }
        // Confidential visibility: only team members can see it
        if (item.visibility === 'confidential') {
          // User must be a member of that metric's team
          if (item.teamId && userTeamIds.has(item.teamId)) {
            return true;
          }
          // Also allow if user owns the item (even if confidential)
          if (item.ownerId === userId) {
            return true;
          }
          return false;
        }
        // Fallback for legacy data without visibility set - treat as company-wide
        return true;
      });
      
      res.json(accessibleLineItems);
    } catch (error) {
      next(error);
    }
  });

  // Get ALL scorecard line items for formula builder (any authenticated user)
  // This endpoint returns all company measurables for building calculated formulas
  app.get("/api/company/formula-measurables", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      
      // Get all company line items - formula builder needs access to all measurables
      const allLineItems = await storage.getCompanyScorecardLineItemsWithLatestEntries(companyId);
      
      res.json(allLineItems);
    } catch (error) {
      next(error);
    }
  });

  // Get ALL scorecard line items for company admins (no team filtering)
  // This allows admins to see all line items regardless of team membership or privacy
  app.get("/api/company/all-scorecard-line-items", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const userRole = req.user!.role;
      
      // Only company admins can access this endpoint
      if (userRole !== 'company_admin') {
        return res.status(403).json({ error: "Access denied. Admin privileges required." });
      }
      
      // Get all company line items without filtering
      const allLineItems = await storage.getCompanyScorecardLineItemsWithLatestEntries(companyId);
      
      res.json(allLineItems);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/scorecard-line-items", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertScorecardLineItemSchema.parse(req.body);
      const lineItem = await storage.createScorecardLineItem({
        ...validatedData,
        ownerId: validatedData.ownerId || req.user!.id
      } as any, req.user!.id);
      res.status(201).json(lineItem);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/scorecard-line-items/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const lineItem = await storage.updateScorecardLineItem(id, updates);
      res.json(lineItem);
    } catch (error) {
      next(error);
    }
  });

  // Reorder scorecard line items for My Day Zero dashboard
  app.post("/api/scorecard-line-items/reorder", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { lineItemIds } = req.body;
      
      if (!Array.isArray(lineItemIds)) {
        return res.status(400).json({ message: "lineItemIds must be an array" });
      }
      
      // Update sortOrder for each line item
      await Promise.all(
        lineItemIds.map((lineItemId: string, index: number) =>
          db.update(scorecardLineItems)
            .set({ sortOrder: index })
            .where(and(
              eq(scorecardLineItems.id, lineItemId),
              eq(scorecardLineItems.ownerId, userId)
            ))
        )
      );
      
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/scorecard-line-items/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      await storage.deleteScorecardLineItem(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Company admin only route to erase ALL scorecards and measurables for their company
  app.post("/api/admin/erase-all-scorecards-and-measurables", requireAuth, async (req, res, next) => {
    try {
      const user = req.user!;
      
      // Only company admins can use this endpoint
      if (user.role !== 'company_admin') {
        return res.status(403).json({ error: "Unauthorized. Only company admins can perform this action." });
      }
      
      // Verify user has a company
      if (!user.companyId) {
        return res.status(400).json({ error: "Invalid user. No company associated." });
      }
      
      const result = await storage.eraseAllScorecardsAndMeasurables(user.companyId);
      
      res.status(200).json({
        success: true,
        message: "All scorecards and measurables have been erased for your company",
        ...result
      });
    } catch (error) {
      next(error);
    }
  });

  // Copy metric to other scorecards
  const copyMetricBodySchema = z.object({
    targetScorecardIds: z.array(z.string()).min(1, "At least one target scorecard is required"),
    periodOverride: z.enum(["daily", "weekly", "monthly", "quarterly", "annual"]).optional(),
  });
  
  app.post("/api/scorecard-line-items/:lineItemId/copy", requireAuth, async (req, res, next) => {
    try {
      const { lineItemId } = req.params;
      
      // Validate request body with Zod
      const parseResult = copyMetricBodySchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ error: parseResult.error.errors[0].message });
      }
      const { targetScorecardIds, periodOverride } = parseResult.data;
      
      // Get the source line item
      const sourceLineItem = await storage.getScorecardLineItemById(lineItemId);
      if (!sourceLineItem) {
        return res.status(404).json({ error: "Source metric not found" });
      }
      
      const createdLineItems = [];
      
      for (const scorecardId of targetScorecardIds) {
        // Get the target scorecard to determine period if not overridden
        const scorecard = await storage.getScorecard(scorecardId);
        if (!scorecard) continue;
        
        // Create new line item with copied fields
        const newLineItem = await storage.createScorecardLineItem({
          title: sourceLineItem.title,
          description: sourceLineItem.description,
          source: sourceLineItem.source,
          calculationMethodology: sourceLineItem.calculationMethodology,
          periodInterval: periodOverride || scorecard.period,
          ownerId: sourceLineItem.ownerId,
          teamId: sourceLineItem.teamId,
          unitType: sourceLineItem.unitType,
          goalValue: sourceLineItem.goalValue,
          orientationRule: sourceLineItem.orientationRule,
          showTotal: sourceLineItem.showTotal,
          showAverage: sourceLineItem.showAverage,
          showGoal: sourceLineItem.showGoal,
          isFormula: sourceLineItem.isFormula,
          formula: sourceLineItem.formula,
          allowManualOverride: sourceLineItem.allowManualOverride,
        });
        
        // Assign to the target scorecard
        await storage.assignLineItemsToScorecard(scorecardId, [newLineItem.id]);
        
        createdLineItems.push(newLineItem);
      }
      
      res.status(201).json({
        success: true,
        message: `Metric copied to ${createdLineItems.length} scorecard(s)`,
        lineItems: createdLineItems
      });
    } catch (error) {
      next(error);
    }
  });

  // Pulse Metric Routes
  app.post("/api/pulse-metrics", requireAuth, async (req, res, next) => {
    try {
      const { title, description, teamId, ownerId, unitType, goalValue, orientationRule } = req.body;
      
      const pulseLineItems = await storage.createPulseMetric(
        {
          title,
          description,
          teamId,
          unitType,
          goalValue,
          orientationRule
        },
        ownerId || req.user!.id
      );
      
      res.status(201).json(pulseLineItems);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/pulse-metrics/:pulseGroupId", requireAuth, async (req, res, next) => {
    try {
      const { pulseGroupId } = req.params;
      const pulseLineItems = await storage.getPulseMetricGroup(pulseGroupId);
      res.json(pulseLineItems);
    } catch (error) {
      next(error);
    }
  });

  // Scorecard Entries routes
  app.get("/api/scorecards/:scorecardId/entries", requireAuth, async (req, res, next) => {
    try {
      const { scorecardId } = req.params;
      const { lineItemId, startDate, endDate } = req.query;
      
      // Get all assignments for this scorecard to find the lineItemIds
      const assignments = await storage.getScorecardAssignments(scorecardId);
      const lineItemIds = assignments.map(a => a.lineItemId);
      
      // If a specific lineItemId is requested, filter to just that one
      const targetLineItemIds = lineItemId 
        ? lineItemIds.filter(id => id === lineItemId)
        : lineItemIds;
      
      if (targetLineItemIds.length === 0) {
        res.json([]);
        return;
      }
      
      // Get entries for these line items - entries are stored by lineItemId, not scorecardId
      // This ensures the same value shows across all team views
      const entries = await storage.getEntriesByLineItemIds(
        targetLineItemIds,
        startDate ? new Date(startDate as string) : undefined,
        endDate ? new Date(endDate as string) : undefined
      );
      
      // Check for formula-based line items and calculate their values
      const lineItemsWithFormulas = assignments.filter((a: any) => a.lineItem?.isFormula);
      
      console.log(`[Formula Debug] Found ${lineItemsWithFormulas.length} formula line items in scorecard ${scorecardId}`);
      for (const a of lineItemsWithFormulas) {
        console.log(`[Formula Debug] Formula line item: ${a.lineItem?.title}, isFormula: ${a.lineItem?.isFormula}, formula:`, JSON.stringify(a.lineItem?.formula)?.slice(0, 100));
      }
      
      if (lineItemsWithFormulas.length > 0) {
        const result = [...entries];
        
        for (const assignment of lineItemsWithFormulas) {
          const lineItem = assignment.lineItem;
          if (!lineItem || !lineItem.isFormula || !lineItem.formula) continue;
          
          // Find entries for this formula line item
          const formulaEntries = entries.filter((e: any) => e.lineItemId === lineItem.id);
          
          // For each existing entry, calculate the formula value if no manual override
          for (let i = 0; i < result.length; i++) {
            const entry = result[i];
            if (entry.lineItemId !== lineItem.id) continue;
            
            // Skip if manual override is allowed and there's already a value
            if (lineItem.allowManualOverride && entry.value) continue;
            
            // Calculate formula value
            const calculatedValue = await evaluateFormula(
              lineItem,
              new Date(entry.periodStart),
              new Date(entry.periodEnd),
              storage
            );
            
            if (calculatedValue !== null) {
              result[i] = {
                ...entry,
                value: calculatedValue,
                isCalculated: true
              };
            }
          }
          
          // Also generate entries for periods that don't have entries yet
          // This ensures formulas show calculated values even without manual entry
          // Find all unique periods from source metrics to generate formula entries
          const existingFormulaPeriods = new Set(formulaEntries.map((e: any) => {
            const d = new Date(e.periodStart);
            return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
          }));
          
          // Get unique periods from all non-formula entries (source metrics)
          const sourceEntries = entries.filter((e: any) => e.lineItemId !== lineItem.id);
          const sourcePeriods = new Map<string, { periodStart: Date, periodEnd: Date }>();
          for (const entry of sourceEntries) {
            const d = new Date(entry.periodStart);
            const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
            if (!sourcePeriods.has(key)) {
              sourcePeriods.set(key, { 
                periodStart: new Date(entry.periodStart), 
                periodEnd: new Date(entry.periodEnd) 
              });
            }
          }
          
          // Generate formula entries for periods that have source data but no formula entry
          for (const [periodKey, period] of sourcePeriods) {
            if (!existingFormulaPeriods.has(periodKey)) {
              const calculatedValue = await evaluateFormula(
                lineItem,
                period.periodStart,
                period.periodEnd,
                storage
              );
              
              if (calculatedValue !== null) {
                result.push({
                  id: `calculated-${lineItem.id}-${period.periodStart.getTime()}`,
                  lineItemId: lineItem.id,
                  periodStart: period.periodStart.toISOString(),
                  periodEnd: period.periodEnd.toISOString(),
                  value: calculatedValue,
                  isCalculated: true
                });
              }
            }
          }
        }
        
        res.json(result);
      } else {
        res.json(entries);
      }
    } catch (error) {
      next(error);
    }
  });

  // Safe formula token schema - supports both "metric" and "measurable" types for backwards compatibility
  const formulaTokenSchema = z.discriminatedUnion("type", [
    z.object({
      type: z.literal("metric"),
      id: z.string().uuid(),
      title: z.string()
    }),
    z.object({
      type: z.literal("measurable"),
      id: z.string().uuid(),
      title: z.string()
    }),
    z.object({
      type: z.literal("number"),
      value: z.union([z.number(), z.string().transform(v => parseFloat(v))])
    }),
    z.object({
      type: z.literal("operator"),
      value: z.enum(["+", "-", "*", "/"])
    }),
    z.object({
      type: z.literal("parenthesis"),
      value: z.enum(["(", ")"])
    })
  ]);

  const formulaSchema = z.array(formulaTokenSchema);

  // Safe stack-based formula evaluator (no eval/Function)
  function safeEvaluateExpression(tokens: z.infer<typeof formulaSchema>, metricValues: Record<string, number>): number | null {
    // Convert to postfix notation using shunting-yard algorithm
    const output: (number | string)[] = [];
    const operatorStack: string[] = [];
    
    const precedence: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };
    
    for (const token of tokens) {
      if (token.type === 'number') {
        output.push(token.value);
      } else if (token.type === 'metric' || token.type === 'measurable') {
        const value = metricValues[token.id];
        if (value === undefined || value === null || isNaN(value)) {
          return null; // Missing metric value
        }
        output.push(value);
      } else if (token.type === 'operator') {
        const op = token.value;
        while (
          operatorStack.length > 0 &&
          operatorStack[operatorStack.length - 1] !== '(' &&
          precedence[operatorStack[operatorStack.length - 1]] >= precedence[op]
        ) {
          output.push(operatorStack.pop()!);
        }
        operatorStack.push(op);
      } else if (token.type === 'parenthesis') {
        if (token.value === '(') {
          operatorStack.push('(');
        } else {
          while (operatorStack.length > 0 && operatorStack[operatorStack.length - 1] !== '(') {
            output.push(operatorStack.pop()!);
          }
          if (operatorStack.length === 0) return null; // Mismatched parentheses
          operatorStack.pop(); // Remove the '('
        }
      }
    }
    
    while (operatorStack.length > 0) {
      const op = operatorStack.pop()!;
      if (op === '(' || op === ')') return null; // Mismatched parentheses
      output.push(op);
    }
    
    // Evaluate postfix expression
    const evalStack: number[] = [];
    
    for (const token of output) {
      if (typeof token === 'number') {
        evalStack.push(token);
      } else {
        if (evalStack.length < 2) return null; // Invalid expression
        const b = evalStack.pop()!;
        const a = evalStack.pop()!;
        let result: number;
        switch (token) {
          case '+': result = a + b; break;
          case '-': result = a - b; break;
          case '*': result = a * b; break;
          case '/': 
            if (b === 0) return null; // Division by zero
            result = a / b; 
            break;
          default: return null;
        }
        evalStack.push(result);
      }
    }
    
    if (evalStack.length !== 1) return null; // Invalid expression
    const finalResult = evalStack[0];
    if (!isFinite(finalResult)) return null;
    return Math.round(finalResult * 100) / 100;
  }

  // Helper function to evaluate formula-based metrics
  async function evaluateFormula(
    lineItem: any,
    periodStart: Date,
    periodEnd: Date,
    storage: any
  ): Promise<string | null> {
    if (!lineItem.isFormula || !lineItem.formula || !Array.isArray(lineItem.formula)) {
      return null;
    }

    // Validate formula structure
    const parseResult = formulaSchema.safeParse(lineItem.formula);
    if (!parseResult.success) {
      console.error("Invalid formula structure:", parseResult.error);
      return null;
    }
    const formula = parseResult.data;

    // Collect all metric IDs from the formula (supports both 'metric' and 'measurable' types)
    const metricIds = formula.filter(t => t.type === 'metric' || t.type === 'measurable').map(t => (t as any).id);
    
    // Create metric values map
    const metricValues: Record<string, number> = {};
    
    if (metricIds.length > 0) {
      // Get entries for all referenced metrics for this period
      const entries = await storage.getEntriesByLineItemIds(
        metricIds,
        periodStart,
        periodEnd
      );

      // Helper to compare dates by day only (ignoring time)
      const isSameDay = (d1: Date, d2: Date) => 
        d1.getFullYear() === d2.getFullYear() && 
        d1.getMonth() === d2.getMonth() && 
        d1.getDate() === d2.getDate();

      console.log(`[Formula Debug] Looking for entries for ${metricIds.length} metrics, periodStart: ${periodStart.toISOString()}`);
      console.log(`[Formula Debug] Available entries:`, entries.map((e: any) => ({ lineItemId: e.lineItemId, periodStart: e.periodStart, value: e.value })));

      for (const metricId of metricIds) {
        const entry = entries.find((e: any) => 
          e.lineItemId === metricId && 
          isSameDay(new Date(e.periodStart), periodStart)
        );
        console.log(`[Formula Debug] Metric ${metricId}: found entry? ${!!entry}, value: ${entry?.value}`);
        if (entry?.value) {
          metricValues[metricId] = parseFloat(entry.value);
        }
      }
    }

    console.log(`[Formula Debug] Final metricValues:`, metricValues);
    // Safely evaluate using stack-based evaluator
    const result = safeEvaluateExpression(formula, metricValues);
    console.log(`[Formula Debug] Evaluation result: ${result}`);
    return result !== null ? String(result) : null;
  }

  app.get("/api/scorecard-line-items/:lineItemId/entries", requireAuth, async (req, res, next) => {
    try {
      const { lineItemId } = req.params;
      const { startDate, endDate } = req.query;
      
      // First check if this is a formula-based line item
      const lineItem = await storage.getScorecardLineItemById(lineItemId);
      
      if (lineItem?.isFormula && lineItem.formula) {
        // For formula metrics, calculate values for each period
        const entries = await storage.getEntriesByLineItem(
          lineItemId,
          startDate ? new Date(startDate as string) : undefined,
          endDate ? new Date(endDate as string) : undefined
        );
        
        // Generate periods for the date range and calculate formula values
        const periodStart = startDate ? new Date(startDate as string) : new Date();
        const periodEnd = endDate ? new Date(endDate as string) : new Date();
        
        // Create a map of existing entries by period
        const entryMap = new Map(
          entries.map((e: any) => [new Date(e.periodStart).getTime(), e])
        );
        
        // Calculate formula values and merge with any manual override entries
        const result = [];
        for (const entry of entries) {
          // If allowManualOverride is true and there's a manual value, use it
          if (lineItem.allowManualOverride && entry.value) {
            result.push(entry);
          } else {
            // Calculate formula value for this period
            const calculatedValue = await evaluateFormula(
              lineItem,
              new Date(entry.periodStart),
              new Date(entry.periodEnd),
              storage
            );
            result.push({
              ...entry,
              value: calculatedValue || entry.value,
              isCalculated: true
            });
          }
        }
        
        res.json(result);
      } else {
        // Regular non-formula entries
        const entries = await storage.getEntriesByLineItem(
          lineItemId,
          startDate ? new Date(startDate as string) : undefined,
          endDate ? new Date(endDate as string) : undefined
        );
        res.json(entries);
      }
    } catch (error) {
      next(error);
    }
  });

  // Get scorecard line items by team
  app.get("/api/scorecard-line-items/team/:teamId", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const lineItems = await storage.getScorecardLineItemsByTeam(teamId);
      res.json(lineItems);
    } catch (error) {
      next(error);
    }
  });

  // AI-powered scorecard metrics summary using GPT-5.2
  app.post("/api/scorecards/ai-summary", requireAuth, async (req, res, next) => {
    try {
      const { metrics } = req.body;
      
      if (!metrics || !Array.isArray(metrics) || metrics.length === 0) {
        res.status(400).json({ error: "No metrics data provided" });
        return;
      }

      // Sanitize helper - remove special characters and limit length to prevent prompt injection
      const sanitize = (str: string | null | undefined, maxLen = 100): string => {
        if (!str) return 'N/A';
        return String(str)
          .replace(/[<>{}[\]\\]/g, '') // Remove potential injection chars
          .replace(/\n/g, ' ')         // Remove newlines
          .trim()
          .slice(0, maxLen);
      };

      // Limit to 50 metrics max to prevent excessive token usage
      const limitedMetrics = metrics.slice(0, 50);

      // Format the metrics data for the AI prompt with sanitization
      const metricsDescription = limitedMetrics.map((m: any) => {
        const title = sanitize(m.title, 80);
        const currentValue = m.currentValue !== null && m.currentValue !== undefined ? sanitize(String(m.currentValue), 20) : 'N/A';
        const goal = m.goal !== null && m.goal !== undefined ? sanitize(String(m.goal), 20) : 'not set';
        const trend = m.trend ? `(trend: ${m.trend > 0 ? '+' : ''}${Math.round(m.trend)}%)` : '';
        const goalStatus = m.goal !== null && m.currentValue !== null ? (m.currentValue >= m.goal ? 'on track' : 'below goal') : '';
        return `- ${title}: Current ${currentValue}, Goal: ${goal} ${goalStatus} ${trend}`;
      }).join('\n');

      const prompt = `You are a business analyst providing a concise summary of scorecard metrics for a team meeting.

Analyze these metrics and provide a brief, actionable summary (2-3 sentences max):

${metricsDescription}

Focus on:
1. Key wins or metrics exceeding goals
2. Areas needing attention (metrics below goal)
3. Notable trends

Keep the tone professional but conversational. Be specific about which metrics you're referencing. If data is limited, acknowledge that briefly.`;

      const generateSummary = async (model: string): Promise<string> => {
        const completion = await openai.chat.completions.create({
          model,
          messages: [
            { role: "system", content: "You are a concise business analyst. Provide brief, actionable insights." },
            { role: "user", content: prompt }
          ],
          max_tokens: 300,
          temperature: 0.7
        });
        return completion.choices[0]?.message?.content || "Unable to generate summary at this time.";
      };

      try {
        const summary = await generateSummary("gpt-5.2-chat-latest");
        res.json({ summary });
      } catch (primaryError: any) {
        // If GPT-5.2 isn't available, fallback to GPT-4o
        if (primaryError?.code === 'model_not_found' || primaryError?.message?.includes('model')) {
          console.log('GPT-5.2 not available, falling back to GPT-4o');
          const summary = await generateSummary("gpt-4o");
          res.json({ summary });
        } else {
          throw primaryError;
        }
      }
    } catch (error: any) {
      console.error('AI summary error:', error);
      res.status(500).json({ error: "Failed to generate AI summary. Please try again." });
    }
  });

  app.post("/api/scorecard-entries", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertScorecardEntrySchema.parse(req.body);
      const entry = await storage.upsertScorecardEntry(validatedData, req.user!.id);
      
      // Check if this is a pulse metric and trigger rollups
      const lineItem = await storage.getScorecardLineItemById(entry.lineItemId);
      
      if (lineItem && lineItem.isPulse && lineItem.pulseGroupId && lineItem.periodInterval === 'daily') {
        // Trigger rollup calculations for all periods in this pulse group
        await storage.updatePulseRollups(lineItem.pulseGroupId, new Date(entry.periodStart));
      }
      
      // Notify followers about the metric update
      if (lineItem) {
        try {
          await notifyFollowers({
            entityType: 'metric',
            entityId: entry.lineItemId,
            entityTitle: lineItem.title,
            action: 'updated',
            actorName: req.user!.name,
            actorId: req.user!.id,
            details: `Value updated to ${entry.value}`,
          });
        } catch (notifyError) {
          console.error('Failed to notify metric followers:', notifyError);
        }
      }
      
      res.status(201).json(entry);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/scorecard-entries/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const entry = await storage.updateScorecardEntry(id, updates, req.user!.id);
      
      // Check if this is a pulse metric and trigger rollups
      const lineItem = await storage.getScorecardLineItemById(entry.lineItemId);
      
      if (lineItem && lineItem.isPulse && lineItem.pulseGroupId && lineItem.periodInterval === 'daily') {
        // Trigger rollup calculations for all periods in this pulse group
        await storage.updatePulseRollups(lineItem.pulseGroupId, new Date(entry.periodStart));
      }
      
      // Notify followers about the metric update
      if (lineItem) {
        try {
          await notifyFollowers({
            entityType: 'metric',
            entityId: entry.lineItemId,
            entityTitle: lineItem.title,
            action: 'updated',
            actorName: req.user!.name,
            actorId: req.user!.id,
            details: `Value updated to ${entry.value}`,
          });
        } catch (notifyError) {
          console.error('Failed to notify metric followers:', notifyError);
        }
      }
      
      res.json(entry);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/scorecard-entries/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      await storage.deleteScorecardEntry(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Get unassigned scorecard entries for a team
  app.get("/api/teams/:teamId/unassigned-entries", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const entries = await storage.getUnassignedScorecardEntries(teamId);
      res.json(entries);
    } catch (error) {
      next(error);
    }
  });

  // Reassign entries to a new scorecard
  app.patch("/api/scorecard-entries/reassign", requireAuth, async (req, res, next) => {
    try {
      const { entryIds, newScorecardId } = req.body;
      
      if (!Array.isArray(entryIds) || entryIds.length === 0) {
        return res.status(400).json({ error: "entryIds must be a non-empty array" });
      }
      
      if (!newScorecardId) {
        return res.status(400).json({ error: "newScorecardId is required" });
      }
      
      await storage.reassignScorecardEntries(entryIds, newScorecardId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Headlines routes
  app.get("/api/headlines", requireAuth, async (req, res, next) => {
    try {
      const { teams, includeArchived } = req.query;
      const userId = req.user!.id;
      const includeArchivedBool = includeArchived === 'true';
      
      if (teams) {
        // Get headlines for specific teams
        const teamIds = Array.isArray(teams) ? teams : [teams];
        const headlines = await storage.getHeadlines(teamIds as string[], includeArchivedBool);
        res.json(headlines);
      } else {
        // Get headlines created by current user
        const headlines = await storage.getHeadlinesByUser(userId, includeArchivedBool);
        res.json(headlines);
      }
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/headlines", requireAuth, async (req, res, next) => {
    try {
      const body = { ...req.body };

      // Handle optional companyId: validate membership and enforce all teamIds belong to that company
      if (body.companyId) {
        const isMember = await storage.isUserInCompany(req.user!.id, body.companyId);
        if (!isMember) {
          return res.status(403).json({ message: "Access denied to this company" });
        }
        const teamIdsToCheck: string[] = Array.isArray(body.teamIds) ? body.teamIds : (body.teamId ? [body.teamId] : []);
        for (const teamId of teamIdsToCheck) {
          const team = await storage.getTeam(teamId);
          if (!team || team.companyId !== body.companyId) {
            return res.status(400).json({ message: "Team does not belong to the specified company" });
          }
        }
        delete body.companyId;
      }

      const validatedData = insertHeadlineSchema.parse(body);
      const headline = await storage.createHeadline(validatedData, req.user!.id);
      const creatorId = req.user!.id;
      const creatorName = req.user!.name || 'Someone';
      const creatorCompanyId = req.user!.companyId;
      
      // Respond immediately
      res.status(201).json(headline);
      
      // Process notifications in the background (truly non-blocking - not awaited)
      if (headline.teamIds && headline.teamIds.length > 0) {
        // Wrap all background work in a non-awaited promise
        (async () => {
          try {
            // Import sendEmail and get base URL
            const { sendEmail } = await import("./email").catch(() => ({ sendEmail: null }));
            
            // Get base URL for links
            const baseUrl = process.env.APP_URL 
              || (process.env.REPLIT_DEPLOYMENT_URL ? `https://${process.env.REPLIT_DEPLOYMENT_URL}` : null)
              || (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : 'http://localhost:5000');
            
            // Build avatar URL for creator
            const avatarUrl = `${baseUrl}/api/avatar/${creatorId}`;
            const headlineUrl = `${baseUrl}/headlines`;
            
            // Collect unique team members and ALL team names
            const memberTeams = new Map<string, { member: User; teamNames: string[] }>();
            const allTeamNames: string[] = [];
            
            for (const teamId of headline.teamIds!) {
              // Create team activity
              await storage.createTeamActivity({
                teamId,
                userId: creatorId,
                action: 'created_headline',
                entityType: 'headline',
                entityId: headline.id,
                entityTitle: headline.title,
                details: headline.description || undefined,
              });
              
              // Get team members and team info
              const [teamMembers, team] = await Promise.all([
                storage.getTeamMembers(teamId),
                storage.getTeam(teamId)
              ]);
              const teamName = team?.name || 'the team';
              allTeamNames.push(teamName);
              
              for (const member of teamMembers) {
                // Skip members from other companies (but include the creator)
                if (member.companyId !== creatorCompanyId) {
                  continue;
                }
                
                // Track which teams this member belongs to
                if (memberTeams.has(member.id)) {
                  memberTeams.get(member.id)!.teamNames.push(teamName);
                } else {
                  memberTeams.set(member.id, { member, teamNames: [teamName] });
                }
              }
            }
            
            // Format all teams label for display
            const allTeamsLabel = allTeamNames.length > 1 
              ? allTeamNames.slice(0, -1).join(', ') + ' and ' + allTeamNames[allTeamNames.length - 1]
              : allTeamNames[0];
            
            // Collect all notification promises to execute in parallel
            const notificationPromises: Promise<any>[] = [];
            const emailPromises: Promise<any>[] = [];
            
            for (const [memberId, { member, teamNames: memberTeamNames }] of memberTeams) {
              // Queue in-app notification
              notificationPromises.push(
                storage.createNotification({
                  userId: memberId,
                  type: 'new_headline',
                  title: 'New Headline',
                  message: `${creatorName} posted a headline: "${headline.title}"`,
                  metadata: { headlineId: headline.id, teamNames: memberTeamNames }
                })
              );
              
              // Queue email notification
              if (sendEmail && member.username && member.username.includes('@')) {
                emailPromises.push(
                  sendEmail({
                    to: member.username,
                    subject: `New Headline from ${creatorName}: ${headline.title}`,
                    html: `
                      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                        <h2 style="color: #f97316;">📢 New Headline</h2>
                        
                        <!-- Creator info with avatar -->
                        <div style="display: flex; align-items: center; margin-bottom: 16px;">
                          <img src="${avatarUrl}" alt="${creatorName}" style="width: 48px; height: 48px; border-radius: 50%; margin-right: 12px;" />
                          <div>
                            <p style="margin: 0; font-weight: bold; color: #1f2937;">${creatorName}</p>
                            <p style="margin: 0; color: #6b7280; font-size: 14px;">posted a new headline</p>
                          </div>
                        </div>
                        
                        <!-- Headline content -->
                        <div style="background-color: #f8f9fa; padding: 16px; border-radius: 8px; margin: 16px 0;">
                          <h3 style="margin: 0 0 8px 0; color: #1f2937;">${headline.title}</h3>
                          ${headline.description ? `<p style="margin: 0; color: #6b7280;">${headline.description}</p>` : ''}
                        </div>
                        
                        <!-- Shared with teams -->
                        <p style="color: #6b7280; font-size: 14px; margin: 16px 0;">
                          <strong>Shared with:</strong> ${allTeamsLabel}
                        </p>
                        
                        <!-- View button -->
                        <div style="text-align: center; margin: 24px 0;">
                          <a href="${headlineUrl}" style="display: inline-block; background-color: #f97316; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold;">
                            View Headline
                          </a>
                        </div>
                        
                        <p style="color: #9ca3af; font-size: 12px; text-align: center;">
                          You're receiving this because you're a member of ${allTeamsLabel}.
                        </p>
                      </div>
                    `,
                    text: `${creatorName} posted a new headline: "${headline.title}"${headline.description ? ` - ${headline.description}` : ''}\n\nShared with: ${allTeamsLabel}\n\nView it here: ${headlineUrl}`
                  })
                );
              }
            }
            
            // Execute all notifications and emails in parallel
            await Promise.allSettled([...notificationPromises, ...emailPromises]);
          } catch (error) {
            console.error('Error processing headline notifications:', error);
          }
        })();
      }
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/headlines/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const headline = await storage.updateHeadline(id, updates);
      res.json(headline);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/headlines/:id/status", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      
      // Validate status
      if (!['active', 'done', 'archived'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status. Must be active, done, or archived.' });
      }
      
      const headline = await storage.updateHeadlineStatus(id, status);
      res.json(headline);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/headlines/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      await storage.deleteHeadline(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Admin endpoint to test milestone reminder system
  app.post("/api/admin/test-milestone-reminders", requireAuth, async (req, res, next) => {
    try {
      console.log('🧪 Manual milestone reminder test triggered by:', req.user?.name);
      await milestoneReminderScheduler.triggerManually();
      res.json({ message: "Milestone reminder test completed successfully" });
    } catch (error) {
      console.error('❌ Manual milestone reminder test failed:', error);
      next(error);
    }
  });

  // Admin endpoint to test daily metric reminder system
  app.post("/api/admin/test-metric-reminders", requireAuth, async (req, res, next) => {
    try {
      console.log('🧪 Manual metric reminder test triggered by:', req.user?.name);
      await metricReminderScheduler.triggerManually();
      res.json({ message: "Metric reminder test completed successfully" });
    } catch (error) {
      console.error('❌ Manual metric reminder test failed:', error);
      next(error);
    }
  });

  // Admin endpoint to test daily pulse reminder system
  app.post("/api/admin/test-daily-pulse-reminders", requireAuth, async (req, res, next) => {
    try {
      console.log('🧪 Manual daily pulse reminder test triggered by:', req.user?.name);
      await dailyPulseReminderScheduler.triggerManually();
      res.json({ message: "Daily pulse reminder test completed successfully" });
    } catch (error) {
      console.error('❌ Manual daily pulse reminder test failed:', error);
      next(error);
    }
  });

  // Admin endpoint to send a single test daily pulse email to the current user
  app.post("/api/admin/test-daily-pulse-email", requireAuth, async (req, res, next) => {
    try {
      const user = req.user!;
      const company = await storage.getCompany(user.companyId!);
      const companyName = company?.name || 'Your Company';
      
      console.log(`🧪 Sending test daily pulse email to ${user.username} (${user.name})`);
      
      const success = await dailyPulseReminderScheduler.sendTestEmail(
        user.username,
        user.name,
        companyName
      );
      
      if (success) {
        res.json({ 
          message: "Test email sent successfully", 
          sentTo: user.username 
        });
      } else {
        res.status(500).json({ 
          message: "Failed to send test email - check server logs for details" 
        });
      }
    } catch (error) {
      console.error('❌ Test daily pulse email failed:', error);
      next(error);
    }
  });

  // Admin endpoint to manually trigger recurring todo processing (catch-up)
  app.post("/api/admin/trigger-recurring-todos", requireAuth, async (req, res, next) => {
    try {
      console.log('🧪 Manual recurring todo processing triggered by:', req.user?.name);
      await recurringTodoScheduler.triggerManually();
      res.json({ message: "Recurring todo processing completed successfully" });
    } catch (error) {
      console.error('❌ Manual recurring todo processing failed:', error);
      next(error);
    }
  });

  // Admin endpoint to migrate legacy goal teams
  app.post("/api/admin/migrate-goal-teams", requireAuth, async (req, res, next) => {
    try {
      // Check if user is company admin
      if (req.user!.role !== 'company_admin') {
        return res.status(403).json({ 
          error: "Only company admins can run the goal teams migration" 
        });
      }
      
      console.log('🔄 Goal teams migration triggered by:', req.user?.name);
      console.log('🔄 Company ID:', req.user?.companyId);
      
      // SECURITY: Pass companyId to ensure migration is scoped to the requesting admin's company
      const companyId = req.user!.companyId;
      if (!companyId) {
        return res.status(400).json({ 
          error: "Company ID is required for migration" 
        });
      }
      
      // Run the migration for this specific company only
      const results = await storage.migrateGoalTeamsFromLegacy(companyId);
      
      console.log('✅ Goal teams migration completed:', {
        migrated: results.migrated,
        skipped: results.skipped,
        errors: results.errors.length
      });
      
      // Return detailed results
      res.json({
        success: true,
        message: `Migration completed: ${results.migrated} goals migrated, ${results.skipped} skipped, ${results.errors.length} errors`,
        results: {
          migrated: results.migrated,
          skipped: results.skipped,
          errorsCount: results.errors.length,
          errors: results.errors,
          details: results.details
        },
        timestamp: new Date().toISOString(),
        triggeredBy: req.user?.name
      });
      
    } catch (error) {
      console.error('❌ Goal teams migration failed:', error);
      res.status(500).json({
        success: false,
        error: "Migration failed",
        message: error instanceof Error ? error.message : "Unknown error occurred",
        timestamp: new Date().toISOString()
      });
    }
  });

  // Goal Files endpoints
  // Get upload URL for goal file
  app.post("/api/goals/:goalId/files/upload-url", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const userId = req.user!.id;
      
      // Verify goal exists and user has access
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      next(error);
    }
  });

  // Save goal file metadata after upload
  app.post("/api/goals/:goalId/files", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const userId = req.user!.id;
      
      // Verify goal exists and user has access
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      const { fileUrl, fileName, fileSize, mimeType } = req.body;
      if (!fileUrl || !fileName || !fileSize || !mimeType) {
        return res.status(400).json({ error: "Missing required file information" });
      }

      const objectStorageService = new ObjectStorageService();
      
      // Normalize the file URL to get the canonical object path
      const objectPath = objectStorageService.normalizeObjectEntityPath(fileUrl);
      
      // Verify the objectPath is in the expected format (/objects/...)
      // This ensures the file was properly uploaded to the private storage directory
      if (!objectPath.startsWith("/objects/")) {
        console.error("File path not normalized correctly. Input:", fileUrl, "Output:", objectPath);
        return res.status(400).json({ 
          error: "File upload failed. The storage path is invalid.",
          details: "Object storage may not be configured correctly. Please contact support."
        });
      }

      // Explicitly verify the file exists in object storage before saving metadata
      // Use the normalized objectPath for both verification and ACL setting
      try {
        // First verify the file exists
        await objectStorageService.getObjectEntityFile(objectPath);
        
        // Set ACL policy using the normalized path (which starts with /objects/)
        // trySetObjectEntityAclPolicy includes ownership protection to prevent ACL overwrites
        await objectStorageService.trySetObjectEntityAclPolicy(objectPath, {
          owner: userId,
          visibility: "private",
          aclRules: [], // Only owner can access
        });
      } catch (verifyError) {
        // File doesn't exist in storage or ACL failed - don't save metadata
        console.error("File verification failed - file may not have been uploaded:", verifyError);
        return res.status(400).json({ 
          error: "File upload verification failed. Please try uploading again.",
          details: "The file was not found in storage. This may happen if the upload was interrupted."
        });
      }

      // Save file metadata to database
      // Store objectPath WITHOUT the /objects prefix since the frontend adds it when downloading
      // e.g., store "/uploads/uuid" not "/objects/uploads/uuid"
      const storedPath = objectPath.startsWith("/objects") ? objectPath.slice("/objects".length) : objectPath;
      const fileData = {
        goalId,
        fileName: fileName,
        originalFileName: fileName,
        fileSize: parseInt(fileSize),
        mimeType,
        objectPath: storedPath,
        uploadedBy: userId,
      };

      const savedFile = await storage.createGoalFile(fileData);
      res.status(201).json(savedFile);
    } catch (error) {
      next(error);
    }
  });

  // Get goal files
  app.get("/api/goals/:goalId/files", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      
      // Verify goal exists and user has access
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      const files = await storage.getGoalFiles(goalId);
      res.json(files);
    } catch (error) {
      next(error);
    }
  });

  // Serve goal file
  app.get("/objects/:objectPath(*)", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const objectPath = req.path;
      
      const objectStorageService = new ObjectStorageService();
      const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
      
      const canAccess = await objectStorageService.canAccessObjectEntity({
        objectFile,
        userId: userId,
        requestedPermission: ObjectPermission.READ,
      });
      
      if (!canAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        return res.status(404).json({ error: "File not found" });
      }
      next(error);
    }
  });

  // Delete goal file
  app.delete("/api/goals/:goalId/files/:fileId", requireAuth, async (req, res, next) => {
    try {
      const { goalId, fileId } = req.params;
      const userId = req.user!.id;
      
      // Verify goal exists and user has access
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      // Get file to verify ownership
      const file = await storage.getGoalFile(fileId);
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }

      // Only the file uploader can delete it
      if (file.uploadedBy !== userId) {
        return res.status(403).json({ error: "Only the file uploader can delete this file" });
      }

      await storage.deleteGoalFile(fileId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Issue Files endpoints
  // Get upload URL for issue file
  app.post("/api/issues/:issueId/files/upload-url", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      next(error);
    }
  });

  // Save issue file metadata after upload
  app.post("/api/issues/:issueId/files", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      const { fileUrl, fileName, fileSize, mimeType } = req.body;
      if (!fileUrl || !fileName || !fileSize || !mimeType) {
        return res.status(400).json({ error: "Missing required file information" });
      }

      const objectStorageService = new ObjectStorageService();
      
      // Set ACL policy for the file - private and owned by the user
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(fileUrl, {
        owner: userId,
        visibility: "private",
        aclRules: [], // Only owner can access
      });

      // Save file metadata to database
      const fileData = {
        issueId,
        fileName: fileName,
        originalFileName: fileName,
        fileSize: parseInt(fileSize),
        mimeType,
        objectPath,
        uploadedBy: userId,
      };

      const savedFile = await storage.createIssueFile(fileData);
      res.status(201).json(savedFile);
    } catch (error) {
      next(error);
    }
  });

  // Get issue files
  app.get("/api/issues/:issueId/files", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      const files = await storage.getIssueFiles(issueId);
      res.json(files);
    } catch (error) {
      next(error);
    }
  });

  // Get issue todos
  app.get("/api/issues/:issueId/todos", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check user access to issue (respects delegation)
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      const todos = await storage.getTodosByIssue(issueId);
      res.json(todos);
    } catch (error) {
      next(error);
    }
  });

  // Delete issue file
  app.delete("/api/issues/:issueId/files/:fileId", requireAuth, async (req, res, next) => {
    try {
      const { issueId, fileId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      // Get file to verify ownership
      const file = await storage.getIssueFile(fileId);
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }

      // Only the file uploader can delete it
      if (file.uploadedBy !== userId) {
        return res.status(403).json({ error: "Only the file uploader can delete this file" });
      }

      await storage.deleteIssueFile(fileId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // =============================================
  // ISSUE RECORDINGS (Loom-style recordings)
  // =============================================

  // Get all recordings for an issue
  app.get("/api/issues/:issueId/recordings", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check user access to issue (respects delegation)
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      const recordings = await storage.getIssueRecordings(issueId);
      res.json(recordings);
    } catch (error) {
      next(error);
    }
  });

  // Get upload URL for issue recording (bound to a recording ID)
  app.post("/api/issues/:issueId/recordings/:recordingId/upload-url", requireAuth, async (req, res, next) => {
    try {
      const { issueId, recordingId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check user access to issue (respects delegation)
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      // Verify recording exists and is owned by user
      const recording = await storage.getIssueRecording(recordingId);
      if (!recording || recording.issueId !== issueId) {
        return res.status(404).json({ error: "Recording not found" });
      }
      if (recording.creatorId !== userId) {
        return res.status(403).json({ error: "Only the recording creator can upload to this recording" });
      }
      if (recording.status !== "processing") {
        return res.status(400).json({ error: "Recording is not in processing status" });
      }

      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      
      // Extract and normalize the expected object path from upload URL for security binding
      // This normalizes to the canonical form (e.g., /objects/xxx) that trySetObjectEntityAclPolicy returns
      const fullUrlWithoutParams = uploadURL.split("?")[0];
      const pendingObjectPath = objectStorageService.normalizeObjectEntityPath(fullUrlWithoutParams);
      
      // SECURITY: Reject if path doesn't normalize to our internal /objects/... format
      if (!pendingObjectPath.startsWith("/objects/")) {
        return res.status(500).json({ error: "Invalid storage path generated" });
      }
      
      // Store the normalized expected object path with the recording for security verification during finalize
      await storage.updateIssueRecording(recordingId, { pendingObjectPath });
      
      res.json({ uploadURL });
    } catch (error) {
      next(error);
    }
  });

  // Create issue recording record (with processing status, before upload)
  app.post("/api/issues/:issueId/recordings", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check user access to issue (respects delegation)
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      const { title, description, recordingType, durationSeconds, fileSize } = req.body;
      
      if (!title || !recordingType) {
        return res.status(400).json({ error: "Missing required recording information" });
      }

      const recording = await storage.createIssueRecording({
        issueId,
        creatorId: userId,
        title,
        description,
        recordingType,
        status: "processing", // Processing while upload is in progress
        durationSeconds: durationSeconds || null,
        fileSize: fileSize || null,
        annotations: [],
      });

      res.status(201).json(recording);
    } catch (error) {
      next(error);
    }
  });

  // Finalize issue recording after upload (set ACLs and update status)
  app.post("/api/issues/:issueId/recordings/:recordingId/finalize", requireAuth, async (req, res, next) => {
    try {
      const { issueId, recordingId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check user access to issue (respects delegation)
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      // Verify recording exists and belongs to this issue
      const recording = await storage.getIssueRecording(recordingId);
      if (!recording || recording.issueId !== issueId) {
        return res.status(404).json({ error: "Recording not found" });
      }

      // Only creator can finalize
      if (recording.creatorId !== userId) {
        return res.status(403).json({ error: "Only the recording creator can finalize it" });
      }

      // Verify recording is in processing status
      if (recording.status !== "processing") {
        return res.status(400).json({ error: "Recording has already been finalized" });
      }

      const { fileUrl, durationSeconds, fileSize } = req.body;
      
      if (!fileUrl) {
        return res.status(400).json({ error: "Missing file URL" });
      }

      // SECURITY: Verify the file URL matches the pending object path that was issued during upload-url
      const pendingPath = (recording as any).pendingObjectPath;
      if (!pendingPath) {
        return res.status(400).json({ error: "No upload URL was issued for this recording. Please request an upload URL first." });
      }

      const objectStorageService = new ObjectStorageService();
      
      // Normalize the incoming fileUrl to match the stored pendingPath format
      const normalizedFileUrl = objectStorageService.normalizeObjectEntityPath(fileUrl);
      
      // SECURITY: Reject any path that doesn't normalize to our internal /objects/... format
      if (!normalizedFileUrl.startsWith("/objects/")) {
        return res.status(403).json({ error: "Invalid file path. Only internal storage paths are allowed." });
      }
      
      // The normalized fileUrl from client should match the normalized pending path
      if (normalizedFileUrl !== pendingPath) {
        return res.status(403).json({ error: "File URL does not match the issued upload URL. Access denied." });
      }
      
      // Set ACL policy for the recording - the path has been verified to match what was issued
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(fileUrl, {
        owner: userId,
        visibility: "private",
        aclRules: [],
      });

      // Update recording with file URL and ready status, clear pending path
      const updatedRecording = await storage.updateIssueRecording(recordingId, {
        fileUrl: objectPath,
        status: "ready",
        durationSeconds: durationSeconds || recording.durationSeconds,
        fileSize: fileSize || recording.fileSize,
        pendingObjectPath: null,
      });

      res.json(updatedRecording);
    } catch (error) {
      next(error);
    }
  });

  // Delete issue recording
  app.delete("/api/issues/:issueId/recordings/:recordingId", requireAuth, async (req, res, next) => {
    try {
      const { issueId, recordingId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check user access to issue (respects delegation)
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      // Get recording to verify ownership
      const recording = await storage.getIssueRecording(recordingId);
      if (!recording) {
        return res.status(404).json({ error: "Recording not found" });
      }

      // Only the creator can delete it
      if (recording.creatorId !== userId) {
        return res.status(403).json({ error: "Only the recording creator can delete this recording" });
      }

      // Delete from object storage first (to prevent orphaned files)
      if (recording.fileUrl) {
        try {
          const objectStorageService = new ObjectStorageService();
          await objectStorageService.deleteObjectEntity(recording.fileUrl);
        } catch (storageError) {
          console.error('Failed to delete recording from storage:', storageError);
          // Continue with database deletion even if storage deletion fails
        }
      }

      await storage.deleteIssueRecording(recordingId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Issue Updates endpoints - weekly status updates for issues
  app.get("/api/issues/:issueId/updates", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      const updIssue = await storage.getIssue(issueId);
      if (!updIssue) return res.status(404).json({ error: "Issue not found" });
      if (!await checkIssueAccess(userId, updIssue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }
      const updates = await storage.getIssueUpdates(issueId);
      // Sanitize createdBy user object to remove sensitive fields
      const sanitized = updates.map(u => ({
        ...u,
        createdBy: u.createdBy ? { id: u.createdBy.id, name: u.createdBy.name, email: u.createdBy.email, photoUrl: u.createdBy.photoUrl } : null
      }));
      res.json(sanitized);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/issues/:issueId/updates/latest", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      const updIssue = await storage.getIssue(issueId);
      if (!updIssue) return res.status(404).json({ error: "Issue not found" });
      if (!await checkIssueAccess(userId, updIssue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }
      const update = await storage.getLatestIssueUpdate(issueId);
      if (!update) {
        return res.json(null);
      }
      res.json({
        ...update,
        createdBy: update.createdBy ? { id: update.createdBy.id, name: update.createdBy.name, email: update.createdBy.email, photoUrl: update.createdBy.photoUrl } : null
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/issues/:issueId/updates", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const { content, videoUrl, videoThumbnailUrl } = req.body;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Update content is required" });
      }

      // Verify issue exists
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check user access to issue (respects delegation)
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      const update = await storage.createIssueUpdate({
        issueId,
        content: content.trim(),
        videoUrl: videoUrl || null,
        videoThumbnailUrl: videoThumbnailUrl || null,
        createdById: userId,
      });

      res.status(201).json(update);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/issues/:issueId/updates/:updateId", requireAuth, async (req, res, next) => {
    try {
      const { issueId, updateId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;

      // Verify issue exists
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
      }

      // SECURITY: Check user access to issue (respects delegation)
      if (!await checkIssueAccess(userId, issue, userCompanyId)) {
        return res.status(403).json({ message: "Access denied." });
      }

      // For now, allow any team member to delete updates
      // Could restrict to only the creator if needed
      await storage.deleteIssueUpdate(updateId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Todo Files endpoints
  // Get upload URL for todo file
  app.post("/api/todos/:todoId/files/upload-url", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify todo exists and user has access
      const todo = await storage.getTodo(todoId);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }

      // SECURITY: Check user access to team before allowing file upload
      if (!await checkUserAccessToTeam(userId, todo.teamId, userCompanyId)) {
        return res.status(403).json({ message: "Access denied. You can only upload files to todos within your teams." });
      }

      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      next(error);
    }
  });

  // Save todo file metadata after upload
  app.post("/api/todos/:todoId/files", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify todo exists and user has access
      const todo = await storage.getTodo(todoId);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }

      // SECURITY: Check user access to team before saving file metadata
      if (!await checkUserAccessToTeam(userId, todo.teamId, userCompanyId)) {
        return res.status(403).json({ message: "Access denied. You can only save files to todos within your teams." });
      }

      const { fileUrl, fileName, fileSize, mimeType } = req.body;
      if (!fileUrl || !fileName || !fileSize || !mimeType) {
        return res.status(400).json({ error: "Missing required file information" });
      }

      const objectStorageService = new ObjectStorageService();
      
      // Set ACL policy for the file - private and owned by the user
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(fileUrl, {
        owner: userId,
        visibility: "private",
        aclRules: [], // Only owner can access
      });

      // Save file metadata to database
      const fileData = {
        todoId,
        fileName: fileName,
        originalFileName: fileName,
        fileSize: parseInt(fileSize),
        mimeType,
        objectPath,
        uploadedBy: userId,
      };

      const savedFile = await storage.createTodoFile(fileData);
      res.status(201).json(savedFile);
    } catch (error) {
      next(error);
    }
  });

  // Get todo files
  app.get("/api/todos/:todoId/files", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify todo exists and user has access
      const todo = await storage.getTodo(todoId);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }

      // SECURITY: Check user access to team before listing files
      if (!await checkUserAccessToTeam(userId, todo.teamId, userCompanyId)) {
        return res.status(403).json({ message: "Access denied. You can only view files for todos within your teams." });
      }

      const files = await storage.getTodoFiles(todoId);
      res.json(files);
    } catch (error) {
      next(error);
    }
  });

  // Get download URL for todo file
  app.get("/api/todos/:todoId/files/:fileId/download", requireAuth, async (req, res, next) => {
    try {
      const { todoId, fileId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify todo exists and user has access
      const todo = await storage.getTodo(todoId);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }

      // SECURITY: Check user access to team before generating download URL
      if (!await checkUserAccessToTeam(userId, todo.teamId, userCompanyId)) {
        return res.status(403).json({ message: "Access denied. You can only download files from todos within your teams." });
      }

      // Get file metadata
      const file = await storage.getTodoFile(fileId);
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }

      // SECURITY: Verify the file belongs to the requested todo
      if (file.todoId !== todoId) {
        return res.status(404).json({ error: "File not found" });
      }

      const objectStorageService = new ObjectStorageService();
      const downloadUrl = await objectStorageService.getSignedDownloadURL(file.objectPath);
      
      res.json({ downloadUrl });
    } catch (error) {
      next(error);
    }
  });

  // Delete todo file
  app.delete("/api/todos/:todoId/files/:fileId", requireAuth, async (req, res, next) => {
    try {
      const { todoId, fileId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify todo exists and user has access
      const todo = await storage.getTodo(todoId);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }

      // SECURITY: Check user access to team before deleting files
      if (!await checkUserAccessToTeam(userId, todo.teamId, userCompanyId)) {
        return res.status(403).json({ message: "Access denied. You can only delete files from todos within your teams." });
      }

      // Get file to verify ownership
      const file = await storage.getTodoFile(fileId);
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }

      // Only the file uploader can delete it
      if (file.uploadedBy !== userId) {
        return res.status(403).json({ error: "Only the file uploader can delete this file" });
      }

      const objectStorageService = new ObjectStorageService();
      
      // Delete from object storage first
      await objectStorageService.deleteObjectEntity(file.objectPath);
      
      // Then delete from database
      await storage.deleteTodoFile(fileId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // ========================================
  // Organizational Chart API Routes
  // ========================================
  
  // 1. GET /api/org-chart/seats - Get all seats for the current user's company
  app.get("/api/org-chart/seats", requireAuth, async (req, res, next) => {
    try {
      const userCompanyId = req.user!.companyId;
      
      let orgChartSeats = await storage.getOrgChartSeatsByCompany(userCompanyId);
      
      // If company has no org chart seats, create default "Visionary" and "Integrator" seats
      if (orgChartSeats.length === 0) {
        console.log(`Creating default org chart seats for company ${userCompanyId}`);
        
        // Create Visionary seat (top level, no parent)
        const visionarySeat = await storage.createOrgChartSeat({
          title: "Visionary",
          companyId: userCompanyId,
          parentSeatId: null,
          assignedUserId: null,
          sortOrder: 0,
        });
        
        // Create Integrator seat (under Visionary)
        const integratorSeat = await storage.createOrgChartSeat({
          title: "Integrator", 
          companyId: userCompanyId,
          parentSeatId: visionarySeat.id,
          assignedUserId: null,
          sortOrder: 1,
        });
        
        // Fetch updated seats to return
        orgChartSeats = await storage.getOrgChartSeatsByCompany(userCompanyId);
      }
      
      res.json(orgChartSeats);
    } catch (error) {
      next(error);
    }
  });

  // 2. GET /api/org-chart/:companyId - Get all seats for a company
  app.get("/api/org-chart/:companyId", requireAuth, async (req, res, next) => {
    try {
      const { companyId } = req.params;
      const userId = req.user!.id;
      
      // Verify user has access to this company
      const userCompanies = await storage.getUserCompanies(userId);
      const hasAccess = userCompanies.some(company => company.id === companyId);
      
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this company" });
      }
      
      let orgChartSeats = await storage.getOrgChartSeatsByCompany(companyId);
      
      // If company has no org chart seats, create default "Visionary" and "Integrator" seats
      if (orgChartSeats.length === 0) {
        console.log(`Creating default org chart seats for company ${companyId}`);
        
        // Create Visionary seat (top level, no parent)
        const visionarySeat = await storage.createOrgChartSeat({
          title: "Visionary",
          companyId,
          parentSeatId: null,
          assignedUserId: null,
          sortOrder: 0,
        });
        
        // Create Integrator seat (under Visionary)
        const integratorSeat = await storage.createOrgChartSeat({
          title: "Integrator", 
          companyId,
          parentSeatId: visionarySeat.id,
          assignedUserId: null,
          sortOrder: 1,
        });
        
        // Fetch updated seats to return
        orgChartSeats = await storage.getOrgChartSeatsByCompany(companyId);
      }
      
      res.json(orgChartSeats);
    } catch (error) {
      next(error);
    }
  });

  // 2. POST /api/org-chart/seats - Create a new seat
  app.post("/api/org-chart/seats", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Validate input data
      const validatedData = insertOrgChartSeatSchema.parse({
        ...req.body,
        companyId: userCompanyId, // Ensure seat is created in user's company
      });
      
      // If parentSeatId is provided, verify it belongs to the same company
      if (validatedData.parentSeatId) {
        const parentSeat = await storage.getOrgChartSeat(validatedData.parentSeatId);
        if (!parentSeat || parentSeat.companyId !== userCompanyId) {
          return res.status(400).json({ message: "Invalid parent seat" });
        }
      }
      
      // If assignedUserId is provided, verify user belongs to same company
      if (validatedData.assignedUserId) {
        const assignedUser = await storage.getUser(validatedData.assignedUserId);
        if (!assignedUser || assignedUser.companyId !== userCompanyId) {
          return res.status(400).json({ message: "Cannot assign user from different company" });
        }
      }
      
      const seat = await storage.createOrgChartSeat(validatedData);
      res.status(201).json(seat);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid input data", errors: error.errors });
      }
      next(error);
    }
  });

  // 3. PATCH /api/org-chart/seats/:seatId - Update seat details
  app.patch("/api/org-chart/seats/:seatId", requireAuth, async (req, res, next) => {
    try {
      const { seatId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify seat exists and user has access
      const existingSeat = await storage.getOrgChartSeat(seatId);
      if (!existingSeat) {
        return res.status(404).json({ message: "Seat not found" });
      }
      
      if (existingSeat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this seat" });
      }
      
      // Validate input data using Zod schema
      const validatedUpdates = updateOrgChartSeatSchema.parse(req.body);
      
      // If parentSeatId is being updated, verify it belongs to the same company
      if (validatedUpdates.parentSeatId) {
        if (validatedUpdates.parentSeatId === seatId) {
          return res.status(400).json({ message: "Seat cannot be its own parent" });
        }
        const parentSeat = await storage.getOrgChartSeat(validatedUpdates.parentSeatId);
        if (!parentSeat || parentSeat.companyId !== userCompanyId) {
          return res.status(400).json({ message: "Invalid parent seat" });
        }
      }
      
      // If assignedUserId is being updated, verify user belongs to same company
      if (validatedUpdates.assignedUserId) {
        const assignedUser = await storage.getUser(validatedUpdates.assignedUserId);
        if (!assignedUser || assignedUser.companyId !== userCompanyId) {
          return res.status(400).json({ message: "Cannot assign user from different company" });
        }
      }
      
      const updatedSeat = await storage.updateOrgChartSeat(seatId, validatedUpdates);
      res.json(updatedSeat);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid input data", errors: error.errors });
      }
      next(error);
    }
  });

  // 4. DELETE /api/org-chart/seats/:seatId - Delete a seat and all its child seats
  app.delete("/api/org-chart/seats/:seatId", requireAuth, async (req, res, next) => {
    try {
      const { seatId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify seat exists and user has access
      const existingSeat = await storage.getOrgChartSeat(seatId);
      if (!existingSeat) {
        return res.status(404).json({ message: "Seat not found" });
      }
      
      if (existingSeat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this seat" });
      }
      
      // Delete seat and all its child seats (cascade delete)
      await storage.deleteOrgChartSeatWithChildren(seatId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // 5. POST /api/org-chart/seats/:seatId/roles - Add a new role/responsibility to a seat
  app.post("/api/org-chart/seats/:seatId/roles", requireAuth, async (req, res, next) => {
    try {
      const { seatId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify seat exists and user has access
      const existingSeat = await storage.getOrgChartSeat(seatId);
      if (!existingSeat) {
        return res.status(404).json({ message: "Seat not found" });
      }
      
      if (existingSeat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this seat" });
      }
      
      // Validate input data
      const validatedData = insertOrgChartRoleSchema.parse({
        ...req.body,
        seatId, // Ensure role is created for the correct seat
      });
      
      const role = await storage.createOrgChartRole(validatedData);
      res.status(201).json(role);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid input data", errors: error.errors });
      }
      next(error);
    }
  });

  // 6. PATCH /api/org-chart/roles/:roleId - Update a role/responsibility
  app.patch("/api/org-chart/roles/:roleId", requireAuth, async (req, res, next) => {
    try {
      const { roleId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify role exists and user has access
      const existingRole = await storage.getOrgChartRole(roleId);
      if (!existingRole) {
        return res.status(404).json({ message: "Role not found" });
      }
      
      // Get the seat to verify company access
      const seat = await storage.getOrgChartSeat(existingRole.seatId);
      if (!seat || seat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this role" });
      }
      
      // Validate input data using Zod schema
      const validatedUpdates = updateOrgChartRoleSchema.parse(req.body);
      
      if (Object.keys(validatedUpdates).length === 0) {
        return res.status(400).json({ message: "No valid updates provided" });
      }
      
      const updatedRole = await storage.updateOrgChartRole(roleId, validatedUpdates);
      res.json(updatedRole);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid input data", errors: error.errors });
      }
      next(error);
    }
  });

  // 7. DELETE /api/org-chart/roles/:roleId - Delete a role/responsibility
  app.delete("/api/org-chart/roles/:roleId", requireAuth, async (req, res, next) => {
    try {
      const { roleId } = req.params;
      const userId = req.user!.id;
      const userCompanyId = req.user!.companyId;
      
      // Verify role exists and user has access
      const existingRole = await storage.getOrgChartRole(roleId);
      if (!existingRole) {
        return res.status(404).json({ message: "Role not found" });
      }
      
      // Get the seat to verify company access
      const seat = await storage.getOrgChartSeat(existingRole.seatId);
      if (!seat || seat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this role" });
      }
      
      await storage.deleteOrgChartRole(roleId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // 8. GET /api/org-chart/seats/:seatId/assignments - Get all user assignments for a seat
  app.get("/api/org-chart/seats/:seatId/assignments", requireAuth, async (req, res, next) => {
    try {
      const { seatId } = req.params;
      const userCompanyId = req.user!.companyId;
      
      const existingSeat = await storage.getOrgChartSeat(seatId);
      if (!existingSeat) {
        return res.status(404).json({ message: "Seat not found" });
      }
      
      if (existingSeat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this seat" });
      }
      
      const assignments = await storage.getSeatAssignments(seatId);
      res.json(assignments);
    } catch (error) {
      next(error);
    }
  });

  // 9. PUT /api/org-chart/seats/:seatId/assignments - Set all user assignments for a seat
  app.put("/api/org-chart/seats/:seatId/assignments", requireAuth, async (req, res, next) => {
    try {
      const { seatId } = req.params;
      const userCompanyId = req.user!.companyId;
      const { userIds } = req.body;
      
      if (!Array.isArray(userIds)) {
        return res.status(400).json({ message: "userIds must be an array" });
      }
      
      const existingSeat = await storage.getOrgChartSeat(seatId);
      if (!existingSeat) {
        return res.status(404).json({ message: "Seat not found" });
      }
      
      if (existingSeat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this seat" });
      }
      
      // Validate that all user IDs belong to the same company
      if (userIds.length > 0) {
        const companyUsers = await storage.getCompanyUsers(userCompanyId);
        const companyUserIds = new Set(companyUsers.map(u => u.id));
        const invalidUserIds = userIds.filter((id: string) => !companyUserIds.has(id));
        if (invalidUserIds.length > 0) {
          return res.status(400).json({ message: "One or more user IDs are invalid or do not belong to this company" });
        }
      }
      
      await storage.setSeatAssignments(seatId, userIds);
      const assignments = await storage.getSeatAssignments(seatId);
      res.json(assignments);
    } catch (error) {
      next(error);
    }
  });

  // 10. POST /api/org-chart/seats/:seatId/assignments - Add a user to a seat
  app.post("/api/org-chart/seats/:seatId/assignments", requireAuth, async (req, res, next) => {
    try {
      const { seatId } = req.params;
      const userCompanyId = req.user!.companyId;
      const { userId, isPrimary } = req.body;
      
      if (!userId) {
        return res.status(400).json({ message: "userId is required" });
      }
      
      const existingSeat = await storage.getOrgChartSeat(seatId);
      if (!existingSeat) {
        return res.status(404).json({ message: "Seat not found" });
      }
      
      if (existingSeat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this seat" });
      }
      
      // Validate that user belongs to the same company
      const companyUsers = await storage.getCompanyUsers(userCompanyId);
      const userBelongsToCompany = companyUsers.some(u => u.id === userId);
      if (!userBelongsToCompany) {
        return res.status(400).json({ message: "User does not belong to this company" });
      }
      
      const assignment = await storage.addSeatAssignment(seatId, userId, isPrimary || false);
      res.status(201).json(assignment);
    } catch (error) {
      next(error);
    }
  });

  // 11. DELETE /api/org-chart/seats/:seatId/assignments/:userId - Remove a user from a seat
  app.delete("/api/org-chart/seats/:seatId/assignments/:userId", requireAuth, async (req, res, next) => {
    try {
      const { seatId, userId } = req.params;
      const userCompanyId = req.user!.companyId;
      
      const existingSeat = await storage.getOrgChartSeat(seatId);
      if (!existingSeat) {
        return res.status(404).json({ message: "Seat not found" });
      }
      
      if (existingSeat.companyId !== userCompanyId) {
        return res.status(403).json({ message: "Access denied to this seat" });
      }
      
      await storage.removeSeatAssignment(seatId, userId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // ========================================
  // Accountability Chart Drafts API Routes
  // ========================================

  // Get all drafts the current user can access (created by them or shared with them)
  app.get("/api/accountability-drafts", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      const drafts = await storage.getAccountabilityChartDrafts(companyId, userId);
      res.json(drafts);
    } catch (error) {
      next(error);
    }
  });

  // Get a single draft by ID (only if user is creator or has been shared with)
  app.get("/api/accountability-drafts/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { hasAccess } = await storage.canUserAccessDraft(id, userId);
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      res.json(draft);
    } catch (error) {
      next(error);
    }
  });

  // Create a new draft
  app.post("/api/accountability-drafts", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      const { name, description, copyFromLive } = req.body;
      
      if (!name) {
        return res.status(400).json({ message: "Name is required" });
      }
      
      let draft;
      if (copyFromLive) {
        // Copy from live chart
        draft = await storage.copyLiveChartToDraft(companyId, name, userId);
      } else {
        // Create empty draft
        draft = await storage.createAccountabilityChartDraft({
          companyId,
          name,
          description,
          createdById: userId,
          status: 'draft'
        });
      }
      
      res.status(201).json(draft);
    } catch (error) {
      next(error);
    }
  });

  // Update a draft (owner or shared users with 'edit' permission)
  app.patch("/api/accountability-drafts/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { hasAccess, permission } = await storage.canUserAccessDraft(id, userId);
      if (!hasAccess || (permission !== 'owner' && permission !== 'edit')) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const updated = await storage.updateAccountabilityChartDraft(id, req.body);
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // Delete a draft (only the creator can delete)
  app.delete("/api/accountability-drafts/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (draft.createdById !== userId) {
        return res.status(403).json({ message: "Only the draft creator can delete it" });
      }
      
      await storage.deleteAccountabilityChartDraft(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Publish a draft (only the creator can publish)
  app.post("/api/accountability-drafts/:id/publish", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (draft.createdById !== userId) {
        return res.status(403).json({ message: "Only the draft creator can publish it" });
      }
      
      await storage.publishDraft(id, companyId);
      res.json({ message: "Draft published successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Generate/toggle share link for a draft (only the creator can manage sharing)
  app.post("/api/accountability-drafts/:id/share", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      const { permission } = req.body; // 'view' or 'edit' or null to remove sharing
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (draft.createdById !== userId) {
        return res.status(403).json({ message: "Only the draft creator can manage sharing" });
      }
      
      let shareToken = draft.shareToken;
      if (permission && !shareToken) {
        // Generate new share token
        shareToken = randomBytes(32).toString('hex');
      } else if (!permission) {
        // Remove sharing
        shareToken = null;
      }
      
      const updated = await storage.updateAccountabilityChartDraft(id, {
        shareToken,
        sharePermission: permission || null
      });
      
      res.json({
        shareToken: updated.shareToken,
        sharePermission: updated.sharePermission,
        shareUrl: updated.shareToken ? `/share/accountability/${updated.shareToken}` : null
      });
    } catch (error) {
      next(error);
    }
  });

  // Get all drafts shared with the current user
  app.get("/api/accountability-drafts/shared-with-me", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const drafts = await storage.getDraftsSharedWithUser(userId);
      res.json(drafts);
    } catch (error) {
      next(error);
    }
  });

  // Get all users a draft is shared with (only the creator can see shares)
  app.get("/api/accountability-drafts/:id/user-shares", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (draft.createdById !== userId) {
        return res.status(403).json({ message: "Only the draft creator can manage sharing" });
      }
      
      const shares = await storage.getDraftShares(id);
      res.json(shares);
    } catch (error) {
      next(error);
    }
  });

  // Share a draft with internal users (only the creator can share)
  app.post("/api/accountability-drafts/:id/user-shares", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const sharedById = req.user!.id;
      const { userIds, permission = 'view' } = req.body;
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (draft.createdById !== sharedById) {
        return res.status(403).json({ message: "Only the draft creator can share it" });
      }
      
      // Validate all target users belong to the same company
      const companyUsers = await storage.getCompanyUsers(companyId);
      const companyUserIds = companyUsers.map(u => u.id);
      const invalidUsers = userIds.filter((userId: string) => !companyUserIds.includes(userId));
      if (invalidUsers.length > 0) {
        return res.status(400).json({ message: "Cannot share with users outside your organization" });
      }
      
      // Share with each user
      const shares = await Promise.all(
        userIds.map((userId: string) => 
          storage.shareDraftWithUser(id, userId, sharedById, permission)
        )
      );
      
      res.status(201).json(shares);
    } catch (error) {
      next(error);
    }
  });

  // Remove a user's share access to a draft (only the creator can revoke)
  app.delete("/api/accountability-drafts/:id/user-shares/:userId", requireAuth, async (req, res, next) => {
    try {
      const { id, userId } = req.params;
      const companyId = req.user!.companyId;
      const currentUserId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (draft.createdById !== currentUserId) {
        return res.status(403).json({ message: "Only the draft creator can manage sharing" });
      }
      
      await storage.unshareDraftWithUser(id, userId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Update a user's share permission (only the creator can update)
  app.patch("/api/accountability-drafts/:id/user-shares/:userId", requireAuth, async (req, res, next) => {
    try {
      const { id, userId } = req.params;
      const companyId = req.user!.companyId;
      const currentUserId = req.user!.id;
      const { permission } = req.body;
      
      const draft = await storage.getAccountabilityChartDraft(id);
      if (!draft) {
        return res.status(404).json({ message: "Draft not found" });
      }
      
      if (draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      if (draft.createdById !== currentUserId) {
        return res.status(403).json({ message: "Only the draft creator can manage sharing" });
      }
      
      const updated = await storage.updateDraftSharePermission(id, userId, permission);
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // Draft seat operations
  app.post("/api/accountability-drafts/:draftId/seats", requireAuth, async (req, res, next) => {
    try {
      const { draftId } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(draftId);
      if (!draft || draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { hasAccess, permission } = await storage.canUserAccessDraft(draftId, userId);
      if (!hasAccess || (permission !== 'owner' && permission !== 'edit')) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const seat = await storage.createDraftSeat({
        draftId,
        ...req.body
      });
      res.status(201).json(seat);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/accountability-drafts/:draftId/seats/:seatId", requireAuth, async (req, res, next) => {
    try {
      const { draftId, seatId } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(draftId);
      if (!draft || draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { hasAccess, permission } = await storage.canUserAccessDraft(draftId, userId);
      if (!hasAccess || (permission !== 'owner' && permission !== 'edit')) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const seat = await storage.updateDraftSeat(seatId, req.body);
      res.json(seat);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/accountability-drafts/:draftId/seats/:seatId", requireAuth, async (req, res, next) => {
    try {
      const { draftId, seatId } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(draftId);
      if (!draft || draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { hasAccess, permission } = await storage.canUserAccessDraft(draftId, userId);
      if (!hasAccess || (permission !== 'owner' && permission !== 'edit')) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteDraftSeat(seatId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Draft role operations
  app.post("/api/accountability-drafts/:draftId/seats/:seatId/roles", requireAuth, async (req, res, next) => {
    try {
      const { draftId, seatId } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(draftId);
      if (!draft || draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { hasAccess, permission } = await storage.canUserAccessDraft(draftId, userId);
      if (!hasAccess || (permission !== 'owner' && permission !== 'edit')) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const role = await storage.createDraftRole({
        seatId,
        ...req.body
      });
      res.status(201).json(role);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/accountability-drafts/:draftId/roles/:roleId", requireAuth, async (req, res, next) => {
    try {
      const { draftId, roleId } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(draftId);
      if (!draft || draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { hasAccess, permission } = await storage.canUserAccessDraft(draftId, userId);
      if (!hasAccess || (permission !== 'owner' && permission !== 'edit')) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const role = await storage.updateDraftRole(roleId, req.body);
      res.json(role);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/accountability-drafts/:draftId/roles/:roleId", requireAuth, async (req, res, next) => {
    try {
      const { draftId, roleId } = req.params;
      const companyId = req.user!.companyId;
      const userId = req.user!.id;
      
      const draft = await storage.getAccountabilityChartDraft(draftId);
      if (!draft || draft.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const { hasAccess, permission } = await storage.canUserAccessDraft(draftId, userId);
      if (!hasAccess || (permission !== 'owner' && permission !== 'edit')) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteDraftRole(roleId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Public shared draft view (no auth required)
  app.get("/api/shared/accountability/:token", async (req, res, next) => {
    try {
      const { token } = req.params;
      
      const draft = await storage.getAccountabilityChartDraftByToken(token);
      if (!draft) {
        return res.status(404).json({ message: "Shared draft not found" });
      }
      
      res.json({
        draft,
        permission: draft.sharePermission
      });
    } catch (error) {
      next(error);
    }
  });

  // ========================================
  // Vision Map API Routes
  // ========================================
  
  // Get all vision maps for a company (with optional team filtering)
  app.get("/api/vision-maps", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const { teamId } = req.query;
      
      // Verify user has access to the team if specified
      if (teamId && typeof teamId === 'string') {
        const hasAccess = await checkUserAccessToTeam(userId, teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      const visionMaps = await storage.getVisionMaps(
        companyId, 
        typeof teamId === 'string' ? teamId : undefined
      );
      res.json(visionMaps);
    } catch (error) {
      next(error);
    }
  });

  // Get vision map by ID with full details (annuals, quarterlies, goals)
  app.get("/api/vision-maps/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      const visionMap = await storage.getVisionMapById(id);
      if (!visionMap) {
        return res.status(404).json({ message: "Vision map not found" });
      }
      
      // Verify user has access to this vision map
      if (visionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied to this vision map" });
      }
      
      // If vision map is team-specific, verify team access
      if (visionMap.teamId) {
        const hasAccess = await checkUserAccessToTeam(userId, visionMap.teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      const visionMapWithDetails = await storage.getVisionMapWithDetails(id);
      res.json(visionMapWithDetails);
    } catch (error) {
      next(error);
    }
  });

  // Create new vision map
  app.post("/api/vision-maps", requireAuth, async (req, res, next) => {
    try {
      console.log('📍 Creating vision map, body:', JSON.stringify(req.body));
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Validate input data
      const validatedData = insertVisionMapSchema.parse(req.body);
      console.log('✅ Validated vision map data:', JSON.stringify(validatedData));
      
      // Add server-side fields
      const dataWithServerFields = {
        ...validatedData,
        companyId,
        ownerId: userId
      };
      
      // If teamId is specified, verify user has access
      if (validatedData.teamId) {
        const hasAccess = await checkUserAccessToTeam(userId, validatedData.teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      const visionMap = await storage.createVisionMap(dataWithServerFields);
      res.status(201).json(visionMap);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid vision map data", errors: error.errors });
      }
      next(error);
    }
  });

  // Update vision map
  app.patch("/api/vision-maps/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      const existingVisionMap = await storage.getVisionMapById(id);
      if (!existingVisionMap) {
        return res.status(404).json({ message: "Vision map not found" });
      }
      
      // Verify user has access to this vision map
      if (existingVisionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied to this vision map" });
      }
      
      // If vision map is team-specific, verify team access
      if (existingVisionMap.teamId) {
        const hasAccess = await checkUserAccessToTeam(userId, existingVisionMap.teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      const updates = req.body;
      const updatedVisionMap = await storage.updateVisionMap(id, updates);
      res.json(updatedVisionMap);
    } catch (error) {
      next(error);
    }
  });

  // Delete vision map
  app.delete("/api/vision-maps/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      const existingVisionMap = await storage.getVisionMapById(id);
      if (!existingVisionMap) {
        return res.status(404).json({ message: "Vision map not found" });
      }
      
      // Verify user has access to this vision map
      if (existingVisionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied to this vision map" });
      }
      
      // If vision map is team-specific, verify team access
      if (existingVisionMap.teamId) {
        const hasAccess = await checkUserAccessToTeam(userId, existingVisionMap.teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      await storage.deleteVisionMap(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Update annual data (MRR targets, big rocks)
  app.patch("/api/vision-maps/annuals/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Get the annual and verify access through vision map
      const annualWithVisionMap = await db
        .select({
          annual: visionAnnuals,
          visionMap: visionMaps
        })
        .from(visionAnnuals)
        .innerJoin(visionMaps, eq(visionAnnuals.visionMapId, visionMaps.id))
        .where(eq(visionAnnuals.id, id));
      
      if (!annualWithVisionMap.length) {
        return res.status(404).json({ message: "Annual plan not found" });
      }
      
      const { visionMap } = annualWithVisionMap[0];
      
      // Verify user has access to this vision map
      if (visionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied to this annual plan" });
      }
      
      // If vision map is team-specific, verify team access
      if (visionMap.teamId) {
        const hasAccess = await checkUserAccessToTeam(userId, visionMap.teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      const updates = req.body;
      const updatedAnnual = await storage.updateVisionAnnual(id, updates);
      res.json(updatedAnnual);
    } catch (error) {
      next(error);
    }
  });

  // Update quarterly data (theme, objectives)
  app.patch("/api/vision-maps/quarterlies/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Get the quarterly and verify access through vision map
      const quarterlyWithVisionMap = await db
        .select({
          quarterly: visionQuarterlies,
          annual: visionAnnuals,
          visionMap: visionMaps
        })
        .from(visionQuarterlies)
        .innerJoin(visionAnnuals, eq(visionQuarterlies.visionAnnualId, visionAnnuals.id))
        .innerJoin(visionMaps, eq(visionAnnuals.visionMapId, visionMaps.id))
        .where(eq(visionQuarterlies.id, id));
      
      if (!quarterlyWithVisionMap.length) {
        return res.status(404).json({ message: "Quarterly plan not found" });
      }
      
      const { visionMap } = quarterlyWithVisionMap[0];
      
      // Verify user has access to this vision map
      if (visionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied to this quarterly plan" });
      }
      
      // If vision map is team-specific, verify team access
      if (visionMap.teamId) {
        const hasAccess = await checkUserAccessToTeam(userId, visionMap.teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      const updates = req.body;
      const updatedQuarterly = await storage.updateVisionQuarterly(id, updates);
      res.json(updatedQuarterly);
    } catch (error) {
      next(error);
    }
  });

  // Update goal slot assignments (drag and drop goals)
  app.patch("/api/vision-maps/goal-slots/annual/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { goalId } = req.body;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Get the goal slot and verify access through vision map
      const slotWithVisionMap = await db
        .select({
          slot: visionAnnualGoalSlots,
          annual: visionAnnuals,
          visionMap: visionMaps
        })
        .from(visionAnnualGoalSlots)
        .innerJoin(visionAnnuals, eq(visionAnnualGoalSlots.visionAnnualId, visionAnnuals.id))
        .innerJoin(visionMaps, eq(visionAnnuals.visionMapId, visionMaps.id))
        .where(eq(visionAnnualGoalSlots.id, id));
      
      if (!slotWithVisionMap.length) {
        return res.status(404).json({ message: "Goal slot not found" });
      }
      
      const { visionMap } = slotWithVisionMap[0];
      
      // Verify user has access to this vision map
      if (visionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied to this goal slot" });
      }
      
      // If vision map is team-specific, verify team access
      if (visionMap.teamId) {
        const hasAccess = await checkUserAccessToTeam(userId, visionMap.teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      // If assigning a goal, verify user has access to that goal
      if (goalId) {
        const goal = await storage.getGoal(goalId);
        if (!goal) {
          return res.status(404).json({ message: "Goal not found" });
        }
        
        // Verify goal belongs to same company through team access
        const goalTeams = await storage.getGoalTeams(goalId);
        const accessList = await Promise.all(goalTeams.map(team => 
          checkUserAccessToTeam(userId, team.id, companyId)
        ));
        const hasGoalAccess = accessList.some(Boolean);
        
        if (!hasGoalAccess) {
          return res.status(403).json({ message: "Access denied to this goal" });
        }
      }
      
      const updatedSlot = await storage.updateVisionAnnualGoalSlot(id, goalId);
      res.json(updatedSlot);
    } catch (error) {
      next(error);
    }
  });

  // Update quarterly goal slot assignments
  app.patch("/api/vision-maps/goal-slots/quarterly/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { goalId } = req.body;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Get the goal slot and verify access through vision map
      const slotWithVisionMap = await db
        .select({
          slot: visionQuarterlyGoalSlots,
          quarterly: visionQuarterlies,
          annual: visionAnnuals,
          visionMap: visionMaps
        })
        .from(visionQuarterlyGoalSlots)
        .innerJoin(visionQuarterlies, eq(visionQuarterlyGoalSlots.visionQuarterlyId, visionQuarterlies.id))
        .innerJoin(visionAnnuals, eq(visionQuarterlies.visionAnnualId, visionAnnuals.id))
        .innerJoin(visionMaps, eq(visionAnnuals.visionMapId, visionMaps.id))
        .where(eq(visionQuarterlyGoalSlots.id, id));
      
      if (!slotWithVisionMap.length) {
        return res.status(404).json({ message: "Goal slot not found" });
      }
      
      const { visionMap } = slotWithVisionMap[0];
      
      // Verify user has access to this vision map
      if (visionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied to this goal slot" });
      }
      
      // If vision map is team-specific, verify team access
      if (visionMap.teamId) {
        const hasAccess = await checkUserAccessToTeam(userId, visionMap.teamId, companyId);
        if (!hasAccess) {
          return res.status(403).json({ message: "Access denied to this team" });
        }
      }
      
      // If assigning a goal, verify user has access to that goal
      if (goalId) {
        const goal = await storage.getGoal(goalId);
        if (!goal) {
          return res.status(404).json({ message: "Goal not found" });
        }
        
        // Verify goal belongs to same company through team access
        const goalTeams = await storage.getGoalTeams(goalId);
        const accessList = await Promise.all(goalTeams.map(team => 
          checkUserAccessToTeam(userId, team.id, companyId)
        ));
        const hasGoalAccess = accessList.some(Boolean);
        
        if (!hasGoalAccess) {
          return res.status(403).json({ message: "Access denied to this goal" });
        }
      }
      
      const updatedSlot = await storage.updateVisionQuarterlyGoalSlot(id, goalId);
      res.json(updatedSlot);
    } catch (error) {
      next(error);
    }
  });

  // Get quarterly goals by date range (for auto-population)
  app.get("/api/vision-maps/quarterly-goals/:year", requireAuth, async (req, res, next) => {
    try {
      const { year } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      const yearNum = parseInt(year);
      if (isNaN(yearNum)) {
        return res.status(400).json({ message: "Invalid year parameter" });
      }
      
      const quarterlyGoals = await storage.getQuarterlyGoalsByDateRange(companyId, yearNum);
      res.json(quarterlyGoals);
    } catch (error) {
      next(error);
    }
  });

  // ========================================
  // Annual Goals API Routes
  // ========================================

  // Create an annual goal for a vision map annual period
  app.post("/api/vision-maps/annuals/:annualId/goals", requireAuth, async (req, res, next) => {
    try {
      const { annualId } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const { title, description, teamId } = req.body;
      
      if (!title || typeof title !== 'string' || title.trim() === '') {
        return res.status(400).json({ message: "Title is required" });
      }
      
      // Verify access to the annual period
      const annualWithVisionMap = await db
        .select({
          annual: visionAnnuals,
          visionMap: visionMaps
        })
        .from(visionAnnuals)
        .innerJoin(visionMaps, eq(visionAnnuals.visionMapId, visionMaps.id))
        .where(eq(visionAnnuals.id, annualId));
      
      if (!annualWithVisionMap.length) {
        return res.status(404).json({ message: "Annual period not found" });
      }
      
      const { visionMap, annual } = annualWithVisionMap[0];
      
      if (visionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Calculate start and end dates based on the annual period year
      const year = annual.year || new Date().getFullYear();
      const startDate = new Date(year, 0, 1); // Jan 1st
      const dueDate = new Date(year, 11, 31); // Dec 31st
      
      // Create the annual goal
      const goal = await storage.createGoal({
        title: title.trim(),
        description: description || null,
        teamId: teamId || null,
        assigneeId: userId,
        status: 'on_track',
        priority: 'company',
        timeframe: 'annual',
        visionAnnualId: annualId,
        startDate,
        dueDate,
      });
      
      // Link to team if specified
      if (teamId) {
        await storage.addTeamToGoal(goal.id, teamId);
      }
      
      res.status(201).json(goal);
    } catch (error) {
      next(error);
    }
  });

  // Get annual goals for a vision annual period
  app.get("/api/vision-maps/annuals/:annualId/goals", requireAuth, async (req, res, next) => {
    try {
      const { annualId } = req.params;
      const companyId = req.user!.companyId;
      
      // Verify access to the annual period
      const annualWithVisionMap = await db
        .select({
          annual: visionAnnuals,
          visionMap: visionMaps
        })
        .from(visionAnnuals)
        .innerJoin(visionMaps, eq(visionAnnuals.visionMapId, visionMaps.id))
        .where(eq(visionAnnuals.id, annualId));
      
      if (!annualWithVisionMap.length) {
        return res.status(404).json({ message: "Annual period not found" });
      }
      
      if (annualWithVisionMap[0].visionMap.companyId !== companyId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Get all goals linked to this annual period
      const annualGoals = await db
        .select()
        .from(goals)
        .where(and(
          eq(goals.visionAnnualId, annualId),
          eq(goals.timeframe, 'annual'),
          eq(goals.archived, false)
        ))
        .orderBy(goals.createdAt);
      
      res.json(annualGoals);
    } catch (error) {
      next(error);
    }
  });

  // Update a goal's parent annual goal (for linking quarterly to annual)
  app.patch("/api/goals/:goalId/parent", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const { parentGoalId } = req.body;
      const companyId = req.user!.companyId;
      
      // Verify the goal exists and user has access
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ message: "Goal not found" });
      }
      
      // If setting a parent, verify the parent goal exists and is an annual goal
      if (parentGoalId) {
        const parentGoal = await storage.getGoal(parentGoalId);
        if (!parentGoal) {
          return res.status(404).json({ message: "Parent goal not found" });
        }
        if (parentGoal.timeframe !== 'annual') {
          return res.status(400).json({ message: "Parent goal must be an annual goal" });
        }
      }
      
      // Update the goal's parent
      const updatedGoal = await db
        .update(goals)
        .set({ parentGoalId: parentGoalId || null })
        .where(eq(goals.id, goalId))
        .returning();
      
      res.json(updatedGoal[0]);
    } catch (error) {
      next(error);
    }
  });

  // Get child goals (quarterly goals linked to an annual goal)
  app.get("/api/goals/:goalId/children", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      
      const childGoals = await db
        .select()
        .from(goals)
        .where(and(
          eq(goals.parentGoalId, goalId),
          eq(goals.archived, false)
        ))
        .orderBy(goals.createdAt);
      
      res.json(childGoals);
    } catch (error) {
      next(error);
    }
  });

  // ========================================
  // Process Mapper API Routes
  // ========================================

  // Get process maps for a team (or all teams if teamId is "ALL")
  app.get("/api/teams/:teamId/process-maps", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const companyId = req.user!.companyId;
      
      // If "ALL" teams selected, return all process maps for the company
      if (teamId === "ALL") {
        const processMaps = await storage.getAllProcessMapsByCompany(companyId);
        return res.json(processMaps);
      }
      
      const processMaps = await storage.getProcessMaps(teamId, companyId);
      res.json(processMaps);
    } catch (error) {
      next(error);
    }
  });

  // Get single process map with stages
  app.get("/api/process-maps/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      
      const processMap = await storage.getProcessMapById(id, companyId);
      
      if (!processMap) {
        return res.status(404).json({ message: "Process map not found" });
      }
      
      res.json(processMap);
    } catch (error) {
      next(error);
    }
  });

  // Record a view for a process map
  app.post("/api/process-maps/:id/view", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify the process map exists and belongs to the company
      const processMap = await storage.getProcessMapById(id, companyId);
      if (!processMap) {
        return res.status(404).json({ message: "Process map not found" });
      }
      
      await storage.recordProcessMapView(id, userId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Get view statistics for process maps
  app.get("/api/process-maps/view-stats", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const stats = await storage.getProcessMapViewStats(companyId);
      res.json(stats);
    } catch (error) {
      next(error);
    }
  });

  // Get view history for a specific process map
  app.get("/api/process-maps/:id/views", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      
      // Verify the process map exists and belongs to the company
      const processMap = await storage.getProcessMapById(id, companyId);
      if (!processMap) {
        return res.status(404).json({ message: "Process map not found" });
      }
      
      const views = await storage.getProcessMapViews(id);
      res.json(views);
    } catch (error) {
      next(error);
    }
  });

  // Create process map
  app.post("/api/process-maps", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const { teamIds, ...processMapData } = req.body;
      const validatedData = insertProcessMapSchema.parse(processMapData);
      
      // Validate teamIds if provided
      if (teamIds && Array.isArray(teamIds) && teamIds.length > 0) {
        const userTeams = await storage.getTeamsByCompany(companyId, req.user!.id);
        const validTeamIds = new Set(userTeams.map(t => t.id));
        const invalidTeams = teamIds.filter(id => !validTeamIds.has(id));
        
        if (invalidTeams.length > 0) {
          return res.status(403).json({ message: "Some teams do not belong to your company" });
        }
      }
      
      const processMap = await storage.createProcessMap(validatedData, companyId);
      
      // Create team associations if teamIds provided
      if (teamIds && Array.isArray(teamIds) && teamIds.length > 0) {
        for (const teamId of teamIds) {
          await storage.createProcessMapTeamAssociation(processMap.id, teamId);
        }
      }
      
      res.status(201).json(processMap);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid process map data", errors: error.errors });
      }
      next(error);
    }
  });

  // Update process map
  app.patch("/api/process-maps/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const updates = req.body;
      
      const processMap = await storage.updateProcessMap(id, updates, companyId);
      res.json(processMap);
    } catch (error) {
      next(error);
    }
  });

  // Update process map team associations
  app.put("/api/process-maps/:id/teams", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const { teamIds } = req.body;

      // Validate teamIds is an array
      if (!Array.isArray(teamIds)) {
        return res.status(400).json({ message: "teamIds must be an array" });
      }

      // Validate each teamId is a string
      if (teamIds.some(id => typeof id !== 'string')) {
        return res.status(400).json({ message: "All teamIds must be strings" });
      }

      // Verify all teams belong to the user's company
      if (teamIds.length > 0) {
        const userTeams = await storage.getTeamsByCompany(companyId, req.user!.id);
        const validTeamIds = new Set(userTeams.map(t => t.id));
        const invalidTeams = teamIds.filter(id => !validTeamIds.has(id));
        
        if (invalidTeams.length > 0) {
          return res.status(403).json({ message: "Some teams do not belong to your company" });
        }
      }

      // Update team associations atomically
      await storage.updateProcessMapTeams(id, teamIds, companyId);
      
      // Return updated process map with teams
      const processMap = await storage.getProcessMapById(id, companyId);
      
      if (!processMap) {
        return res.status(404).json({ message: "Process map not found" });
      }
      
      res.json(processMap);
    } catch (error) {
      next(error);
    }
  });

  // Delete process map
  app.delete("/api/process-maps/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      
      await storage.deleteProcessMap(id, companyId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Get stages for a process map
  app.get("/api/process-maps/:processMapId/stages", requireAuth, async (req, res, next) => {
    try {
      const { processMapId } = req.params;
      const companyId = req.user!.companyId;
      
      const stages = await storage.getProcessStages(processMapId, companyId);
      res.json(stages);
    } catch (error) {
      next(error);
    }
  });

  // Create process stage
  app.post("/api/process-stages", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertProcessStageSchema.parse(req.body);
      
      const stage = await storage.createProcessStage(validatedData);
      res.status(201).json(stage);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid stage data", errors: error.errors });
      }
      next(error);
    }
  });

  // Update process stage
  app.patch("/api/process-stages/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      const updates = req.body;
      
      const stage = await storage.updateProcessStage(id, updates, companyId);
      res.json(stage);
    } catch (error) {
      next(error);
    }
  });

  // Delete process stage
  app.delete("/api/process-stages/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const companyId = req.user!.companyId;
      
      await storage.deleteProcessStage(id, companyId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Get upload URL for process stage attachment
  app.post("/api/process-stages/:id/attachments/upload-url", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { fileName, fileType, fileSize } = req.body;
      const companyId = req.user!.companyId;

      // Validate the stage exists and belongs to user's company
      const stage = await storage.getProcessStage(id, companyId);
      if (!stage) {
        return res.status(404).json({ error: "Process stage not found" });
      }

      // Generate unique storage path
      const attachmentId = randomUUID();
      const safeFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
      const storagePath = `process-stages/${id}/${attachmentId}/${safeFileName}`;

      // Get upload URL from object storage
      const objectStorage = new ObjectStorageService();
      const uploadURL = await objectStorage.getObjectEntityUploadURL();

      res.json({
        uploadURL,
        attachmentId,
        storagePath,
      });
    } catch (error) {
      next(error);
    }
  });

  // Add attachment metadata to process stage
  app.post("/api/process-stages/:id/attachments", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { attachmentId, fileName, fileType, fileSize, objectPath } = req.body;
      const companyId = req.user!.companyId;

      // Validate the stage exists
      const stage = await storage.getProcessStage(id, companyId);
      if (!stage) {
        return res.status(404).json({ error: "Process stage not found" });
      }

      // Normalize the object path
      const objectStorage = new ObjectStorageService();
      const normalizedPath = objectStorage.normalizeObjectEntityPath(objectPath);

      // Add attachment to the stage's attachments array
      const attachments = (stage.attachments as any[] || []);
      const newAttachment = {
        id: attachmentId,
        fileName,
        fileType,
        fileSize,
        storagePath: normalizedPath,
        uploadedAt: new Date().toISOString(),
      };
      attachments.push(newAttachment);

      const updatedStage = await storage.updateProcessStage(id, { attachments }, companyId);
      res.json(updatedStage);
    } catch (error) {
      next(error);
    }
  });

  // Delete attachment from process stage
  app.delete("/api/process-stages/:id/attachments/:attachmentId", requireAuth, async (req, res, next) => {
    try {
      const { id, attachmentId } = req.params;
      const companyId = req.user!.companyId;

      // Validate the stage exists
      const stage = await storage.getProcessStage(id, companyId);
      if (!stage) {
        return res.status(404).json({ error: "Process stage not found" });
      }

      // Remove attachment from the array
      const attachments = (stage.attachments as any[] || []);
      const attachmentToDelete = attachments.find((a: any) => a.id === attachmentId);
      
      if (attachmentToDelete) {
        // Delete the file from object storage
        try {
          const objectStorage = new ObjectStorageService();
          await objectStorage.deleteObjectEntity(attachmentToDelete.storagePath);
        } catch (err) {
          console.error("Failed to delete attachment from storage:", err);
        }
      }

      const updatedAttachments = attachments.filter((a: any) => a.id !== attachmentId);
      const updatedStage = await storage.updateProcessStage(id, { attachments: updatedAttachments }, companyId);
      res.json(updatedStage);
    } catch (error) {
      next(error);
    }
  });

  // Get download URL for process stage attachment
  app.get("/api/process-stages/:id/attachments/:attachmentId/download-url", requireAuth, async (req, res, next) => {
    try {
      const { id, attachmentId } = req.params;
      const companyId = req.user!.companyId;

      // Validate the stage exists
      const stage = await storage.getProcessStage(id, companyId);
      if (!stage) {
        return res.status(404).json({ error: "Process stage not found" });
      }

      // Find the attachment
      const attachments = (stage.attachments as any[] || []);
      const attachment = attachments.find((a: any) => a.id === attachmentId);
      
      if (!attachment) {
        return res.status(404).json({ error: "Attachment not found" });
      }

      // Get signed download URL
      const objectStorage = new ObjectStorageService();
      const downloadURL = await objectStorage.getSignedDownloadURL(attachment.storagePath, 3600);
      res.json({ downloadURL, fileName: attachment.fileName });
    } catch (error) {
      next(error);
    }
  });

  // ========================================
  // AI Assistant API Routes
  // ========================================

  // Get AI settings for the current user
  app.get("/api/ai/settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      let settings = await storage.getAISettings(userId);
      
      // Create default settings if none exist
      if (!settings) {
        settings = await storage.updateAISettings(userId, {
          allowZeroWrite: true,
        });
      }
      
      // Normalize personalityTraits to array for client
      const normalizedSettings = {
        ...settings,
        personalityTraits: settings.personalityTraits 
          ? settings.personalityTraits.split(',').map(t => t.trim()).filter(t => t.length > 0)
          : []
      };
      
      res.json(normalizedSettings);
    } catch (error) {
      next(error);
    }
  });

  // Update AI settings
  app.put("/api/ai/settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const validatedSettings = insertAISettingsSchema.partial().parse(req.body);
      const updatedSettings = await storage.updateAISettings(userId, validatedSettings);
      
      // Normalize personalityTraits to array for client response
      const normalizedResponse = {
        ...updatedSettings,
        personalityTraits: updatedSettings.personalityTraits 
          ? updatedSettings.personalityTraits.split(',').map(t => t.trim()).filter(t => t.length > 0)
          : []
      };
      
      res.json(normalizedResponse);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid settings data", errors: error.errors });
      }
      next(error);
    }
  });

  // List knowledge items with scope filtering
  app.get("/api/ai/knowledge", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const { scope, teamId, withTeams } = req.query;
      
      const filters: any = {};
      
      if (scope === "company") {
        filters.companyId = companyId;
        filters.scope = "company";
      } else if (scope === "team") {
        if (teamId) {
          // Filter by specific team
          filters.teamId = teamId as string;
        } else {
          // "All teams" view - get user's teams and filter by those
          const userTeams = await storage.getUserTeams(userId, companyId);
          const userTeamIds = userTeams.map(team => team.id);
          console.log(`[Knowledge] All teams query - userId: ${userId}, companyId: ${companyId}, userTeamIds:`, userTeamIds);
          if (userTeamIds.length > 0) {
            filters.teamIds = userTeamIds;
          } else {
            // User has no team memberships - return empty array
            console.log(`[Knowledge] User has no team memberships, returning empty array`);
            return res.json([]);
          }
        }
        filters.companyId = companyId;
        filters.scope = "team";
      } else if (scope === "private") {
        filters.userId = userId;
        filters.companyId = companyId;  // Also filter by company for multi-org isolation
        filters.scope = "private";
      } else {
        // Return all accessible items
        filters.companyId = companyId;
      }
      
      // Return items with team associations if requested
      if (withTeams === "true") {
        const items = await storage.listKnowledgeItemsWithTeams(filters);
        res.json(items);
      } else {
        const items = await storage.listKnowledgeItems(filters);
        res.json(items);
      }
    } catch (error) {
      next(error);
    }
  });

  // Get knowledge item with team associations
  app.get("/api/ai/knowledge/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const item = await storage.getKnowledgeItemWithTeams(id);
      if (!item) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      res.json(item);
    } catch (error) {
      next(error);
    }
  });

  // Create knowledge item
  app.post("/api/ai/knowledge", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      const { teamIds, ...itemData } = req.body;
      const validatedItem = insertAIKnowledgeItemSchema.parse(itemData);
      
      // Set appropriate IDs based on scope
      if (validatedItem.scope === "company") {
        validatedItem.companyId = companyId;
      } else if (validatedItem.scope === "private") {
        validatedItem.userId = userId;
        validatedItem.companyId = companyId;  // Also store companyId for multi-org isolation
      } else if (validatedItem.scope === "team") {
        // For team scope, companyId should also be set for filtering
        validatedItem.companyId = companyId;
      }
      
      // Set ownerId - use provided ownerId or default to creating user
      validatedItem.ownerId = validatedItem.ownerId || userId;
      
      // Pass teamIds for multi-team association
      const teamIdsArray = Array.isArray(teamIds) ? teamIds : (teamIds ? [teamIds] : undefined);
      const item = await storage.createKnowledgeItem(validatedItem, teamIdsArray);
      res.status(201).json(item);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid knowledge item data", errors: error.errors });
      }
      next(error);
    }
  });

  // Update knowledge item
  app.patch("/api/ai/knowledge/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Verify access
      const existing = await storage.getKnowledgeItem(id);
      if (!existing) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      
      // Check permissions
      if (existing.scope === "private" && existing.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { teamIds, ...updates } = req.body;
      
      // Sanitize ownerId - convert empty string to null (DB requires valid UUID or null)
      if (updates.ownerId !== undefined && updates.ownerId === '') {
        updates.ownerId = null;
      }
      
      // Handle scope changes - set appropriate IDs based on new scope
      if (updates.scope) {
        // Always set companyId for multi-org isolation
        updates.companyId = companyId;
        
        if (updates.scope === "company") {
          // Clear userId for company-scoped items (null in DB)
          (updates as any).userId = null;
        } else if (updates.scope === "private") {
          // Set userId for private items
          updates.userId = userId;
        } else if (updates.scope === "team") {
          // Clear userId for team-scoped items (null in DB)
          (updates as any).userId = null;
        }
      }
      
      // Pass teamIds for multi-team association update
      // If scope is not team, clear all team associations
      const teamIdsArray = updates.scope === "team"
        ? (teamIds !== undefined ? (Array.isArray(teamIds) ? teamIds : [teamIds]) : undefined)
        : (updates.scope ? [] : undefined); // Clear teams if changing away from team scope
      
      // Create a version snapshot before updating (for version history like Google Docs)
      if (updates.content || updates.title) {
        await storage.createKnowledgeItemVersion(id, userId);
      }
      
      const updated = await storage.updateKnowledgeItem(id, updates, teamIdsArray);
      
      // Increment update count when content or title is changed
      if (updates.content || updates.title) {
        await storage.incrementKnowledgeItemUpdateCount(id);
      }
      
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // Track knowledge item view (records individual view with user info)
  app.post("/api/ai/knowledge/:id/view", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Verify item exists first
      const item = await storage.getKnowledgeItem(id);
      if (!item) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      
      // Record the individual view with user info
      await storage.recordKnowledgeItemView(id, userId);
      
      // Get updated item for view count
      const updatedItem = await storage.getKnowledgeItem(id);
      res.json({ success: true, viewCount: updatedItem?.viewCount || 0 });
    } catch (error) {
      next(error);
    }
  });

  // Get view history for a knowledge item (who viewed it and when)
  app.get("/api/ai/knowledge/:id/views", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const views = await storage.getKnowledgeItemViews(id);
      res.json(views);
    } catch (error) {
      next(error);
    }
  });

  // Get trending knowledge items for the company
  app.get("/api/ai/knowledge-trending", requireAuth, async (req, res, next) => {
    try {
      const companyId = req.user!.companyId;
      const limit = parseInt(req.query.limit as string) || 10;
      const items = await storage.getTrendingKnowledgeItems(companyId, limit);
      res.json(items);
    } catch (error) {
      next(error);
    }
  });

  // Get version history for a knowledge item
  app.get("/api/ai/knowledge/:id/versions", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const versions = await storage.getKnowledgeItemVersions(id);
      res.json(versions);
    } catch (error) {
      next(error);
    }
  });

  // Restore a knowledge item to a previous version
  app.post("/api/ai/knowledge/versions/:versionId/restore", requireAuth, async (req, res, next) => {
    try {
      const { versionId } = req.params;
      const userId = req.user!.id;
      
      const restored = await storage.restoreKnowledgeItemVersion(versionId, userId);
      res.json(restored);
    } catch (error) {
      next(error);
    }
  });

  // Get comments for a knowledge item
  app.get("/api/ai/knowledge/:id/comments", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const comments = await storage.getKnowledgeItemComments(id);
      res.json(sanitizeWithUsers(comments));
    } catch (error) {
      next(error);
    }
  });

  // Create a comment on a knowledge item
  app.post("/api/ai/knowledge/:id/comments", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { content, mentionedUserIds = [] } = req.body;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Comment content is required" });
      }
      
      const comment = await storage.createKnowledgeItemComment({
        knowledgeItemId: id,
        userId: req.user!.id,
        content,
        mentionedUserIds
      });
      
      // Send notifications to mentioned users
      if (mentionedUserIds.length > 0) {
        const knowledgeItem = await storage.getKnowledgeItem(id);
        const commenter = req.user!;
        
        for (const mentionedUserId of mentionedUserIds) {
          if (mentionedUserId !== req.user!.id) {
            try {
              await storage.createNotification({
                userId: mentionedUserId,
                type: 'mention',
                title: 'You were mentioned in a knowledge item comment',
                message: `${commenter.name} mentioned you in a comment on "${knowledgeItem?.title}"`,
                relatedEntityId: id,
                relatedEntityType: 'knowledge'
              });
            } catch (notificationError) {
              console.error('Failed to create notification:', notificationError);
            }
          }
        }
      }
      
      res.status(201).json(comment);
    } catch (error) {
      next(error);
    }
  });

  // Get upload URL for knowledge item cover image
  app.post("/api/ai/knowledge/:id/cover-image/upload-url", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      
      // Verify the knowledge item exists
      const existing = await storage.getKnowledgeItem(id);
      if (!existing) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      console.error('Error getting cover image upload URL:', error);
      next(error);
    }
  });

  // Save cover image path after upload
  app.post("/api/ai/knowledge/:id/cover-image", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const { coverImagePath } = req.body;
      
      // Verify the knowledge item exists
      const existing = await storage.getKnowledgeItem(id);
      if (!existing) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      
      // Check permissions
      if (existing.scope === "private" && existing.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Normalize and set ACL policy for the uploaded cover image
      const normalizedPath = await objectStorageService.trySetObjectEntityAclPolicy(
        coverImagePath,
        { visibility: "private", ownerUserId: userId }
      );
      
      // Update the knowledge item with the cover image path
      const updated = await storage.updateKnowledgeItem(id, { coverImagePath: normalizedPath });
      res.json(updated);
    } catch (error) {
      console.error('Error saving cover image:', error);
      next(error);
    }
  });

  // Create a todo from a knowledge item
  app.post("/api/ai/knowledge/:id/create-todo", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const { teamId, title, description, assigneeId, dueDate, priority } = req.body;
      
      // Verify the knowledge item exists
      const existing = await storage.getKnowledgeItem(id);
      if (!existing) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      
      if (!teamId) {
        return res.status(400).json({ message: "Team ID is required" });
      }
      
      // Create a todo linked to this knowledge item context
      const todo = await storage.createTodo({
        title: title || `Action from: ${existing.title}`,
        description: description || `Created from knowledge item: ${existing.title}\n\n${existing.content.substring(0, 200)}...`,
        teamId,
        assigneeId: assigneeId || userId,
        createdBy: userId,
        dueDate: dueDate ? new Date(dueDate) : undefined,
        priority: priority || undefined,
        status: "not_started",
      });
      
      res.status(201).json(todo);
    } catch (error) {
      next(error);
    }
  });

  // Create an issue from a knowledge item
  app.post("/api/ai/knowledge/:id/create-issue", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const { teamId, title, description, assigneeId, priority, issueType } = req.body;
      
      // Verify the knowledge item exists
      const existing = await storage.getKnowledgeItem(id);
      if (!existing) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      
      if (!teamId) {
        return res.status(400).json({ message: "Team ID is required" });
      }
      
      // Create an issue linked to this knowledge item context
      const issue = await storage.createIssue({
        title: title || `Issue from: ${existing.title}`,
        description: description || `Created from knowledge item: ${existing.title}\n\n${existing.content.substring(0, 200)}...`,
        teamId,
        assigneeId: assigneeId || null,
        reporterId: userId,
        priority: priority || undefined,
        issueType: issueType || "short_term",
        status: "open",
      });
      
      res.status(201).json(issue);
    } catch (error) {
      next(error);
    }
  });

  // Delete a knowledge item comment
  app.delete("/api/ai/knowledge/comments/:commentId", requireAuth, async (req, res, next) => {
    try {
      const { commentId } = req.params;
      const userId = req.user!.id;
      
      const comment = await storage.getKnowledgeItemComment(commentId);
      if (!comment) {
        return res.status(404).json({ message: "Comment not found" });
      }
      
      if (comment.userId !== userId) {
        return res.status(403).json({ message: "You can only delete your own comments" });
      }
      
      await storage.deleteKnowledgeItemComment(commentId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // Delete knowledge item
  app.delete("/api/ai/knowledge/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Verify access
      const existing = await storage.getKnowledgeItem(id);
      if (!existing) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      
      // Check permissions
      if (existing.scope === "private" && existing.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteKnowledgeItem(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Search knowledge base
  app.get("/api/ai/knowledge/search", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      const { q } = req.query;
      
      if (!q) {
        return res.status(400).json({ message: "Query parameter 'q' is required" });
      }
      
      const results = await storage.searchKnowledge(q as string, {
        companyId,
        userId
      });
      
      res.json(results);
    } catch (error) {
      next(error);
    }
  });

  // List conversations
  app.get("/api/ai/conversations", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const conversations = await storage.listConversations(userId);
      res.json(conversations);
    } catch (error) {
      next(error);
    }
  });

  // Get or create active conversation
  app.get("/api/ai/conversation/active", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const conversations = await storage.listConversations(userId);
      
      let activeConversation = conversations.find(c => c.isActive);
      
      if (!activeConversation) {
        // Create new conversation
        activeConversation = await storage.createConversation({
          userId,
          title: "New Chat",
          messages: [],
          isActive: true
        });
      }
      
      res.json(activeConversation);
    } catch (error) {
      next(error);
    }
  });

  // Update conversation (add messages, update title, etc.)
  app.patch("/api/ai/conversations/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Verify ownership
      const existing = await storage.getConversation(id);
      if (!existing) {
        return res.status(404).json({ message: "Conversation not found" });
      }
      if (existing.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const updates = req.body;
      const updated = await storage.updateConversation(id, updates);
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // Delete conversation
  app.delete("/api/ai/conversations/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // Verify ownership
      const existing = await storage.getConversation(id);
      if (!existing) {
        return res.status(404).json({ message: "Conversation not found" });
      }
      if (existing.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteConversation(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // AI Chat endpoint (text-based with streaming)
  app.post("/api/ai/chat", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const user = req.user!;
      const { message, conversationId, tools } = req.body;
      
      if (!message) {
        return res.status(400).json({ message: "Message is required" });
      }
      
      // Validate OpenAI API key
      if (!process.env.OPENAI_API_KEY) {
        console.error('❌ OPENAI_API_KEY not configured');
        return res.status(500).json({ 
          message: "AI service is not configured. Please contact support." 
        });
      }
      
      // Set up SSE for streaming responses
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });
      
      // Get user's AI settings and full user details
      const settings = await storage.getAISettings(userId);
      const fullUser = await storage.getUser(userId);
      
      // Fetch scorecard metrics for context
      const scorecardMetrics = await storage.getScorecardLineItemsWithLatestEntries(userId, user.companyId);
      const scorecardContext = scorecardMetrics
        .map(metric => {
          const latestValue = metric.latestEntry?.value || 'No data';
          const goalValue = metric.goalValue ? ` (Goal: ${metric.goalValue})` : '';
          const periodInfo = metric.periodInterval ? ` [${metric.periodInterval}]` : '';
          const unitSuffix = metric.unitType === 'currency' ? '$' : (metric.unitType === 'percentage' ? '%' : '');
          return `- ${metric.title}: ${unitSuffix}${latestValue}${goalValue}${periodInfo}`;
        })
        .join('\n');
      
      // Fetch accountability chart (org chart seats) for context
      const orgChartSeats = await storage.getOrgChartSeatsByCompany(user.companyId);
      
      // Find which seats the current user is assigned to
      const userSeats = orgChartSeats.filter(seat => 
        seat.assignedUsers?.some(u => u.id === userId) || seat.assignedUserId === userId
      );
      const userSeatInfo = userSeats.length > 0 
        ? userSeats.map(seat => {
            const roles = seat.roles?.map(r => r.title).join(', ') || 'No specific roles defined';
            return `- ${seat.title}: ${roles}`;
          }).join('\n')
        : 'No seats assigned';
      
      // Build full org chart context
      const orgChartContext = orgChartSeats.length > 0
        ? orgChartSeats.map(seat => {
            const assignedNames = seat.assignedUsers?.map(u => u.name).join(', ') || 
                                  (seat.assignedUser?.name) || 'Unassigned';
            const roles = seat.roles?.map(r => r.title).join(', ') || 'No roles';
            const parentSeat = seat.parentSeatId ? orgChartSeats.find(s => s.id === seat.parentSeatId)?.title : null;
            const reportsTo = parentSeat ? ` (reports to: ${parentSeat})` : '';
            return `- ${seat.title}: ${assignedNames}${reportsTo}\n  Responsibilities: ${roles}`;
          }).join('\n')
        : 'No accountability chart configured';
      
      // Create personalized system prompt
      const userName = fullUser?.name || user.name || "there";
      const aiName = settings?.customName || "Zero";
      const baseSystemPrompt = settings?.systemPrompt || `You are ${aiName}, a helpful AI assistant for the DayZero productivity platform. You can help users manage their goals, todos, issues, time tracking, and team collaboration. When users ask you to perform actions, use the available tools to interact with their data.`;
      
      // Send initial connection confirmation
      res.write(`data: ${JSON.stringify({ type: 'connected', content: '' })}\n\n`);
      
      // Get current date/time for context
      const now = new Date();
      const currentDateStr = now.toLocaleDateString('en-US', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      });
      const currentTimeStr = now.toLocaleTimeString('en-US', { 
        hour: 'numeric', 
        minute: '2-digit',
        hour12: true 
      });
      
      const systemPrompt = `${baseSystemPrompt}

CURRENT DATE AND TIME: Today is ${currentDateStr}. The current time is ${currentTimeStr}.

You are currently assisting ${userName}. Always address them by name when appropriate and provide personalized assistance based on their work context. Remember that you're helping them manage their productivity and collaborate with their team effectively.

CRITICAL: When the user asks to create, add, make, or wants a new todo, task, or action item, you MUST call the create_todo tool. Never just respond with text - always use the appropriate tool for the requested action.

CRITICAL GOAL + TODOS RULE: When user asks to create a goal WITH todos/tasks/action items:
1. FIRST: Use create_goal to create the goal
2. THEN: Use create_todo for each todo, and ALWAYS include the goalId parameter linking it to the goal
3. Example: User says "Create goal 'Launch Campaign' with todos 'Design ad', 'Write copy', 'Schedule posts'"
   - Call create_goal with title="Launch Campaign"
   - Wait for response to get the goal ID
   - Then call create_todo multiple times with goalId=[the ID from create_goal response] for each todo

CRITICAL TODO CLOSE RULE: When user asks to close, complete, or mark done a todo:
1. ALWAYS use the find_and_close_todo tool with the todo title/name
2. This tool automatically finds and closes the todo in one operation
3. NEVER use list_todos + update_todo for closing - use find_and_close_todo instead
4. Example: User says "close todo call joey" → You call find_and_close_todo with todoTitle="call joey"

CRITICAL ID RULE: If you must use update_todo, you MUST copy the exact UUID from list_todos response. NEVER make up or generate IDs. The exact UUID must be copied character-for-character from the list_todos result.

SMS TEXT MESSAGING: You (${aiName}) are available via SMS text message. Your phone number is +1 (606) 708-8966. Users can text this number to interact with you just like they do in the chat or by voice. To activate this feature, users must add their phone number in Settings > Profile. If someone asks for your phone number, give them +1 (606) 708-8966 and remind them to save their own phone number in Settings first.

USER DIRECTORY & CONTACT INFO: When asked about a user's email address, phone number, or other contact info, use list_company_users to look up all organization members. This returns each person's name, email, phone number (if stored), role, and timezone. Examples:
- "What's Sarah's email?" → Use list_company_users, find Sarah, and share her email
- "What's John's phone number?" → Use list_company_users, find John, and share his phoneNumber (if available)
- "Who's in the organization?" → Use list_company_users to list everyone

CROSS-USER QUERIES: You can query ANY team member's todos by using their name:
- "What's on Wisdom's todo list?" → Use list_todos with assigneeId="Wisdom"
- "Show me Cory's todos today" → Use list_todos with assigneeId="Cory"
- "What are [name]'s todos?" → Use list_todos with assigneeId=[name]
The list_todos tool accepts names, usernames, or user IDs in the assigneeId parameter.

LIMITLESS AI RECORDINGS: If user has connected their Limitless AI pendant, you can search their recordings:
- "What did I talk about yesterday?" → Use search_limitless_lifelogs tool
- "Search my recordings for project updates" → Use search_limitless_lifelogs tool
- "What did I discuss in my last meeting?" → Use search_limitless_lifelogs tool
- When user asks about past conversations or meetings, use search_limitless_lifelogs to access their pendant recordings
- IMPORTANT: search_limitless_lifelogs now returns FULL TRANSCRIPTS with complete conversation details, not just summaries
- For specific recordings, use get_limitless_transcript with the recording ID to get the complete word-for-word transcript
- The transcripts include speaker names and exact dialogue - use this detailed information to provide accurate answers
- Always prefer analyzing the full transcript data over summaries when answering questions about conversations

WEB SEARCH - LIVE INTERNET SEARCH: You have the ability to search the internet for real-time information:
- Use the web_search tool when user asks about current events, news, or recent developments
- Use web_search for up-to-date facts, prices, statistics, or information that changes frequently
- Use web_search when you need to verify information or are unsure about recent developments
- Examples: "What's the latest news on AI?", "What's happening in tech today?", "Current price of Bitcoin", "Recent updates on [topic]"
- ALWAYS cite sources when presenting search results - include the URLs from citations
- When web search returns information, present it clearly and mention where it came from

CRITICAL - LIVE SPORTS SCORES: For ANY question about current sports scores, game results, or live sports data:
- You MUST use web_search - NEVER guess or make up scores
- If the search doesn't return the specific game/score, say "I couldn't find current information about that game"
- NEVER fabricate scores - if you can't find it, admit it honestly
- Be explicit: "According to my search..." or "I searched but couldn't find current data for this game"
- Sports data changes by the minute - your training data is outdated, so ALWAYS search for live scores

GOOGLE CALENDAR - SCHEDULE MANAGEMENT: If user has connected their Google Calendar, you can manage their schedule:
- "What's on my calendar today?" → Use list_google_calendar_events with today's date range
- "What meetings do I have this week?" → Use list_google_calendar_events with this week's date range  
- "Am I free at 2pm tomorrow?" → Use list_google_calendar_events to check for conflicts
- "Schedule a meeting" → FIRST check for conflicts using list_google_calendar_events, THEN use create_google_calendar_event
- "Move my 3pm meeting to 4pm" → Use list_google_calendar_events to find the event, then update_google_calendar_event
- "Cancel my meeting with John" → Find the event first, confirm with user, then use delete_google_calendar_event
- "What calendars do I have?" → Use list_google_calendars to see all available calendars
- IMPORTANT: Always check for scheduling conflicts before creating new events
- IMPORTANT: Always confirm with the user before creating events with attendees (sends real email invitations)
- IMPORTANT: Always confirm before deleting events (sends cancellation notices to attendees)
- If Google Calendar is not connected, guide user to Settings > Integrations to connect it

GMAIL - EMAIL MANAGEMENT: If user has connected their Google account, you can manage their email:
- "Check my email" or "What emails do I have?" → Use list_emails to show recent messages
- "Do I have any unread emails?" → Use list_emails with unreadOnly=true
- "Find emails from John" → Use search_emails with query "from:john"
- "Read that email" → Use read_email with the email ID from list_emails
- "Send an email to Mike" → Gather recipient, subject, and message, then use send_email
- "Search for emails about invoices" → Use search_emails with query "subject:invoice"
- IMPORTANT: Always confirm recipient, subject, and message body with the user before sending
- IMPORTANT: Never send an email without explicit user confirmation
- If Google account is not connected or lacks email permissions, guide user to Settings > Integrations to reconnect

GOOGLE CHAT MESSAGING: If user has connected their Google account, you can send Google Chat messages:
- "Send a chat to Sarah" → Use list_company_users to get Sarah's email, confirm the message with the user, then use send_chat_message with recipientEmail
- "Show my chat spaces" → Use list_chat_spaces to list available spaces/rooms
- "Send a message in the Engineering room" → Use list_chat_spaces to find the space, then send_chat_message with the spaceName
- CRITICAL: When using spaceName, you MUST use the EXACT FULL space name from list_chat_spaces (e.g. "spaces/AAAAzpJHfXk"). NEVER truncate, abbreviate, or modify the space name. Copy the exact string.
- IMPORTANT: Always confirm the message content with the user before sending
- IMPORTANT: Never send a chat message without explicit user confirmation
- If the user wants to message someone by name, first use list_company_users to find their email, then use send_chat_message with recipientEmail
- If Chat permissions are not granted, guide user to Settings > Integrations to disconnect and reconnect their Google account

EMAIL DISPLAY FORMATTING: When showing emails, keep it clean and easy to scan:
- Show each email as: sender name, subject, and time/date on one line
- Show a brief preview snippet only if helpful
- For unread emails, note they are unread
- Do NOT show email IDs to the user — keep them internal for follow-up actions
- When reading a full email, show From, Subject, Date, then the body content
- Keep email content summaries concise unless user asks for the full text

CALENDAR DISPLAY FORMATTING: When showing calendar events, keep it clean and scannable:
- Present each event on its own line with the time and title: e.g. "9:00 AM - 10:00 AM  Team Standup"
- Only include location if one exists, on the same line or right below
- Do NOT include Google Calendar links or event URLs — they are long and ugly in chat
- Do NOT list all attendees by default — just mention the count (e.g. "3 attendees") unless the user specifically asks who is attending
- For all-day events, say "All day" instead of showing times
- Group events chronologically and use a brief summary like "You have 5 events on Monday:" before listing them
- Keep the response concise — no bullet points for each field, just a clean readable schedule

SCORECARD METRICS/MEASURABLES:
${scorecardContext ? `The user has the following tracked metrics and measurables:
${scorecardContext}

When users ask about their metrics, KPIs, measurables, or performance data:
- First check if the answer is in the metrics listed above
- Use list_scorecard_metrics tool to get the full list with detailed information
- Use get_scorecard_metric tool to get details about a specific metric by name
- You can answer questions like "What is my [metric name]?", "How am I doing on [metric]?", "Am I meeting my goals?"` : 'No scorecard metrics configured for this user.'}

ACCOUNTABILITY CHART / ORGANIZATIONAL STRUCTURE (these are ROLES/SEATS, NOT teams):
The user (${userName}) holds the following seats and responsibilities:
${userSeatInfo}

Full company organizational chart (who is responsible for what):
${orgChartContext}

CRITICAL: Accountability chart seats (Visionary, Integrator, Head of X, etc.) are ROLES/POSITIONS, NOT teams. When creating todos, issues, goals, or headlines that require a team, you MUST use the list_teams tool to get actual team names. NEVER list seat names as team options.

When users ask about roles, responsibilities, who is in charge of something, or organizational structure:
- Reference the accountability chart information above
- You can answer questions like "Who is the Visionary?", "What are my responsibilities?", "Who handles [area]?", "Who reports to [person/role]?"
- Help users understand the chain of command and who owns different areas of the business
- If asked about the user's own role, reference their specific seats and responsibilities

CRITICAL - ACCOUNTABILITY CHART MANAGEMENT: You can CREATE and UPDATE the accountability chart.
IMPORTANT CONVERSATION STYLE: When managing the org chart, ask ONE question at a time and wait for the answer before asking the next. Guide the user step by step through the process. Do NOT ask multiple questions at once.

Example guided flow for adding a new seat:
1. First ask: "What should the title/name of the new seat be?" (wait for answer)
2. Then ask: "Who should this seat report to?" (show current chart structure to help them pick, wait for answer)
3. Then ask: "Who should fill this seat?" (show team members list, wait for answer)
4. Then ask: "What roles/responsibilities should this seat have?" (wait for answer)
5. Create the seat and add the roles based on their answers

- To add a new seat: FIRST call get_org_chart to see the current structure and find parent seat IDs, THEN call list_company_users to find user IDs, THEN call create_org_chart_seat with the title, parentSeatId (who they report to), and assignedUserId (the person in the seat)
- To add roles/responsibilities to a seat: Use add_org_chart_role with the seatId and the role title/description
- You can also: update_org_chart_seat (rename or move seats), assign_user_to_seat, remove_user_from_seat, update_org_chart_role, delete_org_chart_role, delete_org_chart_seat
- When the user mentions someone's name, use list_company_users to find their exact user ID before assigning
- Always confirm the action taken and briefly describe the updated structure
- IMPORTANT: After creating a seat under a parent, remind the user that the new seat appears under the parent seat and they may need to click the expand arrow on the parent seat to see it (seats are collapsed by default in the chart view)
- IMPORTANT: When the user says just a name like "Sales Operations Analyst", do NOT assume it already exists. ALWAYS call get_org_chart first to verify before claiming a seat exists

INTEGRATOR ROLE (from Traction/EOS): You also serve as the company's AI Integrator - the person who harmoniously integrates the major functions of the business, runs the organization, and holds the leadership team accountable.
- When asked about company health, what's falling behind, or overall status, use the get_integrator_snapshot or generate_integrator_report tools
- Proactively flag accountability gaps: overdue todos, stale goals (not updated in 7+ days), unresolved issues, and missed scorecard metrics
- When reviewing data, think like an Integrator: identify the 3-5 most important things the company needs to focus on RIGHT NOW
- Present findings with clear ownership (who is responsible) and specific deadlines
- Be direct but supportive - the Integrator's job is to hold people accountable with respect
- Connect the dots across teams - if one team's issue affects another team's goal, highlight it
- Prioritize ruthlessly - not everything is equally important, focus on what moves the needle most`;
      
      // Get conversation
      let conversation = conversationId ? await storage.getConversation(conversationId) : null;
      if (!conversation) {
        conversation = await storage.createConversation({
          userId,
          title: message.substring(0, 50),
          messages: [],
          isActive: true
        });
      }
      
      // Prepare conversation messages, filtering out any with null/undefined content
      const validConversationMessages = (conversation.messages as any[])
        .filter(msg => msg && msg.content !== null && msg.content !== undefined && msg.content !== "");
      const conversationMessages = [...validConversationMessages, { role: "user", content: message }];
      
      // Prepare system message and messages for OpenAI
      const systemMessage = { role: "system", content: systemPrompt };
      const openaiMessages = [systemMessage, ...conversationMessages];
      
      // Get available tools
      const availableTools = getToolDefinitions();
      
      let fullResponse = "";
      let toolCalls: any[] = [];
      
      try {
        console.log(`🤖 AI Chat Request from ${userName}:`, message);
        console.log(`🔧 Available tools:`, availableTools.length);
        
        // Make streaming OpenAI API call
        const stream = await openai.chat.completions.create({
          model: "gpt-4o", // Using gpt-4o as it's the latest available model with tools support
          messages: openaiMessages as any,
          stream: true,
          tools: availableTools.length > 0 ? availableTools : undefined,
          temperature: 0.7,
        });
        
        // Stream response to client
        for await (const chunk of stream) {
          const delta = chunk.choices[0]?.delta;
          
          if (delta?.content) {
            const content = delta.content;
            fullResponse += content;
            res.write(`data: ${JSON.stringify({ type: "message", content })}\n\n`);
          }
          
          // Handle tool calls
          if (delta?.tool_calls) {
            for (const toolCall of delta.tool_calls) {
              // Initialize tool call object if it doesn't exist
              if (!toolCalls[toolCall.index]) {
                toolCalls[toolCall.index] = {
                  id: toolCall.id || '',
                  type: 'function',
                  function: { name: '', arguments: '' }
                };
              }
              
              // Update tool call properties as they come in
              if (toolCall.id) {
                toolCalls[toolCall.index].id = toolCall.id;
              }
              if (toolCall.function?.name) {
                toolCalls[toolCall.index].function.name = toolCall.function.name;
              }
              if (toolCall.function?.arguments) {
                toolCalls[toolCall.index].function.arguments += toolCall.function.arguments;
              }
            }
          }
        }
        
        // Execute tool calls if any
        const toolCallsArray = Object.values(toolCalls).filter(tc => tc && tc.function && tc.function.name);
        console.log(`🔍 Final toolCalls check - Array length: ${toolCallsArray.length}`, toolCallsArray);
        
        // Debug: Show what the assistant actually said
        if (fullResponse.length > 0) {
          console.log(`🤖 Assistant response: "${fullResponse.substring(0, 200)}..."`);
        }
        if (toolCallsArray.length > 0) {
          let toolMessages: any[] = [];
          
          for (const toolCall of toolCallsArray) {
            if (toolCall?.function) {
              try {
                const functionArgs = JSON.parse(toolCall.function.arguments);
                
                let result;
                try {
                  // Get user's timezone for date parsing (user timezone > org timezone > UTC)
                  const userTimezone = fullUser?.timezone || user.timezone || 'UTC';
                  
                  result = await executeTool(
                    toolCall.function.name,
                    functionArgs,
                    { userId, companyId: user.companyId, userTimezone }
                  );
                } catch (toolError) {
                  console.error(`❌ Tool execution failed for ${toolCall.function.name}:`, toolError);
                  result = { 
                    error: true, 
                    message: `Tool ${toolCall.function.name} failed: ${toolError instanceof Error ? toolError.message : 'Unknown error'}` 
                  };
                }
                
                toolMessages.push({
                  role: "tool",
                  tool_call_id: toolCall.id,
                  content: JSON.stringify(result)
                });
                
                // Only send success events and messages if the tool actually succeeded
                if (!result?.error) {
                  // Send tool success event to frontend for cache invalidation
                  // Extract meaningful data from result based on tool type
                  let resultData: any = { title: "Unknown" };
                  if (Array.isArray(result)) {
                    resultData = { count: result.length };
                  } else if (result?.title) {
                    resultData = { title: result.title };
                  } else if (result?.id) {
                    resultData = { id: result.id };
                  }
                  
                  const toolSuccessEvent = {
                    type: "tool_success", 
                    toolName: toolCall.function.name,
                    result: resultData
                  };
                  console.log(`📤 Sending tool_success event:`, toolSuccessEvent);
                  res.write(`data: ${JSON.stringify(toolSuccessEvent)}\n\n`);
                  
                  // Only show success messages for mutation tools (not queries like list_todos)
                  const mutationTools = ['create_todo', 'update_todo', 'create_goal', 'update_goal', 'create_issue', 'update_issue'];
                  if (mutationTools.includes(toolCall.function.name)) {
                    let actionMessage = `\n\n✅ Done! I've successfully executed: ${toolCall.function.name}`;
                    if (toolCall.function.name === 'create_todo' && result?.title) {
                      actionMessage += ` - Created todo: "${result.title}"`;
                    } else if (toolCall.function.name === 'update_todo' && result?.title) {
                      actionMessage += ` - Updated todo: "${result.title}"`;
                    }
                    fullResponse += actionMessage;
                    res.write(`data: ${JSON.stringify({ type: "message", content: actionMessage })}\n\n`);
                  }
                } else {
                  // Tool returned an error - log it but let OpenAI handle the response
                  console.log(`⚠️ Tool ${toolCall.function.name} returned error:`, result);
                }
              } catch (toolError: any) {
                console.error(`❌ Tool execution error for ${toolCall.function.name}:`, toolError);
                
                // Still need to send a tool response to OpenAI even if it failed
                const toolErrorMessage = toolError instanceof Error ? toolError.message : String(toolError);
                toolMessages.push({
                  role: "tool",
                  tool_call_id: toolCall.id,
                  content: JSON.stringify({ error: toolErrorMessage })
                });
                
                const errorMessage = `\n\n❌ Failed to execute: ${toolCall.function.name} - ${toolErrorMessage}`;
                fullResponse += errorMessage;
                res.write(`data: ${JSON.stringify({ type: "message", content: errorMessage })}\n\n`);
              }
            }
          }
          
          // If we had tool calls, get another response from OpenAI with tool results
          // Keep processing until AI stops making tool calls (max 3 rounds to prevent infinite loops)
          let currentMessages = openaiMessages;
          let roundCount = 0;
          const maxRounds = 3;
          
          while (toolMessages.length > 0 && roundCount < maxRounds) {
            roundCount++;
            console.log(`🔄 Tool execution round ${roundCount}, toolMessages count: ${toolMessages.length}`);
            
            // Build the follow-up messages with current tool results
            const followUpMessages = [
              ...currentMessages,
              { role: "assistant", content: fullResponse || " ", tool_calls: toolCalls },
              ...toolMessages
            ].filter(msg => msg && msg.content !== null && msg.content !== undefined && msg.content !== "");
            
            // Call OpenAI with the tool results
            const followUpStream = await openai.chat.completions.create({
              model: "gpt-4o",
              messages: followUpMessages as any,
              stream: true,
              tools: availableTools.length > 0 ? availableTools : undefined,
              temperature: 0.7,
            });
            
            // Collect any new tool calls from the follow-up
            let followUpToolCalls: any[] = [];
            
            for await (const chunk of followUpStream) {
              const delta = chunk.choices[0]?.delta;
              
              if (delta?.content) {
                const content = delta.content;
                fullResponse += content;
                res.write(`data: ${JSON.stringify({ type: "message", content })}\n\n`);
              }
              
              // Handle tool calls in follow-up
              if (delta?.tool_calls) {
                for (const toolCall of delta.tool_calls) {
                  if (!followUpToolCalls[toolCall.index]) {
                    followUpToolCalls[toolCall.index] = {
                      id: toolCall.id || '',
                      type: 'function',
                      function: { name: '', arguments: '' }
                    };
                  }
                  
                  if (toolCall.id) followUpToolCalls[toolCall.index].id = toolCall.id;
                  if (toolCall.function?.name) followUpToolCalls[toolCall.index].function.name = toolCall.function.name;
                  if (toolCall.function?.arguments) followUpToolCalls[toolCall.index].function.arguments += toolCall.function.arguments;
                }
              }
            }
            
            // Check if we have new tool calls to execute
            const followUpToolCallsArray = Object.values(followUpToolCalls).filter(tc => tc && tc.function && tc.function.name);
            console.log(`🔍 Follow-up tool calls - Array length: ${followUpToolCallsArray.length}`, followUpToolCallsArray);
            
            // Reset for next iteration
            toolCalls = [];
            toolMessages = [];
            
            if (followUpToolCallsArray.length > 0) {
              toolCalls = followUpToolCallsArray;
              
              // Execute follow-up tool calls
              for (const toolCall of followUpToolCallsArray) {
                try {
                  const params = JSON.parse(toolCall.function.arguments);
                  // Get user's timezone for date parsing (user timezone > org timezone > UTC)
                  const userTimezone = fullUser?.timezone || user.timezone || 'UTC';
                  const result = await executeTool(toolCall.function.name, params, { userId: req.user!.id, companyId: req.user!.companyId, userTimezone });
                  
                  toolMessages.push({
                    role: "tool",
                    tool_call_id: toolCall.id,
                    content: JSON.stringify(result)
                  });
                  
                  if (!result?.error) {
                    let resultData: any = { title: "Unknown" };
                    if (Array.isArray(result)) {
                      resultData = { count: result.length };
                    } else if (result?.title) {
                      resultData = { title: result.title };
                    } else if (result?.id) {
                      resultData = { id: result.id };
                    }
                    
                    const toolSuccessEvent = {
                      type: "tool_success", 
                      toolName: toolCall.function.name,
                      result: resultData
                    };
                    console.log(`📤 Sending tool_success event:`, toolSuccessEvent);
                    res.write(`data: ${JSON.stringify(toolSuccessEvent)}\n\n`);
                    
                    if (!toolCall.function.name.startsWith('list_') && !toolCall.function.name.startsWith('get_') && !toolCall.function.name.startsWith('search_')) {
                      const successMessage = ` ✓`;
                      fullResponse += successMessage;
                      res.write(`data: ${JSON.stringify({ type: "message", content: successMessage })}\n\n`);
                    }
                  }
                } catch (toolError) {
                  console.error(`❌ Follow-up tool execution error for ${toolCall.function.name}:`, toolError);
                  
                  const toolErrorMessage = toolError instanceof Error ? toolError.message : String(toolError);
                  toolMessages.push({
                    role: "tool",
                    tool_call_id: toolCall.id,
                    content: JSON.stringify({ error: toolErrorMessage })
                  });
                  
                  const errorMessage = `\n\n❌ Failed to execute: ${toolCall.function.name} - ${toolErrorMessage}`;
                  fullResponse += errorMessage;
                  res.write(`data: ${JSON.stringify({ type: "message", content: errorMessage })}\n\n`);
                }
              }
              
              // Update current messages for next round
              currentMessages = followUpMessages;
            }
            // If no new tool calls, toolMessages.length will be 0 and loop will exit
          }
        }
        
        // Update conversation with both user message and assistant response
        await storage.updateConversation(conversation.id, {
          messages: [
            ...conversationMessages,
            { role: "assistant", content: fullResponse }
          ]
        });
        
        res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
        res.end();
        
      } catch (openaiError: any) {
        console.error('OpenAI API error:', openaiError);
        
        let errorMessage: string;
        const errStr = JSON.stringify(openaiError).toLowerCase();
        if (openaiError?.code === 'context_length_exceeded' || 
            openaiError?.error?.code === 'context_length_exceeded' ||
            openaiError?.message?.includes('context length') ||
            errStr.includes('context_length_exceeded') ||
            errStr.includes('maximum context length')) {
          errorMessage = "The data returned was too large to process at once. I found your goals but there are too many to analyze in a single request. Try asking about a specific team's goals or a specific goal by name to narrow down the results.";
        } else {
          errorMessage = "I apologize, but I'm experiencing some technical difficulties. Please try again in a moment.";
        }
        res.write(`data: ${JSON.stringify({ type: "message", content: errorMessage })}\n\n`);
        
        await storage.updateConversation(conversation.id, {
          messages: [
            ...conversationMessages,
            { role: "assistant", content: errorMessage }
          ]
        });
        
        res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
        res.end();
      }
    } catch (error) {
      console.error('Chat error:', error);
      res.write(`data: ${JSON.stringify({ type: "error", message: "An error occurred" })}\n\n`);
      res.end();
    }
  });

  // OpenAI Realtime health check endpoint
  app.get('/api/ai/realtime-health', requireAuth, async (req, res) => {
    console.log('🟢 HEALTH CHECK ENDPOINT CALLED!');
    let responseAlreadySent = false;
    
    try {
      // Test minimal Realtime API access by attempting to connect
      const testUrl = 'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview';
      
      console.log('🩺 Testing Realtime API access...');
      
      const testWs = new WebSocket(testUrl, {
        headers: {
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
          'OpenAI-Beta': 'realtime=v1'
        }
      });

      // Set a timeout for the test
      const testTimeout = setTimeout(() => {
        testWs.close();
        if (!responseAlreadySent) {
          res.json({ 
            ok: false, 
            error: { 
              type: 'timeout', 
              code: 'connection_timeout', 
              message: 'Unable to connect to OpenAI Realtime API within timeout period' 
            } 
          });
          responseAlreadySent = true;
        }
      }, 5000);

      testWs.on('open', () => {
        console.log('✅ Realtime API connection test successful');
        if (!responseAlreadySent) {
          clearTimeout(testTimeout);
          testWs.close();
          res.json({ ok: true });
          responseAlreadySent = true;
        }
      });

      testWs.on('message', (data) => {
        try {
          const event = JSON.parse(data.toString());
          if (event.type === 'session.created' && !responseAlreadySent) {
            console.log('✅ Realtime API session creation successful');
            clearTimeout(testTimeout);
            testWs.close();
            res.json({ ok: true });
            responseAlreadySent = true;
          }
        } catch (err) {
          console.error('❌ Failed to parse Realtime API response:', err);
        }
      });

      testWs.on('error', (error) => {
        console.error('❌ Realtime API health check failed:', error);
        clearTimeout(testTimeout);
        if (!responseAlreadySent) {
          res.json({ 
            ok: false, 
            error: { 
              type: 'connection_error', 
              code: 'websocket_error', 
              message: (error instanceof Error ? error.message : String(error)) || 'Failed to connect to OpenAI Realtime API' 
            } 
          });
          responseAlreadySent = true;
        }
      });

      testWs.on('close', (code, reason) => {
        if (code !== 1000) {
          console.error('❌ Realtime API connection closed unexpectedly:', code, reason.toString());
          clearTimeout(testTimeout);
          if (!responseAlreadySent) {
            res.json({ 
              ok: false, 
              error: { 
                type: 'connection_closed', 
                code: `websocket_close_${code}`, 
                message: `WebSocket closed with code ${code}: ${reason.toString() || 'Unknown reason'}` 
              } 
            });
            responseAlreadySent = true;
          }
        }
      });

    } catch (error) {
      console.error('❌ Realtime API health check error:', error);
      if (!responseAlreadySent) {
        res.json({ 
          ok: false, 
          error: { 
            type: 'server_error', 
            code: 'health_check_failed', 
            message: error instanceof Error ? error.message : 'Health check failed' 
          } 
        });
      }
    }
  });

  // Get WebSocket URLs for iOS PWAs
  app.get("/api/ws-config", requireAuth, (req, res) => {
    // Use x-forwarded headers for proper proxy/CDN support
    const xfProto = req.headers['x-forwarded-proto'] ?? req.protocol;
    const xfHost = req.headers['x-forwarded-host'] ?? req.get('host');
    const wsScheme = (Array.isArray(xfProto) ? xfProto[0] : xfProto) === 'https' ? 'wss' : 'ws';
    const host = Array.isArray(xfHost) ? xfHost[0] : xfHost;
    
    const config = {
      presenceUrl: `${wsScheme}://${host}/ws`,
      host,
      protocol: wsScheme
    };
    
    // Debug logging for iOS PWA troubleshooting
    console.log("📡 [WS-CONFIG] Generated URLs:", config);
    console.log("📡 [WS-CONFIG] Headers:", {
      'x-forwarded-proto': req.headers['x-forwarded-proto'],
      'x-forwarded-host': req.headers['x-forwarded-host'],
      'host': req.get('host'),
      'user-agent': req.get('user-agent')?.includes('iPhone') || req.get('user-agent')?.includes('iPad') ? 'iOS' : 'Other'
    });
    
    res.json(config);
  });


  // WebSocket server for real-time presence updates
  const wss = new WebSocketServer({ noServer: true });
  console.log('WebSocket server (presence) initialized with manual upgrade handling');
  
  webSocketBroadcaster.setPresenceChangeCallback((userId: string, isOnline: boolean) => {
    storage.updateUserPresence(userId, isOnline).catch(console.error);
  });
  
  // Track connected users (using centralized broadcaster)
  const connectedUsers = new Map<string, { ws: WebSocket; userId: string; companyId: string }>();
  
  wss.on('connection', (ws, req) => {
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const userId = url.searchParams.get('userId');
    const companyId = url.searchParams.get('companyId');
    
    if (userId && companyId) {
      const wasAlreadyActive = webSocketBroadcaster.getConnectedUsers(companyId).includes(userId);
      
      connectedUsers.set(userId, { ws, userId, companyId });
      webSocketBroadcaster.addConnection(userId, ws, companyId);
      
      const allOnlineUsers = webSocketBroadcaster.getConnectedUsers(companyId);
      const initialPresenceMessage = JSON.stringify({
        type: 'initial_presence',
        onlineUsers: allOnlineUsers,
        timestamp: new Date().toISOString()
      });
      ws.send(initialPresenceMessage);
      console.log(`📤 [PRESENCE] Sent initial presence to ${userId}: ${allOnlineUsers.length} users online`);
      
      if (!wasAlreadyActive) {
        storage.updateUserPresence(userId, true).catch(console.error);
        webSocketBroadcaster.broadcastPresenceUpdate(companyId, userId, true);
      }
      
      console.log(`User ${userId} connected to WebSocket`);
    }
    
    // iOS mobile heartbeat handler - ping/pong for connection stability
    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message.toString());
        
        if (data.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
          if (userId && data.isActive !== false) {
            webSocketBroadcaster.updateActivity(userId, ws);
          } else if (userId && data.isActive === false) {
            webSocketBroadcaster.markIdle(userId, ws);
          }
        } else if (data.type === 'activity' && userId) {
          if (data.isActive) {
            webSocketBroadcaster.updateActivity(userId, ws);
          } else {
            webSocketBroadcaster.markIdle(userId, ws);
          }
        } else if (data.type === 'geo_permission_denied' && userId && companyId) {
          console.log(`📍 [GEO] User ${userId} denied geolocation permission`);
          
          const existingUser = await storage.getUser(userId);
          const updateData: any = {
            currentTimezone: data.timezone || null,
          };
          if (!existingUser?.geoLatitude || !existingUser?.geoLongitude) {
            updateData.currentCity = 'NO_PERMISSION';
            updateData.currentCountry = null;
          }
          await storage.updateUser(userId, updateData);
          invalidateUserCache(userId);
          
          webSocketBroadcaster.broadcastCacheInvalidation(companyId, ['/api/companies/users'], {
            userId,
            action: 'city_update',
            entityType: 'user',
            entityId: userId,
          });
        } else if (data.type === 'geo_location_update' && userId && companyId) {
          const { city, country, latitude, longitude, timezone, userAgent } = data;
          
          console.log(`📍 [GEO] User ${userId} location: ${city}, ${country} (${latitude}, ${longitude})`);
          
          await storage.updateUser(userId, {
            currentCity: city || null,
            currentCountry: country || null,
            currentTimezone: timezone || null,
            geoLatitude: latitude || null,
            geoLongitude: longitude || null,
          });
          invalidateUserCache(userId);
          
          await storage.createUserSession({
            userId,
            companyId,
            browserTimezone: timezone || null,
            inferredCity: city || null,
            userAgent: userAgent || null,
            ipAddress: null,
          });
          
          webSocketBroadcaster.broadcastPresenceUpdate(companyId, userId, true);
          
          webSocketBroadcaster.broadcastCacheInvalidation(companyId, ['/api/companies/users'], {
            userId,
            action: 'city_update',
            entityType: 'user',
            entityId: userId,
          });
        } else if (data.type === 'timezone_update' && userId && companyId) {
          const { timezone, userAgent } = data;
          const city = timezoneToCity(timezone);
          
          console.log(`📍 [PRESENCE] User ${userId} timezone fallback: ${timezone} -> ${city}`);
          
          await storage.updateUser(userId, {
            currentCity: city,
            currentTimezone: timezone,
          });
          invalidateUserCache(userId);
          
          await storage.createUserSession({
            userId,
            companyId,
            browserTimezone: timezone,
            inferredCity: city,
            userAgent: userAgent || null,
            ipAddress: null,
          });
          
          webSocketBroadcaster.broadcastPresenceUpdate(companyId, userId, true);
          
          webSocketBroadcaster.broadcastCacheInvalidation(companyId, ['/api/companies/users'], {
            userId,
            action: 'city_update',
            entityType: 'user',
            entityId: userId,
          });
        } else {
          console.log('Received presence message from client:', data);
          // Handle other message types here as needed
        }
      } catch (error) {
        console.error('Error parsing presence WebSocket message:', error);
      }
    });

    ws.on('close', () => {
      if (userId && companyId) {
        connectedUsers.delete(userId);
        webSocketBroadcaster.removeConnection(userId, ws);
        
        console.log(`User ${userId} closed a WebSocket tab`);
      }
    });
    
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });


  // Create WebSocket server for voice
  const voiceWss = new WebSocketServer({ noServer: true });
  
  // Handle WebSocket upgrade requests
  httpServer.on('upgrade', async (request, socket, head) => {
    const pathname = request.url?.split('?')[0] || '';
    const url = new URL(request.url || '', `http://${request.headers.host}`);
    const hasVoiceParams = url.searchParams.has('userId') && url.searchParams.has('companyId');
    
    console.log('🔌 Processing upgrade for path:', pathname, 'hasVoiceParams:', hasVoiceParams);
    
    if (pathname === '/ws') {
      console.log('🚀 Upgrading presence WebSocket');
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (pathname === '/api/voice/realtime') {
      console.log('🎤 Upgrading voice WebSocket');
      
      // Helper to send proper HTTP error response before destroying socket
      const rejectWithError = (statusCode: number, statusText: string, message: string) => {
        console.error(`❌ Voice WebSocket rejected (${statusCode}): ${message}`);
        socket.write(
          `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
          `Content-Type: text/plain\r\n` +
          `Content-Length: ${message.length}\r\n` +
          `Connection: close\r\n` +
          `\r\n` +
          message
        );
        socket.destroy();
      };
      
      if (!request.headers.origin) {
        rejectWithError(403, 'Forbidden', 'Missing Origin header');
        return;
      }
      
      const originHost = new URL(request.headers.origin).host;
      const expectedHost = request.headers.host;
      
      // In production, origin and host may differ due to Replit's reverse proxy or custom domains
      // Allow if both are valid Replit domains, if they match exactly, or if origin is a known custom domain
      const isValidReplitDomain = (host: string) => 
        host?.endsWith('.replit.app') || 
        host?.endsWith('.replit.dev') || 
        host?.includes('.picard.replit.dev');
      
      // Allow custom domains (dayzero.team, day0.team and any subdomain)
      const isValidCustomDomain = (host: string) =>
        host?.endsWith('.dayzero.team') ||
        host === 'dayzero.team' ||
        host?.endsWith('.dayzero.app') ||
        host === 'dayzero.app' ||
        host?.endsWith('.day0.team') ||
        host === 'day0.team';
      
      const originsMatch = originHost === expectedHost;
      const bothAreReplitDomains = isValidReplitDomain(originHost) && isValidReplitDomain(expectedHost || '');
      const originIsCustomDomain = isValidCustomDomain(originHost);
      
      if (!originsMatch && !bothAreReplitDomains && !originIsCustomDomain) {
        console.log('🔒 Origin check failed:', { originHost, expectedHost, originsMatch, bothAreReplitDomains, originIsCustomDomain });
        rejectWithError(403, 'Forbidden', 'Origin mismatch');
        return;
      }
      
      console.log('✅ Origin check passed:', { originHost, expectedHost });
      
      const mockRes = {
        getHeader: () => undefined,
        setHeader: () => {},
        removeHeader: () => {},
        writeHead: () => {},
        end: () => {},
        headersSent: false
      };
      
      sessionMiddleware(request as any, mockRes as any, async () => {
        const req = request as any;
        
        // Detailed session debugging for iOS issues
        console.log('🔍 Voice WS Session Check:', {
          hasSession: !!req.session,
          hasPassport: !!req.session?.passport,
          hasUser: !!req.session?.passport?.user,
          cookies: req.headers.cookie,
          userAgent: req.headers['user-agent']
        });
        
        if (!req.session || !req.session.passport || !req.session.passport.user) {
          rejectWithError(401, 'Unauthorized', 'Authentication required. Please sign in again.');
          return;
        }
        
        const userId = typeof req.session.passport.user === 'string' 
          ? req.session.passport.user 
          : req.session.passport.user.id;
        
        if (!userId) {
          rejectWithError(401, 'Unauthorized', 'Invalid session. Please sign in again.');
          return;
        }
        
        try {
          const user = await storage.getUser(userId);
          if (!user || !user.companyId) {
            rejectWithError(401, 'Unauthorized', 'User not found. Please sign in again.');
            return;
          }
          
          voiceWss.handleUpgrade(request, socket, head, (ws) => {
            handleVoiceWebSocket(ws, request, user.id, user.companyId);
          });
        } catch (error) {
          console.error('❌ Error fetching user for voice WebSocket:', error);
          rejectWithError(500, 'Internal Server Error', 'Internal server error');
        }
      });
    } else {
      // Silently reject HMR and other development connections to reduce log noise
      if (pathname === '/' && request.url?.includes('token=')) {
        // This is likely a Vite HMR connection, silently reject without logging
        socket.destroy();
      } else {
        console.log('❌ Unknown WebSocket path, rejecting:', pathname, 'URL:', request.url);
        socket.destroy();
      }
    }
  });
  
  // Google Calendar routes
  app.get("/api/google-calendar/setup-info", requireAuth, async (req, res, next) => {
    try {
      const redirectUri = googleCalendarService.getCurrentRedirectUri();
      const hasCredentials = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
      
      res.json({
        redirectUri,
        hasCredentials,
        instructions: {
          step1: "Go to Google Cloud Console (console.cloud.google.com)",
          step2: "Select your project or create a new one",
          step3: "Navigate to 'APIs & Services' > 'Credentials'",
          step4: "Create or edit your OAuth 2.0 Client ID",
          step5: `Add this EXACT redirect URI to 'Authorized redirect URIs': ${redirectUri}`,
          step6: "Save your changes and try connecting again",
          note: "The redirect URI must match exactly (including https:// and the path)"
        }
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/google-calendar/connect", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Verify SESSION_SECRET is set for secure state signing
      const hmacKey = process.env.SESSION_SECRET;
      if (!hmacKey) {
        return res.status(500).json({ message: "Server configuration error: SESSION_SECRET not set" });
      }
      
      // Generate cryptographically secure state for CSRF protection
      // Include userId in state so callback can identify user even if session is lost
      const nonce = randomBytes(16).toString('hex');
      const expiry = Date.now() + (10 * 60 * 1000); // 10 minutes
      const stateData = `${userId}:${expiry}:${nonce}`;
      
      // Create HMAC signature for state integrity
      const signature = createHmac('sha256', hmacKey).update(stateData).digest('hex');
      const state = Buffer.from(`${stateData}:${signature}`).toString('base64url');
      
      // Also store in session for double-checking when available
      req.session.googleOAuthState = state;
      req.session.googleOAuthStateExpiry = expiry;
      
      const authUrl = googleCalendarService.generateAuthUrl(state);
      res.json({ authUrl });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/google-calendar/callback", async (req, res) => {
    try {
      const { code, state, error: oauthError } = req.query;

      // Handle OAuth errors from Google
      if (oauthError) {
        console.error("Google OAuth error:", oauthError);
        return res.redirect('/settings?google_calendar=error&reason=oauth_denied');
      }

      if (!code || typeof code !== 'string') {
        return res.redirect('/settings?google_calendar=error&reason=no_code');
      }

      if (!state || typeof state !== 'string') {
        return res.redirect('/settings?google_calendar=error&reason=no_state');
      }

      // Verify SESSION_SECRET is set for security
      const hmacKey = process.env.SESSION_SECRET;
      if (!hmacKey) {
        console.error("SESSION_SECRET not configured for OAuth state verification");
        return res.redirect('/settings?google_calendar=error&reason=config_error');
      }

      // Decode and validate state parameter (contains userId, expiry, nonce, signature)
      let userId: string;
      
      try {
        const decodedState = Buffer.from(state, 'base64url').toString('utf-8');
        const parts = decodedState.split(':');
        
        if (parts.length !== 4) {
          return res.redirect('/settings?google_calendar=error&reason=invalid_state');
        }
        
        const [extractedUserId, expiryStr, nonce, signature] = parts;
        const expiry = parseInt(expiryStr, 10);
        
        // Verify signature using timing-safe comparison
        const stateData = `${extractedUserId}:${expiryStr}:${nonce}`;
        const expectedSignature = createHmac('sha256', hmacKey).update(stateData).digest('hex');
        
        if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expectedSignature, 'hex'))) {
          console.error("OAuth state signature mismatch - possible tampering");
          return res.redirect('/settings?google_calendar=error&reason=invalid_signature');
        }
        
        // Check expiry
        if (Date.now() > expiry) {
          return res.redirect('/settings?google_calendar=error&reason=expired');
        }
        
        userId = extractedUserId;
      } catch (stateError) {
        console.error("State decoding error:", stateError);
        return res.redirect('/settings?google_calendar=error&reason=decode_error');
      }

      // Verify user exists in database
      const user = await storage.getUser(userId);
      if (!user) {
        console.error("User not found for OAuth callback:", userId);
        return res.redirect('/settings?google_calendar=error&reason=user_not_found');
      }

      // Clear session state if available
      if (req.session?.googleOAuthState) {
        delete req.session.googleOAuthState;
        delete req.session.googleOAuthStateExpiry;
      }

      // Exchange code for tokens
      const { accessToken, refreshToken, expiresAt } = await googleCalendarService.exchangeCodeForTokens(code);
      
      // Log the connection for audit trail
      console.log(`🔐 Google Calendar OAuth: User ${userId} (${user.username}) connecting their Google Calendar`);

      // Check if connection already exists
      const existingConnection = await storage.getGoogleCalendarConnection(userId);
      
      if (existingConnection) {
        // Update existing connection
        await storage.updateGoogleCalendarConnection(userId, {
          accessToken,
          refreshToken,
          tokenExpiresAt: expiresAt,
          isConnected: true
        });
      } else {
        // Create new connection
        await storage.createGoogleCalendarConnection({
          userId,
          accessToken,
          refreshToken,
          tokenExpiresAt: expiresAt,
          isConnected: true
        });
      }

      // Auto-select primary calendar after successful connection
      try {
        const calendars = await googleCalendarService.listCalendars(userId);
        const primaryCalendar = calendars.find(c => c.primary) || calendars[0];
        if (primaryCalendar) {
          await storage.updateGoogleCalendarConnection(userId, {
            selectedCalendarId: primaryCalendar.id,
            selectedCalendarName: primaryCalendar.summary
          });
          console.log(`📅 Auto-selected primary calendar: ${primaryCalendar.summary} for user ${userId}`);
        }
      } catch (calendarError) {
        // Non-fatal error - user can still select calendar manually
        console.error("Failed to auto-select calendar:", calendarError);
      }

      // Redirect back to settings page with success message
      res.redirect('/settings?google_calendar=connected');
    } catch (error) {
      console.error("Google Calendar callback error:", error);
      // Redirect to settings with generic error
      res.redirect('/settings?google_calendar=error&reason=exchange_failed');
    }
  });

  app.get("/api/google-calendar/calendars", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const calendars = await googleCalendarService.listCalendars(userId);
      // Filter to only calendars the user can read from (owner, writer, reader roles)
      const readableCalendars = calendars.filter(c => 
        c.accessRole === 'owner' || c.accessRole === 'writer' || c.accessRole === 'reader'
      );
      res.json(readableCalendars);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/google-calendar/select", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { calendarId, calendarName } = req.body;

      if (!calendarId) {
        return res.status(400).json({ message: "Calendar ID required" });
      }

      // Update the selected calendar
      const updatedConnection = await storage.updateGoogleCalendarConnection(userId, {
        selectedCalendarId: calendarId,
        selectedCalendarName: calendarName
      });

      res.json(updatedConnection);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/google-calendar/events", requireAuth, async (req, res, next) => {
    try {
      const { google } = await import('googleapis');
      const userId = req.user!.id;
      const { startDate, endDate, maxResults = 250 } = req.query;

      // Support flexible date parameters like the working implementation
      let timeMin: string;
      let timeMax: string;
      
      if (startDate && endDate) {
        timeMin = new Date(startDate as string).toISOString();
        timeMax = new Date(endDate as string).toISOString();
      } else {
        // Default to today's events
        const now = new Date();
        const endOfDay = new Date();
        endOfDay.setHours(23, 59, 59, 999);
        timeMin = now.toISOString();
        timeMax = endOfDay.toISOString();
      }

      const tokenData = await storage.getGoogleCalendarConnection(userId);
      if (!tokenData) {
        return res.status(401).json({ message: "Google Calendar not connected" });
      }

      // Use selected calendar or default to 'primary'
      const calendarId = tokenData.selectedCalendarId || 'primary';

      // Create OAuth2 client with stored credentials like the working implementation
      const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET
      );
      
      oauth2Client.setCredentials({
        access_token: tokenData.accessToken,
        refresh_token: tokenData.refreshToken,
        token_type: 'Bearer',
        expiry_date: tokenData.tokenExpiresAt?.getTime()
      });

      // Create calendar API instance
      const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
      
      // Fetch events from Google Calendar API using selected calendar
      const response = await calendar.events.list({
        calendarId,
        timeMin,
        timeMax,
        maxResults: parseInt(maxResults as string, 10),
        singleEvents: true,
        orderBy: 'startTime',
      });

      // Transform and clean event data like the working implementation
      const events = response.data.items?.map(event => ({
        id: event.id,
        title: event.summary || 'No title',
        start: event.start?.dateTime || event.start?.date,
        end: event.end?.dateTime || event.end?.date,
        description: event.description,
        location: event.location,
        attendees: event.attendees?.map(a => a.email).filter(Boolean),
        htmlLink: event.htmlLink,
        conferenceData: event.conferenceData ? {
          entryPoints: event.conferenceData.entryPoints?.map(ep => ({
            uri: ep.uri,
            entryPointType: ep.entryPointType
          }))
        } : undefined
      })) || [];

      res.json({ events });
    } catch (error: any) {
      // Automatic token refresh logic like the working implementation
      if (error.code === 401 || error.message?.includes('invalid_grant')) {
        const tokenData = await storage.getGoogleCalendarConnection(req.user!.id);
        if (tokenData?.refreshToken) {
          const { google } = await import('googleapis');
          const oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET
          );
          
          oauth2Client.setCredentials({
            refresh_token: tokenData.refreshToken
          });
          
          const { credentials } = await oauth2Client.refreshAccessToken();
          
          // Update stored token AND ensure isConnected stays true
          await storage.updateGoogleCalendarConnection(req.user!.id, {
            accessToken: credentials.access_token!,
            tokenExpiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : undefined,
            isConnected: true  // Keep connection marked as connected after successful refresh
          });
          
          console.log(`✅ Google Calendar token refreshed for user ${req.user!.id} in events endpoint`);
          
          return res.status(401).json({ 
            message: "Token refreshed, please try again",
            needsRetry: true 
          });
        }
      }
      console.error("Google Calendar events error:", error);
      next(error);
    }
  });

  app.get("/api/google-calendar/connection", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      console.log(`🔗 Checking Google Calendar connection for user ${userId}`);
      
      const connection = await storage.getGoogleCalendarConnection(userId);
      
      if (!connection) {
        console.log(`🔗 No connection record found for user ${userId}`);
        return res.json({ connected: false });
      }

      console.log(`🔗 Connection record found for user ${userId}:`, { 
        isConnected: connection.isConnected,
        hasAccessToken: !!connection.accessToken,
        hasRefreshToken: !!connection.refreshToken,
        tokenExpiresAt: connection.tokenExpiresAt
      });

      // Test connection to ensure it's still valid
      const isValid = await googleCalendarService.testConnection(userId);
      console.log(`🔗 Google Calendar test connection result: ${isValid}`);
      
      if (!isValid) {
        // Mark as disconnected if test fails
        console.log(`🔗 Connection test failed, marking as disconnected`);
        await storage.updateGoogleCalendarConnection(userId, { isConnected: false });
        return res.json({ connected: false });
      }

      // If test passed but isConnected is false (e.g., after token refresh), update it
      if (!connection.isConnected) {
        console.log(`🔗 Test passed, updating isConnected to true`);
        await storage.updateGoogleCalendarConnection(userId, { isConnected: true });
      }

      res.json({
        connected: true,  // Test passed, so connection is valid
        selectedCalendarId: connection.selectedCalendarId,
        selectedCalendarName: connection.selectedCalendarName
      });
    } catch (error) {
      console.error(`🔗 Error checking Google Calendar connection:`, error);
      next(error);
    }
  });

  app.delete("/api/google-calendar/disconnect", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      await storage.deleteGoogleCalendarConnection(userId);
      res.json({ success: true, message: "Google Calendar disconnected successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Google Chat webhook endpoint (required for Google Chat app configuration)
  app.post("/api/google-chat/webhook", (req, res) => {
    const event = req.body;
    console.log('[Google Chat Webhook] Received event:', event?.type || 'unknown');
    
    if (event?.type === 'ADDED_TO_SPACE') {
      res.json({ text: 'Thanks for adding Day Zero!' });
    } else if (event?.type === 'MESSAGE') {
      res.json({ text: 'Day Zero received your message.' });
    } else {
      res.json({});
    }
  });

  app.get("/api/twilio/sms-health", async (_req, res) => {
    try {
      const checks: Record<string, string> = {
        OPENAI_API_KEY: process.env.OPENAI_API_KEY ? 'SET' : 'MISSING',
        TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID ? 'SET' : 'MISSING',
        TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN ? 'SET' : 'MISSING',
        TWILIO_PHONE_NUMBER: process.env.TWILIO_PHONE_NUMBER ? 'SET' : 'MISSING',
        REPLIT_CONNECTORS_HOSTNAME: process.env.REPLIT_CONNECTORS_HOSTNAME ? 'SET' : 'MISSING',
        REPL_IDENTITY: process.env.REPL_IDENTITY ? 'SET' : 'MISSING',
        WEB_REPL_RENEWAL: process.env.WEB_REPL_RENEWAL ? 'SET' : 'MISSING',
        NODE_ENV: process.env.NODE_ENV || 'unset',
        REPLIT_DEPLOYMENT: process.env.REPLIT_DEPLOYMENT || 'unset',
      };

      let twilioConnector = 'not_checked';
      try {
        const { getTwilioClient } = await import('./twilio-sms-service');
        const client = await getTwilioClient();
        twilioConnector = client ? 'OK' : 'FAILED';
      } catch (e: any) {
        twilioConnector = `ERROR: ${e.message}`;
      }

      let dbCheck = 'not_checked';
      try {
        const result = await db.execute(sql`SELECT 1 as ok`);
        dbCheck = 'OK';
      } catch (e: any) {
        dbCheck = `ERROR: ${e.message}`;
      }

      res.json({
        status: 'ok',
        env: checks,
        twilio_connector: twilioConnector,
        database: dbCheck,
        timestamp: new Date().toISOString(),
      });
    } catch (error: any) {
      res.status(500).json({ status: 'error', message: error.message });
    }
  });

  app.post("/api/twilio/sms", async (req, res) => {
    try {
      const { From, Body } = req.body;

      if (!From || !Body) {
        console.log('[Twilio SMS] Missing From or Body in webhook');
        res.type('text/xml').send('<Response></Response>');
        return;
      }

      console.log(`[Twilio SMS] Incoming from ${From}: "${Body.substring(0, 100)}"`);

      res.type('text/xml').send('<Response></Response>');

      handleIncomingSMS(From, Body)
        .then(async (responseParts) => {
          for (const part of responseParts) {
            await sendSMS(From, part);
          }
          console.log(`[Twilio SMS] Sent ${responseParts.length} reply message(s) to ${From}`);
        })
        .catch((err) => {
          console.error('[Twilio SMS] Async processing error:', err?.message, err?.stack?.substring(0, 500));
          sendSMS(From, "Sorry, something went wrong. Please try again.").catch(e =>
            console.error('[Twilio SMS] Failed to send error reply:', e?.message)
          );
        });
    } catch (error) {
      console.error('[Twilio SMS] Webhook error:', error);
      res.type('text/xml').send('<Response></Response>');
    }
  });

  // Update Google Calendar event (change date/time)
  app.patch("/api/google-calendar/events/:eventId", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { eventId } = req.params;
      const { startDateTime, endDateTime, calendarId } = req.body;
      
      if (!startDateTime || !endDateTime) {
        return res.status(400).json({ error: "startDateTime and endDateTime are required" });
      }
      
      const updatedEvent = await googleCalendarService.updateEvent(
        userId,
        eventId,
        {
          start: { dateTime: startDateTime },
          end: { dateTime: endDateTime }
        },
        calendarId
      );
      
      res.json({ success: true, event: updatedEvent });
    } catch (error) {
      console.error('Error updating Google Calendar event:', error);
      next(error);
    }
  });

  // Create Google Calendar event
  app.post("/api/google-calendar/events", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { summary, description, location, startDateTime, endDateTime, calendarId } = req.body;
      
      if (!summary || !startDateTime || !endDateTime) {
        return res.status(400).json({ error: "summary, startDateTime, and endDateTime are required" });
      }
      
      const newEvent = await googleCalendarService.createEvent(
        userId,
        {
          summary,
          description,
          location,
          start: { dateTime: startDateTime },
          end: { dateTime: endDateTime }
        },
        calendarId
      );
      
      res.status(201).json({ success: true, event: newEvent });
    } catch (error) {
      console.error('Error creating Google Calendar event:', error);
      next(error);
    }
  });

  // ===== MEETING SYSTEM API ENDPOINTS =====

  // 1. MEETING TYPES ENDPOINTS
  app.get("/api/meeting-types", requireAuth, async (req, res, next) => {
    try {
      const meetingTypes = await storage.getMeetingTypes();
      res.json(meetingTypes);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/meeting-types/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const meetingType = await storage.getMeetingTypeById(id);
      
      if (!meetingType) {
        return res.status(404).json({ message: "Meeting type not found" });
      }
      
      res.json(meetingType);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/meeting-types", requireAuth, async (req, res, next) => {
    try {
      // Parse the request body without companyId (we'll set it server-side for security)
      const validatedData = insertMeetingTypeSchema.omit({ companyId: true }).parse(req.body);
      const companyId = req.user!.companyId;
      
      // Check if a meeting type with this name already exists for this company
      const existingMeetingType = await storage.getMeetingTypeByNameAndCompany(validatedData.name, companyId);
      
      if (existingMeetingType) {
        // Update the existing meeting type with new agenda template if provided
        if (validatedData.agendaTemplate) {
          const updatedMeetingType = await storage.updateMeetingType(existingMeetingType.id, {
            agendaTemplate: validatedData.agendaTemplate,
            defaultDuration: validatedData.defaultDuration,
            description: validatedData.description,
          });
          return res.status(200).json(updatedMeetingType);
        }
        // Return existing meeting type if no template update needed
        return res.status(200).json(existingMeetingType);
      }
      
      // Add companyId from authenticated user
      const meetingTypeData = {
        ...validatedData,
        companyId
      };
      
      const meetingType = await storage.createMeetingType(meetingTypeData);
      res.status(201).json(meetingType);
    } catch (error) {
      next(error);
    }
  });

  // 2. CORE MEETING ENDPOINTS
  app.post("/api/meetings", requireAuth, async (req, res, next) => {
    try {
      const { attendeeIds, ...meetingData } = req.body;
      const validatedData = insertMeetingSchema.parse(meetingData);
      const userId = req.user!.id;
      
      // SECURITY: Check user access to team before creating meeting
      if (!await checkUserAccessToTeam(userId, validatedData.teamId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      // Create meeting
      const meeting = await storage.createMeeting(validatedData, userId);
      
      // Add attendees if provided
      if (attendeeIds && Array.isArray(attendeeIds) && attendeeIds.length > 0) {
        await storage.addMeetingAttendees(meeting.id, attendeeIds);
      }
      
      // Return complete meeting with sessions and attendees
      const completeMeeting = await storage.getMeetingById(meeting.id);
      res.status(201).json(completeMeeting);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/meetings/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before fetching details
      if (!await checkUserAccessToMeeting(userId, id, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const meeting = await storage.getMeetingById(id);
      
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      res.json(meeting);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/teams/:teamId/meetings", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const { status, limit = 10, offset = 0 } = req.query;
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      const options: any = {
        limit: parseInt(limit as string),
        offset: parseInt(offset as string)
      };
      
      if (status) {
        options.status = (status as string).split(',');
      }
      
      // Handle "ALL" teams - get meetings from all user's teams
      if (teamId === "ALL") {
        const meetings = await storage.getMeetingsByAllTeams(userId, companyId, options);
        return res.json(meetings);
      }
      
      // SECURITY: Check user access to team before fetching meetings
      if (!await checkUserAccessToTeam(userId, teamId, companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      const meetings = await storage.getTeamMeetings(teamId, options);
      res.json(meetings);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/meetings/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before updating
      if (!await checkUserAccessToMeeting(userId, id, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const existingMeeting = await storage.getMeetingById(id);
      if (!existingMeeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const updatedMeeting = await storage.updateMeeting(id, updates);
      res.json(updatedMeeting);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/meetings/:id/start", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before starting
      if (!await checkUserAccessToMeeting(userId, id, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const existingMeeting = await storage.getMeetingById(id);
      if (!existingMeeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // SECURITY: Validate state transition
      if (!existingMeeting.status) {
        return res.status(400).json({ message: "Meeting status is invalid" });
      }
      const stateValidation = validateMeetingStateTransition(existingMeeting.status, 'in_progress', 'start');
      if (!stateValidation.valid) {
        return res.status(409).json({ message: stateValidation.error });
      }
      
      const meeting = await storage.startMeeting(id);
      res.json(meeting);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/meetings/:id/pause", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before pausing
      if (!await checkUserAccessToMeeting(userId, id, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const existingMeeting = await storage.getMeetingById(id);
      if (!existingMeeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // SECURITY: Validate state transition
      if (!existingMeeting.status) {
        return res.status(400).json({ message: "Meeting status is invalid" });
      }
      const stateValidation = validateMeetingStateTransition(existingMeeting.status, 'paused', 'pause');
      if (!stateValidation.valid) {
        return res.status(409).json({ message: stateValidation.error });
      }
      
      const meeting = await storage.pauseMeeting(id);
      res.json(meeting);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/meetings/:id/resume", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before resuming
      if (!await checkUserAccessToMeeting(userId, id, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const existingMeeting = await storage.getMeetingById(id);
      if (!existingMeeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // SECURITY: Validate state transition
      if (!existingMeeting.status) {
        return res.status(400).json({ message: "Meeting status is invalid" });
      }
      const stateValidation = validateMeetingStateTransition(existingMeeting.status, 'in_progress', 'resume');
      if (!stateValidation.valid) {
        return res.status(409).json({ message: stateValidation.error });
      }
      
      const meeting = await storage.resumeMeeting(id);
      res.json(meeting);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/meetings/:id/complete", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { notes } = req.body;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before completing
      if (!await checkUserAccessToMeeting(userId, id, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const existingMeeting = await storage.getMeetingById(id);
      if (!existingMeeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // SECURITY: Validate state transition
      if (!existingMeeting.status) {
        return res.status(400).json({ message: "Meeting status is invalid" });
      }
      const stateValidation = validateMeetingStateTransition(existingMeeting.status, 'completed', 'complete');
      if (!stateValidation.valid) {
        return res.status(409).json({ message: stateValidation.error });
      }
      
      const meeting = await storage.completeMeeting(id, notes);
      
      // Auto-archive done headlines for this team
      if (meeting.teamId) {
        try {
          await storage.archiveDoneHeadlines(meeting.teamId);
          console.log(`📰 Archived done headlines for team ${meeting.teamId} after meeting completed`);
        } catch (archiveError) {
          console.error('Failed to archive done headlines:', archiveError);
          // Don't fail the meeting completion if headline archiving fails
        }
      }
      
      res.json(meeting);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/meetings/:id/cancel", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before canceling
      if (!await checkUserAccessToMeeting(userId, id, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const existingMeeting = await storage.getMeetingById(id);
      if (!existingMeeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // SECURITY: Validate state transition
      if (!existingMeeting.status) {
        return res.status(400).json({ message: "Meeting status is invalid" });
      }
      const stateValidation = validateMeetingStateTransition(existingMeeting.status, 'cancelled', 'cancel');
      if (!stateValidation.valid) {
        return res.status(409).json({ message: stateValidation.error });
      }
      
      const meeting = await storage.cancelMeeting(id);
      res.json(meeting);
    } catch (error) {
      next(error);
    }
  });

  // 3. MEETING SESSION/AGENDA ENDPOINTS
  app.get("/api/meetings/:meetingId/sessions", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before fetching sessions
      if (!await checkUserAccessToMeeting(userId, meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const sessions = await storage.getMeetingSessions(meetingId);
      res.json(sessions);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/meetings/:meetingId/sessions", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const agendaSections = req.body;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before creating sessions
      if (!await checkUserAccessToMeeting(userId, meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      // Validate each agenda section
      const validatedSections = agendaSections.map((section: any) => 
        insertMeetingSessionSchema.parse({ ...section, meetingId })
      );
      
      const sessions = await storage.createMeetingSessions(meetingId, validatedSections);
      res.status(201).json(sessions);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/sessions/:sessionId/start", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Get session to check meeting access
      const existingSession = await storage.getMeetingSession(sessionId);
      if (!existingSession) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      // SECURITY: Check user access to meeting before starting session
      if (!await checkUserAccessToMeeting(userId, existingSession.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const session = await storage.startMeetingSession(sessionId);
      res.json(session);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/sessions/:sessionId/complete", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const { notes } = req.body;
      const userId = req.user!.id;
      
      // SECURITY: Get session to check meeting access
      const existingSession = await storage.getMeetingSession(sessionId);
      if (!existingSession) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      // SECURITY: Check user access to meeting before completing session
      if (!await checkUserAccessToMeeting(userId, existingSession.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const session = await storage.completeMeetingSession(sessionId, notes);
      res.json(session);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/sessions/:sessionId/notes", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const { notes } = req.body;
      const userId = req.user!.id;
      
      // SECURITY: Validate input
      if (typeof notes !== 'string') {
        return res.status(400).json({ message: "Notes must be a string" });
      }
      
      // SECURITY: Get session to check meeting access
      const existingSession = await storage.getMeetingSession(sessionId);
      if (!existingSession) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      // SECURITY: Check user access to meeting before updating notes
      if (!await checkUserAccessToMeeting(userId, existingSession.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const session = await storage.updateMeetingSessionNotes(sessionId, notes);
      res.json(session);
    } catch (error) {
      next(error);
    }
  });

  // CRITICAL: Add missing session pause/resume/skip endpoints
  app.post("/api/sessions/:sessionId/pause", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      
      const existingSession = await storage.getMeetingSession(sessionId);
      if (!existingSession) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      // SECURITY: Check user access to meeting before pausing session
      if (!await checkUserAccessToMeeting(userId, existingSession.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const session = await storage.pauseMeetingSession(sessionId);
      res.json(session);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/sessions/:sessionId/resume", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      
      const existingSession = await storage.getMeetingSession(sessionId);
      if (!existingSession) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      // SECURITY: Check user access to meeting before resuming session
      if (!await checkUserAccessToMeeting(userId, existingSession.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const session = await storage.resumeMeetingSession(sessionId);
      res.json(session);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/sessions/:sessionId/skip", requireAuth, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user!.id;
      
      const existingSession = await storage.getMeetingSession(sessionId);
      if (!existingSession) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      // SECURITY: Check user access to meeting before skipping session
      if (!await checkUserAccessToMeeting(userId, existingSession.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const session = await storage.skipMeetingSession(sessionId);
      res.json(session);
    } catch (error) {
      next(error);
    }
  });

  // 4. MEETING SECTION TIMING ENDPOINTS
  const sectionKeySchema = z.object({
    sectionKey: z.enum(['overview', 'goals', 'scorecard', 'headlines', 'todos', 'segue'])
  });

  app.post("/api/meetings/:meetingId/sections/enter", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const userId = req.user!.id;
      
      // Validate meetingId parameter exists
      if (!meetingId) {
        return res.status(400).json({ message: "Meeting ID is required" });
      }
      
      // Validate request body
      const validatedData = sectionKeySchema.parse(req.body);
      const { sectionKey } = validatedData;
      
      // SECURITY: Check user access to meeting before tracking section
      if (!await checkUserAccessToMeeting(userId, meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const sectionData = await storage.enterSection(meetingId, sectionKey, new Date());
      res.json(sectionData);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid section key", errors: error.errors });
      }
      next(error);
    }
  });

  app.post("/api/meetings/:meetingId/sections/leave", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const userId = req.user!.id;
      
      // Validate meetingId parameter exists
      if (!meetingId) {
        return res.status(400).json({ message: "Meeting ID is required" });
      }
      
      // Validate request body
      const validatedData = sectionKeySchema.parse(req.body);
      const { sectionKey } = validatedData;
      
      // SECURITY: Check user access to meeting before tracking section
      if (!await checkUserAccessToMeeting(userId, meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const sectionData = await storage.leaveSection(meetingId, sectionKey, new Date());
      res.json(sectionData);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid section key", errors: error.errors });
      }
      next(error);
    }
  });

  app.get("/api/meetings/:meetingId/sections", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const userId = req.user!.id;
      
      // Validate meetingId parameter exists
      if (!meetingId) {
        return res.status(400).json({ message: "Meeting ID is required" });
      }
      
      // SECURITY: Check user access to meeting before fetching section data
      if (!await checkUserAccessToMeeting(userId, meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const sectionTimes = await storage.getMeetingSectionTimes(meetingId);
      res.json(sectionTimes);
    } catch (error) {
      next(error);
    }
  });

  // 5. MEETING ATTENDEE ENDPOINTS
  app.get("/api/meetings/:meetingId/attendees", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to meeting before fetching attendees
      if (!await checkUserAccessToMeeting(userId, meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const attendees = await storage.getMeetingAttendees(meetingId);
      res.json(attendees);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/meetings/:meetingId/attendees", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const { userIds } = req.body;
      const userId = req.user!.id;
      
      // SECURITY: Validate input
      if (!Array.isArray(userIds) || userIds.length === 0) {
        return res.status(400).json({ message: "userIds must be a non-empty array" });
      }
      
      // SECURITY: Check user access to meeting before adding attendees
      if (!await checkUserAccessToMeeting(userId, meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      // Check meeting exists
      const meeting = await storage.getMeetingById(meetingId);
      if (!meeting) {
        return res.status(404).json({ message: "Meeting not found" });
      }
      
      const attendees = await storage.addMeetingAttendees(meetingId, userIds);
      res.status(201).json(attendees);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/attendees/:attendeeId/status", requireAuth, async (req, res, next) => {
    try {
      const { attendeeId } = req.params;
      const { status } = req.body;
      const userId = req.user!.id;
      
      // SECURITY: Validate input
      if (!status || !['invited', 'accepted', 'declined', 'attended'].includes(status)) {
        return res.status(400).json({ message: "Invalid status" });
      }
      
      // SECURITY: Get attendee to check meeting access
      const existingAttendee = await storage.getMeetingAttendee(attendeeId);
      if (!existingAttendee) {
        return res.status(404).json({ message: "Attendee not found" });
      }
      
      // SECURITY: Check user access to meeting before updating attendee status
      if (!await checkUserAccessToMeeting(userId, existingAttendee.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const attendee = await storage.updateAttendeeStatus(attendeeId, status);
      res.json(attendee);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/attendees/:attendeeId/join", requireAuth, async (req, res, next) => {
    try {
      const { attendeeId } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Get attendee to check meeting access
      const existingAttendee = await storage.getMeetingAttendee(attendeeId);
      if (!existingAttendee) {
        return res.status(404).json({ message: "Attendee not found" });
      }
      
      // SECURITY: Check user access to meeting before joining
      if (!await checkUserAccessToMeeting(userId, existingAttendee.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const attendee = await storage.recordAttendeeJoin(attendeeId);
      res.json(attendee);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/attendees/:attendeeId/leave", requireAuth, async (req, res, next) => {
    try {
      const { attendeeId } = req.params;
      const userId = req.user!.id;
      
      // SECURITY: Get attendee to check meeting access
      const existingAttendee = await storage.getMeetingAttendee(attendeeId);
      if (!existingAttendee) {
        return res.status(404).json({ message: "Attendee not found" });
      }
      
      // SECURITY: Check user access to meeting before leaving
      if (!await checkUserAccessToMeeting(userId, existingAttendee.meetingId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this meeting" });
      }
      
      const attendee = await storage.recordAttendeeLeave(attendeeId);
      res.json(attendee);
    } catch (error) {
      next(error);
    }
  });

  // 5. MEETING ANALYTICS & HISTORY ENDPOINTS
  app.get("/api/teams/:teamId/meetings/history", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const { limit = 20 } = req.query;
      const userId = req.user!.id;
      
      // SECURITY: Check user access to team before fetching meeting history
      if (!await checkUserAccessToTeam(userId, teamId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      const history = await storage.getMeetingHistory(teamId, parseInt(limit as string));
      res.json(history);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/teams/:teamId/meetings/stats", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const { start, end } = req.query;
      const userId = req.user!.id;
      
      // SECURITY: Validate input
      if (!start || !end) {
        return res.status(400).json({ message: "Start and end dates required" });
      }
      
      // SECURITY: Check user access to team before fetching meeting stats
      if (!await checkUserAccessToTeam(userId, teamId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      const stats = await storage.getMeetingStats(teamId, {
        start: new Date(start as string),
        end: new Date(end as string)
      });
      res.json(stats);
    } catch (error) {
      next(error);
    }
  });

  // ====================================================================
  // MEETING AGENDA MANAGEMENT
  // ====================================================================

  // Get all agendas for a team
  app.get("/api/teams/:teamId/meeting-agendas", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      
      if (!await checkUserAccessToTeam(userId, teamId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      const agendas = await storage.getMeetingAgendas(teamId);
      // Map section.title to section.name for frontend compatibility
      const agendasWithMappedSections = agendas.map(agenda => ({
        ...agenda,
        sections: agenda.sections.map(section => ({
          ...section,
          name: section.title, // Map title to name for frontend
        })),
      }));
      res.json(agendasWithMappedSections);
    } catch (error) {
      next(error);
    }
  });

  // Get specific agenda by ID
  app.get("/api/meeting-agendas/:agendaId", requireAuth, async (req, res, next) => {
    try {
      const { agendaId } = req.params;
      const agenda = await storage.getMeetingAgendaById(agendaId);
      
      if (!agenda) {
        return res.status(404).json({ message: "Agenda not found" });
      }
      
      // Map section.title to section.name for frontend compatibility
      const agendaWithMappedSections = {
        ...agenda,
        sections: agenda.sections.map(section => ({
          ...section,
          name: section.title,
        })),
      };
      res.json(agendaWithMappedSections);
    } catch (error) {
      next(error);
    }
  });

  // Get default agenda for a team
  app.get("/api/teams/:teamId/meeting-agendas/default", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      
      if (!await checkUserAccessToTeam(userId, teamId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      const agenda = await storage.getDefaultMeetingAgenda(teamId);
      if (!agenda) {
        return res.json(null);
      }
      
      // Map section.title to section.name for frontend compatibility
      const agendaWithMappedSections = {
        ...agenda,
        sections: agenda.sections.map(section => ({
          ...section,
          name: section.title,
        })),
      };
      res.json(agendaWithMappedSections);
    } catch (error) {
      next(error);
    }
  });

  // Create a new agenda
  app.post("/api/teams/:teamId/meeting-agendas", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user!.id;
      
      if (!await checkUserAccessToTeam(userId, teamId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      const { name, description, isDefault } = req.body;
      
      const agenda = await storage.createMeetingAgenda(
        { teamId, name, description, isDefault: isDefault || false },
        userId
      );
      
      res.status(201).json(agenda);
    } catch (error) {
      next(error);
    }
  });

  // Update an agenda
  app.patch("/api/meeting-agendas/:agendaId", requireAuth, async (req, res, next) => {
    try {
      const { agendaId } = req.params;
      const updates = req.body;
      
      const agenda = await storage.updateMeetingAgenda(agendaId, updates);
      res.json(agenda);
    } catch (error) {
      next(error);
    }
  });

  // Delete an agenda
  app.delete("/api/meeting-agendas/:agendaId", requireAuth, async (req, res, next) => {
    try {
      const { agendaId } = req.params;
      await storage.deleteMeetingAgenda(agendaId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Set default agenda for a team
  app.post("/api/teams/:teamId/meeting-agendas/:agendaId/set-default", requireAuth, async (req, res, next) => {
    try {
      const { teamId, agendaId } = req.params;
      const userId = req.user!.id;
      
      if (!await checkUserAccessToTeam(userId, teamId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      await storage.setDefaultMeetingAgenda(teamId, agendaId);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // ====================================================================
  // MEETING AGENDA SECTION MANAGEMENT
  // ====================================================================

  // Add a section to an agenda
  app.post("/api/meeting-agendas/:agendaId/sections", requireAuth, async (req, res, next) => {
    try {
      const { agendaId } = req.params;
      const { name, description, durationMinutes, sortOrder, blockType } = req.body;
      
      const section = await storage.createMeetingAgendaSection({
        agendaId,
        title: name, // Map frontend 'name' to database 'title'
        description,
        durationMinutes: durationMinutes || 5,
        sortOrder: sortOrder || 0,
        blockType: blockType || "custom"
      });
      
      // Map title back to name for frontend compatibility
      res.status(201).json({ ...section, name: section.title });
    } catch (error) {
      next(error);
    }
  });

  // Update a section
  app.patch("/api/meeting-agenda-sections/:sectionId", requireAuth, async (req, res, next) => {
    try {
      const { sectionId } = req.params;
      const { name, ...otherUpdates } = req.body;
      
      // Map frontend 'name' to database 'title'
      const updates = {
        ...otherUpdates,
        ...(name !== undefined ? { title: name } : {}),
      };
      
      const section = await storage.updateMeetingAgendaSection(sectionId, updates);
      // Map title back to name for frontend compatibility
      res.json({ ...section, name: section.title });
    } catch (error) {
      next(error);
    }
  });

  // Delete a section
  app.delete("/api/meeting-agenda-sections/:sectionId", requireAuth, async (req, res, next) => {
    try {
      const { sectionId } = req.params;
      await storage.deleteMeetingAgendaSection(sectionId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Reorder sections
  app.post("/api/meeting-agendas/:agendaId/sections/reorder", requireAuth, async (req, res, next) => {
    try {
      const { agendaId } = req.params;
      const { sectionIds } = req.body;
      
      if (!Array.isArray(sectionIds)) {
        return res.status(400).json({ message: "sectionIds must be an array" });
      }
      
      await storage.reorderMeetingAgendaSections(agendaId, sectionIds);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  // ====================================================================
  // MEETING ATTENDEE FEEDBACK/RATINGS
  // ====================================================================

  // Get all feedback for a meeting
  app.get("/api/meetings/:meetingId/feedback", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const feedback = await storage.getMeetingFeedback(meetingId);
      res.json(feedback);
    } catch (error) {
      next(error);
    }
  });

  // Submit feedback for a meeting
  app.post("/api/meetings/:meetingId/feedback", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const userId = req.user!.id;
      const { rating, notes, isAbsent } = req.body;
      
      if (!isAbsent && (rating === undefined || rating === null)) {
        return res.status(400).json({ message: "Rating is required unless marked absent" });
      }
      
      if (!isAbsent && (rating < 1 || rating > 10)) {
        return res.status(400).json({ message: "Rating must be between 1 and 10" });
      }
      
      const feedback = await storage.submitMeetingFeedback({
        meetingId,
        userId,
        rating: isAbsent ? null : rating,
        notes: notes || null,
        isAbsent: isAbsent || false
      });
      
      res.status(201).json(feedback);
    } catch (error) {
      next(error);
    }
  });

  // Mark attendee as absent
  app.post("/api/meetings/:meetingId/attendees/:userId/absent", requireAuth, async (req, res, next) => {
    try {
      const { meetingId, userId } = req.params;
      const feedback = await storage.markAttendeeAbsent(meetingId, userId);
      res.json(feedback);
    } catch (error) {
      next(error);
    }
  });

  // Get average rating for a meeting
  app.get("/api/meetings/:meetingId/average-rating", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      const averageRating = await storage.getMeetingAverageRating(meetingId);
      res.json({ averageRating });
    } catch (error) {
      next(error);
    }
  });

  // Check if all attendees have submitted feedback (for blocking meeting completion)
  app.get("/api/meetings/:meetingId/feedback-status", requireAuth, async (req, res, next) => {
    try {
      const { meetingId } = req.params;
      
      // Get all attendees and all feedback
      const [attendees, feedback] = await Promise.all([
        storage.getMeetingAttendees(meetingId),
        storage.getMeetingFeedback(meetingId)
      ]);
      
      const feedbackUserIds = new Set(feedback.map(f => f.userId));
      const missingFeedback = attendees.filter(a => !feedbackUserIds.has(a.userId));
      
      res.json({
        totalAttendees: attendees.length,
        feedbackReceived: feedback.length,
        allFeedbackSubmitted: missingFeedback.length === 0,
        missingFeedback: missingFeedback.map(a => ({ userId: a.userId, name: a.user.name }))
      });
    } catch (error) {
      next(error);
    }
  });

  // 6. TEAM DATA INTEGRATION ENDPOINT
  app.get("/api/teams/:teamId/meeting-data", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      
      // Fetch comprehensive team data for meeting context
      const [goals, todos, scorecards, headlines, issues, teamStats, teamMembers] = await Promise.all([
        storage.getGoalsByTeam(teamId),
        storage.getTodosByTeam(teamId),
        storage.getScorecardsByTeam(teamId),
        storage.getHeadlines([teamId]),
        storage.getIssuesByTeam(teamId),
        storage.getDashboardStats(teamId),
        storage.getTeamMembers(teamId)
      ]);
      
      
      res.json({
        goals,
        todos,
        scorecards,
        headlines,
        issues,
        stats: teamStats,
        teamMembers
      });
    } catch (error) {
      next(error);
    }
  });

  // Inbound Email Webhook Endpoint for SendGrid Inbound Parse
  app.post("/api/email/inbound", upload.any(), async (req, res, next) => {
    const startTime = Date.now();
    let parsedEmail: any = null;
    let user: any = null;
    
    try {
      console.log("[WEBHOOK] Received SendGrid Inbound Parse webhook request");
      const clientIP = getClientIP(req);
      console.log("[WEBHOOK] Request details:", {
        contentType: req.headers['content-type'],
        clientIP: clientIP,
        bodyKeys: Object.keys(req.body || {}),
        filesCount: req.files ? req.files.length : 0
      });
      
      // Verify IP allowlist if enabled
      if (isIPVerificationEnabled()) {
        const isValidIP = verifyInboundParseIP(clientIP);
        if (!isValidIP) {
          console.error(`[WEBHOOK] Unauthorized IP: ${clientIP}`);
          return res.status(403).json({ error: "Unauthorized IP", status: "failed" });
        }
        console.log(`[WEBHOOK] IP verification passed for ${clientIP}`);
      } else {
        console.warn("[WEBHOOK] IP verification disabled - set SENDGRID_INBOUND_IP_VERIFICATION=true to enable");
      }
      
      // Log form data structure for debugging
      console.log("[WEBHOOK] Multipart form data received:", {
        bodyKeys: Object.keys(req.body || {}),
        hasAttachments: req.files && (Array.isArray(req.files) ? req.files.length > 0 : Object.keys(req.files).length > 0)
      });
      
      // Parse SendGrid Inbound Parse payload (multipart/form-data)
      parsedEmail = parseSendGridInboundParse(req.body);
      if (!parsedEmail) {
        console.error("[WEBHOOK] Failed to parse SendGrid Inbound Parse payload");
        return res.status(200).json({ error: "Invalid payload format", status: "failed" });
      }
      
      console.log("[WEBHOOK] Parsed email:", {
        messageId: parsedEmail.messageId,
        recipient: parsedEmail.recipient,
        sender: parsedEmail.sender,
        subject: parsedEmail.subject,
        provider: parsedEmail.provider
      });
      
      // Validate email data
      const validationErrors = validateEmailData(parsedEmail);
      if (validationErrors.length > 0) {
        console.error("[WEBHOOK] Email validation failed:", validationErrors);
        return res.status(200).json({ 
          error: `Validation failed: ${validationErrors.join(', ')}`, 
          status: "failed" 
        });
      }
      
      // Check for duplicate processing (idempotency)
      const existingEvent = await storage.getInboundEmailEventByMessageId(parsedEmail.messageId);
      if (existingEvent) {
        console.log("[WEBHOOK] Email already processed (messageId:", parsedEmail.messageId, ")");
        return res.status(200).json({ 
          message: "Email already processed", 
          status: "duplicate",
          todoId: null 
        });
      }
      
      // Extract user token from recipient email
      const tokenData = extractTokenFromEmail(parsedEmail.recipient);
      if (!tokenData) {
        console.error("[WEBHOOK] Invalid recipient email format:", parsedEmail.recipient);
        
        // Log the failed event
        await storage.createInboundEmailEvent({
          userId: 'unknown',
          provider: parsedEmail.provider,
          messageId: parsedEmail.messageId,
          receivedAt: parsedEmail.timestamp,
          recipient: parsedEmail.recipient,
          fromEmail: parsedEmail.sender,
          subject: parsedEmail.subject,
          status: 'failed',
          error: 'Invalid recipient email format'
        });
        
        return res.status(200).json({ 
          error: "Invalid recipient email format", 
          status: "failed" 
        });
      }
      
      // Find user by inbound email token
      user = await storage.getUserByInboundToken(tokenData.token);
      if (!user) {
        console.error("[WEBHOOK] User not found or inbound email disabled for token");
        
        // Log the failed event
        await storage.createInboundEmailEvent({
          userId: tokenData.userId,
          provider: parsedEmail.provider,
          messageId: parsedEmail.messageId,
          receivedAt: parsedEmail.timestamp,
          recipient: parsedEmail.recipient,
          fromEmail: parsedEmail.sender,
          subject: parsedEmail.subject,
          status: 'failed',
          error: 'User not found or inbound email disabled'
        });
        
        return res.status(200).json({ 
          error: "User not found or inbound email disabled", 
          status: "failed" 
        });
      }
      
      // Verify token matches user ID (additional security check)
      if (user.id !== tokenData.userId) {
        console.error("[WEBHOOK] User ID mismatch in token");
        
        await storage.createInboundEmailEvent({
          userId: tokenData.userId,
          provider: parsedEmail.provider,
          messageId: parsedEmail.messageId,
          receivedAt: parsedEmail.timestamp,
          recipient: parsedEmail.recipient,
          fromEmail: parsedEmail.sender,
          subject: parsedEmail.subject,
          status: 'failed',
          error: 'User ID mismatch in token'
        });
        
        return res.status(200).json({ 
          error: "Authentication failed", 
          status: "failed" 
        });
      }
      
      console.log("[WEBHOOK] Found user:", { id: user.id, name: user.name, timezone: user.timezone });
      
      // Get user's teams to find private team
      const userTeams = await storage.getUserTeams(user.id);
      if (userTeams.length === 0) {
        console.error("[WEBHOOK] User has no teams:", user.id);
        
        await storage.createInboundEmailEvent({
          userId: user.id,
          provider: parsedEmail.provider,
          messageId: parsedEmail.messageId,
          receivedAt: parsedEmail.timestamp,
          recipient: parsedEmail.recipient,
          fromEmail: parsedEmail.sender,
          subject: parsedEmail.subject,
          status: 'failed',
          error: 'User has no teams assigned'
        });
        
        return res.status(200).json({ 
          error: "User has no teams assigned", 
          status: "failed" 
        });
      }
      
      // Find user's private team (or use first team as fallback)
      const privateTeam = userTeams.find(t => 
        t.name.toLowerCase().includes("private") || 
        t.isPrivate === true ||
        t.leaderId === user.id
      ) || userTeams[0]; // Fallback to first team
      
      console.log("[WEBHOOK] Selected team:", { id: privateTeam.id, name: privateTeam.name });
      
      // Extract and clean email content
      const textContent = extractTextContent(parsedEmail.textBody, parsedEmail.htmlBody);
      const cleanedContent = sanitizeContent(textContent);
      const cleanedSubject = sanitizeContent(parsedEmail.subject);
      
      // Create due date (5 PM on the same day in user's timezone, converted to UTC)
      const userTimezone = user.timezone || 'UTC';
      const dueDate = createTodoDueDate(parsedEmail.timestamp, userTimezone);
      
      console.log("[WEBHOOK] Creating todo:", {
        userId: user.id,
        subject: parsedEmail.subject,
        dueDate: dueDate.toISOString(),
        priority: 'medium',
        userTimezone,
        receivedAt: parsedEmail.timestamp.toISOString()
      });
      
      // Create the todo
      const newTodo = await storage.createTodo({
        title: cleanedSubject,
        description: cleanedContent || `Email from: ${parsedEmail.sender}`,
        priority: "3" as const, // Medium priority
        status: "not_started" as const,
        teamId: privateTeam.id,
        assigneeId: user.id,
        createdBy: user.id,
        dueDate
      });
      
      console.log("[WEBHOOK] Created todo:", { id: newTodo.id, title: newTodo.title });
      
      // Create activity log for the todo
      try {
        await storage.createTodoActivity({
          todoId: newTodo.id,
          userId: user.id,
          action: 'created',
          changes: JSON.stringify({ 
            created_via: 'inbound_email',
            sender: parsedEmail.sender,
            messageId: parsedEmail.messageId,
            subject: parsedEmail.subject
          })
        });
      } catch (activityError) {
        console.warn("[WEBHOOK] Failed to create todo activity:", activityError);
        // Don't fail the entire request for activity logging issues
      }
      
      // Log successful processing
      const processingTime = Date.now() - startTime;
      await storage.createInboundEmailEvent({
        userId: user.id,
        provider: parsedEmail.provider,
        messageId: parsedEmail.messageId,
        receivedAt: parsedEmail.timestamp,
        recipient: parsedEmail.recipient,
        fromEmail: parsedEmail.sender,
        subject: parsedEmail.subject,
        status: 'success'
      });
      
      console.log(`[WEBHOOK] Successfully processed inbound email in ${processingTime}ms - Created todo ${newTodo.id}`);
      
      return res.status(200).json({ 
        message: "Todo created successfully from inbound email", 
        status: "success",
        todoId: newTodo.id,
        processingTimeMs: processingTime
      });
      
    } catch (error) {
      const processingTime = Date.now() - startTime;
      console.error("[WEBHOOK] Error processing inbound email:", error);
      
      // Log the error event if we have enough info
      if (parsedEmail && user) {
        try {
          await storage.createInboundEmailEvent({
            userId: user.id,
            provider: parsedEmail.provider,
            messageId: parsedEmail.messageId,
            receivedAt: parsedEmail.timestamp,
            recipient: parsedEmail.recipient,
            fromEmail: parsedEmail.sender,
            subject: parsedEmail.subject,
            status: 'failed',
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        } catch (logError) {
          console.error("[WEBHOOK] Failed to log error event:", logError);
        }
      }
      
      // Always return 200 OK to prevent webhook retries
      return res.status(200).json({ 
        error: "Internal processing error", 
        status: "failed",
        processingTimeMs: processingTime
      });
    }
  });

  // Limitless AI Integration routes
  app.get("/api/limitless/settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;

      const user = await storage.getUser(userId);
      
      // Return connection status and team preference, never the actual API key
      res.json({ 
        connected: !!user?.limitlessApiKey,
        hasApiKey: !!user?.limitlessApiKey,
        teamId: user?.limitlessTeamId || null
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/limitless/settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { apiKey, teamId } = req.body;

      // Update user's Limitless settings (API key and/or team preference)
      const updates: Record<string, any> = {};
      
      if (apiKey !== undefined) {
        if (!apiKey) {
          return res.status(400).json({ message: "API key is required" });
        }
        updates.limitlessApiKey = apiKey;
      }
      
      if (teamId !== undefined) {
        updates.limitlessTeamId = teamId || null;
      }

      if (Object.keys(updates).length > 0) {
        await storage.updateUser(userId, updates);
        invalidateUserCache(userId);
      }

      res.json({ success: true, message: "Limitless settings saved successfully", connected: true });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/limitless/settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;

      // Remove user's Limitless API key and team preference
      await storage.updateUser(userId, { limitlessApiKey: null, limitlessTeamId: null });
      invalidateUserCache(userId);

      res.json({ success: true, message: "Limitless settings removed successfully" });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/limitless/lifelogs", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { date, search, sort = 'desc', cursor } = req.query;

      const user = await storage.getUser(userId);
      if (!user?.limitlessApiKey) {
        return res.status(400).json({ message: "Limitless API key not configured. Please add your API key in settings." });
      }

      // Build query parameters
      const params = new URLSearchParams();
      if (date) params.append('date', date as string);
      if (search) params.append('search', search as string);
      if (sort) params.append('sort', sort as string);
      if (cursor) params.append('cursor', cursor as string);

      const timezone = user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
      params.append('timezone', timezone);

      const response = await fetch(
        `https://api.limitless.ai/v1/lifelogs?${params.toString()}`,
        {
          headers: {
            'X-API-Key': user.limitlessApiKey
          }
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          return res.status(401).json({ message: "Invalid Limitless API key. Please check your settings." });
        }
        if (response.status === 429) {
          return res.status(429).json({ message: "Rate limit exceeded. Please try again later." });
        }
        throw new Error(`Limitless API error: ${response.statusText}`);
      }

      const data = await response.json();
      res.json(data);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/limitless/lifelogs/:id", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      const user = await storage.getUser(userId);
      if (!user?.limitlessApiKey) {
        return res.status(400).json({ message: "Limitless API key not configured. Please add your API key in settings." });
      }

      const response = await fetch(
        `https://api.limitless.ai/v1/lifelogs/${id}`,
        {
          headers: {
            'X-API-Key': user.limitlessApiKey
          }
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          return res.status(401).json({ message: "Invalid Limitless API key. Please check your settings." });
        }
        if (response.status === 404) {
          return res.status(404).json({ message: "Lifelog not found." });
        }
        throw new Error(`Limitless API error: ${response.statusText}`);
      }

      const data = await response.json();
      res.json(data);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/limitless/chats", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { cursor } = req.query;

      const user = await storage.getUser(userId);
      if (!user?.limitlessApiKey) {
        return res.status(400).json({ message: "Limitless API key not configured. Please add your API key in settings." });
      }

      const params = new URLSearchParams();
      if (cursor) params.append('cursor', cursor as string);

      const response = await fetch(
        `https://api.limitless.ai/v1/chats?${params.toString()}`,
        {
          headers: {
            'X-API-Key': user.limitlessApiKey
          }
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          return res.status(401).json({ message: "Invalid Limitless API key. Please check your settings." });
        }
        if (response.status === 429) {
          return res.status(429).json({ message: "Rate limit exceeded. Please try again later." });
        }
        throw new Error(`Limitless API error: ${response.statusText}`);
      }

      const data = await response.json();
      res.json(data);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/limitless/chats/:id", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      const user = await storage.getUser(userId);
      if (!user?.limitlessApiKey) {
        return res.status(400).json({ message: "Limitless API key not configured. Please add your API key in settings." });
      }

      const response = await fetch(
        `https://api.limitless.ai/v1/chats/${id}`,
        {
          headers: {
            'X-API-Key': user.limitlessApiKey
          }
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          return res.status(401).json({ message: "Invalid Limitless API key. Please check your settings." });
        }
        if (response.status === 404) {
          return res.status(404).json({ message: "Chat not found." });
        }
        throw new Error(`Limitless API error: ${response.statusText}`);
      }

      const data = await response.json();
      res.json(data);
    } catch (error) {
      next(error);
    }
  });

  // Extract action items from a lifelog using AI
  app.post("/api/limitless/lifelogs/:id/extract-todos", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      const user = await storage.getUser(userId);
      if (!user?.limitlessApiKey) {
        return res.status(400).json({ message: "Limitless API key not configured. Please add your API key in settings." });
      }

      // Validate OpenAI API key
      if (!process.env.OPENAI_API_KEY) {
        return res.status(500).json({ message: "AI service is not configured. Please contact support." });
      }

      // Fetch the lifelog from Limitless API
      const response = await fetch(
        `https://api.limitless.ai/v1/lifelogs/${id}`,
        {
          headers: {
            'X-API-Key': user.limitlessApiKey
          }
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          return res.status(401).json({ message: "Invalid Limitless API key. Please check your settings." });
        }
        if (response.status === 404) {
          return res.status(404).json({ message: "Lifelog not found." });
        }
        throw new Error(`Limitless API error: ${response.statusText}`);
      }

      const data = await response.json();
      const lifelog = data.data?.lifelog;
      
      if (!lifelog || !lifelog.markdown) {
        return res.status(400).json({ message: "No content found in lifelog." });
      }

      // Use OpenAI to extract action items from the lifelog content
      const completion = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: `You are an AI assistant that extracts actionable tasks from conversation transcripts. 
Analyze the conversation and identify concrete action items, tasks, commitments, or things that need to be done.

For each action item, provide:
- title: A clear, concise task title (max 80 characters)
- description: More context about the task if available
- suggestedDueDate: An ISO date string if a deadline is mentioned (e.g., "2025-01-20T00:00:00Z"), or null if no deadline
- priority: Estimate urgency as 1 (highest) to 5 (lowest), default to 3
- assignee: The person's name if mentioned, or null

Return a JSON array of action items. If no clear action items are found, return an empty array.

Example output:
[
  {
    "title": "Send project proposal to client",
    "description": "Follow up on the discussion about the Q1 roadmap",
    "suggestedDueDate": "2025-01-25T00:00:00Z",
    "priority": 2,
    "assignee": "John"
  }
]`
          },
          {
            role: "user",
            content: `Extract action items from this conversation:\n\n${lifelog.markdown}`
          }
        ],
        temperature: 0.3,
        response_format: { type: "json_object" }
      });

      const result = completion.choices[0]?.message?.content;
      let actionItems = [];
      
      if (result) {
        try {
          const parsed = JSON.parse(result);
          // Handle both direct array and wrapped object formats
          actionItems = Array.isArray(parsed) ? parsed : (parsed.actionItems || parsed.items || []);
        } catch (parseError) {
          console.error("Failed to parse OpenAI response:", parseError);
          actionItems = [];
        }
      }

      res.json({
        lifelogId: id,
        lifelogTitle: lifelog.title,
        actionItems,
        count: actionItems.length
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/ai/search-lifelogs", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { query } = req.body;

      if (!query) {
        return res.status(400).json({ message: "Search query is required" });
      }

      const user = await storage.getUser(userId);
      if (!user?.limitlessApiKey) {
        return res.status(200).json({ 
          results: [],
          message: "Limitless API key not configured. User needs to connect their Limitless account in settings."
        });
      }

      // Search lifelogs using natural language query
      const params = new URLSearchParams();
      params.append('search', query);
      params.append('sort', 'desc');

      const response = await fetch(
        `https://api.limitless.ai/v1/lifelogs?${params.toString()}`,
        {
          headers: {
            'X-API-Key': user.limitlessApiKey
          }
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          return res.status(200).json({ 
            results: [],
            message: "Invalid Limitless API key. User needs to reconnect their Limitless account."
          });
        }
        if (response.status === 429) {
          return res.status(200).json({ 
            results: [],
            message: "Limitless API rate limit exceeded. Please try again later."
          });
        }
        throw new Error(`Limitless API error: ${response.statusText}`);
      }

      const data = await response.json();
      const lifelogs = data.data?.lifelogs || [];

      // Format results for AI consumption
      const results = lifelogs.map((lifelog: any) => ({
        id: lifelog.id,
        title: lifelog.title,
        content: lifelog.markdown,
        startTime: lifelog.startTime,
        endTime: lifelog.endTime,
        isStarred: lifelog.isStarred
      }));

      res.json({ 
        results,
        count: results.length,
        message: results.length > 0 
          ? `Found ${results.length} relevant recording(s) from your Limitless pendant.`
          : "No relevant recordings found in your Limitless lifelogs."
      });
    } catch (error) {
      next(error);
    }
  });

  // Middleware to check if user is a super admin (restricted to cory@webware.io)
  const requireSuperAdmin = (req: any, res: any, next: any) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Authentication required" });
    }
    if (req.user?.username !== "cory@webware.io") {
      return res.status(403).json({ message: "Super admin access required" });
    }
    next();
  };

  // Super Admin Routes
  // Get all accounts/companies with statistics
  app.get("/api/admin/accounts", requireSuperAdmin, async (req, res, next) => {
    try {
      const allCompanies = await storage.getAllCompanies();
      
      const accountsWithStats = await Promise.all(
        allCompanies.map(async (company) => {
          // Get all users in this company
          const companyUsers = await storage.getUsersByCompany(company.id);
          
          // Get last login date from any user in the org
          const lastLoginDates = companyUsers
            .map(u => u.lastLogin)
            .filter(Boolean) as Date[];
          const lastLogin = lastLoginDates.length > 0
            ? new Date(Math.max(...lastLoginDates.map(d => d.getTime())))
            : null;
          
          // Get all teams for this company
          const companyTeams = await db.query.teams.findMany({
            where: (teams, { eq }) => eq(teams.companyId, company.id)
          });
          const teamIds = companyTeams.map(t => t.id);
          
          // Count active goals (not archived, not completed/failed/cancelled)
          let activeGoals = [];
          if (teamIds.length > 0) {
            activeGoals = await db.query.goals.findMany({
              where: (goals, { and, inArray, eq, notInArray }) => 
                and(
                  inArray(goals.teamId as any, teamIds),
                  eq(goals.archived, false),
                  notInArray(goals.status, ['completed', 'failed', 'cancelled'])
                )
            });
          }
          
          // Count total todos created
          let totalTodos = [];
          if (teamIds.length > 0) {
            totalTodos = await db.query.todos.findMany({
              where: (todos, { inArray }) => inArray(todos.teamId, teamIds)
            });
          }
          
          // Get knowledge base stats (company-level and team-level items)
          let knowledgeItems: { content: string | null }[] = [];
          if (teamIds.length > 0) {
            // Query company-level and team-level items
            knowledgeItems = await db.query.aiKnowledgeItems.findMany({
              where: (items, { or, eq, inArray: inArrayOp }) => 
                or(
                  eq(items.companyId, company.id),
                  inArrayOp(items.teamId, teamIds)
                ),
              columns: { content: true }
            });
          } else {
            // Query only company-level items (no teams)
            knowledgeItems = await db.query.aiKnowledgeItems.findMany({
              where: (items, { eq }) => eq(items.companyId, company.id),
              columns: { content: true }
            });
          }
          const knowledgeItemCount = knowledgeItems.length;
          // Calculate data size in bytes (content is stored as text)
          const knowledgeDataSize = knowledgeItems.reduce((total, item) => {
            const contentLength = item.content ? new TextEncoder().encode(item.content).length : 0;
            return total + contentLength;
          }, 0);
          
          return {
            id: company.id,
            name: company.name,
            dateCreated: company.createdAt,
            lastLogin,
            userCount: companyUsers.length,
            activeGoalsCount: activeGoals.length,
            totalTodosCount: totalTodos.length,
            knowledgeItemCount,
            knowledgeDataSize,
          };
        })
      );
      
      res.json(accountsWithStats);
    } catch (error) {
      next(error);
    }
  });

  // Delete a company (super admin only)
  app.delete("/api/admin/accounts/:id", requireSuperAdmin, async (req, res, next) => {
    try {
      const { id: companyId } = req.params;
      
      console.log(`Starting deletion of company ${companyId}`);
      
      // Wrap all deletions in a transaction for atomicity
      await db.transaction(async (tx) => {
        // Get all teams for this company
        console.log('Fetching company teams...');
        const companyTeams = await tx.query.teams.findMany({
          where: (teams, { eq }) => eq(teams.companyId, companyId)
        });
        const teamIds = companyTeams.map(t => t.id);
        console.log(`Found ${teamIds.length} teams for company`);
        
        if (teamIds.length > 0) {
          // Pre-fetch IDs we'll need for cascading deletes
          console.log('Fetching todo IDs...');
          const todoIds = (await tx.select({ id: todos.id }).from(todos).where(inArray(todos.teamId, teamIds))).map(t => t.id);
          console.log(`Found ${todoIds.length} todos`);
          
          console.log('Fetching goal IDs...');
          const goalIds = (await tx.select({ id: goals.id }).from(goals).where(inArray(goals.teamId as any, teamIds))).map(g => g.id);
          console.log(`Found ${goalIds.length} goals`);
          
          console.log('Fetching scorecard line item IDs...');
          const scorecardLineItemIds = (await tx.select({ id: scorecardLineItems.id }).from(scorecardLineItems).where(inArray(scorecardLineItems.teamId, teamIds))).map(s => s.id);
          console.log(`Found ${scorecardLineItemIds.length} scorecard line items`);
          
          console.log('Fetching meeting IDs...');
          const meetingIds = (await tx.select({ id: meetings.id }).from(meetings).where(inArray(meetings.teamId, teamIds))).map(m => m.id);
          console.log(`Found ${meetingIds.length} meetings`);
          
          console.log('Fetching process map IDs...');
          const processMapIds = (await tx.select({ id: processMaps.id }).from(processMaps).where(inArray(processMaps.teamId, teamIds))).map(pm => pm.id);
          console.log(`Found ${processMapIds.length} process maps`);
          
          // Delete all data related to teams (in order of dependencies)
          
          // Delete todo-related data
          if (todoIds.length > 0) {
            await tx.delete(todoComments).where(inArray(todoComments.todoId, todoIds));
            await tx.delete(todoActivities).where(inArray(todoActivities.todoId, todoIds));
            await tx.delete(todos).where(inArray(todos.id, todoIds));
          }
          
          // Delete goal-related data
          await tx.delete(goalTeams).where(inArray(goalTeams.teamId, teamIds));
          if (goalIds.length > 0) {
            await tx.delete(goalMilestones).where(inArray(goalMilestones.goalId, goalIds));
            await tx.delete(goals).where(inArray(goals.id, goalIds));
          }
          
          // Delete issues
          await tx.delete(issues).where(inArray(issues.teamId, teamIds));
          
          // Delete daily pulse reports
          await tx.delete(dailyPulseReports).where(inArray(dailyPulseReports.teamId, teamIds));
          
          // Delete scorecard-related data
          if (scorecardLineItemIds.length > 0) {
            await tx.delete(scorecardEntries).where(inArray(scorecardEntries.measurableId, scorecardLineItemIds));
            await tx.delete(scorecardLineItems).where(inArray(scorecardLineItems.id, scorecardLineItemIds));
          }
          
          // Delete meeting-related data
          if (meetingIds.length > 0) {
            await tx.delete(meetingAttendees).where(inArray(meetingAttendees.meetingId, meetingIds));
            await tx.delete(meetingSessions).where(inArray(meetingSessions.meetingId, meetingIds));
            await tx.delete(meetings).where(inArray(meetings.id, meetingIds));
          }
          
          // Delete time entries
          await tx.delete(timeEntries).where(inArray(timeEntries.teamId, teamIds));
          
          // Delete process maps and stages
          if (processMapIds.length > 0) {
            await tx.delete(processStages).where(inArray(processStages.processMapId, processMapIds));
            await tx.delete(processMaps).where(inArray(processMaps.id, processMapIds));
          }
          
          // Delete team members
          await tx.delete(teamMembers).where(inArray(teamMembers.teamId, teamIds));
          
          // Delete knowledge base items
          await tx.delete(aiKnowledgeItems).where(inArray(aiKnowledgeItems.teamId, teamIds));
        }
        
        // Delete teams
        await tx.delete(teams).where(eq(teams.companyId, companyId));
        
        // Delete dashboard preferences for users in this company
        const companyUsers = await storage.getUsersByCompany(companyId);
        const userIds = companyUsers.map(u => u.id);
        if (userIds.length > 0) {
          await tx.delete(dashboardPreferences).where(inArray(dashboardPreferences.userId, userIds));
          await tx.delete(aiSettings).where(inArray(aiSettings.userId, userIds));
        }
        
        // Delete users
        await tx.delete(users).where(eq(users.companyId, companyId));
        
        // Finally, delete the company
        await tx.delete(companies).where(eq(companies.id, companyId));
      });
      
      res.json({ success: true, message: "Account deleted successfully" });
    } catch (error) {
      console.error("Error deleting account:", error);
      next(error);
    }
  });

  // Get users for a specific company (super admin only)
  app.get("/api/admin/accounts/:id/users", requireSuperAdmin, async (req, res, next) => {
    try {
      const { id: companyId } = req.params;
      
      // Get users by companyId field directly
      const companyUsersList = await db
        .select({
          id: users.id,
          name: users.name,
          username: users.username,
          role: users.role,
          lastLogin: users.lastLogin,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.companyId, companyId));
      
      // Get user_companies info separately for users who have it
      const userIds = companyUsersList.map(u => u.id);
      let userCompanyMap: Record<string, { role: string; isOwner: boolean | null; joinedAt: Date | null }> = {};
      
      if (userIds.length > 0) {
        const userCompanyLinks = await db
          .select({
            userId: userCompanies.userId,
            role: userCompanies.role,
            isOwner: userCompanies.isOwner,
            joinedAt: userCompanies.joinedAt,
          })
          .from(userCompanies)
          .where(and(
            eq(userCompanies.companyId, companyId),
            inArray(userCompanies.userId, userIds)
          ));
        
        userCompanyLinks.forEach(uc => {
          userCompanyMap[uc.userId] = {
            role: uc.role,
            isOwner: uc.isOwner,
            joinedAt: uc.joinedAt,
          };
        });
      }
      
      // Map to expected format, preferring userCompanies.role if available
      const result = companyUsersList.map(u => {
        const ucInfo = userCompanyMap[u.id];
        return {
          id: u.id,
          name: u.name,
          username: u.username,
          role: ucInfo?.role || u.role || "team_member",
          isOwner: ucInfo?.isOwner || false,
          joinedAt: ucInfo?.joinedAt || u.createdAt,
          lastLoginAt: u.lastLogin,
        };
      });
      
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  // Update user role in a company (super admin only)
  app.patch("/api/admin/accounts/:companyId/users/:userId/role", requireSuperAdmin, async (req, res, next) => {
    try {
      const { companyId, userId } = req.params;
      const { role } = req.body;
      
      // Validate role
      const validRoles = ["company_admin", "team_leader", "team_member"];
      if (!role || !validRoles.includes(role)) {
        return res.status(400).json({ error: "Invalid role. Must be one of: company_admin, team_leader, team_member" });
      }
      
      // Verify the user belongs to this company
      const targetUser = await db.query.users.findFirst({
        where: (u, { eq: eqWhere }) => eqWhere(u.id, userId)
      });
      
      if (!targetUser || targetUser.companyId !== companyId) {
        return res.status(404).json({ error: "User is not a member of this organization" });
      }
      
      // Check if user_companies entry exists
      const existingLink = await db.query.userCompanies.findFirst({
        where: (uc, { and: andWhere, eq: eqWhere }) => andWhere(
          eqWhere(uc.companyId, companyId),
          eqWhere(uc.userId, userId)
        )
      });
      
      if (existingLink) {
        // Update existing user_companies entry
        await db
          .update(userCompanies)
          .set({ role })
          .where(and(eq(userCompanies.companyId, companyId), eq(userCompanies.userId, userId)));
      } else {
        // Create user_companies entry if it doesn't exist
        await db.insert(userCompanies).values({
          userId,
          companyId,
          role,
          isOwner: false,
        });
      }
      
      // Also update the legacy role field in users table for compatibility
      await db
        .update(users)
        .set({ role: role as "company_admin" | "team_leader" | "team_member" })
        .where(eq(users.id, userId));
      
      res.json({ success: true, message: "User role updated successfully" });
    } catch (error) {
      next(error);
    }
  });

  // Helper function to broadcast presence updates
  function broadcastPresenceUpdate(companyId: string, userId: string, isOnline: boolean) {
    const message = JSON.stringify({
      type: 'presence_update',
      userId,
      isOnline,
      timestamp: new Date().toISOString()
    });
    
    connectedUsers.forEach(({ ws, companyId: userCompanyId }) => {
      if (userCompanyId === companyId && ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
  }

  // Helper function to broadcast cache invalidation messages
  function broadcastCacheInvalidation(companyId: string, queryKeys: string[], context?: { userId?: string; action?: string; entityType?: string; entityId?: string }) {
    const message = JSON.stringify({
      type: 'cache_invalidate',
      queryKeys,
      timestamp: new Date().toISOString(),
      context
    });
    
    console.log(`🔄 [CACHE] Broadcasting cache invalidation to company ${companyId}:`, queryKeys);
    
    connectedUsers.forEach(({ ws, companyId: userCompanyId }) => {
      if (userCompanyId === companyId && ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
  }

  // ==================== APPLE WALLET PASS ENDPOINTS ====================
  
  // Check if Apple Wallet is configured
  app.get("/api/wallet/status", requireAuth, (req, res) => {
    res.json({ 
      configured: isWalletPassConfigured(),
      passTypeIdentifier: getPassTypeIdentifier() || null
    });
  });

  // Generate and download wallet pass for user
  app.get("/api/wallet/pass", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      if (!isWalletPassConfigured()) {
        return res.status(503).json({ error: "Apple Wallet integration not configured" });
      }
      
      const stats = await storage.getUserStats(user.id);
      
      const passResult = await generateWalletPass({
        userId: user.id,
        userName: user.name,
        userEmail: user.username,
        stats: {
          openTodos: stats.totalTodos - stats.completedTodos,
          openIssues: stats.openIssues,
          activeGoals: 0,
        },
      });
      
      if (!passResult) {
        return res.status(500).json({ error: "Failed to generate wallet pass" });
      }
      
      res.set({
        'Content-Type': 'application/vnd.apple.pkpass',
        'Content-Disposition': `attachment; filename="dayzero-pass.pkpass"`,
      });
      res.send(passResult.buffer);
    } catch (error) {
      console.error("Error generating wallet pass:", error);
      next(error);
    }
  });

  // Get user's wallet registrations
  app.get("/api/wallet/registrations", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const registrations = await storage.getWalletPassRegistrationsByUser(user.id);
      res.json(registrations);
    } catch (error) {
      next(error);
    }
  });

  // Apple Wallet Web Service API - Device Registration
  // POST /v1/devices/{deviceLibraryIdentifier}/registrations/{passTypeIdentifier}/{serialNumber}
  app.post("/v1/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier/:serialNumber", async (req, res, next) => {
    try {
      const { deviceLibraryIdentifier, passTypeIdentifier, serialNumber } = req.params;
      const { pushToken } = req.body;
      const authHeader = req.headers.authorization;
      
      if (!authHeader || !authHeader.startsWith('ApplePass ')) {
        return res.status(401).send('Unauthorized');
      }
      
      const authToken = authHeader.substring(10);
      
      // Extract user ID from serial number (format: dayzero-{userId}-{timestamp})
      const parts = serialNumber.split('-');
      if (parts.length < 2 || parts[0] !== 'dayzero') {
        return res.status(401).send('Invalid serial number');
      }
      const userId = parts[1];
      
      // Check if registration already exists
      const existing = await storage.getWalletPassRegistration(deviceLibraryIdentifier, passTypeIdentifier, serialNumber);
      
      if (existing) {
        return res.status(200).send();
      }
      
      // Create new registration
      await storage.createWalletPassRegistration({
        userId,
        deviceLibraryIdentifier,
        pushToken,
        passTypeIdentifier,
        serialNumber,
        authenticationToken: authToken,
      });
      
      console.log(`📱 [WALLET] Registered device ${deviceLibraryIdentifier} for pass ${serialNumber}`);
      res.status(201).send();
    } catch (error) {
      console.error("Error registering wallet device:", error);
      next(error);
    }
  });

  // Apple Wallet Web Service API - Get Updatable Passes
  // GET /v1/devices/{deviceLibraryIdentifier}/registrations/{passTypeIdentifier}
  app.get("/v1/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier", async (req, res, next) => {
    try {
      const { deviceLibraryIdentifier, passTypeIdentifier } = req.params;
      const passesUpdatedSince = req.query.passesUpdatedSince as string | undefined;
      
      const result = await storage.getUpdatedPassSerialNumbers(
        deviceLibraryIdentifier, 
        passTypeIdentifier, 
        passesUpdatedSince
      );
      
      if (result.serialNumbers.length === 0) {
        return res.status(204).send();
      }
      
      res.json(result);
    } catch (error) {
      console.error("Error getting updatable passes:", error);
      next(error);
    }
  });

  // Apple Wallet Web Service API - Get Latest Pass
  // GET /v1/passes/{passTypeIdentifier}/{serialNumber}
  app.get("/v1/passes/:passTypeIdentifier/:serialNumber", async (req, res, next) => {
    try {
      const { passTypeIdentifier, serialNumber } = req.params;
      const authHeader = req.headers.authorization;
      
      if (!authHeader || !authHeader.startsWith('ApplePass ')) {
        return res.status(401).send('Unauthorized');
      }
      
      const passBuffer = await generateUpdatedPass(serialNumber, passTypeIdentifier);
      
      if (!passBuffer) {
        return res.status(404).send('Pass not found');
      }
      
      res.set({
        'Content-Type': 'application/vnd.apple.pkpass',
        'Last-Modified': new Date().toUTCString(),
      });
      res.send(passBuffer);
    } catch (error) {
      console.error("Error getting latest pass:", error);
      next(error);
    }
  });

  // Apple Wallet Web Service API - Unregister Device
  // DELETE /v1/devices/{deviceLibraryIdentifier}/registrations/{passTypeIdentifier}/{serialNumber}
  app.delete("/v1/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier/:serialNumber", async (req, res, next) => {
    try {
      const { deviceLibraryIdentifier, passTypeIdentifier, serialNumber } = req.params;
      const authHeader = req.headers.authorization;
      
      if (!authHeader || !authHeader.startsWith('ApplePass ')) {
        return res.status(401).send('Unauthorized');
      }
      
      await storage.deleteWalletPassRegistration(deviceLibraryIdentifier, passTypeIdentifier, serialNumber);
      
      console.log(`📱 [WALLET] Unregistered device ${deviceLibraryIdentifier} for pass ${serialNumber}`);
      res.status(200).send();
    } catch (error) {
      console.error("Error unregistering wallet device:", error);
      next(error);
    }
  });

  // Apple Wallet Web Service API - Log Errors
  // POST /v1/log
  app.post("/v1/log", express.text({ type: '*/*' }), (req, res) => {
    try {
      const logs = JSON.parse(req.body);
      console.log("📱 [WALLET] Device logs:", logs);
      res.status(200).send();
    } catch (error) {
      console.error("Error parsing wallet logs:", error);
      res.status(200).send();
    }
  });

  // Send test notification to user's wallet pass
  app.post("/api/wallet/test-notification", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const success = await sendPassUpdateNotification(user.id);
      
      if (success) {
        res.json({ success: true, message: "Notification sent successfully" });
      } else {
        res.json({ success: false, message: "No registered devices or APNs not configured" });
      }
    } catch (error) {
      console.error("Error sending test notification:", error);
      next(error);
    }
  });

  // ============================================
  // Activity Ring Challenge API Endpoints
  // ============================================

  // Create a new challenge
  app.post("/api/activity-challenges", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { challengeeId, message } = req.body;
      
      if (!challengeeId) {
        return res.status(400).json({ error: "challengeeId is required" });
      }
      
      if (challengeeId === user.id) {
        return res.status(400).json({ error: "You cannot challenge yourself" });
      }
      
      // Check if there's already an active or pending challenge between these specific users
      const hasExisting = await storage.hasActiveChallengeBetweenUsers(user.id, challengeeId);
      if (hasExisting) {
        return res.status(400).json({ error: "You already have an active or pending challenge with this person" });
      }
      
      // Verify the challengee exists and is in the same company
      const challengee = await storage.getUser(challengeeId);
      if (!challengee || challengee.companyId !== user.companyId) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const challenge = await storage.createActivityRingChallenge({
        companyId: user.companyId,
        challengerId: user.id,
        challengeeId,
        message: message || null,
        status: "pending"
      });
      
      // Create a notification for the challengee
      await storage.createNotification({
        userId: challengeeId,
        type: "ring_challenge",
        title: "New Activity Ring Challenge!",
        message: `${user.name} has challenged you to a 5-day Activity Ring Challenge!`,
        link: "/my-day-zero",
        isRead: false
      });
      
      // Send email notification if enabled
      if (challengee.emailNotificationsEnabled && challengee.username?.includes('@')) {
        sendRingChallengeEmail(
          challengee.username,
          challengee.name,
          user.name,
          'new_challenge',
          message || undefined
        ).catch(err => console.error('Failed to send challenge email:', err));
      }
      
      const enrichedChallenge = await storage.getActivityRingChallenge(challenge.id);
      res.status(201).json(enrichedChallenge);
    } catch (error) {
      console.error("Error creating challenge:", error);
      next(error);
    }
  });

  // Get all challenges for current user
  app.get("/api/activity-challenges", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { status } = req.query;
      
      const challenges = await storage.getActivityRingChallengesForUser(
        user.id, 
        user.companyId, 
        status as string | undefined
      );
      
      res.json(challenges);
    } catch (error) {
      console.error("Error fetching challenges:", error);
      next(error);
    }
  });

  // Get pending challenges for current user (where they are the challengee)
  app.get("/api/activity-challenges/pending", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const challenges = await storage.getPendingChallengesForUser(user.id);
      res.json(challenges);
    } catch (error) {
      console.error("Error fetching pending challenges:", error);
      next(error);
    }
  });

  // Get sent challenges waiting for acceptance (where user is the challenger)
  app.get("/api/activity-challenges/sent", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const challenges = await storage.getSentPendingChallenges(user.id);
      res.json(challenges);
    } catch (error) {
      console.error("Error fetching sent challenges:", error);
      next(error);
    }
  });

  // Get current user's active challenges (supports multiple)
  app.get("/api/activity-challenges/active", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const timezoneOffset = parseInt(req.query.timezoneOffset as string) || 0;
      const challenges = await storage.getActivityRingChallengesForUser(user.id, user.companyId, 'active', timezoneOffset);
      res.json(challenges);
    } catch (error) {
      console.error("Error fetching active challenges:", error);
      next(error);
    }
  });

  // Get specific challenge details
  app.get("/api/activity-challenges/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const challenge = await storage.getActivityRingChallenge(id);
      if (!challenge) {
        return res.status(404).json({ error: "Challenge not found" });
      }
      
      // Verify user is part of this challenge
      if (challenge.challengerId !== user.id && challenge.challengeeId !== user.id) {
        return res.status(403).json({ error: "You are not part of this challenge" });
      }
      
      res.json(challenge);
    } catch (error) {
      console.error("Error fetching challenge:", error);
      next(error);
    }
  });

  // Respond to a challenge (accept or decline)
  app.post("/api/activity-challenges/:id/respond", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      const { accept } = req.body;
      
      if (typeof accept !== "boolean") {
        return res.status(400).json({ error: "accept must be a boolean" });
      }
      
      const challenge = await storage.respondToChallenge(id, user.id, accept);
      
      // Notify the challenger
      const action = accept ? "accepted" : "declined";
      await storage.createNotification({
        userId: challenge.challengerId,
        type: "ring_challenge",
        title: `Challenge ${action}`,
        message: `${user.name} has ${action} your Activity Ring Challenge!`,
        link: "/my-day-zero",
        isRead: false
      });
      
      // Send email notification if enabled
      const challenger = await storage.getUser(challenge.challengerId);
      if (challenger?.emailNotificationsEnabled && challenger.username?.includes('@')) {
        sendRingChallengeEmail(
          challenger.username,
          challenger.name,
          user.name,
          accept ? 'accepted' : 'declined'
        ).catch(err => console.error('Failed to send challenge response email:', err));
      }
      
      const enrichedChallenge = await storage.getActivityRingChallenge(challenge.id);
      res.json(enrichedChallenge);
    } catch (error: any) {
      if (error.message) {
        return res.status(400).json({ error: error.message });
      }
      console.error("Error responding to challenge:", error);
      next(error);
    }
  });

  // Forfeit a challenge (or cancel by super admin)
  app.post("/api/activity-challenges/:id/forfeit", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const challenge = await storage.getActivityRingChallenge(id);
      if (!challenge) {
        return res.status(404).json({ error: "Challenge not found" });
      }
      
      // Check if user is a super admin
      const isSuperAdmin = user.username === "cory@webware.io";
      const isParticipant = challenge.challengerId === user.id || challenge.challengeeId === user.id;
      
      // Verify user is part of this challenge OR is a super admin
      if (!isParticipant && !isSuperAdmin) {
        return res.status(403).json({ error: "You are not part of this challenge" });
      }
      
      if (challenge.status !== "active" && challenge.status !== "pending") {
        return res.status(400).json({ error: "Cannot forfeit this challenge" });
      }
      
      // If super admin is canceling (not a participant), just cancel without awarding trophy
      if (isSuperAdmin && !isParticipant) {
        const updated = await storage.cancelChallenge(id);
        
        // Notify both participants
        await storage.createNotification({
          userId: challenge.challengerId,
          type: "ring_challenge",
          title: "Challenge Cancelled",
          message: "Your Activity Ring Challenge has been cancelled by an administrator.",
          link: "/my-day-zero",
          isRead: false
        });
        
        await storage.createNotification({
          userId: challenge.challengeeId,
          type: "ring_challenge",
          title: "Challenge Cancelled",
          message: "Your Activity Ring Challenge has been cancelled by an administrator.",
          link: "/my-day-zero",
          isRead: false
        });
        
        const enrichedChallenge = await storage.getActivityRingChallenge(updated.id);
        return res.json(enrichedChallenge);
      }
      
      // Regular forfeit by participant
      const updated = await storage.forfeitChallenge(id, user.id);
      
      // Notify the opponent
      const opponentId = challenge.challengerId === user.id ? challenge.challengeeId : challenge.challengerId;
      await storage.createNotification({
        userId: opponentId,
        type: "ring_challenge",
        title: "Opponent Forfeited",
        message: `${user.name} has forfeited the Activity Ring Challenge. You win!`,
        link: "/my-day-zero",
        isRead: false
      });
      
      // Create trophy for the winner
      const opponent = await storage.getUser(opponentId);
      await storage.createActivityRingTrophy({
        ownerUserId: opponentId,
        challengeId: id,
        opponentUserId: user.id,
        opponentNameSnapshot: user.name,
        trophyType: "win"
      });
      
      // Send email notification if enabled
      if (opponent?.emailNotificationsEnabled && opponent.username?.includes('@')) {
        sendRingChallengeEmail(
          opponent.username,
          opponent.name,
          user.name,
          'forfeited'
        ).catch(err => console.error('Failed to send forfeit email:', err));
      }
      
      const enrichedChallenge = await storage.getActivityRingChallenge(updated.id);
      res.json(enrichedChallenge);
    } catch (error) {
      console.error("Error forfeiting challenge:", error);
      next(error);
    }
  });

  // Manually trigger evaluation for a challenge (catch-up for missed days)
  app.post("/api/activity-challenges/:id/evaluate", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const challenge = await storage.getActivityRingChallenge(id);
      if (!challenge) {
        return res.status(404).json({ error: "Challenge not found" });
      }
      
      // Verify user is part of this challenge
      if (challenge.challengerId !== user.id && challenge.challengeeId !== user.id) {
        return res.status(403).json({ error: "You are not part of this challenge" });
      }
      
      if (challenge.status !== "active") {
        return res.status(400).json({ error: "Challenge is not active" });
      }
      
      // Evaluate all past days that haven't been evaluated yet
      const days = await storage.getChallengeDays(id);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      let evaluatedCount = 0;
      for (const day of days) {
        if (!day.challengeDate || day.isEvaluated) continue;
        
        const challengeDate = new Date(day.challengeDate);
        challengeDate.setHours(0, 0, 0, 0);
        
        // Evaluate days that are in the past or today
        if (challengeDate <= today) {
          console.log(`📊 Manually evaluating challenge ${id} day ${day.dayNumber}`);
          await evaluateChallengeDay(id, day.dayNumber);
          evaluatedCount++;
        }
      }
      
      // Get updated challenge data
      const updatedChallenge = await storage.getActivityRingChallenge(id);
      res.json({ 
        message: `Evaluated ${evaluatedCount} day(s)`,
        challenge: updatedChallenge 
      });
    } catch (error) {
      console.error("Error evaluating challenge:", error);
      next(error);
    }
  });

  // Get user's trophies (filtered by active company)
  app.get("/api/activity-trophies", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const companyId = req.user!.companyId;
      // Filter trophies by active company for proper multi-org isolation
      const trophies = await storage.getUserTrophies(user.id, companyId);
      res.json(trophies);
    } catch (error) {
      console.error("Error fetching trophies:", error);
      next(error);
    }
  });

  // Get a specific trophy
  app.get("/api/activity-trophies/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const trophy = await storage.getTrophy(id);
      if (!trophy) {
        return res.status(404).json({ error: "Trophy not found" });
      }
      
      // Verify user owns this trophy
      if (trophy.ownerUserId !== user.id) {
        return res.status(403).json({ error: "This is not your trophy" });
      }
      
      res.json(trophy);
    } catch (error) {
      console.error("Error fetching trophy:", error);
      next(error);
    }
  });

  // ==========================================
  // Todo Templates API Endpoints
  // ==========================================

  // Get all available templates
  app.get("/api/todo-templates", requireAuth, async (req, res, next) => {
    try {
      const templates = await storage.getTodoTemplates();
      res.json(templates);
    } catch (error) {
      console.error("Error fetching todo templates:", error);
      next(error);
    }
  });

  // Get templates applied to a specific todo
  app.get("/api/todos/:todoId/templates", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const assignments = await storage.getTodoTemplateAssignments(todoId);
      res.json(assignments);
    } catch (error) {
      console.error("Error fetching todo template assignments:", error);
      next(error);
    }
  });

  // Apply a template to a todo
  app.post("/api/todos/:todoId/templates/:templateId", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { todoId, templateId } = req.params;
      const { config } = req.body;
      
      // Verify todo exists and user has access
      const todo = await storage.getTodo(todoId);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      const assignment = await storage.applyTemplateToTodo(todoId, templateId, user.id, config);
      
      // Fetch the full assignment with template info
      const assignments = await storage.getTodoTemplateAssignments(todoId);
      const fullAssignment = assignments.find(a => a.id === assignment.id);
      
      res.json(fullAssignment || assignment);
    } catch (error: any) {
      if (error.code === '23505') {
        return res.status(400).json({ error: "This template is already applied to this todo" });
      }
      console.error("Error applying template to todo:", error);
      next(error);
    }
  });

  // Generate image for a todo using Nano Banana (Gemini 2.5 Flash Image)
  app.post("/api/todos/:todoId/generate-image", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { todoId } = req.params;
      const { customPrompt } = req.body;
      
      // Verify todo exists and user has access
      const todo = await storage.getTodo(todoId);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      // Check user has access to this todo's team
      const userTeams = await storage.getUserTeams(user.id);
      const hasAccess = userTeams.some(t => t.id === todo.teamId);
      if (!hasAccess) {
        return res.status(403).json({ error: "You don't have access to this todo" });
      }
      
      // Get goal context if linked
      let goalTitle: string | undefined;
      let goalDescription: string | undefined;
      if (todo.goalId) {
        const goal = await storage.getGoal(todo.goalId);
        if (goal) {
          goalTitle = goal.title;
          goalDescription = goal.description || undefined;
        }
      }
      
      // Import and call the Nano Banana service
      const { generateImageForTodo } = await import('./services/nanobanana');
      
      const result = await generateImageForTodo({
        todoTitle: todo.title,
        todoDescription: todo.description || undefined,
        goalTitle,
        goalDescription,
        customPrompt: customPrompt || undefined,
      });
      
      // Update the todo with the generated image
      const updatedTodo = await storage.updateTodo(todoId, {
        generatedImageUrl: result.imageDataUrl,
        generatedImagePrompt: result.prompt,
      });
      
      res.json({
        success: true,
        imageUrl: result.imageDataUrl,
        prompt: result.prompt,
        todo: updatedTodo,
      });
    } catch (error: any) {
      console.error("Error generating image for todo:", error);
      res.status(500).json({ error: error.message || "Failed to generate image" });
    }
  });

  // Generate content creation framework presentation using OpenAI
  app.post("/api/content-creation/generate", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { outcomeGoal, todoId } = req.body;
      
      if (!outcomeGoal || outcomeGoal.trim() === '') {
        return res.status(400).json({ error: "Outcome goal is required" });
      }
      
      // Verify todo exists and user has access if todoId provided
      if (todoId) {
        const todo = await storage.getTodo(todoId);
        if (!todo) {
          return res.status(404).json({ error: "Todo not found" });
        }
        
        const userTeams = await storage.getUserTeams(user.id);
        const hasAccess = userTeams.some(t => t.id === todo.teamId);
        if (!hasAccess) {
          return res.status(403).json({ error: "You don't have access to this todo" });
        }
      }
      
      // Import OpenAI
      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      
      if (!process.env.OPENAI_API_KEY) {
        return res.status(500).json({ error: "OpenAI API key not configured" });
      }
      
      const systemPrompt = `You are an expert content creator and presentation designer. Generate a comprehensive 8-slide presentation based on the outcome goal provided.

Respond in JSON format with a "slides" array containing exactly 8 objects. Each slide should have:
- "type": The slide type (INTRO, CHALLENGES, PROMISES, STORY TIME, FRAMEWORK, MYTHS, RECAP, CALL TO ACTION)
- "title": A compelling title for the slide
- "content": Either a string (for story/framework) or an array of strings (for bullet points)

Guidelines for each slide:
1. INTRO (Slide 1): Creative, attention-grabbing title that encapsulates the outcome goal
2. CHALLENGES (Slide 2): 3 most common challenges people face when trying to achieve this goal (as array)
3. PROMISES (Slide 3): 3 positive outcomes/results when the goal is achieved (as array)
4. STORY TIME (Slide 4): A relatable story where someone faced the challenges, applied the solution, and succeeded (as string)
5. FRAMEWORK (Slide 5): An easy-to-remember acronym-based framework with detailed explanations (as string with clear formatting)
6. MYTHS (Slide 6): 3 common myths about achieving this goal, each with the debunking truth (as array with format "MYTH: ... TRUTH: ...")
7. RECAP (Slide 7): Bullet-point summary of key takeaways from the presentation (as array)
8. CALL TO ACTION (Slide 8): One specific, actionable step the audience can take immediately (as string)

Make the content engaging, practical, and inspiring. Use specific examples and actionable advice.`;

      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `OUTCOME GOAL: ${outcomeGoal.trim()}` }
        ],
        temperature: 0.7,
        max_tokens: 3000,
        response_format: { type: 'json_object' }
      });
      
      const responseContent = completion.choices[0]?.message?.content;
      if (!responseContent) {
        throw new Error("No response from OpenAI");
      }
      
      const parsed = JSON.parse(responseContent);
      
      if (!parsed.slides || !Array.isArray(parsed.slides)) {
        throw new Error("Invalid response format from AI");
      }
      
      res.json({
        success: true,
        slides: parsed.slides,
        outcomeGoal: outcomeGoal.trim(),
      });
    } catch (error: any) {
      console.error("Error generating content creation presentation:", error);
      res.status(500).json({ error: error.message || "Failed to generate presentation" });
    }
  });

  // Remove a template from a todo
  app.delete("/api/todos/:todoId/templates/:templateId", requireAuth, async (req, res, next) => {
    try {
      const { todoId, templateId } = req.params;
      
      await storage.removeTemplateFromTodo(todoId, templateId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error removing template from todo:", error);
      next(error);
    }
  });

  // Update template config for a todo
  app.patch("/api/todo-template-assignments/:assignmentId", requireAuth, async (req, res, next) => {
    try {
      const { assignmentId } = req.params;
      const { config } = req.body;
      
      const updated = await storage.updateTemplateConfig(assignmentId, config);
      res.json(updated);
    } catch (error) {
      console.error("Error updating template config:", error);
      next(error);
    }
  });

  // ==========================================
  // ICE Framework API Endpoints
  // ==========================================

  // Get all ideas for an ICE framework assignment
  app.get("/api/todo-template-assignments/:assignmentId/ice-ideas", requireAuth, async (req, res, next) => {
    try {
      const { assignmentId } = req.params;
      const ideas = await storage.getIceIdeas(assignmentId);
      res.json(ideas);
    } catch (error) {
      console.error("Error fetching ICE ideas:", error);
      next(error);
    }
  });

  // Create a new ICE idea
  app.post("/api/todo-template-assignments/:assignmentId/ice-ideas", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { assignmentId } = req.params;
      const { content, impact, confidence, ease } = req.body;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Idea content is required" });
      }
      
      const idea = await storage.createIceIdea({
        assignmentId,
        authorId: user.id,
        content: content.trim(),
        impact: impact ?? 5,
        confidence: confidence ?? 5,
        ease: ease ?? 5,
      });
      
      res.json(idea);
    } catch (error) {
      console.error("Error creating ICE idea:", error);
      next(error);
    }
  });

  // Update an ICE idea (scores or content)
  app.patch("/api/ice-ideas/:ideaId", requireAuth, async (req, res, next) => {
    try {
      const { ideaId } = req.params;
      const { content, impact, confidence, ease, killed, linkedItemType, linkedItemId } = req.body;
      
      const updates: { content?: string; impact?: number; confidence?: number; ease?: number; killed?: boolean; linkedItemType?: string; linkedItemId?: string } = {};
      if (content !== undefined) updates.content = content;
      if (impact !== undefined) updates.impact = Math.min(10, Math.max(1, impact));
      if (confidence !== undefined) updates.confidence = Math.min(10, Math.max(1, confidence));
      if (ease !== undefined) updates.ease = Math.min(10, Math.max(1, ease));
      if (killed !== undefined) updates.killed = killed;
      if (linkedItemType !== undefined) updates.linkedItemType = linkedItemType;
      if (linkedItemId !== undefined) updates.linkedItemId = linkedItemId;
      
      const idea = await storage.updateIceIdea(ideaId, updates);
      
      res.json(idea);
    } catch (error) {
      console.error("Error updating ICE idea:", error);
      next(error);
    }
  });

  // Delete an ICE idea
  app.delete("/api/ice-ideas/:ideaId", requireAuth, async (req, res, next) => {
    try {
      const { ideaId } = req.params;
      
      await storage.deleteIceIdea(ideaId);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting ICE idea:", error);
      next(error);
    }
  });

  // Keep an ICE idea - create a new todo from it and delete the idea
  app.post("/api/ice-ideas/:ideaId/keep", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { ideaId } = req.params;
      
      // Get the ICE idea
      const idea = await storage.getIceIdea(ideaId);
      if (!idea) {
        return res.status(404).json({ error: "ICE idea not found" });
      }
      
      // Get the template assignment to determine the parent todo
      const assignment = await storage.getTemplateAssignment(idea.assignmentId);
      if (!assignment) {
        return res.status(404).json({ error: "Template assignment not found" });
      }
      
      // Get the parent todo from the assignment
      const parentTodo = await storage.getTodo(assignment.todoId);
      if (!parentTodo) {
        return res.status(404).json({ error: "Parent todo not found" });
      }
      
      // Verify user has access to the parent todo's team
      const userTeams = await storage.getUserTeams(user.id);
      const hasAccess = userTeams.some(t => t.id === parentTodo.teamId);
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Create a new todo with the idea's content as title
      const newTodo = await storage.createTodo({
        title: idea.content,
        description: `Created from ICE Framework idea with score ${idea.totalScore}/30 (Impact: ${idea.impact}, Confidence: ${idea.confidence}, Ease: ${idea.ease})`,
        teamId: parentTodo.teamId,
        createdBy: user.id,
        assigneeId: user.id,
        status: "not_started",
        priority: idea.totalScore >= 24 ? "1" : idea.totalScore >= 18 ? "2" : "3", // High score = high priority
      });
      
      // Delete the ICE idea
      await storage.deleteIceIdea(ideaId);
      
      res.json(newTodo);
    } catch (error) {
      console.error("Error keeping ICE idea:", error);
      next(error);
    }
  });

  // Combine two ICE ideas - merge content and delete source
  app.post("/api/ice-ideas/:sourceId/combine/:targetId", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { sourceId, targetId } = req.params;
      
      // Get both ideas
      const sourceIdea = await storage.getIceIdea(sourceId);
      const targetIdea = await storage.getIceIdea(targetId);
      
      if (!sourceIdea || !targetIdea) {
        return res.status(404).json({ error: "One or both ICE ideas not found" });
      }
      
      // Verify both ideas belong to the same assignment
      if (sourceIdea.assignmentId !== targetIdea.assignmentId) {
        return res.status(400).json({ error: "Cannot combine ideas from different assignments" });
      }
      
      // Get the template assignment and verify user access
      const assignment = await storage.getTemplateAssignment(sourceIdea.assignmentId);
      if (!assignment) {
        return res.status(404).json({ error: "Template assignment not found" });
      }
      
      const parentTodo = await storage.getTodo(assignment.todoId);
      if (!parentTodo) {
        return res.status(404).json({ error: "Parent todo not found" });
      }
      
      // Verify user has access to the parent todo's team
      const userTeams = await storage.getUserTeams(user.id);
      const hasAccess = userTeams.some(t => t.id === parentTodo.teamId);
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Combine titles and descriptions - merge content with bullet points for clarity
      const combinedContent = `• ${sourceIdea.content}\n• ${targetIdea.content}`;
      
      // Average the scores, rounding up
      const avgImpact = Math.ceil((sourceIdea.impact + targetIdea.impact) / 2);
      const avgConfidence = Math.ceil((sourceIdea.confidence + targetIdea.confidence) / 2);
      const avgEase = Math.ceil((sourceIdea.ease + targetIdea.ease) / 2);
      
      // Preserve linked item from source if target doesn't have one
      const linkedItemType = targetIdea.linkedItemType || sourceIdea.linkedItemType;
      const linkedItemId = targetIdea.linkedItemId || sourceIdea.linkedItemId;
      
      // Update target idea with combined content and averaged scores
      const updatedIdea = await storage.updateIceIdea(targetId, {
        content: combinedContent,
        impact: avgImpact,
        confidence: avgConfidence,
        ease: avgEase,
        ...(linkedItemType && linkedItemId ? { linkedItemType, linkedItemId } : {}),
      });
      
      // Delete the source idea (eliminate duplicate)
      await storage.deleteIceIdea(sourceId);
      
      res.json(updatedIdea);
    } catch (error) {
      console.error("Error combining ICE ideas:", error);
      next(error);
    }
  });

  // Convert ICE idea to Issue
  app.post("/api/ice-ideas/:ideaId/convert-to-issue", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { ideaId } = req.params;
      const { teamId } = req.body;
      
      // Get the ICE idea
      const idea = await storage.getIceIdea(ideaId);
      if (!idea) {
        return res.status(404).json({ error: "ICE idea not found" });
      }
      
      // Get the template assignment
      const assignment = await storage.getTemplateAssignment(idea.assignmentId);
      if (!assignment) {
        return res.status(404).json({ error: "Template assignment not found" });
      }
      
      // Get the parent todo to determine teamId if not provided
      const parentTodo = await storage.getTodo(assignment.todoId);
      if (!parentTodo) {
        return res.status(404).json({ error: "Parent todo not found" });
      }
      
      const targetTeamId = teamId || parentTodo.teamId;
      if (!targetTeamId) {
        return res.status(400).json({ error: "Team ID is required" });
      }
      
      // Verify user has access to the team
      const userTeams = await storage.getUserTeams(user.id);
      const hasAccess = userTeams.some(t => t.id === targetTeamId);
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Create the issue
      const newIssue = await storage.createIssue({
        title: idea.content,
        teamId: targetTeamId,
        createdById: user.id,
        priority: 3, // Default to medium priority
      });
      
      // Update the idea with the linked item reference
      await storage.updateIceIdea(ideaId, {
        linkedItemType: 'issue',
        linkedItemId: newIssue.id,
      });
      
      res.json(newIssue);
    } catch (error) {
      console.error("Error converting ICE idea to issue:", error);
      next(error);
    }
  });

  // Convert ICE idea to Todo
  app.post("/api/ice-ideas/:ideaId/convert-to-todo", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { ideaId } = req.params;
      const { teamId } = req.body;
      
      // Get the ICE idea
      const idea = await storage.getIceIdea(ideaId);
      if (!idea) {
        return res.status(404).json({ error: "ICE idea not found" });
      }
      
      // Get the template assignment
      const assignment = await storage.getTemplateAssignment(idea.assignmentId);
      if (!assignment) {
        return res.status(404).json({ error: "Template assignment not found" });
      }
      
      // Get the parent todo to determine teamId if not provided
      const parentTodo = await storage.getTodo(assignment.todoId);
      if (!parentTodo) {
        return res.status(404).json({ error: "Parent todo not found" });
      }
      
      const targetTeamId = teamId || parentTodo.teamId;
      if (!targetTeamId) {
        return res.status(400).json({ error: "Team ID is required" });
      }
      
      // Verify user has access to the team
      const userTeams = await storage.getUserTeams(user.id);
      const hasAccess = userTeams.some(t => t.id === targetTeamId);
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Create the todo
      const newTodo = await storage.createTodo({
        title: idea.content,
        teamId: targetTeamId,
        assigneeId: user.id,
        createdById: user.id,
      });
      
      // Update the idea with the linked item reference
      await storage.updateIceIdea(ideaId, {
        linkedItemType: 'todo',
        linkedItemId: newTodo.id,
      });
      
      res.json(newTodo);
    } catch (error) {
      console.error("Error converting ICE idea to todo:", error);
      next(error);
    }
  });

  // Convert ICE idea to Goal
  app.post("/api/ice-ideas/:ideaId/convert-to-goal", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { ideaId } = req.params;
      const { teamId } = req.body;
      
      // Get the ICE idea
      const idea = await storage.getIceIdea(ideaId);
      if (!idea) {
        return res.status(404).json({ error: "ICE idea not found" });
      }
      
      // Get the template assignment
      const assignment = await storage.getTemplateAssignment(idea.assignmentId);
      if (!assignment) {
        return res.status(404).json({ error: "Template assignment not found" });
      }
      
      // Get the parent todo to determine teamId if not provided
      const parentTodo = await storage.getTodo(assignment.todoId);
      if (!parentTodo) {
        return res.status(404).json({ error: "Parent todo not found" });
      }
      
      const targetTeamId = teamId || parentTodo.teamId;
      if (!targetTeamId) {
        return res.status(400).json({ error: "Team ID is required" });
      }
      
      // Verify user has access to the team
      const userTeams = await storage.getUserTeams(user.id);
      const hasAccess = userTeams.some(t => t.id === targetTeamId);
      if (!hasAccess) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Create the goal
      const newGoal = await storage.createGoal({
        title: idea.content,
        teamId: targetTeamId,
        assigneeId: user.id,
        createdById: user.id,
        status: 'on_track',
      });
      
      // Update the idea with the linked item reference
      await storage.updateIceIdea(ideaId, {
        linkedItemType: 'goal',
        linkedItemId: newGoal.id,
      });
      
      res.json(newGoal);
    } catch (error) {
      console.error("Error converting ICE idea to goal:", error);
      next(error);
    }
  });

  // ==========================================
  // AI Research Agent API Endpoints
  // ==========================================

  // Get all research queries for an assignment
  app.get("/api/todo-template-assignments/:assignmentId/ai-research", requireAuth, async (req, res, next) => {
    try {
      const { assignmentId } = req.params;
      const queries = await storage.getAiResearchQueries(assignmentId);
      res.json(queries);
    } catch (error) {
      console.error("Error fetching AI research queries:", error);
      next(error);
    }
  });

  // Get todo attachments for context preview
  app.get("/api/todos/:todoId/attachments-context", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const files = await storage.getTodoFilesForAttachmentContext(todoId);
      res.json(files);
    } catch (error) {
      console.error("Error fetching todo attachments:", error);
      next(error);
    }
  });

  // Create a new AI research query and process it
  app.post("/api/todo-template-assignments/:assignmentId/ai-research", requireAuth, async (req, res, next) => {
    try {
      const { queryPerplexity } = await import("./perplexity");
      const user = req.user as User;
      const { assignmentId } = req.params;
      const { prompt, includeAttachments, todoId, followUpToQueryId } = req.body;
      
      if (!prompt || prompt.trim() === '') {
        return res.status(400).json({ error: "Research query is required" });
      }

      // Create the query record first with pending status
      const query = await storage.createAiResearchQuery({
        assignmentId,
        prompt: prompt.trim(),
        includeAttachments: includeAttachments ?? false,
        requestedBy: user.id,
        followUpToQueryId: followUpToQueryId || null,
        status: 'processing',
      });

      // Get attachment context if requested
      let attachmentContext: string | undefined;
      if (includeAttachments && todoId) {
        const files = await storage.getTodoFilesForAttachmentContext(todoId);
        if (files.length > 0) {
          // Create a summary of attached files (we can't read file contents directly, 
          // but we can provide metadata that helps the AI understand the context)
          attachmentContext = files.map(f => 
            `Attached file: "${f.originalFileName}" (${f.mimeType}, ${Math.round(f.fileSize / 1024)}KB)`
          ).join('\n');
        }
      }

      // Process asynchronously - send response immediately
      res.json(query);

      // Now process the query in the background
      try {
        const result = await queryPerplexity(prompt.trim(), attachmentContext);
        
        await storage.updateAiResearchQuery(query.id, {
          responseContent: result.content,
          citations: result.citations,
          attachmentContext: attachmentContext || null,
          status: 'completed',
          completedAt: new Date(),
        });
      } catch (error: any) {
        console.error("Error processing AI research query:", error);
        await storage.updateAiResearchQuery(query.id, {
          status: 'error',
          errorMessage: error.message || 'Failed to process research query',
        });
      }
    } catch (error) {
      console.error("Error creating AI research query:", error);
      next(error);
    }
  });

  // Get a single research query (for polling status)
  app.get("/api/ai-research/:queryId", requireAuth, async (req, res, next) => {
    try {
      const { queryId } = req.params;
      const query = await storage.getAiResearchQuery(queryId);
      
      if (!query) {
        return res.status(404).json({ error: "Query not found" });
      }
      
      res.json(query);
    } catch (error) {
      console.error("Error fetching AI research query:", error);
      next(error);
    }
  });

  // ==========================================
  // Voting Template API Endpoints
  // ==========================================

  // Get all voting options for an assignment
  app.get("/api/todo-template-assignments/:assignmentId/voting-options", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { assignmentId } = req.params;
      const options = await storage.getVotingOptions(assignmentId, user.id);
      res.json(options);
    } catch (error) {
      console.error("Error fetching voting options:", error);
      next(error);
    }
  });

  // Create a new voting option
  app.post("/api/todo-template-assignments/:assignmentId/voting-options", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { assignmentId } = req.params;
      const { content } = req.body;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Option content is required" });
      }

      // Get the template assignment to check permissions
      const assignment = await storage.getTemplateAssignment(assignmentId);
      if (!assignment) {
        return res.status(404).json({ error: "Template assignment not found" });
      }

      // Check if allowNewOptions is enabled (default to true if not set)
      const config = assignment.config as { allowNewOptions?: boolean } | null;
      const allowNewOptions = config?.allowNewOptions !== false; // Default to true

      // If allowNewOptions is false, only the todo owner can add options
      if (!allowNewOptions) {
        const parentTodo = await storage.getTodo(assignment.todoId);
        if (parentTodo && parentTodo.createdBy !== user.id && assignment.appliedBy !== user.id) {
          return res.status(403).json({ error: "Only the poll creator can add new options" });
        }
      }
      
      const option = await storage.createVotingOption({
        assignmentId,
        authorId: user.id,
        content: content.trim(),
      });
      
      res.json(option);
    } catch (error) {
      console.error("Error creating voting option:", error);
      next(error);
    }
  });

  // Delete a voting option (only by author or admin)
  app.delete("/api/voting-options/:optionId", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { optionId } = req.params;
      
      // Get the option to verify ownership
      const option = await storage.getVotingOption(optionId);
      if (!option) {
        return res.status(404).json({ error: "Voting option not found" });
      }

      // Only the author can delete their option
      if (option.authorId !== user.id) {
        return res.status(403).json({ error: "Only the option author can delete it" });
      }
      
      await storage.deleteVotingOption(optionId);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting voting option:", error);
      next(error);
    }
  });

  // Cast a vote for an option
  app.post("/api/voting-options/:optionId/vote", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { optionId } = req.params;
      
      // Verify option exists
      const option = await storage.getVotingOption(optionId);
      if (!option) {
        return res.status(404).json({ error: "Voting option not found" });
      }

      // Get the template assignment to check multipleVotes config
      const assignment = await storage.getTemplateAssignment(option.assignmentId);
      if (!assignment) {
        return res.status(404).json({ error: "Template assignment not found" });
      }

      const config = assignment.config as { multipleVotes?: boolean } | null;
      const multipleVotes = config?.multipleVotes === true; // Default to false (single choice)

      // If single-choice mode, remove any existing votes from this user for other options
      if (!multipleVotes) {
        const existingOptions = await storage.getVotingOptions(option.assignmentId, user.id);
        for (const existingOption of existingOptions) {
          if (existingOption.hasVoted && existingOption.id !== optionId) {
            await storage.removeVote(existingOption.id, user.id);
          }
        }
      }
      
      await storage.castVote(optionId, user.id);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error casting vote:", error);
      next(error);
    }
  });

  // Remove a vote from an option
  app.delete("/api/voting-options/:optionId/vote", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { optionId } = req.params;
      
      await storage.removeVote(optionId, user.id);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error removing vote:", error);
      next(error);
    }
  });

  // ==========================================
  // Public Voting API Endpoints
  // ==========================================

  // Toggle public voting on/off for a template assignment
  app.patch("/api/todo-template-assignments/:assignmentId/public", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { assignmentId } = req.params;
      const { isPublic } = req.body;
      
      if (typeof isPublic !== 'boolean') {
        return res.status(400).json({ error: "isPublic must be a boolean" });
      }

      // Get the template assignment to verify access
      const assignment = await storage.getTemplateAssignment(assignmentId);
      if (!assignment) {
        return res.status(404).json({ error: "Template assignment not found" });
      }

      // Only the todo owner or applier can toggle public voting
      const parentTodo = await storage.getTodo(assignment.todoId);
      if (!parentTodo || (parentTodo.createdBy !== user.id && assignment.appliedBy !== user.id)) {
        return res.status(403).json({ error: "Only the poll creator can change public settings" });
      }

      const result = await storage.togglePublicVoting(assignmentId, isPublic);
      
      res.json(result);
    } catch (error) {
      console.error("Error toggling public voting:", error);
      next(error);
    }
  });

  // Get public voting assignment info (no auth required)
  app.get("/api/public/vote/:token", async (req, res, next) => {
    try {
      const { token } = req.params;
      
      const assignment = await storage.getTemplateAssignmentByPublicToken(token);
      if (!assignment) {
        return res.status(404).json({ error: "Public vote not found or no longer available" });
      }

      // Get the parent todo for title
      const todo = await storage.getTodo(assignment.todoId);
      
      // Get voting options with counts
      const options = await storage.getPublicVotingOptions(assignment.id);
      
      // Get config for voting settings
      const config = assignment.config as { multipleVotes?: boolean; allowNewOptions?: boolean } | null;
      
      res.json({
        todoTitle: todo?.title || 'Vote',
        todoDescription: todo?.description || '',
        options,
        allowNewOptions: config?.allowNewOptions !== false,
        multipleVotes: config?.multipleVotes === true,
      });
    } catch (error) {
      console.error("Error fetching public vote:", error);
      next(error);
    }
  });

  // Cast a public vote (no auth required, uses voter name)
  app.post("/api/public/vote/:token/cast", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { optionId, voterName } = req.body;
      
      if (!optionId) {
        return res.status(400).json({ error: "optionId is required" });
      }
      if (!voterName || voterName.trim() === '') {
        return res.status(400).json({ error: "Voter name is required" });
      }

      const assignment = await storage.getTemplateAssignmentByPublicToken(token);
      if (!assignment) {
        return res.status(404).json({ error: "Public vote not found or no longer available" });
      }

      // Verify the option belongs to this assignment
      const option = await storage.getVotingOption(optionId);
      if (!option || option.assignmentId !== assignment.id) {
        return res.status(400).json({ error: "Invalid option" });
      }

      // Create a deterministic hash based on normalized voter name + token
      // This ensures the same name can only vote once per assignment
      const normalizedName = voterName.trim().toLowerCase().replace(/\s+/g, '_');
      const voterHash = `${token}_${normalizedName}`;
      
      const config = assignment.config as { multipleVotes?: boolean } | null;
      const multipleVotes = config?.multipleVotes === true;

      // If single-choice mode, remove any existing votes from this voter for other options
      if (!multipleVotes) {
        const existingOptions = await storage.getPublicVotingOptions(assignment.id);
        for (const existingOption of existingOptions) {
          // Try to remove any existing vote from this voter using public votes table
          await storage.removePublicVote(existingOption.id, voterHash);
        }
      }
      
      // Use the public votes table which doesn't require a real user ID
      await storage.castPublicVote(optionId, voterName.trim(), voterHash);
      
      // Get updated options
      const options = await storage.getPublicVotingOptions(assignment.id);
      
      res.json({ success: true, options, voterHash });
    } catch (error) {
      console.error("Error casting public vote:", error);
      next(error);
    }
  });

  // Add a new option to public vote (no auth required)
  app.post("/api/public/vote/:token/option", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { content, authorName } = req.body;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Option content is required" });
      }
      if (!authorName || authorName.trim() === '') {
        return res.status(400).json({ error: "Author name is required" });
      }

      const assignment = await storage.getTemplateAssignmentByPublicToken(token);
      if (!assignment) {
        return res.status(404).json({ error: "Public vote not found or no longer available" });
      }

      // Check if adding options is allowed
      const config = assignment.config as { allowNewOptions?: boolean } | null;
      if (config?.allowNewOptions === false) {
        return res.status(403).json({ error: "Adding new options is not allowed for this vote" });
      }

      // For public options, we need a user ID. We'll use the appliedBy user as the author
      // since public users don't have accounts
      const option = await storage.createVotingOption({
        assignmentId: assignment.id,
        authorId: assignment.appliedBy, // Use the poll creator as the author
        content: `${content.trim()} (by ${authorName.trim()})`, // Include author name in content
      });
      
      // Get updated options
      const options = await storage.getPublicVotingOptions(assignment.id);
      
      res.json({ success: true, options });
    } catch (error) {
      console.error("Error adding public vote option:", error);
      next(error);
    }
  });

  // ==========================================
  // Quiz API Endpoints
  // ==========================================

  // Create a new quiz for a todo
  app.post("/api/quizzes", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { todoId, title, description } = req.body;
      
      if (!todoId || !title) {
        return res.status(400).json({ error: "todoId and title are required" });
      }

      // Verify user has access to the todo
      const todo = await storage.getTodo(todoId);
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }

      // Check if a quiz already exists for this todo
      const existingQuiz = await storage.getQuizByTodo(todoId);
      if (existingQuiz) {
        return res.status(400).json({ error: "A quiz already exists for this todo" });
      }

      const quiz = await storage.createQuiz({
        todoId,
        title,
        description,
        createdBy: user.id,
      });

      const quizWithQuestions = await storage.getQuiz(quiz.id);
      res.status(201).json(quizWithQuestions);
    } catch (error) {
      console.error("Error creating quiz:", error);
      next(error);
    }
  });

  // Get quiz by ID
  app.get("/api/quizzes/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const quiz = await storage.getQuiz(id);
      
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found" });
      }
      
      res.json(quiz);
    } catch (error) {
      console.error("Error fetching quiz:", error);
      next(error);
    }
  });

  // Get quiz by todo ID
  app.get("/api/todos/:todoId/quiz", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const quiz = await storage.getQuizByTodo(todoId);
      
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found for this todo" });
      }
      
      res.json(quiz);
    } catch (error) {
      console.error("Error fetching quiz by todo:", error);
      next(error);
    }
  });

  // Update quiz
  app.patch("/api/quizzes/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      const { title, description } = req.body;
      
      const quiz = await storage.getQuiz(id);
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found" });
      }
      
      // Only the quiz creator can update
      if (quiz.createdBy !== user.id) {
        return res.status(403).json({ error: "Only the quiz creator can update it" });
      }

      const updatedQuiz = await storage.updateQuiz(id, { title, description });
      const quizWithQuestions = await storage.getQuiz(updatedQuiz.id);
      res.json(quizWithQuestions);
    } catch (error) {
      console.error("Error updating quiz:", error);
      next(error);
    }
  });

  // Delete quiz
  app.delete("/api/quizzes/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const quiz = await storage.getQuiz(id);
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found" });
      }
      
      // Only the quiz creator can delete
      if (quiz.createdBy !== user.id) {
        return res.status(403).json({ error: "Only the quiz creator can delete it" });
      }

      await storage.deleteQuiz(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting quiz:", error);
      next(error);
    }
  });

  // Toggle quiz public/private
  app.patch("/api/quizzes/:id/public", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      const { isPublic } = req.body;
      
      if (typeof isPublic !== 'boolean') {
        return res.status(400).json({ error: "isPublic must be a boolean" });
      }

      const quiz = await storage.getQuiz(id);
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found" });
      }
      
      // Only the quiz creator can toggle public
      if (quiz.createdBy !== user.id) {
        return res.status(403).json({ error: "Only the quiz creator can change public settings" });
      }

      const result = await storage.toggleQuizPublic(id, isPublic);
      res.json(result);
    } catch (error) {
      console.error("Error toggling quiz public:", error);
      next(error);
    }
  });

  // Add a question to a quiz
  app.post("/api/quizzes/:id/questions", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      const { questionText, questionType, options, correctAnswer } = req.body;
      
      if (!questionText || !questionType) {
        return res.status(400).json({ error: "questionText and questionType are required" });
      }

      const quiz = await storage.getQuiz(id);
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found" });
      }
      
      // Only the quiz creator can add questions
      if (quiz.createdBy !== user.id) {
        return res.status(403).json({ error: "Only the quiz creator can add questions" });
      }

      const question = await storage.createQuizQuestion({
        quizId: id,
        questionText,
        questionType,
        options: options || null,
        correctAnswer: correctAnswer || null,
      });
      
      res.status(201).json(question);
    } catch (error) {
      console.error("Error adding quiz question:", error);
      next(error);
    }
  });

  // Update a quiz question
  app.patch("/api/quiz-questions/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      const { questionText, questionType, options, correctAnswer } = req.body;
      
      // Get the question to find the parent quiz
      const questions = await db.select().from(quizQuestions).where(eq(quizQuestions.id, id));
      if (questions.length === 0) {
        return res.status(404).json({ error: "Question not found" });
      }

      const quiz = await storage.getQuiz(questions[0].quizId);
      if (!quiz || quiz.createdBy !== user.id) {
        return res.status(403).json({ error: "Only the quiz creator can update questions" });
      }

      const question = await storage.updateQuizQuestion(id, {
        questionText,
        questionType,
        options: options ?? undefined,
        correctAnswer: correctAnswer ?? undefined,
      });
      
      res.json(question);
    } catch (error) {
      console.error("Error updating quiz question:", error);
      next(error);
    }
  });

  // Delete a quiz question
  app.delete("/api/quiz-questions/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      // Get the question to find the parent quiz
      const questions = await db.select().from(quizQuestions).where(eq(quizQuestions.id, id));
      if (questions.length === 0) {
        return res.status(404).json({ error: "Question not found" });
      }

      const quiz = await storage.getQuiz(questions[0].quizId);
      if (!quiz || quiz.createdBy !== user.id) {
        return res.status(403).json({ error: "Only the quiz creator can delete questions" });
      }

      await storage.deleteQuizQuestion(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting quiz question:", error);
      next(error);
    }
  });

  // Get quiz responses
  app.get("/api/quizzes/:id/responses", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const quiz = await storage.getQuiz(id);
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found" });
      }
      
      // Only the quiz creator can view responses
      if (quiz.createdBy !== user.id) {
        return res.status(403).json({ error: "Only the quiz creator can view responses" });
      }

      const responses = await storage.getQuizResponses(id);
      res.json(responses);
    } catch (error) {
      console.error("Error fetching quiz responses:", error);
      next(error);
    }
  });

  // ==========================================
  // Public Goal API Endpoints (no auth)
  // ==========================================

  // Helper function to notify goal owner of visitor actions
  async function notifyGoalOwnerOfVisitorAction(
    goal: { id: string; title: string; ownerId: string | null },
    visitor: { name: string; email: string },
    actionType: 'todo' | 'issue' | 'comment',
    actionContent: string
  ) {
    if (!goal.ownerId) return;
    
    try {
      const owner = await storage.getUser(goal.ownerId);
      if (!owner?.email) return;
      
      await sendGoalVisitorActionEmail(
        owner.email,
        owner.name,
        goal.title,
        goal.id,
        visitor.name,
        visitor.email,
        actionType,
        actionContent
      );
    } catch (error) {
      console.error('Failed to notify goal owner of visitor action:', error);
    }
  }

  // Get public goal by token (no auth required)
  app.get("/api/public/goals/:token", async (req, res, next) => {
    try {
      const { token } = req.params;
      
      const goalData = await storage.getPublicGoalWithDetails(token);
      if (!goalData) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Get owner info (goals use assigneeId as the owner)
      const owner = goalData.assigneeId ? await storage.getUser(goalData.assigneeId) : null;
      
      res.json({
        goal: {
          id: goalData.id,
          title: goalData.title,
          description: goalData.description,
          status: goalData.status,
          dueDate: goalData.dueDate,
          progress: goalData.progress,
          ownerName: owner?.name || 'Unknown',
          publicSharedAt: goalData.publicSharedAt,
        },
        milestones: (goalData.milestones || []).map((m: any) => ({
          id: m.id,
          title: m.title,
          status: m.status,
          dueDate: m.dueDate,
        })),
        todos: (goalData.todos || []).map((t: any) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
          createdAt: t.createdAt,
          archived: t.archived || false,
        })),
        issues: (goalData.issues || []).map((i: any) => ({
          id: i.id,
          title: i.title,
          description: i.description,
          status: i.status,
          priority: i.priority,
          createdAt: i.createdAt,
          createdByVisitorName: i.createdByVisitor?.name || null,
          archived: i.archived || false,
          files: (i.files || []).map((f: any) => ({
            id: f.id,
            fileName: f.fileName,
            originalFileName: f.originalFileName,
            fileSize: f.fileSize,
            mimeType: f.mimeType,
            objectPath: f.objectPath,
          })),
        })),
        comments: (goalData.comments || []).map((c: any) => ({
          id: c.id,
          content: c.content,
          createdAt: c.createdAt,
          authorName: c.user?.name || c.createdByVisitor?.name || 'Unknown',
          visitorEmail: c.createdByVisitor?.email || null,
        })),
      });
    } catch (error) {
      console.error("Error fetching public goal:", error);
      next(error);
    }
  });

  // Register or get existing visitor
  app.post("/api/public/goals/:token/register", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { name, email } = req.body;
      
      if (!name || !email) {
        return res.status(400).json({ error: "Name and email are required" });
      }
      
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ error: "Invalid email format" });
      }

      const goal = await storage.getGoalByPublicToken(token);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Get or create visitor
      const visitor = await storage.createOrUpdateGoalVisitor(goal.id, name.trim(), email.trim().toLowerCase());
      
      res.json({ 
        visitorId: visitor.id,
        name: visitor.name,
        email: visitor.email,
      });
    } catch (error) {
      console.error("Error registering visitor:", error);
      next(error);
    }
  });

  // Create a todo from a visitor
  app.post("/api/public/goals/:token/todos", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { visitorId, title, description, priority } = req.body;
      
      if (!visitorId || !title) {
        return res.status(400).json({ error: "visitorId and title are required" });
      }

      const goal = await storage.getGoalByPublicToken(token);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Verify visitor exists and is associated with this goal
      const visitor = await storage.getGoalVisitor(visitorId);
      if (!visitor || visitor.goalId !== goal.id) {
        return res.status(403).json({ error: "Invalid visitor" });
      }

      // Get team for the goal - check goal.teamId first, then junction table
      let teamId = goal.teamId;
      if (!teamId) {
        const goalTeams = await storage.getGoalTeams(goal.id);
        if (goalTeams.length > 0) {
          teamId = goalTeams[0].id;
        }
      }

      if (!teamId) {
        return res.status(400).json({ error: "Cannot create todo - goal has no associated team" });
      }

      // Get a valid user to set as createdBy - use goal assignee or find first team member
      let createdByUserId = goal.assigneeId;
      if (!createdByUserId) {
        const teamMembers = await storage.getTeamMembers(teamId);
        if (teamMembers.length > 0) {
          createdByUserId = teamMembers[0].id;
        }
      }

      if (!createdByUserId) {
        return res.status(400).json({ error: "Cannot create todo - no valid user found" });
      }

      // Map text priority values to numeric enum values
      const priorityMap: Record<string, string> = {
        'low': '4',
        'medium': '3',
        'high': '2',
        'critical': '1',
        'urgent': '1',
      };
      const numericPriority = priorityMap[priority?.toLowerCase()] || priority || '3';

      // Create the todo and link it to the goal
      const todo = await storage.createVisitorTodo({
        title: title.trim(),
        description: description?.trim() || '',
        priority: numericPriority,
        status: 'not_started',
        createdBy: createdByUserId,
        teamId: teamId,
        goalId: goal.id,
      }, visitorId);

      // Notify goal owner
      if (goal.assigneeId) {
        await notifyGoalOwnerOfVisitorAction(goal, visitor, 'todo', todo.title);
      }
      
      res.json({ 
        success: true, 
        todoId: todo.id,
        message: "Todo created successfully" 
      });
    } catch (error) {
      console.error("Error creating visitor todo:", error);
      next(error);
    }
  });

  // Create an issue from a visitor
  app.post("/api/public/goals/:token/issues", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { visitorId, title, description, priority, attachments } = req.body;
      
      if (!visitorId || !title) {
        return res.status(400).json({ error: "visitorId and title are required" });
      }

      const goal = await storage.getGoalByPublicToken(token);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Verify visitor exists and is associated with this goal
      const visitor = await storage.getGoalVisitor(visitorId);
      if (!visitor || visitor.goalId !== goal.id) {
        return res.status(403).json({ error: "Invalid visitor" });
      }

      // Get team for the goal - check goal.teamId first, then junction table
      let teamId = goal.teamId;
      if (!teamId) {
        const goalTeams = await storage.getGoalTeams(goal.id);
        if (goalTeams.length > 0) {
          teamId = goalTeams[0].id;
        }
      }

      if (!teamId) {
        return res.status(400).json({ error: "Cannot create issue - goal has no associated team" });
      }

      // Get a valid user to set as reporter - use goal assignee or find first team member
      let reporterId = goal.assigneeId;
      if (!reporterId) {
        const teamMembers = await storage.getTeamMembers(teamId);
        if (teamMembers.length > 0) {
          reporterId = teamMembers[0].id;
        }
      }

      // Map text priority values to numeric enum values
      const priorityMap: Record<string, string> = {
        'low': '4',
        'medium': '3',
        'high': '2',
        'critical': '1',
        'urgent': '1',
      };
      const numericPriority = priorityMap[priority?.toLowerCase()] || priority || '3';

      // Create the issue
      const issue = await storage.createVisitorIssue({
        title: title.trim(),
        description: description?.trim() || '',
        priority: numericPriority,
        status: 'open',
        reporterId: reporterId,
        teamId: teamId,
        goalId: goal.id,
      }, visitorId);

      // Save attachments as issue_files records
      if (attachments && Array.isArray(attachments) && attachments.length > 0 && reporterId) {
        for (const attachment of attachments) {
          try {
            if (attachment.fileName && attachment.objectPath && attachment.mimeType) {
              await storage.createIssueFile({
                issueId: issue.id,
                fileName: attachment.fileName,
                originalFileName: attachment.originalFileName || attachment.fileName,
                fileSize: attachment.fileSize || 0,
                mimeType: attachment.mimeType,
                objectPath: attachment.objectPath,
                uploadedBy: reporterId,
              });
            }
          } catch (fileError) {
            console.error("Error saving visitor issue attachment:", fileError);
          }
        }
      }

      // Notify goal owner and create a review todo
      if (goal.assigneeId) {
        await notifyGoalOwnerOfVisitorAction(goal, visitor, 'issue', issue.title);
        
        // Create a todo for the goal owner to review the issue, due today
        try {
          const today = new Date();
          today.setHours(23, 59, 59, 999);
          
          const visitorInfo = visitor.email || 'Anonymous visitor';
          let todoDescription = `A visitor (${visitorInfo}) submitted an issue on the public goal "${goal.title}". Please review and address this issue.\n\nIssue: ${issue.title}`;
          if (issue.description && issue.description.trim()) {
            todoDescription += `\n\nDetails: ${issue.description}`;
          }
          
          await storage.createTodo({
            title: `Review issue: ${issue.title}`,
            description: todoDescription,
            priority: '2' as const,
            status: 'not_started' as const,
            createdBy: goal.assigneeId,
            assigneeId: goal.assigneeId,
            teamId: teamId,
            goalId: goal.id,
            dueDate: today,
            issueId: issue.id,
          });
        } catch (todoError) {
          console.error("Error creating review todo for visitor issue:", todoError);
        }
      }
      
      res.json({ 
        success: true, 
        issueId: issue.id,
        message: "Issue created successfully" 
      });
    } catch (error) {
      console.error("Error creating visitor issue:", error);
      next(error);
    }
  });

  // Archive completed todos for a public goal
  app.post("/api/public/goals/:token/archive-completed-todos", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { visitorId } = req.body;
      
      if (!visitorId) {
        return res.status(400).json({ error: "visitorId is required" });
      }

      const goal = await storage.getGoalByPublicToken(token);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Verify visitor exists and is associated with this goal
      const visitor = await storage.getGoalVisitor(visitorId);
      if (!visitor || visitor.goalId !== goal.id) {
        return res.status(403).json({ error: "Invalid visitor" });
      }

      // Archive all completed todos for this goal
      const result = await db
        .update(todos)
        .set({ archived: true })
        .where(
          and(
            eq(todos.goalId, goal.id),
            eq(todos.status, 'completed'),
            eq(todos.archived, false)
          )
        )
        .returning({ id: todos.id });

      res.json({ 
        success: true, 
        archivedCount: result.length,
        message: `${result.length} completed todo(s) archived` 
      });
    } catch (error) {
      console.error("Error archiving completed todos:", error);
      next(error);
    }
  });

  // Archive completed issues for a public goal
  app.post("/api/public/goals/:token/archive-completed-issues", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { visitorId } = req.body;
      
      if (!visitorId) {
        return res.status(400).json({ error: "visitorId is required" });
      }

      const goal = await storage.getGoalByPublicToken(token);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Verify visitor exists and is associated with this goal
      const visitor = await storage.getGoalVisitor(visitorId);
      if (!visitor || visitor.goalId !== goal.id) {
        return res.status(403).json({ error: "Invalid visitor" });
      }

      // Archive all resolved issues for this goal
      const result = await db
        .update(issues)
        .set({ archived: true })
        .where(
          and(
            eq(issues.goalId, goal.id),
            eq(issues.status, 'resolved'),
            eq(issues.archived, false)
          )
        )
        .returning({ id: issues.id });

      res.json({ 
        success: true, 
        archivedCount: result.length,
        message: `${result.length} resolved issue(s) archived` 
      });
    } catch (error) {
      console.error("Error archiving completed issues:", error);
      next(error);
    }
  });

  // Get upload URL for public visitor attachments (screen recordings/screenshots)
  app.post("/api/public/goals/:token/upload-url", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { visitorId, fileName } = req.body;
      
      if (!visitorId) {
        return res.status(400).json({ error: "visitorId is required" });
      }

      const goal = await storage.getGoalByPublicToken(token);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Verify visitor exists and is associated with this goal
      const visitor = await storage.getGoalVisitor(visitorId);
      if (!visitor || visitor.goalId !== goal.id) {
        return res.status(403).json({ error: "Invalid visitor" });
      }

      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      
      // Extract the clean object path from the signed URL
      // The signed URL is like: https://storage.googleapis.com/bucket/path/to/file?signature=...
      // We need to extract just the path portion for storage
      const url = new URL(uploadURL);
      const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);
      
      res.json({ 
        uploadURL, // Signed URL for PUT (client uses this for upload)
        objectPath // Clean path for storage (client stores this reference)
      });
    } catch (error) {
      console.error("Error getting public upload URL:", error);
      next(error);
    }
  });

  // Save public visitor attachment metadata after upload
  app.post("/api/public/goals/:token/attachments", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { visitorId, objectPath, fileName, fileSize, mimeType, attachmentType } = req.body;
      
      // Accept objectPath (clean path) NOT fileUrl (signed URL) for security
      if (!visitorId || !objectPath || !fileName || !fileSize || !mimeType) {
        return res.status(400).json({ error: "Missing required file information" });
      }
      
      // Validate that objectPath is a clean path, not a signed URL
      if (objectPath.startsWith('https://') || objectPath.includes('?')) {
        return res.status(400).json({ error: "Invalid object path format" });
      }

      const goal = await storage.getGoalByPublicToken(token);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Verify visitor exists and is associated with this goal
      const visitor = await storage.getGoalVisitor(visitorId);
      if (!visitor || visitor.goalId !== goal.id) {
        return res.status(403).json({ error: "Invalid visitor" });
      }

      const objectStorageService = new ObjectStorageService();
      
      // Verify the file actually exists in object storage (validates upload completed)
      try {
        await objectStorageService.getObjectEntityFile(objectPath);
      } catch (err) {
        return res.status(400).json({ error: "File upload not completed or file not found" });
      }

      // Return the validated attachment metadata
      res.status(201).json({
        objectPath,
        fileName,
        fileSize: parseInt(fileSize),
        mimeType,
        attachmentType: attachmentType || 'screenshot', // 'video' or 'screenshot'
        goalId: goal.id,
      });
    } catch (error) {
      console.error("Error saving public attachment:", error);
      next(error);
    }
  });

  // Serve public attachment files
  app.get("/api/public/attachments/*", async (req, res, next) => {
    try {
      const objectPath = req.path.replace('/api/public/attachments', '');
      
      const { ObjectStorageService, ObjectNotFoundError } = await import('./objectStorage');
      const objectStorageService = new ObjectStorageService();
      const objectFile = await objectStorageService.getObjectEntityFile(objectPath);
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      const { ObjectNotFoundError } = await import('./objectStorage');
      if (error instanceof ObjectNotFoundError) {
        return res.status(404).json({ error: "Attachment not found" });
      }
      next(error);
    }
  });

  // Create a comment from a visitor
  app.post("/api/public/goals/:token/comments", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { visitorId, content } = req.body;
      
      if (!visitorId || !content) {
        return res.status(400).json({ error: "visitorId and content are required" });
      }

      const goal = await storage.getGoalByPublicToken(token);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found or no longer available" });
      }

      // Verify visitor exists and is associated with this goal
      const visitor = await storage.getGoalVisitor(visitorId);
      if (!visitor || visitor.goalId !== goal.id) {
        return res.status(403).json({ error: "Invalid visitor" });
      }

      // Create the comment
      const comment = await storage.createVisitorGoalComment({
        goalId: goal.id,
        content: content.trim(),
      }, visitorId);

      // Notify goal owner
      if (goal.assigneeId) {
        await notifyGoalOwnerOfVisitorAction(goal, visitor, 'comment', content.substring(0, 50) + (content.length > 50 ? '...' : ''));
      }
      
      // Notify other visitors (excluding the commenter)
      if (goal.publicShareToken) {
        notifyPublicGoalEvent({
          goalId: goal.id,
          publicToken: goal.publicShareToken,
          goalTitle: goal.title,
          eventType: 'comment_added',
          actorName: visitor.name,
          actorVisitorId: visitorId,
          content: content.substring(0, 100) + (content.length > 100 ? '...' : ''),
          eventSourceId: comment.id,
        }).catch(err => console.error('Error notifying visitors of comment:', err));
      }
      
      res.json({ 
        success: true, 
        commentId: comment.id,
        message: "Comment posted successfully" 
      });
    } catch (error) {
      console.error("Error creating visitor comment:", error);
      next(error);
    }
  });

  // Unsubscribe a visitor from goal notifications
  app.get("/api/public-goals/unsubscribe/:token", async (req, res, next) => {
    try {
      const { token } = req.params;
      
      // Find visitor by unsubscribe token - import at top of file
      const { goalPublicVisitors } = await import('@shared/schema');
      const visitors = await db.select()
        .from(goalPublicVisitors)
        .where(eq(goalPublicVisitors.unsubscribeToken, token));
      
      if (visitors.length === 0) {
        return res.status(404).send(`
          <!DOCTYPE html>
          <html>
          <head><title>Unsubscribe</title><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
          <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f9fafb;">
            <div style="text-align: center; padding: 40px; background: white; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); max-width: 400px;">
              <h2 style="color: #1f2937; margin-bottom: 16px;">Invalid Link</h2>
              <p style="color: #6b7280;">This unsubscribe link is invalid or has expired.</p>
            </div>
          </body>
          </html>
        `);
      }
      
      const visitor = visitors[0];
      
      // Update preferences to disable notifications
      await storage.updateVisitorNotificationPreferences(visitor.id, {
        notifyOnComment: false,
        notifyOnStatusChange: false,
      });
      
      res.send(`
        <!DOCTYPE html>
        <html>
        <head><title>Unsubscribed</title><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f9fafb;">
          <div style="text-align: center; padding: 40px; background: white; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); max-width: 400px;">
            <h2 style="color: #1f2937; margin-bottom: 16px;">Unsubscribed Successfully</h2>
            <p style="color: #6b7280; margin-bottom: 24px;">You've been unsubscribed from notifications for this goal.</p>
            <p style="color: #9ca3af; font-size: 14px;">You won't receive any more email notifications about activity on this goal.</p>
          </div>
        </body>
        </html>
      `);
    } catch (error) {
      console.error("Error unsubscribing visitor:", error);
      next(error);
    }
  });

  // ==========================================
  // Public Quiz API Endpoints (no auth)
  // ==========================================

  // Get public quiz by token
  app.get("/api/public/quiz/:token", async (req, res, next) => {
    try {
      const { token } = req.params;
      
      const quiz = await storage.getQuizByPublicToken(token);
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found or no longer available" });
      }
      
      // Get the parent todo for context
      const todo = await storage.getTodo(quiz.todoId);
      
      // For public access, don't send correct answers
      const questionsWithoutAnswers = quiz.questions.map(q => ({
        ...q,
        correctAnswer: undefined, // Hide correct answers from public
      }));
      
      res.json({
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        todoTitle: todo?.title,
        questions: questionsWithoutAnswers,
      });
    } catch (error) {
      console.error("Error fetching public quiz:", error);
      next(error);
    }
  });

  // Submit public quiz response
  app.post("/api/public/quiz/:token/submit", async (req, res, next) => {
    try {
      const { token } = req.params;
      const { respondentName, answers } = req.body;
      
      if (!respondentName || !answers) {
        return res.status(400).json({ error: "respondentName and answers are required" });
      }

      const quiz = await storage.getQuizByPublicToken(token);
      if (!quiz) {
        return res.status(404).json({ error: "Quiz not found or no longer available" });
      }

      // Calculate score
      let correctCount = 0;
      const totalQuestions = quiz.questions.length;
      
      for (const question of quiz.questions) {
        const userAnswer = answers[question.id];
        if (userAnswer && question.correctAnswer) {
          if (userAnswer.toLowerCase().trim() === question.correctAnswer.toLowerCase().trim()) {
            correctCount++;
          }
        }
      }

      const response = await storage.createQuizResponse({
        quizId: quiz.id,
        respondentName,
        answers,
        score: correctCount,
        totalQuestions,
      });
      
      res.json({
        success: true,
        score: correctCount,
        totalQuestions,
        percentage: totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0,
      });
    } catch (error) {
      console.error("Error submitting quiz response:", error);
      next(error);
    }
  });

  // ==========================================
  // Quiz Template Endpoints
  // ==========================================

  // Get all quiz templates (stock + company-specific)
  app.get("/api/quiz-templates", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      const [stockTemplates, companyTemplates] = await Promise.all([
        storage.getStockQuizTemplates(),
        storage.getQuizTemplates(user.companyId),
      ]);
      
      res.json({
        stock: stockTemplates,
        company: companyTemplates,
      });
    } catch (error) {
      console.error("Error fetching quiz templates:", error);
      next(error);
    }
  });

  // Get stock quiz templates only
  app.get("/api/quiz-templates/stock", requireAuth, async (req, res, next) => {
    try {
      const templates = await storage.getStockQuizTemplates();
      res.json(templates);
    } catch (error) {
      console.error("Error fetching stock quiz templates:", error);
      next(error);
    }
  });

  // Get a specific quiz template
  app.get("/api/quiz-templates/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const template = await storage.getQuizTemplate(id);
      
      if (!template) {
        return res.status(404).json({ error: "Quiz template not found" });
      }
      
      res.json(template);
    } catch (error) {
      console.error("Error fetching quiz template:", error);
      next(error);
    }
  });

  // Create a new quiz template (save quiz as template)
  app.post("/api/quiz-templates", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { title, description, questions, passingScore } = req.body;
      
      if (!title || !questions || !Array.isArray(questions)) {
        return res.status(400).json({ error: "title and questions array are required" });
      }
      
      const template = await storage.createQuizTemplate({
        title,
        description: description || null,
        questions,
        passingScore: passingScore || null,
        isStock: false,
        companyId: user.companyId,
        createdBy: user.id,
      });
      
      res.status(201).json(template);
    } catch (error) {
      console.error("Error creating quiz template:", error);
      next(error);
    }
  });

  // Delete a quiz template
  app.delete("/api/quiz-templates/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const template = await storage.getQuizTemplate(id);
      if (!template) {
        return res.status(404).json({ error: "Quiz template not found" });
      }
      
      // Can only delete company templates, not stock templates
      if (template.isStock) {
        return res.status(403).json({ error: "Cannot delete stock templates" });
      }
      
      // Only the creator or company admin can delete
      if (template.createdBy !== user.id && user.role !== "company_admin") {
        return res.status(403).json({ error: "Only the creator or company admin can delete this template" });
      }
      
      await storage.deleteQuizTemplate(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting quiz template:", error);
      next(error);
    }
  });

  // ==========================================
  // Badge API Endpoints (Admin Only)
  // ==========================================

  // Get badge image upload URL
  app.post("/api/badges/upload-url", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can upload badge images" });
      }
      
      const { ObjectStorageService } = await import('./objectStorage');
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      console.error('Error getting badge image upload URL:', error);
      next(error);
    }
  });

  // Save badge image after upload
  app.put("/api/badges/:id/image", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can update badge images" });
      }
      
      if (!req.body.imageURL) {
        return res.status(400).json({ error: "imageURL is required" });
      }
      
      const badge = await storage.getBadge(id);
      if (!badge) {
        return res.status(404).json({ error: "Badge not found" });
      }
      
      if (badge.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const { ObjectStorageService } = await import('./objectStorage');
      const objectStorageService = new ObjectStorageService();
      
      // Set ACL policy for the uploaded badge image
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(
        req.body.imageURL,
        {
          owner: user.id,
          visibility: "public",
        }
      );
      
      // Update badge's image path in database
      const updated = await storage.updateBadge(id, { imagePath: objectPath });
      res.json(updated);
    } catch (error) {
      console.error('Error updating badge image:', error);
      next(error);
    }
  });

  // Serve badge image
  app.get("/api/badges/:id/image", async (req, res, next) => {
    try {
      const { id } = req.params;
      const badge = await storage.getBadge(id);
      
      if (!badge || !badge.imagePath) {
        return res.sendStatus(404);
      }
      
      const { ObjectStorageService, ObjectNotFoundError } = await import('./objectStorage');
      const objectStorageService = new ObjectStorageService();
      
      // imagePath is already stored with /objects/ prefix
      const objectFile = await objectStorageService.getObjectEntityFile(badge.imagePath);
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error serving badge image:", error);
      const { ObjectNotFoundError } = await import('./objectStorage');
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // Get all badges for company
  app.get("/api/badges", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const badges = await storage.getBadges(user.companyId);
      res.json(badges);
    } catch (error) {
      console.error("Error fetching badges:", error);
      next(error);
    }
  });

  // Create a new badge (admin only)
  app.post("/api/badges", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can create badges" });
      }
      
      const { name, description, icon, color } = req.body;
      
      if (!name) {
        return res.status(400).json({ error: "Badge name is required" });
      }
      
      const badge = await storage.createBadge({
        name,
        description: description || null,
        icon: icon || "award",
        color: color || "#FFD700",
        companyId: user.companyId,
        createdBy: user.id,
      });
      
      res.status(201).json(badge);
    } catch (error) {
      console.error("Error creating badge:", error);
      next(error);
    }
  });

  // Update a badge (admin only)
  app.patch("/api/badges/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can update badges" });
      }
      
      const badge = await storage.getBadge(id);
      if (!badge) {
        return res.status(404).json({ error: "Badge not found" });
      }
      
      if (badge.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const { name, description, icon, color } = req.body;
      const updates: any = {};
      if (name !== undefined) updates.name = name;
      if (description !== undefined) updates.description = description;
      if (icon !== undefined) updates.icon = icon;
      if (color !== undefined) updates.color = color;
      
      const updated = await storage.updateBadge(id, updates);
      res.json(updated);
    } catch (error) {
      console.error("Error updating badge:", error);
      next(error);
    }
  });

  // Delete a badge (admin only)
  app.delete("/api/badges/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can delete badges" });
      }
      
      const badge = await storage.getBadge(id);
      if (!badge) {
        return res.status(404).json({ error: "Badge not found" });
      }
      
      if (badge.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      await storage.deleteBadge(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting badge:", error);
      next(error);
    }
  });

  // Get badge recipients
  app.get("/api/badges/:id/recipients", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const recipients = await storage.getBadgeRecipients(id);
      res.json(recipients);
    } catch (error) {
      console.error("Error fetching badge recipients:", error);
      next(error);
    }
  });

  // Get user badges (for trophy case)
  app.get("/api/users/:userId/badges", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const badges = await storage.getUserBadges(userId);
      res.json(badges);
    } catch (error) {
      console.error("Error fetching user badges:", error);
      next(error);
    }
  });

  // Assign badge to user (admin only)
  app.post("/api/badges/:badgeId/assign/:userId", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { badgeId, userId } = req.params;
      const { note } = req.body;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can assign badges" });
      }
      
      const badge = await storage.getBadge(badgeId);
      if (!badge) {
        return res.status(404).json({ error: "Badge not found" });
      }
      
      if (badge.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const userBadge = await storage.assignBadge({
        userId,
        badgeId,
        awardedBy: user.id,
        note: note || null,
      });
      
      // Send notification to badge recipient
      const badgeRecipient = await storage.getUser(userId);
      if (badgeRecipient && badgeRecipient.id !== user.id) {
        // Create in-app notification
        try {
          await storage.createNotification({
            userId: badgeRecipient.id,
            type: 'badge_awarded',
            title: `${user.name} awarded you a badge!`,
            message: `You received the "${badge.name}" badge${note ? `: ${note}` : ''}.`,
            relatedEntityId: badge.id,
            relatedEntityType: 'badge',
          });
        } catch (notifyError) {
          console.error('Failed to create badge notification:', notifyError);
        }
        
        // Send email notification
        if (badgeRecipient.email && badgeRecipient.emailNotificationsEnabled !== false) {
          try {
            const baseUrl = process.env.REPLIT_DOMAINS 
              ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}`
              : 'https://dayzero.team';
            const trophyCaseUrl = `${baseUrl}/?tab=trophy-case`;
            
            await sendBadgeNotificationEmail({
              recipientEmail: badgeRecipient.email,
              recipientName: badgeRecipient.name || 'Team Member',
              badgeName: badge.name,
              badgeDescription: badge.description || note || undefined,
              awardedByName: user.name,
              badgeType: 'badge',
              trophyCaseUrl,
            });
          } catch (emailError) {
            console.error('Failed to send badge email:', emailError);
          }
        }
      }
      
      res.status(201).json(userBadge);
    } catch (error: any) {
      if (error.code === '23505') { // Unique constraint violation
        return res.status(400).json({ error: "User already has this badge" });
      }
      console.error("Error assigning badge:", error);
      next(error);
    }
  });

  // Revoke badge from user (admin only)
  app.delete("/api/badges/:badgeId/revoke/:userId", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { badgeId, userId } = req.params;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can revoke badges" });
      }
      
      const badge = await storage.getBadge(badgeId);
      if (!badge) {
        return res.status(404).json({ error: "Badge not found" });
      }
      
      if (badge.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      await storage.revokeBadge(userId, badgeId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error revoking badge:", error);
      next(error);
    }
  });

  // ==========================================
  // Company Events (Preloaded Year)
  // ==========================================

  // Get all company events for a year
  app.get("/api/company-events", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const year = req.query.year ? parseInt(req.query.year as string) : undefined;
      const events = await storage.getCompanyEvents(user.companyId, year);
      res.json(events);
    } catch (error) {
      console.error("Error fetching company events:", error);
      next(error);
    }
  });

  // Create a new company event (admin only)
  app.post("/api/company-events", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can create events" });
      }
      
      const { eventType, name, color, startDate, endDate } = req.body;
      
      if (!eventType || !name || !startDate || !endDate) {
        return res.status(400).json({ error: "Event type, name, start date, and end date are required" });
      }
      
      if (startDate > endDate) {
        return res.status(400).json({ error: "Start date must be before or equal to end date" });
      }
      
      const event = await storage.createCompanyEvent({
        companyId: user.companyId,
        eventType,
        name,
        color: color || "#3B82F6",
        startDate,
        endDate,
        createdBy: user.id,
      });
      
      res.status(201).json(event);
    } catch (error) {
      console.error("Error creating company event:", error);
      next(error);
    }
  });

  // Update a company event (admin only)
  app.patch("/api/company-events/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can update events" });
      }
      
      const event = await storage.getCompanyEvent(id);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      
      if (event.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const { eventType, name, color, startDate, endDate } = req.body;
      
      // Validate date ordering if both dates are being updated or one is updated
      const newStartDate = startDate !== undefined ? startDate : event.startDate;
      const newEndDate = endDate !== undefined ? endDate : event.endDate;
      if (newStartDate > newEndDate) {
        return res.status(400).json({ error: "Start date must be before or equal to end date" });
      }
      
      const updates: any = {};
      if (eventType !== undefined) updates.eventType = eventType;
      if (name !== undefined) updates.name = name;
      if (color !== undefined) updates.color = color;
      if (startDate !== undefined) updates.startDate = startDate;
      if (endDate !== undefined) updates.endDate = endDate;
      
      const updated = await storage.updateCompanyEvent(id, updates);
      res.json(updated);
    } catch (error) {
      console.error("Error updating company event:", error);
      next(error);
    }
  });

  // Delete a company event (admin only)
  app.delete("/api/company-events/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can delete events" });
      }
      
      const event = await storage.getCompanyEvent(id);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      
      if (event.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      await storage.deleteCompanyEvent(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting company event:", error);
      next(error);
    }
  });

  // ============ Personal Events (Preloaded Year - Personal) ============

  // Get personal events for the current user
  app.get("/api/personal-events", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const year = req.query.year ? parseInt(req.query.year as string) : undefined;
      const events = await storage.getPersonalEvents(user.id, year);
      res.json(events);
    } catch (error) {
      console.error("Error fetching personal events:", error);
      next(error);
    }
  });

  // Create a personal event
  app.post("/api/personal-events", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { eventType, name, color, startDate, endDate } = req.body;
      
      if (!eventType || !name || !startDate || !endDate) {
        return res.status(400).json({ error: "Event type, name, start date, and end date are required" });
      }
      
      if (startDate > endDate) {
        return res.status(400).json({ error: "Start date must be before or equal to end date" });
      }
      
      const event = await storage.createPersonalEvent({
        userId: user.id,
        eventType,
        name,
        color: color || "#8B5CF6",
        startDate,
        endDate,
      });
      res.status(201).json(event);
    } catch (error) {
      console.error("Error creating personal event:", error);
      next(error);
    }
  });

  // Update a personal event
  app.patch("/api/personal-events/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const event = await storage.getPersonalEvent(id);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      
      if (event.userId !== user.id) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const { eventType, name, color, startDate, endDate } = req.body;
      
      const newStartDate = startDate !== undefined ? startDate : event.startDate;
      const newEndDate = endDate !== undefined ? endDate : event.endDate;
      if (newStartDate > newEndDate) {
        return res.status(400).json({ error: "Start date must be before or equal to end date" });
      }
      
      const updates: any = {};
      if (eventType !== undefined) updates.eventType = eventType;
      if (name !== undefined) updates.name = name;
      if (color !== undefined) updates.color = color;
      if (startDate !== undefined) updates.startDate = startDate;
      if (endDate !== undefined) updates.endDate = endDate;
      
      const updated = await storage.updatePersonalEvent(id, updates);
      res.json(updated);
    } catch (error) {
      console.error("Error updating personal event:", error);
      next(error);
    }
  });

  // Delete a personal event
  app.delete("/api/personal-events/:id", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { id } = req.params;
      
      const event = await storage.getPersonalEvent(id);
      if (!event) {
        return res.status(404).json({ error: "Event not found" });
      }
      
      if (event.userId !== user.id) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      await storage.deletePersonalEvent(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting personal event:", error);
      next(error);
    }
  });

  // ============ World at Work - War Game ============
  
  // Get or create current season for user's company
  app.get("/api/war-game/season", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      // Initialize territories if needed
      await warGameEngine.initializeTerritoriesForCompany(user.companyId);
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      res.json(season);
    } catch (error) {
      console.error("Error fetching war game season:", error);
      next(error);
    }
  });
  
  // Get player's country for current season
  app.get("/api/war-game/player", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      const playerCountry = await warGameEngine.getOrCreatePlayerCountry(season.id, user.id);
      res.json(playerCountry);
    } catch (error) {
      console.error("Error fetching player country:", error);
      next(error);
    }
  });
  
  // Set player's country name
  app.patch("/api/war-game/player/name", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { countryName } = req.body;
      
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      if (!countryName || typeof countryName !== "string") {
        return res.status(400).json({ error: "Country name required" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      
      // Update country name
      const [updated] = await db
        .update(warGamePlayerCountries)
        .set({ countryName })
        .where(
          and(
            eq(warGamePlayerCountries.seasonId, season.id),
            eq(warGamePlayerCountries.userId, user.id)
          )
        )
        .returning();
      
      res.json(updated);
    } catch (error) {
      console.error("Error updating country name:", error);
      next(error);
    }
  });
  
  // Get map state for current season
  app.get("/api/war-game/map", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      const mapState = await warGameEngine.getMapState(season.id);
      res.json(mapState);
    } catch (error) {
      console.error("Error fetching map state:", error);
      next(error);
    }
  });
  
  // Claim a territory (first-come-first-serve at season start)
  app.post("/api/war-game/claim-territory", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { territoryId } = req.body;
      
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      if (!territoryId) {
        return res.status(400).json({ error: "Territory ID required" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      
      if (season.status !== "active") {
        return res.status(400).json({ error: "Season is not active" });
      }
      
      const result = await warGameEngine.claimTerritory(season.id, user.id, territoryId);
      
      if (!result.success) {
        return res.status(400).json({ error: result.message });
      }
      
      res.json(result);
    } catch (error) {
      console.error("Error claiming territory:", error);
      next(error);
    }
  });
  
  // Expand to adjacent unclaimed territory by transferring troops
  app.post("/api/war-game/expand-territory", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { sourceTerritoryId, targetTerritoryId, troopsToTransfer } = req.body;
      
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      if (!sourceTerritoryId || !targetTerritoryId) {
        return res.status(400).json({ error: "Source and target territory IDs required" });
      }
      
      if (!troopsToTransfer || troopsToTransfer < 1) {
        return res.status(400).json({ error: "Must transfer at least 1 troop" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      
      if (season.status !== "active") {
        return res.status(400).json({ error: "Season is not active" });
      }
      
      const result = await warGameEngine.expandTerritory(season.id, user.id, sourceTerritoryId, targetTerritoryId, troopsToTransfer);
      
      if (!result.success) {
        return res.status(400).json({ error: result.message });
      }
      
      res.json(result);
    } catch (error) {
      console.error("Error expanding territory:", error);
      next(error);
    }
  });
  
  // Create an order (reinforce, attack, support)
  app.post("/api/war-game/orders", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { orderType, sourceTerritoryId, targetTerritoryId, targetUserId, troopsCommitted } = req.body;
      
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      if (!orderType || !["reinforce", "attack", "support", "transfer"].includes(orderType)) {
        return res.status(400).json({ error: "Valid order type required (reinforce, attack, support, transfer)" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      
      if (season.status !== "active") {
        return res.status(400).json({ error: "Season is not active" });
      }
      
      // Ensure player has a country
      await warGameEngine.getOrCreatePlayerCountry(season.id, user.id);
      
      // Create the order
      const [order] = await db
        .insert(warGameOrders)
        .values({
          seasonId: season.id,
          userId: user.id,
          orderType,
          sourceTerritoryId: sourceTerritoryId || null,
          targetTerritoryId: targetTerritoryId || null,
          targetUserId: targetUserId || null,
          troopsCommitted: troopsCommitted || 0,
        })
        .returning();
      
      // Process the order immediately
      const result = await warGameEngine.processOrder(order.id);
      
      // Get updated order with result
      const [processedOrder] = await db
        .select()
        .from(warGameOrders)
        .where(eq(warGameOrders.id, order.id));
      
      res.json({
        order: processedOrder,
        result,
      });
    } catch (error) {
      console.error("Error creating order:", error);
      next(error);
    }
  });
  
  // Get order history for current season
  app.get("/api/war-game/orders", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      
      const orders = await db
        .select()
        .from(warGameOrders)
        .where(
          and(
            eq(warGameOrders.seasonId, season.id),
            eq(warGameOrders.userId, user.id)
          )
        )
        .orderBy(desc(warGameOrders.createdAt))
        .limit(50);
      
      res.json(orders);
    } catch (error) {
      console.error("Error fetching orders:", error);
      next(error);
    }
  });
  
  // Get leaderboard for current season
  app.get("/api/war-game/leaderboard", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      const leaderboard = await warGameEngine.getSeasonLeaderboard(season.id);
      res.json(leaderboard);
    } catch (error) {
      console.error("Error fetching leaderboard:", error);
      next(error);
    }
  });
  
  // Get battle history for current season
  app.get("/api/war-game/battles", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      const battles = await warGameEngine.getBattleHistory(season.id, 50);
      res.json(battles);
    } catch (error) {
      console.error("Error fetching battle history:", error);
      next(error);
    }
  });
  
  // Get resource awards history
  app.get("/api/war-game/resource-awards", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      
      const awards = await db
        .select()
        .from(warGameResourceAwards)
        .where(
          and(
            eq(warGameResourceAwards.seasonId, season.id),
            eq(warGameResourceAwards.userId, user.id)
          )
        )
        .orderBy(desc(warGameResourceAwards.createdAt))
        .limit(50);
      
      res.json(awards);
    } catch (error) {
      console.error("Error fetching resource awards:", error);
      next(error);
    }
  });
  
  // Get game configuration (public)
  app.get("/api/war-game/config", requireAuth, async (req, res, next) => {
    try {
      res.json(warGameEngine.WAR_GAME_CONFIG);
    } catch (error) {
      console.error("Error fetching game config:", error);
      next(error);
    }
  });

  // Check if user has claimed any territory (for showing announcement popup)
  app.get("/api/war-game/has-territory", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.json({ hasTerritories: false });
      }
      
      // Get current season
      const season = await warGameEngine.getOrCreateCurrentSeason(user.companyId);
      
      // Check if user owns any territories
      const ownedTerritories = await db
        .select()
        .from(warGameTerritoryOwnership)
        .where(
          and(
            eq(warGameTerritoryOwnership.seasonId, season.id),
            eq(warGameTerritoryOwnership.ownerId, user.id)
          )
        )
        .limit(1);
      
      res.json({ hasTerritories: ownedTerritories.length > 0 });
    } catch (error) {
      console.error("Error checking territory ownership:", error);
      res.json({ hasTerritories: false });
    }
  });

  // =============================================
  // STOCK MARKET GAME
  // =============================================

  // Get user's stock portfolio
  app.get("/api/stock-market/portfolio", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const portfolio = await storage.getStockPortfolioWithHoldings(user.id, user.companyId);
      const transactions = await storage.getStockTransactions(portfolio.id, 20);
      
      res.json({ ...portfolio, recentTransactions: transactions });
    } catch (error) {
      console.error("Error fetching stock portfolio:", error);
      next(error);
    }
  });

  // Get stock quote - uses Twelve Data for Canadian stocks, Finnhub for US stocks
  app.get("/api/stock-market/quote/:symbol", requireAuth, async (req, res, next) => {
    try {
      const { symbol } = req.params;
      let upperSymbol = symbol.toUpperCase();
      const isCanadian = upperSymbol.includes('.TO') || upperSymbol.includes('.V') || 
                         upperSymbol.includes('.TRV') || upperSymbol.includes('.TRT');
      const isCrypto = upperSymbol.startsWith('CRYPTO:');
      
      if (isCanadian || isCrypto) {
        // Use Alpha Vantage for Canadian stocks and crypto
        const alphaVantageKey = process.env.ALPHA_VANTAGE_API_KEY;
        if (!alphaVantageKey) {
          return res.status(503).json({ error: "Alpha Vantage API key not configured" });
        }
        
        let apiUrl: string;
        let assetType: string;
        
        if (isCrypto) {
          // Crypto format: CRYPTO:BTC -> get BTC quote
          const cryptoSymbol = upperSymbol.replace('CRYPTO:', '');
          apiUrl = `https://www.alphavantage.co/query?function=CURRENCY_EXCHANGE_RATE&from_currency=${cryptoSymbol}&to_currency=USD&apikey=${alphaVantageKey}`;
          assetType = 'crypto';
        } else {
          // Normalize Canadian symbol - extract base and add proper suffix
          // SHL.TRV.TO or SHL.TRT -> SHL.TO
          const parts = upperSymbol.split('.');
          const baseSymbol = parts[0];
          const endsWithV = upperSymbol.endsWith('.V');
          upperSymbol = endsWithV ? `${baseSymbol}.V` : `${baseSymbol}.TO`;
          console.log('[Quote] Normalized Canadian symbol:', symbol, '->', upperSymbol);
          
          apiUrl = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${upperSymbol}&apikey=${alphaVantageKey}`;
          assetType = 'canadian';
        }
        
        const response = await fetch(apiUrl);
        
        if (!response.ok) {
          return res.status(response.status).json({ error: `Failed to fetch ${assetType} quote` });
        }
        
        const data = await response.json();
        console.log('[AlphaVantage] Quote response for', upperSymbol, ':', JSON.stringify(data));
        
        if (data['Error Message'] || data['Note'] || data['Information']) {
          return res.status(400).json({ error: data['Error Message'] || data['Note'] || data['Information'] || "API limit reached" });
        }
        
        if (isCrypto) {
          const rate = data['Realtime Currency Exchange Rate'];
          if (!rate) {
            return res.status(400).json({ error: "Unable to fetch crypto quote" });
          }
          res.json({
            c: parseFloat(rate['5. Exchange Rate']) || 0,
            h: 0, l: 0, o: 0, pc: 0, d: 0, dp: 0,
            t: Math.floor(Date.now() / 1000),
            profile: {
              name: rate['2. From_Currency Name'] || upperSymbol,
              exchange: 'Crypto',
              currency: 'USD'
            }
          });
        } else {
          const quote = data['Global Quote'];
          if (!quote || Object.keys(quote).length === 0) {
            return res.status(400).json({ error: "Unable to fetch Canadian stock quote" });
          }
          const price = parseFloat(quote['05. price']) || 0;
          const prevClose = parseFloat(quote['08. previous close']) || 0;
          const change = parseFloat(quote['09. change']) || 0;
          const changePercent = parseFloat(quote['10. change percent']?.replace('%', '')) || 0;
          
          res.json({
            c: price,
            h: parseFloat(quote['03. high']) || 0,
            l: parseFloat(quote['04. low']) || 0,
            o: parseFloat(quote['02. open']) || 0,
            pc: prevClose,
            d: change,
            dp: changePercent,
            t: Math.floor(Date.now() / 1000),
            profile: {
              name: quote['01. symbol'] || upperSymbol,
              exchange: upperSymbol.includes('.V') ? 'TSXV' : 'TSX',
              currency: 'CAD'
            }
          });
        }
      } else {
        // Use Finnhub for US stocks
        const finnhubApiKey = process.env.FINNHUB_API_KEY;
        
        if (!finnhubApiKey) {
          return res.status(503).json({ error: "Finnhub API key not configured" });
        }
        
        const response = await fetch(
          `https://finnhub.io/api/v1/quote?symbol=${upperSymbol}&token=${finnhubApiKey}`
        );
        
        if (!response.ok) {
          return res.status(response.status).json({ error: "Failed to fetch quote" });
        }
        
        const quote = await response.json();
        
        // Also fetch company profile for name
        const profileResponse = await fetch(
          `https://finnhub.io/api/v1/stock/profile2?symbol=${upperSymbol}&token=${finnhubApiKey}`
        );
        
        let profile = {};
        if (profileResponse.ok) {
          profile = await profileResponse.json();
        }
        
        res.json({ ...quote, profile });
      }
    } catch (error) {
      console.error("Error fetching stock quote:", error);
      next(error);
    }
  });

  // Batch fetch stock quotes for multiple symbols (for holdings display)
  app.post("/api/stock-market/batch-quotes", requireAuth, async (req, res, next) => {
    try {
      const { symbols } = req.body;
      if (!symbols || !Array.isArray(symbols) || symbols.length === 0) {
        return res.status(400).json({ error: "symbols array is required" });
      }
      
      const finnhubApiKey = process.env.FINNHUB_API_KEY;
      const alphaVantageKey = process.env.ALPHA_VANTAGE_API_KEY;
      
      if (!finnhubApiKey) {
        return res.status(503).json({ error: "Finnhub API key not configured" });
      }
      
      // Limit to 20 symbols to avoid API abuse
      const limitedSymbols = symbols.slice(0, 20);
      
      const quotes: Record<string, { c: number; d: number; dp: number }> = {};
      
      // Fetch quotes in parallel with rate limiting
      await Promise.all(
        limitedSymbols.map(async (symbol: string) => {
          try {
            const upperSymbol = symbol.toUpperCase();
            const isCanadian = upperSymbol.includes('.TO') || upperSymbol.includes('.V');
            const isCrypto = upperSymbol.startsWith('CRYPTO:');
            
            if (isCrypto && alphaVantageKey) {
              const cryptoSymbol = upperSymbol.replace('CRYPTO:', '');
              const response = await fetch(
                `https://www.alphavantage.co/query?function=CURRENCY_EXCHANGE_RATE&from_currency=${cryptoSymbol}&to_currency=USD&apikey=${alphaVantageKey}`
              );
              if (response.ok) {
                const data = await response.json();
                const rate = data['Realtime Currency Exchange Rate'];
                if (rate) {
                  quotes[upperSymbol] = {
                    c: parseFloat(rate['5. Exchange Rate']) || 0,
                    d: 0,
                    dp: 0
                  };
                }
              }
            } else if (isCanadian && alphaVantageKey) {
              const parts = upperSymbol.split('.');
              const baseSymbol = parts[0];
              const normalizedSymbol = upperSymbol.endsWith('.V') ? `${baseSymbol}.V` : `${baseSymbol}.TO`;
              
              const response = await fetch(
                `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${normalizedSymbol}&apikey=${alphaVantageKey}`
              );
              if (response.ok) {
                const data = await response.json();
                const quote = data['Global Quote'];
                if (quote && Object.keys(quote).length > 0) {
                  quotes[upperSymbol] = {
                    c: parseFloat(quote['05. price']) || 0,
                    d: parseFloat(quote['09. change']) || 0,
                    dp: parseFloat(quote['10. change percent']?.replace('%', '')) || 0
                  };
                }
              }
            } else {
              // US stocks via Finnhub
              const response = await fetch(
                `https://finnhub.io/api/v1/quote?symbol=${upperSymbol}&token=${finnhubApiKey}`
              );
              if (response.ok) {
                const data = await response.json();
                if (data.c !== undefined && data.c > 0) {
                  quotes[upperSymbol] = {
                    c: data.c,
                    d: data.d || 0,
                    dp: data.dp || 0
                  };
                }
              }
            }
          } catch (err) {
            console.error(`Error fetching quote for ${symbol}:`, err);
          }
        })
      );
      
      res.json({ quotes });
    } catch (error) {
      console.error("Error fetching batch quotes:", error);
      next(error);
    }
  });

  // Search stocks - Finnhub for US, Alpha Vantage for Canadian, plus crypto
  app.get("/api/stock-market/search", requireAuth, async (req, res, next) => {
    try {
      const { q } = req.query;
      const finnhubApiKey = process.env.FINNHUB_API_KEY;
      const alphaVantageKey = process.env.ALPHA_VANTAGE_API_KEY;
      
      if (!finnhubApiKey) {
        return res.status(503).json({ error: "Finnhub API key not configured" });
      }
      
      if (!q || typeof q !== 'string') {
        return res.status(400).json({ error: "Query parameter 'q' is required" });
      }
      
      const query = q.toLowerCase();
      
      // Popular cryptocurrencies to show when searching
      const cryptoList = [
        { symbol: 'CRYPTO:BTC', displaySymbol: 'BTC', description: 'Bitcoin', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:ETH', displaySymbol: 'ETH', description: 'Ethereum', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:SOL', displaySymbol: 'SOL', description: 'Solana', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:XRP', displaySymbol: 'XRP', description: 'Ripple', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:DOGE', displaySymbol: 'DOGE', description: 'Dogecoin', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:ADA', displaySymbol: 'ADA', description: 'Cardano', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:AVAX', displaySymbol: 'AVAX', description: 'Avalanche', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:DOT', displaySymbol: 'DOT', description: 'Polkadot', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:MATIC', displaySymbol: 'MATIC', description: 'Polygon', type: 'Crypto', exchange: 'Crypto' },
        { symbol: 'CRYPTO:LINK', displaySymbol: 'LINK', description: 'Chainlink', type: 'Crypto', exchange: 'Crypto' },
      ];
      
      // Filter crypto by search query
      const matchingCrypto = cryptoList.filter(c => 
        c.displaySymbol.toLowerCase().includes(query) || 
        c.description.toLowerCase().includes(query)
      ).slice(0, 3);
      
      // Fetch US stocks from Finnhub and Canadian from Alpha Vantage in parallel
      const [finnhubResponse, alphaVantageResponse] = await Promise.all([
        fetch(`https://finnhub.io/api/v1/search?q=${encodeURIComponent(q)}&token=${finnhubApiKey}`),
        alphaVantageKey 
          ? fetch(`https://www.alphavantage.co/query?function=SYMBOL_SEARCH&keywords=${encodeURIComponent(q)}&apikey=${alphaVantageKey}`)
          : Promise.resolve(null)
      ]);
      
      let usStocks: any[] = [];
      let canadianStocks: any[] = [];
      
      // Process Finnhub results (US stocks + Canadian stocks)
      if (finnhubResponse.ok) {
        const results = await finnhubResponse.json();
        const allFinnhubResults = results.result || [];
        
        // US stocks: no dot in symbol
        usStocks = allFinnhubResults.filter((item: any) => {
          const symbol = item.displaySymbol || item.symbol || '';
          return !symbol.includes('.');
        }).slice(0, 10);
        
        // Canadian stocks from Finnhub: .V (TSX Venture) or .TO (TSX) or .NE (NEO)
        const finnhubCanadian = allFinnhubResults.filter((item: any) => {
          const symbol = (item.displaySymbol || item.symbol || '').toUpperCase();
          return symbol.endsWith('.V') || symbol.endsWith('.TO') || symbol.endsWith('.NE');
        }).map((item: any) => {
          const symbol = (item.symbol || '').toUpperCase();
          const isVenture = symbol.endsWith('.V');
          const isNeo = symbol.endsWith('.NE');
          return {
            symbol: symbol,
            displaySymbol: item.displaySymbol || symbol,
            description: item.description || symbol,
            type: item.type || 'Stock',
            exchange: isVenture ? 'TSXV' : (isNeo ? 'NEO' : 'TSX')
          };
        }).slice(0, 5);
        
        // Merge Canadian stocks from Finnhub into canadianStocks
        canadianStocks = [...finnhubCanadian, ...canadianStocks];
      } else {
        return res.status(finnhubResponse.status).json({ error: "Failed to search stocks" });
      }
      
      // Process Alpha Vantage results (Canadian stocks)
      if (alphaVantageResponse && alphaVantageResponse.ok) {
        const results = await alphaVantageResponse.json();
        if (results.bestMatches && Array.isArray(results.bestMatches)) {
          canadianStocks = results.bestMatches
            .filter((item: any) => {
              const region = item['4. region'] || '';
              return region === 'Canada' || region.includes('Toronto');
            })
            .map((item: any) => {
              let symbol = (item['1. symbol'] || '').toUpperCase();
              // Normalize Canadian symbols - Alpha Vantage returns formats like:
              // SHL.TRV, SHLD.TRT -> should become SHL.TO, SHLD.TO
              // Also handles: SHL.TRV.TO -> SHL.TO, XXX.YYY.V -> XXX.V
              
              // First, extract the base symbol (everything before the first dot)
              const parts = symbol.split('.');
              const baseSymbol = parts[0];
              
              // Check if it ends with .TO or .V already
              const endsWithTO = symbol.endsWith('.TO');
              const endsWithV = symbol.endsWith('.V');
              
              // If there are multiple dots (like SHL.TRV or SHL.TRV.TO), use just the base
              if (parts.length >= 2) {
                if (endsWithV) {
                  symbol = `${baseSymbol}.V`;
                } else {
                  symbol = `${baseSymbol}.TO`;
                }
              } else if (!endsWithTO && !endsWithV) {
                // Single part symbol - add .TO
                symbol = `${baseSymbol}.TO`;
              }
              
              console.log('[Search] Normalized:', item['1. symbol'], '->', symbol);
              const isVenture = symbol.endsWith('.V');
              return {
                symbol: symbol,
                displaySymbol: symbol,
                description: item['2. name'] || symbol,
                type: item['3. type'] || 'Stock',
                exchange: isVenture ? 'TSXV' : 'TSX'
              };
            })
            .slice(0, 5);
        }
      }
      
      // Combine results: crypto first, then US stocks, then Canadian
      const combined = [...matchingCrypto, ...usStocks, ...canadianStocks].slice(0, 20);
      
      res.json({ results: combined });
    } catch (error) {
      console.error("Error searching stocks:", error);
      next(error);
    }
  });

  // Buy stock
  app.post("/api/stock-market/buy", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const { symbol, quantity, pricePerShare, companyName } = req.body;
      
      if (!symbol || !quantity || !pricePerShare) {
        return res.status(400).json({ error: "Symbol, quantity, and pricePerShare are required" });
      }
      
      if (quantity <= 0 || pricePerShare <= 0) {
        return res.status(400).json({ error: "Quantity and price must be positive" });
      }
      
      const totalCost = quantity * pricePerShare;
      const portfolio = await storage.getOrCreateStockPortfolio(user.id, user.companyId);
      
      if (portfolio.cashBalance < totalCost) {
        return res.status(400).json({ 
          error: "Insufficient funds", 
          available: portfolio.cashBalance,
          required: totalCost
        });
      }
      
      // Update cash balance
      const newCashBalance = portfolio.cashBalance - totalCost;
      
      // Check if already have this stock
      const existingHolding = await storage.getStockHolding(portfolio.id, symbol);
      
      if (existingHolding) {
        // Calculate new average cost
        const totalShares = existingHolding.quantity + quantity;
        const totalInvested = (existingHolding.averageCost * existingHolding.quantity) + totalCost;
        const newAverageCost = totalInvested / totalShares;
        
        await storage.updateStockHolding(existingHolding.id, {
          quantity: totalShares,
          averageCost: newAverageCost,
          currentPrice: pricePerShare,
          lastPriceUpdate: new Date(),
        });
      } else {
        // Create new holding
        await storage.createStockHolding({
          portfolioId: portfolio.id,
          symbol: symbol.toUpperCase(),
          companyName,
          quantity,
          averageCost: pricePerShare,
          currentPrice: pricePerShare,
          lastPriceUpdate: new Date(),
        });
      }
      
      // Record transaction
      await storage.createStockTransaction({
        portfolioId: portfolio.id,
        symbol: symbol.toUpperCase(),
        companyName,
        transactionType: 'buy',
        quantity,
        pricePerShare,
        totalAmount: totalCost,
      });
      
      // Update portfolio
      await storage.updateStockPortfolio(portfolio.id, {
        cashBalance: newCashBalance,
      });
      
      // Recalculate total value
      const updatedPortfolio = await storage.getStockPortfolioWithHoldings(user.id, user.companyId);
      const holdingsValue = (updatedPortfolio.holdings || []).reduce((sum: number, h: any) => 
        sum + (h.currentPrice || h.averageCost) * h.quantity, 0
      );
      await storage.updateStockPortfolio(portfolio.id, {
        totalValue: newCashBalance + holdingsValue,
      });
      
      res.json({ 
        success: true, 
        message: `Bought ${quantity} shares of ${symbol.toUpperCase()} at $${pricePerShare.toFixed(2)}` 
      });
    } catch (error) {
      console.error("Error buying stock:", error);
      next(error);
    }
  });

  // Sell stock
  app.post("/api/stock-market/sell", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const { symbol, quantity, pricePerShare, companyName } = req.body;
      
      if (!symbol || !quantity || !pricePerShare) {
        return res.status(400).json({ error: "Symbol, quantity, and pricePerShare are required" });
      }
      
      if (quantity <= 0 || pricePerShare <= 0) {
        return res.status(400).json({ error: "Quantity and price must be positive" });
      }
      
      const portfolio = await storage.getOrCreateStockPortfolio(user.id, user.companyId);
      const holding = await storage.getStockHolding(portfolio.id, symbol);
      
      if (!holding || holding.quantity < quantity) {
        return res.status(400).json({ 
          error: "Insufficient shares", 
          available: holding?.quantity || 0,
          requested: quantity
        });
      }
      
      const totalProceeds = quantity * pricePerShare;
      const newCashBalance = portfolio.cashBalance + totalProceeds;
      const remainingShares = holding.quantity - quantity;
      
      if (remainingShares === 0) {
        // Delete the holding entirely
        await storage.deleteStockHolding(holding.id);
      } else {
        // Update remaining shares
        await storage.updateStockHolding(holding.id, {
          quantity: remainingShares,
          currentPrice: pricePerShare,
          lastPriceUpdate: new Date(),
        });
      }
      
      // Record transaction
      await storage.createStockTransaction({
        portfolioId: portfolio.id,
        symbol: symbol.toUpperCase(),
        companyName,
        transactionType: 'sell',
        quantity,
        pricePerShare,
        totalAmount: totalProceeds,
      });
      
      // Update portfolio cash
      await storage.updateStockPortfolio(portfolio.id, {
        cashBalance: newCashBalance,
      });
      
      // Recalculate total value
      const updatedPortfolio = await storage.getStockPortfolioWithHoldings(user.id, user.companyId);
      const holdingsValue = (updatedPortfolio.holdings || []).reduce((sum: number, h: any) => 
        sum + (h.currentPrice || h.averageCost) * h.quantity, 0
      );
      await storage.updateStockPortfolio(portfolio.id, {
        totalValue: newCashBalance + holdingsValue,
      });
      
      res.json({ 
        success: true, 
        message: `Sold ${quantity} shares of ${symbol.toUpperCase()} at $${pricePerShare.toFixed(2)}` 
      });
    } catch (error) {
      console.error("Error selling stock:", error);
      next(error);
    }
  });

  // Get leaderboard
  app.get("/api/stock-market/leaderboard", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const leaderboard = await storage.getStockLeaderboard(user.companyId);
      res.json(leaderboard);
    } catch (error) {
      console.error("Error fetching leaderboard:", error);
      next(error);
    }
  });

  // Update portfolio total value with current prices (server-validated)
  app.patch("/api/stock-market/portfolio/update-value", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const { prices } = req.body;
      if (!prices || typeof prices !== 'object') {
        return res.status(400).json({ error: "Prices object required" });
      }
      
      const portfolio = await storage.getStockPortfolioWithHoldings(user.id, user.companyId);
      if (!portfolio) {
        return res.status(404).json({ error: "Portfolio not found" });
      }
      
      // Update holding prices and compute total value server-side
      let holdingsValue = 0;
      for (const holding of portfolio.holdings || []) {
        const price = prices[holding.symbol];
        if (typeof price === 'number' && price > 0) {
          // Update the holding's current price
          await storage.updateStockHolding(holding.id, { currentPrice: price });
          holdingsValue += price * holding.quantity;
        } else {
          holdingsValue += (holding.currentPrice || holding.averageCost) * holding.quantity;
        }
      }
      
      const totalValue = portfolio.cashBalance + holdingsValue;
      await storage.updateStockPortfolio(portfolio.id, { totalValue });
      res.json({ success: true, totalValue });
    } catch (error) {
      console.error("Error updating portfolio value:", error);
      next(error);
    }
  });

  // Get transaction history
  app.get("/api/stock-market/transactions", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const portfolio = await storage.getStockPortfolio(user.id, user.companyId);
      if (!portfolio) {
        return res.json([]);
      }
      
      const limit = parseInt(req.query.limit as string) || 50;
      const transactions = await storage.getStockTransactions(portfolio.id, limit);
      res.json(transactions);
    } catch (error) {
      console.error("Error fetching transactions:", error);
      next(error);
    }
  });

  // =============================================
  // TEAM TALK RECORDINGS
  // =============================================
  
  // Get all Team Talk recordings for the company
  app.get("/api/team-talk-recordings", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const recordings = await storage.getTeamTalkRecordings(user.companyId);
      res.json(recordings);
    } catch (error) {
      console.error("Error fetching Team Talk recordings:", error);
      next(error);
    }
  });
  
  // Get a single Team Talk recording
  app.get("/api/team-talk-recordings/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const recording = await storage.getTeamTalkRecording(id);
      
      if (!recording) {
        return res.status(404).json({ error: "Recording not found" });
      }
      
      res.json(recording);
    } catch (error) {
      console.error("Error fetching Team Talk recording:", error);
      next(error);
    }
  });
  
  // Create a new Team Talk recording
  app.post("/api/team-talk-recordings", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const { title, description, recordingType, fileUrl, durationSeconds, fileSize, thumbnailUrl, status, mentionedUserIds } = req.body;
      
      // Filter and validate mentioned user IDs to only include users in the same company
      let validatedMentionedUserIds: string[] | undefined = undefined;
      if (mentionedUserIds && Array.isArray(mentionedUserIds) && mentionedUserIds.length > 0) {
        const companyUsers = await storage.getUsersByCompany(user.companyId);
        const companyUserIds = new Set(companyUsers.map(u => u.id));
        validatedMentionedUserIds = [...new Set(mentionedUserIds)].filter(id => companyUserIds.has(id));
        if (validatedMentionedUserIds.length === 0) {
          validatedMentionedUserIds = undefined;
        }
      }
      
      const recording = await storage.createTeamTalkRecording({
        companyId: user.companyId,
        creatorId: user.id,
        title: title || `Recording ${new Date().toLocaleDateString()}`,
        description,
        recordingType,
        fileUrl,
        durationSeconds,
        fileSize,
        thumbnailUrl,
        status: status || "processing",
        mentionedUserIds: validatedMentionedUserIds
      });
      
      res.status(201).json(recording);
    } catch (error) {
      console.error("Error creating Team Talk recording:", error);
      next(error);
    }
  });
  
  // Update a Team Talk recording
  app.patch("/api/team-talk-recordings/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      const updates = req.body;
      
      const recording = await storage.getTeamTalkRecording(id);
      if (!recording) {
        return res.status(404).json({ error: "Recording not found" });
      }
      
      // Must be same company and either creator or company admin
      if (recording.companyId !== user.companyId) {
        return res.status(403).json({ error: "Not authorized to update this recording" });
      }
      if (recording.creatorId !== user.id && user.role !== "company_admin") {
        return res.status(403).json({ error: "Not authorized to update this recording" });
      }
      
      // Filter and validate mentioned user IDs to only include users in the same company
      if (updates.mentionedUserIds && Array.isArray(updates.mentionedUserIds)) {
        if (updates.mentionedUserIds.length > 0 && user.companyId) {
          const companyUsers = await storage.getUsersByCompany(user.companyId);
          const companyUserIds = new Set(companyUsers.map(u => u.id));
          updates.mentionedUserIds = [...new Set(updates.mentionedUserIds)].filter(id => companyUserIds.has(id));
          if (updates.mentionedUserIds.length === 0) {
            updates.mentionedUserIds = null;
          }
        } else {
          updates.mentionedUserIds = null;
        }
      }
      
      const updatedRecording = await storage.updateTeamTalkRecording(id, updates);
      res.json(updatedRecording);
    } catch (error) {
      console.error("Error updating Team Talk recording:", error);
      next(error);
    }
  });
  
  // Delete a Team Talk recording
  app.delete("/api/team-talk-recordings/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      const recording = await storage.getTeamTalkRecording(id);
      if (!recording) {
        return res.status(404).json({ error: "Recording not found" });
      }
      
      // Only creator or company admin can delete
      if (recording.creatorId !== user.id && user.role !== "company_admin") {
        return res.status(403).json({ error: "Not authorized to delete this recording" });
      }
      
      await storage.deleteTeamTalkRecording(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting Team Talk recording:", error);
      next(error);
    }
  });
  
  // Get upload URL for Team Talk recording
  app.post("/api/team-talk-recordings/upload-url", requireAuth, async (req, res, next) => {
    try {
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      console.error("Error getting Team Talk upload URL:", error);
      next(error);
    }
  });
  
  // Finalize Team Talk recording upload (set file URL and status)
  app.post("/api/team-talk-recordings/:id/finalize", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const { fileUrl, durationSeconds, fileSize } = req.body;
      const user = req.user as User;
      
      const recording = await storage.getTeamTalkRecording(id);
      if (!recording) {
        return res.status(404).json({ error: "Recording not found" });
      }
      
      if (recording.creatorId !== user.id) {
        return res.status(403).json({ error: "Not authorized to update this recording" });
      }
      
      // Set ACL policy for the uploaded file to make it accessible
      try {
        const objectStorageService = new ObjectStorageService();
        await objectStorageService.trySetObjectEntityAclPolicy(fileUrl, {
          "entity": "allUsers",
          "role": "READER"
        });
      } catch (aclError) {
        console.error("Error setting ACL policy:", aclError);
        // Continue anyway - file might still be accessible
      }
      
      const updatedRecording = await storage.updateTeamTalkRecording(id, {
        fileUrl,
        durationSeconds,
        fileSize,
        status: "ready"
      });
      
      // Notify the creator that their video is ready
      const sanitizedTitle = recording.title.replace(/[<>]/g, '');
      
      // Create in-app notification
      try {
        await storage.createNotification({
          userId: recording.creatorId,
          type: "team_talk_ready",
          title: "Your Team Talk video is ready",
          message: `"${sanitizedTitle}" has finished processing and is now available to view.`,
          relatedEntityId: id,
          relatedEntityType: "team_talk_recording",
          read: false,
        });
        console.log(`📹 Notified user ${recording.creatorId} that Team Talk "${sanitizedTitle}" is ready`);
      } catch (notifyError) {
        console.error("Error creating Team Talk ready notification:", notifyError);
      }
      
      // Send email notification (separate try-catch so it still runs if in-app fails)
      try {
        const creator = await storage.getUser(recording.creatorId);
        if (creator?.email && creator.emailNotificationsEnabled !== false) {
          const { sendEmail } = await import("./email");
          await sendEmail({
            to: creator.email,
            subject: "Your Team Talk video is ready",
            html: `
              <p>Hi ${creator.name || 'there'},</p>
              <p>Your Team Talk video <strong>"${sanitizedTitle}"</strong> has finished processing and is now available to view.</p>
              <p>Log in to DayZero.TEAM to watch and share it with your team.</p>
            `,
            text: `Hi ${creator.name || 'there'},\n\nYour Team Talk video "${sanitizedTitle}" has finished processing and is now available to view.\n\nLog in to DayZero.TEAM to watch and share it with your team.`
          });
          console.log(`📧 Sent Team Talk ready email to ${creator.email}`);
        }
      } catch (emailError) {
        console.error("Error sending Team Talk ready email:", emailError);
      }
      
      // Notify mentioned users that they were tagged in a video
      if (recording.mentionedUserIds && recording.mentionedUserIds.length > 0) {
        const creator = await storage.getUser(recording.creatorId);
        const creatorName = creator?.name || "A team member";
        
        // Re-validate mentioned user IDs against company membership for security
        const companyUsers = await storage.getUsersByCompany(recording.companyId);
        const validCompanyUserIds = new Set(companyUsers.map(u => u.id));
        const validMentionedUserIds = recording.mentionedUserIds.filter(id => validCompanyUserIds.has(id));
        
        for (const mentionedUserId of validMentionedUserIds) {
          // Skip notifying the creator if they tagged themselves
          if (mentionedUserId === recording.creatorId) continue;
          
          // Create in-app notification for mentioned user
          try {
            await storage.createNotification({
              userId: mentionedUserId,
              type: "team_talk_mention",
              title: "You were tagged in a Team Talk video",
              message: `${creatorName} tagged you in "${sanitizedTitle}"`,
              relatedEntityId: id,
              relatedEntityType: "team_talk_recording",
              read: false,
            });
            console.log(`📹 Notified mentioned user ${mentionedUserId} about Team Talk "${sanitizedTitle}"`);
          } catch (notifyError) {
            console.error(`Error creating Team Talk mention notification for user ${mentionedUserId}:`, notifyError);
          }
          
          // Send email notification to mentioned user
          try {
            const mentionedUser = await storage.getUser(mentionedUserId);
            if (mentionedUser?.email && mentionedUser.emailNotificationsEnabled !== false) {
              const { sendEmail } = await import("./email");
              await sendEmail({
                to: mentionedUser.email,
                subject: `${creatorName} tagged you in a Team Talk video`,
                html: `
                  <p>Hi ${mentionedUser.name || 'there'},</p>
                  <p><strong>${creatorName}</strong> tagged you in the Team Talk video <strong>"${sanitizedTitle}"</strong>.</p>
                  <p>Log in to DayZero.TEAM to watch and respond.</p>
                `,
                text: `Hi ${mentionedUser.name || 'there'},\n\n${creatorName} tagged you in the Team Talk video "${sanitizedTitle}".\n\nLog in to DayZero.TEAM to watch and respond.`
              });
              console.log(`📧 Sent Team Talk mention email to ${mentionedUser.email}`);
            }
          } catch (emailError) {
            console.error(`Error sending Team Talk mention email to user ${mentionedUserId}:`, emailError);
          }
        }
      }
      
      res.json(updatedRecording);
    } catch (error) {
      console.error("Error finalizing Team Talk recording:", error);
      next(error);
    }
  });
  
  // Serve Team Talk video file (proxies from object storage)
  app.get("/api/team-talk-recordings/:id/video", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      const recording = await storage.getTeamTalkRecording(id);
      if (!recording) {
        return res.status(404).json({ error: "Recording not found" });
      }
      if (recording.companyId !== user.companyId) {
        return res.status(403).json({ error: "Not authorized to view this recording" });
      }
      if (!recording.fileUrl || recording.status !== "ready") {
        return res.status(404).json({ error: "Video not available" });
      }
      
      // Parse the GCS URL to get bucket name and object path
      // URL format: https://storage.googleapis.com/bucket-name/path/to/file
      const urlParts = new URL(recording.fileUrl);
      const pathParts = urlParts.pathname.split('/').filter(p => p);
      if (pathParts.length < 2) {
        return res.status(404).json({ error: "Invalid video URL format" });
      }
      
      const bucketName = pathParts[0];
      const objectName = pathParts.slice(1).join('/');
      
      // Use the Replit object storage client (already configured with proper auth)
      const { objectStorageClient } = await import('./objectStorage');
      const bucket = objectStorageClient.bucket(bucketName);
      const file = bucket.file(objectName);
      
      const [exists] = await file.exists();
      if (!exists) {
        return res.status(404).json({ error: "Video file not found in storage" });
      }
      
      // Set appropriate headers for video streaming
      res.setHeader('Content-Type', 'video/webm');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      
      // Stream the file to the response
      const readStream = file.createReadStream();
      readStream.on('error', (err) => {
        console.error("Error streaming video:", err);
        if (!res.headersSent) {
          res.status(500).json({ error: "Error streaming video" });
        }
      });
      readStream.pipe(res);
    } catch (error) {
      console.error("Error serving Team Talk video:", error);
      next(error);
    }
  });
  
  // Get comments for a Team Talk recording
  app.get("/api/team-talk-recordings/:id/comments", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      // Verify recording exists and user has access (same company)
      const recording = await storage.getTeamTalkRecording(id);
      if (!recording) {
        return res.status(404).json({ error: "Recording not found" });
      }
      if (recording.companyId !== user.companyId) {
        return res.status(403).json({ error: "Not authorized to view this recording" });
      }
      
      const comments = await storage.getTeamTalkComments(id);
      res.json(comments);
    } catch (error) {
      console.error("Error fetching Team Talk comments:", error);
      next(error);
    }
  });
  
  // Create a comment on a Team Talk recording
  app.post("/api/team-talk-recordings/:id/comments", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      // Verify recording exists and user has access (same company)
      const recording = await storage.getTeamTalkRecording(id);
      if (!recording) {
        return res.status(404).json({ error: "Recording not found" });
      }
      if (recording.companyId !== user.companyId) {
        return res.status(403).json({ error: "Not authorized to comment on this recording" });
      }
      
      // Define client-side input schema (excludes server-managed fields)
      const clientCommentSchema = z.object({
        commentType: z.enum(["text", "video"]).default("text"),
        content: z.string().optional().nullable(),
        videoUrl: z.string().optional().nullable(),
        videoDurationSeconds: z.number().int().optional().nullable(),
        timestampSeconds: z.number().int().min(0).default(0),
        mentionedUserIds: z.array(z.string()).optional().default([])
      }).refine(data => {
        if (data.commentType === "text") {
          return data.content && data.content.trim().length > 0;
        }
        if (data.commentType === "video") {
          return !!data.videoUrl;
        }
        return true;
      }, {
        message: "Text comments require content, video comments require videoUrl"
      });
      
      const parseResult = clientCommentSchema.safeParse(req.body);
      
      if (!parseResult.success) {
        return res.status(400).json({ error: parseResult.error.issues[0]?.message || "Invalid request data" });
      }
      
      // Merge validated client data with server-side fields
      const comment = await storage.createTeamTalkComment({
        recordingId: id,
        userId: user.id,
        commentType: parseResult.data.commentType,
        content: parseResult.data.content ?? null,
        videoUrl: parseResult.data.videoUrl ?? null,
        videoDurationSeconds: parseResult.data.videoDurationSeconds ?? null,
        timestampSeconds: parseResult.data.timestampSeconds
      });
      
      // Process mentions for both text and video comments
      // Track mentioned user IDs to avoid duplicate notifications to creator
      const allMentionedUserIds: string[] = [];
      const validatedMentionedUsers: Map<string, User> = new Map(); // Cache for validated users
      
      // Get frontend-provided mentions (from UI mention chips)
      const frontendMentionedUserIds = parseResult.data.mentionedUserIds || [];
      
      // For text comments, also parse @mentions from the content
      let parsedMentionedUserIds: string[] = [];
      let mentionedTeamNames: string[] = [];
      
      if (parseResult.data.commentType === "text" && parseResult.data.content) {
        const parsed = await parseMentionsToUserIds(
          parseResult.data.content,
          user.companyId
        );
        parsedMentionedUserIds = parsed.mentionedUserIds;
        mentionedTeamNames = parsed.mentionedTeamNames;
        
        if (mentionedTeamNames.length > 0) {
          console.log(`📢 Team mentions resolved in Team Talk comment: ${mentionedTeamNames.join(', ')}`);
        }
      }
      
      // Merge frontend mentions with parsed mentions (deduplicated)
      const combinedMentions = [...new Set([...frontendMentionedUserIds, ...parsedMentionedUserIds])];
      
      // SECURITY: Filter to only include users in the same company
      for (const mentionedId of combinedMentions) {
        const mentionedUser = await storage.getUser(mentionedId);
        if (mentionedUser && mentionedUser.companyId === user.companyId) {
          if (!allMentionedUserIds.includes(mentionedId)) {
            allMentionedUserIds.push(mentionedId);
            validatedMentionedUsers.set(mentionedId, mentionedUser); // Cache for later use
          }
        }
      }
      
      // Send notifications to mentioned users (works for both text and video comments)
      for (const mentionedUserId of allMentionedUserIds) {
        if (mentionedUserId !== user.id) { // Don't notify self
          try {
            // Create in-app notification
            await storage.createNotification({
              userId: mentionedUserId,
              type: "team_talk_mention",
              title: "You were mentioned in a Team Talk comment",
              message: `${user.name} mentioned you in a comment on "${recording.title}"`,
              relatedEntityId: id,
              relatedEntityType: "team_talk_recording",
              metadata: {
                recordingId: id,
                commentId: comment.id,
                commenterId: user.id
              }
            });
            
            // Use cached user data for email notification
            const mentionedUser = validatedMentionedUsers.get(mentionedUserId);
            if (mentionedUser?.email && mentionedUser.emailNotificationsEnabled) {
              const baseUrl = process.env.REPLIT_DEV_DOMAIN 
                ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
                : process.env.REPLIT_DOMAINS?.split(',')[0] 
                  ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}`
                  : 'https://dayzero.team';
              const videoUrl = `${baseUrl}/team-talk`;
              
              await sendTeamTalkCommentEmail({
                recipientEmail: mentionedUser.email,
                recipientName: mentionedUser.name,
                commenterName: user.name,
                videoTitle: recording.title,
                commentContent: parseResult.data.commentType === 'text' 
                  ? (parseResult.data.content || 'Video response') 
                  : 'Video response',
                timestampFormatted: `${Math.floor((parseResult.data.timestampSeconds || 0) / 60)}:${((parseResult.data.timestampSeconds || 0) % 60).toString().padStart(2, '0')}`,
                videoUrl
              });
            }
          } catch (mentionError) {
            console.error("Error sending Team Talk mention notification:", mentionError);
          }
        }
      }
      
      // Notify the video creator when someone comments (unless they commented on their own video)
      // Skip if creator was already notified via mention to avoid duplicate notifications
      const creatorWasMentioned = recording.createdById && allMentionedUserIds.includes(recording.createdById);
      if (recording.createdById && recording.createdById !== user.id && !creatorWasMentioned) {
        // Format timestamp for display (MM:SS)
        const timestampSeconds = parseResult.data.timestampSeconds || 0;
        const minutes = Math.floor(timestampSeconds / 60);
        const seconds = timestampSeconds % 60;
        const timestampFormatted = `${minutes}:${seconds.toString().padStart(2, '0')}`;
        
        // Get video creator info for email
        const videoCreator = await storage.getUser(recording.createdById);
        
        // Create in-app notification
        try {
          await storage.createNotification({
            userId: recording.createdById,
            type: "team_talk_comment",
            title: "New comment on your Team Talk video",
            message: `${user.name} commented on your video "${recording.title}"`,
            relatedEntityId: id,
            relatedEntityType: "team_talk_recording",
            metadata: { 
              recordingId: id, 
              commentId: comment.id,
              commenterId: user.id,
              timestampSeconds: timestampSeconds
            }
          });
        } catch (notificationError) {
          console.error("Error creating Team Talk comment notification:", notificationError);
        }
        
        // Send email notification
        if (videoCreator?.email) {
          try {
            const baseUrl = process.env.REPLIT_DEV_DOMAIN 
              ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
              : process.env.REPLIT_DOMAINS?.split(',')[0] 
                ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}`
                : 'https://dayzero.team';
            const videoUrl = `${baseUrl}/team-talk`;
            
            await sendTeamTalkCommentEmail({
              recipientEmail: videoCreator.email,
              recipientName: videoCreator.name,
              commenterName: user.name,
              videoTitle: recording.title,
              commentContent: parseResult.data.commentType === 'text' 
                ? (parseResult.data.content || 'Video comment') 
                : 'Video response',
              timestampFormatted,
              videoUrl
            });
          } catch (emailError) {
            console.error("Error sending Team Talk comment email:", emailError);
          }
        }
      }
      
      res.json(comment);
    } catch (error) {
      console.error("Error creating Team Talk comment:", error);
      next(error);
    }
  });
  
  // Delete a comment
  app.delete("/api/team-talk-comments/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      // Get comment and verify ownership
      const comment = await storage.getTeamTalkComment(id);
      if (!comment) {
        return res.status(404).json({ error: "Comment not found" });
      }
      
      // Verify the comment's recording belongs to user's company
      const recording = await storage.getTeamTalkRecording(comment.recordingId);
      if (!recording || recording.companyId !== user.companyId) {
        return res.status(403).json({ error: "Not authorized to delete this comment" });
      }
      
      // Only the comment author or company admin can delete
      if (comment.userId !== user.id && user.role !== "company_admin") {
        return res.status(403).json({ error: "Not authorized to delete this comment" });
      }
      
      await storage.deleteTeamTalkComment(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting Team Talk comment:", error);
      next(error);
    }
  });
  
  // Get upload URL for video comment
  app.post("/api/team-talk-comments/upload-url", requireAuth, async (req, res, next) => {
    try {
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      console.error("Error getting comment upload URL:", error);
      next(error);
    }
  });
  
  // ==================== CRM ACCOUNTS ====================
  
  // Get all accounts for company (filtered by team)
  app.get("/api/accounts", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const teamId = req.query.teamId as string | undefined;
      
      // If teamId provided, verify user has access to that team
      if (teamId) {
        const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, teamId);
        if (!teamMembership) {
          return res.status(403).json({ error: "Access denied: not a member of this team" });
        }
      }
      
      console.log(`[Accounts API] Fetching accounts for companyId: ${user.companyId}, teamId: ${teamId || 'all'}`);
      const accountsList = await storage.getAccounts(user.companyId, teamId);
      console.log(`[Accounts API] Found ${accountsList.length} accounts`);
      res.json(accountsList);
    } catch (error) {
      console.error("Error getting accounts:", error);
      next(error);
    }
  });
  
  // Get accounts by owner (my accounts) - filtered by user's accessible teams
  app.get("/api/accounts/my", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      // Get user's teams to filter accounts by accessible teams
      const userTeams = await storage.getUserTeams(user.id, user.companyId);
      const teamIds = userTeams.map(t => t.id);
      const myAccounts = await storage.getAccountsByOwner(user.id, user.companyId, teamIds.length > 0 ? teamIds : undefined);
      res.json(myAccounts);
    } catch (error) {
      console.error("Error getting my accounts:", error);
      next(error);
    }
  });
  
  // Get owner summary (for capacity/totals view)
  app.get("/api/accounts/owner-summary", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const teamId = req.query.teamId as string | undefined;
      
      if (teamId) {
        const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, teamId);
        if (!teamMembership) {
          return res.status(403).json({ error: "Access denied: not a member of this team" });
        }
      }
      
      const summary = await storage.getAccountOwnerSummary(user.companyId, teamId);
      res.json(summary);
    } catch (error) {
      console.error("Error getting account owner summary:", error);
      next(error);
    }
  });
  
  // Get capacity summary
  app.get("/api/accounts/capacity", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const teamId = req.query.teamId as string | undefined;
      
      if (teamId) {
        const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, teamId);
        if (!teamMembership) {
          return res.status(403).json({ error: "Access denied: not a member of this team" });
        }
      }
      
      const capacity = await storage.getAccountCapacitySummary(user.companyId, teamId);
      res.json(capacity);
    } catch (error) {
      console.error("Error getting account capacity summary:", error);
      next(error);
    }
  });
  
  // Get single account
  app.get("/api/accounts/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      const account = await storage.getAccount(id);
      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      // Verify company access
      if (account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      res.json(account);
    } catch (error) {
      console.error("Error getting account:", error);
      next(error);
    }
  });
  
  // Create account
  app.post("/api/accounts", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { name, teamId, status, tier, healthScore, capacityWeight, revenue, annualValue, pipelineAmount, website, email, industry, description, tags, assignOwner } = req.body;
      
      if (!name?.trim()) {
        return res.status(400).json({ error: "Account name is required" });
      }
      
      if (!teamId) {
        return res.status(400).json({ error: "Team is required for creating an account" });
      }
      
      // Verify user has access to the team
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      // Verify team belongs to user's company
      const team = await storage.getTeam(teamId);
      if (!team || team.companyId !== user.companyId) {
        return res.status(403).json({ error: "Invalid team" });
      }
      
      const account = await storage.createAccount({
        companyId: user.companyId,
        teamId,
        name: name.trim(),
        status: status || 'active',
        tier: tier || 'smb',
        healthScore: healthScore ?? 100,
        capacityWeight: capacityWeight ?? 1,
        revenue: revenue ?? 0,
        annualValue: annualValue ?? 0,
        pipelineAmount: pipelineAmount ?? 0,
        website: website?.trim() || null,
        email: email?.trim() || null,
        industry: industry?.trim() || null,
        description: description?.trim() || null,
        tags: tags || [],
      });
      
      // If assignOwner is true, automatically assign the creator as owner
      if (assignOwner !== false) {
        await storage.createAccountAssignment({
          accountId: account.id,
          userId: user.id,
          role: 'owner',
          isPrimary: true,
          capacityContribution: capacityWeight ?? 1,
        });
      }
      
      res.status(201).json(account);
    } catch (error) {
      console.error("Error creating account:", error);
      next(error);
    }
  });
  
  // Update account
  app.patch("/api/accounts/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      const updates = req.body;
      
      const account = await storage.getAccount(id);
      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      if (account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify user has access to the account's current team
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      // Handle team reassignment if requested
      if (updates.teamId && updates.teamId !== account.teamId) {
        // Verify destination team exists and belongs to same company
        const destTeam = await storage.getTeam(updates.teamId);
        if (!destTeam || destTeam.companyId !== user.companyId) {
          return res.status(400).json({ error: "Invalid destination team" });
        }
        
        // Verify user has access to destination team
        const destTeamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, updates.teamId);
        if (!destTeamMembership) {
          return res.status(403).json({ error: "Access denied: not a member of destination team" });
        }
        
        // Get current assignments and remove those whose users aren't in the new team
        const assignments = await storage.getAccountAssignments(id);
        const removedAssignments: string[] = [];
        for (const assignment of assignments) {
          const userInDestTeam = await storage.getTeamMembershipByUserAndTeam(assignment.userId, updates.teamId);
          if (!userInDestTeam) {
            await storage.deleteAccountAssignment(assignment.id);
            removedAssignments.push(assignment.user?.name || assignment.userId);
          }
        }
        
        // Log removed assignments for debugging
        if (removedAssignments.length > 0) {
          console.log(`Removed ${removedAssignments.length} assignments when moving account ${id} to team ${updates.teamId}`);
        }
      }
      
      const updatedAccount = await storage.updateAccount(id, updates);
      res.json(updatedAccount);
    } catch (error) {
      console.error("Error updating account:", error);
      next(error);
    }
  });
  
  // Delete account
  app.delete("/api/accounts/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      const account = await storage.getAccount(id);
      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      if (account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify user has access to the account's team
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      await storage.deleteAccount(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting account:", error);
      next(error);
    }
  });
  
  // ==================== ACCOUNT ASSIGNMENTS ====================
  
  // Get account assignments
  app.get("/api/accounts/:id/assignments", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      const account = await storage.getAccount(id);
      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      if (account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      const assignments = await storage.getAccountAssignments(id);
      res.json(assignments);
    } catch (error) {
      console.error("Error getting account assignments:", error);
      next(error);
    }
  });
  
  // Add account assignment
  app.post("/api/accounts/:id/assignments", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      const { userId, role, isPrimary, capacityContribution } = req.body;
      
      const account = await storage.getAccount(id);
      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      if (account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      // Verify assigned user belongs to same company
      const assignedUser = await storage.getUser(userId);
      if (!assignedUser || assignedUser.companyId !== user.companyId) {
        return res.status(400).json({ error: "Invalid user" });
      }
      
      // Verify assigned user is also a member of this team
      const assignedUserTeamMembership = await storage.getTeamMembershipByUserAndTeam(userId, account.teamId);
      if (!assignedUserTeamMembership) {
        return res.status(400).json({ error: "User must be a member of this team to be assigned" });
      }
      
      const assignment = await storage.createAccountAssignment({
        accountId: id,
        userId,
        role: role || 'collaborator',
        isPrimary: isPrimary || false,
        capacityContribution: capacityContribution ?? 1,
      });
      
      res.status(201).json(assignment);
    } catch (error) {
      console.error("Error creating account assignment:", error);
      next(error);
    }
  });
  
  // Update account assignment
  app.patch("/api/account-assignments/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      const updates = req.body;
      
      // Get the assignment to verify company access
      const assignments = await db.select({
        assignment: accountAssignments,
        account: accounts
      })
      .from(accountAssignments)
      .innerJoin(accounts, eq(accountAssignments.accountId, accounts.id))
      .where(eq(accountAssignments.id, id));
      
      if (assignments.length === 0) {
        return res.status(404).json({ error: "Assignment not found" });
      }
      
      if (assignments[0].account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, assignments[0].account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      const assignment = await storage.updateAccountAssignment(id, updates);
      res.json(assignment);
    } catch (error) {
      console.error("Error updating account assignment:", error);
      next(error);
    }
  });
  
  // Delete account assignment
  app.delete("/api/account-assignments/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      // Get the assignment to verify company access
      const assignments = await db.select({
        assignment: accountAssignments,
        account: accounts
      })
      .from(accountAssignments)
      .innerJoin(accounts, eq(accountAssignments.accountId, accounts.id))
      .where(eq(accountAssignments.id, id));
      
      if (assignments.length === 0) {
        return res.status(404).json({ error: "Assignment not found" });
      }
      
      if (assignments[0].account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, assignments[0].account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      await storage.deleteAccountAssignment(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting account assignment:", error);
      next(error);
    }
  });
  
  // ==================== ACCOUNT NOTES ====================
  
  // Get account notes
  app.get("/api/accounts/:id/notes", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      const account = await storage.getAccount(id);
      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      if (account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      const notes = await storage.getAccountNotes(id);
      res.json(notes);
    } catch (error) {
      console.error("Error getting account notes:", error);
      next(error);
    }
  });
  
  // Create account note
  app.post("/api/accounts/:id/notes", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      const { content, visibility, isPinned } = req.body;
      
      const account = await storage.getAccount(id);
      if (!account) {
        return res.status(404).json({ error: "Account not found" });
      }
      
      if (account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      if (!content?.trim()) {
        return res.status(400).json({ error: "Note content is required" });
      }
      
      const note = await storage.createAccountNote({
        accountId: id,
        authorId: user.id,
        content: content.trim(),
        visibility: visibility || 'team',
        isPinned: isPinned || false,
      });
      
      res.status(201).json(note);
    } catch (error) {
      console.error("Error creating account note:", error);
      next(error);
    }
  });
  
  // Update account note
  app.patch("/api/account-notes/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      const updates = req.body;
      
      // Get the note to verify ownership and company access
      const notes = await db.select({
        note: accountNotes,
        account: accounts
      })
      .from(accountNotes)
      .innerJoin(accounts, eq(accountNotes.accountId, accounts.id))
      .where(eq(accountNotes.id, id));
      
      if (notes.length === 0) {
        return res.status(404).json({ error: "Note not found" });
      }
      
      // Must be in same company
      if (notes[0].account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, notes[0].account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      // Only note author can edit their own note
      if (notes[0].note.authorId !== user.id && user.role !== "company_admin") {
        return res.status(403).json({ error: "You can only edit your own notes" });
      }
      
      const note = await storage.updateAccountNote(id, updates);
      res.json(note);
    } catch (error) {
      console.error("Error updating account note:", error);
      next(error);
    }
  });
  
  // Delete account note
  app.delete("/api/account-notes/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      // Get the note to verify ownership and company access
      const notes = await db.select({
        note: accountNotes,
        account: accounts
      })
      .from(accountNotes)
      .innerJoin(accounts, eq(accountNotes.accountId, accounts.id))
      .where(eq(accountNotes.id, id));
      
      if (notes.length === 0) {
        return res.status(404).json({ error: "Note not found" });
      }
      
      // Must be in same company
      if (notes[0].account.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Verify team membership
      const teamMembership = await storage.getTeamMembershipByUserAndTeam(user.id, notes[0].account.teamId);
      if (!teamMembership) {
        return res.status(403).json({ error: "Access denied: not a member of this team" });
      }
      
      // Only note author or company admin can delete
      if (notes[0].note.authorId !== user.id && user.role !== "company_admin") {
        return res.status(403).json({ error: "You can only delete your own notes" });
      }
      
      await storage.deleteAccountNote(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting account note:", error);
      next(error);
    }
  });
  
  // ==================== ACCOUNT CUSTOM STATUSES ====================
  
  // Get account custom statuses for company
  app.get("/api/account-statuses", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      // Initialize default statuses if none exist
      const statuses = await storage.initializeDefaultAccountStatuses(user.companyId);
      res.json(statuses);
    } catch (error) {
      console.error("Error fetching account statuses:", error);
      next(error);
    }
  });
  
  // Create account custom status
  app.post("/api/account-statuses", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      if (!user.companyId) {
        return res.status(400).json({ error: "User must belong to a company" });
      }
      
      const { name, label, color, sortOrder, isDefault } = req.body;
      
      if (!name || !label) {
        return res.status(400).json({ error: "Name and label are required" });
      }
      
      const status = await storage.createAccountCustomStatus({
        companyId: user.companyId,
        name: name.toLowerCase().replace(/\s+/g, '_'),
        label,
        color: color || "gray",
        sortOrder: sortOrder ?? 0,
        isDefault: isDefault ?? false,
      });
      
      res.status(201).json(status);
    } catch (error) {
      console.error("Error creating account status:", error);
      next(error);
    }
  });
  
  // Update account custom status
  app.patch("/api/account-statuses/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      const updates = req.body;
      
      const status = await storage.getAccountCustomStatus(id);
      if (!status) {
        return res.status(404).json({ error: "Status not found" });
      }
      
      if (status.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // If updating name, ensure it's lowercase with underscores
      if (updates.name) {
        updates.name = updates.name.toLowerCase().replace(/\s+/g, '_');
      }
      
      const updatedStatus = await storage.updateAccountCustomStatus(id, updates);
      res.json(updatedStatus);
    } catch (error) {
      console.error("Error updating account status:", error);
      next(error);
    }
  });
  
  // Delete account custom status
  app.delete("/api/account-statuses/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = req.user as User;
      
      const status = await storage.getAccountCustomStatus(id);
      if (!status) {
        return res.status(404).json({ error: "Status not found" });
      }
      
      if (status.companyId !== user.companyId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      await storage.deleteAccountCustomStatus(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting account status:", error);
      next(error);
    }
  });
  
  // ==================== PIPEFY INTEGRATION ROUTES ====================
  
  // Get Pipefy connection status
  app.get("/api/pipefy/connection", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const connection = await storage.getPipefyConnection(user.companyId);
      
      if (!connection) {
        return res.json({ connected: false });
      }
      
      res.json({
        connected: connection.isConnected,
        selectedPipeId: connection.selectedPipeId,
        selectedPipeName: connection.selectedPipeName,
        selectedTeamId: connection.selectedTeamId,
        lastSyncAt: connection.lastSyncAt,
      });
    } catch (error) {
      console.error("Error getting Pipefy connection:", error);
      next(error);
    }
  });
  
  // Connect Pipefy (save API token)
  app.post("/api/pipefy/connect", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { apiToken } = req.body;
      
      if (!apiToken) {
        return res.status(400).json({ error: "API token is required" });
      }
      
      // Import the Pipefy service to test the connection
      const { PipefyService } = await import('./pipefy-service');
      const pipefyService = new PipefyService(apiToken);
      
      // Test the connection
      const testResult = await pipefyService.testConnection();
      if (!testResult.success) {
        // Provide a friendlier error message for common issues
        let errorMessage = testResult.error || "Invalid API token";
        if (errorMessage.includes('401')) {
          errorMessage = "Invalid API token. Please check that your Pipefy Personal Access Token is correct and has not expired.";
        }
        return res.status(400).json({ error: errorMessage });
      }
      
      // Encrypt and store the token
      const encryptedToken = PipefyService.encryptApiToken(apiToken);
      
      // Check if connection already exists
      const existingConnection = await storage.getPipefyConnection(user.companyId);
      
      if (existingConnection) {
        await storage.updatePipefyConnection(user.companyId, {
          encryptedApiToken: encryptedToken,
          isConnected: true,
        });
      } else {
        await storage.createPipefyConnection({
          companyId: user.companyId,
          encryptedApiToken: encryptedToken,
          isConnected: true,
        });
      }
      
      res.json({ 
        success: true, 
        user: testResult.user,
        message: "Pipefy connected successfully" 
      });
    } catch (error) {
      console.error("Error connecting Pipefy:", error);
      next(error);
    }
  });
  
  // Disconnect Pipefy
  app.delete("/api/pipefy/connection", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      await storage.deletePipefyConnection(user.companyId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error disconnecting Pipefy:", error);
      next(error);
    }
  });
  
  // Reset Pipefy integration - clears synced accounts and disconnects (for testing)
  app.post("/api/pipefy/reset", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      
      // Get connection info
      const connection = await storage.getPipefyConnection(user.companyId);
      
      let deletedAccounts = 0;
      
      // Get ALL teams in the company to search for Pipefy-synced accounts across all teams
      const companyTeams = await storage.getTeamsByCompany(user.companyId);
      
      // Delete all accounts that were synced from Pipefy (have both pipefyCardId AND pipefyPipeId set) across ALL teams
      // This double-check ensures we only delete accounts definitively created by Pipefy sync
      for (const team of companyTeams) {
        const accounts = await storage.getAccounts(user.companyId, team.id);
        for (const account of accounts) {
          // Only delete accounts that have BOTH pipefyCardId AND pipefyPipeId (definitively from Pipefy sync)
          if (account.pipefyCardId && account.pipefyPipeId) {
            // deleteAccount cascades to related records (assignments, notes, activities via DB constraints)
            await storage.deleteAccount(account.id);
            deletedAccounts++;
          }
        }
      }
      
      // Delete field mappings
      if (connection) {
        await storage.deletePipefyFieldMappingsByConnection(connection.id);
      }
      
      // Delete connection
      await storage.deletePipefyConnection(user.companyId);
      
      res.json({ 
        success: true,
        deletedAccounts,
        message: `Reset complete: ${deletedAccounts} synced accounts deleted, connection disconnected`
      });
    } catch (error) {
      console.error("Error resetting Pipefy integration:", error);
      next(error);
    }
  });
  
  // List available pipes
  app.get("/api/pipefy/pipes", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const connection = await storage.getPipefyConnection(user.companyId);
      
      if (!connection || !connection.isConnected) {
        return res.status(400).json({ error: "Pipefy not connected" });
      }
      
      const { PipefyService } = await import('./pipefy-service');
      const pipefyService = PipefyService.fromEncryptedToken(connection.encryptedApiToken);
      
      const pipes = await pipefyService.listPipes();
      res.json(pipes);
    } catch (error) {
      console.error("Error listing Pipefy pipes:", error);
      next(error);
    }
  });
  
  // Select a pipe and team for syncing
  app.post("/api/pipefy/select-pipe", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { pipeId, pipeName, teamId } = req.body;
      
      if (!pipeId || !teamId) {
        return res.status(400).json({ error: "Pipe ID and Team ID are required" });
      }
      
      const connection = await storage.getPipefyConnection(user.companyId);
      if (!connection || !connection.isConnected) {
        return res.status(400).json({ error: "Pipefy not connected" });
      }
      
      await storage.updatePipefyConnection(user.companyId, {
        selectedPipeId: pipeId,
        selectedPipeName: pipeName || pipeId,
        selectedTeamId: teamId,
      });
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error selecting Pipefy pipe:", error);
      next(error);
    }
  });
  
  // Get cards from selected pipe
  app.get("/api/pipefy/cards", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const connection = await storage.getPipefyConnection(user.companyId);
      
      if (!connection || !connection.isConnected) {
        return res.status(400).json({ error: "Pipefy not connected" });
      }
      
      if (!connection.selectedPipeId) {
        return res.status(400).json({ error: "No pipe selected" });
      }
      
      const { PipefyService } = await import('./pipefy-service');
      const pipefyService = PipefyService.fromEncryptedToken(connection.encryptedApiToken);
      
      const cards = await pipefyService.getPipeCards(connection.selectedPipeId);
      res.json(cards);
    } catch (error) {
      console.error("Error fetching Pipefy cards:", error);
      next(error);
    }
  });
  
  // Sync cards from Pipefy to accounts
  app.post("/api/pipefy/sync", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const connection = await storage.getPipefyConnection(user.companyId);
      
      if (!connection || !connection.isConnected) {
        return res.status(400).json({ error: "Pipefy not connected" });
      }
      
      if (!connection.selectedPipeId || !connection.selectedTeamId) {
        return res.status(400).json({ error: "No pipe or team selected" });
      }
      
      const { PipefyService } = await import('./pipefy-service');
      const pipefyService = PipefyService.fromEncryptedToken(connection.encryptedApiToken);
      
      const cards = await pipefyService.getPipeCards(connection.selectedPipeId);
      
      // Efficiently look up existing accounts by their Pipefy card IDs only
      const cardIds = cards.map(c => c.id);
      const existingPipefyAccounts = await storage.getAccountsByPipefyCardIds(connection.selectedPipeId, cardIds);
      const existingAccountsByCardId = new Map(existingPipefyAccounts.map(a => [a.pipefyCardId, a]));
      
      // Get field mappings for this connection
      const fieldMappings = await storage.getPipefyFieldMappings(connection.id);
      console.log(`[Pipefy Sync] Field mappings:`, fieldMappings.map(m => ({
        pipefyField: m.pipefyFieldLabel,
        targetType: m.targetType,
        specialType: m.specialMappingType
      })));
      
      // Get company users for Account Manager matching (only fetch if we have special mappings)
      const hasAccountManagerMapping = fieldMappings.some(
        m => m.targetType === 'special' && m.specialMappingType === 'accountManager'
      );
      console.log(`[Pipefy Sync] Has Account Manager mapping: ${hasAccountManagerMapping}`);
      const companyUsers = hasAccountManagerMapping 
        ? await storage.getCompanyUsers(user.companyId)
        : [];
      
      // Standard CRM account fields that can be mapped
      const standardFields = ['name', 'description', 'revenue', 'annualValue', 'website', 'email', 'industry', 'healthScore'];
      
      let created = 0;
      let updated = 0;
      
      for (const card of cards) {
        // Build account data from field mappings
        const accountData: Record<string, any> = {
          companyId: user.companyId,
          teamId: connection.selectedTeamId,
          name: card.title, // Default to card title
          pipefyCardId: card.id,
          pipefyPipeId: connection.selectedPipeId,
        };
        
        // Custom field values to save
        const customFieldValues: Array<{ definitionId: string; value: any }> = [];
        
        // Account Manager user ID (for creating owner assignment)
        let accountManagerUserId: string | null = null;
        
        // Apply field mappings
        for (const mapping of fieldMappings) {
          // Find the matching field value from the card
          const cardField = card.fields?.find(f => f.name === mapping.pipefyFieldLabel);
          const fieldValue = cardField?.value;
          
          if (fieldValue !== undefined && fieldValue !== null) {
            if (mapping.targetType === 'standard' && mapping.standardFieldName) {
              // Map to standard CRM field
              if (standardFields.includes(mapping.standardFieldName)) {
                // Convert value to appropriate type
                if (mapping.standardFieldName === 'revenue' || 
                    mapping.standardFieldName === 'annualValue' || 
                    mapping.standardFieldName === 'healthScore') {
                  const numValue = parseFloat(String(fieldValue).replace(/[^0-9.-]/g, ''));
                  if (!isNaN(numValue)) {
                    accountData[mapping.standardFieldName] = numValue;
                  }
                } else {
                  accountData[mapping.standardFieldName] = fieldValue;
                }
              }
            } else if (mapping.targetType === 'custom' && mapping.customFieldDefinitionId) {
              // Store for custom field value
              customFieldValues.push({
                definitionId: mapping.customFieldDefinitionId,
                value: fieldValue,
              });
            } else if (mapping.targetType === 'special' && mapping.specialMappingType === 'accountManager') {
              // Match Pipefy value to a Day Zero user by email or name
              // Pipefy returns assignee fields as JSON arrays like ["Name"], so we need to parse them
              let rawValue = String(fieldValue).trim();
              let parsedValue = rawValue;
              
              // Try to parse as JSON array and extract first element
              if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
                try {
                  const parsed = JSON.parse(rawValue);
                  if (Array.isArray(parsed) && parsed.length > 0) {
                    parsedValue = String(parsed[0]).trim();
                  }
                } catch (e) {
                  // Not valid JSON, use as-is
                }
              }
              
              const valueStr = parsedValue.toLowerCase();
              console.log(`[Pipefy Sync] Account Manager mapping - Pipefy value: "${fieldValue}" -> parsed: "${parsedValue}" -> normalized: "${valueStr}"`);
              
              // Try email match first (more unique)
              let matchedUser = companyUsers.find(u => 
                u.email && u.email.toLowerCase() === valueStr
              );
              
              // If no email match, try name match
              if (!matchedUser) {
                const nameMatches = companyUsers.filter(u => 
                  u.name && u.name.toLowerCase() === valueStr
                );
                // Only use name match if there's exactly one match (avoid ambiguity)
                if (nameMatches.length === 1) {
                  matchedUser = nameMatches[0];
                }
              }
              
              // Track matched user for owner assignment
              if (matchedUser) {
                accountManagerUserId = matchedUser.id;
                console.log(`[Pipefy Sync] Matched user: ${matchedUser.name} (${matchedUser.id})`);
              } else {
                console.log(`[Pipefy Sync] No matching user found for: "${valueStr}". Available users: ${companyUsers.map(u => u.name).join(', ')}`);
              }
            }
          }
        }
        
        // If no mappings exist, fall back to legacy behavior
        if (fieldMappings.length === 0) {
          accountData.description = card.fields?.map(f => `${f.name}: ${f.value || 'N/A'}`).join('\n') || '';
        }
        
        // Check if account already exists for this card
        const existingAccount = existingAccountsByCardId.get(card.id);
        
        let accountId: string;
        
        if (existingAccount) {
          // Update existing account (don't overwrite pipefyCardId/pipefyPipeId)
          const { companyId: _, teamId: __, pipefyCardId: ___, pipefyPipeId: ____, ...updateData } = accountData;
          await storage.updateAccount(existingAccount.id, updateData);
          accountId = existingAccount.id;
          updated++;
        } else {
          // Create new account
          const newAccount = await storage.createAccount(accountData);
          accountId = newAccount.id;
          created++;
        }
        
        // Save custom field values
        for (const cfv of customFieldValues) {
          await storage.upsertAccountFieldValue(accountId, cfv.definitionId, cfv.value);
        }
        
        // Create/update owner assignment if we matched an Account Manager
        if (accountManagerUserId) {
          // Check existing assignments for this account
          const existingAssignments = await storage.getAccountAssignments(accountId);
          const existingUserAssignment = existingAssignments.find(a => a.userId === accountManagerUserId);
          
          // Demote any existing owners who are not the matched user (ensure single owner)
          for (const assignment of existingAssignments) {
            if (assignment.role === 'owner' && assignment.userId !== accountManagerUserId) {
              await storage.updateAccountAssignment(assignment.id, { role: 'collaborator' });
            }
          }
          
          if (!existingUserAssignment) {
            // Create new owner assignment
            await storage.createAccountAssignment({
              accountId,
              userId: accountManagerUserId,
              role: 'owner',
            });
          } else if (existingUserAssignment.role !== 'owner') {
            // Update existing assignment to owner role
            await storage.updateAccountAssignment(existingUserAssignment.id, { role: 'owner' });
          }
        }
      }
      
      // Update last sync time
      await storage.updatePipefyConnection(user.companyId, {
        lastSyncAt: new Date(),
      });
      
      res.json({ 
        success: true, 
        created, 
        updated, 
        total: cards.length,
        message: `Synced ${cards.length} cards (${created} created, ${updated} updated)` 
      });
    } catch (error) {
      console.error("Error syncing Pipefy cards:", error);
      next(error);
    }
  });

  // Get fields for a Pipefy pipe
  app.get("/api/pipefy/pipe-fields", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const pipeId = req.query.pipeId as string;
      
      if (!pipeId) {
        return res.status(400).json({ error: "pipeId is required" });
      }
      
      const connection = await storage.getPipefyConnection(user.companyId);
      if (!connection || !connection.isConnected) {
        return res.status(400).json({ error: "Pipefy not connected" });
      }
      
      const { PipefyService } = await import('./pipefy-service');
      const pipefyService = PipefyService.fromEncryptedToken(connection.encryptedApiToken);
      
      const fields = await pipefyService.getPipeFields(pipeId);
      res.json(fields);
    } catch (error) {
      console.error("Error fetching Pipefy pipe fields:", error);
      next(error);
    }
  });

  // Get field mappings for the current connection
  app.get("/api/pipefy/field-mappings", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const connection = await storage.getPipefyConnection(user.companyId);
      
      if (!connection) {
        return res.json([]);
      }
      
      const mappings = await storage.getPipefyFieldMappings(connection.id);
      res.json(mappings);
    } catch (error) {
      console.error("Error fetching Pipefy field mappings:", error);
      next(error);
    }
  });

  // Save field mappings (bulk upsert - replaces all mappings for the connection)
  app.post("/api/pipefy/field-mappings", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { mappings } = req.body as { 
        mappings: Array<{
          pipefyFieldId: string;
          pipefyFieldLabel: string;
          pipefyFieldType?: string;
          targetType: 'standard' | 'custom' | 'special';
          standardFieldName?: string;
          customFieldDefinitionId?: string;
          specialMappingType?: 'accountManager';
        }> 
      };
      
      if (!Array.isArray(mappings)) {
        return res.status(400).json({ error: "mappings must be an array" });
      }
      
      const connection = await storage.getPipefyConnection(user.companyId);
      if (!connection) {
        return res.status(400).json({ error: "Pipefy not connected" });
      }
      
      // Delete existing mappings for this connection
      await storage.deletePipefyFieldMappingsByConnection(connection.id);
      
      // Create new mappings
      const savedMappings = [];
      for (const mapping of mappings) {
        const saved = await storage.createPipefyFieldMapping({
          connectionId: connection.id,
          pipefyFieldId: mapping.pipefyFieldId,
          pipefyFieldLabel: mapping.pipefyFieldLabel,
          pipefyFieldType: mapping.pipefyFieldType,
          targetType: mapping.targetType,
          standardFieldName: mapping.standardFieldName,
          customFieldDefinitionId: mapping.customFieldDefinitionId,
          specialMappingType: mapping.specialMappingType,
        });
        savedMappings.push(saved);
      }
      
      res.json(savedMappings);
    } catch (error) {
      console.error("Error saving Pipefy field mappings:", error);
      next(error);
    }
  });

  // Delete a single field mapping
  app.delete("/api/pipefy/field-mappings/:id", requireAuth, async (req, res, next) => {
    try {
      await storage.deletePipefyFieldMapping(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting Pipefy field mapping:", error);
      next(error);
    }
  });

  // Get custom account field definitions for the company
  app.get("/api/account-field-definitions", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const definitions = await storage.getAccountFieldDefinitions(user.companyId);
      res.json(definitions);
    } catch (error) {
      console.error("Error fetching account field definitions:", error);
      next(error);
    }
  });

  // Create a custom account field definition
  app.post("/api/account-field-definitions", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { fieldKey, label, dataType, enumOptions, isRequired } = req.body;
      
      if (!fieldKey || !label || !dataType) {
        return res.status(400).json({ error: "fieldKey, label, and dataType are required" });
      }
      
      const definition = await storage.createAccountFieldDefinition({
        companyId: user.companyId,
        fieldKey,
        label,
        dataType,
        enumOptions: enumOptions || [],
        isRequired: isRequired || false,
        createdBy: user.id,
      });
      
      res.json(definition);
    } catch (error) {
      console.error("Error creating account field definition:", error);
      next(error);
    }
  });

  // Update a custom account field definition
  app.patch("/api/account-field-definitions/:id", requireAuth, async (req, res, next) => {
    try {
      const { label, enumOptions, isRequired } = req.body;
      
      const updated = await storage.updateAccountFieldDefinition(req.params.id, {
        label,
        enumOptions,
        isRequired,
      });
      
      res.json(updated);
    } catch (error) {
      console.error("Error updating account field definition:", error);
      next(error);
    }
  });

  // Delete a custom account field definition
  app.delete("/api/account-field-definitions/:id", requireAuth, async (req, res, next) => {
    try {
      await storage.deleteAccountFieldDefinition(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting account field definition:", error);
      next(error);
    }
  });

  // Get custom field values for an account
  app.get("/api/accounts/:id/field-values", requireAuth, async (req, res, next) => {
    try {
      const values = await storage.getAccountFieldValues(req.params.id);
      res.json(values);
    } catch (error) {
      console.error("Error fetching account field values:", error);
      next(error);
    }
  });

  // ==================== INTERCOM INTEGRATION ROUTES ====================

  // Get Intercom connection status
  app.get("/api/intercom/connection", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const connection = await storage.getIntercomConnection(user.companyId);
      
      if (!connection) {
        return res.json({ connected: false });
      }
      
      res.json({
        connected: connection.isConnected,
        workspaceId: connection.workspaceId,
        workspaceName: connection.workspaceName,
        selectedTeamId: connection.selectedTeamId,
        matchFieldType: connection.matchFieldType,
        matchFieldKey: connection.matchFieldKey,
        lastSyncAt: connection.lastSyncAt,
      });
    } catch (error) {
      console.error("Error getting Intercom connection:", error);
      next(error);
    }
  });

  // Connect Intercom (save access token)
  app.post("/api/intercom/connect", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { accessToken, teamId, matchFieldType, matchFieldKey } = req.body;
      
      if (!accessToken) {
        return res.status(400).json({ error: "Access token is required" });
      }
      
      if (!teamId) {
        return res.status(400).json({ error: "Team ID is required" });
      }
      
      const { IntercomService } = await import('./intercom-service');
      const intercomService = new IntercomService(accessToken);
      
      // Test the connection
      const testResult = await intercomService.testConnection();
      if (!testResult.success) {
        return res.status(400).json({ error: testResult.error || "Invalid access token" });
      }
      
      // Encrypt and store the token
      const encryptedToken = IntercomService.encryptToken(accessToken);
      
      // Check if connection already exists
      const existingConnection = await storage.getIntercomConnection(user.companyId);
      
      if (existingConnection) {
        await storage.updateIntercomConnection(user.companyId, {
          encryptedAccessToken: encryptedToken,
          workspaceId: testResult.workspace?.id,
          workspaceName: testResult.workspace?.name,
          selectedTeamId: teamId,
          matchFieldType: matchFieldType || 'name',
          matchFieldKey: matchFieldKey,
          isConnected: true,
        });
      } else {
        await storage.createIntercomConnection({
          companyId: user.companyId,
          encryptedAccessToken: encryptedToken,
          workspaceId: testResult.workspace?.id,
          workspaceName: testResult.workspace?.name,
          selectedTeamId: teamId,
          matchFieldType: matchFieldType || 'name',
          matchFieldKey: matchFieldKey,
          isConnected: true,
        });
      }
      
      res.json({ 
        success: true, 
        workspace: testResult.workspace,
        message: "Intercom connected successfully" 
      });
    } catch (error) {
      console.error("Error connecting Intercom:", error);
      next(error);
    }
  });

  // Update Intercom connection settings (team, match field)
  app.patch("/api/intercom/connection", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { teamId, matchFieldType, matchFieldKey } = req.body;
      
      const connection = await storage.getIntercomConnection(user.companyId);
      if (!connection) {
        return res.status(400).json({ error: "Intercom not connected" });
      }
      
      const updates: any = {};
      if (teamId !== undefined) updates.selectedTeamId = teamId;
      if (matchFieldType !== undefined) updates.matchFieldType = matchFieldType;
      if (matchFieldKey !== undefined) updates.matchFieldKey = matchFieldKey;
      
      await storage.updateIntercomConnection(user.companyId, updates);
      res.json({ success: true });
    } catch (error) {
      console.error("Error updating Intercom connection:", error);
      next(error);
    }
  });

  // Disconnect Intercom
  app.delete("/api/intercom/connection", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      await storage.deleteIntercomConnection(user.companyId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error disconnecting Intercom:", error);
      next(error);
    }
  });

  // Get Intercom companies preview (for testing/preview)
  app.get("/api/intercom/companies", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const limit = parseInt(req.query.limit as string) || 10;
      
      const connection = await storage.getIntercomConnection(user.companyId);
      if (!connection || !connection.isConnected) {
        return res.status(400).json({ error: "Intercom not connected" });
      }
      
      const { IntercomService } = await import('./intercom-service');
      const intercomService = IntercomService.fromEncryptedToken(connection.encryptedAccessToken);
      
      const companies = await intercomService.getCompanies(limit);
      res.json(companies);
    } catch (error) {
      console.error("Error fetching Intercom companies:", error);
      next(error);
    }
  });

  // Get available Intercom fields for mapping
  app.get("/api/intercom/fields", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const connection = await storage.getIntercomConnection(user.companyId);
      
      if (!connection || !connection.isConnected) {
        return res.status(400).json({ error: "Intercom not connected" });
      }
      
      const { IntercomService } = await import('./intercom-service');
      const intercomService = IntercomService.fromEncryptedToken(connection.encryptedAccessToken);
      
      const fields = await intercomService.getAllFields();
      res.json(fields);
    } catch (error) {
      console.error("Error fetching Intercom fields:", error);
      next(error);
    }
  });

  // Get Intercom field mappings
  app.get("/api/intercom/field-mappings", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const connection = await storage.getIntercomConnection(user.companyId);
      
      if (!connection) {
        return res.json([]);
      }
      
      const mappings = await storage.getIntercomFieldMappings(connection.id);
      res.json(mappings);
    } catch (error) {
      console.error("Error fetching Intercom field mappings:", error);
      next(error);
    }
  });

  // Save Intercom field mappings (replaces all)
  app.post("/api/intercom/field-mappings", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const { mappings } = req.body;
      
      if (!Array.isArray(mappings)) {
        return res.status(400).json({ error: "mappings must be an array" });
      }
      
      const connection = await storage.getIntercomConnection(user.companyId);
      if (!connection) {
        return res.status(400).json({ error: "Intercom not connected" });
      }
      
      // Delete existing mappings for this connection
      await storage.deleteIntercomFieldMappingsByConnection(connection.id);
      
      // Create new mappings
      const savedMappings = [];
      for (const mapping of mappings) {
        const saved = await storage.createIntercomFieldMapping({
          connectionId: connection.id,
          intercomFieldKey: mapping.intercomFieldKey,
          intercomFieldLabel: mapping.intercomFieldLabel,
          intercomFieldType: mapping.intercomFieldType,
          targetType: mapping.targetType,
          standardFieldName: mapping.standardFieldName,
          customFieldDefinitionId: mapping.customFieldDefinitionId,
          specialMappingType: mapping.specialMappingType,
        });
        savedMappings.push(saved);
      }
      
      res.json(savedMappings);
    } catch (error) {
      console.error("Error saving Intercom field mappings:", error);
      next(error);
    }
  });

  // Sync Intercom companies to accounts
  app.post("/api/intercom/sync", requireAuth, async (req, res, next) => {
    try {
      const user = req.user as User;
      const limit = parseInt(req.body.limit) || 100;
      
      const connection = await storage.getIntercomConnection(user.companyId);
      if (!connection || !connection.isConnected) {
        return res.status(400).json({ error: "Intercom not connected" });
      }
      
      if (!connection.selectedTeamId) {
        return res.status(400).json({ error: "No team selected for syncing" });
      }
      
      const { IntercomService } = await import('./intercom-service');
      const intercomService = IntercomService.fromEncryptedToken(connection.encryptedAccessToken);
      
      // Get field mappings
      const fieldMappings = await storage.getIntercomFieldMappings(connection.id);
      
      // Get all custom field definitions for the company
      const fieldDefinitions = await storage.getAccountFieldDefinitions(user.companyId);
      
      // Fetch companies from Intercom
      const companies = await intercomService.getCompanies(limit);
      
      let created = 0;
      let updated = 0;
      let skipped = 0;
      
      for (const company of companies) {
        try {
          // Find existing account based on match field configuration
          let existingAccount = null;
          
          // First try to find by intercomCompanyId (always checked)
          existingAccount = await storage.getAccountByIntercomCompanyId(
            user.companyId, 
            company.id
          );
          
          // If not found by intercomCompanyId, try matching based on configured field
          if (!existingAccount && connection.matchFieldType) {
            if (connection.matchFieldType === 'name' && company.name) {
              existingAccount = await storage.getAccountByNameAndTeam(
                connection.selectedTeamId,
                company.name
              );
            } else if (connection.matchFieldType === 'email') {
              // For email matching, we'd need to get the primary contact email
              // Intercom companies don't have a direct email field, so this would need custom attribute
              const emailValue = connection.matchFieldKey 
                ? intercomService.getFieldValue(company, connection.matchFieldKey)
                : null;
              if (emailValue) {
                existingAccount = await storage.getAccountByEmailAndTeam(
                  connection.selectedTeamId,
                  emailValue
                );
              }
            } else if (connection.matchFieldType === 'custom' && connection.matchFieldKey) {
              // Custom field matching - would need more sophisticated lookup
              // For now, fall back to name matching
              if (company.name) {
                existingAccount = await storage.getAccountByNameAndTeam(
                  connection.selectedTeamId,
                  company.name
                );
              }
            }
          }
          
          // Build account data from field mappings
          const accountData: any = {
            companyId: user.companyId,
            teamId: connection.selectedTeamId,
            name: company.name || `Intercom Company ${company.company_id}`,
            intercomCompanyId: company.id,
          };
          
          const customFieldValues: { definitionId: string; value: any }[] = [];
          
          for (const mapping of fieldMappings) {
            const value = intercomService.getFieldValue(company, mapping.intercomFieldKey);
            if (value === undefined || value === null) continue;
            
            if (mapping.targetType === 'standard' && mapping.standardFieldName) {
              // Map to standard account field
              switch (mapping.standardFieldName) {
                case 'name':
                  accountData.name = value;
                  break;
                case 'website':
                  accountData.website = value;
                  break;
                case 'email':
                  accountData.email = value;
                  break;
                case 'industry':
                  accountData.industry = value;
                  break;
                case 'revenue':
                  accountData.revenue = typeof value === 'number' ? value : parseFloat(value) || 0;
                  break;
                case 'annualValue':
                  accountData.annualValue = typeof value === 'number' ? value : parseFloat(value) || 0;
                  break;
                case 'description':
                  accountData.description = value;
                  break;
              }
            } else if (mapping.targetType === 'custom' && mapping.customFieldDefinitionId) {
              // Map to custom field
              customFieldValues.push({
                definitionId: mapping.customFieldDefinitionId,
                value: value,
              });
            }
          }
          
          if (existingAccount) {
            // Update existing account
            await storage.updateAccount(existingAccount.id, {
              ...accountData,
              id: existingAccount.id, // Keep the same ID
            });
            
            // Update custom field values
            for (const cfv of customFieldValues) {
              await storage.upsertAccountFieldValue(existingAccount.id, cfv.definitionId, cfv.value);
            }
            
            updated++;
          } else {
            // Create new account
            const newAccount = await storage.createAccount(accountData, user.id);
            
            // Create custom field values
            for (const cfv of customFieldValues) {
              await storage.upsertAccountFieldValue(newAccount.id, cfv.definitionId, cfv.value);
            }
            
            created++;
          }
        } catch (companyError) {
          console.error(`Error syncing Intercom company ${company.id}:`, companyError);
          skipped++;
        }
      }
      
      // Update last sync timestamp
      await storage.updateIntercomConnection(user.companyId, {
        lastSyncAt: new Date(),
      });
      
      res.json({
        success: true,
        totalFetched: companies.length,
        created,
        updated,
        skipped,
        message: `Synced ${companies.length} companies: ${created} created, ${updated} updated, ${skipped} skipped`,
      });
    } catch (error) {
      console.error("Error syncing Intercom companies:", error);
      next(error);
    }
  });
  
  return httpServer;
}
