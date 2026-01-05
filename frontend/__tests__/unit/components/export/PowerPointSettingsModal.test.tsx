import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import PowerPointSettingsModal from "../../../../components/export/PowerPointSettingsModal";
import {
  DEFAULT_SLIDE_CONFIG,
  PRESET_TEMPLATES,
} from "../../../../lib/pptx-types";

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

describe("PowerPointSettingsModal", () => {
  const mockOnClose = jest.fn();
  const mockOnExport = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    localStorageMock.clear();
  });

  describe("Modal Visibility", () => {
    it("renders nothing when isOpen is false", () => {
      const { container } = render(
        <PowerPointSettingsModal
          isOpen={false}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );
      expect(container.firstChild).toBeNull();
    });

    it("renders modal when isOpen is true", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );
      expect(
        screen.getByText("Customize PowerPoint Export")
      ).toBeInTheDocument();
    });
  });

  describe("Default Slide Configuration", () => {
    it("displays all slides from default config", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Check all slide labels are displayed (use getAllBy since some labels like
      // "Executive Summary" appear in both preset buttons and slide list)
      DEFAULT_SLIDE_CONFIG.forEach(slide => {
        const elements = screen.getAllByText(new RegExp(slide.label));
        expect(elements.length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows all slides enabled by default", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Count enabled slides (all checkboxes should be checked)
      const checkboxes = screen.getAllByRole("checkbox");
      const checkedCount = checkboxes.filter(
        cb => (cb as HTMLInputElement).checked
      ).length;
      expect(checkedCount).toBe(DEFAULT_SLIDE_CONFIG.length);
    });

    it("displays correct slide count", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      expect(
        screen.getByText(/10 slides will be generated/)
      ).toBeInTheDocument();
    });
  });

  describe("Preset Templates", () => {
    it("displays all preset template buttons", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      Object.values(PRESET_TEMPLATES).forEach(template => {
        expect(
          screen.getByRole("button", { name: template.label })
        ).toBeInTheDocument();
      });
    });

    it("applies Executive Summary preset correctly", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Click Executive Summary preset
      fireEvent.click(
        screen.getByRole("button", { name: "Executive Summary" })
      );

      // Should show 4 slides (title, executive_summary, kpi_overview, closing)
      expect(
        screen.getByText(/4 slides will be generated/)
      ).toBeInTheDocument();
    });

    it("applies KPIs + Forecasts preset correctly", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Click KPIs + Forecasts preset
      fireEvent.click(screen.getByRole("button", { name: "KPIs + Forecasts" }));

      // Should show 4 slides (title, kpi_overview, forecast, closing)
      expect(
        screen.getByText(/4 slides will be generated/)
      ).toBeInTheDocument();
    });

    it("applies Full Report preset correctly", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // First apply a different preset
      fireEvent.click(
        screen.getByRole("button", { name: "Executive Summary" })
      );
      expect(
        screen.getByText(/4 slides will be generated/)
      ).toBeInTheDocument();

      // Then apply Full Report
      fireEvent.click(screen.getByRole("button", { name: "Full Report" }));
      expect(
        screen.getByText(/10 slides will be generated/)
      ).toBeInTheDocument();
    });
  });

  describe("Slide Toggle", () => {
    it("toggles slide enabled state on checkbox click", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Find checkbox for "Recommendations" (index 4 in DEFAULT_SLIDE_CONFIG)
      const checkboxes = screen.getAllByRole("checkbox");
      const recommendationsCheckbox = checkboxes[4]; // executive_summary is at index 1 after title

      // Initially checked
      expect(recommendationsCheckbox).toBeChecked();

      // Toggle off
      fireEvent.click(recommendationsCheckbox);
      expect(recommendationsCheckbox).not.toBeChecked();

      // Count should decrease
      expect(
        screen.getByText(/9 slides will be generated/)
      ).toBeInTheDocument();
    });

    it("does not allow disabling title slide", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Find the title checkbox (first one)
      const checkboxes = screen.getAllByRole("checkbox");
      const titleCheckbox = checkboxes[0];

      // Title checkbox should be disabled
      expect(titleCheckbox).toBeDisabled();
    });

    it("does not allow disabling closing slide", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Find the closing checkbox (last one)
      const checkboxes = screen.getAllByRole("checkbox");
      const closingCheckbox = checkboxes[checkboxes.length - 1];

      // Closing checkbox should be disabled
      expect(closingCheckbox).toBeDisabled();
    });
  });

  describe("Actions", () => {
    it("calls onClose when Cancel button is clicked", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it("calls onExport with slide config when Generate button is clicked", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      fireEvent.click(
        screen.getByRole("button", { name: "Generate PowerPoint" })
      );
      expect(mockOnExport).toHaveBeenCalledTimes(1);
      expect(mockOnExport).toHaveBeenCalledWith(
        expect.objectContaining({
          slides: expect.arrayContaining([
            expect.objectContaining({ type: "title", enabled: true }),
          ]),
        })
      );
    });

    it("disables Generate button when exporting", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
          isExporting={true}
        />
      );

      expect(
        screen.getByRole("button", { name: "Generating..." })
      ).toBeDisabled();
    });

    it("disables Cancel button when exporting", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
          isExporting={true}
        />
      );

      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    });
  });

  describe("LocalStorage Persistence", () => {
    it("saves slide config to localStorage on change", async () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Toggle a slide
      const checkboxes = screen.getAllByRole("checkbox");
      fireEvent.click(checkboxes[4]); // Toggle recommendations

      // Wait for the effect to run
      await waitFor(() => {
        expect(localStorageMock.setItem).toHaveBeenCalledWith(
          "pptx-slide-config",
          expect.any(String)
        );
      });
    });

    it("loads slide config from localStorage on mount", () => {
      // Pre-set localStorage with custom config
      const customConfig = DEFAULT_SLIDE_CONFIG.map(s =>
        s.type === "recommendations" ? { ...s, enabled: false } : s
      );
      localStorageMock.getItem.mockReturnValue(JSON.stringify(customConfig));

      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      // Should show 9 slides (recommendations disabled)
      expect(
        screen.getByText(/9 slides will be generated/)
      ).toBeInTheDocument();
    });
  });

  describe("Locked Slides Display", () => {
    it('shows "always first" indicator for title slide', () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      expect(screen.getByText(/always first/)).toBeInTheDocument();
    });

    it('shows "always last" indicator for closing slide', () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      expect(screen.getByText(/always last/)).toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    it("has accessible heading", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      expect(
        screen.getByRole("heading", {
          level: 2,
          name: "Customize PowerPoint Export",
        })
      ).toBeInTheDocument();
    });

    it("has accessible checkboxes", () => {
      render(
        <PowerPointSettingsModal
          isOpen={true}
          onClose={mockOnClose}
          onExport={mockOnExport}
        />
      );

      const checkboxes = screen.getAllByRole("checkbox");
      expect(checkboxes.length).toBe(DEFAULT_SLIDE_CONFIG.length);
    });
  });
});
