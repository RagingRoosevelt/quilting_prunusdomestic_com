<template>
  <!-- An FPP block's canvas (spec 056): the picture (with handles in the Picture step), the drawing
       and its no-split tools, suggestions to tap, sections and numbers, colors. Zoom and pan by
       wheel, pinch and drag (no buttons). -->
  <div ref="host" class="fpp-canvas" :class="cursor">
    <canvas
      ref="canvas"
      @pointerdown="vp.handlers.pointerdown"
      @pointermove="vp.handlers.pointermove"
      @pointerup="vp.handlers.pointerup"
      @pointercancel="vp.handlers.pointercancel"
      @pointerleave="vp.handlers.pointerleave"
      @wheel.prevent="vp.handlers.wheel"
      @contextmenu.prevent
    />
    <div v-if="readout.length" class="readout text-caption">
      <div v-for="(r, i) in readout" :key="i" :style="{ color: r.color }">{{ r.text }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { carveBlockers, detailBlockers, toCarve, toDetail } from '@/model/fpp/carve-lines';
import { computed, ref, shallowRef, watch } from 'vue';
import { useQuasar } from 'quasar';
import { useViewport, type World } from '@/composables/viewport';
import type { Fpp } from '@/composables/fpp';
import type { View } from '@/render/draw';
import { colorLookup, complement, drawBlock } from '@/render/draw';
import { glowGroup, spotGlow } from '@/render/glow';
import type { M } from '@/render/affine';
import { OVERLAY_TINT } from '@/model/targets';
import { spotKeys } from '@/editor/paint';
import { blockPaths } from '@/render/paths';
import { useEditorStore } from '@/stores/editor';
import type { RrqDoc } from '@/model/schema/project';
import type { Foundation, FppFrame, SeamBlock } from '@/model/schema/block';
import type { Pt } from '@/model/fpp/sew';
import { LETTERS } from '@/model/fpp/sew';
import { add, dist, inPoly, lerp, nearestOn, sub, dot } from '@/model/fpp/geom';
import {
  addSeam,
  deleteLine,
  deleteNode,
  dragTo,
  dropNode,
  hostsOf,
  isJoined,
  lineNear,
  newNode,
  nodeNear,
  runOn,
  splitAt,
  splitLine,
  startDrag,
  attached,
  joinLines,
  P,
  segOf,
  type Graph,
  type NodeDrag,
} from '@/model/fpp/graph';
import { gridOf, snapAt, type Snapped } from '@/model/fpp/snap';
import {
  edgeNear,
  fromImg,
  toImg,
  turnAbout,
  unitsPerPx,
  type PicFrame,
} from '@/model/fpp/picture';
import { fitToEdge, outlineArea } from '@/model/fpp/detail';
import { erase, labelsOf, paint, placeNumber, withProposal } from '@/model/fpp/sections';
import { SECTION_INKS, SECTION_TINTS } from '@/model/fpp/colors';
import { applyMask, brush, hiddenOverlay, maskCanvas, storeMask } from '@/render/fpp-mask';
import { drawFramed } from '@/render/fpp-picture';
import type { Asset } from '@/model/schema/shared';

const props = defineProps<{
  fpp: Fpp;
  doc: RrqDoc;
  block: SeamBlock;
  /** 'draw': the Draw tab's steps; 'color': the Color tab. */
  mode: 'draw' | 'color';
  coloringId: string | undefined;
  view: View | undefined;
  readonly: boolean;
}>();
const emit = defineEmits<{
  'update:view': [v: View];
  /** The picture's frame (block-normalized), as one undo step per `key`. */
  frame: [f: FppFrame, key: string];
  /** The picture turned to `deg` degrees (clockwise), one undo step per `key`. */
  rotate: [deg: number, key: string];
  /** New sections, one undo step per `key`. */
  /** New sections; `n`: the sewing number picked next (undo puts the picked one back). */
  foundation: [f: Foundation, key: string, n?: number];
  /** Color a patch with the picked chip (null: clear), one undo step per `key`. */
  /** Color tab: a patch tapped or painted over with the editor's color tool (`key`: a drag). */
  patch: [patchId: string, key?: string];
  /** The picture's new mask (null: none), one undo step per `key`. */
  mask: [mask: Asset | null, key: string];
  /** Something to tell the quilter. */
  say: [message: string];
}>();

const $q = useQuasar();
const editor = useEditorStore();
const host = ref<HTMLDivElement>();
const canvas = ref<HTMLCanvasElement>();
const F = computed(() => props.fpp);
const size = computed(() => props.block.size);
const step = computed(() => (props.mode === 'color' ? 'color' : editor.fppStep));
/** Pan only: the Pan tool (the Color tab uses the block editor's color tools). */
const panning = () =>
  props.mode === 'color' ? editor.blockTool === 'pan' : editor.fppTool === 'pan';
const drawing = computed(
  () => props.mode === 'draw' && (step.value === 'carve' || step.value === 'detail'),
);

// --- Transient state (never in the document) ---
const live = shallowRef<Graph | null>(null);
let nodeDrag: NodeDrag | null = null;
/** Move line: its two ends' drags (each slides along a line it sits on), where they and the pointer
 *  started, and what snapping leaves out. */
let lineMove: { da: NodeDrag; db: NodeDrag; a0: Pt; b0: Pt; grab: Pt; skip: Set<string> } | null =
  null;
const lineDrag = shallowRef<{ a: Pt; b: Pt; aSnap: Snapped; snap: Snapped; raw: Pt } | null>(null);
const snapShown = shallowRef<{ s: Snapped; raw: Pt } | null>(null);
const framePreview = shallowRef<PicFrame | null>(null);
let frameDrag: {
  kind: 'move' | 'corner' | 'rotate';
  from: Pt;
  start: PicFrame;
  corner: number;
} | null = null;
const hot = ref(-1);
/** Painting the mask: the canvas being painted and the last brush point (mask pixels). */
let maskLive: HTMLCanvasElement | null = null;
let maskLast: [number, number] | null = null;
/** The pointer over the picture, for the brush's ring. */
const brushAt = shallowRef<Pt | null>(null);
const hoverPatch = ref<string | null>(null);
let paintKey = '';
/** Straighten: the first line tapped (its id), waiting for the second. */
const straightFirst = ref<string | null>(null);
/** Lines keeping a tapped line from switching carve / detail, marked for a few seconds. */
const blockers = ref<string[]>([]);
let blockTimer = 0;
function flash(ids: string[]) {
  blockers.value = ids;
  window.clearTimeout(blockTimer);
  blockTimer = window.setTimeout(() => ((blockers.value = []), vp.schedule()), 3000);
  vp.schedule();
  return ids.length;
}
watch(
  () => editor.fppTool,
  (t) => {
    straightFirst.value = null;
    // Picking Straighten shows the almost-straight lines (the switch turns on).
    const view = F.value.prefs.value.view;
    if (t === 'straighten' && !view.bends) F.value.setPrefs('view', { ...view, bends: true });
  },
);
let lastPainted: string | undefined;
let paintFoundation: Foundation | undefined;
const TAP = 18;

const cursor = computed(() =>
  panning() ? 'cursor-grab' : drawing.value ? 'cursor-crosshair' : 'cursor-pointer',
);

const vp = useViewport({
  host,
  canvas,
  getView: () => props.view,
  setView: (v) => emit('update:view', v),
  bounds: () => {
    const fr = F.value.frame.value;
    const [w, h] = size.value;
    const b: [number, number, number, number] = [0, 0, w, h];
    if (step.value === 'picture' && fr)
      return [
        Math.min(0, fr.x),
        Math.min(0, fr.y),
        Math.max(w, fr.x + fr.w),
        Math.max(h, fr.y + fr.h),
      ];
    return b;
  },
  draw,
  panOnly: () => panning(),
  onTap,
  onHover,
  onDragStart,
  onDrag,
  onDragEnd,
  holdHover: () => false,
});
const px = (n: number) => n * vp.worldPerPx();

watch(
  () => [
    props.block,
    props.coloringId,
    props.doc,
    props.view,
    props.mode,
    editor.fppStep,
    editor.fppTool,
    editor.fppPictureTool,
    F.value.shown.value,
    editor.fppPick.hotSection,
    editor.fppPick.hotNumber,
    editor.fppPick.peek,
    editor.fppPick.approach,
    editor.fppPick.alt,
    editor.fppPick.lit,
    editor.spotPaints,
    F.value.prefs.value,
    F.value.picture.value,
    F.value.carve.value,
    F.value.detail.value,
    $q.dark.isActive,
  ],
  () => vp.schedule(),
  { deep: false },
);

// --- Snapping ---
const edgeFn = computed(() => {
  const w = F.value.work.value,
    m = F.value.mapping.value;
  if (!w || !m) return undefined;
  return (p: Pt, r: number) => {
    const q = edgeNear(w, toImg(m, p), r / unitsPerPx(m));
    return q && fromImg(m, q);
  };
});
function snap(g: Graph, p: Pt, froms: Pt[] = [], skip?: Set<string>): Snapped {
  return snapAt(g, p, F.value.prefs.value.snap, px, {
    froms,
    skip,
    edge: edgeFn.value,
    lattice: F.value.lattice.value,
  });
}

// --- Gestures ---
function onHover(p: World | null) {
  if (step.value === 'picture' && brushTool()) {
    brushAt.value = p ? [p[0], p[1]] : null;
    vp.schedule();
  }
  if (!p) {
    hot.value = -1;
    hoverPatch.value = null;
    vp.schedule();
    return;
  }
  const i = suggestionAt(p);
  if (i !== hot.value) {
    hot.value = i;
    vp.schedule();
  }
}
/** The suggestion under p (by its middle part), or -1. */
function suggestionAt(p: Pt): number {
  if (!drawing.value || props.readonly) return -1;
  let best = -1,
    bd = px(12);
  F.value.suggestions.value.forEach((s, i) => {
    const q = nearestOn([[lerp(s[0], s[1], 0.1), lerp(s[0], s[1], 0.9)]], p, bd);
    if (q && dist(q, p) < bd) {
      bd = dist(q, p);
      best = i;
    }
  });
  return best;
}
const patchAt = (p: Pt) => F.value.patches.value.find((q) => inPoly(q.poly, p));

function onTap(w: World) {
  const p: Pt = [w[0], w[1]];
  if (props.readonly) return;
  if (props.mode === 'color') {
    const f = patchAt(p);
    if (f) emit('patch', f.id);
    return;
  }
  if (step.value === 'sections') return labelTap(p);
  if (!drawing.value) return;
  const tool = editor.fppTool;
  // A suggestion tapped: added (Line or Vertex tool).
  if (tool === 'line' || tool === 'vertex') {
    const i = suggestionAt(p);
    if (i >= 0) {
      const s = F.value.suggestions.value[i]!;
      const g = F.value.graph();
      if (addSeam(g, s[0], s[1])) F.value.commit(g);
      return;
    }
  }
  if (tool === 'line' && step.value === 'detail' && F.value.prefs.value.detail.mode === 'outline')
    return outlineTap(p);
  const g = F.value.graph();
  const node = nodeNear(g, p, px(TAP));
  if (tool === 'straighten') {
    // Two taps: the first line, then the other; the lines from one to the other become one.
    const l = lineNear(g, p, px(TAP));
    if (!l) return;
    const first = straightFirst.value && g.lines.find((x) => x.id === straightFirst.value);
    if (!first || first.id === l.id) {
      straightFirst.value = l.id;
      vp.schedule();
      return;
    }
    straightFirst.value = null;
    if (joinLines(g, first, l)) F.value.commit(g);
    else
      emit(
        'say',
        'Those lines aren’t one line carrying on (each turn under 10°), so there’s nothing to straighten.',
      );
    vp.schedule();
    return;
  }
  if (tool === 'carve') {
    const l = lineNear(g, p, px(TAP));
    if (!l) return;
    const carve = F.value.carveLines.value;
    if (step.value === 'carve') {
      // In Carve every line shown is a carve line: back to a detail line.
      const c = toDetail(g, carve, l.id, F.value.tol());
      if (c) return F.value.commit(g, c);
      const n = flash(detailBlockers(g, carve, l.id, F.value.tol()));
      emit(
        'say',
        `${n > 1 ? `${n} other carve lines end` : 'Another carve line ends'} on that one (marked in red); make ${n > 1 ? 'them' : 'it'} a detail line first.`,
      );
      return;
    }
    const c = toCarve(g, carve, l.id, F.value.tol());
    if (c) return F.value.commit(g, c);
    if (carve.has(l.id)) return emit('say', 'That is a carve line already.');
    emit(
      'say',
      flash(carveBlockers(g, carve, l.id, F.value.tol()))
        ? 'An end of that line is on a detail line (marked in red), not a carve line or the edge; make that one a carve line first.'
        : 'An end of that line isn’t on a carve line or the block’s edge.',
    );
    return;
  }
  if (tool === 'vertex') {
    if (node) return;
    newNode(g, snap(g, p).p);
    F.value.commit(g);
  } else if (tool === 'split') {
    if (node) {
      if (!splitAt(g, node))
        emit('say', 'That node isn’t sitting along a line, so there’s nothing to split.');
      else F.value.commit(g);
      return;
    }
    const l = lineNear(g, p, px(TAP));
    if (!l) return;
    const [a, b] = [g.nodes.get(l.a)!, g.nodes.get(l.b)!];
    let q = nearestOn([[a, b]], p, Infinity)!;
    // At a crossing when one is near.
    const s = snap(g, p);
    if (s.kind === 'node' && nearestOn([[a, b]], s.p, 1e-6)) q = s.p;
    if (splitLine(g, l, q)) F.value.commit(g);
  } else if (tool === 'delete') {
    if (node) deleteNode(g, node);
    else {
      const l = lineNear(g, p, px(TAP));
      if (!l) return;
      deleteLine(g, l);
    }
    F.value.commit(g);
  }
}

function outlineTap(p: Pt) {
  const w = F.value.work.value,
    m = F.value.mapping.value;
  if (!w || !m) return emit('say', 'Outlining needs a picture.');
  const d = F.value.prefs.value.detail;
  const r = outlineArea(w, m, p, d.tol, px(d.simp), F.value.outline.value);
  if ('why' in r) return emit('say', r.why);
  const g = F.value.graph();
  const poly = r.poly.map(
    (q) => snapAt(g, q, F.value.prefs.value.snap, px, { lattice: F.value.lattice.value }).p,
  );
  let added = false;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    if (dist(a, b) > 1e-6) added = addSeam(g, a, b) || added;
  });
  if (added) F.value.commit(g);
}

