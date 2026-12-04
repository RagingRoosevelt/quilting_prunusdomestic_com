// Shared by the FPP sectioning prototypes (window.FPP): sample blocks as patch polygons, the
// sewability rule, automatic sections, numbering and drawing. Not app code.
(function () {
  'use strict';
  const EPS = 1e-6;

  // --- Sample blocks (block units; patches as polygons) -----------------------------------
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const C = { dark: '#26355d', mid: '#4f7cac', light: '#f3ead8', red: '#c3292e', gold: '#d9a62b', teal: '#21817f', rose: '#d95f76' };

  function logCabin() {
    const p = [['c', rect(3, 3, 6, 6), C.red]];
    const logs = [
      rect(3, 2, 6, 3), rect(6, 2, 7, 6), rect(3, 6, 7, 7), rect(2, 2, 3, 7),
      rect(2, 1, 7, 2), rect(7, 1, 8, 7), rect(2, 7, 8, 8), rect(1, 1, 2, 8),
      rect(1, 0, 8, 1), rect(8, 0, 9, 8), rect(1, 8, 9, 9), rect(0, 0, 1, 9),
    ];
    logs.forEach((r, i) => p.push([`l${i + 1}`, r, i % 4 < 2 ? C.light : C.dark]));
    return { id: 'cabin', name: 'Log Cabin', size: 9, patches: p };
  }
  function geese() {
    const p = [];
    for (let k = 0; k < 4; k++) {
      const y = 2 * k;
      p.push([`g${k}`, [[0, y + 2], [4, y + 2], [2, y]], k % 2 ? C.teal : C.gold]);
      p.push([`a${k}`, [[0, y], [2, y], [0, y + 2]], C.light]);
      p.push([`b${k}`, [[2, y], [4, y], [4, y + 2]], C.light]);
    }
    return { id: 'geese', name: 'Flying Geese column', size: [4, 8], patches: p };
  }
  function sawtooth() {
    const s = C.light, pt = C.red;
    return {
      id: 'sawtooth', name: 'Sawtooth Star', size: 12,
      patches: [
        ['tl', rect(0, 0, 3, 3), s], ['tr', rect(9, 0, 12, 3), s],
        ['bl', rect(0, 9, 3, 12), s], ['br', rect(9, 9, 12, 12), s],
        ['ctr', rect(3, 3, 9, 9), C.dark],
        ['tB', [[3, 0], [9, 0], [6, 3]], s], ['tL', [[3, 0], [6, 3], [3, 3]], pt], ['tR', [[9, 0], [9, 3], [6, 3]], pt],
        ['bB', [[3, 12], [6, 9], [9, 12]], s], ['bL', [[3, 9], [6, 9], [3, 12]], pt], ['bR', [[6, 9], [9, 9], [9, 12]], pt],
        ['lB', [[0, 3], [3, 6], [0, 9]], s], ['lT', [[0, 3], [3, 3], [3, 6]], pt], ['lD', [[3, 6], [3, 9], [0, 9]], pt],
        ['rB', [[12, 3], [12, 9], [9, 6]], s], ['rT', [[9, 3], [12, 3], [9, 6]], pt], ['rD', [[9, 6], [12, 9], [9, 9]], pt],
      ],
    };
  }
  function kaleidoscope() {
    // Eight wedges from the center to the square's corners and edge midpoints.
    const ring = [[0, 0], [4, 0], [8, 0], [8, 4], [8, 8], [4, 8], [0, 8], [0, 4]];
    const cols = [C.dark, C.gold, C.teal, C.rose];
    return {
      id: 'kaleido', name: 'Kaleidoscope', size: 8,
      patches: ring.map((a, i) => [`w${i + 1}`, [[4, 4], a, ring[(i + 1) % 8]], cols[i % 4]]),
    };
  }
  function pineappleish() {
    // Square in a square in a square: each round's corners added in turn.
    const p = [['c', [[4, 2], [6, 4], [4, 6], [2, 4]], C.red]];
    p.push(['r1a', [[2, 2], [4, 2], [2, 4]], C.light], ['r1b', [[4, 2], [6, 2], [6, 4]], C.light]);
    p.push(['r1c', [[6, 4], [6, 6], [4, 6]], C.light], ['r1d', [[2, 4], [4, 6], [2, 6]], C.light]);
    p.push(['r2a', [[2, 2], [4, 0], [6, 2]], C.teal], ['r2b', [[6, 2], [8, 4], [6, 6]], C.teal]);
    p.push(['r2c', [[6, 6], [4, 8], [2, 6]], C.teal], ['r2d', [[2, 6], [0, 4], [2, 2]], C.teal]);
    p.push(['k1', [[0, 0], [4, 0], [0, 4]], C.dark], ['k2', [[4, 0], [8, 0], [8, 4]], C.dark]);
    p.push(['k3', [[8, 4], [8, 8], [4, 8]], C.dark], ['k4', [[0, 4], [4, 8], [0, 8]], C.dark]);
    return { id: 'square', name: 'Square in a Square', size: 8, patches: p };
  }
  function tumbling() {
    // A hexagon of three diamonds: set-in seams, no straight sewing order.
    const h = Math.sqrt(3);
    const c = [2 * h, 4], top = [2 * h, 0], ur = [4 * h, 2], lr = [4 * h, 6], bot = [2 * h, 8], ll = [0, 6], ul = [0, 2];
    return {
      id: 'tumbling', name: 'Tumbling Block (set-in)', size: [4 * h, 8],
      patches: [['top', [top, ur, c, ul], C.gold], ['left', [ul, c, bot, ll], C.dark], ['right', [c, ur, lr, bot], C.teal]],
    };
  }
  /** The design made on the design page (g-design.html), kept in this browser, if any. */
  function custom() {
    try {
      const c = JSON.parse(localStorage.getItem('fpp.custom') || 'null');
      if (!c || !Array.isArray(c.patches) || !c.patches.length) return [];
      const img = localStorage.getItem('fpp.custom.img');
      return [{ id: 'custom', name: 'Your design', size: c.size, patches: c.patches.map((p) => [p.id, p.poly, p.color]), ref: img && c.ref ? { ...c.ref, href: img } : null, view: c.view ?? {} }];
    } catch {
      return [];
    }
  }
  const BLOCKS = [...custom(), logCabin(), geese(), sawtooth(), kaleidoscope(), pineappleish(), tumbling()].map((b) => ({
    ...b,
    size: Array.isArray(b.size) ? b.size : [b.size, b.size],
    patches: b.patches.map(([id, poly, color]) => ({ id, poly, color })),
  }));

  // --- Geometry ------------------------------------------------------------------------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const edges = (poly) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);
  function area(poly) {
    let s = 0;
    edges(poly).forEach(([a, b]) => (s += cross(a, b)));
    return s / 2;
  }
  function centroid(poly) {
    let x = 0, y = 0, A = 0;
    edges(poly).forEach(([a, b]) => {
      const c = cross(a, b);
      A += c; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c;
    });
    return A ? [x / (3 * A), y / (3 * A)] : poly[0];
  }
  /** The part two segments share, if they lie on one line and overlap. */
  function overlap([a, b], [c, d]) {
    const u = sub(b, a);
    const L = Math.hypot(...u);
    if (L < EPS) return null;
    if (Math.abs(cross(u, sub(c, a))) / L > 1e-6 || Math.abs(cross(u, sub(d, a))) / L > 1e-6) return null;
    const t = (p) => dot(sub(p, a), u) / (L * L);
    const lo = Math.max(0, Math.min(t(c), t(d)));
    const hi = Math.min(1, Math.max(t(c), t(d)));
    if ((hi - lo) * L < 1e-6) return null;
    return [[a[0] + u[0] * lo, a[1] + u[1] * lo], [a[0] + u[0] * hi, a[1] + u[1] * hi]];
  }

  function index(block) {
    const byId = new Map(block.patches.map((p) => [p.id, p]));
    const cache = new Map();
    /** Segments where patch a meets patch b. */
    function between(a, b) {
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!cache.has(k)) {
        const out = [];
        for (const e of edges(byId.get(a).poly))
          for (const f of edges(byId.get(b).poly)) {
            const o = overlap(e, f);
            if (o) out.push(o);
          }
        cache.set(k, out);
      }
      return cache.get(k);
    }
    const neighbors = (id) => block.patches.filter((p) => p.id !== id && between(id, p.id).length).map((p) => p.id);
    return { byId, between, neighbors };
  }

  /**
   * Can `adding` (patches) be sewn onto `sewn` (patches) in one straight seam? They must meet, all
   * along one line, with everything sewn so far on one side of it and the new part on the other
   * (the paper folds back along the line and the seam allowance is trimmed straight).
   */
  function joins(ix, sewn, adding) {
    const segs = [];
    for (const a of sewn) for (const b of adding) segs.push(...ix.between(a, b));
    if (!segs.length) return { ok: false, why: 'doesn’t touch what’s sewn so far' };
    const [p, q] = segs[0];
    const u = sub(q, p);
    const L = Math.hypot(...u);
    const side = (pt) => cross(u, sub(pt, p)) / L;
    for (const [a, b] of segs)
      if (Math.abs(side(a)) > 1e-6 || Math.abs(side(b)) > 1e-6)
        return { ok: false, why: 'meets it along a bent line (a set-in seam)' };
    const sides = (ids) => {
      let lo = 0, hi = 0;
      for (const id of ids)
        for (const pt of ix.byId.get(id).poly) {
          const s = side(pt);
          lo = Math.min(lo, s); hi = Math.max(hi, s);
        }
      return [lo, hi];
    };
    const [s0, s1] = sides(sewn);
    const [a0, a1] = sides(adding);
    const sewnLeft = s1 <= 1e-6, sewnRight = s0 >= -1e-6;
    const addLeft = a1 <= 1e-6, addRight = a0 >= -1e-6;
    if (!((sewnLeft && addRight) || (sewnRight && addLeft)))
      return { ok: false, why: 'its seam line runs through what’s sewn so far' };
    return { ok: true, line: [p, q] };
  }

  /** Check a sewing order: each step after the first joins what came before. */
  function checkOrder(ix, order) {
    const steps = order.map((id, i) => (i === 0 ? { id, ok: true } : { id, ...joins(ix, order.slice(0, i), [id]) }));
    return { steps, ok: steps.every((s) => s.ok) };
  }

  /** A sewing order for these patches, if one exists (depth-first, smallest first). */
  function findOrder(ix, ids, deadline = Infinity) {
    if (ids.length <= 1) return ids.slice();
    const seen = new Set();
    function go(order, left) {
      if (!left.length) return order;
      if (Date.now() > deadline) throw new Error('timeout');
      const key = order.slice().sort().join(',');
      if (seen.has(key)) return null;
      seen.add(key);
      for (const id of left)
        if (joins(ix, order, [id]).ok) {
          const r = go([...order, id], left.filter((x) => x !== id));
          if (r) return r;
        }
      return null;
    }
    for (const first of ids) {
      const r = go([first], ids.filter((x) => x !== first));
      if (r) return r;
    }
    return null;
  }

  /** Straight lines along the patches' edges (each once), as point and unit direction. */
  function linesOf(ix, ids) {
    const out = [];
    for (const id of ids)
      for (const [a, b] of edges(ix.byId.get(id).poly)) {
        const u = sub(b, a);
        const L = Math.hypot(...u);
        const d = [u[0] / L, u[1] / L];
        if (out.some((l) => Math.abs(cross(l.d, d)) < 1e-9 && Math.abs(cross(l.d, sub(a, l.p))) < 1e-6)) continue;
        out.push({ p: a, d });
      }
    return out;
  }
  /** Split groups (each a list of patches) by a line: every group wholly on one side, both sides
   *  used. Null when the line cuts through a group or leaves one side empty. */
  function splitBy(ix, groups, l) {
    const L = [], R = [];
    for (const g of groups) {
      let lo = 0, hi = 0;
      for (const id of g)
        for (const pt of ix.byId.get(id).poly) {
          const s = cross(l.d, sub(pt, l.p));
          lo = Math.min(lo, s); hi = Math.max(hi, s);
        }
      if (hi <= 1e-6) L.push(g);
      else if (lo >= -1e-6) R.push(g);
      else return null;
    }
    return L.length && R.length ? [L, R] : null;
  }

  /**
   * How sections join: a tree of straight seams. A leaf is a section's index; a node [a, b] joins
   * two groups along one straight line that runs between them (like the cut that made them). Null
   * when no such tree exists (some join would need a set-in seam).
   */
  function joinTree(ix, sections) {
    const memo = new Map();
    function go(idx) {
      if (idx.length === 1) return idx[0];
      const key = idx.join(',');
      if (memo.has(key)) return memo.get(key);
      memo.set(key, null);
      const groups = idx.map((i) => sections[i]);
      // Lines in the block's own patch order, so the tree doesn't depend on the sections' letters.
      const inGroups = new Set(groups.flat());
      for (const l of linesOf(ix, [...ix.byId.keys()].filter((id) => inGroups.has(id)))) {
        const sp = splitBy(ix, groups, l);
        if (!sp) continue;
        const [a, b] = sp.map((side) => side.map((g) => idx[groups.indexOf(g)]));
        if (!joins(ix, a.flatMap((i) => sections[i]), b.flatMap((i) => sections[i])).ok) continue;
        const ta = go(a), tb = go(b);
        if (ta !== null && tb !== null) {
          memo.set(key, [ta, tb]);
          return [ta, tb];
        }
      }
      return null;
    }
    return sections.length ? go(sections.map((_, i) => i)) : null;
  }
  /** Section indexes in tree order (left to right). */
  const leaves = (t) => (t === null ? [] : Array.isArray(t) ? [...leaves(t[0]), ...leaves(t[1])] : [t]);
  /** Sections in the order joins reach them (the first join's two first), for lettering. */
  function joinLeaves(t) {
    const out = [];
    (function walk(x) {
      if (!Array.isArray(x)) return;
      walk(x[0]);
      walk(x[1]);
      for (const l of leaves(x)) if (!out.includes(l)) out.push(l);
    })(t);
    return out.length ? out : leaves(t);
  }
  /** The tree with each join's earlier letters first (A + B, not B + A). */
  const minLeaf = (t) => Math.min(...leaves(t));
  const tidy = (t) => {
    if (!Array.isArray(t)) return t;
    const [a, b] = [tidy(t[0]), tidy(t[1])];
    return minLeaf(a) <= minLeaf(b) ? [a, b] : [b, a];
  };

  /**
   * Proposals by straight cuts, as patterns are usually planned: a part that can be sewn in order is
   * a section; otherwise cut it along a straight line through the block that crosses no patch, and
   * section each side. Each first cut gives a proposal (its best sectioning after); distinct ones,
   * fewest sections first. Gives up at `deadline` (ms since epoch), returning what it found.
   */
  function propose(block, deadline = Date.now() + 2000) {
    const ix = index(block);
    const memo = new Map();
    /** Fewest sections for patches `ids` (each section in sewing order), or null. */
    function best(ids) {
      // The search grows fast with the number of patches: `deadline` (ms since epoch) stops it.
      if (Date.now() > deadline) throw new Error('timeout');
      const key = ids.slice().sort().join(',');
      if (memo.has(key)) return memo.get(key);
      memo.set(key, null);
      const order = findOrder(ix, ids, deadline);
      let out = order ? [order] : null;
      if (!out)
        for (const l of linesOf(ix, ids)) {
          const sp = splitBy(ix, ids.map((id) => [id]), l);
          if (!sp) continue;
          const a = best(sp[0].flat()), b = best(sp[1].flat());
          if (a && b && (!out || a.length + b.length < out.length)) out = [...a, ...b];
        }
      memo.set(key, out);
      return out;
    }
    const all = block.patches.map((p) => p.id);
    const found = [];
    const keys = new Set();
    const add = (sections) => {
      if (!sections) return;
      const k = sections.map((s) => s.slice().sort().join(',')).sort().join(' | ');
      if (keys.has(k)) return;
      keys.add(k);
      let tree = joinTree(ix, sections);
      // Letters in joining order (A + B, then AB + C), as the tree is found again from them.
      for (let n = 0; n < 4 && tree !== null; n++) {
        const order = joinLeaves(tree);
        if (order.every((i, k2) => i === k2)) break;
        sections = order.map((i) => sections[i]);
        tree = joinTree(ix, sections);
      }
      found.push({ sections, tree });
    };
    // Past the deadline (2 s unless given), what was found so far, marked `gaveUp`.
    let gaveUp = false;
    try {
      const top = best(all);
      add(top);
      // Alternatives: each first cut, then the best after it (none that set a lone patch apart when
      // the best needs none).
      const lone = top?.some((x) => x.length === 1);
      for (const l of linesOf(ix, all)) {
        const sp = splitBy(ix, all.map((id) => [id]), l);
        if (!sp) continue;
        const a = best(sp[0].flat()), b = best(sp[1].flat());
        if (a && b && (lone || ![...a, ...b].some((x) => x.length === 1))) add([...a, ...b]);
      }
    } catch (err) {
      if (err.message !== 'timeout') throw err;
      gaveUp = true;
    }
    found.sort((x, y) => (y.tree !== null) - (x.tree !== null) || x.sections.length - y.sections.length);
    found.gaveUp = gaveUp;
    return found;
  }

  /** Grow the largest sewable section from `seed` among `free` patches (for "suggest the rest"). */
  function grow(ix, seed, free) {
    const order = [seed];
    for (;;) {
      const cand = free.filter((id) => !order.includes(id) && joins(ix, order, [id]).ok);
      if (!cand.length) return order;
      order.push(cand[0]);
    }
  }

  // --- Numbering --------------------------------------------------------------------
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  /** Labels per patch: per section (A1, A2, B1) or through the block (1, 2, 3 … in join order). */
  function labels(sections, tree, style) {
    const out = new Map();
    const order = tree !== null && tree !== undefined ? leaves(tree) : sections.map((_, i) => i);
    let n = 0;
    order.forEach((si) => {
      sections[si].forEach((id, k) => {
        n++;
        out.set(id, style === 'block' ? String(n) : `${LETTERS[si]}${k + 1}`);
      });
    });
    return out;
  }

  // --- Drawing -------------------------------------------------------------------------
  const SECTION_TINTS = ['#e3f2fd', '#fff3e0', '#e8f5e9', '#fce4ec', '#ede7f6', '#e0f7fa', '#f9fbe7', '#efebe9'];
  const SECTION_INKS = ['#1565c0', '#e65100', '#2e7d32', '#ad1457', '#4527a0', '#00838f', '#827717', '#4e342e'];
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, kids = []) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    kids.forEach((k) => e.appendChild(k));
    return e;
  };
  const pts = (poly) => poly.map((p) => p.join(',')).join(' ');

  /**
   * Draw the block into svg: patches tinted by section (or in fabric), lines between sections thick,
   * labels at each patch's middle. o: { sectionOf: Map id→index, labels: Map, fabric: bool,
   * hot: Set (glow green), bad: Set (outline red), dim: Set, focus: id }.
   */
  function draw(svg, block, o = {}) {
    const ix = index(block);
    const [w, h] = block.size;
    const m = Math.max(w, h) * 0.04;
    svg.setAttribute('viewBox', `${-m} ${-m} ${w + 2 * m} ${h + 2 * m}`);
    svg.innerHTML = '';
    const sw = Math.max(w, h) / 300;
    const font = Math.max(w, h) / 22;
    // A design's reference picture, under the patches or over them (view settings).
    const v = block.view ?? {};
    const ref = block.ref && v.showImg !== false && !o.noRef
      ? el('image', { href: block.ref.href, x: block.ref.x, y: block.ref.y, width: block.ref.w, height: block.ref.h, opacity: v.imgOpacity ?? 0.8, preserveAspectRatio: 'none', 'pointer-events': 'none' })
      : null;
    if (ref && !v.above) svg.appendChild(ref);
    const patchOp = ref ? (v.patchOpacity ?? 0.6) : 1;
    for (const p of block.patches) {
      const si = o.sectionOf?.get(p.id);
      const fill = o.fabric ? p.color : si === undefined ? '#ffffff' : SECTION_TINTS[si % SECTION_TINTS.length];
      const poly = el('polygon', {
        points: pts(p.poly), fill, stroke: '#555', 'stroke-width': sw, 'data-id': p.id,
        'fill-opacity': (o.dim?.has(p.id) ? 0.35 : 1) * patchOp, style: 'cursor:pointer',
      });
      svg.appendChild(poly);
    }
    // Lines between sections, thick in the darker section's ink.
    for (let i = 0; i < block.patches.length; i++)
      for (let j = i + 1; j < block.patches.length; j++) {
        const a = block.patches[i].id, b = block.patches[j].id;
        const sa = o.sectionOf?.get(a), sb = o.sectionOf?.get(b);
        if (sa === undefined || sb === undefined || sa === sb) continue;
        for (const [p, q] of ix.between(a, b))
          svg.appendChild(el('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: '#111', 'stroke-width': sw * 5, 'stroke-linecap': 'round', 'pointer-events': 'none' }));
      }
    const ring = (id, color, width) =>
      svg.appendChild(el('polygon', { points: pts(ix.byId.get(id).poly), fill: 'none', stroke: color, 'stroke-width': sw * width, 'stroke-linejoin': 'round', 'pointer-events': 'none' }));
    if (ref && v.above) svg.appendChild(ref);
    o.hot?.forEach((id) => ring(id, '#2e7d32', 6));
    o.bad?.forEach((id) => ring(id, '#d32f2f', 6));
    if (o.focus) ring(o.focus, '#1976d2', 7);
    for (const p of block.patches) {
      const t = o.labels?.get(p.id);
      if (!t) continue;
      const [x, y] = centroid(p.poly);
      const si = o.sectionOf?.get(p.id);
      const text = el('text', {
        x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': font,
        'font-weight': 700, fill: o.fabric ? '#fff' : si === undefined ? '#555' : SECTION_INKS[si % SECTION_INKS.length],
        stroke: o.fabric ? '#000' : '#fff', 'stroke-width': font / 6, 'paint-order': 'stroke', 'pointer-events': 'none',
      });
      text.textContent = t;
      svg.appendChild(text);
    }
  }

  /** A small picture of a block for the picker. */
  function thumb(block) {
    const s = el('svg');
    draw(s, block, { fabric: true });
    return s;
  }

  /** Report on sections: each one's order checked, and how they join. */
  function report(block, sections) {
    const ix = index(block);
    const each = sections.map((ids) => checkOrder(ix, ids));
    const raw = sections.length && each.every((e) => e.ok) ? joinTree(ix, sections) : null;
    const tree = raw === null ? null : tidy(raw);
    return { each, tree, ok: each.every((e) => e.ok) && tree !== null };
  }
  /** "A + B, C + D, then AB + CD." */
  function joinText(tree) {
    if (tree === null || tree === undefined) return '';
    if (!Array.isArray(tree)) return 'One section: nothing to join.';
    const steps = [];
    tree = tidy(tree);
    const name = (t) => leaves(t).sort((x, y) => x - y).map((i) => LETTERS[i]).join('');
    (function walk(t) {
      if (!Array.isArray(t)) return;
      walk(t[0]);
      walk(t[1]);
      steps.push(`${name(t[0])} + ${name(t[1])}`);
    })(tree);
    return `Join ${steps.join(', then ')}.`;
  }

  window.FPP = { BLOCKS, LETTERS, SECTION_INKS, SECTION_TINTS, index, joins, checkOrder, findOrder, joinTree, leaves, propose, grow, labels, draw, thumb, report, joinText, linesOf, splitBy };
})();
