import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { SETTINGS_KEY, storageKey } from './src/ui/storage.ts';

// Set to the preview's folder name when building a branch preview, and unset for the live site.
const isPreview = Boolean(process.env.VITE_PREVIEW);

export default defineConfig({
  base: './', // works from any path on any static host
  test: { dir: 'src' }, // the tests in e2e/ are Playwright's
  plugins: [
    react(),
    {
      name: 'settings-key',
      transformIndexHtml: (html) =>
        html.replace('%SETTINGS_KEY%', storageKey(SETTINGS_KEY, process.env.VITE_PREVIEW ?? '')),
    },
    // Precaches the whole app, so it works offline after the first load.
    VitePWA({
      registerType: 'autoUpdate',
      // Previews have no offline mode. Their worker only removes itself, and their pages don't
      // register it, because it also deletes the live site's offline copy.
      selfDestroying: isPreview,
      injectRegister: isPreview ? null : 'auto',
      workbox: {
        // The live site's worker also covers /preview/, where it must not answer with the live app.
        navigateFallbackDenylist: [/\/preview\//],
      },
      includeAssets: ['icon.svg', 'icon-180.png'],
      manifest: {
        name: 'Quinque',
        short_name: 'Quinque',
        description: 'A five-tile deduction game',
        display: 'standalone',
        background_color: '#12161d',
        theme_color: '#12161d',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
});
