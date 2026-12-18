<script setup lang="ts">
  /**
   * История стола (свежие записи сверху) и реплики за столом.
   */

  import { computed, ref } from 'vue';

  import { displayName } from '../cardView';

  const props = defineProps<{
    /** Записи истории, старые первыми */
    entries: string[];
    /** Игроки и выбывшие для подписи */
    eliminatedNames: string[];
    /** Можно писать за столом */
    canChat: boolean;
    /** Идёт действие */
    busy: boolean;
  }>();

  const emit = defineEmits<{
    /** Отправить реплику */
    send: [message: string];
  }>();

  /** Предел длины реплики (как на сервере) */
  const MESSAGE_LIMIT = 240;

  const message = ref('');

  const reversed = computed(() => [...props.entries].reverse());

  /** Отправляет реплику. */
  function handleSubmit(): void {
    const text = message.value.trim();

    if (!text) {
      return;
    }

    emit('send', text);
    message.value = '';
  }
</script>

<template>
  <aside class="da-log">
    <h3 class="da-kicker da-log__title">
      История стола
    </h3>
    <p
      v-if="props.eliminatedNames.length"
      class="da-log__out"
    >
      Выбыли: {{ props.eliminatedNames.map(displayName).join(', ') }}
    </p>
    <ol class="da-log__entries da-scroll">
      <li
        v-for="(entry, index) in reversed"
        :key="props.entries.length - index"
      >
        {{ entry }}
      </li>
    </ol>
    <form
      v-if="props.canChat"
      class="da-log__chat"
      @submit.prevent="handleSubmit"
    >
      <input
        v-model="message"
        class="da-input"
        :maxlength="MESSAGE_LIMIT"
        placeholder="Слово за столом…"
        aria-label="Реплика за столом"
      >
      <button
        type="submit"
        class="da-btn da-btn--small"
        :disabled="props.busy || !message.trim()"
      >
        ➤
      </button>
    </form>
  </aside>
</template>

<style scoped>
  .da-log {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
    padding: 12px;
    background: #0f1a18;
    border-left: 1px solid #2a3732;
  }

  .da-log__out {
    font-size: 11px;
    color: var(--da-danger);
  }

  .da-log__entries {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 7px;
    padding: 0;
    margin: 0;
    list-style: none;
  }

  .da-log__entries li {
    padding-left: 10px;
    font-size: 11.5px;
    line-height: 1.45;
    color: #c4c9bd;
    border-left: 2px solid #3b4a43;
  }

  .da-log__entries li:first-child {
    color: var(--da-cream);
    border-left-color: var(--da-gold);
  }

  .da-log__chat {
    display: flex;
    gap: 6px;
  }

  .da-log__chat .da-input {
    flex: 1;
    min-width: 0;
  }
</style>
