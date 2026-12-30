// Slots: the spaces of a quilt layout that blocks are set into. Generated deterministically from
// the stored layout/border parameters; ids are derived from position (contracts/slot-ids.md).
// Coordinates are quilt units with the origin at the top-left of the quilt center (borders are
// at negative coordinates / beyond the center size).
import { produce } from 'immer';
import type { PathCommand } from '../schema/shared';
import type { Border, Layout, Quilt, QuiltShape, SlotContent } from '../schema/quilt';
import { takesShape } from '../shape/format';
import { designId, shapedSpaces, turnedSpaces } from './shaped';
import { borderSlots, shapeBorderSlots } from './borders';
import { borderBase, finishedEdge } from '../shape/borders';
import { measure, type Measures } from '../shape/measure';
import { slitHalf } from '../shape/shape';
import { layoutDefaults, onPointDefaults, stripDefaults } from '../io';
import { PLAIN_BLOCK } from '../plain';
import { flattenLoop, pathToSegs, signedArea, type Pt } from '../geometry/path';
import { clipByLine, toPath } from './clip';
import { tile } from './engine';
import { spansIn, withSpans, type Span } from './spans';
import {
  asBlocks,
  flowTiling,
  horizontal,
  onePatch,
  onPoint,
  shapedBlocks,
  strips,
  tumbling,
  variablePoint,
} from './presets';

/** One Patch shapes whose grid can be turned (spec 026 flow angle). */
export const FLOWS: string[] = ['triangles', 'diamonds', 'hexagons'];

export type SlotKind = 'block' | 'sash' | 'cs' | 'set' | 'border' | 'strip' | 'patch';
/** `piece` = setting, partial, or irregular space: plain fill only. */
export type SpaceShape =
  'rect' | 'triangle' | 'diamond60' | 'hexagon' | 'clamshell' | 'spool' | 'piece';

export interface Slot {
  id: string;
  kind: SlotKind;
  shape: SpaceShape;
  /** Degrees between allowed block turns (90 square, 180 rectangle, 360 none). */
  turns: number;
  /** Alternate-scope class (checkerboard: 0/1). */
  alt: number;
  /** Visible outline in quilt units (lines and arcs); block content is clipped to it. */
  outline: PathCommand[];
  /** Affine map [a, b, c, d, e, f] from the block's unit square to quilt units (SVG order). The
   *  whole space, even when `outline` is trimmed. */
  transform: [number, number, number, number, number, number];
  /** Finished size of the whole space, in its own axes. */
  size: [number, number];
  /** Shape to cut when larger than `outline` (floating setting pieces). */
  cut?: PathCommand[];
}

export type Bounds = [x0: number, y0: number, x1: number, y1: number];

/** A border piece less a skirt's slit (`half` either side of y = middle, left of the middle): its
 *  parts above and below, or as it is when the slit misses it. */
function slitCut(p: Slot, [mx, my]: Pt, half: number): Slot[] {
  const poly = flattenLoop(pathToSegs(p.outline, [1, 1]), 1e-6);
  const [top, bottom] = [my - half, my + half];
  const eps = 1e-9;
  if (
    Math.min(...poly.map((q) => q[0])) >= mx ||
    Math.max(...poly.map((q) => q[1])) <= top + eps ||
    Math.min(...poly.map((q) => q[1])) >= bottom - eps
  )
    return [p];
  const parts = [
    clipByLine(poly, [0, top], [1, top], [0, top - 1]),
    clipByLine(poly, [0, bottom], [1, bottom], [0, bottom + 1]),
  ].filter((q) => q.length >= 3 && Math.abs(signedArea(q)) > eps);
  return parts.length ? [{ ...p, outline: parts.flatMap(toPath) }] : [];
}

