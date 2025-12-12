import React from "react";

type ToastKind = "success" | "error" | "info";

type ToastProps = {
  text: string;
  kind?: ToastKind;
  icon?: string;
};

export function Toast({ text, kind = "info", icon }: ToastProps) {
  const styles =
    kind === "success"
      ? "border-green-200 bg-green-50 text-green-700"
      : kind === "error"
        ? "border-red-200 bg-red-50 text-red-700"
        : "border-gray-200 bg-gray-50 text-gray-700";

  const computedIcon = icon ?? (kind === "success" ? "✅" : kind === "error" ? "⚠️" : "ℹ️");

  return (
    <div className={`flex items-center gap-2 rounded border px-2 py-1 text-xs shadow ${styles}`}>
      <span>{computedIcon}</span>
      <span>{text}</span>
    </div>
  );
}
