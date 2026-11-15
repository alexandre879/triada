import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the Django API runs on :8000; Vite forwards these paths to it.
const django = { target: 'http://127.0.0.1:8000', changeOrigin: false };

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': django, '/admin': django, '/static': django, '/sitemap.xml': django, '/robots.txt': django }
  }
});
