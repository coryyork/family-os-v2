import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { User as SelectUser } from "@shared/schema";
import sgMail from "@sendgrid/mail";

declare global {
  namespace Express {
    interface User extends SelectUser {}
  }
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
  name: "dayzero.sid.v2", // Force new cookie for Safari iOS WebSocket fix
  cookie: {
    secure: isProduction || isReplitPreview, 
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    // Use "lax" for better Safari iOS WebSocket compatibility
    // "lax" works for same-site WebSocket connections and is more reliable on Safari
    sameSite: "lax" as const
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
      const user = await storage.getUser(id);
      if (!user) {
        return done(null, false);
      }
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

      // Create a private team for the user named after them
      const privateTeam = await storage.createTeam({
        name: `${req.body.name}'s Private Space`,
        description: `Private workspace for ${req.body.name}`,
        companyId: company.id,
        leaderId: user.id,
      });

      // Add the user to their private team
      await storage.addTeamMember({
        teamId: privateTeam.id,
        userId: user.id,
      });

      req.login(user, (err) => {
        if (err) return next(err);
        res.status(201).json(user);
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/login", passport.authenticate("local"), async (req, res) => {
    try {
      // Update last login and online status
      await storage.updateUserLastLogin(req.user!.id);
      res.status(200).json(req.user);
    } catch (error) {
      console.error('Error updating last login:', error);
      res.status(200).json(req.user); // Still return success even if tracking fails
    }
  });

  app.post("/api/logout", async (req, res, next) => {
    try {
      if (req.user) {
        // Mark user as offline when they logout
        await storage.updateUserPresence(req.user.id, false);
      }
      req.logout((err) => {
        if (err) return next(err);
        res.sendStatus(200);
      });
    } catch (error) {
      console.error('Error updating user presence on logout:', error);
      req.logout((err) => {
        if (err) return next(err);
        res.sendStatus(200);
      });
    }
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      const user = await storage.getUserByUsername(email);
      
      // Always return success for security (don't reveal if email exists)
      if (!user) {
        return res.status(200).json({ message: "If the email exists, a reset link has been sent" });
      }

      // Generate reset token
      const resetToken = randomBytes(32).toString("hex");
      const resetTokenHash = await hashPassword(resetToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now

      // Save reset token to database
      await storage.updatePasswordResetToken(user.id, resetTokenHash, expiresAt);

      // Get SendGrid client and send email
      const { getUncachableSendGridClient } = await import("./sendgrid");
      const { client, fromEmail } = await getUncachableSendGridClient();
      
      const resetUrl = `${process.env.NODE_ENV === 'production' ? 'https://' : 'http://'}${req.get('host')}/reset-password?token=${resetToken}&email=${encodeURIComponent(email)}`;
      
      const msg = {
        to: email,
        from: fromEmail,
        subject: "Password Reset - DayZero.TEAM",
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2>Reset Your Password</h2>
            <p>You requested to reset your password for DayZero.TEAM.</p>
            <p>Click the link below to reset your password. This link will expire in 1 hour.</p>
            <p style="margin: 30px 0;">
              <a href="${resetUrl}" style="background-color: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
                Reset Password
              </a>
            </p>
            <p>Or copy and paste this link in your browser:</p>
            <p style="word-break: break-all; color: #6B7280;">${resetUrl}</p>
            <p style="margin-top: 30px; color: #6B7280; font-size: 14px;">
              If you didn't request this, please ignore this email.
            </p>
          </div>
        `
      };

      await client.send(msg);

      res.status(200).json({ message: "If the email exists, a reset link has been sent" });
    } catch (error) {
      console.error('Error in forgot password:', error);
      res.status(500).json({ message: "Failed to process password reset request" });
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { email, token, password } = req.body;
      
      if (!email || !token || !password) {
        return res.status(400).json({ message: "Email, token, and password are required" });
      }

      const user = await storage.getUserByUsername(email);
      
      if (!user || !user.passwordResetToken || !user.passwordResetExpiresAt) {
        return res.status(400).json({ message: "Invalid or expired reset token" });
      }

      // Check if token is expired
      if (new Date() > user.passwordResetExpiresAt) {
        return res.status(400).json({ message: "Reset token has expired" });
      }

      // Verify token
      const isValidToken = await comparePasswords(token, user.passwordResetToken);
      if (!isValidToken) {
        return res.status(400).json({ message: "Invalid reset token" });
      }

      // Hash new password and update user
      const hashedPassword = await hashPassword(password);
      await storage.updatePassword(user.id, hashedPassword);
      
      // Clear reset token
      await storage.clearPasswordResetToken(user.id);

      // Auto-login the user after successful password reset
      req.login(user, async (err) => {
        if (err) {
          console.error('Error auto-logging in after password reset:', err);
          return res.status(200).json({ message: "Password reset successful. Please login." });
        }
        
        // Update last login
        await storage.updateUserLastLogin(user.id);
        res.status(200).json({ message: "Password reset successful", user });
      });
    } catch (error) {
      console.error('Error in reset password:', error);
      res.status(500).json({ message: "Failed to reset password" });
    }
  });

  app.get("/api/user", async (req, res, next) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    try {
      const user = await storage.getUser(req.user!.id);
      if (!user) return res.sendStatus(404);
      res.json(user);
    } catch (error) {
      next(error);
    }
  });

  // Session diagnostics endpoint for debugging production WebSocket issues
  app.get("/api/session-diagnostics", async (req, res) => {
    const session = req.session as any;
    const diagnostics = {
      authenticated: req.isAuthenticated(),
      hasSession: !!req.session,
      hasPassport: !!session?.passport,
      hasUser: !!session?.passport?.user,
      userId: session?.passport?.user || null,
      hasCookie: !!req.headers.cookie,
      cookieHeader: req.headers.cookie?.substring(0, 50) + '...', // Truncate for safety
      protocol: req.protocol,
      secure: req.secure,
      hostname: req.hostname,
      headers: {
        'x-forwarded-proto': req.headers['x-forwarded-proto'],
        'x-forwarded-host': req.headers['x-forwarded-host'],
        origin: req.headers.origin,
        userAgent: req.headers['user-agent']
      }
    };
    res.json(diagnostics);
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

      // Configure SendGrid if not already configured
      if (process.env.SENDGRID_API_KEY) {
        sgMail.setApiKey(process.env.SENDGRID_API_KEY);

        // Construct reset URL
        const resetUrl = `${req.protocol}://${req.get('host')}/auth?reset=${resetToken}`;

        const msg = {
          to: email,
          from: process.env.SENDGRID_FROM_EMAIL || 'noreply@day0.team',
          subject: 'Password Reset - DayZero.TEAM',
          html: `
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
          `,
        };

        try {
          await sgMail.send(msg);
          console.log('✅ Password reset email sent successfully to:', email);
        } catch (emailError: any) {
          console.error('❌ Error sending password reset email:', emailError);
          console.error('📧 Email details:', JSON.stringify(msg, null, 2));
          if (emailError?.response?.body?.errors) {
            console.error('🔍 SendGrid specific errors:', emailError.response.body.errors);
          }
          // Continue without failing - token is still valid
        }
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

      if (password.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters long" });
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

      // Clear the reset token
      await storage.clearPasswordResetToken(user.id);

      res.status(200).json({ message: "Password successfully reset" });
    } catch (error) {
      next(error);
    }
  });
}
