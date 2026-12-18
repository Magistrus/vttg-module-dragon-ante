/**
 * Правила стола, общие для движка, сервера и интерфейса: стартовый склад,
 * условие победы и допустимые таймеры хода.
 *
 * В модуле VTTG нет личных кошельков и платы за создание стола — партия
 * идёт только на складах, которые выдаются при старте.
 *
 * @module engine/table-rules
 */

/** Допустимые длительности хода в секундах; 0 — без таймера */
export const TURN_TIMERS = [0, 30, 60, 90, 120, 180, 300] as const;

/** Длительность хода по умолчанию: без таймера — партия среди друзей */
export const DEFAULT_TURN_SECONDS = 0;

/**
 * Стартовый склад по правилам: каждый игрок приносит 10 зм. за каждого
 * игрока за столом при старте.
 *
 * @param game - стол с игроками
 * @returns золото на складе каждого игрока
 */
export function startingGoldFor(game: { players: unknown[] }): number {
  return game.players.length * 10;
}

/** Условие победы в партии */
export type VictoryRule = 'last-standing' | 'largest-stock';

/**
 * Разбирает условие победы из настроек стола.
 *
 * @param value - значение из настроек
 * @returns допустимое условие победы
 */
export function parseVictoryRule(value: unknown): VictoryRule {
  if (value === undefined) {
    return 'last-standing';
  }

  if (value !== 'last-standing' && value !== 'largest-stock') {
    throw new Error('Выберите допустимое условие победы.');
  }

  return value;
}

/**
 * Короткое название условия победы.
 *
 * @param value - условие победы
 * @returns название для интерфейса
 */
export function victoryRuleName(value?: VictoryRule): string {
  return value === 'largest-stock' ? 'Наибольший склад' : 'До последнего';
}

/**
 * Пояснение к условию победы.
 *
 * @param value - условие победы
 * @returns описание для интерфейса
 */
export function victoryRuleDescription(value?: VictoryRule): string {
  return value === 'largest-stock'
    ? 'Игра заканчивается в конце гамбита, если хотя бы один склад пуст. Побеждает игрок с наибольшим складом.'
    : 'Игроки с пустым складом выбывают после гамбита. Игра идёт до последнего оставшегося игрока.';
}
