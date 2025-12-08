import React from "react";
import Head from "next/head";
import Link from "next/link";
import { PROVIDER_CATEGORIES, PROVIDERS } from "@/lib/providers-registry";

type ButtonProps = { href: string; label: string; subtitle: string; disabled?: boolean; error?: string };

const ConnectorButton = ({ href, label, subtitle, disabled, error }: ButtonProps) => (
  <div className="flex flex-col rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
    <div className="flex items-center justify-between">
      <span className="text-sm font-semibold text-gray-900">{label}</span>
      <span className="text-xs text-blue-600">{disabled ? "Unavailable" : "Connect →"}</span>
    </div>
    <p className="mt-1 text-xs text-gray-600">{subtitle}</p>
    {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    <a
      href={disabled ? undefined : href}
      className={`mt-2 inline-flex items-center justify-center rounded-md px-3 py-2 text-xs font-semibold ${
        disabled
          ? "cursor-not-allowed border border-gray-200 bg-gray-50 text-gray-500"
          : "border border-blue-200 bg-blue-50 text-blue-700 hover:-translate-y-0.5 hover:bg-blue-100 transition"
      }`}
    >
      {disabled ? "Missing env vars" : "Continue"}
    </a>
  </div>
);

export default function ConnectorsPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Head>
        <title>Connect Data Sources</title>
      </Head>
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Connect Data Sources</h1>
            <p className="text-sm text-gray-700">
              Link your ad and analytics accounts. You will be redirected to the provider to approve access.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-700 hover:bg-gray-100"
          >
            ← Back to dashboard
          </Link>
        </div>

        <div className="space-y-6">
          {PROVIDER_CATEGORIES.map(category => (
            <div key={category.key} className="space-y-2">
              <h2 className="text-base font-semibold text-gray-900">{category.label}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {PROVIDERS.filter(p => p.category === category.key).map(provider => (
                  <ConnectorButton
                    key={provider.code}
                    href={provider.href ?? "#"}
                    label={provider.name}
                    subtitle={
                      provider.category === "ads"
                        ? "Ad performance and spend"
                        : provider.category === "analytics"
                          ? "Web/SEO/traffic signals"
                          : provider.category === "ecommerce"
                            ? "Sales and product performance"
                            : provider.category === "crm"
                              ? "Leads and pipeline data"
                              : provider.category === "email"
                                ? "Email engagement"
                                : provider.category === "payments"
                                  ? "Revenue/transactions"
                                  : "Public signals"
                    }
                    disabled={provider.comingSoon}
                    error={provider.comingSoon ? "Coming soon" : undefined}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
