/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig = {
  reactStrictMode: true,
  // Pin the workspace root to this project (avoids picking up a lockfile in a parent folder).
  outputFileTracingRoot: import.meta.dirname,
  // The load-test runner applies migrations itself (only on the dedicated load-test project).
  outputFileTracingIncludes: { "/api/loadtest/[phase]": ["./prisma/migrations/**/*"] },
  poweredByHeader: false,
  serverExternalPackages: ["bullmq", "ioredis", "bcryptjs"],
  // Enables forbidden() → real HTTP 403 for role-protected pages.
  experimental: { authInterrupts: true },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "cdn.discordapp.com" }],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
