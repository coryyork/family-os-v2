# Overview

This full-stack application provides comprehensive team management and project coordination features. Built with React, Express, and PostgreSQL, it enables effective collaboration through team organization, goal setting, project tracking, todo management, and issue tracking. Key capabilities include dashboard analytics, multi-company support, and role-based access control, aiming to streamline team workflows and enhance productivity. The project seeks to offer a robust and intuitive platform for modern teams to achieve their objectives.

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
- **Request Logging**: Custom middleware.

## Data Storage
- **Database**: PostgreSQL (Neon serverless).
- **ORM**: Drizzle ORM for type-safe operations.
- **Schema Design**: Multi-tenant architecture supporting companies, teams, users, goals, projects, todos, and issues.
- **Data Relationships**: Hierarchical structure with clear relationships between entities.

## Authentication & Authorization
- **Strategy**: Session-based with encrypted password storage (bcrypt-style hashing).
- **Authorization**: Role-based access control (company admin, team leader, team member).
- **Super Admin Access**: Platform-level super admin features (DayZero Accounts page) are restricted exclusively to cory@webware.io for security. Both backend middleware and frontend UI enforce this email-based restriction.
- **Session Management**: PostgreSQL-backed session store.

## UI/UX Decisions
- Consistent UI design leveraging shadcn/ui.
- Dynamic content display in meetings based on active agenda items.
- Read-only interfaces for non-editable pulse metrics and Google Calendar events.
- **Meeting UI**: Fully responsive meeting experience with always-visible agenda sidebar:
  - **Agenda Sidebar**: Always visible on all screen sizes with fixed width (288px on mobile, 320px on sm+, 384px on xl+)
  - **Layout Structure**: Horizontal split with agenda sidebar on left and content area (flex-1) on right
  - **Section Tracking**: Real-time tracking of meeting progress through 7 Weekly Pulse sections (Segue, Scorecard Review, Goals Review, Headlines, To-Do List, IDS, Conclude)
  - **Dynamic Content**: Team data sections (goals, scorecard, todos, issues) automatically display when agenda items are selected
  - Touch-friendly buttons with minimum 44px height for accessibility
  - Attendees list with ScrollArea and responsive card presentation
  - Meeting timer and controls with proper status indicators (In Progress, Paused, Completed)
- **My Todos Widget Layout**: Flexbox-based responsive layout optimized for horizontal space:
  - Mobile: Flexbox row with checkbox (flex-shrink-0), todo title (flex-1 min-w-0), and link icon (flex-shrink-0)
  - Desktop: Flexbox row with checkbox (flex-shrink-0), todo title (flex-1 min-w-0), and hover-revealed actions (flex-shrink-0)
  - Title container uses flex-1 min-w-0 pattern to maximize available horizontal space while allowing natural text wrapping
  - Fixed-width elements use flex-shrink-0 to prevent them from stealing title space

## Technical Implementations
- **Pulse Metric Feature**: Automatic generation and rollup of daily, weekly, monthly, quarterly, and annual metric versions from daily entries. Each period displays green when meeting its goal and red when off goal, with period-specific comparison (e.g., weekly value vs weekly goal). Supports all orientation rules and works in both light/dark modes.
- **Dynamic Meeting Content**: Displays relevant team data (goals, scorecard, headlines, todos, issues) based on the active agenda item during meetings. Content automatically appears when agenda sections change status to "in_progress" - no clicks required. System polls sessions every 5 seconds, normalizes section names, and updates display seamlessly.
- **Scorecard Date Handling**: Timezone-aware date handling ensures scorecard entries save to the correct date. Uses local time parsing for date construction and direct ISO string extraction (`e.periodStart.slice(0, 10)`) to avoid UTC conversion issues that could shift dates by one day. Fixed in scorecards-page.tsx, scorecard-edit-page.tsx, and goal-scorecard-section.tsx by replacing `format(new Date(e.periodStart), 'yyyy-MM-dd')` with direct ISO substring extraction to prevent timezone-induced date cross-contamination where updating Nov 6 would also update Nov 5 in negative timezones (UTC-5 to UTC-8).
- **Scorecard Input Clearing**: Users can now fully delete/clear values from scorecard input fields. Fixed by:
  1. **Display Logic**: Changed from `||` operator to `in` operator (`entryKey in dailyData ? dailyData[entryKey] : existingValue`) to correctly preserve empty strings when users clear fields
  2. **Persistence Logic**: Removed `if (value.trim())` guard from save functions to allow persisting cleared values as empty strings
  3. **State Management**: Clear saved entries from `dailyData` after successful save to ensure values come fresh from database on subsequent edits
  Backend normalizes empty strings to 0 for calculations (Number('') → 0), ensuring totals and averages remain stable. Applied to scorecards-page.tsx (mobile/desktop views) and goal-scorecard-section.tsx.
