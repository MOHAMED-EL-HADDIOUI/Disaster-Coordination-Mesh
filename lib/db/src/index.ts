import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const isProduction = process.env.NODE_ENV === "production";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isProduction ? { rejectUnauthorized: true } : false,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  // Least-privilege: the pool should use an app-scoped role, not superuser.
  // Create via: CREATE ROLE app_user WITH LOGIN PASSWORD '<from Vault>';
  // GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
});

pool.on("error", (err) => {
  // Prevent unhandled pool errors from crashing without logging
  console.error("[db] pool error", err);
});

export const db = drizzle(pool, { schema });

export * from "./schema";
