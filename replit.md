# Overview

This is a full-stack team management and project coordination application built with React, Express, and PostgreSQL. The application provides comprehensive project management features including team organization, goal setting, project tracking, todo management, and issue tracking. It's designed to help teams collaborate effectively with features like dashboard analytics, multi-company support, and role-based access control.

# User Preferences

Preferred communication style: Simple, everyday language.

# Recent Changes

## September 30, 2025 - Voice Assistant Safari iOS Force-Close Fix & Turn Detection Improvements
- **FIXED**: "Session expired" error on Safari iOS after force-closing tab and reopening the app
- **FIXED**: AI voice assistant interrupting users mid-speech, cutting them off before they finish talking
- **ROOT CAUSES**:
  - Safari force-close doesn't trigger proper WebSocket cleanup on backend, leaving stale OpenAI sessions active
  - Turn detection settings were extremely aggressive (100ms silence threshold), causing AI to interrupt during natural breathing pauses
- **SOLUTION**: Implemented aggressive stale session cleanup + adjusted turn detection for natural conversation flow
- **FRONTEND FIXES**:
  - Added visibilitychange event listener to detect tab reactivation and trigger fresh reconnections
  - Always close and recreate WebSocket connections (never reuse)
  - Fixed critical audio playback bug where nextPlayTimeRef wasn't properly reset after reconnection, causing silent audio
  - Added comprehensive logging for connection lifecycle debugging
  - Properly null WebSocket references and clean up all resources on disconnects
- **BACKEND FIXES**:
  - Before creating new voice session, scan for and force-close any existing sessions for that userId
  - Handle specific OpenAI errors (conversation_already_has_active_response, input_audio_buffer_commit_empty) by forcing connection closure to trigger fresh reconnect
  - **TURN DETECTION IMPROVEMENTS**:
    - Increased silence_duration_ms from 100ms to 700ms (allows natural breathing pauses without interruption)
    - Adjusted threshold from 0.2 to 0.5 for balanced sensitivity
    - Increased prefix_padding_ms from 50ms to 300ms for better speech context capture
  - Added detailed logging for session creation, cleanup, and error handling
- **RESULT**: Voice assistant now reliably reconnects after Safari force-close with completely fresh OpenAI sessions, no stale session errors, proper audio playback, and natural conversation flow without cutting off users mid-speech

## September 27, 2025 - Voice AI Goals Integration Fix
- **FIXED**: Critical voice AI consistency issue where "what are my goals" requests would sometimes say no goals existed and sometimes find them, unlike "what are my todos" which worked perfectly
- **ROOT CAUSE**: Goals data structure returned complex nested objects with `milestones[]` and `teams[]` arrays, while todos returned simple flat objects. The OpenAI voice model was getting confused by the nested structures and hallucinating fake goal names instead of reading the actual goal titles
- **SOLUTION**: Simplified `getGoalsByUser()` function to return flat, simple objects exactly like `getUserTodos()` to ensure consistent voice AI processing
- **TECHNICAL DETAILS**: Removed complex nested arrays from goals data and matched the proven flat structure pattern that works perfectly for todos
- **RESULT**: Voice AI now consistently recognizes and lists real goal names like "Sign Contract", "Make my wife happy", "Win the Stanley Cup" instead of making up fake goals
- **PATTERN ESTABLISHED**: Voice AI functions work best with simple, flat data structures rather than complex nested objects

## September 26, 2025 - Google Calendar Events Title Fix
- **FIXED**: Google Calendar events displaying as "Untitled Event" instead of actual titles
- **ROOT CAUSE**: API returns events with `title` field but frontend only checked for `summary` field
- **SOLUTION**: Updated both calendar page and dashboard widget to check `googleEvent.title` first, then fallback to `googleEvent.summary`
- **AFFECTED COMPONENTS**: Calendar page week/month views and "My DayZero" dashboard widget
- **RESULT**: Events now display proper titles like "Cory and Grant Daily Alignment", "Board Meeting Prep", etc.

## September 17, 2025 - Critical Security and Data Fixes

