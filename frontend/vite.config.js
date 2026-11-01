import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Same-origin API in development so the refresh cookie is first-party (mirrors the Vercel rewrite).
    proxy: { '/api': { target: 'http://localhost:5000', changeOrigin: false } },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        // Only pull charting libraries out. Splitting React away from the other libraries created a
        // load-order cycle (the page stayed blank: "Cannot access 'M' before initialization").
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          const nested = id.split(/[/\\]node_modules[/\\]/).pop();
          const parts = nested.split(/[/\\]/);
          const pkg = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
          if (pkg === 'recharts' || pkg === 'victory-vendor' || pkg === 'recharts-scale' || pkg.startsWith('d3-')) return 'charts';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    css: false,
  },
});
