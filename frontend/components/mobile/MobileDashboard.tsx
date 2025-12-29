/**
 * Mobile Dashboard
 *
 * Complete mobile dashboard experience with bottom tab navigation.
 * This component wraps MobileLayout and tab views.
 */

import React, { useState, useCallback } from 'react';
import { MobileLayout, useMobileLayout, MobileDrawer } from './index';
import { DashboardView } from './views/DashboardView';
import { AlertsView } from './views/AlertsView';
import { InsightsView } from './views/InsightsView';
import { SettingsView } from './views/SettingsView';
import type { SimplifiedDashboardData } from '../../types/simplified-dashboard';

interface MobileDashboardProps {
  data: SimplifiedDashboardData | null;
  isLoading: boolean;
  onOpenIntegrations: () => void;
  onOpenCSVUpload: () => void;
  onOpenWidgetGallery: () => void;
  onRefresh?: () => void;
  onExport?: () => void;
}

/**
 * Mobile Dashboard Component
 *
 * Renders the full mobile experience with:
 * - Bottom tab navigation (4 tabs)
 * - Tab-specific content views
 * - Alert badge on Alerts tab
 */
export const MobileDashboard: React.FC<MobileDashboardProps> = ({
  data,
  isLoading,
  onOpenIntegrations,
  onOpenCSVUpload,
  onOpenWidgetGallery,
  onRefresh,
  onExport,
}) => {
  const { activeTab, setActiveTab } = useMobileLayout('dashboard');
  const [alertCount, setAlertCount] = useState(0);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const handleAlertCountChange = useCallback((count: number) => {
    setAlertCount(count);
  }, []);

  const handleOpenDrawer = useCallback(() => {
    setIsDrawerOpen(true);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setIsDrawerOpen(false);
  }, []);

  /**
   * Render the content for the active tab
   */
  const renderTabContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return (
          <DashboardView
            data={data}
            isLoading={isLoading}
            onRefresh={onRefresh}
          />
        );
      case 'alerts':
        return (
          <AlertsView
            onAlertCountChange={handleAlertCountChange}
          />
        );
      case 'insights':
        return (
          <InsightsView
            data={data}
            isLoading={isLoading}
          />
        );
      case 'settings':
        return (
          <SettingsView
            onOpenIntegrations={onOpenIntegrations}
            onOpenCSVUpload={onOpenCSVUpload}
            onOpenWidgetGallery={onOpenWidgetGallery}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <MobileLayout
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alertCount={alertCount}
        onMenuOpen={handleOpenDrawer}
      >
        {renderTabContent()}
      </MobileLayout>

      <MobileDrawer
        isOpen={isDrawerOpen}
        onClose={handleCloseDrawer}
        onOpenWidgetGallery={onOpenWidgetGallery}
        onOpenCSVUpload={onOpenCSVUpload}
        onOpenIntegrations={onOpenIntegrations}
        onRefresh={onRefresh}
        onExport={onExport}
      />
    </>
  );
};

export default MobileDashboard;
