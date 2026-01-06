export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR" | "FATAL";

export interface LogEntry {
  level: LogLevel;
  message: string;
  correlationId: string;
  timestamp: string;
  environment: string;
  operation?: string;
  duration?: number;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
  performance?: {
    duration: number;
    memoryUsage: {
      heapUsed: number;
      heapTotal: number;
    };
  };
  context?: Record<string, unknown>;
  tags?: string[];
}

export class Logger {
  private correlationId: string;
  private context: Record<string, unknown> & { tags?: string[] } = {};
  private startTime: number;

  constructor(correlationId?: string) {
    const uuid =
      typeof globalThis !== "undefined" &&
      "crypto" in globalThis &&
      typeof globalThis.crypto?.randomUUID === "function"
        ? globalThis.crypto.randomUUID()
        : null;
    this.correlationId =
      correlationId || `req_${Date.now()}_${(uuid || Math.random().toString(36).slice(2, 10))}`;
    this.startTime = Date.now();
  }

  setContext(key: string, value: unknown): void {
    this.context[key] = value;
  }

  addTag(tag: string): void {
    const tags = Array.isArray(this.context.tags) ? [...this.context.tags] : [];
    tags.push(tag);
    this.context.tags = tags;
  }

  private log(
    level: LogLevel,
    message: string,
    meta: Partial<LogEntry> = {}
  ): void {
    const logLevel = process.env.LOG_LEVEL || "INFO";
    const levels = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3, FATAL: 4 };

    if (levels[level] < levels[logLevel as LogLevel]) return;

    const memoryUsage =
      typeof process !== "undefined" &&
      typeof (process as { memoryUsage?: () => { heapUsed: number; heapTotal: number } })
        .memoryUsage === "function"
        ? (process as { memoryUsage: () => { heapUsed: number; heapTotal: number } }).memoryUsage()
        : { heapUsed: 0, heapTotal: 0 };

    const entry: LogEntry = {
      level,
      message,
      correlationId: this.correlationId,
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || "development",
      duration: Date.now() - this.startTime,
      performance: {
        duration: Date.now() - this.startTime,
        memoryUsage,
      },
      context: { ...this.context, ...meta.context },
      tags: [...(this.context.tags || []), ...(meta.tags || [])],
      ...meta,
    };

    // Log to console in development, structured logging in production
    if (process.env.NODE_ENV === "development") {
      const color = {
        DEBUG: "\x1b[36m", // cyan
        INFO: "\x1b[32m", // green
        WARN: "\x1b[33m", // yellow
        ERROR: "\x1b[31m", // red
        FATAL: "\x1b[35m", // magenta
      }[level];

      // Build development output - include error details and context
      const extras: unknown[] = [];
      if (meta.context && Object.keys(meta.context).length > 0) {
        extras.push(meta.context);
      }
      if (entry.error) {
        extras.push(`\n  Error: ${entry.error.name}: ${entry.error.message}`);
        if (entry.error.stack) {
          // Show first 3 stack frames for brevity
          const stackLines = entry.error.stack
            .split("\n")
            .slice(1, 4)
            .join("\n");
          extras.push(`\n${stackLines}`);
        }
      }

      // eslint-disable-next-line no-console
      console.log(`${color}[${level}]\x1b[0m ${message}`, ...extras);
    } else {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(entry));
    }
  }

  debug(message: string, meta?: Partial<LogEntry>): void {
    this.log("DEBUG", message, meta);
  }

  info(message: string, meta?: Partial<LogEntry>): void {
    this.log("INFO", message, meta);
  }

  warn(message: string, meta?: Partial<LogEntry>): void {
    this.log("WARN", message, meta);
  }

  error(message: string, error?: Error, meta?: Partial<LogEntry>): void {
    const errorPayload = error
      ? {
          name: error.name,
          message: error.message,
          ...(error.stack ? { stack: error.stack } : {}),
        }
      : undefined;
    this.log("ERROR", message, {
      ...meta,
      ...(errorPayload ? { error: errorPayload } : {}),
    });
  }

  fatal(message: string, error?: Error, meta?: Partial<LogEntry>): void {
    const errorPayload = error
      ? {
          name: error.name,
          message: error.message,
          ...(error.stack ? { stack: error.stack } : {}),
        }
      : undefined;
    this.log("FATAL", message, {
      ...meta,
      ...(errorPayload ? { error: errorPayload } : {}),
    });
  }

  // Email-specific logging methods
  emailSent(
    to: string,
    clientName: string,
    hasPdf: boolean,
    duration: number
  ): void {
    this.info("Email sent successfully", {
      operation: "email_send",
      context: {
        to,
        clientName,
        hasPdfAttachment: hasPdf,
        emailDuration: duration,
      },
      tags: ["email", "success"],
    });
  }

  emailFailed(to: string, error: Error, reason: string): void {
    this.error("Email send failed", error, {
      operation: "email_send",
      context: {
        to,
        failureReason: reason,
      },
      tags: ["email", "failure"],
    });
  }

  pdfGenerated(size: number, duration: number): void {
    this.info("PDF generated successfully", {
      operation: "pdf_generation",
      context: {
        pdfSize: size,
        generationDuration: duration,
      },
      tags: ["pdf", "success"],
    });
  }

  pdfFailed(error: Error): void {
    this.error("PDF generation failed", error, {
      operation: "pdf_generation",
      tags: ["pdf", "failure"],
    });
  }

  dataProcessingError(operation: string, data: unknown, error: Error): void {
    this.error(`Data processing error in ${operation}`, error, {
      operation: "data_processing",
      context: {
        operation,
        dataSnapshot: JSON.stringify(data).slice(0, 1000), // Limit size
      },
      tags: ["data", "processing", "error"],
    });
  }

  performanceWarning(
    operation: string,
    duration: number,
    threshold: number
  ): void {
    this.warn(`Slow operation detected: ${operation}`, {
      context: {
        operation,
        duration,
        threshold,
        slowdown: (((duration - threshold) / threshold) * 100).toFixed(1) + "%",
      },
      tags: ["performance", "slow"],
    });
  }
}

export function createLogger(correlationId?: string): Logger {
  return new Logger(correlationId);
}

// Alias for backwards compatibility
export { Logger as BenchBotLogger };

export function alertOps(
  message: string,
  context: Record<string, unknown> = {}
): void {
  // eslint-disable-next-line no-console
  console.error("[ops-alert]", message, context);
}

/**
 * Convert an unknown caught value to an Error instance.
 * Useful for catch blocks where the exception may not be an Error.
 */
export function toError(err: unknown): Error {
  if (err instanceof Error) {
    return err;
  }
  if (typeof err === "string") {
    return new Error(err);
  }
  if (typeof err === "object" && err !== null) {
    // Handle objects with message property (like pg errors)
    const obj = err as Record<string, unknown>;
    const message = obj.message ?? obj.error ?? JSON.stringify(err);
    const error = new Error(String(message));
    // Preserve additional properties for debugging
    if (obj.code) (error as unknown as Record<string, unknown>).code = obj.code;
    if (obj.detail)
      (error as unknown as Record<string, unknown>).detail = obj.detail;
    return error;
  }
  return new Error(String(err));
}
