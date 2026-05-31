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
 * Regression coverage for knowledge-base visibility scopes through the v1 API.
 *
 * The v1 API key is a company-wide credential; per-scope visibility is mirrored
 * from the in-app rules via the optional X-Actor-User-Id header:
 *   - company items:  visible to any key in the same company.
 *   - team items:     visible only when the acting user is a member of a linked
 *                     team (and not at all without an actor header).
 *   - private items:  visible only to the owning user.
 * Cross-company items are never visible regardless of actor.
 *
 * A bypass here would leak private/team knowledge to any holder of a company
 * key, so it deserves dedicated coverage.
 */

const TEST_PREFIX = `kb-vis-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const adminUsername = `${TEST_PREFIX}@example.com`;
const password = "test-password-123";

let app: Express;
let server: Server;

let companyId: string;
let adminId: string;
let teamAId: string;
let teamBId: string;
let memberAId: string;
let memberBId: string;
let privateOwnerId: string;

let companyItemId: string;
let teamItemId: string;
let privateItemId: string;

let otherCompanyId: string;
let otherUserId: string;
let otherItemId: string;

const apiKey = `dz_${TEST_PREFIX}_${"k".repeat(42)}`;
let apiKeyId: string;

function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function auth(req: request.Test) {
  return req.set("Authorization", `Bearer ${apiKey}`);
}

beforeAll(async () => {
  ({ app, server } = await buildTestApp());

  const reg = await request(app)
    .post("/api/register")
    .send({
      username: adminUsername,
      password,
      name: `KB Admin ${TEST_PREFIX}`,
      role: "company_admin",
      companyId: `Co ${TEST_PREFIX}`,
    })
    .set("Content-Type", "application/json");
  expect(reg.status, `register failed: ${reg.status} ${reg.text}`).toBe(201);
  adminId = reg.body.id;
  companyId = reg.body.companyId;

  const makeUser = async (suffix: string) => {
    const u = await storage.createUser({
      username: `${TEST_PREFIX}-${suffix}@example.com`,
      password: "x",
      name: `${suffix} ${TEST_PREFIX}`,
      role: "team_member",
      companyId,
    } as any);
    await storage.addUserToCompany(u.id, companyId, "team_member", false);
    return u.id;
  };
  memberAId = await makeUser("memberA");
  memberBId = await makeUser("memberB");
  privateOwnerId = await makeUser("privateOwner");

  const teamA = await storage.createTeam({
    name: `Team A ${TEST_PREFIX}`,
    description: "A",
    companyId,
    leaderId: adminId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamAId = teamA.id;
  const teamB = await storage.createTeam({
    name: `Team B ${TEST_PREFIX}`,
    description: "B",
    companyId,
    leaderId: adminId,
    isPrivate: false,
    isPersonalSpace: false,
  });
  teamBId = teamB.id;
  await storage.addTeamMember({ teamId: teamAId, userId: memberAId });
  await storage.addTeamMember({ teamId: teamBId, userId: memberBId });

  const companyItem = await storage.createKnowledgeItem({
    title: `Company item ${TEST_PREFIX}`,
    content: "Visible to everyone in the company",
    scope: "company",
    type: "faq",
    companyId,
  } as any);
  companyItemId = companyItem.id;

  const teamItem = await storage.createKnowledgeItem(
    {
      title: `Team item ${TEST_PREFIX}`,
      content: "Visible to team A only",
      scope: "team",
      type: "document",
      companyId,
    } as any,
    [teamAId],
  );
  teamItemId = teamItem.id;

  const privateItem = await storage.createKnowledgeItem({
    title: `Private item ${TEST_PREFIX}`,
    content: "Visible to its owner only",
    scope: "private",
    type: "faq",
    companyId,
    userId: privateOwnerId,
  } as any);
  privateItemId = privateItem.id;

  // A different company + company-scoped item the key must never see.
  const otherCompany = await storage.createCompany({ name: `Other Co ${TEST_PREFIX}` });
  otherCompanyId = otherCompany.id;
  const otherUser = await storage.createUser({
    username: `${TEST_PREFIX}-other@example.com`,
    password: "x",
    name: `Other ${TEST_PREFIX}`,
    role: "company_admin",
    companyId: otherCompanyId,
  } as any);
  otherUserId = otherUser.id;
  await storage.addUserToCompany(otherUserId, otherCompanyId, "company_admin", true);
  const otherItem = await storage.createKnowledgeItem({
    title: `Other company item ${TEST_PREFIX}`,
    content: "Belongs to a different company",
    scope: "company",
    type: "faq",
    companyId: otherCompanyId,
  } as any);
  otherItemId = otherItem.id;

  const [created] = await db
    .insert(apiKeys)
    .values({
      companyId,
      name: `kb key ${TEST_PREFIX}`,
      keyHash: hashApiKey(apiKey),
      keyPrefix: apiKey.substring(0, 11),
      permissions: ["read", "write"],
      createdBy: adminId,
    })
    .returning();
  apiKeyId = created.id;
});

afterAll(async () => {
  try {
    const itemIds = [companyItemId, teamItemId, privateItemId, otherItemId];
    const userIds = [adminId, memberAId, memberBId, privateOwnerId, otherUserId];
    await db.execute(sql`DELETE FROM api_keys WHERE id = ${apiKeyId}`);
    await db.execute(sql`DELETE FROM ai_knowledge_item_teams WHERE knowledge_item_id = ANY(${itemIds})`);
    await db.execute(sql`DELETE FROM ai_knowledge_items WHERE id = ANY(${itemIds})`);
    await db.execute(sql`DELETE FROM team_members WHERE team_id IN (${teamAId}, ${teamBId})`);
    await db.execute(sql`DELETE FROM teams WHERE id IN (${teamAId}, ${teamBId})`);
    await db.execute(sql`DELETE FROM user_companies WHERE user_id = ANY(${userIds})`);
    await db.execute(sql`DELETE FROM users WHERE id = ANY(${userIds})`);
    await db.execute(sql`DELETE FROM companies WHERE id IN (${companyId}, ${otherCompanyId})`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[knowledge-visibility] cleanup error:", err);
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("knowledge visibility — no actor header", () => {
  it("lists company-scoped items only; hides team and private", async () => {
    const res = await auth(request(app).get("/api/v1/knowledge"));
    expect(res.status).toBe(200);
    const ids = (res.body as Array<{ id: string }>).map((i) => i.id);
    expect(ids).toContain(companyItemId);
    expect(ids).not.toContain(teamItemId);
    expect(ids).not.toContain(privateItemId);
  });

  it("GET :id allows company items but 404s team/private", async () => {
    expect((await auth(request(app).get(`/api/v1/knowledge/${companyItemId}`))).status).toBe(200);
    expect((await auth(request(app).get(`/api/v1/knowledge/${teamItemId}`))).status).toBe(404);
    expect((await auth(request(app).get(`/api/v1/knowledge/${privateItemId}`))).status).toBe(404);
  });
});

describe("knowledge visibility — with actor header", () => {
  it("a team member sees their team's item; a non-member does not", async () => {
    const asMemberA = await auth(request(app).get(`/api/v1/knowledge/${teamItemId}`)).set("X-Actor-User-Id", memberAId);
    expect(asMemberA.status).toBe(200);

    const asMemberB = await auth(request(app).get(`/api/v1/knowledge/${teamItemId}`)).set("X-Actor-User-Id", memberBId);
    expect(asMemberB.status).toBe(404);
  });

  it("only the private owner can see a private item", async () => {
    const asOwner = await auth(request(app).get(`/api/v1/knowledge/${privateItemId}`)).set("X-Actor-User-Id", privateOwnerId);
    expect(asOwner.status).toBe(200);

    const asOther = await auth(request(app).get(`/api/v1/knowledge/${privateItemId}`)).set("X-Actor-User-Id", memberAId);
    expect(asOther.status).toBe(404);
  });

  it("the list reflects the actor's team membership", async () => {
    const res = await auth(request(app).get("/api/v1/knowledge")).set("X-Actor-User-Id", memberAId);
    expect(res.status).toBe(200);
    const ids = (res.body as Array<{ id: string }>).map((i) => i.id);
    expect(ids).toContain(companyItemId);
    expect(ids).toContain(teamItemId);
    expect(ids).not.toContain(privateItemId);
  });

  it("rejects an actor header naming a user outside the company (400)", async () => {
    const res = await auth(request(app).get("/api/v1/knowledge")).set("X-Actor-User-Id", otherUserId);
    expect(res.status).toBe(400);
  });
});

describe("knowledge visibility — cross-company isolation", () => {
  it("never exposes another company's item, even with no scope restriction", async () => {
    const single = await auth(request(app).get(`/api/v1/knowledge/${otherItemId}`));
    expect(single.status).toBe(404);

    const list = await auth(request(app).get("/api/v1/knowledge"));
    const ids = (list.body as Array<{ id: string }>).map((i) => i.id);
    expect(ids).not.toContain(otherItemId);
  });
});