// Sections: a tap places the picked number and moves on; painting and erasing go by drag too.
function labelTap(p: Pt) {
  const f = patchAt(p);
  if (!f) return;
  const pick = editor.fppPick;
  pick.peek = false;
  const key = `fpp-label-${Date.now()}`;
  const fo = F.value.foundation.value;
  if (pick.erase) {
    const r = erase(fo, f.id);
    if (r) emit('foundation', r, key);
  } else if (pick.n === null) {
    const r = paint(fo, f.id, pick.s);
    if (r) emit('foundation', r, key);
  } else {
    emit('foundation', placeNumber(fo, f.id, pick.s, pick.n), key, pick.n + 1);
  }
}

function onDragStart(w: World): boolean {
  const p: Pt = [w[0], w[1]];
  if (props.readonly) return false;
  if (props.mode === 'color') {
    // Only Paint paints by dragging (as on other blocks); Spray and the eyedropper take taps.
    if (editor.blockTool !== 'paint') return false;
    paintKey = `fpp-paint-${Date.now()}`;
    lastPainted = patchAt(p)?.id;
    if (lastPainted) emit('patch', lastPainted, paintKey);
    return true;
  }
  if (step.value === 'picture')
    return editor.fppPictureTool === 'move'
      ? frameStart(p)
      : editor.fppPictureTool === 'rotate'
        ? rotateStart(p)
        : maskStart(p);
  if (step.value === 'sections') {
    const pick = editor.fppPick;
    if (pick.n !== null && !pick.erase) return false;
    paintKey = `fpp-label-${Date.now()}`;
    paintFoundation = F.value.foundation.value;
    pick.peek = false;
    paintOver(p);
    return true;
  }
  if (!drawing.value) return false;
  const tool = editor.fppTool;
  const g = F.value.graph();
  if (tool === 'line') {
    const s = snap(g, p);
    lineDrag.value = { a: s.p, b: s.p, aSnap: s, snap: s, raw: p };
    live.value = g;
    return true;
  }
  if (tool === 'vertex') {
    let n = nodeNear(g, p, px(TAP));
    if (!n) n = newNode(g, snap(g, p).p);
    nodeDrag = startDrag(g, n);
    live.value = g;
    return true;
  }
  if (tool === 'move') {
    const l = lineNear(g, p, px(TAP));
    if (!l) return false;
    const [da, db] = [startDrag(g, l.a), startDrag(g, l.b)];
    const grab = nearestOn([segOf(g, l)], p, Infinity) ?? p;
    lineMove = {
      da,
      db,
      a0: P(g, l.a),
      b0: P(g, l.b),
      grab,
      skip: new Set([...da.skip, ...db.skip]),
    };
    live.value = g;
    return true;
  }
  return false;
}
function onDrag(w: World) {
  const p: Pt = [w[0], w[1]];
  if (props.mode === 'color') {
    const f = patchAt(p);
    if (f && f.id !== lastPainted) emit('patch', (lastPainted = f.id), paintKey);
    return;
  }
  if (frameDrag) return frameMove(p);
  if (maskLive) return maskMove(p);
  if (step.value === 'sections') return paintOver(p);
  const g = live.value;
  if (!g) return;
  if (lineDrag.value) {
    const s = snap(g, p, [lineDrag.value.a]);
    lineDrag.value = { ...lineDrag.value, b: s.p, snap: s, raw: p };
    snapShown.value = { s, raw: p };
  } else if (lineMove) {
    // The grabbed point snaps; both ends move by as much, each sliding along a line it sits on.
    const m = lineMove;
    const s = snap(g, p, [], m.skip);
    const d = sub(s.p, m.grab);
    for (const [nd, o] of [
      [m.da, m.a0],
      [m.db, m.b0],
    ] as const) {
      const q = add(o, d);
      dragTo(g, nd, q, q, Infinity);
    }
    snapShown.value = { s, raw: p };
    live.value = { ...g };
  } else if (nodeDrag) {
    const s = snap(g, p, nodeDrag.froms, nodeDrag.skip);
    if (dragTo(g, nodeDrag, s.p, p, px(40))) emit('say', 'Pulled off the line it sat on.');
    snapShown.value = { s, raw: p };
    live.value = { ...g };
  }
  vp.schedule();
}
function onDragEnd() {
  if (props.mode === 'color') return;
  if (frameDrag) return frameEnd();
  if (maskLive) return void maskEnd();
  if (step.value === 'sections') {
    paintFoundation = undefined;
    return;
  }
  const g = live.value;
  const ld = lineDrag.value;
  live.value = null;
  lineDrag.value = null;
  snapShown.value = null;
  if (g && ld && dist(ld.a, ld.b) > px(6)) {
    let [a, b]: [Pt, Pt] = [ld.a, ld.b];
    const pr = F.value.prefs.value;
    const w = F.value.work.value,
      m = F.value.mapping.value;
    if (step.value === 'detail' && pr.detail.mode === 'fit' && w && m)
      [a, b] = fitToEdge(
        w,
        m,
        a,
        b,
        px(pr.detail.band),
        F.value.drawn.value,
        [!!ld.aSnap.kind, !!ld.snap.kind],
        px(40),
      );
    if (pr.runOn) [a, b] = runOn(g, a, b);
    if (addSeam(g, a, b)) F.value.commit(g);
  } else if (g && nodeDrag) {
    dropNode(g, nodeDrag.n);
    F.value.commit(g);
  } else if (g && lineMove) {
    // Each end dropped on a node joins it.
    for (const n of [lineMove.da.n, lineMove.db.n]) if (g.nodes.has(n)) dropNode(g, n);
    F.value.commit(g);
  }
  nodeDrag = null;
  lineMove = null;
  vp.schedule();
}
function paintOver(p: Pt) {
  const f = patchAt(p);
  if (!f) return;
  const pick = editor.fppPick;
  const r = pick.erase ? erase(paintFoundation, f.id) : paint(paintFoundation, f.id, pick.s);
  if (!r) return;
  paintFoundation = r;
  emit('foundation', r, paintKey);
}

