import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Companion regression test for the client-side half of the task #80 fixes.
 * The TeamProvider persists each org's most-recent team selection under a
 * per-company localStorage key so that switching back to an org restores its
 * own selection instead of leaking the previous org's team id.
 *
 * We pin the key scheme and the per-org read/write/migration behaviour here.
 * If anyone ever flattens this back to a single global key, this test fails
 * loudly before the regression ships.
 */

class MemoryStorage {
  store = new Map<string, string>();
  getItem(k: string) {
    return this.store.has(k) ? this.store.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.store.set(k, v);
  }
  removeItem(k: string) {
    this.store.delete(k);
  }
  clear() {
    this.store.clear();
  }
}

beforeEach(() => {
  const mem = new MemoryStorage();
  vi.stubGlobal("localStorage", mem as unknown as Storage);
});

async function loadHelpers() {
  // Imported lazily so the localStorage stub is in place first.
  return await import("../client/src/contexts/team-storage");
}

describe("team-context per-org persistence", () => {
  it("uses a per-company localStorage key, not a single global key", async () => {
    const { perCompanyKey, LEGACY_KEY } = await loadHelpers();
    expect(perCompanyKey("co-a")).toBe("selectedTeamId:co-a");
    expect(perCompanyKey("co-b")).toBe("selectedTeamId:co-b");
    expect(perCompanyKey("co-a")).not.toBe(LEGACY_KEY);
  });

  it("reads each org's selection independently", async () => {
    const { perCompanyKey, readStoredTeamId } = await loadHelpers();
    localStorage.setItem(perCompanyKey("co-a"), "team-a-1");
    localStorage.setItem(perCompanyKey("co-b"), "team-b-7");

    expect(readStoredTeamId("co-a")).toBe("team-a-1");
    expect(readStoredTeamId("co-b")).toBe("team-b-7");
  });

  it("does not leak company A's saved team id when company B has none", async () => {
    const { perCompanyKey, readStoredTeamId } = await loadHelpers();
    localStorage.setItem(perCompanyKey("co-a"), "team-a-1");
    expect(readStoredTeamId("co-b")).toBe("");
  });

  it("migrates the legacy global key onto the active company on first read, only once", async () => {
    const { LEGACY_KEY, perCompanyKey, readStoredTeamId } = await loadHelpers();
    localStorage.setItem(LEGACY_KEY, "legacy-team");

    expect(readStoredTeamId("co-a")).toBe("legacy-team");
    // Legacy key is consumed so it can never leak into a *different* org later.
    expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
    expect(localStorage.getItem(perCompanyKey("co-a"))).toBe("legacy-team");

    // Company B must not inherit A's migrated value.
    expect(readStoredTeamId("co-b")).toBe("");
  });

  it("returns an empty selection when no company is active", async () => {
    const { readStoredTeamId } = await loadHelpers();
    expect(readStoredTeamId(null)).toBe("");
    expect(readStoredTeamId(undefined)).toBe("");
    expect(readStoredTeamId("")).toBe("");
  });
});
