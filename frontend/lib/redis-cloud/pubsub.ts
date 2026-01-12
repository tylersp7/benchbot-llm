/**
 * Redis Cloud Pub/Sub
 *
 * Real-time messaging using Redis Cloud's native pub/sub capabilities.
 * Perfect for:
 * - Real-time notifications (report ready, forecast complete)
 * - Live dashboard updates
 * - Cross-instance communication in serverless
 * - Event broadcasting
 *
 * NOTE: Pub/Sub requires a dedicated connection (separate from regular commands).
 * This module manages subscriber connections automatically.
 */

import Redis from "ioredis";
import { REDIS_CLOUD_CONFIG, isRedisCloudAvailable } from "./config";
import { buildKey } from "./client";

// Dedicated subscriber connection (pub/sub requires separate connection)
let subscriberClient: Redis | null = null;

// Message handlers by channel
type MessageHandler = (message: string, channel: string) => void | Promise<void>;
const channelHandlers = new Map<string, Set<MessageHandler>>();

// ============================================================================
// Logging
// ============================================================================

function log(
  level: "debug" | "info" | "warn" | "error",
  message: string,
  meta?: Record<string, unknown>
): void {
  if (!REDIS_CLOUD_CONFIG.logging.enabled) return;

  const levels = ["debug", "info", "warn", "error"];
  const configLevel = levels.indexOf(REDIS_CLOUD_CONFIG.logging.level);
  const msgLevel = levels.indexOf(level);

  if (msgLevel >= configLevel) {
    const prefix = `[RedisCloud:PubSub]`;
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : "";
    console[level](`${prefix} ${message}${metaStr}`);
  }
}

// ============================================================================
// Subscriber Connection
// ============================================================================

/**
 * Get or create dedicated subscriber connection
 */
function getSubscriberClient(): Redis | null {
  if (!isRedisCloudAvailable()) {
    return null;
  }

  if (subscriberClient && subscriberClient.status === "ready") {
    return subscriberClient;
  }

  const url = REDIS_CLOUD_CONFIG.url!;

  try {
    log("info", "Creating pub/sub subscriber connection");

    subscriberClient = new Redis(url, {
      connectTimeout: REDIS_CLOUD_CONFIG.connection.connectTimeoutMs,
      maxRetriesPerRequest: null, // Pub/sub needs unlimited retries
      enableReadyCheck: true,
      lazyConnect: false,
    });

    // Handle incoming messages
    subscriberClient.on("message", (channel: string, message: string) => {
      log("debug", `Message received on ${channel}`, { length: message.length });
      const handlers = channelHandlers.get(channel);
      if (handlers) {
        handlers.forEach(async (handler) => {
          try {
            await handler(message, channel);
          } catch (error) {
            log("error", "Handler error", {
              channel,
              error: error instanceof Error ? error.message : "Unknown",
            });
          }
        });
      }
    });

    subscriberClient.on("error", (err) => {
      log("error", "Subscriber error", { error: err.message });
    });

    return subscriberClient;
  } catch (error) {
    log("error", "Failed to create subscriber", {
      error: error instanceof Error ? error.message : "Unknown",
    });
    return null;
  }
}

// ============================================================================
// Pub/Sub Operations
// ============================================================================

/**
 * Predefined channels for type safety
 */
export const CHANNELS = {
  /** Report generation completed */
  REPORT_READY: "report:ready",
  /** Forecast run completed */
  FORECAST_COMPLETE: "forecast:complete",
  /** Data sync completed */
  SYNC_COMPLETE: "sync:complete",
  /** Alert triggered */
  ALERT_TRIGGERED: "alert:triggered",
  /** Dashboard update needed */
  DASHBOARD_UPDATE: "dashboard:update",
  /** Generic notification */
  NOTIFICATION: "notification",
} as const;

export type ChannelName = (typeof CHANNELS)[keyof typeof CHANNELS];

/**
 * Subscribe to a channel
 *
 * @param channel - Channel name (use CHANNELS constants)
 * @param handler - Function to call when message received
 * @returns Unsubscribe function
 */
