/** The only host for inscription content. `contentUrlFor` answers no other. */
const INSCRIPTIONS = 'https://ord-lb.ordinalswallet.com';
/** The only host for NFT pictures (ADR-0020). `src/lib/nft-picture.ts` answers no other. */
const NFT_PICTURES = 'https://cdn.helius-rpc.com';

/**
 * The app talks only to itself; the RPC and indexers are called from the server. Inline scripts are
 * allowed because Next.js hydrates through them and these pages are static, so no nonce is possible.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  `img-src 'self' data: ${INSCRIPTIONS} ${NFT_PICTURES}`,
  `media-src 'self' ${INSCRIPTIONS}`,
  `frame-src ${INSCRIPTIONS}`,
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Webpack configuration for Solana and crypto libraries
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      net: false,
      tls: false,
      crypto: false,
    };

    // Handle Web Workers
    config.module.rules.push({
      test: /\.worker\.(js|ts)$/,
      loader: 'worker-loader',
      options: {
        filename: 'static/[hash].worker.js',
        publicPath: '/_next/',
      },
    });

    return config;
  },

  // No page uses next/image. Off, so /_next/image is not an open decoder for remote files
  // (GHSA-2464-fhr4-w9xw, GHSA-2xp9-vwfh-vxw4).
  images: { unoptimized: true },

  // Headers for security
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Content-Security-Policy',
            value: contentSecurityPolicy,
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
