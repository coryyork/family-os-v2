import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { buildTestApp } from "./helpers/build-test-app";
import { storage } from "../server/storage";
import { db } from "../server/db";
import { sql } from "drizzle-orm";
import { DailyPulseReminderScheduler } from "../server/daily-pulse-reminder-scheduler";

/**
 * Regression coverage for the timezone-aware daily pulse reminder eligibility.
 *
 * A user is due a reminder only when, right now:
 *   - their email notifications are enabled,
 *   - it is 8 AM in their effective (user-or-company) timezone,
 *   - that day is a workday (Mon-Fri),
 *   - and they haven't already been reminded today.
 *
 * Because the logic keys off the real clock and the live user table, we pin the
 * wall clock with fake timers (Date only, so the DB driver's real timers keep
 * working) and assert eligibility against our own users by id — never by total
 * count, since suites share one disposable schema.
 */

const TEST_PREFIX = `pulse-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let companyId: string;
let serverClose: () => Promise<void>;

let nyUserId: string; // America/New_York, email on
let laUserId: string; // America/Los_Angeles, email on
let offUserId: string; // America/New_York, email OFF

// Monday 2024-01-08 13:00 UTC == 08:00 EST (New York) and 05:00 PST (LA).
const MONDAY_8AM_NY = new Date("2024-01-08T13:00:00.000Z");
// Saturday 2024-01-13 13:00 UTC == 08:00 EST but a weekend.
const SATURDAY_8AM_NY = new Date("2024-01-13T13:00:00.000Z");

async function eligibleUserIds(): Promise<Set<string>> {
  const scheduler = new DailyPulseReminderScheduler();
  const users = await (scheduler as any).getUsersForReminders();
  return new Set((users as Array<{ userId: string }>).map((u) => u.userId));
}

beforeAll(async () => {
  const { server } = await buildTestApp();
  serverClose = () => new Promise<void>((resolve) => server.close(() => resolve()));

  const company = await storage.createCompany({ name: `Co ${TEST_PREFIX}`, timezone: "America/New_York" } as any);
  companyId = company.id;

  const makeUser = async (suffix: string, timezone: string, emailNotificationsEnabled: boolean) => {
    const u = await storage.createUser({
      username: `${TEST_PREFIX}-${suffix}@example.com`,
      password: "x",
      name: `${suffix} ${TEST_PREFIX}`,
      role: "team_member",
      companyId,
      timezone,
      emailNotificationsEnabled,
    } as any);
    await storage.addUserToCompany(u.id, companyId, "team_member", false);
    return u.id;
  };

  nyUserId = await makeUser("ny", "America/New_York", true);
  laUserId = await makeUser("la", "America/Los_Angeles", true);
  offUserId = await makeUser("off", "America/New_York", false);
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  try {
    const userIds = [nyUserId, laUserId, offUserId];
    await db.execute(sql`DELETE FROM user_companies WHERE user_id = ANY(${userIds})`);
    await db.execute(sql`DELETE FROM users WHERE id = ANY(${userIds})`);
    await db.execute(sql`DELETE FROM companies WHERE id = ${companyId}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[daily-pulse-reminders] cleanup error:", err);
  }
  await serverClose();
});

describe("daily pulse reminder eligibility", () => {
  it("includes a user when it's 8 AM on a workday in their timezone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY_8AM_NY);

    const ids = await eligibleUserIds();
    expect(ids.has(nyUserId)).toBe(true);
  });

  it("excludes a user whose local time is not 8 AM", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY_8AM_NY); // 5 AM in Los Angeles

    const ids = await eligibleUserIds();
    expect(ids.has(laUserId)).toBe(false);
  });

  it("excludes users with email notifications disabled", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY_8AM_NY);

    const ids = await eligibleUserIds();
    expect(ids.has(offUserId)).toBe(false);
  });

  it("excludes everyone at 8 AM on a weekend", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SATURDAY_8AM_NY);

    const ids = await eligibleUserIds();
    expect(ids.has(nyUserId)).toBe(false);
  });

  it("does not re-send to a user already reminded today (dedup)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY_8AM_NY);

    const scheduler = new DailyPulseReminderScheduler();
    // Pre-mark the NY user as already sent (key is `${userId}-${companyId}`).
    (scheduler as any).sentToday.add(`${nyUserId}-${companyId}`);

    const users = await (scheduler as any).getUsersForReminders();
    const ids = new Set((users as Array<{ userId: string }>).map((u) => u.userId));
    expect(ids.has(nyUserId)).toBe(false);
  });
});
