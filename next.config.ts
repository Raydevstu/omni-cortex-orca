import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  transpilePackages: ["motion"],
  images: { unoptimized: true },
};

export default nextConfig;
