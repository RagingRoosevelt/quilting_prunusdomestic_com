// Reading the reference picture (spec 056, prototype I): a work image (box blur and color Sobel),
// the strongest edge near a point, straight edges (Hough transform, each fitted to its run), and a
// color area's outline (flood fill, contour, Douglas-Peucker). In image pixels; `toImg`/`fromImg`
// map block units through the picture's frame.
import type { Pt } from './sew';
import { cross, dist, sub } from './geom';

export interface Rgba {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}
export interface Work {
  W: number;
  H: number;
  /** Smoothed color, 3 per pixel. */
  rgb: Float32Array;
  /** Gradient strength per pixel. */
  grad: Float32Array;
  max: number;
  /** Which pixels show (1) when a mask hides part of the picture; none: all show. */
  keep?: Uint8Array;
}
/** Fixed edge settings (owner, 2026-12-04: no edge strength or smoothing controls). */
export const EDGE_STRENGTH = 0.2;
export const SMOOTHING = 1;

const clampi = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** The picture as smoothed color and color-gradient strength (edges between colors of one grey count). */
export function workImage(img: Rgba, blur = SMOOTHING, keep?: Uint8Array): Work {
  const { width: W, height: H, data: d } = img;
  let rgb = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    rgb[i * 3] = d[i * 4]!;
    rgb[i * 3 + 1] = d[i * 4 + 1]!;
    rgb[i * 3 + 2] = d[i * 4 + 2]!;
  }
  for (let pass = 0; pass < blur; pass++) {
    const o = new Float32Array(rgb.length);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let r = 0,
          g = 0,
          b = 0,
          n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx,
              yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const j = (yy * W + xx) * 3;
            r += rgb[j]!;
            g += rgb[j + 1]!;
            b += rgb[j + 2]!;
            n++;
          }
        const j = (y * W + x) * 3;
        o[j] = r / n;
        o[j + 1] = g / n;
        o[j + 2] = b / n;
      }
    rgb = o;
  }
  const grad = new Float32Array(W * H);
  let max = 1;
  const at = (x: number, y: number, ch: number) =>
    rgb[(clampi(y, 0, H - 1) * W + clampi(x, 0, W - 1)) * 3 + ch]!;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let m2 = 0;
      for (let ch = 0; ch < 3; ch++) {
        const gx =
          at(x + 1, y - 1, ch) +
          2 * at(x + 1, y, ch) +
          at(x + 1, y + 1, ch) -
          at(x - 1, y - 1, ch) -
          2 * at(x - 1, y, ch) -
          at(x - 1, y + 1, ch);
        const gy =
          at(x - 1, y + 1, ch) +
          2 * at(x, y + 1, ch) +
          at(x + 1, y + 1, ch) -
          at(x - 1, y - 1, ch) -
          2 * at(x, y - 1, ch) -
          at(x + 1, y - 1, ch);
        m2 += gx * gx + gy * gy;
      }
      // No edges on hidden pixels (their clutter); the picture's own edges where they meet what shows stay.
      const m = keep && !keep[y * W + x] ? 0 : Math.sqrt(m2);
      grad[y * W + x] = m;
      if (m > max) max = m;
    }
  return keep ? { W, H, rgb, grad, max, keep } : { W, H, rgb, grad, max };
}
/** Which pixels of a mask's alpha (RGBA) show: alpha at least half. */
export function keepOf(alpha: Rgba): Uint8Array {
  const k = new Uint8Array(alpha.width * alpha.height);
  for (let i = 0; i < k.length; i++) k[i] = alpha.data[i * 4 + 3]! >= 128 ? 1 : 0;
  return k;
}
export const edgeThreshold = (w: Work) => EDGE_STRENGTH * w.max;

/** Smoothed color at an image point, or null outside the picture or where the mask hides it. */
export function colorAt(w: Work, q: Pt): [number, number, number] | null {
  const x = Math.floor(q[0]),
    y = Math.floor(q[1]);
  if (x < 0 || y < 0 || x >= w.W || y >= w.H || (w.keep && !w.keep[y * w.W + x])) return null;
  const j = (y * w.W + x) * 3;
  return [w.rgb[j]!, w.rgb[j + 1]!, w.rgb[j + 2]!];
}

