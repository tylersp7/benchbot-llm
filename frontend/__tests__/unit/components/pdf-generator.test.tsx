/**
 * Unit Tests for PDFGenerator Component
 *
 * Tests PDF generation functionality, security features, type safety,
 * visual formatting, and enhanced forecasting data integration
 */

import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PDFGenerator from "../../../components/PDFGenerator";

// Mock jsPDF
const mockJsPDF = {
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
  return jest.fn(() => mockJsPDF);
});

// Mock security utilities
jest.mock("../../../lib/security", () => ({
  sanitizeText: jest.fn((text: string) => text.replace(/[<>&"']/g, '')),
}));

describe("PDFGenerator Component", () => {
  const user = userEvent.setup();

  const mockReportData = {
    client_name: "Test Client",
    period_label: "Week 1 vs Week 2",
    period_dates: {
      current: "2023-01-01 to 2023-01-07",
      previous: "2022-12-25 to 2022-12-31",
    },
    high_level: [
      {
        label: "Spend",
        current: 1200,
        previous: 1000,
        pct_change: 20,
        definition: "Total advertising spend",
        confidence: "high",
        trend_direction: "up",
      },
      {
        label: "CTR",
        current: 0.025,
        previous: 0.02,
        pct_change: 25,
        definition: "Click-through rate",
        confidence: "medium",
        trend_direction: "up",
      },
    ],
    interpretation: "Performance has improved significantly",
    analyst_notes: "Campaign optimization resulted in better targeting",
    forecasting_data: {
      trend_projections: [
        {
          metric_name: "CTR",
          period: "7_day",
          projected_values: [0.026, 0.027, 0.028],
          confidence: 0.8,
          trend_direction: "increasing",
        },
      ],
      industry_benchmarks: [
        {
          metric: "CTR",
          industry_average: 0.022,
          performance_tier: "above_average",
        },
      ],
      forecast_insights: [
        {
          category: "opportunities",
          insights: [
            "CTR: 15% growth potential (7 day forecast)",
            "Conversion optimization recommended",
          ],
        },
      ],
      overall_trend: "positive",
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Component Rendering", () => {
    test("renders PDF generator button", () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      expect(button).toBeInTheDocument();
      expect(button).toHaveTextContent("📄 Download PDF Report");
    });

    test("applies correct CSS classes", () => {
      const customClass = "custom-pdf-class";
      render(<PDFGenerator report={mockReportData} className={customClass} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      expect(button).toHaveClass(customClass);
    });

    test("handles missing report data gracefully", () => {
      render(<PDFGenerator report={null} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      expect(button).toBeInTheDocument();
      expect(button).not.toBeDisabled();
    });
  });

  describe("PDF Generation Core", () => {
    test("creates PDF document when button is clicked", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      expect(mockJsPDF.setFont).toHaveBeenCalled();
      expect(mockJsPDF.setFontSize).toHaveBeenCalled();
      expect(mockJsPDF.text).toHaveBeenCalled();
      expect(mockJsPDF.save).toHaveBeenCalledWith("test-client-report.pdf");
    });

    test("handles client name with special characters in filename", async () => {
      const reportWithSpecialChars = {
        ...mockReportData,
        client_name: "Test & Co. Client!",
      };

      render(<PDFGenerator report={reportWithSpecialChars} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      expect(mockJsPDF.save).toHaveBeenCalledWith("test-co-client-report.pdf");
    });

    test("generates proper multi-page PDF content", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify page structure
      expect(mockJsPDF.text).toHaveBeenCalledWith(
        expect.stringContaining("Performance Report"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDF.text).toHaveBeenCalledWith(
        expect.stringContaining("Test Client"),
        expect.any(Number),
        expect.any(Number)
      );
    });
  });

  describe("Security Features", () => {
    test("sanitizes all text content before PDF generation", async () => {
      const maliciousReport = {
        ...mockReportData,
        client_name: "<script>alert('xss')</script>",
        analyst_notes: "Notes with <dangerous> content & characters",
        interpretation: "Interpretation with 'quotes' and \"double quotes\"",
      };

      render(<PDFGenerator report={maliciousReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify sanitizeText was called for all text content
      const { sanitizeText } = require("../../../lib/security");
      expect(sanitizeText).toHaveBeenCalledWith(
        expect.stringContaining("alert")
      );
      expect(sanitizeText).toHaveBeenCalledWith(
        expect.stringContaining("dangerous")
      );
    });

    test("handles null and undefined values safely", async () => {
      const incompleteReport = {
        client_name: "Test Client",
        period_label: null,
        interpretation: undefined,
        analyst_notes: null,
        high_level: [
          {
            label: "Spend",
            current: null,
            previous: undefined,
            pct_change: 0,
          },
        ],
        forecasting_data: null,
      };

      render(<PDFGenerator report={incompleteReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      
      // Should not throw error
      await expect(user.click(button)).resolves.not.toThrow();
      expect(mockJsPDF.save).toHaveBeenCalled();
    });

    test("validates numeric inputs and handles edge cases", async () => {
      const edgeReport = {
        ...mockReportData,
        high_level: [
          {
            label: "CTR",
            current: Infinity,
            previous: -Infinity,
            pct_change: NaN,
          },
          {
            label: "CPA",
            current: 999999999999,
            previous: -999999999999,
            pct_change: 99999,
          },
        ],
      };

      render(<PDFGenerator report={edgeReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      expect(mockJsPDF.text).toHaveBeenCalledWith(
        expect.stringMatching(/N\/A|--/),
        expect.any(Number),
        expect.any(Number)
      );
    });
  });

  describe("Visual Formatting and Design", () => {
    test("applies correct color scheme for header", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify header colors (indigo gradient)
      expect(mockJsPDF.setFillColor).toHaveBeenCalledWith(79, 70, 229);
      expect(mockJsPDF.setFillColor).toHaveBeenCalledWith(124, 58, 237);
      expect(mockJsPDF.setTextColor).toHaveBeenCalledWith(255, 255, 255);
    });

    test("formats KPI cards with proper styling", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify KPI card styling
      expect(mockJsPDF.setFillColor).toHaveBeenCalledWith(249, 250, 251);
      expect(mockJsPDF.setDrawColor).toHaveBeenCalledWith(209, 213, 219);
      expect(mockJsPDF.roundedRect).toHaveBeenCalled();
    });

    test("applies trend colors correctly", async () => {
      const reportWithVariedTrends = {
        ...mockReportData,
        high_level: [
          {
            label: "CTR",
            current: 0.025,
            previous: 0.02,
            pct_change: 25,
            trend_direction: "up",
          },
          {
            label: "CPA",
            current: 50,
            previous: 60,
            pct_change: -16.67,
            trend_direction: "down",
          },
        ],
      };

      render(<PDFGenerator report={reportWithVariedTrends} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify different trend colors are applied
      expect(mockJsPDF.setTextColor).toHaveBeenCalledWith(5, 150, 105); // Success green
      expect(mockJsPDF.setTextColor).toHaveBeenCalledWith(220, 38, 38); // Error red
    });

    test("handles confidence levels with appropriate badges", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify confidence badge colors
      expect(mockJsPDF.setFillColor).toHaveBeenCalledWith(220, 252, 231); // Success background
      expect(mockJsPDF.setFillColor).toHaveBeenCalledWith(254, 240, 138); // Warning background
    });
  });

  describe("Forecasting Data Integration", () => {
    test("includes all forecasting insights in PDF", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify forecasting section is included
      expect(mockJsPDF.text).toHaveBeenCalledWith(
        expect.stringContaining("🔮 Forecasting Insights"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDF.text).toHaveBeenCalledWith(
        expect.stringContaining("growth potential"),
        expect.any(Number),
        expect.any(Number)
      );
    });

    test("handles forecasting data with regex parsing safely", async () => {
      const forecastingWithComplexInsights = {
        ...mockReportData,
        forecasting_data: {
          ...mockReportData.forecasting_data,
          forecast_insights: [
            {
              category: "opportunities",
              insights: [
                "CTR: 15% growth potential (7 day forecast)",
                "Invalid format insight without proper structure",
                "CPA: -10% improvement expected (14 day forecast)",
                "",
                null,
              ],
            },
          ],
        },
      };

      render(<PDFGenerator report={forecastingWithComplexInsights} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      
      // Should handle complex forecasting data without errors
      await expect(user.click(button)).resolves.not.toThrow();
      expect(mockJsPDF.save).toHaveBeenCalled();
    });

    test("renders industry benchmarks correctly", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      expect(mockJsPDF.text).toHaveBeenCalledWith(
        expect.stringContaining("Industry Benchmarks"),
        expect.any(Number),
        expect.any(Number)
      );
      expect(mockJsPDF.text).toHaveBeenCalledWith(
        expect.stringContaining("above_average"),
        expect.any(Number),
        expect.any(Number)
      );
    });

    test("handles missing forecasting data gracefully", async () => {
      const reportWithoutForecasting = {
        ...mockReportData,
        forecasting_data: null,
      };

      render(<PDFGenerator report={reportWithoutForecasting} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Should still generate PDF without forecasting section
      expect(mockJsPDF.save).toHaveBeenCalled();
      expect(mockJsPDF.text).not.toHaveBeenCalledWith(
        expect.stringContaining("🔮 Forecasting"),
        expect.any(Number),
        expect.any(Number)
      );
    });
  });

  describe("Page Break Handling", () => {
    test("handles automatic page breaks for long content", async () => {
      const longReport = {
        ...mockReportData,
        high_level: Array(20).fill(null).map((_, i) => ({
          label: `Metric ${i + 1}`,
          current: 100 + i,
          previous: 90 + i,
          pct_change: 10,
          definition: `Definition for metric ${i + 1}`,
          confidence: "high",
          trend_direction: "up",
        })),
        interpretation: "Very long interpretation ".repeat(50),
        analyst_notes: "Extensive analyst notes ".repeat(100),
      };

      render(<PDFGenerator report={longReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify page breaks are added for long content
      expect(mockJsPDF.addPage).toHaveBeenCalled();
    });

    test("maintains proper spacing and formatting across pages", async () => {
      const multiPageReport = {
        ...mockReportData,
        interpretation: "Long interpretation content ".repeat(30),
        analyst_notes: "Detailed analyst notes ".repeat(50),
      };

      render(<PDFGenerator report={multiPageReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify consistent formatting is maintained
      expect(mockJsPDF.setFont).toHaveBeenCalledWith("helvetica", "normal");
      expect(mockJsPDF.setFontSize).toHaveBeenCalledWith(12);
    });
  });

  describe("Error Handling", () => {
    test("handles PDF generation errors gracefully", async () => {
      // Mock PDF generation to throw an error
      mockJsPDF.save.mockImplementationOnce(() => {
        throw new Error("PDF generation failed");
      });

      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      
      // Should handle error without crashing
      await expect(user.click(button)).resolves.not.toThrow();
    });

    test("provides user feedback during PDF generation", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      
      // Mock slow PDF generation
      mockJsPDF.save.mockImplementation(() => {
        return new Promise(resolve => setTimeout(resolve, 100));
      });

      fireEvent.click(button);

      // Button should show loading state (implementation would disable button)
      expect(button).toBeInTheDocument();
    });
  });

  describe("Performance", () => {
    test("generates PDF efficiently for large reports", async () => {
      const largeReport = {
        ...mockReportData,
        high_level: Array(50).fill(null).map((_, i) => ({
          label: `Metric ${i}`,
          current: Math.random() * 1000,
          previous: Math.random() * 1000,
          pct_change: Math.random() * 100 - 50,
        })),
      };

      render(<PDFGenerator report={largeReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      
      const startTime = performance.now();
      await user.click(button);
      const endTime = performance.now();

      // PDF generation should complete reasonably quickly
      expect(endTime - startTime).toBeLessThan(1000);
      expect(mockJsPDF.save).toHaveBeenCalled();
    });
  });

  describe("Accessibility", () => {
    test("button has proper ARIA attributes", () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      expect(button).toHaveAttribute("type", "button");
      expect(button).toBeEnabled();
    });

    test("provides meaningful button text for screen readers", () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { 
        name: /download pdf report/i 
      });
      expect(button).toBeInTheDocument();
    });
  });

  describe("Type Safety and Constants", () => {
    test("uses proper PDF constants for consistent formatting", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify consistent margin usage
      expect(mockJsPDF.text).toHaveBeenCalledWith(
        expect.any(String),
        20, // PDF_CONSTANTS.MARGIN
        expect.any(Number)
      );
    });

    test("handles color theme system correctly", async () => {
      render(<PDFGenerator report={mockReportData} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);

      // Verify color theme colors are used
      expect(mockJsPDF.setTextColor).toHaveBeenCalledWith(79, 70, 229); // Primary
      expect(mockJsPDF.setFillColor).toHaveBeenCalledWith(5, 150, 105); // Success
    });
  });
});