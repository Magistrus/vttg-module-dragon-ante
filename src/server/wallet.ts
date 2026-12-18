/**
 * Кошельки листов персонажей: снять взнос на склад и вернуть склад на лист.
 *
 * Монеты меняет игровая система мира (`takeCurrencyFromEntity` /
 * `giveCurrencyToEntity` контракта `VttSystem`), а записывает и рассылает
 * лист менеджер сущностей хоста — тем же путём, что и окно хранилища
 * (`canCommitItemExchange` / `commitItemExchange`). Всё это ищется во время
 * работы: если система мира без монет или хост старый, ставки из кошельков
 * просто недоступны, а обычные столы работают.
 *
 * @module server/wallet
 */

import type { WalletCharacter } from '../shared/protocol';

/** Номинал монет ставки: золотые */
export const STAKE_DENOMINATION = 'gp';

/** Снять или зачислить монеты на лист */
export interface WalletTransfer {
  /** ID актёра */
  actorId: string;
  /** Сколько золотых */
  amount: number;
}

/** Итог снятия взносов */
export type WithdrawResult = { ok: true } | { ok: false; error: string };

/** Доступ к кошелькам листов персонажей */
export interface WalletGateway {
  /** Есть ли у мира кошельки с золотыми монетами */
  isAvailable: () => boolean;
  /** Листы, которыми может ставить участник: свои, а мастеру — все */
  listCharacters: (userId: string, isGM: boolean) => WalletCharacter[];
  /** Лист по ID, если участник им управляет */
  findCharacter: (actorId: string, userId: string, isGM: boolean) => WalletCharacter | undefined;
  /** Снимает монеты со всех листов разом; при любом отказе не снимает ни с кого */
  withdraw: (transfers: readonly WalletTransfer[]) => WithdrawResult;
  /** Зачисляет монеты; возвращает ID листов, куда зачислить не удалось */
  deposit: (transfers: readonly WalletTransfer[]) => string[];
}

/** Актёр мира в том виде, что нужен кошельку */
interface ActorLike {
  id: string;
  name: string;
  ownerIds?: readonly string[];
  ownerId?: string | null;
}

/** Часть серверного API хоста, нужная кошельку; всё проверяется при вызове */
export interface WalletHostSource {
  /** Актёры мира */
  getActors?: unknown;
  /** Актёр по ID */
  findActor?: unknown;
  /** Игровая система мира */
  getSystem?: unknown;
  /** Менеджер сущностей хоста */
  entities?: unknown;
}

/** Методы системы и хоста, через которые идут монеты */
interface WalletTools {
  take: (entity: unknown, amounts: Record<string, number>) => unknown;
  give: (entity: unknown, amounts: Record<string, number>) => unknown;
  read: (entity: unknown) => unknown;
  canCommit: (entities: readonly unknown[]) => unknown;
  commit: (entities: readonly unknown[]) => unknown;
}

/**
 * Проверяет, что значение — объект с полями.
 *
 * @param value - значение
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Достаёт метод объекта, привязанный к нему.
 *
 * @param owner - объект
 * @param name - имя метода
 * @returns метод или `undefined`
 */
function methodOf(owner: unknown, name: string): ((...args: unknown[]) => unknown) | undefined {
  if (!isRecord(owner)) {
    return undefined;
  }

  const method: unknown = Reflect.get(owner, name);

  if (typeof method !== 'function') {
    return undefined;
  }

  return (...args: unknown[]): unknown => Reflect.apply(method, owner, args);
}

/**
 * Проверяет, что значение — актёр с id и именем.
 *
 * @param value - значение
 */
function isActorLike(value: unknown): value is ActorLike {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string';
}

/**
 * Управляет ли участник актёром.
 *
 * @param actor - актёр
 * @param userId - участник
 * @param isGM - участник — мастер
 */
function controls(actor: ActorLike, userId: string, isGM: boolean): boolean {
  return isGM || actor.ownerIds?.includes(userId) === true || actor.ownerId === userId;
}

/**
 * Собирает источник кошельков из серверного API модуля: состояние мира и
 * менеджер сущностей.
 *
 * @param api - серверный API модуля
 * @returns источник для {@link createHostWallet}
 */
export function walletSourceFromHost(api: unknown): WalletHostSource {
  const state = isRecord(api) ? api.state : undefined;

  return {
    getActors: methodOf(state, 'getActors'),
    findActor: methodOf(state, 'findActor'),
    getSystem: methodOf(state, 'getSystem'),
    entities: isRecord(api) ? api.entities : undefined,
  };
}

/**
 * Создаёт доступ к кошелькам листов поверх серверного API хоста.
 *
 * @param host - серверный API хоста
 * @returns доступ к кошелькам
 */