export interface Generated {
  slots: Slot[];
  /** Quilt center (without borders). */
  center: Bounds;
  /** Whole quilt including borders. */
  bounds: Bounds;
  /**
   * What a target overlay centers on: `bounds` as if no On-Point edge position held a block (a
   * held block takes its side's float away, which would slide the overlay). Absent: `bounds`.
   */
  anchor?: Bounds;
  /** Styles stored in the file whose generators aren't available yet. */
  unsupported: string[];
  /** The quilt's outer edge (binding runs along it). */
  edge: PathCommand[];
  /** Pieces are cut larger than the edge (trim the quilt top after piecing). */
  trim: boolean;
  /** Spanning blocks merged into `slots` (spec 057), and the spaces before merging. */
  spans?: Span[];
  unspanned?: Slot[];
  /** A shaped quilt (spec 055): the shape's outline in the quilt and its measures. */
  shape?: { outline: PathCommand[]; measures: Measures };
  /** Round a shape: the first border (1 = innermost) too wide for an inward corner; it and the
   *  borders outside it aren't made. */
  tooWide?: number;
}

/** Whether the quilt's shape cuts its layout (on, and a layout with columns and rows). */
export const shapeInUse = (layout: Layout, shape: QuiltShape | undefined): shape is QuiltShape =>
  !!shape && !shape.off && takesShape(layout.style);

/** The flow angle of a straight set or on-point layout (spec 055: they turn too), or 0. */
const setFlow = (layout: Layout) =>
  (layout.style === 'straight-set' ||
    layout.style === 'on-point' ||
    layout.style === 'variable-point' ||
    layout.style === 'diamond-point') &&
  layout.flow &&
  layout.flow % 360
    ? layout.flow
    : 0;

/** Checkerboard class from the numbers in an id (rows + cols, sash indices, …). */
export const digitParity = (id: string) =>
  (id.match(/\d+/g) ?? []).reduce((s, n) => s + Number(n), 0) % 2;

export const rectPath = (x: number, y: number, w: number, h: number): PathCommand[] => [
  ['M', x, y],
  ['L', x + w, y],
  ['L', x + w, y + h],
  ['L', x, y + h],
  ['Z'],
];

const kindOf = (id: string): SlotKind =>
  id.startsWith('b:')
    ? 'block'
    : id.startsWith('sash:')
      ? 'sash'
      : id.startsWith('cs:')
        ? 'cs'
        : id.startsWith('set:')
          ? 'set'
          : 'border';

export const rectSlot = (id: string, x: number, y: number, w: number, h: number): Slot => ({
  id,
  kind: kindOf(id),
  shape: 'rect',
  turns: w === h ? 90 : 180,
  alt: digitParity(id),
  outline: rectPath(x, y, w, h),
  transform: [w, 0, 0, h, x, y],
  size: [w, h],
});

/** A plain piece with a polygon outline; the block square maps to its bounding box. */
export function polySlot(id: string, pts: [number, number][]): Slot {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  const outline: PathCommand[] = [
    ['M', ...pts[0]!],
    ...pts.slice(1).map((p): PathCommand => ['L', ...p]),
    ['Z'],
  ];
  return {
    id,
    kind: kindOf(id),
    shape: 'piece',
    turns: 360,
    alt: digitParity(id),
    outline,
    transform: [w, 0, 0, h, x0, y0],
    size: [w, h],
  };
}

