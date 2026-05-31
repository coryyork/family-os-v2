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

// Mirrors server/auth.ts hashPassword — needed so that users we create through
// the storage layer (skipping /api/register) can still log in.
async function hashPassword(plain: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(plain, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

/**
 * Regression coverage for the per-team headline status model.
 *
 * The headline can be cross-posted to multiple teams; each (headline, team)
 * pair carries its own status. Bugs in this code would silently break
 * visibility — e.g. one team archiving a shared headline would hide it for
 * every other team. There is no other automated coverage of this surface.
 *
 * We assert:
 *   1. Team A archiving a cross-posted headline does NOT hide it from Team B
 *      via `GET /api/headlines?teams=<teamB>` or `getTeamMeetingData(teamB)`.
 *   2. A non-creator team member can mark their own team's status
 *      (Done / Archive / Restore) — but is rejected with 403 when targeting a
 *      team they don't belong to.
 *   3. The creator-only `{ allTeams: true }` override flips every team's
 *      status, and non-creators get a 403 on that path.
 */

const TEST_PREFIX = `hl-status-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const creatorUsername = `${TEST_PREFIX}-creator@example.com`;
const memberAUsername = `${TEST_PREFIX}-memberA@example.com`;
const memberBUsername = `${TEST_PREFIX}-memberB@example.com`;
const outsiderUsername = `${TEST_PREFIX}-outsider@example.com`;
const password = "test-password-123";

let app: Express;
let server: Server;
let companyId: string;
let teamAId: string;
let teamBId: string;
let creatorId: string;
let memberAId: string;
let memberBId: string;
let outsiderId: string;

async function loginAs(username: string): Promise<SuperAgentTest> {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/login")
    .send({ username, password })
    .set("Content-Type", "application/json");
  expect(res.status, `login failed for ${username}: ${res.status} ${res.text}`).toBe(200);
  return agent;
}

async function createHeadlineForBothTeams(): Promise<string> {
  const headline = await storage.createHeadline(
    {
      title: `Shared headline ${TEST_PREFIX}-${Math.random().toString(36).slice(2, 6)}`,
      description: "Posted to both Team A and Team B",
      teamIds: [teamAId, teamBId],
      status: "active",
    } as any,
    creatorId,
  );
  return headline.id;
}

beforeAll(async () => {
  ({ app, server } = await buildTestApp());

  // Register the creator — this also creates the company and a personal space.
  const reg = await request(app)
    .post("/api/register")
    .send({
      username: creatorUsername,
      password,
      name: `Creator ${TEST_PREFIX}`,
      role: "company_admin",
      companyId: `Co ${TEST_PREFIX}`,
    })
    .set("Content-Type", "application/json");
  expect(reg.status, `register failed: ${reg.status} ${reg.text}`).toBe(201);
  creatorId = reg.body.id;
  companyId = reg.body.companyId;

  // Two more members in the same company, plus an outsider who is NOT in
  // either team (used to assert 403 on team-status changes they shouldn't
  // be allowed to make).
  const hashed = await hashPassword(password);
  const makeUser = async (username: string, name: string) => {
    const u = await storage.createUser({
      username,
      password: hashed,
      name,
      role: "team_member",
      companyId,
    } as any);
    await storage.addUserToCompany(u.id, companyId, "team_member", false);
    return u.id;
  };
  memberAId = await makeUser(memberAUsername, `Member A ${TEST_PREFIX}`);
  memberBId = await makeUser(memberBUsername, `Member B ${TEST_PREFIX}`);
  outsiderId = await makeUser(outsiderUsername, `Outsider ${TEST_PREFIX}`);

  const teamA = await storage.createTeam({
    name: `Team A ${TEST_PREFIX}`,
    description: "Team A",
    companyId,
    leaderId: creatorId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamAId = teamA.id;

  const teamB = await storage.createTeam({
    name: `Team B ${TEST_PREFIX}`,
    description: "Team B",
    companyId,
    leaderId: creatorId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamBId = teamB.id;

  // Creator is in both teams (so they have membership on either route).
  // Member A is only in Team A; Member B is only in Team B.
  // Outsider belongs to neither.
  await storage.addTeamMember({ teamId: teamAId, userId: creatorId });
  await storage.addTeamMember({ teamId: teamBId, userId: creatorId });
  await storage.addTeamMember({ teamId: teamAId, userId: memberAId });
  await storage.addTeamMember({ teamId: teamBId, userId: memberBId });
});

afterAll(async () => {
  try {
    const userIds = [creatorId, memberAId, memberBId, outsiderId];
    await db.execute(sql`DELETE FROM headline_team_status WHERE team_id IN (${teamAId}, ${teamBId})`);
    await db.execute(sql`DELETE FROM headlines WHERE created_by = ${creatorId}`);
    await db.execute(sql`DELETE FROM team_members WHERE team_id IN (${teamAId}, ${teamBId})`);
    await db.execute(sql`DELETE FROM teams WHERE id IN (${teamAId}, ${teamBId})`);
    await db.execute(sql`DELETE FROM user_companies WHERE user_id = ANY(${userIds})`);
    await db.execute(sql`DELETE FROM users WHERE id = ANY(${userIds})`);
    await db.execute(sql`DELETE FROM companies WHERE id = ${companyId}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[headline-team-status] cleanup error:", err);
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("per-team headline status", () => {
  it("Team A archiving a shared headline does not hide it from Team B", async () => {
    const headlineId = await createHeadlineForBothTeams();

    // Team A member archives for Team A.
    const memberAAgent = await loginAs(memberAUsername);
    const archive = await memberAAgent
      .patch(`/api/headlines/${headlineId}/status`)
      .send({ status: "archived", teamId: teamAId })
      .set("Content-Type", "application/json");
    expect(archive.status, `archive failed: ${archive.status} ${archive.text}`).toBe(200);
    expect(archive.body.teamStatuses[teamAId]).toBe("archived");
    expect(archive.body.teamStatuses[teamBId]).toBe("active");

    // Team B member fetches headlines for their team — should still see it,
    // and their per-team status should still be 'active'.
    const memberBAgent = await loginAs(memberBUsername);
    const listB = await memberBAgent.get(`/api/headlines?teams=${teamBId}`);
    expect(listB.status).toBe(200);
    const found = (listB.body as Array<any>).find((h) => h.id === headlineId);
    expect(found, "headline missing from Team B list after Team A archived it").toBeTruthy();
    expect(found.teamStatuses[teamBId]).toBe("active");
    expect(found.teamStatuses[teamAId]).toBe("archived");

    // Meeting data for Team B must still include the headline (not archived
    // for them), but for Team A it must NOT include it.
    const meetingB = await storage.getTeamMeetingData(teamBId);
    expect(meetingB.headlines.some((h) => h.id === headlineId)).toBe(true);

    const meetingA = await storage.getTeamMeetingData(teamAId);
    expect(meetingA.headlines.some((h) => h.id === headlineId)).toBe(false);
  });

  it("a non-creator team member can mark Done / Archive / Restore for their own team", async () => {
    const headlineId = await createHeadlineForBothTeams();
    const memberAAgent = await loginAs(memberAUsername);

    for (const status of ["done", "archived", "active"] as const) {
      const res = await memberAAgent
        .patch(`/api/headlines/${headlineId}/status`)
        .send({ status, teamId: teamAId })
        .set("Content-Type", "application/json");
      expect(res.status, `${status} failed: ${res.status} ${res.text}`).toBe(200);
      expect(res.body.teamStatuses[teamAId]).toBe(status);
      // Team B was never touched — must remain active throughout.
      expect(res.body.teamStatuses[teamBId]).toBe("active");
    }
  });

  it("rejects per-team status changes (403) when the user is not in the target team", async () => {
    const headlineId = await createHeadlineForBothTeams();

    // Member A is in Team A but not Team B — trying to mutate Team B fails.
    const memberAAgent = await loginAs(memberAUsername);
    const crossTeam = await memberAAgent
      .patch(`/api/headlines/${headlineId}/status`)
      .send({ status: "archived", teamId: teamBId })
      .set("Content-Type", "application/json");
    expect(crossTeam.status).toBe(403);

    // Outsider isn't in either team — both target teams must reject.
    const outsiderAgent = await loginAs(outsiderUsername);
    for (const tid of [teamAId, teamBId]) {
      const res = await outsiderAgent
        .patch(`/api/headlines/${headlineId}/status`)
        .send({ status: "archived", teamId: tid })
        .set("Content-Type", "application/json");
      expect(res.status, `outsider on ${tid}`).toBe(403);
    }

    // Sanity: neither side should have moved off active.
    const headline = await storage.getHeadlines([teamAId, teamBId], true);
    const found = headline.find((h) => h.id === headlineId)!;
    expect(found.teamStatuses[teamAId]).toBe("active");
    expect(found.teamStatuses[teamBId]).toBe("active");
  });

  it("re-sharing to a team that previously archived resets its status to active", async () => {
    // Headline starts on both teams.
    const headlineId = await createHeadlineForBothTeams();

    // Team A archives their copy.
    const memberAAgent = await loginAs(memberAUsername);
    const archive = await memberAAgent
      .patch(`/api/headlines/${headlineId}/status`)
      .send({ status: "archived", teamId: teamAId })
      .set("Content-Type", "application/json");
    expect(archive.status, `archive failed: ${archive.status} ${archive.text}`).toBe(200);
    expect(archive.body.teamStatuses[teamAId]).toBe("archived");

    // Creator removes Team A from the headline (un-shares it).
    await storage.updateHeadline(headlineId, { teamIds: [teamBId] } as any);
    let row = (await storage.getHeadlines([teamAId, teamBId], true)).find(
      (h) => h.id === headlineId,
    )!;
    expect(row.teamStatuses[teamAId]).toBeUndefined();

    // Creator re-shares the headline back to Team A. The stale 'archived'
    // row must NOT linger — it must be reset to 'active'.
    await storage.updateHeadline(headlineId, { teamIds: [teamAId, teamBId] } as any);
    row = (await storage.getHeadlines([teamAId, teamBId], true)).find(
      (h) => h.id === headlineId,
    )!;
    expect(row.teamStatuses[teamAId]).toBe("active");
    expect(row.teamStatuses[teamBId]).toBe("active");

    // And it must now be visible again in Team A's meeting data.
    const meetingA = await storage.getTeamMeetingData(teamAId);
    expect(meetingA.headlines.some((h) => h.id === headlineId)).toBe(true);
  });

  it("creator-only { allTeams: true } flips every team; non-creators get 403", async () => {
    const headlineId = await createHeadlineForBothTeams();

    // Non-creator (in one of the teams) cannot use the allTeams override.
    const memberAAgent = await loginAs(memberAUsername);
    const blocked = await memberAAgent
      .patch(`/api/headlines/${headlineId}/status`)
      .send({ status: "archived", allTeams: true })
      .set("Content-Type", "application/json");
    expect(blocked.status).toBe(403);

    // Creator can — and it must affect both teams.
    const creatorAgent = await loginAs(creatorUsername);
    const ok = await creatorAgent
      .patch(`/api/headlines/${headlineId}/status`)
      .send({ status: "archived", allTeams: true })
      .set("Content-Type", "application/json");
    expect(ok.status, `creator allTeams failed: ${ok.status} ${ok.text}`).toBe(200);
    expect(ok.body.teamStatuses[teamAId]).toBe("archived");
    expect(ok.body.teamStatuses[teamBId]).toBe("archived");

    // And the creator can flip everything back to active the same way.
    const restore = await creatorAgent
      .patch(`/api/headlines/${headlineId}/status`)
      .send({ status: "active", allTeams: true })
      .set("Content-Type", "application/json");
    expect(restore.status).toBe(200);
    expect(restore.body.teamStatuses[teamAId]).toBe("active");
    expect(restore.body.teamStatuses[teamBId]).toBe("active");
  });
});
