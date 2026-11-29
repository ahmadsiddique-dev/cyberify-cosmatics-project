import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import "dotenv/config";

const useSsl = process.env.DATABASE_SSL === "true";
const max = Number(process.env.DB_POOL_MAX ?? 10);

export const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number.isFinite(max) && max > 0 ? max : 10,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});

pool.on("error", (error) => {
    console.error("Unexpected database pool error:", error);
});

export const db = drizzle({ client: pool });

export async function closePool() {
    await pool.end();
}
