import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vite';

/**
 * Сборка серверной части модуля: ESM `dist/index.js` для сервера мира.
 *
 * Хост импортирует файл динамическим `import()` и создаёт экспортированный
 * класс. Зависимости (Zod, движок игры) вшиваются в файл: у папки модуля нет
 * своих `node_modules`. Встроенные модули Node остаются внешними.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    ssr: fileURLToPath(new URL('./src/server/index.ts', import.meta.url)),
    target: 'node22',
    minify: false,
    rollupOptions: {
      output: {
        format: 'es',
        entryFileNames: 'index.js',
      },
    },
  },
  ssr: {
    noExternal: true,
    target: 'node',
  },
});
