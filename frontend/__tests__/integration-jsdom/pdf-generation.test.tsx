import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import PDFGenerator, {
  getDownloadFileName,
} from "../../components/PDFGenerator";

const sampleReport = {
  client_name: "Acme Corp",
  client_slug: "acme-corp",
  period_label: "Last 7 Days",
  period_dates: {
    current: "2025-10-01 to 2025-10-07",
    previous: "2025-09-24 to 2025-09-30",
  },
  high_level: [
    {
      label: "Spend",
      current: 1500,
      previous: 1200,
      pct_change: 25,
    },
  ],
} as any;

describe("PDFGenerator integration", () => {
  const user = userEvent.setup();
  const originalFetch = global.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalAlert = window.alert;

  beforeEach(() => {
    window.alert = jest.fn();
    URL.createObjectURL = jest.fn(() => "blob:mock-url");
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
    global.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    window.alert = originalAlert;
  });

  it("calls the PDF generation API and triggers a download on success", async () => {
    const mockResponse = {
      pdf: btoa("fake-pdf-content"),
      filename: "custom-report.pdf",
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponse,
    } as any) as unknown as typeof fetch;

    const appendSpy = jest.spyOn(document.body, "appendChild");
    const removeSpy = jest.spyOn(document.body, "removeChild");
    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const onGenerate = jest.fn();

    render(<PDFGenerator report={sampleReport} onGenerate={onGenerate} />);

    const button = await screen.findByRole("button", { name: /download pdf/i });
    await user.click(button);

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/generate-pdf-report",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report: sampleReport }),
      })
    );

    await waitFor(() => {
      expect(appendSpy).toHaveBeenCalled();
      expect(clickSpy).toHaveBeenCalled();
      expect(removeSpy).toHaveBeenCalled();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
      expect(onGenerate).toHaveBeenCalledWith(expect.any(Blob));
    });

    appendSpy.mockRestore();
    removeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it("falls back to generated filename when API omits one", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        pdf: btoa("pdf"),
      }),
    } as any) as unknown as typeof fetch;

    const appendSpy = jest.spyOn(document.body, "appendChild");
    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    render(<PDFGenerator report={sampleReport} />);
    await user.click(
      await screen.findByRole("button", { name: /download pdf/i })
    );

    await waitFor(() => {
      expect(appendSpy).toHaveBeenCalled();
      const appendedLink = appendSpy.mock.calls.at(
        -1
      )?.[0] as HTMLAnchorElement;
      expect(appendedLink?.download).toBe(getDownloadFileName(sampleReport));
      expect(clickSpy).toHaveBeenCalled();
    });

    appendSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it("surfaces API errors to the user", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Service unavailable" }),
    } as any) as unknown as typeof fetch;

    render(<PDFGenerator report={sampleReport} />);
    await user.click(
      await screen.findByRole("button", { name: /download pdf/i })
    );

    await waitFor(() => {
      expect(window.alert).toHaveBeenCalledWith(
        expect.stringContaining("Service unavailable")
      );
    });
  });
});
