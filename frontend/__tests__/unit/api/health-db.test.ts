import {
  describe,
  expect,
  it,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { createMocks } from "node-mocks-http";

jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(),
  getPoolStats: jest.fn(() => ({
    totalCount: 5,
    idleCount: 3,
    waitingCount: 0,
  })),
}));

import { withPgClient, getPoolStats } from "../../../lib/server/db";
import handler from "../../../pages/api/health/db";

const mockWithPgClient = withPgClient as jest.Mock;
const mockGetPoolStats = getPoolStats as jest.Mock;

const invoke = async () => {
  const { req, res } = createMocks();
  await handler(req, res);
  return res;
};

describe("/api/health/db", () => {
  let nowSpy: jest.SpyInstance<number, []>;

  beforeEach(() => {
    nowSpy = jest.spyOn(Date, "now").mockReturnValue(1_000);
    // Reset pool stats mock after resetAllMocks clears it
    mockGetPoolStats.mockReturnValue({
      totalCount: 5,
      idleCount: 3,
      waitingCount: 0,
    });
  });

  afterEach(() => {
    jest.resetAllMocks();
    nowSpy.mockRestore();
  });

  it("returns healthy when query succeeds quickly", async () => {
    mockWithPgClient.mockImplementation(async cb => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({}) // SET statement_timeout
        .mockResolvedValueOnce({ rows: [{ version: "PostgreSQL 15.1" }] }); // SELECT version()
      return await cb({ query: mockQuery });
    });
    nowSpy.mockReturnValueOnce(1_000).mockReturnValueOnce(1_050);

    const res = await invoke();
    expect(res._getStatusCode()).toBe(200);
    const body = JSON.parse(res._getData());
    expect(body.status).toBe("healthy");
    expect(body.ok).toBe(true);
    expect(body.pool).toEqual({ total: 5, idle: 3, waiting: 0 });
  });

  it("returns degraded when latency exceeds threshold", async () => {
    mockWithPgClient.mockImplementation(async cb => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce({}) // SET statement_timeout
        .mockResolvedValueOnce({ rows: [{ version: "PostgreSQL 15.1" }] }); // SELECT version()
      return await cb({ query: mockQuery });
    });
    // 300ms latency exceeds LATENCY_DEGRADED_MS (200ms) threshold
    nowSpy.mockReturnValueOnce(1_000).mockReturnValueOnce(1_300);

    const res = await invoke();
    // Degraded returns 200 - connection works, just slow
    expect(res._getStatusCode()).toBe(200);
    const body = JSON.parse(res._getData());
    expect(body.status).toBe("degraded");
    expect(body.ok).toBe(true);
  });

  it("reports down when query fails", async () => {
    mockWithPgClient.mockImplementation(async () => {
      throw new Error("connection refused");
    });

    const res = await invoke();
    expect(res._getStatusCode()).toBe(503);
    const body = JSON.parse(res._getData());
    expect(body.ok).toBe(false);
    expect(body.status).toBe("down");
  });
});
