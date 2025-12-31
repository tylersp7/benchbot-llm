import { Logger, createLogger } from "../../lib/logger";

const parseLastJsonLog = (spy: jest.SpyInstance) => {
  const calls = spy.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  const [payload] = calls[calls.length - 1];
  expect(typeof payload).toBe("string");
  return JSON.parse(payload as string);
};

describe("Logger", () => {
  let logger: Logger;
  let consoleSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.NODE_ENV = "test";
    process.env.LOG_LEVEL = "DEBUG";
    consoleSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    logger = createLogger();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    delete process.env.NODE_ENV;
    delete process.env.LOG_LEVEL;
  });

  describe("Basic logging", () => {
    test("logs debug messages with metadata", () => {
      logger.debug("Test debug message");
      const log = parseLastJsonLog(consoleSpy);
      expect(log.level).toBe("DEBUG");
      expect(log.message).toBe("Test debug message");
    });

    test("logs info messages", () => {
      logger.info("Test info message");
      const log = parseLastJsonLog(consoleSpy);
      expect(log.level).toBe("INFO");
      expect(log.message).toBe("Test info message");
    });

    test("logs warnings", () => {
      logger.warn("Test warning message");
      const log = parseLastJsonLog(consoleSpy);
      expect(log.level).toBe("WARN");
      expect(log.message).toBe("Test warning message");
    });

    test("logs errors with stack trace", () => {
      const error = new Error("Test error");
      logger.error("Test error message", error);
      const log = parseLastJsonLog(consoleSpy);
      expect(log.level).toBe("ERROR");
      expect(log.error).toMatchObject({
        name: "Error",
        message: "Test error",
      });
    });

    test("logs fatal messages", () => {
      const error = new Error("Fatal error");
      logger.fatal("Fatal error message", error);
      const log = parseLastJsonLog(consoleSpy);
      expect(log.level).toBe("FATAL");
      expect(log.message).toBe("Fatal error message");
    });
  });

  describe("Context management", () => {
    test("merges contextual information", () => {
      logger.setContext("userId", "12345");
      logger.setContext("operation", "test");
      logger.info("Context message");
      const log = parseLastJsonLog(consoleSpy);

      expect(log.context).toMatchObject({
        userId: "12345",
        operation: "test",
      });
    });

    test("adds custom tags", () => {
      logger.addTag("test");
      logger.addTag("unit");
      logger.info("Tagged message");
      const log = parseLastJsonLog(consoleSpy);

      expect(log.tags).toEqual(expect.arrayContaining(["test", "unit"]));
    });
  });

  describe("Email logging helpers", () => {
    test("logs successful email sends", () => {
      logger.emailSent("test@example.com", "Test Client", true, 1500);
      const log = parseLastJsonLog(consoleSpy);

      expect(log.operation).toBe("email_send");
      expect(log.context).toMatchObject({
        to: "test@example.com",
        clientName: "Test Client",
        hasPdfAttachment: true,
        emailDuration: 1500,
      });
      expect(log.tags).toEqual(expect.arrayContaining(["email", "success"]));
    });

    test("logs email failures with error context", () => {
      const error = new Error("Email send failed");
      logger.emailFailed("test@example.com", error, "Invalid recipient");
      const log = parseLastJsonLog(consoleSpy);

      expect(log.level).toBe("ERROR");
      expect(log.operation).toBe("email_send");
      expect(log.context).toMatchObject({
        to: "test@example.com",
        failureReason: "Invalid recipient",
      });
      expect(log.tags).toEqual(expect.arrayContaining(["email", "failure"]));
    });
  });

  describe("PDF logging helpers", () => {
    test("logs successful PDF generation", () => {
      logger.pdfGenerated(50000, 2000);
      const log = parseLastJsonLog(consoleSpy);

      expect(log.operation).toBe("pdf_generation");
      expect(log.context).toMatchObject({
        pdfSize: 50000,
        generationDuration: 2000,
      });
      expect(log.tags).toEqual(expect.arrayContaining(["pdf", "success"]));
    });

    test("logs PDF failures", () => {
      const error = new Error("PDF failure");
      logger.pdfFailed(error);
      const log = parseLastJsonLog(consoleSpy);

      expect(log.level).toBe("ERROR");
      expect(log.operation).toBe("pdf_generation");
      expect(log.error.message).toBe("PDF failure");
    });
  });

  describe("Data processing logging", () => {
    test("logs data processing errors with snapshot", () => {
      const testData = { metric: "CTR", value: "invalid" };
      const error = new Error("Invalid data type");

      logger.dataProcessingError("percentage_calculation", testData, error);
      const log = parseLastJsonLog(consoleSpy);

      expect(log.operation).toBe("data_processing");
      expect(log.context.operation).toBe("percentage_calculation");
      expect(log.context.dataSnapshot).toContain("CTR");
      expect(log.tags).toEqual(
        expect.arrayContaining(["data", "processing", "error"])
      );
    });
  });

  describe("Performance logging", () => {
    test("logs performance warnings with slowdown metrics", () => {
      logger.performanceWarning("email_generation", 8000, 5000);
      const log = parseLastJsonLog(consoleSpy);

      expect(log.level).toBe("WARN");
      expect(log.context).toMatchObject({
        operation: "email_generation",
        duration: 8000,
        threshold: 5000,
        slowdown: "60.0%",
      });
      expect(log.tags).toEqual(expect.arrayContaining(["performance", "slow"]));
    });
  });

  describe("Log level handling", () => {
    test("respects LOG_LEVEL threshold", () => {
      process.env.LOG_LEVEL = "ERROR";
      const restrictedLogger = createLogger();

      restrictedLogger.debug("Should not log");
      restrictedLogger.info("Should not log");
      restrictedLogger.warn("Should not log");
      expect(consoleSpy).not.toHaveBeenCalled();

      restrictedLogger.error("Should log");
      const log = parseLastJsonLog(consoleSpy);
      expect(log.level).toBe("ERROR");
    });

    test("defaults to INFO level when LOG_LEVEL unset", () => {
      delete process.env.LOG_LEVEL;
      const defaultLogger = createLogger();

      defaultLogger.debug("Should not log");
      expect(consoleSpy).not.toHaveBeenCalled();

      defaultLogger.info("Should log");
      const log = parseLastJsonLog(consoleSpy);
      expect(log.level).toBe("INFO");
    });
  });

  describe("Environment-specific behaviour", () => {
    test("produces structured JSON in production", () => {
      process.env.NODE_ENV = "production";
      const prodLogger = createLogger();
      consoleSpy.mockClear();

      prodLogger.info("Production message", {
        context: { key: "value" },
      });

      expect(consoleSpy).toHaveBeenCalled();
      const [payload] = consoleSpy.mock.calls[0];
      const entry = JSON.parse(payload as string);
      expect(entry.environment).toBe("production");
      expect(entry.context.key).toBe("value");
    });

    test("outputs colored logs in development", () => {
      process.env.NODE_ENV = "development";
      const devLogger = createLogger();
      consoleSpy.mockClear();

      devLogger.info("Development message");

      expect(consoleSpy).toHaveBeenCalled();
      const call = consoleSpy.mock.calls[0];
      expect(call[0]).toContain("[INFO]");
      expect(call[0]).toContain("Development message");
      // In development mode, extras are only passed when present
      expect(call.length).toBe(1);
    });
  });

  describe("Error edge cases", () => {
    test("handles errors without stack traces", () => {
      const errorWithoutStack = { name: "CustomError", message: "No stack" };
      logger.error("Error without stack", errorWithoutStack as Error);
      const log = parseLastJsonLog(consoleSpy);

      expect(log.error).toMatchObject({
        name: "CustomError",
        message: "No stack",
      });
    });

    test("handles null or undefined errors gracefully", () => {
      logger.error("Null error", null as any);
      let log = parseLastJsonLog(consoleSpy);
      expect(log.error).toBeUndefined();

      logger.error("Undefined error", undefined as any);
      log = parseLastJsonLog(consoleSpy);
      expect(log.error).toBeUndefined();
    });
  });
});
