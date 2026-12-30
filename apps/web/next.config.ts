import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Static export has no rewrites, so only `next dev` forwards the API to `wrangler dev`.
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return { ...nextConfig, output: "export" };
  return {
    ...nextConfig,
    experimental: {
      // A video may need longer than the usual 30 seconds.
      proxyTimeout: 100_000,
      // `next dev` cuts off everything after 10 MB. The WAV of the longest song has 80.
      proxyClientMaxBodySize: "100mb",
    },
    rewrites: async () => [{ source: "/api/:path*", destination: "http://localhost:8787/api/:path*" }],
  };
}
