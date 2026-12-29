import { defineConfig } from 'vite';

// GitHub Pages user site (chyon23.github.io) is served from the root.
export default defineConfig({
  base: '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 700 }, // top-level await in main.js; three.js alone is ~600 kB
});
