<script setup lang="ts">
  /**
   * Игровое поле: места соперников, центр стола (колода, банк, карты ставки)
   * и своё место. Ходы идут по часовой стрелке: сосед слева ходит после вас.
   */

  import type { VisibleGame, VisiblePlayer } from '../../shared/protocol';

  import { computed } from 'vue';

  import { cardById } from '../../engine/cards';
  import { flightHighlight } from '../../engine/flight-highlight';
  import { displayName } from '../cardView';
  import CardFace from './CardFace.vue';
  import PlayerSeat from './PlayerSeat.vue';

  const props = defineProps<{
    /** Стол */
    game: VisibleGame;
    /** ID вошедшего участника */
    me: string;
    /** ID лидера раунда */
    roundLeaderId: string | undefined;
    /** ID первого лидера гамбита (по карте ставки) */
    initialLeaderId: string | undefined;
    /** Открытые карты ставки */
    stakes: { card: string; owner: string }[];
  }>();

  const emit = defineEmits<{
    /** Показать карту крупно */
    inspect: [cardId: string];
  }>();

  /** Порядок мест от вошедшего по часовой стрелке */
  const ordered = computed<VisiblePlayer[]>(() => {
    const { players } = props.game;
    const pivot = players.findIndex((seat) => seat.id === props.me);

    if (pivot < 0) {
      return players;
    }

    return [...players.slice(pivot), ...players.slice(0, pivot)];
  });

  const ownSeat = computed(() => ordered.value.find((seat) => seat.id === props.me));

  const opponents = computed(() => ordered.value.filter((seat) => seat.id !== props.me));

  const activeOpponents = computed(() => opponents.value.filter((seat) => !seat.eliminated));

  const highlight = computed(() => flightHighlight(props.game.players, props.game.delayed ?? []));

  const highlightLabel = computed(() =>
    highlight.value.weakest ? 'Самая слабая стая — Друид меняет условие победы' : 'Самая сильная стая',
  );

  const hiddenStakes = computed(() =>
    props.game.players.filter((seat) => !seat.eliminated && seat.ante),
  );

  const activePlayerId = computed(() =>
    props.game.phase === 'play' ? props.game.players[props.game.turn]?.id : undefined,
  );

  /**
   * Подпись соседства для места соперника.
   *
   * @param seat - игрок
   */
  function relationOf(seat: VisiblePlayer): string {
    if (!ownSeat.value) {
      return 'Игрок';
    }

    const active = activeOpponents.value;

    if (active.length === 1 && active[0]?.id === seat.id) {
      return 'Слева и справа';
    }

    if (active[0]?.id === seat.id) {
      return 'Сосед слева';
    }

    if (active[active.length - 1]?.id === seat.id) {
      return 'Сосед справа';
    }

    return `По кругу · ${active.findIndex((entry) => entry.id === seat.id) + 1}`;
  }

  /**
   * Имя владельца карты ставки.
   *
   * @param ownerId - ID игрока
   */
  function ownerName(ownerId: string): string {
    if (ownerId === props.me) {
      return 'Вы';
    }

    const owner = props.game.players.find((seat) => seat.id === ownerId);

    return owner ? displayName(owner.name) : 'Игрок';
  }

  /**
   * Взята ли карта ставки способностью (её уже нет среди ставок).
   *
   * @param cardId - ID карты
   */
  function isStakeTaken(cardId: string): boolean {
    return !props.game.antes.includes(cardId);
  }

  /**
   * Показывает карту крупно.
   *
   * @param cardId - ID карты
   */
  function handleInspect(cardId: string): void {
    emit('inspect', cardId);
  }
</script>

