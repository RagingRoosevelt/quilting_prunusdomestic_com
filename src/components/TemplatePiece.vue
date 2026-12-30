<template>
  <!-- One template in its own coordinates (project units): cutting line, sewing line, grain, label. -->
  <g>
    <path
      v-if="look.tint && piece.tint"
      :d="path(piece.sew)"
      :fill="piece.tint"
      fill-opacity="0.25"
      stroke="none"
    />
    <path
      v-if="look.shade"
      :d="`${path(piece.cut)} ${path(piece.sew)}`"
      fill="rgba(0,0,0,0.1)"
      fill-rule="evenodd"
      stroke="none"
    />
    <!-- An FPP section: each patch's fabric tint, the seams between them, each patch's label -->
    <template v-if="piece.parts">
      <template v-if="look.tint">
        <path
          v-for="(pt, i) in piece.parts.filter((x) => x.tint)"
          :key="`t${i}`"
          :d="path(pt.poly)"
          :fill="pt.tint"
          fill-opacity="0.25"
          stroke="none"
        />
      </template>
      <line
        v-for="(s, i) in piece.inner ?? []"
        :key="`s${i}`"
        :x1="s[0][0]"
        :y1="s[0][1]"
        :x2="s[1][0]"
        :y2="s[1][1]"
        stroke="#000"
        :stroke-width="look.stroke * 0.8"
      />
      <text
        v-for="(pt, i) in piece.parts"
        :key="`l${i}`"
        :transform="`translate(${pt.p[0]} ${pt.p[1]}) rotate(${upright(pt.deg)})`"
        :font-size="pt.size"
        text-anchor="middle"
        dominant-baseline="central"
        font-weight="bold"
        class="halo"
        :stroke-width="pt.size * 0.22"
      >
        {{ pt.label }}
      </text>
    </template>
    <!-- An edge cutting template (spec 055): what's trimmed away shaded, the block's seams faint,
         its outline (cut) thin; the cutting line across it bold, after the finished edge. -->
    <template v-if="piece.edge">
      <path
        :d="`${path(piece.cut)} ${path(piece.edge.keep)}`"
        fill="rgba(0,0,0,0.08)"
        fill-rule="evenodd"
        stroke="none"
      />
      <line
        v-for="(s, i) in piece.edge.seams"
        :key="`e${i}`"
        :x1="s[0][0]"
        :y1="s[0][1]"
        :x2="s[1][0]"
        :y2="s[1][1]"
        stroke="#999"
        :stroke-width="look.stroke * 0.5"
      />
      <text
        :x="piece.edge.away[0]"
        :y="piece.edge.away[1]"
        :font-size="look.font * 0.8"
        text-anchor="middle"
        dominant-baseline="central"
        class="halo"
        :stroke-width="look.font * 0.18"
      >
        trim away
      </text>
    </template>
    <path
      :d="path(piece.cut)"
      fill="none"
      :stroke="piece.edge ? '#777' : '#000'"
      :stroke-width="piece.edge ? look.stroke * 0.6 : look.stroke"
      :stroke-dasharray="look.cutLine === 'dashed' && !piece.edge ? dash(6) : undefined"
    />
    <path
      v-if="look.sewLine !== 'none'"
      :d="path(piece.sew)"
      fill="none"
      stroke="#000"
      :stroke-width="look.stroke * 0.7"
      :stroke-dasharray="
        look.sewLine === 'dashed' ? dash(3) : look.sewLine === 'dotted' ? dash(0.8) : undefined
      "
    />
    <line
      v-for="(s, i) in piece.edge?.cut ?? []"
      :key="`c${i}`"
      :x1="s[0][0]"
      :y1="s[0][1]"
      :x2="s[1][0]"
      :y2="s[1][1]"
      stroke="#000"
      :stroke-width="look.stroke * 1.6"
      :stroke-dasharray="look.cutLine === 'dashed' ? dash(6) : undefined"
    />
    <template v-if="look.marks">
      <line
        v-for="(m, i) in piece.marks"
        :key="i"
        :x1="m.p[0] - m.n[0] * look.markLength * 0.4"
        :y1="m.p[1] - m.n[1] * look.markLength * 0.4"
        :x2="m.p[0] + m.n[0] * look.markLength"
        :y2="m.p[1] + m.n[1] * look.markLength"
        stroke="#000"
        :stroke-width="look.stroke * 1.4"
      />
    </template>
    <g v-if="look.grain && piece.grainLength > 0">
      <line
        :x1="end(-1)[0]"
        :y1="end(-1)[1]"
        :x2="end(1)[0]"
        :y2="end(1)[1]"
        stroke="#000"
        :stroke-width="look.stroke * 0.7"
      />
      <path :d="head(1)" fill="#000" />
      <path :d="head(-1)" fill="#000" />
    </g>
    <text
      v-if="seamSpot"
      :transform="`translate(${seamSpot.x} ${seamSpot.y}) rotate(${seamSpot.deg})`"
      :font-size="seamSpot.size"
      text-anchor="middle"
      class="halo"
      :stroke-width="seamSpot.size * 0.22"
      dominant-baseline="central"
    >
      {{ look.seamText }}
    </text>
    <g v-if="scaleSquare">
      <rect
        :x="piece.center[0] - scaleSquare / 2"
        :y="stack.squareY"
        :width="scaleSquare"
        :height="scaleSquare"
        fill="none"
        stroke="#000"
        :stroke-width="look.stroke"
      />
      <text
        :x="piece.center[0]"
        :y="stack.squareY + scaleSquare / 2 + squareFont * 0.35"
        :font-size="squareFont"
        text-anchor="middle"
      >
        {{ fmt?.(scaleSquare) }}
      </text>
    </g>
    <template v-if="stack.lines.length">
      <text
        v-for="(line, i) in stack.lines"
        :key="i"
        :x="line.x"
        :y="line.y"
        :transform="line.up ? `rotate(-90 ${line.x} ${line.y})` : undefined"
        :font-size="line.size"
        :font-weight="line.bold ? 'bold' : undefined"
        :text-anchor="line.anchor"
        class="halo"
        :stroke-width="line.size * 0.22"
      >
        {{ line.text }}
      </text>
    </template>
    <text
      v-if="caption.length"
      :x="bounds[0]"
      :y="bounds[3] + look.font * 1.3 * captionK"
      :font-size="look.font * 0.85"
    >
      <tspan v-for="(c, i) in caption" :key="i" :font-size="look.font * 0.85 * c.k">{{
        c.text
      }}</tspan>
    </text>
    <text
      v-if="caption.length && captionApprox"
      :x="bounds[0]"
      :y="bounds[3] + look.font * (1.3 * captionK + 1.1)"
      :font-size="look.font * 0.7"
    >
      (~ {{ captionApprox }})
    </text>
    <text
      v-if="caption.length && captionCut"
      :x="bounds[0]"
      :y="bounds[3] + look.font * (1.3 * captionK + (captionApprox ? 2.1 : 1.1))"
      :font-size="look.font * 0.85"
    >
      {{ captionCut }}
    </text>
    <!-- Color key off: a pill per fabric under the template -->
    <g v-for="p in pills" :key="p.n" :transform="`translate(${p.x} ${pillY + p.y})`">
      <rect
        :width="p.w"
        :height="look.font * 1.2"
        :rx="look.font * 0.6"
        fill="none"
        stroke="#666"
        :stroke-width="look.stroke * 0.7"
      />
      <rect
        :x="look.font * 0.35"
        :y="look.font * 0.3"
        :width="look.font * 0.6"
        :height="look.font * 0.6"
        :fill="p.css"
        stroke="#000"
        :stroke-width="look.stroke * 0.5"
      />
      <text :x="look.font * 1.15" :y="look.font * 0.85" :font-size="look.font * 0.75">
        {{ p.pill }}
      </text>
    </g>
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { pointInPolygon, type Pt } from '@/model/geometry/path';
import { pillWidth, wrapPills } from '@/model/print/pack';
import { splitApprox } from '@/model/print/format';
import type { PlacedPiece } from '@/model/print/pieces';

