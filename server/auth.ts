import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { User as SelectUser } from "@shared/schema";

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

export function setupAuth(app: Express) {
  // Only treat as production if NODE_ENV is explicitly set to production
  // Don't use REPLIT_DEV_DOMAIN for cookie security decisions in development
  const isProduction = process.env.NODE_ENV === "production";
  
  // Special handling for Replit preview environments to support Safari
  const isReplitPreview = Boolean(process.env.REPLIT_DEV_DOMAIN);
  
  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    store: storage.sessionStore,
    cookie: {
      // For Safari in Replit iframe: must use secure cookies with sameSite: "none"
      secure: isProduction || isReplitPreview, 
      httpOnly: true, // Prevent XSS attacks
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      // Safari in iframe requires sameSite: "none" with secure: true
      sameSite: (isProduction || isReplitPreview) ? "none" : "lax" as const
    }
  };

  app.set("trust proxy", 1);
  app.use(session(sessionSettings));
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
}
