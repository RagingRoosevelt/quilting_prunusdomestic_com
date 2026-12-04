// Page I: an FPP design over a picture in three phases (carve, detail, sections). The drawing is
// nodes and lines between them. Nothing splits on its own: a node can sit along a line (attached,
// moving with it) until the Split tool splits the line there. Not app code.
(function () {
  'use strict';
  const F = window.FPP, H = window.FPPH, D = window.FPPD;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = $('svg');
  const LET = F.LETTERS;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const crs = (a, b) => a[0] * b[1] - a[1] * b[0];
  const unit = (v) => { const L = Math.hypot(v[0], v[1]); return L < 1e-12 ? null : [v[0] / L, v[1] / L]; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const area = (poly) => poly.reduce((s, q, i) => s + crs(q, poly[(i + 1) % poly.length]), 0) / 2;
  function centroid(poly) {
    const A = area(poly);
    if (Math.abs(A) < 1e-12) return [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
    let x = 0, y = 0;
    poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; const c = crs(p, q); x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; });
    return [x / (6 * A), y / (6 * A)];
  }
  function inPoly(poly, p) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // ---------- State ----------
  function fresh(size = [10, 10]) {
    const [w, h] = size;
    const s = { phase: 0, size, nodes: {}, lines: [], corners: [], nextId: 1, ref: null, src: null, marks: {}, colors: {}, palette: [], view: { showImg: true, imgOpacity: 0.5, below: false } };
    s.corners = [[0, 0], [w, 0], [w, h], [0, h]].map((p) => { const id = `n${s.nextId++}`; s.nodes[id] = p; return id; });
    s.corners.forEach((a, i) => s.lines.push({ id: `l${s.nextId++}`, a, b: s.corners[(i + 1) % 4], ph: 0, out: true }));
    return s;
  }
  const SNAPS = [
    { k: 'nodes', name: 'Nodes (corners, ends, crossings)', unit: 'px', min: 2, max: 60, color: '#6a1b9a' },
    { k: 'grid', name: 'Grid points', unit: 'px', min: 2, max: 60, color: '#616161' },
    { k: 'lines', name: 'Onto lines', unit: 'px', min: 2, max: 60, color: '#ef8f00' },
    { k: 'align', name: 'In line with other lines', unit: 'px', min: 2, max: 60, color: '#2e7d32' },
    { k: 'hv', name: 'Level or plumb with other nodes', unit: 'px', min: 2, max: 60, color: '#1565c0' },
    { k: 'angle', name: 'Line angle', unit: '°', min: 1, max: 22, color: '#ad1457' },
    { k: 'edge', name: 'Picture edges', unit: 'px', min: 2, max: 60, color: '#d81b60' },
  ];
  const DEFAULTS = {
    nodes: { on: true, g: 14 }, grid: { on: false, g: 10 }, lines: { on: true, g: 10 }, align: { on: true, g: 8 }, hv: { on: true, g: 8 },
    angle: { on: true, g: 4 }, edge: { on: true, g: 8 }, step: 15, gridIn: 0.5, rings: false, extend: true,
    pic: { thr: 20, blur: 1, show: false }, colour: { k: 8, labels: true }, carve: { on: true, tol: 40, purity: 90 }, detail: { mode: 'hough', band: 10, tol: 40, simp: 4 },
  };
  let st = fresh();
  let sn = structuredClone(DEFAULTS);
  let img = null;
  try {
    const s = JSON.parse(localStorage.getItem('fpp.i') || 'null');
    if (s && s.nodes) st = { ...st, ...s, view: { ...st.view, ...s.view } };
    img = localStorage.getItem('fpp.i.img');
    const s2 = JSON.parse(localStorage.getItem('fpp.i.snap') || 'null');
    if (s2) for (const k of Object.keys(DEFAULTS)) if (k in s2) sn[k] = typeof DEFAULTS[k] === 'object' ? { ...DEFAULTS[k], ...s2[k] } : s2[k];
  } catch {}
  let tool = 'line', drag = null, warn = '', geomVer = 0, hot = -1;
  let zoom = { k: 1, c: null };
  const sel = { s: 0, n: 1, erase: false };
  let approach = 'hyper', alt = 0;
  let cur = { patches: [], block: null }; // the last render's patches

  // ---------- Undo / redo ----------
  const undoS = [], redoS = [];
  const snapshot = () => JSON.stringify({ size: st.size, nodes: st.nodes, lines: st.lines, corners: st.corners, nextId: st.nextId, ref: st.ref, marks: st.marks, colors: st.colors, palette: st.palette });
  const save = () => { undoS.push(snapshot()); redoS.length = 0; };
  function undo() { if (!undoS.length) return; redoS.push(snapshot()); Object.assign(st, JSON.parse(undoS.pop())); drag = null; changed(); }
  function redo() { if (!redoS.length) return; undoS.push(snapshot()); Object.assign(st, JSON.parse(redoS.pop())); drag = null; changed(); }
  function changed() { geomVer++; render(); }

  // ---------- The drawing: nodes and lines ----------
  const P = (id) => st.nodes[id];
  const segOf = (l) => [P(l.a), P(l.b)];
  const attached = (n) => st.lines.filter((l) => l.a === n || l.b === n);
  const other = (l, n) => (l.a === n ? l.b : l.a);
  const isCorner = (n) => st.corners.includes(n);
  function newNode(p) { const id = `n${st.nextId++}`; st.nodes[id] = [p[0], p[1]]; return id; }
  function link(a, b, ph, out = false) {
    if (a === b || st.lines.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) return;
    st.lines.push({ id: `l${st.nextId++}`, a, b, ph, out });
  }
  function nodeNear(p, r, skip) {
    let best = null, bd = r;
    for (const [id, q] of Object.entries(st.nodes)) { if (id === skip) continue; const d = dist(p, q); if (d <= bd) { bd = d; best = id; } }
    return best;
  }
  function lineNear(p, r) {
    let best = null, bd = r;
    for (const l of st.lines) { const q = D.nearestOn([segOf(l)], p, bd); if (q && dist(q, p) < bd) { bd = dist(q, p); best = l; } }
    return best;
  }
  /** Whether p sits on line l away from its ends. */
  const onLine = (l, p, r = 1e-6) => { const sg = segOf(l); return dist(p, sg[0]) > r && dist(p, sg[1]) > r && !!D.nearestOn([sg], p, r); };
  /** Lines that node n sits on without being one of their ends (it's attached there, not split). */
  const hostsOf = (n) => st.lines.filter((l) => l.a !== n && l.b !== n && onLine(l, P(n)));
  /** A node at p: the one there, or a new one. Nothing is split: a node on a line just sits on it. */
  function place(p) { return nodeNear(p, 1e-6) ?? newNode(p); }
  /**
   * A seam from pa to pb. It splits nothing: it crosses lines, and its ends sit on lines, as drawn.
   * Stretches that run along a line already there are left out, so lines never overlap.
   */
  function addSeam(pa, pb, ph) {
    if (dist(pa, pb) < 1e-6) return false;
    const AB = sub(pb, pa), L2 = dot(AB, AB), L = Math.sqrt(L2);
    const off = (q) => Math.abs(crs(AB, sub(q, pa))) / L;
    const tOf = (q) => dot(sub(q, pa), AB) / L2;
    const covered = [];
    for (const l of st.lines) {
      const [c, d] = segOf(l);
      if (off(c) > 1e-6 || off(d) > 1e-6) continue;
      const [t0, t1] = [tOf(c), tOf(d)].sort((x, y) => x - y);
      if (Math.min(1, t1) - Math.max(0, t0) > 1e-7) covered.push([Math.max(0, t0), Math.min(1, t1)]);
    }
    covered.sort((x, y) => x[0] - y[0]);
    const pieces = [];
    let t = 0;
    for (const [a, b] of covered) { if (a > t + 1e-7) pieces.push([t, a]); t = Math.max(t, b); }
    if (t < 1 - 1e-7) pieces.push([t, 1]);
    let added = false;
    for (const [t0, t1] of pieces) {
      const na = place(lerp(pa, pb, t0)), nb = place(lerp(pa, pb, t1));
      if (na !== nb) { link(na, nb, ph); added = true; }
    }
    return added;
  }
  /** Split line l at node n (n must sit on it). */
  function splitWith(l, n) {
    st.lines = st.lines.filter((x) => x !== l);
    link(l.a, n, l.ph, l.out);
    link(n, l.b, l.ph, l.out);
  }
  /** The Split tool on a node: every line it sits on is split there. */
  function splitAt(n) { const hs = hostsOf(n); hs.forEach((l) => splitWith(l, n)); return hs.length; }
  /** A node left with no lines goes (after its lines were deleted). */
  function tidyNode(n) { if (!isCorner(n) && st.nodes[n] && !attached(n).length) delete st.nodes[n]; }
  /** Two lines meeting at n become one (the node goes). */
  function joinAt(n) {
    const [l1, l2] = attached(n);
    st.lines = st.lines.filter((x) => x !== l1 && x !== l2);
    delete st.nodes[n];
    link(other(l1, n), other(l2, n), Math.max(l1.ph, l2.ph), l1.out && l2.out);
  }
  function deleteLine(l) {
    if (l.out) { warn = 'The block’s outline stays.'; return false; }
    st.lines = st.lines.filter((x) => x !== l);
    tidyNode(l.a);
    tidyNode(l.b);
    return true;
  }
  function deleteNode(n) {
    if (isCorner(n)) { warn = 'The block’s corners stay.'; return false; }
    const inner = attached(n).filter((l) => !l.out);
    const ends = inner.map((l) => other(l, n));
    st.lines = st.lines.filter((l) => !inner.includes(l));
    const rest = attached(n).length;
    if (rest === 2) joinAt(n); // a split in the outline closes up
    else if (!rest) delete st.nodes[n];
    // A split or a bend in a seam closes up into one straight line.
    if (inner.length === 2 && !rest) addSeam(P(ends[0]), P(ends[1]), Math.max(inner[0].ph, inner[1].ph));
    ends.forEach(tidyNode);
    return true;
  }
  /** Node n joins node t (the lines at n go to t). */
  function mergeInto(n, t) {
    for (const l of st.lines) { if (l.a === n) l.a = t; if (l.b === n) l.b = t; }
    const seen = new Set();
    st.lines = st.lines.filter((l) => {
      const k = l.a < l.b ? `${l.a}|${l.b}` : `${l.b}|${l.a}`;
      if (l.a === l.b || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    delete st.nodes[n];
  }
  /** Where node n may go: inside the block, and along its side if it splits the outline. */
  function constrain(n, p) {
    const [w, h] = st.size, q = P(n);
    if (!attached(n).some((l) => l.out)) return [clamp(p[0], 0, w), clamp(p[1], 0, h)];
    if (Math.abs(q[0]) < 1e-9 || Math.abs(q[0] - w) < 1e-9) return [q[0], clamp(p[1], 0, h)];
    return [clamp(p[0], 0, w), q[1]];
  }
  /**
   * Nodes that ride on the lines that move with node n (attached along them, not split), each kept
   * at its place along its line; then the ones riding on theirs. Not along the outline, which stays.
   */
  function ridersOf(n) {
    const out = [], seen = new Set([n]), queue = [n];
    while (queue.length) {
      const m = queue.shift();
      for (const l of attached(m)) {
        if (l.out) continue;
        const [a, b] = segOf(l), ab = sub(b, a);
        for (const [id, q] of Object.entries(st.nodes)) {
          if (seen.has(id) || !onLine(l, q)) continue;
          out.push({ id, a: l.a, b: l.b, t: dot(sub(q, a), ab) / dot(ab, ab) });
          seen.add(id);
          queue.push(id);
        }
      }
    }
    return out;
  }

  // ---------- Patches ----------
  const PALETTE = ['#e8e0d0', '#d7e3ee', '#efe1e6', '#e0ecdc', '#f2e8cf', '#e3def0'];
  const faceKey = (poly) => poly.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).sort().join(' ');
  function facesNow() {
    const r = D.faces(st.lines.map(segOf));
    const items = r.faces.map((poly) => ({ poly, m: centroid(poly), key: faceKey(poly) }));
    items.sort((a, b) => a.m[1] - b.m[1] || a.m[0] - b.m[0]);
    return items.map((f, i) => ({ id: `p${i + 1}`, poly: f.poly, key: f.key, m: f.m, color: colorAt(f.m) ?? PALETTE[i % PALETTE.length] }));
  }

  // ---------- Picture: load, downscale (previewed), place ----------
  let pending = null;
  $('file').onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => { const im = new Image(); im.onload = () => { pending = { im, name: f.name }; showPending(); }; im.src = r.result; };
    r.readAsDataURL(f);
  };
  $('keep').onchange = () => pending && showPending();
  function scaled(im) {
    const k = Math.min(1, Number($('keep').value) / Math.max(im.naturalWidth, im.naturalHeight));
    const c = $('preview');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c;
  }
  const sameSrc = () => st.src && st.src.name === pending.name && st.src.px[0] === pending.im.naturalWidth && st.src.px[1] === pending.im.naturalHeight;
  function showPending() {
    const c = scaled(pending.im);
    c.style.display = 'block';
    $('useRow').style.display = 'flex';
    const kb = Math.round((c.toDataURL('image/jpeg', 0.85).length * 3) / 4 / 1024);
    $('imgInfo').textContent = `${pending.name}: ${pending.im.naturalWidth} × ${pending.im.naturalHeight} px, kept at ${c.width} × ${c.height} (about ${kb} KB).`;
    if (st.src && !sameSrc()) $('imgInfo').textContent += ` Not the picture this design was placed on (${st.src.name}); it will be fitted to the block.`;
  }
  const hidePending = () => { pending = null; $('preview').style.display = 'none'; $('useRow').style.display = 'none'; $('file').value = ''; };
  $('cancel').onclick = () => { hidePending(); info(); };
  $('use').onclick = () => {
    const c = scaled(pending.im);
    const same = sameSrc();
    save();
    img = c.toDataURL('image/jpeg', 0.85);
    st.src = { name: pending.name, px: [pending.im.naturalWidth, pending.im.naturalHeight], kept: [c.width, c.height] };
    if (!same || !st.ref) fit(c.width / c.height);
    hidePending();
    info();
    loadSampler();
    changed();
  };
  function fit(aspect = st.ref ? st.ref.w / st.ref.h : 1) {
    const [w, h] = st.size;
    const rw = Math.min(w, h * aspect);
    st.ref = { x: (w - rw) / 2, y: (h - rw / aspect) / 2, w: rw, h: rw / aspect, scale: 100 };
  }
  $('fit').onclick = () => { if (!st.ref) return; save(); fit(); changed(); };
  $('scale').oninput = (e) => {
    if (!st.ref) return;
    const k = Number(e.target.value) / (st.ref.scale ?? 100);
    const cx = st.ref.x + st.ref.w / 2, cy = st.ref.y + st.ref.h / 2;
    st.ref = { ...st.ref, w: st.ref.w * k, h: st.ref.h * k, scale: Number(e.target.value) };
    st.ref.x = cx - st.ref.w / 2; st.ref.y = cy - st.ref.h / 2;
    render();
  };
  $('scale').onchange = () => changed();
  function info() {
    $('imgInfo').textContent = st.src ? `${st.src.name}: ${st.src.px[0]} × ${st.src.px[1]} px, kept at ${st.src.kept[0]} × ${st.src.kept[1]}.` : 'No picture yet.';
  }

  // ---------- Picture analysis: smoothed colours, edges, straight edges ----------
  let sampler = null, work = null, edgeURL = null, houghCache = null, workVer = 0;
  function loadSampler() {
    sampler = null; work = null; edgeURL = null; houghCache = null;
    if (!img) return;
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas');
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      c.getContext('2d').drawImage(im, 0, 0);
      sampler = c;
      buildWork();
      changed();
    };
    im.src = img;
  }
  /** The picture at up to 512 px: box-blurred colour, and colour gradient strength. */
  function buildWork() {
    work = null; edgeURL = null; houghCache = null; workVer++;
    if (!sampler) return;
    const k = Math.min(1, 512 / Math.max(sampler.width, sampler.height));
    const W = Math.max(2, Math.round(sampler.width * k)), Hh = Math.max(2, Math.round(sampler.height * k));
    const c = document.createElement('canvas');
    c.width = W; c.height = Hh;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(sampler, 0, 0, W, Hh);
    const d = cx.getImageData(0, 0, W, Hh).data;
    let rgb = new Float32Array(W * Hh * 3);
    for (let i = 0; i < W * Hh; i++) { rgb[i * 3] = d[i * 4]; rgb[i * 3 + 1] = d[i * 4 + 1]; rgb[i * 3 + 2] = d[i * 4 + 2]; }
    for (let pass = 0; pass < sn.pic.blur; pass++) {
      const o = new Float32Array(rgb.length);
      for (let y = 0; y < Hh; y++)
        for (let x = 0; x < W; x++) {
          let r = 0, g = 0, b = 0, n = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx, yy = y + dy;
              if (xx < 0 || yy < 0 || xx >= W || yy >= Hh) continue;
              const j = (yy * W + xx) * 3;
              r += rgb[j]; g += rgb[j + 1]; b += rgb[j + 2]; n++;
            }
          const j = (y * W + x) * 3;
          o[j] = r / n; o[j + 1] = g / n; o[j + 2] = b / n;
        }
      rgb = o;
    }
    // Colour Sobel: each channel's gradient, so edges between colours of the same grey count too.
    const grad = new Float32Array(W * Hh);
    let max = 1;
    const g = (x, y, ch) => rgb[(clamp(y, 0, Hh - 1) * W + clamp(x, 0, W - 1)) * 3 + ch];
    for (let y = 0; y < Hh; y++)
      for (let x = 0; x < W; x++) {
        let m2 = 0;
        for (let ch = 0; ch < 3; ch++) {
          const gx = g(x + 1, y - 1, ch) + 2 * g(x + 1, y, ch) + g(x + 1, y + 1, ch) - g(x - 1, y - 1, ch) - 2 * g(x - 1, y, ch) - g(x - 1, y + 1, ch);
          const gy = g(x - 1, y + 1, ch) + 2 * g(x, y + 1, ch) + g(x + 1, y + 1, ch) - g(x - 1, y - 1, ch) - 2 * g(x, y - 1, ch) - g(x + 1, y - 1, ch);
          m2 += gx * gx + gy * gy;
        }
        const m = Math.sqrt(m2);
        grad[y * W + x] = m;
        if (m > max) max = m;
      }
    work = { W, H: Hh, rgb, grad, max };
    edgeMap();
  }
  const edgeThr = () => (work ? (sn.pic.thr / 100) * work.max : Infinity);
  function edgeMap() {
    houghCache = null;
    if (!work) return;
    const { W, H: Hh, grad, max } = work;
    const c = document.createElement('canvas');
    c.width = W; c.height = Hh;
    const cx = c.getContext('2d');
    const im = cx.createImageData(W, Hh);
    const thr = edgeThr();
    for (let i = 0; i < W * Hh; i++)
      if (grad[i] >= thr) { im.data[i * 4] = 230; im.data[i * 4 + 2] = 180; im.data[i * 4 + 3] = Math.min(255, 90 + (grad[i] / max) * 400); }
    cx.putImageData(im, 0, 0);
    edgeURL = c.toDataURL();
  }
  const hasPic = () => !!(work && st.ref);
  const toImg = (p) => { const R = st.ref; return [((p[0] - R.x) / R.w) * work.W, ((p[1] - R.y) / R.h) * work.H]; };
  const fromImg = (q) => { const R = st.ref; return [R.x + (q[0] / work.W) * R.w, R.y + (q[1] / work.H) * R.h]; };
  /** Smoothed colour at a block point, or null off the picture. */
  function colorW(p) {
    if (!hasPic()) return null;
    const [x, y] = toImg(p).map(Math.floor);
    if (x < 0 || y < 0 || x >= work.W || y >= work.H) return null;
    const j = (y * work.W + x) * 3;
    return [work.rgb[j], work.rgb[j + 1], work.rgb[j + 2]];
  }
  function colorAt(p) { const c = colorW(p); return c && `rgb(${c.map(Math.round).join(',')})`; }
  function edgeNear(p, r) {
    if (!hasPic()) return null;
    const [ix, iy] = toImg(p);
    const rr = (r / st.ref.w) * work.W;
    const thr = edgeThr();
    let best = null, bs = 0;
    for (let y = Math.max(0, Math.floor(iy - rr)); y <= Math.min(work.H - 1, Math.ceil(iy + rr)); y++)
      for (let x = Math.max(0, Math.floor(ix - rr)); x <= Math.min(work.W - 1, Math.ceil(ix + rr)); x++) {
        const d = Math.hypot(x + 0.5 - ix, y + 0.5 - iy);
        const gv = work.grad[y * work.W + x];
        if (d > rr || gv < thr) continue;
        const s = gv * (1 - (0.5 * d) / rr);
        if (s > bs) { bs = s; best = [x + 0.5, y + 0.5]; }
      }
    return best && fromImg(best);
  }
  /** Straight picture edges (Hough transform on the edge pixels), each as its longest run. */
  function houghSegs() {
    if (!hasPic()) return [];
    if (houghCache) return houghCache;
    const { W, H: Hh, grad } = work;
    const thr = edgeThr();
    const xs = [], ys = [];
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (grad[y * W + x] >= thr) { xs.push(x + 0.5); ys.push(y + 0.5); }
    const stride = Math.max(1, Math.floor(xs.length / 40000));
    const NT = 180, diag = Math.hypot(W, Hh), NR = Math.ceil(diag * 2) + 2;
    const cs = [], sn2 = [];
    for (let t = 0; t < NT; t++) { cs.push(Math.cos((t * Math.PI) / NT)); sn2.push(Math.sin((t * Math.PI) / NT)); }
    const acc = new Int32Array(NT * NR);
    for (let i = 0; i < xs.length; i += stride) for (let t = 0; t < NT; t++) acc[t * NR + Math.round(xs[i] * cs[t] + ys[i] * sn2[t] + diag)]++;
    const minV = 25 / stride;
    const peaks = [];
    for (let t = 0; t < NT; t++)
      for (let r = 0; r < NR; r++) {
        const v = acc[t * NR + r];
        if (v < minV) continue;
        let top = true;
        for (let dt = -2; dt <= 2 && top; dt++)
          for (let dr = -3; dr <= 3; dr++) {
            const tt = (t + dt + NT) % NT, rr = r + dr;
            if ((dt || dr) && rr >= 0 && rr < NR && acc[tt * NR + rr] > v) { top = false; break; }
          }
        if (top) peaks.push({ t, r, v });
      }
    peaks.sort((a, b) => b.v - a.v);
    const out = [];
    for (const pk of peaks.slice(0, 60)) {
      const c = cs[pk.t], s = sn2[pk.t], rho = pk.r - diag;
      const sup = [];
      for (let i = 0; i < xs.length; i++) if (Math.abs(xs[i] * c + ys[i] * s - rho) <= 1.2) sup.push([-xs[i] * s + ys[i] * c, xs[i], ys[i]]);
      sup.sort((a, b) => a[0] - b[0]);
      let best = [0, -1], start = 0;
      for (let i = 1; i <= sup.length; i++)
        if (i === sup.length || sup[i][0] - sup[i - 1][0] > 4) {
          if (sup.length && sup[i - 1][0] - sup[start][0] > (best[1] >= 0 ? sup[best[1]][0] - sup[best[0]][0] : -1)) best = [start, i - 1];
          start = i;
        }
      if (best[1] < 0 || sup[best[1]][0] - sup[best[0]][0] < 20) continue;
      // The run's own pixels, fitted (the accumulator's 1° steps leave it a little off).
      const run = sup.slice(best[0], best[1] + 1);
      const mx = run.reduce((a, q) => a + q[1], 0) / run.length, my = run.reduce((a, q) => a + q[2], 0) / run.length;
      let sxx = 0, syy = 0, sxy = 0;
      for (const [, x, y] of run) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), e = [Math.cos(th), Math.sin(th)];
      const ts = run.map(([, x, y]) => (x - mx) * e[0] + (y - my) * e[1]);
      const t0 = Math.min(...ts), t1 = Math.max(...ts);
      out.push({ a: fromImg([mx + e[0] * t0, my + e[1] * t0]), b: fromImg([mx + e[0] * t1, my + e[1] * t1]), len: t1 - t0 });
    }
    houghCache = out.sort((a, b) => b.len - a.len);
    return houghCache;
  }
  /** The colour area around (x0, y0) in the work image. */
  function flood(x0, y0, tol) {
    const { W, H: Hh, rgb } = work;
    const mask = new Uint8Array(W * Hh);
    const s = (y0 * W + x0) * 3, tol2 = tol * tol;
    const near = (i) => (rgb[i * 3] - rgb[s]) ** 2 + (rgb[i * 3 + 1] - rgb[s + 1]) ** 2 + (rgb[i * 3 + 2] - rgb[s + 2]) ** 2 <= tol2;
    const stack = [y0 * W + x0];
    mask[stack[0]] = 1;
    let n = 0;
    while (stack.length) {
      const i = stack.pop();
      n++;
      const x = i % W, y = (i - x) / W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < Hh - 1 ? i + W : -1])
        if (j >= 0 && !mask[j] && near(j)) { mask[j] = 1; stack.push(j); }
    }
    return { mask, n };
  }
  function contour(mask) {
    const { W, H: Hh } = work;
    const inM = (x, y) => x >= 0 && y >= 0 && x < W && y < Hh && mask[y * W + x];
    const V = (x, y) => y * (W + 1) + x;
    const next = new Map();
    const addE = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
    let start = -1;
    for (let y = 0; y < Hh; y++)
      for (let x = 0; x < W; x++) {
        if (!mask[y * W + x]) continue;
        if (!inM(x, y - 1)) { addE(V(x, y), V(x + 1, y)); if (start < 0) start = V(x, y); }
        if (!inM(x + 1, y)) addE(V(x + 1, y), V(x + 1, y + 1));
        if (!inM(x, y + 1)) addE(V(x + 1, y + 1), V(x, y + 1));
        if (!inM(x - 1, y)) addE(V(x, y + 1), V(x, y));
      }
    const out = [];
    let v = start;
    for (let guard = 0; guard < 4 * W * Hh; guard++) {
      out.push([v % (W + 1), Math.floor(v / (W + 1))]);
      const list = next.get(v);
      if (!list || !list.length) break;
      v = list.pop();
      if (v === start) break;
    }
    return out;
  }
  function simplify(loop, tol) {
    const dp = (pts) => {
      if (pts.length < 3) return pts;
      const a = pts[0], b = pts.at(-1), L = dist(a, b) || 1e-12;
      let far = 0, at = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const d = Math.abs(crs(sub(b, a), sub(pts[i], a))) / L;
        if (d > far) { far = d; at = i; }
      }
      return far <= tol ? [a, b] : [...dp(pts.slice(0, at + 1)).slice(0, -1), ...dp(pts.slice(at))];
    };
    let o = 0, fd = 0;
    loop.forEach((p, i) => { const d = dist(p, loop[0]); if (d > fd) { fd = d; o = i; } });
    return [...dp(loop.slice(0, o + 1)).slice(0, -1), ...dp([...loop.slice(o), loop[0]]).slice(0, -1)];
  }

  // ---------- Phase 1: carving suggestions ----------
  const sampleCache = new Map();
  /** Points on a grid inside a patch with the picture's colour there (about 2000). */
  function samplesOf(poly) {
    const key = `${faceKey(poly)}|${JSON.stringify(st.ref)}|${workVer}`;
    if (sampleCache.has(key)) return sampleCache.get(key);
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    // At least 1/400 of the block: a sliver patch would otherwise make a near-zero step (a hang).
    const step = Math.max(Math.sqrt(Math.abs(area(poly)) / 2000), Math.max(...st.size) / 400);
    const pts = [];
    for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step)
      for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
        if (!inPoly(poly, [x, y])) continue;
        const c = colorW([x, y]);
        if (c) pts.push({ p: [x, y], c });
      }
    const out = { pts, step };
    if (sampleCache.size > 400) sampleCache.clear();
    sampleCache.set(key, out);
    return out;
  }
  /** The straight line across polygon `poly` at dot(p, d) = off (convex patches: its two ends). */
  function chordAt(poly, d, off) {
    const hits = [];
    poly.forEach((u, i) => {
      const v = poly[(i + 1) % poly.length];
      const su = dot(u, d) - off, sv = dot(v, d) - off;
      if (su < 0 !== sv < 0) hits.push(lerp(u, v, su / (su - sv)));
    });
    if (hits.length < 2) return null;
    const pd = [-d[1], d[0]];
    hits.sort((a, b) => dot(a, pd) - dot(b, pd));
    return dist(hits[0], hits.at(-1)) > 1e-6 ? [hits[0], hits.at(-1)] : null;
  }
  function clipHalf(poly, d, off, less) {
    const inside = (q) => (less ? dot(q, d) <= off : dot(q, d) >= off);
    const cut = (a, b) => { const sa = dot(a, d) - off, sb = dot(b, d) - off; return lerp(a, b, sa / (sa - sb)); };
    const out = [];
    poly.forEach((c, i) => {
      const p = poly[(i - 1 + poly.length) % poly.length];
      if (inside(c)) { if (!inside(p)) out.push(cut(p, c)); out.push(c); }
      else if (inside(p)) out.push(cut(p, c));
    });
    return out;
  }
  /** Mean picture-edge strength along a block segment. */
  function gradAlong(seg) {
    const A = toImg(seg[0]), B = toImg(seg[1]);
    const n = Math.max(10, Math.round(dist(A, B)));
    let s = 0, k = 0;
    for (let i = 0; i <= n; i++) {
      const [x, y] = lerp(A, B, i / n).map(Math.floor);
      if (x < 0 || y < 0 || x >= work.W || y >= work.H) continue;
      s += work.grad[y * work.W + x]; k++;
    }
    return k ? s / k : 0;
  }
  /**
   * Cuts for one patch: for each direction, walk strips across the patch from each side while
   * each strip is (purity) one colour, the colour at that side; the cut goes where that stops.
   */
  function carveFace(f) {
    const { pts: S, step } = samplesOf(f.poly);
    const N = S.length;
    if (N < 40) return { done: false, cuts: [] };
    const tol2 = sn.carve.tol ** 2, P = sn.carve.purity / 100;
    const near = (c, r) => (c[0] - r[0]) ** 2 + (c[1] - r[1]) ** 2 + (c[2] - r[2]) ** 2 <= tol2;
    // The patch's most common colour (by coarse bins), and whether the patch is all that colour.
    const bins = new Map();
    for (const s of S) { const k = s.c.map((v) => Math.floor(v / 32)).join(','); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(s.c); }
    const top = [...bins.values()].sort((a, b) => b.length - a.length)[0];
    const dom = [0, 1, 2].map((i) => top.reduce((s, c) => s + c[i], 0) / top.length);
    if (S.filter((s) => near(s.c, dom)).length / N >= P) return { done: true, dom, cuts: [] };
    const A = Math.abs(area(f.poly));
    const cuts = [];
    for (let deg = 0; deg < 180; deg += 2) {
      const th = (deg * Math.PI) / 180, d = [Math.cos(th), Math.sin(th)];
      const pr = S.map((s) => dot(s.p, d));
      let lo = Infinity, hi = -Infinity;
      for (const v of pr) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const nb = Math.max(1, Math.ceil((hi - lo) / step + 1e-9));
      const bands = Array.from({ length: nb }, () => []);
      pr.forEach((v, i) => bands[Math.min(nb - 1, Math.floor((v - lo) / step))].push(i));
      for (const fwd of [true, false]) {
        const order = fwd ? bands : bands.slice().reverse();
        const first = [];
        for (const b of order) { first.push(...b); if (first.length >= 5) break; }
        const ref = [0, 1, 2].map((i) => first.reduce((s, j) => s + S[j].c[i], 0) / first.length);
        let n = 0, k = 0;
        for (const b of order) {
          if (b.length && b.filter((j) => near(S[j].c, ref)).length / b.length < P) break;
          n += b.length; k++;
        }
        if (k < 2 || n < N * 0.03 || n > N * 0.97) continue;
        const off = fwd ? lo + k * step : lo + (nb - k) * step;
        const seg = chordAt(f.poly, d, off);
        if (seg) cuts.push({ seg, d, off, fwd, area: (n / N) * A, frac: n / N, color: ref, face: f });
      }
    }
    return { done: false, dom, cuts };
  }
  /** Nudge a cut (a step either way, ±2°) onto the strongest picture edge. */
  function refine(c) {
    if (!hasPic()) return c;
    const { step } = samplesOf(c.face.poly);
    const th0 = Math.atan2(c.d[1], c.d[0]);
    let best = c, bg = gradAlong(c.seg);
    for (let da = -2; da <= 2; da += 0.5)
      for (let k = -10; k <= 10; k++) {
        const th = th0 + (da * Math.PI) / 180, d = [Math.cos(th), Math.sin(th)];
        const mid = lerp(c.seg[0], c.seg[1], 0.5);
        const off = dot(mid, d) + (k / 10) * step;
        const seg = chordAt(c.face.poly, d, off);
        if (!seg) continue;
        const g = gradAlong(seg);
        if (g > bg) { bg = g; best = { ...c, seg, d, off }; }
      }
    return best;
  }
  let carveCache = { key: '', list: [], done: new Set() };
  function carveSuggestions(patches) {
    const key = `${geomVer}|${workVer}|${JSON.stringify(st.ref)}|${sn.carve.tol}|${sn.carve.purity}|${sn.pic.thr}`;
    if (carveCache.key === key) return carveCache;
    const done = new Set();
    let all = [];
    if (hasPic())
      for (const f of patches) {
        if (Math.abs(area(f.poly)) < (st.size[0] * st.size[1]) / 2000) continue; // slivers
        const r = carveFace(f);
        if (r.done) done.add(f.key);
        all.push(...r.cuts);
      }
    all.sort((a, b) => b.area - a.area);
    const tol = Math.max(...st.size) / 40;
    const segs = st.lines.map(segOf);
    const list = [];
    for (const c0 of all) {
      if (list.length >= 6) break;
      const c = refine(c0);
      // The same cut found again a little off: about the same direction through about the same place.
      const dir = unit(sub(c.seg[1], c.seg[0])), mid = lerp(c.seg[0], c.seg[1], 0.5);
      const same = (o) => { const od = unit(sub(o.seg[1], o.seg[0])); return Math.abs(crs(od, dir)) < Math.sin((10 * Math.PI) / 180) && Math.abs(crs(od, sub(mid, o.seg[0]))) < tol * 1.6; };
      if (list.some(same)) continue;
      if ([0.25, 0.5, 0.75].every((t) => D.nearestOn(segs, lerp(c.seg[0], c.seg[1], t), tol / 4))) continue;
      c.piece = clipHalf(c.face.poly, c.d, c.off, c.fwd);
      list.push(c);
    }
    carveCache = { key, list, done };
    return carveCache;
  }

  // ---------- Phase 2: detail helpers ----------
  let detailCache = { key: '', list: [] };
  function detailSuggestions() {
    const key = `${geomVer}|${workVer}|${JSON.stringify(st.ref)}|${sn.pic.thr}`;
    if (detailCache.key === key) return detailCache.list;
    const segs = st.lines.map(segOf);
    const [w, h] = st.size;
    const tol = Math.max(w, h) / 60;
    const list = [];
    for (const hs of houghSegs()) {
      if (list.length >= 8) break;
      const mid = lerp(hs.a, hs.b, 0.5);
      if (mid[0] <= 0 || mid[1] <= 0 || mid[0] >= w || mid[1] >= h) continue;
      if ([hs.a, mid, hs.b].every((q) => D.nearestOn(segs, q, tol))) continue;
      const seg = D.extend(segs, hs.a, hs.b);
      if (!seg) continue;
      if ([0.25, 0.5, 0.75].every((t) => D.nearestOn(segs, lerp(seg[0], seg[1], t), tol))) continue;
      // The same picture edge found again a degree or two off: same direction, same place.
      const dir = unit(sub(hs.b, hs.a));
      if (list.some((o) => Math.abs(crs(o.dir, dir)) < Math.sin((8 * Math.PI) / 180) && Math.abs(crs(o.dir, sub(mid, o.mid))) < tol * 3)) continue;
      list.push({ seg, len: hs.len, dir, mid });
    }
    detailCache = { key, list };
    return list;
  }
  /** Each end of a-b that isn't on a line runs on, straight, until it meets one (or the outline). */
  function extendEnds(a, b) {
    const segs = st.lines.map(segOf);
    const run = (e, from) => {
      if (D.nearestOn(segs, e, 1e-6)) return e;
      const d = unit(sub(e, from));
      if (!d) return e;
      const far = [e[0] + d[0] * 1e6, e[1] + d[1] * 1e6];
      let best = Infinity;
      for (const [c, f] of segs) { const m = D.meet(e, far, c, f); if (m && m[0] * 1e6 > 1e-9 && m[0] * 1e6 < best) best = m[0] * 1e6; }
      return Number.isFinite(best) ? [e[0] + d[0] * best, e[1] + d[1] * best] : e;
    };
    return [run(a, b), run(b, a)];
  }
  /** The line a-b moved onto the best straight picture edge within the band (weighted fit). */
  function fitToEdge(a, b) {
    if (!hasPic()) return [a, b];
    const A = toImg(a), B = toImg(b), L = dist(A, B);
    if (L < 5) return [a, b];
    const d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], n = [-d[1], d[0]];
    const band = (px(sn.detail.band) / st.ref.w) * work.W;
    const thr = edgeThr();
    let sw = 0, mx = 0, my = 0;
    const pts = [];
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0]) - band)), x1 = Math.min(work.W - 1, Math.ceil(Math.max(A[0], B[0]) + band));
    const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1]) - band)), y1 = Math.min(work.H - 1, Math.ceil(Math.max(A[1], B[1]) + band));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const g = work.grad[y * work.W + x];
        if (g < thr) continue;
        const q = [x + 0.5 - A[0], y + 0.5 - A[1]];
        const t = dot(q, d);
        if (Math.abs(dot(q, n)) > band || t < 0 || t > L) continue;
        pts.push([x + 0.5, y + 0.5, g]); sw += g; mx += g * (x + 0.5); my += g * (y + 0.5);
      }
    if (pts.length < 10) return [a, b];
    mx /= sw; my /= sw;
    let sxx = 0, syy = 0, sxy = 0;
    for (const [x, y, g] of pts) { sxx += g * (x - mx) ** 2; syy += g * (y - my) ** 2; sxy += g * (x - mx) * (y - my); }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), e = [Math.cos(th), Math.sin(th)];
    const proj = (P2) => { const t = dot(sub(P2, [mx, my]), e); return [mx + e[0] * t, my + e[1] * t]; };
    return [fromImg(proj(A)), fromImg(proj(B))];
  }
  function outlineAt(p) {
    if (!hasPic()) { warn = 'Outlining needs a picture.'; return; }
    const [ix, iy] = toImg(p).map(Math.floor);
    if (ix < 0 || iy < 0 || ix >= work.W || iy >= work.H) { warn = 'Tap on the picture.'; return; }
    const { mask, n } = flood(ix, iy, sn.detail.tol);
    if (n < 12) { warn = 'That area is too small at this colour range.'; return; }
    const [w, h] = st.size;
    let poly = simplify(contour(mask).map(fromImg).map((q) => [clamp(q[0], 0, w), clamp(q[1], 0, h)]), px(sn.detail.simp));
    poly = poly.map((q) => snapAt(q, { noEdge: true }).p);
    poly = poly.filter((q, i) => dist(q, poly[(i + 1) % poly.length]) > 1e-6);
    if (poly.length < 3) { warn = 'That outline came out too small to keep.'; return; }
    save();
    // Every edge goes in; where it runs along a line already drawn, addSeam shares that stretch.
    poly.forEach((a, i) => addSeam(a, poly[(i + 1) % poly.length], 2));
    warn = `Outlined an area with ${poly.length} straight edges.`;
  }

  // ---------- Zoom ----------
  const ppu = () => {
    const r = svg.getBoundingClientRect();
    const vb = (svg.getAttribute('viewBox') || '0 0 1 1').split(' ').map(Number);
    return Math.min(r.width / vb[2], r.height / vb[3]) || 1;
  };
  const px = (n) => n / ppu();
  const toBlock = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return [q.x, q.y];
  };
  function viewBox() {
    const [w, h] = st.size, m = Math.max(w, h) * 0.04;
    const bw = w + 2 * m, bh = h + 2 * m;
    if (!zoom.c) zoom.c = [w / 2, h / 2];
    svg.setAttribute('viewBox', `${zoom.c[0] - bw / 2 / zoom.k} ${zoom.c[1] - bh / 2 / zoom.k} ${bw / zoom.k} ${bh / zoom.k}`);
    $('zLevel').textContent = `${Math.round(zoom.k * 100)}%`;
  }
  function zoomBy(f, at) {
    const q = at ? toBlock(at) : zoom.c;
    const k2 = clamp(zoom.k * f, 0.5, 40);
    zoom.c = [q[0] - ((q[0] - zoom.c[0]) * zoom.k) / k2, q[1] - ((q[1] - zoom.c[1]) * zoom.k) / k2];
    zoom.k = k2;
    render();
  }
  const panBy = (dx, dy) => { const u = ppu(); zoom.c = [zoom.c[0] - dx / u, zoom.c[1] - dy / u]; };
  $('zIn').onclick = () => zoomBy(1.5);
  $('zOut').onclick = () => zoomBy(1 / 1.5);
  $('zFit').onclick = () => { zoom = { k: 1, c: null }; render(); };
  svg.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015), e); }, { passive: false });

  // ---------- Snapping ----------
  function crossings(segs) {
    const out = [];
    if (segs.length > 300) return out;
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++) {
        const m = D.meet(segs[i][0], segs[i][1], segs[j][0], segs[j][1]);
        if (m) out.push(lerp(segs[i][0], segs[i][1], m[0]));
      }
    return out;
  }
  /**
   * Snap p. Nodes (and crossings) first, then grid points, then two guides meeting, then the nearest
   * single guide or picture edge. Guides: lines, lines' extensions, level/plumb through nodes, and
   * angles from `froms` (the other ends of the line being drawn or the moved node's lines).
   * `moving`: a node being moved (left out, with its lines). Returns { p, kind, guides }.
   */
  function snapAt(p, { froms = [], moving = null, skip = null, noEdge = false } = {}) {
    const skipN = skip ?? new Set(moving ? [moving] : []);
    const skipL = new Set([...skipN].flatMap((n) => attached(n).map((l) => l.id)));
    const segs = st.lines.filter((l) => !skipL.has(l.id)).map(segOf);
    const nodePts = Object.entries(st.nodes).filter(([id]) => !skipN.has(id)).map(([, q]) => q);
    if (sn.nodes.on) {
      let best = null, bd = px(sn.nodes.g);
      for (const q of [...nodePts, ...crossings(segs)]) { const d = dist(q, p); if (d < bd) { bd = d; best = q; } }
      if (best) return { p: best, kind: 'node', guides: [] };
    }
    if (sn.grid.on) {
      const s = sn.gridIn, g = [Math.round(p[0] / s) * s, Math.round(p[1] / s) * s];
      if (dist(g, p) < px(sn.grid.g)) return { p: g, kind: 'grid', guides: [] };
    }
    const C = [];
    if (sn.lines.on) for (const s of segs) { const d = unit(sub(s[1], s[0])); if (d) C.push({ kind: 'line', k: 'lines', a: s[0], d, seg: s, g: px(sn.lines.g) }); }
    if (sn.align.on) for (const s of segs) { const d = unit(sub(s[1], s[0])); if (d) C.push({ kind: 'in line with a line', k: 'align', a: s[0], d, g: px(sn.align.g) }); }
    if (sn.hv.on) {
      // Only the nearest node to the side (level) and the nearest above or below (plumb).
      const g = px(sn.hv.g);
      let lv = null, pl = null;
      for (const q of nodePts) {
        if (Math.abs(q[1] - p[1]) < g && (!lv || Math.abs(q[0] - p[0]) < Math.abs(lv[0] - p[0]))) lv = q;
        if (Math.abs(q[0] - p[0]) < g && (!pl || Math.abs(q[1] - p[1]) < Math.abs(pl[1] - p[1]))) pl = q;
      }
      if (lv) C.push({ kind: 'level with a node', k: 'hv', a: lv, d: [1, 0], g });
      if (pl) C.push({ kind: 'plumb with a node', k: 'hv', a: pl, d: [0, 1], g });
    }
    if (sn.angle.on)
      for (const f of froms) {
        const v = sub(p, f);
        if (Math.hypot(...v) < 1e-9) continue;
        const a = Math.atan2(v[1], v[0]), stp = (sn.step * Math.PI) / 180, a2 = Math.round(a / stp) * stp;
        const diff = (Math.abs(a - a2) * 180) / Math.PI;
        let deg = Math.round((-a2 * 180) / Math.PI) % 180;
        if (deg < 0) deg += 180;
        if (diff <= sn.angle.g) C.push({ kind: `${deg}°`, k: 'angle', a: f, d: [Math.cos(a2), Math.sin(a2)], g: Infinity, ang: diff / sn.angle.g });
      }
    const near = (c, q) => (c.seg ? dist(q, D.nearestOn([c.seg], q, Infinity) ?? c.seg[0]) : Math.abs(crs(sub(q, c.a), c.d)));
    const hits = C.map((c) => ({ c, d: near(c, p) })).filter((h) => (h.c.k === 'angle' ? true : h.d <= h.c.g));
    hits.forEach((h) => { h.n = h.c.k === 'angle' ? h.c.ang : h.d / h.c.g; });
    hits.sort((a, b) => a.n - b.n);
    const top = hits.slice(0, 14);
    // Two guides meeting near p.
    let pair = null, pd = Infinity;
    for (let i = 0; i < top.length; i++)
      for (let j = i + 1; j < top.length; j++) {
        const a = top[i].c, b = top[j].c;
        const den = crs(a.d, b.d);
        if (Math.abs(den) < 0.05) continue;
        const t = crs(sub(b.a, a.a), b.d) / den;
        const q = [a.a[0] + a.d[0] * t, a.a[1] + a.d[1] * t];
        if ((a.seg && near(a, q) > 1e-6) || (b.seg && near(b, q) > 1e-6)) continue;
        const r = Math.min(a.g, b.g, px(16));
        const d = dist(q, p);
        if (d <= r && d < pd) { pd = d; pair = { p: q, kind: `${a.kind} + ${b.kind}`, guides: [a, b] }; }
      }
    if (pair) return pair;
    let best = null;
    if (top.length) {
      const c = top[0].c;
      const q = c.seg ? D.nearestOn([c.seg], p, Infinity) : (() => { const t = dot(sub(p, c.a), c.d); return [c.a[0] + c.d[0] * t, c.a[1] + c.d[1] * t]; })();
      best = { p: q, kind: c.kind, guides: [c], n: top[0].n };
    }
    if (sn.edge.on && !noEdge) {
      const e = edgeNear(p, px(sn.edge.g));
      if (e) { const n = dist(e, p) / px(sn.edge.g); if (!best || n < best.n) best = { p: e, kind: 'picture edge', guides: [], n }; }
    }
    return best ?? { p, kind: null, guides: [] };
  }
  const KIND_COLOR = (kind) => {
    if (!kind) return '#1976d2';
    if (kind === 'node') return '#6a1b9a';
    if (kind === 'grid') return '#616161';
    if (kind === 'picture edge') return '#d81b60';
    if (kind.includes('+')) return '#000';
    if (kind === 'line') return '#ef8f00';
    if (kind.startsWith('in line')) return '#2e7d32';
    if (kind.startsWith('level') || kind.startsWith('plumb')) return '#1565c0';
    return '#ad1457';
  };

  // ---------- Snapping panel ----------
  function snapPanel() {
    const box = $('snaps');
    box.innerHTML = '';
    for (const s of SNAPS) {
      const name = document.createElement('label');
      name.className = 'name';
      const on = document.createElement('input');
      on.type = 'checkbox';
      on.checked = sn[s.k].on;
      on.onchange = () => { sn[s.k].on = on.checked; prefsChanged(); };
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = s.color;
      name.append(on, sw, s.name);
      const val = document.createElement('label');
      val.className = 'val';
      const r = document.createElement('input');
      r.type = 'range'; r.min = s.min; r.max = s.max; r.value = sn[s.k].g;
      const out = document.createElement('output');
      s.show = () => { out.textContent = s.unit === 'px' ? `${sn[s.k].g} px (${px(sn[s.k].g).toFixed(2)} in)` : `±${sn[s.k].g}°`; };
      r.oninput = () => { sn[s.k].g = Number(r.value); s.show(); prefsChanged(false); };
      s.show();
      val.append(r, out);
      if (s.k === 'angle') {
        const step = document.createElement('select');
        for (const a of [5, 15, 22.5, 30, 45, 90]) { const o = document.createElement('option'); o.value = a; o.textContent = `every ${a}°`; step.appendChild(o); }
        step.value = sn.step;
        step.onchange = () => { sn.step = Number(step.value); prefsChanged(); };
        val.append(step);
      }
      if (s.k === 'grid') {
        const g = document.createElement('input');
        g.type = 'number'; g.min = 0.125; g.step = 0.125; g.value = sn.gridIn; g.title = 'Grid spacing (in)';
        g.onchange = () => { if (Number(g.value) > 0) { sn.gridIn = Number(g.value); prefsChanged(); } };
        val.append(g, 'in');
      }
      box.append(name, val);
    }
    $('rings').checked = sn.rings;
  }
  function snapSum() {
    const o = (k) => (sn[k].on ? `${sn[k].g}${k === 'angle' ? '°' : 'px'}` : 'off');
    $('snapSum').textContent = `nodes ${o('nodes')} · grid ${o('grid')}${sn.grid.on ? ` @ ${sn.gridIn} in` : ''} · lines ${o('lines')} · in line ${o('align')} · level/plumb ${o('hv')} · angle ${o('angle')}${sn.angle.on ? ` every ${sn.step}°` : ''} · picture edges ${o('edge')} (strength ${sn.pic.thr}%, smoothing ${sn.pic.blur}) · carve colour ${sn.carve.tol}, purity ${sn.carve.purity}% · fit band ${sn.detail.band}px · outline colour ${sn.detail.tol}, simplify ${sn.detail.simp}px`;
  }
  function prefsChanged(redraw = true) {
    snapSum();
    try { localStorage.setItem('fpp.i.snap', JSON.stringify(sn)); } catch {}
    if (redraw) render();
  }
  $('rings').onchange = () => { sn.rings = $('rings').checked; prefsChanged(); };
  $('snapReset').onclick = () => { sn = structuredClone(DEFAULTS); snapPanel(); sliders(); buildWork(); prefsChanged(); };
  // Sliders: [id, path, format, on change]
  const SLIDERS = [
    ['pThr', ['pic', 'thr'], (v) => `${v}%`, () => edgeMap()],
    ['pBlur', ['pic', 'blur'], (v) => `${v}`, () => buildWork()],
    ['cTol', ['carve', 'tol'], (v) => `${v}`],
    ['cPur', ['carve', 'purity'], (v) => `${v}%`],
    ['dBand', ['detail', 'band'], (v) => `${v} px`],
    ['dTol', ['detail', 'tol'], (v) => `${v}`],
    ['dSimp', ['detail', 'simp'], (v) => `${v} px`],
  ];
  function sliders() {
    for (const [id, [a, b], fmt, after] of SLIDERS) {
      $(id).value = sn[a][b];
      $(`${id}O`).textContent = fmt(sn[a][b]);
      $(id).oninput = () => { sn[a][b] = Number($(id).value); $(`${id}O`).textContent = fmt(sn[a][b]); snapSum(); };
      $(id).onchange = () => { after?.(); prefsChanged(); };
    }
    $('mode').value = sn.detail.mode;
  }
  $('pShow').onclick = () => { sn.pic.show = !sn.pic.show; prefsChanged(); };
  $('extend').onclick = () => { sn.extend = !sn.extend; prefsChanged(); };
  $('cOn').onclick = () => { sn.carve.on = !sn.carve.on; prefsChanged(); };
  $('mode').onchange = () => { sn.detail.mode = $('mode').value; prefsChanged(); };
  $('cBest').onclick = () => {
    const l = sn.carve.on && carveCache.list[0];
    if (!l) return;
    save();
    addSeam(l.seg[0], l.seg[1], 1);
    changed();
  };

  // ---------- View, phases, tools ----------
  const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
  $('imgOp').oninput = (e) => { st.view.imgOpacity = e.target.value / 100; render(); };
  $('showImg').onclick = () => { st.view.showImg = !st.view.showImg; render(); };
  $('below').onclick = () => { st.view.below = !st.view.below; render(); };
  const TOOLS = { line: 'tLine', vertex: 'tVertex', split: 'tSplit', delete: 'tDelete', pan: 'tPan', picture: 'tPicture' };
  function setTool(t) { tool = t; for (const [k, id] of Object.entries(TOOLS)) press(id, k === t); }
  for (const [k, id] of Object.entries(TOOLS)) $(id).onclick = () => setTool(tool === k && k !== 'line' ? 'line' : k);
  function setPhase(n) { st.phase = n; drag = null; warn = ''; if (n >= 3 && tool !== 'pan') setTool('line'); render(); }
  $('ph4').onclick = () => setPhase(4);
  $('ph0').onclick = () => setPhase(0);
  $('ph1').onclick = () => setPhase(1);
  $('ph2').onclick = () => setPhase(2);
  $('ph3').onclick = () => setPhase(3);
  $('undo').onclick = undo;
  $('redo').onclick = redo;
  $('export').onclick = () => {
    const { size, nodes, lines, corners, nextId, marks, colors, palette, ref, src, view, phase } = st;
    const data = { format: 'fpp-proto-i', version: 1, size, nodes, lines, corners, nextId, marks, colors, palette, ref, src, view, phase, settings: sn, image: img };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    a.download = 'fpp-block.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('import').onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((t) => {
      try {
        const d = JSON.parse(t);
        if (d.format !== 'fpp-proto-i' || !d.nodes || !Array.isArray(d.lines)) throw new Error('not a page I block');
        save();
        Object.assign(st, { size: d.size, nodes: d.nodes, lines: d.lines, corners: d.corners, nextId: d.nextId, marks: d.marks ?? {}, colors: d.colors ?? {}, palette: Array.isArray(d.palette) ? d.palette.filter((c) => /^#[0-9a-f]{6}$/i.test(c)) : [], ref: d.ref ?? st.ref, src: d.src ?? st.src, phase: [0, 1, 2, 3, 4].includes(d.phase) ? d.phase : st.phase });
        zoom = { k: 1, c: null };
        if (typeof d.image === 'string' && d.image.startsWith('data:image/')) { img = d.image; loadSampler(); }
        info();
        warn = `Loaded ${f.name}.`;
      } catch (err) { warn = `Couldn’t load ${f.name}: ${err.message}.`; }
      e.target.value = '';
      changed();
    });
  };
  $('clear').onclick = () => { save(); const k = fresh(st.size); Object.assign(st, { nodes: k.nodes, lines: k.lines, corners: k.corners, nextId: k.nextId, marks: {} }); changed(); };
  const resize = () => {
    const w = Number($('w').value), h = Number($('h').value);
    if (!(w > 0 && h > 0)) return;
    save();
    const [ow, oh] = st.size;
    for (const id of Object.keys(st.nodes)) st.nodes[id] = [(st.nodes[id][0] * w) / ow, (st.nodes[id][1] * h) / oh];
    st.size = [w, h];
    zoom = { k: 1, c: null };
    changed();
  };
  $('w').onchange = resize;
  $('h').onchange = resize;
  document.addEventListener('keydown', (e) => {
    if (e.target.matches?.('input, select, textarea')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (mod && k === 'y') { e.preventDefault(); redo(); }
    else if (!mod && (st.phase === 1 || st.phase === 2) && k in { l: 1, v: 1, s: 1, d: 1, h: 1 }) setTool({ l: 'line', v: 'vertex', s: 'split', d: 'delete', h: 'pan' }[k]);
    else if (k === 'escape' && drag) { if (drag.kind === 'node') undo(); drag = null; render(); }
  });

  // ---------- Phase 3: sections and sewing numbers ----------
  // With labels placed, the suggestion shows only while "Show suggestion" is on (in their place).
  let peek = false;
  $('approach').onchange = () => { approach = $('approach').value; alt = 0; peek = true; render(); };
  $('sAnother').onclick = () => { alt++; peek = true; render(); };
  $('sPeek').onclick = () => { peek = !peek; render(); };
  $('sClear').onclick = () => { save(); st.marks = {}; sel.s = 0; sel.n = 1; peek = false; render(); };
  $('sUse').onclick = () => {
    const sg = suggest(cur.block);
    if (!sg) {
      warn = gaveUp ? `No suggestion: ${$('approach').selectedOptions[0].textContent} gave up on ${cur.patches.length} patches. Try “Grow sections from a patch” in the Suggestion list.` : `No suggestion: ${$('approach').selectedOptions[0].textContent} finds no way to sew this design. Try “Grow sections from a patch” in the Suggestion list.`;
      render();
      return;
    }
    peek = false;
    save();
    st.marks = {};
    const byId = new Map(cur.patches.map((p) => [p.id, p.key]));
    sg.forEach((ids, s) => ids.forEach((id, i) => (st.marks[byId.get(id)] = { s, n: i + 1 })));
    selectSection(0);
    render();
  };
  $('erase').onclick = () => { sel.erase = !sel.erase; render(); };
  const usedIn = (s) => new Set(Object.values(st.marks).filter((m) => m.s === s && m.n !== null).map((m) => m.n));
  function selectSection(s) {
    sel.s = s;
    sel.erase = false;
    if (sel.n === null) return; // painting: keep painting, in the new section
    const used = usedIn(s);
    let n = 1;
    while (used.has(n)) n++;
    sel.n = n;
    sel.erase = false;
  }
  let suggestCache = { key: '', list: null };
  // Straight-cut sectioning searches subsets of patches, which can take minutes on a big design
  // (79 patches did): it gets 1.5 s, then gives up and says so.
  let gaveUp = false;
  function propose(block) {
    const r = F.propose(block, Date.now() + 1500);
    if (r.gaveUp && !r.length) gaveUp = true;
    return r;
  }
  function suggest(block) {
    const key = `${geomVer}|${approach}|${alt}`;
    if (suggestCache.key === key) return suggestCache.list;
    const ids = block.patches.map((p) => p.id);
    let list = null;
    gaveUp = false;
    try {
      if (ids.length < 2) list = [ids];
      else if (approach === 'hyper') {
        const a = H.analyze(block, ids);
        if (a.ok && alt === 0) list = [a.order];
        else {
          const props = propose(block);
          if (props.length) {
            const pr = props[(a.ok ? alt - 1 : alt) % props.length];
            list = pr.sections.map((sec) => { const r = H.analyze(block, sec); return r.ok ? r.order : sec; });
          }
        }
      } else if (approach === 'cuts') {
        const props = propose(block);
        if (props.length) list = props[alt % props.length].sections;
      } else {
        const ix = F.index(block);
        let free = ids.slice(), k = alt;
        list = [];
        while (free.length) {
          const order = F.grow(ix, free[k % free.length], free);
          k = 0;
          list.push(order);
          free = free.filter((id) => !order.includes(id));
        }
      }
    } catch (err) { console.warn(err); list = null; }
    suggestCache = { key, list };
    return list;
  }
  const patchAt = (p) => cur.patches.find((q) => inPoly(q.poly, p));
  /** Painting (no number, ⛔) or erasing: the patch takes the section; one already in it keeps its number. */
  function paintPatch(p) {
    const f = patchAt(p);
    if (!f) return false;
    const m = st.marks[f.key];
    if (sel.erase) { if (!m) return false; delete st.marks[f.key]; return true; }
    if (m && m.s === sel.s) return false;
    st.marks[f.key] = { s: sel.s, n: null };
    return true;
  }
  /** Sections with painted (unnumbered) patches get numbers from a sewing order found for them. */
  function numberPainted() {
    const ix = F.index(cur.block);
    const byKey = new Map(cur.patches.map((p) => [p.key, p.id]));
    const keyOf = new Map(cur.patches.map((p) => [p.id, p.key]));
    const secs = new Map();
    for (const [k, m] of Object.entries(st.marks)) { if (!secs.has(m.s)) secs.set(m.s, []); secs.get(m.s).push({ k, m }); }
    save();
    const failed = [];
    for (const [s, list] of secs) {
      if (!list.some((x) => x.m.n === null)) continue;
      const ids = list.sort((a, b) => (a.m.n ?? 1e9) - (b.m.n ?? 1e9)).map((x) => byKey.get(x.k));
      let order = null;
      try { order = F.findOrder(ix, ids, Date.now() + 2000); } catch { order = null; }
      if (!order) { failed.push(LET[s]); continue; }
      order.forEach((id, i) => (st.marks[keyOf.get(id)] = { s, n: i + 1 }));
    }
    warn = failed.length ? `No sewing order found for ${failed.join(', ')}: those keep their painted patches unnumbered.` : '';
    if (sel.n !== null) selectSection(sel.s);
    render();
  }
  $('sNumber').onclick = numberPainted;
  $('brush').onclick = () => { if (sel.n === null && !sel.erase) { sel.n = 1; selectSection(sel.s); } else { sel.n = null; sel.erase = false; } render(); };
  function tapPatch(p) {
    const f = patchAt(p);
    if (!f) return;
    peek = false;
    save();
    for (const [k, m] of Object.entries(st.marks)) if (m.s === sel.s && m.n === sel.n) delete st.marks[k];
    st.marks[f.key] = { s: sel.s, n: sel.n };
    sel.n++;
    render();
  }

  // ---------- Phase 4: colours ----------
  let pick = null; // the palette colour painting with (null: no colour, clears)
  const hex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
  const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const cdist = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  function colourPatch(p) {
    const f = patchAt(p);
    if (!f) return false;
    if ((st.colors[f.key] ?? null) === pick) return false;
    if (pick) st.colors[f.key] = pick;
    else delete st.colors[f.key];
    return true;
  }
  /** Each patch's mean picture colour (from the carving samples). */
  function meanColour(poly) {
    const { pts } = samplesOf(poly);
    if (!pts.length) return null;
    return [0, 1, 2].map((i) => pts.reduce((a, q) => a + q.c[i], 0) / pts.length);
  }
  /** k colours from the picture inside the block (k-means on a sample, seeded far apart). */
  function paletteFromPicture(k) {
    if (!hasPic()) { warn = 'Picking colours needs a picture.'; return; }
    const pts = [];
    const [w, h] = st.size, n = 70;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = colorW([((i + 0.5) / n) * w, ((j + 0.5) / n) * h]); if (c) pts.push(c); }
    if (pts.length < k) { warn = 'The picture doesn’t cover enough of the block to pick colours.'; return; }
    const cs = [pts[Math.floor(pts.length / 2)]];
    while (cs.length < k) {
      let far = pts[0], fd = -1;
      for (const q of pts) { const d = Math.min(...cs.map((c) => cdist(c, q))); if (d > fd) { fd = d; far = q; } }
      cs.push(far);
    }
    for (let it = 0; it < 12; it++) {
      const sum = cs.map(() => [0, 0, 0, 0]);
      for (const q of pts) {
        let bi = 0, bd = Infinity;
        cs.forEach((c, i) => { const d = cdist(c, q); if (d < bd) { bd = d; bi = i; } });
        sum[bi][0] += q[0]; sum[bi][1] += q[1]; sum[bi][2] += q[2]; sum[bi][3]++;
      }
      sum.forEach((s2, i) => { if (s2[3]) cs[i] = [s2[0] / s2[3], s2[1] / s2[3], s2[2] / s2[3]]; });
    }
    save();
    // Darkest first.
    st.palette = [...new Set(cs.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2])).map(hex))];
    pick = st.palette[0];
  }
  /** Every patch gets the palette colour nearest its picture colour. */
  function fillFromPicture() {
    if (!hasPic()) { warn = 'Filling from the picture needs a picture.'; return; }
    if (!st.palette.length) paletteFromPicture(sn.colour.k);
    if (!st.palette.length) return;
    save();
    const pal = st.palette.map(rgbOf);
    let n = 0;
    for (const p of cur.patches) {
      const m = meanColour(p.poly);
      if (!m) continue;
      let bi = 0, bd = Infinity;
      pal.forEach((c, i) => { const d = cdist(c, m); if (d < bd) { bd = d; bi = i; } });
      st.colors[p.key] = st.palette[bi];
      n++;
    }
    warn = `Coloured ${n} patch${n === 1 ? '' : 'es'} from the picture.`;
  }
  $('kCount').oninput = () => { sn.colour.k = Number($('kCount').value); $('kCountO').textContent = sn.colour.k; snapSum(); };
  $('kCount').onchange = () => prefsChanged(false);
  $('cPick').onclick = () => { paletteFromPicture(sn.colour.k); render(); };
  $('cFill').onclick = () => { fillFromPicture(); render(); };
  $('cClear').onclick = () => { save(); st.colors = {}; render(); };
  $('cAdd').oninput = () => {};
  $('cAdd').onchange = () => { const c = $('cAdd').value.toLowerCase(); if (!st.palette.includes(c)) { save(); st.palette.push(c); } pick = c; render(); };
  $('cLabels').onclick = () => { sn.colour.labels = !sn.colour.labels; prefsChanged(); };
  function palettePanel() {
    const box = $('palette');
    box.innerHTML = '';
    const none = document.createElement('button');
    none.textContent = '⛔';
    none.title = 'No colour: drag to clear patches';
    none.setAttribute('aria-pressed', String(pick === null));
    none.onclick = () => { pick = null; render(); };
    box.append(none);
    // Each colour as a chip: its swatch and code (pick it), and × (remove it).
    const counts = new Map();
    for (const v of Object.values(st.colors)) counts.set(v, (counts.get(v) ?? 0) + 1);
    st.palette.forEach((c, i) => {
      const chip = document.createElement('span');
      chip.className = 'cchip';
      chip.setAttribute('aria-pressed', String(pick === c));
      const b = document.createElement('button');
      b.className = 'cpick';
      b.title = `Paint with ${c}`;
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = c;
      const txt = document.createElement('span');
      txt.className = 'ctext';
      const n = counts.get(c) ?? 0;
      txt.append(Object.assign(document.createElement('span'), { textContent: c }), Object.assign(document.createElement('span'), { className: 'ccount', textContent: `${n} patch${n === 1 ? '' : 'es'}` }));
      b.append(dot, txt);
      b.onclick = () => { pick = c; render(); };
      const x = document.createElement('button');
      x.className = 'cx';
      x.textContent = '×';
      x.title = counts.get(c) ? `Remove ${c} (its ${counts.get(c)} patch${counts.get(c) > 1 ? 'es' : ''} lose their colour)` : `Remove ${c}`;
      x.onclick = () => {
        save();
        st.palette.splice(i, 1);
        for (const [k, v] of Object.entries(st.colors)) if (v === c) delete st.colors[k];
        if (pick === c) pick = st.palette[0] ?? null;
        render();
      };
      chip.append(b, x);
      box.append(chip);
    });
  }

  // ---------- Pointer ----------
  const TAP = 18;
  const ptrs = new Map();
  /** A suggestion (carving or detail) under p, by its middle part. */
  function suggestionAt(p) {
    const list = visibleSuggestions();
    let best = null, bd = px(12);
    for (const s of list) {
      const q = D.nearestOn([[lerp(s.seg[0], s.seg[1], 0.1), lerp(s.seg[0], s.seg[1], 0.9)]], p, bd);
      if (q && dist(q, p) < bd) { bd = dist(q, p); best = s; }
    }
    return best;
  }
  const visibleSuggestions = () => (st.phase === 1 && sn.carve.on ? carveCache.list : st.phase === 2 && sn.detail.mode === 'hough' ? detailCache.list : []);
  function startPinch() {
    if (drag?.kind === 'node' || drag?.kind === 'picture') { const s = undoS.pop(); if (s) Object.assign(st, JSON.parse(s)); }
    const [a, b] = [...ptrs.values()];
    drag = { kind: 'pinch', d: dist(a, b), mid: lerp(a, b, 0.5) };
  }
  svg.addEventListener('pointerdown', (e) => {
    try { svg.setPointerCapture(e.pointerId); } catch {}
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) { startPinch(); render(); return; }
    if (ptrs.size > 2 || drag?.kind === 'pinch') return;
    const p = toBlock(e);
    warn = '';
    if (tool === 'pan' || e.button === 1) { drag = { kind: 'pan' }; return; }
    if (tool === 'picture') { if (st.ref) { save(); drag = { kind: 'picture', from: p, ref: { ...st.ref } }; } return; }
    // Phase 1 (Picture): a drag moves the picture.
    if (st.phase === 0) { if (st.ref) { save(); drag = { kind: 'picture', from: p, ref: { ...st.ref } }; } return; }
    if (st.phase === 4) { save(); drag = { kind: 'colour' }; colourPatch(p); render(); return; }
    if (st.phase === 3) {
      if (sel.n === null || sel.erase) { peek = false; save(); drag = { kind: 'paint' }; paintPatch(p); render(); }
      else tapPatch(p);
      return;
    }
    if (tool === 'line' || tool === 'vertex') {
      const sg = suggestionAt(p);
      if (sg) { save(); addSeam(sg.seg[0], sg.seg[1], st.phase); changed(); return; }
    }
    if (tool === 'line' && st.phase === 2 && sn.detail.mode === 'outline') { outlineAt(p); changed(); return; }
    if (tool === 'line') { const s = snapAt(p); drag = { kind: 'line', a: s.p, aSnap: s, b: s.p, raw: p, snap: s }; }
    else if (tool === 'vertex') {
      // Press a node to move it, or anywhere else to place one (on a line it sits there, unsplit).
      let n = nodeNear(p, px(TAP));
      if (n && isCorner(n)) { warn = 'The block’s corners stay.'; render(); return; }
      save();
      if (!n) n = newNode(constrain(null, snapAt(p).p));
      const host = hostsOf(n)[0];
      const riders = ridersOf(n);
      drag = { kind: 'node', n, host: host && { a: host.a, b: host.b }, riders, skip: new Set([n, ...riders.map((r) => r.id)]), froms: attached(n).map((l) => P(other(l, n))), raw: p, snap: null };
    } else if (tool === 'split') {
      const n = nodeNear(p, px(TAP));
      if (n) {
        save();
        if (!splitAt(n)) { undoS.pop(); warn = 'That node isn’t sitting along a line, so there’s nothing to split.'; }
      } else {
        const l = lineNear(p, px(TAP));
        if (l) {
          save();
          // At the spot pressed, or the crossing there if one is near.
          let q = D.nearestOn([segOf(l)], p, Infinity);
          for (const o of st.lines) {
            if (o === l) continue;
            const m = D.meet(...segOf(l), ...segOf(o));
            if (m) { const x = lerp(...segOf(l), m[0]); if (dist(x, p) < px(sn.nodes.g) && dist(x, p) < dist(q, p) + px(sn.nodes.g)) q = x; }
          }
          const ex = nodeNear(q, 1e-6);
          if (ex && (l.a === ex || l.b === ex)) { undoS.pop(); warn = 'That’s already the end of the line.'; }
          else splitWith(l, ex ?? newNode(q));
        }
      }
      changed();
      return;
    } else if (tool === 'delete') {
      const n = nodeNear(p, px(TAP));
      const l = n ? null : lineNear(p, px(TAP));
      if (n || l) { save(); if (!(n ? deleteNode(n) : deleteLine(l))) undoS.pop(); changed(); }
      return;
    }
    render();
  });
  svg.addEventListener('pointermove', (e) => {
    const p = toBlock(e);
    if (!ptrs.has(e.pointerId)) {
      // Hover: light up the suggestion under the pointer.
      const sg = st.phase < 3 ? suggestionAt(p) : null;
      const i = sg ? visibleSuggestions().indexOf(sg) : -1;
      if (i !== hot) { hot = i; render(); }
      return;
    }
    const prev = ptrs.get(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (!drag) return;
    if (drag.kind === 'pinch') {
      if (ptrs.size < 2) return;
      const [a, b] = [...ptrs.values()];
      const d = dist(a, b), mid = lerp(a, b, 0.5);
      panBy(mid[0] - drag.mid[0], mid[1] - drag.mid[1]);
      viewBox();
      zoomBy(d / drag.d, { clientX: mid[0], clientY: mid[1] });
      Object.assign(drag, { d, mid });
      return;
    }
    if (drag.kind === 'pan') { panBy(e.clientX - prev[0], e.clientY - prev[1]); render(); return; }
    if (drag.kind === 'paint') { if (paintPatch(p)) render(); return; }
    if (drag.kind === 'colour') { if (colourPatch(p)) render(); return; }
    if (drag.kind === 'picture') st.ref = { ...drag.ref, x: drag.ref.x + p[0] - drag.from[0], y: drag.ref.y + p[1] - drag.from[1] };
    else if (drag.kind === 'node') {
      const s = snapAt(p, { froms: drag.froms, skip: drag.skip });
      Object.assign(drag, { raw: p, snap: s });
      let q = s.p;
      if (drag.host) {
        // Attached along a line: it slides along it, until pulled well away.
        const a = P(drag.host.a), b = P(drag.host.b), ab = sub(b, a);
        if (Math.abs(crs(unit(ab), sub(p, a))) > px(40)) { drag.host = null; warn = 'Pulled off the line it sat on.'; }
        else q = lerp(a, b, clamp(dot(sub(q, a), ab) / dot(ab, ab), 0.01, 0.99));
      }
      st.nodes[drag.n] = constrain(drag.n, q);
      for (const r of drag.riders) st.nodes[r.id] = lerp(P(r.a), P(r.b), r.t);
    } else if (drag.kind === 'line') {
      const s = snapAt(p, { froms: [drag.a] });
      Object.assign(drag, { b: s.p, raw: p, snap: s });
    }
    render();
  });
  const lift = (e) => {
    ptrs.delete(e.pointerId);
    if (drag?.kind === 'pinch') { if (!ptrs.size) drag = null; return; }
    const d = drag;
    drag = null;
    if (d?.kind === 'line' && dist(d.a, d.b) > px(6)) {
      let [a, b] = [d.a, d.b];
      if (st.phase === 2 && sn.detail.mode === 'fit') {
        const [fa, fb] = fitToEdge(a, b);
        // Ends that were on something stay on the lines the fitted line reaches.
        const ext = D.extend(st.lines.map(segOf), fa, fb);
        const pick = (orig, fitEnd, snapKind) => {
          if (!snapKind || !ext) return fitEnd;
          const e2 = dist(ext[0], fitEnd) < dist(ext[1], fitEnd) ? ext[0] : ext[1];
          return dist(e2, orig) < px(40) ? e2 : fitEnd;
        };
        [a, b] = [pick(a, fa, d.aSnap?.kind), pick(b, fb, d.snap?.kind)];
      }
      if (sn.extend) [a, b] = extendEnds(a, b);
      save();
      addSeam(a, b, st.phase);
    } else if (d?.kind === 'node') {
      const q = P(d.n);
      const t = nodeNear(q, 1e-6, d.n);
      if (t) mergeInto(d.n, t);
    }
    if (d && !['pan', 'paint', 'colour'].includes(d.kind)) changed();
    else render();
  };
  svg.addEventListener('pointerup', lift);
  svg.addEventListener('pointercancel', lift);
  svg.addEventListener('pointerleave', () => { if (hot >= 0 && !drag) { hot = -1; render(); } });

  // ---------- Drawing ----------
  function suggestionList(boxId, list, describe) {
    const box = $(boxId);
    // Rebuilt only when the list changes, so hovering a button (which redraws) keeps it in place.
    if (box._list === list && box._empty === describe(null)) return;
    box._list = list;
    box._empty = describe(null);
    box.innerHTML = '';
    if (!list.length) { box.append(Object.assign(document.createElement('div'), { className: 'hint', textContent: describe(null) })); return; }
    list.forEach((s, i) => {
      const b = document.createElement('button');
      if (s.color) { const c = document.createElement('span'); c.className = 'chip'; c.style.background = `rgb(${s.color.map(Math.round).join(',')})`; b.append(c); }
      b.append(`${i + 1}. ${describe(s)}`);
      b.onclick = () => { save(); addSeam(s.seg[0], s.seg[1], st.phase); changed(); };
      b.onmouseenter = () => { hot = i; render(); };
      b.onmouseleave = () => { hot = -1; render(); };
      box.append(b);
    });
  }
  function render() {
    $('side').dataset.phase = st.phase;
    [0, 1, 2, 3, 4].forEach((n) => press(`ph${n}`, st.phase === n));
    press('showImg', st.view.showImg !== false); press('below', !!st.view.below); press('pShow', sn.pic.show); press('extend', sn.extend); press('cOn', sn.carve.on); press('erase', sel.erase);
    $('imgOp').value = Math.round(st.view.imgOpacity * 100);
    $('imgOpO').textContent = `${Math.round(st.view.imgOpacity * 100)}%`;
    $('w').value = st.size[0]; $('h').value = st.size[1];
    if (st.ref) { $('scale').value = st.ref.scale ?? 100; $('scaleOut').textContent = `${Math.round(st.ref.scale ?? 100)}%`; }
    ['mHough', 'mFit', 'mOutline'].forEach((id) => ($(id).style.display = id === { hough: 'mHough', fit: 'mFit', outline: 'mOutline' }[sn.detail.mode] ? '' : 'none'));
    viewBox();
    SNAPS.forEach((s) => s.show?.());

    const patches = facesNow();
    const block = { id: 'custom', size: st.size, patches };
    cur = { patches, block };
    const [w, h] = st.size;
    const sw = Math.max(w, h) / 300 / zoom.k;
    svg.innerHTML = '';
    const add = (tag, attrs, parent = svg) => { const e2 = document.createElementNS(NS, tag); Object.entries({ 'pointer-events': 'none', ...attrs }).forEach(([k, v]) => e2.setAttribute(k, v)); parent.appendChild(e2); return e2; };
    const line = (a, b, stroke, width, extra = {}) => add('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke, 'stroke-width': width, 'stroke-linecap': 'round', ...extra });
    const pts = (poly) => poly.map((q) => q.join(',')).join(' ');
    const label = (p, t, fill, size, extra = {}) => { const e2 = add('text', { x: p[0], y: p[1], 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': size, 'font-weight': 700, fill, stroke: '#fff', 'stroke-width': size / 6, 'paint-order': 'stroke', ...extra }); e2.textContent = t; return e2; };
    /**
     * Label size: `screen` px on screen at any zoom, but no bigger than fits its patch (so small
     * patches get small labels, readable once zoomed in).
     */
    const fit = (poly, text, screen) => {
      const side = Math.sqrt(Math.abs(area(poly)));
      return Math.max(px(5), Math.min(px(screen), side * 0.55, side / (0.62 * Math.max(1, text.length))));
    };
    const live = $('live');
    live.textContent = '';
    live.style.display = 'none';
    const say = (t, color) => { live.style.display = 'block'; live.append(Object.assign(document.createElement('div'), { textContent: t, style: `color:${color}` })); };

    // Phase 3: marks and suggestion.
    let secOf = new Map(), labels = new Map(), ghost = false, rep = null, sections = [];
    if (st.phase === 3) {
      const byKey = new Map(patches.map((p) => [p.key, p]));
      for (const k of Object.keys(st.marks)) if (!byKey.has(k)) delete st.marks[k];
      const marks = Object.entries(st.marks);
      // Peeking with nothing to show keeps the labels (the status says why there's none).
      if (peek && !suggest(block)) { peek = false; warn = gaveUp ? `No suggestion: this approach gave up on ${patches.length} patches. Try “Grow sections from a patch” in the Suggestion list.` : 'No suggestion: this approach finds no way to sew this design. Try “Grow sections from a patch” in the Suggestion list.'; }
      if (marks.length && !peek) {
        const by = new Map();
        for (const [k, m] of marks) { if (!by.has(m.s)) by.set(m.s, []); by.get(m.s).push({ id: byKey.get(k).id, n: m.n }); secOf.set(byKey.get(k).id, m.s); labels.set(byKey.get(k).id, `${LET[m.s]}${m.n ?? ''}`); }
        const letters = [...by.keys()].sort((a, b) => a - b);
        // Painted patches (no number) are checked in a sewing order found for the section.
        const ix = F.index(block);
        const painted = [];
        sections = letters.map((s) => {
          const list = by.get(s).sort((a, b) => (a.n ?? 1e9) - (b.n ?? 1e9));
          const ids = list.map((x) => x.id);
          const count = list.filter((x) => x.n === null).length;
          if (!count) { painted.push(null); return ids; }
          // Checked once per drawing and set of patches (painting redraws on every patch).
          const ck = `${geomVer}|${ids.slice().sort().join(',')}`;
          if (!orderCache.has(ck)) {
            let order = null, slow = false;
            try { order = F.findOrder(ix, ids, Date.now() + 300); } catch { slow = true; }
            if (orderCache.size > 200) orderCache.clear();
            orderCache.set(ck, { order, slow });
          }
          const { order, slow } = orderCache.get(ck);
          painted.push({ count, order, slow, ids });
          return order ?? ids;
        });
        rep = { ...F.report(block, sections), letters, painted };
      } else {
        const sg = suggest(block);
        if (sg) { ghost = true; sg.forEach((ids, s) => ids.forEach((id, i) => { secOf.set(id, s); labels.set(id, `${LET[s]}${i + 1}`); })); }
      }
    }
    const pic = img && st.ref && st.view.showImg !== false
      ? () => add('image', { href: img, x: st.ref.x, y: st.ref.y, width: st.ref.w, height: st.ref.h, opacity: st.view.imgOpacity, preserveAspectRatio: 'none' })
      : () => {};
    if (st.view.below) pic();
    for (const p of patches) {
      const s = secOf.get(p.id);
      const fill = st.phase === 4 ? st.colors[p.key] ?? '#ffffff' : st.phase === 3 ? (s === undefined ? '#fff' : F.SECTION_TINTS[s % F.SECTION_TINTS.length]) : p.color;
      add('polygon', { points: pts(p.poly), fill, 'fill-opacity': st.phase === 4 ? 1 : st.view.below ? 0.45 : ghost ? 0.6 : 1 });
    }
    if (!st.view.below) pic();
    if (sn.pic.show && edgeURL && st.ref && st.phase < 3) add('image', { href: edgeURL, x: st.ref.x, y: st.ref.y, width: st.ref.w, height: st.ref.h, preserveAspectRatio: 'none' });
    if (sn.grid.on && st.phase < 3 && (w / sn.gridIn + 1) * (h / sn.gridIn + 1) <= 4000)
      for (let x = 0; x <= w + 1e-9; x += sn.gridIn) for (let y = 0; y <= h + 1e-9; y += sn.gridIn) add('circle', { cx: x, cy: y, r: sw * 0.9, fill: '#616161', opacity: 0.6 });

    // Suggestions.
    let carve = null;
    if (st.phase === 1) {
      carve = sn.carve.on && !drag ? carveSuggestions(patches) : sn.carve.on ? carveCache : null;
      if (carve) {
        for (const p of patches) if (carve.done.has(p.key)) label(p.m, '✓', '#2e7d32', fit(p.poly, '✓', 20));
        carve.list.forEach((c, i) => {
          if (i === hot && c.piece) add('polygon', { points: pts(c.piece), fill: '#ffeb3b', 'fill-opacity': 0.45, stroke: '#f9a825', 'stroke-width': sw * 2 });
          line(c.seg[0], c.seg[1], i === hot ? '#f57f17' : '#ff6f00', sw * (i === hot ? 4 : 2.5), { 'stroke-dasharray': `${sw * 6} ${sw * 4}` });
          label(lerp(c.seg[0], c.seg[1], 0.5), String(i + 1), '#e65100', px(15));
        });
      }
      suggestionList('carveList', carve ? carve.list : [], (s) => (s ? `cuts off ${Math.round(s.frac * 100)}% of its patch (${(s.area).toFixed(1)} sq in)` : !hasPic() ? 'Add a picture to get suggestions.' : !sn.carve.on ? 'Suggestions are off.' : 'No more single-colour areas to cut off at these settings.'));
    }
    if (st.phase === 2 && sn.detail.mode === 'hough') {
      const list = drag ? detailCache.list : detailSuggestions();
      list.forEach((c, i) => {
        line(c.seg[0], c.seg[1], i === hot ? '#00695c' : '#00897b', sw * (i === hot ? 4 : 2.5), { 'stroke-dasharray': `${sw * 6} ${sw * 4}` });
        label(lerp(c.seg[0], c.seg[1], 0.5), String(i + 1), '#00695c', px(15));
      });
      suggestionList('detailList', list, (s) => (s ? `picture edge ${Math.round(s.len)} px long` : !hasPic() ? 'Add a picture to get suggestions.' : 'No straight picture edges left at this edge strength.'));
    }

    // Lines and nodes.
    const COL = st.phase >= 3 ? ['#111', '#111', '#111'] : ['#111', '#0d47a1', '#00897b'];
    for (const l of st.lines) { const [a, b] = segOf(l); line(a, b, COL[l.ph] ?? '#111', sw * (l.out ? 3 : 2)); }
    if (st.phase === 1 || st.phase === 2) {
      for (const [id, q] of Object.entries(st.nodes)) {
        const deg = attached(id).length, on = hostsOf(id).length > 0;
        if (isCorner(id)) { add('rect', { x: q[0] - sw * 2.5, y: q[1] - sw * 2.5, width: sw * 5, height: sw * 5, fill: '#111' }); continue; }
        // Split (white), sitting along a line unsplit (blue diamond), loose end (orange), lone (grey).
        if (on) add('rect', { x: q[0] - sw * 3, y: q[1] - sw * 3, width: sw * 6, height: sw * 6, fill: '#64b5f6', stroke: '#0d47a1', 'stroke-width': sw, transform: `rotate(45 ${q[0]} ${q[1]})` });
        else add('circle', { cx: q[0], cy: q[1], r: sw * (deg === 1 ? 4 : 3), fill: deg === 1 ? '#ff9800' : deg === 0 ? '#bdbdbd' : '#fff', stroke: '#111', 'stroke-width': sw });
      }
    }

    // What's being drawn or moved: guides, the snap, gravity rings.
    if (drag && (drag.kind === 'line' || drag.kind === 'node')) {
      const s = drag.snap;
      if (drag.kind === 'line') {
        // Where it will run on to, faint, then the part drawn.
        if (sn.extend && dist(drag.a, drag.b) > px(6)) { const [ea, eb] = extendEnds(drag.a, drag.b); line(ea, eb, '#1976d2', sw * 2, { 'stroke-opacity': 0.45 }); }
        line(drag.a, drag.b, '#1976d2', sw * 3, { 'stroke-dasharray': `${sw * 6} ${sw * 4}` });
      }
      if (s) {
        for (const g of s.guides) {
          if (g.seg) { line(g.seg[0], g.seg[1], KIND_COLOR(g.kind), sw * 4, { 'stroke-opacity': 0.5 }); continue; }
          const t = dot(sub(s.p, g.a), g.d), L = Math.max(w, h) * 0.08 * Math.sign(t || 1);
          line(g.a, [g.a[0] + g.d[0] * (t + L), g.a[1] + g.d[1] * (t + L)], KIND_COLOR(g.kind), sw * 1.5, { 'stroke-dasharray': `${sw * 3} ${sw * 3}` });
        }
        if (s.kind) { add('circle', { cx: s.p[0], cy: s.p[1], r: sw * 5, fill: 'none', stroke: KIND_COLOR(s.kind), 'stroke-width': sw * 2 }); say(`Snapped: ${s.kind}`, KIND_COLOR(s.kind)); }
      }
      if (sn.rings && drag.raw) for (const x of SNAPS) if (x.unit === 'px' && sn[x.k].on) add('circle', { cx: drag.raw[0], cy: drag.raw[1], r: px(sn[x.k].g), fill: 'none', stroke: x.color, 'stroke-width': sw, 'stroke-dasharray': `${sw * 3} ${sw * 3}` });
      const lineLen = drag.kind === 'line' ? dist(drag.a, drag.b) : 0;
      if (lineLen > 0) say(`${lineLen.toFixed(2)} in at ${((((-Math.atan2(drag.b[1] - drag.a[1], drag.b[0] - drag.a[0]) * 180) / Math.PI) + 360) % 180).toFixed(1)}°`, '#333');
    }

    // Phase 4: section labels over the colours (if wanted), the palette, and patches with no colour.
    if (st.phase === 4) {
      const byKey = new Map(patches.map((p) => [p.key, p]));
      for (const k of Object.keys(st.colors)) if (!byKey.has(k)) delete st.colors[k];
      if (sn.colour.labels)
        for (const [k, m] of Object.entries(st.marks)) {
          const p = byKey.get(k);
          if (!p) continue;
          const t = `${LET[m.s]}${m.n ?? ''}`;
          label(p.m, t, F.SECTION_INKS[m.s % F.SECTION_INKS.length], fit(p.poly, t, 22));
        }
      palettePanel();
      press('cLabels', sn.colour.labels);
      $('kCount').value = sn.colour.k;
      $('kCountO').textContent = sn.colour.k;
    }
    // Phase 3 labels and problems.
    if (st.phase === 3) {
      const bad = new Set();
      if (rep) rep.each.forEach((e, i) => { const pp = rep.painted[i]; if (pp && !pp.order) { if (!pp.slow) pp.ids.forEach((id) => bad.add(id)); return; } e.steps.forEach((s2) => { if (!s2.ok) bad.add(s2.id); }); });
      for (const p of patches) {
        if (bad.has(p.id)) add('polygon', { points: pts(p.poly), fill: 'none', stroke: '#d32f2f', 'stroke-width': sw * 5, 'stroke-linejoin': 'round' });
        const t = labels.get(p.id);
        const s = secOf.get(p.id);
        if (t) label(p.m, t, F.SECTION_INKS[s % F.SECTION_INKS.length], fit(p.poly, t, 26), ghost ? { 'fill-opacity': 0.55, 'font-style': 'italic' } : {});
      }
      // Chips.
      const maxS = Math.max(2, ...Object.values(st.marks).map((m) => m.s + 2), sel.s + 1);
      const sc = $('secChips');
      sc.innerHTML = '';
      for (let s = 0; s < Math.min(26, maxS); s++) {
        const b = document.createElement('button');
        b.textContent = LET[s];
        const on = s === sel.s && !sel.erase;
        if (!on) b.style.color = F.SECTION_INKS[s % F.SECTION_INKS.length];
        b.setAttribute('aria-pressed', String(on));
        b.onclick = () => { selectSection(s); render(); };
        sc.append(b);
      }
      const nc = $('numChips');
      nc.innerHTML = '';
      const used = usedIn(sel.s);
      const painting = sel.n === null && !sel.erase;
      const no = document.createElement('button');
      no.textContent = '⛔';
      no.title = 'No number: drag to paint the section onto patches';
      no.setAttribute('aria-pressed', String(painting));
      no.onclick = () => { sel.n = null; sel.erase = false; render(); };
      nc.append(no);
      press('brush', painting);
      press('sPeek', peek);
      for (let n = 1; n <= Math.max(patches.length, sel.n ?? 0); n++) {
        const b = document.createElement('button');
        b.textContent = `${LET[sel.s]}${n}`;
        if (used.has(n)) b.className = 'used';
        b.setAttribute('aria-pressed', String(n === sel.n && !sel.erase));
        b.onclick = () => { sel.n = n; sel.erase = false; render(); };
        nc.append(b);
      }
    }

    // Status.
    const s = $('status');
    s.className = 'status';
    const out = [];
    const nLines = st.lines.filter((l) => !l.out).length;
    const loose = Object.keys(st.nodes).filter((id) => attached(id).length === 1 && !hostsOf(id).length).length;
    if (st.phase === 0) {
      out.push(img ? `${st.src ? st.src.name : 'Picture'} placed${st.ref ? ` at ${st.ref.w.toFixed(1)} × ${st.ref.h.toFixed(1)} in` : ''}. Drag it to move it; Picture size scales it.` : 'No picture yet. It’s optional: go on to 2. Carve to draw without one.');
      if (st.lines.some((l) => !l.out)) out.push(`${nLines} line${nLines === 1 ? '' : 's'} drawn so far (shown).`);
    } else if (st.phase < 3) {
      out.push(`${patches.length} patch${patches.length === 1 ? '' : 'es'}, ${nLines} line${nLines === 1 ? '' : 's'}${loose ? `, <span class="warn">${loose} loose end${loose > 1 ? 's' : ''} (orange)</span>` : ''}.`);
      if (st.phase === 1 && carve) out.push(`${carve.done.size} of ${patches.length} patches are one colour (✓).`);
      if (patches.length > 1 && !drag) {
        if (statusCache.key !== geomVer) statusCache = { key: geomVer, a: H.analyze(block, patches.map((p) => p.id)) };
        const a = statusCache.a;
        const bad = D.badJunctions(st.lines.map(segOf), (q) => q[0] > 1e-6 && q[0] < w - 1e-6 && q[1] > 1e-6 && q[1] < h - 1e-6);
        out.push(a.ok ? `✓ Sews as one section (${a.countText}).` : `Needs sections (${a.why === 'overlap' ? 'seams overlap' : 'seams form a cycle'}): phase 4 (Sections) suggests them.`);
        if (bad.length) out.push(`<span class="warn">${bad.length} crossing${bad.length > 1 ? 's or Y junctions' : ' or Y junction'}: seams must end in a T.</span>`);
        s.classList.add(a.ok && !loose ? 'ok' : 'warnish');
      }
    } else if (st.phase === 4) {
      // Per colour: patches and area (finished, before seam allowances) for fabric.
      const by = new Map();
      let done = 0;
      for (const p of patches) {
        const c = st.colors[p.key];
        if (!c) continue;
        done++;
        if (!by.has(c)) by.set(c, { n: 0, a: 0 });
        const e2 = by.get(c);
        e2.n++;
        e2.a += Math.abs(area(p.poly));
      }
      out.push(`${done} of ${patches.length} patches coloured.`);
      for (const [c, e2] of [...by].sort((a, b) => b[1].a - a[1].a))
        out.push(`<span class="dot" style="background:${c}"></span> ${e2.n} patch${e2.n === 1 ? '' : 'es'}, ${e2.a.toFixed(1)} sq in`);
      if (by.size) out.push('<span class="hint">Areas are finished size, before seam allowances.</span>');
      s.classList.add(done === patches.length && patches.length ? 'ok' : 'warnish');
    } else if (ghost) {
      out.push(`Suggestion (${$('approach').selectedOptions[0].textContent}): ${suggestCache.list.length} section${suggestCache.list.length > 1 ? 's' : ''}. ${peek ? 'Your labels are hidden while it shows: Use this suggestion replaces them, Show suggestion goes back to them.' : 'Use it, or label patches yourself.'}`);
      const r2 = F.report(block, suggestCache.list);
      out.push(r2.ok ? `✓ It sews. ${F.joinText(r2.tree)}` : '<span class="warn">Its sections don’t all sew or join along straight lines (red).</span>');
      s.classList.add(r2.ok ? 'ok' : 'warnish');
    } else if (!rep) {
      out.push(suggestCache.list === null && patches.length > 1 && gaveUp ? `Straight-cut sectioning gave up after 1.5 s: ${patches.length} patches is too many for it to search. Try “Grow sections from a patch” in the Suggestion list, or label patches yourself.` : suggestCache.list === null && patches.length > 1 ? 'This approach finds no way to sew it: some patch can only be reached by a set-in seam. Add lines in 3. Detail to split it, try another approach, or label patches yourself.' : 'Label patches with sections and numbers.');
    } else {
      const unl = patches.length - sections.flat().length;
      if (unl) out.push(`<span class="warn">${unl} patch${unl > 1 ? 'es' : ''} without a label.</span>`);
      rep.each.forEach((e, i) => {
        const L = LET[rep.letters[i]];
        const pp = rep.painted[i];
        if (pp) {
          out.push(`${L}: ${sections[i].length} patch${sections[i].length > 1 ? 'es' : ''}, ${pp.count} painted without a number: ${pp.order ? 'it sews in some order (Number painted sections)' : pp.slow ? 'too big to check quickly' : '<span class="warn">no sewing order works for it (red)</span>'}.`);
          return;
        }
        const nums = sections[i].map((id) => Number(labels.get(id).slice(L.length)));
        const skip = nums.some((n, k) => n !== k + 1);
        const badStep = e.steps.find((x) => !x.ok);
        out.push(`${L}: ${sections[i].length} patch${sections[i].length > 1 ? 'es' : ''}${badStep ? `, <span class="warn">${labels.get(badStep.id)} can’t be sewn on next (red)</span>` : ', sews in order'}${skip ? ', numbers skip' : ''}.`);
      });
      const gaps = rep.letters.some((l, i) => l !== i);
      if (rep.each.every((e, i) => e.ok || (rep.painted[i] && rep.painted[i].slow))) out.push(rep.tree === null ? '<span class="warn">The sections don’t join two at a time along straight lines.</span>' : gaps ? 'Sections join.' : `✓ ${F.joinText(rep.tree)}`);
      s.classList.add(rep.ok && !unl ? 'ok' : 'warnish');
    }
    if (warn) out.push(`<span class="warn">${warn}</span>`);
    s.innerHTML = out.join('<br>');
    // A way straight to the approach that always has an answer, when another had none.
    if (st.phase === 3 && approach !== 'grow' && /Grow sections from a patch/.test(s.textContent)) {
      const b = document.createElement('button');
      b.textContent = 'Switch to Grow sections';
      b.style.marginTop = '6px';
      b.onclick = () => { $('approach').value = approach = 'grow'; alt = 0; peek = true; warn = ''; render(); };
      s.append(document.createElement('br'), b);
    }
    keep();
  }
  let statusCache = { key: -1, a: null };
  const orderCache = new Map();
  function keep() {
    try {
      localStorage.setItem('fpp.i', JSON.stringify(st));
      if (img) localStorage.setItem('fpp.i.img', img);
      else localStorage.removeItem('fpp.i.img');
    } catch {
      $('imgInfo').textContent = 'This browser can’t keep a picture that big: pick a smaller Keep up to and use it again.';
    }
  }

  setTool('line');
  snapPanel();
  sliders();
  snapSum();
  info();
  loadSampler();
  render();
})();
