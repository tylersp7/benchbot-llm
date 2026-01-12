/**
 * Redis Cloud Pub/Sub Tests
 *
 * Tests real-time messaging, channel subscriptions,
 * and typed event publishers.
 */

// Mock config first
jest.mock("../../../../lib/redis-cloud/config", () => ({
  isRedisCloudAvailable: jest.fn(),
  REDIS_CLOUD_CONFIG: {
    enabled: true,
    url: "redis://localhost:6379",
    keyPrefix: "benchbot:test",
    env: "test",
    connection: {
      connectTimeoutMs: 5000,
    },
    logging: { enabled: false, level: "error" },
  },
}));

// Mock ioredis
const mockSubscribe = jest.fn().mockResolvedValue(1);
const mockUnsubscribe = jest.fn().mockResolvedValue(1);
const mockPublish = jest.fn().mockResolvedValue(1);
const mockOn = jest.fn();
const mockQuit = jest.fn().mockResolvedValue("OK");

const mockSubscriberClient = {
  status: "ready",
  subscribe: mockSubscribe,
  unsubscribe: mockUnsubscribe,
  on: mockOn,
  quit: mockQuit,
};

const mockPublisherClient = {
  status: "ready",
  publish: mockPublish,
};

jest.mock("ioredis", () => {
  return jest.fn().mockImplementation(() => mockSubscriberClient);
});

// Mock the client module for publishing
jest.mock("../../../../lib/redis-cloud/client", () => ({
  getRedisCloudClient: jest.fn(() => mockPublisherClient),
  buildKey: jest.fn((...parts: string[]) => `benchbot:test:${parts.join(":")}`),
}));

import { isRedisCloudAvailable } from "../../../../lib/redis-cloud/config";
import {
  CHANNELS,
  subscribe,
  publish,
  publishEvent,
  notifyReportReady,
  notifyForecastComplete,
  notifySyncComplete,
  notifyAlertTriggered,
  closeSubscriber,
} from "../../../../lib/redis-cloud/pubsub";

const mockIsRedisCloudAvailable = isRedisCloudAvailable as jest.Mock;

