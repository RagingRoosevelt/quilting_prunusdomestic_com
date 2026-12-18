<template>
  <!-- Custom quilt shape editor (spec 055, owner 2026-12-18): a small vector editor with lines,
       arcs and Bézier curves. Saved shapes belong to the project (prototype: this browser) and are
       offered in every design's shape picker. No convexity check. -->
  <div class="row no-wrap" style="gap: 12px">
    <div class="rail column" style="gap: 4px">
      <q-btn
        v-for="t in TOOLS"
        :key="t.id"
        :flat="tool !== t.id"
        :unelevated="tool === t.id"
        :color="tool === t.id ? 'primary' : undefined"
        dense
        :icon="t.icon"
        :aria-label="t.label"
        @click="setTool(t.id)"
      >
        <q-tooltip anchor="center right" self="center left">{{ t.label }} ({{ t.key }})</q-tooltip>
      </q-btn>
      <q-separator class="q-my-xs" />
      <q-btn flat dense icon="undo" aria-label="Undo" :disable="!past.length" @click="undo">
        <q-tooltip anchor="center right" self="center left">Undo (Ctrl+Z)</q-tooltip>
      </q-btn>
      <q-btn flat dense icon="fit_screen" aria-label="Fit" @click="fit">
        <q-tooltip anchor="center right" self="center left">Fit</q-tooltip>
      </q-btn>
    </div>

    <div class="col column" style="gap: 6px">
      <div class="text-caption hint">{{ hint }}</div>
      <div ref="host" class="board">
        <canvas
          ref="cv"
          :style="{ cursor: tool === 'select' ? 'default' : 'crosshair' }"
          tabindex="0"
          @pointerdown="down"
          @pointermove="move"
          @pointerup="up"
          @dblclick="dbl"
          @wheel.prevent="wheel"
          @keydown="key"
        />
      </div>
      <div class="text-caption row wrap" style="gap: 4px 14px">
        <span>{{ nodes.length }} points</span>
        <span v-if="closed"
          ><b>{{ f(m.width) }} × {{ f(m.height) }}</b> {{ units }}</span
        >
        <span v-if="closed">around {{ f(m.around) }} {{ units }}</span>
        <span v-if="closed">area {{ f(m.area) }} sq {{ units }}</span>
        <span v-if="!closed && nodes.length" class="text-deep-orange"
          >Open: close the outline to save it.</span
        >
      </div>
    </div>

    <div class="side column" style="gap: 10px">
      <div class="text-subtitle2">Selected side</div>
      <q-btn-toggle
        :model-value="selSeg !== null ? segs[selSeg]?.t : null"
        :disable="selSeg === null"
        no-caps
        dense
        unelevated
        toggle-color="primary"
        :options="[
          { value: 'L', label: 'Line' },
          { value: 'A', label: 'Arc' },
          { value: 'C', label: 'Curve' },
        ]"
        @update:model-value="convert"
      />
      <div class="text-caption text-grey-7">
        Pick a side with Select (click it), then make it a line, an arc or a curve. Drag an arc's
        middle dot to bend it, a curve's handles to shape it.
      </div>
      <q-btn
        outline
        dense
        no-caps
        icon="remove_circle_outline"
        label="Delete point"
        :disable="selNode === null || nodes.length <= 2"
        @click="deleteNode"
      />
      <q-btn
        outline
        dense
        no-caps
        icon="add_circle_outline"
        label="Add point on side"
        :disable="selSeg === null"
        @click="splitSeg"
      />
      <q-separator />
      <div class="row items-center" style="gap: 8px">
        <q-toggle v-model="snap" dense label="Snap to grid" />
        <q-select
          v-model="gridStep"
          dense
          outlined
          emit-value
          map-options
          :options="gridOptions"
          style="width: 110px"
        />
      </div>
      <q-separator />
      <q-input v-model="name" dense outlined label="Name" />
      <div class="row" style="gap: 6px">
        <q-btn
          unelevated
          color="primary"
          no-caps
          :label="editing ? 'Save' : 'Save as new shape'"
          :disable="!closed || !name.trim()"
          @click="save"
        />
        <q-btn flat no-caps label="New" icon="add" @click="clear" />
      </div>
      <div class="text-subtitle2 q-mt-sm">Project shapes</div>
      <div v-if="!customs.length" class="text-caption text-grey-7">None yet.</div>
      <q-list dense bordered separator class="rounded-borders">
        <q-item v-for="c in customs" :key="c.id" :active="c.id === editing">
          <q-item-section avatar>
            <svg viewBox="-0.55 -0.55 1.1 1.1" width="28" height="28">
              <path
                :d="svgPath(c.path)"
                fill="rgba(25,118,210,0.25)"
                stroke="#1976d2"
                stroke-width="0.04"
              />
            </svg>
          </q-item-section>
          <q-item-section>
            <q-item-label>{{ c.name }}</q-item-label>
            <q-item-label caption>{{ f(c.drawn) }} {{ units }} across</q-item-label>
          </q-item-section>
          <q-item-section side class="row no-wrap">
            <q-btn flat dense round size="sm" icon="edit" aria-label="Edit" @click="open(c)" />
            <q-btn
              flat
              dense
              round
              size="sm"
              icon="delete"
              aria-label="Delete"
              @click="remove(c)"
            />
          </q-item-section>
        </q-item>
      </q-list>
      <q-btn flat dense no-caps icon="auto_awesome" label="Add sample shapes" @click="samples" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { arcGeom, dist, type Pt } from '@/model/geometry/path';
