import "@testing-library/jest-dom";
import "whatwg-fetch";

expect.extend({
  toBeOneOf(received: unknown, expected: unknown[]) {
    const pass = expected.includes(received);
    const message = () =>
      pass
        ? `Expected ${received} not to be one of ${expected.join(", ")}`
        : `Expected ${received} to be one of ${expected.join(", ")}`;

    return { pass, message };
  },
});

declare global {
  namespace jest {
    interface Matchers<R> {
      toBeOneOf(expected: unknown[]): R;
    }
  }
}

import "./mocks/vendors";
import { resetPrismaMock } from "./mocks/prisma";

jest.mock("react-chartjs-2", () => ({
  Bar: () => null,
}));

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(() => ({
    userId: null,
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

const errorSpy = jest.spyOn(console, "error").mockImplementation((...args) => {
  if (String(args[0]).includes("[report-worker-error]")) {
    throw new Error(args.map(String).join(" "));
  }
});

const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

beforeEach(() => {
  jest.clearAllMocks();
  resetPrismaMock();
});

afterAll(() => {
  errorSpy.mockRestore();
  warnSpy.mockRestore();
});

const { TextEncoder, TextDecoder } = require("util");
const { TransformStream } = require("stream/web");

global.TextEncoder = TextEncoder;
(global as any).TextDecoder = TextDecoder;
(global as any).TransformStream = TransformStream;

if (typeof Response !== "undefined") {
  (global as any).Response = Response;
}

if (typeof (global as any).PerformanceObserver === "undefined") {
  (global as any).PerformanceObserver = jest.fn(() => ({
    observe: jest.fn(),
    disconnect: jest.fn(),
  }));
}

if (typeof window !== "undefined" && typeof HTMLElement !== "undefined") {
  Object.defineProperty(window, "HTMLCanvasElement", {
    value: class HTMLCanvasElement extends HTMLElement {
      getContext(contextId: string) {
        if (contextId === "2d") {
          return {
            fillRect: jest.fn(),
            drawImage: jest.fn(),
            getImageData: jest.fn(() => ({ data: [] })),
          };
        }
        return null;
      }
    },
  });
}

jest.setTimeout(30000);

process.env.OPENAI_API_KEY =
  process.env.OPENAI_API_KEY || "sk-test-openai-key-1234567890";
process.env.VALID_API_KEYS =
  process.env.VALID_API_KEYS || "test-api-key-1,test-api-key-2";
process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "pk_test_test1234";
process.env.CLERK_SECRET_KEY =
  process.env.CLERK_SECRET_KEY || "sk_test_test1234";