export function generateSlots(
  layout: Layout,
  borders: Border[],
  /** On-Point: edge positions holding blocks (`edgeBlocks`); they move that side's edge in. */
  held?: ReadonlyMap<string, string>,
  /** EPP quilts: the box of the pieces or of the cut, in units (`quilt.epp.box`). */
  eppBox?: Bounds,
  /** The quilt's shape (spec 055): when in use, the layout's repeat cut to it. */
  shape?: QuiltShape,
): Generated {
  const unsupported: string[] = [];
  if (shapeInUse(layout, shape)) {
    const sh = shapedSpaces(layout, shape);
    if (sh) {
      const { box, outline, measures, middle } = sh.frame;
      const quilt = { center: box, unsupported, trim: true, shape: { outline, measures } };
      // Borders grow out from a straight shape (spec 055 User Story 2); a curved one sets them
      // aside for now (kept in the file).
      const base = borders.length ? borderBase(shape, middle) : null;
      if (!base) return { ...quilt, slots: sh.slots, bounds: box, edge: outline };
      // A hexagonal tree skirt side up: its slit runs out through the left corner, so the bands meet
      // there on the mitre, along the slit, and end at it.
      const slitCorner =
        shape.kind === 'hexSkirt'
          ? base.findIndex(
              (p) => Math.abs(p[1] - middle[1]) < 1e-6 * shape.size && p[0] < middle[0],
            )
          : -1;
      const b = shapeBorderSlots(borders, base, slitCorner >= 0 ? slitCorner : undefined);
      const edge = finishedEdge(shape, middle, b.outer, b.width);
      // A hexagonal tree skirt: the slit runs out through its borders, a piece it crosses kept as
      // its parts either side (one loop each).
      const pieces =
        shape.kind === 'hexSkirt' && b.width
          ? b.slots.flatMap((p) => slitCut(p, middle, slitHalf(shape)))
          : b.slots;
      return {
        ...quilt,
        slots: [...sh.slots, ...pieces],
        bounds: measure(edge).box,
        edge,
        ...(b.tooWide !== undefined ? { tooWide: b.tooWide + 1 } : {}),
      };
    }
  }
  const flow = setFlow(layout);
  let slots: Slot[] = [];
  let center: Bounds = [0, 0, 0, 0];
  let trim = false;
  let anchor: Bounds | undefined;
  if (layout.style === 'straight-set') {
    const h = horizontal(layout);
    // Turned (spec 055): the repeat turned about the quilt's middle, trimmed to it.
    slots = (flow && turnedSpaces(layout, flow, h.center)) || tile(h.tiling);
    center = h.center;
    trim = !!flow;
  } else if (layout.style === 'horizontal-strip' || layout.style === 'vertical-strip') {
    const t = strips(layout);
    slots = tile(t.tiling);
    center = t.center;
  } else if (layout.style === 'on-point') {
    const o = onPoint(layout, held);
    if (flow) {
      // Turned (spec 055): no setting pieces; the repeat trimmed to the quilt's rectangle.
      slots = turnedSpaces(layout, flow, o.center) ?? o.slots;
      center = o.center;
      trim = true;
    }
    // No fill: the uneven edge is the quilt's edge, so borders are set aside (kept in the file).
    else if (layout.edge.finish === 'none')
      return {
        slots: o.slots,
        center: o.center,
        bounds: o.center,
        unsupported,
        edge: o.edge,
        trim: false,
      };
    else ({ slots, center, trim, anchor } = o);
  } else if (layout.style === 'variable-point' || layout.style === 'diamond-point') {
    const o = variablePoint(layout);
    if (flow) {
      slots = turnedSpaces(layout, flow, o.center) ?? o.slots;
      center = o.center;
      trim = true;
    } else if (layout.edge.finish === 'none')
      return {
        slots: o.slots,
        center: o.center,
        bounds: o.center,
        unsupported,
        edge: o.edge,
        trim: false,
      };
    else ({ slots, center, trim, anchor } = o);
  } else if (
    layout.style === 'one-patch' ||
    layout.style === 'shaped-blocks' ||
    layout.style === 'baby-blocks' ||
    layout.style === 'variable-blocks'
  ) {
    const t =
      layout.style === 'one-patch'
        ? onePatch(layout)
        : layout.style === 'shaped-blocks'
          ? shapedBlocks(layout)
          : tumbling(layout);
    // Baby Blocks hold diamond blocks (spec 026); Variable Patch stays patches.
    const tiling = layout.style === 'baby-blocks' ? asBlocks(t.tiling, 'diamond60') : t.tiling;
    const turns = layout.style !== 'one-patch' || FLOWS.includes(layout.shape);
    slots = tile(turns ? flowTiling(tiling, layout.flow, t.center) : tiling);
    if (!t.center) {
      // No fill: whole patches; their outline is the quilt's edge and borders are set aside.
      const box = boundsOf(slots);
      return {
        slots,
        center: box,
        bounds: box,
        unsupported,
        edge: outerEdge(slots, box),
        trim: false,
      };
    }
    center = t.center;
    trim = true;
  } else if (layout.style === 'epp') {
    // EPP quilts (spec 027) have no block spaces; their pieces live in `quilt.epp`. Borders go
    // round a made edge (Cut to size, Auto-close) only; with No trimming there are none.
    const u = layout.unit;
    const [a, b, c, d] = eppBox ?? [0, 0, 0, 0];
    const box: Bounds = [a * u, b * u, c * u, d * u];
    if (layout.edge.kind === 'none' || !eppBox)
      return {
        slots: [],
        center: box,
        bounds: box,
        unsupported,
        edge: rectPath(box[0], box[1], box[2] - box[0], box[3] - box[1]),
        trim: false,
      };
    center = box;
    trim = layout.edge.kind === 'cut';
  } else unsupported.push(`layout ${layout.style}`);

  const b = borderSlots(
    borders,
    center,
    layout.style === 'straight-set' ? [layout.cols, layout.rows] : undefined,
  );
  unsupported.push(...b.unsupported);
  const [x0, y0, x1, y1] = b.bounds;
  return {
    slots: [...slots, ...b.slots],
    center,
    bounds: b.bounds,
    // Borders grow the anchor as they grow the center.
    ...(anchor
      ? {
          anchor: [
            x0 + anchor[0] - center[0],
            y0 + anchor[1] - center[1],
            x1 + anchor[2] - center[2],
            y1 + anchor[3] - center[3],
          ] as Bounds,
        }
      : {}),
    unsupported,
    edge: rectPath(x0, y0, x1 - x0, y1 - y0),
    trim,
  };
}

