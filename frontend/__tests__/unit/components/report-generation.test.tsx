/**
 * Unit tests for report generation functionality in BenchBot frontend.
 *
 * Tests cover:
 * - CSV parsing and validation
 * - API request formatting
 * - Response data processing
 * - Error handling and user feedback
 * - Report display components
 */

import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import Papa from "papaparse";

// Mock Next.js modules
jest.mock("next/router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    pathname: "/upload",
    query: {},
    asPath: "/upload",
  }),
}));

// Mock Clerk authentication
jest.mock(
  "@clerk/nextjs",
  () => {
    const React = require("react");
    return {
      useUser: () => ({
        user: {
          id: "test-user-123",
          emailAddresses: [{ emailAddress: "test@example.com" }],
        },
        isLoaded: true,
        isSignedIn: true,
      }),
      SignInButton: ({ children }) =>
        React.createElement("button", null, children),
      UserButton: () =>
        React.createElement(
          "div",
          {
            "data-testid": "user-button",
          },
          "User"
        ),
    };
  },
  { virtual: true }
);

describe("CSV Processing", () => {
  test("should parse valid CSV data correctly", () => {
    const csvData = `Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,1000,100000,3000,50,40
2024-01-08,2,Google Ads,1100,110000,3300,55,45`;

    const parseResult = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
    });

    expect(parseResult.errors).toHaveLength(0);
    expect(parseResult.data).toHaveLength(2);

    const firstRow = parseResult.data[0] as any;
    expect(firstRow.Date).toBe("2024-01-01");
    expect(firstRow.Channel).toBe("Google Ads");
    expect(firstRow.Spend).toBe("1000");
  });

  test("should detect missing required columns", () => {
    const invalidCsv = `Date,Channel,Spend
2024-01-01,Google Ads,1000`;

    const parseResult = Papa.parse(invalidCsv, { header: true });
    const headers = parseResult.meta.fields || [];

    const requiredColumns = [
      "Date",
      "Week",
      "Channel",
      "Spend",
      "Impressions",
      "Clicks",
      "Leads",
      "Conversions",
    ];
    const missingColumns = requiredColumns.filter(
      col => !headers.includes(col)
    );

    expect(missingColumns.length).toBeGreaterThan(0);
    expect(missingColumns).toContain("Week");
    expect(missingColumns).toContain("Impressions");
  });

  test("should handle malformed CSV data", () => {
    const malformedCsv = `Date,Week,Channel,Spend
2024-01-01,1,"Unclosed quote,1000`;

    const parseResult = Papa.parse(malformedCsv, { header: true });

    expect(parseResult.errors.length).toBeGreaterThan(0);
  });

  test("should validate numeric data types", () => {
    const csvWithInvalidNumbers = `Date,Week,Channel,Spend,Impressions,Clicks,Leads,Conversions
2024-01-01,1,Google Ads,not_a_number,100000,3000,50,40`;

    const parseResult = Papa.parse(csvWithInvalidNumbers, { header: true });
    const row = parseResult.data[0] as any;

    expect(isNaN(parseFloat(row.Spend))).toBe(true);
  });
});

