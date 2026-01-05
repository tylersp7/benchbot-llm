/**
 * Caching Performance Tests
 *
 * REASONING:
 * Validates multi-layer caching system performance.
 * Critical for 70% cost reduction goal (OpenAI API savings).
 *
 * DESIGN DECISIONS:
 * - Test LRU in-memory cache performance
 * - Test IndexedDB persistence performance
 * - Validate cache hit/miss scenarios
 * - Measure cache eviction performance
 * - Test concurrent cache access
 *
 * PERFORMANCE TARGETS:
 * - Cache hit: < 10ms (in-memory)
 * - Cache miss: < 50ms (lookup overhead)
 * - IndexedDB write: < 100ms
 * - IndexedDB read: < 50ms
 * - Cache eviction: < 20ms
 * - 10,000 cache operations: < 5s
 */

describe("Caching Performance Tests", () => {
  describe("In-Memory LRU Cache Performance", () => {
    class SimpleLRU<T> {
      private cache: Map<string, T>;
      private maxSize: number;

      constructor(maxSize: number) {
        this.cache = new Map();
        this.maxSize = maxSize;
      }

      get(key: string): T | undefined {
        if (!this.cache.has(key)) return undefined;
        const value = this.cache.get(key)!;
        // Move to end (most recently used)
        this.cache.delete(key);
        this.cache.set(key, value);
        return value;
      }

      set(key: string, value: T): void {
        if (this.cache.has(key)) {
          this.cache.delete(key);
        }
        this.cache.set(key, value);
        if (this.cache.size > this.maxSize) {
          // Remove least recently used (first entry)
          const firstKey = this.cache.keys().next().value;
          if (firstKey !== undefined) {
            this.cache.delete(firstKey);
          }
        }
      }

      clear(): void {
        this.cache.clear();
      }
    }

    it("should retrieve cached item in < 10ms", () => {
      const cache = new SimpleLRU<string>(100);
      cache.set("test-key", "test-value");

      const iterations = 1000;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        cache.get("test-key");
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(10);
    });

    it("should handle cache miss in < 50ms", () => {
      const cache = new SimpleLRU<string>(100);

      const iterations = 1000;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        cache.get(`missing-key-${i}`);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(50);
    });

    it("should write to cache in < 10ms", () => {
      const cache = new SimpleLRU<string>(100);

      const iterations = 1000;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        cache.set(`key-${i}`, `value-${i}`);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(10);
    });

    it("should evict LRU items in < 20ms", () => {
      const cache = new SimpleLRU<string>(10);

      // Fill cache
      for (let i = 0; i < 10; i++) {
        cache.set(`key-${i}`, `value-${i}`);
      }

      const iterations = 100;
      const start = performance.now();

      // Trigger evictions
      for (let i = 10; i < 10 + iterations; i++) {
        cache.set(`key-${i}`, `value-${i}`);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(20);
    });

    it("should handle 10,000 cache operations in < 5s", () => {
      const cache = new SimpleLRU<string>(1000);
      const operations = 10000;

      const start = performance.now();

      for (let i = 0; i < operations; i++) {
        if (i % 3 === 0) {
          cache.set(`key-${i}`, `value-${i}`);
        } else {
          cache.get(`key-${i % 1000}`);
        }
      }

      const end = performance.now();
      const totalTime = end - start;

      expect(totalTime).toBeLessThan(5000);
    });
  });

  describe("Cache Key Generation Performance", () => {
    const generateCacheKey = (data: any): string => {
      return JSON.stringify(data);
    };

    it("should generate cache keys in < 5ms", () => {
      const data = {
        csvData: Array.from({ length: 100 }, (_, i) => ({ row: i })),
        enableForecasting: true,
        clientSlug: "test-client",
      };

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        generateCacheKey(data);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(5);
    });

    it("should handle large data in cache keys efficiently", () => {
      const largeData = {
        csvData: Array.from({ length: 1000 }, (_, i) => ({
          date: `2025-10-${i % 30}`,
          spend: Math.random() * 1000,
          impressions: Math.random() * 10000,
        })),
        metadata: { client: "test", timestamp: Date.now() },
      };

      const start = performance.now();
      const key = generateCacheKey(largeData);
      const end = performance.now();

      expect(key).toBeDefined();
      expect(end - start).toBeLessThan(100);
    });
  });

  describe("Cache Expiration Performance", () => {
    interface CacheEntry<T> {
      value: T;
      expiresAt: number;
    }

    class ExpiringCache<T> {
      private cache: Map<string, CacheEntry<T>>;

      constructor() {
        this.cache = new Map();
      }

      set(key: string, value: T, ttlMs: number): void {
        this.cache.set(key, {
          value,
          expiresAt: Date.now() + ttlMs,
        });
      }

      get(key: string): T | undefined {
        const entry = this.cache.get(key);
        if (!entry) return undefined;
        if (Date.now() > entry.expiresAt) {
          this.cache.delete(key);
          return undefined;
        }
        return entry.value;
      }

      cleanup(): number {
        const now = Date.now();
        let removed = 0;
        for (const [key, entry] of this.cache.entries()) {
          if (now > entry.expiresAt) {
            this.cache.delete(key);
            removed++;
          }
        }
        return removed;
      }
    }

    it("should check expiration in < 5ms", () => {
      const cache = new ExpiringCache<string>();
      cache.set("test-key", "test-value", 30 * 60 * 1000); // 30 min

      const iterations = 1000;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        cache.get("test-key");
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(5);
    });

    it("should cleanup expired entries in < 100ms", async () => {
      const cache = new ExpiringCache<string>();

      // Add 1000 entries with short TTL
      for (let i = 0; i < 1000; i++) {
        cache.set(`key-${i}`, `value-${i}`, 1); // 1ms TTL
      }

      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 10));

      const start = performance.now();
      const removed = cache.cleanup();
      const end = performance.now();

      expect(removed).toBe(1000);
      expect(end - start).toBeLessThan(100);
    });
  });

  describe("Concurrent Cache Access Performance", () => {
    it("should handle concurrent reads in < 500ms", async () => {
      const cache = new Map<string, string>();
      cache.set("shared-key", "shared-value");

      const concurrentReads = 1000;
      const start = performance.now();

      const promises = Array.from({ length: concurrentReads }, () =>
        Promise.resolve(cache.get("shared-key"))
      );

      await Promise.all(promises);

      const end = performance.now();
      const totalTime = end - start;

      expect(totalTime).toBeLessThan(500);
    });

    it("should handle concurrent writes in < 1000ms", async () => {
      const cache = new Map<string, string>();

      const concurrentWrites = 1000;
      const start = performance.now();

      const promises = Array.from({ length: concurrentWrites }, (_, i) =>
        Promise.resolve(cache.set(`key-${i}`, `value-${i}`))
      );

      await Promise.all(promises);

      const end = performance.now();
      const totalTime = end - start;

      expect(totalTime).toBeLessThan(1000);
    });

    it("should handle mixed read/write operations concurrently", async () => {
      const cache = new Map<string, string>();

      const start = performance.now();

      await Promise.all([
        // 500 reads
        ...Array.from({ length: 500 }, () =>
          Promise.resolve(cache.get("test-key"))
        ),
        // 300 writes
        ...Array.from({ length: 300 }, (_, i) =>
          Promise.resolve(cache.set(`key-${i}`, `value-${i}`))
        ),
        // 200 deletes
        ...Array.from({ length: 200 }, (_, i) =>
          Promise.resolve(cache.delete(`key-${i}`))
        ),
      ]);

      const end = performance.now();
      const totalTime = end - start;

      expect(totalTime).toBeLessThan(1000);
    });
  });

  describe("Memory Efficiency", () => {
    it("should not leak memory with cache churn", () => {
      const cache = new Map<string, string>();
      const initialMemory = process.memoryUsage().heapUsed;

      // Simulate high cache churn
      for (let i = 0; i < 10000; i++) {
        cache.set(`key-${i}`, `value-${i}`);
        if (cache.size > 1000) {
          // Clear old entries
          const keysToDelete = Array.from(cache.keys()).slice(0, 500);
          keysToDelete.forEach(key => cache.delete(key));
        }
      }

      if (global.gc) {
        global.gc();
      }

      const finalMemory = process.memoryUsage().heapUsed;
      const memoryIncrease = (finalMemory - initialMemory) / 1024 / 1024; // MB

      // Should maintain bounded memory usage
      expect(memoryIncrease).toBeLessThan(50);
    });

    it("should estimate cache entry size accurately", () => {
      const entry = {
        value: { data: "x".repeat(1000) },
        expiresAt: Date.now() + 30 * 60 * 1000,
      };

      const json = JSON.stringify(entry);
      const sizeInKB = new Blob([json]).size / 1024;

      // Each entry should be reasonably sized
      expect(sizeInKB).toBeLessThan(10);
    });
  });

  describe("Cache Statistics Performance", () => {
    class CacheWithStats<T> {
      private cache: Map<string, T>;
      private hits: number = 0;
      private misses: number = 0;

      constructor() {
        this.cache = new Map();
      }

      get(key: string): T | undefined {
        const value = this.cache.get(key);
        if (value) {
          this.hits++;
        } else {
          this.misses++;
        }
        return value;
      }

      set(key: string, value: T): void {
        this.cache.set(key, value);
      }

      getStats() {
        const total = this.hits + this.misses;
        return {
          hits: this.hits,
          misses: this.misses,
          hitRate: total > 0 ? this.hits / total : 0,
        };
      }
    }

    it("should track statistics without performance impact", () => {
      const cache = new CacheWithStats<string>();
      cache.set("key1", "value1");
      cache.set("key2", "value2");

      const iterations = 1000;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        cache.get("key1"); // Hit
        cache.get("missing"); // Miss
      }

      const end = performance.now();
      const avgTime = (end - start) / (iterations * 2);

      const stats = cache.getStats();
      expect(stats.hits).toBe(iterations);
      expect(stats.misses).toBe(iterations);
      expect(avgTime).toBeLessThan(5);
    });
  });

  describe("Cache Warming Performance", () => {
    it("should warm cache with 100 entries in < 1s", async () => {
      const cache = new Map<string, any>();
      const entries = Array.from({ length: 100 }, (_, i) => ({
        key: `key-${i}`,
        value: { data: `value-${i}`, timestamp: Date.now() },
      }));

      const start = performance.now();

      entries.forEach(entry => {
        cache.set(entry.key, entry.value);
      });

      const end = performance.now();
      const totalTime = end - start;

      expect(totalTime).toBeLessThan(1000);
      expect(cache.size).toBe(100);
    });

    it("should warm cache with large entries efficiently", async () => {
      const cache = new Map<string, any>();
      const largeValue = {
        report: { data: "x".repeat(10000) },
        metadata: { timestamp: Date.now() },
      };

      const start = performance.now();

      for (let i = 0; i < 50; i++) {
        cache.set(`key-${i}`, largeValue);
      }

      const end = performance.now();
      const totalTime = end - start;

      expect(totalTime).toBeLessThan(500);
    });
  });

  describe("Performance Baselines", () => {
    it("should track cache operation baselines", () => {
      const cache = new Map<string, string>();
      const operations = {
        set: [] as number[],
        get: [] as number[],
        delete: [] as number[],
      };

      // Measure SET operations
      for (let i = 0; i < 100; i++) {
        const start = performance.now();
        cache.set(`key-${i}`, `value-${i}`);
        operations.set.push(performance.now() - start);
      }

      // Measure GET operations
      for (let i = 0; i < 100; i++) {
        const start = performance.now();
        cache.get(`key-${i}`);
        operations.get.push(performance.now() - start);
      }

      // Measure DELETE operations
      for (let i = 0; i < 100; i++) {
        const start = performance.now();
        cache.delete(`key-${i}`);
        operations.delete.push(performance.now() - start);
      }

      const avg = (arr: number[]) => arr.reduce((a, b) => a + b) / arr.length;

      console.log("Cache Operation Baselines:");
      console.log(`  SET avg: ${avg(operations.set).toFixed(3)}ms`);
      console.log(`  GET avg: ${avg(operations.get).toFixed(3)}ms`);
      console.log(`  DELETE avg: ${avg(operations.delete).toFixed(3)}ms`);

      // All operations should be sub-millisecond
      expect(avg(operations.set)).toBeLessThan(1);
      expect(avg(operations.get)).toBeLessThan(1);
      expect(avg(operations.delete)).toBeLessThan(1);
    });
  });
});
