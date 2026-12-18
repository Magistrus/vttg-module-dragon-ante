/**
 * Протокол между клиентской и серверной частями модуля: имена методов и
 * событий, действия за столом и ответы сервера.
 *
 * @module shared/protocol
 */

import type { Game, view } from '../engine/engine';
import type { DeckMethod } from '../engine/deck-options';
import type { VictoryRule } from '../engine/table-rules';

/** ID модуля — совпадает с `id` в module.json */
export const MODULE_ID = 'dragon-ante';

/** Методы серверной части */
export const RPC_METHODS = {
  /** Список столов мира */
  list: 'tables.list',
  /** Создать стол */
  create: 'tables.create',
  /** Состояние стола глазами участника */
  view: 'tables.view',
  /** Действие за столом */
  act: 'tables.act',
  /** Закрыть стол */
  close: 'tables.close',
} as const;

/** События серверной части */
export const SOCKET_EVENTS = {
  /** Стол изменился: `{ tableId, revision }`; удалённый стол — `revision: -1` */
  tableChanged: 'table-changed',
  /** Участнику пора ходить: `{ tableId, title }` */
  yourTurn: 'your-turn',
} as const;

/** Колода стола: полная (80 карт) или только особые (30 карт) */
export type DeckMode = 'full' | 'special';

/** Настройки нового стола */
export interface TableSettings {
  /** Колода */
  mode: DeckMode;
  /** Способ составления особых карт полной колоды */
  deckMethod: DeckMethod;
  /** Показать особые карты перед раздачей */
  revealSpecials: boolean;
  /** Условие победы */
  victoryRule: VictoryRule;
  /** Секунд на ход; 0 — без таймера */
  turnSeconds: number;
  /** Спецспособности игроков */
  skillsEnabled: boolean;
  /** Взнос на склад снимается с листа персонажа, итоговый склад возвращается на лист */
  walletStakes: boolean;
}

/** Лист персонажа, которым участник может ставить */
export interface WalletCharacter {
  /** ID актёра */
  actorId: string;
  /** Имя персонажа */
  name: string;
  /** Золотых монет в кошельке листа */
  gold: number;
}

/** Ставки из кошельков листов глазами участника */
export interface WalletView {
  /** Взнос с листа: 10 зм. за каждого за столом (до старта — по текущему составу) */
  buyIn: number;
  /** Взносы сняты с листов (партия началась) */
  collected: boolean;
  /** Склады возвращены на листы */
  settled: boolean;
  /** Привязанные листы: ID участника → лист */
  seats: Record<string, { actorId: string; actorName: string }>;
  /** Листы, которыми может ставить вызвавший (только до старта) */
  myCharacters: WalletCharacter[];
  /** Что зачислено на листы после партии */
  payouts: { userId: string; actorName: string; amount: number; delivered: boolean }[];
}

/** Действие участника за столом */
export type TableAction =
  | { type: 'join' }
  | { type: 'leave' }
  | { type: 'addBot' }
  | { type: 'removeBot'; botId: string }
  | { type: 'start' }
  | { type: 'pickDeckCard'; card: string }
  | { type: 'readyDeck' }
  | { type: 'selectSkill'; skill: string }
  | { type: 'ante'; card: string }
  | { type: 'play'; card: string }
  | { type: 'choose'; choiceId: string; values: string[] }
  | { type: 'next' }
  | { type: 'chat'; message: string }
  | { type: 'linkCharacter'; actorId: string };

/** Стол в списке столов мира */
export interface TableSummary {
  /** Код стола */
  id: string;
  /** Фаза партии */
  phase: Game['phase'];
  /** Колода */
  mode: DeckMode;
  /** Имя создателя */
  hostName: string;
  /** Игроки за столом */
  players: { id: string; name: string; isBot: boolean }[];
  /** Номер гамбита */
  gambit: number;
  /** Победитель партии, если она окончена */
  winner: string | null;
  /** Секунд на ход; 0 — без таймера */
  turnSeconds: number;
  /** Ставка из кошельков листов персонажей */
  walletStakes: boolean;
  /** Вызвавший сидит за этим столом */
  seated: boolean;
  /** Вызвавший может закрыть стол (создатель или мастер) */
  canClose: boolean;
  /** Когда стол последний раз менялся, мс */
  updatedAt: number;
}

/** Состояние стола глазами одного участника (скрытые карты убраны) */
export type VisibleGame = ReturnType<typeof view>;

/** Игрок стола глазами участника */
export type VisiblePlayer = VisibleGame['players'][number];

/** Ответ со столом */
export interface TableViewPayload {
  /** Стол глазами вызвавшего */
  game: VisibleGame;
  /** ID вызвавшего; не сидит за столом — наблюдатель */
  me: string;
  /** Вызвавший может управлять столом (создатель или мастер) */
  canManage: boolean;
  /** Время сервера, мс — для таймера хода */
  serverNow: number;
  /** Ставки из кошельков листов; `null` — обычный стол */
  wallet: WalletView | null;
}

/** Ответ сервера: успех с данными или отказ с понятным текстом */
export type RpcResult<Payload> =
  | { ok: true; data: Payload }
  | { ok: false; error: string };

/** Событие «стол изменился» */
export interface TableChangedEvent {
  /** Код стола */
  tableId: string;
  /** Ревизия стола; -1 — стол закрыт */
  revision: number;
}

/** Событие «пора ходить» */
export interface YourTurnEvent {
  /** Код стола */
  tableId: string;
  /** Что ждёт участника */
  title: string;
}
