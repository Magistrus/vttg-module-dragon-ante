<script setup lang="ts">
  /**
   * Окно игры: таверна со столами мира или открытый стол.
   */

  import type { DragonAnteClient } from '../rpcClient';

  import { onMounted, onUnmounted } from 'vue';

  import { activeTableId, isWindowOpen } from '../session';
  import GameTable from './GameTable.vue';
  import TablesLobby from './TablesLobby.vue';

  const props = defineProps<{
    /** Клиент серверной части */
    client: DragonAnteClient;
  }>();

  onMounted(() => {
    isWindowOpen.value = true;
  });

  onUnmounted(() => {
    isWindowOpen.value = false;
  });

  /**
   * Открывает стол.
   *
   * @param tableId - код стола
   */
  function handleOpen(tableId: string): void {
    activeTableId.value = tableId;
  }

  /** Возвращает в таверну. */
  function handleLeave(): void {
    activeTableId.value = null;
  }
</script>

<template>
  <div class="da-root">
    <GameTable
      v-if="activeTableId"
      :key="activeTableId"
      :client="props.client"
      :table-id="activeTableId"
      @leave="handleLeave"
    />
    <TablesLobby
      v-else
      :client="props.client"
      @open="handleOpen"
    />
  </div>
</template>