export async function subscribe(
  channel: ChannelName | string,
  handler: MessageHandler
): Promise<(() => Promise<void>) | null> {
  const client = getSubscriberClient();
  if (!client) {
    log("warn", "Cannot subscribe - Redis Cloud unavailable");
    return null;
  }

  const fullChannel = buildKey("pubsub", channel);

  // Add handler to registry
  if (!channelHandlers.has(fullChannel)) {
    channelHandlers.set(fullChannel, new Set());
    // Actually subscribe to Redis channel
    await client.subscribe(fullChannel);
    log("info", `Subscribed to ${channel}`);
  }

  channelHandlers.get(fullChannel)!.add(handler);

  // Return unsubscribe function
  return async () => {
    const handlers = channelHandlers.get(fullChannel);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        channelHandlers.delete(fullChannel);
        await client.unsubscribe(fullChannel);
        log("info", `Unsubscribed from ${channel}`);
      }
    }
  };
}

/**
 * Publish a message to a channel
 *
 * @param channel - Channel name (use CHANNELS constants)
 * @param message - Message to publish (will be JSON stringified if object)
 * @returns Number of subscribers that received the message, or null on error
 */
export async function publish(
  channel: ChannelName | string,
  message: string | Record<string, unknown>
): Promise<number | null> {
  if (!isRedisCloudAvailable()) {
    log("debug", "Cannot publish - Redis Cloud unavailable");
    return null;
  }

  // Use a separate connection for publishing (subscriber can't publish)
  const { getRedisCloudClient } = await import("./client");
  const client = getRedisCloudClient();
  if (!client) {
    return null;
  }

  const fullChannel = buildKey("pubsub", channel);
  const messageStr = typeof message === "string" ? message : JSON.stringify(message);

  try {
    const count = await client.publish(fullChannel, messageStr);
    log("debug", `Published to ${channel}`, { subscribers: count });
    return count;
  } catch (error) {
    log("error", "Publish failed", {
      channel,
      error: error instanceof Error ? error.message : "Unknown",
    });
    return null;
  }
}

/**
 * Publish a typed event
 *
 * Convenience wrapper for common event types
 */
export async function publishEvent<T extends Record<string, unknown>>(
  channel: ChannelName,
  event: T & { type: string; timestamp?: string }
): Promise<number | null> {
  const payload = {
    ...event,
    timestamp: event.timestamp ?? new Date().toISOString(),
  };
  return publish(channel, payload);
}

// ============================================================================
// Typed Event Publishers
// ============================================================================

/**
 * Notify that a report is ready
 */
export async function notifyReportReady(data: {
  reportId: string;
  orgId: string;
  userId?: string;
  format?: string;
}): Promise<number | null> {
  return publishEvent(CHANNELS.REPORT_READY, {
    type: "report_ready",
    ...data,
  });
}

/**
 * Notify that a forecast run completed
 */
export async function notifyForecastComplete(data: {
  forecastId: string;
  orgId: string;
  modelKey?: string;
  success: boolean;
}): Promise<number | null> {
  return publishEvent(CHANNELS.FORECAST_COMPLETE, {
    type: "forecast_complete",
    ...data,
  });
}

/**
 * Notify that data sync completed
 */
export async function notifySyncComplete(data: {
  orgId: string;
  source: string;
  recordsProcessed: number;
}): Promise<number | null> {
  return publishEvent(CHANNELS.SYNC_COMPLETE, {
    type: "sync_complete",
    ...data,
  });
}

/**
 * Notify that an alert was triggered
 */
export async function notifyAlertTriggered(data: {
  alertId: string;
  orgId: string;
  alertType: string;
  severity: "info" | "warning" | "critical";
  message: string;
}): Promise<number | null> {
  return publishEvent(CHANNELS.ALERT_TRIGGERED, {
    type: "alert_triggered",
    ...data,
  });
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Close subscriber connection
 */
export async function closeSubscriber(): Promise<void> {
  if (subscriberClient) {
    try {
      await subscriberClient.quit();
      log("info", "Subscriber connection closed");
    } catch {
      // Ignore
    } finally {
      subscriberClient = null;
      channelHandlers.clear();
    }
  }
}

export default {
  CHANNELS,
  subscribe,
  publish,
  publishEvent,
  notifyReportReady,
  notifyForecastComplete,
  notifySyncComplete,
  notifyAlertTriggered,
  close: closeSubscriber,
};
