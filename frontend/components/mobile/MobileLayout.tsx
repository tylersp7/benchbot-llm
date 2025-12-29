/**
 * Mobile Layout
 *
 * Shell component for mobile dashboard with:
 * - MobileHeader at top
 * - Scrollable content area
 * - BottomTabBar at bottom
 * - Safe area handling for notched devices
 */

import React, { useState, useCallback } from 'react';
import { MobileHeader } from './MobileHeader';
import { BottomTabBar, TabId } from './BottomTabBar';

interface MobileLayoutProps {
  /** Current active tab */
  activeTab: TabId;
  /** Callback when tab changes */
  onTabChange: (tab: TabId) => void;
  /** Number of unread alerts for badge */
  alertCount?: number;
  /** Title for the header (defaults to tab name) */
  headerTitle?: string;
  /** Optional back button handler */
  onBack?: () => void;
  /** Optional menu open handler (shows hamburger when provided) */
  onMenuOpen?: () => void;
  /** Optional right action for header */
  headerRightAction?: React.ReactNode;
  /** Content to render in the scrollable area */
  children: React.ReactNode;
  /** Additional class for content area */
  contentClassName?: string;
  /** Show organization logo in header */
  showLogo?: boolean;
}

/**
 * Default titles for each tab
 */
const TAB_TITLES: Record<TabId, string> = {
  dashboard: 'Dashboard',
  alerts: 'Alerts',
  insights: 'Insights',
  settings: 'Settings',
};

/**
 * Mobile Layout Component
 *
 * Provides the shell structure for mobile views:
 * - Fixed header with safe area padding
 * - Scrollable content with proper insets
 * - Fixed bottom tab bar with safe area padding
 */
export const MobileLayout: React.FC<MobileLayoutProps> = ({
  activeTab,
  onTabChange,
  alertCount = 0,
  headerTitle,
  onBack,
  onMenuOpen,
  headerRightAction,
  children,
  contentClassName = '',
  showLogo = true,
}) => {
  // Use provided title or default to tab name
  const title = headerTitle ?? TAB_TITLES[activeTab];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Fixed header */}
      <MobileHeader
        title={title}
        onBack={onBack}
        onMenuOpen={onMenuOpen}
        rightAction={headerRightAction}
        showLogo={showLogo}
      />

      {/* Scrollable content area */}
      <main
        className={`
          overflow-y-auto overflow-x-hidden
          no-overscroll scroll-smooth-ios
          ${contentClassName}
        `}
        style={{
          // Account for header (48px) + safe area top
          paddingTop: 'calc(var(--mobile-header-height, 48px) + var(--safe-area-inset-top, 0px))',
          // Account for tab bar (64px) + safe area bottom + extra padding
          paddingBottom: 'calc(var(--tab-bar-height, 64px) + var(--safe-area-inset-bottom, 0px) + 16px)',
          // Minimum height to fill viewport
          minHeight: '100vh',
        }}
      >
        {/* Content wrapper with horizontal padding */}
        <div className="px-4 py-4">
          {children}
        </div>
      </main>

      {/* Fixed bottom tab bar */}
      <BottomTabBar
        activeTab={activeTab}
        onTabChange={onTabChange}
        alertCount={alertCount}
      />
    </div>
  );
};

/**
 * Hook to manage mobile layout state
 * Provides tab state and navigation helpers
 */
export function useMobileLayout(initialTab: TabId = 'dashboard') {
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [navigationStack, setNavigationStack] = useState<string[]>([]);

  const navigateToTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setNavigationStack([]); // Clear navigation stack when changing tabs
  }, []);

  const pushNavigation = useCallback((screen: string) => {
    setNavigationStack((prev) => [...prev, screen]);
  }, []);

  const popNavigation = useCallback(() => {
    setNavigationStack((prev) => prev.slice(0, -1));
  }, []);

  const canGoBack = navigationStack.length > 0;

  return {
    activeTab,
    setActiveTab: navigateToTab,
    navigationStack,
    pushNavigation,
    popNavigation,
    canGoBack,
    currentScreen: navigationStack[navigationStack.length - 1] ?? null,
  };
}

export default MobileLayout;
