import { createMocks } from "node-mocks-http";
import handler from "../../../../pages/api/cron/pull-public-data";

jest.mock("../../../../lib/server/db", () => {
  const query = jest.fn();
  return {
    withPgClient: jest.fn(async (cb: any) => cb({ query })),
    __query: query,
  };
});

const dbModule = jest.requireMock("../../../../lib/server/db") as {
  withPgClient: jest.Mock;
  __query: jest.Mock;
};
const query = dbModule.__query;

describe("/api/cron/pull-public-data", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    query.mockReset();
  });

  const invoke = async (queryString?: string) => {
    const { req, res } = createMocks({
      method: "POST",
      url: queryString
        ? `/api/cron/pull-public-data?${queryString}`
        : undefined,
    });
    await handler(req, res);
    return res;
  };

  it("skips when a recent run exists (<6h)", async () => {
    query.mockResolvedValueOnce({ rows: [{ last_ts: new Date() }] });

    const res = await invoke();

    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.skipped).toBe(true);
    expect(payload.reason).toBe("recent_run");
    expect(query).toHaveBeenCalledTimes(1); // only the freshness check
  });

  it("forces run when force flag provided", async () => {
    query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 1 }] }) // ensureCategory first point
      .mockResolvedValueOnce({}) // insert point 1
      .mockResolvedValueOnce({ rows: [{ id: 1 }] }) // ensureCategory second point
      .mockResolvedValueOnce({}) // insert point 2
      .mockResolvedValueOnce({}) // COMMIT
      .mockResolvedValueOnce({}); // fetch log insert

    const res = await invoke("force=1");

    expect(res._getStatusCode()).toBe(200);
    const payload = JSON.parse(res._getData());
    expect(payload.skipped).toBe(false);
    expect(payload.inserted).toBeGreaterThanOrEqual(1);
    expect(query).toHaveBeenCalled();
  });
});
