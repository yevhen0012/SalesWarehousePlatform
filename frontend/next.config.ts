import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    // Avoid Turbopack HMR chunk 404s (e.g. [turbopack]/browser/dev/hmr-client)
    turbopackClientSideNestedAsyncChunking: true,
  },
};

export default nextConfig;
