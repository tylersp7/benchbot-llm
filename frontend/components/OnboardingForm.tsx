import { useCallback, useEffect, useMemo, useState } from "react";
import { regenerateDashboardConfig } from "@/lib/client/dashboard-regenerate";
import { PROVIDERS } from "@/lib/providers-registry";

type Mode = "essentials" | "pro" | "simplified";

type FormState = {
  industry: string;
  geography: string;
  goals: string[];
  experienceLevel: string;
  mode: Mode;
  dataSources: string[];
};

type ApiResponse =
  | { ok: true; dashboardConfigId: string; onboardingId: string }
  | { ok: false; error: string };

const GOAL_OPTIONS = [
  "Increase leads",
  "Increase revenue",
  "Improve ROAS",
  "Lower ad cost",
  "Get better customer targeting",
  "Track performance more clearly",
];

const DATA_SOURCE_OPTIONS = [
  "google_ads",
  "meta_ads",
  "linkedin_ads",
  "tiktok_ads",
  "bing_ads",
  "snapchat_ads",
  "pinterest_ads",
  "reddit_ads",
  "ga4",
  "gsc",
  "gbp_insights",
  "shopify",
  "woocommerce",
  "bigcommerce",
  "hubspot",
  "salesforce",
  "zoho_crm",
  "pipedrive",
  "activecampaign",
  "mailchimp",
  "constant_contact",
  "sendinblue",
  "quickbooks",
  "xero",
  "stripe",
  "paypal",
];

const MODES: Mode[] = ["essentials", "pro", "simplified"];

