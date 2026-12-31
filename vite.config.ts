import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { normalizeBase } from './scripts/base-path.ts';

export default defineConfig({
  base: normalizeBase(process.env['BASE_PATH']),
  // Hash routing needs no history fallback, so missing files must answer 404.
  appType: 'mpa',
  plugins: [react()],
  build: { target: 'es2023', sourcemap: false, chunkSizeWarningLimit: 1600 },
  preview: { strictPort: true },
  test: {
    include: ['tests/{unit,integration}/**/*.test.ts'],
    environment: 'node',
    // Some of them play whole days step by step, which takes a while on a busy machine.
    testTimeout: 60_000,
  },
});
