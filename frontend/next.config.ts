import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Only set turbopack root for local dev where multiple lockfiles might exist
  ...(process.env.VERCEL
    ? {}
    : {
        turbopack: {
          root: path.resolve(__dirname),
        },
      }),
  async headers() {
    const staticSecurityHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
    ];
    // Scope static headers to paths excluded by src/proxy.ts to avoid duplicate headers
    return [
      { source: "/_next/static/:path*", headers: staticSecurityHeaders },
      { source: "/signatures/:path*", headers: staticSecurityHeaders },
    ];
  },
};

export default nextConfig;
