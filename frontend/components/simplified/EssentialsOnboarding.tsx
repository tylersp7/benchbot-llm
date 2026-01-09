import React, { useState, useEffect, useCallback } from "react";
import { useOrganization } from "@clerk/nextjs";
import { logErrorIfUnexpected } from "@/lib/errors";

// Map simplified platform names to OAuth-compatible source IDs
const PLATFORM_OAUTH_MAP: Record<string, string> = {
  facebook: "meta_ads",
  google: "google_ads",
  tiktok: "tiktok_ads",
  linkedin: "linkedin_ads",
};

// Get OAuth URL for a platform
const getConnectUrl = (platform: string): string | null => {
  const source = PLATFORM_OAUTH_MAP[platform];
  if (!source) return null;

  switch (source) {
    case "google_ads":
      return "/api/connect/google/authorize?source=google_ads";
    case "meta_ads":
      return "/api/connect/meta/authorize";
    case "tiktok_ads":
      return "/api/connect/tiktok/authorize";
    case "linkedin_ads":
      return "/api/connect/linkedin/authorize";
    default:
      return null;
  }
};

type ConnectionStatus = "disconnected" | "pending" | "connected" | "error";

export interface OnboardingResponse {
  businessName: string;
  businessType: string;
  adPlatforms: string[];
  analyticsComfortLevel: "beginner" | "intermediate" | "advanced";
  primaryGoal: string;
  industryProfile: string;
  monthlyBudget?: number | undefined;
  geographyType?: string | undefined;
  /** LLM-generated strategy recommendations */
  llmStrategy?: {
    layoutTemplateId: string;
    widgets: Array<{
      id: string;
      type: string;
      title: string;
      importance: string;
    }>;
    uiTone: "plain" | "balanced" | "analyst";
    initialKpis: string[];
    recommendedDataSources: string[];
    nextSteps?: string[];
  };
}

interface EssentialsOnboardingProps {
  /**
   * Callback when onboarding is completed
   */
  onComplete: (response: OnboardingResponse) => void;

  /**
   * Show welcome message
   */
  showWelcome?: boolean;

  /**
   * Compact version for modals
   */
  compact?: boolean;
}

/**
 * Essentials Onboarding Component
 *
 * Short questionnaire to determine:
 * 1. Business type and goals
 * 2. Ad platforms used
 * 3. Analytics comfort level (used to determine Essentials vs Pro)
 * 4. Industry/geography (for personalization)
 *
 * Implements spec requirement: "AI Onboarding Questionnaire & Personalization"
 * Uses GPT API to interpret answers and select appropriate dashboard template.
 */
