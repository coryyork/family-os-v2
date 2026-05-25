import type { Express, Request, Response, NextFunction } from "express";
import { storage } from "./storage";
import { db } from "./db";
import { eq, and, inArray, desc, sql, or, isNull } from "drizzle-orm";
import {
  apiKeys, users, teams, teamMembers, companies, todos, todoFiles, issues, issueFiles, goals, goalFiles, goalMilestones,
  goalStrategies, goalRaciAssignments,
  headlines, headlineTeamStatus, orgChartSeats, orgChartRoles, orgChartSeatAssignments, rooms, recordings,
  goalTeams, scorecards, scorecardLineItems, scorecardLineItemAssignments, scorecardEntries,
  aiKnowledgeItems, aiKnowledgeItemTeams, aiKnowledgeItemVersions, aiKnowledgeItemComments,
  aiKnowledgeFiles,
  type InsertAIKnowledgeItem, type AIKnowledgeItem, type AIKnowledgeItemWithTeams,
  type AIKnowledgeItemComment, type User,
} from "@shared/schema";
import { ObjectStorageService } from "./objectStorage";
import { z } from "zod";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { googleCalendarService } from "./google-calendar-service";
import { sendGoalRaciAssignedEmail } from "./email";

const RACI_ROLE_LABELS_V1: Record<"responsible" | "accountable" | "consulted" | "informed", string> = {
  responsible: "Responsible",
  accountable: "Accountable",
  consulted: "Consulted",
  informed: "Informed",
};

declare global {
  namespace Express {
    interface Request {
      apiKey?: {
        id: string;
        companyId: string;
        permissions: string[] | null;
      };
    }
  }
}

async function enrichHeadlinesWithTeamStatuses<T extends { id: string; teamIds: string[] | null; status: string }>(
  rows: T[],
  visibleTeamIds: string[],
): Promise<(T & { teamStatuses: Record<string, string>; status: string })[]> {
  if (rows.length === 0) return [];
  const ids = rows.map(r => r.id);
  const statusRows = await db.select().from(headlineTeamStatus).where(inArray(headlineTeamStatus.headlineId, ids));
  const byHeadline = new Map<string, Map<string, string>>();
  for (const r of statusRows) {
    let inner = byHeadline.get(r.headlineId);
    if (!inner) { inner = new Map(); byHeadline.set(r.headlineId, inner); }
    inner.set(r.teamId, r.status);
  }
  const visible = new Set(visibleTeamIds);
  return rows.map(r => {
    const statuses: Record<string, string> = {};
    const inner = byHeadline.get(r.id);
    for (const tid of r.teamIds ?? []) {
      statuses[tid] = inner?.get(tid) || r.status || 'active';
    }
    // status = active if any visible team's status is active; else done if any done; else archived
    const visibleStatuses = Object.entries(statuses)
      .filter(([tid]) => visible.has(tid))
      .map(([, s]) => s);
    let aggregateStatus = r.status || 'active';
    if (visibleStatuses.length > 0) {
      if (visibleStatuses.some(s => s === 'active')) aggregateStatus = 'active';
      else if (visibleStatuses.some(s => s === 'done')) aggregateStatus = 'done';
      else aggregateStatus = 'archived';
    }
    return { ...r, teamStatuses: statuses, status: aggregateStatus };
  });
}

function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function generateApiKey(): { fullKey: string; prefix: string; hash: string } {
  const raw = randomBytes(32).toString("hex");
  const fullKey = `dz_${raw}`;
  const prefix = fullKey.substring(0, 11);
  const hash = hashApiKey(fullKey);
  return { fullKey, prefix, hash };
}

async function apiKeyAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header. Use: Bearer <api_key>" });
  }

  const key = authHeader.slice(7);
  const keyHash = hashApiKey(key);

  const [apiKeyRecord] = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, keyHash), eq(apiKeys.isActive, true)));

  if (!apiKeyRecord) {
    return res.status(401).json({ error: "Invalid API key" });
  }

  if (apiKeyRecord.expiresAt && new Date(apiKeyRecord.expiresAt) < new Date()) {
    return res.status(401).json({ error: "API key has expired" });
  }

  db.update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, apiKeyRecord.id))
    .execute()
    .catch(() => {});

  req.apiKey = {
    id: apiKeyRecord.id,
    companyId: apiKeyRecord.companyId,
    permissions: apiKeyRecord.permissions,
  };

  next();
}

function requirePermission(permission: "read" | "write") {
  return (req: Request, res: Response, next: NextFunction) => {
    const perms = req.apiKey?.permissions;
    if (!perms || !perms.includes(permission)) {
      return res.status(403).json({ error: `API key does not have '${permission}' permission` });
    }
    next();
  };
}

async function verifyCompanyOwnership(companyId: string, opts: { teamId?: string | null; ownerId?: string | null }): Promise<boolean> {
  if (opts.teamId) {
    const [team] = await db.select().from(teams).where(eq(teams.id, opts.teamId));
    if (team && team.companyId === companyId) return true;
  }
  if (opts.ownerId) {
    const [owner] = await db.select().from(users).where(eq(users.id, opts.ownerId));
    if (owner && owner.companyId === companyId) return true;
  }
  return false;
}

function sanitizeUser(u: any) {
  const { password, limitlessApiKey, passwordResetToken, passwordResetExpiresAt, inboundEmailTokenHash, ...safe } = u;
  return safe;
}

