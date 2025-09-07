import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

// Environment-aware database configuration
const isDevelopment = process.env.NODE_ENV === 'development';
const isProduction = process.env.NODE_ENV === 'production';

// Determine which database URL to use
const getDatabaseUrl = () => {
  // Production: Use PRODUCTION_DATABASE_URL if available, fallback to DATABASE_URL
  if (isProduction && process.env.PRODUCTION_DATABASE_URL) {
    console.log('🚀 [Database] Using production database');
    return process.env.PRODUCTION_DATABASE_URL;
  }
  
  // Development: Always use DATABASE_URL
  if (isDevelopment && process.env.DATABASE_URL) {
    console.log('🛠️ [Database] Using development database');
    return process.env.DATABASE_URL;
  }
  
  // Fallback to DATABASE_URL
  if (process.env.DATABASE_URL) {
    console.log(`🔗 [Database] Using default database (${process.env.NODE_ENV || 'unknown'} environment)`);
    return process.env.DATABASE_URL;
  }
  
  throw new Error(
    `DATABASE_URL must be set. Current environment: ${process.env.NODE_ENV || 'unknown'}. ` +
    `For production, set PRODUCTION_DATABASE_URL in your deployment secrets.`
  );
};

const databaseUrl = getDatabaseUrl();

export const pool = new Pool({ connectionString: databaseUrl });
export const db = drizzle({ client: pool, schema });