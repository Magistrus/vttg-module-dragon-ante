import { describe, expect, it } from 'vitest';

import type { Game } from '../engine/engine';
import type { TableSettings } from '../shared/protocol';
import type { Actor } from './tableService';
import type { StoredTable, TableRepository, TableWallet } from './tableStore';

import { TableService } from './tableService';
import { createHostWallet } from './wallet';

/** Актёр мира с кошельком, как у dnd5e: монеты в `system.currency` */
interface FakeActor {
  id: string;
  name: string;
  ownerIds: string[];
  system: { currency: Record<string, number> };
}

/** Хранилище столов в памяти */
class MemoryRepository implements TableRepository {
  readonly tables = new Map<string, StoredTable>();

  get(tableId: string): StoredTable | undefined {
    return this.tables.get(tableId);
  }

  list(): StoredTable[] {
    return [...this.tables.values()];
  }

  has(tableId: string): boolean {
    return this.tables.has(tableId);
  }

  add(game: Game, wallet?: TableWallet): void {
    this.tables.set(game.code, { game, createdAt: 0, updatedAt: 0, wallet });
  }

  touch(tableId: string): void {
    const table = this.tables.get(tableId);

    if (table) {
      table.game.revision += 1;
    }
  }

  remove(tableId: string): void {
    this.tables.delete(tableId);
  }
}

/**
 * Мир с двумя листами и системой монет без размена.
 *
 * @param gold - золото на листах: Торин (Аня), Лира (Борис)
 */
function createWorld(gold: { torin: number; lira: number }) {
  const actors = new Map<string, FakeActor>([
    ['actor-torin', { id: 'actor-torin', name: 'Торин', ownerIds: ['user-anya'], system: { currency: { gp: gold.torin, sp: 5 } } }],
    ['actor-lira', { id: 'actor-lira', name: 'Лира', ownerIds: ['user-boris'], system: { currency: { gp: gold.lira } } }],
  ]);

  const change = (entity: unknown, amounts: Record<string, number>, sign: number): unknown => {
    if (typeof entity !== 'object' || entity === null || !('id' in entity) || typeof entity.id !== 'string') {
      return null;
    }

    const actor = actors.get(entity.id);

    if (!actor) {
      return null;
    }

    const currency = { ...actor.system.currency };

    for (const [denomination, amount] of Object.entries(amounts)) {
      const next = (currency[denomination] ?? 0) + sign * amount;

      if (next < 0) {
        return null;
      }

      currency[denomination] = next;
    }

    return { ...actor, system: { ...actor.system, currency } };
  };

  const host = {
    getActors: () => [...actors.values()],
    findActor: (actorId: string) => actors.get(actorId),
    getSystem: () => ({
      getCurrencyDenominations: () => [{ id: 'cp' }, { id: 'sp' }, { id: 'gp' }],
      getEntityCurrency: (entity: FakeActor) => entity.system.currency,
      takeCurrencyFromEntity: (entity: unknown, amounts: Record<string, number>) => change(entity, amounts, -1),
      giveCurrencyToEntity: (entity: unknown, amounts: Record<string, number>) => change(entity, amounts, 1),
    }),
    entities: {
      canCommitItemExchange: (entities: readonly FakeActor[]) => entities.every((entity) => actors.has(entity.id)),
      commitItemExchange: (entities: readonly FakeActor[]) => {
        for (const entity of entities) {
          actors.set(entity.id, entity);
        }
      },
    },
  };

  const repository = new MemoryRepository();
  const service = new TableService(repository, createHostWallet(host));

  /** Золото на листе. */
  const goldOf = (actorId: string): number => actors.get(actorId)?.system.currency.gp ?? 0;

  return { service, repository, actors, goldOf };
}

const anya: Actor = { userId: 'user-anya', name: 'Аня', isGM: false };
const boris: Actor = { userId: 'user-boris', name: 'Борис', isGM: false };
const master: Actor = { userId: 'user-gm', name: 'Мастер', isGM: true };

const walletSettings: TableSettings = {
  mode: 'full',
  deckMethod: 'random',
  revealSpecials: false,
  victoryRule: 'largest-stock',
  turnSeconds: 0,
  skillsEnabled: false,
  walletStakes: true,
};

/**
 * Стол на золото листов, за которым сидят Аня и Борис (листы привязаны сами).
 *
 * @param world - мир
 */
function seatBoth(world: ReturnType<typeof createWorld>): string {
  const created = world.service.create(anya, walletSettings);

  if (!created.ok) {
    throw new Error(created.error);
  }

  const tableId = created.data.tableId;

  expect(world.service.act(boris, tableId, 0, { type: 'join' }).ok).toBe(true);

  return tableId;
}

