/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: env.SL_URL
      ? // SL uses a self-signed cert; the proxy keeps the B1SESSION cookie same-origin
        { proxy: { '/b1s': { target: env.SL_URL, changeOrigin: true, secure: false } } }
      : {},
    test: { environment: 'node', passWithNoTests: true },
  };
});
