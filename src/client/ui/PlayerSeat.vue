<script setup lang="ts">
  /**
   * Место игрока за столом: имя, отметки (лидер, ход, ставка), склад, карты
   * в руке, сила и карты стаи.
   */

  import type { VisiblePlayer } from '../../shared/protocol';

  import { computed } from 'vue';

  import { skillById } from '../../engine/player-skills';
  import { displayName } from '../cardView';
  import CardFace from './CardFace.vue';

  const props = defineProps<{
    /** Игрок */
    seat: VisiblePlayer;
    /** Это место вошедшего участника */
    isMe: boolean;
    /** Подпись соседства: «Сосед слева» и т. п. */
    relation: string;
    /** Игрок — лидер раунда */
    isLeader: boolean;
    /** Сейчас ход этого игрока */
    isActive: boolean;
    /** Идёт выбор карт ставки */
    isAntePhase: boolean;
    /** Стая выделена как самая сильная (или слабая при Друиде) */
    isHighlighted: boolean;
    /** Подсказка к выделению стаи */
    highlightLabel: string;
  }>();

  const emit = defineEmits<{
    /** Показать карту крупно */
    inspect: [cardId: string];
  }>();

  const isBot = computed(() => props.seat.isBot === true);

  const skillName = computed(() => (props.seat.skill ? skillById(props.seat.skill)?.name ?? '' : ''));

  /**
   * Показывает карту стаи крупно.
   *
   * @param cardId - ID карты
   */
  function handleInspect(cardId: string): void {
    emit('inspect', cardId);
  }
</script>

<template>
  <section
    class="da-seat"
    :class="{
      'da-seat--me': props.isMe,
      'da-seat--active': props.isActive,
      'da-seat--leader': props.isLeader,
      'da-seat--out': props.seat.eliminated,
    }"
    :aria-label="`${props.relation}: ${displayName(props.seat.name)}`"
  >
    <header class="da-seat__header">
      <div class="da-seat__identity">
        <span class="da-seat__relation">{{ props.relation }}</span>
        <h3 class="da-seat__name">
          {{ displayName(props.seat.name) }}
          <span
            v-if="isBot"
            class="da-badge"
          >бот</span>
          <span
            v-if="props.isMe"
            class="da-badge da-badge--gold"
          >вы</span>
          <span
            v-if="props.isLeader"
            class="da-seat__mark"
            title="Лидер раунда"
          >⚑</span>
          <span
            v-if="props.isAntePhase && props.seat.ante"
            class="da-seat__mark"
            title="Карта ставки выбрана"
          >✓</span>
          <span
            v-for="flight in props.seat.colorFlights"
            :key="flight.color"
            class="da-seat__mark da-seat__mark--flight"
            :title="`Цветная стая: ${flight.label} · ${flight.count} карты`"
          >✦</span>
        </h3>
        <span
          v-if="skillName"
          class="da-seat__skill"
          :title="skillById(props.seat.skill)?.text"
        >{{ skillName }}{{ props.seat.skill === 'joker' && props.seat.jokerUsed ? ' · использован' : '' }}</span>
      </div>
      <span
        class="da-seat__strength"
        :class="{ 'da-seat__strength--top': props.isHighlighted }"
        :title="props.isHighlighted ? props.highlightLabel : 'Сила стаи'"
      >
        <b>{{ props.seat.strength }}</b>
        <small>сила</small>
      </span>
    </header>

    <div class="da-seat__stats">
      <span title="Склад">◉ {{ props.seat.gold }} зм.</span>
      <span
        v-if="!props.seat.eliminated"
        title="Карт в руке"
      >▤ {{ props.seat.handCount }}</span>
      <span
        v-if="props.seat.debt > 0"
        class="da-seat__warn"
      >Долг {{ props.seat.debt }}</span>
      <span
        v-if="props.seat.timeoutStreak && !props.seat.eliminated"
        class="da-seat__warn"
        title="Пропуски хода подряд: третий приведёт к выбыванию"
      >⏱ {{ props.seat.timeoutStreak }}/3</span>
      <span
        v-if="props.seat.eliminated"
        class="da-seat__warn"
      >{{ props.seat.eliminatedReason === 'timeouts' ? 'Выбыл по таймеру' : 'Выбыл' }}</span>
    </div>

    <div
      class="da-seat__flight"
      :aria-label="`Стая: ${props.seat.flight.length} карт`"
    >
      <CardFace
        v-for="(cardId, index) in props.seat.flight"
        :key="cardId + index"
        :card-id="cardId"
        size="small"
        @select="handleInspect"
      />
      <span
        v-if="!props.seat.flight.length"
        class="da-seat__empty"
      >Стая пуста</span>
    </div>
  </section>
</template>

<style scoped>
  .da-seat {
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
    padding: 9px 11px;
    background: #14211ecc;
    border: 1px solid #52604d60;
    border-radius: 9px;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
  }

  .da-seat--me {
    background: #1a2a26e6;
  }

  .da-seat--active {
    border-color: var(--da-gold-bright);
    box-shadow: 0 0 0 1px var(--da-gold-bright), 0 0 18px #e0bd7e33;
  }

  .da-seat--out {
    opacity: 0.5;
  }

  .da-seat__header {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    justify-content: space-between;
  }

  .da-seat__identity {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .da-seat__relation {
    font-size: 9px;
    color: #8c9a88;
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }

  .da-seat__name {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    align-items: center;
    font-family: Georgia, serif;
    font-size: 14px;
    font-weight: 400;
  }

  .da-seat__mark {
    color: var(--da-gold-bright);
  }

  .da-seat__mark--flight {
    color: #d7a6ff;
  }

  .da-seat__skill {
    font-size: 10px;
    color: #c9b37f;
  }

  .da-seat__strength {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 42px;
    padding: 3px 6px;
    line-height: 1;
    border: 1px solid #52604d;
    border-radius: 7px;
  }

  .da-seat__strength b {
    font-family: Georgia, serif;
    font-size: 19px;
    font-weight: 400;
  }

  .da-seat__strength small {
    margin-top: 2px;
    font-size: 8px;
    color: var(--da-muted);
  }

  .da-seat__strength--top {
    color: #1f281f;
    background: var(--da-gold);
    border-color: var(--da-gold);
  }

  .da-seat__strength--top small {
    color: #3b3a2a;
  }

  .da-seat__stats {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 11px;
    color: #c9c3ad;
  }

  .da-seat__warn {
    color: var(--da-danger);
  }

  .da-seat__flight {
    display: flex;
    gap: 5px;
    min-height: 96px;
    padding-bottom: 2px;
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .da-seat__empty {
    align-self: center;
    font-size: 11px;
    color: #6f7d75;
  }
</style>
