import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { TableSettings } from '../shared/protocol';
import type { Actor } from './tableService';

import { dueHumans, TableService } from './tableService';
import { TableStore } from './tableStore';

const host: Actor = { userId: 'user-host', name: 'Ведущий', isGM: false };
const guest: Actor = { userId: 'user-guest', name: 'Гость', isGM: false };
const master: Actor = { userId: 'user-gm', name: 'Мастер', isGM: true };

const settings: TableSettings = {
  mode: 'full',
  deckMethod: 'random',
  revealSpecials: false,
  victoryRule: 'largest-stock',
  turnSeconds: 0,
  skillsEnabled: false,
  walletStakes: false,
};

const folders: string[] = [];

/** Новый сервис столов в пустой временной папке мира. */
function createService(): { service: TableService; store: TableStore; folder: string } {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dragon-ante-'));

  folders.push(folder);

  const store = new TableStore(folder);

  return { service: new TableService(store), store, folder };
}

/** Создаёт стол и возвращает его код. */
function createTable(service: TableService, tableSettings = settings): string {
  const created = service.create(host, tableSettings);

  if (!created.ok) {
    throw new Error(created.error);
  }

  return created.data.tableId;
}

afterEach(() => {
  for (const folder of folders.splice(0)) {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

describe('TableService', () => {
  it('сажает игроков, прячет чужие руки и не пускает наблюдателя ходить', () => {
    const { service } = createService();
    const tableId = createTable(service);

    expect(service.act(guest, tableId, 0, { type: 'join' }).ok).toBe(true);
    expect(service.act(guest, tableId, 0, { type: 'start' })).toEqual({
      ok: false,
      error: 'Партию начинает создатель стола или мастер.',
    });
    expect(service.act(host, tableId, 0, { type: 'start' }).ok).toBe(true);

    const hostView = service.view(host, tableId);
    const spectatorView = service.view(master, tableId);

    if (!hostView.ok || !spectatorView.ok) {
      throw new Error('Стол не прочитан');
    }

    const ownSeat = hostView.data.game.players.find((seat) => seat.id === host.userId);
    const otherSeat = hostView.data.game.players.find((seat) => seat.id === guest.userId);

    expect(ownSeat?.hand?.length).toBeGreaterThan(0);
    expect(otherSeat?.hand).toBeUndefined();
    expect(spectatorView.data.game.players.every((seat) => seat.hand === undefined)).toBe(true);
    expect(hostView.data.game.deck).toBeUndefined();

    const revision = hostView.data.game.revision;
    const firstCard = ownSeat?.hand?.[0] ?? '';

    expect(service.act(master, tableId, revision, { type: 'ante', card: firstCard })).toEqual({
      ok: false,
      error: 'Вы не сидите за этим столом. Наблюдатели не ходят.',
    });
    expect(dueHumans(getGame(service, tableId)).has(host.userId)).toBe(true);
  });

  it('отклоняет ход по устаревшей ревизии', () => {
    const { service } = createService();
    const tableId = createTable(service);

    service.act(guest, tableId, 0, { type: 'join' });
    service.act(host, tableId, 0, { type: 'start' });

    const game = getGame(service, tableId);
    const card = game.players[0]?.hand[0] ?? '';

    expect(service.act(host, tableId, game.revision - 1, { type: 'ante', card })).toEqual({
      ok: false,
      error: 'Стол изменился. Проверьте текущий ход и повторите.',
    });
    expect(service.act(host, tableId, game.revision, { type: 'ante', card }).ok).toBe(true);
  });

  it('закрыть идущую партию может создатель или мастер, но не другой игрок', () => {
    const { service } = createService();
    const tableId = createTable(service);

    service.act(guest, tableId, 0, { type: 'join' });
    service.act(host, tableId, 0, { type: 'start' });

    expect(service.closeBy(guest, tableId)).toEqual({
      ok: false,
      error: 'Закрыть стол может создатель или мастер.',
    });
    expect(service.closeBy(master, tableId)).toEqual({
      ok: true,
      data: { changed: [], removed: [tableId] },
    });
    expect(service.view(host, tableId).ok).toBe(false);
    expect(service.list(host)).toEqual([]);
  });

  it('закрывает стол, когда из ожидания уходят все люди', () => {
    const { service } = createService();
    const tableId = createTable(service);

    service.act(host, tableId, 0, { type: 'addBot' });

    expect(service.act(host, tableId, 0, { type: 'leave' })).toEqual({
      ok: true,
      data: { changed: [], removed: [tableId] },
    });
    expect(service.view(host, tableId).ok).toBe(false);
  });

  it('стол из ботов доигрывает партию тиками сервера и сохраняется на диск', () => {
    const { service, store, folder } = createService();
    const tableId = createTable(service);

    for (let index = 0; index < 3; index++) {
      expect(service.act(host, tableId, 0, { type: 'addBot' }).ok).toBe(true);
    }

    const game = getGame(service, tableId);
    const hostSeat = game.players.find((seat) => seat.id === host.userId);

    if (hostSeat) {
      hostSeat.isBot = true;
    }

    expect(service.act(host, tableId, 0, { type: 'start' }).ok).toBe(true);

    const totalGold = game.players.reduce((sum, seat) => sum + seat.gold, 0) + game.pot + game.hole;
    let now = Date.now();

    for (let step = 0; step < 20000 && game.phase !== 'finished'; step++) {
      now += 1000;
      service.tick(now);

      if (game.phase === 'result') {
        expect(service.act(host, tableId, game.revision, { type: 'next' }).ok).toBe(true);
      }

      const goldNow = game.players.reduce((sum, seat) => sum + seat.gold, 0) + game.pot + game.hole;

      expect(goldNow).toBe(totalGold);
    }

    expect(game.phase).toBe('finished');

    store.flush();

    const saved = new TableStore(folder);

    saved.load();
    expect(saved.get(tableId)?.game.phase).toBe('finished');
  });
});

/** Внутреннее состояние стола для проверок. */
function getGame(service: TableService, tableId: string) {
  const store = Reflect.get(service, 'store');

  if (!(store instanceof TableStore)) {
    throw new Error('Нет хранилища');
  }

  const table = store.get(tableId);

  if (!table) {
    throw new Error('Нет стола');
  }

  return table.game;
}