import type { PathCommand } from '@/model/schema/shared';
import { toPath2D } from '@/render/paths';
import { measure, normalize, sweepThrough, type CustomShape } from '@/dev/shapes/shape';

const customs = defineModel<CustomShape[]>('customs', { required: true });
const units = 'in';

type SegT = { t: 'L' } | { t: 'A'; sweep: number } | { t: 'C'; c1: Pt; c2: Pt };
type Tool = 'select' | 'line' | 'arc' | 'curve';
const TOOLS: { id: Tool; icon: string; label: string; key: string }[] = [
  { id: 'select', icon: 'near_me', label: 'Select and move points', key: 'V' },
  { id: 'line', icon: 'horizontal_rule', label: 'Line', key: 'L' },
  { id: 'arc', icon: 'architecture', label: 'Arc', key: 'A' },
  { id: 'curve', icon: 'gesture', label: 'Curve (Bézier)', key: 'C' },
];

const nodes = ref<Pt[]>([]);
const segs = ref<SegT[]>([]);
const closed = ref(false);
const tool = ref<Tool>('line');
const snap = ref(true);
const gridStep = ref(1);
const gridOptions = [
  { value: 0.25, label: '1/4 in' },
  { value: 0.5, label: '1/2 in' },
  { value: 1, label: '1 in' },
  { value: 2, label: '2 in' },
];
const name = ref('');
const editing = ref<string | null>(null);
const selNode = ref<number | null>(null);
const selSeg = ref<number | null>(null);
/** Arc being bent after its end was placed. */
const bending = ref<number | null>(null);
/** The last curve point's outgoing handle (where the next curve leaves from). */
let outHandle: Pt | null = null;
const hoverPt = ref<Pt | null>(null);

// --- Undo ---
const past = ref<string[]>([]);
const snapshot = () => JSON.stringify({ n: nodes.value, s: segs.value, c: closed.value });
function remember() {
  past.value = [...past.value.slice(-49), snapshot()];
}
function undo() {
  const s = past.value.pop();
  if (!s) return;
  const v = JSON.parse(s) as { n: Pt[]; s: SegT[]; c: boolean };
  [nodes.value, segs.value, closed.value] = [v.n, v.s, v.c];
  past.value = [...past.value];
  bending.value = null;
  selNode.value = selSeg.value = null;
  paint();
}

