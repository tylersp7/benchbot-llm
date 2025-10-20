type ExternalMode = "stub" | "cheap" | "live";

const DEFAULT_MODE: ExternalMode = "stub";
const DEFAULT_CHEAP_SOURCES = ["gtrends", "wikipedia", "calendar", "internal"];

const normalize = (value: string | undefined): string | undefined =>
  value?.trim().toLowerCase() || undefined;

export function resolveExternalMode(): ExternalMode {
  const mode = normalize(process.env.EXTERNAL_MODE);
  if (mode === "cheap" || mode === "live" || mode === "stub") {
    return mode;
  }
  return DEFAULT_MODE;
}

export function enabledCheapSources(): string[] {
  const raw = process.env.CHEAP_SOURCES;
  if (!raw) {
    return [...DEFAULT_CHEAP_SOURCES];
  }
  const list = raw
    .split(",")
    .map(value => normalize(value))
    .filter((value): value is string => Boolean(value));

  if (list.length === 0) {
    return [...DEFAULT_CHEAP_SOURCES];
  }

  return Array.from(new Set(list));
}
