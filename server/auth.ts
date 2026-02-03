import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { User as SelectUser } from "@shared/schema";
import { sendEmail } from "./email";

declare global {
  namespace Express {
    interface User extends SelectUser {}
  }
}

// User cache to reduce database lookups on every request
// Cache expires after 60 seconds to balance performance with data freshness
const userCache = new Map<string, { user: SelectUser; expiresAt: number }>();
const USER_CACHE_TTL_MS = 60 * 1000; // 60 seconds

function getCachedUser(userId: string): SelectUser | null {
  const cached = userCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }
  if (cached) {
    userCache.delete(userId);
  }
  return null;
}

function setCachedUser(user: SelectUser): void {
  userCache.set(user.id, {
    user,
    expiresAt: Date.now() + USER_CACHE_TTL_MS,
  });
}

export function invalidateUserCache(userId: string): void {
  userCache.delete(userId);
}

export function clearUserCache(): void {
  userCache.clear();
}

declare module "express-session" {
  interface SessionData {
    googleOAuthState?: string;
    googleOAuthStateExpiry?: number;
  }
}

const scryptAsync = promisify(scrypt);

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

// Session middleware export for WebSocket authentication
const isProduction = process.env.NODE_ENV === "production";
const isReplitPreview = Boolean(process.env.REPLIT_DEV_DOMAIN);

const sessionSettings: session.SessionOptions = {
  secret: process.env.SESSION_SECRET!,
  resave: false,
  saveUninitialized: false,
  store: storage.sessionStore,
  cookie: {
    secure: isProduction || isReplitPreview, 
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: (isProduction || isReplitPreview) ? "none" : "lax" as const
  }
};

export const sessionMiddleware = session(sessionSettings);

