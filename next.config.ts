import type { NextConfig } from "next";

const securityHeaders = [
  // Nobody may frame the app (clickjacking on Share / Delete). X-Frame-Options covers older browsers.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Full URL (with document ids) stays on this origin; other sites only see the origin.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  experimental: {
    // Enables forbidden(), so the "no access" page returns a real 403 instead of a 200.
    authInterrupts: true,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
