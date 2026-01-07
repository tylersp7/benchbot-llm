import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/org/profile";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { withPgClient } from "../../../lib/server/db";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
}));

jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockWithPgClient = withPgClient as jest.Mock;

const invoke = async (method = "GET") => {
  const { req, res } = createMocks({ method });
  await handler(req, res);
  return res;
};

describe("/api/org/profile", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("rejects non-GET methods", async () => {
    const res = await invoke("POST");

    expect(res._getStatusCode()).toBe(405);
    expect(JSON.parse(res._getData())).toEqual({
      ok: false,
      error: "Method not allowed",
    });
  });

  it("returns 401 when authentication fails", async () => {
    mockAuth.mockResolvedValueOnce({ orgId: "" });

    const res = await invoke();

    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({
      ok: false,
      error: "Authentication failed",
    });
  });

  it("returns 404 when org record is missing", async () => {
    mockAuth.mockResolvedValueOnce({ orgId: "org_123" });
    mockWithPgClient.mockImplementationOnce(async (cb: any) => {
      return cb({ query: jest.fn().mockResolvedValue({ rows: [] }) });
    });

    const res = await invoke();

    expect(res._getStatusCode()).toBe(404);
    expect(JSON.parse(res._getData())).toEqual({
      ok: false,
      error: "Organization not found",
    });
  });

  it("returns essentials when subscription tier is not pro", async () => {
    mockAuth.mockResolvedValueOnce({ orgId: "org_123" });
    let capturedQuery = "";
    mockWithPgClient.mockImplementationOnce(async (cb: any) => {
      return cb({
        query: jest.fn(async (text: string) => {
          capturedQuery = text;
          return {
            rows: [
              {
                plan_tier: "pro",
                user_tier: "agency",
                subscription_tier: "essentials",
              },
            ],
          };
        }),
      });
    });

    const res = await invoke();

    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData())).toEqual({
      ok: true,
      orgId: "org_123",
      planTier: "essentials",
      userTier: "agency",
      onboardingComplete: false,
    });
    expect(capturedQuery).toMatch(/org_id\s*=\s*\$1/);
  });

  it("returns pro when subscription tier is pro", async () => {
    mockAuth.mockResolvedValueOnce({ orgId: "org_456" });
    mockWithPgClient.mockImplementationOnce(async (cb: any) => {
      return cb({
        query: jest.fn().mockResolvedValue({
          rows: [
            {
              plan_tier: "essentials",
              user_tier: "agency",
              subscription_tier: "pro",
            },
          ],
        }),
      });
    });

    const res = await invoke();

    expect(res._getStatusCode()).toBe(200);
    expect(JSON.parse(res._getData())).toEqual({
      ok: true,
      orgId: "org_456",
      planTier: "pro",
      userTier: "agency",
      onboardingComplete: false,
    });
  });
});
