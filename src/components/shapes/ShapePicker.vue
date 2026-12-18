<template>
  <!-- Shape kind, sides and custom shape: chips in a row (Design A), or a column of fields. -->
  <div :class="column ? 'column' : 'row items-center wrap'" style="gap: 8px">
    <q-btn-toggle
      v-if="!column"
      :model-value="shape.kind"
      no-caps
      dense
      unelevated
      toggle-color="primary"
      :options="kinds"
      @update:model-value="kind"
    />
    <q-select
      v-else
      :model-value="shape.kind"
      dense
      outlined
      emit-value
      map-options
      :options="kinds"
      label="Shape"
      @update:model-value="kind"
    />
    <q-select
      v-if="shape.kind === 'regular' || shape.kind === 'irregular'"
      :model-value="shape.sides"
      dense
      outlined
      emit-value
      map-options
      :options="sideOptions"
      label="Sides"
      style="min-width: 150px"
      @update:model-value="sides"
    />
    <q-select
      v-if="shape.kind === 'custom'"
      :model-value="shape.custom"
      dense
      outlined
      emit-value
      map-options
      :options="customs.map((c) => ({ value: c.id, label: c.name }))"
      label="Custom shape"
      style="min-width: 180px"
      :hint="customs.length ? undefined : 'Draw one in the Shape editor tab'"
      @update:model-value="(v) => emit('update:shape', { ...shape, custom: v })"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  POLYGON_NAMES,
  SHAPE_KINDS,
  regularCorners,
  type CustomShape,
  type QuiltShape,
  type ShapeKind,
} from '@/dev/shapes/shape';

const props = defineProps<{ shape: QuiltShape; customs: CustomShape[]; column?: boolean }>();
const emit = defineEmits<{ 'update:shape': [s: QuiltShape] }>();

const kinds = SHAPE_KINDS.map((k) => ({ value: k.kind, label: k.label }));
const sideOptions = Array.from({ length: 10 }, (_, i) => ({
  value: i + 3,
  label: `${i + 3} · ${POLYGON_NAMES[i + 3]}`,
}));
const customs = computed(() => props.customs);

function kind(k: ShapeKind) {
  const s = props.shape;
  emit('update:shape', {
    ...s,
    kind: k,
    corners: k === 'irregular' ? regularCorners(s.sides) : s.corners,
    custom: k === 'custom' ? (s.custom ?? props.customs[0]?.id) : s.custom,
  });
}
function sides(n: number) {
  const s = props.shape;
  emit('update:shape', { ...s, sides: n, corners: regularCorners(n) });
}
</script>
