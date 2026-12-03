import { newDb, DataType } from "pg-mem";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { setPool } from "../../server/db";

let current: { end: () => Promise<void> } | undefined;

/**
 * A clean database with the real schema (the app's own connectDB() applies it on first request).
 *  - TEST_DATABASE_URL set  -> a REAL PostgreSQL server (schema wiped between tests)
 *  - otherwise              -> an in-memory PostgreSQL engine (pg-mem), no setup needed
 */
export async function freshDb() {
  await current?.end().catch(() => {});
  if (process.env.TEST_DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 4 });
    await pool.query("drop schema public cascade; create schema public;");
    current = pool; setPool(pool); return pool;
  }
  const db = newDb();
  db.public.registerFunction({ name: "gen_random_uuid", returns: DataType.uuid, implementation: randomUUID, impure: true });
  const pool = new (db.adapters.createPg().Pool)();
  current = pool; setPool(pool); return pool;
}
export const closeDb = async () => { await current?.end().catch(() => {}); current = undefined; };
