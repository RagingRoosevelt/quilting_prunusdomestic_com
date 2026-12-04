// Leake, Bernstein, Davis and Agrawala, "A Mathematical Foundation for Foundation Paper Pieceable
// Quilts" (SIGGRAPH 2021), written from the paper (window.FPPH): a design is paper pieceable iff
// its dual hypergraph (faces as nodes, maximal seams as hyperedges) is acyclic; plucking leaf
// hyperedges gives the sewing order in reverse. Not app code.
(function () {
  'use strict';
  const key = (p) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];

  /**
   * The planar mesh of these patches (a sub-design): each face's edges split at every vertex lying
   * on them (T-junctions), edges by their two vertex keys, interior edges (two faces) and boundary
   * ones, and vertices on the boundary.
   */
  function mesh(block, ids) {
    const faces = block.patches.filter((p) => ids.includes(p.id));
    const verts = new Map();
    faces.forEach((f) => f.poly.forEach((p) => verts.set(key(p), p)));
    const onSeg = (a, b, p) => {
      const u = sub(b, a), w = sub(p, a);
      const L2 = dot(u, u);
      if (Math.abs(cross(u, w)) / Math.sqrt(L2) > 1e-6) return null;
      const t = dot(u, w) / L2;
      return t > 1e-9 && t < 1 - 1e-9 ? t : null;
    };
    const faceEdges = new Map();
    const edgeFaces = new Map();
    const edgePts = new Map();
    for (const f of faces) {
      const out = [];
      f.poly.forEach((a, i) => {
        const b = f.poly[(i + 1) % f.poly.length];
        const mids = [...verts.values()].map((p) => [onSeg(a, b, p), p]).filter(([t]) => t !== null).sort((x, y) => x[0] - y[0]).map(([, p]) => p);
        const chain = [a, ...mids, b];
        for (let k = 0; k + 1 < chain.length; k++) {
          const ka = key(chain[k]), kb = key(chain[k + 1]);
          const e = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
          out.push({ e, a: chain[k], b: chain[k + 1] });
          if (!edgeFaces.has(e)) edgeFaces.set(e, []);
          edgeFaces.get(e).push(f.id);
          edgePts.set(e, [chain[k], chain[k + 1]]);
        }
      });
      faceEdges.set(f.id, out);
    }
    const interior = (e) => edgeFaces.get(e).length === 2;
    const boundaryVerts = new Set();
    for (const [e, fs] of edgeFaces) if (fs.length === 1) e.split('|').forEach((v) => boundaryVerts.add(v));
    return { faces, faceEdges, edgeFaces, edgePts, interior, boundaryVerts };
  }

  /**
   * Step 1: each face's seams (runs of consecutive interior edges along it that are colinear and
   * meet at interior vertices), then the maximal ones (sorted by size, dropping any inside another).
   * Step 2: overlapping maximal seams (an edge in two) mean the design isn't paper pieceable.
   */
  function seams(m) {
    const all = [];
    for (const [, list] of m.faceEdges) {
      const n = list.length;
      const joinsPrev = (i) => {
        const p = list[(i - 1 + n) % n], c = list[i];
        if (!m.interior(p.e) || !m.interior(c.e)) return false;
        if (m.boundaryVerts.has(key(c.a))) return false;
        return Math.abs(cross(sub(p.b, p.a), sub(c.b, c.a))) < 1e-9 * Math.hypot(...sub(p.b, p.a)) * Math.hypot(...sub(c.b, c.a)) + 1e-12;
      };
      // Start at an edge that doesn't continue the one before it (or anywhere, for a loop).
      let s = list.findIndex((_, i) => !joinsPrev(i));
      if (s < 0) s = 0;
      let run = null;
      for (let j = 0; j < n; j++) {
        const i = (s + j) % n;
        if (!m.interior(list[i].e)) { if (run) all.push(run); run = null; continue; }
        if (run && joinsPrev(i)) run.push(list[i].e);
        else { if (run) all.push(run); run = [list[i].e]; }
      }
      if (run) all.push(run);
    }
    const uniq = new Map(all.map((r) => [r.slice().sort().join(' '), r]));
    const sorted = [...uniq.values()].sort((a, b) => b.length - a.length);
    const maximal = [];
    for (const r of sorted) if (!maximal.some((k) => r.every((e) => k.includes(e)))) maximal.push(r);
    const count = new Map();
    maximal.forEach((r) => r.forEach((e) => count.set(e, (count.get(e) ?? 0) + 1)));
    const overlapping = maximal.filter((r) => r.some((e) => count.get(e) > 1));
    return { maximal, overlapping };
  }

  /** Step 3: the dual hypergraph: a hyperedge per maximal seam, of the faces along it. */
  function hypergraph(m, maximal) {
    return maximal.map((edges, i) => ({ i, edges, nodes: [...new Set(edges.flatMap((e) => m.edgeFaces.get(e)))] }));
  }

  /** Leaf hyperedges: those with a node in no other hyperedge (with that node). */
  function leaves(H) {
    const out = [];
    for (const r of H) {
      const only = r.nodes.filter((n) => !H.some((q) => q !== r && q.nodes.includes(n)));
      if (only.length) out.push({ r, node: only[0] });
    }
    return out;
  }

  /**
   * Step 4: pluck leaves until one binary hyperedge (two faces) is left. `pick` chooses among the
   * leaves (first, or at random). Returns the plucks in order (each a seam and its face), the sewing
   * order (the plucked faces reversed, after the last two), and the hyperedges left when stuck.
   */
  function pluck(H0, faces, pick = (ls) => ls[0]) {
    let H = H0.slice();
    const steps = [];
    if (faces.length === 1) return { ok: true, steps, order: faces.slice(), stuck: [] };
    while (H.length > 1 || (H.length === 1 && H[0].nodes.length > 2)) {
      const ls = leaves(H);
      if (!ls.length) return { ok: false, steps, order: null, stuck: H };
      const { r, node } = pick(ls);
      steps.push({ seam: r.i, face: node });
      H = H.filter((q) => q !== r).map((q) => ({ ...q, nodes: q.nodes.filter((n) => n !== node) }));
    }
    if (!H.length) return { ok: false, steps, order: null, stuck: [] };
    const last = H[0].nodes;
    return { ok: true, steps, order: [...last, ...steps.map((s) => s.face).reverse()], stuck: [] };
  }

  /**
   * How many sewing orders (every pluck sequence, reversed; the last two faces either way). The
   * states are memoised; past `budget` of them it stops and returns -1 (too many to count), as the
   * count can grow faster than memory on a design with many patches.
   */
  function countOrders(H0, faces, budget = 20000) {
    if (faces.length === 1) return 1;
    const memo = new Map();
    let over = false;
    function go(H) {
      if (over) return 0;
      if (H.length === 1 && H[0].nodes.length === 2) return 2;
      const k = H.map((r) => `${r.i}:${r.nodes.slice().sort().join(',')}`).sort().join(';');
      if (memo.has(k)) return memo.get(k);
      if (memo.size >= budget) { over = true; return 0; }
      let n = 0;
      for (const { r, node } of leaves(H)) {
        n += go(H.filter((q) => q !== r).map((q) => ({ ...q, nodes: q.nodes.filter((x) => x !== node) })));
        if (n > 1e9 || over) break;
      }
      memo.set(k, n);
      return n;
    }
    const n = go(H0);
    return over ? -1 : n;
  }
  /** A count for people: "12 sewing orders", or "too many sewing orders to count". */
  const ordersText = (n) => (n < 0 ? 'too many sewing orders to count' : `${n.toLocaleString()} sewing order${n === 1 ? '' : 's'}`);

  /** The whole check for one section (patch ids): mesh, seams, hypergraph, pluck, count. */
  function analyze(block, ids, random = false) {
    const m = mesh(block, ids);
    const { maximal, overlapping } = seams(m);
    const H = hypergraph(m, maximal);
    const pick = random ? (ls) => ls[Math.floor(Math.random() * ls.length)] : (ls) => ls[0];
    if (overlapping.length) return { m, maximal, H, ok: false, why: 'overlap', red: overlapping, order: null, steps: [] };
    const p = pluck(H, ids, pick);
    if (!p.ok) return { m, maximal, H, ok: false, why: 'cycle', red: p.stuck.map((r) => r.edges), order: null, steps: p.steps };
    const count = countOrders(H, ids);
    return { m, maximal, H, ok: true, order: p.order, steps: p.steps, count, countText: ordersText(count), red: [] };
  }

  /** Sections from section lines: faces joined across every interior edge that isn't one. */
  function sectionsFrom(block, lines) {
    const m = mesh(block, block.patches.map((p) => p.id));
    const parent = new Map(block.patches.map((p) => [p.id, p.id]));
    const find = (x) => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)));
    for (const [e, fs] of m.edgeFaces) if (fs.length === 2 && !lines.has(e)) parent.set(find(fs[0]), find(fs[1]));
    const groups = new Map();
    block.patches.forEach((p) => {
      const r = find(p.id);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(p.id);
    });
    return [...groups.values()];
  }

  window.FPPH = { mesh, seams, hypergraph, leaves, pluck, countOrders, ordersText, analyze, sectionsFrom };
})();
