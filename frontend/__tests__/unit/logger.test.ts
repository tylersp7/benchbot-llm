import { Logger, createLogger, LogLevel } from '../../lib/logger';

describe('Logger', () => {
  let logger: Logger;
  let consoleSpy: jest.SpyInstance;

  beforeEach(() => {
    logger = createLogger();
    consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    process.env.NODE_ENV = 'test';
    process.env.LOG_LEVEL = 'DEBUG';
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  describe('Basic Logging', () => {
    test('should create logger with correlation ID', () => {
      expect(logger).toBeInstanceOf(Logger);
    });

    test('should log debug messages', () => {
      logger.debug('Test debug message');
      expect(consoleSpy).toHaveBeenCalled();
    });

    test('should log info messages', () => {
      logger.info('Test info message');
      expect(consoleSpy).toHaveBeenCalled();
    });

    test('should log warning messages', () => {
      logger.warn('Test warning message');
      expect(consoleSpy).toHaveBeenCalled();
    });

    test('should log error messages', () => {
      const error = new Error('Test error');
      logger.error('Test error message', error);
      expect(consoleSpy).toHaveBeenCalled();
    });

    test('should log fatal messages', () => {
      const error = new Error('Fatal error');
      logger.fatal('Fatal error message', error);
      expect(consoleSpy).toHaveBeenCalled();
    });
  });

  describe('Context Management', () => {
    test('should set and use context', () => {
      logger.setContext('userId', '12345');
      logger.setContext('operation', 'test');
      logger.info('Test with context');
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[INFO]'),
        expect.objectContaining({
          userId: '12345',
          operation: 'test'
        })
      );
    });

    test('should add and manage tags', () => {
      logger.addTag('test');
      logger.addTag('unit');
      logger.info('Tagged message');
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[INFO]'),
        expect.objectContaining({
          tags: expect.arrayContaining(['test', 'unit'])
        })
      );
    });
  });

  describe('Email Specific Logging', () => {
    test('should log successful email sends', () => {
      logger.emailSent('test@example.com', 'Test Client', true, 1500);
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[INFO]'),
        expect.objectContaining({
          to: 'test@example.com',
          clientName: 'Test Client',
          hasPdfAttachment: true,
          emailDuration: 1500
        })
      );
    });

    test('should log email failures', () => {
      const error = new Error('Email send failed');
      logger.emailFailed('test@example.com', error, 'Invalid recipient');
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[ERROR]'),
        expect.objectContaining({
          to: 'test@example.com',
          failureReason: 'Invalid recipient'
        })
      );
    });
  });

  describe('PDF Logging', () => {
    test('should log successful PDF generation', () => {
      logger.pdfGenerated(50000, 2000);
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[INFO]'),
        expect.objectContaining({
          pdfSize: 50000,
          generationDuration: 2000
        })
      );
    });

    test('should log PDF failures', () => {
      const error = new Error('PDF generation failed');
      logger.pdfFailed(error);
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[ERROR]'),
        ''
      );
    });
  });

  describe('Data Processing Logging', () => {
    test('should log data processing errors', () => {
      const testData = { metric: 'CTR', value: 'invalid' };
      const error = new Error('Invalid data type');
      
      logger.dataProcessingError('percentage_calculation', testData, error);
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[ERROR]'),
        expect.objectContaining({
          operation: 'percentage_calculation',
          dataSnapshot: expect.stringContaining('metric')
        })
      );
    });

    test('should handle large data snapshots', () => {
      const largeData = { data: 'x'.repeat(2000) };
      const error = new Error('Processing failed');
      
      logger.dataProcessingError('large_data', largeData, error);
      
      expect(consoleSpy).toHaveBeenCalled();
      // Should truncate large data to prevent memory issues
    });
  });

  describe('Performance Logging', () => {
    test('should log performance warnings', () => {
      logger.performanceWarning('email_generation', 8000, 5000);
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[WARN]'),
        expect.objectContaining({
          operation: 'email_generation',
          duration: 8000,
          threshold: 5000,
          slowdown: '60.0%'
        })
      );
    });
  });

  describe('Log Levels', () => {
    test('should respect LOG_LEVEL environment variable', () => {
      process.env.LOG_LEVEL = 'ERROR';
      const restrictedLogger = createLogger();
      
      restrictedLogger.debug('Should not log');
      restrictedLogger.info('Should not log');
      restrictedLogger.warn('Should not log');
      
      expect(consoleSpy).not.toHaveBeenCalled();
      
      restrictedLogger.error('Should log');
      expect(consoleSpy).toHaveBeenCalled();
    });

    test('should default to INFO level', () => {
      delete process.env.LOG_LEVEL;
      const defaultLogger = createLogger();
      
      defaultLogger.debug('Should not log');
      expect(consoleSpy).not.toHaveBeenCalled();
      
      defaultLogger.info('Should log');
      expect(consoleSpy).toHaveBeenCalled();
    });
  });

  describe('Production vs Development', () => {
    test('should use structured logging in production', () => {
      process.env.NODE_ENV = 'production';
      const prodLogger = createLogger();
      
      prodLogger.info('Production message', {
        context: { key: 'value' }
      });
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringMatching(/^\{.*\}$/) // JSON structure
      );
    });

    test('should use colored logging in development', () => {
      process.env.NODE_ENV = 'development';
      const devLogger = createLogger();
      
      devLogger.info('Development message');
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[INFO]'),
        ''
      );
    });
  });

  describe('Error Handling', () => {
    test('should handle errors without stack traces', () => {
      const errorWithoutStack = { name: 'CustomError', message: 'No stack' };
      logger.error('Error without stack', errorWithoutStack as Error);
      
      expect(consoleSpy).toHaveBeenCalled();
    });

    test('should handle null/undefined errors gracefully', () => {
      logger.error('Null error', null as any);
      logger.error('Undefined error', undefined as any);
      
      expect(consoleSpy).toHaveBeenCalledTimes(2);
    });
  });
});