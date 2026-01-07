import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { SimplifiedDashboard } from "@/components/SimplifiedDashboard";
import { track } from "@/lib/analytics";

// Wrapper to disable SWR caching in tests
const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    {children}
  </SWRConfig>
);

// Mock EventSource for live updates hook
class MockEventSource {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;
  readyState = MockEventSource.CLOSED;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  close = jest.fn();
  addEventListener = jest.fn();
  removeEventListener = jest.fn();
  dispatchEvent = jest.fn();
}
(global as unknown as { EventSource: typeof MockEventSource }).EventSource =
  MockEventSource;

// Mock AccuracySparkline to avoid data fetching
jest.mock("@/components/analytics/AccuracySparkline", () => ({
  __esModule: true,
  default: () => <div data-testid="mock-accuracy-sparkline" />,
}));

// Mock window.matchMedia for media query hooks
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: jest.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

// Mock Clerk to avoid ESM import issues
jest.mock("@clerk/nextjs", () => ({
  useOrganization: () => ({
    organization: { id: "test-org", name: "Test Organization" },
    isLoaded: true,
  }),
  useOrganizationList: () => ({
    userMemberships: [],
    isLoaded: true,
  }),
  useUser: () => ({
    user: { id: "test-user" },
    isLoaded: true,
  }),
  useAuth: () => ({
    userId: "test-user",
    orgId: "test-org",
    isLoaded: true,
  }),
}));

// Mock the track function
jest.mock("@/lib/analytics", () => ({
  track: jest.fn(),
}));

// The API returns { config: DashboardConfig } where DashboardConfig has mode, widgets, etc.
const mockConfig = {
  mode: "essentials",
  widgets: [
    "ad_performance_overview",
    "simplified_forecast",
    "simplified_recommendations",
  ],
  layout: "stack",
  selection: [
    "ad_performance_overview",
    "simplified_forecast",
    "simplified_recommendations",
  ],
  order: [
    "ad_performance_overview",
    "simplified_forecast",
    "simplified_recommendations",
  ],
  positions: [],
};

const mockSimplifiedData = {
  performanceSummary: {
    focusToday: "Your focus today is on improving ad spend efficiency.",
    traffic: {
      value: "10,000",
      change: "+5%",
      changeType: "increase",
    },
    roiForecast: {
      value: "3.5x",
      period: "next 30 days",
    },
    costEfficiency: {
      status: "Good",
      details: "Your cost per conversion is below the industry average.",
    },
  },
  forecastBlock: {
    isReady: true,
    sevenDay: {
      trend: "up",
      metric: "Conversions",
      projection: "1,200",
    },
    thirtyDay: {
      trend: "up",
      metric: "Conversions",
      projection: "5,000",
    },
    explanation: "Based on your recent performance and market trends.",
  },
  recommendations: [
    {
      id: "rec-1",
      title: 'Increase budget for campaign "Summer Sale"',
      description: "This campaign is performing well and has a high ROAS.",
      category: "Budget",
      impact: "High",
      action: {
        label: "View campaign",
        url: "/campaigns/123",
      },
    },
  ],
  turboRecommendation: {
    title: 'Supercharge your "New Leads" campaign',
    description: "This is the highest-impact action you can take right now.",
    explanation: "This campaign has the highest potential for growth.",
    action: {
      label: "Optimize now",
      url: "/campaigns/456/optimize",
    },
  },
  weeklyTips: [
    {
      title: "Try A/B testing your ad copy",
      description: "Small changes to your ad copy can lead to big results.",
    },
  ],
};

// Mock fetch - responses must include ok: true for SWR hooks to extract data
global.fetch = jest.fn(url => {
  if (url === "/api/dashboard/config") {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ ok: true, config: mockConfig }),
    });
  }
  if (url === "/api/dashboard/simplified-data") {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ ok: true, data: mockSimplifiedData }),
    });
  }
  return Promise.resolve({
    ok: false,
    json: () => Promise.resolve({ ok: false, error: "Not Found" }),
  });
}) as jest.Mock;

describe("SimplifiedDashboard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset fetch to default successful behavior
    // Responses must include ok: true for SWR hooks to extract data
    (global.fetch as jest.Mock).mockImplementation(url => {
      if (url === "/api/dashboard/config") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, config: mockConfig }),
        });
      }
      if (url === "/api/dashboard/simplified-data") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, data: mockSimplifiedData }),
        });
      }
      return Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ ok: false, error: "Not Found" }),
      });
    });
  });

  it("renders the dashboard header", async () => {
    render(<SimplifiedDashboard />, { wrapper: TestWrapper });

    // Check for the main heading - this always renders
    await waitFor(() => {
      expect(screen.getByText("Your Dashboard")).toBeInTheDocument();
    });
  });

  it("shows empty state when no data is available", async () => {
    // Override fetch to return empty/error responses
    (global.fetch as jest.Mock).mockImplementation(() =>
      Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ ok: false, error: "Not found" }),
      })
    );

    render(<SimplifiedDashboard />, { wrapper: TestWrapper });

    await waitFor(() => {
      expect(screen.getByText("No Data Yet")).toBeInTheDocument();
      expect(screen.getByText("Connect Platforms")).toBeInTheDocument();
      expect(screen.getByText("Upload CSV")).toBeInTheDocument();
    });
  });

  it("tracks dashboard view on mount when data loads", async () => {
    render(<SimplifiedDashboard />, { wrapper: TestWrapper });

    await waitFor(
      () => {
        expect(track).toHaveBeenCalledWith(
          "simplified_dashboard_viewed",
          expect.any(Object)
        );
      },
      { timeout: 3000 }
    );
  });

  it("fetches simplified data when config mode is missing", async () => {
    (global.fetch as jest.Mock).mockImplementation(url => {
      if (url === "/api/dashboard/config") {
        const { mode, ...rest } = mockConfig;
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, config: rest }),
        });
      }
      if (url === "/api/dashboard/simplified-data") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true, data: mockSimplifiedData }),
        });
      }
      return Promise.resolve({
        ok: false,
        json: () => Promise.resolve({ ok: false, error: "Not Found" }),
      });
    });

    render(<SimplifiedDashboard />, { wrapper: TestWrapper });

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith("/api/dashboard/simplified-data")
    );
  });
});
