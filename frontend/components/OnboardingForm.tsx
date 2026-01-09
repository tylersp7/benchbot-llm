import { useCallback, useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { PROVIDERS } from "@/lib/providers-registry";
import { normalizeWebsiteUrl } from "@/lib/utils/url-utils";

// OAuth connect URL mapping
const getConnectUrl = (source: string, shopDomain?: string): string | null => {
  switch (source) {
    // Google services (use single Google OAuth endpoint with source param)
    case "google_ads":
      return "/api/connect/google/authorize?source=google_ads";
    case "ga4":
      return "/api/connect/google/authorize?source=ga4";
    case "gsc":
      return "/api/connect/google/authorize?source=gsc";
    case "gbp_insights":
      return "/api/connect/google/authorize?source=gbp_insights";
    // Ads platforms
    case "meta_ads":
      return "/api/connect/meta/authorize";
    case "linkedin_ads":
      return "/api/connect/linkedin/authorize";
    case "tiktok_ads":
      return "/api/connect/tiktok/authorize";
    case "bing_ads":
      return "/api/connect/bing/authorize";
    case "snapchat_ads":
      return "/api/connect/snapchat/authorize";
    case "pinterest_ads":
      return "/api/connect/pinterest/authorize";
    case "reddit_ads":
      return "/api/connect/reddit/authorize";
    // Ecommerce
    case "shopify":
      return shopDomain
        ? `/api/connect/shopify/authorize?shop=${encodeURIComponent(shopDomain)}`
        : null;
    case "bigcommerce":
      return "/api/connect/bigcommerce/authorize";
    // CRM
    case "hubspot":
      return "/api/connect/hubspot/authorize";
    case "salesforce":
      return "/api/connect/salesforce/authorize";
    case "zoho_crm":
      return "/api/connect/zoho/authorize";
    case "pipedrive":
      return "/api/connect/pipedrive/authorize";
    case "activecampaign":
      return "/api/connect/activecampaign/authorize";
    // Email
    case "mailchimp":
      return "/api/connect/mailchimp/authorize";
    case "constant_contact":
      return "/api/connect/constantcontact/authorize";
    // Payments/Accounting
    case "quickbooks":
      return "/api/connect/quickbooks/authorize";
    case "xero":
      return "/api/connect/xero/authorize";
    case "stripe":
      return "/api/connect/stripe/authorize";
    case "paypal":
      return "/api/connect/paypal/authorize";
    default:
      return null;
  }
};

type ExperienceLevel = "Beginner" | "Intermediate" | "Advanced";
type GeographyScope = "local" | "regional" | "national" | "international";
type BudgetRange = "under_500" | "500_2k" | "2k_10k" | "10k_plus";
type PrimaryGoal = "leads" | "sales" | "calls" | "store_visits" | "awareness";

type FormState = {
  currentStep: number;
  industry: string;
  geographyScope: GeographyScope;
  geographyLocations: string[];
  goals: string[];
  experienceLevel: ExperienceLevel;
  connectedSources: string[];
  // New simplified onboarding fields
  websiteUrl: string;
  budgetRange: BudgetRange | "";
  primaryGoal: PrimaryGoal | "";
  topServices: string;
  competitors: string[];
  successMeasure: string;
  showAdvancedFields: boolean;
};

type DataSourceStatus = {
  sourceType: string;
  status: "connected" | "pending" | "error" | "disconnected";
  lastSyncAt?: string | null;
  lastErrorMessage?: string | null;
};

type ApiResponse = { ok: true; message: string } | { ok: false; error: string };

/**
 * Industry taxonomy with categories and subcategories
 * Stable IDs for forecasting and analytics
 */
interface IndustryCategory {
  value: string;
  label: string;
  subcategories?: { value: string; label: string }[];
}

const INDUSTRY_TAXONOMY: IndustryCategory[] = [
  {
    value: "professional_services",
    label: "Professional Services",
    subcategories: [
      { value: "professional_services.marketing_agency", label: "Marketing Agency" },
      { value: "professional_services.consulting", label: "Consulting" },
      { value: "professional_services.accounting", label: "Accounting / CPA" },
      { value: "professional_services.legal", label: "Legal Services" },
      { value: "professional_services.hr_staffing", label: "HR / Staffing" },
      { value: "professional_services.other", label: "Other Professional Services" },
    ],
  },
  {
    value: "home_services",
    label: "Home Services",
    subcategories: [
      { value: "home_services.hvac", label: "HVAC" },
      { value: "home_services.plumbing", label: "Plumbing" },
      { value: "home_services.roofing", label: "Roofing" },
      { value: "home_services.electrical", label: "Electrical" },
      { value: "home_services.landscaping", label: "Landscaping" },
      { value: "home_services.cleaning", label: "Cleaning" },
      { value: "home_services.other", label: "Other Home Services" },
    ],
  },
  {
    value: "ecommerce",
    label: "Ecommerce",
    subcategories: [
      { value: "ecommerce.dtc", label: "DTC / Direct to Consumer" },
      { value: "ecommerce.marketplace", label: "Marketplace Seller" },
      { value: "ecommerce.subscription", label: "Subscription Box" },
      { value: "ecommerce.dropship", label: "Dropshipping" },
      { value: "ecommerce.other", label: "Other Ecommerce" },
    ],
  },
  {
    value: "saas",
    label: "SaaS / Software",
    subcategories: [
      { value: "saas.b2b", label: "B2B SaaS" },
      { value: "saas.b2c", label: "Consumer Apps" },
      { value: "saas.developer_tools", label: "Developer Tools" },
      { value: "saas.other", label: "Other Software" },
    ],
  },
  {
    value: "healthcare",
    label: "Healthcare",
    subcategories: [
      { value: "healthcare.medical_practice", label: "Medical Practice" },
      { value: "healthcare.dental", label: "Dental" },
      { value: "healthcare.mental_health", label: "Mental Health / Therapy" },
      { value: "healthcare.med_spa", label: "Med Spa / Aesthetics" },
      { value: "healthcare.other", label: "Other Healthcare" },
    ],
  },
  {
    value: "real_estate",
    label: "Real Estate",
    subcategories: [
      { value: "real_estate.residential", label: "Residential Agent" },
      { value: "real_estate.commercial", label: "Commercial Real Estate" },
      { value: "real_estate.property_management", label: "Property Management" },
      { value: "real_estate.other", label: "Other Real Estate" },
    ],
  },
  {
    value: "financial_services",
    label: "Financial Services",
    subcategories: [
      { value: "financial_services.wealth_management", label: "Wealth Management" },
      { value: "financial_services.insurance", label: "Insurance" },
      { value: "financial_services.mortgage", label: "Mortgage / Lending" },
      { value: "financial_services.other", label: "Other Financial Services" },
    ],
  },
  {
    value: "education",
    label: "Education",
    subcategories: [
      { value: "education.online_courses", label: "Online Courses" },
      { value: "education.tutoring", label: "Tutoring" },
      { value: "education.schools", label: "Schools / Institutions" },
      { value: "education.other", label: "Other Education" },
    ],
  },
  {
    value: "hospitality",
    label: "Hospitality / Travel",
    subcategories: [
      { value: "hospitality.hotels", label: "Hotels / Lodging" },
      { value: "hospitality.restaurants", label: "Restaurants" },
      { value: "hospitality.travel", label: "Travel / Tourism" },
      { value: "hospitality.other", label: "Other Hospitality" },
    ],
  },
  {
    value: "fitness_wellness",
    label: "Fitness / Wellness",
    subcategories: [
      { value: "fitness_wellness.gym", label: "Gym / Fitness Studio" },
      { value: "fitness_wellness.personal_training", label: "Personal Training" },
      { value: "fitness_wellness.spa", label: "Spa / Wellness Center" },
      { value: "fitness_wellness.other", label: "Other Fitness/Wellness" },
    ],
  },
  {
    value: "automotive",
    label: "Automotive",
    subcategories: [
      { value: "automotive.dealership", label: "Dealership" },
      { value: "automotive.repair", label: "Auto Repair" },
      { value: "automotive.parts", label: "Parts / Accessories" },
      { value: "automotive.other", label: "Other Automotive" },
    ],
  },
  {
    value: "nonprofit",
    label: "Nonprofit",
    subcategories: [
      { value: "nonprofit.charity", label: "Charity / Foundation" },
      { value: "nonprofit.religious", label: "Religious Organization" },
      { value: "nonprofit.other", label: "Other Nonprofit" },
    ],
  },
  {
    value: "other",
    label: "Other",
  },
];

// Quick lookup for parent category
const getIndustryCategory = (value: string): string | null => {
  if (!value) return null;
  const parts = value.split(".");
  return parts[0] || null;
};

const GEOGRAPHY_SCOPE_OPTIONS = [
  { value: "local", label: "Local", description: "Single city or metro area" },
  {
    value: "regional",
    label: "Regional",
    description: "Multiple cities or a state",
  },
  { value: "national", label: "National", description: "Entire country" },
  {
    value: "international",
    label: "International",
    description: "Multiple countries",
  },
];

const US_STATES = [
  "Alabama",
  "Alaska",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "Florida",
  "Georgia",
  "Hawaii",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
];

const MAJOR_METROS = [
  "New York, NY",
  "Los Angeles, CA",
  "Chicago, IL",
  "Houston, TX",
  "Phoenix, AZ",
  "Philadelphia, PA",
  "San Antonio, TX",
  "San Diego, CA",
  "Dallas, TX",
  "San Jose, CA",
  "Austin, TX",
  "Jacksonville, FL",
  "Fort Worth, TX",
  "Columbus, OH",
  "Charlotte, NC",
  "San Francisco, CA",
  "Indianapolis, IN",
  "Seattle, WA",
  "Denver, CO",
  "Boston, MA",
  "Nashville, TN",
  "Portland, OR",
  "Las Vegas, NV",
  "Detroit, MI",
  "Atlanta, GA",
  "Miami, FL",
  "Minneapolis, MN",
  "Tampa, FL",
  "Orlando, FL",
  "Sacramento, CA",
];

const GOAL_OPTIONS = [
  { value: "increase_leads", label: "Increase leads" },
  { value: "increase_revenue", label: "Increase revenue" },
  { value: "improve_roas", label: "Improve ROAS" },
  { value: "lower_cost", label: "Lower ad cost" },
  { value: "better_targeting", label: "Get better customer targeting" },
  { value: "track_performance", label: "Track performance more clearly" },
];

const PRIMARY_GOAL_OPTIONS = [
  {
    value: "leads",
    label: "Generate Leads",
    description: "Form submissions, phone calls, consultations",
  },
  {
    value: "sales",
    label: "Drive Sales",
    description: "Ecommerce transactions, revenue",
  },
  {
    value: "calls",
    label: "Get Phone Calls",
    description: "Direct calls to your business",
  },
  {
    value: "store_visits",
    label: "Store Visits",
    description: "Foot traffic to physical locations",
  },
  {
    value: "awareness",
    label: "Brand Awareness",
    description: "Reach and impressions",
  },
];

const BUDGET_RANGE_OPTIONS = [
  {
    value: "under_500",
    label: "Under $500/mo",
    description: "Just getting started",
  },
  {
    value: "500_2k",
    label: "$500 - $2,000/mo",
    description: "Growing steadily",
  },
  { value: "2k_10k", label: "$2,000 - $10,000/mo", description: "Scaling up" },
  {
    value: "10k_plus",
    label: "$10,000+/mo",
    description: "Established budget",
  },
];

// Data sources organized by tier per spec
const TIER_1_SOURCES = ["google_ads", "ga4", "gsc"]; // Must support in V1
const TIER_2_SOURCES = ["meta_ads", "shopify"]; // Optional if easy
const TIER_3_SOURCES = [
  // Park until later
  "hubspot",
  "salesforce",
  "linkedin_ads",
  "tiktok_ads",
  "bing_ads",
  "snapchat_ads",
  "pinterest_ads",
  "reddit_ads",
  "woocommerce",
  "bigcommerce",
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
  "gbp_insights",
];

// Default connectors to show when none are connected (most popular)
const _DEFAULT_DATA_SOURCES = [
  "google_ads",
  "meta_ads",
  "ga4",
  "shopify",
  "hubspot",
  "mailchimp",
];

// All available data sources (excluding CSV - it's handled separately)
const ALL_DATA_SOURCES = [
  ...TIER_1_SOURCES,
  ...TIER_2_SOURCES,
  ...TIER_3_SOURCES.filter(s => !["hubspot", "mailchimp"].includes(s)), // hubspot, mailchimp already in defaults
];

// Industry-based source recommendations (keyed by parent category)
// Uses getIndustryCategory() to extract parent from values like "home_services.hvac"
const INDUSTRY_SOURCE_RECOMMENDATIONS: Record<string, string[]> = {
  home_services: ["google_ads", "meta_ads", "ga4", "gsc"],
  ecommerce: ["google_ads", "meta_ads", "shopify", "ga4", "stripe"],
  real_estate: ["google_ads", "meta_ads", "ga4", "hubspot"],
  healthcare: ["google_ads", "ga4", "gsc", "hubspot"],
  financial_services: ["google_ads", "linkedin_ads", "ga4", "hubspot"],
  saas: ["google_ads", "linkedin_ads", "ga4", "hubspot", "stripe"],
  education: ["google_ads", "meta_ads", "ga4", "mailchimp"],
  hospitality: ["google_ads", "meta_ads", "ga4", "gsc"],
  automotive: ["google_ads", "meta_ads", "ga4", "gsc"],
  fitness_wellness: ["google_ads", "meta_ads", "ga4", "stripe"],
  professional_services: ["google_ads", "linkedin_ads", "ga4", "hubspot"],
  nonprofit: ["google_ads", "meta_ads", "ga4", "mailchimp"],
};

// Goal-based source recommendations
const GOAL_SOURCE_RECOMMENDATIONS: Record<string, string[]> = {
  leads: ["google_ads", "meta_ads", "linkedin_ads", "hubspot"],
  sales: ["google_ads", "meta_ads", "shopify", "stripe"],
  calls: ["google_ads", "meta_ads", "ga4"],
  store_visits: ["google_ads", "meta_ads", "ga4", "gsc"],
  awareness: ["google_ads", "meta_ads", "ga4"],
};

// Source category labels for grouping
const SOURCE_CATEGORIES: Record<string, { label: string; sources: string[] }> =
  {
    ads: {
      label: "Advertising Platforms",
      sources: [
        "google_ads",
        "meta_ads",
        "linkedin_ads",
        "tiktok_ads",
        "bing_ads",
        "snapchat_ads",
        "pinterest_ads",
        "reddit_ads",
      ],
    },
    analytics: {
      label: "Analytics & Search",
      sources: ["ga4", "gsc", "gbp_insights"],
    },
    ecommerce: {
      label: "Ecommerce",
      sources: ["shopify", "woocommerce", "bigcommerce", "stripe", "paypal"],
    },
    crm: {
      label: "CRM & Email",
      sources: [
        "hubspot",
        "salesforce",
        "zoho_crm",
        "pipedrive",
        "activecampaign",
        "mailchimp",
        "constant_contact",
        "sendinblue",
      ],
    },
    accounting: { label: "Accounting", sources: ["quickbooks", "xero"] },
  };

type OnboardingFormProps = {
  initialStep?: number;
};

export function OnboardingForm({ initialStep = 1 }: OnboardingFormProps) {
  const [form, setForm] = useState<FormState>({
    currentStep: initialStep,
    industry: "",
    geographyScope: "local",
    geographyLocations: [],
    goals: [],
    experienceLevel: "Beginner",
    connectedSources: [],
    // New simplified onboarding fields
    websiteUrl: "",
    budgetRange: "",
    primaryGoal: "",
    topServices: "",
    competitors: [],
    successMeasure: "",
    showAdvancedFields: false,
  });
  const [status, setStatus] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState<string>("");
  const [showAllSources, setShowAllSources] = useState(false);
  const [shopifyModal, setShopifyModal] = useState<{
    open: boolean;
    shopDomain: string;
  }>({ open: false, shopDomain: "" });
  const [isLoading, setIsLoading] = useState(true);
  const [dataSourceStatus, setDataSourceStatus] = useState<DataSourceStatus[]>(
    []
  );
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const router = useRouter();

  // Live URL validation - provides instant feedback as user types
  const urlValidation = useMemo(() => {
    return normalizeWebsiteUrl(form.websiteUrl);
  }, [form.websiteUrl]);

  // Load existing answers and data source status on mount
  useEffect(() => {
    const loadExistingData = async () => {
      try {
        // Load onboarding answers
        const answersRes = await fetch("/api/onboarding/answers");
        if (answersRes.ok) {
          const { data } = await answersRes.json();
          if (data) {
            // Parse geography if it's stored as string (e.g., "Local: Austin, TX")
            let geographyScope: GeographyScope = "local";
            let geographyLocations: string[] = [];
            if (data.geography) {
              const geoStr =
                typeof data.geography === "string"
                  ? data.geography
                  : String(data.geography);
              if (geoStr.startsWith("Local:")) {
                geographyScope = "local";
                geographyLocations = geoStr
                  .replace("Local:", "")
                  .trim()
                  .split(", ")
                  .filter(Boolean);
              } else if (geoStr.startsWith("Regional:")) {
                geographyScope = "regional";
                geographyLocations = geoStr
                  .replace("Regional:", "")
                  .trim()
                  .split(", ")
                  .filter(Boolean);
              } else if (geoStr.toLowerCase().includes("national")) {
                geographyScope = "national";
              } else if (geoStr.toLowerCase().includes("international")) {
                geographyScope = "international";
              }
            }

            setForm(prev => ({
              ...prev,
              industry: data.industry || "",
              geographyScope,
              geographyLocations,
              goals: data.goals || [],
              experienceLevel: data.experience_level || "Beginner",
              // Load new simplified onboarding fields
              websiteUrl: data.website_url || "",
              budgetRange: data.budget_range || "",
              primaryGoal: data.primary_goal || "",
              topServices: data.top_services || "",
              competitors: data.competitors || [],
              successMeasure: data.success_measure || "",
            }));
          }
        }

        // Load data source status
        const statusRes = await fetch("/api/data-sources/status");
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          if (statusData.dataSources) {
            const statuses: DataSourceStatus[] = statusData.dataSources.map(
              (ds: { sourceType: string; status: string }) => ({
                sourceType: ds.sourceType,
                status: ds.status as DataSourceStatus["status"],
              })
            );
            // Add detailed info from summaries if available
            if (statusData.summaries) {
              statusData.summaries.forEach(
                (summary: {
                  source: string;
                  lastSyncAt: string | null;
                  lastErrorMessage: string | null;
                }) => {
                  const existing = statuses.find(
                    s => s.sourceType === summary.source
                  );
                  if (existing) {
                    existing.lastSyncAt = summary.lastSyncAt;
                    existing.lastErrorMessage = summary.lastErrorMessage;
                  }
                }
              );
            }
            setDataSourceStatus(statuses);
            // Update connected sources in form
            const connected = statuses
              .filter(s => s.status === "connected" || s.status === "pending")
              .map(s => s.sourceType);
            setForm(prev => ({ ...prev, connectedSources: connected }));
          }
        }
      } catch (error) {
        console.error("Failed to load existing data:", error);
      } finally {
        setIsLoading(false);
      }
    };
    loadExistingData();
  }, []);

  // Handle disconnect
  const handleDisconnect = useCallback(async (source: string) => {
    if (
      !confirm(
        `Are you sure you want to disconnect ${labelForSource(source)}? You can reconnect later.`
      )
    ) {
      return;
    }

    setDisconnecting(source);
    try {
      const res = await fetch("/api/data-sources/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceType: source }),
      });

      if (res.ok) {
        // Update local state
        setDataSourceStatus(prev =>
          prev.map(ds =>
            ds.sourceType === source
              ? { ...ds, status: "disconnected" as const }
              : ds
          )
        );
        setForm(prev => ({
          ...prev,
          connectedSources: prev.connectedSources.filter(s => s !== source),
        }));
        setMessage(`Disconnected ${labelForSource(source)}`);
        setStatus("success");
      } else {
        const data = await res.json();
        setMessage(data.error || "Failed to disconnect");
        setStatus("error");
      }
    } catch {
      setMessage("Failed to disconnect");
      setStatus("error");
    } finally {
      setDisconnecting(null);
    }
  }, []);

  const labelForSource = (code: string) =>
    PROVIDERS.find(p => p.code === code)?.name ?? code.replace(/_/g, " ");

  // Handle connect button click
  const handleConnect = useCallback((source: string) => {
    if (source === "shopify") {
      // Show modal to collect shop domain
      setShopifyModal({ open: true, shopDomain: "" });
      return;
    }

    const url = getConnectUrl(source);
    if (url) {
      window.location.href = url;
    } else {
      setMessage(`Connection for ${source} is not yet available.`);
      setStatus("error");
    }
  }, []);

  // Handle Shopify connect after shop domain is entered
  const handleShopifyConnect = useCallback(() => {
    const domain = shopifyModal.shopDomain.trim();
    if (!domain) {
      setMessage("Please enter your Shopify store domain.");
      setStatus("error");
      return;
    }
    // Normalize domain - strip https:// and trailing slashes
    const normalized = domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
    const url = getConnectUrl("shopify", normalized);
    if (url) {
      window.location.href = url;
    }
  }, [shopifyModal.shopDomain]);

  // Toggle goal selection
  const toggleGoal = useCallback((goalValue: string) => {
    setForm(prev => ({
      ...prev,
      goals: prev.goals.includes(goalValue)
        ? prev.goals.filter(g => g !== goalValue)
        : [...prev.goals, goalValue],
    }));
  }, []);

  // Toggle location selection
  const toggleLocation = useCallback((location: string) => {
    setForm(prev => ({
      ...prev,
      geographyLocations: prev.geographyLocations.includes(location)
        ? prev.geographyLocations.filter(l => l !== location)
        : [...prev.geographyLocations, location],
    }));
  }, []);

  const submitOnboardingProfile = useCallback(
    async (
      payload: Omit<
        FormState,
        "currentStep" | "connectedSources" | "showAdvancedFields"
      >
    ): Promise<ApiResponse> => {
      // Compose geography string from scope and locations
      const geographyString =
        payload.geographyScope === "national"
          ? "National (US)"
          : payload.geographyScope === "international"
            ? "International"
            : payload.geographyLocations.length > 0
              ? `${payload.geographyScope === "local" ? "Local" : "Regional"}: ${payload.geographyLocations.join(", ")}`
              : payload.geographyScope;

      const mode = "essentials";

      try {
        const res = await fetch("/api/onboarding/answers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            industry: payload.industry || null,
            geography: geographyString || null,
            goals: payload.goals,
            experienceLevel: payload.experienceLevel,
            mode,
            // New simplified onboarding fields - use canonical URL
            websiteUrl: normalizeWebsiteUrl(payload.websiteUrl).canonical || null,
            budgetRange: payload.budgetRange || null,
            primaryGoal: payload.primaryGoal || null,
            topServices: payload.topServices || null,
            competitors:
              payload.competitors.length > 0 ? payload.competitors : null,
            successMeasure: payload.successMeasure || null,
            answers: {
              industry: payload.industry,
              geographyScope: payload.geographyScope,
              geographyLocations: payload.geographyLocations,
              goals: payload.goals,
              experienceLevel: payload.experienceLevel,
              websiteUrl: payload.websiteUrl,
              budgetRange: payload.budgetRange,
              primaryGoal: payload.primaryGoal,
              topServices: payload.topServices,
              competitors: payload.competitors,
              successMeasure: payload.successMeasure,
            },
          }),
        });

        const body = await res.json();

        if (!res.ok) {
          // Check for organization-related errors
          if (body.code === "NO_ORGANIZATION" || res.status === 403) {
            return {
              ok: false,
              error:
                body.error ||
                "Please create or select an organization first. Click your profile icon in the top right.",
            };
          }
          return { ok: false, error: body.error ?? "Failed to save profile" };
        }

        return { ok: true, message: "Profile saved successfully" };
      } catch (err) {
        console.error("Onboarding submit error:", err);
        return { ok: false, error: "Network error - please try again" };
      }
    },
    []
  );

  const handleGenerateDashboard = async () => {
    setStatus("submitting");
    setMessage("");

    try {
      const response = await fetch("/api/dashboard/auto-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}), // No body needed for now, as it fetches from DB
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(errorBody.error || "Failed to auto-generate dashboard");
      }

      setStatus("success");
      setMessage("Dashboard generated successfully!");
      router.push("/dashboard");
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    }
  };

  const handleNextStep = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatus("submitting");
    setMessage("");

    if (form.currentStep === 1) {
      // Validate required fields with URL normalization
      if (!urlValidation.isValid) {
        setStatus("error");
        setMessage(urlValidation.error || "Please enter a valid website URL.");
        return;
      }
      if (!form.primaryGoal) {
        setStatus("error");
        setMessage("Please select your primary goal.");
        return;
      }
      if (!form.budgetRange) {
        setStatus("error");
        setMessage("Please select your monthly ad budget range.");
        return;
      }
      if (form.goals.length === 0) {
        setStatus("error");
        setMessage("Please select at least one additional goal.");
        return;
      }
      const { showAdvancedFields, ...profileData } = form;
      const result = await submitOnboardingProfile(profileData);
      if (result.ok) {
        setForm(prev => ({ ...prev, currentStep: 2 }));
        setStatus("idle");
        setMessage("");
      } else {
        setStatus("error");
        setMessage(result.error);
      }
    }
    // Add logic for other steps here
  };

  const handlePrevStep = () => {
    setForm(prev => ({ ...prev, currentStep: prev.currentStep - 1 }));
  };

  const getSourceStatus = (code: string): DataSourceStatus | undefined =>
    dataSourceStatus.find(ds => ds.sourceType === code);

  // Get recommended sources based on industry and primary goal
  const getRecommendedSources = (): string[] => {
    const recommended = new Set<string>();

    // Add industry-based recommendations (use parent category for lookup)
    const industryCategory = getIndustryCategory(form.industry);
    if (industryCategory && INDUSTRY_SOURCE_RECOMMENDATIONS[industryCategory]) {
      INDUSTRY_SOURCE_RECOMMENDATIONS[industryCategory].forEach(s =>
        recommended.add(s)
      );
    }

    // Add goal-based recommendations
    if (form.primaryGoal && GOAL_SOURCE_RECOMMENDATIONS[form.primaryGoal]) {
      GOAL_SOURCE_RECOMMENDATIONS[form.primaryGoal].forEach(s =>
        recommended.add(s)
      );
    }

    // Always include Tier 1 sources
    TIER_1_SOURCES.forEach(s => recommended.add(s));

    return Array.from(recommended);
  };

  // Check if a source is newly connected (within last 24 hours)
  const isGatheringData = (source: string): boolean => {
    const status = getSourceStatus(source);
    if (status?.status !== "connected" || !status.lastSyncAt) return false;
    const syncTime = new Date(status.lastSyncAt).getTime();
    const hoursSinceSync = (Date.now() - syncTime) / (1000 * 60 * 60);
    return hoursSinceSync < 24;
  };

  // Get display status for a source
  const getDisplayStatus = (
    source: string
  ): {
    label: string;
    color: "green" | "yellow" | "red" | "blue" | "gray";
    message?: string;
  } => {
    const status = getSourceStatus(source);
    if (!status || status.status === "disconnected") {
      return { label: "Not connected", color: "gray" };
    }
    if (status.status === "error") {
      return {
        label: "Needs attention",
        color: "red",
        message: status.lastErrorMessage || "Connection error",
      };
    }
    if (status.status === "pending") {
      return { label: "Pending setup", color: "yellow" };
    }
    if (status.status === "connected") {
      if (isGatheringData(source)) {
        return {
          label: "Gathering data",
          color: "blue",
          message: "Check back in 24 hours for initial insights",
        };
      }
      return { label: "Connected", color: "green" };
    }
    return { label: "Unknown", color: "gray" };
  };

  const steps = [
    { id: 1, name: "Business Basics" },
    { id: 2, name: "Connect Data" },
  ];

  // Show loading state while fetching existing answers
  if (isLoading) {
    return (
      <div className="mx-auto flex max-w-xl items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent"></div>
        <span className="ml-3 text-gray-600">Loading your settings...</span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      {/* Progress Indicator */}
      <nav aria-label="Progress" className="mb-8">
        <ol role="list" className="flex items-center">
          {steps.map((step, stepIdx) => (
            <li
              key={step.name}
              className={`${stepIdx !== steps.length - 1 ? "pr-8 sm:pr-20" : ""} relative`}
            >
              {step.id < form.currentStep ? (
                <>
                  <div
                    className="absolute inset-0 flex items-center"
                    aria-hidden="true"
                  >
                    <div className="h-0.5 w-full bg-blue-600" />
                  </div>
                  <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 hover:bg-blue-900">
                    <svg
                      className="h-5 w-5 text-white"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                        clipRule="evenodd"
                      />
                    </svg>
                    <span className="sr-only">{step.name}</span>
                  </div>
                </>
              ) : step.id === form.currentStep ? (
                <>
                  <div
                    className="absolute inset-0 flex items-center"
                    aria-hidden="true"
                  >
                    <div className="h-0.5 w-full bg-gray-200" />
                  </div>
                  <div
                    className="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-blue-600 bg-white"
                    aria-current="step"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-blue-600"
                      aria-hidden="true"
                    />
                    <span className="sr-only">{step.name}</span>
                  </div>
                </>
              ) : (
                <>
                  <div
                    className="absolute inset-0 flex items-center"
                    aria-hidden="true"
                  >
                    <div className="h-0.5 w-full bg-gray-200" />
                  </div>
                  <div className="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-gray-300 bg-white hover:border-gray-400">
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-transparent group-hover:bg-gray-300"
                      aria-hidden="true"
                    />
                    <span className="sr-only">{step.name}</span>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <form
        onSubmit={handleNextStep}
        className="space-y-6 rounded-lg border border-gray-200 bg-white p-4 pb-24 shadow-sm sm:p-6 sm:pb-6"
      >
        {form.currentStep === 1 && (
          <>
            {/* Website URL - Required */}
            <div>
              <label className="block text-sm font-semibold text-gray-800">
                Website URL <span className="text-red-500">*</span>
              </label>
              <p className="mb-1 text-xs text-gray-500">
                Enter your website, like example.com. We'll handle the rest.
              </p>
              <div className="relative">
                <input
                  type="text"
                  value={form.websiteUrl}
                  onChange={e =>
                    setForm(prev => ({ ...prev, websiteUrl: e.target.value }))
                  }
                  placeholder="example.com"
                  className={`mt-1 w-full rounded border p-2 pr-10 transition-colors ${
                    form.websiteUrl.trim()
                      ? urlValidation.isValid
                        ? "border-green-400 focus:border-green-500 focus:ring-1 focus:ring-green-500"
                        : "border-red-300 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                      : "border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  }`}
                />
                {/* Validation status icon */}
                {form.websiteUrl.trim() && (
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                    {urlValidation.isValid ? (
                      <svg className="h-5 w-5 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                      </svg>
                    ) : (
                      <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                    )}
                  </span>
                )}
              </div>
              {/* Live preview of canonical URL */}
              {form.websiteUrl.trim() && urlValidation.isValid && (
                <p className="mt-1 text-xs text-green-600">
                  Will save as: <span className="font-medium">{urlValidation.canonical}</span>
                </p>
              )}
              {form.websiteUrl.trim() && !urlValidation.isValid && urlValidation.error && (
                <p className="mt-1 text-xs text-red-500">{urlValidation.error}</p>
              )}
            </div>

            {/* Industry */}
            <div>
              <label className="block text-sm font-semibold text-gray-800">
                Industry
              </label>
              <p className="mb-1 text-xs text-gray-500">
                Select your business type for personalized insights
              </p>
              <select
                value={form.industry}
                onChange={e =>
                  setForm(prev => ({ ...prev, industry: e.target.value }))
                }
                className="mt-1 w-full rounded border border-gray-300 bg-white p-2"
              >
                <option value="">Select your industry...</option>
                {INDUSTRY_TAXONOMY.map(category =>
                  category.subcategories && category.subcategories.length > 0 ? (
                    <optgroup key={category.value} label={category.label}>
                      {category.subcategories.map(sub => (
                        <option key={sub.value} value={sub.value}>
                          {sub.label}
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  )
                )}
              </select>
            </div>

            {/* Service Area / Geography */}
            <div>
              <label className="block text-sm font-semibold text-gray-800">
                Service Area
              </label>
              <p className="mb-2 text-xs text-gray-500">
                Where are your customers located?
              </p>

              {/* Scope Selection - larger tap targets on mobile */}
              <div className="grid grid-cols-1 gap-2 xs:grid-cols-2 sm:grid-cols-4">
                {GEOGRAPHY_SCOPE_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setForm(prev => ({
                        ...prev,
                        geographyScope: opt.value as GeographyScope,
                        geographyLocations:
                          opt.value === "national" ||
                          opt.value === "international"
                            ? []
                            : prev.geographyLocations,
                      }))
                    }
                    className={`min-h-[56px] rounded-lg border p-3 text-center transition-all active:scale-[0.98] sm:min-h-0 ${
                      form.geographyScope === opt.value
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-500"
                        : "border-gray-200 hover:border-blue-300"
                    }`}
                  >
                    <span className="block text-sm font-medium text-gray-900">
                      {opt.label}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {opt.description}
                    </span>
                  </button>
                ))}
              </div>

              {/* Location Selection for Local/Regional */}
              {(form.geographyScope === "local" ||
                form.geographyScope === "regional") && (
                <div className="mt-4 space-y-3">
                  <p className="text-sm text-gray-700">
                    Select your target{" "}
                    {form.geographyScope === "local"
                      ? "metro area(s)"
                      : "state(s)"}
                    :
                  </p>

                  {form.geographyScope === "local" ? (
                    <div className="max-h-48 overflow-y-auto rounded border border-gray-200 p-2">
                      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                        {MAJOR_METROS.map(metro => (
                          <label
                            key={metro}
                            className={`flex cursor-pointer items-center gap-2 rounded p-2 text-sm transition-colors ${
                              form.geographyLocations.includes(metro)
                                ? "bg-blue-50 text-blue-900"
                                : "hover:bg-gray-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={form.geographyLocations.includes(metro)}
                              onChange={() => toggleLocation(metro)}
                              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            {metro}
                          </label>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="max-h-48 overflow-y-auto rounded border border-gray-200 p-2">
                      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                        {US_STATES.map(state => (
                          <label
                            key={state}
                            className={`flex cursor-pointer items-center gap-2 rounded p-2 text-sm transition-colors ${
                              form.geographyLocations.includes(state)
                                ? "bg-blue-50 text-blue-900"
                                : "hover:bg-gray-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={form.geographyLocations.includes(state)}
                              onChange={() => toggleLocation(state)}
                              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            {state}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {form.geographyLocations.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {form.geographyLocations.map(loc => (
                        <span
                          key={loc}
                          className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-sm text-blue-800"
                        >
                          {loc}
                          <button
                            type="button"
                            onClick={() => toggleLocation(loc)}
                            className="ml-1 text-blue-600 hover:text-blue-800"
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary Goal - Required */}
            <div>
              <span className="block text-sm font-semibold text-gray-800">
                Primary Goal <span className="text-red-500">*</span>
              </span>
              <p className="mb-2 text-xs text-gray-500">
                What's the main thing you want from your ads?
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {PRIMARY_GOAL_OPTIONS.map(goal => (
                  <button
                    key={goal.value}
                    type="button"
                    onClick={() =>
                      setForm(prev => ({
                        ...prev,
                        primaryGoal: goal.value as PrimaryGoal,
                      }))
                    }
                    className={`min-h-[56px] rounded-lg border p-3 text-left transition-all active:scale-[0.98] sm:min-h-0 ${
                      form.primaryGoal === goal.value
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-500"
                        : "border-gray-200 hover:border-blue-300"
                    }`}
                  >
                    <span className="block text-sm font-medium text-gray-900">
                      {goal.label}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {goal.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Budget Range - Required */}
            <div>
              <span className="block text-sm font-semibold text-gray-800">
                Monthly Ad Budget <span className="text-red-500">*</span>
              </span>
              <p className="mb-2 text-xs text-gray-500">
                Your typical monthly spend on ads
              </p>
              <div className="grid grid-cols-1 gap-2 xs:grid-cols-2 sm:grid-cols-4">
                {BUDGET_RANGE_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setForm(prev => ({
                        ...prev,
                        budgetRange: opt.value as BudgetRange,
                      }))
                    }
                    className={`min-h-[56px] rounded-lg border p-3 text-center transition-all active:scale-[0.98] sm:min-h-0 ${
                      form.budgetRange === opt.value
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-500"
                        : "border-gray-200 hover:border-blue-300"
                    }`}
                  >
                    <span className="block text-sm font-medium text-gray-900">
                      {opt.label}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {opt.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Additional Goals */}
            <div>
              <span className="block text-sm font-semibold text-gray-800">
                Additional Goals
              </span>
              <p className="mb-2 text-xs text-gray-500">
                Select all that apply
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {GOAL_OPTIONS.map(goal => (
                  <label
                    key={goal.value}
                    className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-lg border p-3 transition-all active:scale-[0.98] sm:min-h-0 ${
                      form.goals.includes(goal.value)
                        ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500"
                        : "border-gray-200 hover:border-blue-300 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={form.goals.includes(goal.value)}
                      onChange={() => toggleGoal(goal.value)}
                      className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-800">{goal.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Experience Level */}
            <div>
              <label className="block text-sm font-semibold text-gray-800">
                Your Experience Level
              </label>
              <select
                value={form.experienceLevel}
                onChange={e =>
                  setForm(prev => ({
                    ...prev,
                    experienceLevel: e.target
                      .value as FormState["experienceLevel"],
                  }))
                }
                className="mt-1 w-full rounded border border-gray-300 p-2"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
              <p className="mt-1 text-xs text-gray-500">
                'Beginner' gives you the simplified experience, while 'Advanced'
                provides more in-depth tools.
              </p>
            </div>

            {/* Optional Fields - Progressive Disclosure */}
            <div className="border-t border-gray-200 pt-4">
              <button
                type="button"
                onClick={() =>
                  setForm(prev => ({
                    ...prev,
                    showAdvancedFields: !prev.showAdvancedFields,
                  }))
                }
                className="flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-800"
              >
                <svg
                  className={`h-4 w-4 transform transition-transform ${form.showAdvancedFields ? "rotate-90" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
                {form.showAdvancedFields
                  ? "Hide additional options"
                  : "More options (optional)"}
              </button>

              {form.showAdvancedFields && (
                <div className="mt-4 space-y-4 rounded-lg bg-gray-50 p-4">
                  {/* Top Services / Products */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Top Services or Products
                    </label>
                    <p className="mb-1 text-xs text-gray-500">
                      What do you primarily offer?
                    </p>
                    <input
                      type="text"
                      value={form.topServices}
                      onChange={e =>
                        setForm(prev => ({
                          ...prev,
                          topServices: e.target.value,
                        }))
                      }
                      placeholder="e.g., HVAC repair, plumbing, kitchen remodels"
                      className="w-full rounded border border-gray-300 p-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  {/* Competitors */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Competitors or Comparable Brands
                    </label>
                    <p className="mb-1 text-xs text-gray-500">
                      Enter 2-5 competitor domains (press Enter after each)
                    </p>
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="competitor.com"
                        onKeyDown={e => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const value = (
                              e.target as HTMLInputElement
                            ).value.trim();
                            if (
                              value &&
                              form.competitors.length < 5 &&
                              !form.competitors.includes(value)
                            ) {
                              setForm(prev => ({
                                ...prev,
                                competitors: [...prev.competitors, value],
                              }));
                              (e.target as HTMLInputElement).value = "";
                            }
                          }
                        }}
                        className="w-full rounded border border-gray-300 p-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      />
                      {form.competitors.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {form.competitors.map(comp => (
                            <span
                              key={comp}
                              className="inline-flex items-center gap-1 rounded-full bg-gray-200 px-3 py-1 text-sm text-gray-800"
                            >
                              {comp}
                              <button
                                type="button"
                                onClick={() =>
                                  setForm(prev => ({
                                    ...prev,
                                    competitors: prev.competitors.filter(
                                      c => c !== comp
                                    ),
                                  }))
                                }
                                className="ml-1 text-gray-600 hover:text-gray-800"
                              >
                                &times;
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Success Measure */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      How do you measure success?
                    </label>
                    <p className="mb-1 text-xs text-gray-500">
                      What does winning look like for your business?
                    </p>
                    <textarea
                      value={form.successMeasure}
                      onChange={e =>
                        setForm(prev => ({
                          ...prev,
                          successMeasure: e.target.value,
                        }))
                      }
                      placeholder="e.g., 20 new leads per week, $50k monthly revenue, 5x ROAS"
                      rows={2}
                      className="w-full rounded border border-gray-300 p-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Sticky CTA on mobile */}
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white p-4 shadow-lg sm:relative sm:inset-auto sm:z-auto sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
              <button
                type="submit"
                disabled={status === "submitting"}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 sm:min-h-0 sm:text-sm"
              >
                {status === "submitting"
                  ? "Saving Profile..."
                  : "Save Profile & Continue"}
              </button>
            </div>

            {message && (
              <div
                className={`rounded-md border p-3 text-sm ${
                  status === "success"
                    ? "border-green-200 bg-green-50 text-green-800"
                    : "border-red-200 bg-red-50 text-red-800"
                }`}
              >
                {message}
              </div>
            )}
          </>
        )}

        {form.currentStep === 2 && (
          <div className="space-y-6">
            <div className="text-center">
              <h2 className="text-xl font-bold text-gray-900">
                Connect Your Data Sources
              </h2>
              <p className="mt-2 text-sm text-gray-600">
                Connect the platforms you use to run ads and manage your
                website. We'll pull your data to generate insights.
              </p>
            </div>

            {/* Connection status summary */}
            {form.connectedSources.length > 0 && (
              <div className="flex items-center gap-4 rounded-lg bg-gray-50 p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-green-100 text-xs font-bold text-green-700">
                    {form.connectedSources.length}
                  </span>
                  <span className="text-sm text-gray-600">Connected</span>
                </div>
                {dataSourceStatus.filter(ds => ds.status === "error").length >
                  0 && (
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-100 text-xs font-bold text-red-700">
                      {
                        dataSourceStatus.filter(ds => ds.status === "error")
                          .length
                      }
                    </span>
                    <span className="text-sm text-gray-600">
                      Need attention
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Recommended Sources Section */}
            {(() => {
              const recommendedSources = getRecommendedSources();

              // Render a single source card
              const renderSourceCard = (
                source: string,
                isRecommended: boolean = false
              ) => {
                const displayStatus = getDisplayStatus(source);
                const _sourceStatus = getSourceStatus(source);
                const isConnected =
                  displayStatus.color === "green" ||
                  displayStatus.color === "blue";
                const hasError = displayStatus.color === "red";
                const isPending = displayStatus.color === "yellow";

                const statusColors = {
                  green: "border-green-500 bg-green-50",
                  blue: "border-blue-500 bg-blue-50",
                  yellow: "border-yellow-500 bg-yellow-50",
                  red: "border-red-500 bg-red-50",
                  gray: "border-gray-200 hover:border-blue-400",
                };

                const statusIconColors = {
                  green: "text-green-500",
                  blue: "text-blue-500",
                  yellow: "text-yellow-500",
                  red: "text-red-500",
                  gray: "text-gray-400",
                };

                const statusTextColors = {
                  green: "text-green-700",
                  blue: "text-blue-700",
                  yellow: "text-yellow-700",
                  red: "text-red-700",
                  gray: "text-gray-500",
                };

                return (
                  <div
                    key={source}
                    className={`relative rounded-lg border p-4 transition-all ${statusColors[displayStatus.color]}`}
                  >
                    {isRecommended && displayStatus.color === "gray" && (
                      <span className="absolute right-2 top-2 inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                        Recommended
                      </span>
                    )}
                    {TIER_1_SOURCES.includes(source) &&
                      displayStatus.color === "gray" &&
                      !isRecommended && (
                        <span className="absolute right-2 top-2 inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                          Core
                        </span>
                      )}
                    <h3 className="font-semibold text-gray-800">
                      {labelForSource(source)}
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      Connect your {labelForSource(source)} account.
                    </p>

                    {/* Status indicator */}
                    <div className="mt-3">
                      <span
                        className={`inline-flex items-center text-sm font-medium ${statusTextColors[displayStatus.color]}`}
                      >
                        {displayStatus.color === "green" && (
                          <svg
                            className={`mr-1.5 h-4 w-4 ${statusIconColors[displayStatus.color]}`}
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                              clipRule="evenodd"
                            />
                          </svg>
                        )}
                        {displayStatus.color === "blue" && (
                          <svg
                            className={`mr-1.5 h-4 w-4 ${statusIconColors[displayStatus.color]} animate-pulse`}
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                              clipRule="evenodd"
                            />
                          </svg>
                        )}
                        {displayStatus.color === "yellow" && (
                          <svg
                            className={`mr-1.5 h-4 w-4 ${statusIconColors[displayStatus.color]} animate-pulse`}
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                              clipRule="evenodd"
                            />
                          </svg>
                        )}
                        {displayStatus.color === "red" && (
                          <svg
                            className={`mr-1.5 h-4 w-4 ${statusIconColors[displayStatus.color]}`}
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                              clipRule="evenodd"
                            />
                          </svg>
                        )}
                        {displayStatus.label}
                      </span>
                      {displayStatus.message && (
                        <p
                          className={`mt-1 text-xs ${statusTextColors[displayStatus.color]}`}
                        >
                          {displayStatus.message}
                        </p>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="mt-4 flex items-center gap-2">
                      {isConnected || isPending || hasError ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleConnect(source)}
                            className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm hover:bg-gray-50"
                          >
                            {hasError ? "Reconnect" : "Refresh"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDisconnect(source)}
                            disabled={disconnecting === source}
                            className="inline-flex items-center rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 shadow-sm hover:bg-red-50 disabled:opacity-50"
                          >
                            {disconnecting === source
                              ? "Disconnecting..."
                              : "Disconnect"}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConnect(source)}
                          className="inline-flex items-center rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-blue-700"
                        >
                          Connect
                        </button>
                      )}
                    </div>
                  </div>
                );
              };

              return (
                <>
                  {/* Recommended for your business */}
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
                      <svg
                        className="h-4 w-4 text-blue-600"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Recommended for your business
                    </h3>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {recommendedSources.map(source =>
                        renderSourceCard(source, true)
                      )}
                    </div>
                  </div>

                  {/* Show More / All Sources */}
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllSources(prev => !prev)}
                      className="text-sm font-medium text-blue-600 hover:text-blue-800"
                    >
                      {showAllSources
                        ? "Show fewer options"
                        : `Show all ${ALL_DATA_SOURCES.length} integrations`}
                    </button>
                  </div>

                  {/* All sources grouped by category */}
                  {showAllSources && (
                    <div className="space-y-6 border-t border-gray-200 pt-4">
                      {Object.entries(SOURCE_CATEGORIES).map(
                        ([categoryKey, category]) => {
                          const categorySources = category.sources.filter(
                            s =>
                              !recommendedSources.includes(s) &&
                              ALL_DATA_SOURCES.includes(s)
                          );
                          if (categorySources.length === 0) return null;

                          return (
                            <div key={categoryKey}>
                              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                                {category.label}
                              </h4>
                              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                {categorySources.map(source =>
                                  renderSourceCard(source, false)
                                )}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  )}
                </>
              );
            })()}

            <div className="flex justify-between border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={handlePrevStep}
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleGenerateDashboard}
                disabled={status === "submitting"}
                className="inline-flex items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
              >
                {status === "submitting"
                  ? "Building Dashboard..."
                  : "Sync & View Dashboard"}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Shopify Shop Domain Modal */}
      {shopifyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="mx-4 w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h3 className="mb-2 text-lg font-semibold text-gray-900">
              Connect Shopify
            </h3>
            <p className="mb-4 text-sm text-gray-600">
              Enter your Shopify store domain to connect your account.
            </p>
            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Store Domain
              </label>
              <input
                type="text"
                value={shopifyModal.shopDomain}
                onChange={e =>
                  setShopifyModal(prev => ({
                    ...prev,
                    shopDomain: e.target.value,
                  }))
                }
                placeholder="your-store.myshopify.com"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Example: my-store.myshopify.com
              </p>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShopifyModal({ open: false, shopDomain: "" })}
                className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleShopifyConnect}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Connect Shopify
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
