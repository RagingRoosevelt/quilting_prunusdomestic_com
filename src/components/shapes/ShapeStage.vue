<template>
  <!-- Quilt shapes prototype (spec 055): the quilt cut by a shape, with handles to move, size and
       turn it, or the layout dragged under it. Dev only. -->
  <div ref="host" class="stage" :style="{ height }">
    <canvas
      ref="cv"
      :style="{ cursor }"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @dblclick="dbl"
      @wheel.prevent="wheel"
    />
    <div v-if="!mini" class="corner-btns">
      <q-btn dense flat round size="sm" icon="fit_screen" aria-label="Fit" @click="fit">
        <q-tooltip>Fit</q-tooltip>
      </q-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useQuasar } from 'quasar';
import type { Pt } from '@/model/geometry/path';
import { pointInPolygon } from '@/model/geometry/path';
import { generateFor } from '@/model/layout/slots';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';
import { drawQuilt, type View } from '@/render/draw';
import { toPath2D } from '@/render/paths';
import {
  blockStep,
  borderRings,
  cornersOf,
  counts,
  cuts,
  gridPoints,
  isStraight,
  measure,
  outline,
  polygonOf,
  snapShape,
  snapTo,
  toQuilt,
  toUnit,
  unitCorners,
  type CustomShape,
  type QuiltShape,
  type ShapeBorder,
} from '@/dev/shapes/shape';

export type Edge = 'trim' | 'whole' | 'snap';
export interface StageStats {
  whole: number;
  cut: number;
  away: number;
  width: number;
  height: number;
  around: number;
  area: number;
  /** Borders: none asked for or they fit ('ok'), the outline has curves, or too wide. */
  borders: 'ok' | 'curved' | 'wide';
}

const props = withDefaults(
  defineProps<{
    doc: RrqDoc;
    quilt: Quilt;
    shape: QuiltShape;
    customs?: CustomShape[];
    edge?: Edge;
    /** Whole blocks: keep a space when at least this share of it is inside. */
    keep?: number;
    /** What a drag does: the shape and its handles, the layout under a fixed shape, or nothing. */
    mode?: 'shape' | 'layout' | 'view';
    /** Snap the middle and corners to block corners and middles. */
    snap?: boolean;
    /** Click corners to draw a new outline (irregular polygon). */
    drawing?: boolean;
    height?: string;
    /** Draw small: no handles, no ghost labels. */
    mini?: boolean;
    /** Borders inside a straight-edged outline, outside in. */
    borders?: ShapeBorder[];
  }>(),
  {
    customs: () => [],
    edge: 'trim',
    keep: 0.5,
    mode: 'shape',
    snap: true,
    drawing: false,
    height: '560px',
    mini: false,
    borders: () => [],
  },
);
const emit = defineEmits<{
  'update:shape': [s: QuiltShape];
  stats: [s: StageStats];
  /** A drawn outline, quilt units. */
  drawn: [corners: Pt[]];
}>();

const $q = useQuasar();
const host = ref<HTMLDivElement>();
const cv = ref<HTMLCanvasElement>();
const size = ref<[number, number]>([10, 10]);
const view = ref<View>({ scale: 1, tx: 0, ty: 0 });
const dpr = () => window.devicePixelRatio || 1;

const g = computed(() => generateFor(props.quilt));
// On block lines: drawn (and counted) at the snapped size and place.
const spaces = computed(() => cuts(g.value.slots, []));
const effective = computed(() =>
  props.edge === 'snap' ? snapShape(props.shape, spaces.value) : props.shape,
);
const path = computed(() => outline(effective.value, props.customs));
const outerPoly = computed(() => polygonOf(path.value));
// Borders run inside a straight outline; the blocks fill what's left.
const rings = computed(() =>
  props.borders.length && isStraight(path.value)
    ? borderRings(cornersOf(path.value), props.borders)
    : null,
);
const poly = computed(() => rings.value?.[rings.value.length - 1]?.inner ?? outerPoly.value);
const polyPath = (pts: readonly Pt[]) => {
  const p = new Path2D();
  pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)));
  p.closePath();
  return p;
};
const list = computed(() => cuts(g.value.slots, poly.value));
const grid = computed(() => gridPoints(list.value));
const step = computed(() => blockStep(list.value));

