/**
 * Tests for Redis Configuration Module
 */

import {
  REDIS_CONFIG,
  getNamespaceConfig,
  getRateLimitConfig,
  getIdempotencyTtl,
  validateRedisEnv,
  isRedisAvailable,
} from '../../../../lib/redis/config';

describe('Redis Config', () => {
  describe('REDIS_CONFIG', () => {
    it('has correct default structure', () => {
      expect(REDIS_CONFIG).toMatchObject({
        enabled: expect.any(Boolean),
        keyPrefix: expect.stringMatching(/^benchbot:/),
        defaultTtl: expect.any(Number),
        env: expect.any(String),
        namespaces: expect.any(Object),
        rateLimits: expect.any(Object),
        idempotencyTtls: expect.any(Object),
        logging: expect.any(Object),
      });
    });

    it('has all required namespaces', () => {
      const requiredNamespaces = [
        'dashboard',
        'goals',
        'alerts',
        'recommendations',
        'forecast',
        'benchmark',
      ];

      requiredNamespaces.forEach((ns) => {
        expect(REDIS_CONFIG.namespaces).toHaveProperty(ns);
        expect(REDIS_CONFIG.namespaces[ns]).toMatchObject({
          ttl: expect.any(Number),
          description: expect.any(String),
        });
      });
    });

    it('has correct TTL ordering (faster-changing data has shorter TTL)', () => {
      const { namespaces } = REDIS_CONFIG;

      // Dashboard should have shorter TTL than forecast
      expect(namespaces.dashboard.ttl).toBeLessThan(namespaces.forecast.ttl);

      // Alerts should have shorter TTL than benchmark
      expect(namespaces.alerts.ttl).toBeLessThan(namespaces.benchmark.ttl);
    });
  });

  describe('getNamespaceConfig', () => {
    it('returns correct config for known namespace', () => {
      const config = getNamespaceConfig('dashboard');
      expect(config.ttl).toBe(30);
      expect(config.description).toBeTruthy();
    });

    it('returns default config for unknown namespace', () => {
      const config = getNamespaceConfig('unknown_namespace');
      expect(config.ttl).toBe(REDIS_CONFIG.defaultTtl);
      expect(config.description).toBe('Default namespace');
    });
  });

  describe('getRateLimitConfig', () => {
    it('returns config for exact endpoint match', () => {
      const config = getRateLimitConfig('api/ai');
      expect(config).toEqual({
        limit: 10,
        windowSec: 60,
      });
    });

    it('returns config for prefix match', () => {
      const config = getRateLimitConfig('api/ai/ask-analyst');
      expect(config).toEqual({
        limit: 10,
        windowSec: 60,
      });
    });

    it('returns null for unmatched endpoint', () => {
      const config = getRateLimitConfig('api/unknown');
      expect(config).toBeNull();
    });
  });

  describe('getIdempotencyTtl', () => {
    it('returns TTL for exact endpoint match', () => {
      const ttl = getIdempotencyTtl('api/ai/ask-analyst');
      expect(ttl).toBe(30 * 60); // 30 minutes
    });

    it('returns TTL for prefix match', () => {
      const ttl = getIdempotencyTtl('api/export/pdf');
      expect(ttl).toBe(60 * 60); // 60 minutes
    });

    it('returns null for unmatched endpoint', () => {
      const ttl = getIdempotencyTtl('api/unknown');
      expect(ttl).toBeNull();
    });
  });

  describe('validateRedisEnv', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      jest.resetModules();
      process.env = { ...originalEnv };
    });

    afterAll(() => {
      process.env = originalEnv;
    });

    it('returns empty array when Redis is disabled', () => {
      // REDIS_CONFIG.enabled is determined at module load time
      // With default env, it should be disabled
      const missing = validateRedisEnv();

      // If Redis is disabled, no validation needed
      if (!REDIS_CONFIG.enabled) {
        expect(missing).toEqual([]);
      }
    });

    it('returns missing variables when Redis is enabled but not configured', () => {
      // This test verifies the logic - actual values depend on env
      const missing = validateRedisEnv();

      if (REDIS_CONFIG.enabled) {
        if (!process.env.KV_REST_API_URL) {
          expect(missing).toContain('KV_REST_API_URL');
        }
        if (!process.env.KV_REST_API_TOKEN) {
          expect(missing).toContain('KV_REST_API_TOKEN');
        }
      }
    });
  });

  describe('isRedisAvailable', () => {
    it('returns false when Redis is disabled', () => {
      if (!REDIS_CONFIG.enabled) {
        expect(isRedisAvailable()).toBe(false);
      }
    });

    it('returns based on config and env validation', () => {
      const result = isRedisAvailable();
      const missing = validateRedisEnv();

      expect(result).toBe(REDIS_CONFIG.enabled && missing.length === 0);
    });
  });
});
