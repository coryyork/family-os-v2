import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  max: process.env.NODE_ENV === 'production' ? 50 : 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  maxUses: 7500,
  allowExitOnIdle: false
});

// Add error handler for the pool
pool.on('error', (err) => {
  console.error('Database pool error:', err);
});

// Allow tests (and any other tooling) to scope every pooled connection to an
// isolated schema by setting DB_SEARCH_PATH. This is how the automated test
// runner keeps test data off the shared dev schemas.
if (process.env.DB_SEARCH_PATH) {
  const searchPath = process.env.DB_SEARCH_PATH;
  pool.on('connect', (client) => {
    client.query(`SET search_path TO ${searchPath}`).catch((err) => {
      console.error(`Failed to apply DB_SEARCH_PATH=${searchPath}:`, err);
    });
  });
}

export const db = drizzle({ client: pool, schema });