<template>
  <div class="da-board">
    <div class="da-board__seats">
      <PlayerSeat
        v-if="ownSeat"
        class="da-board__own"
        :seat="ownSeat"
        :is-me="true"
        relation="Ваше место"
        :is-leader="ownSeat.id === props.roundLeaderId"
        :is-active="ownSeat.id === activePlayerId"
        :is-ante-phase="props.game.phase === 'ante'"
        :is-highlighted="highlight.ids.includes(ownSeat.id)"
        :highlight-label="highlightLabel"
        @inspect="handleInspect"
      />
      <PlayerSeat
        v-for="seat in opponents"
        :key="seat.id"
        :seat="seat"
        :is-me="false"
        :relation="relationOf(seat)"
        :is-leader="seat.id === props.roundLeaderId"
        :is-active="seat.id === activePlayerId"
        :is-ante-phase="props.game.phase === 'ante'"
        :is-highlighted="highlight.ids.includes(seat.id)"
        :highlight-label="highlightLabel"
        @inspect="handleInspect"
      />
    </div>

    <section
      class="da-board__center"
      aria-label="Центр стола"
    >
      <div class="da-board__totals">
        <span title="Карт в колоде"><b>{{ props.game.deckCount }}</b><small>колода</small></span>
        <span
          class="da-board__pot"
          title="Общий банк"
        ><b>{{ props.game.pot }}</b><small>банк, зм.</small></span>
        <span title="Карт в сбросе"><b>{{ props.game.discardCount }}</b><small>сброс</small></span>
        <span
          v-if="props.game.hole"
          title="Золото в яме"
        ><b>{{ props.game.hole }}</b><small>яма</small></span>
      </div>

      <div class="da-board__stakes">
        <span class="da-kicker">Карты ставки</span>
        <div
          v-if="props.game.phase === 'ante'"
          class="da-board__stake-row"
        >
          <div
            v-for="seat in hiddenStakes"
            :key="seat.id"
            class="da-board__stake"
          >
            <span
              class="da-board__card-back"
              aria-hidden="true"
            >III</span>
            <span class="da-board__stake-owner">{{ ownerName(seat.id) }}</span>
          </div>
          <span
            v-if="!hiddenStakes.length"
            class="da-muted"
          >Игроки выбирают карты ставки</span>
        </div>
        <div
          v-else
          class="da-board__stake-row"
        >
          <div
            v-for="stake in props.stakes"
            :key="stake.card"
            class="da-board__stake"
            :class="{ 'da-board__stake--taken': isStakeTaken(stake.card) }"
            :title="isStakeTaken(stake.card) ? 'Карта взята способностью' : cardById(stake.card).name"
          >
            <CardFace
              :card-id="stake.card"
              size="small"
              @select="handleInspect"
            />
            <span class="da-board__stake-owner">
              <template v-if="stake.owner === props.initialLeaderId">⚑ </template>{{ ownerName(stake.owner) }}
            </span>
          </div>
          <span
            v-if="!props.stakes.length"
            class="da-muted"
          >Ставок нет</span>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
  .da-board {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px 14px;
    background: radial-gradient(ellipse at center, #1d3a2f 0%, #132420 70%);
    border: 1px solid #2c3d35;
    border-radius: 14px;
  }

  .da-board__seats {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(230px, 100%), 1fr));
    gap: 10px;
  }

  .da-board__center {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
    align-items: center;
    justify-content: center;
    padding: 10px 14px;
    background: #0d1a16aa;
    border: 1px dashed #b5975b40;
    border-radius: 50px;
  }

  .da-board__totals {
    display: flex;
    gap: 16px;
  }

  .da-board__totals span {
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.1;
  }

  .da-board__totals b {
    font-family: Georgia, serif;
    font-size: 22px;
    font-weight: 400;
  }

  .da-board__totals small {
    font-size: 9px;
    color: var(--da-muted);
  }

  .da-board__pot b {
    font-size: 30px;
    color: var(--da-gold-bright);
  }

  .da-board__stakes {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: center;
  }

  .da-board__stake-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: flex-start;
    justify-content: center;
  }

  .da-board__stake {
    display: flex;
    flex-direction: column;
    gap: 3px;
    align-items: center;
  }

  .da-board__stake--taken {
    opacity: 0.45;
  }

  .da-board__stake-owner {
    max-width: 80px;
    overflow: hidden;
    font-size: 10px;
    color: #c9c3ad;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .da-board__card-back {
    display: grid;
    place-items: center;
    width: 64px;
    height: 96px;
    font-family: Georgia, serif;
    font-size: 20px;
    color: var(--da-gold);
    background: repeating-linear-gradient(45deg, #24372f, #24372f 6px, #1b2a25 6px, #1b2a25 12px);
    border: 2px solid #8d7445;
    border-radius: 6px;
  }

  .da-board__own:not(.da-seat--active) {
    border-color: #c6a56c88;
  }
</style>
