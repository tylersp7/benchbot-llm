import { render, screen } from "@testing-library/react";
import UnifiedHomepage from "../../../pages/index";
import { useUser, useOrganization } from "@clerk/nextjs";
import { useRouter } from "next/router";

jest.mock("@clerk/nextjs", () => ({
  useUser: jest.fn(),
  useOrganization: jest.fn(),
  SignInButton: () => null,
  UserButton: () => null,
}));

jest.mock("next/router", () => ({
  useRouter: jest.fn(),
}));

jest.mock("../../../components/Toast", () => ({
  Toast: ({ text }: { text: string }) => <div data-testid="toast">{text}</div>,
}));

jest.mock("../../../components/GeoMapWidget", () => ({ GeoMapWidget: () => null }));

(useUser as jest.Mock).mockReturnValue({ isSignedIn: true, user: { id: "u1" }, isLoaded: true });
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
});
