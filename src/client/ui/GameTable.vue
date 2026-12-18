<script setup lang="ts">
  /**
   * Стол партии: шапка с ходом и таймером, фазы подготовки, игровое поле,
   * рука, история и окна поверх стола (выбор, итоги, карты).
   */

  import type { GambitResult as GambitResultData } from '../../engine/engine';
  import type { TableAction } from '../../shared/protocol';
  import type { DragonAnteClient } from '../rpcClient';

  import { computed, onMounted, ref, watch } from 'vue';

  import { cardById } from '../../engine/cards';
  import { victoryRuleDescription, victoryRuleName } from '../../engine/table-rules';
  import { displayName, formatClock, PHASE_LABELS } from '../cardView';
  import { useDragonTable } from '../composables/useDragonTable';
  import { playGameSound, soundMuted } from '../sound';
  import CardOverlay from './CardOverlay.vue';
  import ChoicePanel from './ChoicePanel.vue';
  import DeckPreparation from './DeckPreparation.vue';
  import GambitResult from './GambitResult.vue';
  import GameLog from './GameLog.vue';
  import HandDock from './HandDock.vue';
  import SkillSelection from './SkillSelection.vue';
  import TableBoard from './TableBoard.vue';
  import WaitingRoom from './WaitingRoom.vue';

  /** Ключ «итоги гамбита просмотрены» в localStorage */
  const GAMBIT_SEEN_KEY_PREFIX = 'dragon-ante:gambit-seen:';

  /** С какой ширины окна история открыта сбоку сразу, px (совпадает с CSS) */
  const WIDE_TABLE_WIDTH = 900;

  const props = defineProps<{
    /** Клиент серверной части */
    client: DragonAnteClient;
    /** Код стола */
    tableId: string;
  }>();

  const emit = defineEmits<{
    /** Вернуться в таверну */
    leave: [];
  }>();

  const { game, me, canManage, wallet, closed, busy, error, remainingSeconds, act } = useDragonTable(
    props.client,
    props.tableId,
  );

  const inspectedCard = ref<string | null>(null);
  const isRevealedOpen = ref(false);
  const isDeckInfoOpen = ref(false);
  const tableElement = ref<HTMLElement | null>(null);
  const isLogOpen = ref(false);

  onMounted(() => {
    isLogOpen.value = (tableElement.value?.offsetWidth ?? 0) >= WIDE_TABLE_WIDTH;
  });
  const shownResult = ref<GambitResultData | null>(null);
  const isCloseConfirmOpen = ref(false);
  const isClosing = ref(false);

  const closeQuestion = computed(() => {
    const phase = game.value?.phase;

    if (phase === 'lobby') {
      return 'Стол исчезнет из таверны, все сидящие за ним встанут.';
    }

    if (phase === 'finished') {
      return 'Партия окончена — стол просто уберётся из таверны.';
    }

    if (wallet.value?.collected && !wallet.value.settled) {
      return 'Партия прервётся без победителя. Текущие склады вернутся на листы персонажей, банк разделится поровну между оставшимися в игре. У всех участников стол пропадёт.';
    }

    return 'Партия прервётся без победителя: карты и склады не сохранятся. У всех участников стол пропадёт.';
  });

  const myPayout = computed(() => wallet.value?.payouts.find((payout) => payout.userId === me.value));

  const current = computed(() => game.value?.players.find((seat) => seat.id === me.value));

  const isMyChoice = computed(() => game.value?.pending?.player === me.value);

  const isMyPlayTurn = computed(() => {
    const table = game.value;

    return Boolean(
      table
      && table.phase === 'play'
      && !table.pending
      && table.players[table.turn]?.id === me.value
      && !current.value?.eliminated,
    );
  });

  const canPlay = computed(() => {
    const table = game.value;
    const seat = current.value;

    if (!table || !seat || seat.eliminated) {
      return false;
    }

    if (table.deadlineAt && remainingSeconds.value === 0) {
      return false;
    }

    return (table.phase === 'ante' && !seat.ante) || isMyPlayTurn.value;
  });

  const stakes = computed(() => {
    const table = game.value;

    if (!table) {
      return [];
    }

    if (table.stakeDisplay?.length) {
      return table.stakeDisplay;
    }

    return table.players
      .filter((seat) => seat.ante && seat.ante !== 'hidden' && !seat.eliminated)
      .map((seat) => ({ card: seat.ante ?? '', owner: seat.id }));
  });

  const initialLeaderId = computed(() => {
    const table = game.value;

    if (!table) {
      return undefined;
    }

    if (table.gambitLeader) {
      return table.gambitLeader;
    }

    if (table.phase === 'ante') {
      return undefined;
    }

    const strengthOf = (cardId: string): number => cardById(cardId).strength;

    const unique = stakes.value.filter(
      (stake) => stakes.value.filter((other) => strengthOf(other.card) === strengthOf(stake.card)).length === 1,
    );

    return [...unique].sort((left, right) => strengthOf(right.card) - strengthOf(left.card))[0]?.owner;
  });

  const roundLeaderId = computed(() => {
    const table = game.value;

    if (!table || ['lobby', 'deck', 'skills', 'ante'].includes(table.phase)) {
      return undefined;
    }

    return table.roundLeader ?? table.players[table.leader]?.id;
  });

  const isBoardPhase = computed(() => {
    const phase = game.value?.phase;

    return phase !== undefined && !['lobby', 'deck', 'skills'].includes(phase);
  });

  const roundText = computed(() => {
    const table = game.value;

    if (!table || table.phase === 'lobby') {
      return '';
    }

    if (table.phase === 'play' || table.phase === 'effect') {
      return `Гамбит ${table.gambit} · раунд ${table.round}${table.roundPass ? ' · доп. круг' : ''}`;
    }

    return `Гамбит ${table.gambit} · ${PHASE_LABELS[table.phase] ?? ''}`;
  });

  const statusText = computed(() => {
    const table = game.value;
    const seat = current.value;

    if (!table) {
      return '';
    }

    if (table.phase === 'finished') {
      return table.winner ? `Победа: ${displayName(table.winner)}` : 'Партия завершена';
    }

    if (!seat) {
      return 'Вы наблюдаете';
    }

    if (seat.eliminated) {
      return 'Вы выбыли · наблюдение';
    }

    if (table.pending) {
      const chooser = table.players.find((entry) => entry.id === table.pending?.player);

      return isMyChoice.value ? 'Ваш выбор' : `Выбирает ${displayName(chooser?.name ?? '')}`;
    }

    switch (table.phase) {
      case 'lobby':
        return 'Ожидание игроков';
      case 'deck':
        return 'Подготовка колоды';
      case 'skills':
        return seat.skill ? 'Ждём выбора остальных' : 'Выберите спецспособность';
      case 'ante':
        return seat.ante ? 'Ставка принята' : 'Выберите карту ставки';
      case 'result':
        return 'Гамбит завершён';
      default:
        return isMyPlayTurn.value
          ? 'Ваш ход'
          : `Ходит ${displayName(table.players[table.turn]?.name ?? '')}`;
    }
  });

  const isMyAttentionNeeded = computed(() => {
    const table = game.value;
    const seat = current.value;

    if (!table || !seat || seat.eliminated) {
      return false;
    }

    if (isMyChoice.value || isMyPlayTurn.value) {
      return true;
    }

    const preparation = table.deckPreparation;

    switch (table.phase) {
      case 'ante':
        return !seat.ante;
      case 'skills':
        return !seat.skill;
      case 'deck':
        return preparation?.stage === 'draft'
          ? table.players[preparation.picks.length]?.id === seat.id
          : !preparation?.ready.includes(seat.id);
      default:
        return false;
    }
  });

  const canAdvance = computed(
    () => game.value?.phase === 'result' && (Boolean(current.value) || canManage.value),
  );

  const anteTieNotice = computed(() => {
    const table = game.value;
    const tie = table?.lastAnteTie;

    return table?.phase === 'ante' && tie && tie.gambit === table.gambit ? tie : null;
  });

  const eliminatedNames = computed(
    () => game.value?.players.filter((seat) => seat.eliminated).map((seat) => seat.name) ?? [],
  );

  /**
   * Ключ «итоги просмотрены» для стола и участника.
   *
   * @returns ключ localStorage
   */
  function gambitSeenKey(): string {
    return `${GAMBIT_SEEN_KEY_PREFIX}${props.tableId}:${me.value}`;
  }

  /**
   * Были ли итоги гамбита уже показаны.
   *
   * @param resultId - ID итогов
   */
  function isResultSeen(resultId: string): boolean {
    try {
      return localStorage.getItem(gambitSeenKey()) === resultId;
    } catch {
      return false;
    }
  }

  watch(
    () => game.value?.lastGambit?.id,
    (resultId, previousId) => {
      const result = game.value?.lastGambit;

      if (!resultId || !result || isResultSeen(resultId)) {
        return;
      }

      shownResult.value = result;

      if (previousId !== undefined && result.winners.some((winner) => winner.id === me.value)) {
        playGameSound('victory');
      }
    },
  );

  /** Закрывает итоги гамбита и запоминает, что они просмотрены. */
  function handleCloseResult(): void {
    if (shownResult.value) {
      try {
        localStorage.setItem(gambitSeenKey(), shownResult.value.id);
      } catch {
        // Хранилище недоступно — итоги покажутся ещё раз после перезагрузки.
      }
    }

    shownResult.value = null;
  }

  /** Открывает итоги последнего гамбита. */
  function handleShowResult(): void {
    shownResult.value = game.value?.lastGambit ?? null;
  }

  /**
   * Выполняет действие за столом.
   *
   * @param action - действие
   */
  function handleAct(action: TableAction): void {
    void act(action);
  }

  /**
   * Ставит карту ставкой или играет её в стаю.
   *
   * @param cardId - ID карты
   */
  function handlePlay(cardId: string): void {
    void act({ type: game.value?.phase === 'ante' ? 'ante' : 'play', card: cardId });
  }

  /**
   * Подтверждает выбор по способности.
   *
   * @param values - выбранные варианты
   */
  function handleChoose(values: string[]): void {
    const pending = game.value?.pending;

    if (pending) {
      void act({ type: 'choose', choiceId: pending.id, values });
    }
  }

  /** Начинает следующий гамбит. */
  function handleNext(): void {
    void act({ type: 'next' });
  }

  /**
   * Отправляет реплику.
   *
   * @param message - текст
   */
  function handleChat(message: string): void {
    void act({ type: 'chat', message });
  }

  /**
   * Показывает карту крупно.
   *
   * @param cardId - ID карты
   */
  function handleInspect(cardId: string): void {
    inspectedCard.value = cardId;
  }

  /** Закрывает просмотр карты. */
  function handleCloseInspect(): void {
    inspectedCard.value = null;
  }

  /** Открывает открытые способностью карты. */
  function handleShowRevealed(): void {
    isRevealedOpen.value = true;
  }

  /** Закрывает открытые карты. */
  function handleCloseRevealed(): void {
    isRevealedOpen.value = false;
  }

  /** Открывает состав особых карт. */
  function handleShowDeckInfo(): void {
    isDeckInfoOpen.value = true;
  }

  /** Закрывает состав особых карт. */
  function handleCloseDeckInfo(): void {
    isDeckInfoOpen.value = false;
  }

  /** Показывает или прячет историю. */
  function handleToggleLog(): void {
    isLogOpen.value = !isLogOpen.value;
  }

  /** Включает или выключает звук. */
  function handleToggleSound(): void {
    soundMuted.value = !soundMuted.value;
  }

  /** Возвращает в таверну. */
  function handleLeave(): void {
    emit('leave');
  }

  /** Сбрасывает показанную ошибку. */
  function handleDismissError(): void {
    error.value = '';
  }

  /** Спрашивает подтверждение закрытия стола. */
  function handleAskClose(): void {
    isCloseConfirmOpen.value = true;
  }

  /** Отменяет закрытие стола. */
  function handleCancelClose(): void {
    isCloseConfirmOpen.value = false;
  }

  /** Закрывает стол для всех и возвращает в таверну. */
  async function handleConfirmClose(): Promise<void> {
    if (isClosing.value) {
      return;
    }

    isClosing.value = true;

    try {
      await props.client.close(props.tableId);
      emit('leave');
    } catch (closeError) {
      error.value = closeError instanceof Error ? closeError.message : String(closeError);
      isCloseConfirmOpen.value = false;
    } finally {
      isClosing.value = false;
    }
  }
