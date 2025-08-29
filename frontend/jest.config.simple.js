const nextJest = require("next/jest");

const createJestConfig = nextJest({
  dir: "./",
});

// Simplified config for basic testing
const customJestConfig = {
  setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
  testEnvironment: "jest-environment-jsdom",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
  testMatch: [
    "**/__tests__/**/*.test.[jt]s?(x)",
    "**/?(*.)+(spec|test).[jt]s?(x)",
  ],
  testTimeout: 30000,
  reporters: ["default"],
};

module.exports = createJestConfig(customJestConfig);
