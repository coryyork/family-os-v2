import express, { type Request, Response, NextFunction, type Express } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { db } from "./db";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { milestoneReminderScheduler } from "./milestone-reminder-scheduler";
import { recurringTodoScheduler } from "./recurring-todo-scheduler";
import { metricReminderScheduler } from "./metric-reminder-scheduler";
import { ringChallengeScheduler } from "./ring-challenge-scheduler";
import { dailyPulseReminderScheduler } from "./daily-pulse-reminder-scheduler";
import { initLimitlessProcessor } from "./limitless-processor";
import { initRecordingProcessor, startRecordingProcessor } from "./recording-processor";
import { seedTodoTemplates, seedQuizTemplates, seedDefaultMeetingAgendasForAllTeams, seedFamilyMeetingTemplatesForAllTeams } from "./seed-templates";
import { initializeWarGameScheduler, runCatchUpSeasonCheck } from "./war-game-scheduler";
import { staleUpdateReminderScheduler } from "./stale-update-reminder-scheduler";
import { integratorScheduler } from "./integrator-scheduler";
import { notificationCleanupScheduler } from "./notification-cleanup-scheduler";

async function bootstrapDrizzleJournalIfNeeded(migrationsFolder: string) {
  // Some dev databases were originally created via `drizzle-kit push` rather
  // than via the migrator, so `drizzle.__drizzle_migrations` is empty but the
  // baseline schema (migration 0000) is already live. Running the migrator
  // unconditionally would try to re-execute 0000's non-idempotent CREATE TABLE
  // statements and fail. Detect that case and pre-seed 0000 as already
  // applied so the migrator only runs 0001+ (all of which are written with
  // IF NOT EXISTS / DROP IF EXISTS / EXCEPTION-guarded blocks).
  await db.execute(sql`CREATE SCHEMA IF NOT EXISTS drizzle`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
    id SERIAL PRIMARY KEY,
    hash text NOT NULL,
    created_at bigint
  )`);

  const existing = await db.execute(sql`SELECT COUNT(*)::int AS c FROM drizzle.__drizzle_migrations`);
  const count = Number((existing.rows?.[0] as any)?.c ?? 0);
  if (count > 0) return;

  // Empty journal — is the schema actually empty too?
  const baselineCheck = await db.execute(sql`SELECT to_regclass('public.companies') AS t`);
  const baselineExists = (baselineCheck.rows?.[0] as any)?.t != null;
  if (!baselineExists) return; // virgin DB, let migrator run everything

  const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
  const baselineEntry = journal.entries?.find((e: any) => e.idx === 0);
  if (!baselineEntry) return;
  const baselineSql = fs.readFileSync(
    path.join(migrationsFolder, `${baselineEntry.tag}.sql`),
    "utf8",
  );
  const hash = crypto.createHash("sha256").update(baselineSql).digest("hex");
  log(`Drizzle journal empty but baseline schema present — marking ${baselineEntry.tag} as already applied`);
  await db.execute(sql`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES (${hash}, ${baselineEntry.when})`);
}

async function runStartupMigrations() {
  // Apply any pending SQL files in migrations/ to the live database.
  // Drizzle's migrator tracks applied migrations in
  // `drizzle.__drizzle_migrations` and runs each file inside a transaction,
  // respecting `--> statement-breakpoint` markers. Re-runs are no-ops.
  const migrationsFolder = path.resolve(import.meta.dirname, "..", "migrations");
  try {
    await bootstrapDrizzleJournalIfNeeded(migrationsFolder);
    log(`Applying pending DB migrations from ${migrationsFolder}...`);
    await migrate(db, { migrationsFolder });
    log("✓ DB migrations up to date");
  } catch (err) {
    console.error("FATAL: failed to apply database migrations:", err);
    throw err;
  }

  // Ad-hoc, idempotent fixups that pre-date the migrations folder.
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS share_location boolean DEFAULT true`);
  await db.execute(sql`UPDATE users SET is_super_admin = true WHERE username = 'cory@webware.io'`);
}

// Validate required environment variables before starting
function validateEnvironment() {
  const requiredVars = ['DATABASE_URL'];
  const optionalVars = [
    'SENDGRID_API_KEY',
    'SENDGRID_INBOUND_IP_VERIFICATION', 
    'INBOUND_EMAIL_SECRET'
  ];
  
  const missingVars = requiredVars.filter(varName => !process.env[varName]);
  
  if (missingVars.length > 0) {
    throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
  }
  
  // Log optional environment variable status for SendGrid integration
  optionalVars.forEach(varName => {
    if (process.env[varName]) {
      log(`✓ ${varName} is configured`);
    } else {
      log(`ℹ ${varName} not set (optional for SendGrid integration)`);
    }
  });
  
  log('✓ All required environment variables are set');
}

