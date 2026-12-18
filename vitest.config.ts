import { defineConfig } from 'vitest/config';

/** Тесты — логика движка и столов сервера, поэтому среда обычная node. */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
