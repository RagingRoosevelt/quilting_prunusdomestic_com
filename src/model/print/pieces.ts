// The pieces to cut: every patch of a block at a finished size, or of a whole quilt as placed.
import { SHAPE_AREA, type BlockShape } from '@/model/blocks/shape';
import { placementMatrix } from '@/render/placement';
import { allPatches } from '../blocks/patches';
import { fillKey } from '../coloring';
import { slotColoring } from '../data-quilt';
import { shownColorway, swapColoring } from '../colorways';
import {
  derivative,
  flattenLoop,
  loops,
  pathToSegs,
  pointAt,
  pointInPolygon,
  signedArea,
  type Pt,
} from '../geometry/path';
import { clipConvex, isConvex } from '../layout/clip';
import { generateFor, type Slot } from '../layout/slots';
import { PLAIN_BLOCK, PLAIN_PATCH } from '../plain';
import type { Block } from '../schema/block';
import type { ColoringBody } from '../schema/coloring';
import type { PathCommand } from '../schema/shared';
import type { RrqDoc } from '../schema/project';
import type { Quilt } from '../schema/quilt';
import { shapeKey, simplify } from './polygon';

export interface Piece {
  /** Finished outline in project units. */
  poly: Pt[];
  /** Has arcs or curves: templates only. */
  curved: boolean;
  /** Fill key (`fillKey`): "color:<id>", "fabric:<id>", or "none". */
  fill: string;
  /** Alignment marks: the middle of each curved edge, with its outward normal. */
  marks: { p: Pt; n: Pt }[];
  /** What shows in the quilt when cut larger (floating setting pieces); pictures draw this. */
  shown?: Pt[];
  /** A setting piece: cut a little large by custom, so rounding up is fine. */
  setting?: boolean;
  /** A plain border's band round a quilt shape (spec 055): cut as a strip, its ends trimmed along
   *  the edges they meet. */
  band?: boolean;
  /** A patch of a rosette in a block quilt (spec 027 FR-015): paper and fabric templates, never
   *  rotary cut. */
  epp?: boolean;
  /** A patch of an FPP block in a quilt (spec 056): counted for yardage, never rotary cut (its
   *  fabric is cut as each piece is sewn to the foundation). */
  fpp?: boolean;
}

const isCurved = (path: readonly (readonly (string | number)[])[]) =>
  path.some((c) => c[0] === 'A' || c[0] === 'C');

/** A block's patches at `size` (block design space scaled), colored by `coloring`. */
export function blockPieces(
  block: Block,
  size: [number, number],
  coloring?: ColoringBody,
): Piece[] {
  return allPatches(block).map((p) => {
    const tol = 1e-3 * Math.max(...size);
    const segs = pathToSegs(p.path, size);
    const poly = simplify(flattenLoop(segs, tol), 1e-4);
    const marks = segs
      .filter((s) => s.kind !== 'line')
      .map((s) => {
        const at = pointAt(s, 0.5);
        const [dx, dy] = derivative(s, 0.5);
        const l = Math.hypot(dx, dy) || 1;
        let n: Pt = [dy / l, -dx / l];
        const probe: Pt = [at[0] + n[0] * tol * 10, at[1] + n[1] * tol * 10];
        if (pointInPolygon(probe, poly)) n = [-n[0], -n[1]];
        return { p: at, n };
      });
    return { poly, curved: isCurved(p.path), fill: fillKey(coloring?.fills[p.id]), marks };
  });
}

/** A plain border's band along a side of a quilt shape (`border:n:s<i>`, spec 055). */
const BAND = /^border:\d+:s\d+$/;

/** The space's outline covers less than the whole block (square or shape) mapped into it. */
function trimmed(slot: Slot) {
  const [a, b, c, d] = slot.transform;
  const share = slot.shape in SHAPE_AREA ? SHAPE_AREA[slot.shape as BlockShape] : 1;
  const whole = Math.abs(a * d - b * c) * share;
  const seen = Math.abs(signedArea(flattenLoop(pathToSegs(slot.outline, [1, 1]), 1e-3)));
  return seen < whole * (1 - 1e-6);
}

