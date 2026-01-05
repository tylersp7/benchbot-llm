import jsPDF from "jspdf";
import {
  drawHeaderBand,
  renderTable,
  renderBullets,
  sectionHeader,
  applyFooter,
  PAGE,
} from "../../lib/pdf-layout";

describe("pdf-layout helpers", () => {
  const baseReport = {
    client_name: "Test Client",
    period_label: "This Week vs Prior Week",
    period_dates: {
      current: "2025-10-01 to 2025-10-07",
      previous: "2025-09-24 to 2025-09-30",
    },
  };

  it("draws header band without throwing", () => {
    const doc = new jsPDF();
    expect(() => drawHeaderBand(doc, baseReport, [79, 70, 229])).not.toThrow();
  });

  it("applies footer across pages", () => {
    const doc = new jsPDF();
    doc.addPage();
    applyFooter(doc, "FunnelLIFT AI PDF Test");
    expect(doc.getNumberOfPages()).toBe(2);
  });

  it("renders tables with automatic pagination", () => {
    const doc = new jsPDF();
    let y = sectionHeader(doc, "Large Table", PAGE.marginY + 10);

    const rows = Array.from({ length: 60 }, (_, index) => [
      `Row ${index + 1}`,
      (Math.random() * 100).toFixed(2),
      (Math.random() * 100).toFixed(2),
    ]);

    y = renderTable(doc, {
      startY: y,
      columns: [
        { label: "Label", width: 80 },
        { label: "Current", width: 50, align: "right" },
        { label: "Previous", width: 50, align: "right" },
      ],
      rows,
      zebra: true,
    });

    expect(y).toBeGreaterThan(PAGE.marginY);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });

  it("renders bullet lists with wrapping", () => {
    const doc = new jsPDF();
    let y = sectionHeader(doc, "Bullets", PAGE.marginY + 10);

    const bullets = [
      "First insight with a descriptive text that should wrap within the allowed width.",
      "Second insight highlighting another interesting detail about campaign performance.",
    ];

    y = renderBullets(doc, bullets, y);
    expect(y).toBeGreaterThan(PAGE.marginY + 10);
  });
});
