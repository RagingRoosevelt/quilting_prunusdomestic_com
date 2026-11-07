// Throwaway (spec 041 exploration, "Calendar journal"): builds the Make printouts as static HTML in
// explore/041/ from the demo project's data quilts, with the real model code.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { allPatches } from '@/model/blocks/patches';
import { fillKey, resolveColoring } from '@/model/coloring';
import {
  dataNumbers,
  dayOf,
  numberInfo,
  placeDays,
  placesOf,
  scaleEntries,
  scaleFill,
  seriesOf,
} from '@/model/data-quilt';
import { paintLabel, SLOT_NAMES } from '@/model/data-paint';
import { flattenLoop, pathToSegs, type Pt } from '@/model/geometry/path';
import { parseProject } from '@/model/io';
import { generateFor, type Slot } from '@/model/layout/slots';
import { PLAIN_BLOCK } from '@/model/plain';
import { blockPieces, quiltPieces, templates, type Piece } from '@/model/print/pieces';
import { fmtLen } from '@/model/print/format';
import { bounds, offset, roomiest, shapeKey } from '@/model/print/polygon';
import { cutFor, type Cut } from '@/model/print/rotary';
import type { Block } from '@/model/schema/block';
import type { DataPlan, ValueSlot } from '@/model/schema/data-quilt';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';

const OUT = 'explore/041';
const SEAM = 0.25;
const STEP = 0.125;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Plausible January 2027 highs and lows (°F) for the first 13 days: "some days entered".
const HIGHS = [28, 31, 35, 22, 18, 25, 33, 38, 41, 36, 34, 29, 27];
const LOWS = [14, 17, 21, 8, 3, 9, 19, 24, 28, 22, 20, 15, 12];

let doc: RrqDoc;
const L = (x: number) => fmtLen(x, 'in');
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const utc = (key: string) => new Date(`${key}T00:00:00Z`);
const monthOf = (key: string) => utc(key).getUTCMonth();
const dom = (key: string) => utc(key).getUTCDate();
const wd = (key: string) => utc(key).getUTCDay();
const shortDate = (key: string) => `${MONTHS[monthOf(key)]!.slice(0, 3)} ${dom(key)}`;

// ---- colors ----------------------------------------------------------------------------------
function fillInfo(key: string): { name: string; css: string; dark: boolean } {
  if (key.startsWith('color:')) {
    const c = doc.project.palette.colors.find((x) => x.id === key.slice(6));
    if (c && 'rgb' in c && c.rgb) {
      const [r, g, b] = c.rgb as [number, number, number];
      return {
        name: c.notecard.name,
        css: `rgb(${r},${g},${b})`,
        dark: 0.299 * r + 0.587 * g + 0.114 * b < 140,
      };
    }
  }
  return { name: key, css: '#ccc', dark: false };
}

// ---- the model: every data place of a quilt, as day steps ---------------------------------------
interface Item {
  piece: Piece;
  letter: string;
  cut: Cut;
  /** Day (1-based place day), undefined past the number's days, null: not a data piece. */
  day: number | undefined | null;
  /** Quilt value (0-3) it reads. */
  value: number;
  numeral: string;
  spot: Pt;
}
interface Space {
  slot: Slot;
  block: Block;
  n: number;
  label: string;
  blockNo: number;
  items: Item[];
}

function build(q: Quilt) {
  const plan = q.data!;
  const gen = generateFor(q);
  const blocks = new Map(doc.project.blocks.map((b) => [b.id, b]));
  // Block numbers as the quilt printout gives them (template letters 1A, 2A...).
  const nums = new Map<string, number>();
  for (const s of gen.slots) {
    const c = q.layers[0].slots[s.id];
    const b = c && blocks.get(c.block);
    if (!b || b.id === PLAIN_BLOCK || (b.notecard.tags?.includes('system') && !b.data?.of))
      continue;
    if (!nums.has(b.id)) nums.set(b.id, nums.size + 1);
  }
  const slotById = new Map(gen.slots.map((s) => [s.id, s]));
  const spaces: Space[] = plan.places.map((place) => {
    const slot = slotById.get(place.space)!;
    const content = q.layers[0].slots[place.space]!;
    const block = blocks.get(content.block)!;
    const coloring = resolveColoring(q.colorings[content.coloring], block)!;
    // shortcut: block drawn in its space's own axes, rotation/flip ignored (none in the demo).
    const pieces = blockPieces(block, slot.size, coloring);
    const blockNo = nums.get(block.id)!;
    const letters = new Map(
      templates(pieces, String(blockNo)).map((t) => [shapeKey(t.poly), t.letter]),
    );
    const patches = allPatches(block);
    const items = pieces.map((piece, i): Item => {
      const f = coloring.fills[patches[i]!.id];
      const paint = f && 'data' in f ? f.data : undefined;
      return {
        piece,
        letter: letters.get(shapeKey(piece.poly))!,
        cut: cutFor(piece, SEAM, STEP),
        day: paint ? dayOf(plan, place.n, paint) : null,
        value: paint ? seriesOf(place, paint.slot ?? 0) : -1,
        numeral: paint ? paintLabel(paint) : '',
        spot: roomiest(piece.poly).p,
      };
    });
    return {
      slot,
      block,
      n: place.n,
      label: numberInfo(plan, place.n)!.label,
      blockNo,
      items,
    };
  });
  return { plan, gen, spaces, days: placeDays(plan) };
}
type Model = ReturnType<typeof build>;

/** A day's value for quilt value `v`, its range index and fill key. */
function reading(plan: DataPlan, key: string, v: number) {
  const s = plan.slots[v]!;
  const value = plan.entries[key]?.[v];
  const fill = value === null || value === undefined ? undefined : scaleFill(s, value);
  const entries = scaleEntries(s);
  const i = fill ? entries.findIndex((e) => e.fill === fill) : -1;
  return {
    s,
    value,
    i,
    fill: i >= 0 ? fillKey(entries[i]!.fill) : undefined,
    range: i >= 0 ? entries[i]!.text : '',
  };
}

/** Short code printed in each range swatch, so it reads in black and white. */
function code(s: ValueSlot, i: number) {
  if (s.kind === 'category') return s.categories[i]!.name.slice(0, 3);
  const r = s.ranges[i]!;
  const n = s.ranges.length;
  return n > 1 && i === 0 ? `<${r.to}` : n > 1 && i === n - 1 ? `${r.from}+` : `${r.from}`;
}

/** The pieces of day `d` (place day), per space. */
const dayItems = (m: Model, d: number) =>
  m.spaces
    .map((sp) => ({ sp, items: sp.items.filter((it) => it.day === d) }))
    .filter((x) => x.items.length);

