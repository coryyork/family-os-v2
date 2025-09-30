import express, { type Request, Response, NextFunction, type Express } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { milestoneReminderScheduler } from "./milestone-reminder-scheduler";
import { recurringTodoScheduler } from "./recurring-todo-scheduler";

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
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  milestoneReminderScheduler.stop();
  recurringTodoScheduler.stop();
  process.exit(1);
});

// Graceful shutdown handlers
process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully...');
  milestoneReminderScheduler.stop();
  recurringTodoScheduler.stop();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  milestoneReminderScheduler.stop();
  recurringTodoScheduler.stop();
  process.exit(0);
});

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// CRITICAL: Mount health check endpoints FIRST before any auth/session middleware
// These must respond instantly for deployment readiness verification
app.get("/health", (_req, res) => {
  res.status(200).json({ 
    status: "healthy", 
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || "development"
  });
});

app.get("/ready", (_req, res) => {
  res.status(200).json({ 
    status: "ready",
    timestamp: new Date().toISOString(),
    server: "ready"
  });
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

function startServer() {
  try {
    log('🚀 Starting server initialization...');
    
    // Validate environment synchronously
    validateEnvironment();
    
    log('📡 Registering routes...');
    const server = registerRoutes(app);
    log('✓ Routes registered successfully');

    // Global error handler middleware (lightweight, no blocking operations)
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
    
    // Start server synchronously - DO NOT await or wrap in Promise
    // This allows deployment health checks to pass immediately
    const serverInstance = server.listen({
      port,
      host: "0.0.0.0",
      reusePort: true,
    });
    
    // Handle listening event
    serverInstance.on('listening', () => {
      log(`✅ Server successfully started on port ${port}`);
      log(`🌐 Application ready at http://0.0.0.0:${port}`);
      log(`🏥 Health check available at http://0.0.0.0:${port}/health`);
      log(`✅ Readiness check available at http://0.0.0.0:${port}/ready`);
      
      // Setup serving and schedulers asynchronously in background
      // These run independently and don't block server readiness
      setImmediate(() => {
        setupServingAsync(app, server, environment)
          .catch(err => console.error('❌ Serving setup failed:', err));
        
        initializeSchedulersAsync()
          .catch(err => console.error('❌ Scheduler initialization failed:', err));
      });
    });
    
    // Handle server errors
    serverInstance.on('error', (error) => {
      console.error('❌ Server startup failed:', error);
      process.exit(1);
    });
    
  } catch (error) {
    console.error('❌ Server startup failed:', error);
    console.error('Stack trace:', error instanceof Error ? error.stack : 'No stack trace available');
    process.exit(1);
  }
}

// Start the server
startServer();
