// Learn more: https://github.com/testing-library/jest-dom
import "@testing-library/jest-dom";

jest.setTimeout(30000);

// Mock environment variables for all tests
// These values are safe for testing and don't expose real credentials
// Use real keys if available (from .env.local), otherwise use test placeholders
process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || 'sk-test-openai-key-1234567890';
process.env.VALID_API_KEYS = process.env.VALID_API_KEYS || 'test-api-key-1,test-api-key-2';
process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || 'pk_test_test1234';
process.env.CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY || 'sk_test_test1234';

// Global Clerk mock for all tests
// Individual tests can override this if needed
jest.mock('@clerk/nextjs/server', () => ({
  auth: jest.fn(() => ({
    userId: null,
    orgId: null,
  })),
  clerkClient: {
    organizations: {
      getOrganization: jest.fn(),
      getOrganizationMembership: jest.fn(),
    },
  },
  clerkMiddleware: jest.fn((handler) => handler),
  createRouteMatcher: jest.fn(() => jest.fn(() => false)),
}));
