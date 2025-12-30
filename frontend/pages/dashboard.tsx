"use client";

import React, { useState, useEffect } from "react";
import { SimplifiedDashboard } from "@/components/SimplifiedDashboard";
import { ProDashboard } from "@/components/ProDashboard";

type PlanTier = 'essentials' | 'pro' | null;

const DashboardPage = () => {
  const [planTier, setPlanTier] = useState<PlanTier>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchOrgProfile = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/org/profile");
        if (!response.ok) {
          throw new Error("Failed to fetch organization profile");
        }
        const data = await response.json();
        setPlanTier(data.planTier);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      } finally {
        setIsLoading(false);
      }
    };

    fetchOrgProfile();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p>Loading dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-red-500">Error: {error}</p>
      </div>
    );
  }

  if (planTier === 'essentials') {
    return <SimplifiedDashboard />;
  }

  if (planTier === 'pro') {
    return <ProDashboard />;
  }

  // Fallback or default view if planTier is not set
  return <SimplifiedDashboard />;
};

export default DashboardPage;
