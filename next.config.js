/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // A static site in out/, served by Firebase Hosting (see firebase.json).
  // There is no Next.js server, so no API routes or getServerSideProps.
  output: 'export',
  images: {
    // The image optimizer needs a server, so next/image loads the picsum URL as is.
    unoptimized: true,
  },
}

module.exports = nextConfig
