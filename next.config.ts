import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // This app is accessed from a phone/iPad over Tailscale, so requests for
  // Next.js dev resources (HMR socket, JS chunks) arrive from a non-localhost
  // origin. Next 16 blocks those by default, which breaks client hydration —
  // buttons render but their handlers never attach. Allow the Tailscale + LAN
  // hosts so the dev server serves dev resources to them.
  allowedDevOrigins: ["100.69.16.67"],
};

export default nextConfig;
