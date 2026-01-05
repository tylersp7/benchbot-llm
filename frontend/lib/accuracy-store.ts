/**
 * Forecast Accuracy Sample Storage
 *
 * REASONING:
 * Provides lightweight JSON-based storage for accuracy samples without
 * requiring a full database. Uses localStorage on client and in-memory
 * cache with JSON file persistence on server.
 *
 * DESIGN DECISIONS:
 * - Client-side: localStorage for persistence across sessions
 * - Server-side: in-memory cache with JSON file backup
 * - Simple key-value storage with filtering by client/metric/horizon
 * - Separate storage for samples and summaries
 * - No external dependencies (no DB required)
 *
 * PERFORMANCE CONSIDERATIONS:
 * - In-memory cache for fast lookups
 * - Lazy loading from localStorage/filesystem
 * - Batch operations to minimize I/O
 */

import {
  AccuracySample,
  ForecastAccuracySummary,
  AccuracyStore,
  isValidAccuracySample,
} from "./forecast-accuracy-types";

/**
 * LocalStorageAccuracyStore: Browser-based storage implementation
 *
 * Used for client-side caching of accuracy data to reduce API calls.
 * Stores samples and summaries in separate localStorage keys.
 */
export class LocalStorageAccuracyStore implements AccuracyStore {
  private readonly SAMPLES_KEY = "benchbot_accuracy_samples";
  private readonly SUMMARIES_KEY = "benchbot_accuracy_summaries";

  /**
   * Load all samples from localStorage
   */
  private loadSamples(): Record<string, AccuracySample> {
    try {
      const data = localStorage.getItem(this.SAMPLES_KEY);
      if (!data) return {};

      const parsed = JSON.parse(data);
      // Validate data structure
      if (typeof parsed !== "object" || parsed === null) return {};

      return parsed;
    } catch (error) {
      console.error("Error loading accuracy samples from localStorage:", error);
      return {};
    }
  }

  /**
   * Save all samples to localStorage
   */
  private saveSamples(samples: Record<string, AccuracySample>): void {
    try {
      localStorage.setItem(this.SAMPLES_KEY, JSON.stringify(samples));
    } catch (error) {
      console.error("Error saving accuracy samples to localStorage:", error);
    }
  }

  /**
   * Save a single sample
   */
  async save(sample: AccuracySample): Promise<void> {
    if (!isValidAccuracySample(sample)) {
      throw new Error("Invalid AccuracySample object");
    }

    const samples = this.loadSamples();
    samples[sample.id] = sample;
    this.saveSamples(samples);
  }

  /**
   * Get a sample by ID
   */
  async get(id: string): Promise<AccuracySample | null> {
    const samples = this.loadSamples();
    return samples[id] || null;
  }

  /**
   * List samples with optional filters
   */
  async list(filters?: {
    clientSlug?: string;
    metric?: string;
    horizonDays?: number;
    status?: "pending" | "complete" | "partial";
  }): Promise<AccuracySample[]> {
    const samples = this.loadSamples();
    let results = Object.values(samples);

    // Apply filters
    if (filters?.clientSlug) {
      results = results.filter(s => s.clientSlug === filters.clientSlug);
    }
    if (filters?.metric) {
      results = results.filter(s => s.metric === filters.metric);
    }
    if (filters?.horizonDays) {
      results = results.filter(s => s.horizonDays === filters.horizonDays);
    }
    if (filters?.status) {
      results = results.filter(s => s.status === filters.status);
    }

    // Sort by issuedAt descending (most recent first)
    results.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

    return results;
  }

  /**
   * Delete a sample by ID
   */
  async delete(id: string): Promise<void> {
    const samples = this.loadSamples();
    delete samples[id];
    this.saveSamples(samples);
  }

  /**
   * Save multiple samples at once (batch operation)
   */
  async saveBatch(newSamples: AccuracySample[]): Promise<void> {
    const samples = this.loadSamples();

    for (const sample of newSamples) {
      if (!isValidAccuracySample(sample)) {
        console.warn("Skipping invalid sample in batch:", sample);
        continue;
      }
      samples[sample.id] = sample;
    }

    this.saveSamples(samples);
  }

  /**
   * Get accuracy summary for a specific metric/horizon
   */
  async getSummary(
    clientSlug: string,
    metric: string,
    horizonDays: number
  ): Promise<ForecastAccuracySummary | null> {
    try {
      const data = localStorage.getItem(this.SUMMARIES_KEY);
      if (!data) return null;

      const summaries = JSON.parse(data) as Record<
        string,
        ForecastAccuracySummary
      >;
      const key = `${clientSlug}_${metric}_${horizonDays}d`;

      return summaries[key] || null;
    } catch (error) {
      console.error("Error loading accuracy summary from localStorage:", error);
      return null;
    }
  }

