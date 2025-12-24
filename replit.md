# Overview

This full-stack application provides comprehensive team management and project coordination features. It enables effective collaboration through team organization, goal setting, project tracking, todo management, and issue tracking. Key capabilities include dashboard analytics, multi-company support, role-based access control, and integrated video conferencing with personal room support, aiming to streamline team workflows and enhance productivity. The project offers a robust and intuitive platform for modern teams to achieve their objectives.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Core Technologies
- **Frontend**: React 18 with TypeScript and Vite, styled with Tailwind CSS and shadcn/ui. Uses TanStack Query for server state, Wouter for routing, and React Hook Form with Zod for forms.
- **Backend**: Node.js with Express.js and TypeScript. Authentication uses Passport.js with session-based, PostgreSQL-backed storage.
- **Database**: PostgreSQL (Neon serverless) with Drizzle ORM for type-safe operations.
- **Authentication & Authorization**: Session-based with role-based access control (company admin, team leader, team member) and super admin access.

## UI/UX Decisions
- Consistent UI design leveraging shadcn/ui and responsive layouts for optimal viewing across devices.
- Touch-friendly buttons and dynamic content display.
- "My Day Zero Page" always displays aggregated data across all teams, independent of the team selector.

## Key Features & Implementations
- **Multi-Organization Support**: Users can create and manage multiple separate organizations with a single email/login. Uses user_companies junction table for many-to-many relationships. Organization creation and switching via sidebar company selector. Data isolation enforced at API layer - teams, rooms, issues, and daily pulse endpoints filter by user's active companyId. Access control helpers (checkUserAccessToTeam, checkUserAccessToMeeting, checkPrivateTeamAccess) verify team.companyId before membership checks. Company admins can configure organization timezone in Settings page, which controls when daily metric reminders are sent (7 AM in org timezone). **Private Team Spaces**: Teams marked as private (isPrivate=true) are only visible and accessible to team members. The `checkPrivateTeamAccess` helper enforces this across all team-scoped endpoints (todos, issues, goals, scorecards, meetings, activities, analytics). Non-members cannot see private teams in the team selector or access their data. This applies to ALL roles including super admins. **Personal Spaces**: Teams with `isPersonalSpace=true` are completely isolated private workspaces that are ONLY visible and accessible to their owner (leaderId). Even company admins, team admins, and super admins cannot see or access another user's personal space. Personal spaces cannot have additional members - the storage layer enforces this by rejecting any attempt to add non-owner members. Created automatically for each user with naming pattern "X's Private Space".
- **Dual-Layer Timezone Model**: Organization timezone (configured by company admins) controls shared features like metric reminders and ring challenge day boundaries. Individual users can set personal timezones in Settings to see dates/times displayed in their local timezone. The `useUserTimezone` hook provides timezone-aware formatting utilities for components. Fallback order: user timezone → org timezone → browser timezone.
- **Goal & Project Management**: Pulse metrics, dynamic meeting content, scorecard date handling, and ability to erase all scorecards and measurables. **Cross-Team Metric Sharing**: Users can add metrics from any team to their scorecard as long as frequencies match (daily→daily, weekly→weekly, etc.). Metrics marked as "Private to Team" can only be added to that team's scorecard. The Add Measurables dialog groups available metrics by team name for easy discovery. **Public Goal Sharing**: Goal owners can toggle public access via Share dialog, generating a cryptographic token for a shareable URL (`/public/goal/:token`). Visitors register with email (hashed for deduplication), can view goal details, and contribute todos/issues/comments. Contributions are attributed via `createdByVisitorId` field. Goal owners receive email notifications when visitors add contributions. Uses `goal_public_visitors` table for visitor tracking.
- **Public Voting**: Team voting templates can be made publicly accessible via a shareable URL. Toggle in VotingTemplate component generates a unique token; external users can vote by entering their name at `/vote/:token`. Uses separate `public_votes` table for anonymous voters (distinct from authenticated user votes in `todo_votes`). Vote tracking uses deterministic voterHash (token + normalized name) to prevent duplicate votes. Token is invalidated when public access is disabled. Vote counts aggregate from both tables for accurate totals.
- **Accountability & Task Management**: Daily Pulse accountability, recurring todo scheduler, todo file attachments (25MB limit, object storage), searchable goal/issue assignment from todo details, and Todo Templates Library for adding specialized tools to todos (ICE Framework for collaborative brainstorming with Impact/Confidence/Ease scoring, Meeting Notes, Metric Tracker, AI Prompt Assistant, AI Research Agent for web research with Perplexity API and citation support). **Daily Pulse Email Reminders**: Timezone-aware scheduler sends reminder emails at 8 AM in each user's personal timezone on weekdays (Monday-Friday only). Fallback order: user timezone → company timezone → America/New_York. Uses hourly cron job with per-day duplicate prevention to ensure users receive exactly one reminder per weekday.
- **Communication & Collaboration**: Integrated Daily.co video conferencing (personal rooms, recording, transcription with synchronized playback), and social engagement features (likes, comments, replies) on activity feeds. **Team Talk User Mentions**: When creating a recording, users can tag team members using the "@" button. Tagged users receive both in-app and email notifications when the video is processed and ready to view. Uses `mentionedUserIds` array field on recordings with server-side validation to ensure only same-company members can be tagged. **Loom-Style PiP Recording**: Screen recordings support picture-in-picture camera overlay using canvas-based compositing. Users can configure PiP position (corner) and size (small/medium/large) before recording. The camera feed is rendered as a circular overlay on the screen capture and embedded in the final video file.
- **Meeting Agenda Manager**: Configurable meeting agendas with timed sections (default: WINS 5min, Scorecard 5min, Goals 5min, Todos 5min, IDS 45min, Conclude 5min). Uses `meeting_agendas` and `meeting_agenda_sections` tables for team-level agenda templates. AgendaManager UI on Meetings page allows drag-drop section reordering and time editing. AgendaSidebar displays live timers during meetings with section progression. Mandatory `MeetingRatingModal` requires all attendees to submit 1-10 rating (or mark absent) before meeting can be completed. Default "Weekly Level 10 Meeting" agenda seeded for all teams on startup.
- **Follow System**: Users can follow todos, issues, goals, and metrics to receive in-app and email notifications when items are updated, completed, or commented on. Follow buttons appear on detail pages for each entity type and in metric rows in the scorecard dashboard. Uses followers table with userId/entityId/entityType tracking, notifyFollowers helper sends notifications via in-app alerts and SendGrid emails.
- **AI Integration**: AI Assistant with cross-team knowledge search, real-time updates via WebSockets, and AI-powered process map creation and management with ownership-based access control. **Web Search**: Both chat and voice AI assistants have live internet search capability via the `web_search` tool powered by Perplexity API. The AI uses this for current events, real-time data, recent news, and fact verification. Returns content with source citations. **Limitless Transcript Processor**: Background scheduler polls Limitless recordings for users with configured API keys, detects "ZERO" trigger word, uses OpenAI to classify text as todo or issue, auto-creates items and sends notification with hyperlink. Uses `limitlessLastProcessedAt` timestamp on users table for persistence across restarts.
- **Mission Vision Values**: Organization-level page under management area for defining company mission statement, vision statement, and core values. Features inline editing with save functionality. Core values stored as JSONB array with title and description fields. Only company admins can edit content.
- **People Analyzer**: Matrix-style tool for evaluating team members against company values and GWC criteria (Gets It, Wants It, Capacity). Features diagonal slanted column headers, multi-select rows, and dropdown ratings (+, +/-, -). Values include High-Performance Mindset, Positive Energy, Client Focus, Accountability, Alignment, In-Person Connections. Uses people_analyzer_entries and people_analyzer_ratings tables with cascading deletes. **Reports & Quarterly Discussions**: Users can save the current analyzer state as a report for historical tracking. **Batch 1-on-1 Discussions**: "Start 1-on-1" button creates quarterly discussions with ALL linked users in a report at once. Each discussion stores a 2-person snapshot (initiator + participant) with full evaluation data including all company values and GWC ratings. Duplicate prevention checks for existing active discussions. Users without linked accounts are skipped with clear messaging. **Reveal-During-Meeting Flow**: Initiator sees full evaluation data immediately; participant sees greyed-out "Waiting to see during 1-on-1 meeting" state until initiator clicks "Reveal" button. Uses `dataRevealedAt` timestamp field. Both parties submit self-assessment and feedback for the other person using GWC criteria. Discussion status flows: pending → in_progress → completed. Uses `people_analyzer_reports`, `quarterly_discussions`, and `quarterly_discussion_feedback` tables. Quarterly discussion page at `/quarterly-discussion/:discussionId` provides tabbed interface for submitting feedback.
- **Process Mapping**: Visual tool with seat ownership, multi-team mapping, templates, and stage details.
- **Calendar & Email Integration**: Read-only Google Calendar display and SendGrid inbound email parsing for todo creation.
- **Time Tracking**: Apple Watch-style TimeBoxing widget on My Day Zero page with nested rings visualization and manual time entry.
- **Activity Ring Challenges**: Head-to-head ring completion challenges between team members. Winner determined by total ring percentage (closeness to completing all 3 rings). Uses organization timezone for day boundaries via Date.UTC() + fromZonedTime pattern. Challenge dates stored as UTC midnight, calendar date extracted using getUTC* methods to avoid host timezone issues. Scheduler runs hourly and evaluates days at midnight in each org's timezone.
- **Apple Wallet Integration**: Day Zero pass for iPhone users with push notifications for comment mentions, todo assignments/reassignments. Requires Apple Developer Program certificates (Pass Type Certificate, APNs Key, WWDR Certificate).
- **Accountability Chart Drafts**: Users can create multiple draft versions of the org chart for planning reorganizations. Features include: creating/naming/deleting drafts, copying from live chart to draft, editing draft seats and roles, publishing drafts to replace live chart (atomic operation with two-pass seat creation for parent references), and two sharing methods: (1) public link sharing via token URLs with view/edit permissions, (2) internal user sharing with specific organization members via the "Manage Access" dialog - internal sharing includes "Shared with me" tab showing drafts others have shared with the current user. Uses `accountability_chart_drafts`, `draft_org_chart_seats`, `draft_org_chart_roles`, and `draft_user_shares` tables. Company validation ensures users can only share with members of the same organization. Accessible via sidebar "Chart Drafts" link under Accountability Chart.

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