const props = defineProps<{
  piece: PlacedPiece;
  look: {
    stroke: number;
    font: number;
    cutLine: string;
    sewLine: string;
    grain: boolean;
    shade: boolean;
    marks: boolean;
    markLength: number;
    labels: { letter: boolean; counts: boolean; size: boolean; color: boolean };
    tint: boolean;
    square?: { sizes: number[]; big: number; bigAt: number } | undefined;
    /** Seam allowance to label in the band between the lines (0 = no label), and the label. */
    seam?: number;
    seamText?: string;
  };
  /** Formats a length for the scale square's label. */
  fmt?: (x: number) => string;
}>();

/** A turn kept readable: left to right or bottom to top (within a quarter turn of level). */
const upright = (deg: number) => ((((deg + 90) % 180) + 180) % 180) - 90;
const path = (poly: Pt[]) => (poly.length ? `M${poly.map((p) => p.join(' ')).join('L')}Z` : '');
const dash = (k: number) => `${props.look.stroke * k} ${props.look.stroke * k}`;
const bounds = computed(() => {
  const xs = props.piece.cut.map((p) => p[0]);
  const ys = props.piece.cut.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
});
/** Unchecked labels print under the template: "B · 3″ legs · Cut 72 Cream", each at its size. */
const caption = computed(() => {
  const l = props.look.labels;
  return [
    l.letter ? null : { text: props.piece.letter, k: 1 },
    l.size || !props.piece.size
      ? null
      : { text: `Finished size ${splitApprox(props.piece.size)[0]}`, k: 1 },
    l.counts ? null : { text: props.piece.note, k: 1 },
  ]
    .filter((x) => !!x?.text)
    .map((x, i) => ({ ...x!, text: i ? ` · ${x!.text}` : x!.text }));
});
const captionK = computed(() => Math.max(1, ...caption.value.map((x) => x.k)));
/** The caption's size, when approximated, gets its ruler fractions on a line of their own. */
const captionApprox = computed(() =>
  props.look.labels.size ? null : splitApprox(props.piece.size)[1],
);
/** The caption's cut size, on its own line under the finished size. */
const captionCut = computed(() => {
  if (props.look.labels.size || !props.piece.cutSize) return null;
  const [exact, approx] = splitApprox(props.piece.cutSize);
  return `Cut size ${exact}${approx ? ` (~ ${approx})` : ''}`;
});
/** Fabric pills (color key unchecked), laid left to right under the caption. */
const pillY = computed(
  () =>
    bounds.value[3] +
    props.look.font *
      ((caption.value.length ? 0.6 + 1.3 * captionK.value : 0.4) +
        (captionApprox.value ? 1.1 : 0) +
        (caption.value.length && captionCut.value ? 1.1 : 0)),
);
const pills = computed(() => {
  if (props.look.labels.color) return [];
  const f = props.look.font;
  const widths = props.piece.fabrics.map((p) => pillWidth(p.pill ?? '', f));
  const at = wrapPills(widths, bounds.value[2] - bounds.value[0], f * 0.3);
  return props.piece.fabrics.map((p, i) => ({
    ...p,
    x: bounds.value[0] + at[i]!.x,
    y: at[i]!.row * f * 1.5,
    w: widths[i]!,
  }));
});
/** Checked notes, printed on the template: finished size, then what to cut. */
const insideLines = computed(() => {
  const l = props.look.labels;
  const [exact, approx] = splitApprox(props.piece.size);
  const [cutExact, cutApprox] = splitApprox(props.piece.cutSize ?? '');
  return [
    l.size && exact ? { text: `Finished size ${exact}`, em: 0.9 } : null,
    // Ruler fractions for sizes off the grid, on their own line under the exact size.
    l.size && approx ? { text: `(~ ${approx})`, em: 0.7, under: true } : null,
    // The cut size (with seam allowance) right under it, kept with it in a row layout.
    l.size && cutExact ? { text: `Cut size ${cutExact}`, em: 0.9, under: true } : null,
    l.size && cutApprox ? { text: `(~ ${cutApprox})`, em: 0.7, under: true } : null,
    l.counts ? { text: props.piece.note, em: 0.9 } : null,
  ].filter((x) => !!x?.text) as { text: string; em: number; under?: boolean }[];
});
/** Where the cutting line crosses a line through `at` along x (`up` false) or y (`up` true). */
function chord(at: number, up: boolean): [number, number] {
  const ts: number[] = [];
  const cut = props.piece.cut;
  // A line x = at (upright pieces) or y = at: u is the coordinate fixed by it, v the one along it.
  const [u, v]: [0 | 1, 0 | 1] = up ? [0, 1] : [1, 0];
  cut.forEach((a, i) => {
    const b = cut[(i + 1) % cut.length]!;
    if ((a[u] - at) * (b[u] - at) <= 0 && a[u] !== b[u])
      ts.push(a[v] + ((at - a[u]) / (b[u] - a[u])) * (b[v] - a[v]));
  });
  const c = props.piece.center[v];
  return ts.length ? [Math.min(...ts), Math.max(...ts)] : [c, c];
}

