// The FPP sewing rule (spec 056), from prototype I's fpp-core.js: a piece (or a group) sews on in one
// straight seam with everything sewn so far on one side of it; sections join two at a time along a
// straight line. Patches are polygons in block units. Searches stop at a deadline.

export type Pt = [number, number];
export interface PatchPoly {
  id: string;
  poly: Pt[];
}
export interface FppShape {
  size: [number, number];
  patches: PatchPoly[];
}
/** How sections join: a leaf is a section index; [a, b] joins two groups. */
export type JoinTree = number | [JoinTree, JoinTree];

const EPS = 1e-6;
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const edges = (poly: Pt[]): [Pt, Pt][] => poly.map((p, i) => [p, poly[(i + 1) % poly.length]!]);

export function area(poly: Pt[]): number {
  let s = 0;
  for (const [a, b] of edges(poly)) s += cross(a, b);
  return s / 2;
}
export function centroid(poly: Pt[]): Pt {
  let x = 0,
    y = 0,
    A = 0;
  for (const [a, b] of edges(poly)) {
    const c = cross(a, b);
    A += c;
    x += (a[0] + b[0]) * c;
    y += (a[1] + b[1]) * c;
  }
  return A ? [x / (3 * A), y / (3 * A)] : poly[0]!;
}
/** The part two segments share, if they lie on one line and overlap. */
function overlap([a, b]: [Pt, Pt], [c, d]: [Pt, Pt]): [Pt, Pt] | null {
  const u = sub(b, a);
  const L = Math.hypot(u[0], u[1]);
  if (L < EPS) return null;
  if (Math.abs(cross(u, sub(c, a))) / L > 1e-6 || Math.abs(cross(u, sub(d, a))) / L > 1e-6)
    return null;
  const t = (p: Pt) => dot(sub(p, a), u) / (L * L);
  const lo = Math.max(0, Math.min(t(c), t(d)));
  const hi = Math.min(1, Math.max(t(c), t(d)));
  if ((hi - lo) * L < 1e-6) return null;
  return [
    [a[0] + u[0] * lo, a[1] + u[1] * lo],
    [a[0] + u[0] * hi, a[1] + u[1] * hi],
  ];
}

export interface Index {
  byId: Map<string, PatchPoly>;
  /**
   * How far off a line still counts as on it, in block units: 0.01% of the block (0.001 in on a
   * 10 in block), so lines drawn a hair off straight (unseen, unsewable) still count as straight.
   */
  tol: number;
  /** Segments where patch a meets patch b. */
  between(a: string, b: string): [Pt, Pt][];
  neighbors(id: string): string[];
}
export function index(block: FppShape): Index {
  const byId = new Map(block.patches.map((p) => [p.id, p]));
  const cache = new Map<string, [Pt, Pt][]>();
  function between(a: string, b: string) {
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    let out = cache.get(k);
    if (!out) {
      out = [];
      const pa = byId.get(a),
        pb = byId.get(b);
      if (pa && pb)
        for (const e of edges(pa.poly))
          for (const f of edges(pb.poly)) {
            const o = overlap(e, f);
            if (o) out.push(o);
          }
      cache.set(k, out);
    }
    return out;
  }
  const neighbors = (id: string) =>
    block.patches.filter((p) => p.id !== id && between(id, p.id).length).map((p) => p.id);
  return { byId, between, neighbors, tol: 1e-4 * Math.max(...block.size) };
}

export interface Join {
  ok: boolean;
  why?: string;
  line?: [Pt, Pt];
}
/**
 * Can `adding` (patches) be sewn onto `sewn` (patches) in one straight seam? They must meet, all
 * along one line, with everything sewn so far on one side of it and the new part on the other
 * (the paper folds back along the line and the seam allowance is trimmed straight).
 */
