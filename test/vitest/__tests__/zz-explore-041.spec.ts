// Throwaway exploration (spec 041, direction: Quilt map, color by number). Builds static HTML
// sheets into explore/041/ from the demo fixture with the real model code. Not app code.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { STARTER_COLORS, STARTER_PALETTES } from '@/content/starter';
import { fillKey } from '@/model/coloring';
import {
  dayOf,
  numberInfo,
  placeDate,
  placeDays,
  placeOf,
  scaleEntries,
  scaleFill,
  seriesOf,
} from '@/model/data-quilt';
import { parseProject } from '@/model/io';
import { generateFor } from '@/model/layout/slots';
import { fmtLen } from '@/model/print/format';
import { quiltPieces, templates, type Piece } from '@/model/print/pieces';
import { bounds, offset, shapeKey } from '@/model/print/polygon';
import { cutFor, cutPlan } from '@/model/print/rotary';
import type { Pt } from '@/model/geometry/path';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';

const OUT = 'explore/041';
const SEAM = 0.25;
const STEP = 0.125;
const USABLE = 40;

// Plausible January highs and lows (°F) for the first 13 days; the fixture has no entries.
const HIGHS = [34, 29, 25, 31, 38, 42, 36, 27, 22, 19, 33, 41, 45];
const LOWS = [21, 18, 12, 17, 26, 30, 24, 15, 9, 6, 20, 28, 32];
const DONE_THROUGH = '2027-01-10'; // faked: done marks (kept on the device in this direction)
const NEW_DAYS = ['2027-01-11', '2027-01-12', '2027-01-13'];

// ---------- colors and names ----------
const slug = (n: string) => `rrquilts.${n.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
const builtin = new Map<string, [string, number[]]>(
  [...STARTER_COLORS, ...STARTER_PALETTES.flatMap((p) => p.colors)].map(([n, rgb]) => [
    slug(n),
    [n, rgb],
  ]),
);
let palette = new Map<string, number[]>();
const rgbOf = (key: string): number[] => {
  const id = key.replace(/^(color|fabric):/, '');
  return palette.get(id) ?? builtin.get(id)?.[1] ?? [200, 200, 200];
};
const css = (key: string) => `rgb(${rgbOf(key).join(',')})`;
const nameOf = (key: string) => {
  const id = key.replace(/^(color|fabric):/, '');
  return builtin.get(id)?.[0] ?? id.replace(/^rrquilts\./, '').replace(/-/g, ' ');
};
const dark = (key: string) => {
  const [r, g, b] = rgbOf(key);
  return 0.299 * r! + 0.587 * g! + 0.114 * b! < 140;
};
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8))}`;
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = (date: string) => WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]!;
const dPath = (poly: Pt[]) =>
  'M' + poly.map(([x, y]) => `${+x.toFixed(4)} ${+y.toFixed(4)}`).join('L') + 'Z';
const len = (x: number) => fmtLen(x, 'in');

// ---------- the model: every piece of the quilt, with its day ----------
interface MapPiece {
  piece: Piece;
  /** What to draw (the part inside a trimmed space). */
  draw: Pt[];
  slotId: string;
  /** A data place: its block number, day, date, quilt value and entry. */
  k?: number;
  day?: number;
  date?: string;
  q?: number;
  value?: number | string | null;
  range?: string;
  /** Fixed fill (not a data place, or past the month). */
  fixed?: string;
  past?: boolean;
  letter: string;
}
interface MapBlock {
  slotId: string;
  k: number;
  q: number;
  label: string;
  box: [number, number, number, number];
}
interface Analysis {
  doc: RrqDoc;
  quilt: Quilt;
  pieces: MapPiece[];
  blocks: MapBlock[];
  bounds: [number, number, number, number];
  values: string[];
}

function analyze(doc: RrqDoc, quilt: Quilt): Analysis {
  const plan = quilt.data!;
  const g = generateFor(quilt);
  const off = { ...quilt, data: { ...plan, on: false } };
  const pieces: MapPiece[] = [];
  const blocks: MapBlock[] = [];
  for (const slot of g.slots) {
    const ps = quiltPieces(doc, off, undefined, [slot]);
    const letters = new Map(templates(ps).map((t) => [shapeKey(t.poly), t.letter]));
    const place = placeOf(plan, slot.id);
    if (place) {
      const q = seriesOf(place, 0);
      const info = numberInfo(plan, place.n)!;
      const label =
        plan.slots.length > 1 ? `${info.label} · ${plan.slots[q]?.label ?? ''}` : info.label;
      blocks.push({ slotId: slot.id, k: place.n, q, label, box: bounds(ps.flatMap((p) => p.poly)) as never });
    }
    for (const piece of ps) {
      const base = {
        piece,
        draw: piece.shown ?? piece.poly,
        slotId: slot.id,
        letter: place ? (letters.get(shapeKey(piece.poly)) ?? '') : '',
      };
      const m = /^data:(\d+)(?:\.(\d))?$/.exec(piece.fill);
      if (!m) {
        pieces.push({ ...base, fixed: piece.fill });
        continue;
      }
      const paint = { n: Number(m[1]), ...(m[2] ? { slot: Number(m[2]) } : {}) };
      const day = dayOf(plan, place?.n, paint);
      if (!day) {
        pieces.push({ ...base, fixed: fillKey(plan.filler) , past: day === undefined });
        continue;
      }
      const q = seriesOf(place, paint.slot ?? 0);
      const date = placeDate(plan, day);
      const value = plan.entries[date]?.[q];
      const f = scaleFill(plan.slots[q]!, value);
      pieces.push({
        ...base,
        k: place!.n,
        day,
        date,
        q,
        value,
        ...(f ? { range: fillKey(f) } : {}),
      });
    }
  }
  return {
    doc,
    quilt,
    pieces,
    blocks,
    bounds: g.bounds as never,
    values: plan.slots.map((s) => s.label ?? ''),
  };
}

// ---------- drawing the map ----------
type Mode = 'color-in' | 'new' | 'progress';
interface MapOpts {
  width: number; // inches on paper
  view?: [number, number, number, number];
  mode?: Mode;
  highlight?: Set<string>;
  done?: Set<string>;
  letters?: boolean;
  focus?: Set<string>; // slot ids drawn strong, others faded
  blockLabels?: boolean;
  extra?: string;
}

