/**
 * Звуки игры: сигнал хода и победы в гамбите. Включаются и выключаются
 * участником; выбор помнит браузер.
 *
 * @module client/sound
 */

import type { GameSoundKind } from '../engine/game-sounds';

import { ref, watch } from 'vue';

import { scheduleGameSound } from '../engine/game-sounds';

/** Ключ выбора «звук выключен» в localStorage */
const MUTED_STORAGE_KEY = 'dragon-ante:muted';

/**
 * Читает сохранённый выбор звука.
 *
 * @returns `true`, если звук выключен
 */
function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Звук выключен участником */
export const soundMuted = ref(readMuted());

watch(soundMuted, (muted) => {
  try {
    localStorage.setItem(MUTED_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Хранилище недоступно — выбор действует до перезагрузки.
  }
});

/** Аудиоконтекст создаётся при первом звуке: браузер требует жеста участника */
let audioContext: AudioContext | null = null;

/**
 * Проигрывает звук игры, если звук не выключен.
 *
 * @param kind - вид звука
 */
export function playGameSound(kind: GameSoundKind): void {
  if (soundMuted.value || typeof AudioContext === 'undefined') {
    return;
  }

  try {
    audioContext ??= new AudioContext();

    if (audioContext.state === 'suspended') {
      void audioContext.resume();
    }

    scheduleGameSound(audioContext, kind);
  } catch {
    // Браузер запретил звук — игра продолжается молча.
  }
}
