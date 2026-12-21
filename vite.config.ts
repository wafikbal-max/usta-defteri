/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'wafmobil',
        short_name: 'wafmobil',
        description: 'Oto sanayi esnafı için iş emri ve veresiye defteri',
        lang: 'tr',
        theme_color: '#1f4fb4',
        background_color: '#f4f5f7',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // PDF fontları (public/fonts) ve PDF modülü de önbelleğe girsin: fiş internetsiz de üretilsin
        globPatterns: ['**/*.{js,css,html,svg,png,ttf,woff2}'],
        // Tanıtım sayfasının başlık fontu ve logosu yalnız tanıtımda gerekir; panel kullanıcısına önceden indirilmesin
        // Açılış animasyonu yalnız telefon uygulamasında oynar (dosyalar APK/IPA içinde); web ziyaretçisine indirilmesin
        globIgnores: ['**/saira-*', 'tanitim/**', 'giris/**'],
        // Manrope uygulamayla gelir (@fontsource-variable/manrope, woff2): Google'a istek gitmez, çevrimdışı çalışır.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
