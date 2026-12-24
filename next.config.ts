import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // User-attached URLs and fal CDN artifact URLs can originate from varied hosts
  // and carry expiring signed query strings, so avoid restricting image domains.
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
