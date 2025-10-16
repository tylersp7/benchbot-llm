/**
 * @jest-environment jsdom
 */

import { performance } from 'perf_hooks';

import {
  ServerPerformanceMonitor,
  PERFORMANCE_BUDGETS,
} from "../../lib/performance-monitor";

const MB = (value: number) => value * 1024 * 1024;

describe("ServerPerformanceMonitor", () => {
  let monitor: ServerPerformanceMonitor;
  let memorySpy: jest.SpyInstance<NodeJS.MemoryUsage, []>;
  let cpuSpy: jest.SpyInstance<NodeJS.CpuUsage, [NodeJS.CpuUsage?]>;
  let dateSpy: jest.SpyInstance<number, []>;

  const configureSpies = (
    endTime = 10_500,
    finalMemory: NodeJS.MemoryUsage = endMemory
  ) => {
    memorySpy.mockReset();
    memorySpy
      .mockReturnValueOnce(startMemory)
      .mockReturnValueOnce(finalMemory)
      .mockReturnValue(finalMemory);

    cpuSpy.mockReset();
    cpuSpy
      .mockReturnValueOnce(startCpu)
      .mockReturnValueOnce(endCpu)
      .mockReturnValue(endCpu);

    dateSpy.mockReset();
    dateSpy.mockReturnValueOnce(1_000).mockReturnValueOnce(endTime);
  };

  const startMemory: NodeJS.MemoryUsage = {
    rss: MB(120),
    heapTotal: MB(400),
    heapUsed: MB(150),
    external: MB(10),
    arrayBuffers: MB(2),
  };

  const endMemory: NodeJS.MemoryUsage = {
    rss: MB(140),
    heapTotal: MB(400),
    heapUsed: MB(220),
    external: MB(12),
    arrayBuffers: MB(3),
  };

  const startCpu: NodeJS.CpuUsage = { user: 1_000_000, system: 500_000 };
  const endCpu: NodeJS.CpuUsage = { user: 3_500_000, system: 1_200_000 };

  beforeEach(() => {
    monitor = new ServerPerformanceMonitor();

    memorySpy = jest
      .spyOn(process, "memoryUsage")
      .mockReturnValue(startMemory);

    cpuSpy = jest.spyOn(process, "cpuUsage").mockReturnValue(startCpu);

    dateSpy = jest.spyOn(Date, "now").mockReturnValue(1_000);

    configureSpies();
  });

  afterEach(() => {
    memorySpy.mockRestore();
    cpuSpy.mockRestore();
    dateSpy.mockRestore();
  });

  test("tracks request performance and flags budget violations", () => {
    monitor.trackRequest("req-1", "/api/reportGeneration");
    const result = monitor.completeRequest("req-1", 200);

    expect(result).not.toBeNull();
    expect(result?.duration).toBe(9_500);
    expect(result?.violation).toContain("Exceeded budget");
    expect(result?.memoryDelta.heapUsed).toBe(
      endMemory.heapUsed - startMemory.heapUsed
    );
    expect(result?.cpuDelta.user).toBeGreaterThan(0);

    const metrics = monitor.getMetrics();
    const endpointMetrics = metrics["endpoint_/api/reportGeneration"];
    expect(endpointMetrics.count).toBe(1);
    expect(endpointMetrics.violations).toBe(1);
    expect(endpointMetrics.maxDuration).toBe(9_500);
  });

  test("reports health issues when budgets are breached", () => {
    monitor.trackRequest("req-1", "/api/reportGeneration");
    monitor.completeRequest("req-1", 200);

    const health = monitor.checkHealth();
    expect(health.status).toBe("degraded");
    expect(health.issues).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Memory usage exceeds"),
        expect.stringContaining("endpoint_/api/reportGeneration"),
      ])
    );
  });

  test("returns null when completing unknown requests", () => {
    const result = monitor.completeRequest("missing-request", 200);
    expect(result).toBeNull();
  });

  test("honours API performance budgets", () => {
    configureSpies(
      1_000 + PERFORMANCE_BUDGETS.apiPerformance.reportGeneration - 500
    );

    monitor.trackRequest("req-fast", "/api/reportGeneration");
    const result = monitor.completeRequest("req-fast", 200);

    expect(result?.violation).toBeUndefined();
    const metrics = monitor.getMetrics();
    expect(metrics["endpoint_/api/reportGeneration"].violations).toBe(0);
  });
});
