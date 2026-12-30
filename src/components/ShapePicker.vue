<template>
  <!-- Quilt shape cards (spec 055, from the prototype's Shape wizard): each is this layout cut by
       the shape, fitted to it. Inline in the new quilt wizard; in the Layout tab's Change shape
       dialog. -->
  <div class="column" style="gap: 8px">
    <q-select
      :model-value="sides"
      dense
      outlined
      emit-value
      map-options
      :options="sideOptions"
      label="Polygon sides"
      style="max-width: 220px"
      @update:model-value="(v: number) => (sides = v)"
    />
    <div class="cards" role="radiogroup" aria-label="Quilt shape">
      <button
        v-for="c in cards"
        :key="c.kind"
        type="button"
        role="radio"
        class="card"
        :class="{ on: c.kind === modelValue?.kind }"
        :aria-checked="c.kind === modelValue?.kind"
        @click="emit('pick', c.kind, sides)"
      >
        <svg v-if="c.picture" :viewBox="c.picture.box" class="art">
          <path
            v-for="(p, i) in c.picture.paths"
            :key="i"
            :d="p.d"
            :class="p.kind"
            vector-effect="non-scaling-stroke"
          />
          <path
            v-if="c.picture.edge"
            class="edge"
            :d="c.picture.edge"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <div class="text-caption">{{ c.label }}</div>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Units } from '@/model/schema/project';
import type { Layout, QuiltShape, QuiltShapeKind } from '@/model/schema/quilt';
import { POLYGON_NAMES, SHAPE_KINDS, newShape, shapeName } from '@/model/shape/shape';
import { picture } from '@/render/layout-samples';

const props = defineProps<{
  layout: Layout;
  /** The shape now (its size and place are used for the pictures). */
  modelValue: QuiltShape | undefined;
  units: Units;
  /** Where a new shape goes, when there's none yet. */
  at: [number, number];
  size: number;
}>();
const emit = defineEmits<{ pick: [kind: QuiltShapeKind, sides: number] }>();

const sides = ref(props.modelValue?.sides ?? 6);
const sideOptions = Array.from({ length: 10 }, (_, i) => ({
  value: i + 3,
  label: `${i + 3} · ${POLYGON_NAMES[i + 3]}`,
}));
// Pictured upright, as drawn (the card is the shape, not its way up).
const cards = computed(() =>
  SHAPE_KINDS.map((kind) => {
    const s = newShape(kind, {
      size: props.modelValue?.size ?? props.size,
      sides: sides.value,
      units: props.units,
      at: props.modelValue?.at ?? props.at,
    });
    return { kind, label: shapeName(s), picture: picture(props.layout, [], s) };
  }),
);
</script>

<style scoped>
.cards {
  display: grid;
  align-items: start;
  align-content: start;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 8px;
}
.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.card.on {
  outline: 2px solid var(--q-primary);
}
.art {
  width: 100%;
  height: 96px;
}
.art path {
  fill: rgba(128, 128, 128, 0.12);
  stroke: rgba(128, 128, 128, 0.7);
  stroke-width: 0.6;
}
.art path.sash,
.art path.cs {
  fill: rgba(128, 128, 128, 0.3);
}
.art path.edge {
  fill: none;
  stroke: var(--q-primary);
  stroke-width: 1.5;
}
</style>
