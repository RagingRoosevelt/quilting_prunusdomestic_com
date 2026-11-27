// Shared code for the spanning blocks prototypes (0.10.0, spec 057). Not app code: plain
// JavaScript, no build, nothing fetched.
//
// The rule (owner, 2026-11-26): a block can cover several spaces when together they make the
// space's own shape scaled up by a whole number k ("kU"): a 2 × 2 or 3 × 3 square of squares, a
// bigger 2:1 rectangle of 2:1 rectangles, a triangle of 4 or 9 triangles, a diamond of 2 × 2
// diamonds. Hexagons can't join into a bigger hexagon, so they stay 1U.
//
// Every layout gives its spaces ("cells") a frame: a corner `o` and two edge vectors `u`, `v`.
// A kU span from a cell scales that frame by k from `o`; the cells whose middles fall inside it
// are the ones it covers, and it's a real span when they are exactly k² cells.
(function () {
  const SQ3 = Math.sqrt(3);
  const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
  const mul = (p, k) => [p[0] * k, p[1] * k];
  const at = (f, [x, y]) => [f.o[0] + x * f.u[0] + y * f.v[0], f.o[1] + x * f.u[1] + y * f.v[1]];
  const centroid = (poly) => mul(poly.reduce(add, [0, 0]), 1 / poly.length);
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  /** Inside a convex polygon (either winding), edges included. */
  function inside(poly, p) {
    let pos = false;
    let neg = false;
    for (let i = 0; i < poly.length; i++) {
      const c = cross(poly[i], poly[(i + 1) % poly.length], p);
      if (c > 1e-6) pos = true;
      if (c < -1e-6) neg = true;
      if (pos && neg) return false;
    }
    return true;
  }
  const scale = (f, k) => ({ o: f.o, u: mul(f.u, k), v: mul(f.v, k) });

  // Each space's outline in its frame.
  const UNIT = {
    square: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    rect: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    diamond: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    tri: [
      [0, 0],
      [1, 0],
      [0, 1],
    ],
  };
  // A hexagon's frame: o its middle, u and v its radius along x and y.
  UNIT.hex = [0, 1, 2, 3, 4, 5].map((i) => [Math.cos((Math.PI / 3) * i), Math.sin((Math.PI / 3) * i)]);

  function cell(id, shape, frame) {
    const poly = UNIT[shape].map((p) => at(frame, p));
    return { id, frame, poly, mid: centroid(poly) };
  }

  // ---- Layouts ---------------------------------------------------------------------------------
  // Each: { id, name, shape, cells, bounds, background?, sashing?, spanFrame?(cell, k), note? }.

  function straight(id, name, { cols, rows, w, h, sash = 0 }) {
    const pw = w + sash;
    const ph = h + sash;
    const cells = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++)
        cells.push(
          cell(`${c},${r}`, w === h ? 'square' : 'rect', {
            o: [sash + c * pw, sash + r * ph],
            u: [w, 0],
            v: [0, h],
          }),
        );
    const W = sash + cols * pw;
    const H = sash + rows * ph;
    const L = {
      id,
      name,
      shape: w === h ? 'square' : 'rect',
      cells,
      bounds: [0, 0, W, H],
      background: sash ? '#3b4a5e' : '#d8d0bd',
    };
    if (sash) {
      // Sashing between blocks, cornerstones where it crosses; a span covers what's inside it.
      L.sashing = [];
      for (let r = 0; r <= rows; r++)
        for (let c = 0; c <= cols; c++)
          L.sashing.push({
            poly: [
              [c * pw, r * ph],
              [c * pw + sash, r * ph],
              [c * pw + sash, r * ph + sash],
              [c * pw, r * ph + sash],
            ],
            fill: '#d9a42b',
          });
      const kx = (k) => (k * pw - sash) / w;
      const ky = (k) => (k * ph - sash) / h;
      L.spanFrame = (c, k) => ({ o: c.frame.o, u: mul(c.frame.u, kx(k)), v: mul(c.frame.v, ky(k)) });
    }
    return L;
  }

  function onPoint({ cols, rows, s }) {
    const d = s * Math.SQRT2;
    const W = cols * d;
    const H = rows * d;
    const u = [d / 2, d / 2];
    const v = [-d / 2, d / 2];
    const cells = [];
    for (let i = -rows - cols; i <= rows + cols; i++)
      for (let j = -rows - cols; j <= rows + cols; j++) {
        const o = [d / 2 + (i - j) * (d / 2), (i + j) * (d / 2)];
        const c = cell(`${i},${j}`, 'square', { o, u, v });
        if (c.poly.every(([x, y]) => x > -1e-6 && x < W + 1e-6 && y > -1e-6 && y < H + 1e-6))
          cells.push(c);
      }
    return {
      id: 'on-point',
      name: 'On point',
      shape: 'square',
      cells,
      bounds: [0, 0, W, H],
      background: '#3b4a5e',
      note: 'The dark edges are setting triangles: not block spaces, so spans stay inside them.',
    };
  }

  function triangles({ cols, rows, s }) {
    const h = (s * SQ3) / 2;
    const W = cols * s;
    const H = rows * h;
    const e1 = [s, 0];
    const e2 = [s / 2, -h];
    const P = (a, b) => add([0, H], add(mul(e1, a), mul(e2, b)));
    const cells = [];
    const ok = (c) => c.poly.every(([x, y]) => x > -1e-6 && x < W + 1e-6 && y > -1e-6 && y < H + 1e-6);
    for (let b = 0; b < rows; b++)
      for (let a = -rows; a <= cols; a++) {
        const up = cell(`u${a},${b}`, 'tri', { o: P(a, b), u: e1, v: e2 });
        if (ok(up)) cells.push(up);
        // Pointing down: its top edge as the base, its bottom corner as the apex.
        const dn = cell(`d${a},${b}`, 'tri', { o: P(a, b + 1), u: e1, v: sub(e1, e2) });
        if (ok(dn)) cells.push(dn);
      }
    return {
      id: 'triangles',
      name: 'Triangles',
      shape: 'tri',
      cells,
      bounds: [0, 0, W, H],
      background: '#d8d0bd',
      note: 'Spans are triangles of 4, 9 or 16 triangles, pointing up or down.',
    };
  }

  function diamonds({ cols, rows, s }) {
    const h = (s * SQ3) / 2;
    const e1 = [s, 0];
    const e2 = [s / 2, h];
    const cells = [];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++)
        cells.push(cell(`${i},${j}`, 'diamond', { o: add(mul(e1, i), mul(e2, j)), u: e1, v: e2 }));
    return {
      id: 'diamonds',
      name: 'Diamonds (60°)',
      shape: 'diamond',
      cells,
      bounds: [0, 0, cols * s + rows * (s / 2), rows * h],
      background: '#d8d0bd',
      note: 'Spans are diamonds of 2 × 2 or 3 × 3 diamonds. (The app’s Diamond Point trims the edges straight; here the quilt is left a parallelogram.)',
    };
  }

  function hexagons({ cols, rows, r }) {
    const cells = [];
    const dx = 1.5 * r;
    const dy = SQ3 * r;
    for (let c = 0; c < cols; c++)
      for (let q = 0; q < rows; q++) {
        const o = [r + c * dx, (SQ3 / 2) * r + q * dy + (c % 2 ? dy / 2 : 0)];
        cells.push(cell(`${c},${q}`, 'hex', { o, u: [r, 0], v: [0, r] }));
      }
    return {
      id: 'hexagons',
      name: 'Hexagons',
      shape: 'hex',
      cells,
      bounds: [0, 0, r * 2 + (cols - 1) * dx, rows * dy + dy / 2],
      background: '#d8d0bd',
      note: 'Hexagons can’t join into a bigger hexagon, so every block here is 1U.',
    };
  }

  const LAYOUTS = [
    () => straight('straight', 'Straight set', { cols: 6, rows: 6, w: 60, h: 60 }),
    () => straight('sashing', 'Straight set with sashing', { cols: 5, rows: 5, w: 60, h: 60, sash: 14 }),
    () => straight('rects', 'Rectangles (2:1 blocks)', { cols: 4, rows: 8, w: 90, h: 45 }),
    () => onPoint({ cols: 4, rows: 4, s: 60 }),
    () => triangles({ cols: 7, rows: 6, s: 64 }),
    () => diamonds({ cols: 6, rows: 6, s: 56 }),
    () => hexagons({ cols: 7, rows: 6, r: 32 }),
  ];
  const layout = (id) => (LAYOUTS.find((f) => f().id === id) ?? LAYOUTS[0])();

  // ---- Spans -----------------------------------------------------------------------------------

  /** Every kU span of a layout: { key, k, anchor, frame, poly, cells (ids) }. */
  function spansOf(L, k) {
    L._spans ??= new Map();
    if (L._spans.has(k)) return L._spans.get(k);
    const out = [];
    if (L.shape === 'hex') {
      if (k === 1) for (const c of L.cells) out.push(span1(c));
    } else
      for (const c of L.cells) {
        const frame = k === 1 ? c.frame : (L.spanFrame?.(c, k) ?? scale(c.frame, k));
        const poly = UNIT[L.shape].map((p) => at(frame, p));
        const cells = L.cells.filter((x) => inside(poly, x.mid)).map((x) => x.id);
        if (cells.length === k * k) out.push({ key: [...cells].sort().join(' '), k, anchor: c.id, frame, poly, cells });
      }
    L._spans.set(k, out);
    return out;
  }
  const span1 = (c) => ({ key: c.id, k: 1, anchor: c.id, frame: c.frame, poly: c.poly, cells: [c.id] });
  /** The largest k with a span (8 at most). */
  function maxK(L) {
    let k = 1;
    while (k < 8 && spansOf(L, k + 1).length) k++;
    return k;
  }
  /** The span covering exactly these cells, if any. */
  function spanFor(L, ids) {
    const key = [...ids].sort().join(' ');
    const k = Math.round(Math.sqrt(ids.length));
    return k * k === ids.length ? spansOf(L, k).find((s) => s.key === key) : undefined;
  }
  const cellById = (L, id) => (L._byId ??= new Map(L.cells.map((c) => [c.id, c]))).get(id);
  const cellAt = (L, p) => L.cells.find((c) => inside(c.poly, p));
  /** The cell nearest p (for points on sashing or off the quilt). */
  function nearestCell(L, p) {
    let best = null;
    let bd = Infinity;
    for (const c of L.cells) {
      const d = Math.hypot(c.mid[0] - p[0], c.mid[1] - p[1]);
      if (d < bd) [best, bd] = [c, d];
    }
    return best;
  }

  // ---- Blocks ----------------------------------------------------------------------------------
  // Pieces in the space's frame (as UNIT), so a block drawn on a kU span is the same block bigger.

  const C = {
    navy: '#1f2f4d',
    cream: '#f3ead7',
    red: '#b8322f',
    gold: '#d9a42b',
    teal: '#2a7f7a',
    sage: '#8fa88a',
    rose: '#d77a8a',
    sky: '#86b3d8',
    plum: '#6b3f6e',
  };
  const sq = (x0, y0, x1, y1) => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const t = 1 / 3;
  function ohio() {
    const out = [];
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        const [x0, y0] = [c * t, r * t];
        if (r === 1 && c === 1) out.push({ poly: sq(x0, y0, x0 + t, y0 + t), fill: C.red });
        else if (r !== 1 && c !== 1) out.push({ poly: sq(x0, y0, x0 + t, y0 + t), fill: C.cream });
        else {
          // Quarter-square triangles (top, right, bottom, left): the two across the star's arm
          // are its points.
          const m = [x0 + t / 2, y0 + t / 2];
          const corners = sq(x0, y0, x0 + t, y0 + t);
          for (let i = 0; i < 4; i++) {
            const point = r === 1 ? i % 2 === 0 : i % 2 === 1;
            out.push({ poly: [corners[i], corners[(i + 1) % 4], m], fill: point ? C.navy : C.cream });
          }
        }
      }
    return out;
  }
  const BLOCKS = [
    { id: 'ohio', name: 'Ohio Star', shape: 'square', pieces: ohio() },
    {
      id: 'nine',
      name: 'Nine Patch',
      shape: 'square',
      pieces: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({
        poly: sq((i % 3) * t, Math.floor(i / 3) * t, (i % 3) * t + t, Math.floor(i / 3) * t + t),
        fill: i % 2 ? C.cream : C.teal,
      })),
    },
    {
      id: 'medallion',
      name: 'Medallion',
      shape: 'square',
      pieces: [
        { poly: sq(0, 0, 1, 1), fill: C.navy },
        {
          poly: [
            [0.5, 0],
            [1, 0.5],
            [0.5, 1],
            [0, 0.5],
          ],
          fill: C.gold,
        },
        { poly: sq(0.25, 0.25, 0.75, 0.75), fill: C.cream },
        {
          poly: [
            [0.5, 0.25],
            [0.75, 0.5],
            [0.5, 0.75],
            [0.25, 0.5],
          ],
          fill: C.red,
        },
        { poly: sq(0.42, 0.42, 0.58, 0.58), fill: C.gold },
      ],
    },
    {
      id: 'pinwheel',
      name: 'Pinwheel',
      shape: 'square',
      pieces: [
        { poly: [[0, 0], [0.5, 0], [0.5, 0.5]], fill: C.plum },
        { poly: [[0, 0], [0.5, 0.5], [0, 0.5]], fill: C.cream },
        { poly: [[0.5, 0], [1, 0], [0.5, 0.5]], fill: C.cream },
        { poly: [[1, 0], [1, 0.5], [0.5, 0.5]], fill: C.plum },
        { poly: [[1, 0.5], [1, 1], [0.5, 0.5]], fill: C.cream },
        { poly: [[1, 1], [0.5, 1], [0.5, 0.5]], fill: C.plum },
        { poly: [[0.5, 1], [0, 1], [0.5, 0.5]], fill: C.cream },
        { poly: [[0, 1], [0, 0.5], [0.5, 0.5]], fill: C.plum },
      ],
    },
    { id: 'plain-sq', name: 'Plain', shape: 'square', pieces: [{ poly: UNIT.square, fill: C.sage }] },
    {
      id: 'geese',
      name: 'Flying Geese',
      shape: 'rect',
      pieces: [
        { poly: [[0, 1], [1, 1], [0.5, 0]], fill: C.red },
        { poly: [[0, 0], [0.5, 0], [0, 1]], fill: C.cream },
        { poly: [[0.5, 0], [1, 0], [1, 1]], fill: C.cream },
      ],
    },
    {
      id: 'rail',
      name: 'Rail Fence',
      shape: 'rect',
      pieces: [
        { poly: sq(0, 0, 1, t), fill: C.navy },
        { poly: sq(0, t, 1, 2 * t), fill: C.sky },
        { poly: sq(0, 2 * t, 1, 1), fill: C.cream },
      ],
    },
    { id: 'plain-rect', name: 'Plain', shape: 'rect', pieces: [{ poly: UNIT.rect, fill: C.sage }] },
    {
      id: 'trinity',
      name: 'Trinity',
      shape: 'tri',
      pieces: [
        { poly: [[0, 0], [0.5, 0], [0, 0.5]], fill: C.teal },
        { poly: [[0.5, 0], [1, 0], [0.5, 0.5]], fill: C.teal },
        { poly: [[0, 0.5], [0.5, 0.5], [0, 1]], fill: C.teal },
        { poly: [[0.5, 0], [0.5, 0.5], [0, 0.5]], fill: C.gold },
      ],
    },
    {
      id: 'tri-pinwheel',
      name: 'Tri Pinwheel',
      shape: 'tri',
      pieces: [
        { poly: [[0, 0], [1, 0], [t, t]], fill: C.rose },
        { poly: [[1, 0], [0, 1], [t, t]], fill: C.cream },
        { poly: [[0, 1], [0, 0], [t, t]], fill: C.plum },
      ],
    },
    { id: 'plain-tri', name: 'Plain', shape: 'tri', pieces: [{ poly: UNIT.tri, fill: C.sage }] },
    {
      id: 'diamond-in',
      name: 'Diamond in a Diamond',
      shape: 'diamond',
      pieces: [
        { poly: UNIT.diamond, fill: C.navy },
        { poly: sq(0.25, 0.25, 0.75, 0.75), fill: C.gold },
      ],
    },
    {
      id: 'striped',
      name: 'Striped',
      shape: 'diamond',
      pieces: [
        { poly: sq(0, 0, t, 1), fill: C.red },
        { poly: sq(t, 0, 2 * t, 1), fill: C.cream },
        { poly: sq(2 * t, 0, 1, 1), fill: C.teal },
      ],
    },
    { id: 'plain-diamond', name: 'Plain', shape: 'diamond', pieces: [{ poly: UNIT.diamond, fill: C.sage }] },
    {
      id: 'grandmother',
      name: 'Hexagon Flower',
      shape: 'hex',
      pieces: [
        { poly: UNIT.hex, fill: C.rose },
        { poly: UNIT.hex.map((p) => mul(p, 0.5)), fill: C.gold },
      ],
    },
    { id: 'plain-hex', name: 'Plain', shape: 'hex', pieces: [{ poly: UNIT.hex, fill: C.sage }] },
  ];
  // ---- Data blocks (as the app's spec 025) -----------------------------------------------------
  // A piece with `day` (0-based) takes that day's color: the day of the week or month the
  // placement shows (its `n`), from the app's sample year of daily highs and its temperature scale.

  const HIGH = (() => {
    // The app's sample series (model/data-samples.ts, seed 2027): the same draws, highs kept.
    let s = 2027;
    const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    const season = (d, peak) => Math.cos((2 * Math.PI * (d - peak)) / 365);
    const out = [];
    let drift = 0;
    for (let d = 0; d < 365; d++) {
      drift = drift * 0.7 + (r() - 0.5) * 8;
      out.push(Math.round(58 + 24 * season(d, 200) + drift));
      r(); // low
      if (r() < 0.3) r(); // mood
      if (r() >= 0.7) r(); // rain
    }
    return out;
  })();
  const TEMP_EDGES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const TEMP_COLORS = ['#1c2448', '#3068b0', '#96c4e8', '#60c4d0', '#b0dec4', '#489648', '#b4c83c', '#f8d848', '#ec8028', '#c4282c', '#8c2226'];
  const tempFill = (v) => TEMP_COLORS[TEMP_EDGES.filter((e) => v >= e).length];
  const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DATA = {
    week: { count: 52, label: (n) => `Wk ${n}`, day: (n, i) => (n - 1) * 7 + i },
    month: {
      count: 12,
      label: (n) => MONTHS[n - 1],
      day: (n, i) => (i < MONTH_DAYS[n - 1] ? MONTH_DAYS.slice(0, n - 1).reduce((a, b) => a + b, 0) + i : null),
    },
  };
  /** A data piece's color: its day's high, black for places past the month's days (as the app). */
  const dayFill = (kind, n, i) => {
    const d = DATA[kind].day(n, i);
    return d === null ? '#18181a' : tempFill(HIGH[d]);
  };
  const bars = (n) => Array.from({ length: n }, (_, i) => ({ poly: sq(i / n, 0, (i + 1) / n, 1), day: i }));
  /** Seven wedges from the top left corner, day 1 along the top edge (the app's Week Fan). */
  function fan(n) {
    const edge = (deg) => {
      const t = (deg * Math.PI) / 180;
      return deg <= 45 ? [1, Math.tan(t)] : [1 / Math.tan(t), 1];
    };
    return Array.from({ length: n }, (_, i) => {
      const [a, b] = [(90 * i) / n, (90 * (i + 1)) / n];
      return { poly: [[0, 0], edge(a), ...(a < 45 && b > 45 ? [[1, 1]] : []), edge(b)], day: i };
    });
  }
  const DATA_BLOCKS = [
    { id: 'week-strip', name: 'Week Strip', shape: 'square', data: 'week', sample: 20, pieces: bars(7) },
    { id: 'week-fan', name: 'Week Fan', shape: 'square', data: 'week', sample: 18, pieces: fan(7) },
    { id: 'month-strip', name: 'Month Strip', shape: 'square', data: 'month', sample: 4, pieces: bars(31) },
  ];

  const blocksFor = (shape) => BLOCKS.filter((b) => b.shape === shape);
  const dataBlocksFor = (shape) => DATA_BLOCKS.filter((b) => b.shape === shape);
  const blockById = (id) => BLOCKS.find((b) => b.id === id) ?? DATA_BLOCKS.find((b) => b.id === id);
  /** The number a data block placed on `span` shows: the first of its kind not on the quilt
   *  (leaving out what the span replaces). */
  function nextNumber(m, blockId, span) {
    const kind = blockById(blockId)?.data;
    if (!kind) return undefined;
    const gone = new Set(span ? overlapping(m, span).map((p) => p.id) : []);
    const used = new Set(m.placements.filter((p) => !gone.has(p.id) && blockById(p.block)?.data === kind).map((p) => p.n));
    for (let n = 1; n <= DATA[kind].count; n++) if (!used.has(n)) return n;
    return undefined;
  }
  const dataLabel = (blockId, n) => {
    const kind = blockById(blockId)?.data;
    return kind && n ? DATA[kind].label(n) : '';
  };

  // ---- The quilt being designed ----------------------------------------------------------------
  // placements: { id, span, block (id or null: a merged space with nothing set), n (a data
  // block's week or month) }.

  function model(layoutId) {
    const L = layout(layoutId);
    return { L, placements: [], next: 1, history: [] };
  }
  const snapshot = (m) => m.history.push(JSON.stringify({ p: m.placements, n: m.next }));
  function undo(m) {
    const s = m.history.pop();
    if (!s) return false;
    const { p, n } = JSON.parse(s);
    m.placements = p;
    m.next = n;
    return true;
  }
  /** The placement covering a cell. */
  const placementAt = (m, id) => m.placements.find((p) => p.span.cells.includes(id));
  /** Placements a span would replace (any it touches). */
  const overlapping = (m, span) =>
    m.placements.filter((p) => p.span.cells.some((c) => span.cells.includes(c)));
  /** Put `block` (or a merged empty space, null) on `span`, replacing what it touches. */
  function place(m, span, block) {
    snapshot(m);
    const n = nextNumber(m, block, span);
    const gone = new Set(overlapping(m, span).map((p) => p.id));
    m.placements = m.placements.filter((p) => !gone.has(p.id));
    m.placements.push({ id: m.next++, span, block, n });
  }
  /** A spanning placement back to single spaces: its block stays in its first space (the anchor). */
  function split(m, id) {
    const p = m.placements.find((x) => x.id === id);
    if (!p || p.span.k === 1) return false;
    snapshot(m);
    m.placements = m.placements.filter((x) => x !== p);
    if (p.block) m.placements.push({ id: m.next++, span: span1(cellById(m.L, p.span.anchor)), block: p.block, n: p.n });
    return true;
  }
  function erase(m, id) {
    snapshot(m);
    m.placements = m.placements.filter((x) => x.id !== id);
  }

  // ---- Drawing ---------------------------------------------------------------------------------

  const NS = 'http://www.w3.org/2000/svg';
  const pts = (poly) => poly.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    parent?.appendChild(e);
    return e;
  }
  /** A block's pieces drawn on a frame. */
  function drawBlock(g, block, frame, n, stroke = 'rgba(0,0,0,0.25)', width = 0.6) {
    for (const piece of block.pieces) {
      const fill = piece.day === undefined ? piece.fill : dayFill(block.data, n ?? block.sample, piece.day);
      el('polygon', { points: pts(piece.poly.map((p) => at(frame, p))), fill, stroke, 'stroke-width': width }, g);
    }
  }
  /** A data placement's week or month, low on the block. */
  function drawLabel(g, block, n, span) {
    const text = dataLabel(block, n);
    if (!text) return;
    const [x, y] = at(span.frame, [0.5, 0.86]);
    const e = el('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': 6 + 4 * span.k, 'font-weight': 600, fill: '#1f2f4d', stroke: '#fff', 'stroke-width': 0.4 * (6 + 4 * span.k), 'stroke-linejoin': 'round', 'paint-order': 'stroke' }, g);
    e.textContent = text;
  }
  /**
   * The quilt: background, sashing, empty spaces, placements, then overlays:
   * { selected: Set of cell ids, lit: cell ids a preview covers, preview: { poly, frame, tone:
   * 'ok' | 'replace' | 'bad', block? } }.
   */
  function render(svg, m, overlay = {}) {
    const L = m.L;
    const [x0, y0, x1, y1] = L.bounds;
    const pad = 12;
    svg.setAttribute('viewBox', `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`);
    svg.replaceChildren();
    el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: L.background }, svg);
    for (const s of L.sashing ?? []) el('polygon', { points: pts(s.poly), fill: s.fill }, svg);
    const covered = new Set(m.placements.flatMap((p) => p.span.cells));
    for (const c of L.cells)
      if (!covered.has(c.id))
        el('polygon', { points: pts(c.poly), fill: '#ece6d8', stroke: '#c4bba6', 'stroke-width': 1, 'data-cell': c.id }, svg);
    for (const p of m.placements) {
      const g = el('g', { 'data-placement': p.id }, svg);
      if (p.block) {
        const b = blockById(p.block);
        drawBlock(g, b, p.span.frame, p.n);
        drawLabel(g, p.block, p.n, p.span);
      } else {
        // A merged space with nothing in it yet.
        el('polygon', { points: pts(p.span.poly), fill: '#ece6d8' }, g);
        el('text', {
          x: centroid(p.span.poly)[0],
          y: centroid(p.span.poly)[1],
          'text-anchor': 'middle',
          'dominant-baseline': 'middle',
          'font-size': 14,
          fill: '#8a826f',
        }, g).textContent = `${p.span.k}U`;
      }
      if (p.span.k > 1)
        el('polygon', { points: pts(p.span.poly), fill: 'none', stroke: '#1f2f4d', 'stroke-width': 2, 'stroke-dasharray': p.block ? '' : '6 4' }, g);
    }
    for (const id of overlay.selected ?? []) {
      const c = cellById(L, id);
      el('polygon', { points: pts(c.poly), fill: 'rgba(25,118,210,0.28)', stroke: '#1976d2', 'stroke-width': 2 }, svg);
    }
    // The spaces a block would cover: outlined only, so the block shows through.
    for (const id of overlay.lit ?? []) {
      const c = cellById(L, id);
      el('polygon', { points: pts(c.poly), fill: 'none', stroke: '#1976d2', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }, svg);
    }
    const pv = overlay.preview;
    if (pv) {
      const g = el('g', { opacity: pv.block ? 0.75 : 1 }, svg);
      if (pv.block) {
        drawBlock(g, blockById(pv.block), pv.frame, pv.n);
        if (pv.span) drawLabel(g, pv.block, pv.n, pv.span);
      }
      const tone = { ok: ['rgba(25,118,210,0.18)', '#1976d2'], replace: ['rgba(245,124,0,0.2)', '#f57c00'], bad: ['rgba(211,47,47,0.18)', '#d32f2f'] }[pv.tone ?? 'ok'];
      el('polygon', { points: pts(pv.poly), fill: pv.block ? 'none' : tone[0], stroke: tone[1], 'stroke-width': 3 }, svg);
    }
  }
  /** A small picture of a block in its unit shape, for the palette. */
  function blockIcon(block) {
    const svg = document.createElementNS(NS, 'svg');
    const f =
      block.shape === 'hex'
        ? { o: [0, 0], u: [1, 0], v: [0, 1] }
        : block.shape === 'tri'
          ? { o: [0, SQ3 / 2], u: [1, 0], v: [0.5, -SQ3 / 2] }
          : block.shape === 'diamond'
            ? { o: [0, 0], u: [1, 0], v: [0.5, SQ3 / 2] }
            : block.shape === 'rect'
              ? { o: [0, 0.25], u: [1, 0], v: [0, 0.5] }
              : { o: [0, 0], u: [1, 0], v: [0, 1] };
    const box = { hex: '-1.1 -1.1 2.2 2.2', tri: '-0.05 -0.05 1.1 0.97', diamond: '-0.05 -0.05 1.6 0.97' }[block.shape] ?? '-0.05 -0.05 1.1 1.1';
    svg.setAttribute('viewBox', box);
    drawBlock(svg, block, f, undefined, 'rgba(0,0,0,0.3)', 0.01);
    return svg;
  }
  /** The SVG point under a pointer event. */
  function worldAt(svg, e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, p.y];
  }

  // ---- Shared panel parts ----------------------------------------------------------------------

  /** Fill a <select> with the layouts; `onChange(id)`. */
  function layoutPicker(sel, current, onChange) {
    sel.replaceChildren(
      ...LAYOUTS.map((f) => {
        const L = f();
        const o = document.createElement('option');
        o.value = L.id;
        o.textContent = L.name;
        o.selected = L.id === current;
        return o;
      }),
    );
    sel.onchange = () => onChange(sel.value);
  }
  /** Fill a .tiles box with the blocks for a shape; returns the tiles by block id. */
  function palette(box, shape, current, onPick, list = blocksFor(shape)) {
    box.replaceChildren();
    const tiles = new Map();
    for (const b of list) {
      const tile = document.createElement('button');
      tile.className = 'tile' + (b.id === current ? ' on' : '');
      tile.dataset.block = b.id;
      tile.append(blockIcon(b), b.name);
      tile.onclick = () => onPick(b.id);
      box.append(tile);
      tiles.set(b.id, tile);
    }
    return tiles;
  }
  /** What a span of this layout looks like, in words. */
  const SPAN_WORDS = {
    square: 'a bigger square: 2 × 2, 3 × 3 … spaces',
    rect: 'a bigger 2:1 rectangle: 2 × 2, 3 × 3 … spaces',
    tri: 'a bigger triangle: 4, 9, 16 … triangles',
    diamond: 'a bigger diamond: 2 × 2, 3 × 3 … diamonds',
    hex: 'nothing: hexagons can’t join into a bigger hexagon',
  };
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

  window.SPAN = {
    LAYOUTS, layout, spansOf, maxK, spanFor, span1, cellById, cellAt, nearestCell, inside, centroid,
    BLOCKS, blocksFor, dataBlocksFor, blockById, nextNumber, dataLabel, model, undo, place, split, erase, placementAt, overlapping,
    render, blockIcon, worldAt, layoutPicker, palette, SPAN_WORDS, plural,
  };
})();
