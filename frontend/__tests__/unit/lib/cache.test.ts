import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { cache, cachedJson } from "../../../lib/cache";

describe("cachedJson", () => {
  afterEach(async () => {
    await cache.clear();
    jest.useRealTimers();
  });

  it("memoizes results within the TTL", async () => {
    const fn = jest.fn().mockResolvedValue({ value: 42 });

    const first = await cachedJson("test-key", 300, fn);
    const second = await cachedJson("test-key", 300, fn);

    expect(first).toEqual({ value: 42 });
    expect(second).toEqual({ value: 42 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("recomputes after TTL expires", async () => {
    jest.useFakeTimers();
    const fn = jest.fn().mockResolvedValue({ refreshed: true });

    await cachedJson("expiring-key", 1, fn);
    expect(fn).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1100);
    await cachedJson("expiring-key", 1, fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
