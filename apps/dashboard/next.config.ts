import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@auditsdk/schema"],
};

export default nextConfig;
