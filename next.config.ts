import type { NextConfig } from "next";
import { parseZones, zoneRewrites } from "./src/lib/zones";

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
  // Separate apps mounted under /playground/<slug> (see src/lib/zones.ts). beforeFiles lets a zone
  // take over its whole path, including the /playground/[slug] page of this app.
  async headers() {
    // The service worker must never be served stale, or users keep an old version.
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] }];
  },
  async rewrites() {
    return { beforeFiles: zoneRewrites(parseZones(process.env.PLAYGROUND_ZONES)), afterFiles: [], fallback: [] };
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
