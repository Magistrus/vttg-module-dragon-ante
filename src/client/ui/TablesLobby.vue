<script setup lang="ts">
  /**
   * Таверна: столы мира, открытие нового стола и вход за стол.
   */

  import type { TableSettings, TableSummary } from '../../shared/protocol';
  import type { DragonAnteClient } from '../rpcClient';

  import { ref } from 'vue';

  import { displayName, PHASE_LABELS } from '../cardView';
  import { useTablesList } from '../composables/useTablesList';
  import CreateTableForm from './CreateTableForm.vue';

  const props = defineProps<{
    /** Клиент серверной части */
    client: DragonAnteClient;
  }>();

  const emit = defineEmits<{
    /** Открыть стол */
    open: [tableId: string];
  }>();

  const { tables, loading, error } = useTablesList(props.client);

  const isCreating = ref(false);
  const busy = ref(false);
  const actionError = ref('');

  /**
   * Выполняет запрос и показывает его ошибку.
   *
   * @param task - запрос
   */
  async function run(task: () => Promise<void>): Promise<void> {
    if (busy.value) {
      return;
    }

    busy.value = true;
    actionError.value = '';

    try {
      await task();
    } catch (taskError) {
      actionError.value = taskError instanceof Error ? taskError.message : String(taskError);
    } finally {
      busy.value = false;
    }
  }

  /**
   * Создаёт стол и сразу открывает его.
   *
   * @param settings - настройки стола
   */
  function handleCreate(settings: TableSettings): void {
    void run(async () => {
      const tableId = await props.client.create(settings);

      isCreating.value = false;
      emit('open', tableId);
    });
  }

  /** Показывает форму нового стола. */
  function handleShowCreate(): void {
    isCreating.value = true;
  }

  /** Прячет форму нового стола. */
  function handleCancelCreate(): void {
    isCreating.value = false;
  }

  /**
   * Открывает стол.
   *
   * @param table - стол
   */
  function handleOpen(table: TableSummary): void {
    emit('open', table.id);
  }

  /**
   * Садится за стол и открывает его.
   *
   * @param table - стол
   */
  function handleJoin(table: TableSummary): void {
    void run(async () => {
      await props.client.act(table.id, 0, { type: 'join' });
      emit('open', table.id);
    });
  }

  /** Стол, закрытие которого ждёт второго нажатия */
  const confirmingCloseId = ref<string | null>(null);

  /**
   * Закрывает стол: первое нажатие спрашивает подтверждение, второе закрывает.
   *
   * @param table - стол
   */
  function handleClose(table: TableSummary): void {
    if (confirmingCloseId.value !== table.id) {
      confirmingCloseId.value = table.id;

      return;
    }

    confirmingCloseId.value = null;
    void run(() => props.client.close(table.id));
  }

  /** Отменяет закрытие стола. */
  function handleCancelClose(): void {
    confirmingCloseId.value = null;
  }

  /**
   * Можно ли сесть за стол.
   *
   * @param table - стол
   */
  function canJoin(table: TableSummary): boolean {
    return table.phase === 'lobby' && !table.seated && table.players.length < 6;
  }

  /**
   * Подпись состояния стола.
   *
   * @param table - стол
   */
  function statusText(table: TableSummary): string {
    if (table.phase === 'finished') {
      return table.winner ? `Победа: ${displayName(table.winner)}` : 'Партия завершена';
    }

    if (table.phase === 'lobby') {
      return 'Ждёт игроков';
    }

    return `Гамбит ${table.gambit} · ${PHASE_LABELS[table.phase] ?? ''}`;
  }
</script>

