import Head from "next/head";
import Link from "next/link";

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
  const missingGoogle =
    !process.env.GOOGLE_OAUTH_CLIENT_ID || !process.env.GOOGLE_OAUTH_CLIENT_SECRET || !process.env.GOOGLE_OAUTH_REDIRECT_URI;
  const missingMeta = !process.env.META_APP_ID || !process.env.META_APP_SECRET || !process.env.META_OAUTH_REDIRECT_URI;
  const missingLinkedIn =
    !process.env.LINKEDIN_CLIENT_ID || !process.env.LINKEDIN_CLIENT_SECRET || !process.env.LINKEDIN_REDIRECT_URI;
  const missingTikTok =
    !process.env.TIKTOK_CLIENT_ID || !process.env.TIKTOK_CLIENT_SECRET || !process.env.TIKTOK_REDIRECT_URI;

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

        <div className="grid gap-3 sm:grid-cols-2">
          <ConnectorButton
            href="/api/connect/google/authorize?source=ga4"
            label="Google Analytics (GA4)"
            subtitle="Read-only analytics access"
            disabled={missingGoogle}
            error={missingGoogle ? "Set GOOGLE_OAUTH_CLIENT_ID/SECRET/REDIRECT_URI" : undefined}
          />
          <ConnectorButton
            href="/api/connect/google/authorize?source=google_ads"
            label="Google Ads"
            subtitle="Manage and read ad performance"
            disabled={missingGoogle}
            error={missingGoogle ? "Set GOOGLE_OAUTH_CLIENT_ID/SECRET/REDIRECT_URI" : undefined}
          />
          <ConnectorButton
            href="/api/connect/meta/authorize"
            label="Meta Ads"
            subtitle="Access ad accounts and insights"
            disabled={missingMeta}
            error={missingMeta ? "Set META_APP_ID/APP_SECRET/META_OAUTH_REDIRECT_URI" : undefined}
          />
          <ConnectorButton
            href="/api/connect/linkedin/authorize"
            label="LinkedIn Ads"
            subtitle="Access campaign reporting"
            disabled={missingLinkedIn}
            error={missingLinkedIn ? "Set LINKEDIN_CLIENT_ID/SECRET/REDIRECT_URI" : undefined}
          />
          <ConnectorButton
            href="/api/connect/tiktok/authorize"
            label="TikTok Ads"
            subtitle="Access ad accounts and reporting"
            disabled={missingTikTok}
            error={missingTikTok ? "Set TIKTOK_CLIENT_ID/SECRET/REDIRECT_URI" : undefined}
          />
        </div>

        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Ensure env vars are set: GOOGLE_OAUTH_CLIENT_ID/REDIRECT_URI, META_APP_ID/META_OAUTH_REDIRECT_URI. Callbacks currently stub token exchange; replace with real provider exchanges in production.
        </div>
      </div>
    </div>
  );
}
