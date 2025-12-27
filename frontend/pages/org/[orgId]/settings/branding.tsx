import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { useUser, useOrganization } from "@clerk/nextjs";

interface BrandingSettings {
  logo_url: string | null;
  brand_primary_color: string | null;
}

const OrgBrandingSettingsPage: React.FC = () => {
  const router = useRouter();
  const { orgId } = router.query;
  const { isLoaded, isSignedIn, user } = useUser();
  const { organization } = useOrganization();

  const [settings, setSettings] = useState<BrandingSettings>({
    logo_url: null,
    brand_primary_color: "#6366F1", // Default to Indigo-500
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
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "An unknown error occurred.");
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
      setError(err instanceof Error ? err.message : "An unknown error occurred while saving.");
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

    if (file.size > 500 * 1024) { // 500KB limit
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  // Basic role check (can be enhanced with requireRole from server/auth)
  const isAdmin = organization?.membershipRequests.some(
    (member: any) => member.publicUserData.userId === user?.id && member.role === 'admin'
  );
  const isOwner = organization?.ownerId === user?.id;

  if (!isAdmin && !isOwner) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-red-500">Access Denied: Only organization admins or owners can manage branding settings.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Head>
        <title>Branding Settings - {organization?.name || "BenchBot"}</title>
      </Head>
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-extrabold text-gray-900">
          Organization Branding Settings
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Customize your reports with your organization's logo and brand colors.
        </p>

        <form onSubmit={handleSave} className="mt-8 space-y-6">
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative" role="alert">
              <strong className="font-bold">Error!</strong>
              <span className="block sm:inline"> {error}</span>
            </div>
          )}
          {success && (
            <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded relative" role="alert">
              <strong className="font-bold">Success!</strong>
              <span className="block sm:inline"> {success}</span>
            </div>
          )}

          <div>
            <label htmlFor="logo-upload" className="block text-sm font-medium text-gray-700">
              Organization Logo
            </label>
            <div className="mt-1 flex items-center space-x-4">
              {settings.logo_url ? (
                <img src={settings.logo_url} alt="Organization Logo" className="h-20 w-20 object-contain" />
              ) : (
                <div className="h-20 w-20 flex items-center justify-center border border-gray-300 rounded-md bg-gray-100 text-gray-500">
                  No Logo
                </div>
              )}
              <input
                id="logo-upload"
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                disabled={saving}
                className="block w-full text-sm text-gray-500
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-md file:border-0
                  file:text-sm file:font-semibold
                  file:bg-indigo-50 file:text-indigo-700
                  hover:file:bg-indigo-100"
              />
            </div>
            <p className="mt-2 text-xs text-gray-500">Upload a PNG, JPG, GIF, SVG, or WebP. Max 500KB.</p>
          </div>

          <div>
            <label htmlFor="brand-color" className="block text-sm font-medium text-gray-700">
              Brand Primary Color
            </label>
            <div className="mt-1 flex items-center space-x-3">
              <input
                id="brand-color"
                type="color"
                value={settings.brand_primary_color || "#6366F1"}
                onChange={(e) => setSettings({ ...settings, brand_primary_color: e.target.value })}
                disabled={saving}
                className="h-10 w-10 rounded-md border border-gray-300 cursor-pointer"
              />
              <input
                type="text"
                value={settings.brand_primary_color || "#6366F1"}
                onChange={(e) => setSettings({ ...settings, brand_primary_color: e.target.value })}
                disabled={saving}
                className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              />
            </div>
            <p className="mt-2 text-xs text-gray-500">Select your primary brand color (e.g., #6366F1).</p>
          </div>

          <div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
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
