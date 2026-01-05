import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProDashboard } from "@/components/ProDashboard";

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

describe("ProDashboard basic layout wiring", () => {
  const fetchMock = jest.spyOn(global, "fetch" as any);
  const buildResponse = (body: any) =>
    Promise.resolve({ ok: true, json: async () => body });

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock.mockImplementation((url: RequestInfo, opts?: RequestInit) => {
      if (typeof url === "string" && url.includes("/api/org/profile")) {
        return buildResponse({ orgId: "org_1" });
      }
      if (typeof url === "string" && url.includes("/api/dashboard/config")) {
        return buildResponse({ config: { mode: "pro" } });
      }
      if (typeof url === "string" && url.includes("/api/widgets")) {
        return buildResponse([
          {
            id: 1,
            widget_name: "Perf",
            widget_type: "performance_overview",
            config: {},
          },
        ]);
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/simplified-data")
      ) {
        return buildResponse({ data: {} });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder") &&
        (!opts || opts.method === "GET")
      ) {
        return buildResponse({ data: { positions: [] } });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder") &&
        opts?.method === "POST"
      ) {
        return buildResponse({ data: { updatedCount: 1, positions: [] } });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/platforms/comparison")
      ) {
        return buildResponse({ data: { platforms: [] } });
      }
      if (typeof url === "string" && url.includes("/api/geo-metrics")) {
        return buildResponse({ data: [] });
      }
      return buildResponse({});
    });
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it("renders core controls and initial widget", async () => {
    render(<ProDashboard />);

    // Toolbar controls should render
    expect(await screen.findByText(/Pro Dashboard/i)).toBeInTheDocument();
    expect(await screen.findByText(/Edit Dashboard/i)).toBeInTheDocument();
    expect(await screen.findByText(/\+ Add Widget/i)).toBeInTheDocument();
    expect(await screen.findByText(/Export/i)).toBeInTheDocument();
    expect(await screen.findByText(/Share/i)).toBeInTheDocument();
  });

  it("enters edit mode and saves removal via reorder API", async () => {
    const user = userEvent.setup();
    // Successful path: enter edit, remove widget, ensure reorder POST is called
    fetchMock.mockImplementation((url: RequestInfo, opts?: RequestInit) => {
      if (typeof url === "string" && url.includes("/api/org/profile")) {
        return buildResponse({ orgId: "org_1" });
      }
      if (typeof url === "string" && url.includes("/api/dashboard/config")) {
        return buildResponse({ config: { mode: "pro" } });
      }
      if (typeof url === "string" && url.includes("/api/widgets")) {
        return buildResponse([
          {
            id: 1,
            widget_name: "Perf",
            widget_type: "performance_overview",
            config: {},
          },
        ]);
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/simplified-data")
      ) {
        return buildResponse({ data: {} });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder") &&
        (!opts || opts.method === "GET")
      ) {
        return buildResponse({
          data: {
            positions: [
              { widget_id: 1, row: 0, col: 0, width: 400, height: 300 },
            ],
          },
        });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder") &&
        opts?.method === "POST"
      ) {
        return buildResponse({ data: { updatedCount: 1, positions: [] } });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/platforms/comparison")
      ) {
        return buildResponse({ data: { platforms: [] } });
      }
      if (typeof url === "string" && url.includes("/api/geo-metrics")) {
        return buildResponse({ data: [] });
      }
      return buildResponse({});
    });

    render(<ProDashboard defaultEditMode />);

    await screen.findByText(/Done Editing/i);
    const closeButtons = await screen.findAllByRole("button", { name: "×" });
    await user.click(closeButtons[0]);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/dashboard/widgets/reorder"),
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
        })
      )
    );
  });

  it("opens the add-widget gallery in edit mode", async () => {
    const user = userEvent.setup();
    render(<ProDashboard defaultEditMode />);

    const addButton = await screen.findByText(/\+ Add Widget/i);
    await user.click(addButton);

    expect(
      await screen.findByText(/Add Widget to Dashboard/i)
    ).toBeInTheDocument();

    const closeButtons = await screen.findAllByRole("button", { name: "×" });
    await user.click(closeButtons[closeButtons.length - 1]);
  });

  it("marks layout dirty after dragging a widget", async () => {
    render(<ProDashboard defaultEditMode />);

    const saveButton = await screen.findByText(/Layout Saved/i);
    expect(saveButton).toBeDisabled();

    const closeButtons = await screen.findAllByRole("button", { name: "×" });
    const card = closeButtons[0].parentElement as HTMLElement;

    fireEvent.mouseDown(card, { clientX: 0, clientY: 0 });
    fireEvent.mouseMove(window, { clientX: 120, clientY: 120 });

    expect(await screen.findByText(/Save Layout/i)).toBeEnabled();
    expect(
      await screen.findByText(/Unsaved layout changes/i)
    ).toBeInTheDocument();
  });

  it("renders platform comparison rows from API", async () => {
    fetchMock.mockImplementation((url: RequestInfo, opts?: RequestInit) => {
      if (typeof url === "string" && url.includes("/api/org/profile")) {
        return buildResponse({ orgId: "org_1" });
      }
      if (typeof url === "string" && url.includes("/api/dashboard/config")) {
        return buildResponse({ config: { mode: "pro" } });
      }
      if (typeof url === "string" && url.includes("/api/widgets")) {
        return buildResponse([
          {
            id: 99,
            widget_name: "Platforms",
            widget_type: "platform_comparison",
            config: {},
          },
        ]);
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/simplified-data")
      ) {
        return buildResponse({ data: {} });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/platforms/comparison")
      ) {
        return buildResponse({ data: { platforms: [] } });
      }
      // PlatformComparisonTable fetches from /api/forecast/recommendations
      if (
        typeof url === "string" &&
        url.includes("/api/forecast/recommendations")
      ) {
        return buildResponse({
          success: true,
          data: {
            platforms: [
              {
                name: "google",
                score: 85,
                forecast: { conversions: 50, roas: 3.1, spend: 1000 },
                confidence: 0.9,
                industry_delta: "+5%",
                reason: "Strong performance",
                flags: [],
              },
            ],
            methodology: "test",
            generated_at: "2025-01-01",
          },
        });
      }
      if (typeof url === "string" && url.includes("/api/geo-metrics")) {
        return buildResponse({ data: [] });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder") &&
        (!opts || opts.method === "GET")
      ) {
        return buildResponse({ data: { positions: [] } });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder") &&
        opts?.method === "POST"
      ) {
        return buildResponse({ data: { updatedCount: 1, positions: [] } });
      }
      return buildResponse({});
    });

    render(<ProDashboard defaultEditMode />);

    // Use getAllByText since "Platform Comparison" appears in multiple places (widget header, widget badge)
    expect(
      (await screen.findAllByText(/Platform Comparison/i)).length
    ).toBeGreaterThan(0);
    expect(await screen.findByText(/google/i)).toBeInTheDocument();
    // ROAS value is rendered without the "ROAS" prefix in table cells
    expect(await screen.findByText(/3\.10x/)).toBeInTheDocument();
  });

  it("renders geo map metrics with ROI labels from API data", async () => {
    fetchMock.mockImplementation((url: RequestInfo, opts?: RequestInit) => {
      if (typeof url === "string" && url.includes("/api/org/profile")) {
        return buildResponse({ orgId: "org_geo" });
      }
      if (typeof url === "string" && url.includes("/api/dashboard/config")) {
        return buildResponse({ config: { mode: "pro" } });
      }
      if (typeof url === "string" && url.includes("/api/widgets")) {
        return buildResponse([
          {
            id: 42,
            widget_name: "Geo Map",
            widget_type: "geo_map",
            config: {},
          },
        ]);
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/simplified-data")
      ) {
        return buildResponse({ data: {} });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/platforms/comparison")
      ) {
        return buildResponse({ data: { platforms: [] } });
      }
      if (typeof url === "string" && url.includes("/api/geo-metrics")) {
        return buildResponse({
          data: [
            {
              geoCode: "CA",
              geoName: "California",
              geoType: "state",
              spend: 12000,
              clicks: 4000,
              conversions: 320,
              roi: 3.5,
              conversionRate: 7.5,
              dataPoints: 24,
            },
            {
              geoCode: "NY",
              geoName: "New York",
              geoType: "state",
              spend: 8000,
              clicks: 2500,
              conversions: 140,
              roi: 1.2,
              conversionRate: 4.2,
              dataPoints: 18,
            },
          ],
        });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder") &&
        (!opts || opts.method === "GET")
      ) {
        return buildResponse({
          data: {
            positions: [
              { widget_id: 42, row: 0, col: 0, width: 500, height: 360 },
            ],
          },
        });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder") &&
        opts?.method === "POST"
      ) {
        return buildResponse({ data: { updatedCount: 1, positions: [] } });
      }
      return buildResponse({});
    });

    render(<ProDashboard defaultEditMode />);

    // Wait for loading state to clear
    await waitFor(() =>
      expect(
        screen.queryByText(/Loading Pro Dashboard/i)
      ).not.toBeInTheDocument()
    );

    expect(
      await screen.findByText(/Geographic Performance/i)
    ).toBeInTheDocument();
    // Use getAllByText since geoName appears in multiple places (table row, recommendations)
    expect((await screen.findAllByText(/California/i)).length).toBeGreaterThan(
      0
    );
    expect((await screen.findAllByText(/3\.5x/)).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/New York/i)).length).toBeGreaterThan(0);
  });
});
