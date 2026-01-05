/**
 * Terms of Service Page
 *
 * Legal terms governing the use of FunnelLIFT AI.
 * Update the placeholder sections with your specific legal details.
 */

import Head from "next/head";
import Link from "next/link";

export default function TermsPage() {
  const lastUpdated = "January 4, 2026";
  const companyName = "FunnelLIFT AI";
  const supportEmail = "support@benchbotreportingai.com";

  return (
    <>
      <Head>
        <title>Terms of Service | {companyName}</title>
        <meta
          name="description"
          content={`Terms of Service for ${companyName} - AI-powered marketing analytics platform`}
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
            <h1>Terms of Service</h1>
            <p className="lead">Last updated: {lastUpdated}</p>

            <p>
              Welcome to {companyName}. By accessing or using our service, you
              agree to be bound by these Terms of Service. Please read them
              carefully.
            </p>

            <h2>1. Acceptance of Terms</h2>
            <p>
              By creating an account or using {companyName}, you agree to these
              Terms of Service and our Privacy Policy. If you do not agree to
              these terms, you may not use our service.
            </p>

            <h2>2. Description of Service</h2>
            <p>
              {companyName} is an AI-powered marketing analytics platform that
              provides:
            </p>
            <ul>
              <li>
                Integration with advertising and marketing platforms (Google
                Ads, Meta, etc.)
              </li>
              <li>AI-generated insights and recommendations</li>
              <li>Forecasting and trend analysis</li>
              <li>Report generation and export capabilities</li>
              <li>Dashboard visualization and monitoring</li>
            </ul>

            <h2>3. Account Registration</h2>
            <p>
              To use {companyName}, you must create an account and provide
              accurate, complete information. You are responsible for:
            </p>
            <ul>
              <li>
                Maintaining the confidentiality of your account credentials
              </li>
              <li>All activities that occur under your account</li>
              <li>Notifying us immediately of any unauthorized access</li>
            </ul>

            <h2>4. Subscription and Billing</h2>
            <h3>4.1 Subscription Tiers</h3>
            <p>
              {companyName} offers multiple subscription tiers (Essentials, Pro,
              Enterprise) with different features and pricing. Details are
              available on our pricing page.
            </p>

            <h3>4.2 Payment Terms</h3>
            <ul>
              <li>
                Subscriptions are billed in advance on a monthly or annual basis
              </li>
              <li>All fees are non-refundable except as required by law</li>
              <li>We may change pricing with 30 days notice</li>
            </ul>

            <h3>4.3 Cancellation</h3>
            <p>
              You may cancel your subscription at any time. Access continues
              until the end of your current billing period. No refunds are
              provided for partial periods.
            </p>

            <h2>5. Data and Privacy</h2>
            <h3>5.1 Your Data</h3>
            <p>
              You retain ownership of all data you upload or connect to{" "}
              {companyName}. By using our service, you grant us a limited
              license to process your data solely for the purpose of providing
              the service.
            </p>

            <h3>5.2 Data Security</h3>
            <p>
              We implement industry-standard security measures to protect your
              data. However, no method of transmission over the Internet is 100%
              secure. See our Privacy Policy for more details.
            </p>

            <h3>5.3 Third-Party Integrations</h3>
            <p>
              When you connect third-party services (Google Ads, Meta, etc.),
              you authorize us to access data from those services on your
              behalf. You are responsible for compliance with those services'
              terms.
            </p>

            <h2>6. Acceptable Use</h2>
            <p>You agree not to:</p>
            <ul>
              <li>Use the service for any unlawful purpose</li>
              <li>Attempt to gain unauthorized access to our systems</li>
              <li>Interfere with or disrupt the service</li>
              <li>Upload malicious code or content</li>
              <li>Resell or redistribute the service without authorization</li>
              <li>Use the service to process data you don't have rights to</li>
            </ul>

            <h2>7. AI-Generated Content</h2>
            <p>
              {companyName} uses artificial intelligence to generate insights,
              recommendations, and forecasts. You acknowledge that:
            </p>
            <ul>
              <li>
                AI-generated content is provided for informational purposes only
              </li>
              <li>
                Forecasts and predictions are estimates and not guarantees
              </li>
              <li>
                You should use your own judgment when making business decisions
              </li>
              <li>
                We are not liable for decisions made based on AI-generated
                content
              </li>
            </ul>

            <h2>8. Intellectual Property</h2>
            <p>
              {companyName} and its licensors retain all rights to the service,
              including software, algorithms, designs, and documentation. You
              may not copy, modify, or reverse engineer any part of the service.
            </p>

            <h2>9. Disclaimer of Warranties</h2>
            <p>
              THE SERVICE IS PROVIDED "AS IS" WITHOUT WARRANTIES OF ANY KIND,
              EXPRESS OR IMPLIED. WE DO NOT WARRANT THAT THE SERVICE WILL BE
              UNINTERRUPTED, ERROR-FREE, OR COMPLETELY SECURE.
            </p>

            <h2>10. Limitation of Liability</h2>
            <p>
              TO THE MAXIMUM EXTENT PERMITTED BY LAW,{" "}
              {companyName.toUpperCase()} SHALL NOT BE LIABLE FOR ANY INDIRECT,
              INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY
              LOSS OF PROFITS OR REVENUES. OUR TOTAL LIABILITY SHALL NOT EXCEED
              THE AMOUNT YOU PAID US IN THE TWELVE MONTHS PRECEDING THE CLAIM.
            </p>

            <h2>11. Indemnification</h2>
            <p>
              You agree to indemnify and hold harmless {companyName} from any
              claims, damages, or expenses arising from your use of the service
              or violation of these terms.
            </p>

            <h2>12. Termination</h2>
            <p>
              We may suspend or terminate your access to the service at any time
              for violation of these terms or for any other reason with notice.
              Upon termination, your right to use the service ceases
              immediately.
            </p>

            <h2>13. Changes to Terms</h2>
            <p>
              We may update these terms from time to time. We will notify you of
              material changes via email or through the service. Continued use
              after changes constitutes acceptance of the new terms.
            </p>

            <h2>14. Governing Law</h2>
            <p>
              These terms are governed by the laws of the State of Delaware,
              United States, without regard to conflict of law principles.
            </p>

            <h2>15. Contact Us</h2>
            <p>
              If you have questions about these Terms of Service, please contact
              us at: <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
            </p>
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
              <Link href="/privacy" className="hover:text-gray-700">
                Privacy Policy
              </Link>
              <Link href="/terms" className="font-medium text-gray-900">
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
