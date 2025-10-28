import { randomUUID } from "crypto";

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
    this.correlationId =
      correlationId || `req_${Date.now()}_${randomUUID().slice(0, 8)}`;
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

    const entry: LogEntry = {
      level,
      message,
      correlationId: this.correlationId,
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || "development",
      duration: Date.now() - this.startTime,
      performance: {
        duration: Date.now() - this.startTime,
        memoryUsage: process.memoryUsage(),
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

      // eslint-disable-next-line no-console
      console.log(
        `${color}[${level}]\x1b[0m ${message}`,
        meta.context ? meta.context : ""
      );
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

export function alertOps(message: string, context: Record<string, unknown> = {}): void {
  // eslint-disable-next-line no-console
  console.error("[ops-alert]", message, context);
}
