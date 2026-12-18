/**
 * Серверная часть модуля «Ставка трёх драконов».
 *
 * Партии идут на сервере мира: только он знает колоду и руки, раздаёт каждому
 * участнику его вид стола и двигает ботов и таймеры. Клиент вызывает методы
 * RPC, а об изменениях узнаёт событием `table-changed` и перечитывает стол.
 *
 * @module server/index
 */

import type { HostModuleApi } from './hostTypes';

import { MODULE_ID } from '../shared/protocol';
import { connectTableRpc } from './tableRpc';
import { TableStore } from './tableStore';
import { createHostWallet, walletSourceFromHost } from './wallet';

/** Как часто сервер двигает ботов и таймеры, мс */
const TICK_INTERVAL_MS = 400;

/** Модуль мира «Ставка трёх драконов» */
export default class DragonAnteModule {
  readonly id = MODULE_ID;

  readonly name = 'Ставка трёх драконов';

  private store: TableStore | null = null;

  private ticker: ReturnType<typeof setInterval> | null = null;

  /**
   * Запуск мира: читает столы, объявляет методы и запускает тик.
   *
   * @param api - серверный API модуля
   */
  init(api: HostModuleApi): void {
    const store = new TableStore(api.state.getWorldFolderPath());

    store.load();
    this.store = store;

    const connection = connectTableRpc({
      rpc: api.rpc,
      repository: store,
      resolveName: (userId) => api.state.findUser(userId)?.username,
      wallet: createHostWallet(walletSourceFromHost(api)),
    });

    connection.service.pruneFinished();
    this.ticker = setInterval(() => connection.tick(), TICK_INTERVAL_MS);
  }

  /** Своих WS-обработчиков нет: всё идёт через RPC хоста. */
  registerHandlers(): void {}

  /** Остановка мира: тик снят, столы записаны на диск. */
  destroy(): void {
    if (this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }

    this.store?.flush();
    this.store = null;
  }
}