/** Whether the mask hides the picture at an image point (inside the picture). */
export function hiddenAt(w: Work, q: Pt): boolean {
  const x = Math.floor(q[0]),
    y = Math.floor(q[1]);
  return !!w.keep && x >= 0 && y >= 0 && x < w.W && y < w.H && !w.keep[y * w.W + x];
}

/** The strongest edge pixel within r (image px) of q, a little biased to near ones, or null. */
export function edgeNear(w: Work, q: Pt, r: number): Pt | null {
  const thr = edgeThreshold(w);
  let best: Pt | null = null,
    bs = 0;
  for (let y = Math.max(0, Math.floor(q[1] - r)); y <= Math.min(w.H - 1, Math.ceil(q[1] + r)); y++)
    for (
      let x = Math.max(0, Math.floor(q[0] - r));
      x <= Math.min(w.W - 1, Math.ceil(q[0] + r));
      x++
    ) {
      const d = Math.hypot(x + 0.5 - q[0], y + 0.5 - q[1]);
      const gv = w.grad[y * w.W + x]!;
      if (d > r || gv < thr) continue;
      const s = gv * (1 - (0.5 * d) / r);
      if (s > bs) {
        bs = s;
        best = [x + 0.5, y + 0.5];
      }
    }
  return best;
}

export interface EdgeSeg {
  a: Pt;
  b: Pt;
  len: number;
}
/** Straight picture edges, longest first: Hough peaks, each its longest run of edge pixels, fitted. */
export function houghSegments(w: Work): EdgeSeg[] {
  const { W, H, grad } = w;
  const thr = edgeThreshold(w);
  const xs: number[] = [],
    ys: number[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (grad[y * W + x]! >= thr) {
        xs.push(x + 0.5);
        ys.push(y + 0.5);
      }
  const stride = Math.max(1, Math.floor(xs.length / 40000));
  const NT = 180,
    diag = Math.hypot(W, H),
    NR = Math.ceil(diag * 2) + 2;
  const cs: number[] = [],
    sn: number[] = [];
  for (let t = 0; t < NT; t++) {
    cs.push(Math.cos((t * Math.PI) / NT));
    sn.push(Math.sin((t * Math.PI) / NT));
  }
  const acc = new Int32Array(NT * NR);
  for (let i = 0; i < xs.length; i += stride)
    for (let t = 0; t < NT; t++)
      acc[t * NR + Math.round(xs[i]! * cs[t]! + ys[i]! * sn[t]! + diag)]!++;
  const minV = 25 / stride;
  const peaks: { t: number; r: number; v: number }[] = [];
  for (let t = 0; t < NT; t++)
    for (let r = 0; r < NR; r++) {
      const v = acc[t * NR + r]!;
      if (v < minV) continue;
      let top = true;
      for (let dt = -2; dt <= 2 && top; dt++)
        for (let dr = -3; dr <= 3; dr++) {
          const tt = (t + dt + NT) % NT,
            rr = r + dr;
          if ((dt || dr) && rr >= 0 && rr < NR && acc[tt * NR + rr]! > v) {
            top = false;
            break;
          }
        }
      if (top) peaks.push({ t, r, v });
    }
  peaks.sort((a, b) => b.v - a.v);
  const out: EdgeSeg[] = [];
  for (const pk of peaks.slice(0, 60)) {
    const c = cs[pk.t]!,
      s = sn[pk.t]!,
      rho = pk.r - diag;
    const sup: [number, number, number][] = [];
    for (let i = 0; i < xs.length; i++)
      if (Math.abs(xs[i]! * c + ys[i]! * s - rho) <= 1.2)
        sup.push([-xs[i]! * s + ys[i]! * c, xs[i]!, ys[i]!]);
    sup.sort((a, b) => a[0] - b[0]);
    let best: [number, number] = [0, -1],
      start = 0;
    for (let i = 1; i <= sup.length; i++)
      if (i === sup.length || sup[i]![0] - sup[i - 1]![0] > 4) {
        const len = best[1] >= 0 ? sup[best[1]]![0] - sup[best[0]]![0] : -1;
        if (sup.length && sup[i - 1]![0] - sup[start]![0] > len) best = [start, i - 1];
        start = i;
      }
    if (best[1] < 0 || sup[best[1]]![0] - sup[best[0]]![0] < 20) continue;
    // The run's own pixels, fitted (the accumulator's 1° steps leave it a little off).
    const run = sup.slice(best[0], best[1] + 1);
    const mx = run.reduce((a, q) => a + q[1], 0) / run.length,
      my = run.reduce((a, q) => a + q[2], 0) / run.length;
    let sxx = 0,
      syy = 0,
      sxy = 0;
    for (const [, x, y] of run) {
      sxx += (x - mx) ** 2;
      syy += (y - my) ** 2;
      sxy += (x - mx) * (y - my);
    }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy),
      e: Pt = [Math.cos(th), Math.sin(th)];
    const ts = run.map(([, x, y]) => (x - mx) * e[0] + (y - my) * e[1]);
    const t0 = Math.min(...ts),
      t1 = Math.max(...ts);
    out.push({
      a: [mx + e[0] * t0, my + e[1] * t0],
      b: [mx + e[0] * t1, my + e[1] * t1],
      len: t1 - t0,
    });
  }
  return out.sort((a, b) => b.len - a.len);
}

