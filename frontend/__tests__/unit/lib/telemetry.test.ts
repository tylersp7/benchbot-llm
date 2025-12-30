import {
  emitTelemetry,
  emitMetricSuppressed,
  emitConfidenceAdjusted,
  emitExternalFetch,
  emitCronRun,
  emitCronError,
  emitReadinessWarning,
  emitForecastGenerated,
} from "../../../lib/telemetry";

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

  describe("helper functions", () => {
    it("emitMetricSuppressed emits structured event", () => {
      emitMetricSuppressed({
        orgId: "org_456",
        metric: "leads",
        periodStart: "2025-01-01",
        periodEnd: "2025-01-31",
        reason: "low_sample_size",
        severity: "block",
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("metric_suppressed");
      expect(parsed.orgId).toBe("org_456");
      expect(parsed.metric).toBe("leads");
      expect(parsed.reason).toBe("low_sample_size");
      expect(parsed.severity).toBe("block");
    });

    it("emitConfidenceAdjusted emits with delta calculation", () => {
      emitConfidenceAdjusted({
        orgId: "org_789",
        metric: "leads",
        baseScore: 85,
        adjustedScore: 75,
        reasons: ["low_clicks", "anomaly_detected"],
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("confidence_adjusted");
      expect(parsed.orgId).toBe("org_789");
      expect(parsed.baseScore).toBe(85);
      expect(parsed.adjustedScore).toBe(75);
      expect(parsed.delta).toBe(-10);
      expect(parsed.reasons).toEqual(["low_clicks", "anomaly_detected"]);
    });

    it("emitExternalFetch emits success events", () => {
      emitExternalFetch({
        orgId: "org_111",
        source: "gtrends",
        status: "success",
        durationMs: 1250,
        signalCount: 5,
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("external_fetch");
      expect(parsed.source).toBe("gtrends");
      expect(parsed.status).toBe("success");
      expect(parsed.durationMs).toBe(1250);
      expect(parsed.signalCount).toBe(5);
    });

    it("emitExternalFetch emits error events", () => {
      emitExternalFetch({
        orgId: "org_222",
        source: "moz",
        status: "error",
        durationMs: 500,
        error: "API rate limit exceeded",
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("external_fetch");
      expect(parsed.status).toBe("error");
      expect(parsed.error).toBe("API rate limit exceeded");
    });

    it("emitCronRun emits cron execution events", () => {
      emitCronRun({
        jobName: "external-advance",
        status: "success",
        durationMs: 3500,
        processed: 12,
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("cron_run");
      expect(parsed.jobName).toBe("external-advance");
      expect(parsed.status).toBe("success");
      expect(parsed.processed).toBe(12);
    });

    it("emitCronError emits cron failure events", () => {
      emitCronError({
        jobName: "forecast-accuracy",
        error: "Database connection timeout",
        durationMs: 5000,
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("cron_error");
      expect(parsed.jobName).toBe("forecast-accuracy");
      expect(parsed.error).toBe("Database connection timeout");
      expect(parsed.status).toBe("error");
    });

    it("emitReadinessWarning emits data readiness events", () => {
      emitReadinessWarning({
        orgId: "org_333",
        metric: "CPL",
        readinessState: "gathering",
        reason: "insufficient_leads",
        currentValue: 2,
        requiredValue: 5,
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("readiness_warning");
      expect(parsed.orgId).toBe("org_333");
      expect(parsed.metric).toBe("CPL");
      expect(parsed.readinessState).toBe("gathering");
      expect(parsed.reason).toBe("insufficient_leads");
      expect(parsed.currentValue).toBe(2);
      expect(parsed.requiredValue).toBe(5);
    });

    it("emitReadinessWarning handles optional fields", () => {
      emitReadinessWarning({
        orgId: "org_444",
        metric: "leads",
        readinessState: "limited",
        reason: "recent_activation",
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("readiness_warning");
      expect(parsed.currentValue).toBeUndefined();
      expect(parsed.requiredValue).toBeUndefined();
    });

    it("emitForecastGenerated emits forecast completion events", () => {
      emitForecastGenerated({
        orgId: "org_555",
        metric: "leads",
        model: "holt_winters",
        horizon: 30,
        confidence: 0.85,
        durationMs: 1250,
        externalSignalsUsed: true,
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("forecast_generated");
      expect(parsed.orgId).toBe("org_555");
      expect(parsed.metric).toBe("leads");
      expect(parsed.model).toBe("holt_winters");
      expect(parsed.horizon).toBe(30);
      expect(parsed.confidence).toBe(0.85);
      expect(parsed.durationMs).toBe(1250);
      expect(parsed.externalSignalsUsed).toBe(true);
    });

    it("emitForecastGenerated defaults externalSignalsUsed to false", () => {
      emitForecastGenerated({
        orgId: "org_666",
        metric: "clicks",
        model: "auto",
        horizon: 7,
        confidence: 0.7,
        durationMs: 500,
      });

      expect(console.log).toHaveBeenCalledTimes(1);
      const arg = (console.log as jest.Mock).mock.calls[0][0];
      const parsed = JSON.parse(arg);
      expect(parsed.evt).toBe("forecast_generated");
      expect(parsed.externalSignalsUsed).toBe(false);
    });
  });
});
