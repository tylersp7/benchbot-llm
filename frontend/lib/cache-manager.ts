/**
 * Advanced Caching Strategy for BenchBot
 *
 * REASONING:
 * Multi-layer caching system to optimize performance across
 * API calls, data processing, and client-side operations.
 *
 * DESIGN DECISIONS:
 * - In-memory cache for hot data
 * - IndexedDB for persistent client storage
 * - Redis-compatible interface for future scaling
 * - TTL-based cache invalidation
 * - LRU eviction for memory management
 */

import { createHash } from "crypto";

// Cache configuration
export const CACHE_CONFIG = {
  // TTL settings (in milliseconds)
  ttl: {
    apiResponse: 5 * 60 * 1000, // 5 minutes for API responses
    reportData: 10 * 60 * 1000, // 10 minutes for generated reports
    csvProcessing: 3 * 60 * 1000, // 3 minutes for CSV processing
    pdfGeneration: 15 * 60 * 1000, // 15 minutes for PDF files
    aiInsights: 30 * 60 * 1000, // 30 minutes for AI-generated content
    staticAssets: 24 * 60 * 60 * 1000, // 24 hours for static assets
    userPreferences: 7 * 24 * 60 * 60 * 1000, // 7 days for user preferences
  },

  // Size limits
  limits: {
    maxMemorySize: 50 * 1024 * 1024, // 50MB max memory cache
    maxEntries: 1000, // Maximum number of cache entries
    maxEntrySize: 5 * 1024 * 1024, // 5MB max per entry
    evictionRatio: 0.2, // Evict 20% when limit reached
  },

  // Cache strategies
  strategies: {
    networkFirst: ["api/health", "api/diagnostics"],
    cacheFirst: ["static", "fonts", "images"],
    staleWhileRevalidate: ["api/generate-report", "api/industry-benchmarks"],
    networkOnly: ["api/send-email", "api/auth"],
  },
};

// Cache entry interface
type CacheMetadata = Record<string, unknown>;

interface CacheEntry<T> {
  key: string;
  value: T;
  timestamp: number;
  ttl: number;
  size: number;
  hits: number;
  lastAccessed: number;
  metadata?: CacheMetadata;
}

// LRU Cache implementation
export class LRUCache<T> {
  private cache: Map<string, CacheEntry<T>> = new Map();
  private accessOrder: Map<string, number> = new Map();
  private currentSize = 0;
  private accessCounter = 0;

  constructor(
    private maxSize: number = CACHE_CONFIG.limits.maxMemorySize,
    private maxEntries: number = CACHE_CONFIG.limits.maxEntries
  ) {}

  /**
   * Get value from cache
   */
  get(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      return null;
    }

    // Check TTL
    if (this.isExpired(entry)) {
      this.delete(key);
      return null;
    }

    // Update access tracking
    entry.hits++;
    entry.lastAccessed = Date.now();
    this.accessOrder.set(key, ++this.accessCounter);

