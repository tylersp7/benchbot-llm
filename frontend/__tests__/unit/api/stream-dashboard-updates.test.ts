/**
 * Dashboard Updates Stream (SSE) API Tests
 *
 * Tests for the Server-Sent Events real-time streaming endpoint.
 */

import { createMocks } from "node-mocks-http";
import { EventEmitter } from "events";

// Mock dependencies before importing handler
const mockRequireAuthOrg = jest.fn();
jest.mock("@/lib/server/auth", () => ({
  requireAuthOrg: mockRequireAuthOrg,
}));

const mockDbResults: unknown[] = [];
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(
    (callback: (client: { query: jest.Mock }) => Promise<unknown>) => {
      const mockClient = {
        query: jest.fn().mockImplementation(() => {
          return mockDbResults.shift() || { rows: [] };
        }),
      };
      return callback(mockClient);
    }
  ),
}));

jest.mock("@/lib/logger", () => ({
  createLogger: () => ({
    info: jest.fn(),
    error: jest.fn(),
    setContext: jest.fn(),
  }),
}));

import handler, {
  broadcastToOrg,
} from "../../../pages/api/stream/dashboard-updates";

// Helper to create mock SSE request/response
function createSSEMocks() {
  const { req, res } = createMocks({
    method: "GET",
  });

  // Add EventEmitter for 'close' event
  const emitter = new EventEmitter();
  req.on = emitter.on.bind(emitter);
  req.emit = emitter.emit.bind(emitter);

  // Track written data
  const writtenData: string[] = [];
  res.write = jest.fn((data: string) => {
    writtenData.push(data);
    return true;
  });

  // Mock setHeader for SSE headers test
  res.setHeader = jest.fn();

  return { req, res, emitter, writtenData };
}