export function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(sessionMiddleware);
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy(async (username, password, done) => {
      const user = await storage.getUserByUsername(username);
      if (!user || !(await comparePasswords(password, user.password))) {
        return done(null, false);
      } else {
        return done(null, user);
      }
    }),
  );

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id: string, done) => {
    try {
      // Check cache first to reduce database load
      const cachedUser = getCachedUser(id);
      if (cachedUser) {
        return done(null, cachedUser);
      }
      
      const user = await storage.getUser(id);
      if (!user) {
        return done(null, false);
      }
      
      // Cache the user for subsequent requests
      setCachedUser(user);
      done(null, user);
    } catch (error) {
      done(error, null);
    }
  });

  app.post("/api/register", async (req, res, next) => {
    try {
      const existingUser = await storage.getUserByUsername(req.body.username);
      if (existingUser) {
        return res.status(400).send("Username already exists");
      }

      // Get or create company based on the companyId (which is actually company name)
      let company;
      let isNewCompany = false;
      const companyName = req.body.companyId;
      
      // Try to find existing company by name
      const existingCompanies = await storage.getAllCompanies();
      company = existingCompanies.find(c => c.name.toLowerCase() === companyName.toLowerCase());
      
      // If company doesn't exist, create it
      if (!company) {
        company = await storage.createCompany({ name: companyName });
        isNewCompany = true;
      }

      // Check if this is the first user in the company
      const existingUsersInCompany = await storage.getUsersByCompany(company.id);
      const isFirstUser = existingUsersInCompany.length === 0;
      
      // Set role: if first user in company or new company, make them admin
      const userRole = (isFirstUser || isNewCompany) ? "company_admin" : (req.body.role || "team_member");

      const user = await storage.createUser({
        ...req.body,
        role: userRole,
        companyId: company.id,  // Use the actual company ID
        password: await hashPassword(req.body.password),
      });

      // Add user to company in the user_companies junction table
      await storage.addUserToCompany(user.id, company.id, userRole, isNewCompany || isFirstUser);

      // Create a private team for the user named after them
      const privateTeam = await storage.createTeam({
        name: `${req.body.name}'s Private Space`,
        description: `Private workspace for ${req.body.name}`,
        companyId: company.id,
        leaderId: user.id,
        isPrivate: true,
        isPersonalSpace: true,
      });

      // Add the user to their private team
      await storage.addTeamMember({
        teamId: privateTeam.id,
        userId: user.id,
      });

      req.login(user, (err) => {
        if (err) return next(err);
        // Sanitize user object - remove sensitive fields
        const { limitlessApiKey, ...sanitizedUser } = user;
        res.status(201).json(sanitizedUser);
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/login", passport.authenticate("local"), async (req, res) => {
    try {
      // Update last login and online status
      await storage.updateUserLastLogin(req.user!.id);
      invalidateUserCache(req.user!.id);
      // Sanitize user object - remove sensitive fields
      const { limitlessApiKey, ...sanitizedUser } = req.user!;
      res.status(200).json(sanitizedUser);
    } catch (error) {
      console.error('Error updating last login:', error);
      // Sanitize user object - remove sensitive fields
      const { limitlessApiKey, ...sanitizedUser } = req.user!;
      res.status(200).json(sanitizedUser); // Still return success even if tracking fails
    }
  });

  app.post("/api/logout", async (req, res, next) => {
    try {
      if (req.user) {
        // Mark user as offline when they logout
        await storage.updateUserPresence(req.user.id, false);
        invalidateUserCache(req.user.id);
      }
      req.logout((err) => {
        if (err) return next(err);
        res.sendStatus(200);
      });
    } catch (error) {
      console.error('Error updating user presence on logout:', error);
      if (req.user) {
        invalidateUserCache(req.user.id);
      }
      req.logout((err) => {
        if (err) return next(err);
        res.sendStatus(200);
      });
    }
  });

  app.get("/api/user", async (req, res, next) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    try {
      // Try cache first for better performance
      let user = getCachedUser(req.user!.id);
      if (!user) {
        user = await storage.getUser(req.user!.id);
        if (user) setCachedUser(user);
      }
      if (!user) return res.sendStatus(404);
      
      // Sanitize user object - remove sensitive fields like API keys
      const { limitlessApiKey, ...sanitizedUser } = user;
      res.json(sanitizedUser);
    } catch (error) {
      next(error);
    }
  });

  // Password reset endpoints
  app.post("/api/auth/forgot-password", async (req, res, next) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ error: "Email is required" });
      }

      // Find user by email (which is stored as username)
      const user = await storage.getUserByUsername(email);
      
      if (!user) {
        // For security, don't reveal if email exists - always return success
        return res.status(200).json({ message: "If an account with that email exists, a password reset link has been sent." });
      }

      // Generate secure reset token
      const resetToken = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiry

      // Store the token in database
      await storage.setPasswordResetToken(user.id, resetToken, expiresAt);

      // Send password reset email using centralized email service
      // Construct reset URL
      const resetUrl = `${req.protocol}://${req.get('host')}/auth?reset=${resetToken}`;

      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Password Reset Request</h2>
          <p>Hello ${user.name},</p>
          <p>You requested a password reset for your DayZero.TEAM account.</p>
          <p>Click the link below to reset your password:</p>
          <p><a href="${resetUrl}" style="background: #0066cc; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block;">Reset Password</a></p>
          <p>This link will expire in 1 hour.</p>
          <p>If you didn't request this password reset, please ignore this email.</p>
          <p>Best regards,<br>The DayZero.TEAM Team</p>
        </div>
      `;

      const emailText = `Hello ${user.name},

You requested a password reset for your DayZero.TEAM account.

Click the link below to reset your password:
${resetUrl}

This link will expire in 1 hour.

If you didn't request this password reset, please ignore this email.

Best regards,
The DayZero.TEAM Team`;

      const emailSent = await sendEmail({
        to: email,
        subject: 'Password Reset - DayZero.TEAM',
        text: emailText,
        html: emailHtml,
      });

      if (emailSent) {
        console.log('✅ Password reset email sent successfully to:', email);
      } else {
        console.error('❌ Failed to send password reset email to:', email);
        // Continue without failing - token is still valid in database
      }

      res.status(200).json({ message: "If an account with that email exists, a password reset link has been sent." });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/auth/reset-password", async (req, res, next) => {
    try {
      const { token, password } = req.body;
      
      if (!token || !password) {
        return res.status(400).json({ error: "Token and password are required" });
      }

      if (password.length < 8) {
        return res.status(400).json({ error: "Password must be at least 8 characters long" });
      }

      // Find user by valid reset token
      const user = await storage.getUserByPasswordResetToken(token);
      
      if (!user) {
        return res.status(400).json({ error: "Invalid or expired reset token" });
      }

      // Hash the new password
      const hashedPassword = await hashPassword(password);

      // Update user's password
      await storage.updateUser(user.id, { password: hashedPassword });
      invalidateUserCache(user.id);

      // Clear the reset token
      await storage.clearPasswordResetToken(user.id);

      res.status(200).json({ message: "Password successfully reset" });
    } catch (error) {
      next(error);
    }
  });
}