export function createHostWallet(host: WalletHostSource): WalletGateway {
  const findActorFn = typeof host.findActor === 'function' ? host.findActor : undefined;
  const getActorsFn = typeof host.getActors === 'function' ? host.getActors : undefined;

  /** Методы системы и хоста; `null` — кошельков нет. */
  const tools = (): WalletTools | null => {
    const system: unknown = typeof host.getSystem === 'function' ? host.getSystem() : null;
    const take = methodOf(system, 'takeCurrencyFromEntity');
    const give = methodOf(system, 'giveCurrencyToEntity');
    const read = methodOf(system, 'getEntityCurrency');
    const denominations = methodOf(system, 'getCurrencyDenominations')?.();
    const canCommit = methodOf(host.entities, 'canCommitItemExchange');
    const commit = methodOf(host.entities, 'commitItemExchange');

    const hasGold = Array.isArray(denominations)
      && denominations.some((entry) => isRecord(entry) && entry.id === STAKE_DENOMINATION);

    if (!take || !give || !read || !canCommit || !commit || !hasGold || !findActorFn || !getActorsFn) {
      return null;
    }

    return { take, give, read, canCommit, commit };
  };

  /** Живой актёр мира по ID. */
  const findActor = (actorId: string): ActorLike | undefined => {
    const actor: unknown = findActorFn?.(actorId);

    return isActorLike(actor) ? actor : undefined;
  };

  /** Золото в кошельке листа. */
  const goldOf = (walletTools: WalletTools, actor: ActorLike): number => {
    const currency = walletTools.read(actor);
    const gold = isRecord(currency) ? currency[STAKE_DENOMINATION] : 0;

    return typeof gold === 'number' && Number.isFinite(gold) ? gold : 0;
  };

  /** Лист для участника. */
  const describe = (walletTools: WalletTools, actor: ActorLike): WalletCharacter => ({
    actorId: actor.id,
    name: actor.name,
    gold: goldOf(walletTools, actor),
  });

  /**
   * Меняет монеты на листах и записывает их разом.
   *
   * @returns обновлённые копии или ID листа, на котором не вышло
   */
  const apply = (
    transfers: readonly WalletTransfer[],
    change: (entity: unknown, amounts: Record<string, number>) => unknown,
  ): { ok: true; entities: unknown[] } | { ok: false; actorId: string } => {
    const entities: unknown[] = [];

    for (const transfer of transfers) {
      if (transfer.amount <= 0) {
        continue;
      }

      const actor = findActor(transfer.actorId);
      const updated = actor ? change(actor, { [STAKE_DENOMINATION]: transfer.amount }) : null;

      if (!isActorLike(updated) || updated.id !== transfer.actorId) {
        return { ok: false, actorId: transfer.actorId };
      }

      entities.push(updated);
    }

    return { ok: true, entities };
  };

  return {
    isAvailable: () => tools() !== null,

    listCharacters: (userId, isGM) => {
      const walletTools = tools();
      const actors: unknown = getActorsFn?.();

      if (!walletTools || !Array.isArray(actors)) {
        return [];
      }

      return actors
        .filter(isActorLike)
        .filter((actor) => controls(actor, userId, isGM))
        .map((actor) => describe(walletTools, actor))
        .sort((left, right) => left.name.localeCompare(right.name, 'ru'));
    },

    findCharacter: (actorId, userId, isGM) => {
      const walletTools = tools();
      const actor = findActor(actorId);

      return walletTools && actor && controls(actor, userId, isGM)
        ? describe(walletTools, actor)
        : undefined;
    },

    withdraw: (transfers) => {
      const walletTools = tools();

      if (!walletTools) {
        return { ok: false, error: 'В этом мире нет кошельков с золотыми монетами.' };
      }

      const planned = apply(transfers, walletTools.take);

      if (!planned.ok) {
        const actor = findActor(planned.actorId);
        const need = transfers.find((transfer) => transfer.actorId === planned.actorId)?.amount ?? 0;

        return {
          ok: false,
          error: actor
            ? `На листе «${actor.name}» не хватает золотых монет: нужно ${need} зм., есть ${goldOf(walletTools, actor)} зм. Размена монет нет.`
            : 'Лист персонажа не найден — выберите другой.',
        };
      }

      if (walletTools.canCommit(planned.entities) !== true) {
        return { ok: false, error: 'Не удалось записать листы персонажей. Попробуйте ещё раз.' };
      }

      walletTools.commit(planned.entities);

      return { ok: true };
    },

    deposit: (transfers) => {
      const walletTools = tools();

      if (!walletTools) {
        return transfers.map((transfer) => transfer.actorId);
      }

      const failed: string[] = [];

      // По одному листу: недоступный лист не должен лишить выплаты остальных
      for (const transfer of transfers) {
        const planned = apply([transfer], walletTools.give);

        if (!planned.ok || walletTools.canCommit(planned.entities) !== true) {
          failed.push(transfer.actorId);
          continue;
        }

        walletTools.commit(planned.entities);
      }

      return failed;
    },
  };
}
