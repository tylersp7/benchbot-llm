import { emitTelemetry } from "../../../lib/telemetry";

describe("emitTelemetry", () => {
  const originalConsoleLog = console.log;
  const originalConsoleWarn = console.warn;

  beforeEach(() => {
    console.log = jest.fn();
    console.warn = jest.fn();
  });

  afterEach(() => {
    console.log = originalConsoleLog;
    console.warn = originalConsoleWarn;
    jest.restoreAllMocks();
  });

  it("writes structured telemetry payloads to the console", () => {
    emitTelemetry("metric_suppressed", {
      orgId: "org_123",
      metric: "CPL",
      suppressedReason: "Gathering data",
    });

    expect(console.log).toHaveBeenCalledTimes(1);
    const arg = (console.log as jest.Mock).mock.calls[0][0];
    const parsed = JSON.parse(arg);
    expect(parsed.evt).toBe("metric_suppressed");
    expect(parsed.orgId).toBe("org_123");
    expect(parsed.metric).toBe("CPL");
    expect(parsed.ts).toEqual(expect.any(String));
  });

  it("logs a warning when serialization fails", () => {
    const circular: any = {};
    circular.self = circular;

    emitTelemetry("readiness_warning", { circular });

    expect(console.warn).toHaveBeenCalled();
  });
});
