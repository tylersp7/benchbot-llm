import { useState } from "react";

type Props = {
  dataSources: string[];
};

export function DataSourceSyncButton({ dataSources }: Props) {
  const [status, setStatus] = useState<"idle" | "syncing" | "error" | "success">("idle");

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
        return;
      }
      setStatus("success");
      setTimeout(() => setStatus("idle"), 2000);
    } catch (_err) {
      setStatus("error");
    }
  };

  return (
    <button
      onClick={sync}
      disabled={status === "syncing" || dataSources.length === 0}
      className="rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
    >
      {status === "syncing" ? "Syncing..." : "Sync & Regenerate Dashboard"}
    </button>
  );
}
