import React from "react";
import { render, screen } from "@testing-library/react";
import Custom404 from "../../../pages/404";
import { createLogger } from "../../../lib/logger";

// Mock the logger
jest.mock("../../../lib/logger", () => {
  const warn = jest.fn();
  return {
    createLogger: jest.fn(() => ({
      setContext: jest.fn(),
      warn,
    })),
  };
});

// Mock next/router
const mockPush = jest.fn();
const mockRouter = {
  asPath: "/non-existent-page",
  push: mockPush,
  isReady: true,
};

jest.mock("next/router", () => ({
  useRouter: () => mockRouter,
}));

describe("Custom404", () => {
  const loggerWarnMock = createLogger().warn;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders the 404 page content", () => {
    render(<Custom404 />);

    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByText("Page Not Found")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sorry, the page you are looking for doesn't exist or has been moved."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("Return Home")).toBeInTheDocument();
  });

  it("logs the 404 error when component mounts", () => {
    render(<Custom404 />);

    expect(loggerWarnMock).toHaveBeenCalledTimes(1);
    expect(loggerWarnMock).toHaveBeenCalledWith(
      expect.stringContaining("404 Page Not Found: /non-existent-page"),
      expect.objectContaining({
        tags: ["ux", "404"],
        context: expect.objectContaining({
          path: "/non-existent-page",
        }),
      })
    );
  });
});
