import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import "dotenv/config";

/**
 * Reuse one pool across Next.js hot reloads and serverless invocations.
 * With a serverless host, use a pooled connection string (Neon/Supabase
 * pooler) and keep DB_POOL_MAX small.
 */
const globalForDb = globalThis as unknown as { __dbPool?: Pool };

const max = Number(process.env.DB_POOL_MAX ?? 5);

function createPool() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number.isFinite(max) && max > 0 ? max : 5,
    ssl:
      process.env.DATABASE_SSL === "true"
        ? { rejectUnauthorized: false }
        : undefined,
  });

  pool.on("error", (error) => {
    console.error("Unexpected database pool error:", error);
  });

  return pool;
}

const pool = globalForDb.__dbPool ?? createPool();
globalForDb.__dbPool = pool;

export const db = drizzle({ client: pool });
