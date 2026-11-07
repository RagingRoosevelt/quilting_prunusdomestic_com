// Throwaway exploration for spec 041 (direction "Ledger"): builds static print mockups from the
// demo-v10 fixture with the real model code and writes them to explore/041/. Not app code.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { parseProject } from '@/model/io';
import { fillKey } from '@/model/coloring';
import {
  dataNumbers,
  dayOf,
  placeDays,
  placeOf,
  placesOf,
  scaleEntries,
  scaleFill,
  seriesOf,
} from '@/model/data-quilt';
import { flattenLoop, pathToSegs, type Pt } from '@/model/geometry/path';
import { generateFor, type Slot } from '@/model/layout/slots';
import { quiltPieces, templates, type Piece } from '@/model/print/pieces';
import { cutFor, cutPlan, type Cut } from '@/model/print/rotary';
import { dataYardagePieces } from '@/model/print/data-yardage';
import { bounds, offset, rotate, shapeKey, snugRotation } from '@/model/print/polygon';
import { fmtLen } from '@/model/print/format';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';

const OUT = 'explore/041';
const SEAM = 0.25;
const STEP = 0.125;
const USABLE = 40;
const fmt = (x: number) => fmtLen(x, 'in');
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- entries (the fixture has none): Jan 1 to 14 entered, Jan 1 to 10 made ----------
const HIGH = [34, 29, 31, 38, 41, 36, 27, 22, 25, 33, 44, 39, 30, 28];
const LOW = [21, 17, 19, 24, 29, 22, 12, 8, 11, 20, 31, 26, 18];
const DONE_THROUGH = '2027-01-10';
const jan = (i: number) => `2027-01-${String(i + 1).padStart(2, '0')}`;

// ---------- labels like the app's print ----------
const finishedLabel = (c: Cut) =>
  c.kind === 'hst'
    ? `${fmt(c.finished[0])} legs`
    : c.kind === 'qst'
      ? `${fmt(c.finished[0])} long side`
      : `${fmt(c.finished[0])} × ${fmt(c.finished[1])}`;
const cutLabel = (c: Cut) =>
  c.kind === 'template'
    ? 'Use template'
    : c.kind === 'square' || c.kind === 'hst' || c.kind === 'qst'
      ? `${fmt(c.cut[0])} squares`
      : `${fmt(c.cut[0])} × ${fmt(c.cut[1])}`;
const KIND: Record<string, string> = {
  square: 'Square',
  rect: 'Rectangle',
  hst: 'Half-square triangle',
  qst: 'Quarter-square triangle',
  miter: 'Mitered strip',
  template: 'Other shape',
};
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = [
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
const dt = (key: string) => new Date(`${key}T00:00:00Z`);
const shortDate = (key: string) => `${MO[dt(key).getUTCMonth()]} ${dt(key).getUTCDate()}`;
const wdDate = (key: string) => `${WD[dt(key).getUTCDay()]} ${dt(key).getUTCDate()}`;

// ---------- the model view of one data quilt ----------
interface DayPiece {
  code: string;
  value: number;
  cut: Cut;
  piece: Piece;
  space: string;
  n: number;
}
interface Day {
  d: number;
  date: string;
  k: number;
  label: string;
  pieces: DayPiece[];
}

function build(doc: RrqDoc, quilt: Quilt) {
  const plan = quilt.data!;
  const off: Quilt = { ...quilt, data: { ...plan, on: false } };
  const slots = generateFor(quilt).slots;
  const blocks = new Map(doc.project.blocks.map((b) => [b.id, b]));
  // Block numbers as the print numbers them (layout order; hidden blocks out, variants in).
  const blockNo = new Map<string, number>();
  for (const s of slots) {
    const id = quilt.layers[0].slots[s.id]?.block;
    const b = id ? blocks.get(id) : undefined;
    if (!b || blockNo.has(b.id) || (b.notecard.tags?.includes('system') && !b.data?.of)) continue;
    blockNo.set(b.id, blockNo.size + 1);
  }
  const codes = new Map<string, Map<string, string>>();
  for (const [id, no] of blockNo)
    codes.set(
      id,
      new Map(
        templates(quiltPieces(doc, off, id), String(no)).map((t) => [shapeKey(t.poly), t.letter]),
      ),
    );
  const numbers = dataNumbers(plan);
  const dates = placeDays(plan);
  const days: Day[] = dates.map((date, i) => {
    const k = numbers.findIndex((x) => i + 1 >= x.first && i + 1 < x.first + x.len) + 1;
    return { d: i + 1, date, k, label: numbers[k - 1]?.label ?? '', pieces: [] };
  });
  const other: Piece[] = [];
  const slotPieces = new Map<string, { piece: Piece; code: string; day?: number; n?: number; value?: number }[]>();
  for (const slot of slots) {
    const on = quiltPieces(doc, quilt, undefined, [slot]);
    const design = quiltPieces(doc, off, undefined, [slot]);
    const place = placeOf(plan, slot.id);
    const blockId = quilt.layers[0].slots[slot.id]?.block ?? '';
    const list: { piece: Piece; code: string; day?: number; n?: number; value?: number }[] = [];
    const codeOf = (p: Piece) => codes.get(blockId)?.get(shapeKey(p.poly)) ?? '';
    design.forEach((p, i) => {
      const m = /^data:(\d+)(?:\.(\d))?$/.exec(p.fill);
      if (m && place) {
        const paint = { n: Number(m[1]), slot: Number(m[2] ?? 0) };
        const day = dayOf(plan, place.n, paint);
        if (day) {
          const value = seriesOf(place, paint.slot);
          days[day - 1]!.pieces.push({
            code: codes.get(blockId)?.get(shapeKey(p.poly)) ?? '?',
            value,
            cut: cutFor(p, SEAM, STEP),
            piece: p,
            space: slot.id,
            n: paint.n,
          });
          list.push({ piece: p, code: codeOf(p), day, n: paint.n, value });
          return;
        }
      }
      other.push(on[i]!);
      list.push({ piece: on[i]!, code: codeOf(p) });
    });
    slotPieces.set(slot.id, list);
  }
  // Fabric numbers: the scale's fabrics first (cold to hot), then the rest, as the print's pills.
  const fabricNo = new Map<string, number>();
  for (const s of plan.slots)
    for (const e of scaleEntries(s))
      if (!fabricNo.has(fillKey(e.fill))) fabricNo.set(fillKey(e.fill), fabricNo.size + 1);
  for (const p of other) if (p.fill !== 'none' && !fabricNo.has(p.fill)) fabricNo.set(p.fill, fabricNo.size + 1);
  const colors = doc.project.palette.colors;
  const info = (key: string) => {
    const c = colors.find((x) => `color:${x.id}` === key);
    const rgb = c?.rgb ?? [255, 255, 255];
    return {
      name: c?.notecard.name ?? 'No color',
      css: `rgb(${rgb.join(',')})`,
      dark: 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] < 140,
      no: fabricNo.get(key) ?? 0,
    };
  };
  // A day's value for a quilt value, its range (scale entry index) and fill key.
  const valueOf = (date: string, v: number) => {
    const x = plan.entries[date]?.[v];
    const s = plan.slots[v]!;
    const f = scaleFill(s, x);
    const key = f ? fillKey(f) : undefined;
    const i = key ? scaleEntries(s).findIndex((e) => fillKey(e.fill) === key) : -1;
    return { x, key, i };
  };
  // Quilt size from the spaces' outlines.
  const all = slots.flatMap((s) => flattenLoop(pathToSegs(s.outline, [1, 1]), 1e-3));
  const [x0, y0, x1, y1] = bounds(all);
  return {
    quilt,
    plan,
    slots,
    blocks,
    blockNo,
    numbers,
    days,
    other,
    slotPieces,
    fabricNo,
    info,
    valueOf,
    name: quilt.notecard.name,
    size: `${fmt(x1 - x0)} × ${fmt(y1 - y0)}`,
    box: [x0, y0, x1, y1] as const,
  };
}
type Model = ReturnType<typeof build>;

