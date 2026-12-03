import pg from "pg";
import { SCHEMA } from "./schema.js";

// bigint (int8) comes back as a string by default; paise stay far below 2^53, so a plain number is exact.
pg.types.setTypeParser(20, (v: string) => Number(v));

export type Queryable = { query: (text: string, params?: any[]) => Promise<pg.QueryResult<any>> };
let pool: pg.Pool | undefined;
let ready: Promise<void> | undefined;

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/**
 * TLS for hosted Postgres (Aiven, Neon, Supabase, Vercel). node-postgres turns `sslmode=require` in a URL into strict
 * certificate checking, which fails on providers that use their own CA (Aiven), so we remove sslmode from the URL and set TLS ourselves:
 *   - DATABASE_CA_CERT set  -> full verification against that CA (recommended; Aiven shows it as "CA certificate")
 *   - otherwise             -> encrypted connection without CA verification
 *   - local host or PGSSL=disable -> no TLS
 */
function sslFor(host: string, env: NodeJS.ProcessEnv): pg.PoolConfig["ssl"] {
  if (LOCAL.test(host) || env.PGSSL === "disable") return false;
  const ca = env.DATABASE_CA_CERT;
  return ca ? { ca: ca.replace(/\\n/g, "\n"), rejectUnauthorized: true } : { rejectUnauthorized: false };
}

/** Either DATABASE_URL (postgres://user:pass@host:port/db?sslmode=require) or the separate PGHOST / PGPORT / PGDATABASE / PGUSER / PGPASSWORD. */
export function poolConfig(env: NodeJS.ProcessEnv = process.env): pg.PoolConfig {
  const base = { max: 3, connectionTimeoutMillis: 8000, idleTimeoutMillis: 10000 };
  if (env.DATABASE_URL) {
    const u = new URL(env.DATABASE_URL);
    u.searchParams.delete("sslmode"); u.searchParams.delete("ssl");
    return { ...base, connectionString: u.toString(), ssl: sslFor(u.hostname, env) };
  }
  if (env.PGHOST) {
    return { ...base, host: env.PGHOST, port: Number(env.PGPORT || 5432), database: env.PGDATABASE || "postgres", user: env.PGUSER, password: env.PGPASSWORD, ssl: sslFor(env.PGHOST, env) };
  }
  throw new Error("Set DATABASE_URL (or PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD)");
}

export function getPool(): pg.Pool {
  if (!pool) pool = new pg.Pool(poolConfig());
  return pool;
}
/** Tests inject an in-memory pool here. */
export function setPool(p: any) { pool = p; ready = undefined; }

/** Creates the tables on first use (cached per instance, so a serverless cold start pays this once). */
export async function connectDB() {
  ready ??= (async () => { for (const stmt of SCHEMA) await getPool().query(stmt); })();
  try { await ready; } catch (e) { ready = undefined; throw e; }
}

export const q = (text: string, params: unknown[] = [], c: Queryable = getPool()) => c.query(text, params as any[]);

/** Run several statements atomically. */
export async function tx<T>(fn: (c: Queryable) => Promise<T>): Promise<T> {
  const c = await getPool().connect();
  try { await c.query("begin"); const r = await fn(c); await c.query("commit"); return r; }
  catch (e) { await c.query("rollback").catch(() => {}); throw e; }
  finally { c.release(); }
}
