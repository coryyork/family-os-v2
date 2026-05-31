---
name: Vitest harness
description: Non-obvious patterns for the isolated-schema Vitest suites (npm test / scripts/run-tests.sh)
---

The suites in `tests/` run against a disposable Postgres schema cloned from `public` by `scripts/run-tests.sh`. Use `tests/helpers/build-test-app.ts` (`buildTestApp`) to get an Express app + server, and supertest agents for authed flows.

## Time-dependent logic: fake only Date, not all timers
**Rule:** when testing schedulers/eligibility that read `new Date()` (e.g. `server/daily-pulse-reminder-scheduler.ts`), use `vi.useFakeTimers({ toFake: ["Date"] })` + `vi.setSystemTime(...)`, then `vi.useRealTimers()` after.
**Why:** faking *all* timers stalls the Neon serverless driver (it relies on real setTimeout/fetch timeouts) and the DB query hangs. `date-fns-tz formatInTimeZone` honors the faked Date, so timezone math stays deterministic.
**How to apply:** pick a UTC instant whose local time you know — e.g. `2024-01-08T13:00:00Z` is 08:00 EST Monday (workday, reminder hour) and 05:00 PST; `2024-01-13T13:00:00Z` is a Saturday.

## Assert by id, never by total count
**Why:** all suites share ONE disposable schema and run sequentially (`fileParallelism: false`); best-effort cleanup can leave rows behind. Queries that scan whole tables (e.g. all users with email notifications enabled) may see other suites' rows.
**How to apply:** assert `set.has(myUserId)` / `ids.toContain(myId)`, not array lengths.

## Cleanup must respect FK order
Activity tables reference their parents: delete `team_activities` (by team_id) and `goal_activities` (by goal_id) BEFORE deleting `teams`/`goals`, or `afterAll` throws a 23503 FK violation. Creating a goal milestone with an assignee writes both kinds of activity rows.

## Gotchas observed
- `todos` table has NO `completedAt` column; the milestone-sync route sets `todoUpdates.completedAt` but Drizzle silently drops it. Assert on `status === "completed"` only.
- v1 API keys (`server/api-v1-routes.ts`): hash is `sha256(fullKey)` hex; seed directly into `api_keys` with `keyHash`/`keyPrefix`/`permissions` to avoid the session-authed create endpoint.
