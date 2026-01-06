import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import IntegrationsModal from "@/components/IntegrationsModal";

const mockMatchMedia = () => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
};

describe("IntegrationsModal", () => {
  beforeEach(() => {
    mockMatchMedia();
    jest.clearAllMocks();
  });

  it("renders quick connect and provider groups when open", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        grouped: [
          {
            category: "advertising",
            label: "Advertising",
            providers: [
              {
                id: "google_ads",
                name: "Google Ads",
                category: "advertising",
                icon: "🔍",
                description: "Import spend and conversions",
                oauthPath: "google-ads",
                dataSourceType: "google_ads",
                isConnected: true,
                status: "active",
                lastSyncAt: "2025-01-05T12:00:00Z",
              },
              {
                id: "meta_ads",
                name: "Meta Ads",
                category: "advertising",
                icon: "📘",
                description: "Import Facebook and Instagram data",
                oauthPath: "meta",
                dataSourceType: "meta_ads",
                isConnected: false,
                status: "disconnected",
                lastSyncAt: null,
              },
            ],
          },
        ],
        summary: { total: 4, connected: 1, errors: 0 },
      }),
    } as Response);

    render(<IntegrationsModal isOpen={true} onClose={jest.fn()} />);

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith("/api/integrations/providers")
    );

    await screen.findByText("Quick connect your main ad platforms");

    expect(screen.getByText("Connect Data Sources")).toBeInTheDocument();
    expect(screen.getByText("1 of 4 connected")).toBeInTheDocument();
    expect(screen.getAllByText("Google Ads").length).toBeGreaterThan(1);
    expect(screen.getAllByText("Meta Ads").length).toBeGreaterThan(1);
    expect(
      screen.getByText("Quick connect your main ad platforms")
    ).toBeInTheDocument();
  });

  it("shows load error when providers cannot be fetched", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
    } as Response);

    render(<IntegrationsModal isOpen={true} onClose={jest.fn()} />);

    await waitFor(() =>
      expect(
        screen.getByText(
          "We couldn't load provider status. Try the quick connects below."
        )
      ).toBeInTheDocument()
    );
  });

  it("closes when Escape is pressed", async () => {
    const onClose = jest.fn();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ grouped: [], summary: { total: 0, connected: 0, errors: 0 } }),
    } as Response);

    render(<IntegrationsModal isOpen={true} onClose={onClose} />);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("adds source when connecting Google providers", async () => {
    const originalLocation = window.location;
    const mockedLocation = {
      href: "http://localhost/dashboard",
      origin: "http://localhost",
    };
    Object.defineProperty(window, "location", {
      value: mockedLocation,
      writable: true,
      configurable: true,
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ grouped: [], summary: { total: 0, connected: 0, errors: 0 } }),
    } as Response);

    render(<IntegrationsModal isOpen={true} onClose={jest.fn()} />);

    await screen.findByText("Quick connect your main ad platforms");
    fireEvent.click(screen.getByRole("button", { name: /Google Ads/i }));

    expect(mockedLocation.href).toContain("/api/connect/google/authorize");
    expect(mockedLocation.href).toContain("source=google_ads");
    expect(mockedLocation.href).toContain("callback=");

    Object.defineProperty(window, "location", {
      value: originalLocation,
      writable: true,
      configurable: true,
    });
  });
});
