import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second copy run side by side (e.g. a demo database) without sharing the build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
