import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Where the dev server forwards /api. Leave VITE_API_URL blank so the app
  // calls its own origin and this proxy carries it to the API -- that keeps
  // the refresh cookie first-party in development.
  const apiUrl = env.API_PROXY_TARGET || env.VITE_API_URL || 'http://localhost:4000';

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
        manifest: {
          name: 'Chitti — Bill banao, chutki mein',
          short_name: 'Chitti',
          description: 'Photo billing and 58mm receipts for small shops.',
          theme_color: '#F97316',
          background_color: '#FFFFFF',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          lang: 'en-IN',
          categories: ['business', 'finance', 'productivity'],
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          // the API is never cached: a stale price would print on a real bill
          navigateFallbackDenylist: [/^\/api/],
          runtimeCaching: [
            {
              // photos this API stores itself. Safe to cache hard: the key in
              // the path never points at a different image
              urlPattern: ({ url }) => url.pathname.startsWith('/api/images/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'item-photos',
                expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/res\.cloudinary\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'item-photos',
                expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts',
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: { enabled: false },
      }),
    ],
    server: {
      port: 5173,
      proxy: {
        '/api': { target: apiUrl, changeOrigin: true, secure: false },
      },
    },
    preview: {
      port: 4173,
      proxy: {
        '/api': { target: apiUrl, changeOrigin: true, secure: false },
      },
    },
    build: {
      target: 'es2020',
      // the `pdf` chunk (jspdf + html2canvas) is ~560 kB and is imported
      // lazily, only when someone asks for a PDF receipt -- it is never in the
      // first load, so the default 500 kB warning is just noise here.
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            pdf: ['jspdf', 'html2canvas'],
          },
        },
      },
    },
  };
});
