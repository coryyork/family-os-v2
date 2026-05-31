---
name: tsc errors vs runtime build
description: Why `npx tsc --noEmit` reports many errors that don't block the app
---

Running `npx tsc --noEmit` (a.k.a. `npm run check`) reports a large number of
pre-existing type errors in this repo (hundreds), concentrated in the big detail
pages (`goal-details-page.tsx`, `issue-details-page.tsx`, `todo-details-page.tsx`)
and some server files.

**Why:** The app does NOT type-check as part of running or building. Dev runs via
`tsx server/index.ts` and the client via Vite, and the production build uses
`vite build` + `esbuild` — none of these type-check. So type errors accumulate
without breaking the running app or tests.

**How to apply:** When verifying a change with `tsc`, do not treat the total error
count as a regression signal. Instead, grep the tsc output for the specific files
you touched and confirm your changes added no NEW errors. Trust HMR success, a
clean server start, and `npm test` (vitest) for whether the app actually works.
