/**
 * Mobile PDF Layout Tests
 *
 * Tests for the mobile-optimized PDF layout functions.
 */

import jsPDF from "jspdf";
import {
  MOBILE_PAGE,
  MOBILE_COLORS,
  MOBILE_FONTS,
  MOBILE_BACKGROUNDS,
  setMobileFont,
  mobileAddPageIfNeeded,
  mobileSectionHeader,
  renderMobileCallout,
  renderMobileKpiTable,
  drawMobileDivider,
  MobileKpiRow,
} from "../../../lib/pdf-layout-mobile";

describe("Mobile PDF Layout Constants", () => {
  it("should have A5 page dimensions", () => {
    expect(MOBILE_PAGE.width).toBe(148);
    expect(MOBILE_PAGE.height).toBe(210);
  });

  it("should have narrower margins than desktop", () => {
    expect(MOBILE_PAGE.marginX).toBeLessThan(20);
    expect(MOBILE_PAGE.marginY).toBeLessThan(20);
  });

  it("should have smaller fonts than desktop", () => {
    expect(MOBILE_FONTS.h1).toBeLessThan(24);
    expect(MOBILE_FONTS.body).toBeLessThan(11);
    expect(MOBILE_FONTS.small).toBeLessThan(9);
  });

  it("should have consistent color definitions", () => {
    expect(MOBILE_COLORS.primary).toHaveLength(3);
    expect(MOBILE_COLORS.text).toHaveLength(3);
    expect(MOBILE_COLORS.good).toHaveLength(3);
    expect(MOBILE_COLORS.bad).toHaveLength(3);
  });

  it("should have background color definitions", () => {
    expect(MOBILE_BACKGROUNDS.info).toHaveLength(3);
    expect(MOBILE_BACKGROUNDS.neutral).toHaveLength(3);
    expect(MOBILE_BACKGROUNDS.accent).toHaveLength(3);
  });
});

describe("setMobileFont", () => {
  it("should set font and size on document", () => {
    const doc = new jsPDF();
    const setFontSpy = jest.spyOn(doc, "setFont");
    const setFontSizeSpy = jest.spyOn(doc, "setFontSize");

    setMobileFont(doc, MOBILE_FONTS.body, "normal");

    expect(setFontSpy).toHaveBeenCalledWith("NotoSans", "normal");
    expect(setFontSizeSpy).toHaveBeenCalledWith(MOBILE_FONTS.body);
  });

  it("should support bold weight", () => {
    const doc = new jsPDF();
    const setFontSpy = jest.spyOn(doc, "setFont");

    setMobileFont(doc, MOBILE_FONTS.h1, "bold");

    expect(setFontSpy).toHaveBeenCalledWith("NotoSans", "bold");
  });
});

describe("mobileAddPageIfNeeded", () => {
  it("should return same y if content fits", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const result = mobileAddPageIfNeeded(doc, 50, 20);

    expect(result).toBe(50);
  });

  it("should add page and return marginY if content does not fit", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });
    const addPageSpy = jest.spyOn(doc, "addPage");

    // Y position near bottom of page, needs 50mm which won't fit
    const result = mobileAddPageIfNeeded(doc, 190, 50);

    expect(addPageSpy).toHaveBeenCalled();
    expect(result).toBe(MOBILE_PAGE.marginY);
  });
});

describe("mobileSectionHeader", () => {
  it("should return updated y position", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const newY = mobileSectionHeader(doc, "Test Section", 50);

    expect(newY).toBeGreaterThan(50);
  });

  it("should return higher y with subtitle", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const yWithoutSubtitle = mobileSectionHeader(doc, "Test", 50);

    const doc2 = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });
    const yWithSubtitle = mobileSectionHeader(doc2, "Test", 50, {
      subtitle: "Subtitle text",
    });

    expect(yWithSubtitle).toBeGreaterThan(yWithoutSubtitle);
  });
});

describe("renderMobileCallout", () => {
  it("should return y position after callout", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const newY = renderMobileCallout(doc, 50, {
      title: "Test Callout",
      body: "This is some body text",
    });

    expect(newY).toBeGreaterThan(50);
  });

  it("should handle callout with bullets", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const newY = renderMobileCallout(doc, 50, {
      title: "Test Callout",
      bullets: ["Bullet 1", "Bullet 2", "Bullet 3"],
    });

    expect(newY).toBeGreaterThan(50);
  });

  it("should handle callout with icon", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const newY = renderMobileCallout(doc, 50, {
      title: "Test Callout",
      icon: "!",
    });

    expect(newY).toBeGreaterThan(50);
  });
});

describe("renderMobileKpiTable", () => {
  it("should return same y for empty rows", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const result = renderMobileKpiTable(doc, [], 50);

    expect(result).toBe(50);
  });

  it("should render table with rows", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const rows: MobileKpiRow[] = [
      {
        metric: "Spend",
        current: "$1,000",
        change: "+5%",
        changeValue: 0.05,
        trend: "up",
      },
      {
        metric: "Clicks",
        current: "500",
        change: "-2%",
        changeValue: -0.02,
        trend: "down",
      },
      {
        metric: "CTR",
        current: "2.5%",
        change: "0%",
        changeValue: 0,
        trend: "flat",
      },
    ];

    const newY = renderMobileKpiTable(doc, rows, 50);

    expect(newY).toBeGreaterThan(50);
  });

  it("should handle null change values", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const rows: MobileKpiRow[] = [
      {
        metric: "CPL",
        current: "N/A",
        change: "-",
        changeValue: null,
        trend: "flat",
      },
    ];

    const newY = renderMobileKpiTable(doc, rows, 50);

    expect(newY).toBeGreaterThan(50);
  });
});

describe("drawMobileDivider", () => {
  it("should return y position after divider", () => {
    const doc = new jsPDF({
      format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    });

    const newY = drawMobileDivider(doc, 50);

    expect(newY).toBe(53); // y + 3
  });
});

describe("Mobile vs Desktop Layout Comparison", () => {
  it("should have more content width on mobile due to smaller margins", () => {
    // Desktop: 210 - 20*2 = 170mm content width
    // Mobile: 148 - 10*2 = 128mm content width (relative to page size, more % of page)
    const desktopContentWidthPercent = (210 - 20 * 2) / 210;
    const mobileContentWidthPercent =
      (MOBILE_PAGE.width - MOBILE_PAGE.marginX * 2) / MOBILE_PAGE.width;

    expect(mobileContentWidthPercent).toBeGreaterThan(
      desktopContentWidthPercent
    );
  });

  it("should have proportionally smaller fonts for mobile", () => {
    // Body font should be roughly proportional to page width
    const desktopBodyToWidth = 11 / 210;
    const mobileBodyToWidth = MOBILE_FONTS.body / MOBILE_PAGE.width;

    // Mobile should have similar or slightly higher ratio for readability
    expect(mobileBodyToWidth).toBeGreaterThanOrEqual(desktopBodyToWidth * 0.8);
  });
});
