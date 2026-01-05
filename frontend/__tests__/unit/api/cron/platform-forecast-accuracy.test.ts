import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/platform-forecast-accuracy";
import { processPlatformForecastAccuracy } from "@/lib/server/platform-forecast-accuracy";

// Mock the accuracy processing function
jest.mock("@/lib/server/platform-forecast-accuracy", () => ({
  processPlatformForecastAccuracy: jest.fn(),
}));

const mockProcessAccuracy =
  processPlatformForecastAccuracy as jest.MockedFunction<
    typeof processPlatformForecastAccuracy
  >;

describe("/api/cron/platform-forecast-accuracy", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("should return 405 for non-GET/POST requests", async () => {
    const { req, res } = createMocks({
      method: "DELETE",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(JSON.parse(res._getData())).toEqual({
      success: false,
      error: "Method not allowed",
    });
  });

  it("should return 401 when cron secret is required but missing", async () => {
    process.env.CRON_SECRET = "secret123";

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({
      success: false,
      error: "Unauthorized",
    });
  });

  it("should return 401 when cron secret is incorrect", async () => {
    process.env.CRON_SECRET = "secret123";

    const { req, res } = createMocks({
      method: "GET",
      headers: {
        "x-cron-secret": "wrong-secret",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
  });

  it("should process accuracy samples with valid secret in header", async () => {
    process.env.CRON_SECRET = "secret123";

    mockProcessAccuracy.mockResolvedValue({
      processed: 5,
      completed: 4,
      skipped: 1,
      errors: [],
    });

    const { req, res } = createMocks({
      method: "POST",
      headers: {
        "x-cron-secret": "secret123",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    expect(data.processed).toBe(5);
    expect(data.completed).toBe(4);
    expect(data.skipped).toBe(1);
    expect(data.duration_ms).toBeDefined();
  });

  it("should process accuracy samples with valid secret in query", async () => {
    process.env.CRON_SECRET = "secret123";

    mockProcessAccuracy.mockResolvedValue({
      processed: 3,
      completed: 3,
      skipped: 0,
      errors: [],
    });

    const { req, res } = createMocks({
      method: "GET",
      query: {
        cron_secret: "secret123",
      },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    expect(data.processed).toBe(3);
  });

  it("should work without secret when CRON_SECRET is not set", async () => {
    delete process.env.CRON_SECRET;

    mockProcessAccuracy.mockResolvedValue({
      processed: 2,
      completed: 2,
      skipped: 0,
      errors: [],
    });

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData()).success).toBe(true);
  });

  it("should include errors in response when some samples fail", async () => {
    mockProcessAccuracy.mockResolvedValue({
      processed: 3,
      completed: 1,
      skipped: 0,
      errors: [
        "Sample abc: Database error",
        "Sample def: Missing forecast data",
      ],
    });

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(true);
    expect(data.errors).toHaveLength(2);
    expect(data.errors).toContain("Sample abc: Database error");
  });

  it("should return 500 on processing error", async () => {
    mockProcessAccuracy.mockRejectedValue(
      new Error("Database connection failed")
    );

    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    const data = JSON.parse(res._getData());
    expect(data.success).toBe(false);
    expect(data.error).toBe("Database connection failed");
    expect(data.duration_ms).toBeDefined();
  });
});
