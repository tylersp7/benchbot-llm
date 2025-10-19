import { describe, expect, it, jest } from "@jest/globals";
import { withExternalRetry } from "../../../lib/external/retry";

describe("withExternalRetry", () => {
  it("retries transient errors", async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new Error("Network timeout"))
      .mockResolvedValue({ ok: true });
    const onRetry = jest.fn();

    const result = await withExternalRetry(fn, { retries: 2, onRetry });
    expect(result).toEqual({ ok: true });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalled();
  });

  it("does not retry non-transient errors", async () => {
    const fn = jest.fn().mockRejectedValue(new Error("Invalid request"));
    await expect(withExternalRetry(fn, { retries: 2 })).rejects.toThrow(
      "Invalid request"
    );
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
