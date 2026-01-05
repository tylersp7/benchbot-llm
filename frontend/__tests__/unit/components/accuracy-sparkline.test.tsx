/**
 * @jest-environment jsdom
 */

/**
 * Unit Tests: AccuracySparkline Component (Spec #4)
 *
 * REASONING:
 * Tests the AccuracySparkline component for correct rendering,
 * data visualization, and user interaction.
 */

import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AccuracySparkline from "../../../components/analytics/AccuracySparkline";

// Mock SWR
jest.mock("swr", () => ({
  __esModule: true,
  default: jest.fn(),
}));

import useSWR from "swr";
const mockUseSWR = useSWR as jest.MockedFunction<typeof useSWR>;

describe("AccuracySparkline Component", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders loading state initially", () => {
    mockUseSWR.mockReturnValue({
      data: undefined,
      error: undefined,
      isLoading: true,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="leads" />);

    // Should show loading skeleton
    const loadingElements = screen.getAllByRole("generic");
    expect(
      loadingElements.some(el => el.className.includes("animate-pulse"))
    ).toBe(true);
  });

  it("renders error state when fetch fails", () => {
    mockUseSWR.mockReturnValue({
      data: undefined,
      error: new Error("Failed to fetch"),
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="leads" />);

    expect(screen.getByText("No accuracy data")).toBeInTheDocument();
  });

  it("renders no data state when count is zero", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 0,
        points: [],
        badge: "unknown" as const,
        averageSmape: null,
        averageCoverage: null,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="leads" />);

    expect(screen.getByText("No Data")).toBeInTheDocument();
    expect(screen.getByText("No samples yet")).toBeInTheDocument();
  });

  it("renders sparkline with good badge", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 3,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: 15, coverage: 85 },
          { computedAt: "2025-01-02T00:00:00Z", smape: 12, coverage: 88 },
          { computedAt: "2025-01-03T00:00:00Z", smape: 18, coverage: 82 },
        ],
        badge: "good" as const,
        averageSmape: 15,
        averageCoverage: 85,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    const { container } = render(<AccuracySparkline metric="leads" />);

    expect(screen.getByText("Good")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /accuracy trend for leads/i })
    ).toBeInTheDocument();
    // Check container text content for metrics
    expect(container.textContent).toContain("15.0");
    expect(container.textContent).toContain("sMAPE");
    expect(container.textContent).toContain("85.0");
    expect(container.textContent).toContain("coverage");
  });

  it("renders sparkline with fair badge", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "conversions",
        window: 8,
        count: 2,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: 25, coverage: 75 },
          { computedAt: "2025-01-02T00:00:00Z", smape: 30, coverage: 72 },
        ],
        badge: "fair" as const,
        averageSmape: 27.5,
        averageCoverage: 73.5,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="conversions" />);

    expect(screen.getByText("Fair")).toBeInTheDocument();
  });

  it("renders sparkline with poor badge", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "spend",
        window: 8,
        count: 2,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: 50, coverage: 50 },
          { computedAt: "2025-01-02T00:00:00Z", smape: 60, coverage: 45 },
        ],
        badge: "poor" as const,
        averageSmape: 55,
        averageCoverage: 47.5,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="spend" />);

    expect(screen.getByText("Poor")).toBeInTheDocument();
  });

  it("hides badge when showBadge is false", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 1,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: 15, coverage: 85 },
        ],
        badge: "good" as const,
        averageSmape: 15,
        averageCoverage: 85,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="leads" showBadge={false} />);

    expect(screen.queryByText("Good")).not.toBeInTheDocument();
  });

  it("hides metrics when showMetrics is false", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 1,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: 15, coverage: 85 },
        ],
        badge: "good" as const,
        averageSmape: 15,
        averageCoverage: 85,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="leads" showMetrics={false} />);

    expect(screen.queryByText(/sMAPE/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/coverage/i)).not.toBeInTheDocument();
  });

  it("handles null smape values", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 3,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: null, coverage: 85 },
          { computedAt: "2025-01-02T00:00:00Z", smape: 12, coverage: 88 },
          { computedAt: "2025-01-03T00:00:00Z", smape: 18, coverage: 82 },
        ],
        badge: "good" as const,
        averageSmape: 15,
        averageCoverage: 85,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    const { container } = render(<AccuracySparkline metric="leads" />);

    // Should render SVG with 2 valid points (null smape excluded)
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();

    // Should still show average metrics
    expect(container.textContent).toContain("15.0");
  });

  it("renders sparkline with correct dimensions", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 2,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: 15, coverage: 85 },
          { computedAt: "2025-01-02T00:00:00Z", smape: 20, coverage: 80 },
        ],
        badge: "good" as const,
        averageSmape: 17.5,
        averageCoverage: 82.5,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    const { container } = render(<AccuracySparkline metric="leads" />);

    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("width", "60");
    expect(svg).toHaveAttribute("height", "20");
  });

  it("builds correct API URL with parameters", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 12,
        count: 0,
        points: [],
        badge: "unknown" as const,
        averageSmape: null,
        averageCoverage: null,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="leads" window={12} orgId="org_123" />);

    // Verify SWR was called with correct URL
    expect(mockUseSWR).toHaveBeenCalledWith(
      "/api/accuracy/summary?metric=leads&window=12&orgId=org_123",
      expect.any(Function),
      expect.any(Object)
    );
  });

  it("uses default window of 8 when not specified", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 0,
        points: [],
        badge: "unknown" as const,
        averageSmape: null,
        averageCoverage: null,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    render(<AccuracySparkline metric="leads" />);

    expect(mockUseSWR).toHaveBeenCalledWith(
      "/api/accuracy/summary?metric=leads&window=8",
      expect.any(Function),
      expect.any(Object)
    );
  });

  it("applies custom className", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 1,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: 15, coverage: 85 },
        ],
        badge: "good" as const,
        averageSmape: 15,
        averageCoverage: 85,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    const { container } = render(
      <AccuracySparkline metric="leads" className="custom-class" />
    );

    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.className).toContain("custom-class");
  });

  it("excludes component from PDF via data-pdf-exclude", () => {
    mockUseSWR.mockReturnValue({
      data: {
        metric: "leads",
        window: 8,
        count: 1,
        points: [
          { computedAt: "2025-01-01T00:00:00Z", smape: 15, coverage: 85 },
        ],
        badge: "good" as const,
        averageSmape: 15,
        averageCoverage: 85,
      },
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: jest.fn(),
    });

    const { container } = render(<AccuracySparkline metric="leads" />);

    const wrapper = container.querySelector("[data-pdf-exclude]");
    expect(wrapper).toBeInTheDocument();
  });
});
