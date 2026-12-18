<template>
  <!-- Copy an FPP block in another shape (spec 056 FR-007): pick the shape, then move and scale the
       block (seams, picture) on it before what falls outside is trimmed. -->
  <q-dialog v-model="open" @show="cv?.focus()">
    <q-card style="width: 420px; max-width: 95vw">
      <DialogClose />
      <q-card-section class="text-h6">Copy in another shape</q-card-section>
      <q-card-section class="column q-pt-none" style="gap: 10px">
        <q-option-group v-model="shape" :options="items" inline dense />
        <canvas
          ref="cv"
          class="preview"
          :width="PX"
          :height="PX"
          tabindex="0"
          aria-label="Drag or use the arrow keys to move the block on the new shape; scroll to scale it"
          @keydown="key"
          @pointerdown="down"
          @pointermove="move"
          @pointerup="up"
          @pointercancel="up"
          @wheel.prevent="wheel"
        />
        <label class="row items-center no-wrap" style="gap: 8px">
          <span class="text-caption">Scale</span>
          <q-slider
            :model-value="Math.round(place.s * 100)"
            :min="20"
            :max="300"
            dense
            class="col"
            @update:model-value="(v) => scaleTo((v ?? 100) / 100)"
          />
          <span class="text-caption" style="min-width: 3em; text-align: right"
            >{{ Math.round(place.s * 100) }}%</span
          >
          <q-btn dense flat no-caps label="Center" @click="centre" />
        </label>
        <label class="row items-center no-wrap" style="gap: 8px">
          <span class="text-caption">Turn</span>
          <q-slider
            :model-value="place.r ?? 0"
            :min="-180"
            :max="180"
            :step="1"
            dense
            class="col"
            @update:model-value="(v) => (place = { ...place, r: v ?? 0 })"
          />
          <span class="text-caption" style="min-width: 3em; text-align: right"
            >{{ place.r ?? 0 }}°</span
          >
          <q-btn dense flat no-caps label="Straighten" @click="place = { ...place, r: 0 }" />
        </label>
        <div class="text-caption text-grey-7">
          Drag the block, or nudge it with the arrow keys (Ctrl for bigger steps), to move it. Turn
          spins it about its middle. Center puts it in the middle at its scale and turn. What falls
          outside the new shape is trimmed.
        </div>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps label="Reset" @click="reset" />
        <q-btn flat no-caps label="Cancel" v-close-popup />
        <q-btn unelevated no-caps color="primary" label="Make the copy" @click="ok" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue';
import DialogClose from './DialogClose.vue';
import { SHAPE_NAME, type BlockShape } from '@/model/blocks/shape';
import type { SeamBlock } from '@/model/schema/block';
import {
  centred,
  outlineOf,
  placeFrame,
  placePoint,
  shapedSize,
  type Placement,
} from '@/model/fpp/reshape';
import type { Pt } from '@/model/fpp/sew';
import { drawFramed, fppPictureTick, pictureOf } from '@/render/fpp-picture';

const emit = defineEmits<{ ok: [shape: BlockShape | undefined, place: Placement] }>();
const PX = 360;

const open = ref(false);
const block = ref<SeamBlock>();
const shape = ref<string>('square');
const place = ref<Placement>({ s: 1, t: [0, 0] });
const cv = ref<HTMLCanvasElement>();

const shapeOf = (v: string) => (v === 'square' ? undefined : (v as BlockShape));
const items = computed(() =>
  [
    { label: 'Square', value: 'square' },
    ...(['triangle', 'diamond60', 'hexagon'] as BlockShape[]).map((v) => ({
      label: SHAPE_NAME[v],
      value: v,
    })),
  ].filter((o) => o.value !== (block.value?.shape ?? 'square')),
);
const from = computed<[number, number]>(() => block.value?.size ?? [1, 1]);
const to = computed(() => shapedSize(shapeOf(shape.value), from.value));
/** Design units → canvas pixels: the new shape in the middle, filling about 90% of the preview. */
const view = computed(() => {
  const k = (PX * 0.9) / Math.max(...to.value);
  return { k, o: [(PX - to.value[0] * k) / 2, (PX - to.value[1] * k) / 2] as Pt };
});
const px = (p: Pt): Pt => [
  view.value.o[0] + p[0] * view.value.k,
  view.value.o[1] + p[1] * view.value.k,
];
/** An old normalized point on the canvas. */
const oldPx = (p: readonly [number, number]) => {
  const q = placePoint(p, from.value, to.value, place.value);
  return px([q[0] * to.value[0], q[1] * to.value[1]]);
};

function show(b: SeamBlock) {
  block.value = b;
  shape.value = items.value[0]!.value;
  reset();
  open.value = true;
}
/** The block's middle on the new shape's middle (its centroid: a triangle's sits low), at its
 *  scale. */
