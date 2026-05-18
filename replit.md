# Overview

This full-stack application provides comprehensive team management and project coordination. It offers features for team organization, goal setting, project and todo tracking, and issue management. Key capabilities include dashboard analytics, multi-company support, role-based access control, and integrated video conferencing, aiming to streamline team workflows and enhance productivity. The project focuses on creating an intuitive platform for modern teams to achieve their objectives efficiently.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Core Technologies
- **Frontend**: React 18 with TypeScript and Vite, styled with Tailwind CSS and shadcn/ui. Utilizes TanStack Query for server state, Wouter for routing, and React Hook Form with Zod for forms.
- **Backend**: Node.js with Express.js and TypeScript. Authentication is session-based using Passport.js with PostgreSQL for storage.
- **Database**: PostgreSQL (Neon serverless) with Drizzle ORM.
- **Authentication & Authorization**: Session-based with role-based access control (company admin, team leader, team member, super admin).

## UI/UX Decisions
- Consistent and responsive UI leveraging shadcn/ui.
- Touch-friendly controls and dynamic content display.
- A "My Day Zero Page" providing aggregated data independent of team selection.

## Key Features & Implementations
- **Multi-Organization Support**: Enables users to manage multiple organizations with data isolation enforced at the API layer. Includes private team spaces visible only to members and isolated personal spaces accessible only to their owner.
- **Dual-Layer Timezone Model**: Supports organization-level timezones for shared features and individual user timezones for personalized display.
- **Goal & Project Management**: Features pulse metrics, dynamic meeting content, scorecard management, and cross-team metric sharing. Public goal sharing allows external visitors to view and contribute to goals, with notification systems for interactions. **Milestone-to-Todo Sync**: When a milestone is assigned to someone, a linked todo is automatically created. Changes to the milestone (title, due date, completion, assignee) sync one-way to the linked todo. Uses database transactions with row-level locking for data integrity.
- **Public Voting**: Allows creation of publicly accessible voting templates for external participation, tracking votes from both authenticated users and anonymous visitors.
- **Accountability & Task Management**: Includes Daily Pulse accountability, recurring todo scheduling, file attachments, and a Todo Templates Library with specialized tools (e.g., ICE Framework, AI Prompt Assistant). Features timezone-aware daily pulse email reminders and voice input for item creation using AI transcription and parsing. **Stale Update Reminders**: Goals and issues not updated in 7+ days trigger in-app notifications and email alerts to their assignees at 9 AM in their org's timezone. De-duplicated (3-day cooldown) to prevent spam. Uses `updatedAt` columns on goals and issues tables.
- **Geolocation-Based Presence**: User location detection uses Browser Geolocation API with Nominatim reverse geocoding for accurate city/country display. Falls back to timezone-based inference if geolocation is denied. Location shown in the "Online Now" dashboard widget with city and country.
- **Communication & Collaboration**: Integrated Daily.co video conferencing with personal rooms, recording, and transcription. Features live room presence indicators showing who is currently in each room (updated every 10 seconds) with LIVE badges and green glow effects for active rooms. Supports social engagement features like likes, comments, and user mentions in recordings with notifications. Loom-style picture-in-picture screen recording is also supported. **Recordings AI Tools**: Zero AI can search Daily.co meeting recordings (title/summary/transcript), summarize them, extract decisions/action items as confirmable proposals, find recordings about a topic/goal/person, and pull speaker-attributed quotes — all permission-scoped to recordings the user can already see (own + team room membership). Tools (`search_recordings`, `get_recording`, `get_recording_transcript`, `summarize_recording`, `extract_action_items`, `find_recordings_about`, `get_participant_mentions`) are registered in the on-demand voice `recordings` tool group and also available to the chat assistant. `get_meeting_prep` also surfaces recent recordings for the team.
- **Meeting Agenda Manager**: Configurable meeting agendas with timed sections and mandatory meeting rating submissions.
- **Follow System**: Users can follow various entities (todos, issues, goals, metrics) to receive in-app and email notifications on updates.
- **AI Integration**: AI Assistant with cross-team knowledge search, real-time updates, and AI-powered process map creation. Includes web search capabilities via Perplexity API and a Limitless Transcript Processor for converting voice recordings into tasks. **Voice AI uses OpenAI Realtime GA API** (`gpt-realtime` model via WebSocket) with lazy tool loading (23 core tools + 12 on-demand groups loaded via `load_tools` meta-tool). Migrated from deprecated beta API (Feb 2026). **AI Integrator Role**: The AI assistant has an Integrator personality (from Traction/EOS) that proactively monitors company health, flags accountability gaps, and provides cross-team analysis. Includes `get_integrator_snapshot`, `generate_integrator_report`, and `get_meeting_prep` AI tools.
- **Integrator Dashboard**: Dedicated `/integrator` page showing company-wide health metrics (overdue todos, stale goals, open issues, off-track scorecards, pulse participation) with team-by-team breakdown. Features AI-powered report generation with health scores (0-100), priority alerts, and wins. Includes Meeting Prep Intelligence section for auto-generated team briefings. Proactive daily/weekly email and in-app notifications sent to company admins at 7 AM in their org timezone when health issues are detected (via `server/integrator-scheduler.ts`).
- **Mission Vision Values**: Organization-level section for defining mission, vision, and core values, editable by company admins.
- **People Analyzer**: A matrix tool for evaluating team members against company values and GWC criteria. Supports saving reports and initiating batch 1-on-1 discussions with a "reveal-during-meeting" flow for feedback.
- **Process Mapping**: A visual tool with seat ownership, multi-team mapping, and templates.
- **Calendar, Email & Chat Integration**: Google Calendar display/management, Gmail read/send, Google Chat messaging (list spaces, send DMs and room messages), and inbound email parsing for todo creation via SendGrid. Google OAuth scopes cover Calendar, Gmail, and Chat APIs.
- **Time Tracking**: Apple Watch-style TimeBoxing widget with manual time entry.
- **Activity Ring Challenges**: Head-to-head challenges between team members based on activity ring completion, with timezone-aware scoring.
- **Apple Wallet Integration**: Day Zero pass for iPhone users providing push notifications for key updates.
- **Accountability Chart Drafts**: Allows creation and management of multiple draft versions of the organizational chart for planning, with options for sharing and publishing.
- **Multi-User Seat Assignments**: Accountability chart seats can now have multiple users assigned, allowing shared responsibilities. The UI displays stacked avatars for multi-user seats and provides checkbox-based user selection in seat edit dialogs.
- **CRM Accounts (Team-Scoped)**: Customer account management module with team-based access control. Accounts are scoped to specific teams (similar to issues/todos), requiring team membership for all CRUD operations. Features include account assignments (owner/collaborator/observer roles), notes with visibility levels, health scores, revenue tracking, and capacity management. All endpoints enforce team membership validation to ensure proper data isolation.
- **Twilio SMS AI Assistant**: Users can text a single Twilio phone number to interact with the Zero AI assistant via SMS. The system matches the sender's phone number to their user profile (from user settings) and processes messages through the same OpenAI-powered AI pipeline with full tool access. Features in-memory conversation history (30-minute TTL, 20-message window), smart message splitting for long responses, and phone number normalization for flexible matching. Webhook endpoint: POST `/api/twilio/sms`. Twilio credentials managed via Replit connector with env var fallback. Users can text "reset" to clear conversation context.
- **Public REST API (v1)**: External REST API at `/api/v1/` authenticated via Bearer API keys (SHA-256 hashed, stored in `api_keys` table). Company admins generate keys from `/api-keys` page. Supports read/write for todos, issues, headlines, goals, milestones, calendar events, scorecards, metrics (line items), scorecard entries, knowledge items (with comments and file attachments); read-only for directory, teams, accountability chart, recordings, and knowledge version history. All endpoints enforce company-scoping via the API key's `companyId`. Knowledge endpoints additionally enforce per-scope visibility (company / team-membership / private-owner) mirroring the in-app rules — callers pass an optional `X-Actor-User-Id` header to opt into team/private items. API docs page at `/api-docs`. Routes defined in `server/api-v1-routes.ts`.

# External Dependencies

## Core Framework & Database
- **@neondatabase/serverless**: Neon PostgreSQL client.
- **drizzle-orm**: Type-safe ORM.
- **express**: Node.js web framework.
- **passport**: Authentication middleware.
- **@tanstack/react-query**: Server state management.
- **node-cron**: Background task scheduling.

## UI Components & Styling
- **@radix-ui/react-***: Headless UI primitives.
- **tailwindcss**: Utility-first CSS framework.
- **lucide-react**: Icon library.
- **cmdk**: Command palette component.
- **embla-carousel-react**: Carousel component.

## Form & Validation
- **react-hook-form**: Form state management.
- **@hookform/resolvers**: Form validation resolvers.
- **zod**: Schema validation library.

## Utilities
- **date-fns**: Date manipulation.
- **wouter**: Lightweight routing library.

## Email Integration
- **@sendgrid/mail**: SendGrid email service.
- **multer**: Multipart form data handling for inbound emails.