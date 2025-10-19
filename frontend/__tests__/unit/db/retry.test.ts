import { describe, expect, it } from "@jest/globals";
import { withDbRetry } from "../../../lib/db/retry";

describe("withDbRetry", () => {
  it("retries transient errors and resolves", async () => {
    let attempts = 0;
    const fn = jest.fn().mockImplementation(async () => {
      attempts += 1;
      if (attempts < 2) {
        const error = new Error("deadlock detected");
        throw error;
      }
      return "ok";
    });

    const result = await withDbRetry(fn, 2);
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-transient errors", async () => {
    const fn = jest.fn().mockRejectedValue(new Error("syntax error"));

    await expect(withDbRetry(fn, 2)).rejects.toThrow("syntax error");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
