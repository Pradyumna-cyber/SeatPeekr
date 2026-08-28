import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Content scripts run in a web page, not Node. Ensure React's development
  // environment checks are compiled away instead of reading `process.env`.
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  plugins: [react()],
  build: {
    emptyOutDir: true,
    lib: {
      entry: 'src/content/injector.ts',
      formats: ['iife'],
      name: 'SeatView',
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: { extend: true },
    },
  },
});
