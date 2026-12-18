/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  // Old addresses keep working.
  async redirects() {
    return [
      { source: "/workspace/:id", destination: "/code/:id", permanent: true },
      { source: "/HelpCenter", destination: "/help", permanent: true },
      { source: "/pricing", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
