/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  ContextChips,
  ContextChipsCompact,
  mapExternalSignalsToChips,
  ContextSignal,
} from "../../../../components/simplified/ContextChips";
import { track } from "../../../../lib/analytics";

// Mock analytics
jest.mock("../../../../lib/analytics", () => ({
  track: jest.fn(),
}));

describe("ContextChips", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockSignals: ContextSignal[] = [
    {
      type: "seasonality",
      label: "Holiday season",
      impact: "positive",
      details: "Black Friday approaching",
    },
    { type: "economic", label: "Inflation at 3.2%", impact: "negative" },
    { type: "trend", label: "Search interest rising", impact: "positive" },
    { type: "event", label: "Industry conference", impact: "neutral" },
  ];

  it("renders all visible signals", () => {
    render(<ContextChips signals={mockSignals} maxVisible={4} />);

    expect(screen.getByText("Holiday season")).toBeInTheDocument();
    expect(screen.getByText("Inflation at 3.2%")).toBeInTheDocument();
    expect(screen.getByText("Search interest rising")).toBeInTheDocument();
    expect(screen.getByText("Industry conference")).toBeInTheDocument();
  });

  it("respects maxVisible prop", () => {
    render(<ContextChips signals={mockSignals} maxVisible={2} />);

    expect(screen.getByText("Holiday season")).toBeInTheDocument();
    expect(screen.getByText("Inflation at 3.2%")).toBeInTheDocument();
    expect(
      screen.queryByText("Search interest rising")
    ).not.toBeInTheDocument();
    expect(screen.getByText("+2 more")).toBeInTheDocument();
  });

  it("returns null when signals is empty", () => {
    const { container } = render(<ContextChips signals={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("tracks chip clicks", () => {
    render(<ContextChips signals={mockSignals} />);

    fireEvent.click(screen.getByText("Holiday season"));

    expect(track).toHaveBeenCalledWith("context_chip_clicked", {
      type: "seasonality",
      label: "Holiday season",
      impact: "positive",
    });
  });

  it("applies correct styling based on impact", () => {
    render(<ContextChips signals={mockSignals} />);

    // Check that positive impact has green styling
    const positiveChip = screen.getByText("Holiday season").closest("div");
    expect(positiveChip).toHaveClass("bg-green-50");

    // Check that negative impact has red styling
    const negativeChip = screen.getByText("Inflation at 3.2%").closest("div");
    expect(negativeChip).toHaveClass("bg-red-50");
  });
});

describe("ContextChipsCompact", () => {
  const mockSignals: ContextSignal[] = [
    { type: "trend", label: "Rising interest", impact: "positive" },
    { type: "economic", label: "GDP growth", impact: "positive" },
    { type: "seasonality", label: "Q4 rush", impact: "neutral" },
  ];

  it("renders compact version with limited signals", () => {
    render(<ContextChipsCompact signals={mockSignals} />);

    expect(screen.getByText("Context:")).toBeInTheDocument();
    expect(screen.getByText("Rising interest")).toBeInTheDocument();
    expect(screen.getByText("GDP growth")).toBeInTheDocument();
    expect(screen.getByText("+1")).toBeInTheDocument();
  });

  it("returns null when signals is empty", () => {
    const { container } = render(<ContextChipsCompact signals={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

describe("mapExternalSignalsToChips", () => {
  it("maps seasonality signals correctly", () => {
    const signals = [
      { signalType: "seasonality", category: "holiday", signalValue: 1.2 },
    ];

    const chips = mapExternalSignalsToChips(signals);

    expect(chips[0].type).toBe("seasonality");
    expect(chips[0].label).toBe("Holiday period");
    expect(chips[0].impact).toBe("positive");
  });

  it("maps FRED economic signals correctly", () => {
    const signals = [{ signalType: "fred", category: "cpi", signalValue: 3.2 }];

    const chips = mapExternalSignalsToChips(signals);

    expect(chips[0].type).toBe("economic");
    expect(chips[0].label).toBe("Inflation at 3.2%");
  });

  it("maps Google Trends signals correctly", () => {
    const signals = [
      { signalType: "google_trends", category: "ads", signalValue: 1.15 },
    ];

    const chips = mapExternalSignalsToChips(signals);

    expect(chips[0].type).toBe("trend");
    expect(chips[0].label).toBe("Search interest rising");
    expect(chips[0].impact).toBe("positive");
  });

  it("handles declining trends", () => {
    const signals = [
      { signalType: "google_trends", category: "ads", signalValue: 0.85 },
    ];

    const chips = mapExternalSignalsToChips(signals);

    expect(chips[0].label).toBe("Search interest declining");
    expect(chips[0].impact).toBe("negative");
  });

  it("handles neutral signal values", () => {
    const signals = [
      { signalType: "google_trends", category: "ads", signalValue: 1.0 },
    ];

    const chips = mapExternalSignalsToChips(signals);

    expect(chips[0].label).toBe("Search interest stable");
    expect(chips[0].impact).toBe("neutral");
  });

  it("handles seasonality event metadata", () => {
    const signals = [
      {
        signalType: "seasonality",
        category: "event",
        signalValue: 1.3,
        metadata: { event: "Black Friday" },
      },
    ];

    const chips = mapExternalSignalsToChips(signals);

    expect(chips[0].label).toBe("Black Friday");
    expect(chips[0].details).toContain("30%");
  });
});
