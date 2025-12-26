/**
 * Production Test Setup
 *
 * Configuration for production health monitoring and smoke tests
 */

// Production-specific environment
process.env.NODE_ENV = process.env.NODE_ENV || "production";
process.env.LOG_LEVEL = "ERROR"; // Minimal logging for production tests

// Extended timeout for production tests (network dependent)
jest.setTimeout(60000);

// Production test configuration
const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

expect.extend({
  toBeOneOf(received, expected) {
    const pass = expected.includes(received);
    const message = () =>
      pass
        ? `Expected ${received} not to be one of ${expected.join(", ")}`
        : `Expected ${received} to be one of ${expected.join(", ")}`;

    return { pass, message };
  },
});

// Global test utilities for production tests
global.productionUtils = {
  baseUrl: BASE_URL,

  // Performance thresholds for production environment
  performanceThresholds: {
    healthCheck: 2000, // 2 seconds max for health checks
    apiResponse: 5000, // 5 seconds max for API responses
    pageLoad: 10000, // 10 seconds max for page loads
    emailWorkflow: 30000, // 30 seconds max for complete email workflow
    diagnostics: 3000, // 3 seconds max for diagnostics
  },

  // Retry configuration for production tests
  retryConfig: {
    attempts: 3,
    delay: 1000,
    backoff: 2.0,
  },

  // Make HTTP request with retries
  fetchWithRetry: async (url, options = {}, retries = 3) => {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const response = await fetch(url, {
          timeout: 15000, // 15 second timeout
          ...options,
        });

        // Consider 5xx errors as retryable, but not 4xx errors
        if (response.status >= 500 && attempt < retries) {
          console.warn(
            `Attempt ${attempt} failed with ${response.status}, retrying...`
          );
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
          continue;
        }

        return response;
      } catch (error) {
        if (attempt === retries) {
          throw error;
        }

        console.warn(
          `Attempt ${attempt} failed with error: ${error.message}, retrying...`
        );
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
      }
    }
  },

  // Validate production health response
  validateHealthResponse: data => {
    expect(data).toMatchObject({
      ok: expect.any(Boolean),
      status: expect.stringMatching(/^(healthy|degraded|unhealthy)$/),
      timestamp: expect.stringMatching(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
      ),
      uptime: expect.any(Number),
      memory: {
        used: expect.any(Number),
        total: expect.any(Number),
        percent: expect.any(Number),
      },
      services: expect.objectContaining({
        openai: expect.stringMatching(/^(configured|missing)$/),
        resend: expect.stringMatching(/^(configured|missing)$/),
      }),
    });

    // Production-specific validations
    expect(data.uptime).toBeGreaterThan(0);
    expect(data.memory.percent).toBeGreaterThan(0);
    expect(data.memory.percent).toBeLessThan(100);

    // Timestamp should be recent (within last 10 seconds in production)
    const timestampAge = Date.now() - new Date(data.timestamp).getTime();
    expect(timestampAge).toBeLessThan(10000);
  },

  // Validate diagnostics response
  validateDiagnosticsResponse: data => {
    expect(data).toMatchObject({
      status: expect.stringMatching(/^(healthy|degraded|critical)$/),
      timestamp: expect.any(String),
      uptime: expect.any(Number),
      memory: expect.objectContaining({
        used: expect.any(Number),
        total: expect.any(Number),
        percent: expect.any(Number),
      }),
      services: expect.any(Object),
      errors: expect.any(Array),
      performance: expect.objectContaining({
        avgResponseTime: expect.any(Number),
        p95ResponseTime: expect.any(Number),
        successRate: expect.any(Number),
        errorRate: expect.any(Number),
        requestCount: expect.any(Number),
      }),
      recommendations: expect.any(Array),
      environment: expect.objectContaining({
        nodeVersion: expect.any(String),
        platform: expect.any(String),
      }),
      configuration: expect.objectContaining({
        hasOpenAI: expect.any(Boolean),
        hasResend: expect.any(Boolean),
      }),
    });
  },

  // Check if endpoint is available
  isEndpointAvailable: async (endpoint, expectedStatus = [200, 503]) => {
    try {
      const response = await global.productionUtils.fetchWithRetry(
        `${BASE_URL}${endpoint}`
      );
      return expectedStatus.includes(response.status);
    } catch (error) {
      return false;
    }
  },

  // Production smoke test scenarios
  smokeTestScenarios: [
    {
      name: "basic-health",
      endpoint: "/api/health",
      method: "GET",
      expectedStatus: [200, 503],
      timeout: 2000,
    },
    {
      name: "diagnostics-availability",
      endpoint: "/api/diagnostics",
      method: "GET",
      expectedStatus: [200, 401], // Might be protected
      timeout: 3000,
    },
    {
      name: "send-email-validation",
      endpoint: "/api/send-email",
      method: "POST",
      body: {}, // Empty body should be rejected
      expectedStatus: [400],
      timeout: 5000,
    },
    {
      name: "root-page-accessibility",
      endpoint: "/",
      method: "GET",
      expectedStatus: [200],
      timeout: 10000,
    },
    {
      name: "upload-functionality-accessibility",
      endpoint: "/",
      method: "GET",
      expectedStatus: [200],
      timeout: 10000,
    },
  ],

  // Performance monitoring utilities
  measureEndpointPerformance: async (endpoint, iterations = 5) => {
    const measurements = [];

    for (let i = 0; i < iterations; i++) {
      const startTime = Date.now();
      try {
        const response = await global.productionUtils.fetchWithRetry(
          `${BASE_URL}${endpoint}`
        );
        const duration = Date.now() - startTime;

        measurements.push({
          duration,
          status: response.status,
          success: response.status < 400,
        });
      } catch (error) {
        measurements.push({
          duration: Date.now() - startTime,
          status: 0,
          success: false,
          error: error.message,
        });
      }

      // Small delay between requests
      if (i < iterations - 1) {
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }

    const successfulMeasurements = measurements.filter(m => m.success);
    const avgDuration =
      successfulMeasurements.length > 0
        ? successfulMeasurements.reduce((sum, m) => sum + m.duration, 0) /
          successfulMeasurements.length
        : 0;

    const successRate =
      (successfulMeasurements.length / measurements.length) * 100;

    return {
      measurements,
      avgDuration,
      maxDuration: Math.max(...measurements.map(m => m.duration)),
      minDuration: Math.min(...measurements.map(m => m.duration)),
      successRate,
      totalRequests: measurements.length,
    };
  },

  // System stability check
  checkSystemStability: async (duration = 30000) => {
    // 30 seconds
    const startTime = Date.now();
    const measurements = [];
    let consecutiveFailures = 0;
    let maxConsecutiveFailures = 0;

    while (Date.now() - startTime < duration) {
      try {
        const response = await global.productionUtils.fetchWithRetry(
          `${BASE_URL}/api/health`
        );
        const responseTime = Date.now() - startTime;

        if (response.status === 200 || response.status === 503) {
          const data = await response.json();
          measurements.push({
            time: responseTime,
            status: data.status,
            memoryPercent: data.memory.percent,
            success: true,
          });
          consecutiveFailures = 0;
        } else {
          consecutiveFailures++;
          measurements.push({
            time: responseTime,
            success: false,
            status: "error",
          });
        }
      } catch (error) {
        consecutiveFailures++;
        measurements.push({
          time: Date.now() - startTime,
          success: false,
          error: error.message,
        });
      }

      maxConsecutiveFailures = Math.max(
        maxConsecutiveFailures,
        consecutiveFailures
      );

      // Wait 5 seconds between checks
      await new Promise(resolve => setTimeout(resolve, 5000));
    }

    const successCount = measurements.filter(m => m.success).length;
    const successRate = (successCount / measurements.length) * 100;

    return {
      duration,
      totalChecks: measurements.length,
      successRate,
      maxConsecutiveFailures,
      measurements: measurements.slice(0, 10), // Include only first 10 for brevity
    };
  },

  // Production environment detection
  detectProductionEnvironment: async () => {
    try {
      const response = await global.productionUtils.fetchWithRetry(
        `${BASE_URL}/api/diagnostics`
      );

      if (response.status === 200) {
        const data = await response.json();
        return {
          isProduction:
            data.environment?.deployment === "vercel" ||
            process.env.NODE_ENV === "production",
          platform: data.environment?.platform,
          nodeVersion: data.environment?.nodeVersion,
          vercelRegion: data.environment?.vercelRegion,
          hasMonitoring: data.performance?.requestCount > 0,
        };
      }
    } catch (error) {
      // Fallback detection
      return {
        isProduction: process.env.NODE_ENV === "production",
        platform: "unknown",
        nodeVersion: "unknown",
        hasMonitoring: false,
      };
    }
  },

  // Service dependency check
  checkServiceDependencies: async () => {
    try {
      const response = await global.productionUtils.fetchWithRetry(
        `${BASE_URL}/api/health`
      );

      if (response.ok) {
        const data = await response.json();

        return {
          openai: {
            configured: data.services?.openai === "configured",
            status: data.services?.openai || "unknown",
          },
          resend: {
            configured: data.services?.resend === "configured",
            status: data.services?.resend || "unknown",
          },
          overallHealth: data.status,
        };
      }

      return { error: "Health endpoint not accessible" };
    } catch (error) {
      return { error: error.message };
    }
  },
};

// Setup production test environment
beforeAll(async () => {
  // Verify base URL is accessible
  try {
    const response = await global.productionUtils.fetchWithRetry(BASE_URL);
    if (!response.ok && response.status !== 404) {
      console.warn(`Base URL ${BASE_URL} returned status ${response.status}`);
    }
  } catch (error) {
    console.warn(`Failed to reach base URL ${BASE_URL}: ${error.message}`);
  }

  // Detect production environment
  const environment =
    await global.productionUtils.detectProductionEnvironment();
  console.log("Production test environment:", environment);
});

// Clean up after each test
afterEach(() => {
  // Force garbage collection if available
  if (global.gc) {
    global.gc();
  }
});

// Global error handler for production tests
process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection in production test:", reason);
  // Don't exit process in tests, just log
});

process.on("uncaughtException", error => {
  console.error("Uncaught Exception in production test:", error);
  // Don't exit process in tests, just log
});
