/**
 * Состояние окна игры на время сессии: какой стол открыт и открыто ли окно.
 * Живёт на уровне модуля, поэтому повторное открытие окна возвращает к столу.
 *
 * @module client/session
 */

import { ref } from 'vue';

/** Открытый стол; `null` — таверна со списком столов */
export const activeTableId = ref<string | null>(null);

/** Окно игры сейчас открыто */
export const isWindowOpen = ref(false);
