// EPP prototype core (spec 027 / 050 / 051 prototypes, not app code).
// Plain script (works from file://): defines window.EPP.
// Units: 1 = one base unit (an edge of length 1). SVG y points down.
(function () {
  'use strict';
  const EPS = 1e-6;
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;

  // ---- vectors ----
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const len = (a) => Math.hypot(a[0], a[1]);
  const dist = (a, b) => len(sub(a, b));
  const rot = (p, r) => [p[0] * Math.cos(r) - p[1] * Math.sin(r), p[0] * Math.sin(r) + p[1] * Math.cos(r)];
  const angleOf = (v) => Math.atan2(v[1], v[0]);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  function area(poly) {
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  }
  function centroid(poly) {
    let cx = 0, cy = 0, a = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const c = p[0] * q[1] - q[0] * p[1];
      a += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c;
    }
    a /= 2;
    return Math.abs(a) < EPS ? poly[0] : [cx / (6 * a), cy / (6 * a)];
  }
  /** Every polygon kept with positive signed area (clockwise on screen, y down). */
  const orient = (poly) => (area(poly) < 0 ? poly.slice().reverse() : poly);

  // ---- shapes by turtle: edge lengths (units) and the turn after each edge (degrees) ----
  /** Returns { verts, closes, gap } with verts centered on the centroid. */
  function turtle(lengths, turns) {
    let p = [0, 0], h = 0;
    const pts = [p];
    lengths.forEach((L, i) => {
      p = add(p, [L * Math.cos(rad(h)), L * Math.sin(rad(h))]);
      pts.push(p);
      h += turns[i] ?? 0;
    });
    const gap = dist(pts[0], pts[pts.length - 1]);
    const verts = pts.slice(0, -1);
    const c = centroid(verts);
    return { verts: orient(verts.map((v) => sub(v, c))), closes: gap < 1e-6, gap };
  }
  const reg = (n) => turtle(Array(n).fill(1), Array(n).fill(360 / n)).verts;
  /** A turtle result kept only when its outline closes. */
  const closed = (t) => (t.closes ? { verts: t.verts } : { verts: [] });

  /** Built-in starter shapes. edges: lengths for labels. */
  const SHAPES = {
    triangle: { name: 'Triangle', verts: reg(3), category: 'Triangles' },
    square: { name: 'Square', verts: reg(4), category: 'Squares' },
    pentagon: { name: 'Pentagon', verts: reg(5), category: 'Polygons' },
    hexagon: { name: 'Hexagon', verts: reg(6), category: 'Hexagons' },
    octagon: { name: 'Octagon', verts: reg(8), category: 'Polygons' },
    diamond60: { name: '60° Diamond', verts: turtle([1, 1, 1, 1], [120, 60, 120, 60]).verts, category: 'Diamonds' },
    diamond45: { name: '45° Diamond', verts: turtle([1, 1, 1, 1], [135, 45, 135, 45]).verts, category: 'Diamonds' },
    halfHex: { name: 'Half Hexagon', verts: turtle([2, 1, 1, 1], [120, 60, 60, 120]).verts, category: 'Hexagons' },
    longHex: { name: 'Long Hexagon', verts: turtle([2, 1, 1, 2, 1, 1], [60, 60, 60, 60, 60, 60]).verts, category: 'Hexagons' },
    jewel: { name: 'Jewel', ...closed(turtle([1, 1, 1, 1, 1, 1], [60, 90, 30, 60, 90, 30])), category: 'Diamonds' },
    parallelogram: { name: 'Parallelogram', ...closed(turtle([2, 1, 2, 1], [120, 60, 120, 60])), category: 'Diamonds' },
  };
  // A jewel built by turtle may not close; drop any starter that doesn't.
  for (const [k, s] of Object.entries(SHAPES)) {
    const n = s.verts.length;
    let ok = n >= 3;
    for (let i = 0; i < n && ok; i++) {
      const L = dist(s.verts[i], s.verts[(i + 1) % n]);
      if (Math.abs(L - Math.round(L)) > 1e-6) ok = false;
    }
    if (!ok) delete SHAPES[k];
  }

  /** Register a custom shape (verts in units, any orientation). */
  function addShape(id, name, verts, category = 'Custom') {
    const c = centroid(verts);
    SHAPES[id] = { name, verts: orient(verts.map((v) => sub(v, c))), category, custom: true };
    return SHAPES[id];
  }

  // ---- placed items: shapes and stamps ----
  // item: { kind:'shape', shape, x, y, rot (deg), mirror (bool), scale (1..4), fill }
  //    or { kind:'stamp', stamp (id), x, y, rot, mirror, scale, coloring?: {slot: fill} }
  // A stamp: { id, name, pieces: [ { kind:'shape'|'stamp', ..., slot?: 'A', fill?: color } ],
  //            colorings: [ { name, fills: {A: color, ...} } ] }
  const STAMPS = {};

  /** Transform a local point by an item's placement. */
  function place(item, p) {
    let q = item.mirror ? [-p[0], p[1]] : p;
    q = mul(q, item.scale ?? 1);
    q = rot(q, rad(item.rot ?? 0));
    return add(q, [item.x ?? 0, item.y ?? 0]);
  }

  /**
   * Expand an item to its leaf pieces in world coords:
   * [{ poly, fill, shape, scale, mirror, path: [index...], slot, top }]
   * `fills`: slot → fill from the enclosing coloring.
   */
  function expand(item, fills = null, depth = 0, path = []) {
    if (depth > 8) return [];
    if (item.kind === 'stamp') {
      const st = STAMPS[item.stamp];
      if (!st) return [];
      const col = Object.assign({}, st.colorings?.[item.colorIndex ?? 0]?.fills ?? {}, item.coloring ?? {});
      const out = [];
      st.pieces.forEach((pc, i) => {
        const inner = expand(pc, col, depth + 1, path.concat(i));
        for (const leaf of inner) {
          leaf.poly = leaf.poly.map((p) => place(item, p));
          if (item.mirror) leaf.poly = leaf.poly.slice().reverse();
          leaf.scale *= item.scale ?? 1;
          leaf.mirror = leaf.mirror !== !!item.mirror;
          out.push(leaf);
        }
      });
      return out;
    }
    const sh = SHAPES[item.shape];
    if (!sh) return [];
    let poly = sh.verts.map((p) => place(item, p));
    if (item.mirror) poly = poly.slice().reverse();
    const fill = item.slot && fills && fills[item.slot] ? fills[item.slot] : item.fill ?? '#ccc';
    return [{ poly, fill, shape: item.shape, scale: item.scale ?? 1, mirror: !!item.mirror, path, slot: item.slot ?? null }];
  }

  // ---- edges and snapping ----
  const edgesOf = (poly) => poly.map((a, i) => [a, poly[(i + 1) % poly.length]]);
  function onSegment(p, a, b, eps = 1e-4) {
    const ab = sub(b, a), L = len(ab);
    if (L < EPS) return dist(p, a) < eps;
    const t = ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (L * L);
    if (t < -eps || t > 1 + eps) return false;
    return dist(p, lerp(a, b, t)) < eps;
  }
  /**
   * Outside edges of a set of polygons: an edge whose midpoint lies on another polygon's edge
   * is inner (shared) and left out.
   */
  function outerEdges(polys) {
    const out = [];
    polys.forEach((poly, i) => {
      for (const [a, b] of edgesOf(poly)) {
        const m = lerp(a, b, 0.5);
        const shared = polys.some((q, j) => j !== i && edgesOf(q).some(([c, d]) => onSegment(m, c, d)));
        if (!shared) out.push([a, b]);
      }
    });
    return out;
  }

  /**
   * Best snap for moving polygons onto static ones.
   * Returns { rot (radians, about pivot), pivot, dx, dy, score, target: [c, d], moving: [a, b] } or null.
   * Equal edges meet end to end; shorter edges run along longer ones at whole-unit steps.
   * `reach`: max distance (units) between the matched edge midpoints.
   * `maxTurn`: max turn (radians) the snap may add.
   */
  function snap(movingPolys, staticPolys, reach = 0.6, maxTurn = Math.PI) {
    const mEdges = outerEdges(movingPolys);
    const sEdges = outerEdges(staticPolys);
    let best = null;
    for (const [a, b] of mEdges) {
      const Lm = dist(a, b), um = mul(sub(b, a), 1 / Lm);
      for (const [c, d] of sEdges) {
        const Ls = dist(c, d), us = mul(sub(c, d), 1 / Ls); // static edge walked d → c
        const L = Math.min(Lm, Ls);
        if (L < 0.5) continue;
        // whole-unit offsets along the longer edge
        const nm = Math.round(Lm - L), ns = Math.round(Ls - L);
        if (Math.abs(Lm - L - nm) > 1e-4 || Math.abs(Ls - L - ns) > 1e-4) continue;
        for (let km = 0; km <= nm; km++) {
          const m0 = add(a, mul(um, km));
          const mMid = add(m0, mul(um, L / 2));
          for (let ks = 0; ks <= ns; ks++) {
            const s0 = add(d, mul(us, ks));
            const sMid = add(s0, mul(us, L / 2));
            const r = Math.atan2(us[1], us[0]) - Math.atan2(um[1], um[0]);
            const rr = Math.atan2(Math.sin(r), Math.cos(r));
            if (Math.abs(rr) > maxTurn + 1e-9) continue;
            const dd = dist(mMid, sMid);
            if (dd > reach) continue;
            const score = dd + Math.abs(rr) * 0.15;
            if (!best || score < best.score) {
              const t = sub(s0, rot(m0, rr));
              best = { rot: rr, dx: t[0], dy: t[1], score, target: [lerp(d, c, ks / Ls), lerp(d, c, (ks + L) / Ls)], moving: [m0, add(m0, mul(um, L))] };
            }
          }
        }
      }
    }
    return best;
  }
  /** Apply a snap result (rotation about the origin, then translation) to a point. */
  const applySnap = (s, p) => add(rot(p, s.rot), [s.dx, s.dy]);
  /**
   * Apply a snap to an item placement: returns a new {x, y, rot}.
   * The item's own origin is moved like any point; its turn gains s.rot.
   */
  function snapItem(item, s) {
    const p = applySnap(s, [item.x, item.y]);
    return { ...item, x: p[0], y: p[1], rot: (item.rot ?? 0) + deg(s.rot) };
  }

  // ---- overlap (convex SAT on slightly shrunk polygons) ----
  function shrink(poly, k = 0.02) {
    const c = centroid(poly);
    return poly.map((p) => add(c, mul(sub(p, c), 1 - k)));
  }
  function convexOverlap(P, Q) {
    for (const poly of [P, Q]) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const n = [b[1] - a[1], a[0] - b[0]];
        const proj = (R) => R.map((p) => p[0] * n[0] + p[1] * n[1]);
        const p1 = proj(P), p2 = proj(Q);
        if (Math.max(...p1) < Math.min(...p2) || Math.max(...p2) < Math.min(...p1)) return false;
      }
    }
    return true;
  }
  const overlaps = (P, Q) => convexOverlap(shrink(P), shrink(Q));

  // ---- bounds, svg helpers ----
  function bounds(polys) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const poly of polys) for (const [x, y] of poly) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    return x0 === Infinity ? [0, 0, 1, 1] : [x0, y0, x1, y1];
  }
  const pathD = (poly) => 'M' + poly.map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).join('L') + 'Z';
  /** Offset a convex polygon outward by d (seam allowance). */
  function offsetPoly(poly, d) {
    const n = poly.length, lines = [];
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      const e = sub(b, a), L = len(e);
      const nrm = [e[1] / L, -e[0] / L]; // outward for positive-area (clockwise on screen) polygons
      lines.push([add(a, mul(nrm, -d)), add(b, mul(nrm, -d))]);
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const [p1, p2] = lines[(i - 1 + n) % n], [p3, p4] = lines[i];
      const d1 = sub(p2, p1), d2 = sub(p4, p3);
      const den = d1[0] * d2[1] - d1[1] * d2[0];
      if (Math.abs(den) < EPS) { out.push(p3); continue; }
      const t = ((p3[0] - p1[0]) * d2[1] - (p3[1] - p1[1]) * d2[0]) / den;
      out.push(add(p1, mul(d1, t)));
    }
    // pick the bigger of the two (sign conventions), so it is always outward
    return Math.abs(area(out)) >= Math.abs(area(poly)) ? out : offsetPoly2(poly, d);
  }
  function offsetPoly2(poly, d) {
    const n = poly.length, lines = [];
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      const e = sub(b, a), L = len(e);
      const nrm = [-e[1] / L, e[0] / L];
      lines.push([add(a, mul(nrm, -d)), add(b, mul(nrm, -d))]);
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const [p1, p2] = lines[(i - 1 + n) % n], [p3, p4] = lines[i];
      const d1 = sub(p2, p1), d2 = sub(p4, p3);
      const den = d1[0] * d2[1] - d1[1] * d2[0];
      if (Math.abs(den) < EPS) { out.push(p3); continue; }
      const t = ((p3[0] - p1[0]) * d2[1] - (p3[1] - p1[1]) * d2[0]) / den;
      out.push(add(p1, mul(d1, t)));
    }
    return out;
  }

  /** Template counts: by shape, scale, mirror and fill, over every leaf of `items`. */
  function counts(items) {
    const m = new Map();
    for (const it of items) for (const leaf of expand(it)) {
      const key = `${leaf.shape}|${leaf.scale}|${leaf.mirror && isChiral(leaf.shape) ? 'R' : ''}|${leaf.fill}`;
      const e = m.get(key) ?? { shape: leaf.shape, scale: leaf.scale, reverse: leaf.mirror && isChiral(leaf.shape), fill: leaf.fill, n: 0 };
      e.n++;
      m.set(key, e);
    }
    return [...m.values()].sort((a, b) => a.shape.localeCompare(b.shape) || a.scale - b.scale || b.n - a.n);
  }
  /** A shape that differs from its mirror image (needs reversed templates): its edge and corner
   *  sequence read backwards is not a rotation of itself. */
  function isChiral(id) {
    const v = SHAPES[id]?.verts;
    if (!v || v.length < 3) return false;
    const n = v.length, seq = [];
    for (let i = 0; i < n; i++) {
      const p = v[(i - 1 + n) % n], q = v[i], r = v[(i + 1) % n];
      const a = sub(p, q), b = sub(r, q);
      seq.push(Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (len(a) * len(b))))), dist(q, r));
    }
    const rev = seq.slice().reverse();
    const mir = rev.slice(-1).concat(rev.slice(0, -1));
    for (let k = 0; k < seq.length; k += 2)
      if (mir.every((x, i) => Math.abs(x - seq[(i + k) % seq.length]) < 1e-6)) return false;
    return true;
  }

  // ---- starter colors and stamps ----
  const PALETTE = ['#f4d35e', '#ee964b', '#f95738', '#0d3b66', '#5fa8d3', '#9bc53d', '#7d5ba6', '#faf0ca', '#3a3a3a', '#ffffff'];

  /** Hexagon neighbors' centers: a flat-top hexagon of edge 1 has neighbors at distance √3. */
  function hexRing(cx, cy, k, rotDeg = 0) {
    const out = [];
    for (let i = 0; i < 6; i++) {
      const a = rad(30 + 60 * i + rotDeg);
      out.push([cx + k * Math.sqrt(3) * Math.cos(a), cy + k * Math.sqrt(3) * Math.sin(a)]);
    }
    return out;
  }
  function defineStarters() {
    // The regular hexagon from the turtle starts with a horizontal edge: pointy sides left/right.
    // Its neighbors across edges sit at 60° steps starting at 90°; find them from its edges.
    const hex = SHAPES.hexagon.verts;
    const across = edgesOf(hex).map(([a, b]) => mul(lerp(a, b, 0.5), 2));
    STAMPS.flower = {
      id: 'flower', name: 'Hexagon Flower', builtin: true,
      pieces: [{ kind: 'shape', shape: 'hexagon', x: 0, y: 0, rot: 0, scale: 1, slot: 'A' }]
        .concat(across.map((c) => ({ kind: 'shape', shape: 'hexagon', x: c[0], y: c[1], rot: 0, scale: 1, slot: 'B' }))),
      colorings: [
        { name: 'Sunny', fills: { A: '#f4d35e', B: '#ee964b' } },
        { name: 'Sea', fills: { A: '#faf0ca', B: '#5fa8d3' } },
      ],
    };
    // Double flower: flower + ring of 12
    const ring2 = [];
    for (const c of across) {
      for (const e of across) {
        const p = add(c, e);
        if (len(p) < 0.1) continue;
        if (across.some((q) => dist(q, p) < 1e-3)) continue;
        if (ring2.some((q) => dist(q, p) < 1e-3)) continue;
        ring2.push(p);
      }
    }
    STAMPS.double = {
      id: 'double', name: 'Double Flower', builtin: true,
      pieces: STAMPS.flower.pieces.concat(ring2.map((c) => ({ kind: 'shape', shape: 'hexagon', x: c[0], y: c[1], rot: 0, scale: 1, slot: 'C' }))),
      colorings: [{ name: 'Garden', fills: { A: '#f4d35e', B: '#f95738', C: '#9bc53d' } }],
    };
    // Six-diamond star: diamonds sharing the center point
    const d = SHAPES.diamond60.verts;
    // find the 60° corner (sharp) of the diamond
    const sharp = d.findIndex((p, i) => {
      const a = sub(d[(i - 1 + d.length) % d.length], p), b = sub(d[(i + 1) % d.length], p);
      const ang = Math.acos((a[0] * b[0] + a[1] * b[1]) / (len(a) * len(b)));
      return Math.abs(deg(ang) - 60) < 1;
    });
    const tip = d[sharp];
    const star = [];
    for (let i = 0; i < 6; i++) {
      const r = 60 * i;
      const o = mul(rot(tip, rad(r)), -1); // place so the tip sits at the origin
      star.push({ kind: 'shape', shape: 'diamond60', x: o[0], y: o[1], rot: r, scale: 1, slot: i % 2 ? 'B' : 'A' });
    }
    STAMPS.star = {
      id: 'star', name: 'Six-Diamond Star', builtin: true, pieces: star,
      colorings: [{ name: 'Classic', fills: { A: '#0d3b66', B: '#5fa8d3' } }],
    };
    // Tumbling block: three diamonds round a point (120° corners meet)
    const blunt = (sharp + 1) % d.length;
    const bp = d[blunt];
    const tb = [];
    for (let i = 0; i < 3; i++) {
      const r = 120 * i;
      const o = mul(rot(bp, rad(r)), -1);
      tb.push({ kind: 'shape', shape: 'diamond60', x: o[0], y: o[1], rot: r, scale: 1, slot: ['A', 'B', 'C'][i] });
    }
    STAMPS.tumbling = {
      id: 'tumbling', name: 'Tumbling Block', builtin: true, pieces: tb,
      colorings: [{ name: 'Light, medium, dark', fills: { A: '#faf0ca', B: '#ee964b', C: '#3a3a3a' } }],
    };
  }
  defineStarters();

  /** Saved stamps shared between prototypes when served from one origin (see README). */
  const STORE_KEY = 'epp-proto-stamps';
  function loadSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      for (const [id, st] of Object.entries(raw.stamps || {})) STAMPS[id] = st;
      for (const [id, sh] of Object.entries(raw.shapes || {})) SHAPES[id] = sh;
    } catch (e) { /* storage off: starters only */ }
  }
  function save() {
    try {
      const stamps = {}, shapes = {};
      for (const [id, st] of Object.entries(STAMPS)) if (!st.builtin) stamps[id] = st;
      for (const [id, sh] of Object.entries(SHAPES)) if (sh.custom) shapes[id] = sh;
      localStorage.setItem(STORE_KEY, JSON.stringify({ stamps, shapes }));
    } catch (e) { /* ignore */ }
  }
  loadSaved();

  /** Make a stamp from items (world placements): pieces are stored relative to their centroid. */
  function makeStamp(name, items) {
    const leaves = items.flatMap((it) => expand(it));
    const [x0, y0, x1, y1] = bounds(leaves.map((l) => l.poly));
    const c = [(x0 + x1) / 2, (y0 + y1) / 2];
    const fills = [...new Set(items.map((it) => it.fill).filter(Boolean))];
    const slotOf = (f) => String.fromCharCode(65 + fills.indexOf(f));
    const id = 'stamp-' + Math.random().toString(36).slice(2, 8);
    STAMPS[id] = {
      id, name,
      pieces: items.map((it) => ({ ...it, x: it.x - c[0], y: it.y - c[1], ...(it.kind === 'shape' && it.fill ? { slot: slotOf(it.fill) } : {}) })),
      colorings: [{ name: 'As made', fills: Object.fromEntries(fills.map((f) => [slotOf(f), f])) }],
    };
    save();
    return { id, center: c };
  }

  window.EPP = {
    EPS, rad, deg, add, sub, mul, len, dist, rot, lerp, angleOf, area, centroid, orient,
    turtle, SHAPES, STAMPS, addShape, place, expand, edgesOf, outerEdges, onSegment,
    snap, applySnap, snapItem, overlaps, bounds, pathD, offsetPoly, counts, isChiral,
    PALETTE, hexRing, makeStamp, save, loadSaved,
  };
})();
