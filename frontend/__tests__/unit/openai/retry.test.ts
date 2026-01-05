import { describe, expect, it, jest } from "@jest/globals";
import { withOpenAIRetry } from "../../../lib/openai/retry";

describe("withOpenAIRetry", () => {
  it("retries transient OpenAI errors", async () => {
    let attempts = 0;
    const fn = jest.fn().mockImplementation(async () => {
      attempts += 1;
      if (attempts < 2) {
        const error = new Error("Rate limit exceeded");
        (error as any).status = 429;
        throw error;
      }
      return { ok: true };
    });

    const logger = { warn: jest.fn() };
    const result = await withOpenAIRetry(fn, { retries: 2, logger });
    expect(result).toEqual({ ok: true });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalled();
  });

  it("does not retry non-transient errors", async () => {
    const fn = jest.fn().mockRejectedValue(new Error("Invalid request"));
    await expect(withOpenAIRetry(fn, { retries: 2 })).rejects.toThrow(
      "Invalid request"
    );
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
