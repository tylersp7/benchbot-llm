import { throttle, resetThrottle } from "../../../lib/external/ratelimit";

describe("external rate limiter", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2025-01-01T00:00:00.000Z"));
    resetThrottle();
  });

  afterEach(() => {
    resetThrottle();
    jest.useRealTimers();
  });

  it("delays when bucket tokens are exhausted", async () => {
    const executed: string[] = [];

    const invoke = async (label: string) => {
      await throttle("bucket:test", 2); // 2 qps ⇒ capacity 2
      executed.push(label);
    };

    await Promise.all([invoke("first"), invoke("second")]);
    expect(executed).toEqual(["first", "second"]);

    const third = invoke("third");
    await Promise.resolve();
    let resolved = false;
    third.then(() => {
      resolved = true;
    });

    // Advance less than the required 500ms for the third token.
    jest.advanceTimersByTime(400);
    await Promise.resolve();
    expect(resolved).toBe(false);
    expect(executed).toEqual(["first", "second"]);

    // Advance enough time to refill another token.
    jest.advanceTimersByTime(200);
    await third;
    expect(resolved).toBe(true);
    expect(executed).toEqual(["first", "second", "third"]);
  });

  it("skips throttling when rate is non-positive", async () => {
    await expect(throttle("bucket:none", 0)).resolves.toBeUndefined();
    await expect(throttle("bucket:none", -5)).resolves.toBeUndefined();
  });

  it("separates buckets independently", async () => {
    const order: string[] = [];

    const invoke = async (bucket: string, label: string) => {
      await throttle(bucket, 1);
      order.push(label);
    };

    const a = invoke("bucket:A", "A1");
    const b = invoke("bucket:B", "B1");

    await Promise.all([a, b]);
    expect(new Set(order)).toEqual(new Set(["A1", "B1"]));
  });
});
