import type { Pool, PoolClient } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __benchbot_pg_pool: Pool | undefined;
}

const resolveConnectionString = (): string => {
  const connectionString =
    process.env.BENCHBOT_DATABASE_URL ??
    process.env.DATABASE_URL ??
    process.env.POSTGRES_URL;

  if (!connectionString) {
    throw new Error(
      "[BenchBot] Missing Postgres connection string. Set BENCHBOT_DATABASE_URL, DATABASE_URL, or POSTGRES_URL."
    );
  }

  return connectionString;
};

const createPool = (): Pool => {
  // Lazy import to keep bundle size down when not using the DB
  const { Pool } = require("pg") as typeof import("pg");
  const connectionString = resolveConnectionString();

  return new Pool({
    connectionString,
    max: Number(process.env.BENCHBOT_PG_POOL_MAX ?? 10),
    idleTimeoutMillis: Number(process.env.BENCHBOT_PG_IDLE_TIMEOUT_MS ?? 30_000),
  });
};

export const getPool = (): Pool => {
  if (!global.__benchbot_pg_pool) {
    global.__benchbot_pg_pool = createPool();
  }
  return global.__benchbot_pg_pool;
};

export const withPgClient = async <T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> => {
  const pool = getPool();
  const client = await pool.connect();
  try {
    return await callback(client);
  } finally {
    client.release();
  }
};

export const closePool = async (): Promise<void> => {
  if (global.__benchbot_pg_pool) {
    await global.__benchbot_pg_pool.end();
    global.__benchbot_pg_pool = undefined;
  }
};