/**
 * The line a-b (image px) moved onto the best straight edge within `band` px of it (a weighted fit
 * of the edge pixels there), as the projections of a and b; unchanged without enough edge.
 */
export function fitLine(w: Work, A: Pt, B: Pt, band: number): [Pt, Pt] {
  const L = dist(A, B);
  if (L < 5) return [A, B];
  const d: Pt = [(B[0] - A[0]) / L, (B[1] - A[1]) / L],
    n: Pt = [-d[1], d[0]];
  const thr = edgeThreshold(w);
  let sw = 0,
    mx = 0,
    my = 0;
  const pts: [number, number, number][] = [];
  const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0]) - band)),
    x1 = Math.min(w.W - 1, Math.ceil(Math.max(A[0], B[0]) + band));
  const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1]) - band)),
    y1 = Math.min(w.H - 1, Math.ceil(Math.max(A[1], B[1]) + band));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const g = w.grad[y * w.W + x]!;
      if (g < thr) continue;
      const q: Pt = [x + 0.5 - A[0], y + 0.5 - A[1]];
      const t = q[0] * d[0] + q[1] * d[1];
      if (Math.abs(q[0] * n[0] + q[1] * n[1]) > band || t < 0 || t > L) continue;
      pts.push([x + 0.5, y + 0.5, g]);
      sw += g;
      mx += g * (x + 0.5);
      my += g * (y + 0.5);
    }
  if (pts.length < 10) return [A, B];
  mx /= sw;
  my /= sw;
  let sxx = 0,
    syy = 0,
    sxy = 0;
  for (const [x, y, g] of pts) {
    sxx += g * (x - mx) ** 2;
    syy += g * (y - my) ** 2;
    sxy += g * (x - mx) * (y - my);
  }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy),
    e: Pt = [Math.cos(th), Math.sin(th)];
  const proj = (P: Pt): Pt => {
    const t = (P[0] - mx) * e[0] + (P[1] - my) * e[1];
    return [mx + e[0] * t, my + e[1] * t];
  };
  return [proj(A), proj(B)];
}

