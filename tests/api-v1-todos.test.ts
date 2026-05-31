import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { Server } from "http";
import { createHash } from "crypto";

import { buildTestApp } from "./helpers/build-test-app";
import { storage } from "../server/storage";
import { db } from "../server/db";
import { apiKeys } from "@shared/schema";
import { sql } from "drizzle-orm";

/**
 * Regression coverage for the public REST API (v1) auth + company/team scoping.
 *
 * A v1 API key is a company-wide credential. The contract that must never
 * regress:
 *   1. Bearer auth — missing/invalid keys are rejected with 401.
 *   2. Permission scoping — a read-only key cannot write; a write-only key
 *      cannot read (403).
 *   3. Company scoping — a key only ever sees todos belonging to teams in its
 *      own company, and can only create todos in its own company's teams.
 *
 * These are the kinds of cross-tenant leaks that are invisible in everyday QA
 * (you'd need two companies and two keys to notice), which is exactly why they
 * deserve automated coverage.
 */

const TEST_PREFIX = `apiv1-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const adminUsername = `${TEST_PREFIX}@example.com`;
const password = "test-password-123";

let app: Express;
let server: Server;

let userAId: string;
let companyAId: string;
let teamAId: string;
let todoAId: string;

let companyBId: string;
let teamBId: string;
let userBId: string;
let todoBId: string;

const fullReadWriteKey = `dz_${TEST_PREFIX}_rw_${"a".repeat(40)}`;
const readOnlyKey = `dz_${TEST_PREFIX}_ro_${"b".repeat(40)}`;
const writeOnlyKey = `dz_${TEST_PREFIX}_wo_${"c".repeat(40)}`;
let rwKeyId: string;
let roKeyId: string;
let woKeyId: string;

function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

async function createKey(name: string, fullKey: string, companyId: string, createdBy: string, permissions: string[]) {
  const [created] = await db
    .insert(apiKeys)
    .values({
      companyId,
      name,
      keyHash: hashApiKey(fullKey),
      keyPrefix: fullKey.substring(0, 11),
      permissions,
      createdBy,
    })
    .returning();
  return created.id;
}

beforeAll(async () => {
  ({ app, server } = await buildTestApp());

  // Company A — created through register so we get a valid admin + company.
  const reg = await request(app)
    .post("/api/register")
    .send({
      username: adminUsername,
      password,
      name: `API Tester ${TEST_PREFIX}`,
      role: "company_admin",
      companyId: `Co A ${TEST_PREFIX}`,
    })
    .set("Content-Type", "application/json");
  expect(reg.status, `register failed: ${reg.status} ${reg.text}`).toBe(201);
  userAId = reg.body.id;
  companyAId = reg.body.companyId;

  const teamA = await storage.createTeam({
    name: `Team A ${TEST_PREFIX}`,
    description: "Team in company A",
    companyId: companyAId,
    leaderId: userAId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamAId = teamA.id;
  await storage.addTeamMember({ teamId: teamAId, userId: userAId });

  const todoA = await db.execute(sql`
    INSERT INTO todos (title, team_id, assignee_id, created_by, priority, status)
    VALUES (${`Todo A ${TEST_PREFIX}`}, ${teamAId}, ${userAId}, ${userAId}, '3', 'not_started')
    RETURNING id
  `);
  todoAId = (todoA.rows[0] as any).id;

  // Company B — a separate tenant the company-A key must never see.
  const companyB = await storage.createCompany({ name: `Co B ${TEST_PREFIX}` });
  companyBId = companyB.id;
  const userB = await storage.createUser({
    username: `${TEST_PREFIX}-b@example.com`,
    password: "x",
    name: `User B ${TEST_PREFIX}`,
    role: "company_admin",
    companyId: companyBId,
  } as any);
  userBId = userB.id;
  await storage.addUserToCompany(userBId, companyBId, "company_admin", true);

  const teamB = await storage.createTeam({
    name: `Team B ${TEST_PREFIX}`,
    description: "Team in company B",
    companyId: companyBId,
    leaderId: userBId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamBId = teamB.id;
  await storage.addTeamMember({ teamId: teamBId, userId: userBId });

  const todoB = await db.execute(sql`
    INSERT INTO todos (title, team_id, assignee_id, created_by, priority, status)
    VALUES (${`Todo B ${TEST_PREFIX}`}, ${teamBId}, ${userBId}, ${userBId}, '3', 'not_started')
    RETURNING id
  `);
  todoBId = (todoB.rows[0] as any).id;

  rwKeyId = await createKey(`rw ${TEST_PREFIX}`, fullReadWriteKey, companyAId, userAId, ["read", "write"]);
  roKeyId = await createKey(`ro ${TEST_PREFIX}`, readOnlyKey, companyAId, userAId, ["read"]);
  woKeyId = await createKey(`wo ${TEST_PREFIX}`, writeOnlyKey, companyAId, userAId, ["write"]);
});

afterAll(async () => {
  try {
    await db.execute(sql`DELETE FROM api_keys WHERE id IN (${rwKeyId}, ${roKeyId}, ${woKeyId})`);
    await db.execute(sql`DELETE FROM todos WHERE team_id IN (${teamAId}, ${teamBId})`);
    await db.execute(sql`DELETE FROM team_members WHERE team_id IN (${teamAId}, ${teamBId})`);
    await db.execute(sql`DELETE FROM teams WHERE id IN (${teamAId}, ${teamBId})`);
    await db.execute(sql`DELETE FROM user_companies WHERE user_id IN (${userAId}, ${userBId})`);
    await db.execute(sql`DELETE FROM users WHERE id IN (${userAId}, ${userBId})`);
    await db.execute(sql`DELETE FROM companies WHERE id IN (${companyAId}, ${companyBId})`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[api-v1-todos] cleanup error:", err);
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("public REST API v1 — auth", () => {
  it("rejects requests with no Authorization header (401)", async () => {
    const res = await request(app).get("/api/v1/todos");
    expect(res.status).toBe(401);
  });

  it("rejects a non-Bearer Authorization header (401)", async () => {
    const res = await request(app).get("/api/v1/todos").set("Authorization", "Basic abc123");
    expect(res.status).toBe(401);
  });

  it("rejects an unknown bearer key (401)", async () => {
    const res = await request(app)
      .get("/api/v1/todos")
      .set("Authorization", "Bearer dz_not_a_real_key_0000000000");
    expect(res.status).toBe(401);
  });

  it("rejects a revoked (inactive) key (401)", async () => {
    const revoked = `dz_${TEST_PREFIX}_revoked_${"d".repeat(36)}`;
    const id = await createKey(`revoked ${TEST_PREFIX}`, revoked, companyAId, userAId, ["read"]);
    await db.execute(sql`UPDATE api_keys SET is_active = false WHERE id = ${id}`);
    try {
      const res = await request(app).get("/api/v1/todos").set("Authorization", `Bearer ${revoked}`);
      expect(res.status).toBe(401);
    } finally {
      await db.execute(sql`DELETE FROM api_keys WHERE id = ${id}`);
    }
  });
});

describe("public REST API v1 — permission scoping", () => {
  it("a read-only key cannot create todos (403)", async () => {
    const res = await request(app)
      .post("/api/v1/todos")
      .set("Authorization", `Bearer ${readOnlyKey}`)
      .send({ title: "Should fail", teamId: teamAId })
      .set("Content-Type", "application/json");
    expect(res.status).toBe(403);
  });

  it("a write-only key cannot read todos (403)", async () => {
    const res = await request(app)
      .get("/api/v1/todos")
      .set("Authorization", `Bearer ${writeOnlyKey}`);
    expect(res.status).toBe(403);
  });
});

describe("public REST API v1 — company/team scoping", () => {
  it("GET /api/v1/todos only returns todos from the key's own company", async () => {
    const res = await request(app)
      .get("/api/v1/todos")
      .set("Authorization", `Bearer ${fullReadWriteKey}`);
    expect(res.status).toBe(200);
    const ids = (res.body as Array<{ id: string }>).map((t) => t.id);
    expect(ids).toContain(todoAId);
    expect(ids).not.toContain(todoBId);
  });

  it("GET /api/v1/todos?teamId filters within the company", async () => {
    const res = await request(app)
      .get(`/api/v1/todos?teamId=${teamAId}`)
      .set("Authorization", `Bearer ${fullReadWriteKey}`);
    expect(res.status).toBe(200);
    for (const t of res.body as Array<{ teamId: string }>) {
      expect(t.teamId).toBe(teamAId);
    }
  });

  it("GET /api/v1/todos/:id returns 404 for a todo in another company", async () => {
    const own = await request(app)
      .get(`/api/v1/todos/${todoAId}`)
      .set("Authorization", `Bearer ${fullReadWriteKey}`);
    expect(own.status).toBe(200);

    const cross = await request(app)
      .get(`/api/v1/todos/${todoBId}`)
      .set("Authorization", `Bearer ${fullReadWriteKey}`);
    expect(cross.status).toBe(404);
  });

  it("POST /api/v1/todos creates in the company's team but rejects another company's team (400)", async () => {
    const ok = await request(app)
      .post("/api/v1/todos")
      .set("Authorization", `Bearer ${fullReadWriteKey}`)
      .send({ title: `Created ${TEST_PREFIX}`, teamId: teamAId, assigneeId: userAId })
      .set("Content-Type", "application/json");
    expect(ok.status, `create failed: ${ok.status} ${ok.text}`).toBe(201);
    expect(ok.body.teamId).toBe(teamAId);

    const rejected = await request(app)
      .post("/api/v1/todos")
      .set("Authorization", `Bearer ${fullReadWriteKey}`)
      .send({ title: "Cross-company", teamId: teamBId })
      .set("Content-Type", "application/json");
    expect(rejected.status).toBe(400);
  });
});
