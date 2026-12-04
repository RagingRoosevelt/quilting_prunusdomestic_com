// Carving suggestions (spec 056, prototype I): straight cuts right across a patch that cut off the
// biggest area of one colour, from the outside in. Per patch, strips across it in 90 directions are
// walked in from each side while each strip is one colour; the cut goes where that stops, nudged
// onto the strongest picture edge. Block units throughout; the picture through its `Mapping`.
import type { Pt } from './sew';
import { area } from './sew';
import { cross, dist, dot, inPoly, lerp, nearestOn, sub, unit, type Seg } from './geom';
import { colorAt, fromImg, hiddenAt, toImg, type Mapping, type Work } from './picture';

export interface Face {
  key: string;
  poly: Pt[];
}
type Rgb = [number, number, number];
/**
 * The color carving gives what a mask hides: far from every real color, so the hidden background
 * counts as one area and cuts trace round what shows.
 */
export const HIDDEN: Rgb = [-512, -512, -512];
interface Samples {
  pts: { p: Pt; c: Rgb }[];
  step: number;
}
export interface Cut {
  seg: Seg;
  d: Pt;
  off: number;
  /** The piece cut off lies on the side of `off` where dot(p, d) is less (true) or more. */
  less: boolean;
  /** Area cut off (block units²) and its share of the patch. */
  area: number;
  frac: number;
  color: Rgb;
  face: Face;
  piece?: Pt[];
}

/**
 * Points on a grid inside a patch with the picture's colour there (about 2000); with `hidden`, what
 * a mask hides is sampled as HIDDEN (else left out). The step is at least
 * 1/400 of the block: a sliver patch would otherwise make a near-zero step (a hang).
 */
export function samplesOf(
  poly: Pt[],
  w: Work,
  m: Mapping,
  blockSize: number,
  hidden = false,
): Samples {
  const xs = poly.map((p) => p[0]),
    ys = poly.map((p) => p[1]);
  const step = Math.max(Math.sqrt(Math.abs(area(poly)) / 2000), blockSize / 400);
  const pts: Samples['pts'] = [];
  for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step)
    for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
      if (!inPoly(poly, [x, y])) continue;
      const q = toImg(m, [x, y]);
      const c = colorAt(w, q) ?? (hidden && hiddenAt(w, q) ? HIDDEN : null);
      if (c) pts.push({ p: [x, y], c });
    }
  return { pts, step };
}
/** The straight line across `poly` at dot(p, d) = off (for convex patches, its two ends). */
export function chordAt(poly: Pt[], d: Pt, off: number): Seg | null {
  const hits: Pt[] = [];
  poly.forEach((u, i) => {
    const v = poly[(i + 1) % poly.length]!;
    const su = dot(u, d) - off,
      sv = dot(v, d) - off;
    if (su < 0 !== sv < 0) hits.push(lerp(u, v, su / (su - sv)));
  });
  if (hits.length < 2) return null;
  const pd: Pt = [-d[1], d[0]];
  hits.sort((a, b) => dot(a, pd) - dot(b, pd));
  return dist(hits[0]!, hits[hits.length - 1]!) > 1e-6 ? [hits[0]!, hits[hits.length - 1]!] : null;
}
/** The part of `poly` on one side of dot(p, d) = off. */
export function clipHalf(poly: Pt[], d: Pt, off: number, less: boolean): Pt[] {
  const inside = (q: Pt) => (less ? dot(q, d) <= off : dot(q, d) >= off);
  const cut = (a: Pt, b: Pt) => {
    const sa = dot(a, d) - off,
      sb = dot(b, d) - off;
    return lerp(a, b, sa / (sa - sb));
  };
  const out: Pt[] = [];
  poly.forEach((c, i) => {
    const p = poly[(i - 1 + poly.length) % poly.length]!;
    if (inside(c)) {
      if (!inside(p)) out.push(cut(p, c));
      out.push(c);
    } else if (inside(p)) out.push(cut(p, c));
  });
  return out;
}
/** Mean picture-edge strength along a block segment. */
export function gradAlong(seg: Seg, w: Work, m: Mapping): number {
  const A = toImg(m, seg[0]),
    B = toImg(m, seg[1]);
  const n = Math.max(10, Math.round(dist(A, B)));
  let s = 0,
    k = 0;
  for (let i = 0; i <= n; i++) {
    const q = lerp(A, B, i / n);
    const x = Math.floor(q[0]),
      y = Math.floor(q[1]);
    if (x < 0 || y < 0 || x >= w.W || y >= w.H) continue;
    s += w.grad[y * w.W + x]!;
    k++;
  }
  return k ? s / k : 0;
}

export interface CarveSettings {
  /** Colour range: how different a colour can be and still be the same (RGB distance). */
  tol: number;
  /** Purity: share of each strip that must be that colour (0–100). */
  purity: number;
}