describe('ставки из кошельков листов', () => {
  it('сажает с листом сам, когда лист у игрока один, и не пускает ботов', () => {
    const world = createWorld({ torin: 100, lira: 30 });
    const tableId = seatBoth(world);
    const view = world.service.view(anya, tableId);

    expect(view.ok && view.data.wallet?.seats).toEqual({
      'user-anya': { actorId: 'actor-torin', actorName: 'Торин' },
      'user-boris': { actorId: 'actor-lira', actorName: 'Лира' },
    });
    expect(view.ok && view.data.wallet?.buyIn).toBe(20);
    expect(world.service.act(anya, tableId, 0, { type: 'addBot' }).ok).toBe(false);
  });

  it('не даёт выбрать чужой лист, а мастеру — даёт любой свободный', () => {
    const world = createWorld({ torin: 100, lira: 30 });
    const created = world.service.create(master, walletSettings);

    if (!created.ok) {
      throw new Error(created.error);
    }

    const tableId = created.data.tableId;

    world.service.act(anya, tableId, 0, { type: 'join' });

    expect(world.service.act(anya, tableId, 0, { type: 'linkCharacter', actorId: 'actor-lira' })).toEqual({
      ok: false,
      error: 'Этим листом персонажа вы не управляете.',
    });
    expect(world.service.act(master, tableId, 0, { type: 'linkCharacter', actorId: 'actor-torin' })).toEqual({
      ok: false,
      error: 'Лист «Торин» уже выбрал другой игрок.',
    });
    expect(world.service.act(master, tableId, 0, { type: 'linkCharacter', actorId: 'actor-lira' }).ok).toBe(true);
  });

  it('при нехватке золота партия не начинается и ни с кого ничего не снято', () => {
    const world = createWorld({ torin: 100, lira: 15 });
    const tableId = seatBoth(world);
    const started = world.service.act(anya, tableId, 0, { type: 'start' });

    expect(started.ok).toBe(false);
    expect(!started.ok && started.error).toContain('На листе «Лира» не хватает золотых монет: нужно 20 зм., есть 15 зм.');
    expect(world.goldOf('actor-torin')).toBe(100);
    expect(world.goldOf('actor-lira')).toBe(15);
    expect(world.repository.get(tableId)?.game.phase).toBe('lobby');
  });

  it('снимает взнос при старте и возвращает на листы всё золото партии в конце', () => {
    const world = createWorld({ torin: 100, lira: 30 });
    const tableId = seatBoth(world);

    expect(world.service.act(anya, tableId, 0, { type: 'start' }).ok).toBe(true);
    expect(world.goldOf('actor-torin')).toBe(80);
    expect(world.goldOf('actor-lira')).toBe(10);

    const table = world.repository.get(tableId);

    if (!table) {
      throw new Error('Нет стола');
    }

    // Партию доигрывают боты движка за обоих игроков
    for (const seat of table.game.players) {
      seat.isBot = true;
    }

    let now = Date.now();

    for (let step = 0; step < 20000 && table.game.phase !== 'finished'; step++) {
      now += 1000;
      world.service.tick(now);

      if (table.game.phase === 'result') {
        world.service.act(anya, tableId, table.game.revision, { type: 'next' });
      }
    }

    expect(table.game.phase).toBe('finished');
    expect(world.goldOf('actor-torin') + world.goldOf('actor-lira')).toBe(130);
    expect(table.wallet?.settled).toBe(true);
    expect(table.wallet?.payouts.every((payout) => payout.delivered)).toBe(true);
    expect(table.wallet?.payouts.reduce((sum, payout) => sum + payout.amount, 0)).toBe(40);

    // Повторный тик ничего не платит второй раз
    world.service.tick(now + 1000);
    expect(world.goldOf('actor-torin') + world.goldOf('actor-lira')).toBe(130);
  });

  it('при закрытии посреди партии возвращает склады и банк на листы', () => {
    const world = createWorld({ torin: 100, lira: 30 });
    const tableId = seatBoth(world);

    world.service.act(anya, tableId, 0, { type: 'start' });

    const table = world.repository.get(tableId);
    const anyaSeat = table?.game.players.find((seat) => seat.id === anya.userId);
    const card = anyaSeat?.hand[0] ?? '';

    // Ставка Ани уходит в банк вместе со ставкой Бориса после его хода
    world.service.act(anya, tableId, table?.game.revision ?? 0, { type: 'ante', card });

    expect(world.service.closeBy(anya, tableId).ok).toBe(true);
    expect(world.goldOf('actor-torin') + world.goldOf('actor-lira')).toBe(130);
  });
});
