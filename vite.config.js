import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crtTransformPlugin } from './src/framework/compiler/vitePluginCrtTransform.js';

export default defineConfig({
  plugins: [react(), crtTransformPlugin()],
  root: '.',
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});

