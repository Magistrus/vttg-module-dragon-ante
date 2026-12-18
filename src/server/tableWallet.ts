/**
 * Ставки из кошельков листов персонажей: привязка листа к месту за столом,
 * взнос на склад при старте и возврат складов на листы в конце партии или
 * при закрытии стола.
 *
 * Золото не появляется и не пропадает: взносы всех листов равны сумме
 * складов, банка и ямы, и ровно эта сумма возвращается на листы. Поэтому за
 * такой стол не садятся боты — их склад взялся бы из ниоткуда.
 *
 * @module server/tableWallet
 */

import type { WalletView } from '../shared/protocol';
import type { Actor } from './tableService';
import type { StoredTable, TableWallet } from './tableStore';
import type { WalletGateway, WalletTransfer } from './wallet';

import { log } from '../engine/engine';
import { startingGoldFor } from '../engine/table-rules';

/** Пустые ставки нового стола */
export function createTableWallet(): TableWallet {
  return { seats: {}, buyIn: null, settled: false, payouts: [] };
}

/**
 * Люди за столом (ботов за столом с кошельками нет, но проверка не мешает).
 *
 * @param table - стол
 */
function humanSeats(table: StoredTable): StoredTable['game']['players'] {
  return table.game.players.filter((seat) => !seat.isBot);
}

/**
 * Ставки стола глазами участника.
 *
 * @param table - стол
 * @param actor - кто смотрит
 * @param gateway - кошельки листов
 * @returns ставки или `null` у обычного стола
 */
export function walletViewOf(
  table: StoredTable,
  actor: Actor,
  gateway: WalletGateway | null,
): WalletView | null {
  const wallet = table.wallet;

  if (!wallet) {
    return null;
  }

  const isSeated = table.game.players.some((seat) => seat.id === actor.userId);
  const canPick = table.game.phase === 'lobby' && isSeated && gateway !== null;

  return {
    buyIn: wallet.buyIn ?? startingGoldFor(table.game),
    collected: wallet.buyIn !== null,
    settled: wallet.settled,
    seats: { ...wallet.seats },
    myCharacters: canPick ? gateway.listCharacters(actor.userId, actor.isGM) : [],
    payouts: wallet.payouts.map((payout) => ({ ...payout })),
  };
}

/**
 * Привязывает лист персонажа к месту участника.
 *
 * @param table - стол с кошельками
 * @param actor - участник
 * @param actorId - ID листа
 * @param gateway - кошельки листов
 */
export function linkCharacter(
  table: StoredTable,
  actor: Actor,
  actorId: string,
  gateway: WalletGateway | null,
): void {
  const wallet = table.wallet;

  if (!wallet || !gateway) {
    throw new Error('За этим столом ставят не из кошельков листов.');
  }

  if (table.game.phase !== 'lobby') {
    throw new Error('Лист выбирают до начала партии.');
  }

  if (!table.game.players.some((seat) => seat.id === actor.userId)) {
    throw new Error('Сначала сядьте за стол.');
  }

  const character = gateway.findCharacter(actorId, actor.userId, actor.isGM);

  if (!character) {
    throw new Error('Этим листом персонажа вы не управляете.');
  }

  const takenBy = Object.entries(wallet.seats).find(
    ([userId, seat]) => seat.actorId === actorId && userId !== actor.userId,
  );

  if (takenBy) {
    throw new Error(`Лист «${character.name}» уже выбрал другой игрок.`);
  }

  wallet.seats[actor.userId] = { actorId, actorName: character.name };
  log(table.game, `${actor.name} ставит из кошелька листа «${character.name}».`);
}

/**
 * Привязывает лист сам, если у участника он один (мастеру — никогда: у него
 * все листы мира).
 *
 * @param table - стол с кошельками
 * @param actor - участник, только что севший за стол
 * @param gateway - кошельки листов
 */
export function autoLinkCharacter(
  table: StoredTable,
  actor: Actor,
  gateway: WalletGateway | null,
): void {
  if (!table.wallet || !gateway || actor.isGM) {
    return;
  }

  const characters = gateway.listCharacters(actor.userId, false);
  const only = characters.length === 1 ? characters[0] : undefined;

  if (only && !Object.values(table.wallet.seats).some((seat) => seat.actorId === only.actorId)) {
    linkCharacter(table, actor, only.actorId, gateway);
  }
}

/**
 * Снимает привязку листа, когда участник встаёт из-за стола.
 *
 * @param table - стол
 * @param userId - участник
 */
export function unlinkCharacter(table: StoredTable, userId: string): void {
  if (table.wallet) {
    Reflect.deleteProperty(table.wallet.seats, userId);
  }
}

