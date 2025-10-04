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
- **Session Management**: PostgreSQL-backed session store.

## UI/UX Decisions
- Consistent UI design leveraging shadcn/ui.
- Dynamic content display in meetings based on active agenda items.
- Read-only interfaces for non-editable pulse metrics and Google Calendar events.

## Technical Implementations
- **Pulse Metric Feature**: Automatic generation and rollup of daily, weekly, monthly, quarterly, and annual metric versions from daily entries. Each period displays green when meeting its goal and red when off goal, with period-specific comparison (e.g., weekly value vs weekly goal). Supports all orientation rules and works in both light/dark modes.
- **Dynamic Meeting Content**: Displays relevant team data (goals, scorecard, headlines, todos, issues) based on the active agenda item during meetings.
- **Recurring Todo Scheduler**: Background task for creating recurring todo instances.
- **Google Calendar Integration**: Read-only display of user's Google Calendar events.
- **SendGrid Inbound Email**: Webhook for parsing inbound emails to create todos.
- **Voice AI Assistant**: Real-time voice interaction using OpenAI's Realtime API with WebSocket communication. Implements iOS-specific audio handling with AudioContext created before getUserMedia, AudioWorklet processing with ScriptProcessorNode fallback, proper cleanup to respect iOS's 4 AudioContext limit, and voice activity detection for natural interruptions.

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