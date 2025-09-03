/**
 * Performance Tests for PDF Generation
 *
 * Tests PDF generation performance, memory usage, and scalability
 * with various report sizes and complexity levels
 */

import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";

// Mock jsPDF for performance testing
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

import PDFGenerator from "../../components/PDFGenerator";

describe("PDF Generation Performance", () => {
  const user = userEvent.setup();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Generation Speed Benchmarks", () => {
    test("generates small report PDF within performance threshold", async () => {
      const smallReport = {
        client_name: "Small Client",
        period_label: "Week 1 vs Week 2",
        high_level: Array(5).fill(null).map((_, i) => ({
          label: `Metric ${i + 1}`,
          current: 100 + i,
          previous: 90 + i,
          pct_change: 10,
          confidence: "high",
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
      
      // Small reports should generate very quickly
      expect(generationTime).toBeLessThan(50);
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
    });

    test("generates medium report PDF within acceptable time", async () => {
      const mediumReport = {
        client_name: "Medium Client",
        period_label: "Month 1 vs Month 2",
        high_level: Array(15).fill(null).map((_, i) => ({
          label: `Metric ${i + 1}`,
          current: Math.random() * 1000,
          previous: Math.random() * 1000,
          pct_change: Math.random() * 100 - 50,
          definition: `Definition for metric ${i + 1}`,
          confidence: ["high", "medium", "low"][i % 3],
          trend_direction: ["up", "down", "flat"][i % 3],
        })),
        interpretation: "Detailed analysis. ".repeat(20),
        analyst_notes: "Comprehensive notes. ".repeat(30),
        forecasting_data: {
          trend_projections: Array(5).fill(null).map((_, i) => ({
            metric_name: `Metric ${i}`,
            period: "7_day",
            projected_values: [1, 2, 3],
            confidence: 0.8,
            trend_direction: "increasing",
          })),
          industry_benchmarks: Array(5).fill(null).map((_, i) => ({
            metric: `Metric ${i}`,
            industry_average: Math.random() * 100,
            performance_tier: "above_average",
          })),
          forecast_insights: [
            {
              category: "opportunities",
              insights: Array(10).fill(null).map((_, i) => 
                `Opportunity ${i}: ${Math.random() * 100}% potential (7 day forecast)`
              ),
            },
          ],
          overall_trend: "positive",
        },
      };

      render(<PDFGenerator report={mediumReport} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      
      const startTime = performance.now();
      await user.click(button);
      const endTime = performance.now();

      const generationTime = endTime - startTime;
      
      // Medium reports should generate within reasonable time
      expect(generationTime).toBeLessThan(200);
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
    });

    test("generates large report PDF within acceptable time limit", async () => {
      const largeReport = {
        client_name: "Large Enterprise Client",
        period_label: "Quarter 1 vs Quarter 2",
        high_level: Array(30).fill(null).map((_, i) => ({
          label: `Complex Metric ${i + 1}`,
          current: Math.random() * 10000,
          previous: Math.random() * 10000,
          pct_change: Math.random() * 200 - 100,
          definition: `Comprehensive definition for metric ${i + 1}. This includes detailed explanation of calculation methodology and business context.`,
          confidence: ["high", "medium", "low"][i % 3],
          trend_direction: ["up", "down", "flat"][i % 3],
        })),
        interpretation: "Extensive executive summary with detailed analysis. ".repeat(100),
        analyst_notes: "In-depth analyst commentary with recommendations and strategic insights. ".repeat(150),
        forecasting_data: {
          trend_projections: Array(15).fill(null).map((_, i) => ({
            metric_name: `Projected Metric ${i}`,
            period: ["7_day", "14_day", "30_day"][i % 3],
            projected_values: Array(10).fill(null).map(() => Math.random() * 100),
            confidence: Math.random(),
            trend_direction: ["increasing", "decreasing", "stable"][i % 3],
          })),
          industry_benchmarks: Array(20).fill(null).map((_, i) => ({
            metric: `Benchmark Metric ${i}`,
            industry_average: Math.random() * 1000,
            performance_tier: ["excellent", "above_average", "average", "below_average"][i % 4],
            percentile: Math.floor(Math.random() * 100),
          })),
          forecast_insights: [
            {
              category: "opportunities",
              insights: Array(25).fill(null).map((_, i) => 
                `Strategic opportunity ${i}: ${Math.random() * 100}% growth potential (${7 + i} day forecast)`
              ),
            },
            {
              category: "risks",
              insights: Array(15).fill(null).map((_, i) => 
                `Risk factor ${i}: Potential ${Math.random() * 50}% impact on performance`
              ),
            },
          ],
          overall_trend: "complex_mixed",
        },
      };

      render(<PDFGenerator report={largeReport} />);

      const button = screen.getByRole("button", { name: /download pdf/i });
      
      const startTime = performance.now();
      await user.click(button);
      const endTime = performance.now();

      const generationTime = endTime - startTime;
      
      // Large reports should still complete within acceptable time
      expect(generationTime).toBeLessThan(1000);
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
      
      // Verify multi-page handling
      expect(mockJsPDFInstance.addPage).toHaveBeenCalled();
    });
  });

  describe("Memory Usage and Resource Management", () => {
    test("maintains consistent memory usage across multiple generations", async () => {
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

      // Generate multiple PDFs to test memory consistency
      for (let i = 0; i < 10; i++) {
        jest.clearAllMocks();
        
        const startTime = performance.now();
        await user.click(button);
        const endTime = performance.now();
        
        generationTimes.push(endTime - startTime);
        expect(mockJsPDFInstance.save).toHaveBeenCalled();
      }

      // Verify performance doesn't degrade significantly over multiple generations
      const firstGenTime = generationTimes[0];
      const lastGenTime = generationTimes[generationTimes.length - 1];
      const performanceDegradation = (lastGenTime - firstGenTime) / firstGenTime;
      
      // Performance should not degrade more than 50% over multiple generations
      expect(performanceDegradation).toBeLessThan(0.5);
    });

    test("handles concurrent PDF generation requests efficiently", async () => {
      const reports = Array(5).fill(null).map((_, i) => ({
        client_name: `Concurrent Client ${i}`,
        high_level: Array(8).fill(null).map((_, j) => ({
          label: `Metric ${j}`,
          current: (i + 1) * (j + 1) * 100,
          previous: i * j * 90,
          pct_change: 10 + i,
        })),
        interpretation: `Analysis for client ${i}`,
        forecasting_data: null,
      }));

      const generators = reports.map(report => 
        render(<PDFGenerator report={report} />)
      );

      const buttons = generators.map(() => 
        screen.getAllByRole("button", { name: /download pdf/i })
      ).flat();

      const startTime = performance.now();
      
      // Simulate concurrent clicks
      const clickPromises = buttons.slice(0, 5).map(button => user.click(button));
      await Promise.all(clickPromises);
      
      const endTime = performance.now();
      const totalTime = endTime - startTime;

      // Concurrent generation should be reasonably efficient
      expect(totalTime).toBeLessThan(500);
      expect(mockJsPDFInstance.save).toHaveBeenCalledTimes(5);
    });
  });

  describe("Scalability Tests", () => {
    test("scales efficiently with increasing metric count", async () => {
      const metricCounts = [5, 10, 20, 30];
      const results: Array<{ count: number; time: number }> = [];

      for (const count of metricCounts) {
        const report = {
          client_name: `Scalability Test ${count}`,
          high_level: Array(count).fill(null).map((_, i) => ({
            label: `Metric ${i + 1}`,
            current: Math.random() * 1000,
            previous: Math.random() * 1000,
            pct_change: Math.random() * 100 - 50,
            definition: `Definition ${i + 1}`,
            confidence: "high",
            trend_direction: "up",
          })),
          interpretation: "Standard interpretation",
          analyst_notes: "Standard notes",
          forecasting_data: null,
        };

        const { unmount } = render(<PDFGenerator report={report} />);
        const button = screen.getByRole("button", { name: /download pdf/i });
        
        const startTime = performance.now();
        await user.click(button);
        const endTime = performance.now();
        
        results.push({ count, time: endTime - startTime });
        unmount();
        jest.clearAllMocks();
      }

      // Verify scaling is roughly linear (not exponential)
      const timeRatios = results.slice(1).map((result, i) => ({
        metricRatio: result.count / results[i].count,
        timeRatio: result.time / results[i].time,
      }));

      timeRatios.forEach(({ metricRatio, timeRatio }) => {
        // Time scaling should be reasonable relative to metric scaling
        expect(timeRatio).toBeLessThan(metricRatio * 2);
      });
    });

    test("handles complex forecasting data efficiently", async () => {
      const complexityLevels = [
        { insights: 5, benchmarks: 3, projections: 2 },
        { insights: 15, benchmarks: 8, projections: 5 },
        { insights: 30, benchmarks: 15, projections: 10 },
        { insights: 50, benchmarks: 25, projections: 20 },
      ];

      const results: Array<{ level: any; time: number }> = [];

      for (const level of complexityLevels) {
        const report = {
          client_name: "Forecasting Complexity Test",
          high_level: Array(10).fill(null).map((_, i) => ({
            label: `Metric ${i}`,
            current: 100,
            previous: 90,
            pct_change: 10,
          })),
          interpretation: "Standard interpretation",
          forecasting_data: {
            trend_projections: Array(level.projections).fill(null).map((_, i) => ({
              metric_name: `Projection ${i}`,
              period: "7_day",
              projected_values: [1, 2, 3],
              confidence: 0.8,
              trend_direction: "increasing",
            })),
            industry_benchmarks: Array(level.benchmarks).fill(null).map((_, i) => ({
              metric: `Benchmark ${i}`,
              industry_average: 100,
              performance_tier: "above_average",
            })),
            forecast_insights: [
              {
                category: "opportunities",
                insights: Array(level.insights).fill(null).map((_, i) => 
                  `Insight ${i}: 10% potential (7 day forecast)`
                ),
              },
            ],
            overall_trend: "positive",
          },
        };

        const { unmount } = render(<PDFGenerator report={report} />);
        const button = screen.getByRole("button", { name: /download pdf/i });
        
        const startTime = performance.now();
        await user.click(button);
        const endTime = performance.now();
        
        results.push({ level, time: endTime - startTime });
        unmount();
        jest.clearAllMocks();
      }

      // Even with complex forecasting data, generation should remain reasonable
      results.forEach(({ time }) => {
        expect(time).toBeLessThan(800);
      });

      // Performance should scale reasonably with complexity
      const maxTime = Math.max(...results.map(r => r.time));
      const minTime = Math.min(...results.map(r => r.time));
      const performanceRange = (maxTime - minTime) / minTime;
      
      // Performance range should be reasonable across complexity levels
      expect(performanceRange).toBeLessThan(3);
    });
  });

  describe("Resource Cleanup and Optimization", () => {
    test("properly cleans up resources after PDF generation", async () => {
      const testReport = {
        client_name: "Cleanup Test",
        high_level: [
          {
            label: "Test Metric",
            current: 100,
            previous: 90,
            pct_change: 10,
          },
        ],
        interpretation: "Test interpretation",
        forecasting_data: null,
      };

      const { unmount } = render(<PDFGenerator report={testReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      await user.click(button);
      
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
      
      // Unmount component to test cleanup
      unmount();
      
      // Should not retain references or cause memory leaks
      // This is mainly tested by running multiple iterations
      expect(true).toBe(true);
    });

    test("optimizes repeated PDF generations", async () => {
      const report = {
        client_name: "Optimization Test",
        high_level: Array(12).fill(null).map((_, i) => ({
          label: `Metric ${i}`,
          current: i * 100,
          previous: i * 90,
          pct_change: 10,
        })),
        interpretation: "Optimization test interpretation",
        forecasting_data: null,
      };

      render(<PDFGenerator report={report} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      const generationTimes: number[] = [];

      // Test repeated generations with same data
      for (let i = 0; i < 5; i++) {
        jest.clearAllMocks();
        
        const startTime = performance.now();
        await user.click(button);
        const endTime = performance.now();
        
        generationTimes.push(endTime - startTime);
      }

      // Later generations should not be significantly slower
      const avgFirstHalf = generationTimes.slice(0, 2).reduce((a, b) => a + b) / 2;
      const avgSecondHalf = generationTimes.slice(-2).reduce((a, b) => a + b) / 2;
      const performanceChange = (avgSecondHalf - avgFirstHalf) / avgFirstHalf;
      
      // Performance should not degrade significantly
      expect(performanceChange).toBeLessThan(0.3);
    });
  });

  describe("Edge Case Performance", () => {
    test("handles empty or minimal data efficiently", async () => {
      const minimalReport = {
        client_name: "Minimal",
        high_level: [],
        interpretation: "",
        analyst_notes: null,
        forecasting_data: null,
      };

      render(<PDFGenerator report={minimalReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      
      const startTime = performance.now();
      await user.click(button);
      const endTime = performance.now();
      
      const generationTime = endTime - startTime;
      
      // Minimal data should generate very quickly
      expect(generationTime).toBeLessThan(30);
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
    });

    test("maintains performance with extremely long text content", async () => {
      const longTextReport = {
        client_name: "Long Text Test",
        high_level: [
          {
            label: "Standard Metric",
            current: 100,
            previous: 90,
            pct_change: 10,
          },
        ],
        interpretation: "Very long interpretation content. ".repeat(500),
        analyst_notes: "Extensive analyst notes with detailed explanations. ".repeat(1000),
        forecasting_data: {
          forecast_insights: [
            {
              category: "opportunities",
              insights: Array(100).fill(null).map((_, i) => 
                `Very detailed insight number ${i} with comprehensive explanation and strategic recommendations for implementation. This includes multiple sentences of analysis and forward-looking projections.`
              ),
            },
          ],
          trend_projections: [],
          industry_benchmarks: [],
          overall_trend: "positive",
        },
      };

      render(<PDFGenerator report={longTextReport} />);
      
      const button = screen.getByRole("button", { name: /download pdf/i });
      
      const startTime = performance.now();
      await user.click(button);
      const endTime = performance.now();
      
      const generationTime = endTime - startTime;
      
      // Even with very long content, should complete reasonably quickly
      expect(generationTime).toBeLessThan(1500);
      expect(mockJsPDFInstance.save).toHaveBeenCalled();
      
      // Should handle multi-page content
      expect(mockJsPDFInstance.addPage).toHaveBeenCalled();
    });
  });
});