/**
 * Снимает взносы на склад со всех листов разом. Бросает `Error` с понятным
 * текстом, если кто-то без листа или у кого-то не хватает золота.
 *
 * @param table - стол с кошельками в фазе ожидания
 * @param gateway - кошельки листов
 */
export function collectBuyIns(table: StoredTable, gateway: WalletGateway | null): void {
  const wallet = table.wallet;

  if (!wallet) {
    return;
  }

  if (!gateway || !gateway.isAvailable()) {
    throw new Error('Кошельки листов сейчас недоступны: игровая система мира не даёт золотых монет.');
  }

  if (table.game.players.some((seat) => seat.isBot)) {
    throw new Error('За столом на золото листов не играют боты — уберите их.');
  }

  const unlinked = humanSeats(table).filter((seat) => !wallet.seats[seat.id]);

  if (unlinked.length) {
    throw new Error(`Лист персонажа не выбран: ${unlinked.map((seat) => seat.name).join(', ')}.`);
  }

  const buyIn = startingGoldFor(table.game);

  const transfers: WalletTransfer[] = humanSeats(table).map((seat) => ({
    actorId: wallet.seats[seat.id]?.actorId ?? '',
    amount: buyIn,
  }));

  const result = gateway.withdraw(transfers);

  if (!result.ok) {
    throw new Error(result.error);
  }

  wallet.buyIn = buyIn;
  log(table.game, `Взнос ${buyIn} зм. снят с листов: ${Object.values(wallet.seats).map((seat) => `«${seat.actorName}»`).join(', ')}.`);
}

/**
 * Возвращает взносы, если старт партии сорвался после их снятия.
 *
 * @param table - стол
 * @param gateway - кошельки листов
 */
export function refundBuyIns(table: StoredTable, gateway: WalletGateway | null): void {
  const wallet = table.wallet;

  if (!wallet || wallet.buyIn === null || !gateway) {
    return;
  }

  const buyIn = wallet.buyIn;

  gateway.deposit(
    Object.values(wallet.seats).map((seat) => ({ actorId: seat.actorId, amount: buyIn })),
  );
  wallet.buyIn = null;
}

/**
 * Возвращает золото партии на листы: каждому — его склад, а остаток банка и
 * ямы делится поровну между оставшимися в игре (лишние монеты — по порядку
 * мест). Повторно не платит.
 *
 * @param table - стол с кошельками
 * @param gateway - кошельки листов
 * @param reason - партия окончена или стол закрыт
 */
export function settleWallet(
  table: StoredTable,
  gateway: WalletGateway | null,
  reason: 'finished' | 'closed',
): void {
  const wallet = table.wallet;
  const { game } = table;

  if (!wallet || wallet.buyIn === null || wallet.settled) {
    return;
  }

  const seats = game.players.filter((seat) => wallet.seats[seat.id]);
  const sharers = seats.filter((seat) => !seat.eliminated);
  const pool = Math.max(0, game.pot) + Math.max(0, game.hole);
  const receivers = sharers.length ? sharers : seats;
  const share = receivers.length ? Math.floor(pool / receivers.length) : 0;
  let leftover = receivers.length ? pool - share * receivers.length : 0;

  const payouts = seats.flatMap((seat) => {
    const linked = wallet.seats[seat.id];

    if (!linked) {
      return [];
    }

    let amount = Math.max(0, seat.gold);

    if (receivers.includes(seat)) {
      amount += share;

      if (leftover > 0) {
        amount += 1;
        leftover -= 1;
      }
    }

    return [{ userId: seat.id, actorId: linked.actorId, actorName: linked.actorName, amount }];
  });

  const failed = gateway
    ? gateway.deposit(payouts.map((payout) => ({ actorId: payout.actorId, amount: payout.amount })))
    : payouts.map((payout) => payout.actorId);

  wallet.settled = true;
  wallet.payouts = payouts.map((payout) => ({
    userId: payout.userId,
    actorName: payout.actorName,
    amount: payout.amount,
    delivered: !failed.includes(payout.actorId),
  }));

  log(
    game,
    reason === 'finished'
      ? 'Партия окончена: склады возвращаются на листы персонажей.'
      : 'Стол закрыт: склады и банк возвращаются на листы персонажей.',
  );

  for (const payout of wallet.payouts) {
    log(
      game,
      payout.delivered
        ? `На лист «${payout.actorName}» зачислено ${payout.amount} зм.`
        : `Не удалось зачислить ${payout.amount} зм. на лист «${payout.actorName}»: лист недоступен. Мастеру стоит выдать золото вручную.`,
    );
  }

  if (failed.length) {
    console.error(`[dragon-ante] Стол ${game.code}: не зачислено на листы ${failed.join(', ')}`);
  }
}
