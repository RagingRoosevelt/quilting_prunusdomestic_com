<template>
  <!-- Design C · Shape sets the quilt: a Shape tab picks the shape, the block size and the shape's
       size (separately); on the Design tab the layout slides under the shape, its middle snapping
       to block corners and middles, and grows wherever the shape reaches past it. Borders follow
       straight-edged shapes. -->
  <div class="column" style="gap: 8px">
    <q-tabs v-model="tab" dense no-caps align="left" class="text-grey-8" active-color="primary">
      <q-tab name="shape" icon="pentagon" label="Shape" />
      <q-tab name="design" icon="palette" label="Design" />
    </q-tabs>
    <template v-if="tab === 'shape'">
      <div class="about">
        <b>Shape sets the quilt.</b> Pick the block size and the quilt's size, then a shape; the
        layout grows to lie under it, repeating the design. Then place it on the Design tab.
      </div>
      <div class="row no-wrap" style="gap: 16px">
        <div class="column" style="gap: 10px; width: 300px; flex: none">
          <SizesPanel v-model:block="block" v-model:size="size" :units="demo.doc.units" />
          <q-select
            v-model="sides"
            dense
            outlined
            emit-value
            map-options
            :options="sideOptions"
            label="Polygon sides"
          />
          <div v-if="!canGrow(demo.quilt)" class="text-caption text-negative">
            This layout has no rows and columns to grow; the shape cuts it as it is.
          </div>
        </div>
        <div class="gallery col">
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
              :shape="c.at.shape"
              :doc="demo.doc"
              :quilt="c.at.quilt"
              :customs="customs"
              mode="view"
              mini
              height="150px"
            />
            <div class="text-caption q-pa-xs text-center">{{ c.label }}</div>
          </q-card>
        </div>
      </div>
    </template>
    <template v-else>
      <div class="row no-wrap" style="gap: 16px">
        <div class="col column" style="gap: 6px">
          <div class="about">
            Drag the quilt under the shape: the shape's middle snaps to block corners and middles
            (hold Alt to place it anywhere). The layout grows wherever the shape reaches past it;
            now {{ grownSize }}.
          </div>
          <ShapeStage
            v-model:shape="placedShape"
            :doc="demo.doc"
            :quilt="at.quilt"
            :customs="customs"
            :borders="borders"
            mode="layout"
            @stats="stats = $event"
          />
          <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" />
        </div>
        <div class="column" style="gap: 12px; width: 300px; flex: none">
          <q-btn
            flat
            dense
            no-caps
            icon="arrow_back"
            label="Change shape or sizes"
            class="self-start"
            @click="tab = 'shape'"
          />
          <div>
            <div class="text-caption">Turn {{ Math.round(shape.turn) }}°</div>
            <q-slider
              :model-value="shape.turn"
              :min="0"
              :max="345"
              :step="15"
              markers
              dense
              @update:model-value="(v) => (shape = { ...shape, turn: v ?? 0 })"
            />
          </div>
          <BorderPanel
            v-model="borders"
            :straight="straight"
            :wide="stats?.borders === 'wide'"
            :units="demo.doc.units"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DemoQuilt } from '@/dev/shapes/demos';
import { canGrow } from '@/dev/shapes/grow';
import { middleOf, placed } from '@/dev/shapes/placed';
import {
  POLYGON_NAMES,
  isStraight,
  outline,
  startShape,
  type CustomShape,
  type QuiltShape,
  type ShapeBorder,
  type ShapeKind,
} from '@/dev/shapes/shape';
import { generateFor } from '@/model/layout/slots';
import type { Quilt } from '@/model/schema/quilt';
import BorderPanel from './BorderPanel.vue';
import ShapeStage, { type StageStats } from './ShapeStage.vue';
import SizesPanel from './SizesPanel.vue';
import StatsLine from './StatsLine.vue';
import { usePlacement } from './usePlacement';

const props = defineProps<{ demo: DemoQuilt; customs: CustomShape[] }>();
const tab = ref<'shape' | 'design'>('shape');
const start = startShape(generateFor(props.demo.quilt).bounds);
const shape = ref<QuiltShape>(start);
const { block, base, at } = usePlacement(props.demo, shape, () => props.customs);
shape.value = { ...start, center: middleOf(base.value) };
const size = computed({
  get: () => shape.value.size,
  set: (v: number) => (shape.value = { ...shape.value, size: v }),
});
// The stage edits the placed shape; its middle may be moved by whole copies of the quilt.
const placedShape = computed({
  get: () => at.value.shape,
  set: (s: QuiltShape) => (shape.value = s),
});
const borders = ref<ShapeBorder[]>([]);
const straight = computed(() => isStraight(outline(shape.value, props.customs)));
const stats = ref<StageStats>();
const grownSize = computed(() => {
  const l = at.value.quilt.layout as { cols?: number; rows?: number };
  return l.cols ? `${l.cols} × ${l.rows} spaces` : 'as it is';
});

const sides = ref(6);
const sideOptions = Array.from({ length: 10 }, (_, i) => ({
  value: i + 3,
  label: `${i + 3} · ${POLYGON_NAMES[i + 3]}`,
}));
interface Card {
  key: string;
  label: string;
  shape: QuiltShape;
  at: { quilt: Quilt; shape: QuiltShape };
}
let galleryCache = new Map<string, Quilt>();
watch(base, () => (galleryCache = new Map()));
const cards = computed<Card[]>(() => {
  const k = (kind: ShapeKind, label: string, extra: Partial<QuiltShape> = {}): Card => {
    const s: QuiltShape = {
      ...shape.value,
      center: middleOf(base.value),
      turn: 0,
      kind,
      sides: sides.value,
      ...extra,
    };
    return {
      key: kind + (extra.custom ?? ''),
      label,
      shape: s,
      at: placed(base.value, s, props.customs, galleryCache),
    };
  };
  return [
    k('circle', 'Circle'),
    k('diamond45', '45° diamond'),
    k('diamond60', '60° diamond'),
    k('regular', POLYGON_NAMES[sides.value]!),
    ...props.customs.map((c) => k('custom', c.name, { custom: c.id })),
  ];
});
const pickedKey = ref('circle');
function pick(c: Card) {
  pickedKey.value = c.key;
  shape.value = { ...c.shape };
  tab.value = 'design';
}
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
