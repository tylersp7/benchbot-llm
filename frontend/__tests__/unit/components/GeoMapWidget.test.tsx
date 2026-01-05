import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { GeoMapWidget } from "../../../components/GeoMapWidget";

// Mock dynamic import
jest.mock("next/dynamic", () => () => () => <div data-testid="map" />);

jest.spyOn(global, "fetch").mockImplementation(
  () =>
    Promise.resolve({
      ok: true,
      json: async () => ({ geoMetrics: [], overlays: [] }),
    }) as any
);

describe("GeoMapWidget", () => {
  afterEach(() => {
    (fetch as jest.Mock).mockClear();
  });

  it("renders empty state when no metrics", async () => {
    render(
      <GeoMapWidget
        mode="pro"
        geoType="state"
        category="census_income"
        resolution="state"
      />
    );

    expect(
      await screen.findByText(/No geo metrics available yet/)
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalled();
  });

  it("changes metric selector", async () => {
    render(<GeoMapWidget mode="pro" />);

    const select = await screen.findByRole("combobox");
    fireEvent.change(select, { target: { value: "conversions" } });

    // ensure fetch called again with updated metric param
    expect(
      (fetch as jest.Mock).mock.calls.some(call =>
        String(call[0]).includes("metric=conversions")
      )
    ).toBe(true);
  });
});