function textIn(poly: Pt[], text: string, fill: string, scale = 1, dy = 0) {
  const [x0, y0, x1, y1] = bounds(poly);
  const w = x1 - x0;
  const h = y1 - y0;
  const tall = h > w * 1.3;
  const [sw, lg] = tall ? [w, h] : [h, w];
  const fs = Math.min(sw * 0.75, lg / (text.length * 0.62 + 0.3), 1.1) * scale;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rot = tall ? ` transform="rotate(-90 ${cx} ${cy})"` : '';
  const off = dy * fs;
  return `<text x="${cx}" y="${cy + (tall ? 0 : off)}" dx="${tall ? -off : 0}" font-size="${fs.toFixed(3)}" fill="${fill}" text-anchor="middle" dominant-baseline="central"${rot}>${esc(text)}</text>`;
}

function mapSvg(a: Analysis, o: MapOpts) {
  const [x0, y0, x1, y1] = o.view ?? a.bounds;
  const vw = x1 - x0;
  const vh = y1 - y0;
  const mode = o.mode ?? 'color-in';
  const out: string[] = [];
  const labels: string[] = [];
  for (const p of a.pieces) {
    const faded = o.focus && !o.focus.has(p.slotId);
    let fill = '#fff';
    let op = 1;
    let numeral = '#8a8a8a';
    let stroke = '#555';
    let sw = 0.5;
    if (p.fixed) {
      fill = css(p.fixed);
      op = mode === 'new' ? 0.12 : 0.28;
    } else if (mode === 'color-in') {
      if (p.range) {
        fill = css(p.range);
        numeral = dark(p.range) ? '#fff' : '#222';
      }
    } else if (mode === 'new') {
      if (o.highlight!.has(p.date!)) {
        fill = p.range ? css(p.range) : '#fff';
        numeral = p.range && dark(p.range) ? '#fff' : '#000';
        stroke = '#000';
        sw = 2;
      } else if (p.range) {
        fill = css(p.range);
        op = 0.22;
        numeral = '#bbb';
        stroke = '#bbb';
      } else {
        numeral = '#c8c8c8';
        stroke = '#c8c8c8';
      }
    } else {
      // progress: done days filled, entered but not done outlined, open days plain
      if (o.done!.has(p.date!) && p.range) {
        fill = css(p.range);
        numeral = dark(p.range) ? '#fff' : '#222';
      } else if (p.range) {
        fill = 'url(#hatch)';
        numeral = '#000';
        stroke = '#000';
        sw = 1.4;
      } else {
        numeral = '#bbb';
        stroke = '#bbb';
      }
    }
    if (faded) {
      op *= 0.25;
      numeral = '#ccc';
      stroke = '#ccc';
    }
    out.push(
      `<path d="${dPath(p.draw)}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke"/>`,
    );
    if (p.date && sw > 1) labels.push(`<path d="${dPath(p.draw)}" fill="none" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke"/>`);
    if (p.date) {
      const n = String(Number(p.date.slice(8)));
      if (o.letters) {
        labels.push(textIn(p.draw, p.letter, faded ? '#ccc' : numeral, 0.55, -0.9));
        labels.push(textIn(p.draw, n, numeral, 0.85, 0.45));
      } else labels.push(textIn(p.draw, n, numeral, 0.9));
    }
  }
  if (o.blockLabels !== false)
    for (const b of a.blocks) {
      const fs = Math.min(0.55, (b.box[3] - b.box[1]) * 0.16);
      const w = b.label.length * fs * 0.56 + fs * 0.6;
      const faded = o.focus && !o.focus.has(b.slotId);
      labels.push(
        `<g opacity="${faded ? 0.35 : 1}"><rect x="${b.box[0] + fs * 0.25}" y="${b.box[1] + fs * 0.25}" width="${w}" height="${fs * 1.25}" rx="${fs * 0.3}" fill="#fff" stroke="#333" stroke-width="0.6" vector-effect="non-scaling-stroke"/><text x="${b.box[0] + fs * 0.25 + w / 2}" y="${b.box[1] + fs * 0.9}" font-size="${fs}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#222">${esc(b.label)}</text></g>`,
      );
    }
  const hatch = `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45) scale(${vw / o.width / 96})"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#555" stroke-width="1.6"/></pattern></defs>`;
  return `<svg class="map" xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${vw} ${vh}" width="${o.width}in" height="${((o.width * vh) / vw).toFixed(3)}in" font-family="Helvetica, Arial, sans-serif">${hatch}${out.join('')}${labels.join('')}${o.extra ?? ''}</svg>`;
}

// Width on paper for a view, at most `w` wide and `h` tall.
const fitW = (v: number[], w: number, h: number) => Math.min(w, (h * (v[2]! - v[0]!)) / (v[3]! - v[1]!));

// ---------- shared bits ----------
const scaleOf = (a: Analysis, q: number) => scaleEntries(a.quilt.data!.slots[q]!);
function keyHtml(a: Analysis, opts: { pencil?: boolean; title?: string } = {}) {
  const plan = a.quilt.data!;
  // Values sharing one scale share one key.
  const groups = new Map<string, number[]>();
  plan.slots.forEach((s, q) => {
    const k = JSON.stringify(s.ranges.map((r) => [r.from, r.to, fillKey(r.fill)]));
    groups.set(k, [...(groups.get(k) ?? []), q]);
  });
  const parts = [...groups.values()].map((qs) => {
    const s = plan.slots[qs[0]!]!;
    const rows = scaleEntries(s)
      .map(
        (e) =>
          `<tr><td><span class="sw" style="background:${css(fillKey(e.fill))}"></span></td><td>${esc(e.text)}</td><td class="muted">${esc(nameOf(fillKey(e.fill)))}</td>${opts.pencil ? '<td><span class="pencil"></span></td>' : ''}</tr>`,
      )
      .join('');
    return `<table class="key"><thead><tr><th colspan="3">${esc(qs.map((q) => plan.slots[q]!.label ?? '').join(' and '))} ${esc(s.unit ?? '')}</th>${opts.pencil ? '<th class="muted small">your pencil</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>`;
  });
  const fixed = new Map<string, Set<string>>();
  for (const p of a.pieces)
    if (p.fixed) {
      const kind = p.past
        ? 'past the month'
        : p.slotId.startsWith('sash')
          ? 'sashing'
          : p.slotId.startsWith('border')
            ? 'border'
            : p.slotId.startsWith('cs')
              ? 'cornerstones'
              : 'block';
      fixed.set(p.fixed, (fixed.get(p.fixed) ?? new Set()).add(kind));
    }
  const fixedRows = [...fixed]
    .map(
      ([f, kinds]) =>
        `<div><span class="sw faint" style="background:${css(f)}"></span> ${esc(nameOf(f))}: ${[...kinds].join(', ')}</div>`,
    )
    .join('');
  return `<div class="keybox">${opts.title ? `<h3>${opts.title}</h3>` : ''}${parts.join('')}<div class="fixed"><div class="muted small">Not data (printed pale, same every day)</div>${fixedRows}</div></div>`;
}

