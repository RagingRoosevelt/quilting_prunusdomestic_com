// Carve and Detail lines (owner, 2026-12-17): an FPP block keeps which of its lines were drawn in
// the Carve step (`fpp.carve`, segment ids; absent = every line, as blocks drawn before). The Carve
// step shows and edits only those; Detail shows both, told apart by color; the Sections step can
// make a section of each area the carve lines enclose.
import type { Foundation } from '../schema/block';
import { newId } from '../ids';
import { index, type FppShape, type Pt } from './sew';
import { segOf, type GLine, type Graph } from './graph';

/** The carve lines: those listed, or every line when none are. */
export function carveSet(g: Graph, carve: readonly string[] | undefined): Set<string> {
  return new Set(carve ?? g.lines.map((l) => l.id));
}

/** Distance from `p` to segment ab. */
function off(p: Pt, a: Pt, b: Pt): number {
  const ux = b[0] - a[0],
    uy = b[1] - a[1];
  const L2 = ux * ux + uy * uy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * ux, p[1] - a[1] - t * uy);
}
const onAny = (p: Pt, lines: [Pt, Pt][], tol: number) =>
  lines.some(([a, b]) => off(p, a, b) <= tol);

/**
 * The carve lines after an edit: those kept; lines new in this edit when it was made in the Carve
 * step; and pieces of a carve line split in either step (lying along one).
 */
export function nextCarve(
  before: Graph,
  carve: readonly string[] | undefined,
  after: Graph,
  inCarve: boolean,
  tol: number,
): string[] {
  const was = carveSet(before, carve);
  const old = new Set(before.lines.map((l) => l.id));
  const carveSegs = before.lines.filter((l) => was.has(l.id)).map((l) => segOf(before, l));
  return after.lines
    .filter((l) => {
      if (old.has(l.id)) return was.has(l.id);
      if (inCarve) return true;
      // A piece of a split carve line: both ends on the same one (not a line from one to another).
      const [a, b] = segOf(after, l);
      return carveSegs.some(([p, q]) => off(a, p, q) <= tol && off(b, p, q) <= tol);
    })
    .map((l) => l.id);
}

/** The drawing with only its carve lines (and the nodes they and no other lines use). */
export function carveOnly(g: Graph, carve: Set<string>): Graph {
  const lines = g.lines.filter((l) => carve.has(l.id));
  const used = new Set(lines.flatMap((l) => [l.a, l.b]));
  const detail = new Set(g.lines.filter((l) => !carve.has(l.id)).flatMap((l) => [l.a, l.b]));
  const nodes = new Map([...g.nodes].filter(([id]) => used.has(id) || !detail.has(id)));
  return { ...g, nodes, lines };
}

/**
 * A carve-only drawing edited, put back with the detail lines `full` had (those still attached).
 * Hidden detail nodes sitting on a carve line ride with it, as nodes on a line do.
 */
export function mergeCarve(full: Graph, edited: Graph, carve: Set<string>, tol = 1e-6): Graph {
  const nodes = new Map(full.nodes);
  // Nodes the edit removed go (a detail line on one goes with it); moved and new ones come in.
  const shown = carveOnly(full, carve).nodes;
  for (const id of shown.keys()) if (!edited.nodes.has(id)) nodes.delete(id);
  for (const [id, p] of edited.nodes) nodes.set(id, p);
  const after = new Map(edited.lines.map((l) => [l.id, l]));
  for (const [id, p] of full.nodes) {
    if (shown.has(id)) continue;
    for (const l of full.lines) {
      const now = carve.has(l.id) && after.get(l.id);
      if (!now) continue;
      const [a, b] = segOf(full, l);
      if (off(p, a, b) > tol) continue;
      const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      const t = L2 ? ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2 : 0;
      const [a2, b2] = [edited.nodes.get(now.a)!, edited.nodes.get(now.b)!];
      nodes.set(id, [a2[0] + t * (b2[0] - a2[0]), a2[1] + t * (b2[1] - a2[1])]);
      break;
    }
  }
  const detail: GLine[] = full.lines.filter(
    (l) => !carve.has(l.id) && nodes.has(l.a) && nodes.has(l.b),
  );
  return { ...edited, nodes, lines: [...edited.lines, ...detail] };
}

/**
 * The patches grouped by the areas the carve lines (and the outline) enclose: patches meeting
 * along a seam that isn't a carve line share an area. Areas in reading order (top, then left).
 */
export function carveRegions(block: FppShape, carveSegs: [Pt, Pt][]): string[][] {
  const ix = index(block);
  const up = new Map(block.patches.map((p) => [p.id, p.id]));
  const find = (x: string): string => (up.get(x) === x ? x : find(up.get(x)!));
  const tol = Math.max(ix.tol, 1e-6);
  for (const p of block.patches)
    for (const q of ix.neighbors(p.id)) {
      const cut = ix
        .between(p.id, q)
        .every(([a, b]) => onAny([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], carveSegs, tol));
      if (!cut) up.set(find(p.id), find(q));
    }
  const groups = new Map<string, string[]>();
  for (const p of block.patches) {
    const r = find(p.id);
    groups.set(r, [...(groups.get(r) ?? []), p.id]);
  }
  const top = (ids: string[]) => {
    const pts = ids.flatMap((id) => ix.byId.get(id)!.poly);
    return Math.min(...pts.map((p) => p[1] + p[0] * 1e-3));
  };
  return [...groups.values()].sort((a, b) => top(a) - top(b));
}