/** Width of the seam allowance band (cutting line beyond the sewing line). */
const seamBand = computed(() => {
  const w = (poly: Pt[]) => Math.max(...poly.map((p) => p[0])) - Math.min(...poly.map((p) => p[0]));
  return Math.max(0, (w(props.piece.cut) - w(props.piece.sew)) / 2);
});

/**
 * Letter and notes at the roomiest spot, shrunk to fit when the piece is small (width estimated at
 * 0.55 em per character). Small pieces may run into the seam allowance but stay inside the cutting
 * line. Stacked, or, on long thin pieces where that fits better, in a row along the piece: letter,
 * size, count (start, middle, end), reading bottom to top on upright pieces.
 */
const layout = computed(() => {
  const f = props.look.font;
  const [cx, cy] = props.piece.center;
  const room = props.piece.room * 1.9 + seamBand.value * 1.6;
  const rows = [
    ...(props.look.labels.letter ? [{ text: props.piece.letter, em: 1.6, bold: true }] : []),
    ...insideLines.value.map((x) => ({ ...x, bold: false })),
  ];
  const arrow = props.look.grain && props.piece.grainLength > 0 ? 1.2 : 0;
  const textW = (x: { text: string; em: number }) => x.text.length * 0.55 * x.em * f;
  const height = (rows.reduce((a, x) => a + x.em * 1.15, 0) + arrow) * f;
  const width = Math.max(0, ...rows.map(textW));
  const kStack = Math.max(0, Math.min(1, room / (height || 1), room / (width || 1)));
  // A row along the piece's longer side: three items (start, middle, end); the ruler fractions stay
  // stacked under the size they belong to.
  type Item = (typeof rows)[number] & { subs?: { text: string; em: number }[] };
  const items = rows.reduce<Item[]>(
    (out, x) =>
      'under' in x && x.under && out.length
        ? [
            ...out.slice(0, -1),
            { ...out.at(-1)!, subs: [...(out.at(-1)!.subs ?? []), { text: x.text, em: x.em }] },
          ]
        : [...out, x],
    [],
  );
  const itemH = (x: Item) => (x.em + (x.subs ?? []).reduce((a, s) => a + s.em, 0)) * 1.15;
  const itemW = (x: Item) => Math.max(textW(x), ...(x.subs ?? []).map(textW));
  const xs = props.piece.sew.map((p) => p[0]);
  const ys = props.piece.sew.map((p) => p[1]);
  const up = Math.max(...ys) - Math.min(...ys) > Math.max(...xs) - Math.min(...xs);
  const [a, b] = chord(up ? cx : cy, up);
  const pad = f * 0.25;
  const span = b - a - 2 * pad;
  const gap = f * 0.8;
  const rowH = (Math.max(0, ...items.map(itemH)) + arrow) * f;
  const rowW = items.reduce((t, x) => t + itemW(x), 0) + gap * Math.max(0, items.length - 1);
  const kRow = Math.max(0, Math.min(1, room / (rowH || 1), span / (rowW || 1)));
  const row = items.length > 1 && kRow > kStack * 1.15;
  return {
    f,
    cx,
    cy,
    room,
    rows,
    items,
    arrow,
    height,
    width,
    kStack,
    up,
    a,
    b,
    pad,
    rowH,
    kRow,
    row,
    itemH,
  };
});