/** A patch's cuts, or `done` when it's all one colour already. */
export function carveFace(f: Face, S: Samples, set: CarveSettings): { done: boolean; cuts: Cut[] } {
  const N = S.pts.length;
  if (N < 40) return { done: false, cuts: [] };
  const tol2 = set.tol ** 2,
    P = set.purity / 100;
  const near = (c: Rgb, r: Rgb) =>
    (c[0] - r[0]) ** 2 + (c[1] - r[1]) ** 2 + (c[2] - r[2]) ** 2 <= tol2;
  const bins = new Map<string, Rgb[]>();
  for (const s of S.pts) {
    const k = s.c.map((v) => Math.floor(v / 32)).join(',');
    const l = bins.get(k);
    if (l) l.push(s.c);
    else bins.set(k, [s.c]);
  }
  const top = [...bins.values()].sort((a, b) => b.length - a.length)[0]!;
  const mean = (cs: Rgb[]): Rgb =>
    [0, 1, 2].map((i) => cs.reduce((a, c) => a + c[i]!, 0) / cs.length) as Rgb;
  if (S.pts.filter((s) => near(s.c, mean(top))).length / N >= P) return { done: true, cuts: [] };
  const A = Math.abs(area(f.poly));
  const cuts: Cut[] = [];
  for (let deg = 0; deg < 180; deg += 2) {
    const th = (deg * Math.PI) / 180,
      d: Pt = [Math.cos(th), Math.sin(th)];
    const pr = S.pts.map((s) => dot(s.p, d));
    let lo = Infinity,
      hi = -Infinity;
    for (const v of pr) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const nb = Math.max(1, Math.ceil((hi - lo) / S.step + 1e-9));
    const bands: number[][] = Array.from({ length: nb }, () => []);
    pr.forEach((v, i) => bands[Math.min(nb - 1, Math.floor((v - lo) / S.step))]!.push(i));
    for (const fwd of [true, false]) {
      const order = fwd ? bands : bands.slice().reverse();
      const first: number[] = [];
      for (const b of order) {
        first.push(...b);
        if (first.length >= 5) break;
      }
      const ref = mean(first.map((j) => S.pts[j]!.c));
      // Hidden background is cut away purer: better a sliver of it left than a cut into what shows.
      const p = ref[0] < 0 ? Math.max(P, 0.98) : P;
      let n = 0,
        k = 0;
      for (const b of order) {
        if (b.length && b.filter((j) => near(S.pts[j]!.c, ref)).length / b.length < p) break;
        n += b.length;
        k++;
      }
      if (k < 2 || n < N * 0.03 || n > N * 0.97) continue;
      const off = fwd ? lo + k * S.step : lo + (nb - k) * S.step;
      const seg = chordAt(f.poly, d, off);
      if (seg)
        cuts.push({ seg, d, off, less: fwd, area: (n / N) * A, frac: n / N, color: ref, face: f });
    }
  }
  return { done: false, cuts };
}
/**
 * Nudge a cut (a step either way, ±2°) onto the strongest picture edge, but never so far that the
 * piece it cuts off is less pure than `set` asks (then the cut stays where it was found).
 */
export function refine(c: Cut, S: Samples, set: CarveSettings, w: Work, m: Mapping): Cut {
  const r = nudge(c, S.step, w, m);
  if (r === c) return c;
  const off = S.pts.filter((s) => (r.less ? dot(s.p, r.d) < r.off : dot(s.p, r.d) > r.off));
  const tol2 = set.tol ** 2;
  const pure =
    off.filter(
      (s) =>
        (s.c[0] - c.color[0]) ** 2 + (s.c[1] - c.color[1]) ** 2 + (s.c[2] - c.color[2]) ** 2 <=
        tol2,
    ).length / Math.max(1, off.length);
  return pure >= set.purity / 100 ? r : c;
}
function nudge(c: Cut, step: number, w: Work, m: Mapping): Cut {
  const th0 = Math.atan2(c.d[1], c.d[0]);
  let best = c,
    bg = gradAlong(c.seg, w, m);
  const mid = lerp(c.seg[0], c.seg[1], 0.5);
  for (let da = -2; da <= 2; da += 0.5)
    for (let k = -10; k <= 10; k++) {
      const th = th0 + (da * Math.PI) / 180,
        d: Pt = [Math.cos(th), Math.sin(th)];
      const off = dot(mid, d) + (k / 10) * step;
      const seg = chordAt(c.face.poly, d, off);
      if (!seg) continue;
      const g = gradAlong(seg, w, m);
      if (g > bg) {
        bg = g;
        best = { ...c, seg, d, off };
      }
    }
  return best;
}

/**
 * The outline of what shows inside a patch, as block points (for `hug`): pixels that show with a
 * neighbour that doesn't (hidden, off the picture or outside the patch). A line resting against
 * what shows always touches one of these, so the inside pixels needn't be looked at.
 */
