/**
 * Performance Tests for PDF Generation
 *
 * Tests PDF generation performance, memory usage, and scalability
 * with various report sizes and complexity levels
 *
 * Note: PDFGenerator uses server-side API (/api/generate-pdf-report)
 * so we mock fetch instead of jsPDF
 */

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import PDFGenerator from "../../components/PDFGenerator";

// Mock PDF response helper
const createMockPdfResponse = (sizeKb: number = 50) => {
  // Create a base64-encoded "PDF" (just dummy data for testing)
  const dummyPdfContent = "JVBERi0xLjQKJeLjz9MK" + "A".repeat(sizeKb * 1024);
  return {
    pdf: btoa(dummyPdfContent),
    filename: "test-report.pdf",
  };
};

describe("PDF Generation Performance", () => {
  let mockFetch: jest.SpyInstance;

  beforeEach(() => {
    // Mock global fetch
    mockFetch = jest.spyOn(global, "fetch").mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(createMockPdfResponse(50)),
      } as Response)
    );

    // Mock URL.createObjectURL and revokeObjectURL
    global.URL.createObjectURL = jest.fn(() => "mock-blob-url");
    global.URL.revokeObjectURL = jest.fn();

    // Mock HTMLAnchorElement click to prevent actual navigation
    HTMLAnchorElement.prototype.click = jest.fn();
  });

  afterEach(() => {
    mockFetch.mockRestore();
    jest.restoreAllMocks();
  });

  describe("Generation Speed Benchmarks", () => {
    test("handles small report PDF within performance threshold", async () => {
      const user = userEvent.setup();
      const smallReport = {
        client_name: "Small Client",
        period_label: "Week 1 vs Week 2",
        high_level: Array(5).fill(null).map((_, i) => ({
          label: `Metric ${i + 1}`,
          current: 100 + i,
          previous: 90 + i,
          pct_change: 10,
          confidence: "high" as const,
        })),
        interpretation: "Brief analysis",
        analyst_notes: "Short notes",
        forecasting_data: null,
      };

      render(<PDFGenerator report={smallReport} />);
      const button = screen.getByRole("button", { name: /download pdf/i });

      const startTime = performance.now();
      await user.click(button);
      const endTime = performance.now();

      const generationTime = endTime - startTime;

      // Client-side processing should be quick
      expect(generationTime).toBeLessThan(1000);
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/generate-pdf-report",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
        })
      );
    });

    test("handles medium report PDF within acceptable time", async () => {
      const user = userEvent.setup();
      const mediumReport = {
        client_name: "Medium Client",
        period_label: "Month 1 vs Month 2",
        high_level: Array(15).fill(null).map((_, i) => ({
          label: `Metric ${i + 1}`,
          current: Math.random() * 1000,
          previous: Math.random() * 1000,
          pct_change: Math.random() * 100 - 50,
          definition: `Definition for metric ${i + 1}`,
          confidence: ["high", "medium", "low"][i % 3] as any,
          trend_direction: ["up", "down", "flat"][i % 3] as any,
        })),
        interpretation: "Detailed analysis. ".repeat(20),
        analyst_notes: "Comprehensive notes. ".repeat(30),
        forecasting_data: {
          trend_projections: Array(5).fill(null).map((_, i) => ({
            metric_name: `Metric ${i}`,
            period: "7_day" as const,
            projected_values: [1, 2, 3],
            confidence: 0.8,
            trend_direction: "increasing" as const,
          })),
          industry_benchmarks: Array(5).fill(null).map((_, i) => ({
            metric: `Metric ${i}`,
            industry_average: Math.random() * 100,
            performance_tier: "above_average" as const,
          })),
          forecast_insights: [
            {
              category: "opportunities" as const,
              insights: Array(10).fill(null).map((_, i) =>
                `Opportunity ${i}: ${Math.random() * 100}% potential (7 day forecast)`
              ),
            },
          ],
          overall_trend: "positive" as const,
        },
      };

      render(<PDFGenerator report={mediumReport} />);
      const button = screen.getByRole("button", { name: /download pdf/i });

      const startTime = performance.now();
      await user.click(button);
      const endTime = performance.now();

      const generationTime = endTime - startTime;

      // Medium reports should process reasonably quickly
      expect(generationTime).toBeLessThan(1500);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    test("handles large report PDF within acceptable time limit", async () => {
      const user = userEvent.setup();

      // Mock larger PDF response
      mockFetch.mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve(createMockPdfResponse(500)), // 500KB
        } as Response)
      );

      const largeReport = {
        client_name: "Large Enterprise Client",
        period_label: "Quarter 1 vs Quarter 2",
        high_level: Array(30).fill(null).map((_, i) => ({
          label: `Complex Metric ${i + 1}`,
          current: Math.random() * 10000,
          previous: Math.random() * 10000,
          pct_change: Math.random() * 200 - 100,
          definition: `Comprehensive definition for metric ${i + 1}`,
          confidence: ["high", "medium", "low"][i % 3] as any,
          trend_direction: ["up", "down", "flat"][i % 3] as any,
        })),
        interpretation: "Extensive executive summary. ".repeat(100),
        analyst_notes: "In-depth commentary. ".repeat(150),
        forecasting_data: {
          trend_projections: Array(15).fill(null).map((_, i) => ({
            metric_name: `Projected Metric ${i}`,
            period: ["7_day", "14_day", "30_day"][i % 3] as any,
            projected_values: Array(10).fill(null).map(() => Math.random() * 100),
            confidence: Math.random(),
            trend_direction: ["increasing", "decreasing", "stable"][i % 3] as any,
          })),
          industry_benchmarks: Array(20).fill(null).map((_, i) => ({
            metric: `Benchmark Metric ${i}`,
            industry_average: Math.random() * 1000,
            performance_tier: ["excellent", "above_average", "average", "below_average"][i % 4] as any,
            percentile: Math.floor(Math.random() * 100),
          })),
          forecast_insights: [
            {
              category: "opportunities" as const,
              insights: Array(25).fill(null).map((_, i) =>
                `Strategic opportunity ${i}`
              ),
            },
          ],
          overall_trend: "positive" as const,
        },
      };

      render(<PDFGenerator report={largeReport} />);
      const button = screen.getByRole("button", { name: /download pdf/i });

      const startTime = performance.now();
      await user.click(button);
      const endTime = performance.now();

      const generationTime = endTime - startTime;

      // Even large reports should complete within reasonable time
      expect(generationTime).toBeLessThan(2000);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("Memory Usage and Resource Management", () => {
    test("maintains consistent performance across multiple generations", async () => {
      const user = userEvent.setup();
      const testReport = {
        client_name: "Memory Test Client",
        high_level: Array(10).fill(null).map((_, i) => ({
          label: `Metric ${i}`,
          current: i * 100,
          previous: i * 90,
          pct_change: 10,
        })),
        interpretation: "Test interpretation",
        analyst_notes: "Test notes",
        forecasting_data: null,
      };

      render(<PDFGenerator report={testReport} />);
      const button = screen.getByRole("button", { name: /download pdf/i });
      const generationTimes: number[] = [];

      // Generate multiple PDFs
      for (let i = 0; i < 5; i++) {
        mockFetch.mockClear();

        const startTime = performance.now();
        await user.click(button);
        const endTime = performance.now();

        generationTimes.push(endTime - startTime);
        expect(mockFetch).toHaveBeenCalledTimes(1);
      }

      // Verify performance doesn't degrade significantly
      const firstGenTime = generationTimes[0];
      const lastGenTime = generationTimes[generationTimes.length - 1];
      const performanceDegradation = (lastGenTime - firstGenTime) / firstGenTime;

      // Performance should not degrade more than 100% over multiple generations
      expect(performanceDegradation).toBeLessThan(1.0);
    });

    test("handles API errors gracefully", async () => {
      const user = userEvent.setup();

      // Mock API error
      mockFetch.mockImplementation(() =>
        Promise.resolve({
          ok: false,
          status: 500,
          json: () => Promise.resolve({ error: "Server error" }),
        } as Response)
      );

      // Mock window.alert to prevent actual alerts
      const mockAlert = jest.spyOn(window, "alert").mockImplementation();

      const testReport = {
        client_name: "Error Test",
        high_level: [{ label: "Test", current: 100, previous: 90, pct_change: 10 }],
        interpretation: "Test",
        forecasting_data: null,
      };

      render(<PDFGenerator report={testReport} />);
      const button = screen.getByRole("button", { name: /download pdf/i });

      await user.click(button);

      // Should have called fetch
      expect(mockFetch).toHaveBeenCalled();

      // Should show error to user
      expect(mockAlert).toHaveBeenCalledWith(expect.stringContaining("failed"));

      mockAlert.mockRestore();
    });
  });

  describe("Resource Cleanup", () => {
    test("properly cleans up blob URLs after generation", async () => {
      const user = userEvent.setup();
      const testReport = {
        client_name: "Cleanup Test",
        high_level: [
          { label: "Test Metric", current: 100, previous: 90, pct_change: 10 },
        ],
        interpretation: "Test interpretation",
        forecasting_data: null,
      };

      render(<PDFGenerator report={testReport} />);
      const button = screen.getByRole("button", { name: /download pdf/i });

      await user.click(button);

      // Should create and revoke blob URL (jsdom adds localhost prefix)
      expect(URL.createObjectURL).toHaveBeenCalled();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith(expect.stringContaining("mock-blob-url"));
    });
  });

  describe("API Integration", () => {
    test("sends correct report data to API", async () => {
      const user = userEvent.setup();
      const testReport = {
        client_name: "API Test Client",
        period_label: "Test Period",
        high_level: [
          { label: "Revenue", current: 10000, previous: 9000, pct_change: 11.11 },
        ],
        interpretation: "Revenue increased",
        forecasting_data: null,
      };

      render(<PDFGenerator report={testReport} />);
      const button = screen.getByRole("button", { name: /download pdf/i });

      await user.click(button);

      expect(mockFetch).toHaveBeenCalledWith(
        "/api/generate-pdf-report",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ report: testReport }),
        })
      );
    });

    test("handles network timeouts gracefully", async () => {
      const user = userEvent.setup();

      // Mock network timeout
      mockFetch.mockImplementation(() =>
        new Promise((_, reject) => setTimeout(() => reject(new Error("Network timeout")), 10))
      );

      const mockAlert = jest.spyOn(window, "alert").mockImplementation();

      const testReport = {
        client_name: "Timeout Test",
        high_level: [{ label: "Test", current: 100, previous: 90, pct_change: 10 }],
        interpretation: "Test",
        forecasting_data: null,
      };

      render(<PDFGenerator report={testReport} />);
      const button = screen.getByRole("button", { name: /download pdf/i });

      await user.click(button);

      // Wait for timeout
      await new Promise(resolve => setTimeout(resolve, 20));

      expect(mockAlert).toHaveBeenCalledWith(expect.stringContaining("failed"));

      mockAlert.mockRestore();
    });
  });
});
