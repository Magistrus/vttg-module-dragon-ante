/**
 * Точка входа клиентской части модуля «Ставка трёх драконов».
 *
 * Регистрирует кнопку в тулбаре сцены и окно игры, напоминает о ходе, когда
 * окно закрыто или открыт другой стол. Вся игра идёт на сервере мира.
 *
 * @module client/main
 */

import type { VttgModuleApi } from './hostTypes';

import { defineComponent, h, markRaw } from 'vue';

import { MODULE_ID } from '../shared/protocol';
import { DragonAnteClient } from './rpcClient';
import { activeTableId, isWindowOpen } from './session';
import { playGameSound } from './sound';
import DragonAnteApp from './ui/DragonAnteApp.vue';
import ToolbarButton from './ui/ToolbarButton.vue';
import './styles.css';

/** Порядок кнопки в тулбаре: после встроенных инструментов сцены */
const TOOLBAR_ORDER = 70;

/** Заголовок окна и уведомлений */
const GAME_TITLE = 'Ставка трёх драконов';

VTTModules.register(MODULE_ID, (api: VttgModuleApi) => {
  const client = new DragonAnteClient(api);

  /** ID открытого окна — чтобы не плодить копии по второму клику */
  let openedModalId: string | null = null;

  /**
   * Открывает окно игры.
   *
   * @param tableId - стол, который показать; без него — как было
   */
  function openGameWindow(tableId?: string): void {
    if (tableId) {
      activeTableId.value = tableId;
    }

    if (openedModalId && isWindowOpen.value) {
      return;
    }

    openedModalId = api.modals.open({
      title: GAME_TITLE,
      component: markRaw(DragonAnteApp),
      props: { client },
    });
  }

  // Обёртка прокидывает обработчик клика: слот отдаёт компоненту только свой
  // контекст (`isAdmin`, `activeTool`) и слушателей не вешает.
  const toolbarEntry = defineComponent({
    name: 'DragonAnteToolbarEntry',
    inheritAttrs: false,
    setup() {
      return () => h(ToolbarButton, { onOpen: () => openGameWindow() });
    },
  });

  api.extensions.register({
    slotName: 'toolbar:buttons',
    component: markRaw(toolbarEntry),
    order: TOOLBAR_ORDER,
    label: GAME_TITLE,
  });

  const stopReminders = client.onYourTurn((event) => {
    playGameSound('turn');

    if (isWindowOpen.value && activeTableId.value === event.tableId) {
      return;
    }

    api.notifications.info(GAME_TITLE, `Стол ${event.tableId}: ${event.title}`);
  });

  api.onDispose(() => {
    stopReminders();
  });
});
