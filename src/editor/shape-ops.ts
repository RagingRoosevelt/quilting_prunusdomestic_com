// Quilt shape edits (spec 055), pure: a quilt in, a quilt or shape out. The editor runs them through
// `project.change`. A shape's edits never drop placed blocks: ones it no longer covers stay, hidden
// (owner, 2026-12-29).
import type { Pt } from '@/model/geometry/path';
import { spacesNear } from '@/model/layout/shaped';
import { generateSlots } from '@/model/layout/slots';
import type { Units } from '@/model/schema/project';
import type { Layout, Quilt, QuiltShape, QuiltShapeKind } from '@/model/schema/quilt';
import { snapPoints, snapTo } from '@/model/shape/snap';
import { newShape, regularCorners, skirtSize, startSize, isSkirt } from '@/model/shape/shape';

/** The middle of the layout as a rectangle, on the nearest layout point (its design
 *  coordinates). */
export function layoutMiddle(layout: Layout): Pt {
  const [x0, y0, x1, y1] = generateSlots(layout, []).center;
  const mid: Pt = [(x0 + x1) / 2, (y0 + y1) / 2];
  const reach = Math.max(x1 - x0, y1 - y0) / 4 || 1;
  return snapTo(mid, snapPoints(spacesNear(layout, mid, reach)), Infinity) ?? mid;
}

/** A first shape for the layout (owner, 2026-12-29: a circle, 80% of its narrower side, in its
 *  middle). */
export function startShape(layout: Layout, units: Units): QuiltShape {
  const [x0, y0, x1, y1] = generateSlots(layout, []).center;
  return newShape('circle', {
    size: startSize(x1 - x0, y1 - y0),
    sides: 6,
    units,
    at: layoutMiddle(layout),
  });
}

/** The toggle: Shaped quilt (`on`) or Reference overlay; the shape is kept either way. */
export function switchShape(q: Quilt, on: boolean, units: Units): Quilt {
  if (!on) return q.shape ? { ...q, shape: { ...q.shape, off: true } } : q;
  if (!q.shape) return { ...q, shape: startShape(q.layout, units) };
  const shape = { ...q.shape };
  delete shape.off;
  return { ...q, shape };
}

/** Another kind of shape in the same place and size (tree skirts: their tree's size). */
export function pickKind(
  s: QuiltShape,
  kind: QuiltShapeKind,
  sides: number,
  units: Units,
): QuiltShape {
  const next = newShape(kind, {
    size: s.size,
    sides,
    units,
    at: s.at,
    ...(s.tree ? { tree: s.tree } : {}),
  });
  return { ...next, ...(s.off ? { off: true as const } : {}) };
}

/** Turn the shape the other way up and back. */
export function turnShape(s: QuiltShape): QuiltShape {
  const next = { ...s };
  if (s.turned) delete next.turned;
  else next.turned = true;
  return next;
}

export const sizeShape = (s: QuiltShape, size: number): QuiltShape =>
  size > 0 ? { ...s, size } : s;

/** A tree skirt sized by its tree. */
export const treeShape = (s: QuiltShape, tree: number, units: Units): QuiltShape =>
  isSkirt(s.kind) ? { ...s, tree, size: skirtSize(tree, units) } : s;

/** A polygon's number of sides (an irregular one starts regular again). */
export function sidesShape(s: QuiltShape, sides: number): QuiltShape {
  if (s.kind === 'regular') return { ...s, sides };
  if (s.kind === 'irregular') return { ...s, sides, corners: regularCorners(sides) };
  return s;
}

export const moveShape = (s: QuiltShape, at: Pt): QuiltShape => ({ ...s, at: [at[0], at[1]] });
