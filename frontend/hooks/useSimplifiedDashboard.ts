import { useState, useCallback, useEffect } from "react";
import type { SimplifiedDashboardData } from "../types/simplified-dashboard";
import type { DashboardConfig } from "@/lib/schemas/dashboard-config";
import { logErrorIfUnexpected } from "@/lib/errors";

export interface LlmStrategy {
  uiTone?: "plain" | "balanced" | "analyst";
  nextSteps?: string[];
  recommendedDataSources?: string[];
}

export interface UseSimplifiedDashboardResult {
  // Data
  dashboardConfig: DashboardConfig | null;
  simplifiedData: SimplifiedDashboardData | null;
  llmStrategy: LlmStrategy | null;
  // Loading/Error
  isLoading: boolean;
  error: string | null;
  // Actions
  fetchDashboardData: () => Promise<void>;
  fetchWidgetData: (widgetId: string) => Promise<void>;
  clearError: () => void;
}

interface ExtendedDashboardConfig extends DashboardConfig {
  selection?: string[];
  order?: string[];
  llmStrategy?: {
    provider?: string;
    model?: string;
    systemPrompt?: string;
    uiTone?: "plain" | "balanced" | "analyst";
    nextSteps?: string[];
    recommendedDataSources?: string[];
  };
}

export function useSimplifiedDashboard(
  onConfigLoaded?: (config: ExtendedDashboardConfig) => void
): UseSimplifiedDashboardResult {
  const [dashboardConfig, setDashboardConfig] =
    useState<DashboardConfig | null>(null);
  const [simplifiedData, setSimplifiedData] =
    useState<SimplifiedDashboardData | null>(null);
  const [llmStrategy, setLlmStrategy] = useState<LlmStrategy | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Fetch dashboard configuration
      const configResponse = await fetch("/api/dashboard/config");
      if (!configResponse.ok) {
        throw new Error("Failed to fetch dashboard configuration");
      }
      const configResult = await configResponse.json();
      const fetchedConfig = configResult.config as ExtendedDashboardConfig;
      setDashboardConfig(fetchedConfig);

      // Extract LLM strategy if available
      if (fetchedConfig?.llmStrategy) {
        setLlmStrategy({
          uiTone: fetchedConfig.llmStrategy.uiTone,
          nextSteps: fetchedConfig.llmStrategy.nextSteps,
          recommendedDataSources:
            fetchedConfig.llmStrategy.recommendedDataSources,
        });
      }

      // Notify parent of config load for widget management
      onConfigLoaded?.(fetchedConfig);

      // Fetch simplified data if in essentials mode
      if (fetchedConfig?.mode === "essentials") {
        const simplifiedDataResponse = await fetch(
          "/api/dashboard/simplified-data"
        );
        if (!simplifiedDataResponse.ok) {
          throw new Error("Failed to fetch simplified dashboard data");
        }
        const simplifiedDataResult = await simplifiedDataResponse.json();
        setSimplifiedData(simplifiedDataResult.data);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load dashboard";
      setError(message);
      // Suppress expected errors during new user sign-in (no org yet)
      logErrorIfUnexpected("[useSimplifiedDashboard] Dashboard fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [onConfigLoaded]);

  const fetchWidgetData = useCallback(async (widgetId: string) => {
    try {
      const response = await fetch("/api/dashboard/simplified-data");
      if (!response.ok) {
        throw new Error(`Failed to refresh widget: ${widgetId}`);
      }
      const json = await response.json();
      setSimplifiedData(json.data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to refresh widget";
      logErrorIfUnexpected(`[useSimplifiedDashboard] Widget refresh error (${widgetId}):`, err);
      throw err;
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Auto-fetch on mount
  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  return {
    dashboardConfig,
    simplifiedData,
    llmStrategy,
    isLoading,
    error,
    fetchDashboardData,
    fetchWidgetData,
    clearError,
  };
}
