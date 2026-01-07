/** @type {import('jest').Config} */
const sharedProjectConfig = {
  transform: {
    "^.+\\.(t|j)sx?$": [
      "ts-jest",
      {
        tsconfig: {
          jsx: "react",
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
        },
      },
    ],
  },
  moduleNameMapper: {
    "^@/lib/prisma$": "<rootDir>/test/mocks/prismaModule.ts",
    "^@/(.*)$": "<rootDir>/$1",
    "^react-chartjs-2$": "<rootDir>/test/mocks/react-chartjs-2.tsx",
    "^chart.js$": "<rootDir>/test/mocks/chartjs.ts",
    "\\.(css|less|scss|sass)$": "<rootDir>/test/mocks/styleMock.ts",
    // Mock user-event clipboard to prevent navigator errors during module load
    "@testing-library/user-event/dist/cjs/utils/dataTransfer/Clipboard":
      "<rootDir>/test/mocks/user-event-clipboard.js",
  },
  // setupFiles runs BEFORE test files are loaded - critical for user-event v14+ clipboard init
  setupFiles: ["<rootDir>/test/setup.env.js"],
  setupFilesAfterEnv: ["<rootDir>/test/setup.jest.ts"],
  transformIgnorePatterns: ["/node_modules/(?!exceljs|uuid|node-fetch)/"],
  testPathIgnorePatterns: ["/node_modules/", "/.next/", "/__tests__/e2e/"],
};

const nodeProject = {
  ...sharedProjectConfig,
  displayName: "node",
  testEnvironment: "node",
  // Only match API and lib tests - exclude browser/component tests
  testMatch: [
    "<rootDir>/__tests__/unit/api/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/unit/lib/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/unit/*.test.[tj]s?(x)",
    "<rootDir>/__tests__/production/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/integration/**/*.(test|spec).[tj]s?(x)",
  ],
  testPathIgnorePatterns: [...sharedProjectConfig.testPathIgnorePatterns],
};

const jsdomProject = {
  ...sharedProjectConfig,
  displayName: "jsdom",
  // Custom environment adds clipboard mock before modules load (fixes user-event v14+)
  testEnvironment: "<rootDir>/test/jest-environment-jsdom-clipboard.js",
  testMatch: [
    "<rootDir>/__tests__/unit/components/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/unit/hooks/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/integration-jsdom/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/accessibility/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/performance/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/unit/pages/**/*.(test|spec).[tj]s?(x)",
  ],
};

module.exports = {
  coverageProvider: "v8",
  collectCoverageFrom: [
    "pages/api/**/*.{ts,tsx}",
    "app/api/**/*.{ts,tsx}",
    "lib/**/*.{ts,tsx}",
    "components/**/*.{ts,tsx}",
    "workers/**/*.{ts,tsx}",
    "!**/*.d.ts",
    "!**/index.{ts,tsx}",
  ],
  coverageDirectory: "<rootDir>/test-results/coverage",
  coverageReporters: ["text", "lcov", "html", "json-summary"],
  coverageThreshold: {},
  projects: [nodeProject, jsdomProject],
  reporters: [
    "default",
    [
      "jest-html-reporters",
      {
        publicPath: "./test-results",
        filename: "test-report.html",
        expand: true,
        hideIcon: false,
        pageTitle: "BenchBot Test Report",
        darkTheme: false,
        includeConsoleLog: true,
        includeFailureMsg: true,
      },
    ],
    [
      "jest-junit",
      {
        outputDirectory: "./test-results",
        outputName: "junit.xml",
        classNameTemplate: "{classname}",
        titleTemplate: "{title}",
        ancestorSeparator: " › ",
        usePathForSuiteName: true,
      },
    ],
  ],
};
