import { describe, expect, it, jest } from "@jest/globals";
import { withResendRetry } from "../../../lib/email/resend-retry";

const makeResponse = (status: number): Response =>
  ({ status }) as unknown as Response;

describe("withResendRetry", () => {
  it("retries transient errors", async () => {
    const fetchFn = jest
      .fn()
      .mockRejectedValueOnce({ response: makeResponse(503) })
      .mockResolvedValue({ ok: true });

    const logger = { warn: jest.fn() };

    const result = await withResendRetry(fetchFn, { retries: 2, logger });
    expect(result).toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalled();
  });

  it("does not retry non-transient failures", async () => {
    const fetchFn = jest
      .fn()
      .mockRejectedValue({ response: makeResponse(400) });

    await expect(withResendRetry(fetchFn, { retries: 2 })).rejects.toBeTruthy();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
