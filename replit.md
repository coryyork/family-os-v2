# Overview

This is a full-stack team management and project coordination application providing comprehensive project management features. It includes team organization, goal setting, project tracking, todo management, and issue tracking. The application aims to enhance team collaboration through dashboard analytics, multi-company support, and role-based access control.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React 18 with TypeScript using Vite.
- **Styling**: Tailwind CSS with shadcn/ui.
- **State Management**: TanStack Query (React Query) for server state.
- **Routing**: Wouter for client-side routing.
- **Forms**: React Hook Form with Zod validation.
- **Authentication**: Context-based authentication system.

## Backend Architecture
- **Runtime**: Node.js with Express.js.
- **Language**: TypeScript with ES modules.
- **Authentication**: Passport.js with local strategy using session-based authentication.
- **Session Storage**: PostgreSQL-backed sessions using connect-pg-simple.
- **API Design**: RESTful API.

## Data Storage Architecture
- **Database**: PostgreSQL using Neon serverless database.
- **ORM**: Drizzle ORM.
- **Schema Design**: Multi-tenant architecture with companies, teams, users, goals, projects, todos, and issues.

## Authentication & Authorization
- **Strategy**: Session-based authentication with encrypted password storage.
- **Security**: bcrypt-style password hashing, secure cookies.
- **Authorization**: Role-based access control (company admin, team leader, team member).

## UI/UX Decisions
- Consistent UI design using shadcn/ui and Tailwind CSS.
- Read-only Google Calendar events displayed with blue styling.

## Technical Implementations
- **Voice AI**: Fixed critical Safari Mobile WebSocket caching issue by temporarily disabling service worker for all browsers. Previous issue: users could only use voice AI once on Safari Mobile; after closing and reopening browser, WebSocket connections failed until cache was manually cleared. Solution: Complete service worker removal with aggressive cleanup to ensure reliable WebSocket connections. Enhanced error handling and lifecycle management for Safari iOS PWAs, including bounded retry logic and PWA-aware error handling. Simplified data structures for voice AI processing of goals.
- **Service Worker**: Temporarily disabled (September 2025) to fix Safari Mobile voice AI reliability issues. Self-destructing service worker deployed to clean up existing installations. Offline functionality temporarily disabled to prioritize voice AI stability.
- **Google Calendar Integration**: Secure OAuth2 flow with token encryption, UI for connect/disconnect, and event display.
- **Recurring Todo Scheduler**: Background scheduler (runs every 5 minutes) to create recurring todo instances, with unique constraints and improved advancement logic.
- **Email Integration**: SendGrid integration for inbound email processing to create todos, including webhook endpoint, security features (IP allowlist, token auth), and idempotency.

# External Dependencies

- **@neondatabase/serverless**: Neon PostgreSQL serverless database client.
- **drizzle-orm**: Type-safe ORM.
- **express**: Node.js web framework.
- **passport**: Authentication middleware.
- **@tanstack/react-query**: Server state management for React.
- **node-cron**: Background task scheduling.
- **@radix-ui/react-***: Headless UI primitives.
- **tailwindcss**: CSS framework.
- **lucide-react**: Icon library.
- **vite**: Frontend build tool.
- **typescript**: Language compiler.
- **drizzle-kit**: Database migration tool.
- **react-hook-form**: Form state management.
- **zod**: Schema validation library.
- **date-fns**: Date manipulation.
- **wouter**: Routing library.
- **@sendgrid/mail**: SendGrid email service.
- **multer**: Multipart form data handling.