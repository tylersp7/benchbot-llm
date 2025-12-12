import React, { useEffect } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { createLogger } from "../lib/logger";

const logger = createLogger();
logger.setContext("route", "404");

export default function Custom404() {
  const router = useRouter();

  useEffect(() => {
    // Log the 404 error when the component mounts
    // We use useEffect to ensure this runs only on the client side
    if (router.isReady) {
      logger.warn(`404 Page Not Found: ${router.asPath}`, {
        tags: ["ux", "404"],
        context: {
          path: router.asPath,
          referrer: document.referrer || "unknown",
        },
      });
    }
  }, [router.isReady, router.asPath]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-4 text-center">
      <div className="mx-auto max-w-md space-y-6">
        <h1 className="text-6xl font-bold text-gray-900">404</h1>
        <h2 className="text-2xl font-semibold text-gray-700">Page Not Found</h2>
        <p className="text-gray-600">
          Sorry, the page you are looking for doesn't exist or has been moved.
        </p>
        <div className="pt-4">
          <Link
            href="/"
            className="rounded-lg bg-indigo-600 px-6 py-3 font-medium text-white transition-colors hover:bg-indigo-700"
          >
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
