import type { NextConfig } from "next";

/**
 * When deployed, the website forwards API and GitHub-login traffic to the backend (BACKEND_URL),
 * so the browser only ever talks to one site and the login cookie works like any first-party cookie.
 * Locally BACKEND_URL is not set and the app calls http://localhost:8080 directly.
 */
const backend = process.env.BACKEND_URL?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    if (!backend) return [];
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/oauth2/:path*", destination: `${backend}/oauth2/:path*` },
      { source: "/login/oauth2/:path*", destination: `${backend}/login/oauth2/:path*` },
    ];
  },
};

export default nextConfig;
