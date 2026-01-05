import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { useUser, useOrganization } from "@clerk/nextjs";
import { useTierAccess } from "@/hooks/useTierAccess";
import { UpgradeCTA } from "@/components/UpgradeCTA";

interface BrandingSettings {
  logo_url: string | null;
  brand_primary_color: string | null;
  brand_secondary_color: string | null;
  favicon_url: string | null;
  email_from_name: string | null;
  email_reply_to: string | null;
}

const OrgBrandingSettingsPage: React.FC = () => {
  const router = useRouter();
  const { orgId } = router.query;
  const { isLoaded, isSignedIn } = useUser();
  const { organization, membership } = useOrganization();
  const {
    canWhiteLabel,
    getUpgradeCTA,
    loading: tierLoading,
  } = useTierAccess();

  const [settings, setSettings] = useState<BrandingSettings>({
    logo_url: null,
    brand_primary_color: "#6366F1", // Default to Indigo-500
    brand_secondary_color: "#10B981", // Default to Emerald-500
    favicon_url: null,
    email_from_name: null,
    email_reply_to: null,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!orgId || !isLoaded || !isSignedIn || !organization) return;

    const fetchSettings = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/org/${orgId}/settings/branding`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });
        if (!response.ok) {
          throw new Error(`Error fetching settings: ${response.statusText}`);
        }
        const data = await response.json();
        setSettings({
          logo_url: data.logo_url || null,
          brand_primary_color: data.brand_primary_color || "#6366F1",
          brand_secondary_color: data.brand_secondary_color || "#10B981",
          favicon_url: data.favicon_url || null,
          email_from_name: data.email_from_name || null,
          email_reply_to: data.email_reply_to || null,
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "An unknown error occurred."
        );
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, [orgId, isLoaded, isSignedIn, organization]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/org/${orgId}/settings/branding`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(settings),
      });
      if (!response.ok) {
        throw new Error(`Error saving settings: ${response.statusText}`);
      }
      const data = await response.json();
      setSuccess(data.message || "Settings saved successfully!");
      setSettings(data.settings); // Update with any server-side adjustments
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unknown error occurred while saving."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Only image files are allowed for logos.");
      return;
    }

    if (file.size > 500 * 1024) {
      // 500KB limit
      setError("Logo file size should be less than 500KB.");
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/uploads/logo", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to upload logo");
      }

      setSettings(prev => ({ ...prev, logo_url: result.logo_url }));
      setSuccess("Logo uploaded successfully!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload logo.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || tierLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  // Tier gate: show upgrade CTA if user cannot access white-label branding
  if (!canWhiteLabel) {
    const cta = getUpgradeCTA("dataSources"); // Use dataSources as closest proxy for enterprise
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-12 sm:px-6 lg:px-8">
        <Head>
          <title>
            Branding Settings - {organization?.name || "FunnelLIFT AI"}
          </title>
        </Head>
        <div className="mx-auto max-w-3xl">
          <div className="rounded-lg bg-white p-8 text-center shadow-lg">
            <span className="mb-4 block text-5xl">🎨</span>
            <h2 className="mb-2 text-2xl font-bold text-gray-900">
              White-Label Branding
            </h2>
            <p className="mx-auto mb-6 max-w-md text-gray-500">
              Customize your reports with your organization's logo, brand
              colors, and custom email sender information.
            </p>
            <UpgradeCTA
              feature="whiteLabel"
              title="White-Label Branding"
              description="Customize reports with your brand identity for a seamless client experience"
              targetTier="enterprise"
              variant="card"
            />
          </div>
        </div>
      </div>
    );
  }

  // Basic role check - only admins and owners can manage branding
  // Note: Full role checking should be done server-side with requireRole
  const userRole = membership?.role;
  const canManageBranding = userRole === "admin" || userRole === "org:admin";

  if (!canManageBranding) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-red-500">
          Access Denied: Only organization admins can manage branding settings.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12 sm:px-6 lg:px-8">
      <Head>
        <title>Branding Settings - {organization?.name || "FunnelLIFT AI"}</title>
      </Head>
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-extrabold text-gray-900">
          Organization Branding Settings
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Customize your reports with your organization's logo and brand colors.
        </p>

        <form onSubmit={handleSave} className="mt-8 space-y-6">
          {error && (
            <div
              className="relative rounded border border-red-400 bg-red-100 px-4 py-3 text-red-700"
              role="alert"
            >
              <strong className="font-bold">Error!</strong>
              <span className="block sm:inline"> {error}</span>
            </div>
          )}
          {success && (
            <div
              className="relative rounded border border-green-400 bg-green-100 px-4 py-3 text-green-700"
              role="alert"
            >
              <strong className="font-bold">Success!</strong>
              <span className="block sm:inline"> {success}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="logo-upload"
              className="block text-sm font-medium text-gray-700"
            >
              Organization Logo
            </label>
            <div className="mt-1 flex items-center space-x-4">
              {settings.logo_url ? (
                <img
                  src={settings.logo_url}
                  alt="Organization Logo"
                  className="h-20 w-20 object-contain"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-md border border-gray-300 bg-gray-100 text-gray-500">
                  No Logo
                </div>
              )}
              <input
                id="logo-upload"
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                disabled={saving}
                className="block w-full text-sm text-gray-500 file:mr-4 file:rounded-md file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
              />
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Upload a PNG, JPG, GIF, SVG, or WebP. Max 500KB.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <label
                htmlFor="brand-color"
                className="block text-sm font-medium text-gray-700"
              >
                Primary Color
              </label>
              <div className="mt-1 flex items-center space-x-3">
                <input
                  id="brand-color"
                  type="color"
                  value={settings.brand_primary_color || "#6366F1"}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      brand_primary_color: e.target.value,
                    })
                  }
                  disabled={saving}
                  className="h-10 w-10 cursor-pointer rounded-md border border-gray-300"
                />
                <input
                  type="text"
                  value={settings.brand_primary_color || "#6366F1"}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      brand_primary_color: e.target.value,
                    })
                  }
                  disabled={saving}
                  className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                Main brand color for headers and buttons.
              </p>
            </div>

            <div>
              <label
                htmlFor="secondary-color"
                className="block text-sm font-medium text-gray-700"
              >
                Secondary Color
              </label>
              <div className="mt-1 flex items-center space-x-3">
                <input
                  id="secondary-color"
                  type="color"
                  value={settings.brand_secondary_color || "#10B981"}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      brand_secondary_color: e.target.value,
                    })
                  }
                  disabled={saving}
                  className="h-10 w-10 cursor-pointer rounded-md border border-gray-300"
                />
                <input
                  type="text"
                  value={settings.brand_secondary_color || "#10B981"}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      brand_secondary_color: e.target.value,
                    })
                  }
                  disabled={saving}
                  className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                Accent color for highlights and CTAs.
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="favicon-url"
              className="block text-sm font-medium text-gray-700"
            >
              Favicon URL
            </label>
            <input
              id="favicon-url"
              type="url"
              placeholder="https://example.com/favicon.ico"
              value={settings.favicon_url || ""}
              onChange={e =>
                setSettings({
                  ...settings,
                  favicon_url: e.target.value || null,
                })
              }
              disabled={saving}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
            />
            <p className="mt-2 text-xs text-gray-500">
              Custom favicon for white-label reports (ICO, PNG, or SVG).
            </p>
          </div>

          <div className="border-t border-gray-200 pt-6">
            <h3 className="text-lg font-medium text-gray-900">
              Email Customization
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Customize how scheduled report emails appear to recipients.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label
                  htmlFor="email-from-name"
                  className="block text-sm font-medium text-gray-700"
                >
                  Sender Name
                </label>
                <input
                  id="email-from-name"
                  type="text"
                  placeholder="Your Company Name"
                  value={settings.email_from_name || ""}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      email_from_name: e.target.value || null,
                    })
                  }
                  disabled={saving}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                />
                <p className="mt-2 text-xs text-gray-500">
                  Display name for report emails.
                </p>
              </div>

              <div>
                <label
                  htmlFor="email-reply-to"
                  className="block text-sm font-medium text-gray-700"
                >
                  Reply-To Email
                </label>
                <input
                  id="email-reply-to"
                  type="email"
                  placeholder="reports@yourcompany.com"
                  value={settings.email_reply_to || ""}
                  onChange={e =>
                    setSettings({
                      ...settings,
                      email_reply_to: e.target.value || null,
                    })
                  }
                  disabled={saving}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                />
                <p className="mt-2 text-xs text-gray-500">
                  Where replies to report emails should go.
                </p>
              </div>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex justify-center rounded-md border border-transparent bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default OrgBrandingSettingsPage;
