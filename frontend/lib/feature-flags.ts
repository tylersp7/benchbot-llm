export type PlanTier = "essentials" | "pro" | "enterprise";

/**
 * GPT output tone controls for analyst notes and AI responses
 */
export type GPTTone = "formal" | "conversational" | "concise";

export interface GPTToneConfig {
  tone: GPTTone;
  maxLength: "brief" | "standard" | "detailed";
  includeEmoji: boolean;
  actionOriented: boolean;
}

export interface FeatureFlags {
  showDetailedMetrics: boolean;
  enableMultiOrg: boolean;
  exposeFilters: boolean;
  enableAdvancedForecasting: boolean;
  enableAnalystNotes: boolean;
  enableCustomWidgets: boolean;
  // Tone controls (Pro/Enterprise only)
  enableToneCustomization: boolean;
  defaultTone: GPTToneConfig;
}

const DEFAULT_TONE: GPTToneConfig = {
  tone: "conversational",
  maxLength: "brief",
  includeEmoji: false,
  actionOriented: true,
};

const PRO_TONE: GPTToneConfig = {
  tone: "formal",
  maxLength: "standard",
  includeEmoji: false,
  actionOriented: true,
};

const DEFAULT_FLAGS: FeatureFlags = {
  showDetailedMetrics: false,
  enableMultiOrg: false,
  exposeFilters: false,
  enableAdvancedForecasting: false,
  enableAnalystNotes: false,
  enableCustomWidgets: false,
  enableToneCustomization: false,
  defaultTone: DEFAULT_TONE,
};

export const getFeatureFlags = (
  planTier: PlanTier | string | null
): FeatureFlags => {
  const tier = (planTier || "essentials") as PlanTier;

  switch (tier) {
    case "pro":
    case "enterprise":
      return {
        showDetailedMetrics: true,
        enableMultiOrg: true,
        exposeFilters: true,
        enableAdvancedForecasting: true,
        enableAnalystNotes: true,
        enableCustomWidgets: true,
        enableToneCustomization: true,
        defaultTone: PRO_TONE,
      };
    case "essentials":
    default:
      return {
        ...DEFAULT_FLAGS,
        enableAnalystNotes: true, // Essentials gets simplified analyst notes
      };
  }
};

/**
 * Build system prompt modifiers based on tone configuration.
 * Used by analyst-notes-llm.ts and other AI functions.
 */
export const buildToneInstructions = (config: GPTToneConfig): string => {
  const parts: string[] = [];

  // Tone style
  switch (config.tone) {
    case "formal":
      parts.push(
        "Use professional, formal language appropriate for executive reports."
      );
      break;
    case "conversational":
      parts.push(
        "Use friendly, conversational language that feels approachable."
      );
      break;
    case "concise":
      parts.push("Be extremely brief. Use bullet points. No fluff.");
      break;
  }

  // Length constraints
  switch (config.maxLength) {
    case "brief":
      parts.push("Keep responses to 2-3 sentences maximum.");
      break;
    case "standard":
      parts.push("Aim for 1-2 short paragraphs.");
      break;
    case "detailed":
      parts.push("Provide comprehensive analysis with supporting context.");
      break;
  }

  // Action orientation
  if (config.actionOriented) {
    parts.push("End with a specific, actionable recommendation.");
  }

  // Emoji preference
  if (config.includeEmoji) {
    parts.push("Use relevant emojis sparingly to highlight key points.");
  } else {
    parts.push("Do not use emojis.");
  }

  return parts.join(" ");
};

export const useFeatureFlags = (planTier: PlanTier | string | null) => {
  return getFeatureFlags(planTier);
};