- **Erase All Scorecards and Measurables**: Company admin-only feature for complete data reset of scorecard-related data. Provides destructive button with AlertDialog confirmation on the Scorecard Line Items page. Backend uses transactional deletion in FK-safe order (entries → assignments → scorecards → line items) to avoid constraint violations. Scoped to company data only - admins can only erase their own company's scorecard data. Frontend implements comprehensive cache invalidation including user, team, and dashboard queries. Restricted to company admins only (super admins would require company selector UI for cross-company operations).
- **Daily Pulse Accountability**: Team accountability feature with 3-question daily reports (yesterday's accomplishments, today's goals, blockers). Tracks time logged yesterday, allows linking multiple accomplishments/goals to team objectives, and creates/links blocking issues. Team members can view each other's Daily Pulse reports when sharing teams. Includes full relation loading for team, goals, and issues in report displays.
  - **Multi-Goal Selection**: Users can link multiple goals to both accomplishments and today's goals using an intuitive Popover-based multi-select interface with checkboxes.
  - **Team Goal Visibility**: Goals list includes all goals from teams the user is a member of, regardless of goal ownership. Uses GET /api/goals endpoint with storage.getGoalsByAllTeams() to fetch goals through both the goal_teams junction table and direct team assignments.
- **Recurring Todo Scheduler**: Background task for creating recurring todo instances.
- **Google Calendar Integration**: Read-only display of user's Google Calendar events.
- **SendGrid Inbound Email**: Webhook for parsing inbound emails to create todos.
- **Process Mapper**: Visual process mapping tool where processes are owned by org chart seats and can be mapped to multiple teams. Features include:
  - **Seat Ownership**: Every process must be assigned to an owning seat (org chart position) with validation and UI selector
  - **Multi-Team Mapping**: Processes can be mapped to one or multiple teams using a many-to-many relationship via the process_map_teams junction table
    - Create dialog includes team multi-select with Popover and Checkbox UI
    - Detail page displays team badges and includes edit dialog for managing team associations
    - Backend validates teamIds belong to user's company and handles atomic updates via PUT /api/process-maps/:id/teams
    - Backward compatible with legacy teamId field
  - **Quick Templates**: Three pre-built templates (E-commerce Order Fulfillment, SaaS Customer Onboarding, Customer Support Ticket) with 6 pre-configured stages each
  - **Stage Details**: Each stage includes name, description, SLA (value + unit: minutes/hours/days), touchpoints, emotions, and pain points (stored as text arrays)
  - **Visual Flow**: Left-to-right horizontal stage display with numbered indicators and arrows between stages
  - **Stage Reordering**: Move left/right buttons to reorder stages (swaps stageOrder values)
  - **Seat Assignment**: Stages can be assigned to org chart seats, showing assigned users
  - **Compensating Transactions**: If template stage creation fails, the process map is automatically deleted to prevent partial states
- **Team Name Editing**: Inline editing capability for team names on the teams page with authorization controls:
  - **Authorization**: Only company admins and team leaders can edit team names
  - **UI Pattern**: Edit button appears on hover for authorized users, transitions to inline input field with save/cancel actions
  - **Keyboard Support**: Enter key saves changes, Escape key cancels editing
  - **API**: PATCH /api/teams/:teamId endpoint validates user permissions (company admin or team leader) and accepts name, description, and isPrivate fields
  - **State Management**: Uses TanStack Query mutation with cache invalidation for /api/teams to ensure UI updates across components
- **AI Assistant Real-Time Updates**: Comprehensive WebSocket-based cache invalidation ensures all AI assistant operations update the UI in real-time without page refresh:
  - **Create Operations**: create_todo, create_issue, create_milestone all broadcast cache invalidation via WebSocket to update dashboards, team views, and user-specific lists instantly
  - **Update Operations**: update_todo, update_issue, update_milestone all broadcast cache invalidation to relevant query keys
  - **Milestone Owner Changes**: When AI changes a milestone's assignee, cache invalidation includes both the old owner (milestone disappears from their list) and new owner (milestone appears in their list) for seamless real-time updates
  - **Query Key Coverage**: Invalidation covers user-specific queries (/api/users/${userId}/*), team queries (/api/teams/${teamId}/*), dashboard stats, and goal details to ensure comprehensive UI synchronization
  - **WebSocket Broadcasting**: Uses webSocketBroadcaster.broadcastCacheInvalidation() to notify all connected users in the same company when data changes, triggering automatic query refetches in TanStack Query
- **Goal Scorecards**: Goals can now have dedicated scorecards for tracking metrics specific to that goal:
  - **Schema Design**: Scorecards table includes nullable goalId field for goal-specific scorecards while maintaining backward compatibility with team-level scorecards
  - **Component Architecture**: GoalScorecardSection component mirrors scorecards-page.tsx functionality but scoped to individual goals
  - **Full Feature Set**: Includes scorecard creation, measurable management (create new or add existing), data entry with auto-save, period filtering (daily/weekly/monthly/quarterly/annual), and visual feedback (green/red based on goal achievement)
  - **Orientation Rules**: Uses backend enum values (greater_than_or_equal, less_than_or_equal, equal_to) throughout UI with human-readable labels in select dropdowns
  - **API Endpoints**: GET /api/goals/:goalId/scorecards for fetching goal-specific scorecards, leverages existing POST /api/scorecards with goalId parameter for creation
  - **Integration**: Scorecard section appears on goal details page below files section, accessible to all team members with appropriate permissions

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

## Environment Configuration
- `DATABASE_URL`: PostgreSQL connection.
- `SENDGRID_API_KEY`: SendGrid API key for outbound emails.
- `SENDGRID_INBOUND_IP_VERIFICATION`: Toggle for SendGrid IP allowlist.
- `INBOUND_EMAIL_SECRET`: Secret for inbound email token hashing.