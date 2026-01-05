import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  ProgressiveDisclosure,
  ProgressiveDisclosureTabbed,
} from "../../../components/ProgressiveDisclosure";

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, "localStorage", { value: localStorageMock });

describe("ProgressiveDisclosure Component", () => {
  const basicContent = <div data-testid="basic-content">Basic Content</div>;
  const advancedContent = (
    <div data-testid="advanced-content">Advanced Content</div>
  );

  beforeEach(() => {
    localStorageMock.clear();
    jest.clearAllMocks();
  });

  describe("Default Rendering", () => {
    it("renders basic content by default", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      expect(screen.getByTestId("basic-content")).toBeInTheDocument();
      expect(screen.queryByTestId("advanced-content")).not.toBeInTheDocument();
    });

    it("renders default toggle label", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      expect(screen.getByText("Show advanced details")).toBeInTheDocument();
    });

    it("renders support text by default", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      expect(
        screen.getByText("Advanced mode available when you're ready.")
      ).toBeInTheDocument();
    });
  });

  describe("Toggle Behavior", () => {
    it("shows advanced content when toggled", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      fireEvent.click(screen.getByText("Show advanced details"));

      expect(screen.queryByTestId("basic-content")).not.toBeInTheDocument();
      expect(screen.getByTestId("advanced-content")).toBeInTheDocument();
    });

    it("changes button text when expanded", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      expect(screen.getByText("Show advanced details")).toBeInTheDocument();

      fireEvent.click(screen.getByText("Show advanced details"));

      expect(screen.getByText("← Hide details")).toBeInTheDocument();
    });

    it("hides support text when expanded", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      expect(
        screen.getByText("Advanced mode available when you're ready.")
      ).toBeInTheDocument();

      fireEvent.click(screen.getByText("Show advanced details"));

      expect(
        screen.queryByText("Advanced mode available when you're ready.")
      ).not.toBeInTheDocument();
    });

    it("toggles back to basic content", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      // Expand
      fireEvent.click(screen.getByText("Show advanced details"));
      expect(screen.getByTestId("advanced-content")).toBeInTheDocument();

      // Collapse
      fireEvent.click(screen.getByText("← Hide details"));
      expect(screen.getByTestId("basic-content")).toBeInTheDocument();
    });
  });

  describe("Custom Props", () => {
    it("uses custom toggle label", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
          toggleLabel="View more info"
        />
      );

      expect(screen.getByText("View more info")).toBeInTheDocument();
    });

    it("uses custom support text", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
          supportText="Click to see expert mode"
        />
      );

      expect(screen.getByText("Click to see expert mode")).toBeInTheDocument();
    });

    it("hides support text when empty", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
          supportText=""
        />
      );

      expect(
        screen.queryByText("Advanced mode available when you're ready.")
      ).not.toBeInTheDocument();
    });
  });

  describe("LocalStorage Persistence", () => {
    it("saves preference to localStorage when toggled", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
          persistKey="test.advancedMode"
        />
      );

      fireEvent.click(screen.getByText("Show advanced details"));

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        "test.advancedMode",
        "true"
      );
    });

    it("restores preference from localStorage", () => {
      localStorageMock.getItem.mockReturnValueOnce("true");

      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
          persistKey="test.advancedMode"
        />
      );

      expect(localStorageMock.getItem).toHaveBeenCalledWith(
        "test.advancedMode"
      );
      // After useEffect runs, should show advanced content
    });

    it("uses default persist key when not specified", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      fireEvent.click(screen.getByText("Show advanced details"));

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        "app.advancedMode",
        "true"
      );
    });
  });

  describe("Accessibility", () => {
    it("toggle button is clickable", () => {
      render(
        <ProgressiveDisclosure
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      const button = screen.getByRole("button");
      expect(button).toBeInTheDocument();
      expect(button).not.toBeDisabled();
    });
  });
});

describe("ProgressiveDisclosureTabbed Component", () => {
  const basicContent = (
    <div data-testid="basic-content">Basic View Content</div>
  );
  const advancedContent = (
    <div data-testid="advanced-content">Advanced View Content</div>
  );

  beforeEach(() => {
    localStorageMock.clear();
    jest.clearAllMocks();
  });

  describe("Default Rendering", () => {
    it("renders basic tab as active by default", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      expect(screen.getByTestId("basic-content")).toBeInTheDocument();
      expect(screen.queryByTestId("advanced-content")).not.toBeInTheDocument();
    });

    it("renders both tab buttons", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      expect(screen.getByText("Basic View")).toBeInTheDocument();
      expect(screen.getByText("Advanced View")).toBeInTheDocument();
    });
  });

  describe("Tab Switching", () => {
    it("switches to advanced tab when clicked", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      fireEvent.click(screen.getByText("Advanced View"));

      expect(screen.queryByTestId("basic-content")).not.toBeInTheDocument();
      expect(screen.getByTestId("advanced-content")).toBeInTheDocument();
    });

    it("switches back to basic tab when clicked", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      // Switch to advanced
      fireEvent.click(screen.getByText("Advanced View"));
      expect(screen.getByTestId("advanced-content")).toBeInTheDocument();

      // Switch back to basic
      fireEvent.click(screen.getByText("Basic View"));
      expect(screen.getByTestId("basic-content")).toBeInTheDocument();
    });
  });

  describe("Active Tab Styling", () => {
    it("applies active styling to basic tab by default", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      const basicButton = screen.getByText("Basic View");
      expect(basicButton).toHaveClass("border-blue-600");
      expect(basicButton).toHaveClass("text-blue-600");
    });

    it("applies active styling to advanced tab when selected", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      fireEvent.click(screen.getByText("Advanced View"));

      const advancedButton = screen.getByText("Advanced View");
      expect(advancedButton).toHaveClass("border-blue-600");
      expect(advancedButton).toHaveClass("text-blue-600");
    });

    it("removes active styling from basic tab when advanced is selected", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      fireEvent.click(screen.getByText("Advanced View"));

      const basicButton = screen.getByText("Basic View");
      expect(basicButton).toHaveClass("border-transparent");
    });
  });

  describe("LocalStorage Persistence", () => {
    it("saves tab preference to localStorage", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
          persistKey="test.tabMode"
        />
      );

      fireEvent.click(screen.getByText("Advanced View"));

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        "test.tabMode",
        '"advanced"'
      );
    });

    it("restores tab preference from localStorage", () => {
      localStorageMock.getItem.mockReturnValueOnce('"advanced"');

      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
          persistKey="test.tabMode"
        />
      );

      expect(localStorageMock.getItem).toHaveBeenCalledWith("test.tabMode");
    });

    it("uses default persist key when not specified", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      fireEvent.click(screen.getByText("Advanced View"));

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        "app.advancedTab",
        '"advanced"'
      );
    });
  });

  describe("Accessibility", () => {
    it("has clickable tab buttons", () => {
      render(
        <ProgressiveDisclosureTabbed
          basicContent={basicContent}
          advancedContent={advancedContent}
        />
      );

      const buttons = screen.getAllByRole("button");
      expect(buttons).toHaveLength(2);
      buttons.forEach(button => {
        expect(button).not.toBeDisabled();
      });
    });
  });
});
