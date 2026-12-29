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
import { apply, invert, mul, type M } from '@/model/geometry/affine';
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
  layoutSnaps,
  grownSkirt,
  isSkirt,
  isStraight,
  measure,
  outline,
  pathOf,
  polygonOf,
  skirtOutside,
  snapShape,
  snapTo,
  toQuilt,
  toUnit,
  turnPath,
  unitCorners,
  type CustomShape,
  type QuiltShape,
  type ShapeBorder,
} from '@/dev/shapes/shape';

/**
 * How the edge is made: `trim` blocks cut at the outline (edge pieces get templates); `whole` every
 * space the shape touches made as a whole block, the quilt trimmed straight along the outline
 * (owner, 2026-12-25: no gaps, never a stepped edge); `snap` the shape on block lines.
 */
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
    /** What a drag does: the shape and its handles, the layout under a fixed shape, or nothing. */
    mode?: 'shape' | 'layout' | 'view';
    /** Snap the middle and corners to the layout's corners, sides' middles and spaces' middles. */
    snap?: boolean;
    /** How near (screen px) the middle must come to a snap point to land on it; 0 = never. */
    snapReach?: number;
    /** Click corners to draw a new outline (irregular polygon). */
    drawing?: boolean;
    height?: string;
    /** Draw small: no handles, no ghost labels. */
    mini?: boolean;
    /** Borders out from a straight-edged outline, innermost first. */
    borders?: ShapeBorder[];
    /** Fit to the shape (and its borders) in the middle, not the layout under it, so turning the
     *  layout never changes the shape's size on screen (the Shape wizard's previews; owner,
     *  2026-12-27). */
    centered?: boolean;
    /** Where the quilt's (0, 0) is in the design: a layout under the shape that slides by whole
     *  repeats moves it, and a drag carries on from where it started. */
    origin?: Pt;
    /** Degrees the layout is turned under the shape (flow angle; owner, 2026-12-25: Turn turns the
     *  layout, not the shape). Everything is worked out on the layout as it is, where the shape
     *  is turned the other way (the caller does that); only the drawing turns, about the shape's
     *  middle, so the shape shows upright and the layout turned. */
    flow?: number;
  }>(),
  {
    customs: () => [],
    edge: 'trim',
    mode: 'shape',
    snap: true,
    snapReach: 8,
    drawing: false,
    height: '560px',
    mini: false,
    borders: () => [],
    centered: false,
    origin: () => [0, 0],
    flow: 0,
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
// Panned or zoomed since the last fit: a resize then keeps the view (otherwise it fits again, as
// when a stepper's page slides in at a smaller size).
let moved = false;
const dpr = () => window.devicePixelRatio || 1;

const g = computed(() => generateFor(props.quilt));
// On block lines: drawn (and counted) at the snapped size and place.
const spaces = computed(() => cuts(g.value.slots, []));
const effective = computed(() =>
  props.edge === 'snap' ? snapShape(props.shape, spaces.value) : props.shape,
);
const path = computed(() => outline(effective.value, props.customs));
// The blocks fill the shape; borders grow out from a straight outline, innermost first.
const poly = computed(() => polygonOf(path.value));
// What borders grow from: a straight outline's corners, or a hexagonal tree skirt's outside (its
// keyhole would close up; owner, 2026-12-29: borders go round the outside, the slit through them).
// None on a round skirt or other curves.
const outside = computed(
  () =>
    skirtOutside(effective.value) ??
    (isStraight(path.value) && !isSkirt(effective.value.kind) ? cornersOf(path.value) : null),
);
const bordered = computed(() => outside.value !== null);
const rings = computed(() =>
  props.borders.length && outside.value ? borderRings(outside.value, props.borders) : null,
);
/** The finished quilt's edge: the outermost border's, or the shape's (a hexagonal skirt's: the
 *  keyhole in its outermost border). */
const finished = computed(() => {
  const last = rings.value?.[rings.value.length - 1];
  if (!last) return path.value;
  if (effective.value.kind !== 'hexSkirt') return pathOf(last.outer);
  const d = props.borders.reduce((a, b) => a + b.width, 0);
  return outline(grownSkirt(effective.value, d), props.customs);
});
const polyPath = (pts: readonly Pt[]) => {
  const p = new Path2D();
  pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)));
  p.closePath();
  return p;
};
const list = computed(() => cuts(g.value.slots, poly.value));
// From the layout's spaces, not the blocks in them or where the shape cuts them.
const grid = computed(() => layoutSnaps(g.value.slots, g.value.center));
const step = computed(() => blockStep(list.value));

