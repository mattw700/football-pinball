import { defineConfig } from 'vite';

// base './' lets the built site work from GitHub Pages or any sub-path
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
