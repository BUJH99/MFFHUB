/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  devIndicators: false,
  transpilePackages: ['@mff-data-hub/types', '@mff-data-hub/core', '@mff-data-hub/account', '@mff-data-hub/data'],
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: 'thanosvibs.money' }
    ]
  }
};

export default nextConfig;