</script>

<template>
  <div
    ref="tableElement"
    class="da-game"
  >
    <header class="da-game__bar">
      <button
        type="button"
        class="da-btn da-btn--ghost da-btn--small"
        @click.left.exact.prevent="handleLeave"
      >
        ← Таверна
      </button>
      <b class="da-heading da-game__code">Стол {{ props.tableId }}</b>
      <span
        v-if="roundText"
        class="da-muted"
      >{{ roundText }}</span>
      <span
        class="da-game__status"
        :class="{ 'da-game__status--mine': isMyAttentionNeeded }"
        role="status"
        aria-live="polite"
      >{{ statusText }}</span>
      <span
        v-if="game?.deadlineAt"
        class="da-badge"
        :class="{ 'da-badge--gold': remainingSeconds <= 10 }"
        title="Осталось времени на ход"
      >⏱ {{ formatClock(remainingSeconds) }}</span>
      <span
        v-if="game && game.phase !== 'lobby'"
        class="da-badge"
        :title="victoryRuleDescription(game.victoryRule)"
      >♛ {{ victoryRuleName(game.victoryRule) }}</span>
      <span
        v-if="wallet"
        class="da-badge"
        :title="`Взнос ${wallet.buyIn} зм. с листа, итоговый склад вернётся на лист`"
      >◉ На золото листов{{ wallet.seats[me] ? ` · ${wallet.seats[me]?.actorName}` : '' }}</span>

      <span class="da-game__spacer" />

      <button
        v-if="canAdvance"
        type="button"
        class="da-btn da-btn--primary da-btn--small"
        :disabled="busy"
        @click.left.exact.prevent="handleNext"
      >
        Следующий гамбит →
      </button>
      <button
        v-if="game?.lastGambit"
        type="button"
        class="da-btn da-btn--small"
        @click.left.exact.prevent="handleShowResult"
      >
        Итоги гамбита {{ game.lastGambit.number }}
      </button>
      <button
        v-if="game?.revealed?.length && !isMyChoice"
        type="button"
        class="da-btn da-btn--small"
        title="Карты, открытые способностью"
        @click.left.exact.prevent="handleShowRevealed"
      >
        Открытые карты · {{ game.revealed.length }}
      </button>
      <button
        v-if="game?.includedSpecials && game.mode === 'full'"
        type="button"
        class="da-btn da-btn--small"
        @click.left.exact.prevent="handleShowDeckInfo"
      >
        Колода
      </button>
      <button
        type="button"
        class="da-btn da-btn--ghost da-btn--small"
        :title="soundMuted ? 'Включить звуки' : 'Выключить звуки'"
        :aria-pressed="!soundMuted"
        @click.left.exact.prevent="handleToggleSound"
      >
        {{ soundMuted ? '🔇' : '🔊' }}
      </button>
      <button
        type="button"
        class="da-btn da-btn--ghost da-btn--small"
        :aria-pressed="isLogOpen"
        @click.left.exact.prevent="handleToggleLog"
      >
        История
      </button>
      <button
        v-if="canManage && game && !closed"
        type="button"
        class="da-btn da-btn--danger da-btn--small"
        title="Закрыть стол для всех участников"
        @click.left.exact.prevent="handleAskClose"
      >
        Закрыть стол
      </button>
    </header>

    <p
      v-if="error"
      class="da-error da-game__error"
      role="alert"
    >
      {{ error }}
      <button
        type="button"
        class="da-btn da-btn--ghost da-btn--small"
        aria-label="Скрыть ошибку"
        @click.left.exact.prevent="handleDismissError"
      >
        ✕
      </button>
    </p>

    <p
      v-if="anteTieNotice"
      class="da-game__notice"
    >
      Сила всех карт ставки совпала: эти карты ушли в сброс, каждый получил карту взамен. Выберите новую карту ставки.
    </p>

    <div
      v-if="closed"
      class="da-game__empty"
    >
      <p>Стол закрыт: создатель или мастер убрал его из таверны.</p>
      <button
        type="button"
        class="da-btn"
        @click.left.exact.prevent="handleLeave"
      >
        В таверну
      </button>
    </div>

    <div
      v-else-if="!game"
      class="da-game__empty da-muted"
    >
      Садимся за стол…
    </div>

    <div
      v-else
      class="da-game__body"
    >
      <main class="da-game__main">
        <WaitingRoom
          v-if="game.phase === 'lobby'"
          :game="game"
          :me="me"
          :can-manage="canManage"
          :busy="busy"
          :wallet="wallet"
          @act="handleAct"
        />
        <DeckPreparation
          v-else-if="game.phase === 'deck'"
          :game="game"
          :me="me"
          :busy="busy"
          @act="handleAct"
          @inspect="handleInspect"
        />
        <SkillSelection
          v-else-if="game.phase === 'skills'"
          :game="game"
          :me="me"
          :busy="busy"
          @act="handleAct"
        />
        <template v-else>
          <div class="da-game__board da-scroll">
            <p
              v-if="game.phase === 'finished'"
              class="da-game__finished"
            >
              Партия завершена.
              <b v-if="game.winner">Победа — {{ displayName(game.winner) }}.</b>
              <template v-if="myPayout">
                <br>
                {{ myPayout.delivered
                  ? `На лист «${myPayout.actorName}» зачислено ${myPayout.amount} зм.`
                  : `Не удалось зачислить ${myPayout.amount} зм. на лист «${myPayout.actorName}» — попросите мастера выдать золото вручную.` }}
              </template>
            </p>
            <ul
              v-if="wallet?.settled && wallet.payouts.length"
              class="da-game__payouts"
            >
              <li
                v-for="payout in wallet.payouts"
                :key="payout.userId"
              >
                «{{ payout.actorName }}»: +{{ payout.amount }} зм.{{ payout.delivered ? '' : ' (не зачислено)' }}
              </li>
            </ul>
            <p
              v-if="game.pending && !isMyChoice"
              class="da-game__notice"
            >
              {{ game.pending.title }} — {{ game.pending.description }}
            </p>
            <TableBoard
              :game="game"
              :me="me"
              :round-leader-id="roundLeaderId"
              :initial-leader-id="initialLeaderId"
              :stakes="stakes"
              @inspect="handleInspect"
            />
          </div>
          <HandDock
            v-if="current && isBoardPhase"
            :game="game"
            :seat="current"
            :can-play="canPlay"
            :is-my-play-turn="isMyPlayTurn"
            :busy="busy"
            @play="handlePlay"
          />
        </template>
      </main>

      <GameLog
        v-if="isLogOpen"
        class="da-game__log"
        :entries="game.log"
        :eliminated-names="eliminatedNames"
        :can-chat="Boolean(current)"
        :busy="busy"
        @send="handleChat"
      />

      <ChoicePanel
        v-if="game.pending && isMyChoice"
        :pending="game.pending"
        :game="game"
        :busy="busy"
        :remaining-seconds="game.deadlineAt ? remainingSeconds : 0"
        @choose="handleChoose"
        @inspect="handleInspect"
      />

      <GambitResult
        v-else-if="shownResult"
        :result="shownResult"
        :me="me"
        @close="handleCloseResult"
        @inspect="handleInspect"
      />

      <CardOverlay
        v-if="isRevealedOpen && game.revealed?.length"
        title="Открытые карты"
        note="Карты, открытые способностью."
        :card-ids="game.revealed"
        @close="handleCloseRevealed"
        @inspect="handleInspect"
      />

      <CardOverlay
        v-if="isDeckInfoOpen && game.includedSpecials"
        title="Особые карты этой партии"
        note="Эти 10 карт добавлены к 70 обычным драконам."
        :card-ids="game.includedSpecials"
        @close="handleCloseDeckInfo"
        @inspect="handleInspect"
      />

      <CardOverlay
        v-if="inspectedCard"
        :title="cardById(inspectedCard).name"
        :card-ids="[inspectedCard]"
        @close="handleCloseInspect"
      />

      <div
        v-if="isCloseConfirmOpen"
        class="da-overlay"
        @click.self="handleCancelClose"
      >
        <section
          class="da-overlay__panel da-game__confirm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="da-close-title"
        >
          <h2
            id="da-close-title"
            class="da-heading da-game__confirm-title"
          >
            Закрыть стол {{ props.tableId }}?
          </h2>
          <p class="da-muted">
            {{ closeQuestion }}
          </p>
          <footer class="da-game__confirm-actions">
            <button
              type="button"
              class="da-btn da-btn--ghost"
              :disabled="isClosing"
              @click.left.exact.prevent="handleCancelClose"
            >
              Продолжить игру
            </button>
            <button
              type="button"
              class="da-btn da-btn--primary"
              :disabled="isClosing"
              @click.left.exact.prevent="handleConfirmClose"
            >
              {{ isClosing ? 'Закрываем…' : 'Закрыть стол' }}
            </button>
          </footer>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .da-game {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .da-game__bar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 10px;
    align-items: center;
    padding: 8px 12px;
    border-bottom: 1px solid #a58d5b25;
  }

  .da-game__code {
    font-size: 16px;
  }

  .da-game__status {
    padding: 3px 10px;
    font-size: 12px;
    font-weight: 600;
    background: #ffffff0d;
    border-radius: 999px;
  }

  .da-game__status--mine {
    color: #1f281f;
    background: var(--da-gold-bright);
    animation: da-pulse 1.6s ease-in-out infinite;
  }

  .da-game__spacer {
    flex: 1;
  }

  .da-game__error {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin: 8px 12px 0;
  }

  .da-game__notice {
    padding: 7px 12px;
    margin: 0 0 10px;
    font-size: 12px;
    color: #e9dcb8;
    background: #c6a56c14;
    border: 1px solid #c6a56c44;
    border-radius: 6px;
  }

  .da-game__finished {
    padding: 10px 14px;
    margin: 0 0 10px;
    font-size: 14px;
    text-align: center;
    background: #c6a56c22;
    border: 1px solid #c6a56c66;
    border-radius: 8px;
  }

  .da-game__empty {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    align-items: center;
    justify-content: center;
  }

  .da-game__body {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .da-game__main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .da-game__board {
    flex: 1;
    padding: 12px;
  }

  .da-game__log {
    flex-shrink: 0;
    width: 270px;
  }

  .da-game__payouts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    justify-content: center;
    padding: 0;
    margin: -4px 0 10px;
    font-size: 12px;
    color: #c9c3ad;
    list-style: none;
  }

  .da-overlay .da-game__confirm {
    width: min(420px, 100%);
  }

  .da-game__confirm-title {
    font-size: 20px;
  }

  .da-game__confirm-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;
  }

  @container da-root (max-width: 899px) {
    .da-game__log {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 15;
      width: min(300px, 90%);
      box-shadow: -12px 0 30px #000a;
    }

    .da-game__board {
      padding: 8px;
    }
  }

  @keyframes da-pulse {
    50% {
      box-shadow: 0 0 0 4px #e0bd7e33;
    }
  }
</style>
