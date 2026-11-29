import type { NextConfig } from "next";

const rawPublicApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
const publicApiUrl = rawPublicApiUrl
  ? rawPublicApiUrl.replace(/\/+$/, "")
  : "";
const apiProxyTarget = process.env.API_PROXY_TARGET?.trim().replace(/\/+$/, "");

// Direct cross-site mode needs NEXT_PUBLIC_API_URL (the API origin).
// Same-origin proxy mode needs API_PROXY_TARGET (and NEXT_PUBLIC_API_URL can
// be the frontend origin, or empty for relative /api/v1 requests).
if (process.env.NODE_ENV === "production" && !publicApiUrl && !apiProxyTarget) {
  throw new Error(
    "Set NEXT_PUBLIC_API_URL to your API URL (direct cross-site) or your frontend URL, and/or set API_PROXY_TARGET for same-origin proxying."
  );
}

const imagePatterns = [
  new URL("https://storage.efferd.com/**"),
  {
    protocol: "https" as const,
    hostname: "cdn.shopify.com",
    pathname: "/**",
  },
];

for (const url of [publicApiUrl, apiProxyTarget]) {
  if (url) {
    imagePatterns.push(new URL(`${url}/**`));
  }
}

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  images: {
    remotePatterns: imagePatterns,
  },
  async rewrites() {
    if (!apiProxyTarget) {
      return [];
    }

    // Optional same-origin proxy. The browser talks to the Vercel domain,
    // so the refresh cookie stays first-party and CORS is not needed.
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiProxyTarget}/api/v1/:path*`,
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
