/**
 * Redis Key Generation Utilities
 *
 * Provides consistent key generation following the pattern:
 * benchbot:{env}:{orgId}:{namespace}:{version}:cv={cacheVersion}:{hash}
 *
 * Key structure:
 * - benchbot: Application prefix
 * - env: Environment (development, production, etc.)
 * - orgId: Organization ID for tenant isolation
 * - namespace: Logical grouping (dashboard, forecast, etc.)
 * - version: Schema version for the data type
 * - cv: Cache version (bumped on mutations to invalidate)
 * - hash: Content hash of the request parameters
 */

import * as crypto from 'crypto';
import { REDIS_CONFIG } from './config';

// ============================================================================
// Types
// ============================================================================

export interface KeyParts {
  orgId: string;
  namespace: string;
  version?: string;
  cacheVersion?: number;
  hash?: string;
}

export interface BuildKeyOptions {
  /** Organization ID */
  orgId: string;
  /** Namespace (e.g., 'dashboard', 'forecast') */
  namespace: string;
  /** Schema version for this key type (default: 'v1') */
  version?: string;
  /** Cache version for invalidation (optional) */
  cacheVersion?: number;
  /** Parameters to hash for uniqueness */
  params?: Record<string, unknown>;
}

// ============================================================================
// Hash Functions
// ============================================================================

/**
 * Create a stable hash of parameters for cache keying.
 * Uses deterministic JSON serialization with sorted keys.
 */
export function stableHash(params: Record<string, unknown>): string {
  const json = stableStringify(params);
  return crypto.createHash('sha256').update(json).digest('hex').slice(0, 16);
}

/**
 * Deterministic JSON stringify with sorted keys.
 * Ensures identical objects produce identical hashes.
 */
function stableStringify(obj: unknown): string {
  if (obj === null || obj === undefined) {
    return 'null';
  }

  if (typeof obj !== 'object') {
    return JSON.stringify(obj);
  }

  if (Array.isArray(obj)) {
    return '[' + obj.map(stableStringify).join(',') + ']';
  }

  const keys = Object.keys(obj as Record<string, unknown>).sort();
  const pairs = keys.map((key) => {
    const value = (obj as Record<string, unknown>)[key];
    return `${JSON.stringify(key)}:${stableStringify(value)}`;
  });

  return '{' + pairs.join(',') + '}';
}

// ============================================================================
// Key Building
// ============================================================================

/**
 * Build a fully-qualified Redis key
 *
 * Format: benchbot:{env}:{orgId}:{namespace}:{version}[:cv={cacheVersion}][:hash]
 *
 * @example
 * buildKey({
 *   orgId: 'org_123',
 *   namespace: 'dashboard',
 *   version: 'v1',
 *   cacheVersion: 5,
 *   params: { metric: 'roas', period: '30d' }
 * })
 * // => 'benchbot:production:org_123:dashboard:v1:cv=5:a1b2c3d4e5f6g7h8'
 */
export function buildKey(options: BuildKeyOptions): string {
  const { orgId, namespace, version = 'v1', cacheVersion, params } = options;

  const parts = [
    REDIS_CONFIG.keyPrefix, // benchbot:{env}
    orgId,
    namespace,
    version,
  ];

  // Add cache version if provided
  if (cacheVersion !== undefined) {
    parts.push(`cv=${cacheVersion}`);
  }

  // Add parameter hash if provided
  if (params && Object.keys(params).length > 0) {
    parts.push(stableHash(params));
  }

  return parts.join(':');
}

/**
 * Build a key for rate limiting
 *
 * Format: benchbot:{env}:ratelimit:{userId}:{endpoint}
 */
export function buildRateLimitKey(userId: string, endpoint: string): string {
  return `${REDIS_CONFIG.keyPrefix}:ratelimit:${userId}:${normalizeEndpoint(endpoint)}`;
}

/**
 * Build a key for idempotency tracking
 *
 * Format: benchbot:{env}:idempotency:{requestHash}
 */