// --- The picture's handles (Picture step) ---
const shownFrame = () => framePreview.value ?? F.value.frame.value;
const brushTool = () => editor.fppPictureTool === 'keep' || editor.fppPictureTool === 'remove';
/** The frame's corners, unturned (in the picture's own directions). */
const plainCorners = (f: PicFrame): Pt[] => [
  [f.x, f.y],
  [f.x + f.w, f.y],
  [f.x + f.w, f.y + f.h],
  [f.x, f.y + f.h],
];
/** The frame's corners on the block (turned with the picture). */
const corners = (f: PicFrame): Pt[] => plainCorners(f).map((q) => turnAbout(f, q, f.rot ?? 0));
function frameStart(p: Pt): boolean {
  const f = F.value.frame.value;
  if (!f) return false;
  const c = corners(f).findIndex((q) => dist(q, p) < px(16));
  const mid: Pt = [f.x + f.w / 2, f.y + f.h / 2];
  if (c >= 0) frameDrag = { kind: 'corner', from: p, start: f, corner: c };
  else if (dist(mid, p) < px(22) || inPoly(corners(f), p))
    frameDrag = { kind: 'move', from: p, start: f, corner: -1 };
  else return false;
  return true;
}
function frameMove(p: Pt) {
  const d = frameDrag!;
  const s = d.start;
  if (d.kind === 'move') {
    framePreview.value = { ...s, x: s.x + p[0] - d.from[0], y: s.y + p[1] - d.from[1] };
  } else if (d.kind === 'rotate') {
    // Turned by the pointer's angle about the middle, in steps (default 15°).
    const mid: Pt = [s.x + s.w / 2, s.y + s.h / 2];
    const ang = (q: Pt) => (Math.atan2(q[1] - mid[1], q[0] - mid[0]) * 180) / Math.PI;
    const stepDeg = F.value.prefs.value.view.rotStep;
    const raw = (s.rot ?? 0) + ang(p) - ang(d.from);
    framePreview.value = { ...s, rot: normDeg(Math.round(raw / stepDeg) * stepDeg) };
  } else {
    // The opposite corner stays; the picture keeps its proportions. Worked in the picture's own
    // (unturned) directions, then put back where the opposite corner was.
    const rot = s.rot ?? 0;
    const q = turnAbout(s, p, -rot);
    const opp = plainCorners(s)[(d.corner + 2) % 4]!;
    const v = sub(q, opp);
    const diag: Pt = sub(plainCorners(s)[d.corner]!, opp);
    const k = Math.max(0.05, dot(v, diag) / dot(diag, diag));
    const w = s.w * k,
      h = s.h * k;
    const x = Math.min(opp[0], opp[0] + diag[0] * k),
      y = Math.min(opp[1], opp[1] + diag[1] * k);
    const c = turnAbout(s, [x + w / 2, y + h / 2], rot);
    framePreview.value = { x: c[0] - w / 2, y: c[1] - h / 2, w, h, rot };
  }
  vp.schedule();
}
function rotateStart(p: Pt): boolean {
  const f = F.value.frame.value;
  if (!f) return false;
  frameDrag = { kind: 'rotate', from: p, start: f, corner: -1 };
  return true;
}
/** Degrees in (-180, 180]. */
const normDeg = (d: number) => {
  const r = ((((d + 180) % 360) + 360) % 360) - 180;
  return r === -180 ? 180 : r;
};
function frameEnd() {
  const f = framePreview.value;
  const kind = frameDrag?.kind;
  frameDrag = null;
  framePreview.value = null;
  if (!f) return;
  if (kind === 'rotate') return emit('rotate', f.rot ?? 0, `fpp-rotate-${Date.now()}`);
  const [w, h] = size.value;
  emit('frame', { x: f.x / w, y: f.y / h, w: f.w / w, h: f.h / h }, `fpp-frame-${Date.now()}`);
}

