/** @jest-environment jsdom */
import React from "react";
import { render, screen } from "@testing-library/react";
import ConnectorsPage from "../../../pages/connectors";

jest.mock("next/head", () => ({
  __esModule: true,
  default: ({ children }: any) => <>{children}</>,
}));
jest.mock("next/router", () => ({
  useRouter: () => ({
    query: { industry: "ecommerce", goals: "revenue,leads" },
  }),
}));

describe("Connectors page", () => {
  it("renders provider links", () => {
    render(<ConnectorsPage />);
    expect(screen.getByText(/Google Analytics/i)).toBeInTheDocument();
    expect(screen.getByText(/Google Ads/i)).toBeInTheDocument();
    expect(screen.getByText(/Meta Ads/i)).toBeInTheDocument();
    expect(screen.getByText(/LinkedIn Ads/i)).toBeInTheDocument();
    expect(screen.getByText(/TikTok Ads/i)).toBeInTheDocument();
  });
});
/** @jest-environment jsdom */
