/**
 * Performance Monitoring System for BenchBot
 *
 * REASONING:
 * Comprehensive client-side and server-side performance monitoring
 * to track, analyze, and report on application performance metrics.
 *
 * DESIGN DECISIONS:
 * - Uses Performance API for browser metrics
 * - Tracks Core Web Vitals (LCP, FID, CLS)
 * - Server-side monitoring with process metrics
 * - Custom performance marks for business operations
 * - Automatic performance budget validation
 */

// Performance Budget Configuration
export const PERFORMANCE_BUDGETS = {
  // Page Load Metrics
  pageLoad: {
    firstContentfulPaint: 1800, // 1.8s
    largestContentfulPaint: 2500, // 2.5s (Core Web Vital)
    firstInputDelay: 100, // 100ms (Core Web Vital)
    cumulativeLayoutShift: 0.1, // CLS score
    timeToInteractive: 3800, // 3.8s
    totalBlockingTime: 200, // 200ms
  },

  // Bundle Size Budgets
  bundleSize: {
    mainBundle: 100 * 1024, // 100KB
    totalInitialJS: 200 * 1024, // 200KB
    totalCSS: 50 * 1024, // 50KB
    images: 500 * 1024, // 500KB per image
  },

  // API Performance Budgets
  apiPerformance: {
    healthCheck: 500, // 500ms
    csvProcessing: 3000, // 3s
    reportGeneration: 8000, // 8s
    pdfGeneration: 5000, // 5s
    emailSending: 10000, // 10s
    openAICall: 15000, // 15s
  },

  // Resource Budgets
  resources: {
    maxMemoryUsage: 200 * 1024 * 1024, // 200MB
    maxCpuUsage: 80, // 80%
    maxConcurrentRequests: 10,
    cacheHitRate: 0.7, // 70%
  },
};

type PerformanceMetricValue = Record<string, unknown> & {
  value?: number;
  budget?: number;
  status?: "pass" | "fail";
};

type LayoutShiftEntry = PerformanceEntry & {
  value: number;
  hadRecentInput: boolean;
};

const logDevWarning = (message: string) => {
  if (process.env.NODE_ENV !== "production") {
    // eslint-disable-next-line no-console
    console.warn(message);
  }
};

// Performance Metrics Collector
export class PerformanceMonitor {
  private metrics: Map<string, PerformanceMetricValue> = new Map();
  private marks: Map<string, number> = new Map();
  private observers: PerformanceObserver[] = [];

  constructor() {
    if (typeof window !== "undefined") {
      this.initializeBrowserMonitoring();
    }
  }

  /**
   * Initialize browser performance monitoring
   */
  private initializeBrowserMonitoring() {
    // Monitor Core Web Vitals
    this.observeWebVitals();

    // Monitor resource loading
    this.observeResourceTiming();

    // Monitor long tasks
    this.observeLongTasks();

    // Monitor memory usage (if available)
    this.monitorMemory();
  }

  /**
   * Observe Core Web Vitals
   */
  private observeWebVitals() {
    // Largest Contentful Paint (LCP)
    const lcpObserver = new PerformanceObserver(list => {
      const entries = list.getEntries();
      const lastEntry = entries[entries.length - 1];
      if (!lastEntry) {
        return;
      }

      this.metrics.set("lcp", {
        value: lastEntry.startTime,
        budget: PERFORMANCE_BUDGETS.pageLoad.largestContentfulPaint,
        status:
          lastEntry.startTime <=
          PERFORMANCE_BUDGETS.pageLoad.largestContentfulPaint
            ? "pass"
            : "fail",
      });
    });

    try {
      lcpObserver.observe({ entryTypes: ["largest-contentful-paint"] });
      this.observers.push(lcpObserver);
    } catch {
      logDevWarning("LCP observation not supported");
    }

    // First Input Delay (FID)
    const fidObserver = new PerformanceObserver(list => {
      const entries = list.getEntries() as PerformanceEventTiming[];
      entries.forEach(entry => {
        this.metrics.set("fid", {
          value: entry.processingStart - entry.startTime,
          budget: PERFORMANCE_BUDGETS.pageLoad.firstInputDelay,
          status:
            entry.processingStart - entry.startTime <=
            PERFORMANCE_BUDGETS.pageLoad.firstInputDelay
              ? "pass"
              : "fail",
        });
      });
    });

    try {
      fidObserver.observe({ entryTypes: ["first-input"] });
      this.observers.push(fidObserver);
    } catch {
      logDevWarning("FID observation not supported");
    }

    // Cumulative Layout Shift (CLS)
    let clsValue = 0;
    const clsObserver = new PerformanceObserver(list => {
      const entries = list.getEntries() as LayoutShiftEntry[];
      entries.forEach(entry => {
        if (!entry.hadRecentInput) {
          clsValue += entry.value;
          this.metrics.set("cls", {
            value: clsValue,
            budget: PERFORMANCE_BUDGETS.pageLoad.cumulativeLayoutShift,
            status:
              clsValue <= PERFORMANCE_BUDGETS.pageLoad.cumulativeLayoutShift
                ? "pass"
                : "fail",
          });
        }
      });
    });

    try {
      clsObserver.observe({ entryTypes: ["layout-shift"] });
      this.observers.push(clsObserver);
    } catch {
      logDevWarning("CLS observation not supported");
    }
  }