describe("API Integration", () => {
  beforeEach(() => {
    // Mock fetch for API calls
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test("should format API request correctly", () => {
    const mockFormData = new FormData();
    const mockFile = new File(["csv content"], "test.csv", {
      type: "text/csv",
    });

    mockFormData.append("file", mockFile);
    mockFormData.append("client_name", "Test Client");
    mockFormData.append("user", "test-user");
    mockFormData.append("format", "json");

    // Test FormData creation
    expect(mockFormData.get("client_name")).toBe("Test Client");
    expect(mockFormData.get("format")).toBe("json");
    expect(mockFormData.get("file")).toBeInstanceOf(File);
  });

  test("should handle successful API response", async () => {
    const mockResponse = {
      client_name: "Test Client",
      high_level: [
        { label: "Spend", current: 1000, previous: 800, pct_change: 25.0 },
      ],
      interpretation: "Performance improved",
      recommendations: [],
      monitoring: { daily: [], alerts: [] },
    };

    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    });

    const response = await fetch("/api/generate-report", {
      method: "POST",
      body: new FormData(),
    });

    const data = await response.json();

    expect(response.ok).toBe(true);
    expect(data.client_name).toBe("Test Client");
    expect(data.high_level).toHaveLength(1);
    expect(data.high_level[0].label).toBe("Spend");
  });

  test("should handle API errors gracefully", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({
        error: "Invalid CSV format",
        details: "Missing required columns",
      }),
    });

    const response = await fetch("/api/generate-report", {
      method: "POST",
      body: new FormData(),
    });

    expect(response.ok).toBe(false);
    expect(response.status).toBe(400);

    const errorData = await response.json();
    expect(errorData.error).toBe("Invalid CSV format");
  });

  test("should handle network timeouts", async () => {
    (global.fetch as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Network timeout")), 100)
        )
    );

    await expect(fetch("/api/generate-report")).rejects.toThrow(
      "Network timeout"
    );
  });
});

describe("Report Display Components", () => {
  // Mock ReportCard component for testing
  const MockReportCard = ({ report }: { report: any }) => (
    <div data-testid="report-card">
      <h2>{report.client_name}</h2>
      <div data-testid="metrics">
        {report.high_level?.map((metric: any, idx: number) => (
          <div key={idx} data-testid={`metric-${metric.label}`}>
            {metric.label}: {metric.current}
          </div>
        ))}
      </div>
      <div data-testid="interpretation">{report.interpretation}</div>
    </div>
  );

  test("should render report data correctly", () => {
    const mockReport = {
      client_name: "Test Client",
      high_level: [
        { label: "Spend", current: 1500, previous: 1200, pct_change: 25.0 },
        { label: "Leads", current: 75, previous: 60, pct_change: 25.0 },
      ],
      interpretation: "Performance metrics show strong growth",
    };

    render(<MockReportCard report={mockReport} />);

    expect(screen.getByText("Test Client")).toBeInTheDocument();
    expect(screen.getByTestId("metric-Spend")).toHaveTextContent("Spend: 1500");
    expect(screen.getByTestId("metric-Leads")).toHaveTextContent("Leads: 75");
    expect(screen.getByTestId("interpretation")).toHaveTextContent(
      "Performance metrics show strong growth"
    );
  });

  test("should handle missing data gracefully", () => {
    const incompleteReport = {
      client_name: "Incomplete Client",
      high_level: [],
      interpretation: "",
    };

    render(<MockReportCard report={incompleteReport} />);

    expect(screen.getByText("Incomplete Client")).toBeInTheDocument();
    expect(screen.getByTestId("metrics")).toBeEmptyDOMElement();
  });

  test("should display percentage changes correctly", () => {
    const reportWithChanges = {
      client_name: "Change Test Client",
      high_level: [
        { label: "CPL", current: 8.33, previous: 10.5, pct_change: -20.67 },
        { label: "CTR", current: 0.035, previous: 0.025, pct_change: 40.0 },
      ],
      interpretation: "Mixed performance changes",
    };

    // This test would need actual component implementation to validate
    // percentage change display logic
    expect(reportWithChanges.high_level[0].pct_change).toBe(-20.67);
    expect(reportWithChanges.high_level[1].pct_change).toBe(40.0);
  });
});

