import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Luôn chạy local ở cổng 3000; cổng bận thì báo lỗi thay vì tự nhảy sang cổng khác.
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
});