    return entry.value;
  }

  /**
   * Set value in cache
   */
  set(key: string, value: T, ttl?: number, metadata?: CacheMetadata): boolean {
    const size = this.estimateSize(value);

    // Check if entry is too large
    if (size > CACHE_CONFIG.limits.maxEntrySize) {
      if (process.env.NODE_ENV !== "production") {
        // eslint-disable-next-line no-console
        console.warn(`Cache entry too large: ${size} bytes`);
      }
      return false;
    }

    // Evict if necessary
    if (
      this.currentSize + size > this.maxSize ||
      this.cache.size >= this.maxEntries
    ) {
      this.evict();
    }

    // Remove old entry if exists
    if (this.cache.has(key)) {
      this.delete(key);
    }

    // Create new entry
    const entry: CacheEntry<T> = {
      key,
      value,
      timestamp: Date.now(),
      ttl: ttl || CACHE_CONFIG.ttl.apiResponse,
      size,
      hits: 0,
      lastAccessed: Date.now(),
      ...(metadata !== undefined ? { metadata } : {}),
    };

    this.cache.set(key, entry);
    this.accessOrder.set(key, ++this.accessCounter);
    this.currentSize += size;

    return true;
  }

  /**
   * Delete entry from cache
   */
  delete(key: string): boolean {
    const entry = this.cache.get(key);
    if (!entry) return false;

    this.currentSize -= entry.size;
    this.cache.delete(key);
    this.accessOrder.delete(key);

    return true;
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
    this.accessOrder.clear();
    this.currentSize = 0;
    this.accessCounter = 0;
  }

  /**
   * Check if entry is expired
   */
  private isExpired(entry: CacheEntry<T>): boolean {
    return Date.now() - entry.timestamp > entry.ttl;
  }

  /**
   * Estimate size of value in bytes
   */
  private estimateSize(value: unknown): number {
    if (typeof value === "string") {
      return value.length * 2; // UTF-16 encoding
    }

    try {
      return JSON.stringify(value).length * 2;
    } catch {
      return 1024; // Default size for non-serializable objects
    }
  }

  /**
   * Evict least recently used entries
   */
  private evict(): void {
    const targetSize = this.maxSize * (1 - CACHE_CONFIG.limits.evictionRatio);
    const targetEntries =
      this.maxEntries * (1 - CACHE_CONFIG.limits.evictionRatio);

    // Sort entries by access order (LRU)
    const entries = Array.from(this.cache.entries()).sort((a, b) => {
      const aOrder = this.accessOrder.get(a[0]) || 0;
      const bOrder = this.accessOrder.get(b[0]) || 0;
      return aOrder - bOrder;
    });

    // Evict until under limits
    for (const [key] of entries) {
      if (this.currentSize <= targetSize && this.cache.size <= targetEntries) {
        break;
      }
      this.delete(key);
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    let totalHits = 0;
    let expiredCount = 0;

    this.cache.forEach(entry => {
      totalHits += entry.hits;
      if (this.isExpired(entry)) {
        expiredCount++;
      }
    });

    return {
      entries: this.cache.size,
      size: this.currentSize,
      hits: totalHits,
      expired: expiredCount,
      hitRate: this.cache.size > 0 ? totalHits / this.cache.size : 0,
      utilizationPercent: (this.currentSize / this.maxSize) * 100,
    };
  }
}

// Browser-based persistent cache using IndexedDB
export class PersistentCache {
  private dbName = "benchbot-cache";
  private storeName = "cache-store";
  private db: IDBDatabase | null = null;

  /**
   * Initialize IndexedDB
   */
  async init(): Promise<void> {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      return;
    }

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, 1);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = event => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(this.storeName)) {
          const store = db.createObjectStore(this.storeName, {
            keyPath: "key",
          });
          store.createIndex("timestamp", "timestamp", { unique: false });
          store.createIndex("ttl", "ttl", { unique: false });
        }
      };
    });
  }

  /**
   * Get value from persistent cache
   */
  async get<T>(key: string): Promise<T | null> {
    if (!this.db) return null;

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], "readonly");
      const store = transaction.objectStore(this.storeName);
      const request = store.get(key);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const entry = request.result;

        if (!entry) {
          resolve(null);
          return;
        }

        // Check TTL
        if (Date.now() - entry.timestamp > entry.ttl) {
          this.delete(key);
          resolve(null);
          return;
        }

        resolve(entry.value);
      };
    });
  }

  /**
   * Set value in persistent cache
   */
  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], "readwrite");
      const store = transaction.objectStore(this.storeName);

      const entry = {
        key,
        value,
        timestamp: Date.now(),
        ttl: ttl || CACHE_CONFIG.ttl.reportData,
      };

      const request = store.put(entry);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  /**
   * Delete from persistent cache
   */
  async delete(key: string): Promise<void> {
    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], "readwrite");
      const store = transaction.objectStore(this.storeName);
      const request = store.delete(key);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  /**
   * Clear all persistent cache
   */
  async clear(): Promise<void> {
    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], "readwrite");
      const store = transaction.objectStore(this.storeName);
      const request = store.clear();

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  /**
   * Clean up expired entries
   */
  async cleanup(): Promise<number> {
    if (!this.db) return 0;

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], "readwrite");
      const store = transaction.objectStore(this.storeName);
      const request = store.openCursor();

      let deletedCount = 0;
      const now = Date.now();

      request.onerror = () => reject(request.error);
      request.onsuccess = event => {
        const cursor = (event.target as IDBRequest).result;

        if (cursor) {
          const entry = cursor.value;

          if (now - entry.timestamp > entry.ttl) {
            cursor.delete();
            deletedCount++;
          }

          cursor.continue();
        } else {
          resolve(deletedCount);
        }
      };
    });
  }
}

