/**
 * Хранилище столов в памяти — для стенда разработчика.
 *
 * @module dev/memoryRepository
 */

import type { Game } from '../src/engine/engine';
import type { StoredTable, TableRepository, TableWallet } from '../src/server/tableStore';

/** Столы стенда: живут, пока открыта страница */
export class MemoryRepository implements TableRepository {
  private readonly tables = new Map<string, StoredTable>();

  /**
   * Стол по коду.
   *
   * @param tableId - код стола
   */
  get(tableId: string): StoredTable | undefined {
    return this.tables.get(tableId);
  }

  /** Все столы. */
  list(): StoredTable[] {
    return [...this.tables.values()];
  }

  /**
   * Занят ли код стола.
   *
   * @param tableId - код стола
   */
  has(tableId: string): boolean {
    return this.tables.has(tableId);
  }

  /**
   * Добавляет стол.
   *
   * @param game - партия
   */
  add(game: Game, wallet?: TableWallet): void {
    const now = Date.now();

    this.tables.set(game.code, { game, createdAt: now, updatedAt: now, wallet });
  }

  /**
   * Поднимает ревизию стола.
   *
   * @param tableId - код стола
   */
  touch(tableId: string): void {
    const table = this.tables.get(tableId);

    if (table) {
      table.game.revision += 1;
      table.updatedAt = Date.now();
    }
  }

  /**
   * Удаляет стол.
   *
   * @param tableId - код стола
   */
  remove(tableId: string): void {
    this.tables.delete(tableId);
  }
}