export function OnboardingForm() {
  const [form, setForm] = useState<FormState>({
    industry: "",
    geography: "",
    goals: [],
    experienceLevel: "Beginner",
    mode: "essentials",
    dataSources: [],
  });
  const [status, setStatus] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState<string>("");
  const [userTouchedSources, setUserTouchedSources] = useState(false);
  const [kpiHints, setKpiHints] = useState<{ kpis: string[]; widgetHints: string[] } | null>(null);
  const [kpiLoading, setKpiLoading] = useState(false);
  const [kpiError, setKpiError] = useState<string | null>(null);

  const goalsPayload = useMemo(() => form.goals, [form.goals]);

  const submit = useCallback(
    async (payload: FormState): Promise<ApiResponse> => {
      const res = await fetch("/api/onboarding/create-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          industry: payload.industry || undefined,
          geography: payload.geography || undefined,
          goals: payload.goals,
          experienceLevel: payload.experienceLevel,
          mode: payload.mode,
          dataSources: payload.dataSources,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        return { ok: false, error: body.error ?? "Failed to create config" };
      }

      const body = await res.json();
      return {
        ok: true,
        dashboardConfigId: body.dashboardConfigId,
        onboardingId: body.onboardingId,
      };
    },
    []
  );

  const regenerate = useCallback(
    async (nextDataSources: string[]) => {
      if (goalsPayload.length === 0) return; // require goals per API contract
      await regenerateDashboardConfig({
        dataSources: nextDataSources,
        goals: goalsPayload,
        mode: form.mode,
        industry: form.industry || undefined,
        geography: form.geography || undefined,
      });
    },
    [form.geography, form.industry, form.mode, goalsPayload]
  );

  useEffect(() => {
    if (status === "success") {
      void regenerate(form.dataSources);
    }
  }, [form.dataSources, status, regenerate]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatus("submitting");
    setMessage("");

    if (form.goals.length === 0) {
      setStatus("error");
      setMessage("Select at least one goal.");
      return;
    }

    const result = await submit(form);
    if (result.ok) {
      setStatus("success");
      setMessage("Onboarding saved and dashboard generated.");
    } else {
      setStatus("error");
      setMessage(result.error);
    }
  };

  const toggleGoal = (goal: string) => {
    setForm(prev => {
      const exists = prev.goals.includes(goal);
      return {
        ...prev,
        goals: exists
          ? prev.goals.filter(g => g !== goal)
          : [...prev.goals, goal],
      };
    });
  };

  const toggleDataSource = (source: string) => {
    setUserTouchedSources(true);
    setForm(prev => {
      const exists = prev.dataSources.includes(source);
      return {
        ...prev,
        dataSources: exists
          ? prev.dataSources.filter(s => s !== source)
          : [...prev.dataSources, source],
      };
    });
  };

  const recommendedSources = useMemo(() => {
    const set = new Set<string>();
    const industry = form.industry.toLowerCase();
    const goals = form.goals.map(g => g.toLowerCase());

    if (industry.includes("ecom") || industry.includes("retail")) {
      ["shopify", "woocommerce", "google_ads", "meta_ads", "ga4", "gsc"].forEach(s => set.add(s));
    }
    if (industry.includes("service") || industry.includes("home")) {
      ["google_ads", "meta_ads", "linkedin_ads", "gsc", "gbp_insights", "hubspot"].forEach(s => set.add(s));
    }
    if (goals.some(g => g.includes("lead"))) {
      ["google_ads", "meta_ads", "linkedin_ads", "hubspot", "gsc"].forEach(s => set.add(s));
    }
    if (goals.some(g => g.includes("revenue") || g.includes("roas"))) {
      ["google_ads", "meta_ads", "ga4", "shopify", "quickbooks", "stripe", "paypal"].forEach(s => set.add(s));
    }
    if (goals.some(g => g.includes("cost"))) {
      ["google_ads", "meta_ads", "tiktok_ads"].forEach(s => set.add(s));
    }
    if (goals.some(g => g.includes("email"))) {
      ["mailchimp", "activecampaign", "constant_contact"].forEach(s => set.add(s));
    }
    if (industry.includes("finance") || industry.includes("pay")) {
      ["quickbooks", "xero", "stripe", "paypal"].forEach(s => set.add(s));
    }

    return Array.from(set);
  }, [form.industry, form.goals]);

  useEffect(() => {
    if (!form.goals.length) {
      setKpiHints(null);
      setKpiError(null);
      return;
    }

    const controller = new AbortController();
    setKpiLoading(true);
    setKpiError(null);

    fetch("/api/onboarding/kpi-hints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        goals: form.goals,
        industry: form.industry || undefined,
        dataSources: form.dataSources,
      }),
      signal: controller.signal,
    })
      .then(async response => {
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error ?? "Unable to load KPI hints");
        }
        return response.json();
      })
      .then(data => {
        setKpiHints(data.result);
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        setKpiError((error as Error).message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setKpiLoading(false);
        }
      });

    return () => controller.abort();
  }, [form.goals, form.industry, form.dataSources]);

  useEffect(() => {
    if (!userTouchedSources && form.dataSources.length === 0 && recommendedSources.length) {
      setForm(prev => ({ ...prev, dataSources: recommendedSources }));
    }
  }, [form.dataSources.length, recommendedSources, userTouchedSources]);

  const labelForSource = (code: string) =>
    PROVIDERS.find(p => p.code === code)?.name ?? code.replace(/_/g, " ");

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-xl space-y-6 rounded-lg border border-gray-200 p-6"
    >
      <div>
        <label className="block text-sm font-semibold text-gray-800">
          Industry
        </label>
        <input
          type="text"
          value={form.industry}
          onChange={e =>
            setForm(prev => ({ ...prev, industry: e.target.value }))
          }
          className="mt-1 w-full rounded border border-gray-300 p-2"
          placeholder="e.g. Home Services"
        />
      </div>

      <div>
        <label className="block text-sm font-semibold text-gray-800">
          Geography
        </label>
        <input
          type="text"
          value={form.geography}
          onChange={e =>
            setForm(prev => ({ ...prev, geography: e.target.value }))
          }
          className="mt-1 w-full rounded border border-gray-300 p-2"
          placeholder="e.g. Local, AZ, National"
        />
      </div>

      <div>
        <span className="block text-sm font-semibold text-gray-800">Goals</span>
        <div className="mt-2 grid grid-cols-1 gap-2">
          {GOAL_OPTIONS.map(goal => (
            <label
              key={goal}
              className="flex items-center gap-2 text-sm text-gray-800"
            >
              <input
                type="checkbox"
                checked={form.goals.includes(goal)}
                onChange={() => toggleGoal(goal)}
              />
              {goal}
              </label>
          ))}
        </div>
        {kpiHints && (
          <div className="mt-3 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-3 text-xs text-gray-700">
            <p className="text-sm font-semibold text-gray-800">Suggested KPIs</p>
            <p className="text-sm text-gray-700">
              {kpiHints.kpis.join(", ")} {kpiLoading && <span className="text-gray-500">(refreshing…)</span>}
            </p>
            {kpiHints.widgetHints.length > 0 && (
              <p className="mt-1 text-gray-600">Widget hints: {kpiHints.widgetHints.join(" • ")}</p>
            )}
          </div>
        )}
        {kpiError && <p className="mt-1 text-xs text-red-600">{kpiError}</p>}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-semibold text-gray-800">
            Experience Level
          </label>
          <select
            value={form.experienceLevel}
            onChange={e =>
              setForm(prev => ({ ...prev, experienceLevel: e.target.value }))
            }
            className="mt-1 w-full rounded border border-gray-300 p-2"
          >
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-800">
            Mode
          </label>
          <select
            value={form.mode}
            onChange={e =>
              setForm(prev => ({ ...prev, mode: e.target.value as Mode }))
            }
            className="mt-1 w-full rounded border border-gray-300 p-2"
          >
            {MODES.map(mode => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <span className="block text-sm font-semibold text-gray-800">
          Connected Data Sources
        </span>
        {!userTouchedSources && recommendedSources.length > 0 && (
          <p className="mt-1 text-xs text-emerald-700">
            Recommended for you: {recommendedSources.slice(0, 5).join(", ")}
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          {DATA_SOURCE_OPTIONS.map(source => (
            <label
              key={source}
              className="flex items-center gap-2 text-sm text-gray-800"
            >
              <input
                type="checkbox"
                checked={form.dataSources.includes(source)}
                onChange={() => toggleDataSource(source)}
              />
              <span className={recommendedSources.includes(source) ? "font-semibold text-emerald-800" : ""}>
                {labelForSource(source)}
              </span>
            </label>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={status === "submitting"}
        className="inline-flex items-center justify-center rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {status === "submitting" ? "Saving..." : "Save & Generate Dashboard"}
      </button>

      {message && (
        <div
          className={`rounded border p-3 text-sm ${
            status === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {message}
        </div>
      )}
    </form>
  );
}
