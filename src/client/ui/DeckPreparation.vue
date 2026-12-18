<script setup lang="ts">
  /**
   * Подготовка колоды: игроки по кругу выбирают особые карты или смотрят
   * состав колоды перед раздачей.
   */

  import type { TableAction, VisibleGame } from '../../shared/protocol';

  import { computed, ref, watch } from 'vue';

  import { cardById, specials } from '../../engine/cards';
  import { displayName } from '../cardView';
  import CardFace from './CardFace.vue';

  const props = defineProps<{
    /** Стол */
    game: VisibleGame;
    /** ID вошедшего участника */
    me: string;
    /** Идёт действие */
    busy: boolean;
  }>();

  const emit = defineEmits<{
    /** Действие за столом */
    act: [action: TableAction];
    /** Показать карту крупно */
    inspect: [cardId: string];
  }>();

  const selected = ref<string | null>(null);

  const preparation = computed(() => props.game.deckPreparation);

  const isReveal = computed(() => preparation.value?.stage === 'reveal');

  const chooser = computed(() => props.game.players[preparation.value?.picks.length ?? 0]);

  const isMyPick = computed(() => !isReveal.value && chooser.value?.id === props.me);

  const isReady = computed(() => preparation.value?.ready.includes(props.me) ?? false);

  const isSeated = computed(() => props.game.players.some((seat) => seat.id === props.me));

  watch(
    () => [preparation.value?.picks.length, preparation.value?.stage],
    () => {
      selected.value = null;
    },
  );

  const cards = computed(() => {
    if (isReveal.value) {
      return props.game.includedSpecials ?? [];
    }

    const picked = new Set(preparation.value?.picks.map((pick) => pick.card));

    return specials.filter((card) => !picked.has(card.id)).map((card) => card.id);
  });

  const counter = computed(() => {
    const total = props.game.players.length;

    return isReveal.value
      ? `${preparation.value?.ready.length ?? 0}/${total} готовы`
      : `${preparation.value?.picks.length ?? 0}/${total} выбрано`;
  });

  /**
   * Что выбрал игрок.
   *
   * @param playerId - ID игрока
   */
  function pickOf(playerId: string): string {
    const pick = preparation.value?.picks.find((entry) => entry.player === playerId);

    if (pick) {
      return cardById(pick.card).name;
    }

    return chooser.value?.id === playerId ? 'выбирает…' : 'ожидает';
  }

  /**
   * Нажатие на карту: свой выбор или просмотр.
   *
   * @param cardId - ID карты
   */
  function handleSelect(cardId: string): void {
    if (isMyPick.value) {
      selected.value = cardId;
    } else {
      emit('inspect', cardId);
    }
  }

  /** Добавляет выбранную карту в колоду. */
  function handlePick(): void {
    if (selected.value) {
      emit('act', { type: 'pickDeckCard', card: selected.value });
    }
  }

  /** Подтверждает готовность. */
  function handleReady(): void {
    emit('act', { type: 'readyDeck' });
  }
</script>

<template>
  <section class="da-deck da-scroll">
    <header class="da-deck__header">
      <div>
        <span class="da-kicker">Подготовка колоды · {{ counter }}</span>
        <h2 class="da-heading da-deck__title">
          {{ isReveal ? 'Особые карты этой партии' : isMyPick ? 'Выберите особую карту' : 'Особые карты выбирают по кругу' }}
        </h2>
        <p class="da-muted">
          <template v-if="isReveal">
            Эти 10 карт перемешаются с 70 обычными драконами. Посмотрите способности до первой ставки.
          </template>
          <template v-else>
            Каждый добавляет одну карту, остальные до десяти выберутся случайно.
            <template v-if="chooser">
              Сейчас выбирает <b>{{ displayName(chooser.name) }}</b>.
            </template>
          </template>
        </p>
      </div>
      <div class="da-deck__actions">
        <button
          v-if="isMyPick"
          type="button"
          class="da-btn da-btn--primary"
          :disabled="props.busy || !selected"
          @click.left.exact.prevent="handlePick"
        >
          Добавить {{ selected ? `«${cardById(selected).name}»` : 'карту' }}
        </button>
        <button
          v-if="isReveal && isSeated"
          type="button"
          class="da-btn da-btn--primary"
          :disabled="props.busy || isReady"
          @click.left.exact.prevent="handleReady"
        >
          {{ isReady ? 'Вы готовы' : 'Я готов' }}
        </button>
      </div>
    </header>

    <div
      v-if="!isReveal"
      class="da-deck__roster"
    >
      <span
        v-for="seat in props.game.players"
        :key="seat.id"
        class="da-badge"
        :class="{ 'da-badge--gold': seat.id === chooser?.id }"
      >{{ displayName(seat.name) }}: {{ pickOf(seat.id) }}</span>
    </div>

    <div class="da-card-row">
      <CardFace
        v-for="cardId in cards"
        :key="cardId"
        :card-id="cardId"
        :selected="isMyPick && selected === cardId"
        @select="handleSelect"
      />
    </div>
  </section>
</template>

<style scoped>
  .da-deck {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    padding: 18px 22px;
  }

  .da-deck__header {
    display: flex;
    gap: 16px;
    align-items: flex-end;
    justify-content: space-between;
  }

  .da-deck__title {
    margin: 4px 0 6px;
    font-size: 22px;
  }

  .da-deck__actions {
    flex-shrink: 0;
  }

  .da-deck__roster {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
</style>
