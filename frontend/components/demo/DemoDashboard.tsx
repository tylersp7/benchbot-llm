"use client";

import React from "react";
import dynamic from "next/dynamic";
import { DemoBanner } from "./DemoBanner";
import { demoDashboardData } from "@/lib/demo-data";
import type { SimplifiedDashboardData } from "@/types/simplified-dashboard";

// Lazy load the components to avoid bundle bloat
const Recommendations = dynamic(
  () =>
    import("../simplified/Recommendations").then(mod => mod.Recommendations),
  {
    loading: () => <div className="h-32 animate-pulse rounded bg-gray-200" />,
  }
);

const TrendArrow = dynamic(
  () => import("../simplified/TrendArrow").then(mod => mod.TrendArrow),
  {
    loading: () => <span className="inline-block h-4 w-4" />,
  }
);

interface DemoDashboardProps {
  /** Callback when user clicks connect */
  onConnect?: () => void;
}

/**
 * Demo Dashboard showing sample data.
 * A lightweight version of the SimplifiedDashboard that uses static demo data.
 */
export function DemoDashboard({ onConnect }: DemoDashboardProps) {
  const data: SimplifiedDashboardData = demoDashboardData;

  return (
    <div className="min-h-screen bg-gray-50">
      <DemoBanner
        connectUrl="/connectors"
        dismissable={false}
      />

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Performance Summary Card */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Performance Summary
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            {/* Traffic */}
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm font-medium text-gray-500">Traffic</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-gray-900">
                  {data.performanceSummary.traffic.value}
                </span>
                <span
                  className={`flex items-center text-sm font-medium ${
                    data.performanceSummary.traffic.changeType === "increase"
                      ? "text-green-600"
                      : data.performanceSummary.traffic.changeType === "decrease"
                        ? "text-red-600"
                        : "text-gray-500"
                  }`}
                >
                  <TrendArrow direction={data.performanceSummary.traffic.changeType === "increase" ? "up" : data.performanceSummary.traffic.changeType === "decrease" ? "down" : "neutral"} inline />
                  {data.performanceSummary.traffic.change}
                </span>
              </div>
            </div>

            {/* Cost Efficiency */}
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm font-medium text-gray-500">Cost Efficiency</p>
              <div className="mt-1">
                <span className="text-lg font-semibold text-green-600">
                  {data.performanceSummary.costEfficiency.status}
                </span>
                <p className="mt-1 text-xs text-gray-500">
                  {data.performanceSummary.costEfficiency.details}
                </p>
              </div>
            </div>

            {/* ROI Forecast */}
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm font-medium text-gray-500">ROI Forecast</p>
              <div className="mt-1">
                <span className="text-2xl font-bold text-gray-900">
                  {data.performanceSummary.roiForecast.value}
                </span>
                <p className="mt-1 text-xs text-gray-500">
                  {data.performanceSummary.roiForecast.period}
                </p>
              </div>
            </div>
          </div>

          {/* Focus Today */}
          <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-3">
            <p className="text-sm font-medium text-blue-900">
              <span className="mr-2">💡</span>
              {data.performanceSummary.focusToday}
            </p>
          </div>
        </div>

        {/* Forecast Block */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Forecast
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {/* 7-Day */}
            <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">7-Day Forecast</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {data.forecastBlock.sevenDay.projection}{" "}
                    <span className="text-sm font-normal text-gray-500">
                      {data.forecastBlock.sevenDay.metric}
                    </span>
                  </p>
                </div>
                <TrendArrow direction={data.forecastBlock.sevenDay.trend} size="lg" />
              </div>
              {data.forecastBlock.sevenDay.confidence && (
                <p className="mt-2 text-xs text-gray-400">
                  {data.forecastBlock.sevenDay.confidence}% confidence
                </p>
              )}
            </div>

            {/* 30-Day */}
            <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">30-Day Forecast</p>
                  <p className="text-lg font-semibold text-gray-900">
                    {data.forecastBlock.thirtyDay.projection}{" "}
                    <span className="text-sm font-normal text-gray-500">
                      {data.forecastBlock.thirtyDay.metric}
                    </span>
                  </p>
                </div>
                <TrendArrow direction={data.forecastBlock.thirtyDay.trend} size="lg" />
              </div>
              {data.forecastBlock.thirtyDay.confidence && (
                <p className="mt-2 text-xs text-gray-400">
                  {data.forecastBlock.thirtyDay.confidence}% confidence
                </p>
              )}
            </div>
          </div>
          <p className="mt-4 text-sm text-gray-600">
            {data.forecastBlock.explanation}
          </p>
        </div>

        {/* Recommendations */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            Recommendations
          </h2>
          <Recommendations data={data.recommendations} />
        </div>

        {/* Context Signals */}
        {data.contextSignals && data.contextSignals.length > 0 && (
          <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-gray-900">
              Market Context
            </h2>
            <div className="flex flex-wrap gap-2">
              {data.contextSignals.map((signal, i) => (
                <div
                  key={i}
                  className={`rounded-full px-3 py-1 text-sm ${
                    signal.impact === "positive"
                      ? "bg-green-100 text-green-800"
                      : signal.impact === "negative"
                        ? "bg-red-100 text-red-800"
                        : "bg-gray-100 text-gray-800"
                  }`}
                  title={signal.details}
                >
                  {signal.type === "seasonality" && "📅"}
                  {signal.type === "economic" && "📈"}
                  {signal.type === "trend" && "🔥"}
                  {signal.type === "event" && "📣"}{" "}
                  {signal.label}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CTA to Connect */}
        <div className="rounded-xl border-2 border-dashed border-blue-300 bg-blue-50 p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-100">
            <span className="text-3xl">🔗</span>
          </div>
          <h3 className="mb-2 text-xl font-semibold text-gray-900">
            Ready to see your real data?
          </h3>
          <p className="mb-4 text-gray-600">
            Connect your Google Ads, Meta Ads, or other platforms to get personalized insights.
          </p>
          <a
            href="/connectors"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-white shadow-sm transition-colors hover:bg-blue-700"
            onClick={onConnect}
          >
            <span>Connect Your Data</span>
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </a>
        </div>
      </div>
    </div>
  );
}