/** The block's outline as segments. */
const sidesOf = (g: Graph): [Pt, Pt][] =>
  g.outline.map((p, i): [Pt, Pt] => [p, g.outline[(i + 1) % g.outline.length]!]);
/** `p` sits on the outline or on a carve line other than `skip`. */
const held = (g: Graph, carve: Set<string>, p: Pt, tol: number, skip: string) =>
  onAny(p, sidesOf(g), tol) ||
  g.lines.some((x) => x.id !== skip && carve.has(x.id) && onAny(p, [segOf(g, x)], tol));

/**
 * Detail line `id` as a carve line (Detail step): allowed when both its ends sit on carve lines or
 * the block's edge (detail lines meeting there too don't matter). Null when it can't be.
 */
export function toCarve(g: Graph, carve: Set<string>, id: string, tol: number): string[] | null {
  const l = g.lines.find((x) => x.id === id);
  if (!l || carve.has(id)) return null;
  return segOf(g, l).every((p) => held(g, carve, p, tol, id)) ? [...carve, id] : null;
}
/** The detail lines at an end of line `id` that isn't on a carve line or the edge (what's in the way). */
export function carveBlockers(g: Graph, carve: Set<string>, id: string, tol: number): string[] {
  const l = g.lines.find((x) => x.id === id);
  if (!l) return [];
  const loose = segOf(g, l).filter((p) => !held(g, carve, p, tol, id));
  return g.lines
    .filter(
      (x) => x.id !== id && !carve.has(x.id) && loose.some((p) => onAny(p, [segOf(g, x)], tol)),
    )
    .map((x) => x.id);
}

/** A section per carve area, its patches painted on (no sewing numbers yet). */
export const regionSections = (regions: string[][]): Foundation => ({
  sections: regions.map((ids) => ({ id: newId(), patches: [], painted: ids.slice() })),
});

/** Carve and detail line colors when there's no picture to set them against. */
export const LINE_INKS = { carve: '#7b1fa2', detail: '#00796b' };

const hsl = (h: number, s: number, l: number): string => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};

/**
 * Carve and detail line colors that stand out on the picture (RGB 0–255, 3 per pixel; `keep`:
 * the pixels that show): the two hues furthest from the picture's own colors, apart from each
 * other, darker on a light picture and lighter on a dark one.
 */
export function contrastInks(rgb: Float32Array, keep?: Uint8Array): typeof LINE_INKS {
  const bins = new Float64Array(36);
  let light = 0,
    count = 0;
  for (let i = 0, n = rgb.length / 3; i < n; i += 7) {
    if (keep && !keep[i]) continue;
    const r = rgb[i * 3]! / 255,
      g = rgb[i * 3 + 1]! / 255,
      b = rgb[i * 3 + 2]! / 255;
    const mx = Math.max(r, g, b),
      mn = Math.min(r, g, b);
    light += (mx + mn) / 2;
    count++;
    const c = mx - mn;
    if (c < 0.08) continue;
    const h = mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
    bins[Math.floor(h * 6) % 36]! += c;
  }
  if (!count) return LINE_INKS;
  // How much of the picture's color sits near each hue (10° steps), purple first on ties.
  const near = (h: number) =>
    bins.reduce((s, w, i) => {
      const d = Math.min(Math.abs(i * 10 + 5 - h), 360 - Math.abs(i * 10 + 5 - h));
      return s + w * Math.max(0, 1 - d / 90);
    }, 0);
  const hues = Array.from({ length: 36 }, (_, i) => (280 + i * 10) % 360);
  const by = (xs: number[]) => xs.reduce((a, b) => (near(b) < near(a) ? b : a));
  const h1 = by(hues);
  const h2 = by(hues.filter((h) => Math.min(Math.abs(h - h1), 360 - Math.abs(h - h1)) >= 90));
  const l = light / count > 0.5 ? 0.32 : 0.72;
  return { carve: hsl(h1, 0.9, l), detail: hsl(h2, 0.9, l) };
}

/**
 * Carve line `id` as a detail line (Carve step): allowed unless another carve line ends on it and
 * nowhere else holding (no other carve line or the edge there). Null when it can't be.
 */
export function toDetail(g: Graph, carve: Set<string>, id: string, tol: number): string[] | null {
  if (!carve.has(id) || !g.lines.some((x) => x.id === id)) return null;
  if (detailBlockers(g, carve, id, tol).length) return null;
  return [...carve].filter((c) => c !== id);
}
/** The other carve lines with an end held only by line `id` (what keeps it a carve line). */
export function detailBlockers(g: Graph, carve: Set<string>, id: string, tol: number): string[] {
  const l = g.lines.find((x) => x.id === id);
  if (!l) return [];
  const seg = [segOf(g, l)];
  const without = new Set([...carve].filter((c) => c !== id));
  return g.lines
    .filter(
      (x) =>
        x.id !== id &&
        carve.has(x.id) &&
        segOf(g, x).some((p) => onAny(p, seg, tol) && !held(g, without, p, tol, x.id)),
    )
    .map((x) => x.id);
}
