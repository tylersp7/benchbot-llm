// TEMPORARILY DISABLED: 'server-only' causing runtime errors in Vercel
// import 'server-only';
import { Pool, DatabaseError } from "pg";
import type { PoolClient } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __benchbot_pg_pool: Pool | undefined;
}

/**
 * PostgreSQL error codes for transient errors that should be retried
 *
 * REASONING:
 * These errors are temporary and often resolve on retry:
 * - 40001: Serialization failure (deadlock)
 * - 40P01: Deadlock detected
 * - 08003: Connection does not exist
 * - 08006: Connection failure
 * - 57P03: Cannot connect now (server starting/stopping)
 */
const TRANSIENT_ERROR_CODES = ['40001', '40P01', '08003', '08006', '57P03'];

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

  try {
    const { hostname } = new URL(connectionString);

    if (!hostname || hostname === "base") {
      throw new Error(
        "[BenchBot] Invalid Postgres host 'base'. Update BENCHBOT_DATABASE_URL (or DATABASE_URL/POSTGRES_URL) to the fully qualified hostname from your hosted Postgres provider."
      );
    }
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        "[BenchBot] Invalid Postgres connection string format. Expected e.g. postgres://user:password@host:5432/database."
      );
    }
    throw error;
  }

  return connectionString;
};

/**
 * Create PostgreSQL connection pool optimized for Vercel serverless
 *
 * PERFORMANCE OPTIMIZATION (2025-10-17):
 * - Reduced default max connections from 10 to 5 for serverless
 * - Added connection and statement timeouts to prevent resource exhaustion
 * - Configured for Vercel's auto-scaling environment
 *
 * REASONING:
 * With Vercel auto-scaling, each function instance creates its own pool.
 * 10 concurrent functions × 10 connections = 100 DB connections, which can
 * exhaust database connection limits. Lower pool sizes prevent this issue.
 */
const createPool = (): Pool => {
  const connectionString = resolveConnectionString();
  const normalizePem = (value?: string): string | undefined => {
    if (!value) return undefined;
    return value.includes("\\n") ? value.replace(/\\n/g, "\n") : value;
  };

  const caPem = normalizePem(process.env.SUPABASE_CA_PEM);
  const allowSelfSigned =
    (process.env.BENCHBOT_DB_ALLOW_SELF_SIGNED ?? "false").toLowerCase() === "true";

  if (!caPem && !allowSelfSigned) {
    console.warn(
      "[BenchBot] SUPABASE_CA_PEM not provided; Postgres SSL certificate will be accepted using the default trust store. " +
        "Add the Supabase CA or set BENCHBOT_DB_ALLOW_SELF_SIGNED=true (temporary workaround) if connections fail."
    );
  }

  if (allowSelfSigned) {
    console.warn(
      "[BenchBot] SSL certificate validation disabled for Postgres connections (BENCHBOT_DB_ALLOW_SELF_SIGNED=true). " +
        "Provide SUPABASE_CA_PEM to re-enable verification."
    );
  }

  return new Pool({
    connectionString,
    max: Number(process.env.BENCHBOT_PG_POOL_MAX ?? 5), // OPTIMIZED: Reduced from 10 to 5 for serverless
    idleTimeoutMillis: Number(process.env.BENCHBOT_PG_IDLE_TIMEOUT_MS ?? 30000),
    connectionTimeoutMillis: Number(process.env.BENCHBOT_PG_CONNECTION_TIMEOUT_MS ?? 3000),
    // Note: statement_timeout is set per-query in critical sections
    ssl:
      caPem
        ? { ca: caPem, rejectUnauthorized: true }
        : { rejectUnauthorized: !allowSelfSigned },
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

/**
 * Retry database operations on transient errors
 *
 * PERFORMANCE OPTIMIZATION (2025-10-17):
 * Implements exponential backoff for transient database errors
 *
 * REASONING:
 * Transient errors (deadlocks, connection failures) often resolve on retry.
 * This prevents cascading failures in production environments.
 *
 * @param fn - Function to execute with retry logic
 * @param maxRetries - Maximum number of retry attempts (default: 3)
 * @returns Result of successful function execution
 * @throws Last error if all retries are exhausted or non-transient error occurs
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      const pgError = error as DatabaseError;

      // Retry only on transient errors
      if (pgError.code && TRANSIENT_ERROR_CODES.includes(pgError.code)) {
        if (attempt < maxRetries) {
          // Exponential backoff: 100ms, 200ms, 300ms
          await new Promise(resolve => setTimeout(resolve, attempt * 100));
          continue;
        }
      }

      // Non-transient error or max retries exceeded
      throw error;
    }
  }

  throw lastError;
}

/**
 * Get connection pool health statistics
 *
 * MONITORING (2025-10-17):
 * Provides real-time pool metrics for observability
 *
 * @returns Pool statistics including total, idle, and waiting connection counts
 */
export const getPoolStats = () => {
  const pool = getPool();
  return {
    totalCount: pool.totalCount,      // Total connections in pool
    idleCount: pool.idleCount,        // Available connections
    waitingCount: pool.waitingCount,  // Requests waiting for connection
  };
};
