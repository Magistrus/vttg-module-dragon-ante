/**
 * Состояние одного стола у клиента: стол глазами участника, действия и
 * обратный отсчёт таймера хода.
 *
 * Сервер шлёт событие `table-changed` с ревизией; стол перечитывается, только
 * если ревизия новее уже показанной. Действие не применяется локально —
 * клиент ждёт стол от сервера, поэтому чужие руки никогда не попадают к нему.
 *
 * @module client/composables/useDragonTable
 */

import type { Ref } from 'vue';
import type { TableAction, VisibleGame, WalletView } from '../../shared/protocol';
import type { DragonAnteClient } from '../rpcClient';

import { computed, onScopeDispose, ref, shallowRef } from 'vue';

/** Как часто обновлять обратный отсчёт, мс */
const CLOCK_INTERVAL_MS = 500;

/** Состояние стола и действия над ним */
export interface DragonTableState {
  /** Стол глазами участника; `null` — ещё не загружен */
  game: Ref<VisibleGame | null>;
  /** ID вошедшего участника */
  me: Ref<string>;
  /** Участник управляет столом (создатель или мастер) */
  canManage: Ref<boolean>;
  /** Ставки из кошельков листов; `null` — обычный стол */
  wallet: Ref<WalletView | null>;
  /** Стол закрыт */
  closed: Ref<boolean>;
  /** Идёт действие */
  busy: Ref<boolean>;
  /** Последняя ошибка действия */
  error: Ref<string>;
  /** Секунд до конца хода; 0 — таймера нет или время вышло */
  remainingSeconds: Ref<number>;
  /** Выполняет действие за столом; `true` — сервер принял */
  act: (action: TableAction) => Promise<boolean>;
  /** Перечитывает стол */
  refresh: () => Promise<void>;
}

/**
 * Подключается к столу.
 *
 * @param client - клиент серверной части
 * @param tableId - код стола
 * @returns состояние стола
 */
export function useDragonTable(client: DragonAnteClient, tableId: string): DragonTableState {
  const game = shallowRef<VisibleGame | null>(null);
  const me = ref('');
  const canManage = ref(false);
  const wallet = shallowRef<WalletView | null>(null);
  const closed = ref(false);
  const busy = ref(false);
  const error = ref('');
  const serverOffset = ref(0);
  const now = ref(Date.now());

  /** Номер последнего запроса: ответ старого запроса не затирает новый */
  let requestNumber = 0;

  async function refresh(): Promise<void> {
    const current = ++requestNumber;

    try {
      const payload = await client.view(tableId);

      if (current !== requestNumber) {
        return;
      }

      if (!game.value || payload.game.revision >= game.value.revision) {
        game.value = payload.game;
      }

      me.value = payload.me;
      canManage.value = payload.canManage;
      wallet.value = payload.wallet ?? null;
      serverOffset.value = payload.serverNow - Date.now();
    } catch (refreshError) {
      if (current === requestNumber) {
        closed.value = true;
        error.value = refreshError instanceof Error ? refreshError.message : String(refreshError);
      }
    }
  }

  async function act(action: TableAction): Promise<boolean> {
    if (busy.value || !game.value) {
      return false;
    }

    busy.value = true;
    error.value = '';

    try {
      await client.act(tableId, game.value.revision, action);
      await refresh();

      return true;
    } catch (actError) {
      error.value = actError instanceof Error ? actError.message : String(actError);
      await refresh();

      return false;
    } finally {
      busy.value = false;
    }
  }

  const stopListening = client.onTableChanged((event) => {
    if (event.tableId !== tableId) {
      return;
    }

    if (event.revision < 0) {
      closed.value = true;

      return;
    }

    if (!game.value || event.revision > game.value.revision) {
      void refresh();
    }
  });

  const clock = setInterval(() => {
    now.value = Date.now();
  }, CLOCK_INTERVAL_MS);

  onScopeDispose(() => {
    stopListening();
    clearInterval(clock);
  });

  const remainingSeconds = computed(() => {
    const deadline = game.value?.deadlineAt;

    if (!deadline) {
      return 0;
    }

    return Math.max(0, Math.ceil((deadline - now.value - serverOffset.value) / 1000));
  });

  void refresh();

  return { game, me, canManage, wallet, closed, busy, error, remainingSeconds, act, refresh };
}
