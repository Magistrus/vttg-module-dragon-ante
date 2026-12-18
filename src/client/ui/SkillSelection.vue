<script setup lang="ts">
  /**
   * Выбор спецспособности на всю партию.
   */

  import type { TableAction, VisibleGame } from '../../shared/protocol';

  import { computed, ref } from 'vue';

  import { playerSkills, skillById } from '../../engine/player-skills';
  import { displayName } from '../cardView';

  const props = defineProps<{
    /** Стол */
    game: VisibleGame;
    /** ID вошедшего участника */
    me: string;
    /** Идёт действие */
    busy: boolean;
  }>();

  const emit = defineEmits<{
    /** Действие за столом */
    act: [action: TableAction];
  }>();

  const draft = ref('');

  const ownSeat = computed(() => props.game.players.find((seat) => seat.id === props.me));

  const chosen = computed(() => (ownSeat.value?.skill ? skillById(ownSeat.value.skill) : undefined));

  const readyCount = computed(() => props.game.players.filter((seat) => seat.skill).length);

  /**
   * Отмечает способность.
   *
   * @param skillId - ID способности
   */
  function handleDraft(skillId: string): void {
    draft.value = skillId;
  }

  /** Подтверждает выбор. */
  function handleConfirm(): void {
    emit('act', { type: 'selectSkill', skill: draft.value });
  }
</script>

<template>
  <section class="da-skills da-scroll">
    <header>
      <span class="da-kicker">Спецспособности · {{ readyCount }}/{{ props.game.players.length }}</span>
      <h2 class="da-heading da-skills__title">
        {{ chosen ? 'Ваша спецспособность выбрана' : ownSeat ? 'Выберите спецспособность' : 'Игроки выбирают спецспособности' }}
      </h2>
      <p class="da-muted">
        Одна из восьми на всю партию. Изменить выбор после подтверждения нельзя.
      </p>
    </header>

    <div
      v-if="chosen"
      class="da-skills__chosen da-panel"
    >
      <b>{{ chosen.name }}</b>
      <small class="da-muted">{{ chosen.kind }}</small>
      <p>{{ chosen.text }}</p>
    </div>

    <template v-else-if="ownSeat">
      <div
        class="da-skills__grid"
        role="radiogroup"
        aria-label="Спецспособности"
      >
        <button
          v-for="skill in playerSkills"
          :key="skill.id"
          type="button"
          role="radio"
          class="da-skills__option"
          :class="{ 'da-skills__option--chosen': draft === skill.id }"
          :aria-checked="draft === skill.id"
          @click.left.exact.prevent="handleDraft(skill.id)"
        >
          <b>{{ skill.name }}</b>
          <small>{{ skill.kind }}</small>
          <span>{{ skill.text }}</span>
        </button>
      </div>
      <button
        type="button"
        class="da-btn da-btn--primary da-skills__confirm"
        :disabled="props.busy || !draft"
        @click.left.exact.prevent="handleConfirm"
      >
        Выбрать «{{ skillById(draft)?.name ?? 'способность' }}»
      </button>
    </template>

    <div class="da-skills__roster">
      <span
        v-for="seat in props.game.players"
        :key="seat.id"
        class="da-badge"
      >{{ displayName(seat.name) }}: {{ seat.skill ? (seat.id === props.me ? skillById(seat.skill)?.name : 'выбрано') : 'выбирает…' }}</span>
    </div>
  </section>
</template>

<style scoped>
  .da-skills {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 14px;
    padding: 18px 22px;
  }

  .da-skills__title {
    margin: 4px 0 6px;
    font-size: 22px;
  }

  .da-skills__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 10px;
  }

  .da-skills__option {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 11px 12px;
    font: inherit;
    color: var(--da-cream);
    text-align: left;
    cursor: pointer;
    background: #14211e;
    border: 1px solid #52604d60;
    border-radius: 7px;
  }

  .da-skills__option small {
    font-size: 10px;
    color: #c9b37f;
  }

  .da-skills__option span {
    font-size: 11.5px;
    line-height: 1.45;
    color: #c4c9bd;
  }

  .da-skills__option--chosen {
    background: #c7a3631a;
    border-color: var(--da-gold);
  }

  .da-skills__confirm {
    align-self: flex-start;
  }

  .da-skills__chosen {
    display: flex;
    flex-direction: column;
    gap: 5px;
    max-width: 560px;
    padding: 14px;
  }

  .da-skills__roster {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
</style>
