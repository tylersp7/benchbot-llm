import React, { useState } from 'react';

export interface OnboardingResponse {
  businessName: string;
  businessType: string;
  adPlatforms: string[];
  analyticsComfortLevel: 'beginner' | 'intermediate' | 'advanced';
  primaryGoal: string;
  industryProfile: string;
  monthlyBudget?: number | undefined;
  geographyType?: string | undefined;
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
  const [step, setStep] = useState(0);
  const [formData, setFormData] = useState<Partial<OnboardingResponse>>({});
  const [isLoading, setIsLoading] = useState(false);

  const businessTypeOptions = [
    { value: 'ecommerce', label: '🛍️ E-commerce Store' },
    { value: 'service', label: '💼 Service Business' },
    { value: 'saas', label: '💻 Software/App' },
    { value: 'agency', label: '🎯 Marketing Agency' },
    { value: 'local', label: '🏪 Local Business' },
    { value: 'other', label: '📌 Other' },
  ];

  const platformOptions = [
    { value: 'facebook', label: '👍 Facebook / Instagram' },
    { value: 'google', label: '🔍 Google Ads' },
    { value: 'tiktok', label: '🎵 TikTok' },
    { value: 'linkedin', label: '💼 LinkedIn' },
    { value: 'other', label: '📱 Other' },
  ];

  const goalOptions = [
    { value: 'leads', label: '📞 Get More Leads' },
    { value: 'sales', label: '💰 Get More Sales' },
    { value: 'awareness', label: '📢 Build Brand Awareness' },
    { value: 'traffic', label: '🚗 Drive Website Traffic' },
    { value: 'signups', label: '📧 Get Email Signups' },
  ];

  const comfortLevelOptions = [
    {
      value: 'beginner',
      label: 'Beginner',
      description: 'New to advertising & analytics. Need clear explanations.',
    },
    {
      value: 'intermediate',
      label: 'Intermediate',
      description: 'Some experience with ads. Comfortable with metrics.',
    },
    {
      value: 'advanced',
      label: 'Advanced',
      description: 'Expert marketer. Want detailed analysis & controls.',
    },
  ];

