/** @jest-environment jsdom */
import React from "react";
import { render, screen } from "@testing-library/react";

// Mock Clerk before importing the page
jest.mock("@clerk/nextjs", () => ({
  UserButton: () => <div data-testid="user-button">User</div>,
  useAuth: () => ({ isSignedIn: true, isLoaded: true }),
  useUser: () => ({ user: { id: "user_123" }, isLoaded: true }),
}));

// Mock Next.js modules
jest.mock("next/head", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock("next/router", () => ({
  useRouter: () => ({
    query: { industry: "ecommerce", goals: "revenue,leads" },
    push: jest.fn(),
  }),
}));

// Mock fetch for API calls
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Import after mocks
import ConnectorsPage from "../../../pages/connectors";

describe("Connectors page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock for data-sources/status
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ dataSources: [] }),
    });
  });

  describe("rendering", () => {
    it("renders provider cards for all major platforms", () => {
      render(<ConnectorsPage />);
      // Use getAllBy since provider names appear in cards and buttons
      expect(screen.getAllByText(/Google Analytics/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Google Ads/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Meta Ads/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/LinkedIn Ads/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/TikTok Ads/i).length).toBeGreaterThan(0);
    });

    it("renders category sections", () => {
      render(<ConnectorsPage />);
      // Categories in the page - use getAllBy since there may be multiple
      expect(screen.getAllByText(/Advertising/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Analytics/i).length).toBeGreaterThan(0);
    });

    it("shows coming soon for disabled providers", () => {
      render(<ConnectorsPage />);
      // Amazon Seller is marked as coming soon
      const comingSoonButtons = screen.getAllByText(/Coming soon/i);
      expect(comingSoonButtons.length).toBeGreaterThan(0);
    });

    it("renders connect buttons for available providers", () => {
      render(<ConnectorsPage />);
      const connectButtons = screen.getAllByRole("button", {
        name: /Connect/i,
      });
      expect(connectButtons.length).toBeGreaterThan(0);
    });

    it("shows connection summary section", () => {
      render(<ConnectorsPage />);
      // The page shows connected count
      expect(screen.getByText(/Connected/i)).toBeInTheDocument();
    });
  });

  describe("provider benefits", () => {
    it("displays what you get chips for Google Ads", () => {
      render(<ConnectorsPage />);
      expect(screen.getByText(/Spend & budget tracking/i)).toBeInTheDocument();
      expect(screen.getByText(/ROAS metrics/i)).toBeInTheDocument();
    });

    it("displays what you get chips for Meta Ads", () => {
      render(<ConnectorsPage />);
      // Meta Ads benefits: "Ad spend & reach", "Conversions", "Audience insights", "Creative performance"
      expect(screen.getByText(/Creative performance/i)).toBeInTheDocument();
      expect(screen.getByText(/Audience insights/i)).toBeInTheDocument();
    });
  });

  describe("recommended providers", () => {
    it("shows recommended badge for industry-appropriate providers", () => {
      render(<ConnectorsPage />);
      // For ecommerce industry, Shopify should be recommended
      const recommendedBadges = screen.getAllByText(/Recommended/i);
      expect(recommendedBadges.length).toBeGreaterThan(0);
    });
  });

  describe("Shopify integration", () => {
    it("shows Shopify provider card", () => {
      render(<ConnectorsPage />);
      const shopifyCards = screen.getAllByText(/Shopify/i);
      expect(shopifyCards.length).toBeGreaterThan(0);
    });
  });

  describe("error handling", () => {
    it("handles API errors gracefully", async () => {
      mockFetch.mockRejectedValue(new Error("Network error"));

      // Should not throw
      expect(() => render(<ConnectorsPage />)).not.toThrow();
    });
  });
});
