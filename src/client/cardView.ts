/**
 * Отображение карт: иллюстрация, цвет рамки и подписи.
 *
 * @module client/cardView
 */

import type { Card } from '../engine/cards';

import { MODULE_ID } from '../shared/protocol';

/** Папка иллюстраций в раздаче файлов модуля */
const ART_BASE_URL = `/module-assets/${MODULE_ID}/art/`;

/** Цвет акцента карты по цвету дракона */
const COLOR_ACCENTS: Record<string, string> = {
  black: '#3a3a40',
  blue: '#2f6db5',
  green: '#3e8a4c',
  red: '#b83a2e',
  white: '#a9b4bd',
  brass: '#b88a3a',
  bronze: '#9a6a3a',
  copper: '#b5663d',
  gold: '#d2a83a',
  silver: '#8d9aa6',
  god: '#7c4fb0',
  undead: '#5d6b4e',
  wild: '#8a6fae',
  mortal: '#6b5578',
};

/** Акцент карты, если цвет неизвестен */
const DEFAULT_ACCENT = '#7a6a48';

/**
 * Адрес иллюстрации карты: у обычного дракона — иллюстрация его цвета.
 *
 * @param card - карта
 * @returns URL картинки
 */
export function cardArtUrl(card: Card): string {
  return ART_BASE_URL + card.file.toLowerCase().replace(/\s+/g, '-') + '.webp';
}

/**
 * Цвет акцента карты.
 *
 * @param card - карта
 * @returns CSS-цвет
 */
export function cardAccent(card: Card): string {
  return COLOR_ACCENTS[card.color] ?? DEFAULT_ACCENT;
}

/**
 * Подпись над иллюстрацией: обычный дракон, легендарный дракон или смертный.
 *
 * @param card - карта
 */
export function cardCaption(card: Card): string {
  if (card.standard) {
    return 'Дракон';
  }

  return card.kind === 'mortal' ? 'Смертный' : 'Легендарный дракон';
}

/** Подпись мировоззрения карты */
export const KIND_LABELS: Record<Card['kind'], string> = {
  good: 'Добрый дракон',
  evil: 'Злой дракон',
  mortal: 'Смертный',
};

/** Подписи фаз партии */
export const PHASE_LABELS: Record<string, string> = {
  lobby: 'Ожидание игроков',
  deck: 'Подготовка колоды',
  skills: 'Выбор спецспособностей',
  ante: 'Карта ставки',
  play: 'Розыгрыш',
  effect: 'Розыгрыш способности',
  scoring: 'Подсчёт стай',
  result: 'Гамбит завершён',
  finished: 'Партия завершена',
};

/** Суффикс имени бота, который ставит движок */
const BOT_SUFFIX = /\s*·\s*бот$/u;

/**
 * Имя игрока без суффикса бота.
 *
 * @param name - имя из движка
 */
export function displayName(name: string): string {
  return name.replace(BOT_SUFFIX, '');
}

/**
 * Время в формате `м:сс`.
 *
 * @param totalSeconds - секунды
 */
export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