export function shownIn(poly: Pt[], w: Work, m: Mapping): Pt[] {
  const xs = poly.map((p) => p[0]),
    ys = poly.map((p) => p[1]);
  const [ax, ay] = toImg(m, [Math.min(...xs), Math.min(...ys)]),
    [bx, by] = toImg(m, [Math.max(...xs), Math.max(...ys)]);
  const x0 = Math.max(0, Math.floor(ax)),
    y0 = Math.max(0, Math.floor(ay)),
    x1 = Math.min(w.W - 1, Math.ceil(bx)),
    y1 = Math.min(w.H - 1, Math.ceil(by));
  if (x1 < x0 || y1 < y0) return [];
  const gw = x1 - x0 + 1,
    gh = y1 - y0 + 1;
  const on = new Uint8Array(gw * gh);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if ((!w.keep || w.keep[y * w.W + x]) && inPoly(poly, fromImg(m, [x + 0.5, y + 0.5])))
        on[(y - y0) * gw + (x - x0)] = 1;
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < gw && y < gh && on[y * gw + x] === 1;
  const out: Pt[] = [];
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++)
      if (at(x, y) && !(at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1)))
        out.push(fromImg(m, [x0 + x + 0.5, y0 + y + 0.5]));
  return out;
}
/**
 * A cut of hidden background moved in until it rests against what shows (picture-pixel exact, a few
 * stray pixels let through), turned up to ±6° to cut off the most: no edge nudge, which can't see
 * into the hidden part and can swing a long cut into the subject.
 */
export function hug(c: Cut, shown: Pt[], m: Mapping): Cut {
  if (!shown.length) return c;
  const px = m.frame.w / m.W;
  const allow = Math.max(3, Math.round(shown.length * 0.005));
  const A = Math.abs(area(c.face.poly));
  const th0 = Math.atan2(c.d[1], c.d[0]);
  let best = c,
    ba = -1;
  for (let da = -6; da <= 6; da += 0.5) {
    const th = th0 + (da * Math.PI) / 180,
      d: Pt = [Math.cos(th), Math.sin(th)];
    const pr = shown.map((p) => dot(p, d)).sort((a, b) => a - b);
    // The line just short of the `allow`-th shown pixel from the cut side.
    const off = c.less
      ? pr[Math.min(allow, pr.length - 1)]! - px / 2
      : pr[Math.max(0, pr.length - 1 - allow)]! + px / 2;
    const seg = chordAt(c.face.poly, d, off);
    if (!seg) continue;
    const a = Math.abs(area(clipHalf(c.face.poly, d, off, c.less)));
    if (a > ba && a < A * 0.97) {
      ba = a;
      best = { ...c, seg, d, off, area: a, frac: a / A };
    }
  }
  return best;
}

/**
 * Up to `max` cuts over all patches, biggest first: refined, the same cut found again (about the
 * same direction through about the same place) left out, and ones along a line already drawn too.
 * `done` holds the keys of patches already one colour.
 */
export function carveSuggestions(
  faces: Face[],
  drawn: Seg[],
  w: Work,
  m: Mapping,
  size: [number, number],
  set: CarveSettings,
  max = 6,
): { list: Cut[]; done: Set<string> } {
  const blockSize = Math.max(...size);
  const done = new Set<string>();
  const all: { c: Cut; S: Samples }[] = [];
  for (const f of faces) {
    if (Math.abs(area(f.poly)) < (size[0] * size[1]) / 2000) continue; // slivers
    const S = samplesOf(f.poly, w, m, blockSize, true);
    const r = carveFace(f, S, set);
    if (r.done) done.add(f.key);
    for (const c of r.cuts) all.push({ c, S });
  }
  all.sort((a, b) => b.c.area - a.c.area);
  const tol = blockSize / 40;
  const list: Cut[] = [];
  const shown = new Map<string, Pt[]>();
  let hugs = 0;
  for (const { c: c0, S } of all) {
    if (list.length >= max) break;
    let c: Cut;
    if (c0.color[0] === HIDDEN[0]) {
      // Most background cuts settle on the same few lines: fit the biggest few dozen only.
      if (++hugs > 40) continue;
      let sh = shown.get(c0.face.key);
      if (!sh) shown.set(c0.face.key, (sh = shownIn(c0.face.poly, w, m)));
      c = hug(c0, sh, m);
    } else c = refine(c0, S, set, w, m);
    const dir = unit(sub(c.seg[1], c.seg[0]))!;
    const mid = lerp(c.seg[0], c.seg[1], 0.5);
    const same = (o: Cut) => {
      const od = unit(sub(o.seg[1], o.seg[0]))!;
      return (
        Math.abs(cross(od, dir)) < Math.sin((10 * Math.PI) / 180) &&
        Math.abs(cross(od, sub(mid, o.seg[0]))) < tol * 1.6
      );
    };
    if (list.some(same)) continue;
    if ([0.25, 0.5, 0.75].every((t) => nearestOn(drawn, lerp(c.seg[0], c.seg[1], t), tol / 4)))
      continue;
    list.push({ ...c, piece: clipHalf(c.face.poly, c.d, c.off, c.less) });
  }
  list.sort((a, b) => b.area - a.area); // hugging can change a cut's size
  return { list, done };
}