function centre() {
  const s = place.value.s;
  const pts = outlineOf(shapeOf(shape.value)).map(([x, y]): Pt => [
    x * to.value[0],
    y * to.value[1],
  ]);
  let A = 0,
    cx = 0,
    cy = 0;
  pts.forEach(([x0, y0], i) => {
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    const k = x0 * y1 - x1 * y0;
    A += k;
    cx += (x0 + x1) * k;
    cy += (y0 + y1) * k;
  });
  const c: Pt = A ? [cx / (3 * A), cy / (3 * A)] : [to.value[0] / 2, to.value[1] / 2];
  place.value = {
    ...place.value,
    t: [c[0] - (from.value[0] * s) / 2, c[1] - (from.value[1] * s) / 2],
  };
}
/** Centered at its own size. */
function reset() {
  place.value = centred(from.value, to.value);
}
/** Scale about the block's middle. */
function scaleTo(s: number) {
  const { s: s0, t } = place.value;
  const c: Pt = [t[0] + (from.value[0] * s0) / 2, t[1] + (from.value[1] * s0) / 2];
  place.value = {
    ...place.value,
    s,
    t: [c[0] - (from.value[0] * s) / 2, c[1] - (from.value[1] * s) / 2],
  };
}
function wheel(e: WheelEvent) {
  scaleTo(Math.min(3, Math.max(0.2, place.value.s * (e.deltaY < 0 ? 1.05 : 1 / 1.05))));
}
let drag: { x: number; y: number; t: Pt } | null = null;
function down(e: PointerEvent) {
  (e.target as HTMLElement).setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, t: place.value.t };
}
function move(e: PointerEvent) {
  if (!drag) return;
  // Canvas pixels may be scaled by CSS: go by its shown size.
  const r = cv.value!.getBoundingClientRect();
  const k = view.value.k * (r.width / PX);
  place.value = {
    ...place.value,
    t: [drag.t[0] + (e.clientX - drag.x) / k, drag.t[1] + (e.clientY - drag.y) / k],
  };
}
const up = () => (drag = null);
const ARROWS: Record<string, Pt> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Arrow keys nudge the block 1% of its size (10% with Ctrl, or ⌘ on a Mac). */
function key(e: KeyboardEvent) {
  const d = ARROWS[e.key];
  if (!d) return;
  e.preventDefault();
  const step = (Math.max(...from.value) * place.value.s * (e.ctrlKey || e.metaKey ? 10 : 1)) / 100;
  const { t } = place.value;
  place.value = { ...place.value, t: [t[0] + d[0] * step, t[1] + d[1] * step] };
}
function ok() {
  emit('ok', shapeOf(shape.value), place.value);
  open.value = false;
}

watchEffect(() => {
  void fppPictureTick.value;
  const c = cv.value,
    b = block.value;
  if (!c || !b || !open.value) return;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, PX, PX);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PX, PX);
  // The picture, where it sits on the block.
  const r = b.fpp?.reference;
  const bm = r && pictureOf(r.image).bitmap;
  if (r && bm) {
    const f = placeFrame(r.frame, r.rotate, from.value, to.value, place.value);
    const a = px([f.frame.x * to.value[0], f.frame.y * to.value[1]]);
    const k = view.value.k;
    ctx.globalAlpha = 0.5;
    drawFramed(ctx, bm, {
      x: a[0],
      y: a[1],
      w: f.frame.w * to.value[0] * k,
      h: f.frame.h * to.value[1] * k,
      rot: f.rotate,
    });
    ctx.globalAlpha = 1;
  }
  // The block's seams and outline.
  const at = new Map(b.drawing.nodes.map((n) => [n.id, [n.x, n.y] as const]));
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const s of b.drawing.segments) {
    const p = at.get(s.from),
      q = at.get(s.to);
    if (!p || !q) continue;
    const A = oldPx(p),
      B = oldPx(q);
    ctx.moveTo(A[0], A[1]);
    ctx.lineTo(B[0], B[1]);
  }
  ctx.stroke();
  const poly = (pts: Pt[]) =>
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  poly(outlineOf(b.shape).map((p) => oldPx(p)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Outside the new shape dimmed (trimmed), its outline on top.
  const out = outlineOf(shapeOf(shape.value)).map((p) =>
    px([p[0] * to.value[0], p[1] * to.value[1]]),
  );
  ctx.beginPath();
  ctx.rect(0, 0, PX, PX);
  poly(out);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill('evenodd');
  ctx.beginPath();
  poly(out);
  ctx.closePath();
  ctx.strokeStyle = '#1976d2';
  ctx.lineWidth = 2;
  ctx.stroke();
});
watch(shape, reset);

defineExpose({ show });
</script>

<style scoped>
.preview {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 6px;
  touch-action: none;
  cursor: grab;
}
.preview:focus-visible {
  outline: 2px solid var(--q-primary);
  outline-offset: 2px;
}
</style>
