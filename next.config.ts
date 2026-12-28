import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stops `next dev` rewriting our AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