### Goal Teams Display Issue Fixed (Production)
- **FIXED**: Goals showing "no team affiliated" on details pages despite appearing correctly when filtering by teams
- **ROOT CAUSE**: Goals with legacy team_id field not migrated to goalTeams junction table
- **SOLUTION**: Comprehensive multi-tenant secure migration system with fallback mechanism
- **IMPLEMENTATION**:
  - Added secure admin migration endpoint `/api/admin/migrate-goal-teams` (company-scoped)
  - Implemented auto-migration fallback in getGoalWithDetails() with company verification
  - Added complete data filtering to prevent cross-company data leakage
  - Fixed critical security vulnerabilities in multi-tenant data access
- **SECURITY FIXES**:
  - Enforced company-scoped data access for all goal-related data
  - Fixed SQL query issues (isNotNull vs ne for null checks)
  - Added comprehensive filtering for teams, todos, and issues
  - Prevented orphaned items from leaking across companies
  - Added authentication requirement to previously unprotected endpoints

### Goal Description Typing Interruption Bug Fix
- **FIXED**: Critical typing interruption issue in goal description fields where users' text would get "cut off mid-word"
- **ROOT CAUSE**: Multiple components using `useEditingGuard()` hooks triggered global UIInteractionContext updates on every keystroke, causing goal description textarea to re-render and lose focus during typing
- **SOLUTION**: Created isolated `IsolatedGoalDescription` component completely decoupled from the complex UIInteractionContext system while preserving all functionality
- **TECHNICAL DETAILS**: Component uses React.memo, local state management, and focused PATCH mutations to prevent interference from background processes
- **FUNCTIONALITY PRESERVED**: All editing, saving, canceling, API calls, and UI/UX features maintained
- **DEBUGGING IMPACT**: Resolved after extensive systematic debugging including context isolation, polling investigation, and component comparison testing

## September 14, 2025 - SendGrid Email Integration Setup
- **ADDED**: Complete SendGrid integration for inbound email processing to create todos automatically
- **IMPLEMENTED**: Webhook endpoint `/api/email/inbound` with comprehensive email parsing and validation
- **ADDED**: Support for SendGrid Inbound Parse with multipart/form-data payload processing
- **IMPLEMENTED**: Security features including IP allowlist verification and token-based authentication
- **ADDED**: Idempotency handling to prevent duplicate email processing using message IDs
- **ADDED**: Automatic todo creation from emails with timezone-aware due date setting
- **CONFIGURED**: Environment variables for SendGrid API key, IP verification, and token security

## September 12, 2025 - Google Calendar Integration Implementation
- **IMPLEMENTED**: Complete Google Calendar read-only integration allowing users to view calendar events alongside todos/goals
- **ADDED**: Secure OAuth2 flow with state/CSRF protection and AES-256-GCM token encryption for production security
- **ADDED**: Google Calendar settings UI in settings page with connect/disconnect functionality and connection status display
- **ADDED**: Calendar events display in blue styling on calendar page with read-only access and proper filtering
- **ADDED**: Auto-selection of primary calendar and seamless integration with existing calendar views
- **FIXED**: Critical concurrency bug preventing multi-tenant safe calendar access
- **ADDED**: Complete backend API endpoints for calendar connection management and event retrieval

## September 12, 2025 - Recurring Todo Scheduler Implementation
- **FIXED**: Critical issue where recurring todos with 'spawn_at_due_date' strategy were not being created on time
- **ADDED**: RecurringTodoScheduler that runs every 5 minutes to create new recurring todo instances when they are due
- **ADDED**: Database unique constraint on (parentTodoId, dueDate) to prevent duplicate instances
- **IMPROVED**: Recurring todo advancement logic to only progress schedule after successful instance creation
- **ENHANCED**: Weekly recurrence calculation to properly respect custom intervals > 1
- **RESOLVED**: Authentication session persistence issues that were preventing recurring management features from working
- **REMOVED**: 5 card display restriction from my-todos dashboard component per user request

# System Architecture

