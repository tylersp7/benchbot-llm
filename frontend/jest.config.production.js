/**
 * Production-Specific Jest Configuration
 *
 * Optimized for production health monitoring and smoke tests
 * Used for CI/CD pipeline and production monitoring
 */

const nextJest = require("next/jest");

const createJestConfig = nextJest({
  dir: "./",
});

const productionJestConfig = {
  // Optimized for production testing
  testEnvironment: "node",

  // Setup files
  setupFilesAfterEnv: ["<rootDir>/__tests__/setup/production.setup.js"],

  // Only run production tests
  testMatch: ["<rootDir>/__tests__/production/**/*.{test,spec}.{js,ts}"],

  // Module mapping
  moduleNameMapper: {
    "^@/lib/(.*)$": "<rootDir>/lib/$1",
    "^@/pages/(.*)$": "<rootDir>/pages/$1",
    "^@/test-utils/(.*)$": "<rootDir>/__tests__/utils/$1",
  },

  // No coverage for production tests (focus on speed)
  collectCoverage: false,

  // Fast execution settings
  maxWorkers: "25%",
  testTimeout: 30000,

  // Minimal reporting for CI/CD
  reporters: [
    ["default", { silent: false }],
    [
      "jest-junit",
      {
        outputDirectory: "./test-results/production",
        outputName: "production-junit.xml",
        classNameTemplate: "Production.{classname}",
        titleTemplate: "{title}",
      },
    ],
  ],

  // Global configuration for production tests
  globals: {
    __PRODUCTION_TEST__: true,
    __BASE_URL__: process.env.TEST_BASE_URL || "http://localhost:3000",
  },

  // Error handling - fail fast in production
  bail: 1,
  errorOnDeprecated: true,

  // Mock management
  clearMocks: true,
  restoreMocks: true,

  // Ignore non-production test files
  testPathIgnorePatterns: [
    "<rootDir>/__tests__/unit/",
    "<rootDir>/__tests__/integration/",
    "<rootDir>/__tests__/e2e/",
    "<rootDir>/__tests__/components/",
    "<rootDir>/.next/",
    "<rootDir>/node_modules/",
  ],

  // Specific test suites for production
  projects: [
    {
      displayName: "smoke-tests",
      testMatch: [
        "<rootDir>/__tests__/production/smoke/**/*.{test,spec}.{js,ts}",
      ],
      testTimeout: 15000,
    },
    {
      displayName: "health-checks",
      testMatch: [
        "<rootDir>/__tests__/production/health/**/*.{test,spec}.{js,ts}",
      ],
      testTimeout: 10000,
    },
    {
      displayName: "performance",
      testMatch: [
        "<rootDir>/__tests__/production/performance/**/*.{test,spec}.{js,ts}",
      ],
      testTimeout: 45000,
    },
    {
      displayName: "monitoring",
      testMatch: [
        "<rootDir>/__tests__/production/monitoring/**/*.{test,spec}.{js,ts}",
      ],
      testTimeout: 20000,
    },
  ],
};

module.exports = createJestConfig(productionJestConfig);
