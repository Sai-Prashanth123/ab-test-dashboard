/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // ./data/ is served as static files so the loader fetches real files, not bundled JSON.
  publicDir: 'data',
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
