/**
 * Логика столов поверх движка: создание, действия участников, ход ботов и
 * таймеров, список столов и состояние стола глазами участника.
 *
 * Модуль не знает о WebSocket и RPC хоста — их подключает `index.ts`. Ошибки
 * движка (брошенные `Error` с понятным текстом) превращаются здесь в ответ
 * `{ ok: false, error }`, иначе хост отдал бы клиенту общее «Ошибка
 * обработчика модуля».
 *
 * @module server/tableService
 */

import type {
  RpcResult,
  TableAction,
  TableSettings,
  TableSummary,
  TableViewPayload,
} from '../shared/protocol';
import type { StoredTable, TableRepository } from './tableStore';
import type { WalletGateway } from './wallet';

import { addBot, removeBot, runBots } from '../engine/bots';
import { parseDeckOptions } from '../engine/deck-options';
import {
  ante,
  choose,
  createGame,
  log,
  next,
  pickDeckCard,
  play,
  player,
  readyDeck,
  resumeForcedChoices,
  selectSkill,
  start,
  upgrade,
  view,
  type Game,
  type Player,
} from '../engine/engine';
import { expireTurns, syncClock } from '../engine/turn-clock';
import {
  autoLinkCharacter,
  collectBuyIns,
  createTableWallet,
  linkCharacter,
  refundBuyIns,
  settleWallet,
  unlinkCharacter,
  walletViewOf,
} from './tableWallet';

/** Больше игроков за стол не садится (ограничение правил) */
const MAX_PLAYERS = 6;

/** Сколько записей истории отдавать клиенту */
const VIEW_LOG_LIMIT = 150;

/** Сколько хранится законченный стол, мс (14 дней) */
const FINISHED_TABLE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

/** Символы кода стола: без похожих друг на друга 0/O и 1/I */
const TABLE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Длина кода стола */
const TABLE_CODE_LENGTH = 5;

/** Действия, которые опираются на увиденное состояние стола */
const REVISION_CHECKED_ACTIONS = new Set<TableAction['type']>([
  'pickDeckCard',
  'selectSkill',
  'ante',
  'play',
  'choose',
  'next',
]);

/** Кто действует */
export interface Actor {
  /** ID участника мира */
  userId: string;
  /** Имя участника */
  name: string;
  /** Участник — мастер */
  isGM: boolean;
}

/** Что изменилось после действия или тика */
export interface ChangeReport {
  /** Коды изменившихся столов */
  changed: string[];
  /** Коды закрытых столов */
  removed: string[];
}

/**
 * Превращает исключение в текст для участника.
 *
 * @param error - пойманное исключение
 * @returns понятный текст ошибки
 */
function errorText(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Не удалось выполнить действие.';
}

/**
 * Создаёт уникальный код стола.
 *
 * @param store - хранилище столов
 * @returns свободный код
 */
function createTableCode(store: TableRepository): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(TABLE_CODE_LENGTH));

    const code = [...bytes]
      .map((byte) => TABLE_CODE_ALPHABET[byte % TABLE_CODE_ALPHABET.length])
      .join('');

    if (!store.has(code)) {
      return code;
    }
  }
}

/**
 * Может ли участник управлять столом: создатель или мастер.
 *
 * @param game - партия
 * @param actor - участник
 */
function canManage(game: Game, actor: Actor): boolean {
  return actor.isGM || game.host === actor.userId;
}

/**
 * Игрок стола, которым сидит участник.
 *
 * @param game - партия
 * @param userId - ID участника
 * @returns игрок или `undefined`, если участник лишь наблюдает
 */
function seatOf(game: Game, userId: string): Player | undefined {
  return game.players.find((seat) => seat.id === userId);
}

/**
 * Игрок стола, который обязан быть за столом для этого действия.
 *
 * @param game - партия
 * @param userId - ID участника
 * @returns игрок
 */
function requireSeat(game: Game, userId: string): Player {
  const seat = seatOf(game, userId);

  if (!seat) {
    throw new Error('Вы не сидите за этим столом. Наблюдатели не ходят.');
  }

  return seat;
}

/**
 * Включён ли у стола таймер хода.
 *
 * @param game - партия
 */
function hasTurnTimer(game: Game): boolean {
  return (game.turnSeconds ?? 0) > 0;
}

/**
 * Синхронизирует таймер хода, если он включён у стола.
 *
 * @param game - партия
 */
function syncTableClock(game: Game): void {
  if (hasTurnTimer(game)) {
    syncClock(game);
  }
}

/**
 * Передаёт роль создателя первому оставшемуся человеку.
 *
 * @param game - партия в фазе ожидания
 * @returns `false`, если людей за столом не осталось
 */
