import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingleFile = process.env.SINGLEFILE === 'true';

// https://vite.dev/config/
export default defineConfig({
  base: './',
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  plugins: [
    react(),
    ...(isSingleFile ? [viteSingleFile({ removeViteModuleLoader: true })] : []),
  ],
  build: {
    outDir: isSingleFile ? 'dist-singlefile' : 'dist',
    assetsInlineLimit: isSingleFile ? 100_000_000 : 4096,
    cssCodeSplit: !isSingleFile,
    target: isSingleFile ? 'es2020' : ['es2021', 'chrome105', 'safari14'],
  },
});
