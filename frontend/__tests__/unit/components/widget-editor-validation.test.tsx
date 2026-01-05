import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WidgetEditor } from "@/components/WidgetEditor";

describe("WidgetEditor validation", () => {
  const mockOnWidgetSaved = jest.fn();
  const mockOnCancel = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderEditor = (props = {}) => {
    return render(
      <WidgetEditor
        orgId="org_test"
        onWidgetSaved={mockOnWidgetSaved}
        onCancel={mockOnCancel}
        {...props}
      />
    );
  };

  describe("validation checklist", () => {
    it("shows validation errors when required fields are missing", async () => {
      const user = userEvent.setup();
      renderEditor();

      // Select a widget type to reveal the form
      const kpiCard = await screen.findByText(/KPI Card/i);
      await user.click(kpiCard);

      // Should show validation errors
      expect(
        await screen.findByText(/Complete these items to save/i)
      ).toBeInTheDocument();
    });

    it("validates widget name minimum length", async () => {
      const user = userEvent.setup();
      renderEditor();

      const kpiCard = await screen.findByText(/KPI Card/i);
      await user.click(kpiCard);

      const nameInput =
        await screen.findByPlaceholderText(/Q1 Spend Analysis/i);
      await user.type(nameInput, "AB");

      expect(
        screen.getByText(/Widget name must be at least 3 characters/i)
      ).toBeInTheDocument();
    });

    it("validates metric selection for chart types", async () => {
      const user = userEvent.setup();
      renderEditor();

      // Select KPI card which requires metric
      const kpiCard = await screen.findByText(/KPI Card/i);
      await user.click(kpiCard);

      // Fill widget name
      const nameInput =
        await screen.findByPlaceholderText(/Q1 Spend Analysis/i);
      await user.type(nameInput, "Test Widget");

      // Should show metric validation error
      expect(
        screen.getByText(/Please select a metric for this widget type/i)
      ).toBeInTheDocument();
    });

    it("validates widget title is required", async () => {
      const user = userEvent.setup();
      renderEditor();

      const kpiCard = await screen.findByText(/KPI Card/i);
      await user.click(kpiCard);

      const nameInput =
        await screen.findByPlaceholderText(/Q1 Spend Analysis/i);
      await user.type(nameInput, "Test Widget");

      expect(
        screen.getByText(/Please add a display title for the widget/i)
      ).toBeInTheDocument();
    });

    it("shows ready state when all fields are valid", async () => {
      const user = userEvent.setup();
      renderEditor();

      const kpiCard = await screen.findByText(/KPI Card/i);
      await user.click(kpiCard);

      // Fill all required fields
      const nameInput =
        await screen.findByPlaceholderText(/Q1 Spend Analysis/i);
      await user.type(nameInput, "Test KPI Widget");

      const titleInput = screen.getByPlaceholderText(/Total Spend/i);
      await user.type(titleInput, "Total Spend");

      const metricSelect = screen.getByRole("combobox");
      await user.selectOptions(metricSelect, "Spend");

      // Should show ready state
      expect(await screen.findByText(/Ready to save/i)).toBeInTheDocument();
    });

    it("disables save button when validation fails", async () => {
      const user = userEvent.setup();
      renderEditor();

      const kpiCard = await screen.findByText(/KPI Card/i);
      await user.click(kpiCard);

      const saveButton = screen.getByRole("button", { name: /Save Widget/i });
      expect(saveButton).toBeDisabled();
    });
  });

  describe("edit mode", () => {
    const editingWidget = {
      id: 1,
      org_id: "org_test",
      widget_name: "Existing Widget",
      widget_type: "kpi_card" as const,
      config: { title: "Existing Title", metric: "Spend" },
    };

    it("pre-fills form when editing existing widget", async () => {
      renderEditor({ editingWidget });

      // Should show edit mode indicator
      expect(await screen.findByText(/Edit mode/i)).toBeInTheDocument();

      // Name field should be pre-filled
      const nameInput = await screen.findByDisplayValue("Existing Widget");
      expect(nameInput).toBeInTheDocument();
    });

    it("shows 'Editing an existing widget' subtitle in edit mode", async () => {
      renderEditor({ editingWidget });

      expect(
        await screen.findByText(/Editing an existing widget/i)
      ).toBeInTheDocument();
    });
  });

  describe("cancel button", () => {
    it("calls onCancel when cancel button is clicked", async () => {
      const user = userEvent.setup();
      renderEditor();

      const kpiCard = await screen.findByText(/KPI Card/i);
      await user.click(kpiCard);

      const cancelButton = screen.getByRole("button", { name: /Cancel/i });
      await user.click(cancelButton);

      expect(mockOnCancel).toHaveBeenCalledTimes(1);
    });
  });
});
