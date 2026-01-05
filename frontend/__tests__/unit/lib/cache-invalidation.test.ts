import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import {
  buildSummaryCacheKey,
  cachedJson,
  invalidateSummaryCaches,
} from "../../../lib/cache";

describe("cache invalidation helpers", () => {
  beforeEach(async () => {
    await invalidateSummaryCaches(
      "org_test",
      new Date("2025-01-01"),
      new Date("2025-01-07"),
      {
        includeWeek: false,
        includeMonth: false,
      }
    );
  });

  it("builds deterministic summary cache keys", () => {
    const key = buildSummaryCacheKey(
      "org_1",
      new Date("2025-01-01"),
      new Date("2025-01-07")
    );
    expect(key).toBe("summary:org_1:2025-01-01:2025-01-07");
  });

  it("invalidates period, weekly, and monthly keys", async () => {
    const periodStart = new Date("2025-01-01");
    const periodEnd = new Date("2025-01-07");

    const load = jest.fn().mockResolvedValue({ ok: true });
    const seed = buildSummaryCacheKey("org_2", periodStart, periodEnd);

    await cachedJson(seed, 300, load);
    await invalidateSummaryCaches("org_2", periodStart, periodEnd, {
      includeWeek: true,
      includeMonth: true,
    });

    await cachedJson(seed, 300, load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
