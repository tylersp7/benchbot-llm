const { withSentryConfig } = require("@sentry/nextjs");

/**
 * Next.js Configuration with Performance Optimizations
 *
 * REASONING:
 * Comprehensive performance tuning for BenchBot application
 * focusing on bundle optimization, caching, and loading performance.
 *
 * DESIGN DECISIONS:
 * - Enable SWC minification for faster builds
 * - Configure image optimization
 * - Set up bundle analysis
 * - Enable compression
 * - Configure caching headers
 */

// Conditionally load bundle analyzer (only available in development)
let withBundleAnalyzer = config => config; // No-op fallback
try {
  withBundleAnalyzer = require("@next/bundle-analyzer")({
    enabled: process.env.ANALYZE === "true",
  });
} catch (error) {
  // Bundle analyzer not available (e.g., in production), use no-op
  console.warn("Bundle analyzer not available, skipping...");
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enable React strict mode for better error detection
  reactStrictMode: true,

  outputFileTracingRoot: __dirname,

  // Optimize production builds
  productionBrowserSourceMaps: false,

  // Configure image optimization
  images: {
    // Use default Next.js image optimization
    domains: ["localhost", "benchbotreporting.ai", "www.benchbotreporting.ai"],
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Compression configuration
  compress: true,

  // Configure headers for caching and security
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
          {
            key: "X-XSS-Protection",
            value: "1; mode=block",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "origin-when-cross-origin",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, must-revalidate",
          },
        ],
      },
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, must-revalidate",
          },
        ],
      },
    ];
  },

  // Webpack configuration for optimizations
  webpack: (config, { dev, isServer, webpack }) => {
    // Production optimizations
    if (!dev && !isServer) {
      // Enable module concatenation
      config.optimization.concatenateModules = true;

      // Configure split chunks for better caching
      config.optimization.splitChunks = {
        chunks: "all",
        maxSize: 200000,
        cacheGroups: {
          default: false,
          vendors: false,
          framework: {
            name: "framework",
            chunks: "all",
            test: /(?<!node_modules.*)[\\/]node_modules[\\/](react|react-dom|scheduler|prop-types|use-subscription)[\\/]/,
            priority: 40,
            enforce: true,
          },
          lib: {
            test(module) {
              return (
                module.size() > 160000 &&
                /node_modules[\\/]/.test(module.identifier())
              );
            },
            name(module) {
              const hash = require("crypto").createHash("sha1");
              hash.update(module.identifier());
              return hash.digest("hex").substring(0, 8);
            },
            priority: 30,
            minChunks: 1,
            reuseExistingChunk: true,
          },
          commons: {
            name: "commons",
            chunks: "all",
            minChunks: 2,
            priority: 20,
          },
          shared: {
            name(module, chunks) {
              return (
                require("crypto")
                  .createHash("sha1")
                  .update(chunks.reduce((acc, chunk) => acc + chunk.name, ""))
                  .digest("hex") + (isServer ? "-server" : "")
              );
            },
            priority: 10,
            minChunks: 2,
            reuseExistingChunk: true,
          },
        },
      };

      // Minimize main bundle
      config.optimization.minimize = true;

      // Configure webpack plugins for performance
      config.plugins.push(
        new webpack.DefinePlugin({
          "process.env.NODE_ENV": JSON.stringify("production"),
        })
      );

      // Add bundle size limit warnings
      config.performance = {
        maxAssetSize: 250000, // 250KB
        maxEntrypointSize: 250000, // 250KB
        hints: "warning",
      };
    }

    // Configure aliases for better imports
    config.resolve.alias = {
      ...config.resolve.alias,
      "@components": require("path").resolve(__dirname, "components"),
      "@lib": require("path").resolve(__dirname, "lib"),
      "@styles": require("path").resolve(__dirname, "styles"),
      "@utils": require("path").resolve(__dirname, "utils"),
    };

    if (!isServer) {
      config.resolve.alias["@clerk/backend"] = false;
      config.resolve.alias["@clerk/backend/dist"] = false;

      if (process.env.NEXT_PUBLIC_SENTRY_ENABLE_REPLAY !== "true") {
        config.resolve.alias["@sentry/replay"] = false;
        config.resolve.alias["@sentry-internal/replay"] = false;
      }
    }

    // Ignore unnecessary files
    config.module.rules.push({
      test: /\.(test|spec)\.(js|jsx|ts|tsx)$/,
      loader: "ignore-loader",
    });

    return config;
  },

  // ESLint configuration
  eslint: {
    // ESLint is a devDependency and not available in Vercel production builds
    // Linting is handled by the pre-deploy GitHub Action which runs before Vercel
    ignoreDuringBuilds: true,
  },

  // TypeScript configuration
  typescript: {
    // Fail builds on TypeScript errors for code quality
    ignoreBuildErrors: false,
  },

  // Experimental features for better performance
  experimental: {
    // Remove invalid options that cause warnings
    // optimizeFonts: true,    // Invalid in Next.js 14
    // modern: true,           // Invalid in Next.js 14
    // runtime: "nodejs",      // Invalid in Next.js 14
    // serverComponents: false, // Invalid in Next.js 14
  },

  // Configure redirects for better routing
  async redirects() {
    return [
      {
        source: "/index",
        destination: "/",
        permanent: true,
      },
    ];
  },

  // Environment variables that should be available on the client
  env: {
    NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version || "2.0.0",
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },

  // Configure module transpilation
  transpilePackages: ["recharts", "react-markdown"],

  // PoweredByHeader
  poweredByHeader: false,

  // Generate build ID based on git commit
  generateBuildId: async () => {
    // Use git commit hash as build ID for better caching
    const { execSync } = require("child_process");
    try {
      const revision = execSync("git rev-parse HEAD").toString().trim();
      return revision.substring(0, 8);
    } catch {
      // Fallback to timestamp if git is not available
      return `build-${Date.now()}`;
    }
  },
};

