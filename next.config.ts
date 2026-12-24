
import type { NextConfig } from "next";
const withPWA = require("@ducanh2912/next-pwa").default({
  dest: "public",
  cacheOnFrontEndNav: false,
  aggressiveFrontEndNavCaching: false,
  reloadOnOnline: true,
  swcMinify: true,
  disable: process.env.NODE_ENV === "development", // Disable PWA in development to prevent infinite loops
  workboxOptions: {
    disableDevLogs: true,
  },
});

import { execSync } from "child_process";
import packageJson from "./package.json";

function getBuildVersion(): string {
  const envSha =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    process.env.K_REVISION;
  if (envSha) {
    return `${packageJson.version}-${envSha.slice(0, 7)}`;
  }
  try {
    const sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
    if (sha) return `${packageJson.version}-${sha}`;
  } catch {
    // Fallback below if git metadata is unavailable
  }
  return `${packageJson.version}-${Date.now()}`;
}

const appVersion = getBuildVersion();

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: appVersion,
  },
  // @ts-ignore
  turbopack: {},
  typescript: {
    ignoreBuildErrors: true,
  },
  output: 'standalone',
  compress: true, // Enable Gzip compression
  images: {
    // Enable optimization
    unoptimized: false,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**', // Allow external images (Firebase Storage, etc.)
      },
    ],
  },
  outputFileTracingRoot: process.cwd(),
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
    scrollRestoration: true, // Enable scroll position restoration on iOS back/swipe
    optimizePackageImports: ['lucide-react', 'date-fns', 'lodash', 'recharts'], // Optional: Improve tree-shaking
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/workbox-:hash.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/manifest.json',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          }
        ]
      }
    ]
  },
};

export default withPWA(nextConfig);
