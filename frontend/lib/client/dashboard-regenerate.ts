export type RegeneratePayload = {
  dataSources?: string[];
  goals: string[];
  mode?: "essentials" | "pro" | "simplified";
  industry?: string;
  geography?: string;
};

/**
 * Trigger dashboard regeneration after data source changes or onboarding updates.
 */
export async function regenerateDashboardConfig(
  payload: RegeneratePayload
): Promise<void> {
  await fetch("/api/dashboard/regenerate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(error => {
    console.warn("[dashboard/regenerate] failed", error);
  });
}
