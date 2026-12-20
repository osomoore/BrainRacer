import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  build: {
    outDir: 'dist-horse-sandbox',
    chunkSizeWarningLimit: 750,
    rolldownOptions: {
      input: fileURLToPath(new URL('../../horse-sandbox.html', import.meta.url)),
    },
  },
});
