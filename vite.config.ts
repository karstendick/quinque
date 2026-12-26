import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_NAME } from './src/ui/appName.ts';

export default defineConfig({
  base: './', // works from any path on any static host
  plugins: [
    react(),
    // Precaches the whole app, so it works offline after the first load.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-180.png'],
      manifest: {
        name: APP_NAME,
        short_name: APP_NAME,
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
