/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@repo/ui", "@dellics/database"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://connect.facebook.net; connect-src 'self' https://*.dellicseducation.com https://*.dellicstravels.com https://www.facebook.com https://connect.facebook.net http://localhost:3000; img-src 'self' data: blob: https: https://www.facebook.com; frame-src 'self' https://www.google.com https://maps.google.com https://www.facebook.com https://vercel.live;",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
