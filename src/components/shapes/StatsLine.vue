<template>
  <div class="text-caption stats">
    <span
      ><b>{{ f(stats.width) }} × {{ f(stats.height) }}</b> {{ units }}</span
    >
    <span>binding {{ f(stats.around) }} {{ units }}</span>
    <span>{{ stats.whole }} whole blocks</span>
    <span>{{ stats.cut }} cut</span>
    <span>{{ stats.away }} cut away</span>
  </div>
</template>

<script setup lang="ts">
import type { StageStats } from './ShapeStage.vue';
defineProps<{ stats: StageStats; units: string }>();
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
