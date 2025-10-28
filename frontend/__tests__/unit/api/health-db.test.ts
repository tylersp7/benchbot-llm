import { describe, expect, it, jest, beforeEach, afterEach } from "@jest/globals";
import { createMocks } from "node-mocks-http";

jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

import { withPgClient } from "../../../lib/server/db";
import handler from "../../../pages/api/health/db";

const mockWithPgClient = withPgClient as jest.Mock;

const invoke = async () => {
  const { req, res } = createMocks();
  await handler(req, res);
  return res;
};

describe("/api/health/db", () => {
  let nowSpy: jest.SpyInstance<number, []>;

  beforeEach(() => {
    nowSpy = jest.spyOn(Date, "now").mockReturnValue(1_000);
  });

  afterEach(() => {
    jest.resetAllMocks();
    nowSpy.mockRestore();
  });

  it("returns healthy when query succeeds quickly", async () => {
    mockWithPgClient.mockImplementation(async cb => {
      await cb({ query: jest.fn().mockResolvedValue({ rows: [{ ok: 1 }] }) });
    });
    nowSpy.mockReturnValueOnce(1_000).mockReturnValueOnce(1_050);

    const res = await invoke();
    expect(res._getStatusCode()).toBe(200);
    const body = JSON.parse(res._getData());
    expect(body.status).toBe("healthy");
    expect(body.ok).toBe(true);
  });

  it("returns degraded when latency exceeds threshold", async () => {
    mockWithPgClient.mockImplementation(async cb => {
      await cb({ query: jest.fn().mockResolvedValue({ rows: [{ ok: 1 }] }) });
    });
    nowSpy.mockReturnValueOnce(1_000).mockReturnValueOnce(1_300);

    const res = await invoke();
    expect(res._getStatusCode()).toBe(503);
    const body = JSON.parse(res._getData());
    expect(body.status).toBe("degraded");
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
