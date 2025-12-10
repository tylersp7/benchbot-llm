"use client";

import React, { useState, useEffect, useCallback } from "react";

import { PerformanceSummary } from './simplified/PerformanceSummary';
import { ForecastBlock } from './simplified/ForecastBlock';
import { Recommendations } from './simplified/Recommendations';
import { TrendArrow } from './simplified/TrendArrow';
import { SimpleNarrative } from './simplified/SimpleNarrative';
import { PlatformComparisonGrid } from './simplified/PlatformComparisonCard';
import { WidgetGallery, DEFAULT_ESSENTIALS_WIDGETS } from './simplified/WidgetGallery';
import { GlossaryTooltip } from './simplified/GlossaryTooltip';
import { ProgressiveDisclosure } from './ProgressiveDisclosure';
import { AskAnalyst } from '@/components/ai/AskAnalyst';

import type { SimplifiedDashboardData } from '../types/simplified-dashboard';
import type { DashboardConfig } from '../pages/api/dashboard/auto-generate';



export const SimplifiedDashboard = () => {

  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig | null>(null);

  const [simplifiedData, setSimplifiedData] = useState<SimplifiedDashboardData | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [error, setError] = useState<string | null>(null);



  const fetchDashboardData = useCallback(async () => {

    setIsLoading(true);

    setError(null);

    try {

      const configResponse = await fetch("/api/dashboard/config");

      if (!configResponse.ok) {

        throw new Error("Failed to fetch dashboard configuration");

      }

      const configResult = await configResponse.json();

      const fetchedConfig: DashboardConfig = configResult.config;

      setDashboardConfig(fetchedConfig);



      if (fetchedConfig?.mode === 'essentials') {

        const simplifiedDataResponse = await fetch('/api/dashboard/simplified-data');

        if (!simplifiedDataResponse.ok) {

          throw new Error('Failed to fetch simplified dashboard data');

        }

        const simplifiedDataResult = await simplifiedDataResponse.json();

        setSimplifiedData(simplifiedDataResult.data);

      }



    } catch (err: any) {

      setError(err.message);

    } finally {

      setIsLoading(false);

    }

  }, []);



  useEffect(() => {

    fetchDashboardData();

  }, [fetchDashboardData]);



  if (isLoading) {

    return (

      <div className="flex items-center justify-center min-h-screen">

        <p>Loading your simplified dashboard...</p>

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



  if (!dashboardConfig || !simplifiedData) {

    return (

      <div className="flex items-center justify-center min-h-screen">

        <p>No dashboard data available. Please ensure onboarding is complete.</p>

      </div>

    );

  }



  return (

    <div className="p-4 sm:p-6 md:p-8 bg-gray-50 min-h-screen">

      <div className="max-w-4xl mx-auto">

        <div className="mb-8">

          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Your Dashboard</h1>

          <p className="text-sm sm:text-base text-gray-600 mt-1">

            Here’s a simple overview of your performance and what to do next.

          </p>

        </div>



        <div className="space-y-6">

          {/* Conditionally render simplified components based on config or defaults */}

          {dashboardConfig.widgets.map(widgetDef => {

            switch (widgetDef.id) {

              case 'ad_performance_overview':

              case 'simplified_performance_summary': // Use a consistent ID or alias

                return <PerformanceSummary key={widgetDef.id} data={simplifiedData.performanceSummary} />;

              case 'simplified_forecast':

                return <ForecastBlock key={widgetDef.id} data={simplifiedData.forecastBlock} />;

              case 'simplified_recommendations':

                return <Recommendations key={widgetDef.id} data={simplifiedData.recommendations} />;

              default:

                return (

                  <div key={widgetDef.id} className="bg-white p-6 rounded-lg shadow">

                    <h3 className="font-semibold text-gray-800">{widgetDef.id.replace(/_/g, ' ').toUpperCase()}</h3>

                    <p className="text-sm text-gray-600">Widget content for {widgetDef.id} (Dynamic)</p>

                  </div>

                );

            }

          })}



          <div className="mt-8">

            <AskAnalyst mode="simple" />

          </div>

        </div>

      </div>

    </div>

  );

};
