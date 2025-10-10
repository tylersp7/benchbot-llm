import React from "react";
import { render, screen } from "@testing-library/react";
import MetricTable from "../../../components/MetricTable";

describe("MetricTable", () => {
  const baseMetric = {
    label: "CVR",
    current: 0.034,
    previous: 0.028,
    pct_change: 21.4,
    definition: "Conversion Rate (Conversions ÷ Clicks)",
    confidence: "medium",
    confidence_score: 62,
    confidence_factors: [
      "Volume factor: 1,200 clicks observed in the last 14 days (75/100)",
      "Stability factor: daily variability ≈ 8.2% (68/100)",
    ],
    methodology: {
      formula: "Conversions ÷ Clicks",
      adjustments: "Bayesian smoothing (α=1, β=20) applied for low volume",
      why_it_matters: "Shows landing page conversion efficiency",
    },
    sample_size: 1200,
    adjusted_value: 0.031,
    stability_index: 8.2,
    recent_change: 6.4,
    anomaly_count: 1,
    trend_direction: "up",
  };

  it("renders methodology and confidence details", () => {
    render(React.createElement(MetricTable, { metrics: [baseMetric] }));

    expect(
      screen.getByRole("table", {
        name: /performance metrics comparison table/i,
      })
    ).toBeInTheDocument();

    expect(screen.getByText("CVR")).toBeInTheDocument();
    expect(screen.getByText("Sample size: 1,200")).toBeInTheDocument();
    expect(screen.getByText("Smoothed: 3.10%")).toBeInTheDocument();
    expect(screen.getByText(/High confidence|Medium confidence|Low confidence/)).toHaveTextContent(
      "Medium confidence (62)"
    );
    expect(
      screen.getByText(/Volume factor: 1,200 clicks observed/)
    ).toBeInTheDocument();
    expect(screen.getByText(/Stability: ±8\.2%/)).toBeInTheDocument();
    expect(screen.getByText(/Recent Δ: \+6\.4%/)).toBeInTheDocument();
    expect(screen.getByText(/Anomalies: 1/)).toBeInTheDocument();
  });
});