/**
 * Generate release version for Sentry.
 * Uses Vercel's git SHA environment variable for deployment correlation.
 */
const getSentryRelease = () => {
  // Vercel provides this at build time
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    return `benchbot@${process.env.VERCEL_GIT_COMMIT_SHA.substring(0, 8)}`;
  }

  // Fallback to version or dev
  return `benchbot@${process.env.npm_package_version || "dev"}`;
};

const sentryWebpackPluginOptions = {
  // For all available options, see:
  // https://github.com/getsentry/sentry-webpack-plugin#options

  // Suppresses source map uploading logs during build
  silent: true,
  org: process.env.SENTRY_ORG || "sparks-business-solutions-llc",
  project: process.env.SENTRY_PROJECT || "javascript-nextjs",

  // Release tracking - correlate errors with deployments
  release: getSentryRelease(),

  // Only upload source maps when auth token is available
  ...(process.env.SENTRY_AUTH_TOKEN
    ? {
        authToken: process.env.SENTRY_AUTH_TOKEN,
        // Include source maps for better stack traces
        include: ".next",
        ignore: ["node_modules"],
        // Set commits for release association
        setCommits: {
          auto: true,
          ignoreMissing: true,
        },
      }
    : {}),
};

const sentryNextConfigOptions = {
  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Avoid IE11 transpilation to keep client bundles smaller.
  transpileClientSDK: false,

  // Hides source maps from generated client bundles
  hideSourceMaps: true,

  // Automatically tree-shake Sentry logger statements to reduce bundle size
  disableLogger: true,

  // Enables automatic instrumentation of Vercel Cron Monitors.
  // See the following for more information:
  // https://docs.sentry.io/product/crons/
  // https://vercel.com/docs/cron-jobs
  automaticVercelMonitors: true,
};

const configWithAnalyzers = withBundleAnalyzer(nextConfig);

module.exports = withSentryConfig(
  configWithAnalyzers,
  sentryWebpackPluginOptions,
  sentryNextConfigOptions
);
