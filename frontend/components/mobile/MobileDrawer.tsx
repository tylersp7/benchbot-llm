/**
 * Mobile Drawer Navigation
 *
 * Slide-in navigation drawer with:
 * - Quick actions at top
 * - Page navigation in middle
 * - User profile at bottom
 * - Swipe-to-close gesture support
 * - 48px touch targets for accessibility
 */

import React, { useCallback, useRef, useEffect, useState } from "react";
import { useUser, useOrganization } from "@clerk/nextjs";
import { useRouter } from "next/router";

interface MobileDrawerProps {
  /** Whether the drawer is open */
  isOpen: boolean;
  /** Callback to close the drawer */
  onClose: () => void;
  /** Quick action handlers */
  onOpenWidgetGallery?: () => void;
  onOpenCSVUpload?: () => void;
  onOpenIntegrations?: () => void;
  onRefresh?: () => void;
  onExport?: () => void;
}

/**
 * Quick Action Item
 */
interface QuickAction {
  id: string;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  color?: string;
}

/**
 * Navigation Item
 */
interface NavItem {
  id: string;
  icon: React.ReactNode;
  label: string;
  href: string;
  badge?: string;
}

/**
 * SVG Icons
 */
const icons = {
  close: (
    <svg
      className="h-6 w-6"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 18L18 6M6 6l12 12"
      />
    </svg>
  ),
  widgets: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
      />
    </svg>
  ),
  upload: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
      />
    </svg>
  ),
  integrations: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
      />
    </svg>
  ),
  refresh: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
      />
    </svg>
  ),
  export: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
      />
    </svg>
  ),
  home: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
      />
    </svg>
  ),
  sandbox: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"
      />
    </svg>
  ),
  reports: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
      />
    </svg>
  ),
  settings: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
      />
    </svg>
  ),
  admin: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
      />
    </svg>
  ),
  user: (
    <svg
      className="h-6 w-6"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17.982 18.725A7.488 7.488 0 0012 15.75a7.488 7.488 0 00-5.982 2.975m11.963 0a9 9 0 10-11.963 0m11.963 0A8.966 8.966 0 0112 21a8.966 8.966 0 01-5.982-2.275M15 9.75a3 3 0 11-6 0 3 3 0 016 0z"
      />
    </svg>
  ),
  signOut: (
    <svg
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"
      />
    </svg>
  ),
};

/**
 * Mobile Drawer Component
 */