  const handleNext = async () => {
    if (step === 4) {
      // Last step - submit
      setIsLoading(true);
      try {
        // Prepare response
        const response: OnboardingResponse = {
          businessName: formData.businessName || '',
          businessType: formData.businessType || '',
          adPlatforms: formData.adPlatforms || [],
          analyticsComfortLevel: formData.analyticsComfortLevel || 'beginner',
          primaryGoal: formData.primaryGoal || '',
          industryProfile: formData.industryProfile || formData.businessType || '',
          monthlyBudget: formData.monthlyBudget,
          geographyType: formData.geographyType,
        };

        // Call API to save and get personalized config
        const result = await fetch('/api/onboarding-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(response),
        });

        if (!result.ok) {
          throw new Error('Failed to save onboarding');
        }

        onComplete(response);
      } catch (error) {
        console.error('Error completing onboarding:', error);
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
  };

  // Progress indicator
  const totalSteps = 5;
  const progress = ((step + 1) / totalSteps) * 100;

  return (
    <div className={`bg-white rounded-lg ${compact ? 'p-4' : 'p-8'} ${!compact ? 'shadow-lg max-w-2xl' : ''}`}>
      {/* Welcome Screen */}
      {showWelcome && step === -1 && (
        <div className="text-center space-y-4">
          <h1 className={`font-bold text-blue-600 ${compact ? 'text-2xl' : 'text-4xl'}`}>
            Welcome! 👋
          </h1>
          <p className={`text-gray-700 ${compact ? 'text-sm' : 'text-lg'}`}>
            Let's set up your personalized ad insights dashboard in just 60 seconds.
          </p>
          <p className="text-gray-600 text-sm">
            We'll ask a few quick questions to customize everything for your business.
          </p>
          <button
            onClick={() => setStep(0)}
            className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
          >
            Get Started →
          </button>
        </div>
      )}

      {step >= 0 && (
        <>
          {/* Progress Bar */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <h2 className={`font-bold text-gray-900 ${compact ? 'text-base' : 'text-xl'}`}>
                {step === 0 && 'Business Basics'}
                {step === 1 && 'Your Ad Platforms'}
                {step === 2 && 'Your Primary Goal'}
                {step === 3 && 'Analytics Comfort Level'}
                {step === 4 && 'Almost Done!'}
              </h2>
              <span className="text-sm text-gray-600">
                {step + 1} of {totalSteps}
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Step 0: Business Name & Type */}
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Business Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Smith Plumbing"
                  value={formData.businessName || ''}
                  onChange={e => handleChange('businessName', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Business Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {businessTypeOptions.map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => handleChange('businessType', opt.value)}
                      className={`p-3 rounded-lg border-2 text-left transition-all ${
                        formData.businessType === opt.value
                          ? 'border-blue-600 bg-blue-50'
                          : 'border-gray-200 hover:border-blue-300'
                      }`}
                    >
                      <div className="text-lg">{opt.label}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Step 1: Ad Platforms */}
          {step === 1 && (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">Which platforms do you advertise on?</p>
              <div className="space-y-2">
                {platformOptions.map(opt => (
                  <label
                    key={opt.value}
                    className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50"
                  >
                    <input
                      type="checkbox"
                      checked={formData.adPlatforms?.includes(opt.value) || false}
                      onChange={() => handlePlatformToggle(opt.value)}
                      className="w-4 h-4"
                    />
                    <span className="text-sm font-medium text-gray-700">{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Primary Goal */}
          {step === 2 && (
            <div className="space-y-2">
              <p className="text-sm text-gray-600 mb-3">What's your main advertising goal?</p>
              <div className="space-y-2">
                {goalOptions.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => handleChange('primaryGoal', opt.value)}
                    className={`w-full p-3 text-left rounded-lg border-2 transition-all ${
                      formData.primaryGoal === opt.value
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="font-medium text-gray-900">{opt.label}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 3: Analytics Comfort */}
          {step === 3 && (
            <div className="space-y-3">
              <p className="text-sm text-gray-600 mb-3">
                How comfortable are you with marketing terms and analytics?
              </p>
              <div className="space-y-2">
                {comfortLevelOptions.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => handleChange('analyticsComfortLevel', opt.value)}
                    className={`w-full p-4 text-left rounded-lg border-2 transition-all ${
                      formData.analyticsComfortLevel === opt.value
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <div className="font-medium text-gray-900">{opt.label}</div>
                    <div className="text-sm text-gray-600 mt-1">{opt.description}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 4: Summary */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-900 mb-3">
                  <span className="font-semibold">Perfect! Here's what we'll create for you:</span>
                </p>
                <ul className="text-sm text-blue-900 space-y-1">
                  <li>✅ Personalized dashboard for {formData.businessType}</li>
                  <li>✅ Simplified metrics in {formData.analyticsComfortLevel} language</li>
                  <li>
                    ✅ Focus on{' '}
                    {goalOptions.find(g => g.value === formData.primaryGoal)?.label || 'your goals'}
                  </li>
                </ul>
              </div>

              <p className="text-sm text-gray-600">
                We'll analyze your data and generate personalized insights just for your business. This takes about 2-3 minutes.
              </p>
            </div>
          )}

          {/* Navigation Buttons */}
          <div className="mt-8 flex gap-3 justify-between">
            <button
              onClick={handleBack}
              disabled={step === 0}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                step === 0
                  ? 'text-gray-400 cursor-not-allowed'
                  : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              ← Back
            </button>

            <button
              onClick={handleNext}
              disabled={isLoading || (step === 0 && !formData.businessType) || (step === 1 && !formData.adPlatforms?.length) || (step === 2 && !formData.primaryGoal)}
              className={`px-6 py-2 rounded-lg font-medium transition-colors ${
                isLoading
                  ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              {isLoading ? '⏳ Setting up...' : step === 4 ? '🚀 Create Dashboard' : 'Next →'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
