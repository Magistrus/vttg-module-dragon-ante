<script setup lang="ts">
  /**
   * Ожидание игроков: места за столом, боты, настройки партии и старт.
   */

  import type { TableAction, VisibleGame, WalletView } from '../../shared/protocol';

  import { computed } from 'vue';

  import { deckMethodName } from '../../engine/deck-options';
  import { startingGoldFor, victoryRuleDescription, victoryRuleName } from '../../engine/table-rules';
  import { displayName } from '../cardView';

  /** Мест за столом по правилам */
  const SEAT_COUNT = 6;

  const props = defineProps<{
    /** Стол */
    game: VisibleGame;
    /** ID вошедшего участника */
    me: string;
    /** Участник управляет столом */
    canManage: boolean;
    /** Идёт действие */
    busy: boolean;
    /** Ставки из кошельков листов; `null` — обычный стол */
    wallet: WalletView | null;
  }>();

  const mySeatCharacter = computed(() => props.wallet?.seats[props.me]);

  const unlinkedNames = computed(() =>
    props.wallet
      ? props.game.players
        .filter((seat) => !seat.isBot && !props.wallet?.seats[seat.id])
        .map((seat) => displayName(seat.name))
      : [],
  );

  const canStart = computed(
    () => props.game.players.length >= 2 && unlinkedNames.value.length === 0,
  );

  /**
   * Выбирает лист персонажа для ставки.
   *
   * @param event - выбор в списке
   */
  function handleCharacterChange(event: Event): void {
    if (event.target instanceof HTMLSelectElement && event.target.value) {
      emit('act', { type: 'linkCharacter', actorId: event.target.value });
    }
  }

  const emit = defineEmits<{
    /** Действие за столом */
    act: [action: TableAction];
  }>();

  const seats = computed(() =>
    Array.from({ length: SEAT_COUNT }, (_, index) => props.game.players[index] ?? null),
  );

  const isSeated = computed(() => props.game.players.some((seat) => seat.id === props.me));

  const isFull = computed(() => props.game.players.length >= SEAT_COUNT);

  const timerText = computed(() =>
    props.game.turnSeconds ? `${props.game.turnSeconds} секунд на ход` : 'без таймера хода',
  );

  /** Садится за стол. */
  function handleJoin(): void {
    emit('act', { type: 'join' });
  }

  /** Встаёт из-за стола. */
  function handleLeave(): void {
    emit('act', { type: 'leave' });
  }

  /** Сажает бота. */
  function handleAddBot(): void {
    emit('act', { type: 'addBot' });
  }

  /**
   * Убирает бота.
   *
   * @param botId - ID бота
   */
  function handleRemoveBot(botId: string): void {
    emit('act', { type: 'removeBot', botId });
  }

  /** Начинает партию. */
  function handleStart(): void {
    emit('act', { type: 'start' });
  }
</script>

