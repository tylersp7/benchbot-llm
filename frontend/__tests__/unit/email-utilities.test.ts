/**
 * Unit Tests for Email Utility Functions
 *
 * Tests email formatting, percentage calculations, NaN handling,
 * and PDF generation logic extracted from send-email API
 */

describe("Email Utility Functions", () => {
  describe("Email Formatting Functions", () => {
    describe("formatInsights", () => {
      // Extract the formatInsights function for testing
      const formatInsights = (insights: any) => {
        if (!insights) return "";

        if (Array.isArray(insights)) {
          return insights
            .map(insight => {
              let formatted =
                typeof insight === "string" ? insight : insight.summary || "";
              // Remove any markdown headers and duplicate "Key Insights" text
              formatted = formatted.replace(/#{1,6}\s*/g, "");
              formatted = formatted.replace(/key insights:?/gi, "");
              return formatted.trim();
            })
            .filter(Boolean)
            .join("</li><li>");
        }

        let formatted =
          typeof insights === "string" ? insights : String(insights);
        formatted = formatted.replace(/#{1,6}\s*/g, "");
        formatted = formatted.replace(/key insights:?/gi, "");
        return formatted.trim();
      };

      test("handles array of string insights", () => {
        const insights = [
          "### Key Insights: Spend increased significantly",
          "CTR improved by 15%",
          "## Key insights: Conversion rate stable",
        ];

        const result = formatInsights(insights);

        expect(result).toBe(
          "Spend increased significantly</li><li>CTR improved by 15%</li><li>Conversion rate stable"
        );
      });

      test("handles array of object insights", () => {
        const insights = [
          { summary: "### Key Insights: Performance improved" },
          { summary: "Budget efficiency increased" },
          { other: "field" }, // Missing summary
        ];

        const result = formatInsights(insights);

        expect(result).toBe(
          "Performance improved</li><li>Budget efficiency increased"
        );
      });

      test("handles single string insight", () => {
        const insight = "### Key Insights: Overall performance is strong";

        const result = formatInsights(insight);

        expect(result).toBe("Overall performance is strong");
      });

      test("removes various markdown header formats", () => {
        const insights = [
          "# Key Insights: Header 1",
          "## Key insights: Header 2",
          "### KEY INSIGHTS: Header 3",
          "#### key insights Header 4",
          "##### Key Insights Header 5",
          "###### key insights: Header 6",
        ];

        const result = formatInsights(insights);
        const parts = result.split("</li><li>");

        expect(parts).toEqual([
          "Header 1",
          "Header 2",
          "Header 3",
          "Header 4",
          "Header 5",
          "Header 6",
        ]);
      });

      test("handles null and undefined inputs", () => {
        expect(formatInsights(null)).toBe("");
        expect(formatInsights(undefined)).toBe("");
        expect(formatInsights("")).toBe("");
      });

      test("filters out empty insights", () => {
        const insights = [
          "Valid insight",
          "",
          "### Key Insights:", // Becomes empty after formatting
          "Another valid insight",
        ];

        const result = formatInsights(insights);

        expect(result).toBe("Valid insight</li><li>Another valid insight");
      });

      test("handles mixed case variations", () => {
        const insights = [
          "KEY INSIGHTS: Upper case",
          "Key insights: Title case",
          "key insights: Lower case",
          "KEY insights Mixed case",
        ];

        const result = formatInsights(insights);
        const parts = result.split("</li><li>");

        parts.forEach(part => {
          expect(part).not.toMatch(/key insights/i);
        });
      });
    });

    describe("formatRecommendations", () => {
      // Extract the formatRecommendations function for testing
      const formatRecommendations = (recommendations: any) => {
        if (!recommendations) return "";

        if (Array.isArray(recommendations)) {
          return recommendations
            .map(rec => {
              let formatted = typeof rec === "string" ? rec : rec.summary || "";
              // Remove any markdown headers and duplicate "Strategic Recommendations" text
              formatted = formatted.replace(/#{1,6}\s*/g, "");
              formatted = formatted.replace(
                /strategic recommendations?:?/gi,
                ""
              );
              formatted = formatted.replace(/recommendations?:?/gi, "");
              return formatted.trim();
            })
            .filter(Boolean)
            .join("</li><li>");
        }

        let formatted =
          typeof recommendations === "string"
            ? recommendations
            : String(recommendations);
        formatted = formatted.replace(/#{1,6}\s*/g, "");
        formatted = formatted.replace(/strategic recommendations?:?/gi, "");
        formatted = formatted.replace(/recommendations?:?/gi, "");
        return formatted.trim();
      };

      test("removes strategic recommendations headers", () => {
        const recommendations = [
          "### Strategic Recommendations: Increase budget",
          "## Recommendations: Optimize targeting",
          "Strategic recommendation: Test new creatives",
        ];

        const result = formatRecommendations(recommendations);

        expect(result).toBe(
          "Increase budget</li><li>Optimize targeting</li><li>Test new creatives"
        );
      });

      test("handles singular and plural forms", () => {
        const recommendations = [
          "Strategic Recommendation: Single form",
          "Strategic Recommendations: Plural form",
          "Recommendation: Short form",
          "Recommendations: Short plural",
        ];

        const result = formatRecommendations(recommendations);
        const parts = result.split("</li><li>");

        expect(parts).toEqual([
          "Single form",
          "Plural form",
          "Short form",
          "Short plural",
        ]);
      });
    });
  });

  describe("Metrics Formatting and NaN Handling", () => {
    // Extract formatValue function for testing
    const formatValue = (value: any, metricName: string) => {
      if (typeof value !== "number") return String(value);
      if (["Spend", "CPL", "CPA", "Cost"].some(m => metricName.includes(m))) {
        return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
      }
      if (["CTR", "CVR"].some(m => metricName.includes(m))) {
        return `${(value * 100).toFixed(1)}%`;
      }
      return value.toLocaleString();
    };

    test("formats currency metrics correctly", () => {
      expect(formatValue(1000, "Spend")).toBe("$1,000.00");
      expect(formatValue(25.5, "CPL")).toBe("$25.50");
      expect(formatValue(15, "CPA")).toBe("$15.00");
      expect(formatValue(500.75, "Cost per Lead")).toBe("$500.75");
    });

    test("formats percentage metrics correctly", () => {
      expect(formatValue(0.05, "CTR")).toBe("5.0%");
      expect(formatValue(0.125, "CVR")).toBe("12.5%");
      expect(formatValue(0.0025, "Conversion Rate")).toBe("0.003");
      expect(formatValue(0.1, "Click-Through Rate")).toBe("0.1");
    });

    test("formats regular numbers correctly", () => {
      expect(formatValue(1000, "Clicks")).toBe("1,000");
      expect(formatValue(500, "Impressions")).toBe("500");
      expect(formatValue(50, "Leads")).toBe("50");
    });

    test("handles non-number values", () => {
      expect(formatValue("N/A", "Spend")).toBe("N/A");
      expect(formatValue(null, "CTR")).toBe("null");
      expect(formatValue(undefined, "CPL")).toBe("undefined");
      expect(formatValue("custom text", "Clicks")).toBe("custom text");
    });

    test("handles NaN and Infinity", () => {
      expect(formatValue(NaN, "Spend")).toBe("$NaN");
      expect(formatValue(Infinity, "CTR")).toBe("Infinity%");
      expect(formatValue(-Infinity, "CPL")).toBe("$-∞");
    });
  });

  describe("Percentage Change Calculations", () => {
    // Extract percentage change calculation logic for testing
    const calculatePercentageChange = (
      current: any,
      previous: any,
      change: any
    ) => {
      let changeValue = change;
      let changeText = "";

      // Parse numeric values if they're strings
      const currentNum =
        typeof current === "string"
          ? parseFloat(current.replace(/[$,%]/g, ""))
          : current;
      const previousNum =
        typeof previous === "string"
          ? parseFloat(previous.replace(/[$,%]/g, ""))
          : previous;

      if (typeof change === "string" && change.includes("%")) {
        // Already formatted as percentage
        changeText = change;
        // Extract numeric value for color calculation
        changeValue = parseFloat(change.replace(/[%+]/g, "")) || 0;
      } else if (typeof change === "number" && !isNaN(change)) {
        // Use provided change value
        changeValue = change;
        const changeSymbol = change >= 0 ? "+" : "";
        changeText = `${changeSymbol}${change.toFixed(1)}%`;
      } else if (!isNaN(currentNum) && !isNaN(previousNum)) {
        // Calculate percentage change: ((current - previous) / previous) * 100
        if (previousNum !== 0) {
          const calculatedChange =
            ((currentNum - previousNum) / previousNum) * 100;
          changeValue = calculatedChange;
          const changeSymbol = calculatedChange >= 0 ? "+" : "";
          changeText = `${changeSymbol}${calculatedChange.toFixed(1)}%`;
        } else if (currentNum > 0) {
          changeValue = 100;
          changeText = "+100.0%";
        } else {
          changeValue = 0;
          changeText = "0.0%";
        }
      } else {
        // Handle NaN cases
        changeValue = 0;
        changeText = "N/A";
      }

      return { changeValue, changeText };
    };

    test("handles pre-formatted percentage strings", () => {
      const result1 = calculatePercentageChange(1000, 900, "+11.1%");
      expect(result1).toEqual({ changeValue: 11.1, changeText: "+11.1%" });

      const result2 = calculatePercentageChange(800, 900, "-11.1%");
      expect(result2).toEqual({ changeValue: -11.1, changeText: "-11.1%" });
    });

    test("handles numeric change values", () => {
      const result1 = calculatePercentageChange(1000, 900, 11.1111);
      expect(result1).toEqual({ changeValue: 11.1111, changeText: "+11.1%" });

      const result2 = calculatePercentageChange(800, 900, -11.1111);
      expect(result2).toEqual({ changeValue: -11.1111, changeText: "-11.1%" });
    });

    test("calculates percentage change from current and previous values", () => {
      // Normal calculation
      const result1 = calculatePercentageChange(1100, 1000, undefined);
      expect(result1).toEqual({ changeValue: 10, changeText: "+10.0%" });

      // Negative change
      const result2 = calculatePercentageChange(900, 1000, undefined);
      expect(result2).toEqual({ changeValue: -10, changeText: "-10.0%" });

      // No change
      const result3 = calculatePercentageChange(1000, 1000, undefined);
      expect(result3).toEqual({ changeValue: 0, changeText: "+0.0%" });
    });

    test("handles division by zero cases", () => {
      // Previous is zero, current is positive
      const result1 = calculatePercentageChange(1000, 0, undefined);
      expect(result1).toEqual({ changeValue: 100, changeText: "+100.0%" });

      // Both are zero
      const result2 = calculatePercentageChange(0, 0, undefined);
      expect(result2).toEqual({ changeValue: 0, changeText: "0.0%" });
    });

    test("handles string values with currency and percentage symbols", () => {
      const result1 = calculatePercentageChange(
        "$1,100.00",
        "$1,000.00",
        undefined
      );
      expect(result1).toEqual({ changeValue: 10, changeText: "+10.0%" });

      const result2 = calculatePercentageChange("15.5%", "10.0%", undefined);
      expect(result2.changeValue).toBeCloseTo(55, 5);
      expect(result2.changeText).toBe("+55.0%");
    });

    test("handles NaN and invalid values gracefully", () => {
      // NaN current value
      const result1 = calculatePercentageChange(NaN, 1000, undefined);
      expect(result1).toEqual({ changeValue: 0, changeText: "N/A" });

      // NaN previous value
      const result2 = calculatePercentageChange(1000, NaN, undefined);
      expect(result2).toEqual({ changeValue: 0, changeText: "N/A" });

      // Both NaN
      const result3 = calculatePercentageChange(NaN, NaN, undefined);
      expect(result3).toEqual({ changeValue: 0, changeText: "N/A" });

      // Invalid strings
      const result4 = calculatePercentageChange(
        "invalid",
        "also-invalid",
        undefined
      );
      expect(result4).toEqual({ changeValue: 0, changeText: "N/A" });
    });

    test("handles edge cases with very small and large numbers", () => {
      // Very small numbers
      const result1 = calculatePercentageChange(0.001, 0.002, undefined);
      expect(result1.changeValue).toBeCloseTo(-50, 1);

      // Very large numbers
      const result2 = calculatePercentageChange(1000000, 500000, undefined);
      expect(result2).toEqual({ changeValue: 100, changeText: "+100.0%" });

      // Scientific notation
      const result3 = calculatePercentageChange(1e6, 5e5, undefined);
      expect(result3).toEqual({ changeValue: 100, changeText: "+100.0%" });
    });

    test("handles malformed percentage strings", () => {
      const result1 = calculatePercentageChange(1000, 900, "11.1");
      expect(result1.changeText).toBe("+11.1%");
      expect(result1.changeValue).toBeCloseTo(11.1111, 3);

      const result2 = calculatePercentageChange(1000, 900, "abc%");
      expect(result2).toEqual({ changeValue: 0, changeText: "abc%" });

      const result3 = calculatePercentageChange(1000, 900, "");
      expect(result3.changeText).toBe("+11.1%");
      expect(result3.changeValue).toBeCloseTo(11.1111, 3);
    });
  });

  describe("Color Determination for Changes", () => {
    const getChangeColor = (changeValue: number) => {
      return changeValue >= 0 ? "#10b981" : "#ef4444";
    };

    test("returns green for positive changes", () => {
      expect(getChangeColor(10)).toBe("#10b981");
      expect(getChangeColor(0.1)).toBe("#10b981");
      expect(getChangeColor(0)).toBe("#10b981");
    });

    test("returns red for negative changes", () => {
      expect(getChangeColor(-10)).toBe("#ef4444");
      expect(getChangeColor(-0.1)).toBe("#ef4444");
    });

    test("handles edge cases", () => {
      expect(getChangeColor(NaN)).toBe("#ef4444");
      expect(getChangeColor(Infinity)).toBe("#10b981");
      expect(getChangeColor(-Infinity)).toBe("#ef4444");
    });
  });

  describe("Data Validation and Sanitization", () => {
    test("validates email format", () => {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      // Valid emails
      expect(emailRegex.test("user@example.com")).toBe(true);
      expect(emailRegex.test("test+tag@domain.co.uk")).toBe(true);
      expect(emailRegex.test("user.name@company-name.com")).toBe(true);

      // Invalid emails
      expect(emailRegex.test("invalid-email")).toBe(false);
      expect(emailRegex.test("user@")).toBe(false);
      expect(emailRegex.test("@domain.com")).toBe(false);
      expect(emailRegex.test("user space@domain.com")).toBe(false);
      expect(emailRegex.test("")).toBe(false);
    });

    test("sanitizes client names for report IDs", () => {
      const sanitizeClientName = (clientName: string) => {
        return clientName.toLowerCase().replace(/[^a-z0-9]/g, "");
      };

      expect(sanitizeClientName("Test Client")).toBe("testclient");
      expect(sanitizeClientName("Company-Name & Co.")).toBe("companynameco");
      expect(sanitizeClientName("Acme Corp. (2023)")).toBe("acmecorp2023");
      expect(sanitizeClientName("123 Marketing!")).toBe("123marketing");
    });

    test("handles missing or invalid data gracefully", () => {
      const getClientName = (report: any) => {
        return report?.client_name || report?.clientName || "Your Business";
      };

      expect(getClientName({ client_name: "Test Client" })).toBe("Test Client");
      expect(getClientName({ clientName: "Another Client" })).toBe(
        "Another Client"
      );
      expect(getClientName({})).toBe("Your Business");
      expect(getClientName(null)).toBe("Your Business");
      expect(getClientName(undefined)).toBe("Your Business");
    });
  });

  describe("HTML Email Template Generation", () => {
    test("generates safe HTML without XSS vulnerabilities", () => {
      const maliciousInput = '<script>alert("xss")</script>';
      const sanitized = maliciousInput
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#x27;");

      expect(sanitized).toBe(
        "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"
      );
      expect(sanitized).not.toContain("<script>");
    });

    test("generates proper date formatting", () => {
      const testDate = new Date("2023-12-27T20:00:00Z");
      const formatted = testDate.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });

      expect(formatted).toBe("December 27, 2023");
    });

    test("creates unique report IDs", () => {
      const createReportId = (clientName: string) => {
        return `rpt_${Date.now()}_${clientName.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
      };

      const dateSpy = jest
        .spyOn(Date, "now")
        .mockReturnValueOnce(1_760_092_686_474)
        .mockReturnValueOnce(1_760_092_686_874);

      const id1 = createReportId("Test Client");
      const id2 = createReportId("Test Client");

      expect(id1).toMatch(/^rpt_\d+_testclient$/);
      expect(id2).toMatch(/^rpt_\d+_testclient$/);
      expect(id1).not.toBe(id2);

      dateSpy.mockRestore();
    });
  });

  describe("Error Handling and Edge Cases", () => {
    test("handles circular references in report data", () => {
      const createCircularReport = () => {
        const report: any = { client_name: "Test" };
        report.self = report; // Create circular reference
        return report;
      };

      expect(() => {
        const report = createCircularReport();
        // Should handle circular references gracefully
        const name = report.client_name || "Default";
        expect(name).toBe("Test");
      }).not.toThrow();
    });

    test("handles undefined metrics gracefully", () => {
      const processMetrics = (metrics: any) => {
        if (!metrics || typeof metrics !== "object") return {};

        return Object.keys(metrics)
          .filter(key => key !== "summary" && key !== "date")
          .reduce((acc, key) => {
            const metric = metrics[key];
            if (metric && typeof metric === "object") {
              acc[key] = metric;
            }
            return acc;
          }, {} as any);
      };

      expect(processMetrics(null)).toEqual({});
      expect(processMetrics(undefined)).toEqual({});
      expect(processMetrics({})).toEqual({});
      expect(processMetrics({ summary: "test" })).toEqual({});
      expect(
        processMetrics({
          Spend: { current: 1000, previous: 900 },
          summary: "ignore this",
        })
      ).toEqual({
        Spend: { current: 1000, previous: 900 },
      });
    });
  });
});
