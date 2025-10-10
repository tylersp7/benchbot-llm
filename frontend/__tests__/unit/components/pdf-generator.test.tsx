/**
 * Simplified unit tests for the PDFGenerator component aligned with the current
 * text-based PDF implementation.
 *
 * We focus on verifying:
 * - The download button renders with the expected label.
 * - Clicking the button triggers jsPDF, generates a Blob, and kicks off a safe download.
 * - Optional `onGenerate` callbacks receive the generated Blob.
 * - Forecasting data is optional and does not break generation.
 */

import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PDFGenerator from "../../../components/PDFGenerator";

const createMockJsPDF = () => {
  const instance: any = {
    addPage: jest.fn(function addPage() {
      this.internal.pages.push({});
    }),
    setFillColor: jest.fn(),
    setDrawColor: jest.fn(),
    setTextColor: jest.fn(),
    setFont: jest.fn(),
    setFontSize: jest.fn(),
    setLineWidth: jest.fn(),
    line: jest.fn(),
    roundedRect: jest.fn(),
    rect: jest.fn(),
    text: jest.fn(),
    setPage: jest.fn(),
    splitTextToSize: jest.fn((text: string) => [text]),
    getTextWidth: jest.fn(() => 42),
    internal: {
      pageSize: { getWidth: () => 210, getHeight: () => 297 },
      pages: [null, {}],
    },
    output: jest.fn(() => new Blob(["mock-pdf"])),
  };
  return instance;
};

let mockJsPDFInstance = createMockJsPDF();

const mockJsPDFConstructor = jest.fn(() => {
  mockJsPDFInstance = createMockJsPDF();
  return mockJsPDFInstance;
});

jest.mock("jspdf", () => ({
  __esModule: true,
  default: mockJsPDFConstructor,
}));

jest.mock("../../../lib/security", () => ({
  sanitizeText: jest
    .fn()
    .mockImplementation((text: string) => String(text ?? "")),
}));

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeAll(() => {
  if (typeof URL.createObjectURL !== "function") {
    (URL as any).createObjectURL = () => "blob:placeholder";
  }
  if (typeof URL.revokeObjectURL !== "function") {
    (URL as any).revokeObjectURL = () => {};
  }
});

afterAll(() => {
  if (originalCreateObjectURL) {
    (URL as any).createObjectURL = originalCreateObjectURL;
  }
  if (originalRevokeObjectURL) {
    (URL as any).revokeObjectURL = originalRevokeObjectURL;
  }
});

const baseReport = {
  client_name: "Test Client",
  period_label: "This Week vs Prior Week",
  period_dates: {
    current: "2024-01-01 to 2024-01-07",
    previous: "2023-12-25 to 2023-12-31",
  },
  high_level: [
    {
      label: "Spend",
      current: 1200,
      previous: 1000,
      pct_change: 20,
      confidence: "high",
      trend_direction: "up",
    },
  ],
  interpretation: "Performance improved with higher spend efficiency.",
};

describe("PDFGenerator", () => {
  const user = userEvent.setup();
  let createUrlSpy: jest.SpyInstance;
  let revokeUrlSpy: jest.SpyInstance;
  let clickSpy: jest.SpyInstance;
  let appendSpy: jest.SpyInstance;
  let removeSpy: jest.SpyInstance;
let consoleLogSpy: jest.SpyInstance;
let consoleWarnSpy: jest.SpyInstance;
let consoleErrorSpy: jest.SpyInstance;
let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    createUrlSpy = jest
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-url");
    revokeUrlSpy = jest.spyOn(URL, "revokeObjectURL").mockImplementation();
    clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    appendSpy = jest
      .spyOn(document.body, "appendChild")
      .mockImplementation(function (this: HTMLBodyElement, node: Node) {
        return HTMLBodyElement.prototype.appendChild.call(this, node);
      });
    removeSpy = jest
      .spyOn(document.body, "removeChild")
      .mockImplementation(function (this: HTMLBodyElement, node: Node) {
        return HTMLBodyElement.prototype.removeChild.call(this, node);
      });
    consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    consoleWarnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    alertSpy = jest.spyOn(window, "alert" as any).mockImplementation(() => {});
  });

  afterEach(() => {
    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    clickSpy.mockRestore();
    appendSpy.mockRestore();
    removeSpy.mockRestore();
    consoleLogSpy.mockRestore();
    consoleWarnSpy.mockRestore();
    consoleErrorSpy.mockRestore();
    alertSpy.mockRestore();
  });

  it("renders download button with expected label", () => {
    render(<PDFGenerator report={baseReport} />);
    const button = screen.getByRole("button", { name: /download pdf/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveTextContent("📄 Download PDF");
  });

  it("generates a PDF blob and triggers download with safe filename", async () => {
    const onGenerate = jest.fn();
    render(<PDFGenerator report={baseReport} onGenerate={onGenerate} />);

    const button = screen.getByRole("button", { name: /download pdf/i });
    await user.click(button);

    expect(consoleErrorSpy).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(mockJsPDFConstructor).toHaveBeenCalled();
      expect(mockJsPDFInstance.output).toHaveBeenCalledWith("blob");
      expect(createUrlSpy).toHaveBeenCalled();
      expect(clickSpy).toHaveBeenCalled();
      expect(revokeUrlSpy).toHaveBeenCalledWith("blob:mock-url");
      expect(onGenerate).toHaveBeenCalledWith(expect.any(Blob));
    });

    const appendedAnchors = appendSpy.mock.calls
      .map(call => call[0])
      .filter(node => node instanceof HTMLAnchorElement) as HTMLAnchorElement[];
    expect(appendedAnchors.length).toBeGreaterThan(0);
    expect(appendedAnchors[0].download).toBe(
      "benchbot-report-test-client.pdf"
    );
  });

  it("sanitizes client name when generating filename", async () => {
    render(
      <PDFGenerator
        report={{
          ...baseReport,
          client_name: "Client & Co.! ",
        }}
      />
    );

    const button = screen.getByRole("button", { name: /download pdf/i });
    await user.click(button);

    const appendedAnchors = appendSpy.mock.calls
      .map(call => call[0])
      .filter(node => node instanceof HTMLAnchorElement) as HTMLAnchorElement[];
    expect(appendedAnchors[0]?.download).toBe(
      "benchbot-report-client-co.pdf"
    );
  });

  it("handles missing forecasting data without throwing", async () => {
    render(
      <PDFGenerator
        report={{
          ...baseReport,
          forecasting_data: undefined,
        }}
      />
    );

    const button = screen.getByRole("button", { name: /download pdf/i });
    await expect(user.click(button)).resolves.not.toThrow();
    await waitFor(() => {
      expect(createUrlSpy).toHaveBeenCalled();
    });
  });
});
