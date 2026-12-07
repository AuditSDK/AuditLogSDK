import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@auditlog/schema"],
};

export default nextConfig;