watch(
  [list, path],
  () => {
    const m = measure(path.value);
    emit('stats', {
      ...counts(list.value),
      width: m.width,
      height: m.height,
      around: m.around,
      area: m.area,
      borders: !props.borders.length
        ? 'ok'
        : !isStraight(path.value)
          ? 'curved'
          : rings.value
            ? 'ok'
            : 'wide',
    });
  },
  { immediate: true },
);

/** The region shown: the shape, or the blocks kept whole. */
const clip = computed(() => {
  if (props.edge !== 'whole')
    return rings.value?.length ? polyPath(poly.value) : toPath2D(path.value, [1, 1]);
  const p = new Path2D();
  for (const c of list.value)
    if (c.share >= props.keep) p.addPath(toPath2D(c.slot.outline, [1, 1]));
  return p;
});

// --- View ---

/** In layout mode the shape stays in the middle of the stage; the quilt moves under it. */
function shown(): View {
  const v = view.value;
  if (props.mode !== 'layout') return v;
  const [w, h] = size.value;
  return {
    scale: v.scale,
    tx: w / 2 - props.shape.center[0] * v.scale,
    ty: h / 2 - props.shape.center[1] * v.scale,
  };
}
function fit() {
  const [x0, y0, x1, y1] = g.value.bounds;
  const m = measure(path.value).box;
  // Small pictures show the shape, centered, whatever the quilt's size.
  const box = props.mini
    ? m
    : [Math.min(x0, m[0]), Math.min(y0, m[1]), Math.max(x1, m[2]), Math.max(y1, m[3])];
  const [w, h] = size.value;
  const pad = props.mini ? 6 : 40;
  const s = Math.min((w - 2 * pad) / (box[2] - box[0]), (h - 2 * pad) / (box[3] - box[1]));
  view.value = {
    scale: s,
    tx: (w - s * (box[0] + box[2])) / 2,
    ty: (h - s * (box[1] + box[3])) / 2,
  };
}
defineExpose({ fit });

const toScreen = (p: Pt): Pt => {
  const v = shown();
  return [p[0] * v.scale + v.tx, p[1] * v.scale + v.ty];
};
const toQuiltPt = (p: Pt): Pt => {
  const v = shown();
  return [(p[0] - v.tx) / v.scale, (p[1] - v.ty) / v.scale];
};

// --- Drawing ---