/**
 * The rosettes a block quilt places (spec 027 FR-015), each with its 1U length where it sits (project
 * units): its hidden block is 1 unit per U, so 1U is the placement's scale.
 */
export function quiltRosettes(
  doc: RrqDoc,
  quilt: Quilt,
  slots = generateFor(quilt).slots,
): { rosette: string; unit: number }[] {
  const blocks = new Map(doc.project.blocks.map((b) => [b.id, b]));
  const out = new Map<string, { rosette: string; unit: number }>();
  for (const slot of slots) {
    const content = quilt.layers[0].slots[slot.id];
    const block = content && blocks.get(content.block);
    if (!content || !block?.rosette) continue;
    const [a, b, c, d] = placementMatrix(slot, content, block);
    const unit = Math.sqrt(Math.abs(a * d - b * c));
    const k = `${block.rosette}:${unit.toFixed(6)}`;
    if (!out.has(k)) out.set(k, { rosette: block.rosette, unit });
  }
  return [...out.values()];
}

/** Every piece of a quilt as placed (optionally only slots holding `blockId`; `slots` for tests). */
export function quiltPieces(
  doc: RrqDoc,
  quilt: Quilt,
  blockId?: string,
  slots = generateFor(quilt).slots,
): Piece[] {
  const blocks = new Map(doc.project.blocks.map((b) => [b.id, b]));
  return slots.flatMap((slot) => {
    const content = quilt.layers[0].slots[slot.id];
    const block = content && blocks.get(content.block);
    if (!content || !block || (blockId && block.id !== blockId)) return [];
    const [a, b, c, d, e, f] = placementMatrix(slot, content, block);
    // As the quilt's shown colorway has it.
    const coloring = swapColoring(slotColoring(quilt, slot.id, block), shownColorway(quilt));
    const at = ([x, y]: Pt): Pt => [a * x + c * y + e, b * x + d * y + f];
    const dir = ([x, y]: Pt): Pt => {
      const v: Pt = [a * x + c * y, b * x + d * y];
      const l = Math.hypot(...v) || 1;
      return [v[0] / l, v[1] / l];
    };
    // A plain piece is its slot's shape (mitered border sides are trapezoids, not stretched squares),
    // each of its loops a piece (a tree skirt's slit cuts a border piece in two); a floating setting
    // piece is cut as its larger `cut` shape and trimmed after piecing.
    const polyOf = (path: PathCommand[]) =>
      simplify(flattenLoop(pathToSegs(path, [1, 1]), 1e-3), 1e-4);
    if (block.id === PLAIN_BLOCK && !slot.cut && loops(slot.outline).length > 1) {
      const band = BAND.test(slot.id);
      return loops(slot.outline).map((path): Piece => ({
        poly: polyOf(path),
        curved: isCurved(path),
        fill: fillKey(coloring?.fills[PLAIN_PATCH]),
        marks: [],
        ...(band ? { band } : {}),
      }));
    }
    const slotPoly = block.id === PLAIN_BLOCK && polyOf(slot.cut ?? slot.outline);
    const shown = slotPoly && slot.cut && polyOf(slot.outline);
    // A block trimmed by its space (half drops, partial edge blocks) is cut whole; pictures show
    // only the part inside the space. A space a quilt shape cuts unevenly (a tree skirt's slit or
    // hole through it) is shown whole: the picture clips it to the shape, as the canvas does.
    const cut = !slotPoly && trimmed(slot) && flattenLoop(pathToSegs(slot.outline, [1, 1]), 1e-3);
    const window = cut && isConvex(cut) && cut;
    return blockPieces(block, block.size, coloring).map((piece) => ({
      ...piece,
      poly: slotPoly || piece.poly.map(at),
      ...(shown ? { shown } : {}),
      ...(window ? { shown: clipConvex(piece.poly.map(at), window) } : {}),
      ...(slotPoly && slot.kind === 'set' ? { setting: true } : {}),
      ...(slotPoly && BAND.test(slot.id) ? { band: true } : {}),
      ...(block.rosette ? { epp: true } : {}),
      ...(block.kind === 'seam' && block.fpp ? { fpp: true } : {}),
      curved: slotPoly ? isCurved(slot.cut ?? slot.outline) : piece.curved,
      marks: piece.marks.map((m) => ({ p: at(m.p), n: dir(m.n) })),
    }));
  });
}