watch(
  [list, finished, () => props.flow],
  () => {
    // Width and height as the quilt shows, upright.
    const m = measure(turnPath(finished.value, props.flow, props.shape.center));
    emit('stats', {
      ...counts(list.value),
      width: m.width,
      height: m.height,
      around: m.around,
      area: m.area,
      borders: !props.borders.length
        ? 'ok'
        : !bordered.value
          ? 'curved'
          : rings.value
            ? 'ok'
            : 'wide',
    });
  },
  { immediate: true },
);

/** The region shown: the shape (whole blocks are trimmed straight along it too). */
const clip = computed(() => toPath2D(path.value, [1, 1]));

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
/** The layout's turn about the shape's middle: layout coordinates → as shown, before the view. */
function turnM(): M {
  const r = (props.flow * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  const [x, y] = props.shape.center;
  return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y];
}
/** Layout coordinates → screen (CSS px). */
function screenM(): M {
  const v = shown();
  return mul([v.scale, 0, 0, v.scale, v.tx, v.ty], turnM());
}
function fit() {
  const [x0, y0, x1, y1] = g.value.bounds;
  // Boxes as shown: the finished edge, and the layout's corners, turned.
  const t = turnM();
  const pts = polygonOf(finished.value).map((p) => apply(t, p));
  // Small pictures and the wizard's previews fit the shape alone, centered: whatever the quilt's
  // size, and the same size however the layout turns under it.
  if (!props.mini && !props.centered)
    for (const p of [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ] as Pt[])
      pts.push(apply(t, p));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const box: [number, number, number, number] = [
    Math.min(...xs),
    Math.min(...ys),
    Math.max(...xs),
    Math.max(...ys),
  ];
  const [w, h] = size.value;
  const pad = props.mini ? 6 : 40;
  const s = Math.min((w - 2 * pad) / (box[2] - box[0]), (h - 2 * pad) / (box[3] - box[1]));
  moved = false;
  view.value = {
    scale: s,
    tx: (w - s * (box[0] + box[2])) / 2,
    ty: (h - s * (box[1] + box[3])) / 2,
  };
}
defineExpose({ fit });

const toScreen = (p: Pt): Pt => apply(screenM(), p);
const toQuiltPt = (p: Pt): Pt => apply(invert(screenM()), p);
/** A move on screen as a move on the layout (the layout may be turned). */
const unturn = (d: Pt): Pt => {
  const r = (-props.flow * Math.PI) / 180;
  return [d[0] * Math.cos(r) - d[1] * Math.sin(r), d[0] * Math.sin(r) + d[1] * Math.cos(r)];
};

// --- Drawing ---