let off: HTMLCanvasElement | null = null;
let offKey = '';
let frame = 0;
function schedule() {
  if (!frame) frame = requestAnimationFrame(paint);
}
function paint() {
  frame = 0;
  const c = cv.value;
  if (!c) return;
  const [w, h] = size.value;
  const r = dpr();
  if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) {
    c.width = Math.round(w * r);
    c.height = Math.round(h * r);
  }
  const v = shown();
  const dark = $q.dark.isActive;
  // The quilt, drawn once per view.
  const key = `${c.width}x${c.height}:${v.scale}:${v.tx}:${v.ty}:${dark}`;
  if (!off || offKey !== key || offQuilt !== props.quilt) {
    off ??= document.createElement('canvas');
    [off.width, off.height] = [c.width, c.height];
    const o = off.getContext('2d')!;
    o.clearRect(0, 0, off.width, off.height);
    drawQuilt(o, props.doc, props.quilt, g.value, { dpr: r, view: v, outlines: true, dark });
    offKey = key;
    offQuilt = props.quilt;
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  // What's cut away, faded.
  ctx.globalAlpha = props.mini ? 0.12 : 0.2;
  ctx.drawImage(off, 0, 0);
  ctx.globalAlpha = 1;
  // What the shape keeps.
  ctx.save();
  ctx.setTransform(r * v.scale, 0, 0, r * v.scale, r * v.tx, r * v.ty);
  ctx.clip(clip.value);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(off, 0, 0);
  ctx.restore();
  // Borders: each a mitred band, seams drawn.
  if (rings.value?.length) {
    ctx.setTransform(r * v.scale, 0, 0, r * v.scale, r * v.tx, r * v.ty);
    for (const ring of rings.value) {
      const band = polyPath(ring.outer);
      band.addPath(polyPath(ring.inner));
      ctx.fillStyle = ring.border.color;
      ctx.fill(band, 'evenodd');
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1 / v.scale;
      ctx.beginPath();
      ring.outer.forEach((p, i) => {
        ctx.moveTo(...p);
        ctx.lineTo(...ring.inner[i]!);
      });
      ctx.stroke();
      ctx.stroke(polyPath(ring.inner));
    }
  }
  // The outline.
  ctx.setTransform(r * v.scale, 0, 0, r * v.scale, r * v.tx, r * v.ty);
  ctx.lineWidth = (props.mini ? 1.5 : 2.5) / v.scale;
  ctx.strokeStyle = '#1976d2';
  if (props.edge === 'whole') ctx.setLineDash([6 / v.scale, 4 / v.scale]);
  ctx.stroke(toPath2D(path.value, [1, 1]));
  ctx.setLineDash([]);
  ctx.setTransform(r, 0, 0, r, 0, 0);
  if (props.drawing) paintDrawing(ctx);
  else if (props.mode === 'shape' && !props.mini) paintHandles(ctx);
  else if (props.mode === 'layout' && !props.mini) {
    // A cross at the middle: the shape stays put while the quilt moves.
    const [x, y] = toScreen(props.shape.center);
    ctx.strokeStyle = '#1976d2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.lineTo(x + 8, y);
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x, y + 8);
    ctx.stroke();
  }
}
let offQuilt: Quilt | null = null;

