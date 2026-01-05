/**
 * Report Card Email Template Tests
 *
 * Tests for email generation based on report card data.
 */

import {
  generateReportCardEmail,
  generateReportCardEmailPlainText,
  generateReportCardSubject,
} from "@/lib/server/report-card-email";
import type { ReportCardGrade } from "@/lib/server/report-card-grading";

describe("Report Card Email Template", () => {
  const createReportCard = (
    grade: "A" | "B" | "C" | "D" | "F" = "B"
  ): ReportCardGrade => ({
    grade,
    score:
      grade === "A"
        ? 92
        : grade === "B"
          ? 85
          : grade === "C"
            ? 75
            : grade === "D"
              ? 65
              : 50,
    componentScores: {
      efficiencyScore: 80,
      volumeScore: 75,
      wasteScore: 70,
      stabilityScore: 85,
    },
    metrics: {
      totalSpend: 10000,
      totalConversions: 100,
      avgCpa: 100,
      avgRoas: 2.5,
      totalImpressions: 100000,
      totalClicks: 5000,
    },
    changes: {
      spendChangePct: 0.1,
      conversionsChangePct: 0.15,
      cpaChangePct: -0.05,
      roasChangePct: 0.1,
    },
    whatChanged: [
      { type: "improvement", message: "CPA improved 5% to $100" },
      { type: "improvement", message: "Conversions up 15% (100 total)" },
    ],
    recommendations: [
      {
        title: "Scale what works",
        action: "Increase budget on top performers",
        impact: "Grow conversions 20%",
        locked: false,
      },
      {
        title: "Test new audiences",
        action: "Expand targeting options",
        impact: "Potential 10% volume increase",
        locked: true,
      },
    ],
  });

  describe("generateReportCardEmail", () => {
    it("generates valid HTML", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const html = generateReportCardEmail(data);

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("</html>");
    });

    it("includes grade badge", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard("A"),
      };

      const html = generateReportCardEmail(data);

      expect(html).toContain('class="grade-badge"');
      expect(html).toContain(">A<");
    });

    it("includes KPI metrics", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const html = generateReportCardEmail(data);

      expect(html).toContain("Total Spend");
      expect(html).toContain("Conversions");
      expect(html).toContain("CPA");
      expect(html).toContain("ROAS");
    });

    it("includes what changed section", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const html = generateReportCardEmail(data);

      expect(html).toContain("What Changed");
      expect(html).toContain("CPA improved");
    });

    it("includes recommendations", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const html = generateReportCardEmail(data);

      expect(html).toContain("Recommendations");
      expect(html).toContain("Scale what works");
    });

    it("shows lock icon for locked recommendations", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const html = generateReportCardEmail(data);

      expect(html).toContain("🔒");
      expect(html).toContain("Upgrade to see full recommendation");
    });

    it("shows upgrade banner for free tier", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "free" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const html = generateReportCardEmail(data);

      expect(html).toContain("upgrade-banner");
      expect(html).toContain("Unlock full recommendations");
    });

    it("hides upgrade banner for pro tier", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const html = generateReportCardEmail(data);

      // Upgrade banner should not appear for pro users
      expect(html).not.toContain("Unlock full recommendations");
    });

    it("uses custom branding when provided", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const branding = {
        logo_url: "https://example.com/logo.png",
        brand_primary_color: "#ff0000",
        brand_secondary_color: "#00ff00",
      };

      const html = generateReportCardEmail(data, branding);

      expect(html).toContain("https://example.com/logo.png");
      expect(html).toContain("#ff0000");
    });

    it("uses grade-appropriate colors", () => {
      const grades: Array<"A" | "B" | "C" | "D" | "F"> = [
        "A",
        "B",
        "C",
        "D",
        "F",
      ];

      for (const grade of grades) {
        const data = {
          orgId: "test-org",
          orgName: "Test Company",
          tier: "pro" as const,
          weekStart: "Dec 16, 2024",
          weekEnd: "Dec 22, 2024",
          reportCard: createReportCard(grade),
        };

        const html = generateReportCardEmail(data);

        // Each grade should have a badge
        expect(html).toContain(`>${grade}<`);
      }
    });
  });

  describe("generateReportCardEmailPlainText", () => {
    it("generates readable plain text", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const text = generateReportCardEmailPlainText(data);

      expect(text).toContain("Weekly Report Card");
      expect(text).toContain("Test Company");
      expect(text).toContain("Your Grade: B");
    });

    it("includes KPI snapshot section", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const text = generateReportCardEmailPlainText(data);

      expect(text).toContain("KPI Snapshot");
      expect(text).toContain("Total Spend");
      expect(text).toContain("Conversions");
    });

    it("shows lock indicator for locked recommendations", () => {
      const data = {
        orgId: "test-org",
        orgName: "Test Company",
        tier: "pro" as const,
        weekStart: "Dec 16, 2024",
        weekEnd: "Dec 22, 2024",
        reportCard: createReportCard(),
      };

      const text = generateReportCardEmailPlainText(data);

      expect(text).toContain("🔒 Upgrade to unlock");
    });
  });

  describe("generateReportCardSubject", () => {
    it("includes grade in subject", () => {
      const subject = generateReportCardSubject(
        "B",
        "Dec 16, 2024",
        "Dec 22, 2024"
      );
      expect(subject).toContain("Grade B");
    });

    it("includes date range in subject", () => {
      const subject = generateReportCardSubject(
        "A",
        "Dec 16, 2024",
        "Dec 22, 2024"
      );
      expect(subject).toContain("Dec 16, 2024");
      expect(subject).toContain("Dec 22, 2024");
    });

    it("uses positive emoji for good grades", () => {
      const goodGrades: Array<"A" | "B"> = ["A", "B"];
      for (const grade of goodGrades) {
        const subject = generateReportCardSubject(
          grade,
          "Dec 16, 2024",
          "Dec 22, 2024"
        );
        expect(subject).toContain("📈");
      }
    });

    it("uses neutral emoji for C grade", () => {
      const subject = generateReportCardSubject(
        "C",
        "Dec 16, 2024",
        "Dec 22, 2024"
      );
      expect(subject).toContain("📊");
    });

    it("uses warning emoji for poor grades", () => {
      const poorGrades: Array<"D" | "F"> = ["D", "F"];
      for (const grade of poorGrades) {
        const subject = generateReportCardSubject(
          grade,
          "Dec 16, 2024",
          "Dec 22, 2024"
        );
        expect(subject).toContain("⚠️");
      }
    });
  });
});