const stack = computed(() => {
  const L = layout.value;
  const { f, cx, cy, rows, arrow } = L;
  if (L.row) {
    const k = L.kRow;
    const rows = L.items;
    const n = rows.length;
    const anchors = n === 2 ? ['start', 'end'] : ['start', 'middle', 'end'];
    // Along the row: start at a (left, or the bottom when reading upward), end at b.
    const along =
      n === 2 ? [L.a + L.pad, L.b - L.pad] : [L.a + L.pad, (L.a + L.b) / 2, L.b - L.pad];
    // Each item centered in the band under the grain arrow; offsets run across the row (down the
    // page for a flat row, rightward for an upright one, which reads bottom to top).
    const bandTop = -(L.rowH * k) / 2 + arrow * f * k;
    const band = L.rowH * k - arrow * f * k;
    const lines = rows.flatMap((x, i) => {
      const t = L.up ? L.a + L.b - along[i]! : along[i]!;
      const top = bandTop + (band - L.itemH(x) * f * k) / 2;
      const at = (d: number, text: string, em: number, bold: boolean) => ({
        text,
        size: em * f * k,
        bold,
        x: L.up ? cx + d : t,
        y: L.up ? t : cy + d,
        anchor: anchors[i]!,
        up: L.up,
      });
      let d = top + x.em * 1.15 * f * k;
      const subs = (x.subs ?? []).map((s) => {
        const line = at(d + s.em * 0.9 * f * k, s.text, s.em, false);
        d += s.em * 1.15 * f * k;
        return line;
      });
      return [at(top + x.em * 0.9 * f * k, x.text, x.em, x.bold), ...subs];
    });
    const arrowAt: Pt = L.up
      ? [cx - (L.rowH * k) / 2 + f * 0.5 * k, cy]
      : [cx, cy - (L.rowH * k) / 2 + f * 0.5 * k];
    return { lines, top: 0, k, width: 0, squareY: 0, arrowAt };
  }
  // Stacked, with the scale square (which keeps its size) under the text.
  const sq = scaleSquare.value;
  const below = sq ? sq + f * 0.4 : 0;
  const k = Math.max(0, Math.min(1, (L.room - below) / (L.height || 1), L.room / (L.width || 1)));
  let y = cy - (L.height * k + below) / 2 + arrow * f * k;
  const lines = rows.map((x) => {
    y += x.em * 1.15 * f * k;
    const at = y - x.em * 0.25 * f * k;
    return {
      text: x.text,
      size: x.em * f * k,
      bold: x.bold,
      x: cx,
      y: at,
      anchor: 'middle',
      up: false,
    };
  });
  const top = cy - (L.height * k + below) / 2;
  return {
    lines,
    top,
    k,
    width: L.width * k,
    squareY: top + L.height * k + (below - sq),
    arrowAt: undefined as Pt | undefined,
  };
});

