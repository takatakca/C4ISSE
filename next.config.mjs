/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // The legal pages read docs/legal/*.md at request time.
  outputFileTracingIncludes: { '/legal/[doc]': ['./docs/legal/**'], '/': ['./docs/legal/**'] },
  async redirects() {
    const error = { type: 'query', key: 'error' };
    return [
      { source: '/', destination: '/es', permanent: false,
        has: [{ type: 'cookie', key: 'site_lang', value: 'es' }], missing: [error] },
      { source: '/', destination: '/es', permanent: false,
        has: [{ type: 'header', key: 'accept-language', value: '[eE][sS](?:[-,;].*)?' }],
        missing: [error, { type: 'cookie', key: 'site_lang' }, { type: 'cookie', key: 'lang' }] },
    ];
  },
  async rewrites() {
    // Keep the shared header's selector in sync with the three-language site selector.
    return { beforeFiles: [{ source: '/api/session/lang', destination: '/api/site/lang' }] };
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        // Clover may show the app inside its dashboard; nobody else may frame it.
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self' https://*.clover.com" },
      ],
    }];
  },
};
export default nextConfig;
