// Edge cutting templates (spec 055 User Story 3): each block a quilt shape's outline crosses, at
// full size in the block's own frame (its design upright), with the trim line on it, to lay on the
// sewn block and cut along. Blocks trimmed alike share a template, lettered E1, E2… in the quilt's
// order; an assembly guide shows where each goes.
import { apply, invert } from '../geometry/affine';
import { flattenLoop, pathToSegs, pointInPolygon, type Pt } from '../geometry/path';
import { clipConvex } from '../layout/clip';
import { generateFor, type Generated } from '../layout/slots';
import { PLAIN_BLOCK } from '../plain';
import type { Block } from '../schema/block';
import type { RrqDoc } from '../schema/project';
import type { Quilt } from '../schema/quilt';
import { spacePolygon } from '../shape/snap';
import { placementMatrix } from '@/render/placement';
import { blockPieces } from './pieces';
import { area, offset } from './polygon';

export interface EdgeTemplate {
  letter: string;
  block: Block;
  /** The spaces it trims, in the quilt's order. */
  slots: string[];
  /** Each of those spaces' kept part in the quilt (finished), for the assembly guide's labels. */
  kept: Pt[][];
  /** In the block's frame (0…size): the whole block. */
  outline: Pt[];
  /** What's kept, finished: the block inside the shape (the dashed line). */
  finished: Pt[];
  /** What's kept with the seam allowance past the shape's edge (the cut). */
  keep: Pt[];
  /** The cutting line: `keep`'s edges inside the block. */
  cut: [Pt, Pt][];
  /** The block's seams, to line the template up on the sewn block. */
  seams: [Pt, Pt][];
  /** Where to say "trim away": the middle of the roomiest part cut off. */
  away: Pt;
}

/** A point to a thousandth, −0 as 0 (alike blocks' points come out alike). */
const r3 = (v: number) => (Math.round(v * 1e3) / 1e3 + 0).toFixed(3);
const key = (p: Pt) => `${r3(p[0])},${r3(p[1])}`;

/** Distance from p to the segment a–b. */
function segDist(p: Pt, a: Pt, b: Pt) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const edges = (poly: Pt[]): [Pt, Pt][] => poly.map((a, i) => [a, poly[(i + 1) % poly.length]!]);

/** Whether a–b lies along one of `poly`'s sides. */
function alongSide(a: Pt, b: Pt, poly: Pt[], eps: number) {
  return edges(poly).some(([p, q]) => segDist(a, p, q) < eps && segDist(b, p, q) < eps);
}

/** The point inside `outer` and outside `inner` farthest from both their lines. */
function roomiestBetween(outer: Pt[], inner: Pt[]): Pt {
  const xs = outer.map((p) => p[0]);
  const ys = outer.map((p) => p[1]);
  const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const lines = [...edges(outer), ...edges(inner)];
  let best: { p: Pt; r: number } = { p: [(x0 + x1) / 2, (y0 + y1) / 2], r: -1 };
  const n = 32;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const p: Pt = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n];
      if (!pointInPolygon(p, outer) || pointInPolygon(p, inner)) continue;
      const r = Math.min(...lines.map(([a, b]) => segDist(p, a, b)));
      if (r > best.r) best = { p, r };
    }
  return best.p;
}

/** A quilt shape's blocks to trim, `seam` past its edge; none on a quilt without a shape. */
export function edgeTemplates(
  doc: RrqDoc,
  quilt: Quilt,
  seam: number,
  g: Generated = generateFor(quilt),
): EdgeTemplate[] {
  if (!g.shape) return [];
  const blocks = new Map(doc.project.blocks.map((b) => [b.id, b]));
  const scale = Math.max(g.shape.measures.width, g.shape.measures.height) || 1;
  const shape = flattenLoop(pathToSegs(g.shape.outline, [1, 1]), 1e-3 * scale);
  const grown = seam > 0 ? offset(shape, seam) : shape;
  const out: EdgeTemplate[] = [];
  const byKey = new Map<string, EdgeTemplate>();
  for (const slot of g.slots) {
    if (slot.kind !== 'block') continue;
    const content = quilt.layers[0].slots[slot.id];
    const block = content && blocks.get(content.block);
    const whole = spacePolygon(slot);
    if (!content || !block || block.id === PLAIN_BLOCK || !whole) continue;
    // Spaces inside the shape need no trimming (a slit or hole through one does).
    const kept = clipConvex(shape, whole);
    const a = kept.length < 3 ? 0 : area(kept);
    if (a < 1e-9 * area(whole) || a > area(whole) * (1 - 1e-6)) continue;
    const back = invert(placementMatrix(slot, content, block));
    const local = (poly: Pt[]) => poly.map((p) => apply(back, p));
    const outline = local(whole);
    const keep = local(clipConvex(grown, whole));
    const id = `${block.id}|${[...new Set(keep.map(key))].sort().join(';')}`;
    const same = byKey.get(id);
    if (same) {
      same.slots.push(slot.id);
      same.kept.push(kept);
      continue;
    }
    const eps = 1e-6 * Math.max(...block.size);
    const seams = new Map<string, [Pt, Pt]>();
    for (const piece of blockPieces(block, block.size))
      for (const [a, b] of edges(piece.poly)) {
        const k = [key(a), key(b)].sort().join('|');
        if (!seams.has(k)) seams.set(k, [a, b]);
      }
    const t: EdgeTemplate = {
      letter: `E${out.length + 1}`,
      block,
      slots: [slot.id],
      kept: [kept],
      outline,
      finished: local(kept),
      keep,
      cut: edges(keep).filter(([a, b]) => !alongSide(a, b, outline, eps)),
      seams: [...seams.values()],
      away: roomiestBetween(outline, keep),
    };
    byKey.set(id, t);
    out.push(t);
  }
  return out;
}
