import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @anon-aadhaar/core ships source that does not type check here. `npm run typecheck`
  // checks everything else, and CI runs it.
  typescript: {
    ignoreBuildErrors: true,
  },
  outputFileTracingRoot: path.join(process.cwd(), ".."),
  // Explicitly configure Turbopack to keep Next.js 16 from rejecting custom webpack config.
  turbopack: {},
  webpack: (config, { isServer }) => {
    // Polyfill crypto modules for @anon-aadhaar/react
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        crypto: false,
        stream: false,
        buffer: false,
        fs: false,
        path: false,
        os: false,
      };
    }
    return config;
  },
  // Pages of the first version that moved
  async redirects() {
    return [
      { source: '/dashboard/compliance', destination: '/dashboard/identity', permanent: true },
      { source: '/dashboard/governance', destination: '/dashboard/governors', permanent: true },
      { source: '/dashboard/admin', destination: '/dashboard/governors', permanent: true },
      { source: '/dashboard/history', destination: '/#testnet', permanent: true },
    ];
  },
};

export default nextConfig;
