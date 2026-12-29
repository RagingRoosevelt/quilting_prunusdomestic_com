<template>
  <div class="text-caption stats">
    <span
      ><b>{{ f(stats.width) }} × {{ f(stats.height) }}</b> {{ units }}</span
    >
    <span>binding {{ f(stats.around) }} {{ units }}</span>
    <template v-if="whole">
      <!-- Whole blocks trimmed straight: every block the shape touches is made, some trimmed. -->
      <span>{{ stats.whole + stats.cut }} blocks to make</span>
      <span>{{ stats.cut }} trimmed at the edge</span>
    </template>
    <template v-else>
      <span>{{ stats.whole }} whole blocks</span>
      <span>{{ stats.cut }} cut</span>
      <span>{{ stats.away }} cut away</span>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { StageStats } from './ShapeStage.vue';
defineProps<{
  stats: StageStats;
  units: string;
  /** Whole blocks trimmed straight at the outline (the Shape wizard). */
  whole?: boolean;
}>();
const f = (v: number) => (Math.round(v * 10) / 10).toString();
</script>

<style scoped>
.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  opacity: 0.85;
}
</style>
