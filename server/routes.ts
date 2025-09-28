import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { webSocketBroadcaster } from "./websocket-broadcaster";
import multer from 'multer';
import { setupAuth } from "./auth";
import { storage } from "./storage";
import { db } from "./db";
import { eq } from "drizzle-orm";
import { insertTeamSchema, insertGoalSchema, insertTodoSchema, insertIssueSchema, insertCompanySchema, insertUserSchema, insertDashboardPreferencesSchema, insertUserWorldClockSchema, insertTimeEntrySchema, insertScorecardSchema, insertScorecardLineItemSchema, insertScorecardEntrySchema, insertHeadlineSchema, insertGoalFileSchema, insertIssueFileSchema, insertOrgChartSeatSchema, insertOrgChartRoleSchema, updateOrgChartSeatSchema, updateOrgChartRoleSchema, insertAIKnowledgeItemSchema, insertAIKnowledgeFileSchema, insertAISettingsSchema, insertAIConversationSchema, insertMeetingTypeSchema, insertMeetingSchema, insertMeetingSessionSchema, insertMeetingAttendeeSchema, insertVisionMapSchema, visionMaps, visionAnnuals, visionQuarterlies, visionAnnualGoalSlots, visionQuarterlyGoalSlots, User } from "@shared/schema";
import { z } from "zod";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import * as QRCode from "qrcode";
import { sendInvitationEmail } from "./email";
import { milestoneReminderScheduler } from "./milestone-reminder-scheduler";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { ObjectPermission } from "./objectAcl";
import OpenAI from "openai";
import { getToolDefinitions, getRealtimeToolDefinitions, executeTool } from "./ai-tools";
import { googleCalendarService } from "./google-calendar-service";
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
      
      // Then check if user is a member of the team
      const userTeams = await storage.getUserTeams(userId);
      return userTeams.some(userTeam => userTeam.id === teamId);
    } catch (error) {
      console.error('Error checking team access:', error);
      return false;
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
      const userId = req.user?.id;
      
      if (teamId === "ALL") {
        // For company admins requesting ALL teams data
        const stats = await storage.getDashboardStatsForAllTeams(userId!);
        res.json(stats);
      } else {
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
      const companies = await storage.getUserCompanies(req.user!.id);
      res.json(companies);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/switch-company", requireAuth, async (req, res, next) => {
    try {
      const { companyId } = req.body;
      const userId = req.user!.id;
      
      // Verify user has access to this company
      const companies = await storage.getUserCompanies(userId);
      const hasAccess = companies.some(company => company.id === companyId);
      
      if (!hasAccess) {
        return res.status(403).json({ message: "Access denied to this company" });
      }
      
      // Update user's current company
      await storage.updateUser(userId, { companyId });
      
      // Get updated user data
      const updatedUser = await storage.getUser(userId);
      res.json(updatedUser);
    } catch (error) {
      next(error);
    }
  });

  // Teams
  app.get("/api/teams", requireAuth, async (req, res, next) => {
    try {
      const teams = await storage.getUserTeams(req.user!.id);
      
      // If user has no teams, create a default private team for them
      if (teams.length === 0) {
        console.log(`Creating default team for user ${req.user!.id} (${req.user!.name})`);
        
        const privateTeam = await storage.createTeam({
          name: `${req.user!.name}'s Private Space`,
          description: `Private workspace for ${req.user!.name}`,
          companyId: req.user!.companyId,
          leaderId: req.user!.id,
        });

        // Add the user to their private team
        await storage.addTeamMember({
          teamId: privateTeam.id,
          userId: req.user!.id,
        });
        
        // Return the newly created team
        const updatedTeams = await storage.getUserTeams(req.user!.id);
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
      const teams = await storage.getTeamsByCompany(companyId);
      res.json(teams);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/companies/:companyId/users", requireAuth, async (req, res, next) => {
    try {
      const { companyId } = req.params;
      const users = await storage.getUsersByCompany(companyId);
      res.json(users);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/invite-user", requireAuth, async (req, res, next) => {
    try {
      const { name, username, role, password, companyId, teamIds } = req.body;
      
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
      const loginUrl = `${req.protocol}://${req.get('host')}/auth`;
      const inviterUser = req.user;
      
      // Get company details for the email
      const company = await storage.getCompany(companyId);
      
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
      } catch (emailError) {
        console.error('Error sending invitation email:', emailError);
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
      
      // Generate QR code for the team
      const baseUrl = process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : 'http://localhost:5000';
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
      
      // Generate QR code if not exists
      if (!team.qrCode) {
        console.log(`Generating QR code for team: ${teamId}`);
        const baseUrl = process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : 'http://localhost:5000';
        const qrData = `${baseUrl}/team-invite/${team.id}`;
        console.log(`QR data URL: ${qrData}`);
        
        try {
          const qrCodeDataURL = await QRCode.toDataURL(qrData);
          console.log(`QR code generated successfully, length: ${qrCodeDataURL.length}`);
          await storage.updateTeamQRCode(teamId, qrCodeDataURL);
          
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
      } else {
        console.log(`Using existing QR code for team: ${teamId}, length: ${team.qrCode.length}`);
        res.json({ qrCode: team.qrCode });
      }
    } catch (error) {
      console.error(`QR endpoint error for team ${req.params.teamId}:`, error);
      next(error);
    }
  });

  app.get("/api/teams/:teamId/members", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user?.id;
      
      if (teamId === "ALL") {
        // For company admins requesting ALL teams' members
        const members = await storage.getAllTeamMembers(userId!);
        res.json(members);
      } else {
        const members = await storage.getTeamMembers(teamId);
        res.json(members);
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
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;
      const activities = await storage.getUserTeamActivities(userId, limit);
      res.json(activities);
    } catch (error) {
      next(error);
    }
  });

  // Get team info for invite page (no auth required for public invites)
  app.get("/api/teams/:teamId", async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const team = await storage.getTeam(teamId);
      
      if (!team) {
        return res.status(404).json({ message: "Team not found" });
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
      const teams = await storage.getTeamsByCompany(req.user!.companyId);
      
      for (const team of teams) {
        await storage.updateTeamQRCode(team.id, ""); // Clear QR code
      }
      
      res.json({ message: "QR codes will be regenerated on next access" });
    } catch (error) {
      next(error);
    }
  });

  // Goals
  app.get("/api/teams/:teamId/goals", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const userId = req.user?.id;
      
      if (teamId === "ALL") {
        // For company admins requesting ALL teams' goals
        const goals = await storage.getGoalsByAllTeams(userId!);
        res.json(goals);
      } else {
        const goals = await storage.getGoalsByTeam(teamId);
        res.json(goals);
      }
    } catch (error) {
      next(error);
    }
  });

  // Get goals for a user
  app.get("/api/users/:userId/goals", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const goals = await storage.getGoalsByUser(userId);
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

  // Get user's full calendar data across all teams
  app.get("/api/users/calendar-data", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Fetch all calendar-related data for the user across all teams
      const [todos, goals, issues, milestones] = await Promise.all([
        storage.getUserTodos(userId),
        storage.getGoalsByUser(userId),
        storage.getUserAssignedIssues(userId, companyId),
        storage.getMilestonesByUser(userId, companyId)
      ]);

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
  
  // Get user's assigned todos
  app.get("/api/users/:userId/todos", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const currentUserId = req.user!.id;
      
      // Allow users to see their own todos
      if (userId === currentUserId) {
        const todos = await storage.getUserTodos(userId);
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
      
      const todos = await storage.getUserTodos(userId);
      res.json(todos);
    } catch (error) {
      next(error);
    }
  });
  
  // Get user's team memberships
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
      
      const teams = await storage.getUserTeams(userId);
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

  // Update user's email settings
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
      
      // Return updated email settings
      const emailSettings = await storage.getUserEmailSettings(userId);
      res.json(emailSettings);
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
      }));
      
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
      const { teamIds, ...goalData } = req.body;
      const validatedData = insertGoalSchema.parse(goalData);
      
      // Ensure teamIds is provided and is an array
      const teamIdsArray = Array.isArray(teamIds) ? teamIds : (teamIds ? [teamIds] : []);
      if (teamIdsArray.length === 0) {
        return res.status(400).json({ error: "At least one team must be selected" });
      }
      
      const goal = await storage.createGoal(validatedData, teamIdsArray);
      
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

  app.patch("/api/goals/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const goal = await storage.updateGoal(id, updates);
      res.json(goal);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/goals/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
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

      // Verify the goal exists and user has access to it
      const goal = await storage.getGoal(goalId);
      if (!goal) {
        return res.status(404).json({ error: "Goal not found" });
      }

      // Check if goal belongs to user's company through existing team associations
      const existingGoalTeams = await storage.getGoalTeams(goalId);
      if (existingGoalTeams.length > 0) {
        // Check if any existing team belongs to user's company
        const hasAccess = existingGoalTeams.some(team => team.companyId === userCompanyId);
        if (!hasAccess) {
          return res.status(403).json({ error: "Access denied - goal belongs to different company" });
        }
      } else if (goal.teamId) {
        // Check the goal's direct team assignment
        const goalTeam = await storage.getTeam(goal.teamId);
        if (!goalTeam || goalTeam.companyId !== userCompanyId) {
          return res.status(403).json({ error: "Access denied - goal belongs to different company" });
        }
      } else {
        // If no team associations exist, check user access through teams
        const userTeams = await storage.getUserTeams(userId);
        if (userTeams.length === 0) {
          return res.status(403).json({ error: "Access denied - no team access" });
        }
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

  // Get goal with details (comments, milestones, related todos and issues)
  app.get("/api/goals/:goalId/details", requireAuth, async (req, res, next) => {
    try {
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
      
      // Additional verification for goals with teams (double-check company boundaries)
      if (goalWithDetails.teams && goalWithDetails.teams.length > 0) {
        const hasAccess = goalWithDetails.teams.some((team: any) => team.companyId === userCompanyId);
        if (!hasAccess) {
          return res.status(403).json({ 
            error: 'Access denied',
            message: 'You do not have access to this goal\'s teams.'
          });
        }
      }
      
      res.json(goalWithDetails);
    } catch (error) {
      console.error('Error fetching goal details:', error);
      res.status(500).json({ error: 'Failed to fetch goal details' });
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
      res.json(comments);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/goals/:goalId/comments", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const { content } = req.body;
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

      // Parse @mentions from content
      const mentionPattern = /@([a-zA-Z0-9._@-]+)/g;
      const mentions = content.match(mentionPattern) || [];
      const mentionedUsernames = mentions.map((m: string) => m.substring(1)); // Remove @ symbol
      
      // Find user IDs for mentioned usernames, but only allow team members
      const mentionedUserIds: string[] = [];
      if (mentionedUsernames.length > 0) {
        // Get allowed team members for this goal
        const allowedUsers = await storage.getGoalTeamMembers(goalId);
        const allowedUserIds = new Set(allowedUsers.map(u => u.id));
        
        const mentionedUsers = await storage.getUsersByUsernames(mentionedUsernames);
        
        // Only include users who are team members of this goal
        for (const user of mentionedUsers) {
          if (allowedUserIds.has(user.id) && !mentionedUserIds.includes(user.id)) {
            mentionedUserIds.push(user.id);
          }
        }
      }

      const comment = await storage.createGoalComment({
        goalId,
        userId: userId!,
        content: content.trim(),
        mentionedUserIds,
      });
      
      // Create notifications for mentioned users
      if (mentionedUserIds.length > 0) {
        // Get the goal details for the notification
        const userCompanyId = req.user!.companyId;
        const goal = await storage.getGoalWithDetails(goalId, userCompanyId);
        const commenter = await storage.getUser(userId!);
        
        // Create a notification for each mentioned user (excluding self-mentions)
        for (const mentionedUserId of mentionedUserIds) {
          if (mentionedUserId !== userId) {
            await storage.createNotification({
              userId: mentionedUserId,
              type: 'mention',
              title: `${commenter?.name || 'Someone'} mentioned you in a comment`,
              message: `You were mentioned in a comment on goal "${goal?.title || 'Unknown Goal'}"`,
              relatedEntityId: goalId,
              relatedEntityType: 'goal',
              read: false,
            });

            // Send email notification
            const mentionedUser = await storage.getUser(mentionedUserId);
            if (mentionedUser && commenter && goal) {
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
          }
        }
      }
      
      res.status(201).json(comment);
    } catch (error) {
      next(error);
    }
  });

  // Goal milestones endpoints
  app.post("/api/goals/:goalId/milestones", requireAuth, async (req, res, next) => {
    try {
      const { goalId } = req.params;
      const { title, description, dueDate } = req.body;
      
      if (!title?.trim()) {
        return res.status(400).json({ error: 'Milestone title is required' });
      }

      const milestone = await storage.createGoalMilestone({
        goalId,
        title: title.trim(),
        description: description?.trim() || null,
        dueDate: dueDate ? new Date(dueDate) : null,
      });
      
      res.status(201).json(milestone);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/milestones/:milestoneId", requireAuth, async (req, res, next) => {
    try {
      const { milestoneId } = req.params;
      const updates = req.body;
      
      // Convert dueDate string to Date object if present
      if (updates.dueDate !== undefined) {
        updates.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
      }
      
      // Convert completedAt string to Date object if present
      if (updates.completedAt !== undefined) {
        updates.completedAt = updates.completedAt ? new Date(updates.completedAt) : null;
      }
      
      const milestone = await storage.updateGoalMilestone(milestoneId, updates);
      res.json(milestone);
    } catch (error) {
      next(error);
    }
  });

  // Todos
  app.get("/api/teams/:teamId/todos", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const todos = await storage.getTodosByTeam(teamId);
      res.json(todos);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/todos/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const todo = await storage.getTodo(id);
      
      if (!todo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      res.json(todo);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/todos", requireAuth, async (req, res, next) => {
    try {
      // Transform dates from string to Date if present, or remove if empty
      const body = { ...req.body };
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

  app.patch("/api/todos/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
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

      
      // Get original todo to track changes
      const originalTodo = await storage.getTodo(id);
      if (!originalTodo) {
        return res.status(404).json({ error: "Todo not found" });
      }
      
      const todo = await storage.updateTodo(id, updates);
      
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
      res.json(activities);
    } catch (error) {
      next(error);
    }
  });

  // Todo Comments
  app.get("/api/todos/:todoId/comments", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const comments = await storage.getTodoComments(todoId);
      res.json(comments);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/todos/:todoId/comments", requireAuth, async (req, res, next) => {
    try {
      const { todoId } = req.params;
      const { content, mentionedUserIds = [] } = req.body;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Comment content is required" });
      }
      
      // Create the comment
      const comment = await storage.createTodoComment({
        todoId,
        userId: req.user!.id,
        content,
        mentionedUserIds
      });
      
      // Create an activity for the comment
      await storage.createTodoActivity({
        todoId,
        userId: req.user!.id,
        action: 'commented',
        changes: JSON.stringify({ comment: content })
      });
      
      // Send notifications to mentioned users
      if (mentionedUserIds.length > 0) {
        const todo = await storage.getTodo(todoId);
        const commenter = req.user!;
        
        for (const mentionedUserId of mentionedUserIds) {
          if (mentionedUserId !== req.user!.id) { // Don't notify self
            try {
              // Create in-app notification
              await storage.createNotification({
                userId: mentionedUserId,
                type: 'todo_mention',
                title: 'You were mentioned in a comment',
                message: `${commenter.name} mentioned you in a comment on "${todo?.title}"`,
                relatedEntityId: todoId,
                relatedEntityType: 'todo'
              });

              // Send email notification
              const mentionedUser = await storage.getUser(mentionedUserId);
              if (mentionedUser && todo) {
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
            } catch (notifError) {
              console.error('Failed to create mention notification:', notifError);
            }
          }
        }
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

  // Create a new time entry (manual entry)
  app.post("/api/time-entries", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertTimeEntrySchema.parse({
        ...req.body,
        userId: req.user!.id,
      });
      
      const timeEntry = await storage.createTimeEntry(validatedData);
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
        // Remove metadata as it doesn't exist in TodoActivity schema
      });
      
      res.json(timeEntry);
    } catch (error) {
      next(error);
    }
  });

  // Get active timer for current user
  app.get("/api/timer/active", requireAuth, async (req, res, next) => {
    try {
      const activeTimer = await storage.getActiveTimer(req.user!.id);
      res.json(activeTimer);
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
      const timeEntries = await storage.getTimeEntriesByUser(req.user!.id);
      res.json(timeEntries);
    } catch (error) {
      next(error);
    }
  });

  // Issues
  app.get("/api/teams/:teamId/issues", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const issues = await storage.getIssuesByTeam(teamId);
      res.json(issues);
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

  app.get("/api/teams/:teamId/milestones", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      const milestones = await storage.getTeamMilestones(teamId);
      res.json(milestones);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/issues/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      const issue = await storage.getIssue(id);
      if (!issue) {
        return res.status(404).json({ message: "Issue not found" });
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
      
      const issue = await storage.updateIssue(id, validatedUpdates);
      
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
      }
      
      res.json(issue);
    } catch (error) {
      next(error);
    }
  });

  // Issue Activities
  app.get("/api/issues/:issueId/activities", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const activities = await storage.getIssueActivities(issueId);
      res.json(activities);
    } catch (error) {
      next(error);
    }
  });

  // Issue Comments
  app.get("/api/issues/:issueId/comments", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const comments = await storage.getIssueComments(issueId);
      res.json(comments);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/issues/:issueId/comments", requireAuth, async (req, res, next) => {
    try {
      const { issueId } = req.params;
      const { content, mentionedUserIds = [] } = req.body;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ error: "Comment content is required" });
      }
      
      // Create the comment
      const comment = await storage.createIssueComment({
        issueId,
        userId: req.user!.id,
        content,
        mentionedUserIds
      });
      
      // Create an activity for the comment
      await storage.createIssueActivity({
        issueId,
        userId: req.user!.id,
        action: 'commented',
        changes: JSON.stringify({ comment: content })
      });
      
      // Send notifications to mentioned users
      if (mentionedUserIds.length > 0) {
        const issue = await storage.getIssue(issueId);
        const commenter = req.user!;
        
        for (const mentionedUserId of mentionedUserIds) {
          if (mentionedUserId !== req.user!.id) { // Don't notify self
            try {
              // Create in-app notification
              await storage.createNotification({
                userId: mentionedUserId,
                type: 'issue_mention',
                title: 'You were mentioned in a comment',
                message: `${commenter.name} mentioned you in a comment on issue "${issue?.title}"`,
                relatedEntityId: issueId,
                relatedEntityType: 'issue'
              });
            } catch (notifError) {
              console.error('Failed to create mention notification:', notifError);
            }
          }
        }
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
      const { title, description, assigneeId, priority = "3", dueDate, teamId } = req.body;
      
      if (!title || title.trim() === '') {
        return res.status(400).json({ error: "Todo title is required" });
      }
      
      // Get the issue to extract default team information
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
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

      res.json({ message: "Phone number updated successfully" });
    } catch (error) {
      console.error('Error updating phone number:', error);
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
      const teammates = await storage.getTeammatesForUser(userId);
      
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
      const notifications = await storage.getUserNotifications(userId);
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

  app.patch("/api/notifications/mark-all-read", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      await storage.markAllNotificationsAsRead(userId);
      res.json({ success: true });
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
      const scorecards = await storage.getScorecardsByTeam(teamId);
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

  // Scorecard Line Item Routes
  app.get("/api/users/:userId/scorecard-line-items", requireAuth, async (req, res, next) => {
    try {
      const { userId } = req.params;
      const lineItems = await storage.getScorecardLineItemsWithLatestEntries(userId);
      res.json(lineItems);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/scorecard-line-items", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertScorecardLineItemSchema.parse(req.body);
      const lineItem = await storage.createScorecardLineItem({
        ...validatedData,
        ownerId: req.user!.id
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

  app.delete("/api/scorecard-line-items/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      await storage.deleteScorecardLineItem(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // Scorecard Entries routes
  app.get("/api/scorecards/:scorecardId/entries", requireAuth, async (req, res, next) => {
    try {
      const { scorecardId } = req.params;
      const { lineItemId, startDate, endDate } = req.query;
      
      const entries = await storage.getScorecardEntries(
        scorecardId,
        lineItemId as string | undefined,
        startDate ? new Date(startDate as string) : undefined,
        endDate ? new Date(endDate as string) : undefined
      );
      res.json(entries);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/scorecard-entries", requireAuth, async (req, res, next) => {
    try {
      const validatedData = insertScorecardEntrySchema.parse(req.body);
      const entry = await storage.upsertScorecardEntry(validatedData, req.user!.id);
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
      const validatedData = insertHeadlineSchema.parse(req.body);
      const headline = await storage.createHeadline(validatedData, req.user!.id);
      res.status(201).json(headline);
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
      
      // Set ACL policy for the file - private and owned by the user
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(fileUrl, {
        owner: userId,
        visibility: "private",
        aclRules: [], // Only owner can access
      });

      // Save file metadata to database
      const fileData = {
        goalId,
        fileName: fileName,
        originalFileName: fileName,
        fileSize: parseInt(fileSize),
        mimeType,
        objectPath,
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
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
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
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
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
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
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

      // SECURITY: Check user access to team before fetching todos
      if (!await checkUserAccessToTeam(userId, issue.teamId, userCompanyId)) {
        return res.status(403).json({ message: "Access denied. You can only access issues within your teams." });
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
      
      // Verify issue exists and user has access
      const issue = await storage.getIssue(issueId);
      if (!issue) {
        return res.status(404).json({ error: "Issue not found" });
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

  // ========================================
  // Organizational Chart API Routes
  // ========================================
  
  // 1. GET /api/org-chart/:companyId - Get all seats for a company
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
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      // Validate input data
      const validatedData = insertVisionMapSchema.parse(req.body);
      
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
  // AI Assistant API Routes
  // ========================================

  // Get AI settings for the current user
  app.get("/api/ai/settings", requireAuth, async (req, res, next) => {
    try {
      // SAFARI MOBILE CACHE FIX: Add comprehensive no-cache headers
      res.set({
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0',
        'Vary': 'Authorization, User-Agent'
      });
      
      const userId = req.user!.id;
      let settings = await storage.getAISettings(userId);
      
      console.log("🔍 [AI SETTINGS DEBUG] Retrieved settings for user:", userId, settings);
      
      // Create default settings if none exist
      if (!settings) {
        console.log("🔍 [AI SETTINGS DEBUG] No settings found, creating defaults...");
        settings = await storage.updateAISettings(userId, {
          enableVoice: true,
          preferredVoice: "alloy",
          allowZeroWrite: true,
        });
        console.log("🔍 [AI SETTINGS DEBUG] Created default settings:", settings);
      }
      
      console.log("🔍 [AI SETTINGS DEBUG] Returning settings to client:", settings);
      res.json(settings);
    } catch (error) {
      console.error("🔍 [AI SETTINGS DEBUG] Error getting settings:", error);
      next(error);
    }
  });

  // Update AI settings
  app.put("/api/ai/settings", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const validatedSettings = insertAISettingsSchema.partial().parse(req.body);
      const updatedSettings = await storage.updateAISettings(userId, validatedSettings);
      res.json(updatedSettings);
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
      const { scope, teamId } = req.query;
      
      const filters: any = {};
      
      if (scope === "company") {
        filters.companyId = companyId;
        filters.scope = "company";
      } else if (scope === "team" && teamId) {
        filters.teamId = teamId as string;
        filters.scope = "team";
      } else if (scope === "private") {
        filters.userId = userId;
        filters.scope = "private";
      } else {
        // Return all accessible items
        filters.companyId = companyId;
      }
      
      const items = await storage.listKnowledgeItems(filters);
      res.json(items);
    } catch (error) {
      next(error);
    }
  });

  // Create knowledge item
  app.post("/api/ai/knowledge", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const companyId = req.user!.companyId;
      
      const validatedItem = insertAIKnowledgeItemSchema.parse(req.body);
      
      // Set appropriate IDs based on scope
      if (validatedItem.scope === "company") {
        validatedItem.companyId = companyId;
      } else if (validatedItem.scope === "private") {
        validatedItem.userId = userId;
      }
      
      const item = await storage.createKnowledgeItem(validatedItem);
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
      
      // Verify access
      const existing = await storage.getKnowledgeItem(id);
      if (!existing) {
        return res.status(404).json({ message: "Knowledge item not found" });
      }
      
      // Check permissions
      if (existing.scope === "private" && existing.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const updates = req.body;
      const updated = await storage.updateKnowledgeItem(id, updates);
      res.json(updated);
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
      
      // Set up SSE for streaming responses
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });
      
      // Get user's AI settings and full user details
      const settings = await storage.getAISettings(userId);
      const fullUser = await storage.getUser(userId);
      
      // Create personalized system prompt
      const userName = fullUser?.name || user.name || "there";
      const aiName = settings?.customName || "Zero";
      const baseSystemPrompt = settings?.systemPrompt || `You are ${aiName}, a helpful AI assistant for the DayZero productivity platform. You can help users manage their goals, todos, issues, time tracking, and team collaboration. When users ask you to perform actions, use the available tools to interact with their data.`;
      const systemPrompt = `${baseSystemPrompt}

You are currently assisting ${userName}. Always address them by name when appropriate and provide personalized assistance based on their work context. Remember that you're helping them manage their productivity and collaborate with their team effectively.

CRITICAL: When the user asks to create, add, make, or wants a new todo, task, or action item, you MUST call the create_todo tool. Never just respond with text - always use the appropriate tool for the requested action.

CRITICAL TODO CLOSE RULE: When user asks to close, complete, or mark done a todo:
1. ALWAYS use the find_and_close_todo tool with the todo title/name
2. This tool automatically finds and closes the todo in one operation
3. NEVER use list_todos + update_todo for closing - use find_and_close_todo instead
4. Example: User says "close todo call joey" → You call find_and_close_todo with todoTitle="call joey"

CRITICAL ID RULE: If you must use update_todo, you MUST copy the exact UUID from list_todos response. NEVER make up or generate IDs. The exact UUID must be copied character-for-character from the list_todos result.`;
      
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
          const toolMessages = [];
          
          for (const toolCall of toolCallsArray) {
            if (toolCall?.function) {
              try {
                const functionArgs = JSON.parse(toolCall.function.arguments);
                
                let result;
                try {
                  result = await executeTool(
                    toolCall.function.name,
                    functionArgs,
                    { userId, companyId: user.companyId }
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
                
                // Send tool success event to frontend for cache invalidation
                const toolSuccessEvent = {
                  type: "tool_success", 
                  toolName: toolCall.function.name,
                  result: { title: result?.title || "Unknown" }
                };
                console.log(`📤 Sending tool_success event:`, toolSuccessEvent);
                res.write(`data: ${JSON.stringify(toolSuccessEvent)}\n\n`);
                
                // Inform user about the action taken with more detail
                let actionMessage = `\n\n✅ Done! I've successfully executed: ${toolCall.function.name}`;
                if (toolCall.function.name === 'create_todo' && result?.title) {
                  actionMessage += ` - Created todo: "${result.title}"`;
                } else if (toolCall.function.name === 'update_todo' && result?.title) {
                  actionMessage += ` - Updated todo: "${result.title}"`;
                }
                fullResponse += actionMessage;
                res.write(`data: ${JSON.stringify({ type: "message", content: actionMessage })}\n\n`);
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
          if (toolMessages.length > 0) {
            const followUpMessages = [
              ...openaiMessages,
              { role: "assistant", content: fullResponse || " ", tool_calls: toolCalls },
              ...toolMessages
            ].filter(msg => msg && msg.content !== null && msg.content !== undefined && msg.content !== "");
            
            const followUpStream = await openai.chat.completions.create({
              model: "gpt-4o",
              messages: followUpMessages as any,
              stream: true,
              temperature: 0.7,
            });
            
            for await (const chunk of followUpStream) {
              const content = chunk.choices[0]?.delta?.content || '';
              if (content) {
                fullResponse += content;
                res.write(`data: ${JSON.stringify({ type: "message", content })}\n\n`);
              }
            }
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
        
      } catch (openaiError) {
        console.error('OpenAI API error:', openaiError);
        const errorMessage = "I apologize, but I'm experiencing some technical difficulties. Please try again in a moment.";
        res.write(`data: ${JSON.stringify({ type: "message", content: errorMessage })}\n\n`);
        
        // Still save the user message and error response to conversation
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
      voiceUrl: `${wsScheme}://${host}/api/voice/connect`,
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

  // Generate ephemeral session token for OpenAI Realtime API
  app.post("/api/ai/realtime-session", requireAuth, async (req, res, next) => {
    try {
      if (!process.env.OPENAI_API_KEY) {
        return res.status(500).json({ message: "OpenAI API key not configured" });
      }

      // Get user's AI settings for voice preference
      const aiSettings = await storage.getAISettings(req.user!.id);

      // Generate ephemeral session token using OpenAI API
      const response = await fetch("https://api.openai.com/v1/realtime/sessions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-realtime-preview-2024-12-17",
          voice: aiSettings?.preferredVoice || "alloy", // Use user's preferred voice setting
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        console.error('OpenAI session creation failed:', response.status, error);
        return res.status(500).json({ message: "Failed to create OpenAI session" });
      }

      const sessionData = await response.json();
      
      res.json({
        session_token: sessionData.session_token,
        expires_at: sessionData.expires_at,
      });
    } catch (error) {
      console.error('Realtime session error:', error);
      res.status(500).json({ message: "Failed to generate realtime session" });
    }
  });

  // WebSocket server for real-time presence updates
  const wss = new WebSocketServer({ noServer: true });
  console.log('WebSocket server (presence) initialized with manual upgrade handling');
  
  // WebSocket server for OpenAI Realtime Voice API proxy
  const voiceWss = new WebSocketServer({ 
    noServer: true,
    // Safari iOS compatibility settings
    perMessageDeflate: false,
    clientTracking: true
  });
  console.log('WebSocket server (voice) initialized for OpenAI Realtime API proxy');
  
  // Track connected users (using centralized broadcaster)
  const connectedUsers = new Map<string, { ws: WebSocket; userId: string; companyId: string }>();
  
  wss.on('connection', (ws, req) => {
    // For now, we'll handle authentication via query params
    // In production, you might want to use proper session handling
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const userId = url.searchParams.get('userId');
    const companyId = url.searchParams.get('companyId');
    
    if (userId && companyId) {
      connectedUsers.set(userId, { ws, userId, companyId });
      webSocketBroadcaster.addConnection(userId, ws, companyId);
      
      // Update user online status in database
      storage.updateUserPresence(userId, true).catch(console.error);
      
      // Broadcast presence update to all users in the same company
      webSocketBroadcaster.broadcastPresenceUpdate(companyId, userId, true);
      
      console.log(`User ${userId} connected to WebSocket`);
    }
    
    // iOS mobile heartbeat handler - ping/pong for connection stability
    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        
        if (data.type === 'ping') {
          // Respond to iOS mobile heartbeat ping with pong
          ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
          console.log('💓 [PRESENCE] Heartbeat ping received, pong sent');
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
        webSocketBroadcaster.removeConnection(userId);
        
        // Update user offline status in database
        storage.updateUserPresence(userId, false).catch(console.error);
        
        // Broadcast presence update to all users in the same company
        webSocketBroadcaster.broadcastPresenceUpdate(companyId, userId, false);
        
        console.log(`User ${userId} disconnected from WebSocket`);
      }
    });
    
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });

  // Voice WebSocket proxy connection handler
  voiceWss.on('connection', async (clientWs, req) => {
    console.log('🎤 Voice WebSocket client connected');
    
    // SAFARI iOS FIX: Enhanced cookie extraction for Safari's strict security model
    const cookieHeader = req.headers.cookie || req.headers.Cookie;
    
    // Safari iOS sometimes sends cookies differently, check multiple sources
    if (!cookieHeader) {
      console.error('❌ Voice WebSocket missing cookies for authentication', {
        headers: Object.keys(req.headers),
        userAgent: req.headers['user-agent'],
        origin: req.headers.origin
      });
      clientWs.close(4001, 'Authentication required - no session cookie');
      return;
    }
    
    // Extract session ID from cookies with Safari iOS compatibility
    const cookieString = Array.isArray(cookieHeader) ? cookieHeader.join(';') : cookieHeader;
    const cookies = cookieString.split(';').map((c: string) => c.trim());
    const sessionCookie = cookies.find((cookie: string) => 
      cookie.startsWith('connect.sid=') || 
      cookie.startsWith('s:connect.sid=') // Safari iOS sometimes prefixes differently
    );
    
    if (!sessionCookie) {
      console.error('❌ Voice WebSocket missing session cookie', {
        cookies: cookies.length,
        cookieHeader: cookieString.substring(0, 100),
        isSafari: req.headers['user-agent']?.includes('Safari')
      });
      clientWs.close(4001, 'Authentication required - no session');
      return;
    }
    
    // Declare variables in proper scope
    let userId: string;
    let companyId: string;
    
    try {
      // SAFARI iOS FIX: Handle different session ID formats
      let sessionId: string;
      const cookieValue = sessionCookie.split('=')[1];
      
      if (!cookieValue) {
        console.error('❌ Voice WebSocket invalid session cookie format');
        clientWs.close(4003, 'Authentication failed - invalid session format');
        return;
      }
      
      // Handle both URL-encoded and signed session formats
      if (cookieValue.startsWith('s%3A') || cookieValue.startsWith('s:')) {
        // Signed session format (common in production)
        sessionId = decodeURIComponent(cookieValue)
          .replace('s:', '')
          .split('.')[0];
      } else {
        // Direct session ID (common in development)
        sessionId = cookieValue.split('.')[0];
      }
      
      if (!sessionId) {
        console.error('❌ Voice WebSocket could not extract session ID', {
          cookieValue: cookieValue.substring(0, 20),
          isSafari: req.headers['user-agent']?.includes('Safari')
        });
        clientWs.close(4003, 'Authentication failed - invalid session format');
        return;
      }
      
      // Look up session in database to get authenticated user
      const sessionData = await new Promise<any>((resolve, reject) => {
        storage.sessionStore.get(sessionId, (err: any, session: any) => {
          if (err) reject(err);
          else resolve(session);
        });
      });
      
      if (!sessionData || !sessionData.passport?.user) {
        console.error('❌ Voice WebSocket invalid or expired session');
        clientWs.close(4003, 'Authentication failed - session not found');
        return;
      }
      
      // Get user from session data
      const authenticatedUserId = sessionData.passport.user;
      const user = await storage.getUser(authenticatedUserId);
      if (!user) {
        console.error(`❌ Voice WebSocket user not found: ${authenticatedUserId}`);
        clientWs.close(4003, 'Authentication failed - user not found');
        return;
      }
      
      userId = user.id;
      companyId = user.companyId;
      console.log(`✅ Voice WebSocket authenticated user: ${userId} (${user.name}), company: ${companyId}`);
    } catch (authError) {
      console.error('❌ Voice WebSocket authentication error:', authError);
      clientWs.close(4003, 'Authentication failed - session validation error');
      return;
    }
    let openaiWs: WebSocket | null = null;

    // Create connection to OpenAI Realtime API
    const connectToOpenAI = async () => {
      try {
        // Connect to OpenAI WebSocket using our API key
        const openaiUrl = 'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17';
        openaiWs = new WebSocket(openaiUrl, {
          headers: {
            'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
            'OpenAI-Beta': 'realtime=v1'
          }
        });

        openaiWs.on('open', async () => {
          console.log('✅ Connected to OpenAI Realtime API');
          
          // Get user information and AI settings for personalization
          const user = await storage.getUser(userId);
          const userName = user?.name || "there";
          const aiSettings = await storage.getAISettings(userId);
          
          // Build the instruction with custom intro if available
          const aiName = aiSettings?.customName || "Zero";
          let instructions = `You are ${aiName}, a helpful AI assistant for the DayZero productivity platform. You are currently assisting ${userName}.`;
          
          // Add custom intro if user has configured one
          if (aiSettings?.customIntro) {
            instructions += ` ${aiSettings.customIntro}`;
          } else {
            instructions += ` Be conversational and natural, address them by name when appropriate, and keep responses brief and engaging.`;
          }
          
          instructions += ` You can help users create todos, set goals, manage projects, and other tasks. 

CRITICAL: When users ask you to create, add, make, or want something new (like todos, tasks, goals, issues), you MUST call the appropriate function to actually do it. DO NOT just respond with text - always use the tools available to you to perform the requested actions.`;
          
          // Get available AI tools for the session
          const availableTools = getRealtimeToolDefinitions();
          console.log(`🔧 Registering ${availableTools.length} AI tools for voice session:`, availableTools.map(t => t.name));
          
          // Send initial session configuration to OpenAI
          const sessionConfig = {
            type: "session.update",
            session: {
              modalities: ["text", "audio"],
              instructions,
              tools: availableTools,
              voice: aiSettings?.preferredVoice || "alloy",
              input_audio_format: "pcm16",
              output_audio_format: "pcm16",
              // Specify sample rates explicitly
              input_audio_transcription: {
                model: "whisper-1"
              },
              turn_detection: {
                type: "server_vad",
                threshold: 0.8,
                prefix_padding_ms: 300,
                silence_duration_ms: 1200
              },
              // Add temperature for response consistency
              temperature: 0.8,
              // Limit response length for better performance
              max_response_output_tokens: 4096
            }
          };
          
          console.log('📤 Sending session configuration to OpenAI:', JSON.stringify(sessionConfig, null, 2));
          console.log('🔧 Tools being sent to OpenAI:', JSON.stringify(getRealtimeToolDefinitions(), null, 2));
          openaiWs!.send(JSON.stringify(sessionConfig));
          console.log('⚙️ Session configuration sent successfully');
        });

        // Forward messages from OpenAI to client
        // CRITICAL: OpenAI only sends JSON messages - audio is base64 within JSON
        openaiWs.on('message', async (data: Buffer, isBinary: boolean) => {
          if (clientWs.readyState === WebSocket.OPEN) {
            // OpenAI Realtime API only sends text (JSON) messages, never binary
            const textData = data.toString();
            
            try {
              const message = JSON.parse(textData);
              console.log('📝 OpenAI Event:', message.type);
              
              // Debug function call events specifically
              if (message.type?.includes('function_call')) {
                console.log('🔍 FUNCTION CALL DEBUG - Full message:', JSON.stringify(message, null, 2));
              }
              
              // SPEECH DETECTION EVENTS - Track speech state for smart buffer commits
              if (message.type === 'input_audio_buffer.speech_started') {
                console.log('🎤 Speech detected - starting');
                speechDetected = true;
                speechStarted = true;
                
                // CRITICAL FIX: If user starts speaking during AI response, cancel the response immediately
                if (responseInProgress) {
                  console.log('🚫 User interrupted AI response - cancelling current response');
                  if (openaiWs && openaiWs.readyState === WebSocket.OPEN) {
                    try {
                      openaiWs.send(JSON.stringify({ type: 'response.cancel' }));
                    } catch (error) {
                      console.log('⚠️ Failed to send cancel command:', error);
                    }
                  }
                  responseInProgress = false;
                }
                
                // Reset response state to allow new user input
                responseComplete = false;
                clientWs.send(textData);
              } else if (message.type === 'input_audio_buffer.speech_stopped') {
                console.log('🔇 Speech stopped - ready to commit');
                speechDetected = true;
                speechStarted = false;
                
                // Trigger immediate commit when speech stops (if we have audio)
                // CRITICAL FIX: Don't commit if response is complete OR insufficient duration
                const estimatedDurationMs = audioChunkCount * 85; // ~85ms per 4096-byte chunk at 24kHz PCM16
                const hasMinDuration = estimatedDurationMs >= MIN_DURATION_MS;
                const hasMinChunks = audioChunkCount >= MIN_CHUNKS_BEFORE_COMMIT;
                
                if (!responseComplete && hasAudioToCommit && audioChunkCount > 0 && hasMinDuration && hasMinChunks) {
                  console.log(`🚀 Speech-triggered commit (chunks: ${audioChunkCount}, duration: ${estimatedDurationMs}ms, min chunks: ${hasMinChunks}, min duration: ${hasMinDuration})`);
                  // Cancel the timer since we're committing now
                  if (audioBufferTimer) {
                    clearTimeout(audioBufferTimer);
                    audioBufferTimer = null;
                  }
                  
                  // Commit immediately when speech stops
                  if (openaiWs) {
                    openaiWs.send(JSON.stringify({ type: 'input_audio_buffer.commit' }));
                  }
                  
                  // Reset tracking variables
                  hasAudioToCommit = false;
                  audioChunkCount = 0;
                  speechDetected = false;
                  speechStarted = false;
                } else {
                  console.log(`🛑 Skipping speech-triggered commit - insufficient audio (chunks: ${audioChunkCount}/${MIN_CHUNKS_BEFORE_COMMIT}, duration: ${estimatedDurationMs}ms/${MIN_DURATION_MS}ms, responseComplete: ${responseComplete})`);
                }
                clientWs.send(textData);
              } else if (message.type === 'input_audio_buffer.committed') {
                console.log('✅ Audio buffer committed successfully');
                clientWs.send(textData);
              } else if (message.type === 'response.created') {
                // Response started - track that AI is now responding
                console.log('🤖 AI response started');
                responseInProgress = true;
                responseComplete = false;
                clientWs.send(textData);
              } else if (message.type === 'response.audio.delta' || message.type === 'response.output_audio.delta') {
                // Extract base64 audio and convert to binary for client
                // FIXED: Handle both event names and field names!
                const b64 = typeof message.audio === 'string' ? message.audio : (typeof message.delta === 'string' ? message.delta : null);
                if (b64 !== null) {
                  const audioBuffer = Buffer.from(b64, 'base64');
                  console.log('🔊 Converting base64 audio to binary (base64:', b64.length, 'chars -> binary:', audioBuffer.length, 'bytes)');
                  clientWs.send(audioBuffer, { binary: true });
                  // IMPORTANT: Don't forward the JSON message, we already sent it as binary
                  return;
                } else {
                  console.warn('⚠️ Audio delta missing audio/delta field:', message);
                }
              } else if (message.type === 'response.audio_transcript.delta') {
                // Forward transcript updates as JSON
                console.log('📝 Audio transcript delta:', message.delta);
                clientWs.send(textData);
              } else if (message.type === 'response.audio.done') {
                // Audio response complete - CRITICAL FIX: Stop all audio buffer commits
                console.log('✅ Audio response complete - stopping all buffer commits');
                responseComplete = true;
                responseInProgress = false;
                
                // Clear any pending commit timers to prevent "buffer too small" errors
                if (audioBufferTimer) {
                  console.log('🛑 Clearing pending audio buffer commit timer');
                  clearTimeout(audioBufferTimer);
                  audioBufferTimer = null;
                }
                
                // Clear OpenAI's audio buffer to prevent empty commits
                console.log('🧹 Clearing OpenAI audio buffer to prevent empty commits');
                if (openaiWs) {
                  openaiWs.send(JSON.stringify({ type: 'input_audio_buffer.clear' }));
                }
                
                // Reset audio tracking variables
                hasAudioToCommit = false;
                audioChunkCount = 0;
                speechDetected = false;
                speechStarted = false;
                
                clientWs.send(textData);
              } else if (message.type === 'error') {
                // Handle OpenAI errors
                console.error('🚨 OpenAI Error:', message.error);
                
                // CRITICAL FIX: Treat empty buffer commit errors as non-fatal
                // This happens when OpenAI's VAD tries to commit an empty buffer after conversation ends
                if (message.error?.code === 'input_audio_buffer_commit_empty' || 
                    message.error?.message?.includes('buffer too small')) {
                  console.log('⚠️ Non-fatal empty buffer error - ignoring to prevent disconnection');
                  // Don't forward this benign error to client, just log it
                  return;
                }
                
                // CRITICAL FIX: Handle cancellation race condition errors gracefully
                // This happens when user interrupts but response finishes naturally at the same time
                if (message.error?.code === 'response_cancel_not_active') {
                  console.log('⚠️ Cancellation race condition - response already finished naturally');
                  // Don't forward this benign error to client, just log it
                  return;
                }
                
                // Forward other errors to client
                clientWs.send(textData);
              } else if (message.type === 'session.created') {
                console.log('✅ Session created with ID:', message.session?.id);
                clientWs.send(textData);
              } else if (message.type === 'session.updated') {
                console.log('✅ Session updated successfully');
                clientWs.send(textData);
              } else if (message.type === 'response.function_call_arguments.delta') {
                // Handle function call from voice AI
                console.log('🔧 Voice AI function call delta:', message);
                clientWs.send(textData);
              } else if (message.type === 'response.function_call_arguments.done') {
                // Handle function call completion from voice AI
                console.log('🔧 Voice AI function call done:', message);
                
                try {
                  // Extract function call details - function name and args are directly on message object
                  const { name: functionName, arguments: functionArgs } = message;
                  console.log(`🛠️ [VOICE-TOOLS] Executing function: ${functionName}`);
                  console.log(`🛠️ [VOICE-TOOLS] Raw args:`, functionArgs);
                  console.log(`🛠️ [VOICE-TOOLS] Context:`, { userId, companyId });
                  
                  // Parse arguments (they come as a string)
                  const parsedArgs = typeof functionArgs === 'string' ? JSON.parse(functionArgs) : functionArgs;
                  console.log(`🛠️ [VOICE-TOOLS] Parsed args:`, parsedArgs);
                  
                  // Use authenticated user context from WebSocket connection
                  const context = { userId, companyId };
                  
                  // Execute the function
                  console.log(`🚀 [VOICE-TOOLS] Calling executeTool(${functionName}, ...)`);
                  const result = await executeTool(functionName, parsedArgs, context);
                  console.log(`✅ [VOICE-TOOLS] Tool execution successful:`, result);
                  
                  // Send function result back to OpenAI
                  const functionResponse = {
                    type: 'conversation.item.create',
                    item: {
                      type: 'function_call_output',
                      call_id: message.call_id,
                      output: JSON.stringify(result)
                    }
                  };
                  
                  console.log('📤 [VOICE-TOOLS] Sending function result to OpenAI:', JSON.stringify(result).substring(0, 200));
                  if (openaiWs) {
                    openaiWs.send(JSON.stringify(functionResponse));
                  }
                  
                  // Trigger a new response so AI can acknowledge the completed action
                  const responseCreate = {
                    type: 'response.create'
                  };
                  console.log('🔄 Triggering new response for AI acknowledgment');
                  if (openaiWs) {
                    openaiWs.send(JSON.stringify(responseCreate));
                  }
                  
                } catch (error) {
                  console.error('❌ Error executing voice function:', error);
                  
                  // Send error back to OpenAI
                  const errorResponse = {
                    type: 'conversation.item.create',
                    item: {
                      type: 'function_call_output',
                      call_id: message.call_id,
                      output: JSON.stringify({ error: 'Function execution failed' })
                    }
                  };
                  
                  if (openaiWs) {
                    openaiWs.send(JSON.stringify(errorResponse));
                  }
                  
                  // Trigger a new response so AI can acknowledge the error
                  const responseCreate = {
                    type: 'response.create'
                  };
                  console.log('🔄 Triggering new response for error acknowledgment');
                  if (openaiWs) {
                    openaiWs.send(JSON.stringify(responseCreate));
                  }
                }
                
                clientWs.send(textData);
              } else if (message.type === 'response.done') {
                // Response finished - clear responseInProgress flag
                console.log('🏁 Response completed');
                responseInProgress = false;
                clientWs.send(textData);
              } else if (message.type === 'response.cancelled') {
                // Response was cancelled - clear responseInProgress flag
                console.log('🚫 Response cancelled successfully');
                responseInProgress = false;
                clientWs.send(textData);
              } else if (message.type === 'conversation.item.created') {
                // Forward other important events
                console.log('📤 Forwarding event to client:', message.type);
                clientWs.send(textData);
              } else {
                // Forward all other messages as-is
                clientWs.send(textData);
              }
            } catch (e) {
              // If not JSON (shouldn't happen with OpenAI), forward as-is
              console.log('⚠️ Unexpected non-JSON from OpenAI:', textData.substring(0, 100));
              clientWs.send(textData);
            }
          }
        });

        openaiWs.on('error', (error) => {
          console.error('❌ OpenAI WebSocket error:', error);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({
              type: 'error',
              error: { message: 'OpenAI connection error' }
            }));
          }
        });

        openaiWs.on('close', () => {
          console.log('🔌 OpenAI WebSocket closed');
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close();
          }
        });

      } catch (error) {
        console.error('❌ Failed to connect to OpenAI:', error);
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({
            type: 'error',
            error: { message: 'Failed to connect to OpenAI' }
          }));
        }
      }
    };

    // Forward messages from client to OpenAI
    // Handle both text (JSON) and binary (audio) frames
    let audioBufferTimer: NodeJS.Timeout | null = null;
    let hasAudioToCommit = false; // Track if we have audio to commit
    let audioChunkCount = 0; // Track number of audio chunks received
    let speechDetected = false; // Track if OpenAI has detected speech
    let speechStarted = false; // Track if speech has started
    let responseComplete = false; // Track if audio response is complete - CRITICAL FIX
    let responseInProgress = false; // Track if AI is currently responding
    
    const MIN_CHUNKS_BEFORE_COMMIT = 8; // Minimum chunks before allowing commit (~320ms at 4096 byte chunks)
    const MIN_DURATION_MS = 120; // Minimum audio duration required (to prevent OpenAI buffer-too-small errors)
    const COMMIT_DELAY_MS = 1000; // Increased from 100ms to 1000ms for better audio accumulation
    
    clientWs.on('message', (data: Buffer, isBinary: boolean) => {
      if (openaiWs && openaiWs.readyState === WebSocket.OPEN) {
        if (!isBinary) {
          // Handle JSON messages - filter out heartbeat ping/pong before forwarding to OpenAI
          try {
            const messageStr = data.toString('utf8');
            const message = JSON.parse(messageStr);
            
            if (message.type === 'ping') {
              // iOS mobile heartbeat - respond with pong and don't forward to OpenAI
              clientWs.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
              console.log('💓 [VOICE] Heartbeat ping received, pong sent');
              return; // Don't forward ping to OpenAI
            }
            
            // Forward all other JSON messages to OpenAI
            console.log('📨 Forwarding text message from client:', messageStr);
            openaiWs.send(messageStr);
          } catch (error) {
            console.error('❌ Error parsing JSON message from voice client:', error);
          }
          return;
        }
        
        if (isBinary) {
          // CRITICAL FIX: Convert binary audio to base64 and wrap in JSON
          // OpenAI expects JSON messages, not raw binary!
          const base64Audio = data.toString('base64');
          
          // Send audio as JSON-wrapped base64
          const audioMessage = {
            type: 'input_audio_buffer.append',
            audio: base64Audio
          };
          
          console.log('🎤 Converting binary audio to base64 JSON (size:', data.length, 'bytes -> base64:', base64Audio.length, 'chars)');
          openaiWs.send(JSON.stringify(audioMessage));
          
          // Track audio chunks for minimum duration requirement  
          // CRITICAL FIX: Don't track or commit if response is complete
          if (!responseComplete) {
            audioChunkCount++;
            hasAudioToCommit = true;
          } else {
            console.log('🛑 Skipping audio tracking - response already complete');
            return; // Exit early, don't process audio
          }
          
          // Clear existing timer if present
          if (audioBufferTimer) {
            clearTimeout(audioBufferTimer);
          }
          
          // Set a timer to commit the audio buffer after a longer pause
          // This ensures we accumulate enough audio before committing
          // CRITICAL FIX: Only set timer if response is not complete
          if (!responseComplete) {
            audioBufferTimer = setTimeout(() => {
              if (openaiWs && openaiWs.readyState === WebSocket.OPEN && hasAudioToCommit && !responseComplete) {
                // CRITICAL FIX: Simplified commit logic for iOS/mobile compatibility
                // Only require minimum duration - don't wait for OpenAI speech detection events
                const estimatedDurationMs = audioChunkCount * 85; // ~85ms per 4096-byte chunk at 24kHz PCM16
                const hasMinDuration = estimatedDurationMs >= MIN_DURATION_MS;
                const hasReasonableAmount = audioChunkCount >= MIN_CHUNKS_BEFORE_COMMIT;
                
                // ENHANCED: More robust checks to prevent empty commits in production
                if (hasMinDuration && hasReasonableAmount && audioChunkCount > 0 && hasAudioToCommit) {
                  console.log(`📤 Committing audio buffer (chunks: ${audioChunkCount}, duration: ${estimatedDurationMs}ms, speechDetected: ${speechDetected}, speechStarted: ${speechStarted})`);
                  openaiWs.send(JSON.stringify({ type: 'input_audio_buffer.commit' }));
                  
                  // Reset tracking variables
                  hasAudioToCommit = false;
                  audioChunkCount = 0;
                  speechDetected = false;
                  speechStarted = false;
                } else {
                  console.log(`⏳ Delaying commit - insufficient audio (chunks: ${audioChunkCount}/${MIN_CHUNKS_BEFORE_COMMIT}, duration: ${estimatedDurationMs}ms/${MIN_DURATION_MS}ms, hasAudio: ${hasAudioToCommit})`);
                }
              } else if (responseComplete) {
                console.log('🛑 Skipping timer-triggered commit - response already complete');
              }
              audioBufferTimer = null;
            }, COMMIT_DELAY_MS); // Increased delay for better audio accumulation
          } else {
            console.log('🛑 Skipping audio buffer timer - response already complete');
          }
          
        }
      }
    });

    clientWs.on('close', () => {
      console.log('🔌 Voice WebSocket client disconnected');
      if (openaiWs) {
        openaiWs.close();
      }
    });

    clientWs.on('error', (error) => {
      console.error('❌ Voice WebSocket client error:', error);
    });

    // Initialize OpenAI connection
    connectToOpenAI();
  });

  // Handle WebSocket upgrade requests
  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = request.url?.split('?')[0] || '';
    const url = new URL(request.url || '', `http://${request.headers.host}`);
    
    // SAFARI MOBILE FIX: Check for new subprotocol authentication instead of query params
    const protocols = request.headers['sec-websocket-protocol']?.split(',').map(p => p.trim()) || [];
    const hasVoiceSubprotocol = protocols.some(p => p.startsWith('voice-auth.'));
    const voiceAuthProtocol = protocols.find(p => p.startsWith('voice-auth.'));
    
    // Legacy support: keep checking old query params during transition
    const hasVoiceParams = url.searchParams.has('userId') && url.searchParams.has('companyId');
    
    // SAFARI iOS FIX: Detect Safari/iOS for special handling
    const userAgent = request.headers['user-agent'] || '';
    const isSafari = userAgent.includes('Safari') && !userAgent.includes('Chrome');
    const isIOS = userAgent.includes('iPhone') || userAgent.includes('iPad');
    
    // Only log detailed info for voice connections to reduce noise
    if (pathname === '/api/voice/connect') {
      console.log('🎤 [VOICE-HANDSHAKE] Processing voice upgrade for path:', pathname, 'hasVoiceSubprotocol:', hasVoiceSubprotocol, 'hasVoiceParams:', hasVoiceParams);
    } else {
      console.log('🔌 Processing upgrade for path:', pathname, 'hasVoiceSubprotocol:', hasVoiceSubprotocol, 'hasVoiceParams:', hasVoiceParams);
    }
    
    // SAFARI MOBILE FIX: Add detailed handshake logging for debugging
    if (pathname === '/api/voice/connect') {
      console.log('🎤 [HANDSHAKE] Voice WebSocket upgrade request:', {
        pathname,
        protocols: protocols,
        voiceAuthProtocol,
        hasVoiceSubprotocol,
        hasVoiceParams,
        userAgent: userAgent.substring(0, 100),
        origin: request.headers.origin,
        hasCookies: !!request.headers.cookie,
        host: request.headers.host,
        wsHeaders: {
          'sec-websocket-protocol': request.headers['sec-websocket-protocol'],
          'sec-websocket-key': request.headers['sec-websocket-key'],
          'sec-websocket-version': request.headers['sec-websocket-version']
        },
        fullURL: request.url
      });
    }
    
    if ((isSafari || isIOS) && pathname === '/api/voice/connect') {
      console.log('🍎 Safari iOS voice WebSocket detected:', {
        userAgent: userAgent.substring(0, 100),
        origin: request.headers.origin,
        hasCookies: !!request.headers.cookie,
        cookiePreview: request.headers.cookie?.substring(0, 50)
      });
    }
    
    if (pathname === '/ws') {
      console.log('🚀 Upgrading presence WebSocket');
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (pathname === '/api/voice/connect') {
      console.log('🎤 Upgrading voice WebSocket for OpenAI Realtime API proxy');
      
      // ARCHITECT HARDENING: Validate authentication via multiple methods
      const hasCookies = !!request.headers.cookie;
      // NOTE: Session validation will be handled by WebSocket upgrade middleware
      const isAuthenticated = hasVoiceSubprotocol || hasVoiceParams || hasCookies;
      
      // Enhanced authentication debugging
      console.log('🔐 [VOICE-AUTH-DEBUG] Authentication check:', {
        hasVoiceSubprotocol,
        hasVoiceParams,
        hasCookies,
        isAuthenticated,
        protocols: protocols,
        voiceAuthProtocol,
        queryParams: url.searchParams.toString(),
        userAgent: userAgent.substring(0, 100)
        // SECURITY: Removed cookie logging to prevent session identifier leaks
      });
      
      if (!isAuthenticated) {
        console.error('❌ Voice WebSocket authentication failed - no subprotocol or params');
        console.error('❌ [AUTH-FAIL] Available protocols:', protocols);
        console.error('❌ [AUTH-FAIL] Query params:', url.searchParams.toString());
        
        // Send proper HTTP error response instead of destroying socket
        socket.write('HTTP/1.1 401 Unauthorized\r\n' +
                    'Content-Type: text/plain\r\n' +
                    'Content-Length: 13\r\n\r\n' +
                    'Unauthorized');
        socket.destroy();
        return;
      }
      
      // ARCHITECT FIX: Handle Safari iOS PWA Origin: null case properly
      if (isSafari || isIOS) {
        const origin = request.headers.origin;
        const host = request.headers.host;
        const hasCookies = !!request.headers.cookie;
        
        // Safari iOS PWA often sends Origin: null which must be allowed with strong auth
        if (origin === 'null' || origin === null || !origin) {
          // Allow null Origin ONLY if:
          // 1. Request has valid session cookies (authenticated)
          // 2. User-Agent confirms iOS/Safari (platform verification)
          if (!hasCookies) {
            console.error('❌ Safari iOS PWA Origin:null rejected - no session cookies:', {
              origin,
              host,
              userAgent: userAgent.substring(0, 100)
            });
            socket.destroy();
            return;
          }
          console.log('✅ Safari iOS PWA Origin:null allowed with session auth');
        } else if (origin && host) {
          // Non-null Origin must be from same host or trusted domains
          const isValidOrigin = origin.includes(host) || 
                               origin.includes('replit.dev') || 
                               origin.includes('repl.co') ||
                               origin.includes('localhost');
          
          if (!isValidOrigin) {
            console.error('❌ Safari iOS Origin validation failed:', {
              origin,
              host,
              expected: `https://${host}`
            });
            socket.destroy();
            return;
          }
        }
        
        // Log successful Safari iOS connection for telemetry
        console.log('✅ Safari iOS voice WebSocket validation passed', {
          origin: origin || 'null',
          hasCookies,
          isPWA: origin === 'null'
        });
      }
      
      // SAFARI MOBILE FIX: Log subprotocol authentication for debugging
      if (hasVoiceSubprotocol && voiceAuthProtocol) {
        console.log('🔐 [HANDSHAKE] Using subprotocol authentication:', voiceAuthProtocol);
      }
      
      // SAFARI MOBILE FIX: Custom upgrade handling with subprotocol selection
      const selectedProtocol = hasVoiceSubprotocol && voiceAuthProtocol ? voiceAuthProtocol : undefined;
      
      voiceWss.handleUpgrade(request, socket, head, (ws) => {
        // Note: WebSocket protocol is automatically set by the WebSocket Server during handshake
        // based on the client's supported protocols and server's selection
        voiceWss.emit('connection', ws, request);
      });
    } else if (pathname === '/' && hasVoiceParams) {
      // DEFENSIVE: iOS PWA pathless URL fallback - route to voice WebSocket if it has voice params
      console.log('🔧 DEFENSIVE: Routing pathless voice request to /api/voice/connect');
      // Modify the request URL to include the correct path
      request.url = request.url?.replace('/?', '/api/voice/connect?') || '/api/voice/connect';
      voiceWss.handleUpgrade(request, socket, head, (ws) => {
        voiceWss.emit('connection', ws, request);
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
  app.get("/api/google-calendar/connect", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      
      // Generate cryptographically secure state for CSRF protection
      const state = randomBytes(32).toString('hex');
      
      // Store state in session with expiration
      req.session.googleOAuthState = state;
      req.session.googleOAuthStateExpiry = Date.now() + (10 * 60 * 1000); // 10 minutes
      
      const authUrl = googleCalendarService.generateAuthUrl(state);
      res.json({ authUrl });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/google-calendar/callback", requireAuth, async (req, res, next) => {
    try {
      const { code, state } = req.query;
      const userId = req.user!.id;

      if (!code || typeof code !== 'string') {
        return res.status(400).json({ message: "Authorization code required" });
      }

      if (!state || typeof state !== 'string') {
        return res.status(400).json({ message: "State parameter required" });
      }

      // Validate CSRF state parameter
      const sessionState = req.session.googleOAuthState;
      const stateExpiry = req.session.googleOAuthStateExpiry;
      
      if (!sessionState || !stateExpiry) {
        return res.status(400).json({ message: "No OAuth state found in session. Please restart the connection process." });
      }

      // Check if state has expired (10 minutes)
      if (Date.now() > stateExpiry) {
        // Clear expired state
        delete req.session.googleOAuthState;
        delete req.session.googleOAuthStateExpiry;
        return res.status(400).json({ message: "OAuth state has expired. Please restart the connection process." });
      }

      // Validate state matches using timing-safe comparison
      if (!timingSafeEqual(Buffer.from(state, 'hex'), Buffer.from(sessionState, 'hex'))) {
        // Clear invalid state
        delete req.session.googleOAuthState;
        delete req.session.googleOAuthStateExpiry;
        return res.status(400).json({ message: "Invalid OAuth state. Possible CSRF attack detected." });
      }

      // Clear state from session after successful validation
      delete req.session.googleOAuthState;
      delete req.session.googleOAuthStateExpiry;

      // Exchange code for tokens
      const { accessToken, refreshToken, expiresAt } = await googleCalendarService.exchangeCodeForTokens(code);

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

      res.json({ success: true, message: "Google Calendar connected successfully" });
    } catch (error) {
      console.error("Google Calendar callback error:", error);
      next(error);
    }
  });

  app.get("/api/google-calendar/calendars", requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const calendars = await googleCalendarService.listCalendars(userId);
      res.json(calendars);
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
      const { startDate, endDate, maxResults = 50 } = req.query;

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
      
      // Fetch events from Google Calendar API using primary calendar
      const response = await calendar.events.list({
        calendarId: 'primary',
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
          
          // Update stored token
          await storage.updateGoogleCalendarConnection(req.user!.id, {
            accessToken: credentials.access_token!,
            tokenExpiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : undefined
          });
          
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
      const connection = await storage.getGoogleCalendarConnection(userId);
      
      if (!connection) {
        return res.json({ connected: false });
      }

      // Test connection to ensure it's still valid
      const isValid = await googleCalendarService.testConnection(userId);
      
      if (!isValid) {
        // Mark as disconnected if test fails
        await storage.updateGoogleCalendarConnection(userId, { isConnected: false });
        return res.json({ connected: false });
      }

      res.json({
        connected: connection.isConnected,
        selectedCalendarId: connection.selectedCalendarId,
        selectedCalendarName: connection.selectedCalendarName
      });
    } catch (error) {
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
      
      // Add companyId from authenticated user
      const meetingTypeData = {
        ...validatedData,
        companyId: req.user!.companyId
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
      
      // SECURITY: Check user access to team before fetching meetings
      if (!await checkUserAccessToTeam(userId, teamId, req.user!.companyId)) {
        return res.status(403).json({ message: "Access denied to this team" });
      }
      
      const options: any = {
        limit: parseInt(limit as string),
        offset: parseInt(offset as string)
      };
      
      if (status) {
        options.status = (status as string).split(',');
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

  // 6. TEAM DATA INTEGRATION ENDPOINT
  app.get("/api/teams/:teamId/meeting-data", requireAuth, async (req, res, next) => {
    try {
      const { teamId } = req.params;
      
      // Fetch comprehensive team data for meeting context
      const [goals, todos, scorecards, headlines, teamStats] = await Promise.all([
        storage.getGoalsByTeam(teamId),
        storage.getTodosByTeam(teamId),
        storage.getScorecardsByTeam(teamId),
        storage.getHeadlines([teamId]),
        storage.getDashboardStats(teamId)
      ]);
      
      
      res.json({
        goals,
        todos,
        scorecards,
        headlines,
        stats: teamStats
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

  // ARCHITECT RECOMMENDATION: Debug endpoint to confirm session propagation
  app.get('/api/debug/session', async (req, res) => {
    const isAuthenticated = req.isAuthenticated && req.isAuthenticated();
    const user = req.user;
    
    console.log('🔍 [DEBUG-SESSION]', {
      isAuthenticated,
      hasUser: !!user,
      userId: user?.id,
      sessionId: req.sessionID?.substring(0, 8) + '***',
      cookies: !!req.headers.cookie,
      userAgent: req.headers['user-agent']?.substring(0, 50)
    });
    
    res.json({
      authenticated: isAuthenticated,
      userId: user?.id || null,
      sessionExists: !!req.sessionID,
      cookiesPresent: !!req.headers.cookie
    });
  });

  // PRODUCTION DIAGNOSTIC: Complete voice AI troubleshooting endpoint
  app.get('/api/debug/voice-config', async (req, res) => {
    const isAuthenticated = req.isAuthenticated && req.isAuthenticated();
    const user = req.user;
    
    // Environment diagnosis
    const envDiagnostics = {
      hasOpenAIKey: !!process.env.OPENAI_API_KEY,
      nodeEnv: process.env.NODE_ENV || 'not-set',
      isHTTPS: req.secure || req.headers['x-forwarded-proto'] === 'https',
      host: req.headers.host,
      origin: req.headers.origin,
      userAgent: req.headers['user-agent'],
      protocol: req.protocol
    };
    
    // WebSocket configuration
    const wsConfig = {
      expectedVoiceURL: `${envDiagnostics.isHTTPS ? 'wss' : 'ws'}://${req.headers.host}/api/voice/connect`,
      shouldUseSecure: envDiagnostics.isHTTPS,
      currentTimestamp: new Date().toISOString()
    };
    
    // Authentication diagnosis  
    const authDiagnostics = {
      isAuthenticated,
      hasUser: !!user,
      hasSessionCookie: !!req.headers.cookie,
      sessionId: req.sessionID?.substring(0, 8) + '***' || 'none'
    };
    
    console.log('🩺 [VOICE-DIAGNOSIS] Voice config requested:', {
      ...envDiagnostics,
      ...authDiagnostics,
      requestPath: req.path,
      requestIP: req.ip
    });
    
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      environment: envDiagnostics,
      websocket: wsConfig,
      authentication: authDiagnostics,
      recommendations: [
        !envDiagnostics.hasOpenAIKey && 'Missing OPENAI_API_KEY environment variable',
        !authDiagnostics.isAuthenticated && 'User not authenticated - login required for voice AI',
        !envDiagnostics.isHTTPS && 'HTTPS required for production voice AI (microphone access)',
        !authDiagnostics.hasSessionCookie && 'Missing session cookie - check authentication flow'
      ].filter(Boolean)
    });
  });
  
  return httpServer;
}
