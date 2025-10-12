import { useEffect } from "react";
import Router from "next/router";
import type { AppProps } from "next/app";
import "@/styles/globals.css";

export default function MyApp({ Component, pageProps }: AppProps) {
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const supportsScrollRestoration =
      "scrollRestoration" in window.history;
    const previousRestoration = supportsScrollRestoration
      ? window.history.scrollRestoration
      : undefined;

    if (supportsScrollRestoration) {
      window.history.scrollRestoration = "manual";
    }

    const scrollToTop = () => {
      if (typeof window === "undefined") return;

      const { location } = window;
      if (location.hash) {
        window.history.replaceState(
          null,
          "",
          `${location.pathname}${location.search}`
        );
      }

      requestAnimationFrame(() =>
        window.scrollTo({ top: 0, left: 0, behavior: "auto" })
      );
    };

    Router.events.on("routeChangeComplete", scrollToTop);
    scrollToTop();

    return () => {
      Router.events.off("routeChangeComplete", scrollToTop);
      if (supportsScrollRestoration && previousRestoration) {
        window.history.scrollRestoration = previousRestoration;
      } else if (supportsScrollRestoration) {
        window.history.scrollRestoration = "auto";
      }
    };
  }, []);

  return <Component {...pageProps} />;
}
