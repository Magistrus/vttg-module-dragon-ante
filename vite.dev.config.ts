import { fileURLToPath, URL } from 'node:url';

import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';

/** Путь, по которому хост раздаёт файлы модуля */
const MODULE_ASSETS_PREFIX = '/module-assets/dragon-ante/';

/**
 * Раздаёт файлы модуля по тому же пути, что и хост: `/module-assets/<id>/…`
 * отдаётся из `public/`.
 */
function moduleAssets(): Plugin {
  return {
    name: 'dragon-ante-module-assets',
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        if (request.url?.startsWith(MODULE_ASSETS_PREFIX)) {
          request.url = '/' + request.url.slice(MODULE_ASSETS_PREFIX.length);
        }

        next();
      });
    },
  };
}

/**
 * Стенд разработчика: окно игры с фальшивым API хоста и серверной логикой
 * столов в памяти браузера. Запуск — `pnpm dev`.
 */
export default defineConfig({
  root: fileURLToPath(new URL('./dev', import.meta.url)),
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  plugins: [vue(), moduleAssets()],
  server: {
    port: 5183,
    strictPort: true,
  },
});