const cutText = (p: Piece) => {
  const c = cutFor(p, SEAM, STEP);
  const [w, h] = c.cut;
  if (c.kind === 'square') return `square ${len(w)}`;
  if (c.kind === 'rect') return `rectangle ${len(w)} × ${len(h)}`;
  if (c.kind === 'hst') return `${len(w)} square, cut once`;
  if (c.kind === 'qst') return `${len(w)} square, cut twice`;
  return `template (${len(w)} × ${len(h)} box)`;
};

const STYLE = `
:root{--ink:#1d1d1f;--muted:#6b6b70;--line:#c9c9ce;--paper:#fff;--desk:#e9e7e2}
*{box-sizing:border-box}
html,body{margin:0;background:var(--desk);color:var(--ink);font:10.5pt/1.35 Helvetica,Arial,sans-serif}
.sheet{background:var(--paper);width:8.5in;min-height:11in;margin:24px auto;padding:.5in;box-shadow:0 2px 14px rgba(0,0,0,.18);position:relative;overflow:hidden}
.sheet.land{width:11in;min-height:8.5in}
.nav{max-width:11in;margin:16px auto 0;padding:0 16px;font-size:10pt}
.nav a{color:#245;margin-right:14px}
h1{font-size:19pt;margin:0 0 4px} h2{font-size:14pt;margin:14px 0 6px} h3{font-size:11pt;margin:8px 0 4px}
.sub{color:var(--muted);margin:0 0 10px}
.muted{color:var(--muted)} .small{font-size:8.5pt}
.head{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.5px solid var(--ink);padding-bottom:4px;margin-bottom:10px}
.head .t{font-weight:700;font-size:13pt} .head .r{color:var(--muted);font-size:9pt}
.foot{position:absolute;bottom:.28in;left:.5in;right:.5in;font-size:8pt;color:var(--muted);display:flex;justify-content:space-between}
.sw{display:inline-block;width:.22in;height:.16in;border:1px solid #444;vertical-align:middle;border-radius:2px}
.sw.faint{opacity:.45}
.sw.big{width:.34in;height:.24in}
.pencil{display:inline-block;width:.42in;height:.18in;border:1px dashed #777;vertical-align:middle}
table{border-collapse:collapse}
.key td{padding:1px 6px 1px 0;font-size:9pt;white-space:nowrap} .key th{text-align:left;font-size:9.5pt;padding-bottom:2px}
.keybox{font-size:9pt} .keybox .fixed{margin-top:6px}
.row{display:flex;gap:.25in;align-items:flex-start}
.grid td,.grid th{border:1px solid var(--line);padding:3px 5px;font-size:9pt;text-align:left;vertical-align:middle}
.grid th{background:#f2f2f0;font-size:8.5pt}
.grid tr.done td{color:#777}
.grid.tight td{padding:0 5px;font-size:8.5pt;line-height:1.25}.grid.tight .sw{height:.13in}.grid.tight .num{font-size:10pt}
.grid .num{font-weight:700;font-size:11pt;text-align:center;width:.4in}
.write{display:inline-block;min-width:.7in;border-bottom:1px solid #555;height:.17in}
.circles .sw{width:.17in;height:.13in;margin-right:1px;border-radius:50%}
.circles .lab{display:inline-block;width:.18in;font-size:5.5pt;text-align:center;color:#555}
.box{display:inline-block;width:.14in;height:.14in;border:1px solid #333;vertical-align:middle}
.box.on{background:#333}
.pill{display:inline-block;border:1px solid #333;border-radius:9px;padding:0 6px;font-size:8.5pt;font-weight:700}
.card{border:1px solid var(--line);border-radius:6px;padding:8px 10px;margin:6px 0}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.tiles .card{margin:0;padding:5px 8px}
ul{margin:4px 0 8px 18px;padding:0} li{margin:2px 0}
@page{size:letter;margin:0}
@page land{size:letter landscape;margin:0}
.sheet.land{page:land}
@media print{html,body{background:#fff}.sheet{margin:0;box-shadow:none;break-after:page;height:11in;min-height:0}.sheet.land{height:8.5in}.nav{display:none}}
`;
const NAV = `<div class="nav"><a href="index.html">Cover</a><a href="map.html">Quilt map</a><a href="as-you-go.html">As you go</a><a href="block-by-block.html">Block by block</a><a href="cut-ahead.html">Cut ahead</a><a href="workbook.html">Workbook</a><a href="progress.html">Progress</a></div>`;
const page = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${NAV}${body}</body></html>`;
let sheetNo = 0;
const sheet = (head: string, right: string, body: string, land = false, foot = '') =>
  `<section class="sheet${land ? ' land' : ''}"><div class="head"><span class="t">${head}</span><span class="r">${right}</span></div>${body}<div class="foot"><span>${foot || 'RRQuilts · Make'}</span><span>Sheet ${++sheetNo}</span></div></section>`;

// ---------- pages ----------
it('writes the quilt map sheets', async () => {
  const r = await parseProject(readFileSync('test/fixtures/formats/demo-v10.rrq', 'utf8'));
  if (!r.ok) throw new Error(r.error);
  const doc = r.doc;
  palette = new Map(doc.project.palette.colors.map((c) => [c.id, c.rgb as number[]]));
  // Entries for Jan 1 to 13 on both data quilts.
  const withEntries = (q: Quilt): Quilt => {
    const n = q.data!.slots.length;
    const entries: Record<string, (number | null)[]> = {};
    HIGHS.forEach((h, i) => {
      entries[`2027-01-${String(i + 1).padStart(2, '0')}`] = n > 1 ? [h, LOWS[i]!] : [h];
    });
    return { ...q, data: { ...q.data!, entries, show: 'real' } } as Quilt;
  };
  const [monthsQ, weeksQ] = doc.project.quilts.filter((q) => q.data).map(withEntries);
  const M = analyze(doc, monthsQ!);
  const W = analyze(doc, weeksQ!);
  const done = new Set(placeDays(monthsQ!.data!).filter((d) => d <= DONE_THROUGH));
  const entered = new Set(Object.keys(monthsQ!.data!.entries));
  const total = placeDays(monthsQ!.data!).length;
  mkdirSync(OUT, { recursive: true });
  sheetNo = 0;

  // ===== Quilt map =====
  const quiltSize = (a: Analysis) => {
    const [x0, y0, x1, y1] = a.bounds;
    return `${len(x1 - x0)} × ${len(y1 - y0)}`;
  };
  const howTo = `<div class="small muted" style="margin-top:6px">Each piece shows its day. When a day's value comes in, find its range in the key and color the piece in with that pencil. Days already entered print colored.</div>`;
  const mapSheet = (a: Analysis, name: string) =>
    sheet(
      `Quilt map: ${esc(name)}`,
      `${quiltSize(a)} · ${a.quilt.data!.plan} plan from ${short(a.quilt.data!.start)} 2027 · color by number`,
      `<div class="row"><div>${mapSvg(a, { width: 7.6 })}</div><div style="width:2.2in">${keyHtml(a, { pencil: true })}${howTo}</div></div>`,
      true,
    );
  // Poster: the months map across 2 × 2 landscape sheets with 0.4″ overlaps.
  const poster = (a: Analysis, name: string, cols: number, rows: number) => {
    const [bx0, by0, bx1, by1] = a.bounds;
    const pw = 10; // printable inches across
    const ph = 6.6;
    const lap = 0.4;
    const s = Math.min((cols * pw - (cols - 1) * lap) / (bx1 - bx0), (rows * ph - (rows - 1) * lap) / (by1 - by0));
    const stepX = (pw - lap) / s;
    const stepY = (ph - lap) / s;
    const out: string[] = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const vx = bx0 + c * stepX;
        const vy = by0 + r * stepY;
        const view: [number, number, number, number] = [vx, vy, vx + pw / s, vy + ph / s];
        // Where the next sheet starts: lay its trimmed edge on this dashed line.
        const marks = [
          c < cols - 1 ? `<line x1="${vx + stepX}" y1="${vy}" x2="${vx + stepX}" y2="${vy + ph / s}" stroke="#d00" stroke-dasharray="6 4" stroke-width="1" vector-effect="non-scaling-stroke"/>` : '',
          r < rows - 1 ? `<line x1="${vx}" y1="${vy + stepY}" x2="${vx + pw / s}" y2="${vy + stepY}" stroke="#d00" stroke-dasharray="6 4" stroke-width="1" vector-effect="non-scaling-stroke"/>` : '',
        ].join('');
        const loc = Array.from({ length: rows }, (_, rr) =>
          `<tr>${Array.from({ length: cols }, (_, cc) => `<td style="width:.18in;height:.13in;border:1px solid #555;background:${rr === r && cc === c ? '#333' : '#fff'}"></td>`).join('')}</tr>`,
        ).join('');
        out.push(
          sheet(
            `Quilt map poster: ${esc(name)}, sheet ${r * cols + c + 1} of ${cols * rows}`,
            `<table style="display:inline-table;vertical-align:middle;margin-right:8px">${loc}</table>row ${r + 1}, column ${c + 1} · ${Math.round(s * 100)}% of quilt size`,
            `${mapSvg(a, { width: pw, view, extra: marks })}<div class="small muted" style="margin-top:4px">${c > 0 || r > 0 ? 'Trim the ' + [c > 0 ? 'left' : '', r > 0 ? 'top' : ''].filter(Boolean).join(' and ') + ' edge and lay it on the red dashed line of the sheet before. ' : ''}${c < cols - 1 || r < rows - 1 ? 'Red dashed line: where the next sheet goes.' : ''} Key on sheet 1 of the map.</div>`,
            true,
          ),
        );
      }
    return out.join('');
  };
  sheetNo = 0;
  writeFileSync(
    `${OUT}/map.html`,
    page(
      'Quilt map',
      mapSheet(M, M.quilt.notecard.name) +
        poster(M, M.quilt.notecard.name, 2, 2) +
        mapSheet(W, W.quilt.notecard.name),
    ),
  );

  // ===== As you go =====
  const asYouGo = (a: Analysis, days: string[]) => {
    const set = new Set(days);
    const mine = a.pieces.filter((p) => p.date && set.has(p.date));
    const slots = new Set(mine.map((p) => p.slotId));
    const blocks = a.blocks.filter((b) => slots.has(b.slotId));
    // Zoom: the blocks holding the days.
    const bx = bounds(blocks.flatMap((b) => [[b.box[0], b.box[1]], [b.box[2], b.box[3]]] as Pt[]));
    const zoom: [number, number, number, number] = [bx[0] - 0.4, bx[1] - 0.05, bx[2] + 0.4, bx[3] + 0.05];
    // Identical pieces in the same fabric together.
    const groups = new Map<string, { range?: string; cut: string; letter: string; label: string; n: number; days: string[] }>();
    for (const p of mine) {
      const b = a.blocks.find((x) => x.slotId === p.slotId)!;
      const cut = cutText(p.piece);
      const key = `${p.range}|${cut}`;
      const g = groups.get(key) ?? { range: p.range, cut, letter: p.letter, label: b.label, n: 0, days: [] };
      g.n++;
      g.days.push(`${short(p.date!)}${a.values.length > 1 ? ' ' + a.values[p.q!] : ''}`);
      groups.set(key, g);
    }
    const dayRows = days
      .flatMap((d) =>
        a.values.map((v, q) => {
          const ps = mine.filter((p) => p.date === d && p.q === q);
          if (!ps.length) return '';
          const p = ps[0]!;
          const b = a.blocks.filter((x) => ps.some((pp) => pp.slotId === x.slotId)).map((x) => x.label).join(', ');
          return `<tr><td class="num">${Number(d.slice(8))}</td><td>${weekday(d)} ${short(d)}</td><td>${a.values.length > 1 ? esc(v) + ': ' : ''}${p.value ?? ''} ${esc(a.quilt.data!.slots[q]!.unit ?? '')}</td><td>${p.range ? `<span class="sw" style="background:${css(p.range)}"></span> ${esc(nameOf(p.range))}` : ''}</td><td>${ps.length} × ${esc(p.letter)}</td><td>${esc(b)}</td></tr>`;
        }),
      )
      .join('');
    const cutRows = [...groups.values()]
      .map(
        (g) =>
          `<tr><td><span class="sw big" style="background:${g.range ? css(g.range) : '#fff'}"></span></td><td><b>${esc(g.range ? nameOf(g.range) : '?')}</b></td><td>Cut <b>${g.n}</b>: ${esc(g.cut)}</td><td>piece ${esc(g.letter)}</td><td class="small">${g.days.join(', ')}</td></tr>`,
      )
      .join('');
    const pieceStrip = mine
      .map((p) => {
        const [x0, y0, x1, y1] = bounds(p.piece.poly);
        const w = x1 - x0;
        const h = y1 - y0;
        const s = 0.55 / Math.max(w, h);
        return `<div style="text-align:center;font-size:8pt"><svg viewBox="${x0} ${y0} ${w} ${h}" width="${(w * s).toFixed(2)}in" height="${(h * s).toFixed(2)}in" style="display:block;margin:0 auto 2px;overflow:visible"><path d="${dPath(p.piece.poly)}" fill="${p.range ? css(p.range) : '#fff'}" stroke="#000" stroke-width="1" vector-effect="non-scaling-stroke"/></svg><b>${Number(p.date!.slice(8))}</b>${a.values.length > 1 ? ' ' + esc(a.values[p.q!]![0]!) : ''}</div>`;
      })
      .join('');
    return { zoom, dayRows, cutRows, pieceStrip, blocks };
  };
  const ayg = (a: Analysis, name: string, width: number) => {
    const x = asYouGo(a, NEW_DAYS);
    return sheet(
      `As you go: ${short(NEW_DAYS[0]!)} to ${short(NEW_DAYS.at(-1)!)}`,
      `${esc(name)} · ${NEW_DAYS.length} new days`,
      `<p class="sub" style="margin:0 0 6px">New days bold, days entered before faded. Color them in on your quilt map, then cut and sew.</p>
      ${mapSvg(a, { width, mode: 'new', highlight: new Set(NEW_DAYS) })}
      <h2>Where they go</h2>
      ${mapSvg(a, { width: fitW(x.zoom, 7.5, 1.9), view: x.zoom, mode: 'new', highlight: new Set(NEW_DAYS), letters: true })}
      <h2>The days</h2>
      <table class="grid tight" style="width:100%"><thead><tr><th>Day</th><th>Date</th><th>Value</th><th>Range</th><th>Pieces</th><th>Block</th></tr></thead><tbody>${x.dayRows}</tbody></table>
      <h2>Cut</h2>
      <div class="row"><table class="grid"><tbody>${x.cutRows}</tbody></table><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">${x.pieceStrip}</div></div>
      <p class="small muted">Seam allowance ¼″ included; cuts rounded up to ⅛″. Sew each piece in its place, in day order, beside the day before.</p>`,
    );
  };
  sheetNo = 0;
  writeFileSync(
    `${OUT}/as-you-go.html`,
    page('As you go', ayg(M, M.quilt.notecard.name, 4.8) + ayg(W, W.quilt.notecard.name, 5.6)),
  );

  // ===== Block by block =====
  const blockSheet = (a: Analysis, k: number, opts: { width: number }) => {
    const plan = a.quilt.data!;
    const info = numberInfo(plan, k)!;
    const bs = a.blocks.filter((b) => b.k === k);
    const slots = new Set(bs.map((b) => b.slotId));
    const bx = bounds(bs.flatMap((b) => [[b.box[0], b.box[1]], [b.box[2], b.box[3]]] as Pt[]));
    const pad = 0.15;
    const view: [number, number, number, number] = [bx[0] - pad, bx[1] - pad, bx[2] + pad, bx[3] + pad];
    const mine = a.pieces.filter((p) => slots.has(p.slotId));
    const days = [...new Set(mine.filter((p) => p.date).map((p) => p.date!))].sort();
    const rows = days
      .flatMap((d) =>
        a.values.map((v, q) => {
          const ps = mine.filter((p) => p.date === d && p.q === q);
          if (!ps.length) return '';
          const p = ps[0]!;
          const isDone = done.has(d);
          const pieces = ps.map((pp) => `${pp.letter}${Number(d.slice(8))}`).join(', ');
          const val = p.value !== undefined && p.value !== null ? `${p.value} ${esc(plan.slots[q]!.unit ?? '')}` : '<span class="write"></span>';
          const range = p.range
            ? `<span class="sw" style="background:${css(p.range)}"></span> ${esc(scaleOf(a, q).find((e) => fillKey(e.fill) === p.range)?.text ?? '')}`
            : `<span class="circles">${scaleOf(a, q).map((e) => `<span class="sw" style="background:${css(fillKey(e.fill))}"></span>`).join('')}</span>`;
          return `<tr class="${isDone ? 'done' : ''}"><td class="num">${Number(d.slice(8))}</td><td>${weekday(d)} ${short(d)}</td>${a.values.length > 1 ? `<td>${esc(v)}</td>` : ''}<td>${val}</td><td>${range}</td><td>${pieces}</td><td>${p.range ? esc(nameOf(p.range)) : ''}</td><td><span class="box${isDone ? ' on' : ''}"></span></td></tr>`;
        }),
      )
      .join('');
    const own = mine.filter((p) => p.fixed);
    const ownRows = [...new Map(own.map((p) => [`${p.fixed}|${cutText(p.piece)}|${p.past}`, p])).values()]
      .map((p) => {
        const n = own.filter((o) => o.fixed === p.fixed && cutText(o.piece) === cutText(p.piece)).length;
        return `<li>${p.past ? 'Past the month: ' : ''}${n} × ${esc(p.letter)}, ${esc(cutText(p.piece))}, <span class="sw faint" style="background:${css(p.fixed!)}"></span> ${esc(nameOf(p.fixed!))}</li>`;
      })
      .join('');
    const sizes = [...new Map(mine.filter((p) => p.date).map((p) => [p.letter, cutText(p.piece)]))].map(([l, c]) => `${l}: cut ${c}`).join(' · ');
    return sheet(
      `Block by block: ${esc(info.label)}`,
      `${esc(a.quilt.notecard.name)} · Block ${k} · ${info.len} days · ${short(placeDate(plan, info.first))} to ${short(placeDate(plan, info.first + info.len - 1))}`,
      `<div class="row" style="align-items:center"><div>${mapSvg(a, { width: fitW(view, opts.width, 3), view, letters: true, focus: slots, blockLabels: bs.length > 1 })}</div></div>
      <div class="row" style="margin-top:6px;align-items:flex-start"><div style="flex:1"><p class="small" style="margin:2px 0">Each piece shows its day and letter. ${esc(sizes)}. Seam allowance ¼″ included.</p>${ownRows ? `<div class="small"><b>Not on any day:</b><ul>${ownRows}</ul></div>` : ''}</div>
      <div><div class="small muted">Where it is</div>${mapSvg(a, { width: 1.6, focus: slots, blockLabels: false })}</div></div>
      <table class="grid tight" style="width:100%;margin-top:6px"><thead><tr><th>Day</th><th>Date</th>${a.values.length > 1 ? '<th>Value</th>' : ''}<th>${a.values.length > 1 ? 'Reading' : esc(a.values[0] ?? 'Value')}</th><th>Range (circle one)</th><th>Pieces</th><th>Fabric</th><th>Done</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  };
  sheetNo = 0;
  writeFileSync(
    `${OUT}/block-by-block.html`,
    page('Block by block', blockSheet(M, 1, { width: 7.5 }) + blockSheet(W, 3, { width: 5.2 })),
  );

  // ===== Cut ahead: cut list and numbered templates =====
  const dataPieces = M.pieces.filter((p) => p.date);
  const shapes = templates(dataPieces.map((p) => ({ ...p.piece, fill: 'data' })));
  const shapeRows = shapes
    .map((t) => {
      const n = t.counts.get('data') ?? 0;
      const sample = dataPieces.find((p) => shapeKey(p.piece.poly) === shapeKey(t.poly))!;
      const blocksWith = [...new Set(dataPieces.filter((p) => shapeKey(p.piece.poly) === shapeKey(t.poly)).map((p) => M.blocks.find((b) => b.slotId === p.slotId)!.label))];
      const [x0, y0, x1, y1] = bounds(t.poly);
      return `<tr><td><b>${t.letter}</b></td><td><svg viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" width="${((x1 - x0) * 0.3).toFixed(2)}in" height="${((y1 - y0) * 0.3).toFixed(2)}in"><path d="${dPath(t.poly)}" fill="#fff" stroke="#000" stroke-width="1" vector-effect="non-scaling-stroke"/></svg></td><td>${len(x1 - x0)} × ${len(y1 - y0)} finished</td><td>Cut <b>${n}</b>: ${esc(cutText(sample.piece))}</td><td class="small">${blocksWith.join(', ')}</td></tr>`;
    })
    .join('');
  const fixedPieces = M.pieces.filter((p) => p.fixed).map((p) => ({ ...p.piece, fill: p.fixed! }));
  const plan = cutPlan(fixedPieces, SEAM, STEP, USABLE);
  const fixedRows = plan
    .map(
      (l) =>
        `<tr><td><span class="sw" style="background:${css(l.fill)}"></span> ${esc(nameOf(l.fill))}</td><td>${l.count} × ${len(l.cut.cut[0])} × ${len(l.cut.cut[1])}</td><td class="small">${l.pieced ? 'pieced strips' : `${l.strips} strip${l.strips > 1 ? 's' : ''} ${len(l.stripWidth)} wide`}</td></tr>`,
    )
    .join('');
  // Templates, true size, each with its day numeral: the place on the map.
  const tplItems = dataPieces
    .slice()
    .sort((a, b) => a.day! - b.day!)
    .map((p) => {
      let cut = offset(p.piece.poly, SEAM);
      let sew = p.piece.poly;
      let [x0, y0, x1, y1] = bounds(cut);
      if (y1 - y0 > x1 - x0) {
        const rot = (q: Pt[]) => q.map(([x, y]) => [y, -x] as Pt);
        cut = rot(cut);
        sew = rot(sew);
        [x0, y0, x1, y1] = bounds(cut);
      }
      const mv = (q: Pt[]) => q.map(([x, y]) => [x - x0, y - y0] as Pt);
      const b = M.blocks.find((x) => x.slotId === p.slotId)!;
      const label = short(p.date!).startsWith(b.label) ? short(p.date!) : `${b.label} · ${short(p.date!)}`;
      return { p, cut: mv(cut), sew: mv(sew), w: x1 - x0, h: y1 - y0, label };
    });
  const PW = 7.5;
  const PH = 9.4;
  const gap = 0.12;
  const tplPages: string[][] = [[]];
  let cx = 0;
  let cy = 0;
  let rowH = 0;
  for (const t of tplItems) {
    if (cx + t.w > PW) {
      cx = 0;
      cy += rowH + gap;
      rowH = 0;
    }
    if (cy + t.h > PH) {
      tplPages.push([]);
      cx = 0;
      cy = 0;
      rowH = 0;
    }
    const n = Number(t.p.date!.slice(8));
    const [sx0, sy0, sx1, sy1] = bounds(t.sew);
    const mid: Pt = [(sx0 + sx1) / 2, (sy0 + sy1) / 2];
    tplPages.at(-1)!.push(
      `<g transform="translate(${cx} ${cy})"><path d="${dPath(t.cut)}" fill="#fff" stroke="#000" stroke-width="1.1" vector-effect="non-scaling-stroke"/><path d="${dPath(t.sew)}" fill="none" stroke="#666" stroke-width=".8" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>
      <text x="${sx0 + 0.08}" y="${mid[1]}" font-size="0.42" font-weight="700" dominant-baseline="central">${n}</text>
      <text x="${sx0 + 0.78}" y="${mid[1] - 0.1}" font-size="0.15" font-weight="700">${esc(t.label)}</text>
      <text x="${sx0 + 0.78}" y="${mid[1] + 0.12}" font-size="0.12" fill="#444">piece ${esc(t.p.letter)} · day ${t.p.day} of ${total}</text>
      <text x="${sx1 - 0.05}" y="${sy1 - 0.06}" font-size="0.09" fill="#666" text-anchor="end">SA ¼″</text></g>`,
    );
    cx += t.w + gap;
    rowH = Math.max(rowH, t.h);
  }
  const tplSheets = () => tplPages
    .slice(0, 2)
    .map((g, i) => {
      const first = tplItems[tplPages.slice(0, i).reduce((s, x) => s + x.length, 0)]!;
      const last = tplItems[tplPages.slice(0, i + 1).reduce((s, x) => s + x.length, 0) - 1]!;
      return sheet(
        `Cut ahead: templates, page ${i + 1} of ${tplPages.length}`,
        `${short(first.p.date!)} to ${short(last.p.date!)} · true size, print at 100%`,
        `<svg viewBox="0 0 ${PW} ${PH}" width="${PW}in" height="${PH}in" font-family="Helvetica, Arial, sans-serif">${g.join('')}</svg>`,
        false,
        'Check: this line is 1″ long <span style="display:inline-block;width:1in;border-top:2px solid #000;vertical-align:middle"></span>',
      );
    })
    .join('');
  sheetNo = 0;
  writeFileSync(
    `${OUT}/cut-ahead.html`,
    page(
      'Cut ahead',
      sheet(
        'Cut ahead: every piece, uncolored',
        `${esc(M.quilt.notecard.name)} · ${total} days`,
        `<p class="sub">Cut every data piece now from plain templates. Each one carries its day numeral, the same number as on the quilt map, so you know where it goes. Pick its fabric when the day's value comes in: color the map, then cut that day from the range's fabric.</p>
        <h2>Data pieces, counted per shape</h2>
        <table class="grid"><thead><tr><th>Piece</th><th>Shape</th><th>Size</th><th>Cut (any fabric, decided later)</th><th>Blocks</th></tr></thead><tbody>${shapeRows}</tbody></table>
        <p class="small muted">The numbered templates on the next pages are one per day: pin each to its piece, or write the numeral on the back of the cut piece with a fabric pen.</p>
        <h2>Not data (same every day)</h2>
        <table class="grid"><thead><tr><th>Fabric</th><th>Cut</th><th>From</th></tr></thead><tbody>${fixedRows}</tbody></table>
        <h2>Fabric per range</h2>
        <p class="small">You won't know how much of each range you need until the year is done. The app's Print yardage gives a worst case per range from the sample year. Ranges: ${scaleOf(M, 0).map((e) => `<span class="sw" style="background:${css(fillKey(e.fill))}"></span> ${esc(e.text)} ${esc(nameOf(fillKey(e.fill)))}`).join(' · ')}.</p>
        <h2>How the three sheets work together</h2>
        <ul class="small"><li><b>Templates</b> (next pages): one per day, numeral in big type.</li><li><b>Quilt map</b>: color a day in when its value comes in. That colored piece says which fabric the template goes on.</li><li><b>Workbook</b>: write the value and circle the range, if you'd rather keep numbers than colors.</li></ul>`,
      ) + tplSheets(),
    ),
  );

  // ===== Workbook (table form) =====
  const wbSheet = (month: number) => {
    const days = placeDays(monthsQ!.data!).filter((d) => Number(d.slice(5, 7)) === month);
    const b = M.blocks.find((x) => x.label === MONTHS[month - 1])!;
    const rows = days
      .map((d) => {
        const p = M.pieces.find((pp) => pp.date === d)!;
        const has = p.value !== undefined && p.value !== null;
        const isDone = done.has(d);
        const ranges = scaleOf(M, 0);
        const circle = has
          ? `<span class="sw" style="background:${css(p.range!)}"></span> ${esc(ranges.find((e) => fillKey(e.fill) === p.range)?.text ?? '')} · ${esc(nameOf(p.range!))}`
          : `<span class="circles">${ranges.map((e) => `<span class="sw" style="background:${css(fillKey(e.fill))}"></span>`).join('')}</span>`;
        return `<tr class="${isDone ? 'done' : ''}"><td class="num">${Number(d.slice(8))}</td><td>${weekday(d)}</td><td>${p.letter}${Number(d.slice(8))}</td><td>${has ? `${p.value} °F` : '<span class="write"></span>'}</td><td>${circle}</td><td><span class="box${isDone ? ' on' : ''}"></span></td></tr>`;
      })
      .join('');
    return sheet(
      `Workbook: ${MONTHS[month - 1]} 2027`,
      `${esc(M.quilt.notecard.name)} · ${b.label} block · ${days.length} days`,
      `<table class="grid tight" style="width:100%"><thead><tr><th>Day</th><th></th><th>Piece</th><th>High (write it)</th><th>Range: circle one<br><span class="circles">${scaleOf(M, 0).map((e, i) => `<span class="lab">${i === 0 ? '&lt;' : ''}${(e.text.match(/\d+/) ?? [''])[0]}</span>`).join('')}</span></th><th>Done</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="small muted" style="margin-top:6px">Then color the day's piece on the quilt map. Filled boxes: made. Ranges in order: ${scaleOf(M, 0).map((e) => `${esc(e.text)} ${esc(nameOf(fillKey(e.fill)))}`).join(' · ')}.</p>`,
    );
  };
  sheetNo = 0;
  writeFileSync(`${OUT}/workbook.html`, page('Workbook', wbSheet(1) + wbSheet(2)));

  // ===== Progress =====
  const doneCount = done.size;
  const waiting = [...entered].filter((d) => !done.has(d)).sort();
  const next = placeDays(monthsQ!.data!).find((d) => !entered.has(d))!;
  const perMonth = MONTHS.map((m, i) => {
    const ds = placeDays(monthsQ!.data!).filter((d) => Number(d.slice(5, 7)) === i + 1);
    const n = ds.filter((d) => done.has(d)).length;
    return `<div style="display:flex;gap:6px;align-items:center"><span style="width:.35in">${m}</span><div style="width:2in;height:.12in;border:1px solid #444;position:relative"><div style="position:absolute;inset:0;width:${(n / ds.length) * 100}%;background:#444"></div></div><span>${n} of ${ds.length}</span></div>`;
  }).join('');
  sheetNo = 0;
  writeFileSync(
    `${OUT}/progress.html`,
    page(
      'Progress',
      sheet(
        'Progress',
        `${esc(M.quilt.notecard.name)} · as of ${short(NEW_DAYS.at(-1)!)} 2027`,
        `<div class="row"><div><div style="font-size:30pt;font-weight:700;line-height:1">${doneCount}<span style="font-size:14pt" class="muted"> of ${total} days made</span></div>
        <p>Entered, not made yet: <b>${waiting.map(short).join(', ')}</b><br>Next value to enter: <b>${weekday(next)} ${short(next)}</b></p></div></div>
        ${mapSvg(M, { width: 6.4, mode: 'progress', done })}
        <div class="row small" style="margin:6px 0 4px"><span><span class="sw" style="background:${css(M.pieces.find((p) => p.date === '2027-01-01')!.range!)}"></span> made, in its fabric</span><span><span class="sw" style="border:1.5px solid #000;background:repeating-linear-gradient(45deg,#fff 0 3px,#555 3px 4.5px)"></span> entered, still to make</span><span><span class="sw" style="background:#fff;border-color:#bbb"></span> open</span></div>
        <h2>By block</h2><div class="small" style="display:grid;grid-template-columns:1fr 1fr;grid-auto-flow:column;grid-template-rows:repeat(6,auto);gap:3px 20px">${perMonth}</div>`,
      ),
    ),
  );

  // ===== Cover =====
  const thumbs = [
    ['map.html', 'Quilt map', 'Color by number, one sheet or a 2 × 2 poster. The weeks quilt too.'],
    ['as-you-go.html', 'As you go', 'Jan 11 to 13 entered: the map with them bold, their pieces and cuts.'],
    ['block-by-block.html', 'Block by block', 'January, and Week 2 (High and Low): letters, days, day table.'],
    ['cut-ahead.html', 'Cut ahead', 'Every piece counted per shape, then numbered true size templates.'],
    ['workbook.html', 'Workbook', 'January and February as a table: write the value, circle the range.'],
    ['progress.html', 'Progress', 'Done days filled on a small map, counts per block.'],
  ];
  sheetNo = 0;
  writeFileSync(
    `${OUT}/index.html`,
    page(
      'Quilt map direction',
      sheet(
        'Quilt map: color by number',
        'Spec 041 printout proposal',
        `<div class="row"><div style="flex:1">
        <p style="font-size:11pt;margin-top:0">The quilt itself is the workbook. You print one big uncolored map of the whole quilt, every data piece marked with its day. When a day's value comes in, you look up its range in the key and color the piece in with a pencil. The quilt grows on paper as it grows on the wall, and the map always says where any piece goes.</p>
        <p>Every other sheet points back to the map: As you go shows the new days bold on it, Block by block zooms into one block of it, and the Cut ahead templates carry the same day numerals.</p></div>
        <div>${mapSvg(M, { width: 2.3, blockLabels: false })}</div></div>
        <h2>Sheets</h2>
        <div class="tiles">${thumbs.map(([h, t, s]) => `<a class="card" href="${h}" style="color:inherit;text-decoration:none"><b>${t}</b><br><span class="small muted">${s}</span></a>`).join('')}</div>
        <h2>How this answers the open questions</h2>
        <ul class="small">
        <li><b>Where Make lives:</b> a third quilt editor tab, Make, beside Design and Print. The map is its main picture (the Design canvas with numerals, colored by real entries only), with As you go, Cut ahead and Block by block as its views; each view has a Print button that makes these sheets.</li>
        <li><b>Done marks:</b> in the file (a format bump: a done date per day). The map is the quilter's record of the year; a done mark on one device and not on the laptop would make the printed progress page lie. Small cost: one optional date per day.</li>
        <li><b>As you go or Cut ahead:</b> just two views over the same map and entries, not a saved choice. A quilter often cuts ahead the common ranges and goes as she goes for the rest; the map serves both.</li>
        <li><b>Cut ahead pieces:</b> labeled per day. The day numeral is what ties a cut piece to its place on the map, so each template carries it. The cut list still counts per shape (365 × A) for the rotary cutter.</li>
        <li><b>Joining blocks:</b> stop at the block, but the map shows the whole quilt, so the joining order is visible; a one line "join to the block on its left" can come later with quilt as you go.</li></ul>
        <h2>Trade-offs</h2>
        <ul class="small">
        <li>Small pieces get small numerals: on one Letter sheet a ½″ strip of a 40″ quilt prints about ⅛″ wide. The poster fixes it but costs 4 sheets and tape.</li>
        <li>Coloring by hand is a second record beside the app; if a value changes later, the paper is wrong until reprinted.</li>
        <li>Pencils won't match fabrics. The key's "your pencil" column is the quilter's own legend.</li>
        <li>Per day templates for 365 days is about ${tplPages.length} pages of paper. Fine for strips; for bigger shapes, a numbered sticker per piece would be cheaper.</li>
        <li>Black and white printing works for the map (outlines, numerals); range swatches need color or the written range text.</li></ul>
        <h3>Made from</h3><p class="small muted">test/fixtures/formats/demo-v10.rrq: Data Quilt (months, 12 month strips) and Data Weeks, Two Values. Pieces, letters, day numerals, cut sizes and range colors come from the app's model code (quiltPieces, templates, cutFor, cutPlan, dayOf, scaleFill). Entries for Jan 1 to 13 and done marks through Jan 10 are made up for the demo.</p>`,
      ),
    ),
  );
});