export const MobileDrawer: React.FC<MobileDrawerProps> = ({
  isOpen,
  onClose,
  onOpenWidgetGallery,
  onOpenCSVUpload,
  onOpenIntegrations,
  onRefresh,
  onExport,
}) => {
  const router = useRouter();
  const { user } = useUser();
  const { organization } = useOrganization();
  const drawerRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number>(0);
  const touchCurrentX = useRef<number>(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Close drawer on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Touch handlers for swipe-to-close
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchCurrentX.current = e.touches[0].clientX;
    setIsDragging(true);
  }, []);

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!isDragging) return;
      touchCurrentX.current = e.touches[0].clientX;
      const diff = touchStartX.current - touchCurrentX.current;
      // Only allow dragging left (to close)
      if (diff > 0) {
        setDragOffset(Math.min(diff, 300)); // Cap at drawer width
      }
    },
    [isDragging]
  );

  const handleTouchEnd = useCallback(() => {
    setIsDragging(false);
    // If dragged more than 100px left, close the drawer
    if (dragOffset > 100) {
      onClose();
    }
    setDragOffset(0);
  }, [dragOffset, onClose]);

  // Quick actions configuration
  const quickActions: QuickAction[] = [
    {
      id: "widgets",
      icon: icons.widgets,
      label: "Widget Gallery",
      onClick: () => {
        onOpenWidgetGallery?.();
        onClose();
      },
      color: "bg-blue-100 text-blue-600",
    },
    {
      id: "upload",
      icon: icons.upload,
      label: "Upload CSV",
      onClick: () => {
        onOpenCSVUpload?.();
        onClose();
      },
      color: "bg-green-100 text-green-600",
    },
    {
      id: "integrations",
      icon: icons.integrations,
      label: "Connect",
      onClick: () => {
        onOpenIntegrations?.();
        onClose();
      },
      color: "bg-purple-100 text-purple-600",
    },
    {
      id: "refresh",
      icon: icons.refresh,
      label: "Refresh",
      onClick: () => {
        onRefresh?.();
        onClose();
      },
      color: "bg-orange-100 text-orange-600",
    },
  ];

  // Navigation items configuration
  const navItems: NavItem[] = [
    {
      id: "dashboard",
      icon: icons.home,
      label: "Dashboard",
      href: "/dashboard",
    },
    {
      id: "sandbox",
      icon: icons.sandbox,
      label: "Modeling Sandbox",
      href: "/pro/sandbox",
      badge: "Pro",
    },
    {
      id: "reports",
      icon: icons.reports,
      label: "Report Builder",
      href: "/pro/reports",
      badge: "Pro",
    },
    {
      id: "accuracy",
      icon: icons.reports,
      label: "Forecast Accuracy",
      href: organization ? `/org/${organization.id}/accuracy` : "/dashboard",
    },
    {
      id: "settings",
      icon: icons.settings,
      label: "Settings",
      href: "/settings",
    },
  ];

  // Handle navigation
  const handleNavigate = useCallback(
    (href: string) => {
      router.push(href);
      onClose();
    },
    [router, onClose]
  );

  // Handle sign out
  const handleSignOut = useCallback(() => {
    router.push("/sign-in");
    onClose();
  }, [router, onClose]);

  // Calculate drawer transform based on drag
  const drawerTransform = isOpen
    ? `translateX(-${dragOffset}px)`
    : "translateX(-100%)";

  return (
    <>
      {/* Backdrop overlay */}
      <div
        className={`fixed inset-0 z-[60] bg-black/50 transition-opacity duration-300 ease-out ${isOpen ? "opacity-100" : "pointer-events-none opacity-0"} `}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <nav
        ref={drawerRef}
        className={`fixed bottom-0 left-0 top-0 z-[70] w-[280px] max-w-[80vw] bg-white shadow-2xl transition-transform duration-300 ease-out ${isDragging ? "transition-none" : ""} `}
        style={{ transform: drawerTransform }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
      >
        <div className="flex h-full flex-col">
          {/* Header with close button */}
          <div
            className="flex h-mobile-header items-center justify-between border-b border-gray-100 px-4"
            style={{ paddingTop: "var(--safe-area-inset-top, 0px)" }}
          >
            <div className="flex items-center gap-3">
              {organization?.imageUrl ? (
                <img
                  src={organization.imageUrl}
                  alt={organization.name || "Organization"}
                  className="h-8 w-8 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-brand/10">
                  <span className="text-sm font-bold text-primary-brand">
                    {organization?.name?.[0] || "F"}
                  </span>
                </div>
              )}
              <span className="max-w-[160px] truncate font-semibold text-gray-900">
                {organization?.name || "FunnelLIFT"}
              </span>
            </div>
            <button
              onClick={onClose}
              className="-mr-2 flex min-h-touch min-w-touch items-center justify-center text-gray-500 active:text-gray-700"
              aria-label="Close menu"
            >
              {icons.close}
            </button>
          </div>

          {/* Quick Actions */}
          <div className="border-b border-gray-100 px-4 py-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
              Quick Actions
            </h3>
            <div className="grid grid-cols-4 gap-2">
              {quickActions.map(action => (
                <button
                  key={action.id}
                  onClick={action.onClick}
                  className="flex flex-col items-center gap-1.5 rounded-xl p-2 transition-colors active:bg-gray-100"
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full ${action.color}`}
                  >
                    {action.icon}
                  </div>
                  <span className="text-center text-[10px] font-medium leading-tight text-gray-600">
                    {action.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Navigation Links */}
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
              Navigation
            </h3>
            <div className="space-y-1">
              {navItems.map(item => {
                const isActive = router.pathname === item.href;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavigate(item.href)}
                    className={`flex min-h-touch-lg w-full items-center gap-3 rounded-xl px-3 text-left transition-colors ${
                      isActive
                        ? "bg-primary-brand/10 text-primary-brand"
                        : "text-gray-700 active:bg-gray-100"
                    } `}
                  >
                    <div
                      className={
                        isActive ? "text-primary-brand" : "text-gray-500"
                      }
                    >
                      {item.icon}
                    </div>
                    <span className="flex-1 font-medium">{item.label}</span>
                    {item.badge && (
                      <span className="rounded-full bg-primary-brand/10 px-2 py-0.5 text-[10px] font-semibold text-primary-brand">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Export Action */}
            <div className="mt-6">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
                Export
              </h3>
              <button
                onClick={() => {
                  onExport?.();
                  onClose();
                }}
                className="flex min-h-touch-lg w-full items-center gap-3 rounded-xl px-3 text-left text-gray-700 transition-colors active:bg-gray-100"
              >
                <div className="text-gray-500">{icons.export}</div>
                <span className="flex-1 font-medium">Export Report</span>
              </button>
            </div>
          </div>

          {/* User Profile Footer */}
          <div
            className="border-t border-gray-100 px-4 py-3"
            style={{
              paddingBottom: "calc(var(--safe-area-inset-bottom, 0px) + 12px)",
            }}
          >
            <div className="mb-3 flex items-center gap-3">
              {user?.imageUrl ? (
                <img
                  src={user.imageUrl}
                  alt={user.fullName || "User"}
                  className="h-10 w-10 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-500">
                  {icons.user}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-gray-900">
                  {user?.fullName ||
                    user?.primaryEmailAddress?.emailAddress ||
                    "User"}
                </p>
                <p className="truncate text-sm text-gray-500">
                  {user?.primaryEmailAddress?.emailAddress}
                </p>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="flex min-h-touch w-full items-center justify-center gap-2 rounded-xl border border-gray-200 text-gray-600 transition-colors active:bg-gray-50"
            >
              {icons.signOut}
              <span className="font-medium">Sign Out</span>
            </button>
          </div>
        </div>
      </nav>
    </>
  );
};

export default MobileDrawer;