// ---------- small renderers ----------
/** The block a placement shows (the variant for its days). */
const shownBlock = (m: Model, p: { space: string; block: string }) =>
  m.quilt.layers[0].slots[p.space]?.block ?? p.block;
const unitOf = (m: Model, v: number) => m.plan.slots[v]?.unit ?? '';
/** Range fabric chip: outlined, numbered, with a thin color bar (B/W reads the number). */
function chip(m: Model, key: string, full = false) {
  const f = m.info(key);
  return full
    ? `<span class="ch full" style="background:${f.css};color:${f.dark ? '#fff' : '#000'}">${f.no}</span>`
    : `<span class="ch" style="background:linear-gradient(to top, ${f.css} 0 0.8mm, #fff 0.8mm)">${f.no}</span>`;
}
const pill = (m: Model, key: string, extra = '') => {
  const f = m.info(key);
  return `<span class="pill"><span class="sw" style="background:${f.css}"></span>${f.no} · ${esc(f.name)}${extra}</span>`;
};
/** Every range's chip to circle, or the day's one filled in with its range. */
function rangeCell(m: Model, date: string, v: number, wide = true) {
  const r = m.valueOf(date, v);
  const entries = scaleEntries(m.plan.slots[v]!);
  if (r.key)
    return `<td class="val">${r.x}</td><td class="rng">${chip(m, r.key, true)} <span class="rt">${esc(
      wide ? `${m.info(r.key).name}, ${entries[r.i]!.text}` : m.info(r.key).name,
    )}</span></td>`;
  return `<td class="val blank"></td><td class="rng">${entries.map((e) => chip(m, fillKey(e.fill))).join('')}</td>`;
}
const made = (date: string, has: boolean) =>
  `<td class="mk">${has && date <= DONE_THROUGH ? '<span class="box on">✓</span>' : '<span class="box"></span>'}</td>`;
const piecesText = (ps: DayPiece[], m: Model) => {
  const multi = m.plan.slots.length > 1;
  const by = new Map<string, number>();
  for (const p of ps) {
    const k = multi ? `${p.code} ${m.plan.slots[p.value]!.label}` : p.code;
    by.set(k, (by.get(k) ?? 0) + 1);
  }
  return [...by].map(([k, n]) => (n > 1 ? `${n}×${k}` : k)).join(' · ');
};

/** The scale key: each range's number, swatch, name and values. */
function scaleKey(m: Model) {
  const s = m.plan.slots[0]!;
  return `<div class="key">${scaleEntries(s)
    .map(
      (e) =>
        `<span class="kitem">${chip(m, fillKey(e.fill), true)} ${esc(m.info(fillKey(e.fill)).name)} <i>${esc(e.text)}</i></span>`,
    )
    .join('')}</div>`;
}

const path = (poly: Pt[]) => `M${poly.map((p) => `${+p[0].toFixed(4)} ${+p[1].toFixed(4)}`).join('L')}Z`;
const centroid = (poly: Pt[]): Pt => {
  const [a, b, c, d] = bounds(poly);
  return [(a + c) / 2, (b + d) / 2];
};

/**
 * A placed block drawn in outline: numerals on its data places (with the piece code when the
 * block has more than one shape), days `now` tinted with their fabric number, made days hatched.
 */
