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

const scryptAsync = promisify(scrypt);

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

export async function generateUniqueEmail(username: string): Promise<string> {
  // Create a base email from username, removing special characters and making lowercase
  const cleanUsername = username.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const domain = "todomail.com";
  
  // Try the clean username first
  let potentialEmail = `${cleanUsername}@${domain}`;
  let isUnique = await checkEmailUniqueness(potentialEmail);
  
  // If not unique, add a random suffix
  let counter = 1;
  while (!isUnique && counter < 1000) {
    const randomSuffix = randomBytes(3).toString('hex');
    potentialEmail = `${cleanUsername}_${randomSuffix}@${domain}`;
    isUnique = await checkEmailUniqueness(potentialEmail);
    counter++;
  }
  
  // Fallback to UUID-based email if still not unique
  if (!isUnique) {
    const randomId = randomBytes(8).toString('hex');
    potentialEmail = `user_${randomId}@${domain}`;
  }
  
  return potentialEmail;
}

async function checkEmailUniqueness(email: string): Promise<boolean> {
  try {
    const existingUser = await storage.getUserByEmail(email);
    return !existingUser;
  } catch (error) {
    return true; // If error checking, assume it's unique
  }
}

async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

export function setupAuth(app: Express) {
  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    store: storage.sessionStore,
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

      // Generate unique email address
      const uniqueEmail = await generateUniqueEmail(req.body.username);

      const user = await storage.createUser({
        ...req.body,
        role: userRole,
        companyId: company.id,  // Use the actual company ID
        email: uniqueEmail,  // Add the generated email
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