export const EssentialsOnboarding: React.FC<EssentialsOnboardingProps> = ({
  onComplete,
  showWelcome = true,
  compact = false,
}) => {
  const { organization } = useOrganization();
  const [step, setStep] = useState(0);
  const [formData, setFormData] = useState<Partial<OnboardingResponse>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingAnswers, setIsLoadingAnswers] = useState(true);
  const [validationErrors, setValidationErrors] = useState<{
    businessName?: string;
    businessType?: string;
    adPlatforms?: string;
    primaryGoal?: string;
  }>({});
  const [connectionStatus, setConnectionStatus] = useState<
    Record<string, ConnectionStatus>
  >({});
  // Error handling and retry state
  const [saveError, setSaveError] = useState<{
    message: string;
    code?: string;
    canRetry: boolean;
  } | null>(null);

  const DRAFT_STORAGE_KEY = "essentials_onboarding_draft";

  // Auto-save draft to localStorage when form data changes
  useEffect(() => {
    if (Object.keys(formData).length > 0) {
      try {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ step, formData, savedAt: Date.now() })
        );
      } catch {
        // localStorage may be unavailable
      }
    }
  }, [formData, step]);

  // Restore draft from localStorage on mount
  useEffect(() => {
    try {
      const savedDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (savedDraft) {
        const { step: savedStep, formData: savedFormData, savedAt } = JSON.parse(savedDraft);
        // Only restore drafts less than 24 hours old
        if (savedAt && Date.now() - savedAt < 24 * 60 * 60 * 1000) {
          setStep(savedStep || 0);
          setFormData(prev => ({ ...prev, ...savedFormData }));
        } else {
          // Clear stale draft
          localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
      }
    } catch {
      // localStorage may be unavailable or corrupted
    }
  }, []);

  // Clear draft on successful completion
  const clearDraft = useCallback(() => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // localStorage may be unavailable
    }
  }, []);

  // Fetch existing onboarding answers on mount (so returning users see their previous answers)
  useEffect(() => {
    const fetchSavedAnswers = async () => {
      try {
        const res = await fetch("/api/onboarding/answers");
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.data) {
            const saved = data.data;
            // Map database fields to component's formData structure
            const restoredData: Partial<OnboardingResponse> = {};

            if (saved.industry) {
              restoredData.industryProfile = saved.industry;
              restoredData.businessType = saved.industry;
            }
            if (saved.geography?.type) {
              restoredData.geographyType = saved.geography.type;
            }
            if (saved.goals && saved.goals.length > 0) {
              restoredData.primaryGoal = saved.goals[0];
            }
            if (saved.experience_level) {
              restoredData.analyticsComfortLevel =
                saved.experience_level as OnboardingResponse["analyticsComfortLevel"];
            }
            if (saved.budget_range) {
              // Parse budget range to approximate monthly budget
              const budgetMatch = saved.budget_range.match(/\d+/);
              if (budgetMatch) {
                restoredData.monthlyBudget = parseInt(budgetMatch[0], 10);
              }
            }
            // Note: businessName and businessType may come from org settings
            // and adPlatforms from connection status, so we don't restore those here

            if (Object.keys(restoredData).length > 0) {
              setFormData(prev => ({ ...prev, ...restoredData }));
            }
          }
        }
      } catch (err) {
        // Suppress expected errors during new user sign-in (no org yet)
        logErrorIfUnexpected("[EssentialsOnboarding] Failed to fetch saved onboarding answers:", err);
      } finally {
        setIsLoadingAnswers(false);
      }
    };
    fetchSavedAnswers();
  }, []);

  useEffect(() => {
    if (organization?.name && !formData.businessName) {
      setFormData(prev => ({ ...prev, businessName: organization.name }));
    }
  }, [organization?.name, formData.businessName]);

  // Fetch existing connection status on mount
  useEffect(() => {
    const fetchConnectionStatus = async () => {
      try {
        const res = await fetch("/api/data-sources/status");
        if (res.ok) {
          const data = await res.json();
          const statusMap: Record<string, ConnectionStatus> = {};
          for (const source of data.sources || []) {
            // Map API source names back to simplified names
            const simpleName = Object.entries(PLATFORM_OAUTH_MAP).find(
              ([, apiName]) => apiName === source.sourceType
            )?.[0];
            if (simpleName) {
              statusMap[simpleName] =
                source.status === "connected" ? "connected" : "pending";
            }
          }
          setConnectionStatus(statusMap);
        }
      } catch (err) {
        // Suppress expected errors during new user sign-in (no org yet)
        logErrorIfUnexpected("[EssentialsOnboarding] Failed to fetch connection status:", err);
      }
    };
    fetchConnectionStatus();
  }, []);

  // Handle OAuth connection for a platform
  const handleConnectPlatform = useCallback(
    (platform: string) => {
      const url = getConnectUrl(platform);
      if (url) {
        // Store current state before redirect
        sessionStorage.setItem(
          "essentials_onboarding_state",
          JSON.stringify({
            step,
            formData,
          })
        );
        // Redirect to OAuth
        window.location.href = url;
      }
    },
    [step, formData]
  );

  // Restore state after OAuth redirect
  useEffect(() => {
    const savedState = sessionStorage.getItem("essentials_onboarding_state");
    if (savedState) {
      try {
        const { step: savedStep, formData: savedFormData } =
          JSON.parse(savedState);
        setStep(savedStep);
        setFormData(savedFormData);
        sessionStorage.removeItem("essentials_onboarding_state");
      } catch (err) {
        console.error("Failed to restore onboarding state:", err);
      }
    }
  }, []);

  const businessTypeOptions = [
    { value: "ecommerce", label: "🛍️ E-commerce Store" },
    { value: "service", label: "💼 Service Business" },
    { value: "saas", label: "💻 Software/App" },
    { value: "agency", label: "🎯 Marketing Agency" },
    { value: "local", label: "🏪 Local Business" },
    { value: "other", label: "📌 Other" },
  ];

  const platformOptions = [
    { value: "facebook", label: "👍 Facebook / Instagram" },
    { value: "google", label: "🔍 Google Ads" },
    { value: "tiktok", label: "🎵 TikTok" },
    { value: "linkedin", label: "💼 LinkedIn" },
    { value: "other", label: "📱 Other" },
  ];

  const goalOptions = [
    { value: "leads", label: "📞 Get More Leads" },
    { value: "sales", label: "💰 Get More Sales" },
    { value: "awareness", label: "📢 Build Brand Awareness" },
    { value: "traffic", label: "🚗 Drive Website Traffic" },
    { value: "signups", label: "📧 Get Email Signups" },
  ];

  const comfortLevelOptions = [
    {
      value: "beginner",
      label: "Beginner",
      description: "New to advertising & analytics. Need clear explanations.",
    },
    {
      value: "intermediate",
      label: "Intermediate",
      description: "Some experience with ads. Comfortable with metrics.",
    },
    {
      value: "advanced",
      label: "Advanced",
      description: "Expert marketer. Want detailed analysis & controls.",
    },
  ];

  const handleNext = async () => {
    if (step === 0) {
      const nextErrors: { businessName?: string; businessType?: string } = {};
      if (!formData.businessName?.trim()) {
        nextErrors.businessName = "Please enter a business name.";
      }
      if (!formData.businessType) {
        nextErrors.businessType = "Please select a business type.";
      }
      if (Object.keys(nextErrors).length > 0) {
        setValidationErrors(nextErrors);
        return;
      }
    }
    if (step === 1 && !formData.adPlatforms?.length) {
      setValidationErrors({
        adPlatforms: "Select at least one platform to continue.",
      });
      return;
    }
    if (step === 2 && !formData.primaryGoal) {
      setValidationErrors({ primaryGoal: "Choose a primary goal to continue." });
      return;
    }

    if (step === 4) {
      // Last step - submit
      setIsLoading(true);
      try {
        // Prepare response
        const response: OnboardingResponse = {
          businessName: formData.businessName || "",
          businessType: formData.businessType || "",
          adPlatforms: formData.adPlatforms || [],
          analyticsComfortLevel: formData.analyticsComfortLevel || "beginner",
          primaryGoal: formData.primaryGoal || "",
          industryProfile:
            formData.industryProfile || formData.businessType || "",
          monthlyBudget: formData.monthlyBudget,
          geographyType: formData.geographyType,
        };

        // Call API to save and get personalized config
        // Transform to match create-config schema
        const apiPayload = {
          industry: response.businessType,
          geography: response.geographyType,
          goals: [response.primaryGoal].filter(Boolean),
          experienceLevel: response.analyticsComfortLevel,
          mode: "essentials",
          dataSources: response.adPlatforms,
        };

        const result = await fetch("/api/onboarding/create-config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(apiPayload),
        });

        if (!result.ok) {
          const errorData = await result.json().catch(() => ({}));
          // Throw with full error data as JSON so we can parse it in catch block
          throw new Error(JSON.stringify(errorData));
        }

        const configData = await result.json();

        // Call LLM for strategy recommendations
        // Map goal values to LLM-compatible format
        const goalMap: Record<string, string> = {
          leads: "lead_generation",
          sales: "ecommerce_sales",
          awareness: "brand_awareness",
          traffic: "pipeline_growth",
          signups: "lead_generation",
        };

        const llmPayload = {
          orgId: configData.orgId || "default",
          tier: "simplified",
          business: {
            industryTags: [response.businessType],
            goals: [goalMap[response.primaryGoal] || "lead_generation"],
            orgDisplayName: response.businessName,
          },
          connections: {
            connectedSources: (response.adPlatforms || []).map(platform => ({
              source: PLATFORM_OAUTH_MAP[platform] || platform,
              connected: connectionStatus[platform] === "connected",
              status: connectionStatus[platform] || "not_connected",
            })),
          },
        };

        try {
          const llmResult = await fetch("/api/llm/onboarding-strategy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(llmPayload),
          });

          if (llmResult.ok) {
            const llmData = await llmResult.json();
            if (llmData.success && llmData.data) {
              response.llmStrategy = llmData.data;

              // Save the LLM strategy to the dashboard config
              try {
                await fetch("/api/dashboard/update-llm-strategy", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ llmStrategy: llmData.data }),
                });
              } catch (saveError) {
                console.warn(
                  "Failed to save LLM strategy to dashboard config:",
                  saveError
                );
              }
            }
          }
        } catch (llmError) {
          // LLM call is optional - continue without it
          console.warn("LLM strategy call failed, using defaults:", llmError);
        }

        // Success - clear draft and complete
        clearDraft();
        setSaveError(null);
        onComplete(response);
      } catch (error) {
        console.error("Error completing onboarding:", error);

        // Parse error response for structured error info
        let errorMessage = "We couldn't save your answers. Please try again.";
        let errorCode: string | undefined;
        let canRetry = true;

        if (error instanceof Error) {
          // Check if it's a fetch error with parsed JSON
          try {
            const parsed = JSON.parse(error.message);
            errorMessage = parsed.message_safe || parsed.error || errorMessage;
            errorCode = parsed.code;
            // Database transient errors are retryable
            canRetry = parsed.code === "DATABASE_TRANSIENT" || !parsed.code;
          } catch {
            // Not JSON, use the error message directly if available
            if (error.message && error.message !== "Failed to save onboarding") {
              errorMessage = error.message;
            }
          }
        }

        setSaveError({ message: errorMessage, code: errorCode, canRetry });
      } finally {
        setIsLoading(false);
      }
    } else {
      setStep(step + 1);
    }
  };

  const handleBack = () => {
    if (step > 0) setStep(step - 1);
  };

  const handleChange = (key: keyof OnboardingResponse, value: any) => {
    setFormData(prev => ({
      ...prev,
      [key]: value,
    }));
    if (
      key === "businessName" ||
      key === "businessType" ||
      key === "adPlatforms" ||
      key === "primaryGoal"
    ) {
      setValidationErrors(prev => ({ ...prev, [key]: undefined }));
    }
  };

  const handlePlatformToggle = (platform: string) => {
    setFormData(prev => {
      const platforms = prev.adPlatforms || [];
      const index = platforms.indexOf(platform);
      if (index > -1) {
        platforms.splice(index, 1);
      } else {
        platforms.push(platform);
      }
      return { ...prev, adPlatforms: [...platforms] };
    });
    setValidationErrors(prev => ({ ...prev, adPlatforms: undefined }));
  };

  // Progress indicator
  const totalSteps = 5;
  const progress = ((step + 1) / totalSteps) * 100;

  // Show loading while fetching saved answers
  if (isLoadingAnswers) {
    return (
      <div
        className={`rounded-lg bg-white ${compact ? "p-4" : "p-8"} ${!compact ? "max-w-2xl shadow-lg" : ""}`}
      >
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent"></div>
          <span className="ml-3 text-gray-600">Loading your settings...</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg bg-white ${compact ? "p-4" : "p-8"} ${!compact ? "max-w-2xl shadow-lg" : ""}`}
    >
      {/* Welcome Screen */}
      {showWelcome && step === -1 && (
        <div className="space-y-4 text-center">
          <h1
            className={`font-bold text-blue-600 ${compact ? "text-2xl" : "text-4xl"}`}
          >
            Welcome! 👋
          </h1>
          <p className={`text-gray-700 ${compact ? "text-sm" : "text-lg"}`}>
            Let's set up your personalized ad insights dashboard in just 60
            seconds.
          </p>
          <p className="text-sm text-gray-600">
            We'll ask a few quick questions to customize everything for your
            business.
          </p>
          <button
            onClick={() => setStep(0)}
            className="mt-6 rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
          >
            Get Started →
          </button>
        </div>
      )}

      {step >= 0 && (
        <>
          {/* Progress Bar */}
          <div className="mb-6">
            <div className="mb-2 flex items-center justify-between">
              <h2
                className={`font-bold text-gray-900 ${compact ? "text-base" : "text-xl"}`}
              >
                {step === 0 && "Business Basics"}
                {step === 1 && "Your Ad Platforms"}
                {step === 2 && "Your Primary Goal"}
                {step === 3 && "Analytics Comfort Level"}
                {step === 4 && "Almost Done!"}
              </h2>
              <span className="text-sm text-gray-600">
                {step + 1} of {totalSteps}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-gray-200">
              <div
                className="h-2 rounded-full bg-blue-600 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Step 0: Business Name & Type */}
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Business Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Smith Plumbing"
                  value={formData.businessName || ""}
                  onChange={e => handleChange("businessName", e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {validationErrors.businessName && (
                  <p className="mt-2 text-xs text-red-600">
                    {validationErrors.businessName}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Business Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {businessTypeOptions.map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => handleChange("businessType", opt.value)}
                      className={`rounded-lg border-2 p-3 text-left transition-all ${
                        formData.businessType === opt.value
                          ? "border-blue-600 bg-blue-50"
                          : "border-gray-200 hover:border-blue-300"
                      }`}
                    >
                      <div className="text-lg">{opt.label}</div>
                    </button>
                  ))}
                </div>
                {validationErrors.businessType && (
                  <p className="mt-2 text-xs text-red-600">
                    {validationErrors.businessType}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Step 1: Ad Platforms */}
          {step === 1 && (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">
                Which platforms do you advertise on? Connect them now or later.
              </p>
              <div className="space-y-2">
                {platformOptions.map(opt => {
                  const status = connectionStatus[opt.value];
                  const isConnected = status === "connected";
                  const isPending = status === "pending";
                  const hasOAuth = !!getConnectUrl(opt.value);

                  return (
                    <div
                      key={opt.value}
                      className={`flex items-center justify-between rounded-lg border p-3 transition-all ${
                        isConnected
                          ? "border-green-500 bg-green-50"
                          : formData.adPlatforms?.includes(opt.value)
                            ? "border-blue-500 bg-blue-50"
                            : "border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <label className="flex flex-1 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={
                            formData.adPlatforms?.includes(opt.value) ||
                            isConnected
                          }
                          onChange={() => handlePlatformToggle(opt.value)}
                          disabled={isConnected}
                          className="h-4 w-4"
                        />
                        <span className="text-sm font-medium text-gray-700">
                          {opt.label}
                        </span>
                        {isConnected && (
                          <span className="text-xs font-medium text-green-600">
                            Connected
                          </span>
                        )}
                        {isPending && (
                          <span className="text-xs font-medium text-amber-600">
                            Pending
                          </span>
                        )}
                      </label>
                      {hasOAuth && !isConnected && (
                        <button
                          type="button"
                          onClick={() => handleConnectPlatform(opt.value)}
                          className="rounded-md bg-indigo-600 px-3 py-1 text-xs text-white transition-colors hover:bg-indigo-700"
                        >
                          Connect
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-gray-500">
                You can connect platforms now or later from settings. Select the
                ones you use to personalize your dashboard.
              </p>
              {validationErrors.adPlatforms && (
                <p className="text-xs text-red-600">
                  {validationErrors.adPlatforms}
                </p>
              )}
            </div>
          )}

          {/* Step 2: Primary Goal */}
          {step === 2 && (
            <div className="space-y-2">
              <p className="mb-3 text-sm text-gray-600">
                What's your main advertising goal?
              </p>
              <div className="space-y-2">
                {goalOptions.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => handleChange("primaryGoal", opt.value)}
                    className={`w-full rounded-lg border-2 p-3 text-left transition-all ${
                      formData.primaryGoal === opt.value
                        ? "border-blue-600 bg-blue-50"
                        : "border-gray-200 hover:border-blue-300"
                    }`}
                  >
                    <div className="font-medium text-gray-900">{opt.label}</div>
                  </button>
                ))}
              </div>
              {validationErrors.primaryGoal && (
                <p className="text-xs text-red-600">
                  {validationErrors.primaryGoal}
                </p>
              )}
            </div>
          )}

          {/* Step 3: Analytics Comfort */}
          {step === 3 && (
            <div className="space-y-3">
              <p className="mb-3 text-sm text-gray-600">
                How comfortable are you with marketing terms and analytics?
              </p>
              <div className="space-y-2">
                {comfortLevelOptions.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() =>
                      handleChange("analyticsComfortLevel", opt.value)
                    }
                    className={`w-full rounded-lg border-2 p-4 text-left transition-all ${
                      formData.analyticsComfortLevel === opt.value
                        ? "border-blue-600 bg-blue-50"
                        : "border-gray-200 hover:border-blue-300"
                    }`}
                  >
                    <div className="font-medium text-gray-900">{opt.label}</div>
                    <div className="mt-1 text-sm text-gray-600">
                      {opt.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 4: Summary */}
          {step === 4 && (
            <div className="space-y-4">
              {/* Error Banner with Retry */}
              {saveError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                  <div className="flex items-start gap-3">
                    <span className="text-lg">⚠️</span>
                    <div className="flex-1">
                      <p className="font-medium text-red-800">
                        {saveError.message}
                      </p>
                      {saveError.code === "DATABASE_TRANSIENT" && (
                        <p className="mt-1 text-sm text-red-700">
                          Your answers are saved locally and will be submitted when you retry.
                        </p>
                      )}
                      {saveError.canRetry && (
                        <button
                          onClick={() => {
                            setSaveError(null);
                            handleNext();
                          }}
                          className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
                        >
                          Try Again
                        </button>
                      )}
                    </div>
                    <button
                      onClick={() => setSaveError(null)}
                      className="text-red-500 hover:text-red-700"
                      aria-label="Dismiss error"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <p className="mb-3 text-sm text-blue-900">
                  <span className="font-semibold">
                    Perfect! Here's what we'll create for you:
                  </span>
                </p>
                <ul className="space-y-1 text-sm text-blue-900">
                  <li>✅ Personalized dashboard for {formData.businessType}</li>
                  <li>
                    ✅ Simplified metrics in {formData.analyticsComfortLevel}{" "}
                    language
                  </li>
                  <li>
                    ✅ Focus on{" "}
                    {goalOptions.find(g => g.value === formData.primaryGoal)
                      ?.label || "your goals"}
                  </li>
                </ul>
              </div>

              <p className="text-sm text-gray-600">
                We'll analyze your data and generate personalized insights just
                for your business. This takes about 2-3 minutes.
              </p>
            </div>
          )}

          {/* Navigation Buttons */}
          <div className="mt-8 flex justify-between gap-3">
            <button
              onClick={handleBack}
              disabled={step === 0}
              className={`rounded-lg px-4 py-2 font-medium transition-colors ${
                step === 0
                  ? "cursor-not-allowed text-gray-400"
                  : "text-gray-700 hover:bg-gray-100"
              }`}
            >
              ← Back
            </button>

            <button
              onClick={handleNext}
              disabled={isLoading}
              className={`rounded-lg px-6 py-2 font-medium transition-colors ${
                isLoading
                  ? "cursor-not-allowed bg-gray-300 text-gray-600"
                  : "bg-blue-600 text-white hover:bg-blue-700"
              }`}
            >
              {isLoading
                ? "⏳ Setting up..."
                : step === 4
                  ? "🚀 Create Dashboard"
                  : "Next →"}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
