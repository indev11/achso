import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // reachable by the machine's Tailscale name (MagicDNS), not only by its IP address
  preview: { allowedHosts: ['.ts.net'] },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // these are imported lazily, so list them or the dev server finds them mid-session, re-bundles and reloads the page
  optimizeDeps: { include: ['@tauri-apps/api/window', '@tauri-apps/plugin-sql', '@tauri-apps/plugin-updater', '@tauri-apps/plugin-process', 'fflate', 'pdfjs-dist'] },
  base: './',
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Achso',
        short_name: 'Achso',
        description: 'Learn German from A1 to C1: words, verbs, phrases, slang and sentences with audio. Offline and private.',
        theme_color: '#0b0b0d',
        background_color: '#0b0b0d',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['bergamot/**'],                       // the translator is only for the Windows app
        // audio is cached the first time it plays; rangeRequests lets iOS Safari seek/stream from the cache
        runtimeCaching: [{
          urlPattern: /\/audio\/.*\.mp3$/,
          handler: 'CacheFirst',
          options: { cacheName: 'audio', rangeRequests: true, cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 6000 } },
        }],
      },
    }),
  ],
});