/** A template laid out for printing, in its own box (0…w, 0…h), project units. */
export interface PlacedPiece {
  key: string;
  letter: string;
  /** Cutting line and sewing line. */
  cut: Pt[];
  sew: Pt[];
  center: Pt;
  /** Room for labels: radius of the largest circle around `center` inside the sewing line. */
  room: number;
  /** Grain direction (unit vector) and arrow length. */
  grain: Pt;
  grainLength: number;
  /** "Cut 4 Cream, 2 Navy" */
  note: string;
  /** "3″ square" */
  size: string;
  /** Its cut size with seam allowance, as the cutting table gives it ("3½″ squares"); unset when
   *  the template has no seam allowance. */
  cutSize?: string | undefined;
  /** Pale wash of its fabric (one fabric only). */
  tint?: string | undefined;
  marks: { p: Pt; n: Pt }[];
  /** Fabrics it's cut from: number, name, color (pills under it when the color key is off). */
  fabrics: { n: number; name: string; css: string; pill?: string }[];
  /** EPP templates: fabric (with the EPP seam allowance) or paper; unset: the print settings. */
  epp?: boolean | undefined;
  /** An FPP section's id (spec 056), for its poster printing settings. */
  sectionId?: string;
  /** An FPP section (spec 056): the seams between its patches, and each patch's label and outline. */
  inner?: [Pt, Pt][];
  /** An edge cutting template (spec 055): `cut` is the whole block, `sew` what's kept (finished);
   *  the block's seams to line it up, the cutting line across it, what's kept with its seam
   *  allowance (the rest shaded) and where to say "trim away". */
  edge?: { seams: [Pt, Pt][]; cut: [Pt, Pt][]; keep: Pt[]; away: Pt };
  /** `size`: the label's height to fit inside its patch, turned `deg`. */
  parts?: {
    label: string;
    p: Pt;
    size: number;
    deg: number;
    poly: Pt[];
    tint?: string | undefined;
  }[];
  x: number;
  y: number;
  w: number;
}

export interface Template {
  letter: string;
  /** Outline of the first such piece. */
  poly: Pt[];
  curved: boolean;
  marks: { p: Pt; n: Pt }[];
  /** How many to cut, by fill key. */
  counts: Map<string, number>;
}

const letterOf = (i: number): string =>
  i < 26 ? String.fromCharCode(65 + i) : letterOf(Math.floor(i / 26) - 1) + letterOf(i % 26);

/**
 * Distinct shapes, lettered in order of first appearance (after `prefix`, e.g. the block's number
 * in a quilt: 2A, 2B…), with counts per fill.
 */
export function templates(pieces: Piece[], prefix = ''): Template[] {
  const byKey = new Map<string, Template>();
  for (const p of pieces) {
    const key = shapeKey(p.poly);
    let t = byKey.get(key);
    if (!t) {
      t = {
        letter: prefix + letterOf(byKey.size),
        poly: p.poly,
        curved: p.curved,
        marks: p.marks,
        counts: new Map(),
      };
      byKey.set(key, t);
    }
    t.counts.set(p.fill, (t.counts.get(p.fill) ?? 0) + 1);
  }
  return [...byKey.values()];
}
