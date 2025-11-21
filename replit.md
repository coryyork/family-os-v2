# Overview

This full-stack application provides comprehensive team management and project coordination features. Built with React, Express, and PostgreSQL, it enables effective collaboration through team organization, goal setting, project tracking, todo management, and issue tracking. Key capabilities include dashboard analytics, multi-company support, role-based access control, and integrated video conferencing with personal room support, aiming to streamline team workflows and enhance productivity. The project seeks to offer a robust and intuitive platform for modern teams to achieve their objectives.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend
- **Framework**: React 18 with TypeScript and Vite.
- **Styling**: Tailwind CSS with shadcn/ui components.
- **State Management**: TanStack Query for server state.
- **Routing**: Wouter for client-side routing.
- **Forms**: React Hook Form with Zod validation.
- **Authentication**: Context-based system with protected routes.

## Backend
- **Runtime**: Node.js with Express.js.
- **Language**: TypeScript with ES modules.
- **Authentication**: Passport.js local strategy with session-based authentication.
- **Session Storage**: PostgreSQL-backed sessions using `connect-pg-simple`.
- **API Design**: RESTful API with middleware for authentication and error handling.

## Data Storage
- **Database**: PostgreSQL (Neon serverless).
- **ORM**: Drizzle ORM for type-safe operations.
- **Schema Design**: Multi-tenant architecture supporting companies, teams, users, goals, projects, todos, and issues.
- **Data Relationships**: Hierarchical structure with clear relationships between entities.

## Authentication & Authorization
- **Strategy**: Session-based with encrypted password storage (bcrypt-style hashing).
- **Authorization**: Role-based access control (company admin, team leader, team member).
- **Super Admin Access**: Platform-level super admin features are restricted to `cory@webware.io`.
- **Session Management**: PostgreSQL-backed session store.

## UI/UX Decisions
- Consistent UI design leveraging shadcn/ui.
- Fully responsive meeting experience with always-visible agenda sidebar and dynamic content display.
- Touch-friendly buttons for accessibility.
- Responsive layout for widgets, optimizing for horizontal space.
- **My Day Zero Page**: Team-selector independent - always displays aggregated data from all teams regardless of team selector state. Team selector only affects other pages (Goals, Scorecards, etc.).

