import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { ProDashboard } from "@/components/ProDashboard";

describe("ProDashboard share/export feedback", () => {
  const fetchMock = jest.spyOn(global, "fetch" as any);
  const origClipboard = navigator.clipboard;

  beforeEach(() => {
    jest.clearAllMocks();
    (navigator as any).clipboard = {
      writeText: jest.fn().mockResolvedValue(undefined),
    };
    fetchMock.mockImplementation((url: RequestInfo) => {
      if (typeof url === "string" && url.includes("/api/org/profile")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ orgId: "org_1" }),
        } as any);
      }
      if (typeof url === "string" && url.includes("/api/dashboard/config")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ config: { mode: "pro" } }),
        } as any);
      }
      if (typeof url === "string" && url.includes("/api/widgets")) {
        return Promise.resolve({ ok: true, json: async () => [] } as any);
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/simplified-data")
      ) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: {} }),
        } as any);
      }
      if (
        typeof url === "string" &&
        url.includes("/api/platforms/comparison")
      ) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { platforms: [] } }),
        } as any);
      }
      if (typeof url === "string" && url.includes("/api/geo-metrics")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: [] }),
        } as any);
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder")
      ) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { positions: [] } }),
        } as any);
      }
      if (typeof url === "string" && url.includes("/api/accuracy/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ points: [], count: 0 }),
        } as any);
      }
      return Promise.resolve({ ok: true, json: async () => ({}) } as any);
    });
  });

  afterEach(() => {
    fetchMock.mockRestore();
    (navigator as any).clipboard = origClipboard;
  });

  it("shows toast on export and share", async () => {
    render(<ProDashboard />);

    const exportBtn = await screen.findByText(/Export/i);

    fireEvent.click(exportBtn);
    expect(await screen.findByText(/Dashboard exported/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Share/i));
    await waitFor(() =>
      expect(screen.getByText(/Share link copied/i)).toBeInTheDocument()
    );
    expect((navigator as any).clipboard.writeText).toHaveBeenCalled();
  });
});