<template>
  <div class="da-lobby da-scroll">
    <section class="da-lobby__hero">
      <div>
        <span class="da-kicker">Таверна мира</span>
        <h2 class="da-heading da-lobby__title">
          Ставка трёх драконов
        </h2>
        <p class="da-muted da-lobby__intro">
          Карточная игра для 2–6 игроков. Соберите самую сильную стаю драконов,
          забирайте банк и разоряйте соперников. Способности карт, особые стаи и
          подсчёт банка игра выполняет сама. Не хватает игроков — посадите ботов.
        </p>
      </div>
      <button
        v-if="!isCreating"
        type="button"
        class="da-btn da-btn--primary"
        @click.left.exact.prevent="handleShowCreate"
      >
        Открыть стол
      </button>
    </section>

    <CreateTableForm
      v-if="isCreating"
      :busy="busy"
      @create="handleCreate"
      @cancel="handleCancelCreate"
    />

    <p
      v-if="actionError || error"
      class="da-error"
    >
      {{ actionError || error }}
    </p>

    <section class="da-lobby__tables">
      <h3 class="da-kicker">
        Столы
      </h3>

      <p
        v-if="loading"
        class="da-muted"
      >
        Загружаем столы…
      </p>
      <p
        v-else-if="!tables.length"
        class="da-muted"
      >
        В этом мире пока нет столов. Откройте первый.
      </p>

      <article
        v-for="table in tables"
        :key="table.id"
        class="da-table-card da-panel"
        :class="{ 'da-table-card--mine': table.seated }"
      >
        <div class="da-table-card__main">
          <div class="da-table-card__title">
            <b class="da-heading">Стол {{ table.id }}</b>
            <span class="da-badge">{{ table.mode === 'full' ? '80 карт' : '30 особых' }}</span>
            <span
              v-if="table.turnSeconds"
              class="da-badge"
            >{{ table.turnSeconds }} с на ход</span>
            <span
              v-if="table.walletStakes"
              class="da-badge"
              title="Взнос снимается с листа персонажа, выигрыш возвращается на лист"
            >На золото листов</span>
            <span
              v-if="table.seated"
              class="da-badge da-badge--gold"
            >Вы за столом</span>
          </div>
          <span class="da-muted">{{ statusText(table) }} · ведёт {{ table.hostName }}</span>
          <span class="da-table-card__players">
            <span
              v-for="seat in table.players"
              :key="seat.id"
              class="da-table-card__player"
            >{{ displayName(seat.name) }}<small v-if="seat.isBot"> · бот</small></span>
          </span>
        </div>
        <div class="da-table-card__actions">
          <button
            v-if="canJoin(table)"
            type="button"
            class="da-btn da-btn--primary"
            :disabled="busy"
            @click.left.exact.prevent="handleJoin(table)"
          >
            Сесть за стол
          </button>
          <button
            type="button"
            class="da-btn"
            @click.left.exact.prevent="handleOpen(table)"
          >
            {{ table.seated ? 'К столу' : 'Смотреть' }}
          </button>
          <button
            v-if="table.canClose"
            type="button"
            class="da-btn da-btn--danger da-btn--small"
            :disabled="busy"
            title="Закрыть стол для всех"
            @click.left.exact.prevent="handleClose(table)"
          >
            {{ confirmingCloseId === table.id ? 'Да, закрыть' : 'Закрыть' }}
          </button>
          <button
            v-if="confirmingCloseId === table.id"
            type="button"
            class="da-btn da-btn--ghost da-btn--small"
            @click.left.exact.prevent="handleCancelClose"
          >
            Отмена
          </button>
        </div>
      </article>
    </section>
  </div>
</template>

<style scoped>
  .da-lobby {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 18px;
    padding: 22px 26px;
  }

  @container da-root (max-width: 560px) {
    .da-lobby {
      padding: 14px;
    }

    .da-lobby__title {
      font-size: 24px;
    }
  }

  .da-lobby__hero {
    display: flex;
    flex-wrap: wrap;
    gap: 14px 20px;
    align-items: flex-end;
    justify-content: space-between;
  }

  .da-lobby__hero > div {
    flex: 1 1 320px;
    min-width: 0;
  }

  .da-lobby__title {
    margin: 6px 0 8px;
    font-size: 30px;
  }

  .da-lobby__intro {
    max-width: 640px;
    line-height: 1.6;
  }

  .da-lobby__tables {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .da-table-card {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
  }

  .da-table-card--mine {
    border-color: #c6a56c88;
  }

  .da-table-card__main {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .da-table-card__title {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    align-items: center;
    font-size: 15px;
  }

  .da-table-card__players {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .da-table-card__player {
    padding: 2px 8px;
    font-size: 11px;
    background: #ffffff0a;
    border-radius: 4px;
  }

  .da-table-card__actions {
    display: flex;
    flex-shrink: 0;
    gap: 8px;
    align-items: center;
  }
</style>