function blockSvg(
  m: Model,
  slot: Slot,
  widthMm: number,
  opts: { now?: Set<number>; done?: (d: number) => boolean; tint?: boolean; color?: boolean } = {},
) {
  const list = m.slotPieces.get(slot.id) ?? [];
  const pts = list.flatMap((x) => x.piece.poly);
  const [x0, y0, x1, y1] = bounds(pts);
  const w = x1 - x0;
  const h = y1 - y0;
  const k = widthMm / w;
  const sw = 0.25 / k;
  const codesUsed = new Set(m.days.flatMap((d) => d.pieces.filter((p) => p.space === slot.id).map((p) => p.code)));
  const showCode = codesUsed.size > 1;
  const shapes = list.map((x) => {
    const c = centroid(x.piece.poly);
    const [bx0, by0, bx1, by1] = bounds(x.piece.poly);
    const room = Math.min(bx1 - bx0, by1 - by0);
    const fs = Math.min(room * 0.55, 3.2 / k);
    let fill = 'none';
    let label = '';
    let sub = '';
    let light = false;
    if (x.day) {
      const date = m.days[x.day - 1]!.date;
      const isNow = opts.now?.has(x.day);
      const r = m.valueOf(date, x.value!);
      if (opts.done?.(x.day)) fill = 'url(#hatch)';
      else if (isNow && r.key && opts.color !== false) {
        fill = m.info(r.key).css;
        light = m.info(r.key).dark;
      }
      if (r.key && (isNow || opts.done?.(x.day))) sub = `#${m.info(r.key).no}`;
      label = String(x.n);
      if (showCode) sub = `${x.code} ${sub}`;
    } else if (x.piece.fill !== 'none') {
      fill = opts.tint ? m.info(x.piece.fill).css : '#fff';
      sub = `#${m.info(x.piece.fill).no}`;
      light = !!opts.tint && m.info(x.piece.fill).dark;
    }
    const up = by1 - by0 > (bx1 - bx0) * 1.5 && Math.max(label.length, sub.length * 0.6) * 0.6 * fs > (bx1 - bx0) * 0.9;
    const txt = (t: string, dy: number, size: number, bold = false) =>
      t
        ? `<text x="${c[0]}" y="${c[1] + dy}" font-size="${size}" text-anchor="middle" dominant-baseline="central"${bold ? ' font-weight="700"' : ''} fill="${light ? '#fff' : '#000'}"${up ? ` transform="rotate(-90 ${c[0]} ${c[1]})"` : ''}>${esc(t)}</text>`
        : '';
    return `<path d="${path(x.piece.poly)}" fill="${fill}" stroke="#000" stroke-width="${sw}"/>${
      sub && label
        ? txt(label, -fs * 0.35, fs, true) + txt(sub.trim(), fs * 0.5, fs * 0.6)
        : txt(label || sub, 0, label ? fs : fs * 0.7, !!label)
    }`;
  });
  return `<svg class="blk" width="${widthMm}mm" height="${h * k}mm" viewBox="${x0} ${y0} ${w} ${h}">${shapes.join('')}</svg>`;
}

/** The quilt's spaces in outline, `mark` spaces filled, for "where it goes". */
function quiltMap(m: Model, mark: Set<string>, widthMm: number) {
  const [x0, y0, x1, y1] = m.box;
  const k = widthMm / (x1 - x0);
  const sw = 0.2 / k;
  const shapes = m.slots.map((s) => {
    const poly = flattenLoop(pathToSegs(s.outline, [1, 1]), 1e-3);
    const n = placeOf(m.plan, s.id)?.n;
    const c = centroid(poly);
    const on = mark.has(s.id);
    return `<path d="${path(poly)}" fill="${on ? '#000' : 'none'}" stroke="#000" stroke-width="${sw}"/>${
      n
        ? `<text x="${c[0]}" y="${c[1]}" font-size="${2.2 / k}" text-anchor="middle" dominant-baseline="central" fill="${on ? '#fff' : '#666'}">${esc(m.numbers[n - 1]!.label)}</text>`
        : ''
    }`;
  });
  return `<svg width="${widthMm}mm" height="${(y1 - y0) * k}mm" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">${shapes.join('')}</svg>`;
}

/** A template at true size: cutting line, sewing line, grain, letter, finished size, note. */
function templateSvg(poly: Pt[], letter: string, note: string) {
  const cut0 = offset(poly, SEAM);
  let rad = snugRotation(cut0);
  let c = rotate(cut0, rad);
  let [x0, y0, x1, y1] = bounds(c);
  if (y1 - y0 > x1 - x0) {
    rad += Math.PI / 2;
    c = rotate(cut0, rad);
    [x0, y0, x1, y1] = bounds(c);
  }
  const sh = (p: Pt[]) => p.map(([x, y]): Pt => [x - x0, y - y0]);
  const cut = sh(c);
  const sew = sh(rotate(poly, rad));
  const w = x1 - x0;
  const h = y1 - y0;
  const f = 0.1417; // 3.6 mm, the print's font
  const st = 0.25 / 25.4;
  const [cx, cy] = [w / 2, h / 2];
  const cutInfo = cutFor({ poly, curved: false, fill: '', marks: [] }, 0, 0);
  const fs = Math.min(f * 1.6, (h - 2 * SEAM) * 0.7);
  const cap = h + f * 1.3;
  return `<svg class="tpl" width="${w}in" height="${cap + f * 0.5}in" viewBox="0 0 ${w} ${cap + f * 0.5}" style="overflow:visible">
  <path d="${path(cut)}" fill="none" stroke="#000" stroke-width="${st}"/>
  <path d="${path(sew)}" fill="none" stroke="#000" stroke-width="${st * 0.7}" stroke-dasharray="${st * 3} ${st * 3}"/>
  <line x1="${cx - w * 0.3}" y1="${cy + fs * 0.75}" x2="${cx + w * 0.3}" y2="${cy + fs * 0.75}" stroke="#000" stroke-width="${st * 0.7}"/>
  <path d="M${cx + w * 0.3} ${cy + fs * 0.75}l${-f * 0.5} ${-f * 0.25}v${f * 0.5}Z M${cx - w * 0.3} ${cy + fs * 0.75}l${f * 0.5} ${-f * 0.25}v${f * 0.5}Z"/>
  <text x="${cx}" y="${cy + fs * 0.1}" font-size="${fs}" font-weight="700" text-anchor="middle" dominant-baseline="central">${esc(letter)}</text>
  <text x="${SEAM * 0.3}" y="${SEAM * 0.72}" font-size="${Math.min(f * 0.6, SEAM * 0.65)}">SA = ¼″</text>
  <text x="0" y="${cap}" font-size="${f * 0.85}">${esc(`${letter} · ${finishedLabel(cutInfo)} · ${note}`)}</text>
</svg>`;
}

