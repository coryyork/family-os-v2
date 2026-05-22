import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request, { type SuperAgentTest } from "supertest";
import type { Express } from "express";
import type { Server } from "http";

import { buildTestApp } from "./helpers/build-test-app";
import { storage } from "../server/storage";
import { db } from "../server/db";
import { sql } from "drizzle-orm";

/**
 * Regression test for the multi-org switching bugs originally fixed in task #80:
 *   - Cross-org goal leak from /api/goals/company-level
 *   - Team dropdown showing teams from a previous org after switch
 *   - Persisted per-org team selection leaking across orgs
 *
 * These bugs only ever reproduce for users who belong to 2+ organizations, which
 * is why everyday QA missed them. This test signs in as such a user, switches
 * between orgs through /api/switch-company, and asserts each surface stays
 * scoped to the active org.
 */

const TEST_PREFIX = `mosw-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const username = `${TEST_PREFIX}@example.com`;
const password = "test-password-123";

let app: Express;
let server: Server;
let userId: string;
let companyAId: string;
let companyBId: string;
let teamAId: string;
let teamBId: string;
let goalAId: string;
let goalBId: string;

async function loginAgent(): Promise<SuperAgentTest> {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/login")
    .send({ username, password })
    .set("Content-Type", "application/json");
  expect(res.status, `login failed: ${res.status} ${res.text}`).toBe(200);
  return agent;
}

async function switchTo(agent: SuperAgentTest, companyId: string) {
  const res = await agent
    .post("/api/switch-company")
    .send({ companyId })
    .set("Content-Type", "application/json");
  expect(res.status, `switch-company failed: ${res.status} ${res.text}`).toBe(200);
  expect(res.body.companyId).toBe(companyId);
}

beforeAll(async () => {
  ({ app, server } = await buildTestApp());

  // Register the user (creates company A + private team for them automatically)
  const reg = await request(app)
    .post("/api/register")
    .send({
      username,
      password,
      name: `Multi Org Tester ${TEST_PREFIX}`,
      role: "company_admin",
      companyId: `Co A ${TEST_PREFIX}`,
    })
    .set("Content-Type", "application/json");
  expect(reg.status, `register failed: ${reg.status} ${reg.text}`).toBe(201);
  userId = reg.body.id;
  companyAId = reg.body.companyId;

  // Create a second company directly, link the user as admin
  const companyB = await storage.createCompany({ name: `Co B ${TEST_PREFIX}` });
  companyBId = companyB.id;
  await storage.addUserToCompany(userId, companyBId, "company_admin", true);

  // Create one non-personal team per company so we have something to assert
  // beyond the auto-created personal space.
  const teamA = await storage.createTeam({
    name: `Team A ${TEST_PREFIX}`,
    description: "Team in company A",
    companyId: companyAId,
    leaderId: userId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamAId = teamA.id;
  await storage.addTeamMember({ teamId: teamAId, userId });

  const teamB = await storage.createTeam({
    name: `Team B ${TEST_PREFIX}`,
    description: "Team in company B",
    companyId: companyBId,
    leaderId: userId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamBId = teamB.id;
  await storage.addTeamMember({ teamId: teamBId, userId });

  // Create one company-level goal in each company (companyPriority set)
  const goalA = await storage.createGoal(
    {
      title: `Goal A ${TEST_PREFIX}`,
      description: "Company-level goal in A",
      teamId: teamAId,
      assigneeId: userId,
      companyPriority: 1,
    } as any,
    [teamAId],
  );
  goalAId = goalA.id;

  const goalB = await storage.createGoal(
    {
      title: `Goal B ${TEST_PREFIX}`,
      description: "Company-level goal in B",
      teamId: teamBId,
      assigneeId: userId,
      companyPriority: 1,
    } as any,
    [teamBId],
  );
  goalBId = goalB.id;
});

afterAll(async () => {
  // Best-effort cleanup so we don't leave junk in the shared dev DB.
  try {
    await db.execute(sql`DELETE FROM goal_teams WHERE goal_id IN (${goalAId}, ${goalBId})`);
    await db.execute(sql`DELETE FROM goals WHERE id IN (${goalAId}, ${goalBId})`);
    await db.execute(sql`DELETE FROM team_members WHERE user_id = ${userId}`);
    await db.execute(sql`DELETE FROM teams WHERE company_id IN (${companyAId}, ${companyBId})`);
    await db.execute(sql`DELETE FROM user_companies WHERE user_id = ${userId}`);
    await db.execute(sql`DELETE FROM users WHERE id = ${userId}`);
    await db.execute(sql`DELETE FROM companies WHERE id IN (${companyAId}, ${companyBId})`);
  } catch (err) {
    // Don't fail the suite on cleanup errors — they leave data but don't
    // mean the test itself failed.
    // eslint-disable-next-line no-console
    console.warn("[multi-org-switch] cleanup error:", err);
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("multi-org switching", () => {
  it("/api/teams only returns teams from the active company", async () => {
    const agent = await loginAgent();

    await switchTo(agent, companyAId);
    const teamsInA = await agent.get("/api/teams");
    expect(teamsInA.status).toBe(200);
    const teamIdsA = (teamsInA.body as Array<{ id: string; companyId: string }>).map((t) => t.id);
    expect(teamIdsA).toContain(teamAId);
    expect(teamIdsA).not.toContain(teamBId);
    for (const team of teamsInA.body) {
      expect(team.companyId).toBe(companyAId);
    }

    await switchTo(agent, companyBId);
    const teamsInB = await agent.get("/api/teams");
    expect(teamsInB.status).toBe(200);
    const teamIdsB = (teamsInB.body as Array<{ id: string; companyId: string }>).map((t) => t.id);
    expect(teamIdsB).toContain(teamBId);
    expect(teamIdsB).not.toContain(teamAId);
    for (const team of teamsInB.body) {
      expect(team.companyId).toBe(companyBId);
    }
  });

  it("/api/goals/company-level only returns goals from the active company", async () => {
    const agent = await loginAgent();

    await switchTo(agent, companyAId);
    const goalsA = await agent.get("/api/goals/company-level");
    expect(goalsA.status).toBe(200);
    const goalIdsA = (goalsA.body as Array<{ id: string }>).map((g) => g.id);
    expect(goalIdsA).toContain(goalAId);
    expect(goalIdsA).not.toContain(goalBId);

    await switchTo(agent, companyBId);
    const goalsB = await agent.get("/api/goals/company-level");
    expect(goalsB.status).toBe(200);
    const goalIdsB = (goalsB.body as Array<{ id: string }>).map((g) => g.id);
    expect(goalIdsB).toContain(goalBId);
    expect(goalIdsB).not.toContain(goalAId);
  });

  it("/api/goals/company-level returns 409 when the client pins a different org than the session", async () => {
    // This guards the cross-org race condition: if the client thinks it's on
    // company B but the session still says A, we must NOT silently return A's
    // goals — we return 409 so the client can refetch after the switch lands.
    const agent = await loginAgent();
    await switchTo(agent, companyAId);

    const mismatch = await agent
      .get("/api/goals/company-level")
      .set("X-Active-Company-Id", companyBId);
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.sessionCompanyId).toBe(companyAId);
    expect(mismatch.body.requestedCompanyId).toBe(companyBId);

    const matched = await agent
      .get("/api/goals/company-level")
      .set("X-Active-Company-Id", companyAId);
    expect(matched.status).toBe(200);
  });

  it("switching back and forth never leaks the other org's teams or goals", async () => {
    // Mirrors the user-visible flow: A -> B -> A -> B and re-verify each time.
    const agent = await loginAgent();

    for (const cycle of [0, 1]) {
      await switchTo(agent, companyAId);
      const tA = await agent.get("/api/teams");
      const gA = await agent.get("/api/goals/company-level");
      expect(tA.body.map((t: any) => t.id), `cycle ${cycle} teams A`).not.toContain(teamBId);
      expect(gA.body.map((g: any) => g.id), `cycle ${cycle} goals A`).not.toContain(goalBId);

      await switchTo(agent, companyBId);
      const tB = await agent.get("/api/teams");
      const gB = await agent.get("/api/goals/company-level");
      expect(tB.body.map((t: any) => t.id), `cycle ${cycle} teams B`).not.toContain(teamAId);
      expect(gB.body.map((g: any) => g.id), `cycle ${cycle} goals B`).not.toContain(goalAId);
    }
  });

  it("rejects /api/switch-company to a company the user does not belong to", async () => {
    const agent = await loginAgent();
    const stranger = await storage.createCompany({ name: `Stranger Co ${TEST_PREFIX}` });
    try {
      const res = await agent
        .post("/api/switch-company")
        .send({ companyId: stranger.id })
        .set("Content-Type", "application/json");
      expect(res.status).toBe(403);
    } finally {
      await db.execute(sql`DELETE FROM companies WHERE id = ${stranger.id}`);
    }
  });
});
