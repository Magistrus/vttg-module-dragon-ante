<script setup lang="ts">
  /**
   * Окно поверх стола с картами: одна карта крупно или набор открытых карт.
   */

  import CardFace from './CardFace.vue';

  const props = defineProps<{
    /** Заголовок окна */
    title: string;
    /** Пояснение под заголовком */
    note?: string;
    /** Карты */
    cardIds: string[];
  }>();

  const emit = defineEmits<{
    /** Закрыть окно */
    close: [];
    /** Показать карту крупно */
    inspect: [cardId: string];
  }>();

  /** Закрывает окно. */
  function handleClose(): void {
    emit('close');
  }

  /**
   * Показывает карту из набора крупно.
   *
   * @param cardId - ID карты
   */
  function handleInspect(cardId: string): void {
    if (props.cardIds.length > 1) {
      emit('inspect', cardId);
    }
  }
</script>

<template>
  <div
    class="da-overlay"
    @click.self="handleClose"
  >
    <section
      class="da-overlay__panel da-card-overlay"
      role="dialog"
      aria-modal="true"
      :aria-label="props.title"
    >
      <header class="da-overlay__header">
        <div>
          <h2 class="da-heading da-card-overlay__title">
            {{ props.title }}
          </h2>
          <p
            v-if="props.note"
            class="da-muted"
          >
            {{ props.note }}
          </p>
        </div>
        <button
          type="button"
          class="da-btn da-btn--ghost"
          aria-label="Закрыть"
          @click.left.exact.prevent="handleClose"
        >
          ✕
        </button>
      </header>
      <div class="da-card-row da-card-overlay__cards">
        <CardFace
          v-for="(cardId, index) in props.cardIds"
          :key="cardId + index"
          :card-id="cardId"
          :size="props.cardIds.length === 1 ? 'large' : 'normal'"
          @select="handleInspect"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
  .da-card-overlay {
    width: auto;
    max-width: min(880px, 100%);
  }

  .da-card-overlay__title {
    font-size: 20px;
  }

  .da-card-overlay__cards {
    justify-content: center;
  }
</style>