  /**
   * Observe resource timing
   */
  private observeResourceTiming() {
    const resourceObserver = new PerformanceObserver(list => {
      const entries = list.getEntries() as PerformanceResourceTiming[];
      type ResourceMetric = {
        name: string;
        type: string;
        duration: number;
        transferSize: number;
        cacheHit: boolean;
      };

      const resources: ResourceMetric[] = entries.map(entry => ({
        name: entry.name,
        type: entry.initiatorType,
        duration: entry.duration,
        transferSize: entry.transferSize ?? 0,
        cacheHit: entry.transferSize === 0 && entry.decodedBodySize > 0,
      }));

      // Group by type
      const grouped = resources.reduce<Record<string, ResourceMetric[]>>(
        (acc, resource) => {
          const typeKey = resource.type || "other";
          const bucket = acc[typeKey] ?? [];
          bucket.push(resource);
          acc[typeKey] = bucket;
          return acc;
        },
        {}
      );

      this.metrics.set("resources", grouped);

      // Calculate cache hit rate
      const cacheHits = resources.filter(r => r.cacheHit).length;
      const cacheHitRate =
        resources.length > 0 ? cacheHits / resources.length : 0;
      this.metrics.set("cacheHitRate", {
        value: cacheHitRate,
        budget: PERFORMANCE_BUDGETS.resources.cacheHitRate,
        status:
          cacheHitRate >= PERFORMANCE_BUDGETS.resources.cacheHitRate
            ? "pass"
            : "fail",
      });
    });

    try {
      resourceObserver.observe({ entryTypes: ["resource"] });
      this.observers.push(resourceObserver);
    } catch {
      logDevWarning("Resource timing observation not supported");
    }
  }

  /**
   * Observe long tasks (blocking main thread)
   */
  private observeLongTasks() {
    let totalBlockingTime = 0;
    const longTaskObserver = new PerformanceObserver(list => {
      const entries = list.getEntries();
      entries.forEach(entry => {
        const blockingTime = entry.duration - 50; // Tasks over 50ms are considered blocking
        if (blockingTime > 0) {
          totalBlockingTime += blockingTime;
          this.metrics.set("totalBlockingTime", {
            value: totalBlockingTime,
            budget: PERFORMANCE_BUDGETS.pageLoad.totalBlockingTime,
            status:
              totalBlockingTime <=
              PERFORMANCE_BUDGETS.pageLoad.totalBlockingTime
                ? "pass"
                : "fail",
          });
        }
      });
    });

    try {
      longTaskObserver.observe({ entryTypes: ["longtask"] });
      this.observers.push(longTaskObserver);
    } catch {
      logDevWarning("Long task observation not supported");
    }
  }

  /**
   * Monitor memory usage
   */
  private monitorMemory() {
    if (typeof performance === "undefined") {
      return;
    }

    setInterval(() => {
      const perfWithMemory = performance as Performance & {
        memory?: {
          usedJSHeapSize: number;
          totalJSHeapSize: number;
          jsHeapSizeLimit: number;
        };
      };

      const memory = perfWithMemory.memory;
      if (!memory) {
        return;
      }

      this.metrics.set("memory", {
        usedJSHeapSize: memory.usedJSHeapSize,
        totalJSHeapSize: memory.totalJSHeapSize,
        jsHeapSizeLimit: memory.jsHeapSizeLimit,
        percentUsed: (memory.usedJSHeapSize / memory.jsHeapSizeLimit) * 100,
      });
    }, 5000); // Check every 5 seconds
  }

  /**
   * Start a performance measurement
   */
  startMeasure(name: string): void {
    this.marks.set(name, performance.now());
  }

