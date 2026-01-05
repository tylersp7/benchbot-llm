import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRouter } from "next/router";
import UnsubscribePage from "@/pages/unsubscribe";

// Mock next/router
jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

// Mock next/head
jest.mock("next/head", () => {
  return function Head({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
  };
});

describe("Unsubscribe Page", () => {
  const mockRouter = {
    isReady: true,
    query: { org: "org_test123", token: "token_abc" },
  };

  const fetchMock = jest.spyOn(global, "fetch" as any);

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue(mockRouter);

    // Default mock for GET validation
    fetchMock.mockImplementation((url: string, opts?: RequestInit) => {
      if (url.includes("/api/email/unsubscribe") && !opts?.method) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true }),
        });
      }
      if (opts?.method === "POST") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ success: true }),
      });
    });
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  describe("initial state", () => {
    it("shows loading state initially", () => {
      (useRouter as jest.Mock).mockReturnValue({
        ...mockRouter,
        isReady: false,
      });
      render(<UnsubscribePage />);
      expect(screen.getByText(/Loading/i)).toBeInTheDocument();
    });

    it("validates org on mount", async () => {
      render(<UnsubscribePage />);

      await waitFor(() => {
        // Validation fetch includes both org and token in query params
        expect(fetchMock).toHaveBeenCalledWith(
          expect.stringContaining(
            "/api/email/unsubscribe?org=org_test123&token=token_abc"
          )
        );
      });
    });

    it("shows error for invalid unsubscribe link", async () => {
      (useRouter as jest.Mock).mockReturnValue({
        ...mockRouter,
        query: {},
      });

      render(<UnsubscribePage />);

      await waitFor(() => {
        // "Invalid" appears in both heading and message, use getAllByText
        expect(screen.getAllByText(/Invalid/i).length).toBeGreaterThan(0);
      });
    });
  });

  describe("unsubscribe form", () => {
    it("renders all email type options", async () => {
      render(<UnsubscribePage />);

      await waitFor(() => {
        expect(screen.queryByText(/Loading/i)).not.toBeInTheDocument();
      });

      expect(screen.getByText(/Weekly Summary/i)).toBeInTheDocument();
      expect(screen.getByText(/Performance Alerts/i)).toBeInTheDocument();
      expect(screen.getByText(/Forecast Updates/i)).toBeInTheDocument();
      expect(screen.getByText(/Unsubscribe from All/i)).toBeInTheDocument();
    });

    it("submits unsubscribe request with selected type", async () => {
      const user = userEvent.setup();
      render(<UnsubscribePage />);

      await waitFor(() => {
        expect(screen.queryByText(/Loading/i)).not.toBeInTheDocument();
      });

      const unsubscribeButton = screen.getByRole("button", {
        name: /Unsubscribe/i,
      });
      await user.click(unsubscribeButton);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          "/api/email/unsubscribe",
          expect.objectContaining({
            method: "POST",
            body: expect.stringContaining("weekly_summary"),
          })
        );
      });
    });
  });

  describe("success state", () => {
    it("shows success message after unsubscribing", async () => {
      const user = userEvent.setup();
      render(<UnsubscribePage />);

      await waitFor(() => {
        expect(screen.queryByText(/Loading/i)).not.toBeInTheDocument();
      });

      const unsubscribeButton = screen.getByRole("button", {
        name: /Unsubscribe/i,
      });
      await user.click(unsubscribeButton);

      await waitFor(() => {
        // "Unsubscribed" appears in multiple places (heading and message), use getAllByText
        expect(screen.getAllByText(/Unsubscribed/i).length).toBeGreaterThan(0);
      });
    });
  });

  describe("error handling", () => {
    it("shows error message when API fails", async () => {
      fetchMock
        .mockImplementationOnce(() =>
          Promise.resolve({
            ok: true,
            json: async () => ({ success: true }),
          })
        )
        .mockImplementationOnce(() =>
          Promise.resolve({
            ok: false,
            json: async () => ({
              success: false,
              error: "Failed to unsubscribe",
            }),
          })
        );

      const user = userEvent.setup();
      render(<UnsubscribePage />);

      await waitFor(() => {
        expect(screen.queryByText(/Loading/i)).not.toBeInTheDocument();
      });

      const unsubscribeButton = screen.getByRole("button", {
        name: /Unsubscribe/i,
      });
      await user.click(unsubscribeButton);

      await waitFor(() => {
        expect(screen.getByText(/Failed/i)).toBeInTheDocument();
      });
    });
  });

  describe("styling and UX", () => {
    it("uses red styling for 'Unsubscribe from All' option", async () => {
      render(<UnsubscribePage />);

      await waitFor(() => {
        expect(screen.queryByText(/Loading/i)).not.toBeInTheDocument();
      });

      const allLabel = screen
        .getByText(/Unsubscribe from All/i)
        .closest("label");
      expect(allLabel?.className).toContain("border-red");
    });

    it("includes link to settings page", async () => {
      render(<UnsubscribePage />);

      await waitFor(() => {
        expect(screen.queryByText(/Loading/i)).not.toBeInTheDocument();
      });

      const settingsLink = screen.getByRole("link", {
        name: /manage all preferences/i,
      });
      expect(settingsLink).toHaveAttribute("href", "/settings/notifications");
    });
  });
});
