import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/external-advance";
import {
  validateCronRequest,
  createCronTimer,
  validateCronMethod,
} from "../../../../lib/cron-middleware";
import { upsertIntervalTuning } from "../../../../lib/server/forecast-interval-tuning";

jest.mock("../../../../lib/cron-middleware", () => ({
  validateCronRequest: jest.fn(),
  createCronTimer: jest.fn(),
  validateCronMethod: jest.fn(),
}));

jest.mock("../../../../lib/server/db", () => {
  const query = jest.fn();
  return {
    withPgClient: jest.fn(async (cb: any) => cb({ query })),
    __query: query,
  };
});

jest.mock("../../../../lib/server/forecast-interval-tuning", () => ({
  upsertIntervalTuning: jest.fn(),
}));

const mockValidateCronRequest = validateCronRequest as jest.Mock;
const mockCreateCronTimer = createCronTimer as jest.Mock;
const mockValidateCronMethod = validateCronMethod as jest.Mock;
const clientModule = jest.requireMock("../../../../lib/server/db") as {
  withPgClient: jest.Mock;
  __query: jest.Mock;
};
const query = clientModule.__query;
const mockUpsertIntervalTuning = upsertIntervalTuning as jest.Mock;

const invoke = async (method = "GET") => {
  const { req, res } = createMocks({
    method,
  });
  await handler(req, res);
  return res;
};

describe("/api/cron/external-advance", () => {
  const originalEnv = process.env.EXTERNAL_ADVANCED;

  beforeEach(() => {
    jest.clearAllMocks();
    query.mockReset();
    process.env.EXTERNAL_ADVANCED = originalEnv;
    mockValidateCronMethod.mockReturnValue(true);
    mockValidateCronRequest.mockReturnValue({ authorized: true, status: 200 });
    mockCreateCronTimer.mockReturnValue({
      logComplete: jest.fn(),
      getResult: () => ({ durationMs: 5 }),
    });
  });

  afterAll(() => {
    process.env.EXTERNAL_ADVANCED = originalEnv;
  });

  it("rejects non-GET methods", async () => {
    mockValidateCronMethod.mockReturnValue(false);
    const res = await invoke("POST");
    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader("Allow")).toBe("GET");
  });

  it("returns disabled payload when feature flag is off", async () => {
    process.env.EXTERNAL_ADVANCED = "0";
    const res = await invoke();
    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.disabled).toBe(true);
    expect(mockUpsertIntervalTuning).not.toHaveBeenCalled();
  });

  it("processes aggregates and inserts competitors when enabled", async () => {
    process.env.EXTERNAL_ADVANCED = "1";

    query
      .mockResolvedValueOnce({
        rows: [
          {
            org_id: "org_1",
            metric: "leads",
            horizon_days: 7,
            avg_smape: 0.2,
            avg_coverage: 0.78,
            avg_crps: 12,
            avg_forecast_p50: 100,
            sample_count: 5,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rowCount: 2 });

    mockUpsertIntervalTuning.mockResolvedValueOnce(1);

    const res = await invoke();
    expect(res._getStatusCode()).toBe(200);

    expect(mockUpsertIntervalTuning).toHaveBeenCalledWith([
      expect.objectContaining({
        orgId: "org_1",
        metric: "leads",
        horizonDays: 7,
        crps: 12,
      }),
    ]);

    const payload = JSON.parse(res._getData());
    expect(payload.processed).toBe(1);
    expect(payload.competitors).toBe(2);
  });

  it("propagates unauthorized responses", async () => {
    mockValidateCronRequest.mockReturnValue({
      authorized: false,
      status: 401,
      error: "unauthorized",
    });

    const res = await invoke();
    expect(res._getStatusCode()).toBe(401);
    expect(JSON.parse(res._getData())).toEqual({ error: "unauthorized" });
  });
});
