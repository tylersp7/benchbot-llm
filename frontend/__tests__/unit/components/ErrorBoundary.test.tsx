/**
 * @jest-environment jsdom
 */

/**
 * Tests for ErrorBoundary component
 *
 * Verifies:
 * - Error catching and fallback rendering
 * - Reset functionality
 * - onError callback
 * - Widget and Dashboard section variants
 */

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  ErrorBoundary,
  WidgetErrorBoundary,
  DashboardSectionBoundary,
} from "../../../components/ErrorBoundary";

// Component that throws an error
const ThrowError = ({ shouldThrow }: { shouldThrow: boolean }) => {
  if (shouldThrow) {
    throw new Error("Test error message");
  }
  return <div>Content rendered successfully</div>;
};

// Suppress console.error during tests
const originalError = console.error;
beforeAll(() => {
  console.error = jest.fn();
});
afterAll(() => {
  console.error = originalError;
});

describe("ErrorBoundary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("basic functionality", () => {
    it("should render children when no error", () => {
      render(
        <ErrorBoundary>
          <div>Test content</div>
        </ErrorBoundary>
      );

      expect(screen.getByText("Test content")).toBeInTheDocument();
    });

    it("should render fallback when error occurs", () => {
      render(
        <ErrorBoundary>
          <ThrowError shouldThrow={true} />
        </ErrorBoundary>
      );

      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
      expect(screen.getByText("Test error message")).toBeInTheDocument();
    });

    it("should render custom fallback ReactNode", () => {
      render(
        <ErrorBoundary fallback={<div>Custom fallback</div>}>
          <ThrowError shouldThrow={true} />
        </ErrorBoundary>
      );

      expect(screen.getByText("Custom fallback")).toBeInTheDocument();
    });

    it("should render custom fallback function with error", () => {
      render(
        <ErrorBoundary
          fallback={(error, reset) => (
            <div>
              <span>Error: {error.message}</span>
              <button onClick={reset}>Reset</button>
            </div>
          )}
        >
          <ThrowError shouldThrow={true} />
        </ErrorBoundary>
      );

      expect(screen.getByText("Error: Test error message")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument();
    });
  });

  describe("reset functionality", () => {
    it("should reset error state when reset is called", () => {
      const TestComponent = () => {
        const [shouldThrow, setShouldThrow] = React.useState(true);

        return (
          <div>
            <button onClick={() => setShouldThrow(false)}>Fix error</button>
            <ErrorBoundary
              fallback={(error, reset) => (
                <div>
                  <span>Error occurred</span>
                  <button
                    onClick={() => {
                      setShouldThrow(false);
                      reset();
                    }}
                  >
                    Try again
                  </button>
                </div>
              )}
            >
              <ThrowError shouldThrow={shouldThrow} />
            </ErrorBoundary>
          </div>
        );
      };

      render(<TestComponent />);

      // Error should be shown
      expect(screen.getByText("Error occurred")).toBeInTheDocument();

      // Click reset
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));

      // Content should now render
      expect(
        screen.getByText("Content rendered successfully")
      ).toBeInTheDocument();
    });
  });

  describe("onError callback", () => {
    it("should call onError when error occurs", () => {
      const onError = jest.fn();

      render(
        <ErrorBoundary onError={onError}>
          <ThrowError shouldThrow={true} />
        </ErrorBoundary>
      );

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({
          componentStack: expect.any(String),
        })
      );
    });

    it("should include error message in callback", () => {
      const onError = jest.fn();

      render(
        <ErrorBoundary onError={onError}>
          <ThrowError shouldThrow={true} />
        </ErrorBoundary>
      );

      const [error] = onError.mock.calls[0];
      expect(error.message).toBe("Test error message");
    });
  });

  describe("componentName prop", () => {
    it("should log with component name", () => {
      render(
        <ErrorBoundary componentName="MyWidget">
          <ThrowError shouldThrow={true} />
        </ErrorBoundary>
      );

      expect(console.error).toHaveBeenCalledWith(
        "[ErrorBoundary:MyWidget] Caught error:",
        expect.any(Error),
        expect.any(String)
      );
    });
  });
});

describe("WidgetErrorBoundary", () => {
  it("should render children when no error", () => {
    render(
      <WidgetErrorBoundary widgetName="Test Widget">
        <div>Widget content</div>
      </WidgetErrorBoundary>
    );

    expect(screen.getByText("Widget content")).toBeInTheDocument();
  });

  it("should render compact fallback when error occurs", () => {
    render(
      <WidgetErrorBoundary widgetName="Test Widget">
        <ThrowError shouldThrow={true} />
      </WidgetErrorBoundary>
    );

    expect(screen.getByText("Failed to load Test Widget")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("should call onError when error occurs", () => {
    const onError = jest.fn();

    render(
      <WidgetErrorBoundary widgetName="Test Widget" onError={onError}>
        <ThrowError shouldThrow={true} />
      </WidgetErrorBoundary>
    );

    expect(onError).toHaveBeenCalled();
  });
});

describe("DashboardSectionBoundary", () => {
  it("should render children when no error", () => {
    render(
      <DashboardSectionBoundary sectionName="Test Section">
        <div>Section content</div>
      </DashboardSectionBoundary>
    );

    expect(screen.getByText("Section content")).toBeInTheDocument();
  });

  it("should render larger fallback when error occurs", () => {
    render(
      <DashboardSectionBoundary sectionName="Test Section">
        <ThrowError shouldThrow={true} />
      </DashboardSectionBoundary>
    );

    expect(
      screen.getByText("Test Section encountered an error")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reload Section" })
    ).toBeInTheDocument();
  });

  it("should call onError when error occurs", () => {
    const onError = jest.fn();

    render(
      <DashboardSectionBoundary sectionName="Test Section" onError={onError}>
        <ThrowError shouldThrow={true} />
      </DashboardSectionBoundary>
    );

    expect(onError).toHaveBeenCalled();
  });
});
