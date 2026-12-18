<script setup lang="ts">
  /**
   * Настройки нового стола: колода, способ составления особых карт, условие
   * победы, таймер хода и спецспособности.
   */

  import type { DeckMethod } from '../../engine/deck-options';
  import type { VictoryRule } from '../../engine/table-rules';
  import type { DeckMode, TableSettings } from '../../shared/protocol';

  import { computed, reactive } from 'vue';

  import { cardById } from '../../engine/cards';
  import { deckMethods, traditionalSpecials } from '../../engine/deck-options';
  import {
    DEFAULT_TURN_SECONDS,
    TURN_TIMERS,
    victoryRuleDescription,
  } from '../../engine/table-rules';

  defineProps<{
    /** Идёт создание */
    busy: boolean;
  }>();

  const emit = defineEmits<{
    /** Создать стол с настройками */
    create: [settings: TableSettings];
    /** Отмена */
    cancel: [];
  }>();

  const settings = reactive<TableSettings>({
    mode: 'full',
    deckMethod: 'random',
    revealSpecials: false,
    victoryRule: 'last-standing',
    turnSeconds: DEFAULT_TURN_SECONDS,
    skillsEnabled: false,
    walletStakes: false,
  });

  const deckMethodDescription = computed(
    () => deckMethods.find((method) => method.id === settings.deckMethod)?.description ?? '',
  );

  const traditionalList = traditionalSpecials.map((id) => cardById(id).name).join(', ');

  /**
   * Подпись таймера хода.
   *
   * @param seconds - секунд на ход
   */
  function timerLabel(seconds: number): string {
    return seconds === 0 ? 'Без таймера' : `${seconds} секунд`;
  }

  /**
   * Меняет колоду; легендарный стол не настраивается.
   *
   * @param event - событие выбора
   */
  function handleModeChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) {
      return;
    }

    const mode: DeckMode = event.target.value === 'special' ? 'special' : 'full';

    settings.mode = mode;

    if (mode === 'special') {
      settings.deckMethod = 'random';
      settings.revealSpecials = false;
    }
  }

  /**
   * Меняет способ составления колоды.
   *
   * @param event - событие выбора
   */
  function handleDeckMethodChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) {
      return;
    }

    const chosenId = event.target.value;
    const method = deckMethods.find((entry) => entry.id === chosenId);

    if (method) {
      settings.deckMethod = method.id satisfies DeckMethod;
    }
  }

  /**
   * Меняет условие победы.
   *
   * @param event - событие выбора
   */
  function handleVictoryChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) {
      return;
    }

    const rule: VictoryRule = event.target.value === 'largest-stock' ? 'largest-stock' : 'last-standing';

    settings.victoryRule = rule;
  }

  /**
   * Меняет таймер хода.
   *
   * @param event - событие выбора
   */
  function handleTimerChange(event: Event): void {
    if (event.target instanceof HTMLSelectElement) {
      settings.turnSeconds = Number(event.target.value);
    }
  }

  /** Отправляет настройки. */
  function handleSubmit(): void {
    emit('create', { ...settings });
  }

  /** Отмена создания. */
  function handleCancel(): void {
    emit('cancel');
  }
</script>

<template>
  <form
    class="da-create da-panel"
    @submit.prevent="handleSubmit"
  >
    <h3 class="da-heading da-create__title">
      Новый стол
    </h3>

    <label class="da-field">
      Колода
      <select
        :value="settings.mode"
        @change="handleModeChange"
      >
        <option value="full">Полная колода · 80 карт</option>
        <option value="special">Легендарный стол · 30 особых карт</option>
      </select>
    </label>

    <label
      v-if="settings.mode === 'full'"
      class="da-field"
    >
      Особые карты
      <select
        :value="settings.deckMethod"
        @change="handleDeckMethodChange"
      >
        <option
          v-for="method in deckMethods"
          :key="method.id"
          :value="method.id"
        >{{ method.name }}</option>
      </select>
      <small>{{ deckMethodDescription }}</small>
      <small v-if="settings.deckMethod === 'traditional'">{{ traditionalList }}.</small>
    </label>

    <label
      v-if="settings.mode === 'full'"
      class="da-check"
    >
      <input
        v-model="settings.revealSpecials"
        type="checkbox"
      >
      <span>
        Показать особые карты перед раздачей
        <small>Все увидят 10 особых карт партии до первой ставки.</small>
      </span>
    </label>

    <label class="da-field">
      Победа
      <select
        :value="settings.victoryRule"
        @change="handleVictoryChange"
      >
        <option value="last-standing">До последнего</option>
        <option value="largest-stock">Наибольший склад · оригинальные правила</option>
      </select>
      <small>{{ victoryRuleDescription(settings.victoryRule) }}</small>
    </label>

    <label class="da-field">
      Время на ход
      <select
        :value="settings.turnSeconds"
        @change="handleTimerChange"
      >
        <option
          v-for="seconds in TURN_TIMERS"
          :key="seconds"
          :value="seconds"
        >{{ timerLabel(seconds) }}</option>
      </select>
      <small>Когда время выходит, ход пропускается, а обязательный выбор делается автоматически. Три пропуска подряд — выбывание.</small>
    </label>

    <label class="da-check">
      <input
        v-model="settings.skillsEnabled"
        type="checkbox"
      >
      <span>
        Спецспособности игроков
        <small>Перед первой ставкой каждый выбирает одну из восьми способностей на всю партию.</small>
      </span>
    </label>

    <label class="da-check">
      <input
        v-model="settings.walletStakes"
        type="checkbox"
      >
      <span>
        Ставка из кошелька персонажа
        <small>Каждый выбирает свой лист. При старте с листа снимается взнос на склад (10 зм. за каждого за столом), в конце партии итоговый склад возвращается на лист: выигрыш попадает к победителю. Ботов за таким столом нет.</small>
      </span>
    </label>

    <div class="da-create__actions">
      <button
        type="button"
        class="da-btn da-btn--ghost"
        @click.left.exact.prevent="handleCancel"
      >
        Отмена
      </button>
      <button
        type="submit"
        class="da-btn da-btn--primary"
        :disabled="busy"
      >
        {{ busy ? 'Открываем стол…' : 'Открыть стол' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
  .da-create {
    display: flex;
    flex-direction: column;
    gap: 13px;
    width: min(440px, 100%);
    padding: 18px;
  }

  .da-create__title {
    font-size: 19px;
  }

  .da-create__actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }
</style>
