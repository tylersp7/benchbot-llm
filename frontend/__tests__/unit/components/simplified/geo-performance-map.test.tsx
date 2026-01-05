/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { GeoPerformanceMap } from "../../../../components/simplified/GeoPerformanceMap";
import { track } from "../../../../lib/analytics";

// Mock analytics
jest.mock("../../../../lib/analytics", () => ({
  track: jest.fn(),
}));

describe("GeoPerformanceMap", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockData = [
    {
      code: "CA",
      name: "California",
      leads: 245,
      spend: 4500,
      costPerLead: 18.37,
      roas: 2.78,
      conversions: 245,
    },
    {
      code: "TX",
      name: "Texas",
      leads: 189,
      spend: 3200,
      costPerLead: 16.93,
      roas: 3.06,
      conversions: 189,
    },
    {
      code: "FL",
      name: "Florida",
      leads: 156,
      spend: 2800,
      costPerLead: 17.95,
      roas: 2.57,
      conversions: 156,
    },
    {
      code: "NY",
      name: "New York",
      leads: 134,
      spend: 3100,
      costPerLead: 23.13,
      roas: 2.74,
      conversions: 134,
    },
    {
      code: "IL",
      name: "Illinois",
      leads: 98,
      spend: 1800,
      costPerLead: 18.37,
      roas: 2.89,
      conversions: 98,
    },
  ];

  it("renders map with title", () => {
    render(<GeoPerformanceMap data={mockData} metric="leads" />);

    expect(screen.getByText("Geographic Performance")).toBeInTheDocument();
  });

  it("renders custom title", () => {
    render(
      <GeoPerformanceMap
        data={mockData}
        metric="leads"
        title="Regional Performance"
      />
    );

    expect(screen.getByText("Regional Performance")).toBeInTheDocument();
  });

  it("displays metric label", () => {
    render(<GeoPerformanceMap data={mockData} metric="leads" />);

    // "Leads" appears multiple times (in header and table), check that it exists
    expect(screen.getAllByText("Leads").length).toBeGreaterThan(0);
  });

  it("tracks map view on mount", async () => {
    render(<GeoPerformanceMap data={mockData} metric="leads" />);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith("geo_map_viewed", {
        regionCount: 5,
        metric: "leads",
      });
    });
  });

  it("renders data table with top regions", () => {
    render(<GeoPerformanceMap data={mockData} metric="leads" />);

    expect(screen.getByText("California")).toBeInTheDocument();
    expect(screen.getByText("Texas")).toBeInTheDocument();
    expect(screen.getByText("Florida")).toBeInTheDocument();
  });

  it('shows "Top Regions" heading', () => {
    render(<GeoPerformanceMap data={mockData} metric="leads" />);

    expect(screen.getByText(/Top Regions by/)).toBeInTheDocument();
  });

  it("renders legend with color indicators", () => {
    render(<GeoPerformanceMap data={mockData} metric="leads" />);

    expect(screen.getByText("Best")).toBeInTheDocument();
    expect(screen.getByText("Average")).toBeInTheDocument();
    expect(screen.getByText("Needs work")).toBeInTheDocument();
  });

  it("handles empty data gracefully", () => {
    render(<GeoPerformanceMap data={[]} metric="leads" />);

    expect(screen.getByText("Geographic Performance")).toBeInTheDocument();
    // Should still render the map structure (SVG with aria-label)
    expect(
      screen.getByLabelText(/US Geographic Performance Map/i)
    ).toBeInTheDocument();
  });

  it("tracks region clicks", async () => {
    const onRegionClick = jest.fn();
    render(
      <GeoPerformanceMap
        data={mockData}
        metric="leads"
        onRegionClick={onRegionClick}
      />
    );

    // Click on California in the table
    const californiaRow = screen.getByText("California").closest("tr");
    if (californiaRow) {
      fireEvent.click(californiaRow);
    }

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "geo_region_clicked",
        expect.objectContaining({
          regionCode: "CA",
          regionName: "California",
          metric: "leads",
        })
      );
    });
  });

  it("calls onRegionClick callback when region is clicked", async () => {
    const onRegionClick = jest.fn();
    render(
      <GeoPerformanceMap
        data={mockData}
        metric="leads"
        onRegionClick={onRegionClick}
      />
    );

    const californiaRow = screen.getByText("California").closest("tr");
    if (californiaRow) {
      fireEvent.click(californiaRow);
    }

    await waitFor(() => {
      expect(onRegionClick).toHaveBeenCalledWith(
        expect.objectContaining({
          code: "CA",
          name: "California",
        })
      );
    });
  });

  it("shows selected region details", async () => {
    render(<GeoPerformanceMap data={mockData} metric="leads" />);

    const californiaRow = screen.getByText("California").closest("tr");
    if (californiaRow) {
      fireEvent.click(californiaRow);
    }

    await waitFor(() => {
      expect(screen.getByText("California Details")).toBeInTheDocument();
    });
  });

  it("sorts data correctly for costPerLead metric", () => {
    render(<GeoPerformanceMap data={mockData} metric="costPerLead" />);

    // For costPerLead, lower is better, so Texas should be first
    const rows = screen.getAllByRole("row");
    // First row is header, second row should be Texas (lowest costPerLead)
    expect(rows[1]).toHaveTextContent("Texas");
  });

  it("sorts data correctly for leads metric", () => {
    render(<GeoPerformanceMap data={mockData} metric="leads" />);

    // For leads, higher is better, so California should be first
    const rows = screen.getAllByRole("row");
    expect(rows[1]).toHaveTextContent("California");
  });
});