// Cache key generator
export class CacheKeyGenerator {
  /**
   * Generate cache key for API requests
   */
  static forAPIRequest(
    endpoint: string,
    params?: Record<string, unknown>
  ): string {
    const base = `api:${endpoint}`;

    if (!params || Object.keys(params).length === 0) {
      return base;
    }

    const paramString = Object.entries(params)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join("&");

    const hash = createHash("sha256")
      .update(paramString)
      .digest("hex")
      .substring(0, 8);
    return `${base}:${hash}`;
  }

  /**
   * Generate cache key for report data
   */
  static forReport(
    clientName: string,
    startDate: string,
    endDate: string
  ): string {
    return `report:${clientName}:${startDate}:${endDate}`;
  }

  /**
   * Generate cache key for CSV processing
   */
  static forCSV(fileContent: string): string {
    const hash = createHash("sha256")
      .update(fileContent)
      .digest("hex")
      .substring(0, 16);
    return `csv:${hash}`;
  }

  /**
   * Generate cache key for PDF
   */
  static forPDF(reportId: string): string {
    return `pdf:${reportId}`;
  }
}

// Cache manager singleton
export class CacheManager {
  private static instance: CacheManager;
  private memoryCache: LRUCache<unknown>;
  private persistentCache: PersistentCache;
  private initialized = false;

  private constructor() {
    this.memoryCache = new LRUCache<unknown>();
    this.persistentCache = new PersistentCache();
  }

  static getInstance(): CacheManager {
    if (!CacheManager.instance) {
      CacheManager.instance = new CacheManager();
    }
    return CacheManager.instance;
  }

  /**
   * Initialize cache manager
   */
  async init(): Promise<void> {
    if (this.initialized) return;

    await this.persistentCache.init();
    this.initialized = true;

    // Set up periodic cleanup
    if (typeof window !== "undefined") {
      setInterval(
        () => {
          this.persistentCache.cleanup();
        },
        60 * 60 * 1000
      ); // Cleanup every hour
    }
  }

  /**
   * Get value with fallback strategy
   */
  async get<T>(key: string, options?: CacheOptions): Promise<T | null> {
    // Try memory cache first
    const memoryValue = this.memoryCache.get(key);
    if (memoryValue !== null) {
      return memoryValue as T;
    }

    // Try persistent cache if enabled
    if (options?.persistent !== false) {
      const persistentValue = await this.persistentCache.get<T>(key);
      if (persistentValue !== null) {
        // Promote to memory cache
        this.memoryCache.set(key, persistentValue as unknown, options?.ttl);
        return persistentValue;
      }
    }

    return null;
  }

  /**
   * Set value in cache
   */
  async set<T>(key: string, value: T, options?: CacheOptions): Promise<void> {
    // Set in memory cache
    this.memoryCache.set(
      key,
      value as unknown,
      options?.ttl,
      options?.metadata
    );

    // Set in persistent cache if enabled
    if (options?.persistent !== false) {
      await this.persistentCache.set(key, value, options?.ttl);
    }
  }

  /**
   * Delete from cache
   */
  async delete(key: string): Promise<void> {
    this.memoryCache.delete(key);
    await this.persistentCache.delete(key);
  }

  /**
   * Clear all caches
   */
  async clear(): Promise<void> {
    this.memoryCache.clear();
    await this.persistentCache.clear();
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    return this.memoryCache.getStats();
  }
}

// Types
interface CacheOptions {
  ttl?: number;
  persistent?: boolean;
  metadata?: CacheMetadata;
}

interface CacheStats {
  entries: number;
  size: number;
  hits: number;
  expired: number;
  hitRate: number;
  utilizationPercent: number;
}

// Export singleton instance
export const cacheManager = CacheManager.getInstance();
