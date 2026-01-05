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

jest.mock("@clerk/nextjs/server", () => {
  const mockClient = {
    organizations: {
      getOrganization: jest.fn(),
      getOrganizationMembershipList: jest.fn(),
    },
  };
  const clerkClient = jest.fn(async () => mockClient);
  (clerkClient as any).organizations = mockClient.organizations;

  return {
    getAuth: jest.fn(() => ({
      userId: null,
    })),
    clerkClient,
    clerkMiddleware: jest.fn(handler => handler),
    createRouteMatcher: jest.fn(() => jest.fn(() => false)),
  };
});

jest.mock("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: jest.fn().mockResolvedValue({ id: "email_test_123" }),
    },
  })),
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

// Mock scrollIntoView for jsdom (not implemented natively)
if (typeof window !== "undefined" && typeof Element !== "undefined") {
  Element.prototype.scrollIntoView = jest.fn();
}

// Mock navigator.clipboard for @testing-library/user-event v14+
// This prevents "Cannot read properties of undefined (reading 'navigator')" errors
if (typeof window !== "undefined") {
  // Ensure navigator exists
  if (!window.navigator) {
    Object.defineProperty(window, "navigator", {
      value: {},
      writable: true,
      configurable: true,
    });
  }

  // Mock clipboard API
  if (!window.navigator.clipboard) {
    Object.defineProperty(window.navigator, "clipboard", {
      value: {
        writeText: jest.fn().mockResolvedValue(undefined),
        readText: jest.fn().mockResolvedValue(""),
        write: jest.fn().mockResolvedValue(undefined),
        read: jest.fn().mockResolvedValue([]),
      },
      writable: true,
      configurable: true,
    });
  }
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

// Mock EventSource for SSE tests (jsdom doesn't provide it)
if (typeof (global as any).EventSource === "undefined") {
  class MockEventSource {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSED = 2;
    readonly CONNECTING = 0;
    readonly OPEN = 1;
    readonly CLOSED = 2;
    readyState = MockEventSource.CONNECTING;
    url: string;
    withCredentials = false;
    onopen: ((event: Event) => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;

    constructor(url: string) {
      this.url = url;
      // Simulate connection opening
      setTimeout(() => {
        this.readyState = MockEventSource.OPEN;
        if (this.onopen) {
          this.onopen(new Event("open"));
        }
      }, 0);
    }

    close() {
      this.readyState = MockEventSource.CLOSED;
    }

    addEventListener(_type: string, _listener: EventListener) {}
    removeEventListener(_type: string, _listener: EventListener) {}
    dispatchEvent(_event: Event) {
      return true;
    }
  }
  (global as any).EventSource = MockEventSource;
}

process.env.OPENAI_API_KEY =
  process.env.OPENAI_API_KEY || "sk-test-openai-key-1234567890";
process.env.VALID_API_KEYS =
  process.env.VALID_API_KEYS || "test-api-key-1,test-api-key-2";
process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "pk_test_test1234";
process.env.CLERK_SECRET_KEY =
  process.env.CLERK_SECRET_KEY || "sk_test_test1234";
