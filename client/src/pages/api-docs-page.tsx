import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Book, ChevronDown, ChevronRight, Key, Copy, ExternalLink } from "lucide-react";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

interface Endpoint {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  description: string;
  queryParams?: { name: string; type: string; required?: boolean; description: string }[];
  bodyParams?: { name: string; type: string; required?: boolean; description: string }[];
  exampleResponse?: string;
}

interface EndpointGroup {
  name: string;
  description: string;
  endpoints: Endpoint[];
}

const methodColors: Record<string, string> = {
  GET: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
  POST: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
  PATCH: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300",
  DELETE: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300",
};

const apiGroups: EndpointGroup[] = [
  {
    name: "Todos",
    description: "Create, read, and update todos across your teams",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/todos",
        description: "List todos for your company",
        queryParams: [
          { name: "teamId", type: "string", description: "Filter by team ID" },
          { name: "assigneeId", type: "string", description: "Filter by assignee user ID" },
          { name: "status", type: "string", description: "Filter by status: not_started, in_progress, completed, on_hold, blocked" },
          { name: "limit", type: "number", description: "Max results (default 100, max 500)" },
          { name: "offset", type: "number", description: "Pagination offset" },
        ],
        exampleResponse: `[{
  "id": "abc-123",
  "title": "Review Q1 report",
  "status": "in_progress",
  "priority": "2",
  "teamId": "team-456",
  "assigneeId": "user-789",
  "dueDate": "2026-03-15T00:00:00.000Z",
  "createdAt": "2026-02-01T10:00:00.000Z"
}]`,
      },
      {
        method: "GET",
        path: "/api/v1/todos/:id",
        description: "Get a single todo by ID",
      },
      {
        method: "POST",
        path: "/api/v1/todos",
        description: "Create a new todo",
        bodyParams: [
          { name: "title", type: "string", required: true, description: "Todo title" },
          { name: "description", type: "string", description: "Todo description" },
          { name: "teamId", type: "string", required: true, description: "Team ID to assign to" },
          { name: "assigneeId", type: "string", description: "User ID to assign" },
          { name: "priority", type: "string", description: "Priority: 1-5 (1=highest)" },
          { name: "status", type: "string", description: "Status: not_started, in_progress, completed, on_hold, blocked" },
          { name: "dueDate", type: "string", description: "Due date (ISO 8601)" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/todos/:id",
        description: "Update an existing todo",
        bodyParams: [
          { name: "title", type: "string", description: "Updated title" },
          { name: "description", type: "string", description: "Updated description" },
          { name: "assigneeId", type: "string", description: "Updated assignee" },
          { name: "priority", type: "string", description: "Updated priority (1-5)" },
          { name: "status", type: "string", description: "Updated status" },
          { name: "dueDate", type: "string", description: "Updated due date (ISO 8601 or null)" },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/todos/:id/attachments",
        description: "List file attachments on a todo. Each item includes id, fileName, mimeType, fileSize, uploadedBy, createdAt, and a downloadUrl. The list endpoint /api/v1/todos returns an attachmentCount per todo; the single-todo GET /api/v1/todos/:id returns the full attachments array inline.",
      },
      {
        method: "GET",
        path: "/api/v1/todos/:id/attachments/:fileId",
        description: "Stream a single attachment's bytes. Images return inline (Content-Disposition: inline) so you can embed them via <img src=\"…\">; other files return as attachment downloads. Authorization: Bearer <api_key> header is required.",
      },
      {
        method: "POST",
        path: "/api/v1/todos/:id/attachments/upload-url",
        description: "Step 1 of upload: returns { uploadURL, method: 'PUT', expiresInSeconds } — a pre-signed URL to PUT the raw file bytes to. Do not send Authorization on the PUT.",
      },
      {
        method: "POST",
        path: "/api/v1/todos/:id/attachments",
        description: "Step 2 of upload: register the uploaded file against the todo after PUTting bytes to the upload URL.",
        bodyParams: [
          { name: "fileUrl", type: "string", required: true, description: "The uploadURL returned in step 1 (or its normalized /objects/... path)" },
          { name: "fileName", type: "string", required: true, description: "Original filename to display" },
          { name: "fileSize", type: "number", required: true, description: "Size in bytes" },
          { name: "mimeType", type: "string", required: true, description: "MIME type (e.g. image/png, application/pdf)" },
        ],
      },
      {
        method: "DELETE",
        path: "/api/v1/todos/:id/attachments/:fileId",
        description: "Remove an attachment from a todo (deletes the DB row and the underlying object bytes).",
      },
    ],
  },
  {
    name: "Issues",
    description: "Track and manage issues across teams",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/issues",
        description: "List issues for your company",
        queryParams: [
          { name: "teamId", type: "string", description: "Filter by team ID" },
          { name: "assigneeId", type: "string", description: "Filter by assignee" },
          { name: "status", type: "string", description: "Filter: open, in_progress, resolved, cancelled" },
          { name: "limit", type: "number", description: "Max results (default 100, max 500)" },
          { name: "offset", type: "number", description: "Pagination offset" },
        ],
      },
      { method: "GET", path: "/api/v1/issues/:id", description: "Get a single issue" },
      {
        method: "POST",
        path: "/api/v1/issues",
        description: "Create a new issue",
        bodyParams: [
          { name: "title", type: "string", required: true, description: "Issue title" },
          { name: "description", type: "string", description: "Issue description" },
          { name: "teamId", type: "string", required: true, description: "Team ID" },
          { name: "assigneeId", type: "string", description: "Assignee user ID" },
          { name: "priority", type: "string", description: "Priority: 1-5" },
          { name: "status", type: "string", description: "Status: open, in_progress, resolved, cancelled" },
          { name: "issueType", type: "string", description: "Type: short_term or long_term" },
          { name: "dueDate", type: "string", description: "Due date (ISO 8601)" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/issues/:id",
        description: "Update an existing issue",
        bodyParams: [
          { name: "title", type: "string", description: "Updated title" },
          { name: "description", type: "string", description: "Updated description" },
          { name: "assigneeId", type: "string", description: "Updated assignee" },
          { name: "priority", type: "string", description: "Updated priority" },
          { name: "status", type: "string", description: "Updated status" },
          { name: "dueDate", type: "string", description: "Updated due date" },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/issues/:id/attachments",
        description: "List file attachments on an issue. Each item includes id, fileName, mimeType, fileSize, uploadedBy, createdAt, and a downloadUrl. The list endpoint /api/v1/issues returns an attachmentCount per issue; the single-issue GET /api/v1/issues/:id returns the full attachments array inline.",
      },
      {
        method: "GET",
        path: "/api/v1/issues/:id/attachments/:fileId",
        description: "Stream a single attachment's bytes. Images return inline (Content-Disposition: inline) so you can embed them via <img src=\"…\">; other files return as attachment downloads. Authorization: Bearer <api_key> header is required.",
      },
      {
        method: "POST",
        path: "/api/v1/issues/:id/attachments/upload-url",
        description: "Step 1 of upload: returns { uploadURL, method: 'PUT', expiresInSeconds } — a pre-signed URL to PUT the raw file bytes to. Do not send Authorization on the PUT.",
      },
      {
        method: "POST",
        path: "/api/v1/issues/:id/attachments",
        description: "Step 2 of upload: register the uploaded file against the issue after PUTting bytes to the upload URL.",
        bodyParams: [
          { name: "fileUrl", type: "string", required: true, description: "The uploadURL returned in step 1 (or its normalized /objects/... path)" },
          { name: "fileName", type: "string", required: true, description: "Original filename to display" },
          { name: "fileSize", type: "number", required: true, description: "Size in bytes" },
          { name: "mimeType", type: "string", required: true, description: "MIME type (e.g. image/png, application/pdf)" },
        ],
      },
      {
        method: "DELETE",
        path: "/api/v1/issues/:id/attachments/:fileId",
        description: "Remove an attachment from an issue (deletes the DB row and the underlying object bytes).",
      },
    ],
  },
  {
    name: "Headlines",
    description: "Share news and updates across teams",
    endpoints: [
      { method: "GET", path: "/api/v1/headlines", description: "List headlines for your company" },
      { method: "GET", path: "/api/v1/headlines/:id", description: "Get a single headline" },
      {
        method: "POST",
        path: "/api/v1/headlines",
        description: "Create a new headline",
        bodyParams: [
          { name: "title", type: "string", required: true, description: "Headline title" },
          { name: "description", type: "string", description: "Headline description" },
          { name: "teamIds", type: "string[]", required: true, description: "Array of team IDs to share with" },
          { name: "status", type: "string", description: "Status: active, done, archived" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/headlines/:id",
        description: "Update a headline",
        bodyParams: [
          { name: "title", type: "string", description: "Updated title" },
          { name: "description", type: "string", description: "Updated description" },
          { name: "status", type: "string", description: "Updated status" },
        ],
      },
    ],
  },
  {
    name: "Goals",
    description: "Manage goals and track progress",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/goals",
        description: "List goals for your company",
        queryParams: [
          { name: "teamId", type: "string", description: "Filter by team" },
          { name: "assigneeId", type: "string", description: "Filter by assignee" },
          { name: "status", type: "string", description: "Filter: on_track, off_track, completed, failed, cancelled, archived" },
          { name: "limit", type: "number", description: "Max results" },
          { name: "offset", type: "number", description: "Pagination offset" },
        ],
      },
      { method: "GET", path: "/api/v1/goals/:id", description: "Get a single goal with milestones, strategies, and RACI assignments" },
      {
        method: "POST",
        path: "/api/v1/goals",
        description: "Create a new goal",
        bodyParams: [
          { name: "title", type: "string", required: true, description: "Goal title" },
          { name: "description", type: "string", description: "Goal description" },
          { name: "outcome", type: "string", description: "Outcome statement (what success looks like)" },
          { name: "teamId", type: "string", required: true, description: "Team ID" },
          { name: "assigneeId", type: "string", description: "Owner user ID" },
          { name: "status", type: "string", description: "Status" },
          { name: "priority", type: "string", description: "Priority: company, team, personal" },
          { name: "dueDate", type: "string", description: "Due date (ISO 8601)" },
          { name: "progress", type: "number", description: "Progress 0-100" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/goals/:id",
        description: "Update an existing goal",
        bodyParams: [
          { name: "title", type: "string", description: "Updated title" },
          { name: "description", type: "string", description: "Updated description" },
          { name: "outcome", type: "string", description: "Updated outcome statement" },
          { name: "status", type: "string", description: "Updated status" },
          { name: "progress", type: "number", description: "Updated progress" },
          { name: "dueDate", type: "string", description: "Updated due date" },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/goals/:id/attachments",
        description: "List file attachments on a goal. Each item includes id, fileName, mimeType, fileSize, uploadedBy, createdAt, and a downloadUrl. The list endpoint /api/v1/goals returns an attachmentCount per goal; the single-goal GET /api/v1/goals/:id returns the full attachments array inline.",
      },
      {
        method: "GET",
        path: "/api/v1/goals/:id/attachments/:fileId",
        description: "Stream a single attachment's bytes. Images return inline (Content-Disposition: inline) so you can embed them via <img src=\"…\">; other files return as attachment downloads. Authorization: Bearer <api_key> header is required.",
      },
      {
        method: "POST",
        path: "/api/v1/goals/:id/attachments/upload-url",
        description: "Step 1 of upload: returns { uploadURL, method: 'PUT', expiresInSeconds } — a pre-signed URL to PUT the raw file bytes to. Do not send Authorization on the PUT.",
      },
      {
        method: "POST",
        path: "/api/v1/goals/:id/attachments",
        description: "Step 2 of upload: register the uploaded file against the goal after PUTting bytes to the upload URL.",
        bodyParams: [
          { name: "fileUrl", type: "string", required: true, description: "The uploadURL returned in step 1 (or its normalized /objects/... path)" },
          { name: "fileName", type: "string", required: true, description: "Original filename to display" },
          { name: "fileSize", type: "number", required: true, description: "Size in bytes" },
          { name: "mimeType", type: "string", required: true, description: "MIME type (e.g. image/png, application/pdf)" },
        ],
      },
      {
        method: "DELETE",
        path: "/api/v1/goals/:id/attachments/:fileId",
        description: "Remove an attachment from a goal (deletes the DB row and the underlying object bytes).",
      },
    ],
  },
  {
    name: "Goal Strategies",
    description: "Manage completable strategy items on a goal",
    endpoints: [
      { method: "GET", path: "/api/v1/goals/:goalId/strategies", description: "List strategies for a goal (ordered by position)" },
      {
        method: "POST",
        path: "/api/v1/goals/:goalId/strategies",
        description: "Add a strategy to a goal",
        bodyParams: [
          { name: "text", type: "string", required: true, description: "Strategy text" },
          { name: "completed", type: "boolean", description: "Completion state (default false)" },
          { name: "position", type: "number", description: "Order position (defaults to end)" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/goals/:goalId/strategies/:strategyId",
        description: "Update a strategy",
        bodyParams: [
          { name: "text", type: "string", description: "Updated text" },
          { name: "completed", type: "boolean", description: "Toggle completion" },
          { name: "position", type: "number", description: "Reorder position" },
        ],
      },
      { method: "DELETE", path: "/api/v1/goals/:goalId/strategies/:strategyId", description: "Remove a strategy" },
    ],
  },
  {
    name: "Goal RACI",
    description: "Manage Responsible / Accountable / Consulted / Informed assignments on a goal. The goal owner is auto-added as Accountable and cannot be removed from that role.",
    endpoints: [
      { method: "GET", path: "/api/v1/goals/:goalId/raci", description: "List RACI assignments for a goal" },
      {
        method: "POST",
        path: "/api/v1/goals/:goalId/raci",
        description: "Assign a user to a RACI role on the goal",
        bodyParams: [
          { name: "userId", type: "string", required: true, description: "Target user ID (must be in your company)" },
          { name: "role", type: "string", required: true, description: "responsible | accountable | consulted | informed" },
        ],
      },
      { method: "DELETE", path: "/api/v1/goals/:goalId/raci/:assignmentId", description: "Remove a RACI assignment" },
    ],
  },
  {
    name: "Milestones",
    description: "Manage milestones within goals",
    endpoints: [
      { method: "GET", path: "/api/v1/goals/:goalId/milestones", description: "List milestones for a goal" },
      {
        method: "POST",
        path: "/api/v1/goals/:goalId/milestones",
        description: "Create a new milestone",
        bodyParams: [
          { name: "title", type: "string", required: true, description: "Milestone title" },
          { name: "description", type: "string", description: "Description" },
          { name: "dueDate", type: "string", description: "Due date (ISO 8601)" },
          { name: "assigneeId", type: "string", description: "Assignee user ID" },
          { name: "completed", type: "boolean", description: "Completion status" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/milestones/:id",
        description: "Update a milestone",
        bodyParams: [
          { name: "title", type: "string", description: "Updated title" },
          { name: "completed", type: "boolean", description: "Mark as completed" },
          { name: "dueDate", type: "string", description: "Updated due date" },
          { name: "assigneeId", type: "string", description: "Updated assignee" },
        ],
      },
    ],
  },
  {
    name: "Directory (Users)",
    description: "Read company user directory",
    endpoints: [
      { method: "GET", path: "/api/v1/users", description: "List all users in your company" },
      { method: "GET", path: "/api/v1/users/:id", description: "Get a single user profile" },
    ],
  },
  {
    name: "Teams & Members",
    description: "Read team structures and memberships",
    endpoints: [
      { method: "GET", path: "/api/v1/teams", description: "List all teams in your company" },
      { method: "GET", path: "/api/v1/teams/:teamId/members", description: "List members of a team" },
    ],
  },
  {
    name: "Scorecards",
    description: "Manage scorecards for tracking team and individual performance",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/scorecards",
        description: "List scorecards for your company",
        queryParams: [
          { name: "teamId", type: "string", description: "Filter by team" },
          { name: "ownerId", type: "string", description: "Filter by owner user ID" },
          { name: "period", type: "string", description: "Filter by period: daily, weekly, monthly, quarterly, annual" },
          { name: "limit", type: "number", description: "Max results (default 100, max 500)" },
          { name: "offset", type: "number", description: "Pagination offset" },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/scorecards/:id",
        description: "Get a scorecard with its assigned metrics",
        exampleResponse: `{
  "id": "sc-123",
  "name": "Weekly Sales Scorecard",
  "period": "weekly",
  "teamId": "team-456",
  "ownerId": "user-789",
  "metrics": [
    { "id": "m-1", "title": "Revenue", "goalValue": "10000", "unitType": "currency" },
    { "id": "m-2", "title": "Calls Made", "goalValue": "50", "unitType": "number" }
  ]
}`,
      },
      {
        method: "POST",
        path: "/api/v1/scorecards",
        description: "Create a new scorecard",
        bodyParams: [
          { name: "name", type: "string", required: true, description: "Scorecard name" },
          { name: "description", type: "string", description: "Scorecard description" },
          { name: "teamId", type: "string", required: true, description: "Team ID" },
          { name: "ownerId", type: "string", required: true, description: "Owner user ID" },
          { name: "period", type: "string", required: true, description: "Period: daily, weekly, monthly, quarterly, annual" },
          { name: "goalId", type: "string", description: "Link to a goal (optional)" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/scorecards/:id",
        description: "Update a scorecard",
        bodyParams: [
          { name: "name", type: "string", description: "Updated name" },
          { name: "description", type: "string", description: "Updated description" },
          { name: "ownerId", type: "string", description: "Updated owner" },
          { name: "period", type: "string", description: "Updated period" },
          { name: "isActive", type: "boolean", description: "Active status" },
        ],
      },
    ],
  },
  {
    name: "Metrics",
    description: "Manage scorecard metrics (line items) that track measurable data",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/metrics",
        description: "List metrics for your company",
        queryParams: [
          { name: "teamId", type: "string", description: "Filter by team" },
          { name: "ownerId", type: "string", description: "Filter by owner" },
          { name: "periodInterval", type: "string", description: "Filter: daily, weekly, monthly, quarterly, annual" },
          { name: "limit", type: "number", description: "Max results (default 100, max 500)" },
          { name: "offset", type: "number", description: "Pagination offset" },
        ],
      },
      {
        method: "GET",
        path: "/api/v1/metrics/:id",
        description: "Get a metric with its data entries",
        queryParams: [
          { name: "periodStart", type: "string", description: "Filter entries from this date (ISO 8601)" },
          { name: "periodEnd", type: "string", description: "Filter entries until this date (ISO 8601)" },
        ],
        exampleResponse: `{
  "id": "m-1",
  "title": "Weekly Revenue",
  "ownerId": "user-789",
  "periodInterval": "weekly",
  "unitType": "currency",
  "goalValue": "10000",
  "entries": [
    { "id": "e-1", "value": "12500", "periodStart": "2026-02-10", "periodEnd": "2026-02-16" },
    { "id": "e-2", "value": "9800", "periodStart": "2026-02-03", "periodEnd": "2026-02-09" }
  ]
}`,
      },
      {
        method: "POST",
        path: "/api/v1/metrics",
        description: "Create a new metric",
        bodyParams: [
          { name: "title", type: "string", required: true, description: "Metric title" },
          { name: "description", type: "string", description: "Description" },
          { name: "teamId", type: "string", required: true, description: "Team ID" },
          { name: "ownerId", type: "string", required: true, description: "Owner user ID" },
          { name: "periodInterval", type: "string", required: true, description: "Period: daily, weekly, monthly, quarterly, annual" },
          { name: "unitType", type: "string", description: "Unit: number, currency, percentage, yes_no, text" },
          { name: "orientationRule", type: "string", description: "Rule: greater_than_or_equal, less_than_or_equal, equal_to, between" },
          { name: "goalValue", type: "string", description: "Target value" },
          { name: "source", type: "string", description: "Data source (e.g., CRM, manual)" },
          { name: "scorecardId", type: "string", description: "Auto-assign to a scorecard" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/metrics/:id",
        description: "Update a metric",
        bodyParams: [
          { name: "title", type: "string", description: "Updated title" },
          { name: "description", type: "string", description: "Updated description" },
          { name: "ownerId", type: "string", description: "Updated owner" },
          { name: "unitType", type: "string", description: "Updated unit type" },
          { name: "goalValue", type: "string", description: "Updated target value" },
          { name: "isActive", type: "boolean", description: "Active status" },
        ],
      },
    ],
  },
  {
    name: "Scorecard Entries",
    description: "Read and write data entries (values) for metrics",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/scorecards/:id/entries",
        description: "List data entries for a scorecard's metrics",
        queryParams: [
          { name: "periodStart", type: "string", description: "Filter from date (ISO 8601)" },
          { name: "periodEnd", type: "string", description: "Filter to date (ISO 8601)" },
          { name: "limit", type: "number", description: "Max results (default 500, max 1000)" },
          { name: "offset", type: "number", description: "Pagination offset" },
        ],
      },
      {
        method: "POST",
        path: "/api/v1/metrics/:metricId/entries",
        description: "Add a new data entry for a metric",
        bodyParams: [
          { name: "value", type: "string", required: true, description: "The metric value" },
          { name: "notes", type: "string", description: "Notes about this entry" },
          { name: "periodStart", type: "string", required: true, description: "Period start date (ISO 8601)" },
          { name: "periodEnd", type: "string", required: true, description: "Period end date (ISO 8601)" },
          { name: "scorecardId", type: "string", description: "Scorecard ID to associate with" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/entries/:id",
        description: "Update a data entry",
        bodyParams: [
          { name: "value", type: "string", description: "Updated value" },
          { name: "notes", type: "string", description: "Updated notes" },
        ],
      },
    ],
  },
  {
    name: "Accountability Chart",
    description: "Read org chart seats, roles, and assignments",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/accountability-chart",
        description: "Get full accountability chart with seats, roles, and user assignments",
        exampleResponse: `[{
  "id": "seat-123",
  "title": "CEO",
  "parentSeatId": null,
  "roles": [{ "title": "Strategic direction" }],
  "assignments": [{ "userId": "user-1", "user": { "name": "Jane" } }]
}]`,
      },
    ],
  },
  {
    name: "Meeting Recordings",
    description: "Access video rooms and their recordings",
    endpoints: [
      { method: "GET", path: "/api/v1/rooms", description: "List video rooms for your company" },
      { method: "GET", path: "/api/v1/rooms/:roomId/recordings", description: "List recordings for a room" },
    ],
  },
  {
    name: "Knowledge Base",
    description: "Manage knowledge items (FAQs, documents, training materials). All endpoints are scoped to your API key's company. To access team-scoped or private items, pass an optional X-Actor-User-Id header naming a user in the same company — visibility is then evaluated against that user's team memberships (team scope) or ownership (private scope), mirroring the in-app rules. Without the header, only company-scoped items are visible. This header applies to all knowledge endpoints below, including comments, versions, and files. WARNING: the actor header is a trusted-context assertion, not authenticated user identity — any holder of a company API key can claim to act on behalf of any user in that same company. Treat the API key like an admin credential and only use the actor header from tightly controlled integrations.",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/knowledge",
        description: "List knowledge items in your company. Supports search via ?q= (multi-word, HTML-aware).",
        queryParams: [
          { name: "scope", type: "string", description: "Filter by scope: company, team, or private" },
          { name: "teamId", type: "string", description: "Filter by team ID (returns items linked to that team)" },
          { name: "q", type: "string", description: "Search text in title and content (uses the same engine as the in-app search)" },
          { name: "limit", type: "number", description: "Max results (default 100, max 500)" },
          { name: "offset", type: "number", description: "Pagination offset" },
        ],
      },
      { method: "GET", path: "/api/v1/knowledge/:id", description: "Get a single knowledge item with its team associations" },
      {
        method: "POST",
        path: "/api/v1/knowledge",
        description: "Create a new knowledge item",
        bodyParams: [
          { name: "title", type: "string", required: true, description: "Title" },
          { name: "content", type: "string", required: true, description: "Body content (HTML or text)" },
          { name: "scope", type: "string", required: true, description: "company, team, or private" },
          { name: "type", type: "string", required: true, description: "faq, document, or training" },
          { name: "teamIds", type: "string[]", description: "Team IDs to associate (when scope=team)" },
          { name: "teamId", type: "string", description: "Legacy single team ID (when scope=team)" },
          { name: "userId", type: "string", description: "Owning user (required for private scope)" },
          { name: "ownerId", type: "string", description: "Assigned owner user ID" },
          { name: "coverImagePath", type: "string", description: "Cover image object path" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/knowledge/:id",
        description: "Update a knowledge item. When title or content changes, a version snapshot is persisted FIRST; the update fails if the snapshot cannot be written, so version history stays consistent.",
        bodyParams: [
          { name: "title", type: "string", description: "Updated title" },
          { name: "content", type: "string", description: "Updated content" },
          { name: "scope", type: "string", description: "Updated scope" },
          { name: "type", type: "string", description: "Updated type" },
          { name: "teamIds", type: "string[]", description: "Replace team associations (when scope=team)" },
          { name: "ownerId", type: "string", description: "Updated owner" },
          { name: "userId", type: "string", description: "Updated user (for private items)" },
          { name: "coverImagePath", type: "string", description: "Updated cover image path" },
          { name: "updatedById", type: "string", description: "User ID to attribute the version snapshot to (required if no ownerId can be derived)" },
        ],
      },
      { method: "DELETE", path: "/api/v1/knowledge/:id", description: "Delete a knowledge item and its files" },
    ],
  },
  {
    name: "Knowledge Comments",
    description: "Discuss knowledge items via threaded comments",
    endpoints: [
      { method: "GET", path: "/api/v1/knowledge/:id/comments", description: "List comments on a knowledge item" },
      {
        method: "POST",
        path: "/api/v1/knowledge/:id/comments",
        description: "Add a comment",
        bodyParams: [
          { name: "content", type: "string", required: true, description: "Comment text" },
          { name: "userId", type: "string", required: true, description: "Author user ID (must be in your company)" },
          { name: "mentionedUserIds", type: "string[]", description: "Users mentioned in the comment" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/knowledge/comments/:commentId",
        description: "Update a comment",
        bodyParams: [
          { name: "content", type: "string", description: "Updated text" },
          { name: "mentionedUserIds", type: "string[]", description: "Updated mentions" },
        ],
      },
      { method: "DELETE", path: "/api/v1/knowledge/comments/:commentId", description: "Delete a comment" },
    ],
  },
  {
    name: "Knowledge Versions",
    description: "Read version history snapshots for knowledge items (read-only)",
    endpoints: [
      { method: "GET", path: "/api/v1/knowledge/:id/versions", description: "List version snapshots for a knowledge item" },
      { method: "GET", path: "/api/v1/knowledge/versions/:versionId", description: "Get a specific version snapshot" },
    ],
  },
  {
    name: "Knowledge Files",
    description: "File attachments for knowledge items",
    endpoints: [
      { method: "GET", path: "/api/v1/knowledge/:id/files", description: "List file attachments for a knowledge item" },
      {
        method: "POST",
        path: "/api/v1/knowledge/:id/files/upload-url",
        description: "Request a presigned upload URL. Upload the file with HTTP PUT, then call the files endpoint below.",
      },
      {
        method: "POST",
        path: "/api/v1/knowledge/:id/files",
        description: "Register file metadata after uploading to the presigned URL",
        bodyParams: [
          { name: "fileUrl", type: "string", required: true, description: "The presigned upload URL or object URL returned earlier" },
          { name: "fileName", type: "string", required: true, description: "Original file name" },
          { name: "fileSize", type: "number", description: "File size in bytes" },
          { name: "mimeType", type: "string", description: "File MIME type" },
        ],
      },
      { method: "DELETE", path: "/api/v1/knowledge/files/:fileId", description: "Delete a file attachment" },
    ],
  },
  {
    name: "Calendar Events",
    description: "Read and manage Google Calendar events for users who have connected their calendar",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/calendar/events",
        description: "List calendar events for a user",
        queryParams: [
          { name: "userId", type: "string", required: true, description: "User ID (must have Google Calendar connected)" },
          { name: "timeMin", type: "string", description: "Start time filter (ISO 8601)" },
          { name: "timeMax", type: "string", description: "End time filter (ISO 8601)" },
        ],
      },
      {
        method: "POST",
        path: "/api/v1/calendar/events",
        description: "Create a calendar event",
        bodyParams: [
          { name: "userId", type: "string", required: true, description: "User whose calendar to add to" },
          { name: "summary", type: "string", required: true, description: "Event title" },
          { name: "description", type: "string", description: "Event description" },
          { name: "startDateTime", type: "string", required: true, description: "Start time (ISO 8601)" },
          { name: "endDateTime", type: "string", required: true, description: "End time (ISO 8601)" },
          { name: "attendees", type: "string[]", description: "Array of email addresses" },
          { name: "location", type: "string", description: "Event location" },
        ],
      },
      {
        method: "PATCH",
        path: "/api/v1/calendar/events/:eventId",
        description: "Update a calendar event",
        bodyParams: [
          { name: "userId", type: "string", required: true, description: "User whose calendar contains the event" },
          { name: "summary", type: "string", description: "Updated title" },
          { name: "startDateTime", type: "string", description: "Updated start time" },
          { name: "endDateTime", type: "string", description: "Updated end time" },
          { name: "attendees", type: "string[]", description: "Updated attendees" },
          { name: "location", type: "string", description: "Updated location" },
        ],
      },
    ],
  },
];

function EndpointCard({ endpoint }: { endpoint: Endpoint }) {
  const [isOpen, setIsOpen] = useState(false);
  const { toast } = useToast();

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copied to clipboard" });
  };

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger className="w-full">
        <div className="flex items-center gap-3 p-3 hover:bg-muted/50 rounded-lg transition-colors text-left">
          {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />}
          <Badge className={`${methodColors[endpoint.method]} text-xs font-mono px-2 py-0.5 flex-shrink-0`}>
            {endpoint.method}
          </Badge>
          <code className="text-sm font-mono flex-1 truncate">{endpoint.path}</code>
          <span className="text-xs text-muted-foreground hidden sm:block">{endpoint.description}</span>
        </div>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="ml-10 mr-3 mb-4 space-y-3">
          <p className="text-sm text-muted-foreground">{endpoint.description}</p>

          {endpoint.queryParams && endpoint.queryParams.length > 0 && (
            <div>
              <h5 className="text-xs font-semibold uppercase text-muted-foreground mb-2">Query Parameters</h5>
              <div className="space-y-1">
                {endpoint.queryParams.map((p) => (
                  <div key={p.name} className="flex items-start gap-2 text-sm">
                    <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">{p.name}</code>
                    <span className="text-muted-foreground text-xs">({p.type})</span>
                    {p.required && <Badge variant="destructive" className="text-[10px] px-1 py-0">required</Badge>}
                    <span className="text-xs text-muted-foreground">{p.description}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {endpoint.bodyParams && endpoint.bodyParams.length > 0 && (
            <div>
              <h5 className="text-xs font-semibold uppercase text-muted-foreground mb-2">Request Body (JSON)</h5>
              <div className="space-y-1">
                {endpoint.bodyParams.map((p) => (
                  <div key={p.name} className="flex items-start gap-2 text-sm">
                    <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">{p.name}</code>
                    <span className="text-muted-foreground text-xs">({p.type})</span>
                    {p.required && <Badge variant="destructive" className="text-[10px] px-1 py-0">required</Badge>}
                    <span className="text-xs text-muted-foreground">{p.description}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {endpoint.exampleResponse && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <h5 className="text-xs font-semibold uppercase text-muted-foreground">Example Response</h5>
                <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => copyToClipboard(endpoint.exampleResponse!)}>
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
              <pre className="bg-muted rounded-lg p-3 text-xs font-mono overflow-x-auto whitespace-pre">
                {endpoint.exampleResponse}
              </pre>
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export default function ApiDocsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const baseUrl = typeof window !== "undefined" ? window.location.origin : "";

  const curlExample = `curl -H "Authorization: Bearer dz_YOUR_API_KEY" \\
  ${baseUrl}/api/v1/todos`;

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <Header />
        <main className="flex-1 p-4 md:p-6 overflow-y-auto">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Book className="h-6 w-6 text-primary" />
                  <h1 className="text-2xl font-bold">API Documentation</h1>
                  <Badge variant="outline" className="text-xs">v1</Badge>
                </div>
                <p className="text-muted-foreground mt-1">
                  Integrate Family OS with your external tools and workflows
                </p>
              </div>
              {user?.role === "company_admin" && (
                <Link href="/api-keys">
                  <Button variant="outline" size="sm">
                    <Key className="h-4 w-4 mr-1" />
                    Manage Keys
                  </Button>
                </Link>
              )}
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Authentication</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  All API requests require a Bearer token in the Authorization header. Company admins can generate API keys from the{" "}
                  <Link href="/api-keys" className="text-primary underline">API Keys page</Link>.
                </p>
                <div className="bg-muted rounded-lg p-3 relative">
                  <pre className="text-xs font-mono overflow-x-auto whitespace-pre">{curlExample}</pre>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="absolute top-2 right-2 h-6 w-6 p-0"
                    onClick={() => {
                      navigator.clipboard.writeText(curlExample);
                      toast({ title: "Copied" });
                    }}
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p><strong>Permissions:</strong> API keys can have <code className="bg-muted px-1 rounded">read</code> and/or <code className="bg-muted px-1 rounded">write</code> permissions.</p>
                  <p><strong>Rate Limits:</strong> All endpoints are scoped to your company. Standard rate limits apply.</p>
                  <p><strong>Responses:</strong> All responses are JSON. Errors return <code className="bg-muted px-1 rounded">{`{ "error": "message" }`}</code></p>
                  <p><strong>Pagination:</strong> List endpoints support <code className="bg-muted px-1 rounded">limit</code> (max 500) and <code className="bg-muted px-1 rounded">offset</code> query parameters.</p>
                  <p><strong>Dates:</strong> All dates are ISO 8601 format (e.g., <code className="bg-muted px-1 rounded">2026-03-15T00:00:00.000Z</code>).</p>
                </div>
              </CardContent>
            </Card>

            {apiGroups.map((group) => (
              <Card key={group.name}>
                <CardHeader className="pb-2">
                  <div>
                    <CardTitle className="text-lg">{group.name}</CardTitle>
                    <p className="text-sm text-muted-foreground">{group.description}</p>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="divide-y">
                    {group.endpoints.map((endpoint) => (
                      <EndpointCard key={`${endpoint.method}-${endpoint.path}`} endpoint={endpoint} />
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