function reassignHost(game: Game): boolean {
  const nextHost = game.players.find((seat) => !seat.isBot);

  if (!nextHost) {
    return false;
  }

  if (game.host !== nextHost.id) {
    game.host = nextHost.id;
    log(game, nextHost.name + ' теперь ведёт стол.');
  }

  return true;
}

/**
 * Выполняет действие участника над партией. Бросает `Error` с текстом для
 * участника, если действие недопустимо.
 *
 * @param game - партия
 * @param actor - участник
 * @param action - действие
 * @returns `'removed'`, если стол закрылся (все люди ушли из ожидания)
 */
function applyAction(
  game: Game,
  actor: Actor,
  action: TableAction,
): 'changed' | 'removed' {
  const managerId = canManage(game, actor) ? game.host : actor.userId;

  switch (action.type) {
    case 'join': {
      if (game.phase !== 'lobby') {
        throw new Error('Партия уже началась — можно только наблюдать.');
      }

      if (seatOf(game, actor.userId)) {
        throw new Error('Вы уже за этим столом.');
      }

      if (game.players.length >= MAX_PLAYERS) {
        throw new Error('За столом уже шесть игроков.');
      }

      game.players.push(player(actor.userId, actor.name));
      log(game, actor.name + ' садится за стол.');

      return 'changed';
    }

    case 'leave': {
      if (game.phase !== 'lobby') {
        throw new Error('Встать из-за стола можно только до начала партии.');
      }

      requireSeat(game, actor.userId);
      game.players = game.players.filter((seat) => seat.id !== actor.userId);
      log(game, actor.name + ' встаёт из-за стола.');

      return reassignHost(game) ? 'changed' : 'removed';
    }

    case 'addBot':
      addBot(game, managerId);

      return 'changed';

    case 'removeBot':
      removeBot(game, managerId, action.botId);

      return 'changed';

    case 'start':
      if (!canManage(game, actor)) {
        throw new Error('Партию начинает создатель стола или мастер.');
      }

      upgrade(game);
      start(game);
      log(game, 'Партия началась. Удачи за столом!');

      return 'changed';

    case 'pickDeckCard':
      pickDeckCard(game, requireSeat(game, actor.userId), action.card);

      return 'changed';

    case 'readyDeck':
      readyDeck(game, requireSeat(game, actor.userId));

      return 'changed';

    case 'selectSkill':
      selectSkill(game, requireSeat(game, actor.userId), action.skill);

      return 'changed';

    case 'ante':
      ante(game, requireSeat(game, actor.userId), action.card);

      return 'changed';

    case 'play':
      play(game, requireSeat(game, actor.userId), action.card);

      return 'changed';

    case 'choose':
      choose(
        game,
        requireSeat(game, actor.userId),
        action.choiceId,
        action.values,
      );

      return 'changed';

    case 'next':
      if (!seatOf(game, actor.userId) && !canManage(game, actor)) {
        throw new Error('Следующий гамбит начинают игроки стола.');
      }

      next(game);

      return 'changed';

    case 'linkCharacter':
      throw new Error('Лист персонажа выбирают за столом на золото листов.');

    case 'chat': {
      const message = action.message.trim();

      if (!message) {
        throw new Error('Пустое сообщение.');
      }

      log(game, actor.name + ': ' + message);

      return 'changed';
    }
  }
}

/**
 * Краткое описание стола для списка.
 *
 * @param table - стол
 * @param actor - кто смотрит
 */
function summarize(table: StoredTable, actor: Actor): TableSummary {
  const { game } = table;

  return {
    id: game.code,
    phase: game.phase,
    mode: game.mode,
    hostName: seatOf(game, game.host)?.name ?? 'Создатель ушёл',
    players: game.players.map((seat) => ({
      id: seat.id,
      name: seat.name,
      isBot: seat.isBot === true,
    })),
    gambit: game.gambit,
    winner: game.winner,
    turnSeconds: game.turnSeconds ?? 0,
    walletStakes: Boolean(table.wallet),
    seated: Boolean(seatOf(game, actor.userId)),
    canClose: canManage(game, actor),
    updatedAt: table.updatedAt,
  };
}

/**
 * Ключ того, чего партия ждёт сейчас: меняется с каждым новым ходом,
 * выбором или фазой. По нему не повторяются напоминания о ходе.
 *
 * @param game - партия
 */
function waitingKey(game: Game): string {
  return [
    game.phase,
    game.gambit,
    game.round,
    game.roundPass ?? 0,
    game.turn,
    game.played.length,
    game.anteAttempt ?? 0,
    game.pending?.id ?? '',
    game.deckPreparation?.stage ?? '',
    game.deckPreparation?.picks.length ?? 0,
  ].join(':');
}

/**
 * Кого из людей партия ждёт сейчас и чего именно.
 *
 * @param game - партия
 * @returns ID участника → что от него ждут
 */
