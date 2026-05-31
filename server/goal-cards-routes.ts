import type { Express } from "express";
import { db } from "./db";
import { goals, goalStrategies, goalRaciAssignments, users, goalMilestones } from "@shared/schema";
import { eq, and, asc } from "drizzle-orm";
import { z } from "zod";
import OpenAI from "openai";
import { storage } from "./storage";
import { sendGoalRaciAssignedEmail } from "./email";
import { notifyRaciAssignmentChange } from "./follower-notifications";

const RACI_ROLE_LABELS: Record<"responsible" | "accountable" | "consulted" | "informed", string> = {
  responsible: "Responsible",
  accountable: "Accountable",
  consulted: "Consulted",
  informed: "Informed",
};

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || "sk-missing-openai-key" });

type AccessResult = { allowed: boolean; reason?: string };
type AccessCheck = (userId: string, goalId: string, userCompanyId: string) => Promise<AccessResult>;

interface Deps {
  requireAuth: (req: any, res: any, next: any) => void;
  checkUserAccessToGoal: AccessCheck;
  checkUserCanEditGoal: AccessCheck;
}

export function registerGoalCardsRoutes(app: Express, deps: Deps) {
  const { requireAuth, checkUserAccessToGoal, checkUserCanEditGoal } = deps;

  // Authorization middleware factories — checks goal-level access for IDOR protection
  const requireGoalView = async (req: any, res: any, next: any) => {
    try {
      const userId = req.user?.id;
      const userCompanyId = req.user?.companyId;
      if (!userId || !userCompanyId) return res.status(401).json({ error: "Unauthorized" });
      const goalId = req.params.goalId;
      const check = await checkUserAccessToGoal(userId, goalId, userCompanyId);
      if (!check.allowed) return res.status(403).json({ error: check.reason || "Access denied" });
      next();
    } catch (e) { next(e); }
  };

  const requireGoalEdit = async (req: any, res: any, next: any) => {
    try {
      const userId = req.user?.id;
      const userCompanyId = req.user?.companyId;
      if (!userId || !userCompanyId) return res.status(401).json({ error: "Unauthorized" });
      const goalId = req.params.goalId;
      const check = await checkUserCanEditGoal(userId, goalId, userCompanyId);
      if (!check.allowed) return res.status(403).json({ error: check.reason || "Access denied" });
      next();
    } catch (e) { next(e); }
  };

  async function loadGoalOrFail(goalId: string, res: any) {
    const [goal] = await db.select().from(goals).where(eq(goals.id, goalId)).limit(1);
    if (!goal) {
      res.status(404).json({ error: "Goal not found" });
      return null;
    }
    return goal;
  }

  // -------- Outcome --------
  app.patch("/api/goals/:goalId/outcome", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      const goal = await loadGoalOrFail(req.params.goalId, res);
      if (!goal) return;
      const schema = z.object({ outcome: z.string().nullable() });
      const { outcome } = schema.parse(req.body);
      const [updated] = await db.update(goals)
        .set({ outcome, updatedAt: new Date() })
        .where(eq(goals.id, req.params.goalId))
        .returning();
      res.json(updated);
    } catch (e) { next(e); }
  });

  // -------- Strategies (completable items) --------
  app.get("/api/goals/:goalId/strategies", requireAuth, requireGoalView, async (req, res, next) => {
    try {
      const rows = await db.select().from(goalStrategies)
        .where(eq(goalStrategies.goalId, req.params.goalId))
        .orderBy(asc(goalStrategies.position), asc(goalStrategies.createdAt));
      res.json(rows);
    } catch (e) { next(e); }
  });

  app.post("/api/goals/:goalId/strategies", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      const goal = await loadGoalOrFail(req.params.goalId, res);
      if (!goal) return;
      const schema = z.object({ text: z.string().min(1), position: z.number().optional() });
      const { text, position } = schema.parse(req.body);
      const existing = await db.select().from(goalStrategies).where(eq(goalStrategies.goalId, req.params.goalId));
      const pos = position ?? existing.length;
      const [row] = await db.insert(goalStrategies)
        .values({ goalId: req.params.goalId, text, position: pos })
        .returning();
      res.status(201).json(row);
    } catch (e) { next(e); }
  });

  app.patch("/api/goals/:goalId/strategies/reorder", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      const goal = await loadGoalOrFail(req.params.goalId, res);
      if (!goal) return;
      const schema = z.object({ orderedIds: z.array(z.string()).min(1) });
      const { orderedIds } = schema.parse(req.body);

      const existing = await db.select({ id: goalStrategies.id })
        .from(goalStrategies)
        .where(eq(goalStrategies.goalId, req.params.goalId));
      const existingIds = new Set(existing.map((s) => s.id));
      const uniqueOrdered = new Set(orderedIds);
      if (
        uniqueOrdered.size !== orderedIds.length ||
        orderedIds.length !== existingIds.size ||
        !orderedIds.every((id) => existingIds.has(id))
      ) {
        return res.status(400).json({ error: "orderedIds must contain exactly the goal's strategy ids" });
      }

      const rows = await db.transaction(async (tx) => {
        await Promise.all(
          orderedIds.map((id, idx) =>
            tx.update(goalStrategies)
              .set({ position: idx })
              .where(and(eq(goalStrategies.id, id), eq(goalStrategies.goalId, req.params.goalId)))
          )
        );
        return tx.select().from(goalStrategies)
          .where(eq(goalStrategies.goalId, req.params.goalId))
          .orderBy(asc(goalStrategies.position), asc(goalStrategies.createdAt));
      });
      res.json(rows);
    } catch (e) { next(e); }
  });

  app.patch("/api/goals/:goalId/strategies/:strategyId", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      const schema = z.object({
        text: z.string().min(1).optional(),
        completed: z.boolean().optional(),
        position: z.number().optional(),
      });
      const data = schema.parse(req.body);
      const [row] = await db.update(goalStrategies)
        .set(data)
        .where(and(eq(goalStrategies.id, req.params.strategyId), eq(goalStrategies.goalId, req.params.goalId)))
        .returning();
      if (!row) return res.status(404).json({ error: "Strategy not found" });
      res.json(row);
    } catch (e) { next(e); }
  });

  app.delete("/api/goals/:goalId/strategies/:strategyId", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      await db.delete(goalStrategies)
        .where(and(eq(goalStrategies.id, req.params.strategyId), eq(goalStrategies.goalId, req.params.goalId)));
      res.status(204).end();
    } catch (e) { next(e); }
  });

  // -------- RACI --------
  // Lazily ensure the goal's owner (assignee) is recorded as Accountable.
  // Goal owners are *forced* into the Accountable role and cannot be removed
  // from it (see the DELETE handler below). This backfills any legacy goal
  // that was created before this rule existed.
  async function ensureOwnerAccountable(goalId: string) {
    const [g] = await db.select({ assigneeId: goals.assigneeId })
      .from(goals).where(eq(goals.id, goalId)).limit(1);
    if (!g?.assigneeId) return;
    await db.insert(goalRaciAssignments)
      .values({ goalId, userId: g.assigneeId, role: "accountable" })
      .onConflictDoNothing();
  }

  app.get("/api/goals/:goalId/raci", requireAuth, requireGoalView, async (req, res, next) => {
    try {
      await ensureOwnerAccountable(req.params.goalId);
      const rows = await db.select({
        id: goalRaciAssignments.id,
        goalId: goalRaciAssignments.goalId,
        userId: goalRaciAssignments.userId,
        role: goalRaciAssignments.role,
        createdAt: goalRaciAssignments.createdAt,
        user: { id: users.id, name: users.name, email: users.username, profileImageUrl: users.profilePhotoPath },
      })
        .from(goalRaciAssignments)
        .leftJoin(users, eq(users.id, goalRaciAssignments.userId))
        .where(eq(goalRaciAssignments.goalId, req.params.goalId));
      res.json(rows);
    } catch (e) { next(e); }
  });

  app.post("/api/goals/:goalId/raci", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      const goal = await loadGoalOrFail(req.params.goalId, res);
      if (!goal) return;
      const schema = z.object({
        userId: z.string().min(1),
        role: z.enum(["responsible", "accountable", "consulted", "informed"]),
      });
      const { userId, role } = schema.parse(req.body);
      // Validate target user exists and is linked to the same company (via user_companies)
      const [target] = await db.select({ id: users.id })
        .from(users).where(eq(users.id, userId)).limit(1);
      if (!target) {
        return res.status(400).json({ error: "Target user not found" });
      }
      const actorCompanyId = (req as any).user?.companyId as string | undefined;
      if (!actorCompanyId || !(await storage.isUserInCompany(userId, actorCompanyId))) {
        return res.status(403).json({ error: "Target user is not in your company" });
      }
      try {
        const [row] = await db.insert(goalRaciAssignments)
          .values({ goalId: req.params.goalId, userId, role })
          .returning();

        // Log activity for the assignment (non-blocking)
        const actorIdForActivity = (req as any).user?.id as string | undefined;
        if (actorIdForActivity) {
          try {
            const targetUser = await storage.getUser(userId);
            await storage.createGoalActivity({
              goalId: req.params.goalId,
              userId: actorIdForActivity,
              action: "raci_assigned",
              changes: JSON.stringify({
                userId,
                userName: targetUser?.name || "someone",
                role,
                roleLabel: RACI_ROLE_LABELS[role],
              }),
            });
          } catch (activityErr) {
            console.error("Failed to log RACI assignment activity:", activityErr);
          }
        }

        // Notify the newly assigned user (in-app + email) and auto-follow the goal.
        // Skip self-assignments. Never let notify/follow failures block the request.
        const actorId = (req as any).user?.id as string | undefined;
        if (actorId && userId !== actorId) {
          (async () => {
            try {
              const adder = await storage.getUser(actorId);
              const adderName = adder?.name || "Someone";
              const goalTitle = goal.title || "a goal";
              const roleLabel = RACI_ROLE_LABELS[role];

              await storage.createNotification({
                userId,
                type: "goal_raci_assigned",
                title: `${adderName} added you as ${roleLabel}`,
                message: `You were added as ${roleLabel} on goal "${goalTitle}"`,
                relatedEntityId: req.params.goalId,
                relatedEntityType: "goal",
                read: false,
                companyId: actorCompanyId ?? null,
              });

              const recipient = await storage.getUser(userId);
              if (recipient?.username && recipient.emailNotificationsEnabled !== false) {
                await sendGoalRaciAssignedEmail(
                  recipient.username,
                  recipient.name || "User",
                  adderName,
                  goalTitle,
                  req.params.goalId,
                  roleLabel,
                );
              }
            } catch (notifyErr) {
              console.error("Failed to notify new RACI assignee:", notifyErr);
            }

            try {
              await storage.followEntity(userId, "goal", req.params.goalId);
            } catch (followErr) {
              console.error("Failed to auto-follow goal for RACI assignee:", followErr);
            }
          })();
        }

        res.status(201).json(row);
      } catch (err: any) {
        if (err?.code === "23505") {
          return res.status(409).json({ error: "Assignment already exists" });
        }
        throw err;
      }
    } catch (e) { next(e); }
  });

  app.delete("/api/goals/:goalId/raci/:assignmentId", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      // Block removing the goal owner from Accountable — the owner is
      // *forced* into that role for the lifetime of the goal.
      const [assignment] = await db.select()
        .from(goalRaciAssignments)
        .where(and(
          eq(goalRaciAssignments.id, req.params.assignmentId),
          eq(goalRaciAssignments.goalId, req.params.goalId),
        ))
        .limit(1);
      if (assignment) {
        const [g] = await db.select({ assigneeId: goals.assigneeId })
          .from(goals).where(eq(goals.id, req.params.goalId)).limit(1);
        if (g?.assigneeId && assignment.userId === g.assigneeId && assignment.role === "accountable") {
          return res.status(400).json({ error: "The goal owner cannot be removed from Accountable." });
        }
      }
      await db.delete(goalRaciAssignments)
        .where(and(eq(goalRaciAssignments.id, req.params.assignmentId), eq(goalRaciAssignments.goalId, req.params.goalId)));

      // Log activity for the removal (non-blocking)
      const actorIdForActivity = (req as any).user?.id as string | undefined;
      if (assignment && actorIdForActivity) {
        try {
          const targetUser = await storage.getUser(assignment.userId);
          const role = assignment.role as "responsible" | "accountable" | "consulted" | "informed";
          await storage.createGoalActivity({
            goalId: req.params.goalId,
            userId: actorIdForActivity,
            action: "raci_removed",
            changes: JSON.stringify({
              userId: assignment.userId,
              userName: targetUser?.name || "someone",
              role,
              roleLabel: RACI_ROLE_LABELS[role],
            }),
          });
        } catch (activityErr) {
          console.error("Failed to log RACI removal activity:", activityErr);
        }
      }

      // Notify the removed user (in-app + email). Skip self-removals. Never let
      // notify failures block the request.
      const actorId = (req as any).user?.id as string | undefined;
      if (assignment && actorId && assignment.userId !== actorId) {
        const actorCompanyId = (req as any).user?.companyId as string | undefined;
        (async () => {
          try {
            const [g] = await db.select({ title: goals.title })
              .from(goals).where(eq(goals.id, req.params.goalId)).limit(1);
            const adder = await storage.getUser(actorId);
            await notifyRaciAssignmentChange({
              entityType: "goal",
              entityId: req.params.goalId,
              entityTitle: g?.title || "a goal",
              change: "removed",
              role: assignment.role,
              targetUserId: assignment.userId,
              actorId,
              actorName: adder?.name || "Someone",
              companyId: actorCompanyId ?? null,
            });
          } catch (notifyErr) {
            console.error("Failed to notify removed RACI assignee:", notifyErr);
          }
        })();
      }

      res.status(204).end();
    } catch (e) { next(e); }
  });

  // -------- AI Suggest endpoints --------
  async function loadGoalContext(goalId: string) {
    const [goal] = await db.select().from(goals).where(eq(goals.id, goalId)).limit(1);
    if (!goal) return null;
    const milestones = await db.select().from(goalMilestones).where(eq(goalMilestones.goalId, goalId));
    return { goal, milestones };
  }

  app.post("/api/goals/:goalId/suggest-outcome", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      const ctx = await loadGoalContext(req.params.goalId);
      if (!ctx) return res.status(404).json({ error: "Goal not found" });
      const prompt = `Write one concise outcome statement (1-2 sentences) describing what success looks like for this goal. Return strict JSON: {"outcome": string}.
Goal title: ${ctx.goal.title}
Description: ${ctx.goal.description ?? ""}
Existing outcome: ${ctx.goal.outcome ?? ""}`;
      const r = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      });
      const parsed = JSON.parse(r.choices[0].message.content || "{}");
      res.json({ outcome: String(parsed.outcome || "") });
    } catch (e) { next(e); }
  });

  app.post("/api/goals/:goalId/suggest-strategies", requireAuth, requireGoalEdit, async (req, res, next) => {
    try {
      const ctx = await loadGoalContext(req.params.goalId);
      if (!ctx) return res.status(404).json({ error: "Goal not found" });
      const prompt = `Suggest 3-5 concrete strategies to achieve this goal. Return strict JSON: {"strategies": string[]}.
Goal title: ${ctx.goal.title}
Description: ${ctx.goal.description ?? ""}
Outcome: ${ctx.goal.outcome ?? ""}`;
      const r = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      });
      const parsed = JSON.parse(r.choices[0].message.content || "{}");
      const list = Array.isArray(parsed.strategies) ? parsed.strategies.map((s: any) => String(s)) : [];
      res.json({ strategies: list });
    } catch (e) { next(e); }
  });

  app.post("/api/goals/:goalId/suggest-raci", requireAuth, requireGoalView, async (req, res, next) => {
    try {
      const ctx = await loadGoalContext(req.params.goalId);
      if (!ctx) return res.status(404).json({ error: "Goal not found" });
      const schema = z.object({
        teamMembers: z.array(z.object({ id: z.string(), name: z.string().nullable().optional() })).optional(),
      });
      const { teamMembers = [] } = schema.parse(req.body || {});
      const roster = teamMembers.map((m) => `- ${m.id}: ${m.name ?? "Unknown"}`).join("\n");
      const prompt = `Assign team members to RACI roles for this goal. Use the provided roster IDs only. Return strict JSON: {"responsible": string[], "accountable": string[], "consulted": string[], "informed": string[]} where values are user IDs.
Roles: Responsible (does the work, 1-3 ppl), Accountable (single owner, 1 person), Consulted (gives input), Informed (kept up to date).
Goal title: ${ctx.goal.title}
Description: ${ctx.goal.description ?? ""}
Outcome: ${ctx.goal.outcome ?? ""}
Team roster:
${roster || "(no roster provided)"}`;
      const r = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      });
      const parsed = JSON.parse(r.choices[0].message.content || "{}");
      const norm = (v: any) => (Array.isArray(v) ? v.map((x) => String(x)) : []);
      res.json({
        responsible: norm(parsed.responsible),
        accountable: norm(parsed.accountable),
        consulted: norm(parsed.consulted),
        informed: norm(parsed.informed),
      });
    } catch (e) { next(e); }
  });
}