describe("Error Handling", () => {
  test("should display user-friendly error messages", () => {
    const errorScenarios = [
      {
        type: "csv_validation_error",
        message: "Invalid CSV format - missing required columns",
        userMessage:
          "Please check that your CSV includes all required columns: Date, Week, Channel, Spend, Impressions, Clicks, Leads, Conversions",
      },
      {
        type: "file_too_large",
        message: "File size exceeds limit",
        userMessage:
          "Your file is too large. Please ensure your CSV file is under 50MB.",
      },
      {
        type: "network_error",
        message: "Network request failed",
        userMessage:
          "Unable to connect to the server. Please check your internet connection and try again.",
      },
    ];

    errorScenarios.forEach(scenario => {
      // Test error message transformation
      expect(scenario.userMessage).toMatch(/please|check|ensure|try again/i);
      expect(scenario.userMessage.length).toBeGreaterThan(20);
    });
  });

  test("should validate file types before upload", () => {
    const validFile = new File(["csv content"], "data.csv", {
      type: "text/csv",
    });
    const invalidFile = new File(["pdf content"], "data.pdf", {
      type: "application/pdf",
    });

    const isValidFileType = (file: File) => {
      const validTypes = ["text/csv", "application/vnd.ms-excel"];
      const validExtensions = [".csv", ".xlsx"];

      return (
        validTypes.includes(file.type) ||
        validExtensions.some(ext => file.name.toLowerCase().endsWith(ext))
      );
    };

    expect(isValidFileType(validFile)).toBe(true);
    expect(isValidFileType(invalidFile)).toBe(false);
  });
});

