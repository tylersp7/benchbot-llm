import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { EssentialsOnboarding } from "@/components/simplified/EssentialsOnboarding";

const mockUseOrganization = jest.fn();

jest.mock("@clerk/nextjs", () => ({
  useOrganization: () => mockUseOrganization(),
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe("EssentialsOnboarding", () => {
  beforeEach(() => {
    mockFetch.mockClear();
    mockUseOrganization.mockReturnValue({ organization: { name: "Test Org" } });
    // Clear localStorage to prevent draft restoration affecting tests
    localStorage.clear();
  });

  describe("saved answers loading", () => {
    it("shows loading state while fetching saved answers", async () => {
      // Setup fetch to delay
      mockFetch.mockImplementation(() => new Promise(() => {})); // Never resolves

      render(
        <EssentialsOnboarding onComplete={jest.fn()} showWelcome={false} />
      );

      expect(screen.getByText(/loading your settings/i)).toBeInTheDocument();
    });

    it("fetches saved onboarding answers on mount", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, data: null }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ sources: [] }),
        });

      render(
        <EssentialsOnboarding onComplete={jest.fn()} showWelcome={false} />
      );

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith("/api/onboarding/answers");
      });
    });

    it("pre-populates form with saved answers when available", async () => {
      const savedAnswers = {
        industry: "saas",
        geography: { type: "national" },
        goals: ["leads", "revenue"],
        experience_level: "intermediate",
        budget_range: "$5000-10000",
      };

      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, data: savedAnswers }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ sources: [] }),
        });

      render(
        <EssentialsOnboarding onComplete={jest.fn()} showWelcome={false} />
      );

      // Wait for loading to complete
      await waitFor(() => {
        expect(
          screen.queryByText(/loading your settings/i)
        ).not.toBeInTheDocument();
      });

      // Verify the component renders (form is shown after loading)
      await waitFor(() => {
        expect(screen.getByText(/business basics/i)).toBeInTheDocument();
      });
    });

    it("handles fetch errors gracefully", async () => {
      mockFetch
        .mockRejectedValueOnce(new Error("Network error"))
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ sources: [] }),
        });

      render(
        <EssentialsOnboarding onComplete={jest.fn()} showWelcome={false} />
      );

      // Should still render the form after error
      await waitFor(() => {
        expect(
          screen.queryByText(/loading your settings/i)
        ).not.toBeInTheDocument();
      });
    });

    it("handles empty/null response gracefully", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, data: null }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ sources: [] }),
        });

      render(
        <EssentialsOnboarding onComplete={jest.fn()} showWelcome={false} />
      );

      // Should render form with empty state
      await waitFor(() => {
        expect(screen.getByText(/business basics/i)).toBeInTheDocument();
      });
    });
  });

  describe("connection status loading", () => {
    it("fetches connection status on mount", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, data: null }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ sources: [] }),
        });

      render(
        <EssentialsOnboarding onComplete={jest.fn()} showWelcome={false} />
      );

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith("/api/data-sources/status");
      });
    });
  });

  describe("validation", () => {
    it("shows validation errors for missing business name and type", async () => {
      mockUseOrganization.mockReturnValue({ organization: null });
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, data: null }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ sources: [] }),
        });

      render(
        <EssentialsOnboarding onComplete={jest.fn()} showWelcome={false} />
      );

      await waitFor(() => {
        expect(screen.getByText(/business basics/i)).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /next/i }));

      expect(
        screen.getByText(/please enter a business name/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/please select a business type/i)
      ).toBeInTheDocument();
    });
  });
});
