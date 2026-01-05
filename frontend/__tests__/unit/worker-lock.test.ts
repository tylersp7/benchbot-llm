import {
  acquireLock,
  releaseLock,
  __resetLocksForTest,
} from "../../lib/worker-lock";

describe("worker lock helper", () => {
  afterEach(() => {
    __resetLocksForTest();
  });

  it("acquires a lock once", async () => {
    const first = await acquireLock("job:1");
    const second = await acquireLock("job:1");
    expect(first).toBe(true);
    expect(second).toBe(false);
  });

  it("releases a lock", async () => {
    await acquireLock("job:release");
    releaseLock("job:release");
    const acquired = await acquireLock("job:release");
    expect(acquired).toBe(true);
  });
});
