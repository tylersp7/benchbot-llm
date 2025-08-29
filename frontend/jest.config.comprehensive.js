/** @type {import('jest').Config} */
module.exports = {
  displayName: "BenchBot Comprehensive Tests",
  projects: [
    // Unit Tests
    {
      displayName: "Unit Tests",
      testMatch: ["<rootDir>/__tests__/unit/**/*.test.{js,ts}"],
      setupFilesAfterEnv: ["<rootDir>/__tests__/setup/unit.setup.js"],
      collectCoverageFrom: [
        "lib/**/*.{js,ts}",
        "pages/api/**/*.{js,ts}",
        "!**/*.d.ts",
        "!**/node_modules/**",
        "!**/.next/**",
      ],
      coverageThreshold: {
        global: {
          branches: 80,
          functions: 80,
          lines: 80,
          statements: 80,
        },
      },
    },

    // Integration Tests
    {
      displayName: "Integration Tests",
      testMatch: ["<rootDir>/__tests__/integration/**/*.test.{js,ts}"],
      setupFilesAfterEnv: ["<rootDir>/__tests__/setup/integration.setup.js"],
      testTimeout: 30000,
      maxWorkers: 1, // Sequential execution for integration tests
    },

    // Production Health Tests
    {
      displayName: "Production Tests",
      testMatch: ["<rootDir>/__tests__/production/**/*.test.{js,ts}"],
      setupFilesAfterEnv: ["<rootDir>/__tests__/setup/production.setup.js"],
      testTimeout: 60000,
      bail: 1, // Stop on first failure for production tests
    },

    // Performance Tests
    {
      displayName: "Performance Tests",
      testMatch: ["<rootDir>/__tests__/performance/**/*.test.{js,ts}"],
      setupFilesAfterEnv: ["<rootDir>/__tests__/setup/performance.setup.js"],
      testTimeout: 120000,
      maxWorkers: 1,
    },
  ],

  // Global configuration
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>"],
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json"],
  transform: {
    "^.+\\.(ts|tsx)$": [
      "ts-jest",
      {
        tsconfig: "tsconfig.json",
      },
    ],
  },
  moduleNameMapping: {
    "^@/(.*)$": "<rootDir>/$1",
    "^lib/(.*)$": "<rootDir>/lib/$1",
    "^pages/(.*)$": "<rootDir>/pages/$1",
  },

  // Coverage configuration
  collectCoverage: true,
  coverageDirectory: "coverage",
  coverageReporters: ["text", "lcov", "html", "json-summary"],

  // Test result configuration
  reporters: [
    "default",
    [
      "jest-junit",
      {
        outputDirectory: "test-results",
        outputName: "junit.xml",
      },
    ],
    [
      "jest-html-reporters",
      {
        publicPath: "./test-results",
        filename: "report.html",
      },
    ],
  ],

  // Globals
  globals: {
    "ts-jest": {
      isolatedModules: true,
    },
  },

  // Setup
  setupFiles: ["<rootDir>/__tests__/setup/global.setup.js"],
  verbose: true,
  errorOnDeprecated: true,
  passWithNoTests: false,
};