function handles() {
  const s = props.shape;
  const out: { kind: 'size' | 'turn' | 'corner'; at: Pt; i?: number }[] = [
    { kind: 'size', at: toScreen(toQuilt(s, [0.5, 0.5])) },
  ];
  const top = toScreen(toQuilt(s, [0, -0.5]));
  const dir = [top[0] - toScreen(s.center)[0], top[1] - toScreen(s.center)[1]];
  const l = Math.hypot(dir[0]!, dir[1]!) || 1;
  out.push({ kind: 'turn', at: [top[0] + (dir[0]! / l) * 28, top[1] + (dir[1]! / l) * 28] });
  if (s.kind === 'irregular')
    (unitCorners(s) ?? []).forEach((p, i) =>
      out.push({ kind: 'corner', at: toScreen(toQuilt(s, p)), i }),
    );
  return out;
}
function paintHandles(ctx: CanvasRenderingContext2D) {
  const s = props.shape;
  const c = toScreen(s.center);
  const top = toScreen(toQuilt(s, [0, -0.5]));
  // The box the size handle sits on, faint.
  ctx.strokeStyle = 'rgba(25,118,210,0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  const box = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ].map((p) => toScreen(toQuilt(s, p as Pt)));
  box.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  for (const h of handles()) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1976d2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (h.kind === 'turn') {
      ctx.moveTo(...top);
      ctx.lineTo(...h.at);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(h.at[0], h.at[1], 7, 0, Math.PI * 2);
    } else if (h.kind === 'size') ctx.rect(h.at[0] - 6, h.at[1] - 6, 12, 12);
    else ctx.arc(h.at[0], h.at[1], 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Middle: the move handle.
  ctx.fillStyle = '#1976d2';
  ctx.beginPath();
  ctx.arc(c[0], c[1], 4, 0, Math.PI * 2);
  ctx.fill();
}

// --- Drawing corners (Design B's "Draw corners") ---

const drawn = ref<Pt[]>([]);
const hover = ref<Pt | null>(null);
watch(
  () => props.drawing,
  () => {
    drawn.value = [];
    schedule();
  },
);
function paintDrawing(ctx: CanvasRenderingContext2D) {
  const pts = drawn.value.map(toScreen);
  if (hover.value) pts.push(toScreen(hover.value));
  ctx.strokeStyle = '#e65100';
  ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  ctx.stroke();
  ctx.fillStyle = '#e65100';
  drawn.value.forEach((p, i) => {
    const s = toScreen(p);
    ctx.beginPath();
    ctx.arc(s[0], s[1], i ? 4 : 7, 0, Math.PI * 2);
    ctx.fill();
  });
}

// --- Pointer ---

type Drag =
  | { kind: 'move'; from: Pt; center: Pt }
  | { kind: 'size' }
  | { kind: 'turn' }
  | { kind: 'corner'; i: number }
  | { kind: 'pan'; from: Pt; v: View }
  | { kind: 'slide'; from: Pt; center: Pt };
let drag: Drag | null = null;
const cursor = ref('default');

const local = (e: PointerEvent | WheelEvent | MouseEvent): Pt => {
  const r = cv.value!.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
const reach = () => 12 / shown().scale;
const snapOn = () => props.snap || props.edge === 'snap';
const set = (s: Partial<QuiltShape>) => emit('update:shape', { ...props.shape, ...s });

function down(e: PointerEvent) {
  const p = local(e);
  cv.value!.setPointerCapture(e.pointerId);
  if (props.drawing) {
    let q = toQuiltPt(p);
    if (snapOn()) q = snapTo(q, grid.value, reach());
    const first = drawn.value[0];
    if (
      first &&
      drawn.value.length >= 3 &&
      Math.hypot(...(toScreen(first).map((v, i) => v - p[i]!) as Pt)) < 12
    ) {
      emit('drawn', drawn.value);
      drawn.value = [];
    } else drawn.value = [...drawn.value, q];
    schedule();
    return;
  }
  if (props.mode === 'layout') {
    drag = { kind: 'slide', from: p, center: props.shape.center };
    return;
  }
  if (props.mode === 'shape' && !props.mini) {
    const h = handles().find((h) => Math.hypot(h.at[0] - p[0], h.at[1] - p[1]) < 11);
    if (h) {
      drag = h.kind === 'corner' ? { kind: 'corner', i: h.i! } : { kind: h.kind };
      return;
    }
    if (pointInPolygon(toQuiltPt(p), poly.value)) {
      drag = { kind: 'move', from: p, center: props.shape.center };
      return;
    }
  }
  drag = { kind: 'pan', from: p, v: { ...view.value } };
}
function move(e: PointerEvent) {
  const p = local(e);
  if (props.drawing) {
    let q = toQuiltPt(p);
    if (snapOn()) q = snapTo(q, grid.value, reach());
    hover.value = q;
    schedule();
    return;
  }
  if (!drag) {
    if (props.mode === 'layout') cursor.value = 'grab';
    else if (props.mode === 'shape' && !props.mini) {
      const h = handles().find((h) => Math.hypot(h.at[0] - p[0], h.at[1] - p[1]) < 11);
      cursor.value = h
        ? h.kind === 'turn'
          ? 'alias'
          : h.kind === 'size'
            ? 'nwse-resize'
            : 'crosshair'
        : pointInPolygon(toQuiltPt(p), poly.value)
          ? 'move'
          : 'default';
    }
    return;
  }
  const s = props.shape;
  const k = shown().scale;
  if (drag.kind === 'pan') {
    view.value = {
      ...drag.v,
      tx: drag.v.tx + p[0] - drag.from[0],
      ty: drag.v.ty + p[1] - drag.from[1],
    };
  } else if (drag.kind === 'slide') {
    // The layout follows the pointer: the shape's place on it moves the other way.
    let c: Pt = [
      drag.center[0] - (p[0] - drag.from[0]) / k,
      drag.center[1] - (p[1] - drag.from[1]) / k,
    ];
    // The shape's middle lands on a block corner or middle (Alt: anywhere).
    if (snapOn() && !e.altKey) c = snapTo(c, grid.value, Infinity);
    set({ center: c });
  } else if (drag.kind === 'move') {
    let c: Pt = [
      drag.center[0] + (p[0] - drag.from[0]) / k,
      drag.center[1] + (p[1] - drag.from[1]) / k,
    ];
    if (snapOn() && !e.altKey) c = snapTo(c, grid.value, reach());
    set({ center: c });
  } else if (drag.kind === 'size') {
    const q = toQuiltPt(p);
    let size = Math.hypot(q[0] - s.center[0], q[1] - s.center[1]) / Math.SQRT1_2 || s.size;
    // Snapping to blocks: whole blocks across; otherwise whole inches (or cm).
    const unit = snapOn() ? step.value : 1;
    if (!e.altKey) size = Math.max(unit, Math.round(size / unit) * unit);
    set({ size });
  } else if (drag.kind === 'turn') {
    const q = toQuiltPt(p);
    let turn = (Math.atan2(q[1] - s.center[1], q[0] - s.center[0]) * 180) / Math.PI + 90;
    if (!e.altKey) turn = Math.round(turn / 15) * 15;
    set({ turn: ((turn % 360) + 360) % 360 });
  } else if (drag.kind === 'corner') {
    let q = toQuiltPt(p);
    if (snapOn() && !e.altKey) q = snapTo(q, grid.value, reach());
    const corners = (unitCorners(s) ?? []).slice();
    corners[drag.i] = toUnit(s, q);
    set({ corners });
  }
  schedule();
}
function up() {
  drag = null;
}
function dbl() {
  if (props.drawing && drawn.value.length >= 3) {
    emit('drawn', drawn.value);
    drawn.value = [];
  }
}
function wheel(e: WheelEvent) {
  const p = local(e);
  const v = view.value;
  const f = Math.exp(-e.deltaY * 0.0015);
  const scale = Math.min(200, Math.max(0.5, v.scale * f));
  if (props.mode === 'layout') view.value = { ...v, scale };
  else
    view.value = {
      scale,
      tx: p[0] - ((p[0] - v.tx) * scale) / v.scale,
      ty: p[1] - ((p[1] - v.ty) * scale) / v.scale,
    };
  schedule();
}

// --- Life ---

let ro: ResizeObserver | null = null;
let fitted = false;
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    const r = e!.contentRect;
    size.value = [Math.max(10, r.width), Math.max(10, r.height)];
    if (!fitted) {
      fit();
      fitted = true;
    }
    schedule();
  });
  ro.observe(host.value!);
});
onBeforeUnmount(() => {
  ro?.disconnect();
  cancelAnimationFrame(frame);
});
// Small pictures follow the shape (a new block size or shape size keeps it centered).
watch(
  () => (props.mini ? path.value : null),
  () => props.mini && fit(),
);
const quiltRef = shallowRef(props.quilt);
watch(
  () => props.quilt,
  (q) => {
    if (quiltRef.value !== q) {
      quiltRef.value = q;
      // A layout growing under the shape keeps the view.
      if (props.mode !== 'layout') fit();
    }
    schedule();
  },
);
watch(
  [
    () => props.shape,
    () => props.edge,
    () => props.keep,
    () => props.mode,
    () => props.borders,
    view,
    () => $q.dark.isActive,
  ],
  schedule,
  {
    deep: true,
  },
);
</script>

<style scoped>
.stage {
  position: relative;
  width: 100%;
  border-radius: 6px;
  background: repeating-conic-gradient(rgba(128, 128, 128, 0.08) 0 25%, transparent 0 50%) 0 0 /
    16px 16px;
  overflow: hidden;
  user-select: none;
}
canvas {
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
}
.corner-btns {
  position: absolute;
  right: 6px;
  top: 6px;
}
</style>