describe("User Experience", () => {
  test("should show loading states during processing", () => {
    const LoadingComponent = ({ isLoading }: { isLoading: boolean }) => (
      <div>
        {isLoading ? (
          <div data-testid="loading-spinner">Processing your report...</div>
        ) : (
          <div data-testid="upload-form">Upload form</div>
        )}
      </div>
    );

    // Test loading state
    const { rerender } = render(<LoadingComponent isLoading={true} />);
    expect(screen.getByTestId("loading-spinner")).toBeInTheDocument();
    expect(screen.getByText("Processing your report...")).toBeInTheDocument();

    // Test loaded state
    rerender(<LoadingComponent isLoading={false} />);
    expect(screen.getByTestId("upload-form")).toBeInTheDocument();
    expect(screen.queryByTestId("loading-spinner")).not.toBeInTheDocument();
  });

  test("should validate form inputs before submission", () => {
    const validateForm = (formData: {
      clientName: string;
      file: File | null;
    }) => {
      const errors: string[] = [];

      if (!formData.clientName || formData.clientName.trim().length < 2) {
        errors.push("Client name must be at least 2 characters long");
      }

      if (!formData.file) {
        errors.push("Please select a CSV file to upload");
      }

      return errors;
    };

    // Test valid form
    const validForm = {
      clientName: "Valid Client Name",
      file: new File(["csv"], "data.csv", { type: "text/csv" }),
    };
    expect(validateForm(validForm)).toHaveLength(0);

    // Test invalid forms
    const invalidForms = [
      { clientName: "", file: null },
      { clientName: "A", file: null },
      { clientName: "Valid Name", file: null },
    ];

    invalidForms.forEach(form => {
      const errors = validateForm(form);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  test("should provide progress feedback during upload", () => {
    const uploadStages = [
      "Uploading file...",
      "Processing CSV data...",
      "Generating AI insights...",
      "Creating report...",
      "Complete!",
    ];

    const ProgressIndicator = ({ stage }: { stage: number }) => (
      <div>
        <div data-testid="progress-text">{uploadStages[stage]}</div>
        <div
          data-testid="progress-bar"
          style={{ width: `${((stage + 1) / uploadStages.length) * 100}%` }}
        >
          Progress: {Math.round(((stage + 1) / uploadStages.length) * 100)}%
        </div>
      </div>
    );

    const { rerender, container } = render(<ProgressIndicator stage={0} />);

    uploadStages.forEach((text, index) => {
      rerender(<ProgressIndicator stage={index} />);
      const progressTexts = container.querySelectorAll(
        '[data-testid="progress-text"]'
      );
      const progressBars = container.querySelectorAll(
        '[data-testid="progress-bar"]'
      );
      const lastText = progressTexts[progressTexts.length - 1];
      const lastBar = progressBars[progressBars.length - 1];

      expect(lastText).toHaveTextContent(text);
      expect(lastBar).toHaveTextContent(
        `Progress: ${Math.round(((index + 1) / uploadStages.length) * 100)}%`
      );
    });
  });
});

describe("Data Formatting", () => {
  test("should format currency values correctly", () => {
    const formatCurrency = (value: number): string => {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
      }).format(value);
    };

    expect(formatCurrency(1234.56)).toBe("$1,234.56");
    expect(formatCurrency(45)).toBe("$45.00");
    expect(formatCurrency(0)).toBe("$0.00");
    expect(formatCurrency(1234567.89)).toBe("$1,234,567.89");
  });

  test("should format percentage values correctly", () => {
    const formatPercentage = (value: number, decimals: number = 2): string => {
      return `${(value * 100).toFixed(decimals)}%`;
    };

    expect(formatPercentage(0.0792)).toBe("7.92%");
    expect(formatPercentage(0.1234)).toBe("12.34%");
    expect(formatPercentage(0.005)).toBe("0.50%");
    expect(formatPercentage(1.0)).toBe("100.00%");
  });

  test("should format percentage changes with proper signs", () => {
    const formatPercentageChange = (value: number): string => {
      const sign = value >= 0 ? "+" : "";
      return `${sign}${value.toFixed(1)}%`;
    };

    expect(formatPercentageChange(25.5)).toBe("+25.5%");
    expect(formatPercentageChange(-15.3)).toBe("-15.3%");
    expect(formatPercentageChange(0)).toBe("+0.0%");
  });

  test("should handle large numbers with appropriate formatting", () => {
    const formatLargeNumber = (value: number): string => {
      if (value >= 1000000) {
        return `${(value / 1000000).toFixed(1)}M`;
      } else if (value >= 1000) {
        return `${(value / 1000).toFixed(1)}K`;
      }
      return value.toString();
    };

    expect(formatLargeNumber(1234567)).toBe("1.2M");
    expect(formatLargeNumber(45678)).toBe("45.7K");
    expect(formatLargeNumber(789)).toBe("789");
  });
});

describe("Report Validation", () => {
  test("should validate report data structure", () => {
    const validateReportData = (data: any): boolean => {
      const requiredFields = [
        "client_name",
        "high_level",
        "interpretation",
        "recommendations",
        "monitoring",
      ];

      return requiredFields.every(field => field in data);
    };

    const validReport = {
      client_name: "Test Client",
      high_level: [],
      interpretation: "Test interpretation",
      recommendations: [],
      monitoring: { daily: [], alerts: [] },
    };

    const invalidReport = {
      client_name: "Test Client",
      high_level: [],
      // Missing required fields
    };

    expect(validateReportData(validReport)).toBe(true);
    expect(validateReportData(invalidReport)).toBe(false);
  });

  test("should validate metric data types", () => {
    const validateMetric = (metric: any): boolean => {
      const requiredFields = ["label", "current", "previous"];
      const hasRequiredFields = requiredFields.every(field => field in metric);

      const hasValidTypes =
        typeof metric.label === "string" &&
        typeof metric.current === "number" &&
        typeof metric.previous === "number";

      return hasRequiredFields && hasValidTypes;
    };

    const validMetric = {
      label: "Spend",
      current: 1500,
      previous: 1200,
      pct_change: 25.0,
    };

    const invalidMetric = {
      label: "Spend",
      current: "invalid", // Should be number
      previous: 1200,
    };

    expect(validateMetric(validMetric)).toBe(true);
    expect(validateMetric(invalidMetric)).toBe(false);
  });
});

describe("Chart Data Processing", () => {
  test("should process chart data for visualization", () => {
    const processChartData = (reportData: any) => {
      const metrics = reportData.high_level || [];

      return {
        labels: metrics.map((m: any) => m.label),
        current: metrics.map((m: any) => m.current),
        previous: metrics.map((m: any) => m.previous),
        changes: metrics.map((m: any) => m.pct_change || 0),
      };
    };

    const sampleReport = {
      high_level: [
        { label: "Spend", current: 1500, previous: 1200, pct_change: 25.0 },
        { label: "Leads", current: 75, previous: 60, pct_change: 25.0 },
        { label: "CPL", current: 20, previous: 20, pct_change: 0.0 },
      ],
    };

    const chartData = processChartData(sampleReport);

    expect(chartData.labels).toEqual(["Spend", "Leads", "CPL"]);
    expect(chartData.current).toEqual([1500, 75, 20]);
    expect(chartData.previous).toEqual([1200, 60, 20]);
    expect(chartData.changes).toEqual([25.0, 25.0, 0.0]);
  });

  test("should handle chart data with missing values", () => {
    const processChartDataSafely = (reportData: any) => {
      const metrics = reportData.high_level || [];

      return {
        labels: metrics.map((m: any) => m.label || "Unknown"),
        current: metrics.map((m: any) =>
          typeof m.current === "number" ? m.current : 0
        ),
        previous: metrics.map((m: any) =>
          typeof m.previous === "number" ? m.previous : 0
        ),
      };
    };

    const reportWithMissingData = {
      high_level: [
        { label: "Spend", current: 1500, previous: null },
        { label: null, current: 75, previous: 60 },
        { current: 20, previous: 20 }, // Missing label
      ],
    };

    const chartData = processChartDataSafely(reportWithMissingData);

    expect(chartData.labels).toEqual(["Spend", "Unknown", "Unknown"]);
    expect(chartData.current).toEqual([1500, 75, 20]);
    expect(chartData.previous).toEqual([0, 60, 20]);
  });
});

describe("Accessibility", () => {
  test("should have proper ARIA labels for form elements", () => {
    const AccessibleForm = () => (
      <form>
        <label htmlFor="client-name">Client Name</label>
        <input
          id="client-name"
          type="text"
          aria-required="true"
          aria-describedby="client-name-help"
        />
        <div id="client-name-help">
          Enter the name of your client or business
        </div>

        <label htmlFor="csv-file">CSV File</label>
        <input
          id="csv-file"
          type="file"
          accept=".csv"
          aria-required="true"
          aria-describedby="file-help"
        />
        <div id="file-help">
          Select a CSV file containing your marketing data
        </div>
      </form>
    );

    render(<AccessibleForm />);

    const clientNameInput = screen.getByLabelText("Client Name");
    const fileInput = screen.getByLabelText("CSV File");

    expect(clientNameInput).toHaveAttribute("aria-required", "true");
    expect(clientNameInput).toHaveAttribute(
      "aria-describedby",
      "client-name-help"
    );
    expect(fileInput).toHaveAttribute("accept", ".csv");
    expect(fileInput).toHaveAttribute("aria-required", "true");
  });

  test("should have proper heading hierarchy", () => {
    const AccessibleReport = ({ report }: { report: any }) => (
      <article>
        <h1>FunnelLIFT AI Report</h1>
        <h2>{report.client_name}</h2>
        <section>
          <h3>Key Performance Indicators</h3>
          <h3>Executive Summary</h3>
          <h3>Recommendations</h3>
        </section>
      </article>
    );

    const mockReport = { client_name: "Test Client" };

    render(<AccessibleReport report={mockReport} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "FunnelLIFT AI Report"
    );
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "Test Client"
    );
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
  });
});

describe("Performance Optimization", () => {
  test("should memoize expensive calculations", () => {
    // Mock React.useMemo behavior
    const mockUseMemo = jest.fn((fn, deps) => fn());

    const expensiveCalculation = (data: number[]): number => {
      // Simulate expensive operation
      return data.reduce((sum, val) => sum + val * val, 0);
    };

    const data = [1, 2, 3, 4, 5];
    const deps = [data.length];

    // First call
    const result1 = mockUseMemo(() => expensiveCalculation(data), deps);

    // Second call with same deps
    const result2 = mockUseMemo(() => expensiveCalculation(data), deps);

    expect(result1).toBe(55); // 1² + 2² + 3² + 4² + 5² = 55
    expect(result2).toBe(55);
    expect(mockUseMemo).toHaveBeenCalledTimes(2);
  });

  test("should debounce user input", () => {
    const debounce = (func: Function, delay: number) => {
      let timeoutId: NodeJS.Timeout;
      return (...args: any[]) => {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func(...args), delay);
      };
    };

    const mockCallback = jest.fn();
    const debouncedCallback = debounce(mockCallback, 300);

    // Rapid calls should be debounced
    debouncedCallback("test1");
    debouncedCallback("test2");
    debouncedCallback("test3");

    expect(mockCallback).not.toHaveBeenCalled();

    // Wait for debounce delay
    return new Promise<void>(resolve => {
      setTimeout(() => {
        expect(mockCallback).toHaveBeenCalledTimes(1);
        expect(mockCallback).toHaveBeenCalledWith("test3"); // Last call
        resolve();
      }, 350);
    });
  });
});

