import React from "react";
import Link from "next/link";

type ToastKind = "success" | "error" | "info";

type ToastProps = {
  text: string;
  kind?: ToastKind;
  icon?: string;
  linkText?: string;
  linkHref?: string;
};

export function Toast({
  text,
  kind = "info",
  icon,
  linkText,
  linkHref,
}: ToastProps) {
  const styles =
    kind === "success"
      ? "border-green-200 bg-green-50 text-green-700"
      : kind === "error"
        ? "border-red-200 bg-red-50 text-red-700"
        : "border-gray-200 bg-gray-50 text-gray-700";

  const linkStyles =
    kind === "success"
      ? "text-green-800 hover:text-green-900 underline"
      : kind === "error"
        ? "text-red-800 hover:text-red-900 underline"
        : "text-gray-800 hover:text-gray-900 underline";

  const computedIcon =
    icon ?? (kind === "success" ? "✅" : kind === "error" ? "⚠️" : "ℹ️");

  return (
    <div
      className={`flex items-center gap-2 rounded border px-2 py-1 text-xs shadow ${styles}`}
    >
      <span>{computedIcon}</span>
      <span>{text}</span>
      {linkText && linkHref && (
        <Link href={linkHref} className={linkStyles}>
          {linkText}
        </Link>
      )}
    </div>
  );
}
