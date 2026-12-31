import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    proxyClientMaxBodySize: "50mb",
  },
};

// End-to-end tests replace Clerk with a cookie-based stand-in, in a separate
// build folder. Refuse to do that anywhere a real deployment could be built.
if (process.env.E2E_FAKE_AUTH === "1") {
  if (process.env.VERCEL) throw new Error("E2E_FAKE_AUTH must never be set on Vercel");
  nextConfig.distDir = ".next-e2e";
  nextConfig.turbopack = {
    resolveAlias: {
      "@clerk/nextjs": "./e2e/clerk/client.tsx",
      "@clerk/nextjs/server": "./e2e/clerk/server.ts",
    },
  };
}

export default nextConfig;