export function dueHumans(game: Game): Map<string, string> {
  const due = new Map<string, string>();

  /**
   * Отмечает игрока, если он человек и в игре.
   *
   * @param seat - игрок
   * @param title - что от него ждут
   */
  const mark = (seat: Player | undefined, title: string): void => {
    if (seat && !seat.isBot && !seat.eliminated) {
      due.set(seat.id, title);
    }
  };

  if (game.pending) {
    mark(seatOf(game, game.pending.player), 'Нужен ваш выбор: ' + game.pending.title);

    return due;
  }

  if (game.phase === 'deck' && game.deckPreparation) {
    const preparation = game.deckPreparation;

    if (preparation.stage === 'draft') {
      mark(game.players[preparation.picks.length], 'Выберите особую карту для колоды');
    } else {
      for (const seat of game.players) {
        if (!preparation.ready.includes(seat.id)) {
          mark(seat, 'Посмотрите состав колоды');
        }
      }
    }
  } else if (game.phase === 'skills') {
    for (const seat of game.players) {
      if (!seat.skill) {
        mark(seat, 'Выберите спецспособность');
      }
    }
  } else if (game.phase === 'ante') {
    for (const seat of game.players) {
      if (!seat.ante) {
        mark(seat, 'Выберите карту ставки');
      }
    }
  } else if (game.phase === 'play') {
    mark(game.players[game.turn], 'Ваш ход');
  }

  return due;
}

/** Столы мира и действия над ними */
export class TableService {
  /** Последние напоминания о ходе: стол → `участник|ключ ожидания` */
  private readonly notified = new Map<string, Set<string>>();

  /**
   * @param store - хранилище столов
   * @param wallet - кошельки листов персонажей; `null` — ставок из листов нет
   */
  constructor(
    private readonly store: TableRepository,
    private readonly wallet: WalletGateway | null = null,
  ) {}

  /** Убирает давно законченные столы. */
  pruneFinished(now = Date.now()): void {
    for (const table of this.store.list()) {
      if (
        table.game.phase === 'finished'
        && now - table.updatedAt > FINISHED_TABLE_TTL_MS
      ) {
        this.store.remove(table.game.code);
      }
    }
  }

  /**
   * Список столов мира: свои сначала, затем по свежести.
   *
   * @param actor - кто смотрит
   */
  list(actor: Actor): TableSummary[] {
    return this.store
      .list()
      .map((table) => summarize(table, actor))
      .sort(
        (left, right) =>
          Number(right.seated) - Number(left.seated)
          || right.updatedAt - left.updatedAt,
      );
  }