/** On-Point edge positions (setting pieces) holding a block: position → the id it's under. */
export function edgeBlocks(quilt: Quilt): Map<string, string> {
  return edgeBlocksOf(quilt.layers[0].slots);
}
function edgeBlocksOf(content: Record<string, SlotContent>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [id, c] of Object.entries(content)) {
    const at = /^set:(m:r\d+c\d+)(?::[12])?$/.exec(id)?.[1];
    if (at && c.block !== PLAIN_BLOCK && !out.has(at)) out.set(at, id);
  }
  return out;
}

const EDGE = /^set:(m:r\d+c\d+)(?::[12])?$/;

/** On-Point with setting pieces cut exact: every edge position as if it held a block, so a
 *  spanning block can take setting pieces (spec 057; they then hold its parts). Else null. */
function allHeld(layout: Layout, slots: readonly Slot[], held: ReadonlyMap<string, string>) {
  if (layout.style !== 'on-point' || layout.edge.finish !== 'exact') return null;
  const out = new Map(held);
  for (const s of slots) {
    const at = EDGE.exec(s.id)?.[1];
    if (at && !out.has(at)) out.set(at, s.id);
  }
  return out;
}

/** The layout's spaces for `content`, its spanning blocks found and the setting pieces they take
 *  held (spec 057). */
function spanned(
  layout: Layout,
  borders: Border[],
  content: Record<string, SlotContent>,
  held: Map<string, string>,
  box: Bounds | undefined,
  shape?: QuiltShape,
) {
  let g = generateSlots(layout, borders, held, box, shape);
  const all = Object.values(content).some((c) => c.span) && allHeld(layout, g.slots, held);
  if (all) {
    const ga = generateSlots(layout, borders, all, box, shape);
    const more = new Map(held);
    for (const sp of spansIn(ga.slots, content, ga.center))
      for (const id of sp.cells) {
        const at = EDGE.exec(id)?.[1];
        if (at && !more.has(at)) more.set(at, id);
      }
    if (more.size > held.size) g = generateSlots(layout, borders, more, box, shape);
  }
  return { g, spans: spansIn(g.slots, content, g.center) };
}