export function registerApiV1Routes(app: Express) {

  // ─── API Key Management (session-authenticated, for company admins) ────────

  app.post("/api/v1/keys", async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.isAuthenticated?.() || !req.user) {
        return res.status(401).json({ error: "Login required to manage API keys" });
      }
      const user = req.user as any;
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can create API keys" });
      }

      const bodySchema = z.object({
        name: z.string().min(1).max(100),
        permissions: z.array(z.enum(["read", "write"])).min(1, "At least one permission is required").default(["read", "write"]),
      });
      const body = bodySchema.parse(req.body);

      const { fullKey, prefix, hash } = generateApiKey();

      const [created] = await db
        .insert(apiKeys)
        .values({
          companyId: user.companyId,
          name: body.name,
          keyHash: hash,
          keyPrefix: prefix,
          permissions: body.permissions,
          createdBy: user.id,
        })
        .returning();

      res.status(201).json({
        id: created.id,
        name: created.name,
        key: fullKey,
        keyPrefix: prefix,
        permissions: created.permissions,
        message: "Save this key now — it won't be shown again.",
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/keys", async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.isAuthenticated?.() || !req.user) {
        return res.status(401).json({ error: "Login required" });
      }
      const user = req.user as any;
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can view API keys" });
      }

      const keys = await db
        .select({
          id: apiKeys.id,
          name: apiKeys.name,
          keyPrefix: apiKeys.keyPrefix,
          permissions: apiKeys.permissions,
          isActive: apiKeys.isActive,
          lastUsedAt: apiKeys.lastUsedAt,
          createdAt: apiKeys.createdAt,
          expiresAt: apiKeys.expiresAt,
        })
        .from(apiKeys)
        .where(eq(apiKeys.companyId, user.companyId))
        .orderBy(desc(apiKeys.createdAt));

      res.json(keys);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/v1/keys/:keyId", async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.isAuthenticated?.() || !req.user) {
        return res.status(401).json({ error: "Login required" });
      }
      const user = req.user as any;
      if (user.role !== "company_admin") {
        return res.status(403).json({ error: "Only company admins can revoke API keys" });
      }

      const [updated] = await db
        .update(apiKeys)
        .set({ isActive: false })
        .where(and(eq(apiKeys.id, req.params.keyId), eq(apiKeys.companyId, user.companyId)))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: "API key not found" });
      }

      res.json({ message: "API key revoked" });
    } catch (error) {
      next(error);
    }
  });

  // ─── All API v1 data routes (API-key authenticated) ────────────────────────

  const router = app.route.bind(app);

  // ─── TODOS ─────────────────────────────────────────────────────────────────

  app.get("/api/v1/todos", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const { teamId, assigneeId, status, limit: limitStr, offset: offsetStr } = req.query;

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);

      if (teamIds.length === 0) return res.json([]);

      let conditions: any[] = [inArray(todos.teamId, teamIds)];
      if (teamId) conditions.push(eq(todos.teamId, teamId as string));
      if (assigneeId) conditions.push(eq(todos.assigneeId, assigneeId as string));
      if (status) conditions.push(eq(todos.status, status as any));

      const limit = Math.min(parseInt(limitStr as string) || 100, 500);
      const offset = parseInt(offsetStr as string) || 0;

      const result = await db
        .select()
        .from(todos)
        .where(and(...conditions))
        .orderBy(desc(todos.createdAt))
        .limit(limit)
        .offset(offset);

      const todoIds = result.map(t => t.id);
      let countsByTodo = new Map<string, number>();
      if (todoIds.length > 0) {
        const counts = await db
          .select({ todoId: todoFiles.todoId, count: sql<number>`count(*)::int` })
          .from(todoFiles)
          .where(inArray(todoFiles.todoId, todoIds))
          .groupBy(todoFiles.todoId);
        countsByTodo = new Map(counts.map(c => [c.todoId, Number(c.count)]));
      }

      const withCounts = result.map(t => ({ ...t, attachmentCount: countsByTodo.get(t.id) ?? 0 }));
      res.json(withCounts);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/todos/:id", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [todo] = await db.select().from(todos).where(eq(todos.id, req.params.id));
      if (!todo) return res.status(404).json({ error: "Todo not found" });

      const [team] = await db.select().from(teams).where(eq(teams.id, todo.teamId));
      if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Todo not found" });

      const attachments = await listTodoAttachments(req, todo.id);
      res.json({ ...todo, attachments });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/todos", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        teamId: z.string(),
        assigneeId: z.string().optional(),
        priority: z.enum(["1", "2", "3", "4", "5"]).optional().default("3"),
        status: z.enum(["not_started", "in_progress", "completed", "on_hold", "blocked"]).optional(),
        dueDate: z.string().optional(),
        startDate: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      const [team] = await db.select().from(teams).where(eq(teams.id, body.teamId));
      if (!team || team.companyId !== companyId) {
        return res.status(400).json({ error: "Team not found or does not belong to your company" });
      }

      const creatorId = body.assigneeId || (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId)).limit(1))[0]?.id;
      if (!creatorId) return res.status(400).json({ error: "No valid user found for createdBy" });

      const [created] = await db.insert(todos).values({
        title: body.title,
        description: body.description,
        teamId: body.teamId,
        assigneeId: body.assigneeId,
        createdBy: creatorId,
        priority: body.priority as any,
        status: body.status as any,
        dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
        startDate: body.startDate ? new Date(body.startDate) : undefined,
      }).returning();

      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/todos/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [existing] = await db.select().from(todos).where(eq(todos.id, req.params.id));
      if (!existing) return res.status(404).json({ error: "Todo not found" });

      const [team] = await db.select().from(teams).where(eq(teams.id, existing.teamId));
      if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Todo not found" });

      const bodySchema = z.object({
        title: z.string().min(1).optional(),
        description: z.string().optional().nullable(),
        assigneeId: z.string().optional().nullable(),
        priority: z.enum(["1", "2", "3", "4", "5"]).optional(),
        status: z.enum(["not_started", "in_progress", "completed", "on_hold", "blocked"]).optional(),
        dueDate: z.string().optional().nullable(),
        startDate: z.string().optional().nullable(),
      });
      const body = bodySchema.parse(req.body);

      const updateData: any = {};
      if (body.title !== undefined) updateData.title = body.title;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.assigneeId !== undefined) updateData.assigneeId = body.assigneeId;
      if (body.priority !== undefined) updateData.priority = body.priority;
      if (body.status !== undefined) updateData.status = body.status;
      if (body.dueDate !== undefined) updateData.dueDate = body.dueDate ? new Date(body.dueDate) : null;
      if (body.startDate !== undefined) updateData.startDate = body.startDate ? new Date(body.startDate) : null;

      const [updated] = await db.update(todos).set(updateData).where(eq(todos.id, req.params.id)).returning();
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // ─── TODO ATTACHMENTS ──────────────────────────────────────────────────────

  async function loadCompanyTodo(req: Request, res: Response, todoId: string) {
    const companyId = req.apiKey!.companyId;
    const [todo] = await db.select().from(todos).where(eq(todos.id, todoId));
    if (!todo) {
      res.status(404).json({ error: "Todo not found" });
      return null;
    }
    const [team] = await db.select().from(teams).where(eq(teams.id, todo.teamId));
    if (!team || team.companyId !== companyId) {
      res.status(404).json({ error: "Todo not found" });
      return null;
    }
    return todo;
  }

  function buildTodoAttachmentDownloadUrl(req: Request, todoId: string, fileId: string) {
    return `${req.protocol}://${req.get("host")}/api/v1/todos/${todoId}/attachments/${fileId}`;
  }

  async function listTodoAttachments(req: Request, todoId: string) {
    const rows = await db
      .select()
      .from(todoFiles)
      .where(eq(todoFiles.todoId, todoId))
      .orderBy(desc(todoFiles.createdAt));
    return rows.map(f => ({
      id: f.id,
      todoId: f.todoId,
      fileName: f.originalFileName,
      mimeType: f.mimeType,
      fileSize: f.fileSize,
      uploadedBy: f.uploadedBy,
      createdAt: f.createdAt,
      downloadUrl: buildTodoAttachmentDownloadUrl(req, todoId, f.id),
    }));
  }

  app.get("/api/v1/todos/:id/attachments", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const todo = await loadCompanyTodo(req, res, req.params.id);
      if (!todo) return;
      const attachments = await listTodoAttachments(req, todo.id);
      res.json(attachments);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/todos/:id/attachments/:fileId", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const todo = await loadCompanyTodo(req, res, req.params.id);
      if (!todo) return;

      const [file] = await db.select().from(todoFiles).where(eq(todoFiles.id, req.params.fileId));
      if (!file || file.todoId !== todo.id) {
        return res.status(404).json({ error: "Attachment not found" });
      }

      const { ObjectStorageService, ObjectNotFoundError } = await import("./objectStorage");
      const objectStorageService = new ObjectStorageService();
      try {
        const objectFile = await objectStorageService.getObjectEntityFile(file.objectPath);
        const disposition = file.mimeType?.startsWith("image/") ? "inline" : "attachment";
        const safeName = encodeURIComponent(file.originalFileName);
        res.setHeader("Content-Disposition", `${disposition}; filename="${safeName}"; filename*=UTF-8''${safeName}`);
        await objectStorageService.downloadObject(objectFile, res);
      } catch (err) {
        if (err instanceof ObjectNotFoundError) {
          return res.status(404).json({ error: "File bytes not found in storage" });
        }
        throw err;
      }
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/todos/:id/attachments/upload-url", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const todo = await loadCompanyTodo(req, res, req.params.id);
      if (!todo) return;
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({
        uploadURL,
        method: "PUT",
        expiresInSeconds: 900,
        note: "PUT the file bytes to uploadURL, then POST /api/v1/todos/:id/attachments with { fileUrl, fileName, fileSize, mimeType } to register it.",
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/todos/:id/attachments", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const todo = await loadCompanyTodo(req, res, req.params.id);
      if (!todo) return;

      const bodySchema = z.object({
        fileUrl: z.string().min(1),
        fileName: z.string().min(1),
        fileSize: z.number().int().nonnegative(),
        mimeType: z.string().min(1),
      });
      const body = bodySchema.parse(req.body);

      const objectStorageService = new ObjectStorageService();
      const objectPath = objectStorageService.normalizeObjectEntityPath(body.fileUrl);
      if (!objectPath.startsWith("/objects/")) {
        return res.status(400).json({ error: "Invalid file URL - upload the file first via the upload-url endpoint" });
      }

      const ownerUserId = todo.createdBy
        || todo.assigneeId
        || (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId)).limit(1))[0]?.id;
      if (!ownerUserId) {
        return res.status(400).json({ error: "No valid user found to own the uploaded file" });
      }

      try {
        await objectStorageService.getObjectEntityFile(objectPath);
        await objectStorageService.trySetObjectEntityAclPolicy(objectPath, {
          owner: ownerUserId,
          visibility: "private",
          aclRules: [],
        });
      } catch (e) {
        return res.status(400).json({ error: "File verification failed - file not found in storage" });
      }

      const saved = await storage.createTodoFile({
        todoId: todo.id,
        fileName: body.fileName,
        originalFileName: body.fileName,
        fileSize: body.fileSize,
        mimeType: body.mimeType,
        objectPath,
        uploadedBy: ownerUserId,
      });

      res.status(201).json({
        id: saved.id,
        todoId: saved.todoId,
        fileName: saved.originalFileName,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        uploadedBy: saved.uploadedBy,
        createdAt: saved.createdAt,
        downloadUrl: buildTodoAttachmentDownloadUrl(req, todo.id, saved.id),
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid file data", details: error.errors });
      }
      next(error);
    }
  });

  app.delete("/api/v1/todos/:id/attachments/:fileId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const todo = await loadCompanyTodo(req, res, req.params.id);
      if (!todo) return;

      const [file] = await db.select().from(todoFiles).where(eq(todoFiles.id, req.params.fileId));
      if (!file || file.todoId !== todo.id) {
        return res.status(404).json({ error: "Attachment not found" });
      }

      const objectStorageService = new ObjectStorageService();
      try {
        await objectStorageService.deleteObjectEntity(file.objectPath);
      } catch (e) {
        // best-effort: continue removing DB row even if storage delete fails
      }

      await storage.deleteTodoFile(file.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // ─── ISSUES ────────────────────────────────────────────────────────────────

  app.get("/api/v1/issues", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const { teamId, assigneeId, status, limit: limitStr, offset: offsetStr } = req.query;

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      if (teamIds.length === 0) return res.json([]);

      let conditions: any[] = [inArray(issues.teamId, teamIds)];
      if (teamId) conditions.push(eq(issues.teamId, teamId as string));
      if (assigneeId) conditions.push(eq(issues.assigneeId, assigneeId as string));
      if (status) conditions.push(eq(issues.status, status as any));

      const limit = Math.min(parseInt(limitStr as string) || 100, 500);
      const offset = parseInt(offsetStr as string) || 0;

      const result = await db
        .select()
        .from(issues)
        .where(and(...conditions))
        .orderBy(desc(issues.createdAt))
        .limit(limit)
        .offset(offset);

      const issueIds = result.map(i => i.id);
      let countsByIssue = new Map<string, number>();
      if (issueIds.length > 0) {
        const counts = await db
          .select({ issueId: issueFiles.issueId, count: sql<number>`count(*)::int` })
          .from(issueFiles)
          .where(inArray(issueFiles.issueId, issueIds))
          .groupBy(issueFiles.issueId);
        countsByIssue = new Map(counts.map(c => [c.issueId, Number(c.count)]));
      }

      const withCounts = result.map(i => ({ ...i, attachmentCount: countsByIssue.get(i.id) ?? 0 }));
      res.json(withCounts);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/issues/:id", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [issue] = await db.select().from(issues).where(eq(issues.id, req.params.id));
      if (!issue) return res.status(404).json({ error: "Issue not found" });

      const [team] = await db.select().from(teams).where(eq(teams.id, issue.teamId));
      if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Issue not found" });

      const attachments = await listIssueAttachments(req, issue.id);
      res.json({ ...issue, attachments });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/issues", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        teamId: z.string(),
        assigneeId: z.string().optional(),
        priority: z.enum(["1", "2", "3", "4", "5"]).optional(),
        status: z.enum(["open", "in_progress", "resolved", "cancelled"]).optional(),
        issueType: z.enum(["short_term", "long_term"]).optional(),
        dueDate: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      const [team] = await db.select().from(teams).where(eq(teams.id, body.teamId));
      if (!team || team.companyId !== companyId) {
        return res.status(400).json({ error: "Team not found or does not belong to your company" });
      }

      const reporterId = body.assigneeId || (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId)).limit(1))[0]?.id;

      const [created] = await db.insert(issues).values({
        title: body.title,
        description: body.description,
        teamId: body.teamId,
        assigneeId: body.assigneeId,
        reporterId: reporterId,
        priority: body.priority as any,
        status: body.status as any,
        issueType: body.issueType as any,
        dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
      }).returning();

      if (reporterId) {
        try {
          await storage.addIssueRaciAssignment(created.id, reporterId, 'informed');
        } catch (raciError) {
          console.error('Failed to auto-add issue creator as Informed:', raciError);
        }
      }

      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/issues/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [existing] = await db.select().from(issues).where(eq(issues.id, req.params.id));
      if (!existing) return res.status(404).json({ error: "Issue not found" });

      const [team] = await db.select().from(teams).where(eq(teams.id, existing.teamId));
      if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Issue not found" });

      const bodySchema = z.object({
        title: z.string().min(1).optional(),
        description: z.string().optional().nullable(),
        assigneeId: z.string().optional().nullable(),
        priority: z.enum(["1", "2", "3", "4", "5"]).optional(),
        status: z.enum(["open", "in_progress", "resolved", "cancelled"]).optional(),
        issueType: z.enum(["short_term", "long_term"]).optional(),
        dueDate: z.string().optional().nullable(),
      });
      const body = bodySchema.parse(req.body);

      const updateData: any = {};
      if (body.title !== undefined) updateData.title = body.title;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.assigneeId !== undefined) updateData.assigneeId = body.assigneeId;
      if (body.priority !== undefined) updateData.priority = body.priority;
      if (body.status !== undefined) updateData.status = body.status;
      if (body.issueType !== undefined) updateData.issueType = body.issueType;
      if (body.dueDate !== undefined) updateData.dueDate = body.dueDate ? new Date(body.dueDate) : null;

      const [updated] = await db.update(issues).set(updateData).where(eq(issues.id, req.params.id)).returning();
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // ─── ISSUE ATTACHMENTS ─────────────────────────────────────────────────────

  // Verify issue belongs to a team in the API key's company. Returns the issue or null.
  async function loadCompanyIssue(req: Request, res: Response, issueId: string) {
    const companyId = req.apiKey!.companyId;
    const [issue] = await db.select().from(issues).where(eq(issues.id, issueId));
    if (!issue) {
      res.status(404).json({ error: "Issue not found" });
      return null;
    }
    const [team] = await db.select().from(teams).where(eq(teams.id, issue.teamId));
    if (!team || team.companyId !== companyId) {
      res.status(404).json({ error: "Issue not found" });
      return null;
    }
    return issue;
  }

  function buildAttachmentDownloadUrl(req: Request, issueId: string, fileId: string) {
    return `${req.protocol}://${req.get("host")}/api/v1/issues/${issueId}/attachments/${fileId}`;
  }

  async function listIssueAttachments(req: Request, issueId: string) {
    const rows = await db
      .select()
      .from(issueFiles)
      .where(eq(issueFiles.issueId, issueId))
      .orderBy(desc(issueFiles.createdAt));
    return rows.map(f => ({
      id: f.id,
      issueId: f.issueId,
      fileName: f.originalFileName,
      mimeType: f.mimeType,
      fileSize: f.fileSize,
      uploadedBy: f.uploadedBy,
      createdAt: f.createdAt,
      downloadUrl: buildAttachmentDownloadUrl(req, issueId, f.id),
    }));
  }

  // List attachments standalone
  app.get("/api/v1/issues/:id/attachments", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const issue = await loadCompanyIssue(req, res, req.params.id);
      if (!issue) return;
      const attachments = await listIssueAttachments(req, issue.id);
      res.json(attachments);
    } catch (error) {
      next(error);
    }
  });

  // Stream attachment bytes
  app.get("/api/v1/issues/:id/attachments/:fileId", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const issue = await loadCompanyIssue(req, res, req.params.id);
      if (!issue) return;

      const [file] = await db.select().from(issueFiles).where(eq(issueFiles.id, req.params.fileId));
      if (!file || file.issueId !== issue.id) {
        return res.status(404).json({ error: "Attachment not found" });
      }

      const { ObjectStorageService, ObjectNotFoundError } = await import("./objectStorage");
      const objectStorageService = new ObjectStorageService();
      try {
        const objectFile = await objectStorageService.getObjectEntityFile(file.objectPath);
        const disposition = file.mimeType?.startsWith("image/") ? "inline" : "attachment";
        const safeName = encodeURIComponent(file.originalFileName);
        res.setHeader("Content-Disposition", `${disposition}; filename="${safeName}"; filename*=UTF-8''${safeName}`);
        await objectStorageService.downloadObject(objectFile, res);
      } catch (err) {
        if (err instanceof ObjectNotFoundError) {
          return res.status(404).json({ error: "File bytes not found in storage" });
        }
        throw err;
      }
    } catch (error) {
      next(error);
    }
  });

  // Request an upload URL (step 1 of upload flow)
  app.post("/api/v1/issues/:id/attachments/upload-url", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const issue = await loadCompanyIssue(req, res, req.params.id);
      if (!issue) return;
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({
        uploadURL,
        method: "PUT",
        expiresInSeconds: 900,
        note: "PUT the file bytes to uploadURL, then POST /api/v1/issues/:id/attachments with { fileUrl, fileName, fileSize, mimeType } to register it.",
      });
    } catch (error) {
      next(error);
    }
  });

  // Register an uploaded file (step 2 of upload flow)
  app.post("/api/v1/issues/:id/attachments", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const issue = await loadCompanyIssue(req, res, req.params.id);
      if (!issue) return;

      const bodySchema = z.object({
        fileUrl: z.string().min(1),
        fileName: z.string().min(1),
        fileSize: z.number().int().nonnegative(),
        mimeType: z.string().min(1),
      });
      const body = bodySchema.parse(req.body);

      const objectStorageService = new ObjectStorageService();
      const objectPath = objectStorageService.normalizeObjectEntityPath(body.fileUrl);
      if (!objectPath.startsWith("/objects/")) {
        return res.status(400).json({ error: "Invalid file URL - upload the file first via the upload-url endpoint" });
      }

      const ownerUserId = issue.reporterId
        || issue.assigneeId
        || (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId)).limit(1))[0]?.id;
      if (!ownerUserId) {
        return res.status(400).json({ error: "No valid user found to own the uploaded file" });
      }

      try {
        await objectStorageService.getObjectEntityFile(objectPath);
        await objectStorageService.trySetObjectEntityAclPolicy(objectPath, {
          owner: ownerUserId,
          visibility: "private",
          aclRules: [],
        });
      } catch (e) {
        return res.status(400).json({ error: "File verification failed - file not found in storage" });
      }

      const saved = await storage.createIssueFile({
        issueId: issue.id,
        fileName: body.fileName,
        originalFileName: body.fileName,
        fileSize: body.fileSize,
        mimeType: body.mimeType,
        objectPath,
        uploadedBy: ownerUserId,
      });

      res.status(201).json({
        id: saved.id,
        issueId: saved.issueId,
        fileName: saved.originalFileName,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        uploadedBy: saved.uploadedBy,
        createdAt: saved.createdAt,
        downloadUrl: buildAttachmentDownloadUrl(req, issue.id, saved.id),
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid file data", details: error.errors });
      }
      next(error);
    }
  });

  // Delete attachment
  app.delete("/api/v1/issues/:id/attachments/:fileId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const issue = await loadCompanyIssue(req, res, req.params.id);
      if (!issue) return;

      const [file] = await db.select().from(issueFiles).where(eq(issueFiles.id, req.params.fileId));
      if (!file || file.issueId !== issue.id) {
        return res.status(404).json({ error: "Attachment not found" });
      }

      const objectStorageService = new ObjectStorageService();
      try {
        await objectStorageService.deleteObjectEntity(file.objectPath);
      } catch (e) {
        // best-effort: continue removing DB row even if storage delete fails
      }

      await storage.deleteIssueFile(file.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // ─── HEADLINES ─────────────────────────────────────────────────────────────

  app.get("/api/v1/headlines", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      if (teamIds.length === 0) return res.json([]);

      const allHeadlines = await db.select().from(headlines).orderBy(desc(headlines.createdAt));
      const filtered = allHeadlines.filter(h =>
        h.teamIds && h.teamIds.some(tid => teamIds.includes(tid))
      );

      const enriched = await enrichHeadlinesWithTeamStatuses(filtered, teamIds);
      res.json(enriched);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/headlines/:id", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [headline] = await db.select().from(headlines).where(eq(headlines.id, req.params.id));
      if (!headline) return res.status(404).json({ error: "Headline not found" });

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      const hasAccess = headline.teamIds?.some(tid => teamIds.includes(tid));
      if (!hasAccess) return res.status(404).json({ error: "Headline not found" });

      const [enriched] = await enrichHeadlinesWithTeamStatuses([headline], teamIds);
      res.json(enriched);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/headlines", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        teamIds: z.array(z.string()).min(1),
        status: z.enum(["active", "done", "archived"]).optional(),
      });
      const body = bodySchema.parse(req.body);

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const validTeamIds = companyTeams.map(t => t.id);
      const invalidTeams = body.teamIds.filter(tid => !validTeamIds.includes(tid));
      if (invalidTeams.length > 0) {
        return res.status(400).json({ error: `Invalid team IDs: ${invalidTeams.join(", ")}` });
      }

      const creatorId = (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId)).limit(1))[0]?.id;
      if (!creatorId) return res.status(400).json({ error: "No valid user found" });

      const [created] = await db.insert(headlines).values({
        title: body.title,
        description: body.description,
        teamIds: body.teamIds,
        status: body.status || "active",
        createdBy: creatorId,
      }).returning();

      // Seed per-team status rows so each team manages its own copy.
      const initialStatus = body.status || "active";
      await db.insert(headlineTeamStatus)
        .values(body.teamIds.map(teamId => ({ headlineId: created.id, teamId, status: initialStatus })))
        .onConflictDoNothing();

      const [enriched] = await enrichHeadlinesWithTeamStatuses([created], validTeamIds);
      res.status(201).json(enriched);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/headlines/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [existing] = await db.select().from(headlines).where(eq(headlines.id, req.params.id));
      if (!existing) return res.status(404).json({ error: "Headline not found" });

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      const hasAccess = existing.teamIds?.some(tid => teamIds.includes(tid));
      if (!hasAccess) return res.status(404).json({ error: "Headline not found" });

      const bodySchema = z.object({
        title: z.string().min(1).optional(),
        description: z.string().optional().nullable(),
        status: z.enum(["active", "done", "archived"]).optional(),
        teamId: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      // Status changes are always team-scoped. `teamId` is required and must
      // be a team the headline is posted to and visible to this API key.
      if (body.status !== undefined) {
        if (!body.teamId) {
          return res.status(400).json({ error: "teamId is required when changing status" });
        }
        if (!existing.teamIds?.includes(body.teamId)) {
          return res.status(400).json({ error: "Headline is not posted to that team" });
        }
        if (!teamIds.includes(body.teamId)) {
          return res.status(403).json({ error: "Team not in your company" });
        }
        await db.insert(headlineTeamStatus)
          .values({ headlineId: req.params.id, teamId: body.teamId, status: body.status })
          .onConflictDoUpdate({
            target: [headlineTeamStatus.headlineId, headlineTeamStatus.teamId],
            set: { status: body.status, updatedAt: new Date() },
          });

        // Keep the legacy `headlines.status` aggregate aligned
        // (active > done > archived).
        const statusRows = await db.select().from(headlineTeamStatus)
          .where(eq(headlineTeamStatus.headlineId, req.params.id));
        const vals = statusRows.map(r => r.status);
        let aggregate: 'active' | 'done' | 'archived' = 'active';
        if (vals.length > 0) {
          if (vals.some(s => s === 'active')) aggregate = 'active';
          else if (vals.some(s => s === 'done')) aggregate = 'done';
          else aggregate = 'archived';
        }
        if (aggregate !== existing.status) {
          await db.update(headlines)
            .set({ status: aggregate, updatedAt: new Date() })
            .where(eq(headlines.id, req.params.id));
        }
      }

      const updateData: any = { updatedAt: new Date() };
      if (body.title !== undefined) updateData.title = body.title;
      if (body.description !== undefined) updateData.description = body.description;

      const [updated] = await db.update(headlines).set(updateData).where(eq(headlines.id, req.params.id)).returning();
      const [enriched] = await enrichHeadlinesWithTeamStatuses([updated], teamIds);
      res.json(enriched);
    } catch (error) {
      next(error);
    }
  });

  // ─── GOALS ─────────────────────────────────────────────────────────────────

  app.get("/api/v1/goals", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const { teamId, assigneeId, status, limit: limitStr, offset: offsetStr } = req.query;

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      if (teamIds.length === 0) return res.json([]);

      let conditions: any[] = [];
      if (teamId) {
        conditions.push(eq(goals.teamId, teamId as string));
      }
      if (assigneeId) conditions.push(eq(goals.assigneeId, assigneeId as string));
      if (status) conditions.push(eq(goals.status, status as any));

      const limit = Math.min(parseInt(limitStr as string) || 100, 500);
      const offset = parseInt(offsetStr as string) || 0;

      const allGoals = await db
        .select()
        .from(goals)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(goals.createdAt))
        .limit(limit)
        .offset(offset);

      const filteredGoals = allGoals.filter(g => {
        if (g.teamId && teamIds.includes(g.teamId)) return true;
        return false;
      });

      const goalIds = filteredGoals.map(g => g.id);
      const multiTeamGoals = goalIds.length > 0
        ? await db.select().from(goalTeams).where(inArray(goalTeams.goalId, goalIds))
        : [];
      const strategiesRows = goalIds.length > 0
        ? await db.select().from(goalStrategies).where(inArray(goalStrategies.goalId, goalIds))
        : [];
      const raciRows = goalIds.length > 0
        ? await db.select().from(goalRaciAssignments).where(inArray(goalRaciAssignments.goalId, goalIds))
        : [];

      let countsByGoal = new Map<string, number>();
      if (goalIds.length > 0) {
        const counts = await db
          .select({ goalId: goalFiles.goalId, count: sql<number>`count(*)::int` })
          .from(goalFiles)
          .where(inArray(goalFiles.goalId, goalIds))
          .groupBy(goalFiles.goalId);
        countsByGoal = new Map(counts.map(c => [c.goalId, Number(c.count)]));
      }

      const goalsWithTeams = filteredGoals.map(g => ({
        ...g,
        teamIds: multiTeamGoals.filter(gt => gt.goalId === g.id).map(gt => gt.teamId),
        attachmentCount: countsByGoal.get(g.id) ?? 0,
        strategies: strategiesRows
          .filter(s => s.goalId === g.id)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
        raci: raciRows.filter(r => r.goalId === g.id),
      }));

      res.json(goalsWithTeams);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/goals/:id", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const goal = await loadCompanyGoal(req, res, req.params.id);
      if (!goal) return;

      const milestones = await db.select().from(goalMilestones).where(eq(goalMilestones.goalId, goal.id));
      const goalTeamRows = await db.select().from(goalTeams).where(eq(goalTeams.goalId, goal.id));
      const attachments = await listGoalAttachments(req, goal.id);
      const strategies = await db.select().from(goalStrategies)
        .where(eq(goalStrategies.goalId, goal.id))
        .orderBy(goalStrategies.position, goalStrategies.createdAt);
      const raci = await db.select().from(goalRaciAssignments)
        .where(eq(goalRaciAssignments.goalId, goal.id));

      res.json({ ...goal, milestones, teamIds: goalTeamRows.map(gt => gt.teamId), attachments, strategies, raci });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/goals", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        outcome: z.string().optional(),
        teamId: z.string(),
        assigneeId: z.string().optional(),
        status: z.enum(["on_track", "off_track", "completed", "failed", "cancelled", "archived"]).optional(),
        priority: z.enum(["company", "team", "personal"]).optional(),
        dueDate: z.string().optional(),
        startDate: z.string().optional(),
        progress: z.number().min(0).max(100).optional(),
      });
      const body = bodySchema.parse(req.body);

      const [team] = await db.select().from(teams).where(eq(teams.id, body.teamId));
      if (!team || team.companyId !== companyId) {
        return res.status(400).json({ error: "Team not found or does not belong to your company" });
      }

      const [created] = await db.insert(goals).values({
        title: body.title,
        description: body.description,
        outcome: body.outcome,
        teamId: body.teamId,
        assigneeId: body.assigneeId,
        status: body.status as any,
        priority: body.priority as any,
        dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
        startDate: body.startDate ? new Date(body.startDate) : undefined,
        progress: body.progress,
      }).returning();

      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/goals/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [existing] = await db.select().from(goals).where(eq(goals.id, req.params.id));
      if (!existing) return res.status(404).json({ error: "Goal not found" });

      if (existing.teamId) {
        const [team] = await db.select().from(teams).where(eq(teams.id, existing.teamId));
        if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Goal not found" });
      }

      const bodySchema = z.object({
        title: z.string().min(1).optional(),
        description: z.string().optional().nullable(),
        outcome: z.string().optional().nullable(),
        assigneeId: z.string().optional().nullable(),
        status: z.enum(["on_track", "off_track", "completed", "failed", "cancelled", "archived"]).optional(),
        priority: z.enum(["company", "team", "personal"]).optional(),
        dueDate: z.string().optional().nullable(),
        startDate: z.string().optional().nullable(),
        progress: z.number().min(0).max(100).optional(),
      });
      const body = bodySchema.parse(req.body);

      const updateData: any = {};
      if (body.title !== undefined) updateData.title = body.title;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.outcome !== undefined) updateData.outcome = body.outcome;
      if (body.assigneeId !== undefined) updateData.assigneeId = body.assigneeId;
      if (body.status !== undefined) updateData.status = body.status;
      if (body.priority !== undefined) updateData.priority = body.priority;
      if (body.dueDate !== undefined) updateData.dueDate = body.dueDate ? new Date(body.dueDate) : null;
      if (body.startDate !== undefined) updateData.startDate = body.startDate ? new Date(body.startDate) : null;
      if (body.progress !== undefined) updateData.progress = body.progress;
      updateData.updatedAt = new Date();

      const [updated] = await db.update(goals).set(updateData).where(eq(goals.id, req.params.id)).returning();
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // ─── GOAL ATTACHMENTS ──────────────────────────────────────────────────────

  async function loadCompanyGoal(req: Request, res: Response, goalId: string) {
    const companyId = req.apiKey!.companyId;
    const [goal] = await db.select().from(goals).where(eq(goals.id, goalId));
    if (!goal) {
      res.status(404).json({ error: "Goal not found" });
      return null;
    }
    if (goal.teamId) {
      const [team] = await db.select().from(teams).where(eq(teams.id, goal.teamId));
      if (!team || team.companyId !== companyId) {
        res.status(404).json({ error: "Goal not found" });
        return null;
      }
    } else {
      const goalTeamRows = await db.select().from(goalTeams).where(eq(goalTeams.goalId, goal.id));
      if (goalTeamRows.length === 0) {
        res.status(404).json({ error: "Goal not found" });
        return null;
      }
      const teamRows = await db.select().from(teams).where(inArray(teams.id, goalTeamRows.map(gt => gt.teamId)));
      if (!teamRows.some(t => t.companyId === companyId)) {
        res.status(404).json({ error: "Goal not found" });
        return null;
      }
    }
    return goal;
  }

  function buildGoalAttachmentDownloadUrl(req: Request, goalId: string, fileId: string) {
    return `${req.protocol}://${req.get("host")}/api/v1/goals/${goalId}/attachments/${fileId}`;
  }

  async function listGoalAttachments(req: Request, goalId: string) {
    const rows = await db
      .select()
      .from(goalFiles)
      .where(eq(goalFiles.goalId, goalId))
      .orderBy(desc(goalFiles.createdAt));
    return rows.map(f => ({
      id: f.id,
      goalId: f.goalId,
      fileName: f.originalFileName,
      mimeType: f.mimeType,
      fileSize: f.fileSize,
      uploadedBy: f.uploadedBy,
      createdAt: f.createdAt,
      downloadUrl: buildGoalAttachmentDownloadUrl(req, goalId, f.id),
    }));
  }

  app.get("/api/v1/goals/:id/attachments", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const goal = await loadCompanyGoal(req, res, req.params.id);
      if (!goal) return;
      const attachments = await listGoalAttachments(req, goal.id);
      res.json(attachments);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/goals/:id/attachments/:fileId", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const goal = await loadCompanyGoal(req, res, req.params.id);
      if (!goal) return;

      const [file] = await db.select().from(goalFiles).where(eq(goalFiles.id, req.params.fileId));
      if (!file || file.goalId !== goal.id) {
        return res.status(404).json({ error: "Attachment not found" });
      }

      const { ObjectStorageService, ObjectNotFoundError } = await import("./objectStorage");
      const objectStorageService = new ObjectStorageService();
      try {
        const objectFile = await objectStorageService.getObjectEntityFile(file.objectPath);
        const disposition = file.mimeType?.startsWith("image/") ? "inline" : "attachment";
        const safeName = encodeURIComponent(file.originalFileName);
        res.setHeader("Content-Disposition", `${disposition}; filename="${safeName}"; filename*=UTF-8''${safeName}`);
        await objectStorageService.downloadObject(objectFile, res);
      } catch (err) {
        if (err instanceof ObjectNotFoundError) {
          return res.status(404).json({ error: "File bytes not found in storage" });
        }
        throw err;
      }
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/goals/:id/attachments/upload-url", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const goal = await loadCompanyGoal(req, res, req.params.id);
      if (!goal) return;
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({
        uploadURL,
        method: "PUT",
        expiresInSeconds: 900,
        note: "PUT the file bytes to uploadURL, then POST /api/v1/goals/:id/attachments with { fileUrl, fileName, fileSize, mimeType } to register it.",
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/goals/:id/attachments", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const goal = await loadCompanyGoal(req, res, req.params.id);
      if (!goal) return;

      const bodySchema = z.object({
        fileUrl: z.string().min(1),
        fileName: z.string().min(1),
        fileSize: z.number().int().nonnegative(),
        mimeType: z.string().min(1),
      });
      const body = bodySchema.parse(req.body);

      const objectStorageService = new ObjectStorageService();
      const objectPath = objectStorageService.normalizeObjectEntityPath(body.fileUrl);
      if (!objectPath.startsWith("/objects/")) {
        return res.status(400).json({ error: "Invalid file URL - upload the file first via the upload-url endpoint" });
      }

      const ownerUserId = goal.assigneeId
        || (await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId)).limit(1))[0]?.id;
      if (!ownerUserId) {
        return res.status(400).json({ error: "No valid user found to own the uploaded file" });
      }

      try {
        await objectStorageService.getObjectEntityFile(objectPath);
        await objectStorageService.trySetObjectEntityAclPolicy(objectPath, {
          owner: ownerUserId,
          visibility: "private",
          aclRules: [],
        });
      } catch (e) {
        return res.status(400).json({ error: "File verification failed - file not found in storage" });
      }

      const saved = await storage.createGoalFile({
        goalId: goal.id,
        fileName: body.fileName,
        originalFileName: body.fileName,
        fileSize: body.fileSize,
        mimeType: body.mimeType,
        objectPath,
        uploadedBy: ownerUserId,
      });

      res.status(201).json({
        id: saved.id,
        goalId: saved.goalId,
        fileName: saved.originalFileName,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        uploadedBy: saved.uploadedBy,
        createdAt: saved.createdAt,
        downloadUrl: buildGoalAttachmentDownloadUrl(req, goal.id, saved.id),
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid file data", details: error.errors });
      }
      next(error);
    }
  });

  app.delete("/api/v1/goals/:id/attachments/:fileId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const goal = await loadCompanyGoal(req, res, req.params.id);
      if (!goal) return;

      const [file] = await db.select().from(goalFiles).where(eq(goalFiles.id, req.params.fileId));
      if (!file || file.goalId !== goal.id) {
        return res.status(404).json({ error: "Attachment not found" });
      }

      const objectStorageService = new ObjectStorageService();
      try {
        await objectStorageService.deleteObjectEntity(file.objectPath);
      } catch (e) {
        // best-effort: continue removing DB row even if storage delete fails
      }

      await storage.deleteGoalFile(file.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // ─── MILESTONES ────────────────────────────────────────────────────────────

  app.get("/api/v1/goals/:goalId/milestones", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [goal] = await db.select().from(goals).where(eq(goals.id, req.params.goalId));
      if (!goal) return res.status(404).json({ error: "Goal not found" });

      if (goal.teamId) {
        const [team] = await db.select().from(teams).where(eq(teams.id, goal.teamId));
        if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Goal not found" });
      }

      const milestones = await db.select().from(goalMilestones).where(eq(goalMilestones.goalId, req.params.goalId));
      res.json(milestones);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/goals/:goalId/milestones", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [goal] = await db.select().from(goals).where(eq(goals.id, req.params.goalId));
      if (!goal) return res.status(404).json({ error: "Goal not found" });

      if (goal.teamId) {
        const [team] = await db.select().from(teams).where(eq(teams.id, goal.teamId));
        if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Goal not found" });
      }

      const bodySchema = z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        dueDate: z.string().optional(),
        assigneeId: z.string().optional(),
        completed: z.boolean().optional(),
      });
      const body = bodySchema.parse(req.body);

      const [created] = await db.insert(goalMilestones).values({
        goalId: req.params.goalId,
        title: body.title,
        description: body.description,
        dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
        assigneeId: body.assigneeId,
        completed: body.completed,
      }).returning();

      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/milestones/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [milestone] = await db.select().from(goalMilestones).where(eq(goalMilestones.id, req.params.id));
      if (!milestone) return res.status(404).json({ error: "Milestone not found" });

      const [goal] = await db.select().from(goals).where(eq(goals.id, milestone.goalId));
      if (!goal) return res.status(404).json({ error: "Milestone not found" });

      if (goal.teamId) {
        const [team] = await db.select().from(teams).where(eq(teams.id, goal.teamId));
        if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Milestone not found" });
      }

      const bodySchema = z.object({
        title: z.string().min(1).optional(),
        description: z.string().optional().nullable(),
        dueDate: z.string().optional().nullable(),
        assigneeId: z.string().optional().nullable(),
        completed: z.boolean().optional(),
      });
      const body = bodySchema.parse(req.body);

      const updateData: any = {};
      if (body.title !== undefined) updateData.title = body.title;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.dueDate !== undefined) updateData.dueDate = body.dueDate ? new Date(body.dueDate) : null;
      if (body.assigneeId !== undefined) updateData.assigneeId = body.assigneeId;
      if (body.completed !== undefined) {
        updateData.completed = body.completed;
        updateData.completedAt = body.completed ? new Date() : null;
      }
      updateData.updatedAt = new Date();

      const [updated] = await db.update(goalMilestones).set(updateData).where(eq(goalMilestones.id, req.params.id)).returning();
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // ─── GOAL STRATEGIES ───────────────────────────────────────────────────────

  // Helper: load goal and verify it belongs to the API key's company.
  async function loadGoalForCompany(goalId: string, companyId: string) {
    const [goal] = await db.select().from(goals).where(eq(goals.id, goalId));
    if (!goal) return null;
    if (goal.teamId) {
      const [team] = await db.select().from(teams).where(eq(teams.id, goal.teamId));
      if (!team || team.companyId !== companyId) return null;
    }
    return goal;
  }

  app.get("/api/v1/goals/:goalId/strategies", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const goal = await loadGoalForCompany(req.params.goalId, companyId);
      if (!goal) return res.status(404).json({ error: "Goal not found" });
      const rows = await db.select().from(goalStrategies)
        .where(eq(goalStrategies.goalId, goal.id))
        .orderBy(goalStrategies.position, goalStrategies.createdAt);
      res.json(rows);
    } catch (error) { next(error); }
  });

  app.post("/api/v1/goals/:goalId/strategies", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const goal = await loadGoalForCompany(req.params.goalId, companyId);
      if (!goal) return res.status(404).json({ error: "Goal not found" });

      const bodySchema = z.object({
        text: z.string().min(1),
        completed: z.boolean().optional(),
        position: z.number().int().optional(),
      });
      const body = bodySchema.parse(req.body);

      let position = body.position;
      if (position === undefined) {
        const existing = await db.select().from(goalStrategies).where(eq(goalStrategies.goalId, goal.id));
        position = existing.length;
      }

      const [created] = await db.insert(goalStrategies).values({
        goalId: goal.id,
        text: body.text,
        completed: body.completed ?? false,
        position,
      }).returning();
      res.status(201).json(created);
    } catch (error) { next(error); }
  });

  app.patch("/api/v1/goals/:goalId/strategies/:strategyId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const goal = await loadGoalForCompany(req.params.goalId, companyId);
      if (!goal) return res.status(404).json({ error: "Goal not found" });

      const bodySchema = z.object({
        text: z.string().min(1).optional(),
        completed: z.boolean().optional(),
        position: z.number().int().optional(),
      });
      const body = bodySchema.parse(req.body);

      const [updated] = await db.update(goalStrategies)
        .set(body)
        .where(and(eq(goalStrategies.id, req.params.strategyId), eq(goalStrategies.goalId, goal.id)))
        .returning();
      if (!updated) return res.status(404).json({ error: "Strategy not found" });
      res.json(updated);
    } catch (error) { next(error); }
  });

  app.delete("/api/v1/goals/:goalId/strategies/:strategyId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const goal = await loadGoalForCompany(req.params.goalId, companyId);
      if (!goal) return res.status(404).json({ error: "Goal not found" });

      await db.delete(goalStrategies)
        .where(and(eq(goalStrategies.id, req.params.strategyId), eq(goalStrategies.goalId, goal.id)));
      res.status(204).end();
    } catch (error) { next(error); }
  });

  // ─── GOAL RACI ─────────────────────────────────────────────────────────────

  app.get("/api/v1/goals/:goalId/raci", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const goal = await loadGoalForCompany(req.params.goalId, companyId);
      if (!goal) return res.status(404).json({ error: "Goal not found" });

      // Lazily ensure the goal owner is recorded as Accountable (mirrors in-app behavior).
      if (goal.assigneeId) {
        await db.insert(goalRaciAssignments)
          .values({ goalId: goal.id, userId: goal.assigneeId, role: "accountable" })
          .onConflictDoNothing();
      }

      const rows = await db.select().from(goalRaciAssignments)
        .where(eq(goalRaciAssignments.goalId, goal.id));
      res.json(rows);
    } catch (error) { next(error); }
  });

  app.post("/api/v1/goals/:goalId/raci", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const goal = await loadGoalForCompany(req.params.goalId, companyId);
      if (!goal) return res.status(404).json({ error: "Goal not found" });

      const bodySchema = z.object({
        userId: z.string().min(1),
        role: z.enum(["responsible", "accountable", "consulted", "informed"]),
      });
      const { userId, role } = bodySchema.parse(req.body);

      if (!(await storage.isUserInCompany(userId, companyId))) {
        return res.status(400).json({ error: "Target user is not in your company" });
      }

      try {
        const [created] = await db.insert(goalRaciAssignments)
          .values({ goalId: goal.id, userId, role })
          .returning();

        // Mirror the in-app behavior: notify the newly assigned user (in-app +
        // email) and auto-follow the goal on their behalf. Fire-and-forget so
        // failures here never block the API response.
        (async () => {
          try {
            const [keyRow] = await db.select({ name: apiKeys.name, createdBy: apiKeys.createdBy })
              .from(apiKeys).where(eq(apiKeys.id, req.apiKey!.id)).limit(1);
            // Skip notify/email/follow when the assignee is the same user who
            // created the API key — mirrors the in-app self-assignment skip.
            if (keyRow?.createdBy && keyRow.createdBy === userId) {
              return;
            }

            try {
              const adderName = keyRow?.name ? `${keyRow.name} (API)` : "An integration";
              const goalTitle = goal.title || "a goal";
              const roleLabel = RACI_ROLE_LABELS_V1[role];

              await storage.createNotification({
                userId,
                type: "goal_raci_assigned",
                title: `${adderName} added you as ${roleLabel}`,
                message: `You were added as ${roleLabel} on goal "${goalTitle}"`,
                relatedEntityId: goal.id,
                relatedEntityType: "goal",
                read: false,
              });

              const recipient = await storage.getUser(userId);
              if (recipient?.email && recipient.emailNotificationsEnabled !== false) {
                await sendGoalRaciAssignedEmail(
                  recipient.email,
                  recipient.name || "User",
                  adderName,
                  goalTitle,
                  goal.id,
                  roleLabel,
                );
              }
            } catch (notifyErr) {
              console.error("Failed to notify new RACI assignee (api v1):", notifyErr);
            }

            try {
              await storage.followEntity(userId, "goal", goal.id);
            } catch (followErr) {
              console.error("Failed to auto-follow goal for RACI assignee (api v1):", followErr);
            }
          } catch (outerErr) {
            console.error("RACI assignment side-effects failed (api v1):", outerErr);
          }
        })().catch((err) => {
          console.error("RACI assignment side-effects rejected (api v1):", err);
        });

        res.status(201).json(created);
      } catch (err: any) {
        if (err?.code === "23505") {
          return res.status(409).json({ error: "Assignment already exists" });
        }
        throw err;
      }
    } catch (error) { next(error); }
  });

  app.delete("/api/v1/goals/:goalId/raci/:assignmentId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const goal = await loadGoalForCompany(req.params.goalId, companyId);
      if (!goal) return res.status(404).json({ error: "Goal not found" });

      const [assignment] = await db.select().from(goalRaciAssignments)
        .where(and(
          eq(goalRaciAssignments.id, req.params.assignmentId),
          eq(goalRaciAssignments.goalId, goal.id),
        ));
      if (assignment && goal.assigneeId
          && assignment.userId === goal.assigneeId
          && assignment.role === "accountable") {
        return res.status(400).json({ error: "The goal owner cannot be removed from Accountable." });
      }

      await db.delete(goalRaciAssignments)
        .where(and(
          eq(goalRaciAssignments.id, req.params.assignmentId),
          eq(goalRaciAssignments.goalId, goal.id),
        ));
      res.status(204).end();
    } catch (error) { next(error); }
  });

  // ─── DIRECTORY (Users) ─────────────────────────────────────────────────────

  app.get("/api/v1/users", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const allUsers = await db.select().from(users).where(eq(users.companyId, companyId));
      res.json(allUsers.map(sanitizeUser));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/users/:id", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [user] = await db.select().from(users).where(and(eq(users.id, req.params.id), eq(users.companyId, companyId)));
      if (!user) return res.status(404).json({ error: "User not found" });
      res.json(sanitizeUser(user));
    } catch (error) {
      next(error);
    }
  });

  // ─── TEAMS & MEMBERS ──────────────────────────────────────────────────────

  app.get("/api/v1/teams", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const allTeams = await db.select().from(teams).where(eq(teams.companyId, companyId));
      res.json(allTeams);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/teams/:teamId/members", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [team] = await db.select().from(teams).where(and(eq(teams.id, req.params.teamId), eq(teams.companyId, companyId)));
      if (!team) return res.status(404).json({ error: "Team not found" });

      const members = await db
        .select({ user: users })
        .from(teamMembers)
        .innerJoin(users, eq(teamMembers.userId, users.id))
        .where(eq(teamMembers.teamId, req.params.teamId));

      res.json(members.map(m => sanitizeUser(m.user)));
    } catch (error) {
      next(error);
    }
  });

  // ─── ACCOUNTABILITY CHART ─────────────────────────────────────────────────

  app.get("/api/v1/accountability-chart", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;

      const seats = await db.select().from(orgChartSeats).where(eq(orgChartSeats.companyId, companyId));
      const seatIds = seats.map(s => s.id);

      const roles = seatIds.length > 0
        ? await db.select().from(orgChartRoles).where(inArray(orgChartRoles.seatId, seatIds))
        : [];

      const assignments = seatIds.length > 0
        ? await db.select().from(orgChartSeatAssignments).where(inArray(orgChartSeatAssignments.seatId, seatIds))
        : [];

      const assignedUserIds = [...new Set(assignments.map(a => a.userId).filter(Boolean))];
      const assignedUsers = assignedUserIds.length > 0
        ? await db.select().from(users).where(inArray(users.id, assignedUserIds as string[]))
        : [];

      const seatsWithDetails = seats.map(seat => ({
        ...seat,
        roles: roles.filter(r => r.seatId === seat.id),
        assignments: assignments.filter(a => a.seatId === seat.id).map(a => ({
          ...a,
          user: assignedUsers.find(u => u.id === a.userId) ? sanitizeUser(assignedUsers.find(u => u.id === a.userId)!) : null,
        })),
      }));

      res.json(seatsWithDetails);
    } catch (error) {
      next(error);
    }
  });

  // ─── MEETING RECORDINGS ───────────────────────────────────────────────────

  app.get("/api/v1/rooms", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);

      const companyUsers = await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId));
      const userIds = companyUsers.map(u => u.id);

      const allRooms = await db.select().from(rooms);
      const filtered = allRooms.filter(r =>
        (r.teamId && teamIds.includes(r.teamId)) || userIds.includes(r.createdBy)
      );

      res.json(filtered);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/rooms/:roomId/recordings", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [room] = await db.select().from(rooms).where(eq(rooms.id, req.params.roomId));
      if (!room) return res.status(404).json({ error: "Room not found" });

      if (room.teamId) {
        const [team] = await db.select().from(teams).where(eq(teams.id, room.teamId));
        if (!team || team.companyId !== companyId) return res.status(404).json({ error: "Room not found" });
      } else {
        const [owner] = await db.select().from(users).where(eq(users.id, room.createdBy));
        if (!owner || owner.companyId !== companyId) return res.status(404).json({ error: "Room not found" });
      }

      const recs = await db.select().from(recordings).where(eq(recordings.roomId, req.params.roomId)).orderBy(desc(recordings.createdAt));
      res.json(recs);
    } catch (error) {
      next(error);
    }
  });

  // ─── CALENDAR EVENTS (Google Calendar) ─────────────────────────────────────

  app.get("/api/v1/calendar/events", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const { userId, timeMin, timeMax } = req.query;

      if (!userId) {
        return res.status(400).json({ error: "userId query parameter is required" });
      }

      const [user] = await db.select().from(users).where(and(eq(users.id, userId as string), eq(users.companyId, companyId)));
      if (!user) return res.status(404).json({ error: "User not found" });

      try {
        const startDate = timeMin ? new Date(timeMin as string) : new Date();
        const endDate = timeMax ? new Date(timeMax as string) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const events = await googleCalendarService.getEvents(userId as string, startDate, endDate);
        res.json(events);
      } catch (err: any) {
        if (err.message?.includes("not connected")) {
          return res.status(400).json({ error: "User has not connected Google Calendar" });
        }
        throw err;
      }
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/calendar/events", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        userId: z.string(),
        summary: z.string().min(1),
        description: z.string().optional(),
        startDateTime: z.string(),
        endDateTime: z.string(),
        attendees: z.array(z.string()).optional(),
        location: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      const [user] = await db.select().from(users).where(and(eq(users.id, body.userId), eq(users.companyId, companyId)));
      if (!user) return res.status(404).json({ error: "User not found" });

      try {
        const event = await googleCalendarService.createEvent(body.userId, {
          summary: body.summary,
          description: body.description,
          start: { dateTime: body.startDateTime },
          end: { dateTime: body.endDateTime },
          attendees: body.attendees?.map(email => ({ email })),
          location: body.location,
        });
        res.status(201).json(event);
      } catch (err: any) {
        if (err.message?.includes("not connected")) {
          return res.status(400).json({ error: "User has not connected Google Calendar" });
        }
        throw err;
      }
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/calendar/events/:eventId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        userId: z.string(),
        summary: z.string().optional(),
        description: z.string().optional().nullable(),
        startDateTime: z.string().optional(),
        endDateTime: z.string().optional(),
        attendees: z.array(z.string()).optional(),
        location: z.string().optional().nullable(),
      });
      const body = bodySchema.parse(req.body);

      const [user] = await db.select().from(users).where(and(eq(users.id, body.userId), eq(users.companyId, companyId)));
      if (!user) return res.status(404).json({ error: "User not found" });

      try {
        const updatePayload: any = {};
        if (body.summary) updatePayload.summary = body.summary;
        if (body.description !== undefined) updatePayload.description = body.description;
        if (body.startDateTime) updatePayload.start = { dateTime: body.startDateTime };
        if (body.endDateTime) updatePayload.end = { dateTime: body.endDateTime };
        if (body.attendees) updatePayload.attendees = body.attendees.map(email => ({ email }));
        if (body.location !== undefined) updatePayload.location = body.location;

        const event = await googleCalendarService.updateEvent(body.userId, req.params.eventId, updatePayload);
        res.json(event);
      } catch (err: any) {
        if (err.message?.includes("not connected")) {
          return res.status(400).json({ error: "User has not connected Google Calendar" });
        }
        throw err;
      }
    } catch (error) {
      next(error);
    }
  });

  // ─── SCORECARDS ────────────────────────────────────────────────────────────

  app.get("/api/v1/scorecards", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const { teamId, ownerId, period, limit: limitStr, offset: offsetStr } = req.query;

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      const companyUsers = await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId));
      const companyUserIds = companyUsers.map(u => u.id);
      if (teamIds.length === 0 && companyUserIds.length === 0) return res.json([]);

      let conditions: any[] = [
        or(
          teamIds.length > 0 ? inArray(scorecards.teamId, teamIds) : undefined,
          companyUserIds.length > 0 ? inArray(scorecards.ownerId, companyUserIds) : undefined
        )!
      ];
      if (teamId) conditions.push(eq(scorecards.teamId, teamId as string));
      if (ownerId) conditions.push(eq(scorecards.ownerId, ownerId as string));
      if (period) conditions.push(eq(scorecards.period, period as any));

      const limit = Math.min(parseInt(limitStr as string) || 100, 500);
      const offset = parseInt(offsetStr as string) || 0;

      const result = await db
        .select()
        .from(scorecards)
        .where(and(...conditions))
        .orderBy(desc(scorecards.createdAt))
        .limit(limit)
        .offset(offset);

      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/scorecards/:id", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [scorecard] = await db.select().from(scorecards).where(eq(scorecards.id, req.params.id));
      if (!scorecard) return res.status(404).json({ error: "Scorecard not found" });

      const isOwned = await verifyCompanyOwnership(companyId, { teamId: scorecard.teamId, ownerId: scorecard.ownerId });
      if (!isOwned) return res.status(404).json({ error: "Scorecard not found" });

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      const companyUsers2 = await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId));
      const companyUserIds = companyUsers2.map(u => u.id);

      const assignments = await db.select().from(scorecardLineItemAssignments).where(eq(scorecardLineItemAssignments.scorecardId, scorecard.id));
      const lineItemIds = assignments.map(a => a.lineItemId);
      const lineItems = lineItemIds.length > 0
        ? await db.select().from(scorecardLineItems).where(inArray(scorecardLineItems.id, lineItemIds))
        : [];

      const filteredLineItems = lineItems.filter(li =>
        (li.teamId && teamIds.includes(li.teamId)) || companyUserIds.includes(li.ownerId)
      );

      const sortedLineItems = assignments
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map(a => filteredLineItems.find(li => li.id === a.lineItemId))
        .filter(Boolean);

      res.json({ ...scorecard, metrics: sortedLineItems });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/scorecards", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        teamId: z.string(),
        ownerId: z.string(),
        period: z.enum(["daily", "weekly", "monthly", "quarterly", "annual"]),
        goalId: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      const [team] = await db.select().from(teams).where(eq(teams.id, body.teamId));
      if (!team || team.companyId !== companyId) {
        return res.status(400).json({ error: "Team not found or does not belong to your company" });
      }

      const [owner] = await db.select().from(users).where(and(eq(users.id, body.ownerId), eq(users.companyId, companyId)));
      if (!owner) return res.status(400).json({ error: "Owner user not found in your company" });

      const [created] = await db.insert(scorecards).values({
        name: body.name,
        description: body.description,
        teamId: body.teamId,
        ownerId: body.ownerId,
        period: body.period,
        goalId: body.goalId,
      }).returning();

      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/scorecards/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [existing] = await db.select().from(scorecards).where(eq(scorecards.id, req.params.id));
      if (!existing) return res.status(404).json({ error: "Scorecard not found" });

      const isOwned = await verifyCompanyOwnership(companyId, { teamId: existing.teamId, ownerId: existing.ownerId });
      if (!isOwned) return res.status(404).json({ error: "Scorecard not found" });

      const bodySchema = z.object({
        name: z.string().min(1).optional(),
        description: z.string().optional().nullable(),
        ownerId: z.string().optional(),
        period: z.enum(["daily", "weekly", "monthly", "quarterly", "annual"]).optional(),
        isActive: z.boolean().optional(),
      });
      const body = bodySchema.parse(req.body);

      if (body.ownerId !== undefined) {
        const [newOwner] = await db.select().from(users).where(and(eq(users.id, body.ownerId), eq(users.companyId, companyId)));
        if (!newOwner) return res.status(400).json({ error: "Owner user not found in your company" });
      }

      const updateData: any = {};
      if (body.name !== undefined) updateData.name = body.name;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.ownerId !== undefined) updateData.ownerId = body.ownerId;
      if (body.period !== undefined) updateData.period = body.period;
      if (body.isActive !== undefined) updateData.isActive = body.isActive;
      updateData.updatedAt = new Date();

      const [updated] = await db.update(scorecards).set(updateData).where(eq(scorecards.id, req.params.id)).returning();
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // ─── METRICS (Scorecard Line Items) ────────────────────────────────────────

  app.get("/api/v1/metrics", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const { teamId, ownerId, periodInterval, limit: limitStr, offset: offsetStr } = req.query;

      const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
      const teamIds = companyTeams.map(t => t.id);
      const companyUsers = await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId));
      const companyUserIds = companyUsers.map(u => u.id);
      if (teamIds.length === 0 && companyUserIds.length === 0) return res.json([]);

      let conditions: any[] = [
        or(
          teamIds.length > 0 ? inArray(scorecardLineItems.teamId, teamIds) : undefined,
          companyUserIds.length > 0 ? inArray(scorecardLineItems.ownerId, companyUserIds) : undefined
        )!
      ];
      if (teamId) conditions.push(eq(scorecardLineItems.teamId, teamId as string));
      if (ownerId) conditions.push(eq(scorecardLineItems.ownerId, ownerId as string));
      if (periodInterval) conditions.push(eq(scorecardLineItems.periodInterval, periodInterval as any));

      const limit = Math.min(parseInt(limitStr as string) || 100, 500);
      const offset = parseInt(offsetStr as string) || 0;

      const result = await db
        .select()
        .from(scorecardLineItems)
        .where(and(...conditions))
        .orderBy(desc(scorecardLineItems.createdAt))
        .limit(limit)
        .offset(offset);

      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/metrics/:id", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [metric] = await db.select().from(scorecardLineItems).where(eq(scorecardLineItems.id, req.params.id));
      if (!metric) return res.status(404).json({ error: "Metric not found" });

      const isOwned = await verifyCompanyOwnership(companyId, { teamId: metric.teamId, ownerId: metric.ownerId });
      if (!isOwned) return res.status(404).json({ error: "Metric not found" });

      const { periodStart, periodEnd } = req.query;
      let entryConditions: any[] = [eq(scorecardEntries.lineItemId, metric.id)];
      if (periodStart) entryConditions.push(sql`${scorecardEntries.periodStart} >= ${new Date(periodStart as string)}`);
      if (periodEnd) entryConditions.push(sql`${scorecardEntries.periodEnd} <= ${new Date(periodEnd as string)}`);

      const entries = await db
        .select()
        .from(scorecardEntries)
        .where(and(...entryConditions))
        .orderBy(desc(scorecardEntries.periodStart));

      res.json({ ...metric, entries });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/metrics", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        teamId: z.string(),
        ownerId: z.string(),
        periodInterval: z.enum(["daily", "weekly", "monthly", "quarterly", "annual"]),
        unitType: z.enum(["number", "currency", "percentage", "yes_no", "text"]).optional(),
        orientationRule: z.enum(["greater_than_or_equal", "less_than_or_equal", "equal_to", "between"]).optional(),
        goalValue: z.string().optional(),
        source: z.string().optional(),
        scorecardId: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      const [team] = await db.select().from(teams).where(eq(teams.id, body.teamId));
      if (!team || team.companyId !== companyId) {
        return res.status(400).json({ error: "Team not found or does not belong to your company" });
      }

      const [owner] = await db.select().from(users).where(and(eq(users.id, body.ownerId), eq(users.companyId, companyId)));
      if (!owner) return res.status(400).json({ error: "Owner user not found in your company" });

      const [created] = await db.insert(scorecardLineItems).values({
        title: body.title,
        description: body.description,
        teamId: body.teamId,
        ownerId: body.ownerId,
        periodInterval: body.periodInterval,
        unitType: body.unitType as any,
        orientationRule: body.orientationRule as any,
        goalValue: body.goalValue,
        source: body.source,
      }).returning();

      if (body.scorecardId) {
        const [sc] = await db.select().from(scorecards).where(eq(scorecards.id, body.scorecardId));
        if (sc) {
          const scOwned = await verifyCompanyOwnership(companyId, { teamId: sc.teamId, ownerId: sc.ownerId });
          if (scOwned) {
            await db.insert(scorecardLineItemAssignments).values({
              scorecardId: body.scorecardId,
              lineItemId: created.id,
            });
          }
        }
      }

      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/metrics/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [existing] = await db.select().from(scorecardLineItems).where(eq(scorecardLineItems.id, req.params.id));
      if (!existing) return res.status(404).json({ error: "Metric not found" });

      const isOwned = await verifyCompanyOwnership(companyId, { teamId: existing.teamId, ownerId: existing.ownerId });
      if (!isOwned) return res.status(404).json({ error: "Metric not found" });

      const bodySchema = z.object({
        title: z.string().min(1).optional(),
        description: z.string().optional().nullable(),
        ownerId: z.string().optional(),
        unitType: z.enum(["number", "currency", "percentage", "yes_no", "text"]).optional(),
        orientationRule: z.enum(["greater_than_or_equal", "less_than_or_equal", "equal_to", "between"]).optional(),
        goalValue: z.string().optional().nullable(),
        source: z.string().optional().nullable(),
        isActive: z.boolean().optional(),
      });
      const body = bodySchema.parse(req.body);

      if (body.ownerId !== undefined) {
        const [newOwner] = await db.select().from(users).where(and(eq(users.id, body.ownerId), eq(users.companyId, companyId)));
        if (!newOwner) return res.status(400).json({ error: "Owner user not found in your company" });
      }

      const updateData: any = {};
      if (body.title !== undefined) updateData.title = body.title;
      if (body.description !== undefined) updateData.description = body.description;
      if (body.ownerId !== undefined) updateData.ownerId = body.ownerId;
      if (body.unitType !== undefined) updateData.unitType = body.unitType;
      if (body.orientationRule !== undefined) updateData.orientationRule = body.orientationRule;
      if (body.goalValue !== undefined) updateData.goalValue = body.goalValue;
      if (body.source !== undefined) updateData.source = body.source;
      if (body.isActive !== undefined) updateData.isActive = body.isActive;
      updateData.updatedAt = new Date();

      const [updated] = await db.update(scorecardLineItems).set(updateData).where(eq(scorecardLineItems.id, req.params.id)).returning();
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // ─── SCORECARD ENTRIES (Data Points) ───────────────────────────────────────

  app.get("/api/v1/scorecards/:id/entries", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [scorecard] = await db.select().from(scorecards).where(eq(scorecards.id, req.params.id));
      if (!scorecard) return res.status(404).json({ error: "Scorecard not found" });

      const isOwned = await verifyCompanyOwnership(companyId, { teamId: scorecard.teamId, ownerId: scorecard.ownerId });
      if (!isOwned) return res.status(404).json({ error: "Scorecard not found" });

      const { periodStart, periodEnd, limit: limitStr, offset: offsetStr } = req.query;

      const limit = Math.min(parseInt(limitStr as string) || 500, 1000);
      const offset = parseInt(offsetStr as string) || 0;

      // Get all line items assigned to this scorecard so we can find entries even
      // when they were created without an explicit scorecardId
      const assignments = await db
        .select({ lineItemId: scorecardLineItemAssignments.lineItemId })
        .from(scorecardLineItemAssignments)
        .where(eq(scorecardLineItemAssignments.scorecardId, scorecard.id));
      const lineItemIds = assignments.map(a => a.lineItemId);

      // Match entries either by explicit scorecardId or by lineItemId for this scorecard
      let conditions: any[] = [
        lineItemIds.length > 0
          ? or(
              eq(scorecardEntries.scorecardId, scorecard.id),
              and(inArray(scorecardEntries.lineItemId, lineItemIds), isNull(scorecardEntries.scorecardId))
            )!
          : eq(scorecardEntries.scorecardId, scorecard.id)
      ];
      if (periodStart) conditions.push(sql`${scorecardEntries.periodStart} >= ${new Date(periodStart as string)}`);
      if (periodEnd) conditions.push(sql`${scorecardEntries.periodEnd} <= ${new Date(periodEnd as string)}`);

      const entries = await db
        .select()
        .from(scorecardEntries)
        .where(and(...conditions))
        .orderBy(desc(scorecardEntries.periodStart))
        .limit(limit)
        .offset(offset);

      res.json(entries);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/metrics/:metricId/entries", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [metric] = await db.select().from(scorecardLineItems).where(eq(scorecardLineItems.id, req.params.metricId));
      if (!metric) return res.status(404).json({ error: "Metric not found" });

      const isOwned = await verifyCompanyOwnership(companyId, { teamId: metric.teamId, ownerId: metric.ownerId });
      if (!isOwned) return res.status(404).json({ error: "Metric not found" });

      const bodySchema = z.object({
        value: z.string(),
        notes: z.string().optional(),
        periodStart: z.string(),
        periodEnd: z.string(),
        scorecardId: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      const creatorId = metric.ownerId;

      // If no scorecardId provided, resolve it from the metric's scorecard assignment
      let resolvedScorecardId = body.scorecardId;
      if (!resolvedScorecardId) {
        const [assignment] = await db
          .select({ scorecardId: scorecardLineItemAssignments.scorecardId })
          .from(scorecardLineItemAssignments)
          .where(eq(scorecardLineItemAssignments.lineItemId, req.params.metricId))
          .limit(1);
        if (assignment) {
          resolvedScorecardId = assignment.scorecardId;
        }
      }

      const [created] = await db.insert(scorecardEntries).values({
        lineItemId: req.params.metricId,
        scorecardId: resolvedScorecardId,
        value: body.value,
        notes: body.notes,
        periodStart: new Date(body.periodStart),
        periodEnd: new Date(body.periodEnd),
        createdBy: creatorId,
      }).returning();

      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/v1/entries/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const [entry] = await db.select().from(scorecardEntries).where(eq(scorecardEntries.id, req.params.id));
      if (!entry) return res.status(404).json({ error: "Entry not found" });

      const [metric] = await db.select().from(scorecardLineItems).where(eq(scorecardLineItems.id, entry.lineItemId));
      if (!metric) return res.status(404).json({ error: "Entry not found" });

      const isOwned = await verifyCompanyOwnership(companyId, { teamId: metric.teamId, ownerId: metric.ownerId });
      if (!isOwned) return res.status(404).json({ error: "Entry not found" });

      const bodySchema = z.object({
        value: z.string().optional(),
        notes: z.string().optional().nullable(),
      });
      const body = bodySchema.parse(req.body);

      const updateData: any = {};
      if (body.value !== undefined) updateData.value = body.value;
      if (body.notes !== undefined) updateData.notes = body.notes;
      updateData.updatedAt = new Date();

      const [updated] = await db.update(scorecardEntries).set(updateData).where(eq(scorecardEntries.id, req.params.id)).returning();
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  // ─── KNOWLEDGE BASE ────────────────────────────────────────────────────────
  //
  // SCOPE & ACCESS MODEL
  // --------------------
  // A v1 API key is a company-wide credential issued by a company admin. It is
  // not bound to a specific end user. To mirror the in-app visibility rules
  // for team/private knowledge items, callers may pass an X-Actor-User-Id
  // header naming a user in the same company. Visibility is then evaluated as:
  //
  //   - company-scoped items: visible to any API key in the same company.
  //   - team-scoped items:    visible only when the actor is a member of one
  //                           of the linked teams. Without an actor header,
  //                           team items are not visible.
  //   - private-scoped items: visible only when the actor is the owning user.
  //                           Without an actor header, private items are not
  //                           visible.
  //
  // All knowledge sub-resources (comments, versions, files) load their parent
  // item through `loadVisibleKnowledgeItem`, the single guard enforcing both
  // company-scoping and per-scope visibility. This closes any bypass: it is
  // impossible to read or write a comment, version, or file whose parent the
  // caller cannot see.

  async function getDefaultCompanyUserId(companyId: string): Promise<string | undefined> {
    const [u] = await db.select({ id: users.id }).from(users).where(eq(users.companyId, companyId)).limit(1);
    return u?.id;
  }

  // Returns the "acting user" supplied via the X-Actor-User-Id header, after
  // validating they belong to the API key's company. Returns null if no header
  // was supplied, or throws via the response when the header is invalid.
  async function getActorUserId(req: Request, res: Response, companyId: string): Promise<string | null | false> {
    const raw = req.header("x-actor-user-id");
    if (!raw) return null;
    const [u] = await db.select({ id: users.id, companyId: users.companyId }).from(users).where(eq(users.id, raw));
    if (!u || u.companyId !== companyId) {
      res.status(400).json({ error: "X-Actor-User-Id does not match a user in your company" });
      return false;
    }
    return u.id;
  }

  // Visibility-aware guard. Enforces the same scope rules as the in-app UI:
  //   - company items: visible to anyone in the same company
  //   - team items:    visible only to members of the linked team(s)
  //   - private items: visible only to the owning user
  // When no X-Actor-User-Id is supplied, only company-scoped items are visible
  // (team/private require an explicit acting user). This guard is the single
  // source of truth and is reused for items, comments, versions, and files.
  async function canSeeKnowledgeItem(
    companyId: string,
    actorUserId: string | null,
    item: AIKnowledgeItemWithTeams,
  ): Promise<boolean> {
    if (item.companyId !== companyId) return false;
    if (item.scope === "company") return true;
    if (!actorUserId) return false;
    if (item.scope === "private") return item.userId === actorUserId;
    if (item.scope === "team") {
      const linkedTeamIds = [
        ...(item.teamIds || []),
        ...(item.teamId ? [item.teamId] : []),
      ];
      if (linkedTeamIds.length === 0) return false;
      const memberships = await db
        .select({ teamId: teamMembers.teamId })
        .from(teamMembers)
        .where(and(
          eq(teamMembers.userId, actorUserId),
          inArray(teamMembers.teamId, linkedTeamIds),
        ));
      return memberships.length > 0;
    }
    return false;
  }

  // Convenience wrapper used by every read/write knowledge route. Returns the
  // item if the caller may see it; otherwise sends the appropriate response
  // (400 for invalid actor header, 404 for missing/not-visible) and returns
  // null so the route can `return;` immediately.
  async function loadVisibleKnowledgeItem(
    req: Request,
    res: Response,
    id: string,
  ): Promise<AIKnowledgeItemWithTeams | null> {
    const companyId = req.apiKey!.companyId;
    const actorUserId = await getActorUserId(req, res, companyId);
    if (actorUserId === false) return null;
    const item = await storage.getKnowledgeItemWithTeams(id);
    if (!item) {
      res.status(404).json({ error: "Knowledge item not found" });
      return null;
    }
    const visible = await canSeeKnowledgeItem(companyId, actorUserId, item);
    if (!visible) {
      res.status(404).json({ error: "Knowledge item not found" });
      return null;
    }
    return item;
  }

  app.get("/api/v1/knowledge", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const actorUserId = await getActorUserId(req, res, companyId);
      if (actorUserId === false) return;
      const { scope, teamId, q, limit: limitStr, offset: offsetStr } = req.query;
      const limit = Math.min(parseInt(limitStr as string) || 100, 500);
      const offset = parseInt(offsetStr as string) || 0;

      if (teamId) {
        const [team] = await db.select().from(teams).where(eq(teams.id, teamId as string));
        if (!team || team.companyId !== companyId) {
          return res.status(400).json({ error: "Team not found or does not belong to your company" });
        }
      }

      let items: AIKnowledgeItemWithTeams[];
      if (q) {
        // Reuse the AI-quality search (multi-word, HTML-stripped). Attach
        // teamIds so the search response matches the non-search shape.
        const matches = await storage.searchKnowledge(String(q), {
          companyId,
          teamId: teamId ? String(teamId) : undefined,
        });
        const filtered = scope ? matches.filter(m => m.scope === scope) : matches;
        const itemIds = filtered.map(m => m.id);
        const assocs = itemIds.length === 0 ? [] : await db
          .select()
          .from(aiKnowledgeItemTeams)
          .where(inArray(aiKnowledgeItemTeams.knowledgeItemId, itemIds));
        const teamsByItem = new Map<string, string[]>();
        for (const a of assocs) {
          const arr = teamsByItem.get(a.knowledgeItemId) || [];
          arr.push(a.teamId);
          teamsByItem.set(a.knowledgeItemId, arr);
        }
        items = filtered.map(i => ({ ...i, teamIds: teamsByItem.get(i.id) || [] }));
      } else {
        items = await storage.listKnowledgeItemsWithTeams({
          companyId,
          teamId: teamId ? String(teamId) : undefined,
          scope: scope ? String(scope) : undefined,
        });
      }

      // Visibility filter — same rules the in-app UI uses. Without an actor
      // header, team/private items are excluded from the list automatically.
      const visible: AIKnowledgeItemWithTeams[] = [];
      for (const it of items) {
        if (await canSeeKnowledgeItem(companyId, actorUserId, it)) visible.push(it);
      }
      res.json(visible.slice(offset, offset + limit));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/knowledge/:id", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const item = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!item) return;
      res.json(item);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/knowledge", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const bodySchema = z.object({
        title: z.string().min(1),
        content: z.string().min(1),
        scope: z.enum(["company", "team", "private"]),
        type: z.enum(["faq", "document", "training"]),
        teamId: z.string().optional().nullable(),
        teamIds: z.array(z.string()).optional(),
        userId: z.string().optional().nullable(),
        ownerId: z.string().optional().nullable(),
        coverImagePath: z.string().optional().nullable(),
      });
      const body = bodySchema.parse(req.body);

      const teamIdsArr = body.teamIds || (body.teamId ? [body.teamId] : []);
      if (teamIdsArr.length > 0) {
        const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
        const validIds = new Set(companyTeams.map(t => t.id));
        const invalid = teamIdsArr.filter(tid => !validIds.has(tid));
        if (invalid.length > 0) {
          return res.status(400).json({ error: `Invalid team IDs: ${invalid.join(", ")}` });
        }
      }

      for (const uid of [body.ownerId, body.userId].filter(Boolean) as string[]) {
        const [u] = await db.select().from(users).where(eq(users.id, uid));
        if (!u || u.companyId !== companyId) {
          return res.status(400).json({ error: `User ${uid} not found in your company` });
        }
      }

      if (body.scope === "private" && !body.userId) {
        return res.status(400).json({ error: "userId is required for private knowledge items" });
      }
      if (body.scope === "team" && teamIdsArr.length === 0) {
        return res.status(400).json({ error: "At least one teamId is required when scope is 'team'" });
      }

      const ownerId = body.ownerId || (await getDefaultCompanyUserId(companyId));

      const insertItem: InsertAIKnowledgeItem = {
        title: body.title,
        content: body.content,
        scope: body.scope,
        type: body.type,
        companyId,
        teamId: body.scope === "team" && body.teamId ? body.teamId : null,
        userId: body.scope === "private" ? body.userId! : null,
        ownerId: ownerId || null,
        coverImagePath: body.coverImagePath || null,
      };
      const created = await storage.createKnowledgeItem(
        insertItem,
        body.scope === "team" ? teamIdsArr : undefined,
      );

      res.status(201).json(created);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid knowledge item data", details: error.errors });
      }
      next(error);
    }
  });

  app.patch("/api/v1/knowledge/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const existing = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!existing) return;

      const bodySchema = z.object({
        title: z.string().min(1).optional(),
        content: z.string().min(1).optional(),
        scope: z.enum(["company", "team", "private"]).optional(),
        type: z.enum(["faq", "document", "training"]).optional(),
        teamIds: z.array(z.string()).optional(),
        ownerId: z.string().optional().nullable(),
        userId: z.string().optional().nullable(),
        coverImagePath: z.string().optional().nullable(),
        updatedById: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      if (body.teamIds && body.teamIds.length > 0) {
        const companyTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.companyId, companyId));
        const validIds = new Set(companyTeams.map(t => t.id));
        const invalid = body.teamIds.filter(tid => !validIds.has(tid));
        if (invalid.length > 0) {
          return res.status(400).json({ error: `Invalid team IDs: ${invalid.join(", ")}` });
        }
      }

      for (const uid of [body.ownerId, body.userId, body.updatedById].filter(Boolean) as string[]) {
        const [u] = await db.select().from(users).where(eq(users.id, uid));
        if (!u || u.companyId !== companyId) {
          return res.status(400).json({ error: `User ${uid} not found in your company` });
        }
      }

      const updates: Partial<AIKnowledgeItem> = {};
      if (body.title !== undefined) updates.title = body.title;
      if (body.content !== undefined) updates.content = body.content;
      if (body.scope !== undefined) updates.scope = body.scope;
      if (body.type !== undefined) updates.type = body.type;
      if (body.ownerId !== undefined) updates.ownerId = body.ownerId;
      if (body.userId !== undefined) updates.userId = body.userId;
      if (body.coverImagePath !== undefined) updates.coverImagePath = body.coverImagePath;

      // SCOPE TRANSITION INVARIANTS
      // After applying the patch, the resulting record must be self-consistent:
      //   - private => must have a userId (owning user)
      //   - team    => must have at least one linked team
      //   - company => must NOT carry team/user links (we clear them)
      const resultingScope = updates.scope ?? existing.scope;
      const resultingUserId = updates.userId !== undefined ? updates.userId : existing.userId;
      // Legacy fallback: older team-scoped rows may have only `teamId` set
      // (no rows in aiKnowledgeItemTeams), so treat that as a valid existing
      // membership when the caller is not replacing teamIds.
      const resultingTeamIds = body.teamIds !== undefined
        ? body.teamIds
        : (existing.teamIds && existing.teamIds.length > 0
            ? existing.teamIds
            : (existing.teamId ? [existing.teamId] : []));
      if (resultingScope === "private" && !resultingUserId) {
        return res.status(400).json({ error: "userId is required when scope is 'private'" });
      }
      if (resultingScope === "team" && (!resultingTeamIds || resultingTeamIds.length === 0)) {
        return res.status(400).json({ error: "At least one teamId is required when scope is 'team'" });
      }
      // When transitioning away from team/private, clear the incompatible
      // fields so the row's scope semantics stay consistent.
      if (updates.scope === "company") {
        updates.teamId = null;
        updates.userId = null;
      } else if (updates.scope === "team") {
        updates.userId = null;
      } else if (updates.scope === "private") {
        updates.teamId = null;
      }

      // Snapshot the prior version before mutating when content/title changes.
      // We do NOT swallow errors here: if the snapshot cannot be persisted,
      // we abort the update so version history stays consistent with the row.
      if (updates.title || updates.content) {
        const createdById = body.updatedById || body.ownerId || existing.ownerId || (await getDefaultCompanyUserId(companyId));
        if (!createdById) {
          return res.status(400).json({ error: "No user available to attribute the version snapshot. Provide updatedById." });
        }
        await storage.createKnowledgeItemVersion(req.params.id, createdById);
      }

      const teamIdsArg = resultingScope === "team"
        ? (body.teamIds ?? undefined)
        : (updates.scope && updates.scope !== "team" ? [] : undefined);

      const updated = await storage.updateKnowledgeItem(req.params.id, updates, teamIdsArg);

      if (updates.title || updates.content) {
        await storage.incrementKnowledgeItemUpdateCount(req.params.id);
      }

      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid update data", details: error.errors });
      }
      next(error);
    }
  });

  app.delete("/api/v1/knowledge/:id", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!existing) return;
      await storage.deleteKnowledgeItem(req.params.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // ─── KNOWLEDGE COMMENTS ────────────────────────────────────────────────────

  app.get("/api/v1/knowledge/:id/comments", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!existing) return;
      const comments = await storage.getKnowledgeItemComments(req.params.id);
      res.json(comments.map((c: AIKnowledgeItemComment & { user: User }) => ({
        ...c,
        user: c.user ? sanitizeUser(c.user) : c.user,
      })));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/knowledge/:id/comments", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const existing = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!existing) return;

      const bodySchema = z.object({
        content: z.string().min(1),
        userId: z.string(),
        mentionedUserIds: z.array(z.string()).optional(),
      });
      const body = bodySchema.parse(req.body);

      const [u] = await db.select().from(users).where(eq(users.id, body.userId));
      if (!u || u.companyId !== companyId) {
        return res.status(400).json({ error: "userId not found in your company" });
      }

      const comment = await storage.createKnowledgeItemComment({
        knowledgeItemId: req.params.id,
        userId: body.userId,
        content: body.content,
        mentionedUserIds: body.mentionedUserIds || [],
      });
      res.status(201).json(comment);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid comment data", details: error.errors });
      }
      next(error);
    }
  });

  app.patch("/api/v1/knowledge/comments/:commentId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const comment = await storage.getKnowledgeItemComment(req.params.commentId);
      if (!comment) return res.status(404).json({ error: "Comment not found" });
      const item = await loadVisibleKnowledgeItem(req, res, comment.knowledgeItemId);
      if (!item) return;

      const bodySchema = z.object({
        content: z.string().min(1).optional(),
        mentionedUserIds: z.array(z.string()).optional(),
      });
      const body = bodySchema.parse(req.body);

      const updated = await storage.updateKnowledgeItemComment(req.params.commentId, body);
      res.json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid update data", details: error.errors });
      }
      next(error);
    }
  });

  app.delete("/api/v1/knowledge/comments/:commentId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const comment = await storage.getKnowledgeItemComment(req.params.commentId);
      if (!comment) return res.status(404).json({ error: "Comment not found" });
      const item = await loadVisibleKnowledgeItem(req, res, comment.knowledgeItemId);
      if (!item) return;
      await storage.deleteKnowledgeItemComment(req.params.commentId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  // ─── KNOWLEDGE VERSIONS (read-only) ────────────────────────────────────────

  app.get("/api/v1/knowledge/:id/versions", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!existing) return;
      const versions = await storage.getKnowledgeItemVersions(req.params.id);
      res.json(versions);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/v1/knowledge/versions/:versionId", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const version = await storage.getKnowledgeItemVersion(req.params.versionId);
      if (!version) return res.status(404).json({ error: "Version not found" });
      const item = await loadVisibleKnowledgeItem(req, res, version.knowledgeItemId);
      if (!item) return;
      res.json(version);
    } catch (error) {
      next(error);
    }
  });

  // ─── KNOWLEDGE FILES ───────────────────────────────────────────────────────

  app.get("/api/v1/knowledge/:id/files", apiKeyAuth, requirePermission("read"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!existing) return;
      const files = await storage.getKnowledgeFiles(req.params.id);
      res.json(files);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/knowledge/:id/files/upload-url", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!existing) return;
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/v1/knowledge/:id/files", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const companyId = req.apiKey!.companyId;
      const existing = await loadVisibleKnowledgeItem(req, res, req.params.id);
      if (!existing) return;

      const bodySchema = z.object({
        fileUrl: z.string().min(1),
        fileName: z.string().min(1),
        fileSize: z.number().int().optional(),
        mimeType: z.string().optional(),
      });
      const body = bodySchema.parse(req.body);

      const objectStorageService = new ObjectStorageService();
      const objectPath = objectStorageService.normalizeObjectEntityPath(body.fileUrl);
      if (!objectPath.startsWith("/objects/")) {
        return res.status(400).json({ error: "Invalid file URL - upload failed" });
      }

      const ownerUserId = existing.ownerId || (await getDefaultCompanyUserId(companyId));
      try {
        await objectStorageService.getObjectEntityFile(objectPath);
        if (ownerUserId) {
          await objectStorageService.trySetObjectEntityAclPolicy(objectPath, {
            owner: ownerUserId,
            visibility: "private",
            aclRules: [],
          });
        }
      } catch (e) {
        return res.status(400).json({ error: "File verification failed - file not found in storage" });
      }

      const file = await storage.addKnowledgeFile({
        knowledgeItemId: req.params.id,
        fileName: body.fileName,
        filePath: objectPath,
        mimeType: body.mimeType,
        fileSize: body.fileSize,
      });
      res.status(201).json(file);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid file data", details: error.errors });
      }
      next(error);
    }
  });

  app.delete("/api/v1/knowledge/files/:fileId", apiKeyAuth, requirePermission("write"), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const [file] = await db.select().from(aiKnowledgeFiles).where(eq(aiKnowledgeFiles.id, req.params.fileId));
      if (!file) return res.status(404).json({ error: "File not found" });
      const item = await loadVisibleKnowledgeItem(req, res, file.knowledgeItemId);
      if (!item) return;
      await storage.deleteKnowledgeFile(req.params.fileId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });
}
