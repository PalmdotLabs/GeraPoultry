import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pdfmake'],
  allowedDevOrigins: ['127.0.0.1'],
  // Keep the admin sections warm while moving through the sidebar in webpack dev.
  onDemandEntries: { maxInactiveAge: 10 * 60_000, pagesBufferLength: 20 },
  transpilePackages: [
    '@poultry/api-client',
    '@poultry/domain',
    '@poultry/types',
    '@poultry/validation',
  ],
};

export default nextConfig;
