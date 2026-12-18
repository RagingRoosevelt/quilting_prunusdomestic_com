<template>
  <!-- Design D · Shape wizard: step by step. 1 pick a shape (pictures of this quilt cut by each),
       2 size and turn (sizes by use, a slider; irregular polygons by their sides' lengths and
       angles), 3 place it and compare the three edge treatments side by side. -->
  <q-stepper
    v-model="step"
    flat
    bordered
    animated
    header-nav
    active-color="primary"
    done-color="positive"
  >
    <q-step :name="1" title="Shape" icon="category" :done="step > 1">
      <div class="row items-center q-mb-sm" style="gap: 12px">
        <div class="about col">
          Which shape should the quilt be? Each picture is this quilt cut by it.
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
            :shape="c.at.shape"
            :doc="demo.doc"
            :quilt="c.at.quilt"
            :customs="customs"
            mode="view"
            mini
            height="140px"
          />
          <div class="text-caption q-pa-xs text-center">{{ c.label }}</div>
        </q-card>
      </div>
    </q-step>

    <q-step :name="2" title="Size and turn" icon="straighten" :done="step > 2">
      <div class="row no-wrap" style="gap: 16px">
        <div class="column" style="gap: 10px; width: 320px; flex: none">
          <SizesPanel v-model:block="block" v-model:size="size" :units="demo.doc.units" />
          <div class="text-caption">Turn {{ r(shape.turn) }}°</div>
          <q-slider
            :model-value="shape.turn"
            :min="0"
            :max="359"
            :step="1"
            :markers="15"
            dense
            @update:model-value="(v) => (shape = { ...shape, turn: v ?? 0 })"
          />
          <template v-if="shape.kind === 'irregular'">
            <div class="text-subtitle2">Sides and corners</div>
            <CornerTable v-model:shape="shape" :units="demo.doc.units" />
          </template>
        </div>
        <div class="col">
          <ShapeStage
            :shape="at.shape"
            :doc="demo.doc"
            :quilt="at.quilt"
            :customs="customs"
            mode="view"
            height="460px"
            @stats="stats = $event"
          />
          <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" />
        </div>
      </div>
    </q-step>

    <q-step :name="3" title="Place and edges" icon="open_with" :done="step > 3">
      <div class="about q-mb-sm">
        Drag the quilt under the shape: its middle snaps to block corners and middles (Alt:
        anywhere), and the layout grows wherever the shape reaches past it. Below, the same place
        with each way of finishing the edge: pick one.
      </div>
      <ShapeStage
        v-model:shape="placedShape"
        :doc="demo.doc"
        :quilt="at.quilt"
        :customs="customs"
        :edge="edge"
        mode="layout"
        height="420px"
        @stats="stats = $event"
      />
      <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" />
      <div class="edges q-mt-sm">
        <q-card
          v-for="e in EDGES"
          :key="e.value"
          flat
          bordered
          class="card cursor-pointer"
          :class="{ on: e.value === edge }"
          @click="edge = e.value"
        >
          <ShapeStage
            :shape="at.shape"
            :doc="demo.doc"
            :quilt="at.quilt"
            :customs="customs"
            :edge="e.value"
            mode="view"
            mini
            height="150px"
          />
          <div class="q-pa-xs">
            <div class="text-caption text-weight-medium">{{ e.label }}</div>
            <div class="text-caption text-grey-7">{{ e.about }}</div>
          </div>
        </q-card>
      </div>
    </q-step>

    <q-step :name="4" title="Borders" icon="crop_square">
      <div class="row no-wrap" style="gap: 16px">
        <div style="width: 320px; flex: none">
          <BorderPanel
            v-model="borders"
            :straight="straight"
            :wide="stats?.borders === 'wide'"
            :units="demo.doc.units"
          />
        </div>
        <div class="col">
          <ShapeStage
            :shape="at.shape"
            :doc="demo.doc"
            :quilt="at.quilt"
            :customs="customs"
            :edge="edge"
            :borders="borders"
            mode="view"
            height="460px"
            @stats="stats = $event"
          />
          <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" />
        </div>
      </div>
    </q-step>

    <template #navigation>
      <q-stepper-navigation class="row" style="gap: 8px">
        <q-btn v-if="step > 1" flat no-caps label="Back" @click="step--" />
        <q-btn v-if="step < 4" color="primary" unelevated no-caps label="Next" @click="step++" />
        <q-btn v-else color="primary" unelevated no-caps label="Done" @click="step = 1" />
      </q-stepper-navigation>
    </template>
  </q-stepper>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DemoQuilt } from '@/dev/shapes/demos';
import { generateFor } from '@/model/layout/slots';
import {
  POLYGON_NAMES,
  isStraight,
  outline,
  regularCorners,
  startShape,
  type CustomShape,
  type QuiltShape,
  type ShapeBorder,
  type ShapeKind,
} from '@/dev/shapes/shape';
import ShapeStage, { type Edge, type StageStats } from './ShapeStage.vue';
import BorderPanel from './BorderPanel.vue';
import SizesPanel from './SizesPanel.vue';
import { usePlacement } from './usePlacement';
import { middleOf, placed } from '@/dev/shapes/placed';
import type { Quilt } from '@/model/schema/quilt';
import CornerTable from './CornerTable.vue';
import StatsLine from './StatsLine.vue';

const props = defineProps<{ demo: DemoQuilt; customs: CustomShape[] }>();
const step = ref(1);
const g = generateFor(props.demo.quilt);
const start = startShape(g.bounds);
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
const sides = ref(6);
const edge = ref<Edge>('trim');
const stats = ref<StageStats>();
const r = (v: number) => Math.round(v * 10) / 10;
const sideOptions = Array.from({ length: 10 }, (_, i) => ({
  value: i + 3,
  label: `${i + 3} · ${POLYGON_NAMES[i + 3]}`,
}));
const EDGES: { value: Edge; label: string; about: string }[] = [
  {
    value: 'trim',
    label: 'Trim exactly',
    about: 'Blocks cut at the outline; edge pieces get templates.',
  },
  {
    value: 'whole',
    label: 'Whole blocks',
    about: 'Blocks mostly inside kept whole; a stepped edge.',
  },
];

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
    k('regular', `Regular ${POLYGON_NAMES[sides.value]!.toLowerCase()}`),
    k('irregular', `Irregular, ${sides.value} sides`, { corners: regularCorners(sides.value) }),
    ...props.customs.map((c) => k('custom', c.name, { custom: c.id, size: c.drawn })),
  ];
});
const pickedKey = ref('circle');
function pick(c: Card) {
  pickedKey.value = c.key;
  shape.value = { ...c.shape, size: c.shape.kind === 'custom' ? c.shape.size : shape.value.size };
  step.value = 2;
}
</script>

<style scoped>
.gallery {
  display: grid;
  align-items: start;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}
.edges {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.card.on {
  outline: 2px solid var(--q-primary);
}
.about {
  font-size: 13px;
}
</style>
