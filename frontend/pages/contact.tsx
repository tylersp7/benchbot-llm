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

export default function ContactPage() {
  return (
    <>
      <Head>
        <title>Contact | FunnelLIFT AI</title>
        <meta
          name="description"
          content="Contact FunnelLIFT AI support and sales."
        />
      </Head>

      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
          <Link href="/" className="text-xl font-bold text-gray-900">
            FunnelLIFT AI
          </Link>
          <PublicAuthControls
            signInClassName="rounded-lg bg-primary-brand px-4 py-2 text-sm font-semibold text-white hover:bg-primary-brand-dark"
          />
        </header>

        <main className="mx-auto max-w-3xl px-6 pb-16 pt-6">
          <h1 className="text-3xl font-bold text-gray-900 sm:text-4xl">
            Contact us
          </h1>
          <p className="mt-3 text-lg text-gray-600">
            We usually reply within one business day.
          </p>

          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-gray-900">Support</h2>
              <p className="mt-2 text-sm text-gray-600">
                Questions about onboarding, data sources, or reports?
              </p>
              <a
                href="mailto:support@benchbotreportingai.com"
                className="mt-4 inline-flex text-sm font-semibold text-primary-brand hover:text-primary-brand-dark"
              >
                support@benchbotreportingai.com
              </a>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-gray-900">Sales</h2>
              <p className="mt-2 text-sm text-gray-600">
                Need a plan recommendation or enterprise details?
              </p>
              <a
                href="mailto:sales@benchbotreportingai.com"
                className="mt-4 inline-flex text-sm font-semibold text-primary-brand hover:text-primary-brand-dark"
              >
                sales@benchbotreportingai.com
              </a>
            </div>
          </div>

          <div className="mt-10 rounded-2xl border border-indigo-100 bg-indigo-50 p-6">
            <h3 className="text-lg font-semibold text-indigo-900">
              Looking for documentation?
            </h3>
            <p className="mt-2 text-sm text-indigo-700">
              Browse setup steps, CSV templates, and workflow guides.
            </p>
            <Link
              href="/user-guide"
              className="mt-4 inline-flex items-center justify-center rounded-lg bg-indigo-700 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
            >
              Visit the user guide
            </Link>
          </div>
        </main>
      </div>
    </>
  );
}
