<template>
  <!-- Design C · Shape sets the quilt: a Shape tab of its own picks the shape and how many blocks
       across; the layout grows to fill it. Edges snap to block lines (size in whole blocks, middle
       on a block corner or middle). Custom shapes (lines, arcs, curves) come from the Shape editor. -->
  <div class="column" style="gap: 8px">
    <q-tabs v-model="tab" dense no-caps align="left" class="text-grey-8" active-color="primary">
      <q-tab name="shape" icon="pentagon" label="Shape" />
      <q-tab name="design" icon="palette" label="Design" />
    </q-tabs>
    <template v-if="tab === 'shape'">
      <div class="about">
        <b>Shape sets the quilt.</b> Pick a shape and how many blocks across; the quilt's layout
        grows to cover it, repeating the design. Sizes are whole blocks, so the outline runs along
        block lines where it can. Then place it on the Design tab.
      </div>
      <div class="row items-center wrap" style="gap: 16px">
        <div>
          <div class="text-caption">Blocks across</div>
          <q-btn-group outline>
            <q-btn outline dense icon="remove" @click="across = Math.max(1, across - 1)" />
            <q-btn
              outline
              dense
              :label="`${across} × ${r(step)} = ${r(across * step)} ${demo.doc.units}`"
              no-caps
            />
            <q-btn outline dense icon="add" @click="across++" />
          </q-btn-group>
        </div>
        <q-select
          v-model="sides"
          dense
          outlined
          emit-value
          map-options
          :options="sideOptions"
          label="Polygon sides"
          style="min-width: 170px"
        />
        <div v-if="!canGrow(demo.quilt)" class="text-caption text-negative">
          This layout has no rows and columns to grow; the shape cuts it as it is.
        </div>
      </div>
      <div class="gallery">
        <q-card
          v-for="c in cards"
          :key="c.key"
          flat
          bordered
          class="card cursor-pointer"
          :class="{ on: c.key === pickedKey }"
          @click="pick(c)"
        >
          <ShapeStage
            :shape="c.shape"
            :doc="demo.doc"
            :quilt="gallery.quilt"
            :customs="customs"
            edge="trim"
            mode="view"
            mini
            height="150px"
          />
          <div class="text-caption q-pa-xs text-center">{{ c.label }}</div>
        </q-card>
      </div>
    </template>
    <template v-else>
      <div class="row items-center" style="gap: 12px">
        <div class="about col">
          Drag the shape to place it; its middle snaps to block corners and middles, and the square
          handle sizes it in whole blocks. The quilt grew to {{ grown.cols }} × {{ grown.rows }}.
        </div>
        <q-btn flat dense no-caps icon="arrow_back" label="Change shape" @click="tab = 'shape'" />
      </div>
      <ShapeStage
        v-model:shape="shape"
        :doc="demo.doc"
        :quilt="grown.quilt"
        :customs="customs"
        edge="snap"
        mode="shape"
        @stats="stats = $event"
      />
      <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DemoQuilt } from '@/dev/shapes/demos';
import { canGrow, grow } from '@/dev/shapes/grow';
import { generateFor } from '@/model/layout/slots';
import type { Quilt } from '@/model/schema/quilt';
import {
  POLYGON_NAMES,
  blockStep,
  cuts,
  measure,
  outline,
  startShape,
  type CustomShape,
  type QuiltShape,
  type ShapeKind,
} from '@/dev/shapes/shape';
import ShapeStage, { type StageStats } from './ShapeStage.vue';
import StatsLine from './StatsLine.vue';

const props = defineProps<{ demo: DemoQuilt; customs: CustomShape[] }>();
const tab = ref<'shape' | 'design'>('shape');
const g0 = generateFor(props.demo.quilt);
const step = blockStep(cuts(g0.slots, []));
const start = startShape(g0.bounds);
const across = ref(Math.max(2, Math.round(start.size / step)));
const sides = ref(6);
const sideOptions = Array.from({ length: 10 }, (_, i) => ({
  value: i + 3,
  label: `${i + 3} · ${POLYGON_NAMES[i + 3]}`,
}));
const r = (v: number) => Math.round(v * 10) / 10;

interface Card {
  key: string;
  label: string;
  shape: QuiltShape;
}
// The gallery cuts the quilt grown to the chosen size, as the Design tab will.
const gallery = computed(() => grow(props.demo.quilt, across.value * step, across.value * step));
const base = computed(() => ({
  ...start,
  size: across.value * step,
  center: gallery.value.middle,
}));
const cards = computed<Card[]>(() => {
  const k = (kind: ShapeKind, label: string, extra: Partial<QuiltShape> = {}): Card => ({
    key: kind + (extra.custom ?? ''),
    label,
    shape: { ...base.value, kind, sides: sides.value, ...extra },
  });
  return [
    k('circle', 'Circle'),
    k('diamond45', '45° diamond'),
    k('diamond60', '60° diamond'),
    k('regular', POLYGON_NAMES[sides.value]!),
    ...props.customs.map((c) => k('custom', c.name, { custom: c.id })),
  ];
});
const pickedKey = ref('circle');
const shape = ref<QuiltShape>({ ...start, size: across.value * step });

function pick(c: Card) {
  pickedKey.value = c.key;
  shape.value = { ...c.shape };
  tab.value = 'design';
}
watch([across, sides], () => {
  const c = cards.value.find((x) => x.key === pickedKey.value);
  if (c) shape.value = { ...c.shape, center: shape.value.center };
});

// The grown quilt, made again only when its rows and columns change.
const cache = new Map<
  string,
  { quilt: Quilt; cols: number; rows: number; middle: [number, number] }
>();
const grown = computed(() => {
  const m = measure(outline({ ...shape.value, center: [0, 0] }, props.customs));
  const r0 = grow(props.demo.quilt, m.width, m.height);
  const L = r0.quilt.layout as { cols?: number; rows?: number };
  const key = `${L.cols}x${L.rows}`;
  if (!cache.has(key))
    cache.set(key, { quilt: r0.quilt, cols: L.cols ?? 0, rows: L.rows ?? 0, middle: r0.middle });
  return cache.get(key)!;
});
// A new size centers the shape on the grown quilt.
watch(
  () => grown.value,
  (g) => (shape.value = { ...shape.value, center: g.middle }),
);
const stats = ref<StageStats>();
</script>

<style scoped>
.gallery {
  display: grid;
  align-items: start;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 12px;
}
.card.on {
  outline: 2px solid var(--q-primary);
}
.about {
  max-width: 900px;
  font-size: 13px;
}
</style>
