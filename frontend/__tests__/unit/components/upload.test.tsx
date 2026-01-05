import React from "react";
import { render, screen } from "@testing-library/react";
import UploadPage from "../../../pages/upload";

const mockReplace = jest.fn();

jest.mock("next/router", () => ({
  useRouter: () => ({
    replace: mockReplace,
    pathname: "/upload",
    asPath: "/upload",
    query: {},
  }),
}));

describe("Upload redirect page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("informs the user about the unified homepage", () => {
    render(<UploadPage />);
    expect(
      screen.getByText(/upload functionality has been integrated/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /click here to continue/i })
    ).toHaveAttribute("href", "/");
  });

  it("triggers a redirect to the homepage", () => {
    render(<UploadPage />);
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
});