// Asynchronous scheduler initialization to avoid blocking server readiness
async function initializeSchedulersAsync() {
  log('🔄 Initializing schedulers asynchronously...');
  
  // Initialize and start milestone reminder scheduler
  try {
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay to ensure server is fully ready
    milestoneReminderScheduler.initialize();
    milestoneReminderScheduler.start();
    log('📅 Milestone reminder scheduler initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize milestone reminder scheduler:', error);
    // Don't fail the server startup for scheduler issues
  }

  // Initialize and start recurring todo scheduler
  try {
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between initializations
    recurringTodoScheduler.initialize();
    recurringTodoScheduler.start();
    log('🔄 Recurring todo scheduler initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize recurring todo scheduler:', error);
    // Don't fail the server startup for scheduler issues
  }

  // Initialize and start metric reminder scheduler
  try {
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between initializations
    metricReminderScheduler.initialize();
    metricReminderScheduler.start();
    log('📊 Metric reminder scheduler initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize metric reminder scheduler:', error);
    // Don't fail the server startup for scheduler issues
  }

  // Initialize and start ring challenge scheduler
  try {
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between initializations
    ringChallengeScheduler.start();
    log('🏆 Ring challenge scheduler initialized and started successfully');
    
    // Run catch-up evaluation to process any missed days
    setTimeout(async () => {
      try {
        log('🔄 Running catch-up ring challenge evaluation...');
        await ringChallengeScheduler.triggerManualEvaluation();
        log('✅ Catch-up ring challenge evaluation completed');
      } catch (err) {
        console.error('❌ Catch-up ring challenge evaluation failed:', err);
      }
    }, 5000); // Wait 5 seconds after startup to allow other systems to initialize
  } catch (error) {
    console.error('❌ Failed to initialize ring challenge scheduler:', error);
    // Don't fail the server startup for scheduler issues
  }

  // Initialize and start daily pulse reminder scheduler
  try {
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between initializations
    dailyPulseReminderScheduler.initialize();
    dailyPulseReminderScheduler.start();
    log('📅 Daily pulse reminder scheduler initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize daily pulse reminder scheduler:', error);
    // Don't fail the server startup for scheduler issues
  }

  // Initialize stale update reminder scheduler
  try {
    await new Promise(resolve => setTimeout(resolve, 100));
    staleUpdateReminderScheduler.initialize();
    staleUpdateReminderScheduler.start();
    log('🔔 Stale update reminder scheduler initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize stale update reminder scheduler:', error);
  }

  // Initialize integrator scheduler
  try {
    await new Promise(resolve => setTimeout(resolve, 100));
    integratorScheduler.initialize();
    integratorScheduler.start();
    log('🔍 Integrator scheduler initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize integrator scheduler:', error);
  }

  // Initialize notification cleanup scheduler
  try {
    notificationCleanupScheduler.initialize();
    notificationCleanupScheduler.start();
    log('🧹 Notification cleanup scheduler initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize notification cleanup scheduler:', error);
    // Don't fail the server startup for scheduler issues
  }

  // Initialize Limitless transcript processor
  try {
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between initializations
    initLimitlessProcessor();
    log('🎙️ Limitless transcript processor initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize Limitless processor:', error);
    // Don't fail the server startup for processor issues
  }

  // Initialize recording processor to handle stuck recordings
  try {
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between initializations
    initRecordingProcessor();
    startRecordingProcessor();
    log('📹 Recording processor initialized and started successfully');
  } catch (error) {
    console.error('❌ Failed to initialize recording processor:', error);
    // Don't fail the server startup for processor issues
  }

  // Initialize War Game scheduler for season transitions
  try {
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between initializations
    initializeWarGameScheduler();
    log('🎮 War Game scheduler initialized and started successfully');
    
    // Run catch-up season check to process any missed transitions
    setTimeout(async () => {
      try {
        await runCatchUpSeasonCheck();
      } catch (err) {
        console.error('❌ Catch-up War Game season check failed:', err);
      }
    }, 8000); // Wait 8 seconds after startup
  } catch (error) {
    console.error('❌ Failed to initialize War Game scheduler:', error);
    // Don't fail the server startup for scheduler issues
  }
  
  log('✅ All schedulers initialized successfully');
}

