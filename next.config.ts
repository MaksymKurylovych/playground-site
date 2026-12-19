import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  // Pages read the auth cookie, so they render per request; Cache Components is left off for simplicity.
  experimental: {
    agentUpgrade: false,
    serverActions: {
      // Cover/avatar uploads go through server actions; Vercel caps request bodies at 4.5 MB.
      bodySizeLimit: "4.5mb",
    },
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

export default nextConfig;
