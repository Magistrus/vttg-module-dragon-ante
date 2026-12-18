/**
 * Листы персонажей стенда с кошельками, как у dnd5e: монеты в
 * `system.currency`, без размена. Нужны, чтобы на стенде работали ставки из
 * кошельков листов.
 *
 * @module dev/fakeWorldActors
 */

import type { WalletHostSource } from '../src/server/wallet';

/** Лист стенда */
interface FakeActor {
  id: string;
  name: string;
  ownerIds: string[];
  system: { currency: Record<string, number> };
}

/** Листы стенда: у Ани два персонажа, у Бориса и Вики по одному */
export const fakeActors = new Map<string, FakeActor>([
  ['actor-torin', { id: 'actor-torin', name: 'Торин Дубощит', ownerIds: ['user-anya'], system: { currency: { gp: 120, sp: 14 } } }],
  ['actor-mirra', { id: 'actor-mirra', name: 'Мирра', ownerIds: ['user-anya'], system: { currency: { gp: 8 } } }],
  ['actor-lira', { id: 'actor-lira', name: 'Лира Звонкая', ownerIds: ['user-boris'], system: { currency: { gp: 55 } } }],
  ['actor-gren', { id: 'actor-gren', name: 'Грен', ownerIds: ['user-vika'], system: { currency: { gp: 40, pp: 2 } } }],
]);

/**
 * Меняет монеты листа.
 *
 * @param entity - лист
 * @param amounts - монеты
 * @param sign - 1 — дать, -1 — забрать
 * @returns копия листа или `null`, если монет не хватает
 */
function changeCoins(entity: unknown, amounts: Record<string, number>, sign: number): unknown {
  if (typeof entity !== 'object' || entity === null || !('id' in entity) || typeof entity.id !== 'string') {
    return null;
  }

  const actor = fakeActors.get(entity.id);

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
}

/**
 * Проверяет, что значение — лист стенда.
 *
 * @param value - значение
 */
function isFakeActor(value: unknown): value is FakeActor {
  return typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string' && fakeActors.has(value.id);
}

/** Источник кошельков стенда — то же, что сервер хоста даёт модулю */
export const fakeWalletHost: WalletHostSource = {
  getActors: () => [...fakeActors.values()],
  findActor: (actorId: string) => fakeActors.get(actorId),
  getSystem: () => ({
    getCurrencyDenominations: () => [{ id: 'cp' }, { id: 'sp' }, { id: 'ep' }, { id: 'gp' }, { id: 'pp' }],
    getEntityCurrency: (entity: unknown) => (isFakeActor(entity) ? entity.system.currency : {}),
    takeCurrencyFromEntity: (entity: unknown, amounts: Record<string, number>) => changeCoins(entity, amounts, -1),
    giveCurrencyToEntity: (entity: unknown, amounts: Record<string, number>) => changeCoins(entity, amounts, 1),
  }),
  entities: {
    canCommitItemExchange: (entities: readonly unknown[]) => entities.every(isFakeActor),
    commitItemExchange: (entities: readonly unknown[]) => {
      for (const entity of entities) {
        if (isFakeActor(entity)) {
          fakeActors.set(entity.id, entity);
        }
      }
    },
  },
};