/** The color area around (x0, y0): pixels joined to it within `tol` of its color. */
export function flood(
  w: Work,
  x0: number,
  y0: number,
  tol: number,
): { mask: Uint8Array; n: number } {
  const { W, H, rgb, keep } = w;
  const mask = new Uint8Array(W * H);
  const s = (y0 * W + x0) * 3,
    tol2 = tol * tol;
  const near = (i: number) =>
    (rgb[i * 3]! - rgb[s]!) ** 2 +
      (rgb[i * 3 + 1]! - rgb[s + 1]!) ** 2 +
      (rgb[i * 3 + 2]! - rgb[s + 2]!) ** 2 <=
    tol2;
  const stack = [y0 * W + x0];
  mask[stack[0]!] = 1;
  let n = 0;
  while (stack.length) {
    const i = stack.pop()!;
    n++;
    const x = i % W,
      y = (i - x) / W;
    for (const j of [
      x > 0 ? i - 1 : -1,
      x < W - 1 ? i + 1 : -1,
      y > 0 ? i - W : -1,
      y < H - 1 ? i + W : -1,
    ])
      if (j >= 0 && !mask[j] && (!keep || keep[j]) && near(j)) {
        mask[j] = 1;
        stack.push(j);
      }
  }
  return { mask, n };
}
/** The outer outline of a mask, as pixel-corner points going round (holes left out). */
export function contour(w: Work, mask: Uint8Array): Pt[] {
  const { W, H } = w;
  const inM = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !!mask[y * W + x];
  const V = (x: number, y: number) => y * (W + 1) + x;
  const next = new Map<number, number[]>();
  const addE = (a: number, b: number) => {
    const l = next.get(a);
    if (l) l.push(b);
    else next.set(a, [b]);
  };
  let start = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!mask[y * W + x]) continue;
      if (!inM(x, y - 1)) {
        addE(V(x, y), V(x + 1, y));
        if (start < 0) start = V(x, y);
      }
      if (!inM(x + 1, y)) addE(V(x + 1, y), V(x + 1, y + 1));
      if (!inM(x, y + 1)) addE(V(x + 1, y + 1), V(x, y + 1));
      if (!inM(x - 1, y)) addE(V(x, y + 1), V(x, y));
    }
  const out: Pt[] = [];
  if (start < 0) return out;
  let v = start;
  for (let guard = 0; guard < 4 * W * H; guard++) {
    out.push([v % (W + 1), Math.floor(v / (W + 1))]);
    const list = next.get(v);
    if (!list?.length) break;
    v = list.pop()!;
    if (v === start) break;
  }
  return out;
}
/** Douglas-Peucker on a closed loop: corners kept where the outline strays more than tol. */
export function simplify(loop: Pt[], tol: number): Pt[] {
  if (loop.length < 4) return loop;
  const dp = (pts: Pt[]): Pt[] => {
    if (pts.length < 3) return pts;
    const a = pts[0]!,
      b = pts[pts.length - 1]!,
      L = dist(a, b) || 1e-12;
    let far = 0,
      at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs(cross(sub(b, a), sub(pts[i]!, a))) / L;
      if (d > far) {
        far = d;
        at = i;
      }
    }
    return far <= tol ? [a, b] : [...dp(pts.slice(0, at + 1)).slice(0, -1), ...dp(pts.slice(at))];
  };
  let o = 0,
    fd = 0;
  loop.forEach((p, i) => {
    const d = dist(p, loop[0]!);
    if (d > fd) {
      fd = d;
      o = i;
    }
  });
  return [
    ...dp(loop.slice(0, o + 1)).slice(0, -1),
    ...dp([...loop.slice(o), loop[0]!]).slice(0, -1),
  ];
}

/** Block units ↔ image pixels through the picture's frame (block units) and the image's size. */
/** The picture's frame in block units, turned `rot` degrees (clockwise on screen) about its middle. */
export interface PicFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
}
export interface Mapping {
  frame: PicFrame;
  W: number;
  H: number;
}
/** `p` turned `deg` degrees about the frame's middle. */
export function turnAbout(f: PicFrame, p: Pt, deg: number): Pt {
  if (!deg) return p;
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  const cx = f.x + f.w / 2,
    cy = f.y + f.h / 2;
  const dx = p[0] - cx,
    dy = p[1] - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}
export const toImg = (m: Mapping, p0: Pt): Pt => {
  const p = turnAbout(m.frame, p0, -(m.frame.rot ?? 0));
  return [((p[0] - m.frame.x) / m.frame.w) * m.W, ((p[1] - m.frame.y) / m.frame.h) * m.H];
};
export const fromImg = (m: Mapping, q: Pt): Pt =>
  turnAbout(
    m.frame,
    [m.frame.x + (q[0] / m.W) * m.frame.w, m.frame.y + (q[1] / m.H) * m.frame.h],
    m.frame.rot ?? 0,
  );
/** Block units per image pixel (along x). */
export const unitsPerPx = (m: Mapping) => m.frame.w / m.W;