export function buildIdempotencyKey(requestHash: string): string {
  return `${REDIS_CONFIG.keyPrefix}:idempotency:${requestHash}`;
}

/**
 * Build a key for distributed locks
 *
 * Format: benchbot:{env}:lock:{resource}
 */
export function buildLockKey(resource: string): string {
  return `${REDIS_CONFIG.keyPrefix}:lock:${resource}`;
}

/**
 * Build a key for cache version tracking
 *
 * Format: benchbot:{env}:{orgId}:cache_version
 */
export function buildCacheVersionKey(orgId: string): string {
  return `${REDIS_CONFIG.keyPrefix}:${orgId}:cache_version`;
}

// ============================================================================
// Key Parsing
// ============================================================================

/**
 * Parse a key into its component parts
 *
 * @returns Parsed parts, or null if invalid format
 */
export function parseKey(key: string): KeyParts | null {
  const parts = key.split(':');

  // Minimum: benchbot:{env}:{orgId}:{namespace}
  if (parts.length < 4) {
    return null;
  }

  // Verify prefix
  const prefix = `${parts[0]}:${parts[1]}`;
  if (prefix !== REDIS_CONFIG.keyPrefix) {
    return null;
  }

  const result: KeyParts = {
    orgId: parts[2],
    namespace: parts[3],
  };

  // Parse remaining parts
  for (let i = 4; i < parts.length; i++) {
    const part = parts[i];

    if (part.startsWith('cv=')) {
      result.cacheVersion = parseInt(part.slice(3), 10);
    } else if (part.startsWith('v') && /^v\d+$/.test(part)) {
      result.version = part;
    } else if (/^[a-f0-9]{16}$/.test(part)) {
      result.hash = part;
    }
  }

  return result;
}

// ============================================================================
// Key Pattern Matching
// ============================================================================

/**
 * Create a pattern for matching keys (for scanning/debugging)
 *
 * @example
 * buildPattern({ orgId: 'org_123', namespace: 'dashboard' })
 * // => 'benchbot:production:org_123:dashboard:*'
 */
export function buildPattern(options: Partial<BuildKeyOptions>): string {
  const parts: string[] = [REDIS_CONFIG.keyPrefix];

  if (options.orgId) {
    parts.push(options.orgId);
    if (options.namespace) {
      parts.push(options.namespace);
      if (options.version) {
        parts.push(options.version);
      } else {
        parts.push('*');
      }
    } else {
      parts.push('*');
    }
  } else {
    parts.push('*');
  }

  return parts.join(':');
}

// ============================================================================
// Utilities
// ============================================================================

/**
 * Normalize an endpoint path for use in keys
 * Removes leading slashes and replaces remaining slashes with underscores
 */
function normalizeEndpoint(endpoint: string): string {
  return endpoint.replace(/^\/+/, '').replace(/\//g, '_');
}

/**
 * Generate a request hash for idempotency
 *
 * Combines method, path, and body into a unique hash
 */
export function hashRequest(
  method: string,
  path: string,
  body?: Record<string, unknown>
): string {
  const payload = {
    method: method.toUpperCase(),
    path: normalizeEndpoint(path),
    body: body || {},
  };
  return stableHash(payload);
}

/**
 * Shorten a key for logging (removes hash, truncates orgId)
 */
export function shortKey(key: string): string {
  const parsed = parseKey(key);
  if (!parsed) return key;

  const orgShort = parsed.orgId.slice(0, 8);
  const parts = [orgShort, parsed.namespace];

  if (parsed.cacheVersion !== undefined) {
    parts.push(`cv=${parsed.cacheVersion}`);
  }
  if (parsed.hash) {
    parts.push(parsed.hash.slice(0, 6));
  }

  return parts.join('/');
}

const keysApi = {
  buildKey,
  buildRateLimitKey,
  buildIdempotencyKey,
  buildLockKey,
  buildCacheVersionKey,
  parseKey,
  buildPattern,
  stableHash,
  hashRequest,
  shortKey,
};

export default keysApi;
