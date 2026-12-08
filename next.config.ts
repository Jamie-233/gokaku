import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/[locale]/jlpt/[level]/practice/[section]": ["./samples/**/*"],
    "/[locale]/jlpt/[level]/practice/[section]/*": ["./samples/**/*"],
    "/[locale]/jlpt/[level]/mock/[mockId]": ["./samples/**/*"],
    "/[locale]/jlpt/[level]": ["./content/jlpt/study/**/*", "./samples/**/*"],
    "/[locale]/jlpt/[level]/vocab": ["./content/jlpt/study/**/*"],
    "/[locale]/jlpt/[level]/grammar": ["./content/jlpt/study/**/*"],
    "/[locale]/jlpt/textbooks": ["./content/jlpt/study/**/*"],
    "/[locale]/jlpt/textbooks/[slug]": ["./content/jlpt/study/**/*"],
    "/admin/schedule": ["./content/jlpt/n*/**/*"],
    "/api/cron/schedule": ["./content/jlpt/n*/**/*"],
  },
  agentRules: false,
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
