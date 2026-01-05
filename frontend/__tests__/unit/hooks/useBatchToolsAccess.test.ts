import { renderHook, waitFor } from "@testing-library/react";
import { useBatchToolsAccess } from "../../../hooks/useBatchToolsAccess";

const mockUseUser = jest.fn();
const mockUseOrganizationList = jest.fn();

jest.mock("@clerk/nextjs", () => ({
  useUser: () => mockUseUser(),
  useOrganizationList: () => mockUseOrganizationList(),
}));

const mockFetch = jest.fn();
global.fetch = mockFetch;

describe("useBatchToolsAccess", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockUseUser.mockReset();
    mockUseOrganizationList.mockReset();
  });

  it("returns eligible for agency tier", async () => {
    mockUseUser.mockReturnValue({ isSignedIn: true });
    mockUseOrganizationList.mockReturnValue({
      userMemberships: { count: 1 },
      isLoaded: true,
    });
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ok: true, userTier: "agency" }),
    });

    const { result } = renderHook(() => useBatchToolsAccess());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.eligible).toBe(true);
    });
  });

  it("returns eligible for multi-org membership", async () => {
    mockUseUser.mockReturnValue({ isSignedIn: true });
    mockUseOrganizationList.mockReturnValue({
      userMemberships: { count: 2 },
      isLoaded: true,
    });
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ok: true, userTier: "solo" }),
    });

    const { result } = renderHook(() => useBatchToolsAccess());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.eligible).toBe(true);
    });
  });

  it("returns ineligible for solo single-org users", async () => {
    mockUseUser.mockReturnValue({ isSignedIn: true });
    mockUseOrganizationList.mockReturnValue({
      userMemberships: { count: 1 },
      isLoaded: true,
    });
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ok: true, userTier: "solo" }),
    });

    const { result } = renderHook(() => useBatchToolsAccess());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.eligible).toBe(false);
    });
  });

  it("returns ineligible when signed out", () => {
    mockUseUser.mockReturnValue({ isSignedIn: false });
    mockUseOrganizationList.mockReturnValue({
      userMemberships: { count: 0 },
      isLoaded: true,
    });

    const { result } = renderHook(() => useBatchToolsAccess());

    expect(result.current.loading).toBe(false);
    expect(result.current.eligible).toBe(false);
  });
});
