import type { NextConfig } from "next"

import {
  apiBoundaryHeaders,
  createSecurityHeaders,
  portalBoundaryHeaders,
} from "./lib/security"

const securityHeaders = createSecurityHeaders({
  production: process.env.NODE_ENV === "production",
})

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  devIndicators: { position: "bottom-left" },
  output: "standalone",
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    return [
      {
        source: "/es/brunia",
        destination: "/es/portal/brunia",
        permanent: true,
      },
      { source: "/brunia", destination: "/portal/brunia", permanent: true },
    ]
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/api/:path*",
        headers: apiBoundaryHeaders,
      },
      {
        source: "/portal/:path*",
        headers: portalBoundaryHeaders,
      },
      {
        source: "/es/portal/:path*",
        headers: portalBoundaryHeaders,
      },
    ]
  },
}

export default nextConfig