  /**
   * End a performance measurement
   */
  endMeasure(name: string): number {
    const startTime = this.marks.get(name);
    if (!startTime) {
      logDevWarning(`No start mark found for ${name}`);
      return 0;
    }

    const duration = performance.now() - startTime;
    this.marks.delete(name);

    // Check against budget if applicable
    const budgetKey = name.replace(/([A-Z])/g, "_$1").toLowerCase();
    const apiBudgets = PERFORMANCE_BUDGETS.apiPerformance as Record<
      string,
      number | undefined
    >;
    const budget = apiBudgets[budgetKey];

    if (budget) {
      this.metrics.set(`measure_${name}`, {
        value: duration,
        budget: budget,
        status: duration <= budget ? "pass" : "fail",
      });
    } else {
      this.metrics.set(`measure_${name}`, { value: duration });
    }

    return duration;
  }

  /**
   * Get all collected metrics
   */
  getMetrics(): Record<string, PerformanceMetricValue> {
    const metricsObj: Record<string, PerformanceMetricValue> = {};
    this.metrics.forEach((value, key) => {
      metricsObj[key] = value;
    });
    return metricsObj;
  }

  /**
   * Generate performance report
   */
  generateReport(): PerformanceReport {
    const metrics = this.getMetrics();
    const violations: string[] = [];
    const warnings: string[] = [];
    const passes: string[] = [];

    // Check all metrics against budgets
    Object.entries(metrics).forEach(([key, metric]) => {
      const status = metric.status;
      const value = typeof metric.value === "number" ? metric.value : undefined;
      const budget =
        typeof metric.budget === "number" ? metric.budget : undefined;

      if (status === "fail" && value !== undefined && budget !== undefined) {
        violations.push(`${key}: ${value} exceeds budget of ${budget}`);
      } else if (status === "pass" && value !== undefined) {
        passes.push(
          `${key}: ${value} within budget${budget ? ` (budget ${budget})` : ""}`
        );
      }

      if (
        budget !== undefined &&
        value !== undefined &&
        value > budget * 0.8 &&
        value <= budget
      ) {
        warnings.push(
          `${key}: ${value} is approaching budget limit (${budget})`
        );
      }
    });

    return {
      timestamp: new Date().toISOString(),
      metrics,
      violations,
      warnings,
      passes,
      score: this.calculatePerformanceScore(metrics),
    };
  }

  /**
   * Calculate overall performance score (0-100)
   */
  private calculatePerformanceScore(
    metrics: Record<string, PerformanceMetricValue>
  ): number {
    const scores: number[] = [];

    // Core Web Vitals weights
    const weights = {
      lcp: 0.25,
      fid: 0.25,
      cls: 0.25,
      totalBlockingTime: 0.1,
      cacheHitRate: 0.15,
    };

    Object.entries(weights).forEach(([key, weight]) => {
      const metric = metrics[key];
      if (
        metric &&
        typeof metric.value === "number" &&
        typeof metric.budget === "number"
      ) {
        // Calculate score (100 = perfect, 0 = 2x budget)
        const ratio = metric.value / metric.budget;
        const score = Math.max(0, Math.min(100, 100 * (2 - ratio)));
        scores.push(score * weight);
      }
    });

    return scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0))
      : 0;
  }

  /**
   * Clean up observers
   */
  destroy(): void {
    this.observers.forEach(observer => observer.disconnect());
    this.observers = [];
    this.metrics.clear();
    this.marks.clear();
  }
}

// Server-side Performance Monitor
export class ServerPerformanceMonitor {
  private metrics: Map<string, RequestMetricSummary> = new Map();
  private requestMetrics: Map<string, RequestMetric> = new Map();

  /**
   * Track API request
   */
  trackRequest(requestId: string, endpoint: string): void {
    this.requestMetrics.set(requestId, {
      endpoint,
      startTime: Date.now(),
      startMemory: process.memoryUsage(),
      startCpu: process.cpuUsage(),
    });
  }