/** The quilt's spaces, given what's placed in it (spanning blocks merge theirs, spec 057). */
export function generateFor(quilt: Quilt): Generated {
  const content = quilt.layers[0].slots;
  const { g, spans } = spanned(
    quilt.layout,
    quilt.borders,
    content,
    edgeBlocks(quilt),
    quilt.epp?.box,
    quilt.shape,
  );
  return spans.length ? { ...g, slots: withSpans(g.slots, spans), spans, unspanned: g.slots } : g;
}

/** The spaces a spanning block may be set over (spec 057): the quilt's spaces before merging,
 *  with On-Point setting pieces (cut exact) as the trimmed blocks they'd be when held. */
export function spanSpaces(quilt: Quilt): Slot[] {
  const g = generateFor(quilt);
  const held = edgeBlocks(quilt);
  const base = g.unspanned ?? g.slots;
  const all = allHeld(quilt.layout, base, held);
  return all
    ? generateSlots(quilt.layout, quilt.borders, all, quilt.epp?.box, quilt.shape).slots
    : base;
}

export interface Reconciled {
  slots: Record<string, SlotContent>;
  /** Slot ids whose content would be lost (warn before applying, FR-057). */
  dropped: string[];
  /** Spanning blocks that no longer fit: they stay, in their first space only (spec 057). */
  split: string[];
}

/** Which placed content survives a layout/border change. */
export function reconcile(quilt: Quilt, layout: Layout, borders: Border[]): Reconciled {
  const g = generateSlots(layout, borders, edgeBlocks(quilt), quilt.epp?.box, quilt.shape);
  const generated = g.slots;
  const box = quilt.epp?.box;
  const ids = new Set(generated.map((s) => s.id));
  // Borders set aside by No fill keep their pieces' colors for when they come back; so do borders
  // round a shape (spec 055, until they follow it).
  const shaped = shapeInUse(layout, quilt.shape);
  const setAside = (layout.style === 'on-point' && layout.edge.finish === 'none') || shaped;
  const slots: Record<string, SlotContent> = {};
  const dropped: string[] = [];
  for (const [id, content] of Object.entries(quilt.layers[0].slots)) {
    // A shaped quilt keeps what the shape doesn't cover now, hidden (owner, 2026-12-29).
    if (ids.has(id) || (setAside && id.startsWith('border:')) || (shaped && designId(id)))
      slots[id] = content;
    else {
      // An edge position is a setting piece or a trimmed block depending on the finish: a block
      // set there moves with it (a seam corner's first half stands for the whole corner).
      const pos = /^(?:set|b):(m:r\d+c\d+)(?::1)?$/.exec(id)?.[1];
      const twin =
        pos &&
        content.block !== PLAIN_BLOCK &&
        [`b:${pos}`, `set:${pos}`, `set:${pos}:1`].find((t) => ids.has(t));
      if (twin && !quilt.layers[0].slots[twin]) slots[twin] = content;
      else dropped.push(id);
    }
  }
  const fit = new Set(
    spanned(layout, borders, slots, edgeBlocksOf(slots), box, quilt.shape).spans.map((s) => s.at),
  );
  const split: string[] = [];
  for (const [id, c] of Object.entries(slots))
    if (c.span && !fit.has(id)) {
      const rest = { ...c };
      delete rest.span;
      slots[id] = rest;
      split.push(id);
    }
  return { slots, dropped, split };
}

/** Apply a new layout/borders, keeping content in slots that still exist. Returns a copy. */
export function applyLayout(quilt: Quilt, layout: Layout, borders: Border[]): Quilt {
  const { slots } = reconcile(quilt, layout, borders);
  // A data quilt (spec 025): spaces the layout no longer has give their numbers back.
  const shaped = shapeInUse(layout, quilt.shape);
  const kept =
    quilt.data &&
    new Set(
      generateSlots(layout, borders, undefined, undefined, quilt.shape).slots.map((x) => x.id),
    );
  return produce(quilt, (q) => {
    q.layout = layout;
    q.borders = borders;
    q.layers[0].slots = slots;
    if (q.data && kept) {
      q.data.places = q.data.places.filter(
        (p) => kept.has(p.space) || (shaped && designId(p.space)),
      );
    }
  });
}

