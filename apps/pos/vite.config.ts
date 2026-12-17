import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    // PWA: service worker chỉ precache "vỏ" ứng dụng (HTML/JS/CSS/icon) để mở được khi mất mạng.
    // KHÔNG cache API: dữ liệu offline (danh mục, đơn, ca) do IndexedDB quản lý (src/db.ts).
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'POS Siêu thị mini',
        short_name: 'POS mini',
        description: 'Bán hàng tại quầy — hoạt động cả khi mất mạng',
        lang: 'vi',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'landscape',
        background_color: '#f1f5f9',
        theme_color: '#0f766e',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: 'index.html',
        // điều hướng tới /api (nếu API cùng origin qua proxy) không được trả về index.html
        navigateFallbackDenylist: [/^\/api\//],
        // không có runtimeCaching → mọi request API đi thẳng ra mạng, không bị SW cache
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