const cutText = (c: Cut) => {
  const [a, b] = c.cut;
  if (c.kind === 'square') return `${L(a)} square`;
  if (c.kind === 'rect') return `${L(b)} × ${L(a)}`;
  if (c.kind === 'hst') return `${L(a)} square, cut once`;
  if (c.kind === 'qst') return `${L(a)} square, cut twice`;
  return `template`;
};
const kindName = (c: Cut) =>
  c.kind === 'rect'
    ? c.finished[0] / c.finished[1] > 3
      ? 'strip'
      : 'rectangle'
    : c.kind === 'template'
      ? 'piece'
      : c.kind === 'hst'
        ? 'triangle'
        : c.kind;

// ---- drawing ----------------------------------------------------------------------------------
const dPath = (poly: Pt[]) =>
  'M' + poly.map(([x, y]) => `${x.toFixed(4)} ${y.toFixed(4)}`).join('L') + 'Z';

/** A data block drawn: entered days in their fabric, open days blank, numerals and letters. */
function blockSvg(
  m: Model,
  sp: Space,
  opts: { width: string; hi?: Set<number>; letters?: boolean; color?: boolean; maxH?: string },
) {
  const [w, h] = sp.slot.size;
  const unit = Math.min(...sp.items.map((it) => Math.min(...bboxWH(it.piece.poly))));
  const fs = Math.min(unit * 0.42, h * 0.16);
  const body = sp.items
    .map((it) => {
      let fill = '#fff';
      let dark = false;
      if (it.day === undefined) {
        const f = fillInfo(fillKey(m.plan.filler));
        fill = `url(#past)`;
        void f;
      } else if (it.day !== null && opts.color !== false) {
        const r = reading(m.plan, m.days[it.day - 1]!, it.value);
        if (r.fill) ({ css: fill, dark } = fillInfo(r.fill));
      } else if (it.day === null) {
        ({ css: fill, dark } = fillInfo(it.piece.fill));
      }
      const hi = it.day && opts.hi?.has(it.day);
      const [x, y] = it.spot;
      const txt = dark ? '#fff' : 'var(--ink)';
      const vertical = bboxWH(it.piece.poly)[1] > bboxWH(it.piece.poly)[0] * 2;
      const label =
        it.day === undefined
          ? ''
          : `<text x="${x}" y="${vertical ? y - fs * 0.6 : y}" font-size="${fs}" fill="${txt}" class="num">${esc(it.numeral)}</text>` +
            (opts.letters !== false
              ? `<text x="${x}" y="${vertical ? y + fs * 1.1 : y + fs * 1.05}" font-size="${fs * 0.7}" fill="${txt}" class="let">${esc(it.letter)}</text>`
              : '');
      return { hi, svg: `<path d="${dPath(it.piece.poly)}" fill="${fill}" class="${hi ? 'hi' : ''}" />${label}` };
    })
    .sort((a, b) => Number(!!a.hi) - Number(!!b.hi))
    .map((x) => x.svg)
    .join('');
  const sw = Math.max(w, h) / 400;
  return `<svg class="block" viewBox="${-sw * 4} ${-sw * 4} ${w + sw * 8} ${h + sw * 8}" style="width:${opts.width};${opts.maxH ? `max-height:${opts.maxH}` : ''}" stroke-width="${sw}">
<defs><pattern id="past" width="${unit / 3}" height="${unit / 3}" patternUnits="userSpaceOnUse"><rect width="${unit / 3}" height="${unit / 3}" fill="#fff"/><path d="M0 ${unit / 3}L${unit / 3} 0" stroke="#999" stroke-width="${sw}"/></pattern></defs>
${body}</svg>`;
}
const bboxWH = (poly: Pt[]) => {
  const [x0, y0, x1, y1] = bounds(poly);
  return [x1 - x0, y1 - y0] as const;
};

/** The quilt in outline with one space (or a few) marked: where this block goes. */
function quiltMap(m: Model, marked: Set<string>, width: string) {
  const [x0, y0, x1, y1] = m.gen.bounds;
  const sw = (x1 - x0) / 300;
  const placed = new Set(m.plan.places.map((p) => p.space));
  const paths = m.gen.slots
    .map((s) => {
      const poly = flattenLoop(pathToSegs(s.outline, [1, 1]), 1e-3);
      const cls = marked.has(s.id) ? 'mark' : placed.has(s.id) ? 'data' : 'other';
      return `<path d="${dPath(poly)}" class="${cls}"/>`;
    })
    .join('');
  return `<svg class="map" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" style="width:${width}" stroke-width="${sw}"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" class="edge"/>${paths}</svg>`;
}

/** A range swatch with its code (circle it by hand; `on` draws the circle as if done). */
function swatch(m: Model, v: number, i: number, size: number, on = false) {
  const s = m.plan.slots[v]!;
  const e = scaleEntries(s)[i]!;
  const { css, dark } = fillInfo(fillKey(e.fill));
  return `<span class="sw${on ? ' on' : ''}" style="--c:${css};--t:${dark ? '#fff' : '#111'};--s:${size}in">${esc(code(s, i))}</span>`;
}

function rangeKey(m: Model, v: number) {
  const s = m.plan.slots[v]!;
  return `<div class="key">${scaleEntries(s)
    .map(
      (e, i) =>
        `<div class="ki">${swatch(m, v, i, 0.24)}<span><b>${esc(fillInfo(fillKey(e.fill)).name)}</b><br>${esc(e.text)}</span></div>`,
    )
    .join('')}</div>`;
}

