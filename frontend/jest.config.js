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
    "\\.(css|less|scss|sass)$": "<rootDir>/test/mocks/styleMock.ts",
  },
  setupFilesAfterEnv: ["<rootDir>/test/setup.jest.ts"],
  transformIgnorePatterns: ["/node_modules/(?!exceljs|uuid|node-fetch)/"],
  testPathIgnorePatterns: ["/node_modules/", "/.next/", "/__tests__/e2e/"],
};

const nodeProject = {
  ...sharedProjectConfig,
  displayName: "node",
  testEnvironment: "node",
  testMatch: [
    "<rootDir>/__tests__/**/*.(test|spec).[tj]s?(x)",
  ],
  testPathIgnorePatterns: [
    ...sharedProjectConfig.testPathIgnorePatterns,
    "/__tests__/unit/components/",
    "/__tests__/integration-jsdom/",
    "/__tests__/accessibility/",
    "/__tests__/performance/",
  ],
};

const jsdomProject = {
  ...sharedProjectConfig,
  displayName: "jsdom",
  testEnvironment: "jest-environment-jsdom",
  testMatch: [
    "<rootDir>/__tests__/unit/components/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/integration-jsdom/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/accessibility/**/*.(test|spec).[tj]s?(x)",
    "<rootDir>/__tests__/performance/**/*.(test|spec).[tj]s?(x)",
  ],
};

module.exports = {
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
  coverageThreshold: {
    global: {
      statements: 40,
      branches: 30,
      functions: 40,
      lines: 40,
    },
  },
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
