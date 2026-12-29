<template>
  <!-- Design D · Shape wizard: step by step. 1 pick a shape (pictures of this quilt cut by each;
       tree skirts too, sized by a tree height slider),
       2 size and turn (sizes by use; Turn the shape switches it the other way up; a slider turns
       the layout under the shape, the flow angle;
       irregular polygons by their sides' lengths and angles), 3 place it, 4 borders. Throughout, every space the shape touches is made as a whole
       block and the quilt is trimmed straight along the outline (no gaps by the border). The
       previews keep the shape in the middle, not the layout. -->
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
            :flow="flow"
            :shape="c.at.shape"
            :doc="demo.doc"
            :quilt="c.at.quilt"
            :customs="customs"
            :edge="edge"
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
          <SizesPanel
            v-model:block="block"
            v-model:size="size"
            :units="demo.doc.units"
            :tree="isSkirt(shape.kind) ? tree : null"
            @update:tree="(v) => (tree = v)"
          />
          <div v-if="isSkirt(shape.kind)" class="text-caption text-grey-8">
            A {{ cutout.hole }}{{ unit }} hole in the middle, a {{ cutout.slit }}{{ unit }} slit out
            to the left.
          </div>
          <!-- Owner, 2026-12-27: the shape only turns the other way up (diamonds long way up or
               across, polygons point or side up; the hexagonal tree skirt too, its slit kept on
               the left, 2026-12-29); not for a circle or a round tree skirt. -->
          <div v-if="otherWay" class="row items-center no-wrap" style="gap: 10px">
            <q-btn
              outline
              no-caps
              color="primary"
              icon="rotate_90_degrees_cw"
              label="Turn the shape"
              @click="turnShape"
            />
            <div class="text-caption">{{ otherWay.names[otherWay.turned ? 1 : 0] }}</div>
          </div>
          <!-- Owner, 2026-12-25: Turn turns the layout under the shape (flow angle), not the shape. -->
          <div class="text-caption">Turn the layout: {{ r(flow) }}°</div>
          <q-slider v-model="flow" :min="0" :max="359" :step="1" :markers="15" dense />
          <template v-if="shape.kind === 'irregular'">
            <div class="text-subtitle2">Sides and corners</div>
            <CornerTable v-model:shape="shape" :units="demo.doc.units" />
          </template>
        </div>
        <div class="col">
          <ShapeStage
            :flow="flow"
            :shape="at.shape"
            :doc="demo.doc"
            :quilt="at.quilt"
            :customs="customs"
            :edge="edge"
            mode="view"
            centered
            height="460px"
            @stats="stats = $event"
          />
          <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" whole />
        </div>
      </div>
    </q-step>

    <q-step :name="3" title="Place" icon="open_with" :done="step > 3">
      <div class="about q-mb-sm">
        Drag the quilt under the shape. Near a corner, the middle of a side or the middle of a space
        of the layout, the shape's middle snaps to it; anywhere else it stays where you put it (Alt:
        never snaps). The layout repeats as it slides and stays just big enough for the shape. Every
        space the shape touches is made as a whole block and trimmed straight along the outline.
      </div>
      <SnapGravity class="q-mb-sm" />
      <ShapeStage
        :flow="flow"
        v-model:shape="placedShape"
        :origin="at.origin"
        :doc="demo.doc"
        :quilt="at.quilt"
        :customs="customs"
        :edge="edge"
        :snap-reach="snapReach"
        mode="layout"
        height="420px"
        @stats="stats = $event"
      />
      <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" whole />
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
            :flow="flow"
            :shape="at.shape"
            :doc="demo.doc"
            :quilt="at.quilt"
            :customs="customs"
            :edge="edge"
            :borders="borders"
            mode="view"
            centered
            height="460px"
            @stats="stats = $event"
          />
          <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" whole />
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
  isSkirt,
  isStraight,
  otherWayUp,
  outline,
  regularCorners,
  skirtCutout,
  skirtSize,
  startShape,
  treeHeights,
  type CustomShape,
  type QuiltShape,
  type ShapeBorder,
  type ShapeKind,
} from '@/dev/shapes/shape';
import ShapeStage, { type Edge, type StageStats } from './ShapeStage.vue';
import SnapGravity from './SnapGravity.vue';
import BorderPanel from './BorderPanel.vue';
import SizesPanel from './SizesPanel.vue';
import { snapReach, usePlacement } from './usePlacement';
import { middleOf, placed } from '@/dev/shapes/placed';
import type { Quilt } from '@/model/schema/quilt';
import CornerTable from './CornerTable.vue';
import StatsLine from './StatsLine.vue';