/** The scale square's side: the largest offered that fits the label room (big on big pieces). */
const scaleSquare = computed(() => {
  const s = props.look.square;
  // ponytail: no scale square on pieces labelled in a row (too thin for one).
  if (!s || layout.value.row) return 0;
  const xs = props.piece.sew.map((p) => p[0]);
  const ys = props.piece.sew.map((p) => p[1]);
  const side = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const fits = (q: number) => q <= props.piece.room * 0.9;
  if (side >= s.bigAt - 1e-6 && fits(s.big)) return s.big;
  // ponytail: a piece too small for the smallest square gets none.
  return s.sizes.find(fits) ?? 0;
});

/** "SA = ¼″" along the longest sewing edge, centered in the seam allowance and reading upright. */
const seamSpot = computed(() => {
  const s = props.look.seam ?? 0;
  const text = props.look.seamText ?? '';
  const sew = props.piece.sew;
  if (!s || sew.length < 3) return undefined;
  const size = Math.min(props.look.font * 0.7, s * 0.7);
  // Longest edge; between equal ones, the most level (reads without turning the page).
  let best: { a: Pt; b: Pt; L: number; score: number } | undefined;
  sew.forEach((a, i) => {
    const b = sew[(i + 1) % sew.length]!;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const score = L * (1 + (0.01 * Math.abs(b[0] - a[0])) / (L || 1));
    if (!best || score > best.score) best = { a, b, L, score };
  });
  if (!best || best.L < text.length * 0.55 * size * 1.3) return undefined;
  const { a, b, L } = best;
  const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let n: Pt = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
  if (pointInPolygon([mid[0] + n[0] * s * 0.1, mid[1] + n[1] * s * 0.1], sew)) n = [-n[0], -n[1]];
  let deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  if (deg > 90) deg -= 180;
  else if (deg <= -90) deg += 180;
  return { x: mid[0] + (n[0] * s) / 2, y: mid[1] + (n[1] * s) / 2, deg, size };
});

const squareFont = computed(() => Math.min(props.look.font * 0.7, scaleSquare.value * 0.4));

/** Arrow ends along the grain, through the label's center (offset below the letter). */
const end = (s: 1 | -1): Pt => {
  const c = props.piece.center;
  const [gx, gy] = props.piece.grain;
  const L = props.piece.grainLength / 2;
  const { top, k, width, arrowAt } = stack.value;
  // Across the piece: above the labels; up and down: beside them (rows: their own spot).
  const at: Pt =
    arrowAt ??
    (Math.abs(gy) > Math.abs(gx)
      ? [c[0] - width / 2 - props.look.font * 0.8 * k, c[1]]
      : [c[0], top + props.look.font * 0.5 * k]);
  return [at[0] + s * gx * L, at[1] + s * gy * L];
};
function head(s: 1 | -1) {
  const [x, y] = end(s);
  const [gx, gy] = props.piece.grain;
  const k = props.look.font * 0.5;
  const bx = x - s * gx * k;
  const by = y - s * gy * k;
  return `M${x} ${y}L${bx - gy * k * 0.5} ${by + gx * k * 0.5}L${bx + gy * k * 0.5} ${by - gx * k * 0.5}Z`;
}
</script>

<style scoped>
/* A light outline under label text (painted first), so labels read across the seam lines. */
.halo {
  stroke: #fff;
  paint-order: stroke;
  stroke-linejoin: round;
}
</style>