  /**
   * Создаёт стол; создатель сразу садится за него.
   *
   * @param actor - создатель
   * @param settings - настройки стола
   * @returns код стола
   */
  create(actor: Actor, settings: TableSettings): RpcResult<{ tableId: string }> {
    if (settings.walletStakes && !this.wallet?.isAvailable()) {
      return {
        ok: false,
        error: 'Ставки из кошельков листов недоступны: игровая система мира не даёт листам золотых монет.',
      };
    }

    try {
      const game = createGame(
        createTableCode(this.store),
        settings.mode,
        actor.userId,
        actor.name,
      );

      const deckRequest =
        settings.mode === 'special'
          ? undefined
          : { method: settings.deckMethod, reveal: settings.revealSpecials };

      game.deckOptions = parseDeckOptions(settings.mode, deckRequest);
      game.victoryRule = settings.victoryRule;
      game.turnSeconds = settings.turnSeconds;
      game.skillsEnabled = settings.skillsEnabled;
      game.log = [
        settings.walletStakes
          ? actor.name + ' открывает стол на золото из кошельков листов персонажей.'
          : actor.name + ' открывает стол. Пригласите друзей или добавьте ботов.',
      ];

      this.store.add(game, settings.walletStakes ? createTableWallet() : undefined);

      const created = this.store.get(game.code);

      if (created) {
        autoLinkCharacter(created, actor, this.wallet);
      }

      return { ok: true, data: { tableId: game.code } };
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
  }

  /**
   * Состояние стола глазами участника: чужие руки и колода скрыты.
   *
   * @param actor - кто смотрит
   * @param tableId - код стола
   */
  view(actor: Actor, tableId: string): RpcResult<TableViewPayload> {
    const table = this.store.get(tableId);

    if (!table) {
      return { ok: false, error: 'Стол закрыт.' };
    }

    const visible = view(table.game, actor.userId);

    return {
      ok: true,
      data: {
        game: { ...visible, log: visible.log.slice(-VIEW_LOG_LIMIT) },
        me: actor.userId,
        canManage: canManage(table.game, actor),
        serverNow: Date.now(),
        wallet: walletViewOf(table, actor, this.wallet),
      },
    };
  }

  /**
   * Действие участника за столом.
   *
   * @param actor - участник
   * @param tableId - код стола
   * @param revision - ревизия, которую видел участник
   * @param action - действие
   * @returns отказ или отчёт об изменениях
   */
  act(
    actor: Actor,
    tableId: string,
    revision: number,
    action: TableAction,
  ): RpcResult<ChangeReport> {
    const table = this.store.get(tableId);

    if (!table) {
      return { ok: false, error: 'Стол закрыт.' };
    }

    const { game } = table;

    if (REVISION_CHECKED_ACTIONS.has(action.type) && revision !== game.revision) {
      return { ok: false, error: 'Стол изменился. Проверьте текущий ход и повторите.' };
    }

    try {
      if (action.type === 'linkCharacter') {
        linkCharacter(table, actor, action.actorId, this.wallet);
        this.store.touch(tableId);

        return { ok: true, data: { changed: [tableId], removed: [] } };
      }

      if (table.wallet && action.type === 'addBot') {
        throw new Error('За стол на золото листов боты не садятся: их склад взялся бы из ниоткуда.');
      }

      if (table.wallet && action.type === 'start') {
        if (!canManage(game, actor)) {
          throw new Error('Партию начинает создатель стола или мастер.');
        }

        if (game.phase !== 'lobby' || game.players.length < 2) {
          throw new Error('Для старта нужны 2–6 игроков.');
        }

        collectBuyIns(table, this.wallet);
      }

      let outcome: 'changed' | 'removed';

      try {
        outcome = applyAction(game, actor, action);
      } catch (error) {
        if (action.type === 'start') {
          refundBuyIns(table, this.wallet);
        }

        throw error;
      }

      if (outcome === 'removed') {
        this.close(tableId);

        return { ok: true, data: { changed: [], removed: [tableId] } };
      }

      if (action.type === 'join') {
        autoLinkCharacter(table, actor, this.wallet);
      }

      if (action.type === 'leave') {
        unlinkCharacter(table, actor.userId);
      }

      this.settleIfFinished(table);
      syncTableClock(game);
      this.store.touch(tableId);

      return { ok: true, data: { changed: [tableId], removed: [] } };
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
  }

  /**
   * Закрывает стол по просьбе создателя или мастера.
   *
   * @param actor - участник
   * @param tableId - код стола
   */
  closeBy(actor: Actor, tableId: string): RpcResult<ChangeReport> {
    const table = this.store.get(tableId);

    if (!table) {
      return { ok: false, error: 'Стол уже закрыт.' };
    }

    if (!canManage(table.game, actor)) {
      return { ok: false, error: 'Закрыть стол может создатель или мастер.' };
    }

    settleWallet(table, this.wallet, 'closed');
    this.close(tableId);

    return { ok: true, data: { changed: [], removed: [tableId] } };
  }

  /**
   * Ход времени: боты делают ходы, истекают таймеры, продолжаются
   * обязательные выборы без вариантов.
   *
   * @param now - текущее время, мс
   * @returns столы, которые изменились
   */
  tick(now = Date.now()): string[] {
    const changed: string[] = [];

    for (const table of this.store.list()) {
      const { game } = table;

      if (game.phase === 'lobby' || game.phase === 'finished') {
        continue;
      }

      try {
        let isChanged = hasTurnTimer(game)
          ? expireTurns(game, now)
          : resumeForcedChoices(game);

        isChanged = runBots(game, now) || isChanged;

        if (isChanged) {
          this.settleIfFinished(table);
          syncTableClock(game);
          this.store.touch(game.code);
          changed.push(game.code);
        }
      } catch (error) {
        console.error(`[dragon-ante] Ошибка хода за столом ${game.code}:`, error);
      }
    }

    return changed;
  }

  /**
   * Новые напоминания о ходе: кого стол стал ждать с прошлого раза.
   *
   * @param tableId - код стола
   * @returns ID участника → что от него ждут
   */
  takeTurnReminders(tableId: string): Map<string, string> {
    const table = this.store.get(tableId);
    const reminders = new Map<string, string>();

    if (!table) {
      this.notified.delete(tableId);

      return reminders;
    }

    const key = waitingKey(table.game);
    const previous = this.notified.get(tableId) ?? new Set<string>();
    const current = new Set<string>();

    for (const [userId, title] of dueHumans(table.game)) {
      const mark = userId + '|' + key;

      current.add(mark);

      if (!previous.has(mark)) {
        reminders.set(userId, title);
      }
    }

    this.notified.set(tableId, current);

    return reminders;
  }

  /**
   * Возвращает склады на листы, когда партия на золото листов окончена.
   *
   * @param table - стол
   */
  private settleIfFinished(table: StoredTable): void {
    if (table.game.phase === 'finished') {
      settleWallet(table, this.wallet, 'finished');
    }
  }

  private close(tableId: string): void {
    this.store.remove(tableId);
    this.notified.delete(tableId);
  }
}