  /**
   * Complete API request tracking
   */
  completeRequest(
    requestId: string,
    status: number
  ): RequestPerformance | null {
    const metric = this.requestMetrics.get(requestId);
    if (!metric) return null;

    const duration = Date.now() - metric.startTime;
    const endMemory = process.memoryUsage();
    const endCpu = process.cpuUsage();

    const performance: RequestPerformance = {
      endpoint: metric.endpoint,
      duration,
      status,
      memoryDelta: {
        rss: endMemory.rss - metric.startMemory.rss,
        heapTotal: endMemory.heapTotal - metric.startMemory.heapTotal,
        heapUsed: endMemory.heapUsed - metric.startMemory.heapUsed,
        external: endMemory.external - metric.startMemory.external,
      },
      cpuDelta: {
        user: (endCpu.user - metric.startCpu.user) / 1000, // Convert to ms
        system: (endCpu.system - metric.startCpu.system) / 1000,
      },
    };

    // Check against budget
    const budgetKey = metric.endpoint.replace(/^\/api\//, "").replace(/-/g, "");
    const apiBudgets = PERFORMANCE_BUDGETS.apiPerformance as Record<
      string,
      number | undefined
    >;
    const budget = apiBudgets[budgetKey];

    if (budget && duration > budget) {
      performance.violation = `Exceeded budget: ${duration}ms > ${budget}ms`;
    }

    this.requestMetrics.delete(requestId);

    // Store aggregated metrics
    this.updateAggregatedMetrics(metric.endpoint, performance);

    return performance;
  }

  /**
   * Update aggregated metrics for endpoint
   */
  private updateAggregatedMetrics(
    endpoint: string,
    performance: RequestPerformance
  ): void {
    const key = `endpoint_${endpoint}`;
    const existing: RequestMetricSummary = this.metrics.get(key) ?? {
      count: 0,
      totalDuration: 0,
      avgDuration: 0,
      maxDuration: 0,
      minDuration: Infinity,
      violations: 0,
    };

    existing.count++;
    existing.totalDuration += performance.duration;
    existing.avgDuration = existing.totalDuration / existing.count;
    existing.maxDuration = Math.max(existing.maxDuration, performance.duration);
    existing.minDuration = Math.min(existing.minDuration, performance.duration);

    if (performance.violation) {
      existing.violations++;
    }

    this.metrics.set(key, existing);
  }

  /**
   * Get server metrics
   */
  getMetrics(): Record<string, unknown> {
    const metricsObj: Record<string, unknown> = {};

    // Add current process metrics
    const memory = process.memoryUsage();
    metricsObj.memory = {
      rss: memory.rss,
      heapTotal: memory.heapTotal,
      heapUsed: memory.heapUsed,
      external: memory.external,
      percentUsed: (memory.heapUsed / memory.heapTotal) * 100,
    };

    metricsObj.cpu = process.cpuUsage();
    metricsObj.uptime = process.uptime();

    // Add aggregated endpoint metrics
    this.metrics.forEach((value, key) => {
      metricsObj[key] = value;
    });

    return metricsObj;
  }

  /**
   * Check system health
   */
  checkHealth(): HealthStatus {
    const memory = process.memoryUsage();
    const memoryUsagePercent = (memory.heapUsed / memory.heapTotal) * 100;

    const issues: string[] = [];

    if (memory.heapUsed > PERFORMANCE_BUDGETS.resources.maxMemoryUsage) {
      issues.push(
        `Memory usage exceeds limit: ${Math.round(memory.heapUsed / 1024 / 1024)}MB`
      );
    }

    if (memoryUsagePercent > 90) {
      issues.push(`Memory usage critical: ${memoryUsagePercent.toFixed(1)}%`);
    }

    // Check endpoint performance
    this.metrics.forEach((value, key) => {
      if (key.startsWith("endpoint_") && value.violations > value.count * 0.1) {
        issues.push(
          `${key} has ${value.violations} violations (${((value.violations / value.count) * 100).toFixed(1)}%)`
        );
      }
    });

    return {
      status:
        issues.length === 0
          ? "healthy"
          : issues.length <= 2
            ? "degraded"
            : "unhealthy",
      issues,
      timestamp: new Date().toISOString(),
    };
  }
}

// Types
interface RequestMetric {
  endpoint: string;
  startTime: number;
  startMemory: NodeJS.MemoryUsage;
  startCpu: NodeJS.CpuUsage;
}

interface RequestMetricSummary {
  count: number;
  totalDuration: number;
  avgDuration: number;
  maxDuration: number;
  minDuration: number;
  violations: number;
}

interface RequestPerformance {
  endpoint: string;
  duration: number;
  status: number;
  memoryDelta: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
  };
  cpuDelta: {
    user: number;
    system: number;
  };
  violation?: string;
}

interface PerformanceReport {
  timestamp: string;
  metrics: Record<string, PerformanceMetricValue>;
  violations: string[];
  warnings: string[];
  passes: string[];
  score: number;
}

interface HealthStatus {
  status: "healthy" | "degraded" | "unhealthy";
  issues: string[];
  timestamp: string;
}

// Export singleton instances
export const clientMonitor =
  typeof window !== "undefined" ? new PerformanceMonitor() : null;
export const serverMonitor =
  typeof window === "undefined" ? new ServerPerformanceMonitor() : null;