let off: HTMLCanvasElement | null = null;
let offKey = '';
let offM: M = [1, 0, 0, 1, 0, 0];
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
  const S = screenM();
  const dev = (m: M): M => [r * m[0], r * m[1], r * m[2], r * m[3], r * m[4], r * m[5]];
  const dark = $q.dark.isActive;
  // The quilt, drawn once per view, unturned on its own canvas over what the stage shows of it;
  // then laid on the stage turned.
  const key = `${c.width}x${c.height}:${S.join(',')}:${dark}`;
  if (!off || offKey !== key || offQuilt !== props.quilt) {
    const back = invert(S);
    const seen = (
      [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ] as Pt[]
    ).map((p) => apply(back, p));
    const xs = seen.map((p) => p[0]);
    const ys = seen.map((p) => p[1]);
    const [bx, by] = [Math.min(...xs), Math.min(...ys)];
    const ov: View = { scale: v.scale, tx: -bx * v.scale, ty: -by * v.scale };
    off ??= document.createElement('canvas');
    off.width = Math.ceil((Math.max(...xs) - bx) * v.scale * r) + 2;
    off.height = Math.ceil((Math.max(...ys) - by) * v.scale * r) + 2;
    const o = off.getContext('2d')!;
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, off.width, off.height);
    drawQuilt(o, props.doc, props.quilt, g.value, { dpr: r, view: ov, outlines: true, dark });
    // The canvas's pixels → the stage's.
    offM = mul(dev(S), [1 / (r * v.scale), 0, 0, 1 / (r * v.scale), bx, by]);
    offKey = key;
    offQuilt = props.quilt;
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  // What's cut away, faded.
  ctx.globalAlpha = props.mini ? 0.12 : 0.2;
  ctx.setTransform(...offM);
  ctx.drawImage(off, 0, 0);
  ctx.globalAlpha = 1;
  // What the shape keeps.
  ctx.save();
  ctx.setTransform(...dev(S));
  ctx.clip(clip.value);
  ctx.setTransform(...offM);
  ctx.drawImage(off, 0, 0);
  ctx.restore();
  // Borders: each a mitred band, seams drawn; within the finished edge (a tree skirt's slit runs
  // through them).
  if (rings.value?.length) {
    ctx.save();
    ctx.setTransform(...dev(S));
    ctx.clip(toPath2D(finished.value, [1, 1]));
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
    ctx.restore();
  }
  // The outline.
  ctx.setTransform(...dev(S));
  ctx.lineWidth = (props.mini ? 1.5 : 2.5) / v.scale;
  ctx.strokeStyle = '#1976d2';
  ctx.stroke(toPath2D(finished.value, [1, 1]));
  ctx.setTransform(r, 0, 0, r, 0, 0);
  if (props.drawing) paintDrawing(ctx);
  else if (props.mode === 'shape' && !props.mini) paintHandles(ctx);
  else if (props.mode === 'layout' && !props.mini) {
    paintSnaps(ctx);
    // A cross at the middle: the shape stays put while the quilt moves.
    const [x, y] = toScreen(props.shape.center);
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.lineTo(x + 8, y);
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x, y + 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#1976d2';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
let offQuilt: Quilt | null = null;

/** The snap points in view, faint, and a ring as far as they pull the shape's middle. */
function paintSnaps(ctx: CanvasRenderingContext2D) {
  if (!snapOn()) return;
  const [w, h] = size.value;
  // Too close together to tell apart: left out.
  if (step.value * shown().scale < 10) return;
  ctx.fillStyle = $q.dark.isActive ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  for (const p of grid.value) {
    const [x, y] = toScreen(p);
    if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue;
    ctx.moveTo(x + 1.75, y);
    ctx.arc(x, y, 1.75, 0, Math.PI * 2);
  }
  ctx.fill();
  if (props.snapReach > 0) {
    const [x, y] = toScreen(props.shape.center);
    ctx.beginPath();
    ctx.arc(x, y, props.snapReach, 0, Math.PI * 2);
    // A white halo under the blue, so it shows over any fabric.
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#1976d2';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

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
  | { kind: 'move'; from: Pt; center: Pt; origin: Pt }
  | { kind: 'size' }
  | { kind: 'turn' }
  | { kind: 'corner'; i: number }
  | { kind: 'pan'; from: Pt; v: View }
  | { kind: 'slide'; from: Pt; center: Pt; origin: Pt };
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
    drag = { kind: 'slide', from: p, center: props.shape.center, origin: props.origin };
    return;
  }
  if (props.mode === 'shape' && !props.mini) {
    const h = handles().find((h) => Math.hypot(h.at[0] - p[0], h.at[1] - p[1]) < 11);
    if (h) {
      drag = h.kind === 'corner' ? { kind: 'corner', i: h.i! } : { kind: h.kind };
      return;
    }
    if (pointInPolygon(toQuiltPt(p), poly.value)) {
      drag = { kind: 'move', from: p, center: props.shape.center, origin: props.origin };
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
    moved = true;
    view.value = {
      ...drag.v,
      tx: drag.v.tx + p[0] - drag.from[0],
      ty: drag.v.ty + p[1] - drag.from[1],
    };
  } else if (drag.kind === 'slide') {
    // The layout follows the pointer: the shape's place on it moves the other way.
    // On the quilt as it is now: it may have slid by whole repeats since the drag began, and
    // may be turned.
    const d = unturn([(p[0] - drag.from[0]) / k, (p[1] - drag.from[1]) / k]);
    let c: Pt = [
      drag.center[0] - d[0] + drag.origin[0] - props.origin[0],
      drag.center[1] - d[1] + drag.origin[1] - props.origin[1],
    ];
    // Near a corner, a side's middle or a space's middle, the shape's middle lands on it; anywhere
    // else it stays where it's put (Alt: never snaps).
    if (snapOn() && !e.altKey) c = snapTo(c, grid.value, props.snapReach / k);
    set({ center: c });
  } else if (drag.kind === 'move') {
    const d = unturn([(p[0] - drag.from[0]) / k, (p[1] - drag.from[1]) / k]);
    let c: Pt = [
      drag.center[0] + d[0] + drag.origin[0] - props.origin[0],
      drag.center[1] + d[1] + drag.origin[1] - props.origin[1],
    ];
    if (snapOn() && !e.altKey) c = snapTo(c, grid.value, props.snapReach / k);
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
  moved = true;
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
    if (!fitted || !moved) {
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
// Small pictures follow the shape (a new block size or shape size keeps it centered), and so does a
// centered picture the quilter hasn't panned or zoomed (a new size, borders).
watch(
  () => (props.mini || props.centered ? finished.value : null),
  () => (props.mini || (props.centered && !moved)) && fit(),
);
// A new turn of the layout refits a picture the quilter hasn't panned or zoomed.
watch(
  () => props.flow,
  () => {
    if (props.mode !== 'layout' && !moved) fit();
    schedule();
  },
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
    () => props.mode,
    () => props.borders,
    () => props.snapReach,
    () => props.flow,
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