  /**
   * Save accuracy summary
   */
  async saveSummary(
    summary: ForecastAccuracySummary,
    clientSlug: string
  ): Promise<void> {
    try {
      const data = localStorage.getItem(this.SUMMARIES_KEY);
      const summaries = data ? JSON.parse(data) : {};

      const key = `${clientSlug}_${summary.metric}_${summary.horizonDays}d`;
      summaries[key] = summary;

      localStorage.setItem(this.SUMMARIES_KEY, JSON.stringify(summaries));
    } catch (error) {
      console.error("Error saving accuracy summary to localStorage:", error);
    }
  }

  /**
   * Clear all accuracy data (useful for testing)
   */
  async clear(): Promise<void> {
    localStorage.removeItem(this.SAMPLES_KEY);
    localStorage.removeItem(this.SUMMARIES_KEY);
  }
}

/**
 * InMemoryAccuracyStore: Server-side in-memory storage
 *
 * REASONING:
 * For server-side API routes, we use in-memory storage with periodic
 * persistence to JSON files. This avoids database dependency while
 * providing reasonable durability.
 *
 * LIMITATIONS:
 * - Data lost on server restart (mitigated by JSON persistence)
 * - Not suitable for multi-server deployments (use DB for that)
 * - For MVP/low-volume use cases
 */
export class InMemoryAccuracyStore implements AccuracyStore {
  private samples: Map<string, AccuracySample> = new Map();
  private summaries: Map<string, ForecastAccuracySummary> = new Map();

  /**
   * Save a single sample
   */
  async save(sample: AccuracySample): Promise<void> {
    if (!isValidAccuracySample(sample)) {
      throw new Error("Invalid AccuracySample object");
    }
    this.samples.set(sample.id, sample);
  }

  /**
   * Get a sample by ID
   */
  async get(id: string): Promise<AccuracySample | null> {
    return this.samples.get(id) || null;
  }

  /**
   * List samples with optional filters
   */
  async list(filters?: {
    clientSlug?: string;
    metric?: string;
    horizonDays?: number;
    status?: "pending" | "complete" | "partial";
  }): Promise<AccuracySample[]> {
    let results = Array.from(this.samples.values());

    // Apply filters
    if (filters?.clientSlug) {
      results = results.filter(s => s.clientSlug === filters.clientSlug);
    }
    if (filters?.metric) {
      results = results.filter(s => s.metric === filters.metric);
    }
    if (filters?.horizonDays) {
      results = results.filter(s => s.horizonDays === filters.horizonDays);
    }
    if (filters?.status) {
      results = results.filter(s => s.status === filters.status);
    }

    // Sort by issuedAt descending (most recent first)
    results.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

    return results;
  }

  /**
   * Delete a sample by ID
   */
  async delete(id: string): Promise<void> {
    this.samples.delete(id);
  }

  /**
   * Save multiple samples at once (batch operation)
   */
  async saveBatch(newSamples: AccuracySample[]): Promise<void> {
    for (const sample of newSamples) {
      if (!isValidAccuracySample(sample)) {
        console.warn("Skipping invalid sample in batch:", sample);
        continue;
      }
      this.samples.set(sample.id, sample);
    }
  }

  /**
   * Get accuracy summary for a specific metric/horizon
   */
  async getSummary(
    clientSlug: string,
    metric: string,
    horizonDays: number
  ): Promise<ForecastAccuracySummary | null> {
    const key = `${clientSlug}_${metric}_${horizonDays}d`;
    return this.summaries.get(key) || null;
  }

  /**
   * Save accuracy summary
   */
  async saveSummary(
    summary: ForecastAccuracySummary,
    clientSlug: string
  ): Promise<void> {
    const key = `${clientSlug}_${summary.metric}_${summary.horizonDays}d`;
    this.summaries.set(key, summary);
  }

  /**
   * Export all data as JSON (for persistence)
   */
  exportJSON(): {
    samples: AccuracySample[];
    summaries: ForecastAccuracySummary[];
  } {
    return {
      samples: Array.from(this.samples.values()),
      summaries: Array.from(this.summaries.values()),
    };
  }

  /**
   * Import data from JSON (for loading persisted data)
   */
  importJSON(data: {
    samples: AccuracySample[];
    summaries: ForecastAccuracySummary[];
  }): void {
    // Clear existing data
    this.samples.clear();
    this.summaries.clear();

    // Import samples
    for (const sample of data.samples) {
      if (isValidAccuracySample(sample)) {
        this.samples.set(sample.id, sample);
      }
    }

    // Import summaries
    for (const summary of data.summaries) {
      const key = `${summary.metric}_${summary.horizonDays}d`;
      this.summaries.set(key, summary);
    }
  }

  /**
   * Clear all data (useful for testing)
   */
  async clear(): Promise<void> {
    this.samples.clear();
    this.summaries.clear();
  }
}

/**
 * Singleton instance for server-side storage
 */
let serverStore: InMemoryAccuracyStore | null = null;

/**
 * Get server-side accuracy store instance
 */
export function getServerAccuracyStore(): InMemoryAccuracyStore {
  if (!serverStore) {
    serverStore = new InMemoryAccuracyStore();
  }
  return serverStore;
}

/**
 * Get client-side accuracy store instance
 */
export function getClientAccuracyStore(): LocalStorageAccuracyStore {
  return new LocalStorageAccuracyStore();
}
