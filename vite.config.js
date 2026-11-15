import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the Django API runs on :8000; Vite forwards these paths to it.
const django = { target: 'http://127.0.0.1:8000', changeOrigin: false };

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      // React rarely changes between deploys: keep it in its own long-cached chunk
      output: { advancedChunks: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] } }
    }
  },
  server: {
    port: 5173,
    proxy: { '/api': django, '/admin': django, '/static': django, '/media': django, '/sitemap.xml': django, '/robots.txt': django }
  }
});
