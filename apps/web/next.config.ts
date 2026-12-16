import path from 'node:path';
import type { NextConfig } from 'next';

// The admin dashboard is all live, per-user data, so it renders at request
// time; Cache Components (and partial prefetching) are left off on purpose.
const nextConfig: NextConfig = {
  transpilePackages: ['@buildom/shared'],
  // Self-contained server for the Zedfo host (deploy/server/deploy-admin.sh).
  output: 'standalone',
  // Monorepo: trace dependencies from the repo root so @buildom/shared is included.
  outputFileTracingRoot: path.join(__dirname, '..', '..'),
  // Only the logo goes through next/image; skip the optimizer (and its sharp dependency).
  images: { unoptimized: true },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
