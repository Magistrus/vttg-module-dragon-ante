<script setup lang="ts">
  /**
   * Решение по способности карты: варианты текстом или картами, от `min` до
   * `max` штук. Варианты видит только тот, чей выбор, — сервер другим их не
   * присылает.
   */

  import type { VisibleGame } from '../../shared/protocol';

  import { computed, ref, watch } from 'vue';

  import { displayName, formatClock } from '../cardView';
  import CardFace from './CardFace.vue';

  type PendingChoice = NonNullable<VisibleGame['pending']>;

  const props = defineProps<{
    /** Выбор */
    pending: PendingChoice;
    /** Стол — для складов игроков в вариантах */
    game: VisibleGame;
    /** Идёт действие */
    busy: boolean;
    /** Секунд до конца выбора; 0 — таймера нет */
    remainingSeconds: number;
  }>();

  const emit = defineEmits<{
    /** Подтвердить выбор */
    choose: [values: string[]];
    /** Показать карту крупно */
    inspect: [cardId: string];
  }>();

  const values = ref<string[]>([]);

  watch(
    () => props.pending.id,
    () => {
      values.value = [];
    },
  );

  const isSingle = computed(() => props.pending.max === 1);

  const canSubmit = computed(
    () => values.value.length >= props.pending.min && values.value.length <= props.pending.max,
  );

  const submitLabel = computed(() => {
    if (values.value.length) {
      return 'Подтвердить выбор';
    }

    return props.pending.min === 0 ? 'Ничего не выбирать' : 'Выберите вариант';
  });

  const counterText = computed(() =>
    isSingle.value
      ? 'Выберите один вариант'
      : `Выбрано ${values.value.length} · можно от ${props.pending.min} до ${props.pending.max}`,
  );

  /**
   * Склад игрока, если вариант — игрок.
   *
   * @param value - значение варианта
   * @returns золото или `null`
   */
  function playerGold(value: string): number | null {
    return props.game.players.find((seat) => seat.id === value)?.gold ?? null;
  }

  /**
   * Отмечает или снимает вариант.
   *
   * @param value - значение варианта
   */
  function toggle(value: string): void {
    if (isSingle.value) {
      values.value = [value];

      return;
    }

    if (values.value.includes(value)) {
      values.value = values.value.filter((entry) => entry !== value);
    } else if (values.value.length < props.pending.max) {
      values.value = [...values.value, value];
    }
  }

  /**
   * Показывает карту крупно.
   *
   * @param cardId - ID карты
   */
  function handleInspect(cardId: string): void {
    emit('inspect', cardId);
  }

  /** Отправляет выбор. */
  function handleSubmit(): void {
    emit('choose', [...values.value]);
  }
</script>

<template>
  <div class="da-overlay">
    <section
      class="da-overlay__panel da-choice"
      role="dialog"
      aria-modal="true"
      aria-labelledby="da-choice-title"
    >
      <header class="da-overlay__header">
        <div>
          <span class="da-kicker">Решение по способности</span>
          <h2
            id="da-choice-title"
            class="da-heading da-choice__title"
          >
            {{ props.pending.title }}
          </h2>
          <p class="da-choice__description">
            {{ props.pending.description }}
          </p>
        </div>
        <span
          v-if="props.remainingSeconds"
          class="da-badge"
          :class="{ 'da-badge--gold': props.remainingSeconds <= 10 }"
        >⏱ {{ formatClock(props.remainingSeconds) }}</span>
      </header>

      <div
        v-if="props.pending.previewCards?.length"
        class="da-choice__preview"
      >
        <p class="da-muted">
          Рука игрока {{ displayName(props.pending.previewOwner ?? '') }}. Эти карты видите только вы.
        </p>
        <div class="da-card-row">
          <CardFace
            v-for="cardId in props.pending.previewCards"
            :key="cardId"
            :card-id="cardId"
            size="small"
            @select="handleInspect"
          />
        </div>
      </div>

      <div class="da-choice__options">
        <template
          v-for="option in props.pending.options"
          :key="option.value"
        >
          <div
            v-if="option.card"
            class="da-choice__card"
          >
            <CardFace
              :card-id="option.card"
              :selected="values.includes(option.value)"
              @select="toggle(option.value)"
            />
            <span class="da-choice__caption">{{ displayName(option.label) }}</span>
          </div>
          <button
            v-else
            type="button"
            class="da-choice__text"
            :class="{ 'da-choice__text--picked': values.includes(option.value) }"
            :aria-pressed="values.includes(option.value)"
            @click.left.exact.prevent="toggle(option.value)"
          >
            <span class="da-choice__radio" />
            <span>{{ displayName(option.label) }}</span>
            <span
              v-if="playerGold(option.value) !== null"
              class="da-muted"
            >склад {{ playerGold(option.value) }} зм.</span>
          </button>
        </template>
      </div>

      <footer class="da-choice__footer">
        <span class="da-muted">{{ counterText }}</span>
        <button
          type="button"
          class="da-btn da-btn--primary"
          :disabled="props.busy || !canSubmit"
          @click.left.exact.prevent="handleSubmit"
        >
          {{ submitLabel }}
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
  .da-choice__title {
    margin-top: 4px;
    font-size: 21px;
  }

  .da-choice__description {
    margin-top: 6px;
    line-height: 1.5;
    color: #c9c3ad;
    white-space: pre-line;
  }

  .da-choice__preview {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    background: #ffffff08;
    border-radius: 8px;
  }

  .da-choice__options {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: flex-start;
  }

  .da-choice__card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: center;
    max-width: 150px;
  }

  .da-choice__caption {
    font-size: 11px;
    color: #c9c3ad;
    text-align: center;
  }

  .da-choice__text {
    display: flex;
    flex: 1 1 260px;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    font: inherit;
    color: var(--da-cream);
    text-align: left;
    cursor: pointer;
    background: #14211e;
    border: 1px solid #52604d60;
    border-radius: 6px;
  }

  .da-choice__text--picked {
    background: #c7a3631a;
    border-color: var(--da-gold);
  }

  .da-choice__radio {
    flex-shrink: 0;
    width: 13px;
    height: 13px;
    border: 1px solid #6a7668;
    border-radius: 50%;
  }

  .da-choice__text--picked .da-choice__radio {
    background: var(--da-gold);
    border-color: var(--da-gold);
    box-shadow: inset 0 0 0 2px #14211e;
  }

  .da-choice__footer {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }
</style>