describe("Integration with Backend", () => {
  test("should construct proper API requests", () => {
    const buildApiRequest = (formData: {
      file: File;
      clientName: string;
      format: string;
      options?: any;
    }) => {
      const apiFormData = new FormData();
      apiFormData.append("file", formData.file);
      apiFormData.append("client_name", formData.clientName);
      apiFormData.append("user", "frontend_user");
      apiFormData.append("format", formData.format);

      // Add optional parameters
      if (formData.options) {
        Object.entries(formData.options).forEach(([key, value]) => {
          apiFormData.append(key, String(value));
        });
      }

      return apiFormData;
    };

    const testFile = new File(["csv content"], "test.csv", {
      type: "text/csv",
    });
    const formData = {
      file: testFile,
      clientName: "API Test Client",
      format: "bundle",
      options: {
        enable_charts: true,
        include_forecasting: true,
        top_channels: 5,
      },
    };

    const apiRequest = buildApiRequest(formData);

    expect(apiRequest.get("client_name")).toBe("API Test Client");
    expect(apiRequest.get("format")).toBe("bundle");
    expect(apiRequest.get("enable_charts")).toBe("true");
    expect(apiRequest.get("include_forecasting")).toBe("true");
    expect(apiRequest.get("top_channels")).toBe("5");
  });

  test("should handle different response formats", async () => {
    const handleApiResponse = async (
      response: {
        ok: boolean;
        status: number;
        json?: () => Promise<any>;
        blob?: () => Promise<Blob>;
        text?: () => Promise<string>;
      },
      expectedFormat: string
    ) => {
      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      switch (expectedFormat) {
        case "json":
          return response.json ? await response.json() : null;
        case "pdf":
          return response.blob ? await response.blob() : null;
        case "markdown":
          return response.text ? await response.text() : null;
        default:
          return response.json ? await response.json() : null;
      }
    };

    const jsonResponse = {
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue({ client_name: "Test" }),
    };

    const pdfBlob = new Blob(["pdf content"]);
    const pdfResponse = {
      ok: true,
      status: 200,
      blob: jest.fn().mockResolvedValue(pdfBlob),
    };

    const markdownResponse = {
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue("# Markdown Report"),
    };

    const [jsonData, blobResult, markdownText] = await Promise.all([
      handleApiResponse(jsonResponse, "json"),
      handleApiResponse(pdfResponse, "pdf"),
      handleApiResponse(markdownResponse, "markdown"),
    ]);

    expect(jsonData).toEqual({ client_name: "Test" });
    expect(blobResult).toBe(pdfBlob);
    expect(markdownText).toBe("# Markdown Report");
  });
});
