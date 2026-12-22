<template>
  <!-- A block's colorings to choose from (in a menu): the tray's coloring count and the quilt
       editor's Switch coloring tool. -->
  <div class="row q-pa-sm" style="gap: 6px; max-width: 320px">
    <button
      v-for="(c, i) in colorings"
      :key="c.id"
      v-close-popup
      class="choice"
      :class="{ active: active === c.id }"
      :title="c.name ?? `Coloring ${i + 1}`"
      @click="emit('pick', c.id)"
    >
      <img :src="thumb(c.id)" :alt="c.name ?? ''" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { useQuasar } from 'quasar';
import { blockThumbnail } from '@/render/thumbnail';
import type { Block } from '@/model/schema/block';
import type { Coloring } from '@/model/schema/coloring';
import { useLibraryStore } from '@/stores/library';
import { useProjectStore } from '@/stores/project';

const props = defineProps<{
  block: Block;
  colorings: readonly Coloring[];
  active?: string | undefined;
}>();
const emit = defineEmits<{ pick: [coloringId: string] }>();
const $q = useQuasar();
const project = useProjectStore();
const library = useLibraryStore();
const thumb = (id: string) =>
  project.doc
    ? blockThumbnail(project.doc, props.block, 96, $q.dark.isActive, id, library.items.colors)
    : '';
</script>

<style scoped>
.choice {
  flex: none;
  border: 2px solid transparent;
  border-radius: 6px;
  padding: 0;
  cursor: pointer;
  background: none;
}
.choice img {
  display: block;
  width: 56px;
  height: 56px;
}
.active {
  border-color: var(--q-primary);
  box-shadow: 0 0 0 2px var(--q-primary);
}
</style>
