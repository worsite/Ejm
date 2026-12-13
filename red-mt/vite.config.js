import { defineConfig } from 'vite';

// base './' → funciona en Netlify (raíz) y en cualquier subcarpeta.
export default defineConfig({
  base: './',
  build: { target: 'es2020', sourcemap: false },
  server: { port: 5173 },
});
