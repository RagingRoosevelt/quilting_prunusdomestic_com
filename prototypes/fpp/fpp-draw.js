// Seam lines to patches for the design page (window.FPPD): split the lines where they meet, drop
// loose ends, and trace the closed areas (faces) of what's left. Not app code.
(function () {
  'use strict';
  const EPS = 1e-7;
  const key = (p) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  /** Where segment a-b meets c-d: [t on ab, u on cd] (ends included), or null. */
  function meet(a, b, c, d) {
    const r = sub(b, a), s = sub(d, c);
    const den = cross(r, s);
    if (Math.abs(den) < 1e-12) return null;
    const t = cross(sub(c, a), s) / den;
    const u = cross(sub(c, a), r) / den;
    return t > -EPS && t < 1 + EPS && u > -EPS && u < 1 + EPS ? [Math.min(1, Math.max(0, t)), Math.min(1, Math.max(0, u))] : null;
  }
  /** Parameter of p on a-b if it lies on it, else null. */
  function along(a, b, p) {
    const r = sub(b, a);
    const L = Math.hypot(...r);
    if (Math.abs(cross(r, sub(p, a))) / L > 1e-6) return null;
    const t = ((p[0] - a[0]) * r[0] + (p[1] - a[1]) * r[1]) / (L * L);
    return t > -EPS && t < 1 + EPS ? t : null;
  }

  /**
   * Faces of these segments (the block's outline among them): polygons of the closed areas, with
   * the number of loose seam ends dropped.
   */
  /** The seams as a graph: points split where lines meet, loose ends dropped (counted). */
  function graph(segs) {
    // Each cut is a point along its segment, the same point object for both segments where they
    // meet, and a segment's own end where the cut is there, so both sides key alike (rounding a
    // computed point separately can land either side of a key's rounding step).
    const cuts = segs.map(([a, b]) => [{ t: 0, p: a }, { t: 1, p: b }]);
    const at = (s, t) => (t <= EPS ? s[0] : t >= 1 - EPS ? s[1] : null);
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++) {
        const [a, b] = segs[i], [c, d] = segs[j];
        const m = meet(a, b, c, d);
        if (m) {
          const p = at(segs[i], m[0]) ?? at(segs[j], m[1]) ?? lerp(a, b, m[0]);
          cuts[i].push({ t: m[0], p });
          cuts[j].push({ t: m[1], p });
          continue;
        }
        // Overlapping along one line: each one's ends on the other.
        for (const p of [c, d]) { const t = along(a, b, p); if (t !== null) cuts[i].push({ t, p }); }
        for (const p of [a, b]) { const t = along(c, d, p); if (t !== null) cuts[j].push({ t, p }); }
      }
    const pts = new Map();
    const adj = new Map();
    const link = (p, q) => {
      const kp = key(p), kq = key(q);
      if (kp === kq) return;
      pts.set(kp, p); pts.set(kq, q);
      if (!adj.has(kp)) adj.set(kp, new Set());
      if (!adj.has(kq)) adj.set(kq, new Set());
      adj.get(kp).add(kq); adj.get(kq).add(kp);
    };
    cuts.forEach((list) => {
      list.sort((x, y) => x.t - y.t);
      for (let k = 0; k + 1 < list.length; k++) link(list[k].p, list[k + 1].p);
    });
    // Loose ends: a seam that stops short of another one.
    let loose = 0;
    for (let again = true; again; ) {
      again = false;
      for (const [k, n] of adj)
        if (n.size <= 1) {
          for (const o of n) adj.get(o).delete(k);
          adj.delete(k);
          if (n.size) loose++;
          again = true;
        }
    }
    return { pts, adj, loose };
  }

  function faces(segs) {
    const { pts, adj, loose } = graph(segs);
    // Neighbors by angle; walk each directed edge's face, turning to the previous neighbor.
    const order = new Map();
    for (const [k, n] of adj) {
      const p = pts.get(k);
      order.set(k, [...n].sort((x, y) => {
        const a = pts.get(x), b = pts.get(y);
        return Math.atan2(a[1] - p[1], a[0] - p[0]) - Math.atan2(b[1] - p[1], b[0] - p[0]);
      }));
    }
    const seen = new Set();
    const out = [];
    for (const [u, n] of order)
      for (const v of n) {
        if (seen.has(`${u}>${v}`)) continue;
        const poly = [];
        let a = u, b = v;
        for (let guard = 0; guard < 10000 && !seen.has(`${a}>${b}`); guard++) {
          seen.add(`${a}>${b}`);
          poly.push(pts.get(a));
          const list = order.get(b);
          const i = list.indexOf(a);
          const c = list[(i - 1 + list.length) % list.length];
          a = b; b = c;
        }
        out.push(poly);
      }
    const area = (p) => p.reduce((s, q, i) => s + cross(q, p[(i + 1) % p.length]), 0) / 2;
    // Inner faces turn one way; the outside face turns the other.
    const inner = out.filter((p) => area(p) > 1e-9);
    return { faces: inner, loose };
  }

  /**
   * Junctions FPP can't sew: inside the block, every place seams meet must be a T (two arms in
   * one straight line, all other seams on one side of it). An X (two seams crossing) or a Y (three
   * at angles) can't be pieced. `inside(p)`: whether a point is off the block's outline.
   */
  function badJunctions(segs, inside) {
    const { pts, adj } = graph(segs);
    const out = [];
    for (const [k, n] of adj) {
      const p = pts.get(k);
      if (!inside(p) || n.size < 3) continue;
      const dirs = [...n].map((o) => { const q = pts.get(o); const d = sub(q, p); const L = Math.hypot(...d); return [d[0] / L, d[1] / L]; });
      let t = false;
      for (let i = 0; i < dirs.length && !t; i++)
        for (let j = i + 1; j < dirs.length && !t; j++) {
          if (Math.abs(cross(dirs[i], dirs[j])) > 1e-6 || dirs[i][0] * dirs[j][0] + dirs[i][1] * dirs[j][1] > 0) continue;
          const side = dirs.filter((_, x) => x !== i && x !== j).map((d) => Math.sign(Math.round(cross(dirs[i], d) * 1e6)));
          t = side.every((s2) => s2 === side[0]);
        }
      if (!t) out.push({ p, kind: n.size === 3 ? 'Y' : 'X' });
    }
    return out;
  }

  /** The nearest point on any segment to p, within r: [point, distance]. */
  function nearestOn(segs, p, r) {
    let best = null, bd = r;
    for (const [a, b] of segs) {
      const ab = sub(b, a);
      const L2 = ab[0] * ab[0] + ab[1] * ab[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / L2));
      const q = lerp(a, b, t);
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  /** Stretch a seam both ways to the first seam it reaches (so it ends in T-junctions). */
  function extend(segs, a, b) {
    const dir = sub(b, a);
    const L = Math.hypot(...dir);
    if (L < 1e-9) return null;
    const d = [dir[0] / L, dir[1] / L];
    const mid = lerp(a, b, 0.5);
    const hit = (s) => {
      let best = Infinity;
      for (const [c, e] of segs) {
        const far = [mid[0] + d[0] * s * 1e6, mid[1] + d[1] * s * 1e6];
        const m = meet(mid, far, c, e);
        if (m && m[0] * 1e6 > 1e-6 && m[0] * 1e6 < best) best = m[0] * 1e6;
      }
      return Number.isFinite(best) ? [mid[0] + d[0] * s * best, mid[1] + d[1] * s * best] : null;
    };
    const p = hit(-1), q = hit(1);
    return p && q ? [p, q] : null;
  }

  window.FPPD = { faces, nearestOn, extend, meet, badJunctions };
})();
