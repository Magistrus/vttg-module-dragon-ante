import { fileURLToPath, URL } from 'node:url';

import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

/**
 * Сборка клиентской части модуля.
 *
 * Хост грузит `client.js` обычным `<script>` (не ESM), поэтому формат — IIFE.
 * Vue в бандл не попадает: хост кладёт весь неймспейс Vue в `globalThis.Vue`,
 * и rollup переписывает импорты на этот глобал. Иллюстрации карт из `public/`
 * копируются в `dist/art/` и раздаются хостом как файлы модуля.
 */
export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: fileURLToPath(new URL('./src/client/main.ts', import.meta.url)),
      name: 'VttgDragonAnte',
      formats: ['iife'],
      fileName: () => 'client.js',
      cssFileName: 'styles',
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        globals: { vue: 'Vue' },
        extend: true,
      },
    },
  },
});