// ---- page shell ---------------------------------------------------------------------------------
const CSS = `
:root { --ink:#1d2640; --soft:#5b6378; --rule:#c9c2b0; --red:#a8322a; --paper:#fffdf6; --desk:#e7e1d2; --hand:#1b4fa0; }
* { box-sizing:border-box; }
@page { size: letter; margin: 0; }
html, body { margin:0; background:var(--desk); color:var(--ink); font-family: Georgia, 'Iowan Old Style', 'Times New Roman', serif; font-size: 10pt; }
a { color: inherit; }
.desk { display:flex; flex-wrap:wrap; justify-content:center; gap:0.35in; padding:0.35in 16px; }
.sheet { width:8.5in; height:11in; padding:0.5in; background:var(--paper); box-shadow:0 2px 10px rgba(0,0,0,.18); position:relative; overflow:hidden; display:flex; flex-direction:column; }
.sheet.land { width:11in; height:8.5in; }
@media print {
  html, body { background:#fff; }
  .desk { display:block; padding:0; }
  .sheet { box-shadow:none; break-after:page; background:#fff; }
  .noprint { display:none !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
h1, h2, h3 { font-weight: normal; margin:0; }
.mast { display:flex; align-items:flex-end; justify-content:space-between; border-bottom:2px solid var(--ink); padding-bottom:4pt; margin-bottom:8pt; }
.mast h1 { font-size: 30pt; letter-spacing: .02em; line-height:1; }
.mast h1 small { font-size: 13pt; color: var(--red); letter-spacing:.15em; text-transform:uppercase; margin-left: 8pt; }
.mast .meta { text-align:right; font-size:8.5pt; color:var(--soft); line-height:1.35; }
.foot { margin-top:auto; padding-top:6pt; border-top:1px solid var(--rule); font-size:7.5pt; color:var(--soft); display:flex; justify-content:space-between; }
.sw { display:inline-flex; align-items:center; justify-content:center; width:var(--s); height:var(--s); background:var(--c); color:var(--t); font: bold calc(var(--s) * 0.36) / 1 Arial, Helvetica, sans-serif; border:0.6pt solid #333; border-radius:2px; position:relative; letter-spacing:-.02em; }
.sw.on::after { content:''; position:absolute; inset:-35%; border:1.4pt solid var(--hand); border-radius:50%; transform: rotate(-8deg) scale(1.05, .9); }
.key { display:flex; flex-wrap:wrap; gap:4pt 10pt; font-size:7.5pt; line-height:1.2; }
.ki { display:flex; gap:4pt; align-items:center; }
.hand { font-family: 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', 'Comic Neue', cursive; color: var(--hand); }
svg.block path { stroke:#222; }
svg.block path.hi { stroke: var(--red); stroke-width: 2.5px; vector-effect: non-scaling-stroke; }
svg.block text { text-anchor:middle; dominant-baseline:central; font-family: Arial, Helvetica, sans-serif; }
svg.block text.num { font-weight:bold; }
svg.map .edge { fill:#fff; stroke:#999; }
svg.map path { stroke:#666; }
svg.map .other { fill:#eee; }
svg.map .data { fill:#fff; }
svg.map .mark { fill:var(--red); stroke:#000; }
table { border-collapse: collapse; }
.tag { font: bold 7pt Arial, sans-serif; letter-spacing:.08em; text-transform: uppercase; color: var(--red); }
.box { display:inline-block; width:8pt; height:8pt; border:0.8pt solid var(--ink); vertical-align:-1pt; margin-right:2pt; background:#fff; }
.box.x { background: linear-gradient(45deg, transparent 42%, var(--hand) 42%, var(--hand) 58%, transparent 58%), linear-gradient(-45deg, transparent 42%, var(--hand) 42%, var(--hand) 58%, transparent 58%), #fff; }
`;

function page(title: string, css: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${CSS}${css}</style></head><body>
<div class="noprint back"><a href="index.html">‹ Calendar journal</a></div>
<div class="desk">${body}</div></body></html>`;
}
const BACK = `.back { font: 10pt Arial, sans-serif; padding: 10px 16px 0; }`;

const foot = (left: string, right: string) =>
  `<div class="foot"><span>${left}</span><span>${right}</span></div>`;

// ---- workbook: one page per month ------------------------------------------------------------------
function monthCells(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const len = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= len; d++)
    cells.push(
      `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    );
  while (cells.length % 7) cells.push(null);
  return cells;
}