## Technical Implementations
- **Pulse Metric Feature**: Automatic generation and rollup of daily, weekly, monthly, quarterly, and annual metric versions with goal-based color coding.
- **Dynamic Meeting Content**: Displays relevant team data based on active agenda items, updated in real-time.
- **Scorecard Date Handling**: Timezone-aware date handling to prevent date shift issues.
- **Scorecard Input Clearing**: Ensures scorecard input fields can be fully cleared by fixing TanStack Query cache key mismatches and invalidation alignment.
- **Erase All Scorecards and Measurables**: Company admin-only feature for complete data reset of scorecard-related data with transactional deletion.
- **Daily Pulse Accountability**: Team accountability feature with daily reports, multi-goal selection, and issue linking.
- **Recurring Todo Scheduler**: Background task for creating recurring todo instances. Parent recurring todos are protected from bulk archive operations - they can only be deleted via the "Manage Recurring Todos" dialog to ensure continuous instance generation.
- **Google Calendar Integration**: Read-only display of user's Google Calendar events.
- **SendGrid Inbound Email**: Webhook for parsing inbound emails to create todos.
- **Process Mapper**: Visual process mapping tool with seat ownership, multi-team mapping, quick templates, stage details, reordering, and compensating transactions.
- **Team Name Editing**: Inline editing capability for team names with authorization controls and real-time UI updates.
- **AI Assistant Real-Time Updates**: WebSocket-based cache invalidation for real-time UI updates across all AI assistant operations (create, update, owner changes).
- **Goal Scorecards**: Dedicated scorecards for tracking metrics specific to individual goals, including creation, measurable management, data entry, period filtering, and visual feedback.
- **Todo File Attachments**: Complete file upload/download system for todos with object storage integration, including two-step upload process, file size validation (25MB limit), team access control, signed download URLs, and uploader-only delete permissions.
- **Limitless AI Integration**: Complete integration with Limitless wearable life log recordings featuring accurate date filtering (startDate, endDate, timezone), timezone-aware timestamp formatting, comprehensive speaker identification (buildSpeakerMap function tracks speakers by identifier with name persistence, child node inheritance, and name-only fallback support), structured speaker metadata (speakers array and speakerSummary), and relative date parsing ("yesterday", "last week", etc.).
- **Daily.co Video Rooms**: Embedded video conferencing with Daily.co API integration featuring room creation/deletion, team-scoped access control, embedded iframe-based video calls, persistent room management with database storage, personal rooms (auto-created per user via GET /api/rooms/personal endpoint, publicly accessible, displayed prominently at top of rooms page with Quick Join and Copy Link buttons), database-level uniqueness constraint preventing duplicate personal rooms (partial unique index on created_by WHERE is_personal=true AND is_active=true), ownership verification via re-query to prevent cross-user leakage, and mobile-optimized fullscreen video interface with floating controls.
- **Meeting Recording with Transcription**: Cloud recording and transcription system for Daily.co rooms featuring database storage of recording metadata (recordings table with status tracking, video/transcript URLs, duration, and ownership), automatic cloud recording enablement for all rooms, in-meeting recording controls (start/stop buttons with animated status indicator), ownership-based access control (only room owners for personal rooms, team members for team rooms), HMAC-verified webhook handler (POST /api/webhooks/daily) for Daily.co events (recording.ready-to-download, transcript.ready-to-download, error events) with timestamp-based replay attack protection and fail-closed security requiring DAILY_WEBHOOK_SECRET configuration, synchronized playback UI with dual-format transcript viewer supporting both VTT and Deepgram JSON formats with multi-line cue accumulation and click-to-seek functionality, dedicated Recordings page with separate Personal Room Recordings and Team Room Recordings tabs, status badges (in_progress, processing, ready, failed), and proper security validation preventing cross-tenant recording hijack.
- **All Teams Goal Creation Fix**: Prevents goal creation errors when "All Teams" is selected in team selector by validating team selection and providing clear error messages, ensuring goals are only created for specific teams.
- **Social Engagement on Activity Feed**: Complete like and comment system for team activities with database tables (activity_likes, activity_comments), RESTful API endpoints for creating/deleting likes and comments, nested reply support via parentCommentId, real-time notification dispatch (activity_liked, activity_commented, comment_replied), expandable comments UI with avatars and timestamps, optimistic UI updates via TanStack Query, and proper access control ensuring users can only delete their own comments.
- **Scorecard Period Count Selector**: Configurable historical data display for scorecards with dropdown options (10, 20, 30, 52, 90 periods) on both Scorecards page and My Day Zero page, enabling users to view extended historical metrics data with intelligent mobile view optimization.
- **Goal Quick Add Team Fix**: Fixed foreign key constraint violation when creating todos/issues from goal details page by using goal's teamId or first associated team instead of potentially invalid team selector value ("ALL"), properly handling both legacy single-team and modern multi-team goal associations.
- **Scorecard Date Navigation**: Left/right arrow and "Today" reset button controls for navigating historical scorecard data, with per-period-type offset state (daily, weekly, monthly, quarterly, annual), touch-optimized buttons for mobile, and disabled states when at current period. Implemented in both meeting scorecard view (team-data-sections.tsx) and My Day Zero dashboard (scorecard-metrics-dashboard.tsx).
- **Team Member Todos Team Validation**: Fixed todo creation from My Day Zero page ("ALL" teams context) by implementing shared team detection algorithm that fetches assignee teams, normalizes team IDs (handles both .id and .teamId properties), filters teams without valid IDs, finds intersection between current user and assignee teams, validates loading states with user feedback, and prevents invalid todo creation with comprehensive error handling. Ensures todos are always assigned to a team both users belong to.
- **TimeBoxing Widget**: Apple Watch-style time tracking visualization with nested concentric rings (8-hour total time goal + 4-hour company goal time) displayed on My Day Zero page. Features include three view modes (Today/Week/Month), combined rings visualization showing both metrics in a single nested display (outer ring: total time, inner ring: company goals), per-day data aggregation with dailyData array, week view showing 7 mini nested-ring cards with color-coded progress (red < 50%, amber 50-87.5%, green 87.5-100%, cyan ≥ 100%), goal breakdown displaying time distribution by priority (company/team/personal), and manual time entry endpoint (POST /api/todos/:todoId/time) with flexible duration parsing supporting formats like "2h", "1.5h", "90m", "2h 30m", and "1h30m". Time entries are automatically aggregated by goal priority with company-level goals counting toward the 4-hour ring and all time counting toward the 8-hour total ring.
- **AI Assistant Cross-Team Knowledge Search**: Enhanced AI assistant to automatically search across all teams user has access to when querying knowledge base. The search_knowledge and list_knowledge tools now aggregate results from company-wide, all accessible team scopes, and private knowledge when no specific filters are provided. Explicit scope filters are still respected (e.g., scope="company" returns only company items). The prepareKnowledgeBaseContext function fetches knowledge from all accessible scopes in parallel for improved performance and comprehensive context.
- **My Day Zero Todo Badges**: Team and goal association badges displayed on todos in the My Day Zero page's "My Todos" widget. Visual badges show team name (sky blue, Users icon) and goal title (emerald green, Target icon) for each todo item, helping users quickly identify context and relationships. Badges appear below todo title on both mobile and desktop views, alongside existing Limitless and Recurring badges with proper flex-wrap layout.
- **Todo Goal and Issue Assignment from Details Page**: Searchable Goal and Issue combobox selectors on todo details page allowing users to attach or change todo relationships directly from the todo details view. Features include team-specific goal and issue queries (GET /api/teams/:teamId/goals, GET /api/teams/:teamId/issues), real-time search/filtering via Command component with 200px max-height scrollable lists, loading state indicators ("Loading goal..."/"Loading issue..." when data is fetching), mutations with comprehensive cache invalidation (invalidates todo queries, team todo lists, dashboard data, and related goal/issue detail queries), capture of old IDs before updates to handle null-to-value transitions, deterministic sentinel values ("__no_goal__", "__no_issue__") that always coerce to null preventing accidental undefined payloads, backend validation ensuring goals and issues belong to the same team or company as the todo to prevent cross-tenant data leakage, and UI integration in the properties grid with Target icon for goals and appropriate icon for issues. Updates trigger success toast notifications and real-time UI updates across all affected views including My Day Zero goal badges. Combobox search enables efficient selection even with teams containing hundreds of goals or issues.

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
- **class-variance-authority**: Component variant management.
- **lucide-react**: Icon library.
- **cmdk**: Command palette component.
- **embla-carousel-react**: Carousel component.

## Development & Build Tools
- **vite**: Frontend build tool.
- **typescript**: Type checking.
- **drizzle-kit**: Database migration and schema management.
- **tsx**: TypeScript execution for development.

## Form & Validation
- **react-hook-form**: Form state management.
- **@hookform/resolvers**: Form validation resolvers.
- **zod**: Schema validation library.
- **drizzle-zod**: Drizzle-Zod integration.

## Utilities
- **date-fns**: Date manipulation.
- **wouter**: Lightweight routing library.

## Email Integration
- **@sendgrid/mail**: SendGrid email service.
- **multer**: Multipart form data handling for inbound emails.