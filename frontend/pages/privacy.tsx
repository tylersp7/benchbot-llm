/**
 * Privacy Policy Page
 *
 * Privacy policy for FunnelLIFT AI.
 * Update the placeholder sections with your specific legal details.
 */

import Head from "next/head";
import Link from "next/link";

export default function PrivacyPage() {
  const lastUpdated = "January 4, 2026";
  const companyName = "FunnelLIFT AI";
  const supportEmail = "support@benchbotreportingai.com";
  const privacyEmail = "privacy@benchbotreportingai.com";

  return (
    <>
      <Head>
        <title>Privacy Policy | {companyName}</title>
        <meta
          name="description"
          content={`Privacy Policy for ${companyName} - How we collect, use, and protect your data`}
        />
      </Head>

      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        {/* Header */}
        <header className="border-b border-gray-200 bg-white">
          <div className="mx-auto max-w-4xl px-6 py-4">
            <div className="flex items-center justify-between">
              <Link href="/" className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600"></div>
                <span className="text-xl font-bold text-gray-900">
                  {companyName}
                </span>
              </Link>
              <Link
                href="/"
                className="text-sm font-medium text-gray-600 hover:text-gray-900"
              >
                Back to Home
              </Link>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="mx-auto max-w-4xl px-6 py-12">
          <article className="prose prose-gray max-w-none">
            <h1>Privacy Policy</h1>
            <p className="lead">Last updated: {lastUpdated}</p>

            <p>
              At {companyName}, we take your privacy seriously. This Privacy
              Policy explains how we collect, use, disclose, and safeguard your
              information when you use our marketing analytics platform.
            </p>

            <h2>1. Information We Collect</h2>

            <h3>1.1 Information You Provide</h3>
            <ul>
              <li>
                <strong>Account Information:</strong> Name, email address,
                company name, and password when you create an account
              </li>
              <li>
                <strong>Billing Information:</strong> Payment card details and
                billing address (processed securely by Stripe)
              </li>
              <li>
                <strong>Onboarding Data:</strong> Industry, goals, experience
                level, and preferences you provide during setup
              </li>
              <li>
                <strong>Support Communications:</strong> Information you provide
                when contacting us for support
              </li>
            </ul>

            <h3>1.2 Marketing Data You Connect</h3>
            <p>
              When you connect third-party platforms (Google Ads, Meta Ads,
              Shopify, etc.), we access and process:
            </p>
            <ul>
              <li>
                Campaign performance metrics (impressions, clicks, conversions,
                spend)
              </li>
              <li>Account and campaign identifiers</li>
              <li>Aggregated analytics data</li>
              <li>Historical performance data for forecasting</li>
            </ul>
            <p>
              <strong>Important:</strong> We do not access or store end-user
              personal data from your advertising platforms. We only process
              aggregated marketing metrics.
            </p>

            <h3>1.3 Automatically Collected Information</h3>
            <ul>
              <li>
                <strong>Usage Data:</strong> Features used, pages visited,
                actions taken
              </li>
              <li>
                <strong>Device Information:</strong> Browser type, operating
                system, device type
              </li>
              <li>
                <strong>Log Data:</strong> IP address, access times, error logs
              </li>
              <li>
                <strong>Cookies:</strong> Session cookies for authentication and
                preferences
              </li>
            </ul>

            <h2>2. How We Use Your Information</h2>
            <p>We use the information we collect to:</p>
            <ul>
              <li>Provide, maintain, and improve our services</li>
              <li>
                Generate AI-powered insights and forecasts for your marketing
                data
              </li>
              <li>Create reports and visualizations</li>
              <li>Process payments and manage your subscription</li>
              <li>
                Send service-related communications (alerts, updates, reports)
              </li>
              <li>Provide customer support</li>
              <li>Detect and prevent fraud or abuse</li>
              <li>Comply with legal obligations</li>
              <li>
                Improve our AI models (using aggregated, anonymized data only)
              </li>
            </ul>

            <h2>3. How We Share Your Information</h2>
            <p>
              We do not sell your personal information. We may share information
              with:
            </p>

            <h3>3.1 Service Providers</h3>
            <ul>
              <li>
                <strong>Clerk:</strong> Authentication and user management
              </li>
              <li>
                <strong>Stripe:</strong> Payment processing
              </li>
              <li>
                <strong>OpenAI:</strong> AI-powered insights generation
                (anonymized data only)
              </li>
              <li>
                <strong>Vercel:</strong> Hosting and infrastructure
              </li>
              <li>
                <strong>Sentry:</strong> Error monitoring and performance
              </li>
              <li>
                <strong>Email Providers:</strong> Transactional emails
                (Resend/SendGrid)
              </li>
            </ul>

            <h3>3.2 Legal Requirements</h3>
            <p>
              We may disclose information if required by law, court order, or
              government request, or to protect our rights, property, or safety.
            </p>

            <h3>3.3 Business Transfers</h3>
            <p>
              In the event of a merger, acquisition, or sale of assets, your
              information may be transferred as part of that transaction.
            </p>

            <h2>4. Data Security</h2>
            <p>We implement industry-standard security measures including:</p>
            <ul>
              <li>Encryption in transit (HTTPS/TLS) and at rest</li>
              <li>Secure authentication via Clerk</li>
              <li>Regular security audits and monitoring</li>
              <li>Access controls and audit logging</li>
              <li>Secure database hosting with backups</li>
            </ul>
            <p>
              While we strive to protect your information, no method of
              transmission over the Internet is 100% secure. We cannot guarantee
              absolute security.
            </p>

            <h2>5. Data Retention</h2>
            <ul>
              <li>
                <strong>Account Data:</strong> Retained while your account is
                active, plus a reasonable period after deletion for legal
                compliance
              </li>
              <li>
                <strong>Marketing Data:</strong> Retained based on your
                subscription tier and preferences; you can request deletion at
                any time
              </li>
              <li>
                <strong>Logs and Analytics:</strong> Retained for up to 90 days
                for troubleshooting and security purposes
              </li>
            </ul>

            <h2>6. Your Rights and Choices</h2>
            <p>Depending on your location, you may have the right to:</p>
            <ul>
              <li>
                <strong>Access:</strong> Request a copy of your personal data
              </li>
              <li>
                <strong>Correction:</strong> Update or correct inaccurate data
              </li>
              <li>
                <strong>Deletion:</strong> Request deletion of your personal
                data
              </li>
              <li>
                <strong>Export:</strong> Receive your data in a portable format
              </li>
              <li>
                <strong>Opt-out:</strong> Unsubscribe from marketing
                communications
              </li>
              <li>
                <strong>Disconnect:</strong> Remove third-party platform
                connections
              </li>
            </ul>
            <p>
              To exercise these rights, contact us at{" "}
              <a href={`mailto:${privacyEmail}`}>{privacyEmail}</a>.
            </p>

            <h2>7. Cookies and Tracking</h2>
            <p>We use cookies for:</p>
            <ul>
              <li>
                <strong>Essential Cookies:</strong> Required for authentication
                and security
              </li>
              <li>
                <strong>Functional Cookies:</strong> Remember your preferences
                and settings
              </li>
              <li>
                <strong>Analytics Cookies:</strong> Understand how you use our
                service (can be disabled)
              </li>
            </ul>
            <p>
              You can control cookies through your browser settings. Disabling
              essential cookies may prevent you from using certain features.
            </p>

            <h2>8. Third-Party Links</h2>
            <p>
              Our service may contain links to third-party websites. We are not
              responsible for the privacy practices of those sites. We encourage
              you to read their privacy policies.
            </p>

            <h2>9. Children's Privacy</h2>
            <p>
              {companyName} is not intended for children under 16. We do not
              knowingly collect personal information from children. If you
              believe we have collected such information, please contact us
              immediately.
            </p>

            <h2>10. International Data Transfers</h2>
            <p>
              Your information may be transferred to and processed in countries
              other than your own. We ensure appropriate safeguards are in place
              for such transfers, including standard contractual clauses where
              applicable.
            </p>

            <h2>11. California Privacy Rights (CCPA)</h2>
            <p>If you are a California resident, you have the right to:</p>
            <ul>
              <li>
                Know what personal information we collect and how it's used
              </li>
              <li>Request deletion of your personal information</li>
              <li>
                Opt-out of the sale of personal information (we do not sell your
                data)
              </li>
              <li>Non-discrimination for exercising your rights</li>
            </ul>

            <h2>12. European Privacy Rights (GDPR)</h2>
            <p>
              If you are in the European Economic Area, you have additional
              rights:
            </p>
            <ul>
              <li>Right to object to processing</li>
              <li>Right to restrict processing</li>
              <li>Right to data portability</li>
              <li>Right to lodge a complaint with a supervisory authority</li>
            </ul>
            <p>
              Our legal basis for processing includes: contract performance,
              legitimate interests, and consent where applicable.
            </p>

            <h2>13. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time. We will
              notify you of material changes via email or through the service.
              The "Last updated" date at the top indicates when the policy was
              last revised.
            </p>

            <h2>14. Contact Us</h2>
            <p>
              If you have questions about this Privacy Policy or our data
              practices, please contact us:
            </p>
            <ul>
              <li>
                <strong>Email:</strong>{" "}
                <a href={`mailto:${privacyEmail}`}>{privacyEmail}</a>
              </li>
              <li>
                <strong>Support:</strong>{" "}
                <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
              </li>
            </ul>
          </article>
        </main>

        {/* Footer */}
        <footer className="border-t border-gray-200 bg-white px-6 py-8">
          <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 text-sm text-gray-500 md:flex-row">
            <p>
              &copy; {new Date().getFullYear()} {companyName}. All rights
              reserved.
            </p>
            <div className="flex gap-6">
              <Link href="/privacy" className="font-medium text-gray-900">
                Privacy Policy
              </Link>
              <Link href="/terms" className="hover:text-gray-700">
                Terms of Service
              </Link>
              <Link href="/user-guide" className="hover:text-gray-700">
                User Guide
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