## Frontend Architecture
- **Framework**: React 18 with TypeScript using Vite for development and bundling
- **Styling**: Tailwind CSS with shadcn/ui component library for consistent UI design
- **State Management**: TanStack Query (React Query) for server state management and caching
- **Routing**: Wouter for lightweight client-side routing
- **Forms**: React Hook Form with Zod validation for type-safe form handling
- **Authentication**: Context-based authentication system with protected routes

## Backend Architecture  
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules
- **Authentication**: Passport.js with local strategy using session-based authentication
- **Session Storage**: PostgreSQL-backed sessions using connect-pg-simple
- **API Design**: RESTful API structure with middleware for authentication and error handling
- **Request Logging**: Custom middleware for API request/response logging

## Data Storage Architecture
- **Database**: PostgreSQL using Neon serverless database
- **ORM**: Drizzle ORM for type-safe database operations and migrations
- **Schema Design**: Multi-tenant architecture with companies, teams, users, goals, projects, todos, and issues
- **Data Relationships**: Hierarchical structure with companies containing teams, teams containing members and projects

## Authentication & Authorization
- **Strategy**: Session-based authentication with encrypted password storage using Node.js crypto
- **Security**: bcrypt-style password hashing with salt, session management with secure cookies
- **Authorization**: Role-based access control with company admin, team leader, and team member roles
- **Session Management**: PostgreSQL-backed session store for scalability

# External Dependencies

## Core Framework Dependencies
- **@neondatabase/serverless**: Neon PostgreSQL serverless database client
- **drizzle-orm**: Type-safe ORM for database operations
- **express**: Web application framework for Node.js
- **passport**: Authentication middleware with local strategy
- **@tanstack/react-query**: Server state management for React
- **node-cron**: Background task scheduling for recurring todos and milestone reminders

## UI Component Libraries
- **@radix-ui/react-***: Comprehensive set of headless UI primitives (accordion, dialog, dropdown, etc.)
- **tailwindcss**: Utility-first CSS framework
- **class-variance-authority**: Component variant management
- **lucide-react**: Icon library

## Development & Build Tools
- **vite**: Frontend build tool and development server
- **typescript**: Type checking and compilation
- **drizzle-kit**: Database migration and schema management tool
- **tsx**: TypeScript execution for development server

## Form & Validation
- **react-hook-form**: Form state management and validation
- **@hookform/resolvers**: Form validation resolvers
- **zod**: Schema validation library
- **drizzle-zod**: Integration between Drizzle and Zod for schema validation

## Additional Utilities
- **date-fns**: Date manipulation and formatting
- **wouter**: Lightweight routing library
- **cmdk**: Command palette component
- **embla-carousel-react**: Carousel component

## Email Integration
- **@sendgrid/mail**: SendGrid email service integration for outbound emails
- **multer**: Multipart form data handling for inbound email webhooks

# Environment Configuration

## Required Environment Variables
- `DATABASE_URL`: PostgreSQL database connection string (automatically configured in Replit)

## SendGrid Email Integration (Optional)
Configure these environment variables to enable email-to-todo functionality:

- `SENDGRID_API_KEY`: Your SendGrid API key for sending emails (already configured)
- `SENDGRID_INBOUND_IP_VERIFICATION`: Set to 'true' to enable IP allowlist verification (recommended for production)
- `INBOUND_EMAIL_SECRET`: Secret key for HMAC token hashing (recommended for production)

### SendGrid Inbound Parse Setup
To enable email-to-todo functionality, configure SendGrid Inbound Parse:

1. **Domain Setup**: Configure a subdomain (e.g., `inbound.day0.team`) with MX records pointing to SendGrid
2. **Webhook URL**: Set the webhook URL to `https://your-repl-domain.replit.dev/api/email/inbound`
3. **Email Format**: Users send emails to `u-{userId}-{token}@inbound.day0.team` to create todos

### Security Features
- **IP Allowlist**: Webhook endpoint verifies SendGrid IP ranges when `SENDGRID_INBOUND_IP_VERIFICATION=true`
- **Token Authentication**: Each user has a unique inbound email token for security
- **Message ID Tracking**: Prevents duplicate processing of the same email
- **Content Sanitization**: Email content is sanitized to prevent XSS attacks