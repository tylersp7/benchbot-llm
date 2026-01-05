import Head from "next/head";
import Link from "next/link";
import { useState } from "react";

const SHOP_DOMAIN_REGEX = /^[a-z0-9-]+\.myshopify\.com$/;

export default function ConnectShopifyPage() {
  const [shopDomain, setShopDomain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sanitized = shopDomain.trim().toLowerCase();
    if (!sanitized) {
      setError("Enter your shop domain (e.g. storename.myshopify.com)");
      return;
    }
    if (!SHOP_DOMAIN_REGEX.test(sanitized)) {
      setError("Shop domain must be a valid myshopify.com host");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    window.location.href = `/api/connect/shopify/authorize?shop=${encodeURIComponent(sanitized)}`;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Head>
        <title>Connect Shopify</title>
      </Head>

      <div className="mx-auto max-w-md space-y-6 px-4 py-12">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">
            Connect Shopify
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Complete the simple form below to authorize FunnelLIFT AI to read
            orders
            and customers from Shopify. You will be redirected to Shopify to
            approve the request.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
        >
          <label className="text-sm font-semibold text-gray-800">
            Shop Domain
          </label>
          <input
            type="text"
            value={shopDomain}
            onChange={event => setShopDomain(event.target.value)}
            placeholder="storename.myshopify.com"
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none"
            disabled={isSubmitting}
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {isSubmitting ? "Redirecting to Shopify..." : "Connect Shopify"}
          </button>
        </form>

        <div className="rounded-lg border border-dashed border-gray-200 bg-white p-4 text-sm text-gray-600 shadow-sm">
          <p>
            Need to go back?{" "}
            <Link className="text-blue-600" href="/connectors">
              Return to the connector catalog
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
