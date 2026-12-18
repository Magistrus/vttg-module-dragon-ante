<script setup lang="ts">
  /**
   * Рука участника: карты, описание выбранной карты и кнопка хода — карта
   * ставки или розыгрыш карты в стаю.
   */

  import type { VisibleGame, VisiblePlayer } from '../../shared/protocol';

  import { computed, ref, watch } from 'vue';

  import { cardActivation } from '../../engine/card-activation';
  import { cardById } from '../../engine/cards';
  import { KIND_LABELS } from '../cardView';
  import CardFace from './CardFace.vue';

  const props = defineProps<{
    /** Стол */
    game: VisibleGame;
    /** Место участника */
    seat: VisiblePlayer;
    /** Сейчас можно выбрать карту ставки или сыграть карту */
    canPlay: boolean;
    /** Сейчас ход участника в розыгрыше */
    isMyPlayTurn: boolean;
    /** Идёт действие */
    busy: boolean;
  }>();

  const emit = defineEmits<{
    /** Сыграть карту: ставка или розыгрыш */
    play: [cardId: string];
  }>();

  const selected = ref<string | null>(null);

  const hand = computed(() => props.seat.hand ?? []);

  watch(hand, (cards) => {
    if (selected.value && !cards.includes(selected.value)) {
      selected.value = null;
    }
  });

  const readerCard = computed(() => {
    const id = selected.value ?? hand.value[0];

    return id ? cardById(id) : null;
  });

  const actionLabel = computed(() => {
    if (props.busy) {
      return 'Ход отправлен…';
    }

    return props.game.phase === 'ante' ? 'Сделать ставкой' : 'Сыграть карту';
  });

  const hint = computed(() => {
    if (props.seat.eliminated) {
      return 'Вы выбыли и наблюдаете за партией.';
    }

    if (props.game.phase === 'ante') {
      return props.seat.ante ? 'Ставка принята. Ждём остальных.' : 'Выберите карту ставки: самая сильная определит лидера.';
    }

    if (props.isMyPlayTurn) {
      return 'Ваш ход: выберите карту для своей стаи.';
    }

    return 'Нажмите на карту, чтобы прочитать способность.';
  });

  /**
   * Выдаёт подсказку «сработает ли способность».
   *
   * @param cardId - ID карты
   */
  function activationOf(cardId: string): ReturnType<typeof cardActivation> | null {
    return props.isMyPlayTurn ? cardActivation(props.game, props.seat, cardId) : null;
  }

  /**
   * Выбирает карту.
   *
   * @param cardId - ID карты
   */
  function handleSelect(cardId: string): void {
    selected.value = cardId;
  }

  /** Отправляет ход выбранной картой. */
  function handlePlay(): void {
    if (selected.value) {
      emit('play', selected.value);
    }
  }
</script>

<template>
  <section
    class="da-hand"
    aria-label="Ваша рука"
  >
    <div class="da-hand__cards da-scroll">
      <CardFace
        v-for="cardId in hand"
        :key="cardId"
        :card-id="cardId"
        :selected="selected === cardId"
        :activation="activationOf(cardId)"
        @select="handleSelect"
      />
      <p
        v-if="!hand.length"
        class="da-muted da-hand__empty"
      >
        {{ props.seat.eliminated ? 'Вы наблюдаете за партией.' : 'Рука пуста. Карты придут по правилам игры.' }}
      </p>
    </div>

    <aside class="da-hand__reader">
      <header class="da-hand__reader-header">
        <span class="da-kicker">Рука · {{ hand.length }}/10</span>
      </header>
      <template v-if="readerCard">
        <h3 class="da-heading da-hand__reader-title">
          {{ readerCard.name }} <span class="da-muted">· сила {{ readerCard.strength }}</span>
        </h3>
        <span class="da-muted da-hand__reader-kind">{{ KIND_LABELS[readerCard.kind] }}</span>
        <p class="da-hand__reader-text da-scroll">
          {{ readerCard.details ?? readerCard.text }}
        </p>
      </template>
      <p class="da-hand__hint">
        {{ hint }}
      </p>
      <button
        type="button"
        class="da-btn da-btn--primary"
        :disabled="!selected || !props.canPlay || props.busy"
        @click.left.exact.prevent="handlePlay"
      >
        {{ actionLabel }}
      </button>
    </aside>
  </section>
</template>

<style scoped>
  .da-hand {
    display: flex;
    gap: 12px;
    padding: 10px 14px 12px;
    background: #0d1715;
    border-top: 1px solid #a58d5b33;
  }

  .da-hand__cards {
    display: flex;
    flex: 1;
    gap: 8px;
    align-items: flex-end;
    min-width: 0;
    padding-top: 10px;
    overflow-y: hidden;
  }

  .da-hand__cards :deep(.da-card) {
    width: 116px;
    height: 196px;
  }

  .da-hand__cards :deep(.da-card__art) {
    height: 66px;
  }

  .da-hand__cards :deep(.da-card__name) {
    font-size: 12px;
  }

  .da-hand__cards :deep(.da-card__text) {
    font-size: 9px;
  }

  .da-hand__empty {
    align-self: center;
  }

  .da-hand__reader {
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    gap: 6px;
    width: 260px;
  }

  @container da-root (max-width: 700px) {
    .da-hand {
      flex-direction: column;
      gap: 6px;
      padding: 6px 10px 10px;
    }

    .da-hand__cards :deep(.da-card) {
      width: 92px;
      height: 150px;
    }

    .da-hand__cards :deep(.da-card__text) {
      display: none;
    }

    .da-hand__reader {
      width: 100%;
    }

    .da-hand__reader-text {
      max-height: 52px;
    }
  }

  .da-hand__reader-title {
    font-size: 16px;
  }

  .da-hand__reader-kind {
    font-size: 11px;
  }

  .da-hand__reader-text {
    flex: 1;
    max-height: 96px;
    font-size: 12px;
    line-height: 1.45;
    white-space: pre-line;
  }

  .da-hand__hint {
    font-size: 11px;
    color: #c9b37f;
  }
</style>
