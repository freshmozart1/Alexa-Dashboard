import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Alexa Dashboard',
        short_name: 'Dashboard',
        description: 'Control your smart home devices',
        display: 'standalone',
        start_url: '/',
        theme_color: '#0f1722',
        background_color: '#0f1722',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never let the service worker answer for live data or the socket.
        navigateFallbackDenylist: [/^\/api\//, /^\/ws/],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
  server: {
    // The Claude preview panel (and other harnesses) assign a port via PORT.
    port: Number(process.env.PORT) || 5173,
    proxy: {
      '/api': `http://localhost:${process.env.API_PORT || 3123}`,
      '/ws': { target: `ws://localhost:${process.env.API_PORT || 3123}`, ws: true },
    },
  },
});
