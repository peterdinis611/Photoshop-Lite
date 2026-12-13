import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: '@photoshop-lite/logger',
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
  },
});
