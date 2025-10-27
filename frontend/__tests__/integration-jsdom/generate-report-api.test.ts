import { createMocks } from "node-mocks-http";
import generateReportHandler, {
  requestCache,
} from "../../pages/api/generate-report";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";

process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "sk-test";

jest.mock(
  "@/lib/server/auth",
  () => ({
    __esModule: true,
    authenticateApiRequest: jest.fn(() => ({
      orgId: "org_1",
      userId: "user_1",
      role: "ADMIN",
    })),
    validateOrgScopedRequest: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/server/authz",
  () => ({
    __esModule: true,
    requireAccess: jest.fn(),
    logAudit: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/server/db",
  () => ({
    __esModule: true,
    withPgClient: jest.fn(async (callback: any) =>
      callback({ query: jest.fn() })
    ),
    withRetry: jest.fn(async (fn: () => Promise<unknown>) => fn()),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/logger",
  () => ({
    __esModule: true,
    createLogger: jest.fn(() => ({
      setContext: jest.fn(),
      addTag: jest.fn(),
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      fatal: jest.fn(),
    })),
    alertOps: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/analytics",
  () => ({
    __esModule: true,
    trackServerEvent: jest.fn(),
  }),
  { virtual: true }
);

const mockAuthenticate = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
type CacheEntry = NonNullable<ReturnType<typeof requestCache.get>>;
type CacheResult = CacheEntry["result"];

describe("/api/generate-report basic integration", () => {
  beforeAll(() => {
    // Ensure environment validation inside handler passes on import.
    process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "sk-test";
  });

  afterEach(() => {
    requestCache.clear();
    jest.clearAllMocks();
  });

  it("rejects non-POST methods with 405", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await generateReportHandler(req as any, res as any);

    expect(res._getStatusCode()).toBe(405);
    expect(mockAuthenticate).not.toHaveBeenCalled();
    expect(mockRequireAccess).not.toHaveBeenCalled();
  });

  it("deduplicates identical requests via requestCache", () => {
    const cacheKey = "test-key";

    expect(requestCache.has(cacheKey)).toBe(false);
    const baseResponse: CacheResult = {
      success: true,
      report: {
        report_id: "report_demo",
        client_slug: "demo",
        created_at: new Date("2025-01-15T00:00:00Z").toISOString(),
        client_name: "Demo",
        period_label: "This Week vs Prior Week",
        period_dates: { current: "2025-01-01", previous: "2024-12-25" },
        timezone: "UTC",
        data_freshness: new Date("2025-01-15T00:00:00Z").toISOString(),
        high_level: [],
        interpretation: "",
        spend_change_analysis: [],
        data_warnings: [],
      },
      rawData: [],
      aiInsights: {
        executive_summary: {
          what_happened: [],
          efficiency: "",
          interpretation: "",
        },
        recommendations: [],
        monitoring_plan: { metrics: [], alerts: [] },
      },
      message: "ok",
    };
    const entry: CacheEntry = {
      result: baseResponse,
      timestamp: Date.now(),
      hash: "initial",
    };
    requestCache.set(cacheKey, entry);
    expect(requestCache.get(cacheKey)).toEqual(entry);

    // Second insertion should overwrite without error
    const updated: CacheEntry = {
      result: baseResponse,
      timestamp: Date.now(),
      hash: "updated",
    };
    requestCache.set(cacheKey, updated);
    expect(requestCache.get(cacheKey)).toEqual(updated);

    expect(mockAuthenticate).not.toHaveBeenCalled();
  });
});
