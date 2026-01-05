import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProDashboard } from "@/components/ProDashboard";

describe("ProDashboard widget editor and library flows", () => {
  const fetchMock = jest.spyOn(global, "fetch" as any);

  const buildResponse = (body: any) =>
    Promise.resolve({ ok: true, json: async () => body });

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock.mockImplementation((url: RequestInfo, opts?: RequestInit) => {
      if (typeof url === "string" && url.includes("/api/org/profile")) {
        return buildResponse({ orgId: "org_test" });
      }
      if (typeof url === "string" && url.includes("/api/dashboard/config")) {
        return buildResponse({ config: { mode: "pro" } });
      }
      if (typeof url === "string" && url.includes("/api/widgets")) {
        if (opts?.method === "POST") {
          return buildResponse({
            id: 99,
            widget_name: "Created",
            widget_type: "kpi_card",
            config: {},
          });
        }
        return buildResponse([
          {
            id: 1,
            widget_name: "Existing Widget",
            widget_type: "kpi_card",
            config: { title: "Spend", metric: "Spend" },
          },
        ]);
      }
      if (
        typeof url === "string" &&
        url.includes("/api/widgets/1") &&
        opts?.method === "PUT"
      ) {
        return buildResponse({
          id: 1,
          widget_name: "Renamed",
          widget_type: "kpi_card",
          config: { title: "Spend", metric: "Spend" },
        });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/widgets/1") &&
        opts?.method === "DELETE"
      ) {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/simplified-data")
      ) {
        return buildResponse({ data: {} });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/dashboard/widgets/reorder")
      ) {
        return buildResponse({ data: { positions: [] } });
      }
      if (
        typeof url === "string" &&
        url.includes("/api/platforms/comparison")
      ) {
        return buildResponse({ data: { platforms: [] } });
      }
      if (typeof url === "string" && url.includes("/api/geo-metrics")) {
        return buildResponse({ data: [] });
      }
      if (typeof url === "string" && url.includes("/api/accuracy/summary")) {
        return buildResponse({ points: [], count: 0 });
      }
      return buildResponse({});
    });
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it("creates a new widget via editor and sees library reload", async () => {
    const user = userEvent.setup();
    render(<ProDashboard defaultEditMode />);

    // Open builder from advanced section
    const builderButton = await screen.findByText(/Create New Widget/i);
    await user.click(builderButton);

    expect(await screen.findByText(/Pro Widget Editor/i)).toBeInTheDocument();

    // select type
    const kpiTile = await screen.findByText(/KPI Card/i);
    await user.click(kpiTile);

    // fill fields
    const nameInput = await screen.findByLabelText(/Widget Name/i);
    await user.type(nameInput, " My KPI ");
    const titleInput = await screen.findByLabelText(/Widget Title/i);
    await user.type(titleInput, " Total Spend ");
    const metricSelect = await screen.findByLabelText(/Metric/);
    await user.selectOptions(metricSelect, "Spend");

    const saveButton = await screen.findByText(/Save Widget/i);
    await user.click(saveButton);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/widgets"),
        expect.objectContaining({ method: "POST" })
      )
    );
    // Toast appears with success message
    await screen.findByText(/Widget saved successfully!/i);
  });

  it("edits an existing widget from library", async () => {
    const user = userEvent.setup();
    render(<ProDashboard />);

    const editButton = await screen.findByRole("button", { name: /^Edit$/i });
    await user.click(editButton);

    // editor should open with prefilled values
    const nameInput = await screen.findByPlaceholderText(
      /e.g., Q1 Spend Analysis/i
    );
    expect(nameInput).toHaveValue("Existing Widget");

    await user.clear(nameInput);
    await user.type(nameInput, "Renamed");
    const saveButton = await screen.findByText(/Save Widget/i);
    await user.click(saveButton);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/widgets/1"),
        expect.objectContaining({ method: "PUT" })
      )
    );
    // Toast appears with success message (component uses same message for create/update)
    await screen.findByText(/Widget saved successfully!/i);
  });

  it("deletes a widget from library and updates selection state", async () => {
    render(<ProDashboard defaultEditMode />);

    const deleteButton = await screen.findByText(/Delete/i);
    fireEvent.click(deleteButton);
    const confirmButton = await screen.findByText(/Confirm Delete/i);
    fireEvent.click(confirmButton);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/widgets/1"),
        expect.objectContaining({ method: "DELETE" })
      )
    );
  });
});
