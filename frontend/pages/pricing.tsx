import Head from "next/head";
import Link from "next/link";
import dynamic from "next/dynamic";

const PublicAuthControls = dynamic(
  () => import("../components/PublicAuthControls"),
  {
    ssr: false,
    loading: () => <div className="h-9 w-24 rounded bg-gray-200" />,
  }
);

export default function PricingPage() {
  return (
    <>
      <Head>
        <title>Pricing | FunnelLIFT AI</title>
        <meta
          name="description"
          content="Transparent pricing for FunnelLIFT AI forecasting and insights."
        />
      </Head>

      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
          <Link href="/" className="text-xl font-bold text-gray-900">
            FunnelLIFT AI
          </Link>
          <PublicAuthControls
            signInClassName="rounded-lg bg-primary-brand px-4 py-2 text-sm font-semibold text-white hover:bg-primary-brand-dark"
          />
        </header>

        <main className="mx-auto max-w-6xl px-6 pb-16 pt-4">
          <div className="mb-12 text-center">
            <h1 className="text-3xl font-bold text-gray-900 sm:text-4xl">
              Simple pricing for smarter ad decisions
            </h1>
            <p className="mt-3 text-lg text-gray-600">
              Choose a plan that fits your team, then upgrade as you scale.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-gray-900">Essentials</h2>
              <p className="mt-2 text-3xl font-bold text-gray-900">
                $49<span className="text-base font-medium text-gray-500">/mo</span>
              </p>
              <p className="mt-2 text-sm text-gray-600">
                Best for founders and small teams who want fast guidance.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-gray-600">
                <li>• Guided onboarding and dashboard setup</li>
                <li>• Forecast + recommendations</li>
                <li>• CSV uploads and exports</li>
              </ul>
              <button className="mt-6 w-full rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                Start Essentials
              </button>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-white p-6 shadow-lg">
              <div className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                Most Popular
              </div>
              <h2 className="mt-4 text-lg font-semibold text-gray-900">Pro</h2>
              <p className="mt-2 text-3xl font-bold text-gray-900">
                $149<span className="text-base font-medium text-gray-500">/mo</span>
              </p>
              <p className="mt-2 text-sm text-gray-600">
                Built for agencies and growth teams running multiple accounts.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-gray-600">
                <li>• Batch processing and column mappings</li>
                <li>• Advanced dashboards + benchmarking</li>
                <li>• Team access with roles</li>
              </ul>
              <button className="mt-6 w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                Upgrade to Pro
              </button>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-gray-900">
                Enterprise
              </h2>
              <p className="mt-2 text-3xl font-bold text-gray-900">Custom</p>
              <p className="mt-2 text-sm text-gray-600">
                Dedicated support, security reviews, and custom integrations.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-gray-600">
                <li>• SSO + audit logging</li>
                <li>• Custom data pipelines</li>
                <li>• Enterprise SLAs</li>
              </ul>
              <Link
                href="/contact"
                className="mt-6 inline-flex w-full items-center justify-center rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Contact sales
              </Link>
            </div>
          </div>

          <div className="mt-12 rounded-2xl border border-blue-100 bg-blue-50 p-6 text-center">
            <h3 className="text-lg font-semibold text-blue-900">
              Need help choosing a plan?
            </h3>
            <p className="mt-2 text-sm text-blue-700">
              Tell us about your setup and we&apos;ll recommend the right tier.
            </p>
            <Link
              href="/contact"
              className="mt-4 inline-flex items-center justify-center rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Talk to our team
            </Link>
          </div>
        </main>
      </div>
    </>
  );
}