describe("Redis Cloud Pub/Sub", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRedisCloudAvailable.mockReturnValue(true);
    mockSubscriberClient.status = "ready";
  });

  afterEach(async () => {
    // Clean up subscriber state
    await closeSubscriber();
  });

  describe("CHANNELS", () => {
    it("defines standard channel names", () => {
      expect(CHANNELS.REPORT_READY).toBe("report:ready");
      expect(CHANNELS.FORECAST_COMPLETE).toBe("forecast:complete");
      expect(CHANNELS.SYNC_COMPLETE).toBe("sync:complete");
      expect(CHANNELS.ALERT_TRIGGERED).toBe("alert:triggered");
      expect(CHANNELS.DASHBOARD_UPDATE).toBe("dashboard:update");
      expect(CHANNELS.NOTIFICATION).toBe("notification");
    });
  });

  describe("subscribe", () => {
    it("returns null when Redis Cloud unavailable", async () => {
      mockIsRedisCloudAvailable.mockReturnValue(false);

      const unsubscribe = await subscribe(CHANNELS.REPORT_READY, () => {});

      expect(unsubscribe).toBeNull();
    });

    it("subscribes to channel and returns unsubscribe function", async () => {
      const handler = jest.fn();
      const unsubscribe = await subscribe(CHANNELS.REPORT_READY, handler);

      expect(unsubscribe).toBeInstanceOf(Function);
      expect(mockSubscribe).toHaveBeenCalled();
    });

    it("adds multiple handlers to same channel", async () => {
      const handler1 = jest.fn();
      const handler2 = jest.fn();

      await subscribe(CHANNELS.REPORT_READY, handler1);
      await subscribe(CHANNELS.REPORT_READY, handler2);

      // Should only subscribe to Redis once
      expect(mockSubscribe).toHaveBeenCalledTimes(1);
    });

    it("unsubscribes when last handler removed", async () => {
      const handler = jest.fn();
      const unsubscribe = await subscribe(CHANNELS.FORECAST_COMPLETE, handler);

      await unsubscribe!();

      expect(mockUnsubscribe).toHaveBeenCalled();
    });
  });

  describe("publish", () => {
    it("returns null when Redis Cloud unavailable", async () => {
      mockIsRedisCloudAvailable.mockReturnValue(false);

      const result = await publish(CHANNELS.REPORT_READY, "test");

      expect(result).toBeNull();
    });

    it("publishes string message", async () => {
      const result = await publish(CHANNELS.REPORT_READY, "test message");

      expect(result).toBe(1);
      expect(mockPublish).toHaveBeenCalledWith(
        "benchbot:test:pubsub:report:ready",
        "test message"
      );
    });

    it("publishes object message as JSON", async () => {
      const payload = { reportId: "123", status: "complete" };
      await publish(CHANNELS.REPORT_READY, payload);

      expect(mockPublish).toHaveBeenCalledWith(
        "benchbot:test:pubsub:report:ready",
        JSON.stringify(payload)
      );
    });

    it("handles publish errors gracefully", async () => {
      mockPublish.mockRejectedValueOnce(new Error("Publish failed"));

      const result = await publish(CHANNELS.REPORT_READY, "test");

      expect(result).toBeNull();
    });
  });

  describe("publishEvent", () => {
    it("adds timestamp to event payload", async () => {
      const event = { type: "test_event", data: "value" };
      await publishEvent(CHANNELS.NOTIFICATION, event);

      const publishedData = JSON.parse(mockPublish.mock.calls[0][1]);
      expect(publishedData.type).toBe("test_event");
      expect(publishedData.timestamp).toBeDefined();
    });

    it("preserves custom timestamp if provided", async () => {
      const customTime = "2024-01-01T00:00:00Z";
      const event = { type: "test", timestamp: customTime };
      await publishEvent(CHANNELS.NOTIFICATION, event);

      const publishedData = JSON.parse(mockPublish.mock.calls[0][1]);
      expect(publishedData.timestamp).toBe(customTime);
    });
  });

  describe("typed event publishers", () => {
    describe("notifyReportReady", () => {
      it("publishes report ready event", async () => {
        await notifyReportReady({
          reportId: "r123",
          orgId: "org456",
          userId: "user789",
          format: "pdf",
        });

        expect(mockPublish).toHaveBeenCalled();
        const publishedData = JSON.parse(mockPublish.mock.calls[0][1]);
        expect(publishedData.type).toBe("report_ready");
        expect(publishedData.reportId).toBe("r123");
        expect(publishedData.orgId).toBe("org456");
      });
    });

    describe("notifyForecastComplete", () => {
      it("publishes forecast complete event", async () => {
        await notifyForecastComplete({
          forecastId: "f123",
          orgId: "org456",
          modelKey: "prophet",
          success: true,
        });

        const publishedData = JSON.parse(mockPublish.mock.calls[0][1]);
        expect(publishedData.type).toBe("forecast_complete");
        expect(publishedData.forecastId).toBe("f123");
        expect(publishedData.success).toBe(true);
      });
    });

    describe("notifySyncComplete", () => {
      it("publishes sync complete event", async () => {
        await notifySyncComplete({
          orgId: "org456",
          source: "google_ads",
          recordsProcessed: 1500,
        });

        const publishedData = JSON.parse(mockPublish.mock.calls[0][1]);
        expect(publishedData.type).toBe("sync_complete");
        expect(publishedData.source).toBe("google_ads");
        expect(publishedData.recordsProcessed).toBe(1500);
      });
    });

    describe("notifyAlertTriggered", () => {
      it("publishes alert triggered event", async () => {
        await notifyAlertTriggered({
          alertId: "a123",
          orgId: "org456",
          alertType: "spend_anomaly",
          severity: "warning",
          message: "Spend exceeded threshold",
        });

        const publishedData = JSON.parse(mockPublish.mock.calls[0][1]);
        expect(publishedData.type).toBe("alert_triggered");
        expect(publishedData.alertType).toBe("spend_anomaly");
        expect(publishedData.severity).toBe("warning");
      });
    });
  });

  describe("closeSubscriber", () => {
    it("closes connection and clears handlers", async () => {
      // Subscribe first to create connection
      await subscribe(CHANNELS.REPORT_READY, () => {});

      await closeSubscriber();

      expect(mockQuit).toHaveBeenCalled();
    });

    it("handles quit errors gracefully", async () => {
      await subscribe(CHANNELS.REPORT_READY, () => {});
      mockQuit.mockRejectedValueOnce(new Error("Quit failed"));

      // Should not throw
      await expect(closeSubscriber()).resolves.not.toThrow();
    });
  });
});
