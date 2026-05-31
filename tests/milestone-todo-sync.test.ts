import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request, { type SuperAgentTest } from "supertest";
import type { Express } from "express";
import type { Server } from "http";

import { scrypt, randomBytes } from "crypto";
import { promisify } from "util";

import { buildTestApp } from "./helpers/build-test-app";
import { storage } from "../server/storage";
import { db } from "../server/db";
import { sql } from "drizzle-orm";

const scryptAsync = promisify(scrypt);

// Mirrors server/auth.ts hashPassword so storage-created users can log in.
async function hashPassword(plain: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(plain, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

/**
 * Regression coverage for the milestone-to-todo sync described in replit.md.
 *
 * When a goal milestone has an assignee, a linked todo is created in the goal's
 * primary team. Changes to the milestone (title, due date, completion,
 * assignee) sync one-way to that linked todo. This test pins:
 *   1. Assigning a milestone at creation creates a linked todo.
 *   2. Title / due-date / completion / assignee edits propagate to the todo.
 *   3. A milestone created without an assignee has no linked todo until one is
 *      assigned later (the deferred-create path).
 */

const TEST_PREFIX = `ms-sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const ownerUsername = `${TEST_PREFIX}-owner@example.com`;
const password = "test-password-123";

let app: Express;
let server: Server;
let companyId: string;
let ownerId: string;
let teamId: string;
let goalId: string;
let secondAssigneeId: string;

async function loginAs(username: string): Promise<SuperAgentTest> {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/login")
    .send({ username, password })
    .set("Content-Type", "application/json");
  expect(res.status, `login failed for ${username}: ${res.status} ${res.text}`).toBe(200);
  return agent;
}

beforeAll(async () => {
  ({ app, server } = await buildTestApp());

  const reg = await request(app)
    .post("/api/register")
    .send({
      username: ownerUsername,
      password,
      name: `Owner ${TEST_PREFIX}`,
      role: "company_admin",
      companyId: `Co ${TEST_PREFIX}`,
    })
    .set("Content-Type", "application/json");
  expect(reg.status, `register failed: ${reg.status} ${reg.text}`).toBe(201);
  ownerId = reg.body.id;
  companyId = reg.body.companyId;

  const team = await storage.createTeam({
    name: `Team ${TEST_PREFIX}`,
    description: "Team for milestone sync",
    companyId,
    leaderId: ownerId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamId = team.id;
  await storage.addTeamMember({ teamId, userId: ownerId });

  const hashed = await hashPassword(password);
  const second = await storage.createUser({
    username: `${TEST_PREFIX}-second@example.com`,
    password: hashed,
    name: `Second ${TEST_PREFIX}`,
    role: "team_member",
    companyId,
  } as any);
  secondAssigneeId = second.id;
  await storage.addUserToCompany(secondAssigneeId, companyId, "team_member", false);
  await storage.addTeamMember({ teamId, userId: secondAssigneeId });

  const goal = await storage.createGoal(
    {
      title: `Goal ${TEST_PREFIX}`,
      description: "Goal for milestone sync",
      teamId,
      assigneeId: ownerId,
      priority: "team",
    } as any,
    [teamId],
  );
  goalId = goal.id;
});

afterAll(async () => {
  try {
    const userIds = [ownerId, secondAssigneeId];
    await db.execute(sql`DELETE FROM goal_todos WHERE goal_id = ${goalId}`);
    await db.execute(sql`DELETE FROM goal_milestones WHERE goal_id = ${goalId}`);
    await db.execute(sql`DELETE FROM goal_activities WHERE goal_id = ${goalId}`);
    await db.execute(sql`DELETE FROM team_activities WHERE team_id = ${teamId}`);
    await db.execute(sql`DELETE FROM todos WHERE team_id = ${teamId}`);
    await db.execute(sql`DELETE FROM goal_teams WHERE goal_id = ${goalId}`);
    await db.execute(sql`DELETE FROM goals WHERE id = ${goalId}`);
    await db.execute(sql`DELETE FROM team_members WHERE team_id = ${teamId}`);
    await db.execute(sql`DELETE FROM teams WHERE id = ${teamId}`);
    await db.execute(sql`DELETE FROM user_companies WHERE user_id = ANY(${userIds})`);
    await db.execute(sql`DELETE FROM users WHERE id = ANY(${userIds})`);
    await db.execute(sql`DELETE FROM companies WHERE id = ${companyId}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[milestone-todo-sync] cleanup error:", err);
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("milestone-to-todo sync", () => {
  it("assigning a milestone at creation creates a linked todo", async () => {
    const agent = await loginAs(ownerUsername);
    const due = new Date("2030-06-01T00:00:00.000Z").toISOString();

    const res = await agent
      .post(`/api/goals/${goalId}/milestones`)
      .send({ title: "Ship v1", description: "First release", dueDate: due, assigneeId: ownerId })
      .set("Content-Type", "application/json");
    expect(res.status, `create milestone failed: ${res.status} ${res.text}`).toBe(201);
    expect(res.body.linkedTodoId, "milestone should have a linked todo").toBeTruthy();

    const todoRes = await agent.get(`/api/todos/${res.body.linkedTodoId}`);
    expect(todoRes.status).toBe(200);
    expect(todoRes.body.title).toBe("[Milestone] Ship v1");
    expect(todoRes.body.assigneeId).toBe(ownerId);
    expect(todoRes.body.teamId).toBe(teamId);
    expect(todoRes.body.status).toBe("not_started");
  });

  it("editing title, due date, completion, and assignee syncs to the linked todo", async () => {
    const agent = await loginAs(ownerUsername);
    const newDue = new Date("2031-01-15T00:00:00.000Z").toISOString();

    const create = await agent
      .post(`/api/goals/${goalId}/milestones`)
      .send({ title: "Editable milestone", assigneeId: ownerId })
      .set("Content-Type", "application/json");
    expect(create.status).toBe(201);
    const milestoneId = create.body.id;
    const linkedTodoId = create.body.linkedTodoId;
    expect(linkedTodoId).toBeTruthy();

    // Title sync
    const t = await agent
      .patch(`/api/milestones/${milestoneId}`)
      .send({ title: "Renamed milestone" })
      .set("Content-Type", "application/json");
    expect(t.status, `title patch failed: ${t.status} ${t.text}`).toBe(200);
    let todo = await agent.get(`/api/todos/${linkedTodoId}`);
    expect(todo.body.title).toBe("[Milestone] Renamed milestone");

    // Due-date sync
    await agent
      .patch(`/api/milestones/${milestoneId}`)
      .send({ dueDate: newDue })
      .set("Content-Type", "application/json");
    todo = await agent.get(`/api/todos/${linkedTodoId}`);
    expect(new Date(todo.body.dueDate).toISOString()).toBe(newDue);

    // Completion sync
    await agent
      .patch(`/api/milestones/${milestoneId}`)
      .send({ completed: true })
      .set("Content-Type", "application/json");
    todo = await agent.get(`/api/todos/${linkedTodoId}`);
    expect(todo.body.status).toBe("completed");

    // Reopening flips it back
    await agent
      .patch(`/api/milestones/${milestoneId}`)
      .send({ completed: false })
      .set("Content-Type", "application/json");
    todo = await agent.get(`/api/todos/${linkedTodoId}`);
    expect(todo.body.status).toBe("not_started");

    // Assignee sync
    await agent
      .patch(`/api/milestones/${milestoneId}`)
      .send({ assigneeId: secondAssigneeId })
      .set("Content-Type", "application/json");
    todo = await agent.get(`/api/todos/${linkedTodoId}`);
    expect(todo.body.assigneeId).toBe(secondAssigneeId);
  });

  it("a milestone with no assignee has no linked todo until one is assigned later", async () => {
    const agent = await loginAs(ownerUsername);

    const create = await agent
      .post(`/api/goals/${goalId}/milestones`)
      .send({ title: "Unassigned milestone" })
      .set("Content-Type", "application/json");
    expect(create.status).toBe(201);
    expect(create.body.linkedTodoId == null, "should not have a linked todo yet").toBe(true);
    const milestoneId = create.body.id;

    const patch = await agent
      .patch(`/api/milestones/${milestoneId}`)
      .send({ assigneeId: ownerId })
      .set("Content-Type", "application/json");
    expect(patch.status, `assign patch failed: ${patch.status} ${patch.text}`).toBe(200);
    expect(patch.body.linkedTodoId, "assigning later should create the linked todo").toBeTruthy();

    const todo = await agent.get(`/api/todos/${patch.body.linkedTodoId}`);
    expect(todo.status).toBe(200);
    expect(todo.body.title).toBe("[Milestone] Unassigned milestone");
    expect(todo.body.assigneeId).toBe(ownerId);
  });
});
