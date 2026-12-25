/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  env: {
    // Google Analytics, on the live site only, so local builds and preview deploys are not counted.
    NEXT_PUBLIC_GA_ID: process.env.VERCEL_ENV === "production" ? "G-8LCP3CW31G" : "",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
  // Old addresses keep working.
  async redirects() {
    return [
      { source: "/workspace/:id", destination: "/code/:id", permanent: false },
      { source: "/HelpCenter", destination: "/help", permanent: false },
      { source: "/pricing", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
