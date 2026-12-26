import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { POSTHOG_PROXY_PATH, posthogHosts, posthogRegion } from "./src/analytics/posthog";

const posthog = posthogHosts(posthogRegion());

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/[locale]": ["./samples/**/*"],
    "/[locale]/today": ["./content/jlpt/study/**/*", "./samples/**/*"],
    "/[locale]/jlpt/[level]/practice/[section]": ["./content/jlpt/study/**/*", "./samples/**/*"],
    "/[locale]/jlpt/[level]/practice/[section]/*": ["./content/jlpt/study/**/*", "./samples/**/*"],
    "/[locale]/jlpt/[level]/mock/[mockId]": ["./samples/**/*"],
    "/[locale]/jlpt/[level]": ["./content/jlpt/study/**/*", "./samples/**/*"],
    "/[locale]/jlpt/[level]/vocab": ["./content/jlpt/study/**/*"],
    "/[locale]/jlpt/[level]/grammar": ["./content/jlpt/study/**/*"],
    "/[locale]/jlpt/[level]/plan": ["./content/jlpt/study/**/*"],
    "/[locale]/jlpt/textbooks": ["./content/jlpt/study/**/*"],
    "/[locale]/jlpt/textbooks/[slug]": ["./content/jlpt/study/**/*"],
    "/admin/schedule": ["./content/jlpt/n*/**/*"],
    "/admin/social": ["./content/jlpt/n*/**/*"],
    "/api/cron/social-publish": ["./content/jlpt/n*/**/*"],
    "/api/cron/schedule": ["./content/jlpt/n*/**/*"],
  },
  agentRules: false,
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: `${POSTHOG_PROXY_PATH}/static/:path*`, destination: `${posthog.assets}/static/:path*` },
      { source: `${POSTHOG_PROXY_PATH}/array/:path*`, destination: `${posthog.assets}/array/:path*` },
      { source: `${POSTHOG_PROXY_PATH}/:path*`, destination: `${posthog.ingest}/:path*` },
    ];
  },
  experimental: {
    agentUpgrade: false,
    serverActions: { bodySizeLimit: "20mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default createNextIntlPlugin()(nextConfig);
