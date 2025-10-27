import handler from "../../pages/api/reports/history";
import { createMocks } from "node-mocks-http";

jest.mock(
  "@/lib/server/auth",
  () => ({
    __esModule: true,
    authenticateApiRequest: jest.fn(() => ({
      orgId: "org_1",
      userId: "user_1",
      role: "VIEWER",
    })),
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
    withPgClient: jest.fn(async (callback: any) => {
      const client = { query: jest.fn() };
      return callback(client);
    }),
  }),
  { virtual: true }
);

jest.mock("../../lib/external/signals-db", () => ({
  loadSignalsForRuns: jest.fn(),
}));

const { withPgClient } = jest.requireMock("@/lib/server/db") as {
  withPgClient: jest.Mock;
};
const { loadSignalsForRuns } = jest.requireMock(
  "../../lib/external/signals-db"
) as {
  loadSignalsForRuns: jest.Mock;
};
const { logAudit } = jest.requireMock("@/lib/server/authz") as {
  logAudit: jest.Mock;
};
const mockLogAudit = logAudit as jest.Mock;

describe("reports history API", () => {
  beforeEach(() => {
    (withPgClient as jest.Mock).mockClear();
    (loadSignalsForRuns as jest.Mock).mockClear();
    mockLogAudit.mockClear();
  });

  it("returns serialized history with external runs", async () => {
    const mockQuery = jest.fn();
    (withPgClient as jest.Mock).mockImplementation(async (callback: any) => {
      const client = { query: mockQuery };
      return callback(client);
    });

    mockQuery.mockImplementation(sql => {
      if (typeof sql === "string" && sql.includes("FROM reports")) {
        return Promise.resolve({
          rows: [
            {
              id: "report_1",
              created_at: new Date("2025-01-10T00:00:00Z"),
              client_slug: "client",
              period_start: new Date("2025-01-01"),
              period_end: new Date("2025-01-07"),
              base_confidence: 70,
              adjusted_confidence: 80,
              dto: { client_name: "Acme", period_label: "Current" },
            },
          ],
        });
      }
      if (typeof sql === "string" && sql.includes("FROM report_signal_links")) {
        return Promise.resolve({
          rows: [{ report_id: "report_1", run_id: "run_1" }],
        });
      }
      return Promise.resolve({ rows: [] });
    });

    (loadSignalsForRuns as jest.Mock).mockResolvedValue([
      {
        runId: "run_1",
        source: "semrush",
        weekEnd: "2025-01-07",
        termSetId: null,
        termSetKind: "category",
        terms: ["crm"],
        signals: [
          {
            source: "semrush",
            metric: "demand_index",
            label: "Demand",
            value: 0.8,
            ts: "2025-01-07",
          },
        ],
        annotations: ["Demand rising"],
      },
    ]);

    const { req, res } = createMocks({ method: "GET" });
    await handler(req as any, res as any);

    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.history).toHaveLength(1);
    expect(payload.history[0].externalRuns[0].signals[0].label).toBe("Demand");
  });
});
