import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  define: { __APP_VERSION__: '"test"' },
  resolve: { alias: { 'virtual:pwa-register': '/tests/unit/setup.ts' } },     // only exists in a real build; tests mock it
  test: { environment: 'jsdom', include: ['tests/unit/**/*.test.ts'], setupFiles: ['tests/unit/setup.ts'] },
});