// Asynchronous serving setup to avoid blocking server startup
async function setupServingAsync(app: Express, server: any, environment: string) {
  log('🔧 Setting up serving configuration asynchronously...');
  
  try {
    if (environment === "development") {
      log('⚡ Setting up Vite development server...');
      await setupVite(app, server);
      log('✓ Vite development server ready');
    } else {
      log('📁 Setting up static file serving...');
      app.use((req, res, next) => {
        const accept = req.headers.accept || '';
        if (accept.includes('text/html') || req.path === '/' || !req.path.includes('.')) {
          res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          res.set('Pragma', 'no-cache');
          res.set('Expires', '0');
        }
        next();
      });
      serveStatic(app);
      log('✓ Static file serving ready');
    }
    log('✅ Serving configuration completed');
  } catch (error) {
    console.error('❌ Failed to setup serving configuration:', error);
    // Don't fail the server for serving setup issues in async mode
  }
}

// Set up global error handlers
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  milestoneReminderScheduler.stop();
  recurringTodoScheduler.stop();
  metricReminderScheduler.stop();
  ringChallengeScheduler.stop();
  dailyPulseReminderScheduler.stop();
  staleUpdateReminderScheduler.stop();
  integratorScheduler.stop();
  notificationCleanupScheduler.stop();
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  milestoneReminderScheduler.stop();
  recurringTodoScheduler.stop();
  metricReminderScheduler.stop();
  ringChallengeScheduler.stop();
  dailyPulseReminderScheduler.stop();
  staleUpdateReminderScheduler.stop();
  integratorScheduler.stop();
  notificationCleanupScheduler.stop();
  process.exit(1);
});

// Graceful shutdown handlers
process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully...');
  milestoneReminderScheduler.stop();
  recurringTodoScheduler.stop();
  metricReminderScheduler.stop();
  ringChallengeScheduler.stop();
  dailyPulseReminderScheduler.stop();
  staleUpdateReminderScheduler.stop();
  integratorScheduler.stop();
  notificationCleanupScheduler.stop();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  milestoneReminderScheduler.stop();
  recurringTodoScheduler.stop();
  metricReminderScheduler.stop();
  ringChallengeScheduler.stop();
  dailyPulseReminderScheduler.stop();
  staleUpdateReminderScheduler.stop();
  integratorScheduler.stop();
  notificationCleanupScheduler.stop();
  process.exit(0);
});

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

const APP_VERSION = Date.now().toString();

app.use((req, res, next) => {
  if (req.path.startsWith("/api")) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
  }
  next();
});

app.get('/api/version', (_req, res) => {
  res.json({ version: APP_VERSION });
});

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

async function startServer() {
  try {
    log('🚀 Starting server initialization...');
    
    // Start environment validation and route registration in parallel
    validateEnvironment();
    
    log('📡 Registering routes...');
    const server = await registerRoutes(app);
    log('✓ Routes registered successfully');
    
    // Run DB migrations (idempotent - safe to run on every startup)
    await runStartupMigrations();

    // Seed default data (templates, etc.)
    await seedTodoTemplates();
    await seedQuizTemplates();
    await seedDefaultMeetingAgendasForAllTeams();
    await seedFamilyMeetingTemplatesForAllTeams();

    // Serve SEO files (robots.txt, sitemap.xml) from public directory
    app.get('/robots.txt', (_req, res) => {
      res.type('text/plain');
      res.sendFile('robots.txt', { root: './public' });
    });

    app.get('/sitemap.xml', (_req, res) => {
      res.type('application/xml');
      res.sendFile('sitemap.xml', { root: './public' });
    });

    app.use("/api/*", (_req: Request, res: Response) => {
      res.status(404).json({ message: "API route not found" });
    });

    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";
      
      console.error('Express error handler caught:', err);
      res.status(status).json({ message });
    });

    // Determine environment early
    const environment = app.get("env") || process.env.NODE_ENV || "development";
    const port = parseInt(process.env.PORT || '5000', 10);
    
    log(`🌍 Environment: ${environment}`);
    log(`🔌 Starting HTTP server on port ${port}...`);
    
    // Start server immediately and configure serving asynchronously
    await new Promise<void>((resolve, reject) => {
      const serverInstance = server.listen({
        port,
        host: "0.0.0.0",
        reusePort: true,
      }, (err?: Error) => {
        if (err) {
          reject(err);
        } else {
          log(`✅ Server successfully started on port ${port}`);
          log(`🌐 Application ready at http://0.0.0.0:${port}`);
          
          // Setup serving and schedulers asynchronously after server is ready
          setImmediate(async () => {
            await setupServingAsync(app, server, environment);
            await initializeSchedulersAsync();
          });
          
          resolve();
        }
      });
      
      serverInstance.on('error', (error) => {
        console.error('Server error:', error);
        reject(error);
      });
    });
    
  } catch (error) {
    console.error('❌ Server startup failed:', error);
    console.error('Stack trace:', error instanceof Error ? error.stack : 'No stack trace available');
    process.exit(1);
  }
}

// Start the server
startServer();
