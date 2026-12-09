import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  // Deploys build into their own folder (NEXT_DIST_DIR=.next-server) so they never disturb a running dev server,
  // and ship Next's standalone server (NEXT_OUTPUT=standalone) — see scripts/deploy-server.sh.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
};

export default nextConfig;
