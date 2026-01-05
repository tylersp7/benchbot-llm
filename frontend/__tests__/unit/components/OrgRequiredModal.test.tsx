/**
 * Unit Tests for OrgRequiredModal Component
 *
 * Tests the organization creation prompt modal that appears when users
 * haven't created or selected an organization.
 */

import React from "react";
import { render, screen } from "@testing-library/react";
import OrgRequiredModal from "../../../components/OrgRequiredModal";

// Mock Clerk's CreateOrganization component and hooks
jest.mock("@clerk/nextjs", () => ({
  CreateOrganization: jest.fn(({ skipInvitationScreen, appearance }) => (
    <div data-testid="clerk-create-org">
      <div data-testid="skip-invitation">{String(skipInvitationScreen)}</div>
      <div data-testid="appearance">{JSON.stringify(appearance)}</div>
    </div>
  )),
  useOrganization: jest.fn(() => ({
    organization: null,
  })),
  useOrganizationList: jest.fn(() => ({
    userInvitations: { data: [] },
    setActive: jest.fn(),
    isLoaded: true,
  })),
}));

describe("OrgRequiredModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Visibility", () => {
    it("should not render when isOpen is false", () => {
      const { container } = render(<OrgRequiredModal isOpen={false} />);
      expect(container.firstChild).toBeNull();
    });

    it("should render when isOpen is true", () => {
      render(<OrgRequiredModal isOpen={true} />);
      expect(screen.getByText(/Create Your Organization/i)).toBeInTheDocument();
    });
  });

  describe("Content", () => {
    beforeEach(() => {
      render(<OrgRequiredModal isOpen={true} />);
    });

    it("should display the header emoji", () => {
      expect(screen.getByText("🏢")).toBeInTheDocument();
    });

    it("should display the main heading", () => {
      expect(screen.getByText(/Create Your Organization/i)).toBeInTheDocument();
    });

    it("should display explanatory text", () => {
      expect(
        screen.getByText(
          /FunnelLIFT AI requires an organization to manage your reports and data/i
        )
      ).toBeInTheDocument();
    });

    it("should display educational footer about data security", () => {
      expect(
        screen.getByText(
          /Your organization keeps your data secure and separate/i
        )
      ).toBeInTheDocument();
    });

    it("should display team management information", () => {
      expect(
        screen.getByText(/You can add team members and manage permissions/i)
      ).toBeInTheDocument();
    });
  });

  describe("Clerk Integration", () => {
    it("should render Clerk CreateOrganization component", () => {
      render(<OrgRequiredModal isOpen={true} />);
      expect(screen.getByTestId("clerk-create-org")).toBeInTheDocument();
    });

    it("should skip invitation screen (skipInvitationScreen=true)", () => {
      render(<OrgRequiredModal isOpen={true} />);
      const skipElement = screen.getByTestId("skip-invitation");
      expect(skipElement).toHaveTextContent("true");
    });

    it("should pass custom appearance configuration", () => {
      render(<OrgRequiredModal isOpen={true} />);
      const appearanceElement = screen.getByTestId("appearance");
      const appearance = JSON.parse(appearanceElement.textContent || "{}");

      expect(appearance.elements).toBeDefined();
      expect(appearance.elements.rootBox).toBe("w-full");
      expect(appearance.elements.card).toBe("shadow-none border-0");
      expect(appearance.elements.headerTitle).toBe("hidden");
      expect(appearance.elements.headerSubtitle).toBe("hidden");
    });
  });

  describe("Callbacks", () => {
    it("should call onOrgCreated when organization becomes available", () => {
      const { useOrganization } = require("@clerk/nextjs");
      const onOrgCreated = jest.fn();

      // Initially no org
      useOrganization.mockReturnValue({ organization: null });
      const { rerender } = render(
        <OrgRequiredModal isOpen={true} onOrgCreated={onOrgCreated} />
      );
      expect(onOrgCreated).not.toHaveBeenCalled();

      // Org becomes available (simulating user creating org)
      useOrganization.mockReturnValue({
        organization: { id: "org_123", name: "Test Org" },
      });
      rerender(<OrgRequiredModal isOpen={true} onOrgCreated={onOrgCreated} />);

      // Should trigger callback
      expect(onOrgCreated).toHaveBeenCalledTimes(1);
    });

    it("should handle missing onOrgCreated callback gracefully", () => {
      // Should not throw when onOrgCreated is not provided
      expect(() => {
        render(<OrgRequiredModal isOpen={true} />);
      }).not.toThrow();
    });
  });

  describe("Modal Behavior", () => {
    it("should have backdrop overlay with blur effect", () => {
      const { container } = render(<OrgRequiredModal isOpen={true} />);
      const backdrop = container.querySelector(
        ".bg-black.bg-opacity-50.backdrop-blur-sm"
      );
      expect(backdrop).toBeInTheDocument();
    });

    it("should have high z-index for overlay", () => {
      const { container } = render(<OrgRequiredModal isOpen={true} />);
      const overlay = container.querySelector(".z-50");
      expect(overlay).toBeInTheDocument();
    });

    it("should center modal content", () => {
      const { container } = render(<OrgRequiredModal isOpen={true} />);
      const overlay = container.querySelector(
        ".flex.items-center.justify-center"
      );
      expect(overlay).toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    beforeEach(() => {
      render(<OrgRequiredModal isOpen={true} />);
    });

    it("should have semantic HTML structure", () => {
      // Check for proper heading hierarchy
      const heading = screen.getByRole("heading", {
        name: /Create Your Organization/i,
      });
      expect(heading).toBeInTheDocument();
    });

    it("should provide clear instructional text", () => {
      const instruction = screen.getByText(
        /FunnelLIFT AI requires an organization/i
      );
      expect(instruction).toBeInTheDocument();
    });
  });

  describe("Styling", () => {
    it("should apply white background to modal card", () => {
      const { container } = render(<OrgRequiredModal isOpen={true} />);
      const card = container.querySelector(".bg-white");
      expect(card).toBeInTheDocument();
    });

    it("should apply shadow to modal card", () => {
      const { container } = render(<OrgRequiredModal isOpen={true} />);
      const card = container.querySelector(".shadow-2xl");
      expect(card).toBeInTheDocument();
    });

    it("should be responsive with max-width", () => {
      const { container } = render(<OrgRequiredModal isOpen={true} />);
      const card = container.querySelector(".max-w-2xl");
      expect(card).toBeInTheDocument();
    });
  });
});