// ---------- page frame ----------
const CSS = `
@page { size: letter; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; background: #9e9e9e; color: #000;
  font-family: Roboto, -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif; }
.sheets { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 16px; }
.sheet { background: #fff; width: 8.5in; height: 11in; padding: 0.5in; display: flex;
  flex-direction: column; font-size: 10pt; box-shadow: 0 2px 8px rgba(0,0,0,.3); overflow: hidden; }
.sheet header { height: 12mm; border-bottom: 0.3mm solid #000; margin-bottom: 2mm; display: flex;
  align-items: baseline; gap: 8px; }
.sheet header .t { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sheet header .r { color: #424242; text-align: right; }
.byline { font-size: 9pt; }
.content { flex: 1; position: relative; min-height: 0; }
.sheet footer { height: 6mm; border-top: 0.3mm solid #000; padding-top: 2mm; font-size: 8pt;
  display: flex; gap: 12px; }
.sheet footer .t { flex: 1; }
td:first-child a { white-space: nowrap; }
table { border-collapse: collapse; width: 100%; font-size: 9pt; }
th, td { border: 0.2mm solid #888; padding: 1mm 2mm; text-align: left; vertical-align: top; }
th { font-weight: 500; }
.ledger td, .ledger th { padding: 0 1.2mm; height: 5.6mm; vertical-align: middle; font-size: 8pt; }
.ledger th { font-size: 7pt; text-transform: none; color: #000; border-bottom: 0.3mm solid #000; }
.ledger.dense td { height: 6.1mm; }
.ledger.tight td { height: 4.15mm; font-size: 7.5pt; }
.ledger.tight .ch { width: 3.1mm; height: 3.1mm; line-height: 2.7mm; font-size: 5pt; }
.ledger.tight .box { width: 2.9mm; height: 2.9mm; line-height: 2.5mm; }
.ledger.tight th { height: 4.5mm; }
.ledger tr.alt td { background: #f3f3f3; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.ledger td.val { width: 11mm; text-align: right; font-weight: 600; }
.ledger td.val.blank { background: #fff !important; }
.ledger td.rng { white-space: nowrap; }
.ledger td.num { width: 6mm; text-align: right; color: #424242; }
.ledger td.mk { width: 6mm; text-align: center; }
.ledger td.pc { white-space: nowrap; }
.ledger td.past { color: #616161; font-style: italic; }
.ledger td.done { color: #616161; }
.rt { font-size: 7pt; }
.ch { display: inline-block; width: 3.5mm; height: 3.5mm; border: 0.2mm solid #000; margin-right: 0.5mm;
  font-size: 5.5pt; line-height: 3.1mm; text-align: center; vertical-align: middle;
  print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.ch.full { font-weight: 700; }
.box { display: inline-block; width: 3.2mm; height: 3.2mm; border: 0.25mm solid #000; font-size: 7pt;
  line-height: 2.8mm; text-align: center; vertical-align: middle; }
.pill { display: inline-flex; align-items: center; gap: 1mm; border: 0.2mm solid #666; border-radius: 999px;
  padding: 0.3mm 2mm; white-space: nowrap; font-size: 8pt; }
.sw { display: inline-block; width: 2.6mm; height: 2.6mm; border: 0.2mm solid #000;
  print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.chip { display: inline-block; width: 4mm; height: 4mm; border: 0.2mm solid #000; vertical-align: middle;
  print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.key { display: flex; flex-wrap: wrap; gap: 1mm 3mm; font-size: 7.5pt; margin: 0 0 2mm; }
.kitem { white-space: nowrap; }
.kitem i { color: #424242; font-style: normal; }
.cap { font-size: 8pt; color: #424242; margin: 1mm 0; }
h2 { font-size: 10.5pt; font-weight: 600; margin: 2.5mm 0 1.5mm; }
h3 { font-size: 9.5pt; font-weight: 600; margin: 2mm 0 1mm; }
.row { display: flex; gap: 4mm; align-items: flex-start; }
.col { flex: 1; min-width: 0; }
.half { height: 50%; max-height: 50%; overflow: hidden; padding-bottom: 3mm; }
.half + .half { border-top: 0.3mm dashed #000; padding-top: 3mm; }
.blk text, .tpl text { font-family: inherit; }
svg { display: block; }
a { color: inherit; }
@media print {
  body { background: none; }
  .sheets { padding: 0; gap: 0; }
  .sheet { box-shadow: none; break-after: page; }
}
`;
const HATCH = `<svg width="0" height="0" style="position:absolute"><defs><pattern id="hatch" patternUnits="userSpaceOnUse" width="0.12" height="0.12" patternTransform="rotate(45)"><rect width="0.12" height="0.12" fill="#fff"/><line x1="0" y1="0" x2="0" y2="0.12" stroke="#888" stroke-width="0.03"/></pattern></defs></svg>`;

