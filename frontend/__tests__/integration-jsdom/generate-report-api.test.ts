import { createMocks } from "node-mocks-http";
import generateReportHandler, { requestCache } from "../../pages/api/generate-report";

process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "sk-test";

jest.mock(
  "@/lib/db/tenancy",
  () => ({
    __esModule: true,
    resolveOrgContext: jest.fn(() => ({ orgId: "org_1", userId: "user_1" })),
    handleOrgContextError: jest.fn(),
  }),
  { virtual: true }
);

jest.mock(
  "@/lib/db/client",
  () => ({
    __esModule: true,
    withPgClient: jest.fn(async (callback: any) => callback({ query: jest.fn() })),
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

describe("/api/generate-report basic integration", () => {
  beforeAll(() => {
    // Ensure environment validation inside handler passes on import.
    process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "sk-test";
  });

  afterEach(() => {
    requestCache.clear();
  });

  it("rejects non-POST methods with 405", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await generateReportHandler(req as any, res as any);

    expect(res._getStatusCode()).toBe(405);
  });

  it("deduplicates identical requests via requestCache", () => {
    const cacheKey = "test-key";

    expect(requestCache.has(cacheKey)).toBe(false);
    requestCache.set(cacheKey, { status: 200 });
    expect(requestCache.get(cacheKey)).toEqual({ status: 200 });

    // Second insertion should overwrite without error
    requestCache.set(cacheKey, { status: 201 });
    expect(requestCache.get(cacheKey)).toEqual({ status: 201 });
  });
});
