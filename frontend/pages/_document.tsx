/**
 * Custom Document
 *
 * Sets up essential HTML document structure including:
 * - Viewport meta tag for mobile responsiveness
 * - Safe area CSS variables for notched devices
 * - Charset and language settings
 */

import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* Viewport meta tag - critical for mobile responsiveness */}
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
        <meta charSet="utf-8" />
        {/* PWA and mobile app support */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        {/* Safe area CSS variables for notched devices (iPhone X+) */}
        <style>{`
          :root {
            --safe-area-inset-top: env(safe-area-inset-top, 0px);
            --safe-area-inset-right: env(safe-area-inset-right, 0px);
            --safe-area-inset-bottom: env(safe-area-inset-bottom, 0px);
            --safe-area-inset-left: env(safe-area-inset-left, 0px);
            --mobile-header-height: 48px;
            --tab-bar-height: 64px;
          }
        `}</style>
      </Head>
      <body className="antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