function doc(title: string, sheets: { heading: string; body: string; m?: Model }[], m0: Model | null, project: string) {
  const n = sheets.length;
  const pages = sheets
    .map((s, i) => ({ s, i, m: s.m ?? m0 }))
    .map(
      ({ s, i, m }) => `<section class="sheet">
  <header><div class="t"><b>${esc(m ? m.name : title)}</b>${m ? ` · ${esc(m.size)}` : ''} · ${esc(s.heading)}${i === 0 && m ? '<div class="byline">By Theodore · CC BY 4.0</div>' : ''}</div><div class="r">${esc(project)}</div></header>
  <div class="content">${s.body}</div>
  <footer><div class="t">${esc(m ? m.name : title)} · Ledger mockup for spec 041 · <a href="index.html">all sheets</a></div><div>${i + 1} of ${n}</div></footer>
</section>`,
    )
    .join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body>${HATCH}<div class="sheets">${pages}</div></body></html>`;
}

// ---------- As you go ----------
function asYouGo(m: Model, from: number, to: number) {
  const days = m.days.slice(from - 1, to);
  const multi = m.plan.slots.length > 1;
  const vals = m.plan.slots.map((s, v) => ({ s, v }));
  const rows = days
    .map((d) => {
      const places = placesOf(m.plan, d.k);
      const cells = vals.map(({ v }) => rangeCell(m, d.date, v)).join('');
      return `<tr><td>${d.d}</td><td>${esc(wdDate(d.date))} ${MO[dt(d.date).getUTCMonth()]}</td><td>${esc(d.label)} · day ${d.d - m.numbers[d.k - 1]!.first + 1}${
        places.length ? '' : ' <span class="warn">not on the quilt</span>'
      }</td>${cells}<td class="pc">${esc(piecesText(d.pieces, m))}</td>${made(d.date, false)}</tr>`;
    })
    .join('');
  // Cut: by fabric, identical pieces together.
  const groups = new Map<string, Map<string, { code: string; cut: Cut; days: string[] }>>();
  for (const d of days)
    for (const p of d.pieces) {
      const key = m.valueOf(d.date, p.value).key ?? 'none';
      const g = groups.get(key) ?? new Map();
      const id = `${p.code}|${cutLabel(p.cut)}`;
      const e = g.get(id) ?? { code: p.code, cut: p.cut, days: [] };
      e.days.push(`${shortDate(d.date)}${multi ? ` ${m.plan.slots[p.value]!.label}` : ''}`);
      g.set(id, e);
      groups.set(key, g);
    }
  const cutRows = [...groups]
    .sort((a, b) => m.info(a[0]).no - m.info(b[0]).no)
    .flatMap(([key, g]) =>
      [...g.values()].map(
        (e, j) =>
          `<tr>${j === 0 ? `<td rowspan="${g.size}">${pill(m, key)}</td>` : ''}<td><b>${e.code}</b> ${KIND[e.cut.kind]}</td><td>${finishedLabel(e.cut)}</td><td>${cutLabel(e.cut)}</td><td style="text-align:right"><b>${e.days.length}</b></td><td class="rt">${esc(e.days.join(', '))}</td></tr>`,
      ),
    )
    .join('');
  // Sew: the blocks these days go in, with these days tinted and made days hatched.
  const ks = [...new Set(days.map((d) => d.k))];
  const now = new Set(days.map((d) => d.d));
  const done = (d: number) => m.days[d - 1]!.date <= DONE_THROUGH;
  const marks = new Set(ks.flatMap((k) => placesOf(m.plan, k).map((p) => p.space)));
  const sew = ks
    .map((k) => {
      const ps = placesOf(m.plan, k);
      const blockName = (id: string) => m.blocks.get(id)?.notecard.name ?? '';
      return `<div><h3>${esc(m.numbers[k - 1]!.label)}: ${ps.length} place${ps.length === 1 ? '' : 's'}</h3><div class="row" style="flex-wrap:wrap">${ps
        .map((p) => {
          const slot = m.slots.find((s) => s.id === p.space)!;
          const reads = m.plan.slots[seriesOf(p, 0)]!.label;
          return `<div><div class="cap">Block ${m.blockNo.get(shownBlock(m, p))} · ${esc(blockName(shownBlock(m, p)))}${multi ? ` · reads <b>${esc(reads)}</b>` : ''}</div>${blockSvg(m, slot, 44, { now, done })}</div>`;
        })
        .join('')}</div></div>`;
    })
    .join('');
  const first = days[0]!;
  const tpl = days.flatMap((d) => d.pieces)[0]!;
  const allPieces = days.reduce((a, d) => a + d.pieces.length, 0);
  const body = `
<div class="cap">${days.length} days entered at once, ${allPieces} pieces. Cut each from the fabric its value falls in; numbers are the fabric numbers on every sheet, so a black and white copy still reads. Tick a day when it's sewn.</div>
<h2>1 · The days</h2>
<table class="ledger"><thead><tr><th>Day</th><th>Date</th><th>Block</th>${vals
    .map(({ s }) => `<th>${esc(s.label)} ${esc(s.unit ?? '')}</th><th>Fabric</th>`)
    .join('')}<th>Pieces</th><th>Made</th></tr></thead><tbody>${rows}</tbody></table>
<h2>2 · Cut</h2>
<table><thead><tr><th>Fabric</th><th>Piece</th><th>Finished</th><th>Cut</th><th>Pieces</th><th>For</th></tr></thead><tbody>${cutRows}</tbody></table>
<div class="cap">Seam allowance ¼″ included; cut sizes rounded up to the next ⅛″. Rather trace? Template ${tpl.code} at true size:</div>
${templateSvg(tpl.piece.poly, tpl.code, `Cut ${allPieces} for these days`)}
<h2>3 · Sew</h2>
<div class="row"><div class="col">${sew}<div class="cap">Numerals are the day of the block. Shaded: these days, with the fabric number. Hatched: already made (through ${shortDate(DONE_THROUGH)}).</div></div>
<div style="width:58mm"><div class="cap">Where in the quilt</div>${quiltMap(m, marks, 56)}</div></div>`;
  return doc(
    `As you go · ${shortDate(first.date)} to ${dt(days.at(-1)!.date).getUTCDate()}`,
    [{ heading: `As you go: ${shortDate(first.date)} to ${dt(days.at(-1)!.date).getUTCDate()}`, body }],
    m,
    'Demo v10',
  );
}

// ---------- Cut ahead: pieces ----------
function cutAheadSheet(m: Model) {
  // Data pieces counted per shape, uncolored.
  const byShape = new Map<string, { codes: Set<string>; cut: Cut; poly: Pt[]; count: number; vals: Set<number> }>();
  for (const d of m.days)
    for (const p of d.pieces) {
      const k = shapeKey(p.piece.poly);
      const e = byShape.get(k) ?? { codes: new Set(), cut: p.cut, poly: p.piece.poly, count: 0, vals: new Set() };
      e.codes.add(p.code);
      e.count++;
      e.vals.add(p.value);
      byShape.set(k, e);
    }
  const total = [...byShape.values()].reduce((a, e) => a + e.count, 0);
  const shapeRows = [...byShape.values()]
    .map((e) => {
      const per = Math.floor(USABLE / Math.max(...e.cut.cut));
      const strips = Math.ceil(e.count / per);
      return `<tr><td><b>${[...e.codes].join(' = ')}</b></td><td>${KIND[e.cut.kind]}</td><td>${finishedLabel(e.cut)}</td><td>${cutLabel(e.cut)}</td><td>${strips} strips ${fmt(Math.min(...e.cut.cut))} wide → ${e.count} cuts (any fabric)</td><td style="text-align:right"><b>${e.count}</b></td></tr>`;
    })
    .join('');
  // How many of each fabric, at most (the yardage's worst case): what to have on hand.
  // Day places only (a range fabric may also be a border).
  const keys = new Set(m.plan.slots.flatMap((s) => scaleEntries(s).map((e) => fillKey(e.fill))));
  const dayShapes = new Set([...byShape.keys()]);
  const worst = dataYardagePieces(docRef!, m.quilt).filter(
    (p) => keys.has(p.fill) && dayShapes.has(shapeKey(p.poly)),
  );
  const lines = cutPlan(worst, SEAM, STEP, USABLE);
  const worstRows = scaleEntries(m.plan.slots[0]!)
    .map((e) => {
      const key = fillKey(e.fill);
      const l = lines.filter((x) => x.fill === key);
      const n = l.reduce((a, x) => a + x.count, 0);
      const strips = l.reduce((a, x) => a + x.strips, 0);
      return `<tr><td style="white-space:nowrap">${chip(m, key, true)} ${esc(m.info(key).name)}</td><td style="white-space:nowrap">${esc(e.text)}</td><td style="text-align:right">${n || ''}</td><td>${n ? `${strips} strip${strips === 1 ? '' : 's'} ${fmt(l[0]!.stripWidth)}` : '<span class="rt">none expected</span>'}</td></tr>`;
    })
    .join('');
  // Pieces that aren't days: listed once, as any quilt's chart.
  const plain = cutPlan(m.other, SEAM, STEP, USABLE)
    .sort((a, b) => m.info(a.fill).no - m.info(b.fill).no)
    .map(
      (l) =>
        `<tr><td>${pill(m, l.fill)}</td><td>${KIND[l.cut.kind]}</td><td>${finishedLabel(l.cut)}</td><td>${cutLabel(l.cut)}</td><td>${l.pieced ? `${l.strips} strips ${fmt(l.stripWidth)} wide, joined end to end` : `${l.strips} strip${l.strips === 1 ? '' : 's'} ${fmt(l.stripWidth)} wide → ${l.units} cuts`}</td><td style="text-align:right">${l.count}</td></tr>`,
    )
    .join('');
  const first = [...byShape.values()][0]!;
  const body = `
<div class="cap">Every day's piece, cut now from plain templates or strips. Fabric is chosen later, day by day, in the workbook (the pages after this one). Seam allowance ¼″ included; cut sizes rounded up to the next ⅛″; strips cut across ${fmt(USABLE)} of usable width.</div>
<h2>1 · Day pieces, counted per shape</h2>
<table><thead><tr><th>Piece</th><th>Shape</th><th>Finished</th><th>Cut</th><th>How</th><th>Pieces</th></tr></thead><tbody>${shapeRows}</tbody></table>
<div class="cap">${total} pieces, one per day place. Same shape, same pile: ${[...first.codes].join(', ')} are one size, so they are cut and stacked together; the code tells you which block they go in.</div>
<div class="row"><div class="col">
<h2>2 · Fabric to have on hand</h2>
<table class="ledger"><thead><tr><th>Fabric</th><th>Range</th><th>Most</th><th>Enough for</th></tr></thead><tbody>${worstRows}</tbody></table>
<div class="cap">The yardage's worst case: each range's most days expected (its days in the sample). You won't use all of it.</div>
</div><div style="width:95mm">
<h2>3 · Template</h2>
${templateSvg(first.poly, [...first.codes][0]!, `Cut ${total}, fabric from the workbook`)}
<div class="cap" style="margin-top:3mm">True size. Check: the cut piece measures ${cutLabel(first.cut)}.</div>
</div></div>
<h2>4 · Pieces that aren't days</h2>
<table><thead><tr><th>Fabric</th><th>Shape</th><th>Finished</th><th>Cut</th><th>How</th><th>Pieces</th></tr></thead><tbody>${plain}</tbody></table>`;
  return { heading: 'Cut ahead: pieces', body };
}
let docRef: RrqDoc | null = null;

// ---------- the workbook ----------
/** One block's days as ledger rows (every value's value and range; pieces; made). */
function ledgerRows(m: Model, k: number, opts: { wide: boolean }) {
  const info = m.numbers[k - 1]!;
  const days = m.days.slice(info.first - 1, info.first - 1 + info.len);
  const vals = m.plan.slots.map((_, v) => v);
  const placed = placesOf(m.plan, k).length > 0;
  const rows = days.map((d, i) => {
    const has = vals.every((v) => m.valueOf(d.date, v).key);
    const cells = placed
      ? vals.map((v) => rangeCell(m, d.date, v, opts.wide)).join('')
      : `<td class="past" colspan="${vals.length * 2}">not on the quilt</td>`;
    return `<tr class="${i % 2 ? 'alt' : ''}"><td class="num">${d.date.slice(8).replace(/^0/, '')}</td><td>${WD[dt(d.date).getUTCDay()]}</td>${cells}<td class="pc">${esc(piecesText(d.pieces, m))}</td>${made(d.date, has)}</tr>`;
  });
  return rows.join('');
}
/** Pieces of the number's blocks that aren't days (the block's own colors, places past the month),
 *  listed once with their fabric. */
function pastNote(m: Model, k: number) {
  const by = new Map<string, { code: string; fill: string; n: number }>();
  for (const p of placesOf(m.plan, k))
    for (const x of m.slotPieces.get(p.space) ?? [])
      if (!x.day && x.piece.fill !== 'none') {
        const id = `${x.code}|${x.piece.fill}`;
        const e = by.get(id) ?? { code: x.code, fill: x.piece.fill, n: 0 };
        e.n++;
        by.set(id, e);
      }
  if (!by.size) return '';
  const past = m.numbers[k - 1]!.kind === 'month' ? ' (places past the month)' : '';
  return `<div class="cap">Not days${past}: ${[...by.values()].map((e) => `${e.n} × ${e.code} in ${pill(m, e.fill)}`).join(' ')}</div>`;
}
function ledgerHead(m: Model, wide: boolean) {
  return `<thead><tr><th>Day</th><th></th>${m.plan.slots
    .map((s) => `<th>${esc(s.label)}${s.unit ? ` ${esc(s.unit)}` : ''}</th><th>Fabric: circle one${wide ? ', or as entered' : ''}</th>`)
    .join('')}<th>Pieces</th><th>Made</th></tr></thead>`;
}

function workbookSheets(m: Model, ks: number[], perPage: number) {
  const sheets: { heading: string; body: string }[] = [];
  for (let i = 0; i < ks.length; i += perPage) {
    const group = ks.slice(i, i + perPage);
    const two = perPage > 1;
    const cols = group
      .map((k) => {
        const info = m.numbers[k - 1]!;
        const date = m.days[info.first - 1]!.date;
        const ps = placesOf(m.plan, k);
        const names = [...new Set(ps.map((p) => `Block ${m.blockNo.get(shownBlock(m, p))} · ${m.blocks.get(shownBlock(m, p))?.notecard.name}`))];
        return `<div class="col"><h3>${MONTH[dt(date).getUTCMonth()]} ${dt(date).getUTCFullYear()} <span class="rt" style="font-weight:400">${esc(names.join(', '))}</span></h3>
<table class="ledger${two ? ' dense' : ''}">${ledgerHead(m, !two)}<tbody>${ledgerRows(m, k, { wide: !two })}</tbody></table>${pastNote(m, k)}</div>`;
      })
      .join('');
    const first = m.days[m.numbers[group[0]! - 1]!.first - 1]!.date;
    const last = m.numbers[group.at(-1)! - 1]!;
    const lastDate = m.days[last.first + last.len - 2]!.date;
    sheets.push({
      heading: `Workbook: ${MO[dt(first).getUTCMonth()]} to ${MO[dt(lastDate).getUTCMonth()]}`,
      body: `${scaleKey(m)}<div class="row">${cols}</div>`,
    });
  }
  return sheets;
}

/** A Weeks workbook: a month of days per page, the week each falls in. */
function weeksWorkbook(m: Model, month: number) {
  const days = m.days.filter((d) => dt(d.date).getUTCMonth() === month);
  const vals = m.plan.slots.map((_, v) => v);
  let lastK = 0;
  const rows = days
    .map((d, i) => {
      const placed = placesOf(m.plan, d.k).length > 0;
      const has = vals.every((v) => m.valueOf(d.date, v).key);
      const cells = placed
        ? vals.map((v) => rangeCell(m, d.date, v, false)).join('')
        : `<td class="past" colspan="${vals.length * 2}">not on the quilt</td>`;
      const wk = d.k !== lastK ? `<b>${esc(d.label)}</b>` : '';
      const top = d.k !== lastK && i ? ' style="border-top:0.4mm solid #000"' : '';
      lastK = d.k;
      return `<tr class="${i % 2 ? 'alt' : ''}"${top}><td class="num">${dt(d.date).getUTCDate()}</td><td>${WD[dt(d.date).getUTCDay()]}</td><td>${wk}</td>${cells}<td class="pc">${esc(piecesText(d.pieces, m))}</td>${made(d.date, has)}</tr>`;
    })
    .join('');
  return {
    heading: `Workbook: ${MONTH[month]}`,
    body: `${scaleKey(m)}<table class="ledger"><thead><tr><th>Day</th><th></th><th>Block</th>${m.plan.slots
      .map((s) => `<th>${esc(s.label)} ${esc(s.unit ?? '')}</th><th>Fabric: circle one</th>`)
      .join('')}<th>Pieces</th><th>Made</th></tr></thead><tbody>${rows}</tbody></table>
<div class="cap">Pieces: A = ${esc(m.plan.slots[0]!.label)}, B = ${esc(m.plan.slots[1]?.label ?? '')} (2A<b>B</b> is a 2A strip in the ${esc(m.plan.slots[1]?.label ?? '')} block). Days past Wk 16 have no block on this quilt yet.</div>`,
  };
}

// ---------- Block by block ----------
function blockSection(m: Model, k: number) {
  const info = m.numbers[k - 1]!;
  const ps = placesOf(m.plan, k);
  const first = m.days[info.first - 1]!.date;
  const last = m.days[info.first + info.len - 2]!.date;
  const two = m.plan.slots.length > 1;
  const done = (d: number) => m.days[d - 1]!.date <= DONE_THROUGH;
  const now = new Set(m.days.filter((d) => m.valueOf(d.date, 0).key).map((d) => d.d));
  const wide = ps.length === 1 && m.slots.find((s) => s.id === ps[0]!.space)!.size[0] > 10;
  const name = (p: (typeof ps)[number]) =>
    `Block ${m.blockNo.get(shownBlock(m, p))} · ${esc(m.blocks.get(shownBlock(m, p))?.notecard.name ?? '')}`;
  const drawings = ps
    .map((p) => {
      const slot = m.slots.find((s) => s.id === p.space)!;
      const reads = m.plan.slots[seriesOf(p, 0)]!.label;
      return `<div>${two ? `<div class="cap">${name(p)} · reads <b>${esc(reads)}</b></div>` : ''}${blockSvg(m, slot, wide ? 150 : 36, { done, now, color: false })}</div>`;
    })
    .join('');
  const codes = [...new Set(m.days.slice(info.first - 1, info.first - 1 + info.len).flatMap((d) => d.pieces.map((p) => p.code)))];
  const cut = m.days[info.first - 1]!.pieces[0]?.cut;
  const head = `<h2>${esc(info.label)} · ${shortDate(first)}${info.len > 1 ? ` to ${shortDate(last)}` : ''} <span class="rt" style="font-weight:400">${info.len} days${wide ? ` · ${name(ps[0]!)}` : ''} · pieces ${codes.join(', ')}${cut ? `: ${KIND[cut.kind].toLowerCase()} ${finishedLabel(cut)} finished, cut ${cutLabel(cut)}` : ''}</span></h2>`;
  const legend = `<div class="cap">Numerals: the day of the block. Hatched: made. #: the day's fabric number, once entered.</div>`;
  if (wide) {
    // A month: block across the top, the days in two runs side by side.
    const rowsOf = (from: number, to: number) => {
      const sub = { ...m, numbers: m.numbers.map((x, i) => (i === k - 1 ? { ...x, first: info.first + from, len: to - from } : x)) };
      return ledgerRows(sub as Model, k, { wide: false });
    };
    const half = Math.ceil(info.len / 2);
    return `${head}<div class="row">${drawings}<div class="col">${legend}${pastNote(m, k)}</div></div><div class="row" style="margin-top:1.5mm">
<div class="col"><table class="ledger tight">${ledgerHead(m, false)}<tbody>${rowsOf(0, half)}</tbody></table></div>
<div class="col"><table class="ledger tight">${ledgerHead(m, false)}<tbody>${rowsOf(half, info.len)}</tbody></table></div></div>`;
  }
  return `${head}<div class="row">${drawings}<div class="col">${legend}${pastNote(m, k)}</div></div>
<table class="ledger" style="margin-top:1.5mm">${ledgerHead(m, false)}<tbody>${ledgerRows(m, k, { wide: false })}</tbody></table>`;
}

