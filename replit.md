# Overview

This is a full-stack team management and project coordination application designed to enhance team collaboration and project efficiency. It offers comprehensive features for organizing teams, setting goals, tracking projects, managing to-dos, and handling issues. The application aims to provide a centralized platform for effective teamwork, featuring dashboard analytics, multi-company support, and role-based access control.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React 18 with TypeScript and Vite.
- **Styling**: Tailwind CSS with shadcn/ui for consistent UI.
- **State Management**: TanStack Query (React Query) for server state and caching.
- **Routing**: Wouter for client-side routing.
- **Forms**: React Hook Form with Zod validation.

## Backend Architecture  
- **Runtime**: Node.js with Express.js.
- **Language**: TypeScript with ES modules.
- **Authentication**: Passport.js with local strategy and session-based authentication.
- **Session Storage**: PostgreSQL-backed sessions using connect-pg-simple.
- **API Design**: RESTful API.

## Data Storage Architecture
- **Database**: PostgreSQL using Neon serverless database.
- **ORM**: Drizzle ORM for type-safe operations.
- **Schema Design**: Multi-tenant architecture supporting companies, teams, users, goals, projects, todos, and issues.
- **Data Relationships**: Hierarchical structure with companies containing teams, and teams containing members and projects.

## Authentication & Authorization
- **Strategy**: Session-based authentication with encrypted password storage (Node.js crypto, scrypt-based hashing with salt).
- **Security**: Secure cookies for session management.
- **Authorization**: Role-based access control (company admin, team leader, team member).
- **Session Management**: PostgreSQL-backed session store.
- **Password Reset**: Email-based password reset flow with cryptographically secure tokens, hashed token storage, 1-hour expiration, and auto-login after successful reset.

## UI/UX Decisions
- Consistent UI design using shadcn/ui components.
- Calendar events are displayed in blue styling for visual distinction.

## Technical Implementations
- **WebSocket Keepalive**: Implemented ping/pong mechanism for stable voice assistant connections.
- **Stale Session Cleanup**: Aggressive cleanup of stale OpenAI sessions, especially for Safari iOS.
- **Turn Detection**: Adjusted silence thresholds for natural conversation flow in the voice assistant.
- **Voice AI Buffer Duration Guard**: Implemented minimum buffer duration check (100ms) before committing audio to OpenAI Realtime API. Tracks PCM16 audio bytes (48000 bytes/sec @ 24kHz), calculates duration on speech_stopped events, and only commits buffers with sufficient audio to prevent "buffer too small" errors that block AI responses.
- **Data Structure Simplification**: Voice AI functions work best with simple, flat data structures.
- **Goal Teams Migration**: Secure, multi-tenant migration system for legacy goal data.
- **Isolated Components**: Decoupled UI components from global contexts to prevent rendering issues.
- **Recurring Todo Scheduler**: Background scheduler to create new recurring todo instances.

# External Dependencies

## Core Framework Dependencies
- **@neondatabase/serverless**: Neon PostgreSQL client.
- **drizzle-orm**: Type-safe ORM.
- **express**: Web application framework.
- **passport**: Authentication middleware.
- **@tanstack/react-query**: Server state management.
- **node-cron**: Background task scheduling.

## UI Component Libraries
- **@radix-ui/react-***: Headless UI primitives.
- **tailwindcss**: Utility-first CSS framework.
- **class-variance-authority**: Component variant management.
- **lucide-react**: Icon library.

## Development & Build Tools
- **vite**: Frontend build tool.
- **typescript**: Type checking.
- **drizzle-kit**: Database migration and schema management.
- **tsx**: TypeScript execution for dev server.

## Form & Validation
- **react-hook-form**: Form state management.
- **@hookform/resolvers**: Form validation resolvers.
- **zod**: Schema validation.
- **drizzle-zod**: Drizzle and Zod integration.

## Additional Utilities
- **date-fns**: Date manipulation.
- **wouter**: Lightweight routing.
- **cmdk**: Command palette component.
- **embla-carousel-react**: Carousel component.

## Email Integration
- **@sendgrid/mail**: SendGrid email service for outbound.
- **multer**: Multipart form data handling for inbound email webhooks.

## Third-Party Integrations
- **SendGrid**: For inbound email processing (creating todos from emails), outbound emails, and password reset email delivery.
- **Google Calendar**: Read-only integration for displaying calendar events.