const props = defineProps<{ demo: DemoQuilt; customs: CustomShape[] }>();
const step = ref(1);
const g = generateFor(props.demo.quilt);
const start = startShape(g.bounds);
const shape = ref<QuiltShape>(start);
// The wizard makes whole blocks (owner, 2026-12-25: Trim exactly dropped from it): every space the
// shape touches, trimmed straight along the outline, as a "trimmed straight" edge.
const edge: Edge = 'whole';
// Degrees the layout is turned under the shape (flow angle); the shape itself stays upright.
const flow = ref(0);
const { block, base, at } = usePlacement(
  props.demo,
  shape,
  () => props.customs,
  true,
  () => flow.value,
);
shape.value = { ...start, center: middleOf(base.value) };
const size = computed({
  get: () => shape.value.size,
  set: (v: number) => (shape.value = { ...shape.value, size: v }),
});
// The stage edits the shape on the layout under it, which sits at `origin` in the design, with
// the shape turned against the layout's turn.
const placedShape = computed({
  get: () => at.value.shape,
  set: (s: QuiltShape) => {
    const o = at.value.origin;
    shape.value = {
      ...s,
      center: [s.center[0] + o[0], s.center[1] + o[1]],
      turn: s.turn + flow.value,
    };
  },
});
// The shape's other way up, which the Turn the shape button switches to and back.
const otherWay = computed(() => otherWayUp(shape.value));
function turnShape() {
  const o = otherWay.value;
  if (o) shape.value = o.other;
}
// Tree skirts: the keyhole in project units, and the tree height that sizes them.
const units = props.demo.doc.units;
const unit = units === 'cm' ? ' cm' : '″';
const cutout = skirtCutout(units);
const tree = ref(treeHeights(units).start);
watch(tree, (h) => {
  if (isSkirt(shape.value.kind)) shape.value = { ...shape.value, size: skirtSize(h, units) };
});
const borders = ref<ShapeBorder[]>([]);
// Borders follow straight-edged shapes, and a hexagonal tree skirt's outside.
const straight = computed(
  () =>
    shape.value.kind === 'hexSkirt' ||
    (!isSkirt(shape.value.kind) && isStraight(outline(shape.value, props.customs))),
);
const sides = ref(6);
const stats = ref<StageStats>();
const r = (v: number) => Math.round(v * 10) / 10;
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
      // Upright, as drawn.
      turn: 0,
      sideUp: false,
      kind,
      sides: sides.value,
      ...extra,
    };
    return {
      key: kind + (extra.custom ?? ''),
      label,
      shape: s,
      at: placed(base.value, { ...s, turn: -flow.value }, props.customs, galleryCache, true),
    };
  };
  const skirt = { ...cutout, size: skirtSize(tree.value, units) };
  return [
    k('circle', 'Circle'),
    k('diamond45', '45° diamond'),
    k('diamond60', '60° diamond'),
    k('regular', `Regular ${POLYGON_NAMES[sides.value]!.toLowerCase()}`),
    k('irregular', `Irregular, ${sides.value} sides`, { corners: regularCorners(sides.value) }),
    k('treeSkirt', 'Round tree skirt', skirt),
    // Side up to start (owner, 2026-12-29); Turn the shape stands it on a point.
    k('hexSkirt', 'Hexagonal tree skirt', { ...skirt, sideUp: true }),
    ...props.customs.map((c) => k('custom', c.name, { custom: c.id, size: c.drawn })),
  ];
});
const pickedKey = ref('circle');
function pick(c: Card) {
  pickedKey.value = c.key;
  // Custom shapes start at their drawn size, tree skirts at their tree's.
  const own = c.shape.kind === 'custom' || isSkirt(c.shape.kind);
  shape.value = { ...c.shape, size: own ? c.shape.size : shape.value.size };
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
.card.on {
  outline: 2px solid var(--q-primary);
}
.about {
  font-size: 13px;
}
</style>