function workbookPage(m: Model, q: Quilt, month: number, year: number) {
  const cells = monthCells(year, month);
  const rows = cells.length / 7;
  const s = m.plan.slots[0]!;
  const nRanges = scaleEntries(s).length;
  const cols = Math.ceil(nRanges / 3);
  const cell = (key: string | null) => {
    if (!key) return `<td class="empty"></td>`;
    const d = m.days.indexOf(key) + 1;
    const groups = dayItems(m, d);
    const letters = groups.flatMap((g) => g.items.map((it) => it.letter));
    const counted = [...new Set(letters)].map((l) => {
      const n = letters.filter((x) => x === l).length;
      return n > 1 ? `${n}×${l}` : l;
    });
    const where = [...new Set(groups.flatMap((g) => g.items.map((it) => `${g.sp.label} · ${it.numeral}`)))];
    const values = [...new Set(groups.flatMap((g) => g.items.map((it) => it.value)))].sort();
    const vals = values
      .map((v) => {
        const r = reading(m.plan, key, v);
        const unit = r.s.unit ?? '';
        const line =
          r.value === undefined || r.value === null
            ? `<span class="line"></span>`
            : `<span class="hand val">${esc(String(r.value))}</span>`;
        const sws = scaleEntries(r.s)
          .map((_, i) => swatch(m, v, i, 0.17, i === r.i))
          .join('');
        return `<div class="v">${values.length > 1 ? `<i>${SLOT_NAMES[v]}</i>` : ''}${line}<span class="u">${esc(unit)}</span></div>
<div class="sws" style="grid-template-columns:repeat(${cols}, 0.17in)">${sws}</div>`;
      })
      .join('');
    const known = values.every((v) => reading(m.plan, key, v).fill);
    return `<td class="${wd(key) === 0 ? 'sun' : ''}"><div class="c">
<div class="top"><b class="dn">${dom(key)}</b><span class="lt">${esc(counted.join(' '))}</span></div>
${vals}
<div class="bot"><span class="wh">${esc(where.join('; '))}</span><span><span class="box${known && d <= 10 ? ' x' : ''}"></span><span class="box${known && d <= 8 ? ' x' : ''}"></span></span></div>
</div></td>`;
  };
  // Two or more values: half a month per page, so each value keeps room to write and circle.
  const per = m.plan.slots.length > 1 ? Math.ceil(rows / 2) : rows;
  const parts = Math.ceil(rows / per);
  const vlabel = m.plan.slots.length > 1
    ? m.plan.slots.map((x, i) => `${SLOT_NAMES[i]} the ${x.label.toLowerCase()}`).join(', ')
    : `the ${s.label.toLowerCase()}`;
  return Array.from({ length: parts }, (_, p) => {
    const body = Array.from(
      { length: Math.min(per, rows - p * per) },
      (_, r) => `<tr>${cells.slice((p * per + r) * 7, (p * per + r) * 7 + 7).map(cell).join('')}</tr>`,
    ).join('');
    return `<section class="sheet wb">
<div class="mast"><h1>${MONTHS[month]}<small>${year}${parts > 1 ? ` · ${p + 1} of ${parts}` : ''}</small></h1><div class="meta">${esc(q.notecard.name)} · workbook<br>Write ${esc(vlabel)}; circle the range, cut from that fabric.</div></div>
<table class="cal" style="--rows:${per}"><thead><tr>${WEEKDAYS.map((w) => `<th>${w.slice(0, 3)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
<div class="legend"><span class="tag">Ranges</span>${rangeKey(m, 0)}</div>
<div class="howto"><span class="box"></span>cut <span class="box"></span>sewn · letters top right: the piece to cut (template letter) · bottom: block and place numeral</div>
${foot(`${esc(q.notecard.name)} · ${m.plan.slots.map((x) => `${esc(x.label)} ${esc(x.unit ?? '')}`).join(', ')}`, `${MONTHS[month]} ${year}`)}
</section>`;
  }).join('');
}
const WB_CSS = `
.cal { width:100%; table-layout:fixed; flex:1; }
.cal th { font: bold 7.5pt Arial, sans-serif; letter-spacing:.12em; text-transform:uppercase; color:var(--soft); padding:2pt 0 3pt; text-align:left; }
.cal th:first-child { color: var(--red); }
.cal td { border:0.75pt solid var(--rule); vertical-align:top; padding:0; height: calc((11in - 1in - 1.95in) / var(--rows)); }
.cal td.empty { background: repeating-linear-gradient(135deg, transparent 0 5px, #efe9db 5px 6px); }
.cal .c { display:flex; flex-direction:column; height:100%; padding:3pt 4pt; gap:2pt; }
.cal .top { display:flex; justify-content:space-between; align-items:baseline; }
.cal .dn { font-size:15pt; font-weight:normal; line-height:1; }
.cal td.sun .dn { color:var(--red); }
.cal .lt { font: bold 7pt Arial, sans-serif; background: var(--ink); color:#fff; padding:0.5pt 3pt; border-radius:2pt; }
.cal .v { display:flex; align-items:flex-end; gap:2pt; height:16pt; }
.cal .v i { font: bold 7pt Arial, sans-serif; color: var(--soft); font-style: normal; }
.cal .line { flex:1; border-bottom:0.75pt solid var(--soft); height: 12pt; }
.cal .val { flex:1; font-size:14pt; line-height:1; border-bottom:0.75pt solid var(--soft); }
.cal .u { font-size:7.5pt; color:var(--soft); }
.cal .sws { display:grid; gap:2.5pt; margin-top:2pt; }
.cal .bot { margin-top:auto; display:flex; justify-content:space-between; align-items:center; gap:3pt; white-space:nowrap; font-size:6.5pt; color:var(--soft); font-family: Arial, sans-serif; }
.legend { margin-top:6pt; display:flex; gap:8pt; align-items:flex-start; }
.howto { font-size:7.5pt; color:var(--soft); margin-top:4pt; }
`;

// ---- year at a glance (progress) ------------------------------------------------------------------
function yearPage(m: Model, q: Quilt, year: number) {
  const months = MONTHS.map((name, mi) => {
    const cells = monthCells(year, mi);
    const td = (key: string | null) => {
      if (!key) return '<td></td>';
      const r = reading(m.plan, key, 0);
      const css = r.fill ? fillInfo(r.fill) : null;
      return `<td style="${css ? `background:${css.css};color:${css.dark ? '#fff' : '#111'}` : ''}">${dom(key)}${css ? `<i>${esc(code(r.s, r.i))}</i>` : ''}</td>`;
    };
    return `<div class="mini"><h3>${name}</h3><table><tr>${'SMTWTFS'
      .split('')
      .map((c) => `<th>${c}</th>`)
      .join('')}</tr>${Array.from(
      { length: cells.length / 7 },
      (_, r) => `<tr>${cells.slice(r * 7, r * 7 + 7).map(td).join('')}</tr>`,
    ).join('')}</table></div>`;
  }).join('');
  return `<section class="sheet">
<div class="mast"><h1>${year}<small>the year</small></h1><div class="meta">${esc(q.notecard.name)}<br>Color in each day once it's sewn.</div></div>
<div class="year">${months}</div>
<div class="legend"><span class="tag">Ranges</span>${rangeKey(m, 0)}</div>
${foot(`${esc(q.notecard.name)} · year at a glance`, `${Object.keys(m.plan.entries).length} days entered`)}
</section>`;
}
const YEAR_CSS = `
.year { display:grid; grid-template-columns:repeat(3, 1fr); gap:14pt 18pt; margin:6pt 0 10pt; flex:1; }
.mini h3 { font-size:12pt; border-bottom:1px solid var(--rule); margin-bottom:3pt; }
.mini table { width:100%; table-layout:fixed; }
.mini th { font: bold 6.5pt Arial, sans-serif; color:var(--soft); }
.mini th:first-child { color:var(--red); }
.mini td { text-align:center; font: 8pt Arial, sans-serif; border:0.5pt solid var(--rule); height:0.28in; line-height:1; }
.mini td i { display:block; font-size:5.5pt; font-style:normal; font-weight:bold; }
`;

// ---- As you go: day slips ------------------------------------------------------------------------
function slip(m: Model, key: string) {
  const d = m.days.indexOf(key) + 1;
  const groups = dayItems(m, d);
  const values = [...new Set(groups.flatMap((g) => g.items.map((it) => it.value)))].sort();
  const rows = values
    .map((v) => {
      const r = reading(m.plan, key, v);
      const f = r.fill ? fillInfo(r.fill) : undefined;
      const mine = groups.flatMap((g) =>
        g.items.filter((it) => it.value === v).map((it) => ({ g, it })),
      );
      const byCut = new Map<string, { n: number; it: Item; where: string[] }>();
      for (const { g, it } of mine) {
        const k = `${it.letter}|${cutText(it.cut)}`;
        const e = byCut.get(k) ?? { n: 0, it, where: [] };
        e.n++;
        e.where.push(`${g.sp.label} place ${it.numeral}`);
        byCut.set(k, e);
      }
      return `<div class="val">
<div class="fab">${r.i >= 0 ? swatch(m, v, r.i, 0.42) : ''}<div><div class="tag">${values.length > 1 ? `Value ${SLOT_NAMES[v]} · ` : ''}${esc(r.s.label)}</div>
<div class="reading"><span class="hand">${esc(String(r.value ?? '?'))}</span> ${esc(r.s.unit ?? '')}</div>
<div class="fname">${f ? `<b>${esc(f.name)}</b> · ${esc(r.range)}` : 'no value yet'}</div></div></div>
<ul>${[...byCut.values()]
        .map(
          (e) =>
            `<li><b class="lt">${esc(e.it.letter)}</b> Cut ${e.n} ${kindName(e.it.cut)}${e.n > 1 ? 's' : ''} ${esc(cutText(e.it.cut))}<br><span class="where">Sew at ${esc(e.where.join(', '))}</span></li>`,
        )
        .join('')}</ul>
${[...new Map(mine.map(({ g }) => [g.sp.slot.id, g.sp])).values()]
  .map(
    (sp) =>
      `<figure>${blockSvg(m, sp, { width: '100%', hi: new Set([d]), letters: false, maxH: '1.1in' })}<figcaption>${esc(sp.label)} · block ${sp.blockNo}, place ${esc(mine.find((x) => x.g.sp === sp)!.it.numeral)} outlined</figcaption></figure>`,
  )
  .join('')}</div>`;
    })
    .join('');
  const dt = utc(key);
  return `<div class="slip">
<div class="head"><span>${MONTHS[dt.getUTCMonth()]}</span><span>${dt.getUTCFullYear()}</span></div>
<div class="day"><div class="big">${dom(key)}</div><div class="wd">${WEEKDAYS[wd(key)]}<br><small>day ${d} of ${m.days.length}</small></div></div>
<div class="vals" style="grid-template-columns:repeat(${values.length}, minmax(0, 1fr))">${rows}</div>
<div class="done"><span class="box"></span>cut <span class="box"></span>sewn <span class="scrap">pin a scrap here</span></div>
</div>`;
}

function slipsPage(m: Model, q: Quilt, keys: string[], note: string) {
  // Cut together: all the days' pieces counted per fabric and shape.
  const tally = new Map<string, { n: number; fill: string; it: Item }>();
  for (const key of keys) {
    const d = m.days.indexOf(key) + 1;
    for (const g of dayItems(m, d))
      for (const it of g.items) {
        const r = reading(m.plan, key, it.value);
        const k = `${r.fill}|${it.letter}|${cutText(it.cut)}`;
        const e = tally.get(k) ?? { n: 0, fill: r.fill ?? 'none', it };
        e.n++;
        tally.set(k, e);
      }
  }
  const sum = [...tally.values()]
    .map((e) => {
      const f = fillInfo(e.fill);
      return `<span class="ti"><span class="sw" style="--c:${f.css};--t:${f.dark ? '#fff' : '#111'};--s:0.2in"></span><b>${e.n}</b> × <b>${esc(e.it.letter)}</b> ${esc(cutText(e.it.cut))} from <b>${esc(f.name)}</b></span>`;
    })
    .join('');
  const cells = [...keys.map((k) => slip(m, k))];
  while (cells.length % 4) cells.push(`<div class="slip blank"><div class="head"><span>Notes</span><span></span></div><div class="lines"></div></div>`);
  return `<section class="sheet ayg">
<div class="mast"><h1>As you go<small>${esc(shortDate(keys[0]!))} to ${esc(shortDate(keys.at(-1)!))}</small></h1><div class="meta">${esc(q.notecard.name)}<br>${esc(note)}</div></div>
<div class="tally"><span class="tag">Cut today</span>${sum}</div>
<div class="slips">${cells.join('')}</div>
${foot('Cut along the dashed lines. One slip per day: clip it to the day’s pieces.', esc(q.notecard.name))}
</section>`;
}
const SLIP_CSS = `
.tally { display:flex; flex-wrap:wrap; gap:4pt 14pt; align-items:center; font-size:9pt; padding:5pt 8pt; border:1pt solid var(--ink); border-radius:3pt; margin-bottom:8pt; }
.ti { display:inline-flex; gap:4pt; align-items:center; }
.slips { flex:1; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); grid-template-rows:repeat(2, minmax(0, 1fr)); border-top:1px dashed #777; border-left:1px dashed #777; }
.slip { border-right:1px dashed #777; border-bottom:1px dashed #777; padding:0 10pt 8pt; display:flex; flex-direction:column; gap:5pt; overflow:hidden; position:relative; }
.slip .head { margin:0 -10pt; background:var(--red); color:#fff; display:flex; justify-content:space-between; padding:4pt 10pt; font: bold 9pt Arial, sans-serif; letter-spacing:.2em; text-transform:uppercase; border-bottom: 2pt solid var(--ink); }
.slip .day { display:flex; align-items:center; gap:10pt; border-bottom:1px solid var(--rule); padding-bottom:3pt; }
.slip .big { font-size:44pt; line-height:.95; }
.slip .wd { font-size:12pt; }
.slip .wd small { font-size:8pt; color:var(--soft); }
.slip .fab { display:flex; gap:8pt; align-items:center; }
.slip .reading { font-size:13pt; }
.slip .reading .hand { font-size:17pt; }
.slip .fname { font-size:9pt; }
.slip ul { margin:0; padding:0; list-style:none; font-size:9pt; }
.slip li { margin-bottom:2pt; }
.slip .lt { font: bold 8pt Arial, sans-serif; background: var(--ink); color:#fff; padding:0.5pt 3pt; border-radius:2pt; }
.slip .where { font-size:8pt; color: var(--soft); }
.slip .vals { display:grid; gap:10pt; }
.slip .val { display:flex; flex-direction:column; gap:3pt; min-width:0; }
.slip figure { margin:0; }
.slip figcaption { font: 7pt Arial, sans-serif; color: var(--soft); }
.slip .done { margin-top:auto; font-size:8.5pt; display:flex; gap:4pt; align-items:center; }
.slip .scrap { margin-left:auto; border:1px dotted var(--soft); color: var(--soft); font-size:7pt; padding:10pt 8pt; }
.slip.blank .lines { flex:1; background: repeating-linear-gradient(transparent 0 19px, var(--rule) 19px 20px); }
`;

// ---- Cut ahead: templates grouped by month, with tear-off day tags ----------------------------------
function templateSvg(shape: Pt[], letter: string, note: string) {
  // Lie flat, as the app's templates do.
  const [bw, bh] = bboxWH(shape);
  const poly = bh > bw ? shape.map(([x, y]): Pt => [y, -x]) : shape;
  const cut = offset(poly, SEAM);
  const [x0, y0, x1, y1] = bounds(cut);
  const w = x1 - x0;
  const h = y1 - y0;
  // shortcut: label at the box center, right for the demo's strips; concave pieces want roomiest().
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return `<svg class="tpl" width="${w}in" height="${h}in" viewBox="${x0} ${y0} ${w} ${h}">
<path d="${dPath(cut)}" class="cutl"/><path d="${dPath(poly)}" class="sewl"/>
<text x="${cx}" y="${cy - 0.06}" class="tl">${esc(letter)}</text><text x="${cx}" y="${cy + 0.14}" class="tn">${esc(note)}</text></svg>`;
}

/** The block's pieces not on any day (its own colors), counted per letter and fabric. */
function own(sps: Space[]) {
  const c = new Map<string, number>();
  for (const it of sps.flatMap((sp) => sp.items.filter((x) => x.day === null))) {
    const k = `${it.letter}|${it.piece.fill}`;
    c.set(k, (c.get(k) ?? 0) + 1);
  }
  return c.size
    ? `<div class="past">Block's own color (not a day): ${[...c]
        .map(([k, n]) => {
          const [l, fl] = k.split('|') as [string, string];
          return `${n} × ${esc(l)} in ${esc(fillInfo(fl).name)}`;
        })
        .join(', ')}, cut with the quilt list</div>`
    : '';
}

function cutAheadMonth(m: Model, k: number) {
  const info = numberInfo(m.plan, k)!;
  const sps = placesOf(m.plan, k)
    .map((p) => m.spaces.find((s) => s.slot.id === p.space)!)
    .filter(Boolean);
  const items = sps.flatMap((sp) => sp.items.filter((it) => it.day));
  const shapes = new Map<string, { it: Item; n: number }>();
  for (const it of items) {
    const e = shapes.get(it.letter) ?? { it, n: 0 };
    e.n++;
    shapes.set(it.letter, e);
  }
  const tpls = [...shapes.values()]
    .map(
      (e) =>
        `<div class="tp">${templateSvg(e.it.piece.poly, e.it.letter, `${L(e.it.cut.finished[1])} × ${L(e.it.cut.finished[0])} finished`)}<div class="tc"><b>Cut ${e.n}</b> ${kindName(e.it.cut)}s ${esc(cutText(e.it.cut))}<br><span>uncolored: fabric decided day by day</span></div></div>`,
    )
    .join('');
  const byDay = new Map(items.map((it) => [m.days[it.day! - 1]!, it]));
  const first = m.days[info.first - 1]!;
  const cal = monthCells(utc(first).getUTCFullYear(), monthOf(first));
  const tags = cal
    .map((key) => {
      const it = key && byDay.get(key);
      if (!it) return '<div class="dt off"></div>';
      return `<div class="dt"><b>${dom(key!)}</b><span>${MONTHS[monthOf(key!)]!.slice(0, 3)} · ${WEEKDAYS[wd(key!)]!.slice(0, 3)}</span><i>${esc(it.letter)}${sps.length > 1 ? ` · ${esc(it.numeral)}` : ''}</i></div>`;
    })
    .join('');
  const past = sps.flatMap((sp) => sp.items.filter((it) => it.day === undefined));
  return `<div class="month">
<div class="mh"><h2>${esc(MONTHS[monthOf(m.days[info.first - 1]!)]!)}</h2><span>${info.len} days · block ${sps.map((s) => s.blockNo).join(', ')} · ${items.length} pieces</span></div>
<div class="tps">${tpls}${past.length ? `<div class="past">Past the month: ${past.length} ${kindName(past[0]!.cut)} in ${esc(fillInfo(fillKey(m.plan.filler)).name)} (on the quilt list)</div>` : ''}${own(sps)}</div>
<div class="tags"><div class="tag">Day tags · cut apart, pin one to each piece, keep the month in one bag</div><div class="dts">${WEEKDAYS.map((w) => `<div class="dh">${w.slice(0, 3)}</div>`).join('')}${tags}</div></div>
</div>`;
}

function oncePage(m: Model, q: Quilt) {
  // Pieces that aren't a day: sashing, borders, own colors, places past a month (filler).
  const design = quiltPieces(doc, { ...q, data: { ...m.plan, on: false } });
  const list = design.filter((p) => !p.fill.startsWith('data:'));
  const past = m.spaces.flatMap((sp) => sp.items.filter((it) => it.day === undefined));
  const rows = new Map<string, { n: number; fill: string; c: Cut }>();
  const add = (fill: string, c: Cut, n = 1) => {
    const k = `${fill}|${cutText(c)}|${c.kind}`;
    const e = rows.get(k) ?? { n: 0, fill, c };
    e.n += n;
    rows.set(k, e);
  };
  for (const p of list) add(p.fill, cutFor(p, SEAM, STEP));
  for (const it of past) add(fillKey(m.plan.filler), it.cut);
  const body = [...rows.values()]
    .sort((a, b) => a.fill.localeCompare(b.fill) || b.c.cut[0] - a.c.cut[0])
    .map((e) => {
      const f = fillInfo(e.fill);
      return `<tr><td><span class="sw" style="--c:${f.css};--t:${f.dark ? '#fff' : '#111'};--s:0.2in"></span> ${esc(f.name)}</td><td>${e.n}</td><td>${kindName(e.c)}</td><td>${esc(cutText(e.c))}</td><td>${L(e.c.finished[1])} × ${L(e.c.finished[0])}</td></tr>`;
    })
    .join('');
  return `<table class="once"><thead><tr><th>Fabric</th><th>Cut</th><th>Piece</th><th>Cut size</th><th>Finished</th></tr></thead><tbody>${body}</tbody></table>`;
}

function cutAheadPages(m: Model, q: Quilt, upTo: number) {
  const out: string[] = [];
  const total = m.spaces.flatMap((s) => s.items.filter((it) => it.day)).length;
  out.push(`<section class="sheet ca">
<div class="mast"><h1>Cut ahead<small>the year in bundles</small></h1><div class="meta">${esc(q.notecard.name)} · ${total} day pieces · seam ${L(SEAM)} included</div></div>
<p class="intro">Cut every piece before the year starts, one bundle per month. Nothing here has a color yet: the workbook says which fabric each day takes once its value is known. Pin a day tag to each piece so you can pick it out on the day.</p>
<h3 class="sec">Once for the quilt <span>not tied to a day</span></h3>
${oncePage(m, q)}
${cutAheadMonth(m, 1)}
<div class="ruler"><div></div>1″ check square</div>
${foot(`${esc(q.notecard.name)} · cut ahead`, 'Templates print at true size: check the 1″ square.')}
</section>`);
  for (let k = 2; k <= upTo; k += 2) {
    out.push(`<section class="sheet ca">
<div class="mast"><h1>Cut ahead<small>${MONTHS[k - 1]} and ${MONTHS[Math.min(k, 11)]}</small></h1><div class="meta">${esc(q.notecard.name)}</div></div>
${[k, k + 1].filter((x) => x <= 12).map((x) => cutAheadMonth(m, x)).join('')}
${foot(`${esc(q.notecard.name)} · cut ahead`, 'Templates at true size')}
</section>`);
  }
  return out.join('');
}
const CA_CSS = `
.intro { font-size:9.5pt; margin:0 0 6pt; line-height:1.4; }
.sec { font-size:13pt; margin:6pt 0 3pt; }
.sec span { font-size:8pt; color:var(--soft); }
.once { width:100%; font-size:8.5pt; margin-bottom:10pt; }
.once th { font: bold 7pt Arial, sans-serif; letter-spacing:.08em; text-transform:uppercase; color:var(--soft); text-align:left; border-bottom:1pt solid var(--ink); padding:2pt 4pt; }
.once td { padding:2pt 4pt; border-bottom:0.5pt solid var(--rule); }
.once td:first-child { display:flex; gap:4pt; align-items:center; }
.month { border-top:2pt solid var(--ink); padding-top:4pt; margin-bottom:12pt; }
.mh { display:flex; align-items:baseline; gap:10pt; }
.mh h2 { font-size:20pt; }
.mh span { font-size:8.5pt; color:var(--soft); }
.tps { display:flex; flex-wrap:wrap; gap:6pt 18pt; align-items:flex-end; margin:4pt 0 6pt; }
.tp { display:flex; gap:10pt; align-items:center; }
svg.tpl { display:block; overflow:visible; }
svg.tpl .cutl { fill:#fff; stroke:#000; stroke-width:0.012; }
svg.tpl .sewl { fill:none; stroke:#000; stroke-width:0.008; stroke-dasharray:0.05 0.04; }
svg.tpl text { text-anchor:middle; font-family: Arial, sans-serif; }
svg.tpl .tl { font-size:0.2px; font-weight:bold; }
svg.tpl .tn { font-size:0.09px; }
.tc { font-size:8.5pt; }
.tc span { color:var(--soft); font-size:7.5pt; }
.past { font-size:8pt; color:var(--soft); }
.tags { flex:1; }
.dts { display:grid; grid-template-columns:repeat(7, 1fr); border-top:1px dashed #888; border-left:1px dashed #888; margin-top:3pt; }
.dh { font: bold 6.5pt Arial, sans-serif; letter-spacing:.1em; text-transform:uppercase; color:var(--soft); padding:2pt 4pt; border-right:1px dashed #888; border-bottom:1px dashed #888; }
.dh:first-child { color: var(--red); }
.dt.off { background: repeating-linear-gradient(135deg, transparent 0 5px, #efe9db 5px 6px); }
.dt { border-right:1px dashed #888; border-bottom:1px dashed #888; height:0.4in; display:flex; flex-direction:column; align-items:center; justify-content:center; line-height:1.05; }
.dt b { font-size:11pt; font-weight:normal; }
.dt span { font: 6pt Arial, sans-serif; color: var(--soft); text-transform:uppercase; }
.dt i { font: bold 6.5pt Arial, sans-serif; font-style:normal; }
.ruler { margin-top:auto; align-self:flex-end; font: 7pt Arial, sans-serif; text-align:center; }
.ruler div { width:1in; height:1in; border:0.75pt solid #000; }
`;

// ---- Block by block: a month spread ---------------------------------------------------------------
function spread(m: Model, q: Quilt, k: number, year: number) {
  const info = numberInfo(m.plan, k)!;
  const sps = placesOf(m.plan, k).map((p) => m.spaces.find((s) => s.slot.id === p.space)!);
  const month = monthOf(m.days[info.first - 1]!);
  const s = m.plan.slots[0]!;
  const rows = Array.from({ length: info.len }, (_, i) => {
    const d = info.first + i;
    const key = m.days[d - 1]!;
    const its = sps.flatMap((sp) => sp.items.filter((it) => it.day === d));
    const values = [...new Set(its.map((it) => it.value))].sort();
    return values
      .map((v, j) => {
        const r = reading(m.plan, key, v);
        const f = r.fill ? fillInfo(r.fill) : undefined;
        const pieces = its.filter((it) => it.value === v).map((it) => `${it.letter}·${it.numeral}`);
        return `<tr class="${j ? 'more' : ''}">${j ? '<td></td><td></td>' : `<td class="n">${i + 1}</td><td>${WEEKDAYS[wd(key)]!.slice(0, 2)} ${esc(shortDate(key))}</td>`}<td>${values.length > 1 ? SLOT_NAMES[v] + ' ' : ''}${r.value === undefined || r.value === null ? '<span class="line"></span>' : `<span class="hand">${esc(String(r.value))}</span> ${esc(r.s.unit ?? '')}`}</td>
<td>${r.i >= 0 ? swatch(m, v, r.i, 0.16) + ' ' + esc(r.range) : '<span class="open">circle on the right</span>'}</td><td>${esc(pieces.join(', '))}</td><td>${f ? esc(f.name) : ''}</td></tr>`;
      })
      .join('');
  }).join('');
  const ownN = sps.flatMap((sp) => sp.items.filter((it) => it.day === null)).length;
  const past = sps.flatMap((sp) => sp.items.filter((it) => it.day === undefined));
  const cutLines = [...new Map(sps.flatMap((sp) => sp.items.filter((it) => it.day)).map((it) => [it.letter, it])).values()]
    .map((it) => `<b class="lt">${esc(it.letter)}</b> cut ${esc(cutText(it.cut))} (${L(it.cut.finished[1])} × ${L(it.cut.finished[0])} finished)`)
    .join('<br>');
  const left = `<section class="sheet bb left">
<div class="mast"><h1>${MONTHS[month]}<small>block ${sps.map((x) => x.blockNo).join(', ')}</small></h1><div class="meta">${esc(q.notecard.name)} · ${esc(sps[0]!.block.notecard.name)}<br>${info.len} days · ${esc(s.label)}</div></div>
${sps.map((sp) => `<figure class="bigblock">${blockSvg(m, sp, { width: '100%' })}<figcaption>Big numerals: the day of the month. Small letters: the template. Days entered show their fabric${sp.items.some((it) => it.day === undefined) ? '; hatched: past the month' : ''}${sp.items.some((it) => it.day === null) ? '; dark: the block\u2019s own color' : ''}.</figcaption></figure>`).join('')}
<div class="bbrow"><div class="cuts"><div class="tag">Cut</div>${cutLines}${past.length ? `<br>Past the month: ${past.length} in ${esc(fillInfo(fillKey(m.plan.filler)).name)}` : ''}${ownN ? own(sps) : '<br><span class="soft">No pieces of the block’s own color.</span>'}</div>
<div class="where"><div class="tag">Where it goes</div>${quiltMap(m, new Set(sps.map((x) => x.slot.id)), '1.6in')}</div></div>
<table class="days"><thead><tr><th>Day</th><th>Date</th><th>Value</th><th>Range</th><th>Pieces</th><th>Fabric</th></tr></thead><tbody>${rows}</tbody></table>
${foot(`${esc(q.notecard.name)} · block by block`, `${MONTHS[month]} ${year} · left page`)}
</section>`;
  const right = workbookPage(m, q, month, year).replace('class="sheet wb"', 'class="sheet wb right"');
  return left + right;
}
const BB_CSS = `
.pair { display:flex; gap:0.1in; flex-wrap:wrap; justify-content:center; }
@media print { .pair { display:block; } }
.bigblock { margin:4pt 0 2pt; }
.bigblock figcaption { font-size:7.5pt; color:var(--soft); margin-top:2pt; }
.bbrow { display:flex; gap:14pt; justify-content:space-between; margin:4pt 0 6pt; font-size:8.5pt; line-height:1.6; }
.bbrow .lt { font: bold 7.5pt Arial, sans-serif; background: var(--ink); color:#fff; padding:0.5pt 3pt; border-radius:2pt; }
.soft { color:var(--soft); }
.days { width:100%; font-size:8pt; }
.days th { font: bold 6.5pt Arial, sans-serif; letter-spacing:.08em; text-transform:uppercase; color:var(--soft); text-align:left; border-bottom:1pt solid var(--ink); padding:1pt 3pt; }
.days td { padding:0 3pt; border-bottom:0.5pt solid var(--rule); height:0.165in; white-space:nowrap; }
.days td.n { font-weight:bold; }
.days .hand { font-size:9.5pt; }
.days .line { display:inline-block; width:0.45in; border-bottom:0.6pt solid var(--soft); }
.days .open { color: var(--soft); font-size:7pt; }
.days .sw { vertical-align:middle; }
`;

// ---- cover -------------------------------------------------------------------------------------
function cover(m: Model, q: Quilt) {
  const firstSp = m.spaces[0]!;
  return `<section class="sheet cover">
<div class="mast"><h1>Calendar journal<small>spec 041</small></h1><div class="meta">Making a data quilt · printout proposal<br>${esc(q.notecard.name)}, ${esc(m.plan.slots[0]!.label)} ${esc(m.plan.slots[0]!.unit ?? '')}, from ${esc(m.plan.start)}</div></div>
<p class="lede">The year as a planner. Making a data quilt is a daily habit, so its printouts are a calendar you keep by the machine: a month page to write each day's value and circle its fabric, a tear-off slip for each day you cut, and a month spread that puts the block beside its days. Everything is in color, and every color also carries its range code, so it holds up on a black and white printer.</p>
<figure class="hero">${blockSvg(m, firstSp, { width: '100%' })}<figcaption>January so far: 13 days entered, the rest waiting.</figcaption></figure>
<div class="toc">
<a href="workbook.html"><b>Workbook</b><span>A month per page. Write the value, circle the range, tick cut and sewn. The year at a glance, Jan and Feb, and a two-value Weeks January (half a month per page).</span></a>
<a href="as-you-go.html"><b>As you go</b><span>Day slips, four to a page, cut apart like tear-off calendar pages. Jan 11 to 13, Months and Weeks quilts.</span></a>
<a href="cut-ahead.html"><b>Cut ahead</b><span>Templates in monthly bundles, uncolored, with a day tag for every piece. First pages shown.</span></a>
<a href="block-by-block.html"><b>Block by block</b><span>A month spread: the block big with letters and numerals on the left, its calendar on the right.</span></a>
</div>
<h3 class="sec">How this answers the open questions</h3>
<dl class="qa">
<dt>Where Make lives</dt><dd>A third quilt editor tab, <b>Make</b>, beside Design and Print. It prints its own journal pages, so Print stays the design printout.</dd>
<dt>Done marks</dt><dd>In the file: a done date per day (a format version bump). A journal is a record; it has to travel with the project to another device. The printed boxes mirror it for the quilter who keeps paper.</dd>
<dt>As you go or Cut ahead</dt><dd>Two views over one calendar, not a saved choice. Both share the workbook month pages; As you go adds slips, Cut ahead adds the monthly bundles. Make remembers the last view on the device.</dd>
<dt>Cut ahead labels</dt><dd>Counted per shape on the template, and labeled per day by the tear-off day tags beside it. The count says how many to cut; the tag says which day a piece is for.</dd>
<dt>Joining blocks</dt><dd>Stop at the block. The spread shows where the block sits in the quilt (the small map); joining stays in the quilt's own Print instructions.</dd>
</dl>
<h3 class="sec">What it's bad at</h3>
<ul class="bad">
<li>Month shaped. A Weeks plan's blocks cross month lines (Wk 1 runs Jan 2 to 8, Wk 5 into February), so cells must name their block; a weeks spread needs a 7-day strip layout instead of a month grid.</li>
<li>Many ranges make small swatches: 11 temperature ranges are 0.17″ each in a day cell. Fine to circle, too small to judge a fabric by.</li>
<li>Paper heavy: 12 workbook pages, 24 spread pages, slips on top. Most quilters will print one month at a time.</li>
<li>A long thin block (Month Strip, 15½″ × 3″) draws small on a portrait page; its numerals are 6 to 7 points.</li>
</ul>
${foot('Built from test/fixtures/formats/demo-v10.rrq with the app’s model code.', 'Days Jan 1 to 13, 2027 entered for the mockup')}
</section>`;
}
const COVER_CSS = `
.lede { font-size:11pt; line-height:1.45; margin:4pt 0 8pt; }
.hero { margin:0 0 8pt; } .hero figcaption { font-size:7.5pt; color:var(--soft); }
.toc { display:grid; grid-template-columns:1fr 1fr; gap:6pt; margin-bottom:8pt; }
.toc a { text-decoration:none; border:1pt solid var(--ink); border-left:5pt solid var(--red); padding:5pt 8pt; display:flex; flex-direction:column; gap:2pt; }
.toc b { font-size:12pt; font-weight:normal; } .toc span { font-size:8pt; color:var(--soft); line-height:1.3; }
.qa { display:grid; grid-template-columns:1.25in 1fr; gap:3pt 10pt; font-size:8.5pt; line-height:1.35; margin:2pt 0 6pt; }
.qa dt { font-weight:bold; } .qa dd { margin:0; }
.bad { font-size:8.5pt; line-height:1.35; margin:2pt 0; padding-left:14pt; }
`;

it('writes the calendar journal pages', async () => {
  const res = await parseProject(readFileSync('test/fixtures/formats/demo-v10.rrq', 'utf8'));
  if (!res.ok) throw new Error(res.error);
  // Real entries for Jan 1 to 13.
  const entries: Record<string, (number | null)[]> = {};
  HIGHS.forEach((h, i) => (entries[`2027-01-${String(i + 1).padStart(2, '0')}`] = [h, LOWS[i]!]));
  const quilts = res.doc.project.quilts.map((q) =>
    q.data
      ? {
          ...q,
          data: {
            ...q.data,
            show: 'real' as const,
            entries: Object.fromEntries(
              Object.entries(entries).map(([k, v]) => [k, v.slice(0, q.data!.slots.length)]),
            ),
          },
        }
      : q,
  );
  doc = { ...res.doc, project: { ...res.doc.project, quilts } };
  const months = quilts.find((q) => q.data?.plan === 'months')!;
  const weeks = quilts.find((q) => q.data?.plan === 'weeks')!;
  const mm = build(months);
  const wm = build(weeks);
  expect(dataNumbers(mm.plan)).toHaveLength(12);
  // FR-006 sanity: a month's day pieces = its days.
  expect(mm.spaces[0]!.items.filter((it) => it.day).length).toBe(31);

  mkdirSync(OUT, { recursive: true });
  const write = (f: string, title: string, css: string, body: string) =>
    writeFileSync(`${OUT}/${f}`, page(title, BACK + css, body));
  write('index.html', 'Calendar journal', COVER_CSS + CA_CSS, cover(mm, months));
  write(
    'workbook.html',
    'Workbook',
    WB_CSS + YEAR_CSS,
    yearPage(mm, months, 2027) + workbookPage(mm, months, 0, 2027) + workbookPage(mm, months, 1, 2027) +
      workbookPage(wm, weeks, 0, 2027),
  );
  const jan = ['2027-01-11', '2027-01-12', '2027-01-13'];
  write(
    'as-you-go.html',
    'As you go',
    SLIP_CSS,
    slipsPage(mm, months, jan, 'Entered Jan 11 to 13 at once. One value: the high.') +
      slipsPage(wm, weeks, jan, 'Weeks quilt, two values: the high (A) and the low (B), each in its own block.'),
  );
  write('cut-ahead.html', 'Cut ahead', CA_CSS, cutAheadPages(mm, months, 7));
  write(
    'block-by-block.html',
    'Block by block',
    BB_CSS + WB_CSS,
    `<div class="pair">${spread(mm, months, 1, 2027)}</div><div class="pair">${spread(mm, months, 2, 2027)}</div>`,
  );
});
