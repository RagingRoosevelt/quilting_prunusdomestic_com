// Throwaway exploration for spec 041 (direction: Block kits). Builds static print mockups from the
// demo fixture with the real model code and writes them to explore/041/. Not app code.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { produce } from 'immer';
import { builtinItems } from '@/content/starter';
import {
  dayOf,
  numberInfo,
  numberCount,
  placeDate,
  placesOf,
  sampleValue,
  scaleEntries,
  scaleFill,
  seriesOf,
} from '@/model/data-quilt';
import { parseProject } from '@/model/io';
import { generateFor, type Slot } from '@/model/layout/slots';
import { syncDraft } from '@/model/library-items';
import { fmtLen } from '@/model/print/format';
import { pack } from '@/model/print/pack';
import { quiltPieces, templates, type Piece } from '@/model/print/pieces';
import { bounds, offset, shapeKey } from '@/model/print/polygon';
import { cutFor } from '@/model/print/rotary';
import { pointInPolygon, type Pt } from '@/model/geometry/path';
import type { DataPlace, DataPlan, ValueSlot } from '@/model/schema/data-quilt';
import type { PlainFill } from '@/model/schema/coloring';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const OUT = 'explore/041';
const SEAM = 0.25;
const STEP = 0.125;

// Plausible Jan 2027 highs (°F) for the first 13 days; lows 12 under. Days 1 to 10 were entered
// and made earlier; 11 to 13 are the newly entered ones (As you go).
const HIGHS = [34, 41, 28, 22, 19, 25, 37, 44, 39, 31, 27, 18, 24];
const NEW = new Set(['2027-01-11', '2027-01-12', '2027-01-13']);
const DONE = new Set(HIGHS.slice(0, 10).map((_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`));

// ---------------------------------------------------------------- model helpers

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dt = (key: string) => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};
const short = (key: string) => `${MONTHS[dt(key).getUTCMonth()]} ${dt(key).getUTCDate()}`;
const wday = (key: string) => WD[dt(key).getUTCDay()]!;
const VALUE_NAMES = ['A', 'B', 'C', 'D'];

interface Color {
  name: string;
  css: string;
  dark: boolean;
}
let COLORS = new Map<string, Color>();
function loadColors(doc: RrqDoc) {
  const all = [...builtinItems().colors, ...doc.project.palette.colors] as Any[];
  COLORS = new Map(
    all.map((c) => {
      const [r, g, b] = c.rgb as number[];
      return [c.id, { name: c.notecard.name, css: `rgb(${r},${g},${b})`, dark: r * 0.3 + g * 0.59 + b * 0.11 < 120 }];
    }),
  );
}
const colorOf = (f: PlainFill | string | undefined): Color => {
  const id = typeof f === 'string' ? f.replace(/^color:/, '') : f && 'color' in f ? f.color : undefined;
  return (id && COLORS.get(id)) || { name: '?', css: '#ccc', dark: false };
};

/** Short range names for circles: <10, 10s, 20s … 100+. */
function rangeShort(s: ValueSlot): string[] {
  if (s.kind === 'category') return s.categories.map((c) => c.name.slice(0, 4));
  const n = s.ranges.length;
  return s.ranges.map((r, i) => (i === 0 ? `<${r.to}` : i === n - 1 ? `${r.from}+` : `${r.from}s`));
}

interface KitPiece {
  poly: Pt[];
  piece: Piece;
  letter: string;
  /** Place day (1-based) and the quilt value it reads, for data pieces. */
  day?: number;
  vs?: number;
  numeral?: number;
}
interface KitBlock {
  place: DataPlace;
  slot: Slot;
  name: string;
  pieces: KitPiece[];
}
interface KitDay {
  day: number;
  date: string;
  /** One row per quilt value the kit's pieces read on this day. */
  rows: { vs: number; letters: string[]; value: number | string | null | undefined; fill?: PlainFill }[];
}
interface Kit {
  k: number;
  label: string;
  title: string;
  info: NonNullable<ReturnType<typeof numberInfo>>;
  blocks: KitBlock[];
  days: KitDay[];
  /** Pieces that are no day's (the block's own colors, places past the month). */
  own: KitPiece[];
}

function buildKit(doc: RrqDoc, q: Quilt, k: number): Kit {
  const plan = q.data!;
  const off: Quilt = { ...q, data: { ...plan, on: false } };
  const slots = generateFor(q).slots;
  const info = numberInfo(plan, k)!;
  const raw = placesOf(plan, k).map((place) => {
    const slot = slots.find((s) => s.id === place.space)!;
    const content = q.layers[0].slots[place.space]!;
    const block = doc.project.blocks.find((b) => b.id === content.block)!;
    return { place, slot, name: block.notecard.name, pieces: quiltPieces(doc, off, undefined, [slot]) };
  });
  const letters = new Map(templates(raw.flatMap((b) => b.pieces)).map((t) => [shapeKey(t.poly), t.letter]));
  const blocks: KitBlock[] = raw.map((b) => ({
    ...b,
    pieces: b.pieces.map((p) => {
      const m = /^data:(\d+)(?:\.(\d))?$/.exec(p.fill);
      const out: KitPiece = { poly: p.poly, piece: p, letter: letters.get(shapeKey(p.poly))! };
      if (m) {
        const n = Number(m[1]);
        const own = Number(m[2] ?? 0);
        const day = dayOf(plan, k, { n, ...(own ? { slot: own } : {}) });
        if (day) Object.assign(out, { day, vs: seriesOf(b.place, own), numeral: n });
      }
      return out;
    }),
  }));
  const days: KitDay[] = [];
  for (let d = info.first; d < info.first + info.len; d++) {
    const date = placeDate(plan, d);
    const mine = blocks.flatMap((b) => b.pieces.filter((p) => p.day === d));
    const vss = [...new Set(mine.map((p) => p.vs!))].sort();
    days.push({
      day: d - info.first + 1,
      date,
      rows: vss.map((vs) => {
        const value = plan.entries[date]?.[vs];
        const fill = scaleFill(plan.slots[vs]!, value);
        return { vs, letters: mine.filter((p) => p.vs === vs).map((p) => p.letter), value, ...(fill ? { fill } : {}) };
      }),
    });
  }
  const first = placeDate(plan, info.first);
  const label = info.label;
  const title =
    info.kind === 'month'
      ? `${LONG[dt(first).getUTCMonth()]} ${dt(first).getUTCFullYear()}`
      : info.kind === 'week'
        ? `${label}, ${short(first)} to ${short(placeDate(plan, info.first + info.len - 1))}`
        : short(first);
  return { k, label, title, info, blocks, days, own: blocks.flatMap((b) => b.pieces.filter((p) => !p.day)) };
}

const cutText = (p: Piece) => {
  const c = cutFor(p, SEAM, STEP);
  if (c.kind === 'square' || c.kind === 'rect') return `${fmtLen(c.cut[1], 'in')} × ${fmtLen(c.cut[0], 'in')}`;
  if (c.kind === 'template') return 'template';
  return `${c.kind} ${fmtLen(c.cut[0], 'in')}`;
};
const finishedText = (p: Piece) => {
  const c = cutFor(p, 0, 0);
  return `${fmtLen(c.finished[1], 'in')} × ${fmtLen(c.finished[0], 'in')}`;
};
const isTemplate = (p: Piece) => cutFor(p, SEAM, STEP).kind === 'template';
const valueText = (s: ValueSlot, v: unknown) =>
  v === null || v === undefined || v === '' ? '' : `${v}${s.unit ? ` ${s.unit}` : ''}`;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const slotPos = (id: string) => {
  const m = /r(\d+)c(\d+)/.exec(id);
  return m ? `row ${m[1]}, column ${m[2]}` : id;
};
const valueName = (plan: DataPlan, vs: number) => plan.slots[vs]?.label ?? VALUE_NAMES[vs]!;

// ---------------------------------------------------------------- drawing

const segDist = (p: Pt, a: Pt, b: Pt) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
/** A label spot: the middle of the longest edge, moved in to the middle of the piece's width there
 *  (thin L shapes defeat roomiest's grid). `r`: room around it; `ang`: the edge's angle, upright. */
function spotOf(poly: Pt[]): { p: Pt; r: number; ang: number } {
  let i = 0;
  let L = 0;
  poly.forEach((a, k) => {
    const b = poly[(k + 1) % poly.length]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > L) [i, L] = [k, l];
  });
  const a = poly[i]!;
  const b = poly[(i + 1) % poly.length]!;
  const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let n: Pt = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  if (!pointInPolygon([mid[0] + n[0] * 1e-3, mid[1] + n[1] * 1e-3], poly)) n = [-n[0], -n[1]];
  const room = (q: Pt) => Math.min(...poly.map((x, k) => segDist(q, x, poly[(k + 1) % poly.length]!)));
  let best = { p: mid, r: 0 };
  for (let k = 1; k <= 60; k++) {
    const t = (k / 60) * L * 0.5;
    const q: Pt = [mid[0] + n[0] * t, mid[1] + n[1] * t];
    if (!pointInPolygon(q, poly)) break;
    const r = room(q);
    if (r > best.r) best = { p: q, r };
    else if (r < best.r * 0.9) break;
  }
  let ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  if (ang > 90 || ang < -90) ang += 180;
  if (Math.abs(ang) > 89) ang = -90;
  return { ...best, ang };
}

const pathD = (poly: Pt[], dx = 0, dy = 0) =>
  'M' + poly.map(([x, y]) => `${(x - dx).toFixed(3)} ${(y - dy).toFixed(3)}`).join('L') + 'Z';

type Mode = { kind: 'open' } | { kind: 'entered' } | { kind: 'asyougo' };

/** A kit block drawn: entered days in their range color, open days white with numerals. */
function blockSvg(kit: Kit, b: KitBlock, plan: DataPlan, widthIn: number, mode: Mode, maxH = 99) {
  const [x0, y0, x1, y1] = bounds(b.pieces.flatMap((p) => p.poly));
  const w = x1 - x0;
  const h = y1 - y0;
  const scale = Math.min(widthIn / w, maxH / h);
  const multi = new Set(b.pieces.map((p) => p.letter)).size > 1;
  const parts = b.pieces.map((p) => {
    const day = p.day ? kit.days[p.day - kit.info.first] : undefined;
    const row = day?.rows.find((r) => r.vs === p.vs);
    const isNew = !!day && NEW.has(day.date);
    const done = !!day && DONE.has(day.date);
    let fill = '#fff';
    let ink = '#111';
    let op = 1;
    if (!p.day) {
      const c = colorOf(p.piece.fill);
      fill = c.css;
      ink = c.dark ? '#fff' : '#111';
    } else if (row?.fill && mode.kind !== 'open') {
      const c = colorOf(row.fill);
      fill = c.css;
      ink = c.dark ? '#fff' : '#111';
      if (mode.kind === 'asyougo' && !isNew) op = 0.35;
    }
    const { p: at, r } = spotOf(p.poly);
    const fs = Math.min(r * 1.25, 0.16 / scale * 1.1, 0.42);
    const txt =
      p.numeral !== undefined
        ? `<text x="${(at[0] - x0).toFixed(3)}" y="${(at[1] - y0).toFixed(3)}" font-size="${fs.toFixed(3)}" fill="${ink}" text-anchor="middle" dominant-baseline="central" font-weight="${isNew && mode.kind === 'asyougo' ? 700 : 400}">${p.numeral}${p.vs ? VALUE_NAMES[p.vs] : ''}</text>` +
          (multi ? `<text x="${(at[0] - x0).toFixed(3)}" y="${(at[1] - y0 + fs * 0.9).toFixed(3)}" font-size="${(fs * 0.6).toFixed(3)}" fill="${ink}" text-anchor="middle" dominant-baseline="central">${p.letter}</text>` : '')
        : `<text x="${(at[0] - x0).toFixed(3)}" y="${(at[1] - y0).toFixed(3)}" font-size="${(fs * 0.55).toFixed(3)}" fill="${ink}" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 ${(at[0] - x0).toFixed(3)} ${(at[1] - y0).toFixed(3)})">past</text>`;
    const ring = isNew && mode.kind === 'asyougo' ? `<path d="${pathD(p.poly, x0, y0)}" fill="none" stroke="#000" stroke-width="${(0.03 / scale).toFixed(3)}"/>` : '';
    return `<g opacity="${op}"><path d="${pathD(p.poly, x0, y0)}" fill="${fill}" stroke="#222" stroke-width="${(0.008 / scale * 2).toFixed(4)}"/>${txt}</g>${ring}${done && mode.kind === 'asyougo' ? '' : ''}`;
  });
  return `<svg class="block" viewBox="0 0 ${w.toFixed(3)} ${h.toFixed(3)}" style="width:${(w * scale).toFixed(3)}in;height:${(h * scale).toFixed(3)}in">${parts.join('')}</svg>`;
}

