import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { ProDashboard } from "@/components/ProDashboard";

describe("ProDashboard empty states", () => {
  const fetchMock = jest.spyOn(global, "fetch" as any);

  const buildResponse = (body: any) =>
    Promise.resolve({ ok: true, json: async () => body });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Helper to add common API mocks
  const addCommonMocks = (baseMock: (url: string) => Promise<any>) => {
    return (url: string) => {
      if (url.includes("/api/accuracy/summary")) {
        return buildResponse({ points: [], count: 0 });
      }
      if (url.includes("/api/platforms/comparison")) {
        return buildResponse({ data: { platforms: [] } });
      }
      if (url.includes("/api/geo-metrics")) {
        return buildResponse({ data: [] });
      }
      if (url.includes("/api/dashboard/widgets/reorder")) {
        return buildResponse({ data: { positions: [] } });
      }
      return baseMock(url);
    };
  };

  afterEach(() => {
    fetchMock.mockReset();
  });

  describe("missing org context", () => {
    it("shows onboarding guidance when orgId is missing", async () => {
      fetchMock.mockImplementation(
        addCommonMocks((url: string) => {
          if (url.includes("/api/org/profile")) {
            return buildResponse({ orgId: null }); // No org
          }
          return buildResponse({});
        })
      );

      render(<ProDashboard />);

      // When orgId is null, component shows welcome/onboarding screen
      await waitFor(() => {
        expect(
          screen.getByText(/Welcome to Pro Dashboard/i)
        ).toBeInTheDocument();
      });

      expect(
        screen.getByRole("link", { name: /Start Onboarding/i })
      ).toBeInTheDocument();
    });

    it("links to onboarding page when orgId is missing", async () => {
      fetchMock.mockImplementation(
        addCommonMocks((url: string) => {
          if (url.includes("/api/org/profile")) {
            return buildResponse({ orgId: null });
          }
          return buildResponse({});
        })
      );

      render(<ProDashboard />);

      await waitFor(() => {
        expect(
          screen.getByText(/Welcome to Pro Dashboard/i)
        ).toBeInTheDocument();
      });

      const onboardingLink = screen.getByRole("link", {
        name: /Start Onboarding/i,
      });
      expect(onboardingLink).toHaveAttribute("href", "/onboarding");
    });
  });

  describe("missing dashboard config", () => {
    it("shows onboarding guidance when dashboard config is missing", async () => {
      fetchMock.mockImplementation(
        addCommonMocks((url: string) => {
          if (url.includes("/api/org/profile")) {
            return buildResponse({ orgId: "org_test" });
          }
          if (url.includes("/api/dashboard/config")) {
            return buildResponse({ config: null }); // No config
          }
          return buildResponse({});
        })
      );

      render(<ProDashboard />);

      await waitFor(() => {
        expect(
          screen.getByText(/Welcome to Pro Dashboard/i)
        ).toBeInTheDocument();
      });

      expect(screen.getByText(/Complete your onboarding/i)).toBeInTheDocument();
    });

    it("provides link to start onboarding", async () => {
      fetchMock.mockImplementation(
        addCommonMocks((url: string) => {
          if (url.includes("/api/org/profile")) {
            return buildResponse({ orgId: "org_test" });
          }
          if (url.includes("/api/dashboard/config")) {
            return buildResponse({ config: null });
          }
          return buildResponse({});
        })
      );

      render(<ProDashboard />);

      await waitFor(() => {
        expect(
          screen.getByText(/Welcome to Pro Dashboard/i)
        ).toBeInTheDocument();
      });

      const onboardingLink = screen.getByRole("link", {
        name: /Start Onboarding/i,
      });
      expect(onboardingLink).toHaveAttribute("href", "/onboarding");
    });
  });

  describe("empty widgets state", () => {
    it("shows helpful message when no widgets exist", async () => {
      fetchMock.mockImplementation(
        addCommonMocks((url: string) => {
          if (url.includes("/api/org/profile")) {
            return buildResponse({ orgId: "org_test" });
          }
          if (url.includes("/api/dashboard/config")) {
            return buildResponse({ config: { mode: "pro" } });
          }
          if (url.includes("/api/widgets")) {
            return buildResponse([]); // No widgets
          }
          if (url.includes("/api/dashboard/simplified-data")) {
            return buildResponse({ data: {} });
          }
          return buildResponse({});
        })
      );

      render(<ProDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/No widgets/i)).toBeInTheDocument();
      });
    });

    it("provides action to create first widget", async () => {
      fetchMock.mockImplementation(
        addCommonMocks((url: string) => {
          if (url.includes("/api/org/profile")) {
            return buildResponse({ orgId: "org_test" });
          }
          if (url.includes("/api/dashboard/config")) {
            return buildResponse({ config: { mode: "pro" } });
          }
          if (url.includes("/api/widgets")) {
            return buildResponse([]);
          }
          if (url.includes("/api/dashboard/simplified-data")) {
            return buildResponse({ data: {} });
          }
          return buildResponse({});
        })
      );

      render(<ProDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/No widgets/i)).toBeInTheDocument();
      });

      expect(screen.getByText(/Create New Widget/i)).toBeInTheDocument();
    });
  });

  describe("loading states", () => {
    it("shows loading indicator while fetching data", async () => {
      fetchMock.mockImplementation(() => new Promise(() => {})); // Never resolves

      render(<ProDashboard />);

      // Should show some loading state
      await waitFor(() => {
        expect(screen.getByText(/Loading/i)).toBeInTheDocument();
      });
    });
  });
});
