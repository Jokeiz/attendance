import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  eslint: { ignoreDuringBuilds: true }, // run `npm run lint` yourself; don't block deploys on style
};

export default nextConfig;
