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

  it("retries on connection termination messages", async () => {
    let attempts = 0;
    const fn = jest.fn().mockImplementation(async () => {
      attempts += 1;
      if (attempts < 2) {
        // Simulate Supabase connection termination (no error code, just message)
        throw new Error("Connection terminated unexpectedly");
      }
      return "recovered";
    });

    const result = await withRetry(fn, 3);
    expect(result).toBe("recovered");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("retries on admin shutdown termination", async () => {
    let attempts = 0;
    const fn = jest.fn().mockImplementation(async () => {
      attempts += 1;
      if (attempts < 2) {
        throw new Error("terminating connection due to administrator command");
      }
      return "recovered";
    });

    const result = await withRetry(fn, 3);
    expect(result).toBe("recovered");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("throws after max retries exceeded on transient errors", async () => {
    const fn = jest.fn().mockImplementation(async () => {
      const error: any = new Error("deadlock detected");
      error.code = "40P01";
      throw error;
    });

    await expect(withRetry(fn, 2)).rejects.toThrow("deadlock detected");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("retries multiple transient PostgreSQL error codes", async () => {
    const errorCodes = ["40001", "08003", "08006", "57P03", "XX000", "57P01"];

    for (const code of errorCodes) {
      let attempts = 0;
      const fn = jest.fn().mockImplementation(async () => {
        attempts += 1;
        if (attempts < 2) {
          const error: any = new Error(`transient error ${code}`);
          error.code = code;
          throw error;
        }
        return `recovered from ${code}`;
      });

      const result = await withRetry(fn, 2);
      expect(result).toBe(`recovered from ${code}`);
    }
  });
});
