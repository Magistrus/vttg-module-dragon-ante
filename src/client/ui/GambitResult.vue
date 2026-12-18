<script setup lang="ts">
  /**
   * Итоги гамбита: победители, их стаи, банк, изменения складов, выбывшие и
   * итог партии.
   */

  import type { GambitResult } from '../../engine/engine';

  import { computed } from 'vue';

  import { displayName } from '../cardView';
  import CardFace from './CardFace.vue';

  const props = defineProps<{
    /** Итоги */
    result: GambitResult;
    /** ID вошедшего участника */
    me: string;
  }>();

  const emit = defineEmits<{
    /** Закрыть итоги */
    close: [];
    /** Показать карту крупно */
    inspect: [cardId: string];
  }>();

  const isWinner = computed(() => props.result.winners.some((winner) => winner.id === props.me));

  const title = computed(() => {
    if (!props.result.winners.length) {
      return 'Нет победителя';
    }

    if (props.result.winners.length > 1) {
      return 'Общая победа';
    }

    return isWinner.value ? 'Вы выиграли гамбит!' : 'Гамбит выигран';
  });

  const flights = computed(() =>
    (props.result.flights ?? []).filter(
      (flight) => props.result.winners.some((winner) => winner.id === flight.id) || flight.id === props.me,
    ),
  );

  const explanation = computed(() => {
    const result = props.result;

    if (!result.winners.length) {
      return result.finished
        ? 'Банк не разыгран между стаями. Остаток учтён при расчёте партии.'
        : 'Все стаи запрещены богами. Банк переходит в следующий гамбит.';
    }

    if (result.emptyBank) {
      return 'Банк опустел во время розыгрыша — гамбит завершился досрочно.';
    }

    return result.weakest
      ? 'Друид изменил условие: победила самая слабая допустимая стая.'
      : 'Победила самая сильная допустимая стая.';
  });

  /**
   * Подпись изменения склада.
   *
   * @param change - изменение или `null`
   */
  function changeText(change: number | null): string {
    if (change === null) {
      return '—';
    }

    return `${change > 0 ? '+' : ''}${change} зм.`;
  }

  /**
   * Показывает карту крупно.
   *
   * @param cardId - ID карты
   */
  function handleInspect(cardId: string): void {
    emit('inspect', cardId);
  }

  /** Закрывает итоги. */
  function handleClose(): void {
    emit('close');
  }
</script>

<template>
  <div class="da-overlay">
    <section
      class="da-overlay__panel da-result"
      role="dialog"
      aria-modal="true"
      aria-labelledby="da-result-title"
    >
      <header class="da-result__header">
        <span class="da-kicker">Гамбит {{ props.result.number }} завершён</span>
        <h2
          id="da-result-title"
          class="da-heading da-result__title"
        >
          {{ title }}
        </h2>
        <div class="da-result__winners">
          <span
            v-for="winner in props.result.winners"
            :key="winner.id"
            class="da-badge da-badge--gold"
          >{{ displayName(winner.name) }} · сила {{ winner.strength }}</span>
        </div>
        <p class="da-muted">
          {{ explanation }}
          <template v-if="props.result.winners.length">
            Банк при подсчёте: {{ props.result.bank }} зм.
          </template>
        </p>
      </header>

      <section
        v-for="flight in flights"
        :key="flight.id"
        class="da-result__flight"
      >
        <b>{{ flight.id === props.me ? 'Ваша стая' : 'Стая победителя' }} · {{ displayName(flight.name) }} · сила {{ flight.strength }}</b>
        <div class="da-card-row">
          <CardFace
            v-for="(cardId, index) in flight.cards"
            :key="cardId + index"
            :card-id="cardId"
            size="small"
            @select="handleInspect"
          />
          <span
            v-if="!flight.cards.length"
            class="da-muted"
          >В стае нет карт</span>
        </div>
      </section>

      <table
        v-if="props.result.balanceChanges?.length"
        class="da-result__table"
      >
        <thead>
          <tr>
            <th scope="col">
              Игрок
            </th>
            <th scope="col">
              За гамбит
            </th>
            <th scope="col">
              Из банка
            </th>
            <th scope="col">
              Склад
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="balance in props.result.balanceChanges"
            :key="balance.id"
          >
            <th scope="row">
              {{ displayName(balance.name) }}{{ balance.id === props.me ? ' · вы' : '' }}
            </th>
            <td :class="{ 'da-result__plus': (balance.change ?? 0) > 0, 'da-result__minus': (balance.change ?? 0) < 0 }">
              {{ changeText(balance.change) }}
            </td>
            <td>{{ balance.bankGold > 0 ? '+' : '' }}{{ balance.bankGold }} зм.</td>
            <td>{{ balance.gold }} зм.</td>
          </tr>
        </tbody>
      </table>

      <p
        v-if="props.result.eliminated?.length"
        class="da-result__eliminated"
      >
        Выбыли: {{ props.result.eliminated.map((entry) => displayName(entry.name)).join(', ') }}
      </p>

      <p
        v-if="props.result.finished"
        class="da-result__match"
      >
        Партия завершена. Победитель:
        <b>{{ (props.result.matchWinners ?? []).map((entry) => displayName(entry.name)).join(', ') || '—' }}</b>
      </p>

      <footer class="da-result__footer">
        <button
          type="button"
          class="da-btn da-btn--primary"
          @click.left.exact.prevent="handleClose"
        >
          Понятно
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
  .da-result__header {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: center;
    text-align: center;
  }

  .da-result__title {
    font-size: 26px;
  }

  .da-result__winners {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: center;
  }

  .da-result__flight {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .da-result__table {
    width: 100%;
    font-size: 12px;
    border-collapse: collapse;
  }

  .da-result__table th,
  .da-result__table td {
    padding: 5px 8px;
    text-align: left;
    border-bottom: 1px solid var(--da-line);
  }

  .da-result__table thead th {
    font-weight: 500;
    color: var(--da-muted);
  }

  .da-result__plus {
    color: var(--da-success);
  }

  .da-result__minus {
    color: var(--da-danger);
  }

  .da-result__eliminated {
    color: var(--da-danger);
  }

  .da-result__match {
    padding: 10px 12px;
    text-align: center;
    background: #c6a56c1a;
    border: 1px solid #c6a56c55;
    border-radius: 8px;
  }

  .da-result__footer {
    display: flex;
    justify-content: flex-end;
  }
</style>
