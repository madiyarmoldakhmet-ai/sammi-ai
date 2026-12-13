import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react() as never],
  resolve: { alias: { '@': '/src' } },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'api/**/*.test.ts'] },
});
