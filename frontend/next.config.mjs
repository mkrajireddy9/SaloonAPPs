/**
 * Keep development and production artifacts separate. Running `next build`
 * while `next dev` is active must not replace the dev server's chunks.
 */
import { createRequire } from 'node:module';
const targets = createRequire(import.meta.url)('../halo-apps.json');
const id = process.env.NEXT_PUBLIC_HALO_APP;
if (id && !Object.hasOwn(targets, id)) throw new Error('Unknown Halo app');
// Next.js development bundles use eval-based source maps.
const devScriptSource = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : "";
const nextConfig = {
  distDir: id ? `.next-${id}${process.env.NODE_ENV === 'development' ? '-dev' : ''}` : process.env.NEXT_DIST_DIR || '.next',
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: process.env.NODE_ENV === 'development' ? 'strict-origin' : 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' },
      { key: 'Content-Security-Policy', value: "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'" + devScriptSource + " https://accounts.google.com https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https: " + (process.env.NODE_ENV !== 'production' ? 'http://localhost:* ws://localhost:*' : (process.env.NEXT_PUBLIC_API_URL || '')) + "; frame-src https://accounts.google.com https://api.razorpay.com https://checkout.razorpay.com; media-src 'self' blob:; worker-src 'self' blob:" },
      ...(process.env.NODE_ENV === 'production' ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
    ] }];
  },
};

export default nextConfig;