/** The layout in another style, keeping counts, block size, and sashing (spec 016 US4). */
export type LayoutStyle =
  | 'straight-set'
  | 'on-point'
  | 'horizontal-strip'
  | 'vertical-strip'
  | 'variable-point'
  | 'one-patch'
  | 'shaped-blocks'
  | 'diamond-point'
  | 'baby-blocks'
  | 'variable-blocks';

/** The layout in another style: counts, block size, and sashing carry over between Horizontal and
 *  On-Point (spec 016 US4); strips keep everything when only their direction changes. */
export function convertLayout(layout: Layout, style: LayoutStyle, units: 'in' | 'cm'): Layout {
  if (layout.style === style) return layout;
  const k = units === 'cm' ? 2.5 : 1;
  if (style === 'horizontal-strip' || style === 'vertical-strip')
    return 'strips' in layout ? { ...layout, style } : { ...stripDefaults(k), style };
  // On-Point and Variable Point keep counts, sashing, corners, and edge (a square on point is
  // `block`·√2 across and as tall).
  if (style === 'variable-point' && layout.style === 'on-point') {
    const d = layout.block * Math.SQRT2;
    const { cols, rows, sash, corner, edge } = layout;
    return { style, cols, rows, sash, corner, edge, width: d, height: d };
  }
  if (style === 'on-point' && layout.style === 'variable-point') {
    const { cols, rows, sash, corner, edge, width } = layout;
    return { style, cols, rows, sash, corner, edge, block: width * Math.SQRT1_2 };
  }
  // Each block layout and its patch twin (spec 026) keep counts, sizes, edge, and flow.
  if (style === 'diamond-point' && layout.style === 'variable-point') {
    const { cols, rows, sash, corner, edge, width } = layout;
    return { style, cols, rows, sash, corner, edge, width, height: width * Math.sqrt(3) };
  }
  if (style === 'variable-point' && layout.style === 'diamond-point') return { ...layout, style };
  if (style === 'shaped-blocks' && layout.style === 'one-patch' && FLOWS.includes(layout.shape)) {
    const { cols, rows, width, edge, flow } = layout;
    const shape = layout.shape as 'triangles' | 'diamonds' | 'hexagons';
    return { style, shape, cols, rows, width, edge, ...(flow ? { flow } : {}) };
  }
  if (style === 'one-patch' && layout.style === 'shaped-blocks') {
    const { shape, cols, rows, width, edge, flow } = layout;
    return { style, shape, cols, rows, width, height: width, edge, ...(flow ? { flow } : {}) };
  }
  // Baby Blocks and Variable Blocks keep counts and sizes.
  if (
    (style === 'baby-blocks' || style === 'variable-blocks') &&
    (layout.style === 'baby-blocks' || layout.style === 'variable-blocks')
  )
    return { ...layout, style };
  const fresh = layoutDefaults(style, k);
  if (fresh) return fresh;
  if (style === 'on-point') {
    const d = onPointDefaults(k);
    return layout.style === 'straight-set'
      ? { ...d, cols: layout.cols, rows: layout.rows, block: layout.block[0], sash: layout.sash[0] }
      : d;
  }
  if (layout.style === 'on-point')
    return {
      style: 'straight-set',
      // A half row has no meaning in a straight set: it becomes a whole one.
      cols: Math.ceil(layout.cols),
      rows: Math.ceil(layout.rows),
      block: [layout.block, layout.block],
      sash: [layout.sash, layout.sash],
      sashBorder: false,
    };
  return {
    style: 'straight-set',
    cols: 3,
    rows: 3,
    block: [12 * k, 12 * k],
    sash: [0, 0],
    sashBorder: false,
  };
}