describe("GET /api/stream/dashboard-updates", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
    // Fake timers but keep setImmediate real for async flushing
    jest.useFakeTimers({ doNotFake: ["setImmediate"] });
    mockRequireAuthOrg.mockResolvedValue({
      orgId: "test-org-123",
      userId: "test-user-456",
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("sets correct SSE headers", async () => {
    mockDbResults.push(
      { rows: [{ spend: "1000", leads: "20", cpl: "50", roas: "2" }] },
      { rows: [{ spend: "900", leads: "18" }] }
    );

    const { req, res, emitter } = createSSEMocks();

    // Don't await - SSE handler doesn't return until disconnect
    handler(req, res);

    // Allow initial async operations to complete
    await new Promise(resolve => setImmediate(resolve));

    expect(res.setHeader).toHaveBeenCalledWith(
      "Content-Type",
      "text/event-stream"
    );
    expect(res.setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      "no-cache, no-transform"
    );
    expect(res.setHeader).toHaveBeenCalledWith("Connection", "keep-alive");

    // Clean up
    emitter.emit("close");
  });

  it("sends connected event on connection", async () => {
    mockDbResults.push(
      { rows: [{ spend: "1000", leads: "20", cpl: "50", roas: "2" }] },
      { rows: [{ spend: "900", leads: "18" }] }
    );

    const { req, res, emitter, writtenData } = createSSEMocks();

    handler(req, res);
    await new Promise(resolve => setImmediate(resolve));

    const connectedEvent = writtenData.find(d =>
      d.includes("event: connected")
    );
    expect(connectedEvent).toBeDefined();
    expect(connectedEvent).toContain("test-org-123");

    // Clean up
    emitter.emit("close");
  });

  it("sends initial metrics on connection", async () => {
    mockDbResults.push(
      { rows: [{ spend: "5000", leads: "100", cpl: "50", roas: "2.5" }] },
      { rows: [{ spend: "4500", leads: "90" }] }
    );

    const { req, res, emitter, writtenData } = createSSEMocks();

    // Start the handler (does not await - SSE is persistent)
    handler(req, res);
    // Allow async operations to complete (setImmediate runs after I/O)
    await new Promise(resolve => setImmediate(resolve));

    const metricsEvent = writtenData.find(d => d.includes("event: metrics"));
    expect(metricsEvent).toBeDefined();
    expect(metricsEvent).toContain('"spend":5000');

    // Clean up - disconnect client to stop intervals
    emitter.emit("close");
  });

  it("sends periodic ping for keep-alive", async () => {
    mockDbResults.push(
      { rows: [{ spend: "1000", leads: "20", cpl: "50", roas: "2" }] },
      { rows: [{ spend: "900", leads: "18" }] }
    );

    const { req, res, emitter, writtenData } = createSSEMocks();

    // Start the handler
    handler(req, res);
    // Let initial setup complete
    await new Promise(resolve => setImmediate(resolve));

    // Advance 15 seconds for ping
    jest.advanceTimersByTime(15000);

    const pingComment = writtenData.find(d => d.includes(": ping"));
    expect(pingComment).toBeDefined();

    // Clean up - disconnect client to stop intervals
    emitter.emit("close");
  });

  it("rejects non-GET methods", async () => {
    const { req, res } = createMocks({
      method: "POST",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res._getJSONData().error).toContain("Method not allowed");
  });

  it("returns 401 for unauthenticated requests", async () => {
    mockRequireAuthOrg.mockRejectedValueOnce(new Error("Unauthorized"));

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(res._getJSONData().error).toContain("Unauthorized");
  });

  it("cleans up on disconnect", async () => {
    mockDbResults.push(
      { rows: [{ spend: "1000", leads: "20", cpl: "50", roas: "2" }] },
      { rows: [{ spend: "900", leads: "18" }] }
    );

    const { req, res, emitter } = createSSEMocks();

    handler(req, res);
    await new Promise(resolve => setImmediate(resolve));

    // Simulate disconnect
    emitter.emit("close");

    // Verify intervals are cleared by checking no more writes after disconnect
    const writeCount = (res.write as jest.Mock).mock.calls.length;
    jest.advanceTimersByTime(60000);
    expect((res.write as jest.Mock).mock.calls.length).toBe(writeCount);
  });
});

describe("broadcastToOrg", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
    jest.useFakeTimers({ doNotFake: ["setImmediate"] });
    mockRequireAuthOrg.mockResolvedValue({
      orgId: "test-org-broadcast",
      userId: "test-user",
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("broadcasts to all connected clients for an org", async () => {
    // Push enough mock results for multiple clients
    for (let i = 0; i < 10; i++) {
      mockDbResults.push({
        rows: [{ spend: "1000", leads: "20", cpl: "50", roas: "2" }],
      });
    }

    // Connect two clients for the same org
    const client1 = createSSEMocks();
    const client2 = createSSEMocks();

    handler(client1.req, client1.res);
    handler(client2.req, client2.res);
    await new Promise(resolve => setImmediate(resolve));

    // Clear initial writes
    client1.writtenData.length = 0;
    client2.writtenData.length = 0;

    // Broadcast a refresh event
    broadcastToOrg("test-org-broadcast", {
      type: "refresh",
      timestamp: new Date().toISOString(),
      data: {
        source: "ingest",
        recordsUpdated: 150,
      },
    });

    expect(client1.writtenData.some(d => d.includes("event: refresh"))).toBe(
      true
    );
    expect(client2.writtenData.some(d => d.includes("event: refresh"))).toBe(
      true
    );

    // Clean up both clients
    client1.emitter.emit("close");
    client2.emitter.emit("close");
  });

  it("does nothing for org with no connections", () => {
    // Should not throw
    expect(() => {
      broadcastToOrg("no-connections-org", {
        type: "alert",
        timestamp: new Date().toISOString(),
        data: {
          id: "alert-001",
          severity: "warning",
          message: "Test alert",
        },
      });
    }).not.toThrow();
  });
});

describe("Metrics fetching", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
    jest.useFakeTimers({ doNotFake: ["setImmediate"] });
    mockRequireAuthOrg.mockResolvedValue({
      orgId: "test-org-metrics",
      userId: "test-user",
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("calculates delta from last hour correctly", async () => {
    mockDbResults.push(
      // Current 24h metrics
      { rows: [{ spend: "10000", leads: "200", cpl: "50", roas: "3" }] },
      // Previous hour for delta
      { rows: [{ spend: "8000", leads: "160" }] }
    );

    const { req, res, emitter, writtenData } = createSSEMocks();

    handler(req, res);
    await new Promise(resolve => setImmediate(resolve));

    const metricsEvent = writtenData.find(d => d.includes("event: metrics"));
    expect(metricsEvent).toBeDefined();

    // Parse the metrics data
    const dataMatch = metricsEvent?.match(/data: ({.*})/);
    if (dataMatch) {
      const parsed = JSON.parse(dataMatch[1]);
      expect(parsed.data.deltaFromLastHour.spend).toBe(25); // (10000-8000)/8000 * 100
      expect(parsed.data.deltaFromLastHour.leads).toBe(25); // (200-160)/160 * 100
    }

    // Clean up
    emitter.emit("close");
  });

  it("handles zero previous values gracefully", async () => {
    mockDbResults.push(
      { rows: [{ spend: "5000", leads: "100", cpl: "50", roas: "2" }] },
      { rows: [{ spend: "0", leads: "0" }] } // Zero previous
    );

    const { req, res, emitter, writtenData } = createSSEMocks();

    handler(req, res);
    await new Promise(resolve => setImmediate(resolve));

    const metricsEvent = writtenData.find(d => d.includes("event: metrics"));
    expect(metricsEvent).toBeDefined();

    const dataMatch = metricsEvent?.match(/data: ({.*})/);
    if (dataMatch) {
      const parsed = JSON.parse(dataMatch[1]);
      expect(parsed.data.deltaFromLastHour.spend).toBe(0); // Avoid division by zero
    }

    // Clean up
    emitter.emit("close");
  });
});
