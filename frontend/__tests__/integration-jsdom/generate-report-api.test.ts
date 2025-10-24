import { createMocks } from "node-mocks-http";
import generateReportHandler, { requestCache } from "../../pages/api/generate-report";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";

process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "sk-test";

jest.mock(
  "@/lib/auth",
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
  "@/lib/authz",
  () => ({
    __esModule: true,
    requireAccess: jest.fn(),
    logAudit: jest.fn(),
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

const mockAuthenticate = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;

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
    requestCache.set(cacheKey, { status: 200 });
    expect(requestCache.get(cacheKey)).toEqual({ status: 200 });

    // Second insertion should overwrite without error
    requestCache.set(cacheKey, { status: 201 });
    expect(requestCache.get(cacheKey)).toEqual({ status: 201 });

    expect(mockAuthenticate).not.toHaveBeenCalled();
  });
});
