// Global test setup
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "ERROR"; // Reduce log noise in tests

// Mock environment variables for testing
process.env.OPENAI_API_KEY = "test-openai-key";
process.env.RESEND_API_KEY = "test-resend-key";
process.env.AGENCY_EMAIL = "test@agency.com";

// Suppress console logs unless debugging
if (!process.env.DEBUG_TESTS) {
  global.console = {
    ...console,
    log: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
    warn: console.warn, // Keep warnings
    error: console.error, // Keep errors
  };
}

// Increase default timeout for all tests
jest.setTimeout(30000);

// Global beforeAll setup
beforeAll(() => {
  // Reset any global state
  delete global.__BENCHBOT_TEST_STATE__;

  // Initialize test state
  global.__BENCHBOT_TEST_STATE__ = {
    startTime: Date.now(),
    testCount: 0,
  };
});

// Global test tracking
beforeEach(() => {
  global.__BENCHBOT_TEST_STATE__.testCount++;
});

// Global afterAll cleanup
afterAll(() => {
  const duration = Date.now() - global.__BENCHBOT_TEST_STATE__.startTime;
  if (process.env.DEBUG_TESTS) {
    console.log(
      `\n📊 Test Suite Complete: ${global.__BENCHBOT_TEST_STATE__.testCount} tests in ${duration}ms`
    );
  }
});
