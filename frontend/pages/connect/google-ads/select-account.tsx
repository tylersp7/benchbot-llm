import { useState, useEffect } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { useUser } from "@clerk/nextjs";

interface AccountInfo {
  id: string;
  displayName: string;
  isManager?: boolean;
}

export default function SelectGoogleAdsAccount() {
  const router = useRouter();
  const { isSignedIn, isLoaded } = useUser();
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Parse accounts from URL query parameter
  useEffect(() => {
    if (!router.isReady) return;

    const accountsParam = router.query.accounts;
    if (!accountsParam || typeof accountsParam !== "string") {
      setError("No accounts provided");
      setIsLoading(false);
      return;
    }

    const accountIds = accountsParam.split(",").filter(Boolean);
    if (accountIds.length === 0) {
      setError("No valid accounts found");
      setIsLoading(false);
      return;
    }

    // Fetch account details from API
    fetchAccountDetails(accountIds);
  }, [router.isReady, router.query.accounts]);

  const fetchAccountDetails = async (accountIds: string[]) => {
    try {
      const res = await fetch("/api/connect/google-ads/account-details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountIds }),
      });

      if (!res.ok) {
        // If we can't get details, just show the IDs
        setAccounts(
          accountIds.map(id => ({
            id,
            displayName: formatAccountId(id),
          }))
        );
      } else {
        const data = await res.json();
        setAccounts(
          data.accounts ||
            accountIds.map(id => ({
              id,
              displayName: formatAccountId(id),
            }))
        );
      }
    } catch {
      // Fallback to just showing IDs
      setAccounts(
        accountIds.map(id => ({
          id,
          displayName: formatAccountId(id),
        }))
      );
    } finally {
      setIsLoading(false);
    }
  };

  const formatAccountId = (id: string): string => {
    const clean = id.replace(/-/g, "");
    if (clean.length === 10) {
      return `${clean.slice(0, 3)}-${clean.slice(3, 6)}-${clean.slice(6)}`;
    }
    return id;
  };

  const handleSelectAccount = async () => {
    if (!selectedAccount) return;

    setIsSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/connect/google-ads/select-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId: selectedAccount }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save account selection");
      }

      // Redirect to home page with success status
      router.push("/?connector=google_ads&status=connected");
    } catch (err) {
      setError((err as Error).message);
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    router.push("/?connector=google_ads&status=cancelled");
  };

  // Show loading state while Clerk loads
  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
      </div>
    );
  }

  // Redirect if not signed in
  if (!isSignedIn) {
    router.push("/");
    return null;
  }

  return (
    <>
      <Head>
        <title>Select Google Ads Account | FunnelLIFT</title>
      </Head>

      <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 px-4 py-10">
        <div className="w-full max-w-md rounded-lg bg-white p-8 shadow-lg">
          <h1 className="mb-2 text-2xl font-bold text-gray-900">
            Select Google Ads Account
          </h1>
          <p className="mb-6 text-sm text-gray-600">
            You have access to multiple Google Ads accounts. Please select which
            one you&apos;d like to connect.
          </p>

          {error && (
            <div className="mb-4 rounded-md bg-red-50 p-4">
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
              <span className="ml-3 text-gray-600">Loading accounts...</span>
            </div>
          ) : accounts.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-gray-600">No accounts available.</p>
              <button
                onClick={handleCancel}
                className="mt-4 text-indigo-600 hover:text-indigo-800"
              >
                Go back
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6 space-y-2">
                {accounts.map(account => (
                  <label
                    key={account.id}
                    className={`flex cursor-pointer items-center rounded-lg border-2 p-4 transition-colors ${
                      selectedAccount === account.id
                        ? "border-indigo-600 bg-indigo-50"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="account"
                      value={account.id}
                      checked={selectedAccount === account.id}
                      onChange={() => setSelectedAccount(account.id)}
                      className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="ml-3">
                      <p className="font-medium text-gray-900">
                        {account.displayName}
                        {account.isManager && (
                          <span className="ml-2 rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                            Manager
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-gray-500">
                        ID: {formatAccountId(account.id)}
                      </p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleCancel}
                  disabled={isSaving}
                  className="flex-1 rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSelectAccount}
                  disabled={!selectedAccount || isSaving}
                  className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isSaving ? "Connecting..." : "Connect Account"}
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
