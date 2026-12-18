<script setup lang="ts">
  /**
   * Кнопка игры в левом тулбаре сцены. Доступна всем участникам: за стол
   * садятся и игроки, и мастер.
   *
   * Иконки хоста модулю недоступны, поэтому кнопка нарисована своим CSS и
   * inline-SVG.
   */

  const emit = defineEmits<{
    /** Участник нажал кнопку */
    open: [];
  }>();

  /** Обрабатывает клик по кнопке. */
  function handleClick(): void {
    emit('open');
  }
</script>

<template>
  <button
    class="da-toolbar-button"
    type="button"
    title="Ставка трёх драконов"
    aria-label="Ставка трёх драконов"
    @click.left.exact.prevent="handleClick"
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M3.604 7.197l7.138 -3.109a.96 .96 0 0 1 1.27 .527l4.924 11.902a1 1 0 0 1 -.514 1.304l-7.137 3.109a.96 .96 0 0 1 -1.271 -.527l-4.924 -11.903a1 1 0 0 1 .514 -1.304z" />
      <path d="M15 4h1a1 1 0 0 1 1 1v3.5" />
      <path d="M20 6c.264 .112 .52 .217 .768 .315a1 1 0 0 1 .53 1.311l-2.298 5.374" />
    </svg>
  </button>
</template>

<style scoped>
  .da-toolbar-button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    color: var(--ui-text-muted, #a1a1aa);
    cursor: pointer;
    background: transparent;
    border: none;
    border-radius: 8px;
    transition: background-color 0.15s ease, color 0.15s ease;
  }

  .da-toolbar-button:hover {
    color: var(--ui-text, #e5e7eb);
    background-color: var(--ui-bg-elevated, rgb(255 255 255 / 8%));
  }

  .da-toolbar-button svg {
    width: 20px;
    height: 20px;
  }
</style>