// --- Painting the picture's mask (Picture step: Keep and Remove brushes) ---
/** The mask's size: the one there, or the kept picture's. */
function maskSize(): [number, number] | null {
  const m = F.value.mask.value,
    bm = F.value.picture.value?.bitmap;
  return m ? [m.width, m.height] : bm ? [bm.width, bm.height] : null;
}
/** A block point in mask pixels. */
function toMask(p: Pt): [number, number] | null {
  const fr = F.value.frame.value,
    sz = maskSize();
  if (!fr || !sz) return null;
  const q = turnAbout(fr, p, -(fr.rot ?? 0));
  return [((q[0] - fr.x) / fr.w) * sz[0], ((q[1] - fr.y) / fr.h) * sz[1]];
}
const brushPx = () => {
  const fr = F.value.frame.value,
    sz = maskSize();
  return fr && sz ? (px(F.value.prefs.value.view.brush) / fr.w) * sz[0] : 10;
};
function maskStart(p: Pt): boolean {
  const sz = maskSize(),
    q = toMask(p);
  if (!sz || !q) return false;
  maskLive = maskCanvas(sz[0], sz[1], F.value.mask.value);
  maskLast = q;
  brush(maskLive, q, q, brushPx(), editor.fppPictureTool === 'keep');
  vp.schedule();
  return true;
}
function maskMove(p: Pt) {
  const q = toMask(p);
  brushAt.value = p;
  if (!q || !maskLive || !maskLast) return;
  brush(maskLive, maskLast, q, brushPx(), editor.fppPictureTool === 'keep');
  maskLast = q;
  vp.schedule();
}
async function maskEnd() {
  const c = maskLive;
  maskLast = null;
  if (!c) return;
  try {
    emit('mask', await storeMask(c), `fpp-mask-${Date.now()}`);
  } catch {
    emit('say', 'The mask couldn’t be kept.');
  }
  maskLive = null;
  vp.schedule();
}

