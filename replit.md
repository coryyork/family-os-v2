# Overview

This is a full-stack team management and project coordination application built with React, Express, and PostgreSQL. The application provides comprehensive project management features including team organization, goal setting, project tracking, todo management, and issue tracking. It's designed to help teams collaborate effectively with features like dashboard analytics, multi-company support, and role-based access control.

# User Preferences

Preferred communication style: Simple, everyday language.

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
- **Database**: PostgreSQL using Neon serverless database with environment-aware configuration
- **Development Database**: Uses `DATABASE_URL` environment variable (automatically configured in Replit workspace)
- **Production Database**: Uses `PRODUCTION_DATABASE_URL` when available, falls back to `DATABASE_URL`
- **ORM**: Drizzle ORM for type-safe database operations and migrations
- **Schema Management**: Use `npm run db:push` for development, `npm run db:push --force` if conflicts arise
- **Schema Design**: Multi-tenant architecture with companies, teams, users, goals, projects, todos, and issues
- **Data Relationships**: Hierarchical structure with companies containing teams, teams containing members and projects
- **Environment Detection**: Automatically detects development vs production environments and uses appropriate database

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