// ---------- the cover ----------
function cover(project: string) {
  const body = `
<h2 style="font-size:16pt;margin-top:4mm">Ledger</h2>
<p>The printout you already know, with days added. Same sheets, same fonts, same pill labels and true-size templates as Print today; what's new is a ruled table with one line per day. It's dense on purpose: few pages, little ink, and it reads in black and white because every range fabric has a number printed in its swatch (the same fabric numbers the pills already use).</p>
<table style="margin:3mm 0"><thead><tr><th>Sheet</th><th>What it is</th><th>Pages</th></tr></thead><tbody>
<tr><td><a href="as-you-go.html"><b>As you go</b></a></td><td>Jan 11 to 13 entered at once (Weeks, two values): the days' table, what to cut from which fabric, a true-size template, the block with these days shaded and where it sits in the quilt.</td><td>1</td></tr>
<tr><td><a href="cut-ahead.html"><b>Cut ahead</b></a></td><td>Months quilt: every day piece counted per shape, uncolored, plus what fabric to have on hand and the pieces that aren't days. Then the <b>workbook</b>: a ruled line per day, two months per page, values written in or circled. A Weeks workbook page with two values at the end.</td><td>1 + 6 + 1</td></tr>
<tr><td><a href="block-by-block.html"><b>Block by block</b></a></td><td>Half-page sections, two blocks per page: Wk 1 and Wk 2 (each week is two blocks, High and Low), then January and February of the Months quilt.</td><td>2</td></tr>
</tbody></table>
<h3>What it reuses</h3>
<p class="cap" style="font-size:9pt;color:#000">The sheet frame (header, footer, 10 pt type, 0.3 mm rules), the rotary chart's columns and wording (<i>Finished, Cut, How, Pieces</i>; <i>3 strips 1″ wide → 120 cuts</i>), fabric pills and fabric numbers, <code>TemplatePiece</code>'s template drawing (cut line, dashed sewing line, grain arrow, SA label), template codes 1A, 2A from <code>templates()</code>, cut sizes from <code>cutFor</code>/<code>cutPlan</code>, worst-case counts from <code>dataYardagePieces</code>. New: one table component (the ledger) and a block outline with day numerals (the Design tab already draws numerals). Make would be three new sheet kinds in <code>PrintPreview</code> plus a screen version of the same table.</p>
<h3>How this answers the open questions</h3>
<table><tbody>
<tr><td><b>Where Make lives</b></td><td>A third quilt editor tab, <b>Make</b>, beside Design and Print. Its screen is the ledger table (the workbook) with the day's steps under the row you typed in; its Print button prints these same sheets. Print keeps its sections and gains <i>Workbook</i> and <i>Block by block</i> for quilts with data.</td></tr>
<tr><td><b>Done marks</b></td><td>In the file: a made date per day, with a format version bump. The ledger's Made column is the record a year-long project needs, and it has to travel with the quilt to another device. The printed box is the paper copy of the same mark.</td></tr>
<tr><td><b>As you go / Cut ahead</b></td><td>Two views, not a saved choice. They are the same ledger: As you go prints the rows you just entered with their cuts; Cut ahead prints all rows blank plus the cut list. Many quilters do both (cut strips ahead, choose fabric daily).</td></tr>
<tr><td><b>Cut ahead labels</b></td><td>Counted per shape only. One pile per shape, as the cutting chart does today. The workbook is the bridge from pile to day: the pieces column says which code each day takes. Labeling 365 pieces by day is a lot of paper for little gain.</td></tr>
<tr><td><b>Joining blocks</b></td><td>Stop at the block. The steps end at "sew it in Wk 2, place 3"; the quilt map shows where the block goes. Joining blocks stays in the ordinary printout (the quilt picture and key).</td></tr>
</tbody></table>
<h3>What this is bad at</h3>
<p class="cap" style="font-size:9pt;color:#000">It looks like a spreadsheet; nobody pins it on the wall. Eleven ranges make a long row of chips to circle, and four values (A to D) would need landscape or a second line per day. A month block in a half page is cramped (4 mm rows). It shows little of the quilt itself: the picture is still the Picture sheet's job. And it assumes the quilter is happy reading codes (1A, #5) instead of looking at colors.</p>
<p class="cap">Built from test/fixtures/formats/demo-v10.rrq with the real model code (test/vitest/__tests__/zz-explore-041.spec.ts). Entries are made up: Jan 1 to 14 entered, Jan 1 to 10 marked made.</p>`;
  return doc('Ledger: spec 041 printouts', [{ heading: "Cover", body }], null, project);
}

