// Must be imported before any module that reads these env vars (server/auth.ts).
// Supertest talks plain HTTP, so `cookie.secure: true` would silently drop the
// session cookie and every authed request returns 401. Force a vanilla
// development session config for the duration of the test process.
delete process.env.REPLIT_DEV_DOMAIN;
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-session-secret";
