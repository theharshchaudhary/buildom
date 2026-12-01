import type { NextConfig } from 'next';

// The admin dashboard is all live, per-user data, so it renders at request
// time; Cache Components (and partial prefetching) are left off on purpose.
const nextConfig: NextConfig = {
  transpilePackages: ['@buildom/shared'],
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
