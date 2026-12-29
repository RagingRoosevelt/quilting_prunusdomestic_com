<template>
  <!-- Borders for straight-edged shapes (owner, 2026-12-18): bands mitred at every corner, growing
       out from the shape, innermost first (owner, 2026-12-25: as borders around other layouts). -->
  <div class="column" style="gap: 8px">
    <div class="row items-center">
      <div class="text-subtitle2 col">Borders</div>
      <q-btn flat dense no-caps icon="add" label="Add border" :disable="!straight" @click="add" />
    </div>
    <div v-if="!straight" class="text-caption text-grey-7">
      Borders follow straight-edged shapes only (polygons, diamonds, and a hexagonal tree skirt's
      outside).
    </div>
    <div v-else-if="!modelValue.length" class="text-caption text-grey-7">
      No borders: the blocks run to the edge.
    </div>
    <div v-for="(b, i) in modelValue" :key="i" class="row items-center no-wrap" style="gap: 8px">
      <span class="text-caption" style="width: 54px">Border {{ i + 1 }}</span>
      <TintPicker
        :model-value="b.color"
        label="Border color"
        @update:model-value="(c) => set(i, { color: c })"
      />
      <q-input
        :model-value="b.width"
        type="number"
        dense
        outlined
        min="0.25"
        step="0.25"
        :suffix="units"
        style="width: 110px"
        @update:model-value="(v) => Number(v) > 0 && set(i, { width: Number(v) })"
      />
      <q-btn flat dense round icon="delete" aria-label="Remove border" @click="remove(i)" />
    </div>
    <div v-if="wide" class="text-caption text-negative">
      The borders are too wide for this shape's inward corners: make them narrower.
    </div>
    <div v-if="modelValue.length" class="text-caption text-grey-7">
      Corners are mitred. Borders grow out from the shape, border 1 next to the blocks: the finished
      quilt is the shape plus its borders.
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ShapeBorder } from '@/dev/shapes/shape';
import TintPicker from '@/components/TintPicker.vue';

const props = defineProps<{
  modelValue: ShapeBorder[];
  straight: boolean;
  wide: boolean;
  units: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [v: ShapeBorder[]] }>();
const COLORS = ['#1e3a5f', '#c62828', '#f5e6c8', '#2e7d32'];
const add = () =>
  emit('update:modelValue', [
    ...props.modelValue,
    {
      width: props.units === 'cm' ? 5 : 2,
      color: COLORS[props.modelValue.length % COLORS.length]!,
    },
  ]);
const set = (i: number, b: Partial<ShapeBorder>) =>
  emit(
    'update:modelValue',
    props.modelValue.map((x, j) => (j === i ? { ...x, ...b } : x)),
  );
const remove = (i: number) =>
  emit(
    'update:modelValue',
    props.modelValue.filter((_, j) => j !== i),
  );
</script>
