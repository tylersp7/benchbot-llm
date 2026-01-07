/**
 * @jest-environment jsdom
 */

/**
 * Tests for LazyLoad component
 *
 * This component defers rendering of children until they're about to enter
 * the viewport using IntersectionObserver.
 */

import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { LazyLoad } from "../../../components/LazyLoad";

// Mock IntersectionObserver
const mockIntersectionObserver = jest.fn();
const mockObserve = jest.fn();
const mockDisconnect = jest.fn();

beforeEach(() => {
  mockObserve.mockClear();
  mockDisconnect.mockClear();
  mockIntersectionObserver.mockClear();

  mockIntersectionObserver.mockImplementation((callback) => ({
    observe: mockObserve,
    disconnect: mockDisconnect,
    unobserve: jest.fn(),
  }));

  // @ts-expect-error - mocking IntersectionObserver
  global.IntersectionObserver = mockIntersectionObserver;
});

describe("LazyLoad", () => {
  describe("basic rendering", () => {
    it("should render placeholder initially", () => {
      render(
        <LazyLoad height={100}>
          <div data-testid="child-content">Child Content</div>
        </LazyLoad>
      );

      // Child should not be rendered yet
      expect(screen.queryByTestId("child-content")).not.toBeInTheDocument();
    });

    it("should render children immediately when immediate prop is true", () => {
      render(
        <LazyLoad immediate>
          <div data-testid="child-content">Child Content</div>
        </LazyLoad>
      );

      expect(screen.getByTestId("child-content")).toBeInTheDocument();
    });

    it("should render custom placeholder when provided", () => {
      render(
        <LazyLoad
          height={100}
          placeholder={<div data-testid="custom-placeholder">Loading...</div>}
        >
          <div data-testid="child-content">Child Content</div>
        </LazyLoad>
      );

      expect(screen.getByTestId("custom-placeholder")).toBeInTheDocument();
      expect(screen.queryByTestId("child-content")).not.toBeInTheDocument();
    });

    it("should render default placeholder with correct height", () => {
      const { container } = render(
        <LazyLoad height={150}>
          <div>Child</div>
        </LazyLoad>
      );

      const placeholder = container.querySelector(".animate-pulse");
      expect(placeholder).toBeInTheDocument();
      expect(placeholder).toHaveStyle({ height: "150px" });
    });

    it("should handle string height values", () => {
      const { container } = render(
        <LazyLoad height="200px">
          <div>Child</div>
        </LazyLoad>
      );

      const wrapper = container.firstChild as HTMLElement;
      expect(wrapper).toHaveStyle({ minHeight: "200px" });
    });
  });

  describe("IntersectionObserver behavior", () => {
    it("should observe the element on mount", () => {
      render(
        <LazyLoad height={100}>
          <div>Child</div>
        </LazyLoad>
      );

      expect(mockObserve).toHaveBeenCalled();
    });

    it("should disconnect observer on unmount", () => {
      const { unmount } = render(
        <LazyLoad height={100}>
          <div>Child</div>
        </LazyLoad>
      );

      unmount();

      expect(mockDisconnect).toHaveBeenCalled();
    });

    it("should render children when intersection is detected", async () => {
      let intersectionCallback: (entries: IntersectionObserverEntry[]) => void;

      mockIntersectionObserver.mockImplementation((callback) => {
        intersectionCallback = callback;
        return {
          observe: mockObserve,
          disconnect: mockDisconnect,
          unobserve: jest.fn(),
        };
      });

      render(
        <LazyLoad height={100}>
          <div data-testid="child-content">Child Content</div>
        </LazyLoad>
      );

      // Initially not visible
      expect(screen.queryByTestId("child-content")).not.toBeInTheDocument();

      // Simulate intersection
      intersectionCallback!([{ isIntersecting: true } as IntersectionObserverEntry]);

      await waitFor(() => {
        expect(screen.getByTestId("child-content")).toBeInTheDocument();
      });
    });

    it("should disconnect observer after intersection", async () => {
      let intersectionCallback: (entries: IntersectionObserverEntry[]) => void;

      mockIntersectionObserver.mockImplementation((callback) => {
        intersectionCallback = callback;
        return {
          observe: mockObserve,
          disconnect: mockDisconnect,
          unobserve: jest.fn(),
        };
      });

      render(
        <LazyLoad height={100}>
          <div>Child</div>
        </LazyLoad>
      );

      // Simulate intersection
      intersectionCallback!([{ isIntersecting: true } as IntersectionObserverEntry]);

      await waitFor(() => {
        expect(mockDisconnect).toHaveBeenCalled();
      });
    });

    it("should use custom rootMargin", () => {
      render(
        <LazyLoad height={100} rootMargin="500px">
          <div>Child</div>
        </LazyLoad>
      );

      expect(mockIntersectionObserver).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ rootMargin: "500px" })
      );
    });

    it("should not re-observe after becoming visible", async () => {
      let intersectionCallback: (entries: IntersectionObserverEntry[]) => void;

      mockIntersectionObserver.mockImplementation((callback) => {
        intersectionCallback = callback;
        return {
          observe: mockObserve,
          disconnect: mockDisconnect,
          unobserve: jest.fn(),
        };
      });

      const { rerender } = render(
        <LazyLoad height={100}>
          <div data-testid="child-content">Child Content</div>
        </LazyLoad>
      );

      // Simulate intersection
      intersectionCallback!([{ isIntersecting: true } as IntersectionObserverEntry]);

      await waitFor(() => {
        expect(screen.getByTestId("child-content")).toBeInTheDocument();
      });

      mockObserve.mockClear();

      // Re-render should not re-observe
      rerender(
        <LazyLoad height={100}>
          <div data-testid="child-content">Child Content</div>
        </LazyLoad>
      );

      expect(mockObserve).not.toHaveBeenCalled();
    });
  });

  describe("fallback behavior", () => {
    it("should render children immediately when IntersectionObserver is not available", () => {
      // Remove IntersectionObserver
      // @ts-expect-error - removing IntersectionObserver for test
      delete global.IntersectionObserver;

      render(
        <LazyLoad height={100}>
          <div data-testid="child-content">Child Content</div>
        </LazyLoad>
      );

      expect(screen.getByTestId("child-content")).toBeInTheDocument();

      // Restore for other tests
      // @ts-expect-error - restoring mock
      global.IntersectionObserver = mockIntersectionObserver;
    });
  });

  describe("children rendering", () => {
    it("should render multiple children", async () => {
      let intersectionCallback: (entries: IntersectionObserverEntry[]) => void;

      mockIntersectionObserver.mockImplementation((callback) => {
        intersectionCallback = callback;
        return {
          observe: mockObserve,
          disconnect: mockDisconnect,
          unobserve: jest.fn(),
        };
      });

      render(
        <LazyLoad height={100}>
          <div data-testid="child-1">Child 1</div>
          <div data-testid="child-2">Child 2</div>
        </LazyLoad>
      );

      // Simulate intersection
      intersectionCallback!([{ isIntersecting: true } as IntersectionObserverEntry]);

      await waitFor(() => {
        expect(screen.getByTestId("child-1")).toBeInTheDocument();
        expect(screen.getByTestId("child-2")).toBeInTheDocument();
      });
    });

    it("should render complex component children", async () => {
      let intersectionCallback: (entries: IntersectionObserverEntry[]) => void;

      mockIntersectionObserver.mockImplementation((callback) => {
        intersectionCallback = callback;
        return {
          observe: mockObserve,
          disconnect: mockDisconnect,
          unobserve: jest.fn(),
        };
      });

      const ComplexComponent = () => (
        <div data-testid="complex">
          <h1>Title</h1>
          <p>Description</p>
        </div>
      );

      render(
        <LazyLoad height={100}>
          <ComplexComponent />
        </LazyLoad>
      );

      // Simulate intersection
      intersectionCallback!([{ isIntersecting: true } as IntersectionObserverEntry]);

      await waitFor(() => {
        expect(screen.getByTestId("complex")).toBeInTheDocument();
        expect(screen.getByText("Title")).toBeInTheDocument();
        expect(screen.getByText("Description")).toBeInTheDocument();
      });
    });
  });
});