// --- Drawing ---
const readout = ref<{ text: string; color: string }[]>([]);
const KIND_COLOR = (kind: string | null) =>
  !kind
    ? '#1976d2'
    : kind === 'node'
      ? '#6a1b9a'
      : kind === 'grid'
        ? '#616161'
        : kind === 'picture edge'
          ? '#d81b60'
          : kind.includes('+')
            ? '#000'
            : kind === 'line'
              ? '#ef8f00'
              : kind.startsWith('in line')
                ? '#2e7d32'
                : kind.startsWith('level') || kind.startsWith('plumb')
                  ? '#1565c0'
                  : '#ad1457';

function draw(ctx: CanvasRenderingContext2D, view: View, dpr: number) {
  const dark = $q.dark.isActive;
  const c = ctx.canvas;
  ctx.clearRect(0, 0, c.width, c.height);
  const k = dpr * view.scale;
  ctx.setTransform(k, 0, 0, k, dpr * view.tx, dpr * view.ty);
  const onePx = 1 / view.scale;
  const fpp = F.value;
  const pr = fpp.prefs.value;
  const b = props.block;
  const ink = dark ? '#eee' : '#111';
  const outline = new Path2D();
  fpp.outline.value.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  outline.closePath();

  // The picture, below or above the patches.
  const pic = fpp.picture.value?.bitmap;
  const fr = shownFrame();
  const drawPicture = () => {
    if (!pic || !fr || !pr.view.picture) return;
    ctx.save();
    ctx.globalAlpha = pr.view.pictureOpacity;
    // Outside the Picture step the picture shows only within the block.
    if (step.value !== 'picture') ctx.clip(outline);
    // Picture step, painting the mask (Mask, Reveal) or with the background hidden: the whole
    // picture, the hidden part covered in the mask's color at its opacity, so what's hidden can still
    // be seen. Else the picture as shown (hidden part clear, so patches show through).
    const mask = maskLive ?? fpp.mask.value;
    const r = fpp.reference.value;
    if (
      step.value === 'picture' &&
      (editor.fppPictureTool === 'keep' || editor.fppPictureTool === 'remove' || pr.view.mask) &&
      mask &&
      r
    ) {
      drawFramed(ctx, pic, fr);
      const key = maskLive ? undefined : `${r.image.sha256}:${r.mask?.sha256 ?? ''}`;
      ctx.globalAlpha = pr.view.pictureOpacity * pr.view.maskOpacity;
      drawFramed(ctx, hiddenOverlay(mask, pic.width, pic.height, pr.view.maskColor, key), fr);
    } else {
      const src = maskLive ? applyMask(pic, maskLive) : (fpp.shown.value ?? pic);
      drawFramed(ctx, src, fr);
    }
    ctx.restore();
  };
  if (pr.view.below || step.value === 'picture') drawPicture();

  // Patches: colors only in the Color tab; section tints in Sections; else plain.
  const labels = labelsShown();
  let spotLit: ReturnType<typeof drawBlock> = undefined;
  /** Labelled by the quilter (a proposal's patches show faded). */
  const own = (id: string) => fpp.labels.value.has(id);
  if (props.mode === 'color') {
    ctx.save();
    ctx.globalAlpha = pr.view.patchOpacity;
    const coloring = b.colorings.find((x) => x.id === props.coloringId);
    const lit: ReturnType<typeof drawBlock> = drawBlock(
      ctx,
      b,
      coloring,
      colorLookup(props.doc, [], { ctx, devicePerUnit: k }),
      {
        outlines: false,
        lineWidth: onePx,
        dark,
        spot: spotKeys(editor.spotPaints),
      },
    );
    ctx.restore();
    spotLit = lit;
  } else if (step.value !== 'picture') {
    const paths = new Map(blockPaths(b).map((x) => [x.id, x.path]));
    for (const p of fpp.patches.value) {
      const path = paths.get(p.id);
      if (!path) continue;
      const l = labels.map.get(p.id);
      ctx.fillStyle =
        step.value === 'sections' && l
          ? SECTION_TINTS[l.s % SECTION_TINTS.length]!
          : dark
            ? '#2f2f2f'
            : '#ffffff';
      ctx.globalAlpha = pr.view.below ? 0.45 : labels.ghost && !own(p.id) ? 0.6 : 1;
      ctx.fill(path);
      ctx.globalAlpha = 1;
    }
  }
  if (!pr.view.below && step.value !== 'picture') drawPicture();
  // A color pointed at (a chip, the palette): its patches glow, as in the block editor.
  // Over the picture, so it shows whichever is on top.
  const spot = spotLit;
  if (spot) {
    const at: M = [k, 0, 0, k, dpr * view.tx, dpr * view.ty];
    const rest = blockPaths(b).flatMap((p) => (spot.includes(p) ? [] : [{ path: p.path, m: at }]));
    glowGroup(
      ctx,
      spot.map((p) => ({ path: p.path, m: at })),
      [...rest, { path: outline, m: at }],
      dpr,
      spotGlow(complement(OVERLAY_TINT, 120)),
    );
    ctx.setTransform(k, 0, 0, k, dpr * view.tx, dpr * view.ty);
  }

  // Grid points while drawing (Carve, Detail), inside the block, as the block editor's: only
  // when they'd be at least 6 px apart.
  if (
    props.mode === 'draw' &&
    (step.value === 'carve' || step.value === 'detail') &&
    pr.snap.grid.on
  ) {
    const { o, s, size } = gridOf(fpp.outline.value, pr.snap);
    const lat = fpp.lattice.value;
    if (lat) {
      // A shaped block: the block editor's triangle grid, faint lines inside the outline.
      ctx.save();
      ctx.clip(outline);
      ctx.beginPath();
      for (const [a, bb] of lat.lines()) {
        ctx.moveTo(...a);
        ctx.lineTo(...bb);
      }
      ctx.lineWidth = onePx;
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)';
      ctx.stroke();
      ctx.restore();
    } else if (s[0] / onePx >= 6 && s[1] / onePx >= 6) {
      ctx.save();
      ctx.clip(outline);
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)';
      const r = 1.5 * onePx;
      for (let x = o[0]; x <= o[0] + size[0] + 1e-9; x += s[0])
        for (let y = o[1]; y <= o[1] + size[1] + 1e-9; y += s[1])
          ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.restore();
    }
  }

  // Lines and the outline.
  const g = live.value ?? fpp.current.value;
  const line = (a: Pt, bb: Pt, color: string, width: number, dash: number[] = []) => {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(bb[0], bb[1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width * onePx;
    ctx.setLineDash(dash.map((d) => d * onePx));
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.setLineDash([]);
  };
  // Carve and Detail: carve lines in their own color, detail lines in ink.
  const inks = fpp.inks.value;
  const tinted = props.mode === 'draw' && (step.value === 'carve' || step.value === 'detail');
  const carved = fpp.carveLines.value;
  if (g)
    for (const l of g.lines)
      line(
        g.nodes.get(l.a)!,
        g.nodes.get(l.b)!,
        tinted ? (carved.has(l.id) ? inks.carve : inks.detail) : ink,
        2,
      );
  // Almost-straight lines: the two lines at each slight bend, and a ring at the bend.
  if (g && props.mode === 'draw' && step.value !== 'picture')
    for (const bnd of fpp.bends.value) {
      for (const l of bnd.lines) line(g.nodes.get(l.a)!, g.nodes.get(l.b)!, '#fb8c00', 4);
      const q = g.nodes.get(bnd.n)!;
      ctx.beginPath();
      ctx.arc(q[0], q[1], 10 * onePx, 0, Math.PI * 2);
      ctx.strokeStyle = '#fb8c00';
      ctx.lineWidth = 2.5 * onePx;
      ctx.stroke();
    }
  // The lines keeping a line from switching carve / detail.
  if (g)
    for (const l of g.lines.filter((x) => blockers.value.includes(x.id)))
      line(g.nodes.get(l.a)!, g.nodes.get(l.b)!, '#e53935', 6);
  // Straighten: the first line tapped, waiting for the other.
  const sf = editor.fppTool === 'straighten' && g?.lines.find((l) => l.id === straightFirst.value);
  if (sf && g) line(g.nodes.get(sf.a)!, g.nodes.get(sf.b)!, '#1976d2', 5);
  ctx.lineWidth = 3 * onePx;
  ctx.strokeStyle = ink;
  ctx.stroke(outline);

  // Suggestions (Carve, Detail): numbered dashed lines; the hovered one shows what it cuts off.
  if (drawing.value) {
    const sug = fpp.suggestions.value;
    const pieces = step.value === 'carve' ? fpp.carve.value.list.map((x) => x.piece) : [];
    sug.forEach((s, i) => {
      const piece = pieces[i];
      if (i === hot.value && piece) {
        ctx.beginPath();
        piece.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,235,59,0.45)';
        ctx.fill();
      }
      const color = step.value === 'carve' ? '#ff6f00' : '#00897b';
      line(s[0], s[1], color, i === hot.value ? 4 : 2.5, [6, 4]);
      text(ctx, lerp(s[0], s[1], 0.5), String(i + 1), 13 * onePx, color);
    });
    if (step.value === 'carve')
      for (const p of fpp.patches.value)
        if (fpp.carve.value.done.has(p.id))
          text(ctx, p.m, '✓', fit(p.poly, '✓', 20, onePx), '#2e7d32');
  }

  // Node markers: split or bend (white), sitting along a line (blue diamond), loose end (orange),
  // alone (grey).
  if (drawing.value && g)
    for (const [id, q] of g.nodes) {
      const deg = attached(g, id).length,
        on = hostsOf(g, id).length > 0;
      const r = (deg === 1 && !isJoined(g, id) ? 4 : 3) * onePx;
      ctx.beginPath();
      if (on) {
        ctx.moveTo(q[0], q[1] - r * 1.3);
        ctx.lineTo(q[0] + r * 1.3, q[1]);
        ctx.lineTo(q[0], q[1] + r * 1.3);
        ctx.lineTo(q[0] - r * 1.3, q[1]);
        ctx.closePath();
        ctx.fillStyle = '#64b5f6';
      } else {
        ctx.arc(q[0], q[1], r, 0, Math.PI * 2);
        ctx.fillStyle = deg === 1 && !isJoined(g, id) ? '#ff9800' : deg === 0 ? '#bdbdbd' : '#fff';
      }
      ctx.fill();
      ctx.lineWidth = onePx;
      ctx.strokeStyle = '#111';
      ctx.stroke();
    }

  // What's being drawn: the line (and where it runs on to), snap guides and marker, rings.
  const ld = lineDrag.value;
  const lines: { text: string; color: string }[] = [];
  if (ld && g) {
    if (pr.runOn && dist(ld.a, ld.b) > px(6)) {
      const [ea, eb] = runOn(g, ld.a, ld.b);
      line(ea, eb, '#1976d2', 2, []);
    }
    line(ld.a, ld.b, '#1976d2', 3, [6, 4]);
    const ang = (
      ((-Math.atan2(ld.b[1] - ld.a[1], ld.b[0] - ld.a[0]) * 180) / Math.PI + 360) %
      180
    ).toFixed(1);
    lines.push({ text: `${dist(ld.a, ld.b).toFixed(2)} at ${ang}°`, color: ink });
  }
  const sh = snapShown.value;
  if (sh) {
    for (const gd of sh.s.guides) {
      if (gd.seg) line(gd.seg[0], gd.seg[1], KIND_COLOR(gd.kind), 4, []);
      else {
        const t = dot(sub(sh.s.p, gd.a), gd.d);
        const L = Math.max(...size.value) * 0.08 * Math.sign(t || 1);
        line(
          gd.a,
          [gd.a[0] + gd.d[0] * (t + L), gd.a[1] + gd.d[1] * (t + L)],
          KIND_COLOR(gd.kind),
          1.5,
          [3, 3],
        );
      }
    }
    if (sh.s.kind) {
      ctx.beginPath();
      ctx.arc(sh.s.p[0], sh.s.p[1], 5 * onePx, 0, Math.PI * 2);
      ctx.lineWidth = 2 * onePx;
      ctx.strokeStyle = KIND_COLOR(sh.s.kind);
      ctx.stroke();
      lines.unshift({ text: `Snapped: ${sh.s.kind}`, color: KIND_COLOR(sh.s.kind) });
    }
  }
  readout.value = lines;

  // Labels: sections and numbers (Sections; Color when wanted), and what a picker hover lights.
  if (
    labels.map.size &&
    (step.value === 'sections' || (props.mode === 'color' && pr.colours.labels))
  ) {
    const bad = labels.bad;
    for (const p of fpp.patches.value) {
      const l = labels.map.get(p.id);
      if (bad.has(p.id)) outlinePatch(ctx, p.poly, '#d32f2f', 5 * onePx);
      if (!l) continue;
      const t = `${LETTERS[l.s]}${l.n ?? ''}`;
      ctx.save();
      const proposed = labels.ghost && !own(p.id);
      if (proposed) ctx.globalAlpha = 0.55;
      text(
        ctx,
        p.m,
        t,
        fit(p.poly, t, 26, onePx),
        SECTION_INKS[l.s % SECTION_INKS.length]!,
        proposed,
      );
      ctx.restore();
    }
  }
  // What a status message's Show button marks: patches, points (rings), seams.
  const lit = editor.fppPick.lit;
  if (step.value === 'sections' && lit) {
    const ids = new Set(lit.ids ?? []);
    for (const p of fpp.patches.value)
      if (ids.has(p.id)) outlinePatch(ctx, p.poly, '#e53935', 5 * onePx);
    ctx.strokeStyle = '#e53935';
    ctx.lineCap = 'round';
    ctx.lineWidth = 6 * onePx;
    ctx.beginPath();
    for (const [a, b] of lit.segs ?? []) {
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
    ctx.lineWidth = 3 * onePx;
    for (const q of lit.at ?? []) {
      ctx.beginPath();
      ctx.arc(q[0], q[1], 12 * onePx, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const hs = editor.fppPick.hotSection,
    hn = editor.fppPick.hotNumber;
  if (step.value === 'sections' && hs !== null)
    for (const p of fpp.patches.value) {
      const l = labels.map.get(p.id);
      if (l && l.s === hs && (hn === null || l.n === hn))
        outlinePatch(ctx, p.poly, '#ffb300', 6 * onePx);
    }

  // The picture's handles: a move handle in the middle, resize handles at the corners.
  if (step.value === 'picture' && fr && !props.readonly && editor.fppPictureTool === 'rotate') {
    // The turned outline, and the angle at the middle.
    ctx.lineWidth = 1.5 * onePx;
    ctx.setLineDash([5 * onePx, 4 * onePx]);
    ctx.strokeStyle = '#1976d2';
    ctx.beginPath();
    corners(fr).forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, [fr.x + fr.w / 2, fr.y + fr.h / 2], `${fr.rot ?? 0}°`, 18 * onePx, '#1976d2');
  }
  if (step.value === 'picture' && fr && !props.readonly && editor.fppPictureTool === 'move') {
    ctx.lineWidth = 1.5 * onePx;
    ctx.setLineDash([5 * onePx, 4 * onePx]);
    ctx.strokeStyle = '#1976d2';
    ctx.beginPath();
    corners(fr).forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    for (const q of corners(fr)) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(q[0] - 6 * onePx, q[1] - 6 * onePx, 12 * onePx, 12 * onePx);
      ctx.strokeRect(q[0] - 6 * onePx, q[1] - 6 * onePx, 12 * onePx, 12 * onePx);
    }
    const mid: Pt = [fr.x + fr.w / 2, fr.y + fr.h / 2];
    ctx.beginPath();
    ctx.arc(mid[0], mid[1], 14 * onePx, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(25,118,210,0.9)';
    ctx.fill();
    // A four-way arrow drawn as paths (a glyph's centre varies by font).
    const a = 9 * onePx,
      h = 3.5 * onePx;
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    ctx.lineWidth = 2 * onePx;
    ctx.beginPath();
    ctx.moveTo(mid[0] - a + h, mid[1]);
    ctx.lineTo(mid[0] + a - h, mid[1]);
    ctx.moveTo(mid[0], mid[1] - a + h);
    ctx.lineTo(mid[0], mid[1] + a - h);
    ctx.stroke();
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const tip: Pt = [mid[0] + dx * a, mid[1] + dy * a];
      ctx.beginPath();
      ctx.moveTo(tip[0], tip[1]);
      ctx.lineTo(tip[0] - dx * h * 1.4 + dy * h, tip[1] - dy * h * 1.4 + dx * h);
      ctx.lineTo(tip[0] - dx * h * 1.4 - dy * h, tip[1] - dy * h * 1.4 - dx * h);
      ctx.fill();
    }
  }
  // The mask brush's ring.
  const ba = brushAt.value;
  if (step.value === 'picture' && brushTool() && ba) {
    ctx.beginPath();
    ctx.arc(ba[0], ba[1], (pr.view.brush / 2) * onePx, 0, Math.PI * 2);
    ctx.lineWidth = 1.5 * onePx;
    ctx.strokeStyle = editor.fppPictureTool === 'keep' ? '#2e7d32' : '#d32f2f';
    ctx.stroke();
  }
}

/** Labels to show: the quilter's, or the suggestion while there are none (or it's previewed). */
function labelsShown() {
  const fpp = F.value;
  const own = fpp.labels.value;
  const sug = fpp.suggestion.value.list;
  const ghost = step.value === 'sections' && !!sug && editor.fppPick.peek;
  // A proposal: the quilter's own labels, and the proposed sections after them (or in place of the
  // picked one).
  const pk = editor.fppPick;
  const map = ghost
    ? labelsOf(withProposal(fpp.foundation.value, sug, pk.scope === 'one' ? pk.s : undefined))
    : own;
  const bad = new Set<string>();
  if (!ghost && step.value === 'sections') {
    const r = fpp.sectionReport.value;
    fpp.checks.value.forEach((c, i) => {
      if (c.painted) {
        if (c.sews === false) c.order.forEach((id) => bad.add(id));
        return;
      }
      for (const s of r?.each[i]?.steps ?? []) if (!s.ok) bad.add(s.id);
    });
  }
  return { map, ghost, bad };
}
/** Label size: `screen` px at any zoom, but no bigger than fits the patch. */
function fit(poly: Pt[], t: string, screen: number, onePx: number) {
  let A = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    A += p[0] * q[1] - p[1] * q[0];
  });
  const side = Math.sqrt(Math.abs(A / 2));
  return Math.max(
    5 * onePx,
    Math.min(screen * onePx, side * 0.55, side / (0.62 * Math.max(1, t.length))),
  );
}
function text(
  ctx: CanvasRenderingContext2D,
  p: Pt,
  t: string,
  sizePx: number,
  color: string,
  italic = false,
  halo = '#fff',
) {
  // In device pixels: a font a fraction of a unit tall (block units) is placed off its middle.
  const m = ctx.getTransform();
  const at = m.transformPoint({ x: p[0], y: p[1] });
  const px = sizePx * Math.hypot(m.a, m.b);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `${italic ? 'italic ' : ''}700 ${px}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = px / 6;
  ctx.strokeStyle = halo;
  ctx.lineJoin = 'round';
  ctx.strokeText(t, at.x, at.y);
  ctx.fillStyle = color;
  ctx.fillText(t, at.x, at.y);
  ctx.restore();
}
function outlinePatch(ctx: CanvasRenderingContext2D, poly: Pt[], color: string, width: number) {
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.stroke();
}
</script>

<style scoped>
.fpp-canvas {
  position: absolute;
  inset: 0;
  touch-action: none;
}
.fpp-canvas canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.readout {
  position: absolute;
  right: 8px;
  bottom: 28px;
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.9);
  pointer-events: none;
}
:global(.body--dark) .readout {
  background: rgba(30, 30, 30, 0.9);
}
</style>
