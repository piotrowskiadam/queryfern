import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const edition = mode === 'agency' ? 'agency' : 'freelancer';
  return {
    plugins: [react(), tailwindcss()],
    define: {
      __QUERYFERN_EDITION__: JSON.stringify(edition),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:8787',
          changeOrigin: true,
          // Resolving publisher links for the full SERP overview can take up to ~2.5 minutes.
          timeout: 300_000,
          proxyTimeout: 300_000,
        },
      },
    },
    build: {
      outDir: edition === 'agency' ? 'dist-agency' : 'dist',
      sourcemap: false,
    },
  };
});