it('writes the Ledger mockups', async () => {
  const r = await parseProject(readFileSync('test/fixtures/formats/demo-v10.rrq', 'utf8'));
  if (!r.ok) throw new Error('fixture');
  const d = structuredClone(r.doc) as RrqDoc;
  const [months, weeks] = d.project.quilts.filter((q) => q.data) as [Quilt, Quilt];
  months.data!.entries = Object.fromEntries(HIGH.map((v, i) => [jan(i), [v]]));
  weeks.data!.entries = Object.fromEntries(LOW.map((v, i) => [jan(i), [HIGH[i]!, v]]));
  docRef = d;
  const M = build(d, months);
  const W = build(d, weeks);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/index.html`, cover('Demo v10'));
  writeFileSync(`${OUT}/as-you-go.html`, asYouGo(W, 11, 13));
  const months12 = M.numbers.map((_, i) => i + 1);
  writeFileSync(
    `${OUT}/cut-ahead.html`,
    doc('Cut ahead', [cutAheadSheet(M), ...workbookSheets(M, months12, 2), { ...weeksWorkbook(W, 0), m: W }], M, 'Demo v10'),
  );
  writeFileSync(
    `${OUT}/block-by-block.html`,
    doc(
      'Block by block',
      [
        { m: W, heading: 'Block by block: Wk 1, Wk 2', body: `<div class="half">${blockSection(W, 2)}</div><div class="half">${blockSection(W, 3)}</div>` },
        { m: M, heading: 'Block by block: Jan, Feb', body: `<div class="half">${blockSection(M, 1)}</div><div class="half">${blockSection(M, 2)}</div>` },
      ],
      M,
      'Demo v10',
    ),
  );
});
