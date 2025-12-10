export type PlanTier = 'essentials' | 'pro' | 'enterprise';

export interface FeatureFlags {
  showDetailedMetrics: boolean;
  enableMultiOrg: boolean;
  exposeFilters: boolean;
  enableAdvancedForecasting: boolean;
  enableAnalystNotes: boolean;
  enableCustomWidgets: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
  showDetailedMetrics: false,
  enableMultiOrg: false,
  exposeFilters: false,
  enableAdvancedForecasting: false,
  enableAnalystNotes: false,
  enableCustomWidgets: false,
};

export const getFeatureFlags = (planTier: PlanTier | string | null): FeatureFlags => {
  const tier = (planTier || 'essentials') as PlanTier;

  switch (tier) {
    case 'pro':
    case 'enterprise':
      return {
        showDetailedMetrics: true,
        enableMultiOrg: true,
        exposeFilters: true,
        enableAdvancedForecasting: true,
        enableAnalystNotes: true,
        enableCustomWidgets: true,
      };
    case 'essentials':
    default:
      return {
        ...DEFAULT_FLAGS,
        enableAnalystNotes: true, // Essentials gets simplified analyst notes
      };
  }
};

export const useFeatureFlags = (planTier: PlanTier | string | null) => {
  return getFeatureFlags(planTier);
};
