/**
 * Вызовы серверной части модуля с проверкой ответов.
 *
 * Ответ сервера — внешние данные: конверт `{ ok, data | error }` и список
 * столов проверяются схемой Zod, состояние стола — проверкой каркаса.
 *
 * @module client/rpcClient
 */

import type {
  TableAction,
  TableChangedEvent,
  TableSettings,
  TableSummary,
  TableViewPayload,
  YourTurnEvent,
} from '../shared/protocol';
import type { VttgModuleApi } from './hostTypes';

import { z } from 'zod';

import { RPC_METHODS, SOCKET_EVENTS } from '../shared/protocol';

/** Сколько ждать ответа сервера, мс */
const RPC_TIMEOUT_MS = 15000;

/** Конверт ответа сервера */
const envelopeSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), data: z.unknown() }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);

/** Фазы партии */
const phaseSchema = z.enum([
  'lobby',
  'deck',
  'skills',
  'ante',
  'play',
  'effect',
  'scoring',
  'result',
  'finished',
]);

/** Стол в списке */
const summarySchema = z.object({
  id: z.string(),
  phase: phaseSchema,
  mode: z.enum(['full', 'special']),
  hostName: z.string(),
  players: z.array(z.object({ id: z.string(), name: z.string(), isBot: z.boolean() })),
  gambit: z.number(),
  winner: z.string().nullable(),
  turnSeconds: z.number(),
  walletStakes: z.boolean(),
  seated: z.boolean(),
  canClose: z.boolean(),
  updatedAt: z.number(),
}) satisfies z.ZodType<TableSummary>;

/** Ответ на создание стола */
const createdSchema = z.object({ tableId: z.string() });

/** Событие «стол изменился» */
const tableChangedSchema = z.object({
  tableId: z.string(),
  revision: z.number(),
}) satisfies z.ZodType<TableChangedEvent>;

/** Событие «пора ходить» */
const yourTurnSchema = z.object({
  tableId: z.string(),
  title: z.string(),
}) satisfies z.ZodType<YourTurnEvent>;

/** Каркас стола: поля, без которых интерфейс не нарисовать */
const viewFrameSchema = z.object({
  me: z.string(),
  canManage: z.boolean(),
  serverNow: z.number(),
  game: z
    .object({
      code: z.string(),
      phase: phaseSchema,
      revision: z.number(),
      log: z.array(z.string()),
      players: z.array(
        z
          .object({
            id: z.string(),
            name: z.string(),
            flight: z.array(z.string()),
            gold: z.number(),
            handCount: z.number(),
            strength: z.number(),
          })
          .passthrough(),
      ),
    })
    .passthrough(),
});

/**
 * Проверяет, что ответ — состояние стола. Состояние пишет сам модуль на
 * сервере, поэтому сверяется каркас, а не каждое поле движка.
 *
 * @param value - данные ответа
 */
function isTableView(value: unknown): value is TableViewPayload {
  return viewFrameSchema.safeParse(value).success;
}

/**
 * Разворачивает конверт ответа: отказ сервера становится исключением с его
 * текстом.
 *
 * @param raw - ответ `api.rpc.call`
 * @returns данные успешного ответа
 */
function unwrap(raw: unknown): unknown {
  const envelope = envelopeSchema.safeParse(raw);

  if (!envelope.success) {
    throw new Error('Сервер стола ответил непонятно. Обновите модуль.');
  }

  if (!envelope.data.ok) {
    throw new Error(envelope.data.error);
  }

  return envelope.data.data;
}

/** Клиент серверной части модуля */
export class DragonAnteClient {
  /**
   * @param api - API модуля
   */
  constructor(private readonly api: VttgModuleApi) {}

  /** ID вошедшего участника */
  get userId(): string | null {
    return this.api.scene.getLoggedUserId();
  }

  /** Столы мира. */
  async list(): Promise<TableSummary[]> {
    const data = unwrap(await this.call(RPC_METHODS.list, null));

    return z.array(summarySchema).parse(data);
  }

  /**
   * Создаёт стол.
   *
   * @param settings - настройки стола
   * @returns код стола
   */
  async create(settings: TableSettings): Promise<string> {
    const data = unwrap(await this.call(RPC_METHODS.create, settings));

    return createdSchema.parse(data).tableId;
  }

  /**
   * Стол глазами вошедшего участника.
   *
   * @param tableId - код стола
   */
  async view(tableId: string): Promise<TableViewPayload> {
    const data = unwrap(await this.call(RPC_METHODS.view, { tableId }));

    if (!isTableView(data)) {
      throw new Error('Сервер прислал стол в неизвестном виде. Обновите модуль.');
    }

    return data;
  }

  /**
   * Действие за столом.
   *
   * @param tableId - код стола
   * @param revision - ревизия, которую видит участник
   * @param action - действие
   */
  async act(tableId: string, revision: number, action: TableAction): Promise<void> {
    unwrap(await this.call(RPC_METHODS.act, { tableId, revision, action }));
  }

  /**
   * Закрывает стол.
   *
   * @param tableId - код стола
   */
  async close(tableId: string): Promise<void> {
    unwrap(await this.call(RPC_METHODS.close, { tableId }));
  }

  /**
   * Подписка на изменения столов.
   *
   * @param handler - получатель события
   * @returns отписка
   */
  onTableChanged(handler: (event: TableChangedEvent) => void): () => void {
    return this.api.socket.on(SOCKET_EVENTS.tableChanged, (payload) => {
      const parsed = tableChangedSchema.safeParse(payload);

      if (parsed.success) {
        handler(parsed.data);
      }
    });
  }

  /**
   * Подписка на напоминания о ходе.
   *
   * @param handler - получатель события
   * @returns отписка
   */
  onYourTurn(handler: (event: YourTurnEvent) => void): () => void {
    return this.api.socket.on(SOCKET_EVENTS.yourTurn, (payload) => {
      const parsed = yourTurnSchema.safeParse(payload);

      if (parsed.success) {
        handler(parsed.data);
      }
    });
  }

  private call(method: string, payload: unknown): Promise<unknown> {
    return this.api.rpc.call(method, payload, { timeoutMs: RPC_TIMEOUT_MS });
  }
}