/** The range circles for a workbook row; `pick` = the range index chosen (others faded). */
function circles(s: ValueSlot, pick: number | undefined, size = 0.17) {
  const entries = scaleEntries(s);
  const r = size / 2;
  const gap = 0.035;
  const W = entries.length * (size + gap);
  const dots = entries
    .map((e, i) => {
      const c = colorOf(e.fill);
      const cx = r + i * (size + gap) + 0.01;
      const faded = pick !== undefined && pick !== i;
      const chosen = pick === i;
      return `<g opacity="${faded ? 0.12 : 1}"><circle cx="${cx}" cy="${r + 0.01}" r="${r * 0.62}" fill="${c.css}" stroke="#555" stroke-width="0.006"/><circle cx="${cx}" cy="${r + 0.01}" r="${r - 0.004}" fill="none" stroke="${chosen ? '#000' : '#999'}" stroke-width="${chosen ? 0.022 : 0.006}"/></g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${W + 0.02} ${size + 0.02}" style="width:${W + 0.02}in;height:${size + 0.02}in;display:block">${dots}</svg>`;
}

function rangeHeader(s: ValueSlot, size = 0.17) {
  const gap = 0.035;
  const labels = rangeShort(s);
  return `<div class="rh" style="width:${labels.length * (size + gap) + 0.02}in">${labels
    .map((l) => `<span style="width:${size + gap}in">${esc(l)}</span>`)
    .join('')}</div>`;
}

function legend(s: ValueSlot) {
  return `<div class="legend">${scaleEntries(s)
    .map((e) => {
      const c = colorOf(e.fill);
      return `<span><i style="background:${c.css}"></i>${esc(e.text)} <b>${esc(c.name)}</b></span>`;
    })
    .join('')}</div>`;
}

// ---------------------------------------------------------------- pages

const sheet = (body: string, foot: string, cls = '') =>
  `<section class="sheet ${cls}">${body}<footer>${foot}</footer></section>`;

function kitHead(kit: Kit, part: string, q: Quilt) {
  return `<header class="kh"><div class="kitno">Kit ${kit.k}</div><div><div class="kt">${esc(kit.title)}</div><div class="ks">${esc(q.notecard.name)} · ${part}</div></div></header>`;
}

/** Envelope front: what's in the kit and the block it makes. */
function coverPage(kit: Kit, q: Quilt, plan: DataPlan, kits: number) {
  const vss = [...new Set(kit.days.flatMap((d) => d.rows.map((r) => r.vs)))];
  const b0 = kit.blocks[0]!;
  const [x0, y0, x1, y1] = bounds(b0.pieces.flatMap((p) => p.poly));
  const dayPieces = kit.blocks.flatMap((b) => b.pieces.filter((p) => p.day));
  const byLetter = new Map<string, { n: number; p: Piece }>();
  for (const p of dayPieces) {
    const e = byLetter.get(p.letter) ?? { n: 0, p: p.piece };
    e.n++;
    byLetter.set(p.letter, e);
  }
  const anyTemplates = dayPieces.some((p) => isTemplate(p.piece));
  const cutsLine = anyTemplates
    ? `${dayPieces.length} day templates (${byLetter.size} shapes), one per piece, each marked with its day`
    : [...byLetter].map(([l, e]) => `${e.n} × piece ${l}, ${cutText(e.p)}`).join('; ');
  // Stock to cut ahead: last year's (the sample's) days in each range for these dates.
  const stock = vss
    .map((vs) => {
      const s = plan.slots[vs]!;
      const entries = scaleEntries(s);
      const counts = entries.map(() => 0);
      for (const d of kit.days) {
        const f = scaleFill(s, sampleValue(plan, d.date, vs));
        const i = entries.findIndex((e) => e.fill === f);
        if (i >= 0) counts[i]! += d.rows.find((r) => r.vs === vs)?.letters.length ?? 0;
      }
      return `<div class="stock"><b>${esc(valueName(plan, vs))}</b>${entries
        .map((e, i) => (counts[i] ? `<span><i style="background:${colorOf(e.fill).css}"></i>${esc(colorOf(e.fill).name)} <b>${counts[i]! + 1}</b></span>` : ''))
        .join('')}</div>`;
    })
    .join('');
  const entered = kit.days.filter((d) => d.rows.every((r) => r.value !== undefined && r.value !== null)).length;
  const body = `
    ${kitHead(kit, `kit ${kit.k} of ${kits}`, q)}
    <div class="envelope">Keep this page on the front of the envelope. Everything for this block goes inside.</div>
    <div class="pic">${kit.blocks.map((b) => `<figure>${blockSvg(kit, b, plan, kit.blocks.length > 1 ? 3.3 : 6.9, { kind: 'entered' }, 3.2)}<figcaption>${esc(b.name)} · ${esc(valueName(plan, b.pieces.find((p) => p.vs !== undefined)?.vs ?? 0))} · goes at ${slotPos(b.place.space)}</figcaption></figure>`).join('')}</div>
    <div class="facts">
      <div><b>${kit.info.len} days</b>${esc(short(kit.days[0]!.date))} to ${esc(short(kit.days.at(-1)!.date))}</div>
      <div><b>${fmtLen(x1 - x0, 'in')} × ${fmtLen(y1 - y0, 'in')}</b>finished block${kit.blocks.length > 1 ? `, × ${kit.blocks.length}` : ''}</div>
      <div><b>${entered} of ${kit.info.len}</b>days entered</div>
    </div>
    <h3>In this envelope</h3>
    <ul class="check">
      <li>This cover</li>
      <li>The block page: the block, its days, a row per day to write the value and circle the fabric</li>
      <li>Cut sheet: ${esc(cutsLine)}</li>
      <li>Day labels (Avery 5167, 80 per sheet): one per piece, "${esc(short(kit.days[11]?.date ?? kit.days[0]!.date))} · ${esc(kit.days[11]?.rows[0]?.letters[0] ?? 'A')}"</li>
      ${kit.own.length ? `<li>${kit.own.length} pieces that are no day's (${esc([...new Set(kit.own.map((p) => colorOf(p.piece.fill).name))].join(', '))}): cut them now</li>` : ''}
    </ul>
    <h3>Each day</h3>
    <ol class="steps">
      <li>Write the day's ${esc(vss.map((v) => valueName(plan, v).toLowerCase()).join(' and '))} on its row and circle the fabric it falls in.</li>
      <li>Cut the day's piece from that fabric${anyTemplates ? ' (iron its template on, shiny side down)' : ''} and stick the day's label on it.</li>
      <li>Sew it on in day order: the numbers on the block show where.</li>
      <li>Tick Cut and Sewn on the row. When every row is ticked the block is done: ${fmtLen(x1 - x0 + 2 * SEAM, 'in')} × ${fmtLen(y1 - y0 + 2 * SEAM, 'in')} with seams.</li>
    </ol>
    <h3>Cut ahead (optional)</h3>
    <p class="small">Last year in these days the sample had this many in each fabric. Cut that plus one of each and keep them in the envelope; return what is left over.</p>
    ${stock}
    <h3>Fabrics</h3>
    ${vss.map((vs) => `<div class="small"><b>${esc(valueName(plan, vs))}</b></div>${legend(plan.slots[vs]!)}`).join('')}
  `;
  return sheet(body, `Kit ${kit.k} · cover · ${esc(q.notecard.name)}`);
}

/** The core page: block with numerals, a row per day with the range circles. */
function blockPage(kit: Kit, q: Quilt, plan: DataPlan, mode: Mode, opts: { title?: string } = {}) {
  const ayg = mode.kind === 'asyougo';
  const rows = kit.days
    .map((d) => {
      const isNew = NEW.has(d.date);
      const done = DONE.has(d.date);
      const cls = ayg ? (isNew ? 'new' : 'faded') : '';
      return d.rows
        .map((r, j) => {
          const s = plan.slots[r.vs]!;
          const pick = r.fill ? scaleEntries(s).findIndex((e) => e.fill === r.fill) : undefined;
          const v = valueText(s, r.value);
          const sub = d.rows.length > 1 ? `<span class="vn">${esc(valueName(plan, r.vs))}</span>` : '';
          const tick = (on: boolean) => `<span class="box">${on ? '✓' : ''}</span>`;
          const madeNow = ayg ? done : false;
          return `<tr class="${cls}${j ? ' cont' : ''}">
            <td class="dn">${j ? '' : d.day}</td>
            <td class="date">${j ? '' : `${wday(d.date)} ${esc(short(d.date))}`}</td>
            <td class="val">${sub}<span class="write">${v ? `<b>${esc(v)}</b>` : `<span class="u">${esc(s.unit ?? '')}</span>`}</span></td>
            <td class="circ">${circles(s, pick === -1 ? undefined : pick, ayg ? 0.14 : 0.17)}</td>
            <td class="pc">${esc(r.letters.join(', '))}</td>
            <td class="ticks">${tick(madeNow)}${tick(madeNow)}</td>
          </tr>`;
        })
        .join('');
    })
    .join('');
  const s0 = plan.slots[kit.days[0]!.rows[0]!.vs]!;
  const own = kit.own.length
    ? `<p class="small own">Not a day's: ${[...new Map(kit.own.map((p) => [colorOf(p.piece.fill).name + p.letter, p])).values()]
        .map((p) => `<i class="sw" style="background:${colorOf(p.piece.fill).css}"></i>${kit.own.filter((o) => o.letter === p.letter && o.piece.fill === p.piece.fill).length} × ${p.letter} in ${esc(colorOf(p.piece.fill).name)} (past the month, the plan's filler)`)
        .join('; ')}</p>`
    : '';
  const nowBox = ayg ? nowList(kit, q, plan) : '';
  const many = kit.days.reduce((a, d) => a + d.rows.length, 0);
  const body = `
    ${kitHead(kit, ayg ? 'As you go: Jan 11 to 13 entered' : opts.title ?? 'block page and workbook', q)}
    ${nowBox}
    <div class="pic">${kit.blocks.map((b) => `<figure>${blockSvg(kit, b, plan, kit.blocks.length > 1 ? 3.3 : 6.9, mode, ayg ? 1.3 : 2.1)}<figcaption>${esc(b.name)} · ${slotPos(b.place.space)}${kit.blocks.length > 1 ? ` · reads ${esc(valueName(plan, b.pieces.find((p) => p.vs !== undefined)?.vs ?? 0))}` : ''}</figcaption></figure>`).join('')}</div>
    ${own}
    <table class="wb ${many > 20 ? 'tight' : ''}">
      <thead><tr><th>Day</th><th>Date</th><th>Value</th><th>${rangeHeader(s0, ayg ? 0.14 : 0.17)}</th><th>Piece</th><th class="ticks"><span>Cut</span><span>Sewn</span></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  return sheet(body, `Kit ${kit.k} · ${ayg ? 'as you go' : 'block page'} · circle the fabric each day falls in, then cut and sew`, ayg ? 'ayg' : '');
}

/** As you go: what to cut and sew for the newly entered days. */
function nowList(kit: Kit, q: Quilt, plan: DataPlan) {
  const days = kit.days.filter((d) => NEW.has(d.date));
  const rows = days
    .flatMap((d) =>
      d.rows.map((r) => {
        const s = plan.slots[r.vs]!;
        const c = colorOf(r.fill);
        const piece = kit.blocks.flatMap((b) => b.pieces).find((p) => p.day === d.day + kit.info.first - 1 && p.vs === r.vs)!;
        return `<tr><td><b>${esc(short(d.date))}</b></td><td>${esc(valueText(s, r.value))}</td><td><i class="sw big" style="background:${c.css}"></i>${esc(c.name)}</td><td>${r.letters.length} × ${esc(r.letters.join(', '))}</td><td>${isTemplate(piece.piece) ? `template ${piece.letter}, label "${esc(short(d.date))} · ${piece.letter}"` : esc(cutText(piece.piece))}</td><td>${slotPos(kit.blocks.find((b) => b.pieces.includes(piece))!.place.space)}, day ${d.day}</td></tr>`;
      }),
    )
    .join('');
  return `<div class="now"><h3>Cut and sew now</h3><table><thead><tr><th>Day</th><th>Value</th><th>Fabric</th><th>Piece</th><th>Cut</th><th>Where</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="small">${made(kit)}</p></div>`;
}

function made(kit: Kit) {
  const done = kit.days.filter((d) => DONE.has(d.date));
  const open = kit.days.filter((d) => !DONE.has(d.date) && !NEW.has(d.date));
  const span = (l: KitDay[]) => (l.length === 1 ? `Day ${l[0]!.day} is` : `Days ${l[0]!.day} to ${l.at(-1)!.day} are`);
  return [done.length ? `${span(done)} made (ticked below, faded).` : '', open.length ? `${span(open)} still to come.` : ''].join(' ');
}

/** Cut sheet: per-day templates at true size, or the rotary cuts with stacks per day. */
function cutPages(kit: Kit, q: Quilt, plan: DataPlan, maxPages = 2) {
  const dayPieces = kit.blocks.flatMap((b) => b.pieces.filter((p) => p.day));
  const tpl = dayPieces.filter((p) => isTemplate(p.piece));
  const out: string[] = [];
  const W = 7.5;
  const H = 7.9;
  if (tpl.length) {
    const items = tpl.map((p) => {
      const cut = offset(p.poly, SEAM);
      const [x0, y0, x1, y1] = bounds(cut);
      // An L's open corner (top left, as Cornered Month Strip has it): smaller templates nest there.
      const v = cut.find(([x, y]) => x > x0 + 1e-6 && x < x1 - 1e-6 && y > y0 + 1e-6 && y < y1 - 1e-6);
      const open = v && !pointInPolygon([x0 + 1e-3, y0 + 1e-3], cut);
      return { p, cut, x0, y0, w: x1 - x0, h: y1 - y0, hollow: open ? { w: v[0] - x0, h: v[1] - y0 } : undefined };
    });
    const GAP = 0.12;
    const fit = items.filter((i) => i.w <= W && i.h <= H);
    const oversize = items.filter((i) => !fit.includes(i));
    // Groups: a template with smaller ones nested in its open corner, then the groups packed.
    const left = new Set(fit.sort((a, b) => b.w * b.h - a.w * a.h));
    const groups: { members: { it: (typeof items)[number]; x: number; y: number }[]; w: number; h: number }[] = [];
    for (const big of [...left]) {
      if (!left.has(big)) continue;
      left.delete(big);
      const members = [{ it: big, x: 0, y: 0 }];
      let cur = members[0]!;
      for (;;) {
        const h = cur.it.hollow;
        const next = h && [...left].find((o) => o.w + 2 * GAP <= h.w && o.h + 2 * GAP <= h.h);
        if (!next) break;
        left.delete(next);
        cur = { it: next, x: cur.x + GAP, y: cur.y + GAP };
        members.push(cur);
      }
      groups.push({ members, w: big.w, h: big.h });
    }
    const packed = pack(groups.map((g) => ({ w: g.w, h: g.h })), W, H, GAP, false);
    packed.pages.slice(0, maxPages).forEach((page, pi) => {
      const g = page
        .flatMap((pl) => groups[pl.index]!.members.map((m) => ({ it: m.it, x: pl.x + m.x, y: pl.y + m.y })))
        .map((pl) => {
          const it = pl.it;
          const dx = pl.x - it.x0;
          const dy = pl.y - it.y0;
          const t = (poly: Pt[]) => poly.map(([x, y]) => [x + dx, y + dy] as Pt);
          const d = kit.days[it.p.day! - kit.info.first]!;
          const sew = t(it.p.poly);
          const { p: lp, ang } = spotOf(sew);
          const [bx0, by0, bx1, by1] = bounds(sew);
          const room = Math.max(bx1 - bx0, by1 - by0);
          const vs = it.p.vs ?? 0;
          const lab = `${short(d.date)} · ${it.p.letter}${kit.blocks.length > 1 ? ` · ${valueName(plan, vs)}` : ''}`;
          return `<path d="${pathD(t(it.cut))}" fill="none" stroke="#000" stroke-width="0.012"/>
            <path d="${pathD(sew)}" fill="none" stroke="#000" stroke-width="0.008" stroke-dasharray="0.05 0.035"/>
            <text x="${lp[0].toFixed(3)}" y="${lp[1].toFixed(3)}" font-size="${Math.min(0.12, (room + 0.4) / (lab.length * 0.62)).toFixed(3)}" font-weight="700" text-anchor="middle" dominant-baseline="central" transform="rotate(${ang.toFixed(1)} ${lp[0].toFixed(3)} ${lp[1].toFixed(3)})">${esc(lab)}${room > 2.4 ? ' · fabric ________' : ''}</text>`;
        })
        .join('');
      const body = `${kitHead(kit, `cut sheet, templates ${pi + 1} of ${packed.pages.length}`, q)}
        <div class="tplhead"><svg viewBox="0 0 1 1" style="width:1in;height:1in;flex:none"><rect x="0.005" y="0.005" width="0.99" height="0.99" fill="none" stroke="#000" stroke-width="0.01"/><text x="0.5" y="0.5" font-size="0.14" text-anchor="middle" dominant-baseline="central">1″ square</text></svg><p class="small">${oversize.length ? `<b>${[...new Set(oversize.map((o) => short(kit.days[o.p.day! - kit.info.first]!.date)))].filter((_, i, a) => i === 0 || i === a.length - 1).join(' to ')}: larger than a page, printed in tiles (not shown in this mockup).</b> ` : ''}True size: check the 1″ square. Print on freezer paper; each template is one day's piece, marked with its day and letter. Iron it on the fabric you circled for that day. Solid line: cut. Dashed: sew. Smaller templates sit inside larger ones: cut the paper apart on the solid lines.</p></div>
        <svg viewBox="-0.02 -0.02 ${W + 0.04} ${H + 0.04}" style="width:${W + 0.04}in;height:${H + 0.04}in;margin-left:-0.02in">${g}</svg>`;
      out.push(sheet(body, `Kit ${kit.k} · templates · page ${pi + 1} of ${packed.pages.length}${packed.pages.length > maxPages && pi === maxPages - 1 ? ` (this mockup shows the first ${maxPages})` : ''}`, 'tpl'));
    });
  }
  const rot = dayPieces.filter((p) => !isTemplate(p.piece));
  if (rot.length) {
    const byCut = new Map<string, KitPiece[]>();
    for (const p of rot) byCut.set(`${p.letter}|${cutText(p.piece)}`, [...(byCut.get(`${p.letter}|${cutText(p.piece)}`) ?? []), p]);
    const groups = [...byCut.values()];
    const strips = groups
      .map((g) => {
        const p = g[0]!;
        const c = cutFor(p.piece, SEAM, STEP);
        // One 3½″-wide strip of a fabric gives this many pieces across a 40″ width of fabric.
        const per = Math.floor(40 / c.cut[1]);
        return `<tr><td class="big">${p.letter}</td><td>${esc(finishedText(p.piece))}</td><td><b>${esc(cutText(p.piece))}</b></td><td>${g.length}, one per day</td><td>a ${fmtLen(c.cut[0], 'in')} strip across the fabric gives ${per}</td></tr>`;
      })
      .join('');
    // Day stacks: a grid of day boxes, one per day, with the piece letters to drop in.
    const boxes = kit.days
      .map((d) => {
        const isNew = NEW.has(d.date);
        return `<div class="stackbox${d.rows.every((r) => r.fill) ? ' filled' : ''}"><div class="sd">${esc(short(d.date))}</div><div class="sl">${d.rows
          .map((r) => {
            const c = r.fill ? colorOf(r.fill) : undefined;
            return `${r.letters.join(', ')} ${c ? `<i class="sw" style="background:${c.css}"></i>${esc(c.name)}` : '<span class="blank">________</span>'}`;
          })
          .join('<br>')}</div>${isNew ? '<div class="flag">new</div>' : ''}</div>`;
      })
      .join('');
    const body = `${kitHead(kit, 'cut sheet', q)}
      <p class="small">Every piece of this block is a rotary cut, so there is nothing to trace. Cut a day's piece from the fabric you circled for it, and put it in the day's stack or stick its label on.</p>
      <table class="cuts"><thead><tr><th>Piece</th><th>Finished</th><th>Cut</th><th>How many</th><th>From</th></tr></thead><tbody>${strips}</tbody></table>
      <h3>Day stacks</h3>
      <p class="small">Lay this page out as a mat while cutting a batch: a box per day. Filled boxes have a value; blank ones are still to come.</p>
      <div class="stacks">${boxes}</div>`;
    out.push(sheet(body, `Kit ${kit.k} · cut sheet`));
  }
  return out.join('');
}

/** Avery 5167: 4 × 20 labels, ½″ × 1¾″, one per day's piece. */
function dayLabels(kit: Kit, q: Quilt, plan: DataPlan) {
  const labels = kit.days.flatMap((d) =>
    d.rows.flatMap((r) =>
      r.letters.map((l) => {
        const s = plan.slots[r.vs]!;
        const v = valueText(s, r.value);
        return `<div class="l5167"><b>${esc(short(d.date))} · ${l}</b><span>K${kit.k} · ${esc(valueName(plan, r.vs))} ${v ? esc(v) : `____ ${esc(s.unit ?? '')}`}</span></div>`;
      }),
    ),
  );
  while (labels.length % 80) labels.push('<div class="l5167 empty"></div>');
  const pages: string[] = [];
  for (let i = 0; i < labels.length; i += 80)
    pages.push(`<section class="labelsheet a5167" aria-label="Avery 5167 sheet">${labels.slice(i, i + 80).join('')}</section>`);
  return pages.join('');
}

/** Avery 5160: 3 × 10 labels, 1″ × 2⅝″: an envelope label and a block tag per kit. */
function kitLabels(kits: Kit[], q: Quilt, plan: DataPlan, setting: string) {
  const labels = kits.flatMap((kit) => {
    const [x0, y0, x1, y1] = bounds(kit.blocks[0]!.pieces.flatMap((p) => p.poly));
    const n = kit.days.reduce((a, d) => a + d.rows.reduce((b, r) => b + r.letters.length, 0), 0);
    return [
      `<div class="l5160"><div class="big">Kit ${kit.k} · ${esc(kit.title)}</div><div>${esc(kit.blocks[0]!.name)}, ${kit.info.len} days, ${n} pieces</div><div>${esc(short(kit.days[0]!.date))} to ${esc(short(kit.days.at(-1)!.date))} · ${esc(q.notecard.name)}</div></div>`,
      `<div class="l5160 tag"><div class="big">Block ${kit.k} · ${esc(kit.label)}</div><div>${fmtLen(x1 - x0, 'in')} × ${fmtLen(y1 - y0, 'in')} finished · ${slotPos(kit.blocks[0]!.place.space)}</div><div>Sewn ☐ &nbsp; Pressed ☐ &nbsp; Joined ☐</div></div>`,
    ];
  });
  labels.push(`<div class="l5160"><div class="big">Setting kit</div><div>${esc(setting)}</div><div>${esc(q.notecard.name)}</div></div>`);
  while (labels.length % 30) labels.push('<div class="l5160 empty"></div>');
  return `<section class="labelsheet a5160">${labels.slice(0, 30).join('')}</section>`;
}

/** The whole quilt with kit numbers, plus the setting kit (sashing, cornerstones, borders). */
function yearPage(doc: RrqDoc, q: Quilt, plan: DataPlan, kits: Kit[]) {
  const off: Quilt = { ...q, data: { ...plan, on: false } };
  const all = quiltPieces(doc, off);
  const [x0, y0, x1, y1] = bounds(all.flatMap((p) => p.poly));
  const W = 7.3;
  const scale = Math.min(W / (x1 - x0), 5.2 / (y1 - y0));
  const byKit = new Map(kits.flatMap((k) => k.blocks.map((b) => [b.place.space, { k, b }] as const)));
  const slots = generateFor(q).slots;
  const shapes = slots
    .map((s) => {
      const hit = byKit.get(s.id);
      if (hit) {
        const g = hit.b.pieces
          .map((p) => {
            const d = p.day ? hit.k.days[p.day - hit.k.info.first] : undefined;
            const r = d?.rows.find((x) => x.vs === p.vs);
            const fill = !p.day ? colorOf(p.piece.fill).css : r?.fill ? colorOf(r.fill).css : '#fff';
            return `<path d="${pathD(p.poly, x0, y0)}" fill="${fill}" stroke="#bbb" stroke-width="${0.006 / scale}"/>`;
          })
          .join('');
        const [a, b, c, e] = bounds(hit.b.pieces.flatMap((p) => p.poly));
        return `${g}<rect x="${a - x0}" y="${b - y0}" width="${c - a}" height="${e - b}" fill="none" stroke="#000" stroke-width="${0.02 / scale}"/><text x="${(a + c) / 2 - x0}" y="${(b + e) / 2 - y0}" font-size="${Math.min((e - b) * 0.5, 1.4)}" text-anchor="middle" dominant-baseline="central" class="kitnum">${hit.k.k} ${esc(hit.k.label)}</text>`;
      }
      return quiltPieces(doc, off, undefined, [s])
        .map((p) => `<path d="${pathD(p.poly, x0, y0)}" fill="${colorOf(p.fill).css}" stroke="#666" stroke-width="${0.005 / scale}"/>`)
        .join('');
    })
    .join('');
  // Setting kit: every piece outside the data blocks, by fabric and cut.
  const setting = new Map<string, { n: number; p: Piece }>();
  for (const s of slots) {
    if (byKit.has(s.id)) continue;
    for (const p of quiltPieces(doc, off, undefined, [s])) {
      const key = `${p.fill}|${s.kind}|${cutText(p)}`;
      const e = setting.get(key) ?? { n: 0, p };
      e.n++;
      setting.set(key, e);
    }
  }
  const KIND: Record<string, string> = { sash: 'sashing', cs: 'cornerstones', border: 'border' };
  const rows = [...setting]
    .map(([key, e]) => {
      const kind = key.split('|')[1]!;
      const c = colorOf(e.p.fill);
      const cut = cutFor(e.p, SEAM, STEP);
      return `<tr><td>${KIND[kind] ?? kind}</td><td><i class="sw" style="background:${c.css}"></i>${esc(c.name)}</td><td>${e.n}</td><td>${cut.kind === 'square' || cut.kind === 'rect' ? esc(cutText(e.p)) : cut.kind === 'miter' ? `strip ${fmtLen(cut.cut[1], 'in')} × ${fmtLen(cut.cut[0], 'in')}, mitered` : esc(cutText(e.p))}</td></tr>`;
    })
    .join('');
  const settingNames = [...new Set([...setting.values()].map((e) => colorOf(e.p.fill).name))].join(', ');
  const done = kits.map((k) => {
    const n = k.days.filter((d) => DONE.has(d.date) || NEW.has(d.date)).length;
    return `<div class="kitbar"><span>${k.k} ${esc(k.label)}</span><div><i style="width:${(n / k.info.len) * 100}%"></i></div><span>${n}/${k.info.len}</span></div>`;
  });
  const body = `<header class="kh"><div class="kitno">Year</div><div><div class="kt">${esc(q.notecard.name)}</div><div class="ks">${kits.length} kits, one per ${plan.plan === 'months' ? 'month' : 'week'}, and a setting kit</div></div></header>
    <p class="small">Each block is a kit in its own envelope. The number on each block is its kit. Colored days are entered.</p>
    <svg viewBox="0 0 ${x1 - x0} ${y1 - y0}" style="width:${(x1 - x0) * scale}in;height:${(y1 - y0) * scale}in;display:block;margin:0 auto">${shapes}</svg>
    <div class="cols"><div><h3>Setting kit</h3><p class="small">Everything that is not a day's: cut it any time and keep it in its own envelope until the blocks are done.</p>
    <table class="cuts"><thead><tr><th>Part</th><th>Fabric</th><th>How many</th><th>Cut</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div><h3>Kits</h3>${done.join('')}</div></div>`;
  return { html: sheet(body, `${esc(q.notecard.name)} · year page`), settingNames };
}

// ---------------------------------------------------------------- page shell

const CSS = `
@page { size: letter; margin: 0.5in; }
@page labels5160 { size: letter; margin: 0; }
@page labels5167 { size: letter; margin: 0; }
* { box-sizing: border-box; }
:root { --ink: #1a1a1a; --mute: #666; --line: #bbb; --hi: #fff3b0; --paper: #fff; --desk: #e9e6df; }
html { background: var(--desk); }
body { margin: 0; font: 10pt/1.3 "Helvetica Neue", Arial, sans-serif; color: var(--ink); }
.sheet { width: 7.5in; height: 10in; margin: 0.4in auto; background: var(--paper); position: relative; overflow: hidden; padding: 0; break-after: page; }
@media screen { .sheet { padding: 0.5in; width: 8.5in; height: 11in; box-shadow: 0 2px 10px rgba(0,0,0,.18); }
  .labelsheet { box-shadow: 0 2px 10px rgba(0,0,0,.18); margin: 0.4in auto; }
  .nav { max-width: 8.5in; margin: 0.3in auto 0; font-size: 11pt; } }
@media print { html, body { background: #fff; } .nav { display: none; } .sheet { margin: 0; } }
footer { position: absolute; bottom: 0.25in; left: 0.5in; right: 0.5in; font-size: 7.5pt; color: var(--mute); border-top: 0.5pt solid var(--line); padding-top: 3pt; }
@media print { footer { bottom: 0; left: 0; right: 0; } }
.kh { display: flex; gap: 0.15in; align-items: center; border-bottom: 2pt solid var(--ink); padding-bottom: 0.08in; margin-bottom: 0.12in; }
.kitno { font: 700 22pt/1 Georgia, serif; border: 2pt solid var(--ink); padding: 4pt 8pt; border-radius: 4pt; white-space: nowrap; }
.kt { font: 700 16pt/1.1 Georgia, serif; }
.ks { color: var(--mute); font-size: 9pt; }
h3 { font: 700 10.5pt/1.2 Georgia, serif; margin: 0.12in 0 0.04in; border-bottom: 0.5pt solid var(--line); }
.small { font-size: 8.5pt; color: #333; margin: 2pt 0; }
.envelope { font-size: 8.5pt; background: #f4f1ea; border: 0.5pt dashed #999; padding: 3pt 6pt; margin-bottom: 0.08in; }
.pic { display: flex; gap: 0.2in; justify-content: center; flex-wrap: wrap; margin: 0.05in 0; }
figure { margin: 0; text-align: center; }
figcaption { font-size: 8pt; color: var(--mute); margin-top: 2pt; }
svg text { font-family: "Helvetica Neue", Arial, sans-serif; }
.facts { display: flex; gap: 0.1in; margin: 0.08in 0; }
.facts div { flex: 1; border: 0.75pt solid var(--ink); border-radius: 3pt; padding: 3pt 6pt; font-size: 8.5pt; }
.facts b { display: block; font-size: 12pt; }
ul.check { list-style: none; padding: 0; margin: 0; font-size: 9pt; }
ul.check li::before { content: "☐  "; }
ol.steps { margin: 0; padding-left: 1.3em; font-size: 9pt; }
.legend { display: flex; flex-wrap: wrap; gap: 2pt 10pt; font-size: 8pt; }
.legend i, .stock i, i.sw { display: inline-block; width: 9pt; height: 9pt; border: 0.5pt solid #555; vertical-align: -1.5pt; margin-right: 3pt; }
i.sw.big { width: 12pt; height: 12pt; vertical-align: -3pt; }
.stock { font-size: 8.5pt; display: flex; flex-wrap: wrap; gap: 2pt 10pt; }
.stock b { margin-right: 4pt; }
table { border-collapse: collapse; width: 100%; }
.wb { font-size: 8.5pt; margin-top: 0.06in; }
.wb th { font-size: 7.5pt; text-align: left; color: var(--mute); font-weight: 400; border-bottom: 1pt solid var(--ink); padding: 1pt 3pt; vertical-align: bottom; }
.wb td { border-bottom: 0.5pt solid #ddd; padding: 0 3pt; height: 0.225in; vertical-align: middle; }
.wb.tight td { height: 0.205in; }
.wb tr.cont td { border-top: none; }
.wb .dn { width: 0.3in; font-weight: 700; text-align: right; }
.wb .date { width: 0.85in; white-space: nowrap; }
.wb .val { width: 1.15in; white-space: nowrap; }
.wb .write { display: inline-block; min-width: 0.75in; border-bottom: 0.5pt solid #888; height: 0.16in; vertical-align: bottom; text-align: right; padding-right: 2pt; }
.wb .write .u { color: #999; font-size: 7pt; }
.wb .vn { font-size: 7pt; color: var(--mute); margin-right: 3pt; display: inline-block; width: 0.3in; }
.wb .pc { width: 0.55in; text-align: center; font-weight: 700; }
.wb .ticks { width: 0.7in; white-space: nowrap; }
.wb th.ticks span { display: inline-block; width: 0.33in; text-align: center; }
.box { display: inline-block; width: 0.13in; height: 0.13in; border: 0.75pt solid #444; margin: 0 0.1in; text-align: center; line-height: 0.12in; font-size: 8pt; vertical-align: middle; }
.rh { display: flex; font-size: 6pt; color: #444; }
.rh span { text-align: center; padding-right: 0.035in; }
.ayg tr.faded td { opacity: 0.38; }
.ayg .wb td { height: 0.17in; line-height: 1; padding-top: 0; padding-bottom: 0; }
.ayg .wb { font-size: 8pt; }
.ayg .wb .write { height: 0.14in; }
.ayg tr.new td { background: var(--hi); }
.ayg tr.new td.dn { box-shadow: inset 3pt 0 0 #000; }
.now { border: 1.5pt solid var(--ink); border-radius: 4pt; padding: 4pt 8pt 2pt; margin-bottom: 0.08in; background: #fffbe6; }
.now h3 { margin-top: 0; border: none; }
.now table { font-size: 9pt; }
.now th { text-align: left; font-weight: 400; color: var(--mute); font-size: 7.5pt; border-bottom: 0.5pt solid #999; }
.now td { padding: 2pt 3pt; border-bottom: 0.5pt solid #e3dcc0; }
.own { margin-top: 0; }
.cuts { font-size: 9pt; }
.cuts th { text-align: left; font-weight: 400; color: var(--mute); font-size: 7.5pt; border-bottom: 1pt solid var(--ink); }
.cuts td { padding: 3pt; border-bottom: 0.5pt solid #ddd; }
.cuts td.big { font: 700 14pt Georgia, serif; }
.stacks { display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.06in; }
.stackbox { border: 0.75pt solid #444; border-radius: 3pt; height: 0.9in; padding: 3pt; font-size: 7.5pt; position: relative; }
.stackbox .sd { font-weight: 700; font-size: 9pt; }
.stackbox.filled { background: #f6f6f6; }
.stackbox .blank { color: #999; }
.stackbox .flag { position: absolute; right: 3pt; bottom: 3pt; font-size: 6.5pt; background: #000; color: #fff; padding: 0 3pt; border-radius: 2pt; }
.kitnum { font-family: Georgia, serif; font-weight: 700; fill: #000; paint-order: stroke; stroke: #fff; stroke-width: 0.6; }
.cols { display: grid; grid-template-columns: 1.4fr 1fr; gap: 0.2in; }
.kitbar { display: grid; grid-template-columns: 0.7in 1fr 0.4in; gap: 4pt; font-size: 8pt; align-items: center; margin: 1pt 0; }
.kitbar div { height: 7pt; border: 0.5pt solid #444; } .kitbar i { display: block; height: 100%; background: #444; }
/* Label sheets print with no page margin, at the label maker's offsets. */
.labelsheet { width: 8.5in; height: 11in; background: #fff; break-after: page; display: grid; }
.a5160 { page: labels5160; padding: 0.5in 0.1875in; grid-template-columns: repeat(3, 2.625in); grid-auto-rows: 1in; column-gap: 0.125in; }
.a5167 { page: labels5167; padding: 0.5in 0.28in; grid-template-columns: repeat(4, 1.75in); grid-auto-rows: 0.5in; column-gap: 0.3in; }
@media screen { .l5160, .l5167 { outline: 0.5pt dashed #ccc; outline-offset: -1pt; border-radius: 6pt; } }
.l5160 { padding: 0.08in 0.14in; font-size: 7.5pt; line-height: 1.25; overflow: hidden; }
.l5160 .big { font: 700 10pt Georgia, serif; }

.l5167 { padding: 0.05in 0.1in; font-size: 6.5pt; line-height: 1.15; display: flex; flex-direction: column; justify-content: center; }
.l5167 b { font-size: 8.5pt; }
.tpl svg { display: block; }
.tplhead { display: flex; gap: 0.15in; align-items: center; margin-bottom: 0.08in; }
.nav a { margin-right: 1em; }
`;

const page = (title: string, body: string, nav = true) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head><body>
${nav ? `<div class="nav"><a href="index.html">← Block kits</a><b>${esc(title)}</b></div>` : ''}
${body}
</body></html>`;

// ---------------------------------------------------------------- the run

it('writes the block kits mockups', async () => {
  const r = await parseProject(readFileSync('test/fixtures/formats/demo-v10.rrq', 'utf8'));
  if (!r.ok) throw new Error(r.error);
  const entries = Object.fromEntries(HIGHS.map((h, i) => [`2027-01-${String(i + 1).padStart(2, '0')}`, [h, h - 12]]));
  const doc = produce(r.doc, (d: Any) => {
    for (const q of d.project.quilts) if (q.data) q.data.entries = entries;
  });
  loadColors(doc);
  mkdirSync(OUT, { recursive: true });

  // 1. The demo's months quilt as it is (Month Strip): rotary pieces.
  const q = doc.project.quilts.find((x) => x.data?.plan === 'months')!;
  const plan = q.data!;
  const kits = Array.from({ length: numberCount(plan) }, (_, i) => buildKit(doc, q, i + 1));
  const jan = kits[0]!;
  const feb = kits[1]!;
  const year = yearPage(doc, q, plan, kits);
  writeFileSync(
    `${OUT}/kit-01-january.html`,
    page('Kit 1, January (Month Strip)', [coverPage(jan, q, plan, kits.length), blockPage(jan, q, plan, { kind: 'entered' }), cutPages(jan, q, plan), dayLabels(jan, q, plan)].join('')),
  );
  writeFileSync(
    `${OUT}/kit-02-february.html`,
    page('Kit 2, February (Month Strip, 28 days)', [coverPage(feb, q, plan, kits.length), blockPage(feb, q, plan, { kind: 'open' }), cutPages(feb, q, plan), dayLabels(feb, q, plan)].join('')),
  );
  writeFileSync(`${OUT}/as-you-go.html`, page('As you go: Jan 11 to 13', blockPage(jan, q, plan, { kind: 'asyougo' }) + '@@TPL_AYG@@'));
  writeFileSync(`${OUT}/year.html`, page('Year page, setting kit and kit labels', year.html + kitLabels(kits, q, plan, `${year.settingNames}: sashing, cornerstones, borders`)));

  // 2. The same months plan with Cornered Month Strip swapped in on 12″ blocks (a script change,
  // not in the fixture), so every day's piece is its own template.
  const items = builtinItems();
  const lib = { block: (x: string) => items.blocks.find((b) => b.id === x), color: (x: string) => items.colors.find((c) => c.id === x) };
  const doc2 = produce(doc, (d: Any) => {
    const qq = d.project.quilts.find((x: Any) => x.data?.plan === 'months');
    qq.notecard.name = 'Data Quilt (Cornered Month Strip)';
    qq.layout = { ...qq.layout, cols: 3, rows: 4, block: [12, 12] };
    const sp = generateFor(qq).slots.filter((s: Any) => s.kind === 'block').map((s: Any) => s.id);
    qq.data.places = sp.map((space: string, i: number) => ({ space, n: i + 1, block: 'rrquilts.cornered-month-strip' }));
    syncDraft(d, lib);
  });
  const q2 = doc2.project.quilts.find((x) => x.data?.plan === 'months')!;
  const kits2 = Array.from({ length: numberCount(q2.data!) }, (_, i) => buildKit(doc2, q2, i + 1));
  const jan2 = kits2[0]!;
  writeFileSync(
    `${OUT}/kit-01-january-templates.html`,
    page('Kit 1, January (Cornered Month Strip, templates)', [coverPage(jan2, q2, q2.data!, kits2.length), blockPage(jan2, q2, q2.data!, { kind: 'entered' }), cutPages(jan2, q2, q2.data!, 3), dayLabels(jan2, q2, q2.data!)].join('')),
  );
  const ayg = readFileSync(`${OUT}/as-you-go.html`, 'utf8').replace('@@TPL_AYG@@', blockPage(jan2, q2, q2.data!, { kind: 'asyougo' }));
  writeFileSync(`${OUT}/as-you-go.html`, ayg);

  // 3. Bonus: the weeks quilt, Wk 2 (two blocks: High and Low).
  const qw = doc.project.quilts.find((x) => x.data?.plan === 'weeks')!;
  const wk2 = buildKit(doc, qw, 3);
  const wk1 = buildKit(doc, qw, 2);
  writeFileSync(
    `${OUT}/kit-weeks.html`,
    page('Weeks plan: Wk 1 and Wk 2 block pages', [blockPage(wk1, qw, qw.data!, { kind: 'entered' }), blockPage(wk2, qw, qw.data!, { kind: 'asyougo' }), dayLabels(wk2, qw, qw.data!)].join('')),
  );
}, 60_000);
