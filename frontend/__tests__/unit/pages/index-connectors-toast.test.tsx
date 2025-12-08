import React from "react";
import { render, screen } from "@testing-library/react";
import UnifiedHomepage from "../../../pages/index";
import { useUser, useOrganization } from "@clerk/nextjs";
import { useRouter } from "next/router";

jest.mock("@clerk/nextjs", () => ({
  useUser: jest.fn(),
  useOrganization: jest.fn(),
  SignInButton: () => null,
  UserButton: () => null,
  OrganizationSwitcher: () => <div data-testid="org-switcher" />,
}));

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

jest.mock("../../../components/Toast", () => ({
  Toast: ({ text }: { text: string }) => <div data-testid="toast">{text}</div>,
}));

jest.mock("../../../components/GeoMapWidget", () => ({ GeoMapWidget: () => null }));
jest.mock("../../../components/DataSourceSyncButton", () => ({ DataSourceSyncButton: () => null }));

(useUser as jest.Mock).mockReturnValue({
  isSignedIn: true,
  isLoaded: true,
  user: { id: "u1", firstName: "Test", emailAddresses: [{ emailAddress: "test@example.com" }] },
});
(useOrganization as jest.Mock).mockReturnValue({ organization: { id: "org_1" } });

describe("UnifiedHomepage connector toast", () => {
  it("renders toast when connector status is present", () => {
    (useRouter as jest.Mock).mockReturnValue({
      isReady: true,
      query: { connector: "google_ads", status: "connected" },
    });

    render(<UnifiedHomepage />);

    expect(screen.getByTestId("toast")).toHaveTextContent("google_ads connected successfully");
  });

  it("shows connector badge from status API", async () => {
    (useRouter as jest.Mock).mockReturnValue({
      isReady: true,
      query: {},
    });
    const fetchMock = jest.spyOn(global, "fetch" as any).mockResolvedValue({
      ok: true,
      json: async () => ({ dataSources: [{ sourceType: "meta_ads", status: "connected" }] }),
    } as any);

    render(<UnifiedHomepage />);

    expect(await screen.findByText(/meta_ads · connected/)).toBeInTheDocument();
    fetchMock.mockRestore();
  });
});
