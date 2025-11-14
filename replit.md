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

## Technical Implementations
- **Pulse Metric Feature**: Automatic generation and rollup of daily, weekly, monthly, quarterly, and annual metric versions with goal-based color coding.
- **Dynamic Meeting Content**: Displays relevant team data based on active agenda items, updated in real-time.
- **Scorecard Date Handling**: Timezone-aware date handling to prevent date shift issues.
- **Scorecard Input Clearing**: Ensures scorecard input fields can be fully cleared by fixing TanStack Query cache key mismatches and invalidation alignment.
- **Erase All Scorecards and Measurables**: Company admin-only feature for complete data reset of scorecard-related data with transactional deletion.
- **Daily Pulse Accountability**: Team accountability feature with daily reports, multi-goal selection, and issue linking.
- **Recurring Todo Scheduler**: Background task for creating recurring todo instances.
- **Google Calendar Integration**: Read-only display of user's Google Calendar events.
- **SendGrid Inbound Email**: Webhook for parsing inbound emails to create todos.
- **Process Mapper**: Visual process mapping tool with seat ownership, multi-team mapping, quick templates, stage details, reordering, and compensating transactions.
- **Team Name Editing**: Inline editing capability for team names with authorization controls and real-time UI updates.
- **AI Assistant Real-Time Updates**: WebSocket-based cache invalidation for real-time UI updates across all AI assistant operations (create, update, owner changes).
- **Goal Scorecards**: Dedicated scorecards for tracking metrics specific to individual goals, including creation, measurable management, data entry, period filtering, and visual feedback.
- **Todo File Attachments**: Complete file upload/download system for todos with object storage integration, including two-step upload process, file size validation (25MB limit), team access control, signed download URLs, and uploader-only delete permissions.
- **Limitless AI Integration**: Complete integration with Limitless wearable life log recordings featuring accurate date filtering (startDate, endDate, timezone), timezone-aware timestamp formatting, comprehensive speaker identification (buildSpeakerMap function tracks speakers by identifier with name persistence, child node inheritance, and name-only fallback support), structured speaker metadata (speakers array and speakerSummary), and relative date parsing ("yesterday", "last week", etc.).
- **Google Chat Webhook Notifications**: Team-based webhook integration for sending rich card notifications to Google Chat spaces when todos are assigned, including configuration UI in team settings with test functionality.
- **Daily.co Floating Video Chat**: Company-wide video bridge for real-time collaboration with floating, draggable video interface powered by Daily.co, featuring a single persistent company room that anyone can join, token-based authentication, camera/mic controls, minimize/expand functionality, proper session cleanup on close, and integrated video button in the header.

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

## Video Integration
- **@daily-co/daily-js**: Daily.co video calling SDK for real-time team collaboration.