// --- Path ---
const segEnd = (i: number) => (i + 1 < nodes.value.length ? i + 1 : 0);
const path = computed<PathCommand[]>(() => {
  const n = nodes.value;
  if (!n.length) return [];
  const out: PathCommand[] = [['M', ...n[0]!]];
  segs.value.forEach((s, i) => {
    const b = n[segEnd(i)]!;
    if (s.t === 'L') out.push(['L', ...b]);
    else if (s.t === 'A') out.push(['A', ...b, s.sweep]);
    else out.push(['C', ...s.c1, ...s.c2, ...b]);
  });
  if (closed.value) out.push(['Z']);
  return out;
});
const m = computed(() =>
  closed.value && nodes.value.length >= 2
    ? measure(path.value)
    : { width: 0, height: 0, around: 0, area: 0, box: [0, 0, 0, 0] as const },
);
const f = (v: number) => (Math.round(v * 100) / 100).toString();

const hint = computed(() => {
  if (bending.value !== null) return 'Move to bend the arc, click to place it.';
  if (closed.value && tool.value !== 'select')
    return 'The outline is closed: name it and save it, or pick Select (V) to change it.';
  switch (tool.value) {
    case 'line':
      return nodes.value.length
        ? 'Click to add a corner. Click the first point to close the outline. Esc stops.'
        : 'Click to start the outline.';
    case 'arc':
      return nodes.value.length
        ? 'Click where the arc ends, then move to bend it and click. Click the first point to close.'
        : 'Click to start the outline.';
    case 'curve':
      return nodes.value.length
        ? 'Click and drag to place a point with smooth handles. Click the first point to close.'
        : 'Click and drag to start the outline.';
    default:
      return 'Drag points, curve handles and arc middles. Click a side to pick it. Delete removes a picked point. Drag the background to pan, wheel to zoom.';
  }
});

// --- View ---
const host = ref<HTMLDivElement>();
const cv = ref<HTMLCanvasElement>();
const size = ref<[number, number]>([600, 500]);
const view = ref({ scale: 12, tx: 40, ty: 40 });
const toScreen = (p: Pt): Pt => [
  p[0] * view.value.scale + view.value.tx,
  p[1] * view.value.scale + view.value.ty,
];
const toWorld = (p: Pt): Pt => [
  (p[0] - view.value.tx) / view.value.scale,
  (p[1] - view.value.ty) / view.value.scale,
];
function fit() {
  const [w, h] = size.value;
  let box = [0, 0, 48, 48];
  if (nodes.value.length >= 2) {
    const xs = nodes.value.map((p) => p[0]);
    const ys = nodes.value.map((p) => p[1]);
    box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const pad = Math.max(2, (box[2]! - box[0]!) * 0.15);
    box = [box[0]! - pad, box[1]! - pad, box[2]! + pad, box[3]! + pad];
  }
  const s = Math.min(w / (box[2]! - box[0]!), h / (box[3]! - box[1]!));
  view.value = {
    scale: s,
    tx: (w - s * (box[0]! + box[2]!)) / 2,
    ty: (h - s * (box[1]! + box[3]!)) / 2,
  };
  paint();
}

