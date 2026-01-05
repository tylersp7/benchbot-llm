/**
 * useBrandSettings Hook
 *
 * Fetches organization branding settings (logo, colors) with caching.
 * Uses Clerk's useOrganization for org context.
 */

import { useState, useEffect, useCallback } from "react";
import { useOrganization } from "@clerk/nextjs";

export interface BrandSettings {
  logo_url: string | null;
  brand_primary_color: string | null;
  brand_secondary_color: string | null;
}

interface UseBrandSettingsResult {
  settings: BrandSettings;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

// Default brand settings when none configured
const DEFAULT_SETTINGS: BrandSettings = {
  logo_url: null,
  brand_primary_color: null,
  brand_secondary_color: null,
};

// Simple in-memory cache to avoid refetching on every render
const cache: Map<string, { settings: BrandSettings; timestamp: number }> =
  new Map();
const CACHE_TTL_MS = 60000; // 1 minute

/**
 * Hook to fetch and cache organization branding settings
 */
export function useBrandSettings(): UseBrandSettingsResult {
  const { organization, isLoaded } = useOrganization();
  const [settings, setSettings] = useState<BrandSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    if (!organization?.id) {
      setSettings(DEFAULT_SETTINGS);
      setIsLoading(false);
      return;
    }

    const orgId = organization.id;

    // Check cache first
    const cached = cache.get(orgId);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      setSettings(cached.settings);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/org/${orgId}/settings/branding`);

      if (!response.ok) {
        throw new Error("Failed to fetch branding settings");
      }

      const data = await response.json();
      const fetchedSettings: BrandSettings = {
        logo_url: data.logo_url || null,
        brand_primary_color: data.brand_primary_color || null,
        brand_secondary_color: data.brand_secondary_color || null,
      };

      // Update cache
      cache.set(orgId, { settings: fetchedSettings, timestamp: Date.now() });
      setSettings(fetchedSettings);
    } catch (err) {
      console.error("Error fetching brand settings:", err);
      setError(err instanceof Error ? err.message : "Unknown error");
      // Use defaults on error
      setSettings(DEFAULT_SETTINGS);
    } finally {
      setIsLoading(false);
    }
  }, [organization?.id]);

  // Fetch on mount and when org changes
  useEffect(() => {
    if (isLoaded) {
      fetchSettings();
    }
  }, [isLoaded, fetchSettings]);

  const refetch = useCallback(async () => {
    // Clear cache for this org before refetching
    if (organization?.id) {
      cache.delete(organization.id);
    }
    await fetchSettings();
  }, [organization?.id, fetchSettings]);

  return { settings, isLoading, error, refetch };
}

/**
 * Invalidate the cache for a specific org (useful after updating settings)
 */
export function invalidateBrandCache(orgId: string): void {
  cache.delete(orgId);
}

export default useBrandSettings;
