/**
 * Методы RPC столов и рассылка изменений клиентам.
 *
 * Не зависит от диска: хранилище передаётся снаружи. Так одна и та же
 * проводка работает на сервере мира (`index.ts`, хранилище в файле) и на
 * стенде разработчика (хранилище в памяти).
 *
 * @module server/tableRpc
 */

import type { TableAction } from '../shared/protocol';
import type { HostModuleApi, HostRpcContext } from './hostTypes';
import type { Actor, ChangeReport } from './tableService';
import type { TableRepository } from './tableStore';
import type { WalletGateway } from './wallet';

import { z } from 'zod';

import { TURN_TIMERS } from '../engine/table-rules';
import { RPC_METHODS, SOCKET_EVENTS } from '../shared/protocol';
import { TableService } from './tableService';

/** Код стола */
const tableIdSchema = z.string().regex(/^[A-Z0-9]{3,12}$/);

/** Идентификатор карты, способности или варианта выбора */
const tokenSchema = z.string().min(1).max(80);

/** Действие за столом */
const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('join') }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('addBot') }),
  z.object({ type: z.literal('removeBot'), botId: tokenSchema }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('pickDeckCard'), card: tokenSchema }),
  z.object({ type: z.literal('readyDeck') }),
  z.object({ type: z.literal('selectSkill'), skill: tokenSchema }),
  z.object({ type: z.literal('ante'), card: tokenSchema }),
  z.object({ type: z.literal('play'), card: tokenSchema }),
  z.object({
    type: z.literal('choose'),
    choiceId: tokenSchema,
    values: z.array(tokenSchema).max(20),
  }),
  z.object({ type: z.literal('next') }),
  z.object({ type: z.literal('chat'), message: z.string().max(240) }),
  z.object({ type: z.literal('linkCharacter'), actorId: tokenSchema }),
]) satisfies z.ZodType<TableAction>;

/** Настройки нового стола */
const settingsSchema = z.object({
  mode: z.enum(['full', 'special']),
  deckMethod: z.enum(['random', 'druid', 'draft', 'traditional']),
  revealSpecials: z.boolean(),
  victoryRule: z.enum(['last-standing', 'largest-stock']),
  turnSeconds: z
    .number()
    .int()
    .refine((value) => TURN_TIMERS.some((seconds) => seconds === value)),
  skillsEnabled: z.boolean(),
  walletStakes: z.boolean().default(false),
});

/** Вход методов с кодом стола */
const tableInputSchema = z.object({ tableId: tableIdSchema });

/** Вход действия за столом */
const actInputSchema = z.object({
  tableId: tableIdSchema,
  revision: z.number().int(),
  action: actionSchema,
});

/** Что нужно проводке столов от окружения */
export interface TableRpcOptions {
  /** RPC модуля хоста */
  rpc: HostModuleApi['rpc'];
  /** Хранилище столов */
  repository: TableRepository;
  /** Имя участника мира по id */
  resolveName: (userId: string) => string | undefined;
  /** Кошельки листов персонажей; нет — ставок из листов нет */
  wallet?: WalletGateway | null;
}

/** Подключённые столы */
export interface TableRpcConnection {
  /** Логика столов */
  service: TableService;
  /** Ход времени: боты и таймеры; изменения рассылаются клиентам */
  tick: (now?: number) => void;
}

/**
 * Объявляет методы столов и возвращает тик для ботов и таймеров.
 *
 * @param options - окружение
 * @returns подключённые столы
 */
export function connectTableRpc(options: TableRpcOptions): TableRpcConnection {
  const { rpc, repository, resolveName, wallet = null } = options;
  const service = new TableService(repository, wallet);

  /**
   * Участник мира, вызвавший метод.
   *
   * @param context - контекст вызова
   */
  const actorOf = (context: HostRpcContext): Actor => ({
    userId: context.userId,
    name: resolveName(context.userId)?.trim() || 'Участник',
    isGM: context.isGM,
  });

  /**
   * Сообщает клиентам об изменённых и закрытых столах и напоминает о ходе
   * тем, кого столы стали ждать.
   *
   * @param report - что изменилось
   */
  const broadcast = (report: ChangeReport): void => {
    for (const tableId of report.removed) {
      rpc.emit(SOCKET_EVENTS.tableChanged, { tableId, revision: -1 });
      service.takeTurnReminders(tableId);
    }

    for (const tableId of report.changed) {
      const table = repository.get(tableId);

      if (!table) {
        continue;
      }

      rpc.emit(SOCKET_EVENTS.tableChanged, { tableId, revision: table.game.revision });

      for (const [userId, title] of service.takeTurnReminders(tableId)) {
        rpc.emit(SOCKET_EVENTS.yourTurn, { tableId, title }, { to: [userId] });
      }
    }
  };

  rpc.handle(RPC_METHODS.list, {
    input: z.null().optional(),
    handler: (context) => ({ ok: true, data: service.list(actorOf(context)) }),
  });

  rpc.handle(RPC_METHODS.create, {
    input: settingsSchema,
    handler: (context, settings) => {
      const result = service.create(actorOf(context), settings);

      if (result.ok) {
        broadcast({ changed: [result.data.tableId], removed: [] });
      }

      return result;
    },
  });

  rpc.handle(RPC_METHODS.view, {
    input: tableInputSchema,
    handler: (context, input) => service.view(actorOf(context), input.tableId),
  });

  rpc.handle(RPC_METHODS.act, {
    input: actInputSchema,
    handler: (context, input) => {
      const result = service.act(actorOf(context), input.tableId, input.revision, input.action);

      if (!result.ok) {
        return result;
      }

      broadcast(result.data);

      return { ok: true, data: null };
    },
  });

  rpc.handle(RPC_METHODS.close, {
    input: tableInputSchema,
    handler: (context, input) => {
      const result = service.closeBy(actorOf(context), input.tableId);

      if (!result.ok) {
        return result;
      }

      broadcast(result.data);

      return { ok: true, data: null };
    },
  });

  return {
    service,
    tick: (now) => {
      const changed = service.tick(now);

      if (changed.length) {
        broadcast({ changed, removed: [] });
      }
    },
  };
}