const pointsOf = (s: Slot) => flattenLoop(pathToSegs(s.outline, [1, 1]), 1e-3);

function boundsOf(slots: Slot[]): Bounds {
  const pts = slots.flatMap(pointsOf);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * The outline around straight-edged patches (edges shared by two patches cancel out); the bounding
 * rectangle when any patch is curved. ponytail: one outer loop, the longest.
 */
function outerEdge(slots: Slot[], box: Bounds): PathCommand[] {
  const [x0, y0, x1, y1] = box;
  if (slots.some((s) => s.outline.some((c) => c[0] === 'A' || c[0] === 'C')))
    return rectPath(x0, y0, x1 - x0, y1 - y0);
  const key = (p: readonly number[]) => `${p[0]!.toFixed(5)},${p[1]!.toFixed(5)}`;
  // Every outline turned the same way round, so a shared side runs opposite ways and cancels.
  const polys = slots.map((s) => {
    const pts = s.outline.flatMap((c): Pt[] =>
      c[0] === 'M' || c[0] === 'L' ? [[c[1], c[2]]] : [],
    );
    return signedArea(pts) < 0 ? pts.reverse() : pts;
  });
  const eps = 1e-6 * Math.max(x1 - x0, y1 - y0, 1);
  // Corners bucketed on a grid about one patch wide, so each side only checks nearby corners.
  const cell = Math.max(
    eps,
    polys.reduce((m, p) => {
      const xs = p.map((q) => q[0]);
      return Math.max(m, Math.max(...xs) - Math.min(...xs));
    }, 0),
  );
  const grid = new Map<string, Pt[]>();
  const at = (x: number, y: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  for (const p of polys.flat()) {
    const k = at(p[0], p[1]);
    grid.set(k, [...(grid.get(k) ?? []), p]);
  }
  const near = (a: Pt, b: Pt) => {
    const out: Pt[] = [];
    const [gx0, gx1] = [
      Math.floor(Math.min(a[0], b[0]) / cell),
      Math.floor(Math.max(a[0], b[0]) / cell),
    ];
    const [gy0, gy1] = [
      Math.floor(Math.min(a[1], b[1]) / cell),
      Math.floor(Math.max(a[1], b[1]) / cell),
    ];
    for (let gx = gx0; gx <= gx1; gx++)
      for (let gy = gy0; gy <= gy1; gy++) out.push(...(grid.get(`${gx},${gy}`) ?? []));
    return out;
  };
  const edges = new Map<string, [Pt, Pt]>();
  for (const pts of polys)
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length]!;
      // Split the side at every patch corner lying on it, so partly shared sides cancel too.
      const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      const cuts = near(a, b)
        .map((p) => ({
          p,
          t: ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2,
        }))
        .filter(
          ({ p, t }) =>
            t > 1e-9 &&
            t < 1 - 1e-9 &&
            Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) /
              Math.sqrt(L2) <
              eps,
        )
        .sort((u, v) => u.t - v.t)
        .map((c) => c.p);
      const run = [a, ...cuts, b];
      for (let k = 0; k + 1 < run.length; k++) {
        const [u, v] = [run[k]!, run[k + 1]!];
        if (key(u) === key(v)) continue;
        const back = `${key(v)}>${key(u)}`;
        if (edges.has(back)) edges.delete(back);
        else edges.set(`${key(u)}>${key(v)}`, [u, v]);
      }
    });
  const next = new Map([...edges.values()].map(([a, b]) => [key(a), b]));
  let best: Pt[] = [];
  const seen = new Set<string>();
  for (const [a] of edges.values()) {
    if (seen.has(key(a))) continue;
    const loop: Pt[] = [a];
    seen.add(key(a));
    for (let p = next.get(key(a)); p && !seen.has(key(p)); p = next.get(key(p))) {
      loop.push(p);
      seen.add(key(p));
    }
    if (loop.length > best.length) best = loop;
  }
  return best.length >= 3 ? toPath(best) : rectPath(x0, y0, x1 - x0, y1 - y0);
}
