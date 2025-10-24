import { describe, expect, it } from "@jest/globals";
import { withRetry } from "../../../lib/server/db";

describe("withRetry", () => {
  it("retries transient errors (PostgreSQL error codes) and resolves", async () => {
    let attempts = 0;
    const fn = jest.fn().mockImplementation(async () => {
      attempts += 1;
      if (attempts < 2) {
        // Simulate a PostgreSQL deadlock error (code 40P01)
        const error: any = new Error("deadlock detected");
        error.code = "40P01";
        throw error;
      }
      return "ok";
    });

    const result = await withRetry(fn, 2);
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-transient errors", async () => {
    const fn = jest.fn().mockRejectedValue(new Error("syntax error"));

    await expect(withRetry(fn, 2)).rejects.toThrow("syntax error");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