// --- Drawing ---
function paint() {
  const c = cv.value;
  if (!c) return;
  const r = window.devicePixelRatio || 1;
  const [w, h] = size.value;
  [c.width, c.height] = [Math.round(w * r), Math.round(h * r)];
  const ctx = c.getContext('2d')!;
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.clearRect(0, 0, w, h);
  // Grid: fine lines each step, darker each inch.
  const v = view.value;
  const [x0, y0] = toWorld([0, 0]);
  const [x1, y1] = toWorld([w, h]);
  const stepPx = gridStep.value * v.scale;
  const lines = (stepU: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(x0 / stepU) * stepU; x <= x1; x += stepU) {
      const sx = Math.round(x * v.scale + v.tx) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
    }
    for (let y = Math.ceil(y0 / stepU) * stepU; y <= y1; y += stepU) {
      const sy = Math.round(y * v.scale + v.ty) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
    }
    ctx.stroke();
  };
  if (stepPx > 5) lines(gridStep.value, 'rgba(128,128,128,0.12)');
  if (12 * v.scale > 5) lines(12, 'rgba(128,128,128,0.35)');
  // The shape.
  const n = nodes.value;
  if (n.length) {
    ctx.save();
    ctx.setTransform(r * v.scale, 0, 0, r * v.scale, r * v.tx, r * v.ty);
    const p2 = toPath2D(path.value, [1, 1]);
    if (closed.value) {
      ctx.fillStyle = 'rgba(25,118,210,0.15)';
      ctx.fill(p2);
    }
    ctx.lineWidth = 2.5 / v.scale;
    ctx.strokeStyle = '#1976d2';
    ctx.stroke(p2);
    // The picked side, thicker.
    if (selSeg.value !== null && segs.value[selSeg.value]) {
      ctx.lineWidth = 5 / v.scale;
      ctx.strokeStyle = 'rgba(230,81,0,0.8)';
      ctx.stroke(toPath2D(segPath(selSeg.value), [1, 1]));
    }
    ctx.restore();
    // A rubber band to the pointer while drawing.
    if (!closed.value && tool.value !== 'select' && hoverPt.value && bending.value === null) {
      const a = toScreen(n[n.length - 1]!);
      const b = toScreen(hoverPt.value);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#1976d2';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Handles.
    segs.value.forEach((s, i) => {
      if (s.t === 'C') {
        const a = toScreen(n[i]!);
        const b = toScreen(n[segEnd(i)]!);
        const c1 = toScreen(s.c1);
        const c2 = toScreen(s.c2);
        ctx.strokeStyle = 'rgba(123,31,162,0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...c1);
        ctx.moveTo(...b);
        ctx.lineTo(...c2);
        ctx.stroke();
        for (const q of [c1, c2]) dot(ctx, q, 4, '#7b1fa2', '#fff');
      } else if (s.t === 'A') dot(ctx, toScreen(arcMid(i)), 4, '#2e7d32', '#fff');
    });
    n.forEach((p, i) =>
      dot(
        ctx,
        toScreen(p),
        i === 0 && !closed.value ? 6.5 : 5,
        '#1976d2',
        i === selNode.value ? '#e65100' : '#fff',
      ),
    );
  }
  if (hoverPt.value && tool.value !== 'select') {
    const s = toScreen(hoverPt.value);
    dot(ctx, s, 3, '#1976d2', '#1976d2');
  }
}
function dot(ctx: CanvasRenderingContext2D, p: Pt, rad: number, stroke: string, fill: string) {
  ctx.beginPath();
  ctx.arc(p[0], p[1], rad, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}
function segPath(i: number): PathCommand[] {
  const a = nodes.value[i]!;
  const b = nodes.value[segEnd(i)]!;
  const s = segs.value[i]!;
  return [
    ['M', ...a],
    s.t === 'L' ? ['L', ...b] : s.t === 'A' ? ['A', ...b, s.sweep] : ['C', ...s.c1, ...s.c2, ...b],
  ];
}
function arcMid(i: number): Pt {
  const s = segs.value[i] as { t: 'A'; sweep: number };
  const g = arcGeom(nodes.value[i]!, nodes.value[segEnd(i)]!, s.sweep);
  const t = g.start + g.sweep / 2;
  return [g.center[0] + g.r * Math.cos(t), g.center[1] + g.r * Math.sin(t)];
}

// --- Pointer ---
type Drag =
  | { kind: 'node'; i: number; from: Pt; start: Pt; c: { seg: number; key: 'c1' | 'c2'; at: Pt }[] }
  | { kind: 'ctrl'; seg: number; key: 'c1' | 'c2' }
  | { kind: 'arc'; seg: number }
  | { kind: 'pan'; from: Pt; v: { scale: number; tx: number; ty: number } }
  | { kind: 'handle'; i: number };
let drag: Drag | null = null;
const local = (e: MouseEvent): Pt => {
  const r = cv.value!.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
const snapPt = (p: Pt, e?: MouseEvent): Pt => {
  if (!snap.value || e?.altKey) return p;
  const g = gridStep.value;
  return [Math.round(p[0] / g) * g, Math.round(p[1] / g) * g];
};
const near = (a: Pt, b: Pt, px = 9) => dist(toScreen(a), toScreen(b)) < px;
const nearFirst = (p: Pt) =>
  nodes.value.length >= 2 && !closed.value && near(p, nodes.value[0]!, 10);

function setTool(t: Tool) {
  tool.value = t;
  bending.value = null;
  paint();
}

function down(e: PointerEvent) {
  cv.value!.focus();
  cv.value!.setPointerCapture(e.pointerId);
  const sp = local(e);
  const raw = toWorld(sp);
  const p = snapPt(raw, e);
  if (e.button === 1) {
    drag = { kind: 'pan', from: sp, v: { ...view.value } };
    return;
  }
  if (bending.value !== null) {
    // The arc is placed where it is.
    bending.value = null;
    paint();
    return;
  }
  if (tool.value === 'select') return selectDown(sp, raw);
  if (closed.value) {
    // A finished outline: drawing tools start nothing new; switch to Select to edit.
    tool.value = 'select';
    return selectDown(sp, raw);
  }
  remember();
  const n = nodes.value;
  if (!n.length) {
    nodes.value = [p];
    outHandle = null;
    if (tool.value === 'curve') drag = { kind: 'handle', i: 0 };
    paint();
    return;
  }
  const closing = nearFirst(raw);
  const end = closing ? n[0]! : p;
  const prev = n[n.length - 1]!;
  if (tool.value === 'line') segs.value = [...segs.value, { t: 'L' }];
  else if (tool.value === 'arc') {
    segs.value = [...segs.value, { t: 'A', sweep: 90 }];
    bending.value = segs.value.length - 1;
  } else {
    const c1 = outHandle ?? prev;
    segs.value = [...segs.value, { t: 'C', c1, c2: end }];
  }
  outHandle = null;
  if (closing) closed.value = true;
  else nodes.value = [...n, end];
  if (tool.value === 'curve') drag = { kind: 'handle', i: closing ? 0 : nodes.value.length - 1 };
  if (tool.value === 'arc' && bending.value !== null) bendTo(raw);
  paint();
}
function selectDown(sp: Pt, raw: Pt) {
  const n = nodes.value;
  // Curve handles first (they sit on top), then arc middles, then points, then sides.
  for (let i = 0; i < segs.value.length; i++) {
    const s = segs.value[i]!;
    if (s.t === 'C') {
      for (const key of ['c1', 'c2'] as const)
        if (near(raw, s[key])) {
          remember();
          drag = { kind: 'ctrl', seg: i, key };
          return;
        }
    } else if (s.t === 'A' && near(raw, arcMid(i))) {
      remember();
      drag = { kind: 'arc', seg: i };
      selSeg.value = i;
      return;
    }
  }
  const hit = n.findIndex((q) => near(raw, q));
  if (hit >= 0) {
    remember();
    selNode.value = hit;
    selSeg.value = null;
    // Curve handles next to the point move with it.
    const c: { seg: number; key: 'c1' | 'c2'; at: Pt }[] = [];
    segs.value.forEach((s, i) => {
      if (s.t !== 'C') return;
      if (i === hit) c.push({ seg: i, key: 'c1', at: s.c1 });
      if (segEnd(i) === hit) c.push({ seg: i, key: 'c2', at: s.c2 });
    });
    drag = { kind: 'node', i: hit, from: raw, start: n[hit]!, c };
    paint();
    return;
  }
  const side = sideAt(sp);
  if (side !== null) {
    selSeg.value = side;
    selNode.value = null;
    paint();
    return;
  }
  selNode.value = selSeg.value = null;
  drag = { kind: 'pan', from: sp, v: { ...view.value } };
  paint();
}
/** The side under the pointer (screen px), by its own stroke. */
function sideAt(sp: Pt): number | null {
  const ctx = cv.value!.getContext('2d')!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineWidth = 10;
  const v = view.value;
  for (let i = 0; i < segs.value.length; i++) {
    const p = new Path2D();
    p.addPath(toPath2D(segPath(i), [1, 1]), new DOMMatrix([v.scale, 0, 0, v.scale, v.tx, v.ty]));
    if (ctx.isPointInStroke(p, sp[0], sp[1])) {
      ctx.restore();
      return i;
    }
  }
  ctx.restore();
  return null;
}
function bendTo(raw: Pt) {
  const i = bending.value!;
  const s = segs.value[i];
  if (s?.t !== 'A') return;
  const sw = sweepThrough(nodes.value[i]!, nodes.value[segEnd(i)]!, raw);
  segs.value = segs.value.map((x, k) => (k === i ? { t: 'A', sweep: sw } : x));
}
function move(e: PointerEvent) {
  const sp = local(e);
  const raw = toWorld(sp);
  hoverPt.value = nearFirst(raw) ? nodes.value[0]! : snapPt(raw, e);
  if (bending.value !== null) {
    bendTo(raw);
    paint();
    return;
  }
  if (!drag) {
    paint();
    return;
  }
  if (drag.kind === 'pan') {
    view.value = {
      ...drag.v,
      tx: drag.v.tx + sp[0] - drag.from[0],
      ty: drag.v.ty + sp[1] - drag.from[1],
    };
  } else if (drag.kind === 'node') {
    const to = snapPt(
      [drag.start[0] + raw[0] - drag.from[0], drag.start[1] + raw[1] - drag.from[1]],
      e,
    );
    const d: Pt = [to[0] - drag.start[0], to[1] - drag.start[1]];
    nodes.value = nodes.value.map((q, k) => (k === (drag as { i: number }).i ? to : q));
    const moved = drag.c;
    segs.value = segs.value.map((s, i) => {
      const hits = moved.filter((c) => c.seg === i);
      if (!hits.length || s.t !== 'C') return s;
      const out = { ...s };
      for (const h of hits) out[h.key] = [h.at[0] + d[0], h.at[1] + d[1]];
      return out;
    });
  } else if (drag.kind === 'ctrl') {
    const { seg, key } = drag;
    segs.value = segs.value.map((s, i) =>
      i === seg && s.t === 'C' ? { ...s, [key]: snapPt(raw, e) } : s,
    );
  } else if (drag.kind === 'arc') {
    const i = drag.seg;
    const sw = sweepThrough(nodes.value[i]!, nodes.value[segEnd(i)]!, raw);
    segs.value = segs.value.map((x, k) => (k === i ? { t: 'A', sweep: sw } : x));
  } else if (drag.kind === 'handle') {
    // Curve tool: dragging out a point's smooth handles.
    const i = drag.i;
    const at = nodes.value[i]!;
    const d: Pt = [raw[0] - at[0], raw[1] - at[1]];
    if (Math.hypot(...d) * view.value.scale > 3) {
      outHandle = [at[0] + d[0], at[1] + d[1]];
      const inSeg = segs.value.findIndex((_, k) => segEnd(k) === i && k < segs.value.length);
      segs.value = segs.value.map((s, k) =>
        k === inSeg && s.t === 'C' ? { ...s, c2: [at[0] - d[0], at[1] - d[1]] } : s,
      );
      // Closing on the first point: its outgoing curve gets the matching handle.
      if (closed.value && i === 0 && segs.value[0]?.t === 'C')
        segs.value = segs.value.map((s, k) =>
          k === 0 && s.t === 'C' ? { ...s, c1: outHandle! } : s,
        );
    }
  }
  paint();
}
function up() {
  drag = null;
}
function dbl() {
  if (!closed.value && nodes.value.length >= 3 && tool.value !== 'select') closeOutline();
}
function closeOutline() {
  remember();
  segs.value = [...segs.value, { t: 'L' }];
  closed.value = true;
  bending.value = null;
  paint();
}
function key(e: KeyboardEvent) {
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') {
    e.preventDefault();
    undo();
  } else if (k === 'escape') {
    bending.value = null;
    tool.value = 'select';
    paint();
  } else if (k === 'enter' && !closed.value && nodes.value.length >= 3) closeOutline();
  else if ((k === 'delete' || k === 'backspace') && selNode.value !== null) deleteNode();
  else if (k === 'v') setTool('select');
  else if (k === 'l') setTool('line');
  else if (k === 'a') setTool('arc');
  else if (k === 'c') setTool('curve');
}
function wheel(e: WheelEvent) {
  const sp = local(e);
  const v = view.value;
  const scale = Math.min(400, Math.max(1, v.scale * Math.exp(-e.deltaY * 0.0015)));
  view.value = {
    scale,
    tx: sp[0] - ((sp[0] - v.tx) * scale) / v.scale,
    ty: sp[1] - ((sp[1] - v.ty) * scale) / v.scale,
  };
  paint();
}

// --- Side edits ---
function convert(t: 'L' | 'A' | 'C') {
  const i = selSeg.value;
  if (i === null) return;
  remember();
  const a = nodes.value[i]!;
  const b = nodes.value[segEnd(i)]!;
  const third = (k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const next: SegT =
    t === 'L'
      ? { t: 'L' }
      : t === 'A'
        ? { t: 'A', sweep: 90 }
        : { t: 'C', c1: third(1 / 3), c2: third(2 / 3) };
  segs.value = segs.value.map((s, k) => (k === i ? next : s));
  paint();
}
function deleteNode() {
  const i = selNode.value;
  const n = nodes.value;
  if (i === null || n.length <= 2) return;
  remember();
  // The two sides at the point become one line.
  const inSeg = (i - 1 + n.length) % n.length;
  if (closed.value) {
    const s = segs.value.slice();
    s.splice(i, 1);
    s[inSeg > i ? inSeg - 1 : inSeg] = { t: 'L' };
    segs.value = s;
  } else if (i === n.length - 1) segs.value = segs.value.slice(0, -1);
  else if (i === 0) segs.value = segs.value.slice(1);
  else {
    const s = segs.value.slice();
    s.splice(i, 1);
    s[i - 1] = { t: 'L' };
    segs.value = s;
  }
  nodes.value = n.filter((_, k) => k !== i);
  selNode.value = null;
  paint();
}
function splitSeg() {
  const i = selSeg.value;
  if (i === null) return;
  remember();
  const a = nodes.value[i]!;
  const b = nodes.value[segEnd(i)]!;
  const s = segs.value[i]!;
  const mid: Pt =
    s.t === 'A'
      ? arcMid(i)
      : s.t === 'C'
        ? bezMid(a, s.c1, s.c2, b)
        : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = nodes.value.slice();
  n.splice(i + 1, 0, mid);
  const ss = segs.value.slice();
  const half: SegT = s.t === 'A' ? { t: 'A', sweep: s.sweep / 2 } : { t: 'L' };
  ss.splice(i, 1, half, { ...half });
  nodes.value = n;
  segs.value = ss;
  selSeg.value = null;
  paint();
}
const bezMid = (a: Pt, c1: Pt, c2: Pt, b: Pt): Pt => [
  (a[0] + 3 * c1[0] + 3 * c2[0] + b[0]) / 8,
  (a[1] + 3 * c1[1] + 3 * c2[1] + b[1]) / 8,
];

// --- Saving ---
function clear() {
  remember();
  nodes.value = [];
  segs.value = [];
  closed.value = false;
  editing.value = null;
  name.value = '';
  tool.value = 'line';
  selNode.value = selSeg.value = null;
  paint();
}
function save() {
  const n = normalize(path.value);
  if (editing.value)
    customs.value = customs.value.map((c) =>
      c.id === editing.value ? { ...c, name: name.value.trim(), path: n.path, drawn: n.drawn } : c,
    );
  else {
    const id = `shape-${Date.now().toString(36)}`;
    customs.value = [
      ...customs.value,
      { id, name: name.value.trim(), path: n.path, drawn: n.drawn },
    ];
    editing.value = id;
  }
}
/** Open a saved shape at its drawn size, its box's corner at 4, 4. */
function open(c: CustomShape) {
  remember();
  const k = c.drawn;
  const at = (x: number, y: number): Pt => [x * k + 4 + k / 2, y * k + 4 + k / 2];
  const n: Pt[] = [];
  const s: SegT[] = [];
  let isClosed = false;
  for (const cmd of c.path) {
    if (cmd[0] === 'M') n.push(at(cmd[1], cmd[2]));
    else if (cmd[0] === 'Z') isClosed = true;
    else {
      const end = cmd[0] === 'C' ? at(cmd[5], cmd[6]) : at(cmd[1], cmd[2]);
      s.push(
        cmd[0] === 'L'
          ? { t: 'L' }
          : cmd[0] === 'A'
            ? { t: 'A', sweep: cmd[3] }
            : { t: 'C', c1: at(cmd[1], cmd[2]), c2: at(cmd[3], cmd[4]) },
      );
      n.push(end);
    }
  }
  // A closed path's last side ends on its first point: drop the repeat.
  if (isClosed && n.length > 1 && dist(n[0]!, n[n.length - 1]!) < 1e-6) n.pop();
  else if (isClosed) s.push({ t: 'L' });
  nodes.value = n;
  segs.value = s;
  closed.value = isClosed;
  name.value = c.name;
  editing.value = c.id;
  tool.value = 'select';
  fit();
}
function remove(c: CustomShape) {
  customs.value = customs.value.filter((x) => x.id !== c.id);
  if (editing.value === c.id) editing.value = null;
}
function svgPath(p: PathCommand[]) {
  let cur: Pt = [0, 0];
  return p
    .map((c) => {
      if (c[0] === 'M' || c[0] === 'L') {
        cur = [c[1], c[2]];
        return `${c[0]}${c[1]} ${c[2]}`;
      }
      if (c[0] === 'C') {
        cur = [c[5], c[6]];
        return `C${c.slice(1).join(' ')}`;
      }
      if (c[0] === 'A') {
        const g = arcGeom(cur, [c[1], c[2]], c[3]);
        cur = [c[1], c[2]];
        const large = Math.abs(c[3]) > 180 ? 1 : 0;
        const sweepFlag = g.sweep > 0 ? 1 : 0;
        return `A${g.r} ${g.r} 0 ${large} ${sweepFlag} ${c[1]} ${c[2]}`;
      }
      return 'Z';
    })
    .join(' ');
}
/** A few shapes to start from: a scalloped circle, a heart, a rounded square. */
function samples() {
  const add: { name: string; path: PathCommand[] }[] = [];
  // Scallops: 12 arcs round a circle.
  const sc: PathCommand[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i * 30 - 90) * (Math.PI / 180);
    const p: [number, number] = [20 * Math.cos(a), 20 * Math.sin(a)];
    sc.push(i ? ['A', ...p, -160] : ['M', ...p]);
  }
  sc.push(['Z']);
  add.push({ name: 'Scalloped circle', path: sc });
  add.push({
    name: 'Heart',
    path: [
      ['M', 0, -6],
      ['C', 0, -16, -20, -16, -20, -4],
      ['C', -20, 8, -4, 14, 0, 20],
      ['C', 4, 14, 20, 8, 20, -4],
      ['C', 20, -16, 0, -16, 0, -6],
      ['Z'],
    ],
  });
  add.push({
    name: 'Rounded square',
    path: [
      ['M', -14, -20],
      ['L', 14, -20],
      ['A', 20, -14, -90],
      ['L', 20, 14],
      ['A', 14, 20, -90],
      ['L', -14, 20],
      ['A', -20, 14, -90],
      ['L', -20, -14],
      ['A', -14, -20, -90],
      ['Z'],
    ],
  });
  customs.value = [
    ...customs.value,
    ...add
      .filter((a) => !customs.value.some((c) => c.name === a.name))
      .map((a, i) => ({
        id: `sample-${Date.now().toString(36)}-${i}`,
        name: a.name,
        ...normalize(a.path),
      })),
  ];
}

// --- Life ---
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    size.value = [Math.max(100, e!.contentRect.width), Math.max(100, e!.contentRect.height)];
    paint();
  });
  ro.observe(host.value!);
  fit();
});
onBeforeUnmount(() => ro?.disconnect());
watch([gridStep, snap], paint);
</script>

<style scoped>
.rail {
  flex: none;
}
.side {
  width: 290px;
  flex: none;
}
.board {
  height: 560px;
  border-radius: 6px;
  border: 1px solid rgba(128, 128, 128, 0.3);
  overflow: hidden;
}
canvas {
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  outline: none;
}
.hint {
  min-height: 18px;
}
</style>
