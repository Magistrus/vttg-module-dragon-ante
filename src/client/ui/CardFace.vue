<script setup lang="ts">
  /**
   * Лицевая сторона карты: сила, иллюстрация, название и способность.
   * Маленький размер показывает только силу, иллюстрацию и название.
   */

  import type { ActivationPreview } from '../../engine/card-activation';

  import { computed } from 'vue';

  import { cardById } from '../../engine/cards';
  import { cardAccent, cardArtUrl, cardCaption, KIND_LABELS } from '../cardView';

  const props = withDefaults(
    defineProps<{
      /** ID карты */
      cardId: string;
      /** Размер карты */
      size?: 'large' | 'normal' | 'small';
      /** Карта выбрана */
      selected?: boolean;
      /** Сработает ли способность, если сыграть карту сейчас */
      activation?: ActivationPreview | null;
    }>(),
    { size: 'normal', selected: false, activation: null },
  );

  const emit = defineEmits<{
    /** Нажатие на карту */
    select: [cardId: string];
  }>();

  const card = computed(() => cardById(props.cardId));

  const accentStyle = computed(() => ({ '--da-card-accent': cardAccent(card.value) }));

  const label = computed(
    () => `${card.value.name}, сила ${card.value.strength}${props.activation ? `, ${props.activation.label}` : ''}`,
  );

  /** Сообщает о нажатии на карту. */
  function handleClick(): void {
    emit('select', props.cardId);
  }
</script>

<template>
  <button
    type="button"
    class="da-card"
    :class="[`da-card--${props.size}`, `da-card--${card.kind}`, { 'da-card--selected': props.selected }]"
    :style="accentStyle"
    :aria-label="label"
    :title="props.size === 'small' ? `${card.name} (${card.strength}): ${card.text}` : undefined"
    @click.left.exact.prevent="handleClick"
  >
    <span class="da-card__strength">{{ card.strength }}</span>
    <span class="da-card__caption">{{ cardCaption(card) }}</span>
    <img
      class="da-card__art"
      :src="cardArtUrl(card)"
      alt=""
      loading="lazy"
      draggable="false"
    >
    <span class="da-card__name">{{ card.name }}</span>
    <span
      v-if="props.size !== 'small'"
      class="da-card__kind"
    >{{ KIND_LABELS[card.kind] }}</span>
    <span
      v-if="props.size !== 'small'"
      class="da-card__text"
    >{{ props.size === 'large' ? (card.details ?? card.text) : card.text }}</span>
    <span
      v-if="props.activation"
      class="da-card__activation"
      :class="props.activation.triggers ? 'da-card__activation--on' : 'da-card__activation--off'"
    >{{ props.activation.shortLabel ?? (props.activation.triggers ? 'Сработает' : 'Не сработает') }}</span>
  </button>
</template>

<style scoped>
  .da-card {
    position: relative;
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    align-items: stretch;
    width: 140px;
    height: 236px;
    padding: 0;
    overflow: hidden;
    font-family: Georgia, 'Times New Roman', serif;
    color: #2b2a22;
    text-align: center;
    cursor: pointer;
    background: #f3efdf;
    border: 1px solid #b2a27a;
    border-top: 5px solid var(--da-card-accent);
    border-radius: 9px;
    box-shadow: inset 0 0 0 3px #f5f0df, inset 0 0 0 4px #c5b99288;
    transition: transform 0.15s ease, box-shadow 0.15s ease;
  }

  .da-card:hover {
    transform: translateY(-3px);
  }

  .da-card:focus-visible {
    outline: 2px solid #e0bd7e;
    outline-offset: 2px;
  }

  .da-card--selected {
    box-shadow: 0 0 0 3px #e0bd7e, 0 10px 22px #0008;
    transform: translateY(-8px);
  }

  .da-card__strength {
    position: absolute;
    top: -1px;
    left: -1px;
    z-index: 1;
    width: 34px;
    height: 38px;
    font-size: 22px;
    line-height: 36px;
    color: #f8f1dc;
    background: var(--da-card-accent);
    border-radius: 0 0 18px;
    box-shadow: 1px 1px 0 #0003;
  }

  .da-card__caption {
    padding: 6px 8px 0 34px;
    font-family: system-ui, sans-serif;
    font-size: 8px;
    color: #7a6a48;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .da-card__art {
    display: block;
    width: 100%;
    height: 92px;
    margin-top: 2px;
    object-fit: contain;
    pointer-events: none;
  }

  .da-card__name {
    padding: 2px 8px 0;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.15;
  }

  .da-card__kind {
    margin-top: 2px;
    font-family: system-ui, sans-serif;
    font-size: 9px;
    color: #77795e;
  }

  .da-card__text {
    flex: 1;
    min-height: 0;
    padding: 4px 9px 6px;
    overflow: hidden;
    font-family: system-ui, sans-serif;
    font-size: 9.5px;
    line-height: 1.3;
    color: #3f4035;
    white-space: pre-line;
    border-top: 1px solid #9d9b7844;
    margin: 4px 10px 0;
  }

  .da-card__activation {
    position: absolute;
    top: 6px;
    right: 6px;
    padding: 2px 6px;
    font-family: system-ui, sans-serif;
    font-size: 9px;
    font-weight: 600;
    border-radius: 999px;
  }

  .da-card__activation--on {
    color: #f4f9ea;
    background: #4f7d3a;
  }

  .da-card__activation--off {
    color: #fbefe9;
    background: #8a4a3c;
  }

  .da-card--small {
    width: 64px;
    height: 96px;
    border-top-width: 3px;
    border-radius: 6px;
  }

  .da-card--small .da-card__strength {
    width: 22px;
    height: 24px;
    font-size: 14px;
    line-height: 23px;
    border-radius: 0 0 10px;
  }

  .da-card--small .da-card__caption {
    display: none;
  }

  .da-card--small .da-card__art {
    height: 52px;
    margin-top: 16px;
  }

  .da-card--small .da-card__name {
    padding: 1px 3px;
    font-size: 8.5px;
  }

  .da-card--small .da-card__activation {
    display: none;
  }

  .da-card--large {
    width: 250px;
    height: auto;
    min-height: 400px;
    cursor: default;
  }

  .da-card--large:hover {
    transform: none;
  }

  .da-card--large .da-card__strength {
    width: 48px;
    height: 54px;
    font-size: 32px;
    line-height: 52px;
  }

  .da-card--large .da-card__caption {
    padding-left: 52px;
    font-size: 10px;
  }

  .da-card--large .da-card__art {
    height: 170px;
  }

  .da-card--large .da-card__name {
    font-size: 19px;
  }

  .da-card--large .da-card__kind {
    font-size: 11px;
  }

  .da-card--large .da-card__text {
    font-size: 12.5px;
    overflow: visible;
  }
</style>
