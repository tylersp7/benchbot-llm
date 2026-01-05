import React from "react";
import { render, screen } from "@testing-library/react";
import QualityFlags from "../../../components/QualityFlags";

interface QualityFlag {
  scope: string;
  metric?: string | null;
  severity: string;
  reason: string;
}

describe("QualityFlags Component", () => {
  const mockFlags: QualityFlag[] = [
    {
      scope: "org",
      severity: "block",
      reason:
        "Insufficient data: Less than 7 days of historical data available",
    },
    {
      scope: "campaign",
      metric: "CVR",
      severity: "warn",
      reason: "High anomaly rate: 25% of data points flagged as outliers",
    },
    {
      scope: "metric",
      metric: "CPL",
      severity: "info",
      reason: "Zero leads detected for the reporting period",
    },
  ];

  it("renders nothing when flags array is empty", () => {
    const { container } = render(<QualityFlags flags={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing when flags is undefined", () => {
    const { container } = render(<QualityFlags flags={undefined} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders data quality flags header", () => {
    render(<QualityFlags flags={mockFlags} />);
    expect(screen.getByText("Data Quality Flags")).toBeInTheDocument();
  });

  it("renders all flag entries", () => {
    render(<QualityFlags flags={mockFlags} />);
    expect(screen.getByText(/Insufficient data/)).toBeInTheDocument();
    expect(screen.getByText(/High anomaly rate/)).toBeInTheDocument();
    expect(screen.getByText(/Zero leads detected/)).toBeInTheDocument();
  });

  it("displays correct severity badges", () => {
    render(<QualityFlags flags={mockFlags} />);
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText("Warning")).toBeInTheDocument();
    expect(screen.getByText("Info")).toBeInTheDocument();
  });

  it("applies correct severity styling - block", () => {
    render(<QualityFlags flags={[mockFlags[0]]} />);
    const criticalBadge = screen.getByText("Critical");
    expect(criticalBadge).toHaveClass("bg-red-100", "text-red-800");
  });

  it("applies correct severity styling - warn", () => {
    render(<QualityFlags flags={[mockFlags[1]]} />);
    const warningBadge = screen.getByText("Warning");
    expect(warningBadge).toHaveClass("bg-yellow-100", "text-yellow-800");
  });

  it("applies correct severity styling - info", () => {
    render(<QualityFlags flags={[mockFlags[2]]} />);
    const infoBadge = screen.getByText("Info");
    expect(infoBadge).toHaveClass("bg-blue-100", "text-blue-800");
  });

  it("displays scope information", () => {
    render(<QualityFlags flags={mockFlags} />);
    expect(screen.getByText(/Scope: org/)).toBeInTheDocument();
    expect(screen.getByText(/Scope: campaign/)).toBeInTheDocument();
    expect(screen.getByText(/Scope: metric/)).toBeInTheDocument();
  });

  it("displays metric when provided", () => {
    render(<QualityFlags flags={mockFlags} />);
    expect(screen.getByText(/Metric: CVR/)).toBeInTheDocument();
    expect(screen.getByText(/Metric: CPL/)).toBeInTheDocument();
  });

  it("does not display metric when not provided", () => {
    render(<QualityFlags flags={[mockFlags[0]]} />);
    const scopeText = screen.getByText(/Scope: org/);
    expect(scopeText.textContent).not.toContain("Metric:");
  });

  it("has data-pdf-exclude attribute on container", () => {
    const { container } = render(<QualityFlags flags={mockFlags} />);
    const mainDiv = container.querySelector("[data-pdf-exclude]");
    expect(mainDiv).toBeInTheDocument();
  });

  it("renders flags in the order provided", () => {
    render(<QualityFlags flags={mockFlags} />);
    const flagReasons = screen.getAllByText(
      /Insufficient data|High anomaly|Zero leads/
    );
    expect(flagReasons[0]).toHaveTextContent("Insufficient data");
    expect(flagReasons[1]).toHaveTextContent("High anomaly");
    expect(flagReasons[2]).toHaveTextContent("Zero leads");
  });

  it("handles unknown severity level gracefully", () => {
    const unknownSeverityFlag: QualityFlag = {
      scope: "org",
      severity: "unknown",
      reason: "Test reason",
    };

    render(<QualityFlags flags={[unknownSeverityFlag]} />);
    expect(screen.getByText("unknown")).toBeInTheDocument();
    expect(screen.getByText("Test reason")).toBeInTheDocument();
  });

  it("applies default styling for unknown severity", () => {
    const unknownSeverityFlag: QualityFlag = {
      scope: "org",
      severity: "unknown",
      reason: "Test reason",
    };

    render(<QualityFlags flags={[unknownSeverityFlag]} />);
    const badge = screen.getByText("unknown");
    expect(badge).toHaveClass("bg-gray-100", "text-gray-700");
  });

  it("handles null metric gracefully", () => {
    const flagWithNullMetric: QualityFlag = {
      scope: "campaign",
      metric: null,
      severity: "warn",
      reason: "Test warning",
    };

    render(<QualityFlags flags={[flagWithNullMetric]} />);
    const scopeText = screen.getByText(/Scope: campaign/);
    expect(scopeText.textContent).not.toContain("Metric:");
  });

  it("renders multiple flags with same severity", () => {
    const multipleCritical: QualityFlag[] = [
      {
        scope: "org",
        severity: "block",
        reason: "First critical issue",
      },
      {
        scope: "campaign",
        severity: "block",
        reason: "Second critical issue",
      },
    ];

    render(<QualityFlags flags={multipleCritical} />);
    const criticalBadges = screen.getAllByText("Critical");
    expect(criticalBadges).toHaveLength(2);
  });

  it("uses red background for flag containers with block severity", () => {
    const { container } = render(<QualityFlags flags={[mockFlags[0]]} />);
    const flagContainer = container.querySelector(".bg-red-50");
    expect(flagContainer).toBeInTheDocument();
  });

  it("displays full reason text", () => {
    const longReasonFlag: QualityFlag = {
      scope: "metric",
      metric: "Spend",
      severity: "warn",
      reason:
        "This is a very long reason that explains in detail what went wrong with the data quality and why this flag was triggered",
    };

    render(<QualityFlags flags={[longReasonFlag]} />);
    expect(
      screen.getByText(/This is a very long reason that explains in detail/)
    ).toBeInTheDocument();
  });

  it("renders with proper accessibility structure", () => {
    render(<QualityFlags flags={mockFlags} />);
    const list = screen.getByRole("list");
    expect(list).toBeInTheDocument();

    const listItems = screen.getAllByRole("listitem");
    expect(listItems).toHaveLength(3);
  });

  it("handles empty reason string", () => {
    const emptyReasonFlag: QualityFlag = {
      scope: "org",
      severity: "info",
      reason: "",
    };

    render(<QualityFlags flags={[emptyReasonFlag]} />);
    expect(screen.getByText("Info")).toBeInTheDocument();
    const reasonElement = screen.getByText(/Scope: org/).closest("li");
    expect(reasonElement).toBeInTheDocument();
  });
});
