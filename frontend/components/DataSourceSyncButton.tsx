import { useState } from "react";

type Props = {
  dataSources: string[];
  disabled?: boolean;
  onResult?: (ok: boolean) => void;
};

export function DataSourceSyncButton({
  dataSources,
  disabled,
  onResult,
}: Props) {
  const [status, setStatus] = useState<
    "idle" | "syncing" | "error" | "success"
  >("idle");

  const sync = async () => {
    setStatus("syncing");
    try {
      const res = await fetch("/api/data-sources/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataSources }),
      });
      if (!res.ok) {
        setStatus("error");
        onResult?.(false);
        return;
      }
      setStatus("success");
      onResult?.(true);
      setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("error");
      onResult?.(false);
    }
  };

  return (
    <button
      onClick={sync}
      disabled={disabled || status === "syncing" || dataSources.length === 0}
      className="rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
    >
      {status === "syncing" ? "Syncing..." : "Sync & Regenerate Dashboard"}
    </button>
  );
}