export function joins(ix: Index, sewn: string[], adding: string[]): Join {
  const segs: [Pt, Pt][] = [];
  for (const a of sewn) for (const b of adding) segs.push(...ix.between(a, b));
  if (!segs.length) return { ok: false, why: 'doesn’t touch what’s sewn so far' };
  // The line from the longest shared edge: a short one's direction is too rough to test the rest by.
  const len = ([a, b]: [Pt, Pt]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [p, q] = segs.reduce((m, x) => (len(x) > len(m) ? x : m));
  const u = sub(q, p);
  const L = Math.hypot(u[0], u[1]);
  const side = (pt: Pt) => cross(u, sub(pt, p)) / L;
  for (const [a, b] of segs)
    if (Math.abs(side(a)) > ix.tol || Math.abs(side(b)) > ix.tol)
      return { ok: false, why: 'meets it along a bent line (a set-in seam)' };
  const sides = (ids: string[]) => {
    let lo = 0,
      hi = 0;
    for (const id of ids)
      for (const pt of ix.byId.get(id)?.poly ?? []) {
        const s = side(pt);
        lo = Math.min(lo, s);
        hi = Math.max(hi, s);
      }
    return [lo, hi] as const;
  };
  const [s0, s1] = sides(sewn);
  const [a0, a1] = sides(adding);
  const sewnLeft = s1 <= ix.tol,
    sewnRight = s0 >= -ix.tol;
  const addLeft = a1 <= ix.tol,
    addRight = a0 >= -ix.tol;
  if (!((sewnLeft && addRight) || (sewnRight && addLeft)))
    return { ok: false, why: 'needs a seam line through what’s sewn so far' };
  return { ok: true, line: [p, q] };
}

export interface Step extends Join {
  id: string;
}
/** Check a sewing order: each step after the first joins what came before. */
export function checkOrder(ix: Index, order: string[]): { steps: Step[]; ok: boolean } {
  const steps = order.map((id, i): Step =>
    i === 0 ? { id, ok: true } : { id, ...joins(ix, order.slice(0, i), [id]) },
  );
  return { steps, ok: steps.every((s) => s.ok) };
}

/** Thrown when a search passes its deadline. */
export class Timeout extends Error {
  constructor() {
    super('timeout');
  }
}

/**
 * A sewing order for these patches, if one exists. Peeled from the end: the last piece sewn joins
 * the rest along a straight line, so take such a piece off and find an order for the rest. Only a
 * few pieces can come off at each step, and sets with no order are remembered, so this searches far
 * less than building orders up from the first piece (which took exponential time to find there was
 * none). Peeling one piece can block another, so it backs up and tries the others. Pieces late in
 * `ids` are tried first, so the order keeps to `ids` where it can.
 */
export function findOrder(ix: Index, ids: string[], deadline = Infinity): string[] | null {
  const dead = new Set<string>();
  function go(left: string[]): string[] | null {
    if (left.length <= 1) return left.slice();
    const key = left.slice().sort().join(',');
    if (dead.has(key)) return null;
    if (Date.now() > deadline) throw new Timeout();
    for (let i = left.length - 1; i >= 0; i--) {
      const rest = left.filter((_, j) => j !== i);
      if (!joins(ix, rest, [left[i]!]).ok) continue;
      const r = go(rest);
      if (r) return [...r, left[i]!];
    }
    dead.add(key);
    return null;
  }
  return go(ids);
}

interface Line {
  p: Pt;
  d: Pt;
}
/** Straight lines along the patches' edges (each once), as point and unit direction. */
export function linesOf(ix: Index, ids: string[]): Line[] {
  const out: Line[] = [];
  for (const id of ids)
    for (const [a, b] of edges(ix.byId.get(id)?.poly ?? [])) {
      const u = sub(b, a);
      const L = Math.hypot(u[0], u[1]);
      if (L < EPS) continue;
      const d: Pt = [u[0] / L, u[1] / L];
      if (
        out.some(
          (l) => Math.abs(cross(l.d, d)) < 1e-4 && Math.abs(cross(l.d, sub(a, l.p))) < ix.tol,
        )
      )
        continue;
      out.push({ p: a, d });
    }
  return out;
}
/** Split groups by a line: every group wholly on one side, both sides used; else null. */
export function splitBy(ix: Index, groups: string[][], l: Line): [string[][], string[][]] | null {
  const L: string[][] = [],
    R: string[][] = [];
  for (const g of groups) {
    let lo = 0,
      hi = 0;
    for (const id of g)
      for (const pt of ix.byId.get(id)?.poly ?? []) {
        const s = cross(l.d, sub(pt, l.p));
        lo = Math.min(lo, s);
        hi = Math.max(hi, s);
      }
    if (hi <= ix.tol) L.push(g);
    else if (lo >= -ix.tol) R.push(g);
    else return null;
  }
  return L.length && R.length ? [L, R] : null;
}

/**
 * How sections join: a tree of straight seams. Null when no such tree exists (some join would need
 * a set-in seam).
 */
export function joinTree(ix: Index, sections: string[][]): JoinTree | null {
  const memo = new Map<string, JoinTree | null>();
  function go(idx: number[]): JoinTree | null {
    if (idx.length === 1) return idx[0]!;
    const key = idx.join(',');
    if (memo.has(key)) return memo.get(key)!;
    memo.set(key, null);
    const groups = idx.map((i) => sections[i]!);
    const inGroups = new Set(groups.flat());
    // Lines in the block's own patch order, so the tree doesn't depend on the sections' letters.
    for (const l of linesOf(
      ix,
      [...ix.byId.keys()].filter((id) => inGroups.has(id)),
    )) {
      const sp = splitBy(ix, groups, l);
      if (!sp) continue;
      const [a, b] = sp.map((side) => side.map((g) => idx[groups.indexOf(g)]!));
      if (
        !joins(
          ix,
          a!.flatMap((i) => sections[i]!),
          b!.flatMap((i) => sections[i]!),
        ).ok
      )
        continue;
      const ta = go(a!),
        tb = go(b!);
      if (ta !== null && tb !== null) {
        memo.set(key, [ta, tb]);
        return [ta, tb];
      }
    }
    return null;
  }
  return sections.length ? go(sections.map((_, i) => i)) : null;
}

/**
 * Pairs of touching sections that can never be joined: every two that touch are joined at some
 * step (each inside a bigger group, perhaps), and their shared edge is then part of that join's one
 * straight seam. So their shared edge must be straight, with each wholly on its side of its line.
 * Each pair (section indexes) with why and where they meet.
 */
export function joinConflicts(
  ix: Index,
  sections: string[][],
): { a: number; b: number; why: string; segs: [Pt, Pt][] }[] {
  const out: { a: number; b: number; why: string; segs: [Pt, Pt][] }[] = [];
  for (let a = 0; a < sections.length; a++)
    for (let b = a + 1; b < sections.length; b++) {
      const segs = sections[a]!.flatMap((x) => sections[b]!.flatMap((y) => ix.between(x, y)));
      if (!segs.length) continue;
      const j = joins(ix, sections[a]!, sections[b]!);
      if (!j.ok)
        out.push({
          a,
          b,
          why: j.why?.includes('bent') ? 'bent' : 'through',
          segs,
        });
    }
  return out;
}

/** Pieces in sewing order as runs that each sew (a new run where the next can't join the last). */
export function runsOf(ix: Index, ids: string[]): string[][] {
  const out: string[][] = [];
  for (const id of ids) {
    const last = out.at(-1);
    if (last && joins(ix, last, [id]).ok) last.push(id);
    else out.push([id]);
  }
  return out;
}

/**
 * One section split (after its k-th piece; the rest become sections of their own, as few as sew),
 * for sections that don't all join. Joining part of a section early and sewing its last pieces on after is the same
 * as those pieces being a section of their own. A split that lets everything join (`all`), else the
 * one that clears the most pairs that can never join (`fixed`: those pairs, as section indexes),
 * else null. Sections in such pairs are tried first, from the latest split back. Past `deadline`,
 * the best so far.
 */
export function findSplit(
  ix: Index,
  sections: string[][],
  deadline = Date.now() + 2000,
): { s: number; k: number; runs: string[][]; all: boolean; fixed: [number, number][] } | null {
  const before = joinConflicts(ix, sections);
  const first = new Set(before.flatMap((c) => [c.a, c.b]));
  const order = [...sections.keys()].sort((a, b) => Number(first.has(b)) - Number(first.has(a)));
  let best: {
    s: number;
    k: number;
    runs: string[][];
    all: boolean;
    fixed: [number, number][];
  } | null = null;
  for (const s of order)
    for (let k = sections[s]!.length - 1; k >= 1; k--) {
      if (Date.now() > deadline) return best;
      const tail = sections[s]!.slice(k);
      // The rest as few sections as sew, else one piece each.
      const ways = [runsOf(ix, tail), tail.map((id) => [id])];
      for (const rest of ways.slice(0, ways[0]!.length === tail.length ? 1 : 2)) {
        const n = rest.length;
        const split = [
          ...sections.slice(0, s),
          sections[s]!.slice(0, k),
          ...rest,
          ...sections.slice(s + 1),
        ];
        // Old indexes of the new sections: s and its new parts all stand for s.
        const old = (i: number) => (i <= s ? i : i <= s + n ? s : i - n);
        const after = new Set(
          joinConflicts(ix, split)
            .map((c) => [old(c.a), old(c.b)])
            .filter(([a, b]) => a !== b)
            .map(([a, b]) => `${a},${b}`),
        );
        const fixed = before
          .filter((c) => !after.has(`${c.a},${c.b}`))
          .map((c): [number, number] => [c.a, c.b]);
        if (joinTree(ix, split)) return { s, k, runs: rest, all: true, fixed };
        if (
          fixed.length &&
          after.size < before.length &&
          (!best || fixed.length > best.fixed.length)
        )
          best = { s, k, runs: rest, all: false, fixed };
      }
    }
  return best;
}

/**
 * Where joining gets stuck (for showing when `joinTree` finds no tree and no pair is to blame):
 * the smallest group of sections, met on the way, that no straight seam splits into two parts
 * that each join (section indexes).
 */
export function stuckGroup(ix: Index, sections: string[][]): number[] {
  const memo = new Map<string, boolean>();
  let least: number[] = sections.map((_, i) => i);
  function go(idx: number[]): boolean {
    if (idx.length === 1) return true;
    const key = idx.join(',');
    if (memo.has(key)) return memo.get(key)!;
    memo.set(key, false);
    const groups = idx.map((i) => sections[i]!);
    let cut = false;
    for (const l of linesOf(ix, groups.flat())) {
      const sp = splitBy(ix, groups, l);
      if (!sp) continue;
      const [a, b] = sp.map((side) => side.map((g) => idx[groups.indexOf(g)]!));
      if (
        !joins(
          ix,
          a!.flatMap((i) => sections[i]!),
          b!.flatMap((i) => sections[i]!),
        ).ok
      )
        continue;
      cut = true;
      if (go(a!) && go(b!)) {
        memo.set(key, true);
        return true;
      }
    }
    if (!cut && idx.length < least.length) least = idx;
    return false;
  }
  go(sections.map((_, i) => i));
  return least;
}

/** Section indexes in tree order (left to right). */
export const leaves = (t: JoinTree | null): number[] =>
  t === null ? [] : Array.isArray(t) ? [...leaves(t[0]), ...leaves(t[1])] : [t];
/** Section indexes in joining order (the first pair joined first). */
export function joinLeaves(t: JoinTree | null): number[] {
  const out: number[] = [];
  (function walk(x: JoinTree | null) {
    if (!Array.isArray(x)) return;
    walk(x[0]);
    walk(x[1]);
    for (const l of leaves(x)) if (!out.includes(l)) out.push(l);
  })(t);
  return out.length ? out : leaves(t);
}
const minLeaf = (t: JoinTree) => Math.min(...leaves(t));
/** The tree with each join's earlier letters first (A + B, not B + A). */
export function tidy(t: JoinTree): JoinTree {
  if (!Array.isArray(t)) return t;
  const a = tidy(t[0]),
    b = tidy(t[1]);
  return minLeaf(a) <= minLeaf(b) ? [a, b] : [b, a];
}

export interface Proposal {
  sections: string[][];
  tree: JoinTree | null;
}
/**
 * Sections by straight cuts, as patterns are usually planned: a part that sews in order is a
 * section; otherwise cut it along a straight line through the block that crosses no patch, and
 * section each side. Distinct proposals, fewest sections first. Past `deadline` (ms since epoch),
 * what was found so far, with `gaveUp`.
 */
export function propose(
  block: FppShape,
  deadline = Date.now() + 2000,
): Proposal[] & { gaveUp: boolean; stuck: string[] } {
  const ix = index(block);
  const unitsOf = (ids: string[]) => ids.map((id) => [id]);
  const memo = new Map<string, string[][] | null>();
  /** Parts with no sewing order that no straight line cuts: where a set-in seam is. */
  const dead: string[][] = [];
  function best(ids: string[]): string[][] | null {
    if (Date.now() > deadline) throw new Timeout();
    const key = ids.slice().sort().join(',');
    if (memo.has(key)) return memo.get(key)!;
    memo.set(key, null);
    const units = unitsOf(ids);
    const order = findOrder(ix, ids, deadline);
    let out: string[][] | null = order ? [order] : null;
    let cut = false;
    if (!out)
      for (const l of linesOf(ix, ids)) {
        const sp = splitBy(ix, units, l);
        if (!sp) continue;
        cut = true;
        const a = best(sp[0].flat()),
          b = best(sp[1].flat());
        if (a && b && (!out || a.length + b.length < out.length)) out = [...a, ...b];
      }
    if (!out && !cut) dead.push(ids);
    memo.set(key, out);
    return out;
  }
  const all = block.patches.map((p) => p.id);
  const found: Proposal[] = [];
  const keys = new Set<string>();
  const add = (sections: string[][] | null) => {
    if (!sections) return;
    const k = sections
      .map((s) => s.slice().sort().join(','))
      .sort()
      .join(' | ');
    if (keys.has(k)) return;
    keys.add(k);
    let tree = joinTree(ix, sections);
    // Letters in joining order (A + B, then AB + C), as the tree is found again from them.
    for (let n = 0; n < 4 && tree !== null; n++) {
      const order = joinLeaves(tree);
      if (order.every((i, k2) => i === k2)) break;
      sections = order.map((i) => sections![i]!);
      tree = joinTree(ix, sections);
    }
    found.push({ sections, tree });
  };
  let gaveUp = false;
  try {
    const top = best(all);
    add(top);
    // Alternatives: each first cut, then the best after it (none that set a lone patch apart when
    // the best needs none).
    const lone = top?.some((x) => x.length === 1);
    for (const l of linesOf(ix, all)) {
      const sp = splitBy(ix, unitsOf(all), l);
      if (!sp) continue;
      const a = best(sp[0].flat()),
        b = best(sp[1].flat());
      if (a && b && (lone || ![...a, ...b].some((x) => x.length === 1))) add([...a, ...b]);
    }
  } catch (err) {
    if (!(err instanceof Timeout)) throw err;
    gaveUp = true;
  }
  found.sort(
    (x, y) =>
      Number(y.tree !== null) - Number(x.tree !== null) || x.sections.length - y.sections.length,
  );
  // The smallest such parts (none holding another), for showing.
  const sets = dead.map((d) => new Set(d));
  const least = sets.filter(
    (a) => !sets.some((b) => b !== a && b.size < a.size && [...b].every((x) => a.has(x))),
  );
  const stuck = found.length ? [] : [...new Set(least.flatMap((a) => knot(ix, [...a])))];
  return Object.assign(found, { gaveUp, stuck });
}

/**
 * Points inside the block where three or more seams meet and none carries straight on (a Y): no
 * sewing order or straight cut gets past one, so a set-in seam is forced there. With the patches
 * round each, and `bend`: how far (degrees) the straightest pair of seams there is from carrying
 * straight on (a few degrees: a line meant to be straight, drawn slightly bent).
 */
export function yJunctions(block: FppShape): { p: Pt; ids: string[]; bend: number }[] {
  const [w, h] = block.size,
    eps = 1e-6;
  const at = new Map<string, { p: Pt; d: number[]; ids: Set<string> }>();
  for (const pa of block.patches) {
    const n = pa.poly.length;
    pa.poly.forEach((p, i) => {
      const k = `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
      const e = at.get(k) ?? { p, d: [], ids: new Set<string>() };
      e.ids.add(pa.id);
      for (const q of [pa.poly[(i + 1) % n]!, pa.poly[(i + n - 1) % n]!])
        e.d.push(Math.atan2(q[1] - p[1], q[0] - p[0]));
      at.set(k, e);
    });
  }
  const same = (a: number, b: number) =>
    Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-3;
  const out: { p: Pt; ids: string[]; bend: number }[] = [];
  for (const e of at.values()) {
    const [x, y] = e.p;
    if (x < eps || y < eps || x > w - eps || y > h - eps) continue;
    const ways: number[] = [];
    for (const a of e.d) if (!ways.some((b) => same(a, b))) ways.push(a);
    if (ways.length >= 3 && !ways.some((a) => ways.some((b) => same(a, b + Math.PI)))) {
      let bend = 180;
      for (const a of ways)
        for (const b of ways) {
          const off = Math.abs(Math.atan2(Math.sin(a - b - Math.PI), Math.cos(a - b - Math.PI)));
          bend = Math.min(bend, (off * 180) / Math.PI);
        }
      out.push({ p: e.p, ids: [...e.ids], bend });
    }
  }
  return out;
}

/**
 * What of a part with no sewing order is in the way: peel off every patch that could be sewn last
 * (it joins the rest along a straight line) until none can; the patches left hold the set-in seam.
 */
export function knot(ix: Index, ids: string[]): string[] {
  let left = ids.slice();
  for (;;) {
    const p = left.find(
      (id) =>
        joins(
          ix,
          left.filter((x) => x !== id),
          [id],
        ).ok,
    );
    if (!p || left.length <= 2) return left;
    left = left.filter((x) => x !== p);
  }
}

/** Grow the largest sewable section from `seed` among `free` patches. */
export function grow(ix: Index, seed: string, free: string[]): string[] {
  const order = [seed];
  for (;;) {
    const cand = free.filter((id) => !order.includes(id) && joins(ix, order, [id]).ok);
    if (!cand.length) return order;
    order.push(cand[0]!);
  }
}

/** Sections grown one at a time, the first from patch `start` (an index into the free list). */
export function growAll(block: FppShape, start = 0): string[][] {
  const ix = index(block);
  let free = block.patches.map((p) => p.id);
  const out: string[][] = [];
  let k = start;
  while (free.length) {
    const order = grow(ix, free[k % free.length]!, free);
    k = 0;
    out.push(order);
    free = free.filter((id) => !order.includes(id));
  }
  return out;
}

const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
/** Section letters: A to Z, then AA to ZZ. */
export const LETTERS: readonly string[] = [...AZ, ...AZ.flatMap((a) => AZ.map((b) => a + b))];
/** Each section's check, and how they join. */
export function report(block: FppShape, sections: string[][]) {
  const ix = index(block);
  const each = sections.map((ids) => checkOrder(ix, ids));
  const raw = sections.length && each.every((e) => e.ok) ? joinTree(ix, sections) : null;
  const tree = raw === null ? null : tidy(raw);
  return { each, tree, ok: each.every((e) => e.ok) && tree !== null };
}
/** "Join A + B, then AB + C." */
export function joinText(tree: JoinTree | null): string {
  if (tree === null) return '';
  if (!Array.isArray(tree)) return 'One section: nothing to join.';
  const steps: string[] = [];
  // A few single letters run together (AB); more as ranges (A–J, L).
  const name = (t: JoinTree) => {
    const ix = leaves(t).sort((x, y) => x - y);
    if (ix.length <= 3 && ix.every((i) => i < 26)) return ix.map((i) => LETTERS[i]).join('');
    const runs: [number, number][] = [];
    for (const i of ix) {
      const r = runs.at(-1);
      if (r && i === r[1] + 1) r[1] = i;
      else runs.push([i, i]);
    }
    return runs
      .map(([a, b]) =>
        b - a >= 2
          ? `${LETTERS[a]}–${LETTERS[b]}`
          : a === b
            ? LETTERS[a]
            : `${LETTERS[a]}, ${LETTERS[b]}`,
      )
      .join(', ');
  };
  (function walk(t: JoinTree) {
    if (!Array.isArray(t)) return;
    walk(t[0]);
    walk(t[1]);
    const part = (x: JoinTree) => (name(x).includes(', ') ? `(${name(x)})` : name(x));
    steps.push(`${part(t[0])} + ${part(t[1])}`);
  })(tidy(tree));
  return `Join ${steps.join(', then ')}.`;
}
