/**
 * Список столов мира у клиента: загрузка и обновление по событиям сервера.
 *
 * @module client/composables/useTablesList
 */

import type { Ref } from 'vue';
import type { TableSummary } from '../../shared/protocol';
import type { DragonAnteClient } from '../rpcClient';

import { onScopeDispose, ref } from 'vue';

/** Пауза перед перечитыванием списка: склеивает частые ходы ботов, мс */
const REFRESH_DELAY_MS = 600;

/** Список столов */
export interface TablesListState {
  /** Столы мира */
  tables: Ref<TableSummary[]>;
  /** Список загружается впервые */
  loading: Ref<boolean>;
  /** Ошибка загрузки */
  error: Ref<string>;
  /** Перечитывает список */
  refresh: () => Promise<void>;
}

/**
 * Подключается к списку столов мира.
 *
 * @param client - клиент серверной части
 * @returns список столов
 */
export function useTablesList(client: DragonAnteClient): TablesListState {
  const tables = ref<TableSummary[]>([]);
  const loading = ref(true);
  const error = ref('');

  let refreshTimer: ReturnType<typeof setTimeout> | null = null;

  async function refresh(): Promise<void> {
    try {
      tables.value = await client.list();
      error.value = '';
    } catch (listError) {
      error.value = listError instanceof Error ? listError.message : String(listError);
    } finally {
      loading.value = false;
    }
  }

  const stopListening = client.onTableChanged(() => {
    if (refreshTimer) {
      return;
    }

    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      void refresh();
    }, REFRESH_DELAY_MS);
  });

  onScopeDispose(() => {
    stopListening();

    if (refreshTimer) {
      clearTimeout(refreshTimer);
    }
  });

  void refresh();

  return { tables, loading, error, refresh };
}