<template>
  <section class="da-waiting da-scroll">
    <span class="da-kicker">Для хорошей игры нужна компания</span>
    <h2 class="da-heading da-waiting__title">
      Стол {{ props.game.code }}
    </h2>
    <p class="da-muted">
      Участники мира садятся за стол из таверны. Начать можно, когда за столом хотя бы двое.
    </p>

    <div class="da-waiting__seats">
      <div
        v-for="(seat, index) in seats"
        :key="seat?.id ?? `empty-${index}`"
        class="da-waiting__seat"
        :class="{ 'da-waiting__seat--taken': seat }"
      >
        <template v-if="seat">
          <span class="da-waiting__avatar">{{ displayName(seat.name).slice(0, 1).toUpperCase() }}</span>
          <b>{{ displayName(seat.name) }}</b>
          <small class="da-muted">
            {{ seat.isBot ? 'Бот' : seat.id === props.game.host ? 'Ведёт стол' : 'Игрок' }}{{ seat.id === props.me ? ' · вы' : '' }}
          </small>
          <small
            v-if="props.wallet"
            class="da-waiting__character"
            :class="{ 'da-waiting__character--missing': !props.wallet.seats[seat.id] }"
          >
            {{ props.wallet.seats[seat.id] ? `Лист: ${props.wallet.seats[seat.id]?.actorName}` : 'Лист не выбран' }}
          </small>
          <button
            v-if="seat.isBot && props.canManage"
            type="button"
            class="da-btn da-btn--ghost da-btn--small"
            :disabled="props.busy"
            @click.left.exact.prevent="handleRemoveBot(seat.id)"
          >
            Убрать
          </button>
        </template>
        <template v-else>
          <span class="da-waiting__avatar da-waiting__avatar--empty">+</span>
          <small class="da-muted">Свободно</small>
        </template>
      </div>
    </div>

    <section
      v-if="props.wallet"
      class="da-waiting__wallet da-panel"
    >
      <b>На золото листов: взнос {{ props.wallet.buyIn }} зм. с каждого листа</b>
      <p class="da-muted">
        Взнос снимается золотыми монетами при старте (размена нет). В конце партии итоговый склад каждого возвращается на его лист.
      </p>
      <label
        v-if="isSeated"
        class="da-field"
      >
        Ваш лист персонажа
        <select
          :value="mySeatCharacter?.actorId ?? ''"
          :disabled="props.busy"
          @change="handleCharacterChange"
        >
          <option
            value=""
            disabled
          >Выберите лист</option>
          <option
            v-for="character in props.wallet.myCharacters"
            :key="character.actorId"
            :value="character.actorId"
          >{{ character.name }} · {{ character.gold }} зм.</option>
        </select>
        <small v-if="!props.wallet.myCharacters.length">У вас нет листов персонажей — попросите мастера назначить вам персонажа.</small>
      </label>
      <p
        v-if="unlinkedNames.length"
        class="da-waiting__warn"
      >
        Ждём выбора листа: {{ unlinkedNames.join(', ') }}.
      </p>
    </section>

    <div class="da-waiting__actions">
      <button
        v-if="!isSeated && !isFull"
        type="button"
        class="da-btn da-btn--primary"
        :disabled="props.busy"
        @click.left.exact.prevent="handleJoin"
      >
        Сесть за стол
      </button>
      <button
        v-if="props.canManage && !props.wallet"
        type="button"
        class="da-btn"
        :disabled="props.busy || isFull"
        @click.left.exact.prevent="handleAddBot"
      >
        Посадить бота
      </button>
      <button
        v-if="isSeated"
        type="button"
        class="da-btn da-btn--ghost"
        :disabled="props.busy"
        @click.left.exact.prevent="handleLeave"
      >
        Встать из-за стола
      </button>
      <button
        v-if="props.canManage"
        type="button"
        class="da-btn da-btn--primary"
        :disabled="props.busy || !canStart"
        @click.left.exact.prevent="handleStart"
      >
        Начать партию
      </button>
      <span
        v-else
        class="da-muted"
      >Партию начнёт ведущий стола</span>
    </div>

    <dl class="da-waiting__rules">
      <dt>Колода</dt>
      <dd>
        {{ props.game.mode === 'full' ? `80 карт · ${deckMethodName(props.game.deckOptions?.method)}${props.game.deckOptions?.reveal ? ' · особые карты покажут перед раздачей' : ''}` : 'Легендарный стол · 30 особых карт' }}
      </dd>
      <dt>Победа</dt>
      <dd>{{ victoryRuleName(props.game.victoryRule) }}. {{ victoryRuleDescription(props.game.victoryRule) }}</dd>
      <dt>Склад</dt>
      <dd>{{ startingGoldFor(props.game) }} зм. у каждого игрока при старте (10 зм. за каждого за столом)</dd>
      <dt>Ход</dt>
      <dd>{{ timerText }}{{ props.game.skillsEnabled ? ' · спецспособности включены' : '' }}</dd>
    </dl>
  </section>
</template>

<style scoped>
  .da-waiting {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    align-items: center;
    padding: 26px;
    text-align: center;
  }

  .da-waiting__title {
    font-size: 28px;
  }

  .da-waiting__seats {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    width: min(480px, 100%);
    gap: 10px;
    margin-top: 8px;
  }

  .da-waiting__seat {
    display: flex;
    flex-direction: column;
    gap: 5px;
    align-items: center;
    padding: 12px 8px;
    border: 1px dashed #52604d;
    border-radius: 9px;
  }

  .da-waiting__seat--taken {
    background: #14211e;
    border-style: solid;
    border-color: #83724a66;
  }

  .da-waiting__avatar {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    font-family: Georgia, serif;
    font-size: 18px;
    color: #1f281f;
    background: var(--da-gold);
    border-radius: 50%;
  }

  .da-waiting__avatar--empty {
    color: var(--da-muted);
    background: transparent;
    border: 1px dashed #52604d;
  }

  .da-waiting__character {
    font-size: 10px;
    color: #c9b37f;
  }

  .da-waiting__character--missing {
    color: var(--da-danger);
  }

  .da-waiting__wallet {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(480px, 100%);
    padding: 12px 14px;
    text-align: left;
  }

  .da-waiting__warn {
    font-size: 12px;
    color: var(--da-danger);
  }

  .da-waiting__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: center;
    margin-top: 6px;
  }

  .da-waiting__rules {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 6px 14px;
    max-width: 620px;
    margin: 10px 0 0;
    font-size: 12px;
    text-align: left;
  }

  .da-waiting__rules dt {
    color: var(--da-gold);
  }

  .da-waiting__rules dd {
    margin: 0;
    color: #c4c9bd;
  }
</style>
