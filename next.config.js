/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    // Image URLs never change (picsum seed = word id), so the optimized copy
    // in .next/cache/images is kept for 30 days instead of the default 4 hours.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        //pathname: '/account123/**',
      },
    ],
  },
}

module.exports = nextConfig
