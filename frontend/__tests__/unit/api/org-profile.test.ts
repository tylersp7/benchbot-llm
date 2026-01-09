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
                has_dashboard_config: false,
                connected_sources_count: 0,
                synced_sources_count: 0,
              },
            ],
          };
        }),
      });
    });

    const res = await invoke();

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.orgId).toBe("org_123");
    expect(data.planTier).toBe("essentials");
    expect(data.userTier).toBe("agency");
    expect(data.onboardingComplete).toBe(false);
    expect(data.dashboardState).toBe("onboarding_incomplete");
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
              has_dashboard_config: false,
              connected_sources_count: 0,
              synced_sources_count: 0,
            },
          ],
        }),
      });
    });

    const res = await invoke();

    expect(res._getStatusCode()).toBe(200);
    const data = JSON.parse(res._getData());
    expect(data.ok).toBe(true);
    expect(data.orgId).toBe("org_456");
    expect(data.planTier).toBe("pro");
    expect(data.userTier).toBe("agency");
  });

  describe("dashboard state", () => {
    it("returns onboarding_incomplete when no dashboard config exists", async () => {
      mockAuth.mockResolvedValueOnce({ orgId: "org_new" });
      mockWithPgClient.mockImplementationOnce(async (cb: any) => {
        return cb({
          query: jest.fn().mockResolvedValue({
            rows: [
              {
                plan_tier: "essentials",
                user_tier: "founder",
                subscription_tier: "essentials",
                has_dashboard_config: false,
                connected_sources_count: 0,
                synced_sources_count: 0,
              },
            ],
          }),
        });
      });

      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(res._getStatusCode()).toBe(200);
      expect(data.dashboardState).toBe("onboarding_incomplete");
      expect(data.onboardingComplete).toBe(false);
    });

    it("returns sources_unlinked when config exists but no connected sources", async () => {
      mockAuth.mockResolvedValueOnce({ orgId: "org_configured" });
      mockWithPgClient.mockImplementationOnce(async (cb: any) => {
        return cb({
          query: jest.fn().mockResolvedValue({
            rows: [
              {
                plan_tier: "essentials",
                user_tier: "founder",
                subscription_tier: "essentials",
                has_dashboard_config: true,
                connected_sources_count: 0,
                synced_sources_count: 0,
              },
            ],
          }),
        });
      });

      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(res._getStatusCode()).toBe(200);
      expect(data.dashboardState).toBe("sources_unlinked");
      expect(data.onboardingComplete).toBe(true);
      expect(data.connectedSourcesCount).toBe(0);
    });

    it("returns sync_in_progress when sources connected but not synced", async () => {
      mockAuth.mockResolvedValueOnce({ orgId: "org_syncing" });
      mockWithPgClient.mockImplementationOnce(async (cb: any) => {
        return cb({
          query: jest.fn().mockResolvedValue({
            rows: [
              {
                plan_tier: "essentials",
                user_tier: "founder",
                subscription_tier: "essentials",
                has_dashboard_config: true,
                connected_sources_count: 2,
                synced_sources_count: 0,
              },
            ],
          }),
        });
      });

      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(res._getStatusCode()).toBe(200);
      expect(data.dashboardState).toBe("sync_in_progress");
      expect(data.connectedSourcesCount).toBe(2);
      expect(data.syncedSourcesCount).toBe(0);
    });

    it("returns ready when sources are connected and synced", async () => {
      mockAuth.mockResolvedValueOnce({ orgId: "org_ready" });
      mockWithPgClient.mockImplementationOnce(async (cb: any) => {
        return cb({
          query: jest.fn().mockResolvedValue({
            rows: [
              {
                plan_tier: "essentials",
                user_tier: "founder",
                subscription_tier: "essentials",
                has_dashboard_config: true,
                connected_sources_count: 3,
                synced_sources_count: 2,
              },
            ],
          }),
        });
      });

      const res = await invoke();
      const data = JSON.parse(res._getData());

      expect(res._getStatusCode()).toBe(200);
      expect(data.dashboardState).toBe("ready");
      expect(data.connectedSourcesCount).toBe(3);
      expect(data.syncedSourcesCount).toBe(2);
    });
  });
});
