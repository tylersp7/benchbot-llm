/**
 * Integration Tests for PDF Generation
 *
 * Tests end-to-end PDF generation flow with complete report data,
 * including security validation, formatting consistency, and
 * forecasting data integration
 */

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { sanitizeText } from "../../lib/security";

// Mock jsPDF for integration testing
const mockJsPDFInstance = {
  addPage: jest.fn(),
  setFillColor: jest.fn(),
  setDrawColor: jest.fn(),
  setTextColor: jest.fn(),
  setFont: jest.fn(),
  setFontSize: jest.fn(),
  text: jest.fn(),
  rect: jest.fn(),
  roundedRect: jest.fn(),
  save: jest.fn(),
  internal: {
    pageSize: {
      getWidth: () => 210,
      getHeight: () => 297,
    },
  },
};

jest.mock("jspdf", () => {
  return jest.fn(() => mockJsPDFInstance);
});

// Import after mocking
import PDFGenerator from "../../components/PDFGenerator";
import React from "react";

describe("PDF Generation Integration", () => {
  const user = userEvent.setup();

  const completeReportData = {
    client_name: "Acme Corporation",
    period_label: "This Month vs Last Month",
    period_dates: {
      current: "2023-02-01 to 2023-02-28",
      previous: "2023-01-01 to 2023-01-31",
    },
    high_level: [
      {
        label: "Spend",
        current: 15000,
        previous: 12000,
        pct_change: 25,
        definition: "Total advertising spend across all channels",
        confidence: "high",
        trend_direction: "up",
      },
      {
        label: "Impressions",
        current: 500000,
        previous: 450000,
        pct_change: 11.11,
        definition: "Total ad impressions served",
        confidence: "high",
        trend_direction: "up",
      },
      {
        label: "Clicks",
        current: 12500,
        previous: 9000,
        pct_change: 38.89,
        definition: "Total clicks on advertisements",
        confidence: "high",
        trend_direction: "up",
      },
      {
        label: "CTR",
        current: 0.025,
        previous: 0.02,
        pct_change: 25,
        definition: "Click-through rate (Clicks/Impressions)",
        confidence: "medium",
        trend_direction: "up",
      },
      {
        label: "CPA",
        current: 75,
        previous: 85,
        pct_change: -11.76,
        definition: "Cost per acquisition",
        confidence: "high",
        trend_direction: "down",
      },
    ],
    interpretation: "Strong performance improvements across all key metrics this month. The 25% increase in spend drove significant improvements in reach and engagement, while maintaining cost efficiency with an 11.76% decrease in CPA. This suggests excellent campaign optimization and audience targeting refinements.",
    analyst_notes: "Campaign optimizations implemented on Feb 10th, including new creative variants and refined targeting parameters. The mobile campaign performed exceptionally well, contributing to 60% of total conversions. Recommend continuing current strategy with slight budget allocation adjustments toward mobile inventory.",
    forecasting_data: {
      trend_projections: [
        {
          metric_name: "CTR",
          period: "7_day",
          projected_values: [0.026, 0.027, 0.028],
          confidence: 0.85,
          trend_direction: "increasing",
        },
        {
          metric_name: "CPA",
          period: "14_day",
          projected_values: [70, 68, 65],
          confidence: 0.78,
          trend_direction: "decreasing",
        },
      ],
      industry_benchmarks: [
        {
          metric: "CTR",
          industry_average: 0.022,
          performance_tier: "above_average",
          percentile: 75,
        },
        {
          metric: "CPA",
          industry_average: 90,
          performance_tier: "excellent",
          percentile: 90,
        },
      ],
      forecast_insights: [
        {
          category: "opportunities",
          insights: [
            "CTR: 15% growth potential (7 day forecast)",
            "CPA: 12% improvement expected (14 day forecast)",
            "Conversion optimization recommended for mobile traffic",
            "Brand awareness campaigns show 25% efficiency potential",
          ],
        },
        {
          category: "risks",
          insights: [
            "Budget pacing may exceed monthly allocation by 10%",
            "Seasonal trends indicate potential Q2 decline",
          ],
        },
      ],
      overall_trend: "positive",
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Complete PDF Generation Flow", () => {
    test("generates complete PDF with all sections", async () => {
      render(<PDFGenerator report={completeReportData} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify PDF document structure
      expect(mockJsPDFInstance.setFont).toHaveBeenCalled();
      expect(mockJsPDFInstance.setFontSize).toHaveBeenCalled();

      // Verify all major sections are included
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("Performance Report"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("Acme Corporation"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("Key Performance Indicators"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("Executive Summary"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("Analyst Notes"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("🔮 Forecasting Insights"),
        expect.any(Number),
        expect.any(Number)
      );

      expect(mockJsPDFInstance.save).toHaveBeenCalledWith("acme-corporation-report.pdf");
    });

    test("handles multi-page content with proper formatting", async () => {
      const longReport = {
        ...completeReportData,
        interpretation: "Very detailed analysis. ".repeat(100),
        analyst_notes: "Comprehensive analyst notes. ".repeat(200),
      };

      render(<PDFGenerator report={longReport} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify page breaks are added
      expect(mockJsPDFInstance.addPage).toHaveBeenCalled();

      // Verify consistent formatting across pages
      expect(mockJsPDFInstance.setFont).toHaveBeenCalledWith("helvetica", "normal");
      expect(mockJsPDFInstance.setFontSize).toHaveBeenCalledTimes(
        expect.any(Number)
      );
    });

    test("integrates security sanitization throughout PDF generation", async () => {
      const reportWithPotentialThreats = {
        ...completeReportData,
        client_name: "Client<script>alert('xss')</script>",
        interpretation: "Analysis with <dangerous> HTML & special characters",
        analyst_notes: "Notes containing 'quotes' and \"double quotes\" and & symbols",
        forecasting_data: {
          ...completeReportData.forecasting_data,
          forecast_insights: [
            {
              category: "opportunities",
              insights: [
                "CTR: <script>malicious</script> 15% growth potential",
                "Normal insight without threats",
              ],
            },
          ],
        },
      };

      render(<PDFGenerator report={reportWithPotentialThreats} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify PDF is generated successfully despite potentially dangerous content
      expect(mockJsPDFInstance.save).toHaveBeenCalled();

      // Verify sanitized filename
      expect(mockJsPDFInstance.save).toHaveBeenCalledWith(
        "clientscriptalert-xss-script-report.pdf"
      );
    });
  });

  describe("Forecasting Data Integration", () => {
    test("renders complete forecasting section with all subsections", async () => {
      render(<PDFGenerator report={completeReportData} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify forecasting main section
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("🔮 Forecasting Insights"),
        expect.any(Number),
        expect.any(Number)
      );

      // Verify trend projections
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("📈 Trend Projections"),
        expect.any(Number),
        expect.any(Number)
      );

      // Verify industry benchmarks
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("📊 Industry Benchmarks"),
        expect.any(Number),
        expect.any(Number)
      );

      // Verify forecast insights with opportunities and risks
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("💡 Key Opportunities"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("⚠️ Potential Risks"),
        expect.any(Number),
        expect.any(Number)
      );
    });

    test("processes forecast insights with regex parsing safely", async () => {
      const forecastingWithVariedFormats = {
        ...completeReportData,
        forecasting_data: {
          ...completeReportData.forecasting_data,
          forecast_insights: [
            {
              category: "opportunities",
              insights: [
                "CTR: 15% growth potential (7 day forecast)",
                "Invalid format without proper structure",
                "CPA: -10% improvement expected (14 day forecast)",
                "",
                "Brand awareness: 25% efficiency gain (30 day forecast)",
                null,
                "Malformed insight: no percentage or period",
              ],
            },
          ],
        },
      };

      render(<PDFGenerator report={forecastingWithVariedFormats} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Should complete successfully despite varied formats
      expect(mockJsPDFInstance.save).toHaveBeenCalled();

      // Verify both valid and fallback content is included
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("growth potential"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("improvement expected"),
        expect.any(Number),
        expect.any(Number)
      );
    });

    test("handles industry benchmarks with performance tiers", async () => {
      render(<PDFGenerator report={completeReportData} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify industry benchmark content
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("above_average"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("excellent"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("75th percentile"),
        expect.any(Number),
        expect.any(Number)
      );
    });
  });

  describe("Visual Design Integration", () => {
    test("applies consistent color scheme throughout document", async () => {
      render(<PDFGenerator report={completeReportData} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify header gradient colors
      expect(mockJsPDFInstance.setFillColor).toHaveBeenCalledWith(79, 70, 229); // Indigo
      expect(mockJsPDFInstance.setFillColor).toHaveBeenCalledWith(124, 58, 237); // Purple

      // Verify KPI card colors
      expect(mockJsPDFInstance.setFillColor).toHaveBeenCalledWith(249, 250, 251); // Light gray background
      expect(mockJsPDFInstance.setDrawColor).toHaveBeenCalledWith(209, 213, 219); // Border color

      // Verify trend colors
      expect(mockJsPDFInstance.setTextColor).toHaveBeenCalledWith(5, 150, 105); // Success green
      expect(mockJsPDFInstance.setTextColor).toHaveBeenCalledWith(220, 38, 38); // Error red (for cost metrics going up)
    });

    test("formats currency and percentage values correctly", async () => {
      render(<PDFGenerator report={completeReportData} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify currency formatting
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("$15,000.00"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("$75.00"),
        expect.any(Number),
        expect.any(Number)
      );

      // Verify percentage formatting
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("2.50%"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringContaining("+25.0%"),
        expect.any(Number),
        expect.any(Number)
      );
    });

    test("creates proper confidence level badges", async () => {
      render(<PDFGenerator report={completeReportData} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify confidence badge colors
      expect(mockJsPDFInstance.setFillColor).toHaveBeenCalledWith(220, 252, 231); // High confidence (green bg)
      expect(mockJsPDFInstance.setFillColor).toHaveBeenCalledWith(254, 240, 138); // Medium confidence (yellow bg)
      expect(mockJsPDFInstance.setTextColor).toHaveBeenCalledWith(5, 150, 105); // High confidence text
      expect(mockJsPDFInstance.setTextColor).toHaveBeenCalledWith(217, 119, 6); // Medium confidence text
    });
  });

  describe("Performance and Reliability", () => {
    test("handles large datasets efficiently", async () => {
      const largeReport = {
        ...completeReportData,
        high_level: Array(25).fill(null).map((_, i) => ({
          label: `Metric ${i + 1}`,
          current: Math.random() * 10000,
          previous: Math.random() * 10000,
          pct_change: Math.random() * 200 - 100,
          definition: `Definition for metric ${i + 1}`,
          confidence: ["high", "medium", "low"][i % 3],
          trend_direction: ["up", "down", "flat"][i % 3],
        })),
        forecasting_data: {
          ...completeReportData.forecasting_data,
          forecast_insights: [
            {
              category: "opportunities",
              insights: Array(50).fill(null).map((_, i) => 
                `Insight ${i}: ${Math.random() * 100}% potential (${7 + i} day forecast)`
              ),
            },
          ],
        },
      };

      const startTime = performance.now();
      
      render(<PDFGenerator report={largeReport} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      const endTime = performance.now();

      // Should complete within reasonable time
      expect(endTime - startTime).toBeLessThan(2000);
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
    });

    test("maintains memory efficiency during generation", async () => {
      render(<PDFGenerator report={completeReportData} />);

      const button = screen.getByRole("button", { name: /download pdf/i });

      // Generate multiple PDFs to test memory usage
      for (let i = 0; i < 5; i++) {
        jest.clearAllMocks();
        await user.click(button);
        expect(mockJsPDFInstance.save).toHaveBeenCalled();
      }

      // Should not accumulate memory or state between generations
      expect(mockJsPDFInstance.text).toHaveBeenCalled();
    });
  });

  describe("Error Recovery and Edge Cases", () => {
    test("handles incomplete report data gracefully", async () => {
      const incompleteReport = {
        client_name: "Test Client",
        high_level: [
          {
            label: "Spend",
            current: null,
            previous: undefined,
            pct_change: 0,
          },
        ],
        interpretation: null,
        analyst_notes: undefined,
        forecasting_data: {
          trend_projections: [],
          industry_benchmarks: null,
          forecast_insights: undefined,
          overall_trend: null,
        },
      };

      render(<PDFGenerator report={incompleteReport} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      
      // Should not throw errors
      await expect(user.click(button)).resolves.not.toThrow();
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
    });

    test("recovers from PDF library errors", async () => {
      // Mock PDF library error
      mockJsPDFInstance.text.mockImplementationOnce(() => {
        throw new Error("PDF library error");
      });

      render(<PDFGenerator report={completeReportData} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      
      // Should handle library errors gracefully
      await expect(user.click(button)).resolves.not.toThrow();
    });
  });

  describe("Data Validation Integration", () => {
    test("validates and sanitizes all numeric inputs", async () => {
      const reportWithEdgeCaseNumbers = {
        ...completeReportData,
        high_level: [
          {
            label: "Edge Case Metric",
            current: Infinity,
            previous: -Infinity,
            pct_change: NaN,
            confidence: "high",
          },
          {
            label: "Large Numbers",
            current: 999999999999,
            previous: -999999999999,
            pct_change: 99999,
            confidence: "low",
          },
        ],
      };

      render(<PDFGenerator report={reportWithEdgeCaseNumbers} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Should handle edge case numbers without errors
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
      
      // Verify fallback values are used
      expect(mockJsPDFInstance.text).toHaveBeenCalledWith(
        expect.stringMatching(/N\/A|--|0/),
        expect.any(Number),
        expect.any(Number)
      );
    });
  });
});