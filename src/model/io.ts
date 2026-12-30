// Load/save .rrq files. Input is untrusted: parse, migrate, validate, then check integrity.
import { prettyJson } from './json';
import { repairFppBlock } from './fpp/format';
import { upgradeNotecards } from './tags';
import { repairQuiltShapes } from './shape/format';
import Value from 'typebox/value';
import { findDuplicateIds, newId } from './ids';
import type { Asset } from './schema/shared';
import { plainFill } from './coloring';
import { dataBlocks, dataColorings } from './data-quilt';
import type { ColoringBody } from './schema/coloring';
import { FORMAT, RrqDoc, VERSION } from './schema/project';

type Raw = Record<string, unknown>;
/** `migrations[n]` upgrades a version-n document to version n+1 (raw JSON, before validation). */
export type Migrations = Record<number, (doc: Raw) => Raw>;
export const migrations: Migrations = {
  // v2 (spec 014): fabric image references, fabric sizes, library refs. All additive.
  1: (doc) => doc,
  // v3: project palettes. The project's own colors and fabrics (not from a library) become one.
  2: (doc) => {
    const project = isObject(doc.project) ? doc.project : undefined;
    const palette = project && isObject(project.palette) ? project.palette : undefined;
    if (!palette || palette.collections !== undefined) return doc;
    const own = (xs: unknown) =>
      (Array.isArray(xs) ? xs : []).flatMap((x) =>
        isObject(x) &&
        typeof x.id === 'string' &&
        (!isObject(x.source) || x.source.derived === true)
          ? [x.id]
          : [],
      );
    const colors = own(palette.colors);
    const fabrics = own(palette.fabrics);
    if (!colors.length && !fabrics.length) return doc;
    const collections = [
      { id: 'project-palette', notecard: { name: 'Project palette' }, colors, fabrics },
    ];
    return { ...doc, project: { ...project, palette: { ...palette, collections } } };
  },
  // v4: a project palette may record the My library palette it's synced with. Additive.
  3: (doc) => doc,
  // v5 (specs 016, 017; the first new version after 0.2.0's v4): On-Point and strip layouts have
  // parameters (placeholders from older files get the defaults, in the project's units), and the
  // Horizontal layout is stored as `straight-set`, its name in the app.
  4: (doc) => {
    const project = isObject(doc.project) ? doc.project : undefined;
    if (!project || !Array.isArray(project.quilts)) return doc;
    const k = doc.units === 'cm' ? 2.5 : 1;
    const quilts = project.quilts.map((q: unknown) => {
      if (!isObject(q) || !isObject(q.layout)) return q;
      const style = q.layout.style;
      if (style === 'horizontal') return { ...q, layout: { ...q.layout, style: 'straight-set' } };
      if (style === 'on-point' && !('cols' in q.layout))
        return { ...q, layout: onPointDefaults(k) };
      if ((style === 'horizontal-strip' || style === 'vertical-strip') && !('strips' in q.layout))
        return { ...q, layout: { ...stripDefaults(k), style } };
      return q;
    });
    return { ...doc, project: { ...project, quilts } };
  },
  // v6 (spec 018): Variable Point, One Patch, Baby Blocks, and Variable Blocks have parameters;
  // placeholders get the defaults, in the project's units.
  5: (doc) => {
    const project = isObject(doc.project) ? doc.project : undefined;
    if (!project || !Array.isArray(project.quilts)) return doc;
    const k = doc.units === 'cm' ? 2.5 : 1;
    const quilts = project.quilts.map((q: unknown) => {
      if (!isObject(q) || !isObject(q.layout) || Object.keys(q.layout).length > 1) return q;
      const d = layoutDefaults(String(q.layout.style), k);
      return d ? { ...q, layout: d } : q;
    });
    return { ...doc, project: { ...project, quilts } };
  },
  // v7 (spec 026): shaped blocks, 60° placement turns, Shaped Blocks and Diamond Point layouts, flow
  // angles (all additive). Baby Blocks now hold blocks; older Baby Blocks quilts were painted
  // patches, so they become Variable Patch (`variable-blocks`) with the same sizes and patch ids.
  // v7: spec 026 Baby Blocks hold blocks (the old patch Baby Blocks is Variable Patch). Spec 029's
  // notecard upgrade (styles become tags) runs on every load, in parseProject.
  6: (doc) => {
    const project = isObject(doc.project) ? doc.project : undefined;
    if (!project || !Array.isArray(project.quilts)) return doc;
    const quilts = project.quilts.map((q: unknown) =>
      isObject(q) && isObject(q.layout) && q.layout.style === 'baby-blocks'
        ? { ...q, layout: { ...q.layout, style: 'variable-blocks' } }
        : q,
    );
    return { ...doc, project: { ...project, quilts } };
  },
  // v8: project palettes may carry the quilter's tags (an optional field: nothing to change).
  7: (doc) => doc,
  // v9 (spec 024): colorways may carry an auto mapping and a manual palette; nothing to change.
  8: (doc) => doc,
  // v10 (spec 046): a data plan's numbered list (`order`, a space per number) and its types (a
  // block per space) become placements, in number order, each reading the block's own values. A
  // leap year's Weeks plan had both single days at the end (Dec 30, Dec 31); now its first and
  // last days are: weeks move up one, Dec 30's blocks go to Jan 1.
  9: (doc) => {
    const project = isObject(doc.project) ? doc.project : undefined;
    if (!project || !Array.isArray(project.quilts)) return doc;
    const quilts = project.quilts.map((q: unknown) => {
      if (!isObject(q) || !isObject(q.data)) return q;
      const { order, types, ...data } = q.data;
      const typeOf = isObject(types) ? types : {};
      const list: unknown[] = Array.isArray(order) ? order : [];
      const shift = data.plan === 'weeks' && list.length === 54;
      const at = (i: number) => (!shift ? i + 1 : i < 52 ? i + 2 : i === 52 ? 1 : 54);
      const places = list.flatMap((space, i) =>
        typeof space === 'string' && typeof typeOf[space] === 'string'
          ? [{ space, n: at(i), block: typeOf[space] }]
          : [],
      );
      return { ...q, data: { ...data, places } };
    });
    return { ...doc, project: { ...project, quilts } };
  },
  // v11 (spec 041): a data plan may carry made marks (days cut and assembled, blocks assembled);
  // nothing to change.
  10: (doc) => doc,
  // v12 (specs 027, 050): EPP shapes, rosettes and EPP quilts, all optional; nothing to change.
  11: (doc) => doc,
  // v13: a quilt colorway may be a re-color (its own coloring of each space), and any colorway may
  // follow another (`source`, which was the auto mapping's own). An EPP cut may be Manual.
  12: (doc) => {
    const project = isObject(doc.project) ? doc.project : undefined;
    if (!project || !Array.isArray(project.quilts)) return doc;
    const quilts = project.quilts.map((q: unknown) => {
      if (!isObject(q)) return q;
      // An EPP cut so far stayed as made: Manual, so it keeps its size (Largest rectangle now
      // follows the pieces).
      const l = q.layout;
      if (isObject(l) && l.style === 'epp' && isObject(l.edge) && l.edge.kind === 'cut')
        q = { ...q, layout: { ...l, edge: { ...l.edge, manual: true } } };
      if (!isObject(q) || !Array.isArray(q.colorways)) return q;
      const colorways = q.colorways.map((v: unknown) => {
        if (!isObject(v) || !isObject(v.auto) || !('source' in v.auto)) return v;
        const { source, ...auto } = v.auto;
        return { ...v, auto, ...(typeof source === 'string' ? { source } : {}) };
      });
      return { ...q, colorways };
    });
    return { ...doc, project: { ...project, quilts } };
  },
  // v14 (spec 057): a placed block may span several spaces (`span`); nothing to change.
  13: (doc) => doc,
  // v15 (spec 056): FPP blocks (`fpp`), painted section members, variant foundations; all optional.
  14: (doc) => doc,
  // v16: an FPP reference picture may be turned (`rotate`); optional.
  15: (doc) => doc,
  // v17 (spec 055): a quilt may have a shape (`shape`), and straight sets and on-point layouts a
  // flow angle; both optional.
  16: (doc) => doc,
};

/** Defaults for the spec 018 layouts (`k` = project units per inch: 2.5 for cm). */
export function layoutDefaults(style: string, k: number) {
  const r = (x: number) => Math.round(x * k * 2) / 2; // cm rounded to half centimetres
  switch (style) {
    case 'variable-point':
      return {
        style: 'variable-point' as const,
        cols: 3,
        rows: 3,
        width: r(12),
        height: r(16),
        sash: 0,
        corner: 'triangle' as const,
        edge: { finish: 'exact' as const, float: r(1) },
      };
    case 'one-patch':
      return {
        style: 'one-patch' as const,
        shape: 'hexagons' as const,
        cols: 8,
        rows: 8,
        width: r(3),
        height: r(3),
        edge: 'trim' as const,
      };
    case 'shaped-blocks':
      return {
        style: 'shaped-blocks' as const,
        shape: 'hexagons' as const,
        cols: 6,
        rows: 6,
        width: r(4),
        edge: 'trim' as const,
      };
    case 'diamond-point':
      return {
        style: 'diamond-point' as const,
        cols: 4,
        rows: 3,
        width: r(6),
        height: r(6) * Math.sqrt(3),
        sash: 0,
        corner: 'triangle' as const,
        // Trimmed blocks at the edge (owner, 2026-11-28), so spanning blocks reach it.
        edge: { finish: 'trim' as const, float: r(1) },
      };
    case 'baby-blocks':
      return {
        style: 'baby-blocks' as const,
        cols: 6,
        rows: 6,
        width: 3 * k * Math.sqrt(3),
        top: 3 * k,
        side: 3 * k,
        edge: 'trim' as const,
      };
    case 'variable-blocks':
      return {
        style: 'variable-blocks' as const,
        cols: 6,
        rows: 6,
        width: r(6),
        top: r(3),
        side: r(4),
        edge: 'trim' as const,
      };
    default:
      return null;
  }
}

/** A new strip quilt: `n` strips alternating plain and 6 blocks, square blocks (`k` as above). */
export const stripDefaults = (k: number, n = 5) => ({
  style: 'horizontal-strip' as const,
  length: 48 * k,
  strips: Array.from({ length: n }, (_, i) => ({
    id: newId(),
    style: i % 2 ? ('blocks' as const) : ('plain' as const),
    width: (i % 2 ? 8 : 3) * k,
    along: 6,
    across: 1,
    ...(i % 2 ? { square: true } : {}),
  })),
});

/** A new On-Point layout; `k` = project units per inch (2.5 for cm: round numbers). */
export const onPointDefaults = (k: number) => ({
  style: 'on-point' as const,
  cols: 3,
  rows: 3,
  block: 12 * k,
  sash: 0,
  corner: 'triangle' as const,
  edge: { finish: 'exact' as const, float: 1 * k },
});

export type ParseResult =
  { ok: true; doc: RrqDoc; report: string[] } | { ok: false; error: string };

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

export function migrate(doc: Raw, table: Migrations = migrations, target = VERSION): Raw {
  let version = doc.version as number;
  while (version < target) {
    const step = table[version];
    if (!step) throw new Error(`No migration from version ${version}.`);
    doc = { ...step(doc), version: version + 1 };
    version++;
  }
  return doc;
}

/** The most specific validation error (deepest path), readable for users and bug reports. */
function firstError(doc: unknown): string {
  let best: { instancePath: string; message: string } | undefined;
  for (const e of Value.Errors(RrqDoc, doc)) {
    if (!best || e.instancePath.split('/').length > best.instancePath.split('/').length) best = e;
  }
  return best ? `${best.instancePath || '/'}: ${best.message}` : 'unknown validation error';
}

export async function parseProject(
  text: string,
  options: { migrations?: Migrations; target?: number } = {},
): Promise<ParseResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Not a project file (not valid JSON).' };
  }
  if (!isObject(raw) || raw.format !== FORMAT) {
    return { ok: false, error: 'Not an Prunus Quilts project file.' };
  }
  const target = options.target ?? VERSION;
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1) {
    return { ok: false, error: 'Project file has an invalid version.' };
  }
  if (raw.version > target) {
    return {
      ok: false,
      error: 'This project is from a newer Prunus Quilts. Update the app to open it.',
    };
  }
  try {
    raw = migrate(raw, options.migrations, target);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  // Spec 029: styles become tags; techniques this version doesn't know are dropped.
  raw = upgradeNotecards(raw);
  raw = upgradeEppSeams(raw);
  // Spec 055: a quilt shape that can't be used is left out (the quilt is a rectangle), reported.
  const shapes = repairQuiltShapes(raw);
  raw = shapes.raw;
  if (!Value.Check(RrqDoc, raw)) {
    return { ok: false, error: `Project file is damaged: ${firstError(raw)}` };
  }
  const duplicates = findDuplicateIds(raw);
  if (duplicates.length) return { ok: false, error: `Project file is damaged: ${duplicates[0]}` };
  // Spec 056: what the schema can't check about FPP blocks is repaired and reported.
  const colorIds = new Set(raw.project.palette.colors.map((c) => c.id));
  const fppReport: string[] = [];
  const blocks = raw.project.blocks.map((b) => {
    const r = repairFppBlock(b, colorIds);
    fppReport.push(...r.report);
    return r.block;
  });
  const doc: RrqDoc = fppReport.length ? { ...raw, project: { ...raw.project, blocks } } : raw;

  const report = [
    ...shapes.report,
    ...fppReport,
    ...danglingReferences(doc),
    ...(await badAssets(doc)),
  ];
  return { ok: true, doc, report };
}

/**
 * Development v12 files gave each EPP quilt its own seam allowance; it's the project's now (owner,
 * 2026-11-14): the first one becomes the project's EPP seam allowance (if unset), the rest go.
 */
function upgradeEppSeams(raw: unknown): unknown {
  if (!isObject(raw) || !isObject(raw.project) || !Array.isArray(raw.project.quilts)) return raw;
  const quilts = raw.project.quilts as unknown[];
  const seams = quilts
    .map((q) =>
      isObject(q) && isObject(q.layout) && q.layout.style === 'epp' ? q.layout.seam : undefined,
    )
    .filter((s): s is number => typeof s === 'number');
  if (!seams.length) return raw;
  const p = raw.project;
  const old = isObject(p.seams) ? p.seams : {};
  return {
    ...raw,
    project: {
      ...p,
      seams: { ...old, epp: old.epp ?? seams[0] },
      quilts: quilts.map((q) => {
        if (!isObject(q) || !isObject(q.layout) || q.layout.style !== 'epp') return q;
        const layout = { ...q.layout };
        delete layout.seam;
        return { ...q, layout };
      }),
    },
  };
}

export function serializeProject(doc: RrqDoc): string {
  // Pretty-printed, so a saved file reads well in a text editor or a gist.
  return prettyJson({ ...doc, version: VERSION });
}

/** Missing references don't block loading; they're shown as "missing" and reported once. */
export function danglingReferences(doc: RrqDoc): string[] {
  const p = doc.project;
  const has = (list: { id: string }[]) => new Set(list.map((x) => x.id));
  const fabrics = has(p.palette.fabrics);
  const colors = has(p.palette.colors);
  const threads = has(p.palette.threads);
  const blocks = has(p.blocks);
  const photos = has(p.photos);
  const embroidery = has(p.embroidery);
  const fonts = has(p.fonts);
  const out: string[] = [];

  const checkColoring = (c: ColoringBody, where: string) => {
    for (const fill of Object.values(c.fills).map(plainFill)) {
      if (!fill) continue;
      if ('fabric' in fill && !fabrics.has(fill.fabric))
        out.push(`${where}: missing fabric ${fill.fabric}`);
      if ('color' in fill && !colors.has(fill.color))
        out.push(`${where}: missing color ${fill.color}`);
    }
    for (const t of Object.values(c.threads ?? {})) {
      if (!threads.has(t.thread)) out.push(`${where}: missing thread ${t.thread}`);
    }
  };

  for (const b of p.blocks) for (const c of b.colorings) checkColoring(c, `block ${b.id}`);
  // EPP (spec 027): pieces point at shapes (library or internal) and rosettes.
  const shapes = has(p.eppShapes ?? []);
  const rosettes = new Map((p.rosettes ?? []).map((r) => [r.id, r]));
  for (const r of p.rosettes ?? []) {
    const own = has(r.shapes ?? []);
    for (const piece of r.pieces)
      if (!shapes.has(piece.shape) && !own.has(piece.shape))
        out.push(`rosette ${r.id}: missing shape ${piece.shape}`);
    for (const c of r.colorings) checkColoring(c, `rosette ${r.id}`);
  }
  for (const e of p.embroidery) {
    for (const t of e.threads)
      if (!threads.has(t)) out.push(`embroidery ${e.id}: missing thread ${t}`);
  }
  for (const q of p.quilts) {
    const where = `quilt ${q.id}`;
    for (const c of Object.values(q.colorings)) checkColoring(c, where);
    for (const c of dataColorings([q])) checkColoring(c, `${where} data`);
    for (const id of dataBlocks(q))
      if (!blocks.has(id)) out.push(`${where} data: missing block ${id}`);
    const closing = has(q.epp?.shapes ?? []);
    for (const piece of q.epp?.pieces ?? []) {
      if (!piece.shape === !piece.rosette)
        out.push(`${where} piece ${piece.id}: needs one shape or one rosette`);
      if (piece.shape && !shapes.has(piece.shape) && !closing.has(piece.shape))
        out.push(`${where} piece ${piece.id}: missing shape ${piece.shape}`);
      const r = piece.rosette ? rosettes.get(piece.rosette) : undefined;
      if (piece.rosette && !r)
        out.push(`${where} piece ${piece.id}: missing rosette ${piece.rosette}`);
      if (piece.coloring && r && !r.colorings.some((c) => c.id === piece.coloring))
        out.push(`${where} piece ${piece.id}: missing coloring ${piece.coloring}`);
      if (piece.fills) checkColoring({ fills: piece.fills }, `${where} piece ${piece.id}`);
    }
    // 3D EPP: explicit seams and the front piece point at pieces.
    const pieceIds = new Set((q.epp?.pieces ?? []).map((x) => x.id));
    for (const e of (q.epp?.seams ?? []).flatMap((x) => [x.a, x.b]))
      if (!pieceIds.has(e.piece)) out.push(`${where} seam: missing piece ${e.piece}`);
    if (q.epp?.front && !pieceIds.has(q.epp.front.piece))
      out.push(`${where} front: missing piece ${q.epp.front.piece}`);
    for (const [slot, s] of Object.entries(q.layers[0].slots)) {
      if (!blocks.has(s.block)) out.push(`${where} ${slot}: missing block ${s.block}`);
      if (!(s.coloring in q.colorings))
        out.push(`${where} ${slot}: missing coloring ${s.coloring}`);
    }
    for (const item of q.layers.flatMap((l) => l.items)) {
      const refs =
        item.kind === 'photo' ? photos : item.kind === 'embroidery' ? embroidery : blocks;
      if (item.ref && !refs.has(item.ref))
        out.push(`${where} item ${item.id}: missing ${item.kind} ${item.ref}`);
      if (item.coloring && !(item.coloring in q.colorings)) {
        out.push(`${where} item ${item.id}: missing coloring ${item.coloring}`);
      }
      if (item.text && !fonts.has(item.text.font))
        out.push(`${where} item ${item.id}: missing font ${item.text.font}`);
    }
  }
  return out;
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  // crypto.subtle only exists in secure contexts (https/localhost); plain-http LAN testing lacks it.
  if (!globalThis.crypto?.subtle) return sha256HexJs(bytes);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const K = Uint32Array.from(
  '428a2f98 71374491 b5c0fbcf e9b5dba5 3956c25b 59f111f1 923f82a4 ab1c5ed5 d807aa98 12835b01 243185be 550c7dc3 72be5d74 80deb1fe 9bdc06a7 c19bf174 e49b69c1 efbe4786 0fc19dc6 240ca1cc 2de92c6f 4a7484aa 5cb0a9dc 76f988da 983e5152 a831c66d b00327c8 bf597fc7 c6e00bf3 d5a79147 06ca6351 14292967 27b70a85 2e1b2138 4d2c6dfc 53380d13 650a7354 766a0abb 81c2c92e 92722c85 a2bfe8a1 a81a664b c24b8b70 c76c51a3 d192e819 d6990624 f40e3585 106aa070 19a4c116 1e376c08 2748774c 34b0bcb5 391c0cb3 4ed8aa4a 5b9cca4f 682e6ff3 748f82ee 78a5636f 84c87814 8cc70208 90befffa a4506ceb bef9a3f7 c67178f2'
    .split(' ')
    .map((h) => parseInt(h, 16)),
);

/** Plain SHA-256 (FIPS 180-4) for when Web Crypto isn't available. */
export function sha256HexJs(bytes: Uint8Array): string {
  const len = bytes.length;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(len / 0x20000000));
  view.setUint32(padded.length - 4, len * 8);
  const H = Uint32Array.from([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const W = new Uint32Array(64);
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = W[i - 15]!,
        b = W[i - 2]!;
      const s0 = rot(a, 7) ^ rot(a, 18) ^ (a >>> 3);
      const s1 = rot(b, 17) ^ rot(b, 19) ^ (b >>> 10);
      W[i] = (W[i - 16]! + s0 + W[i - 7]! + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H as unknown as number[];
    for (let i = 0; i < 64; i++) {
      const t1 =
        (h! + (rot(e!, 6) ^ rot(e!, 11) ^ rot(e!, 25)) + ((e! & f!) ^ (~e! & g!)) + K[i]! + W[i]!) |
        0;
      const t2 =
        ((rot(a!, 2) ^ rot(a!, 13) ^ rot(a!, 22)) + ((a! & b!) ^ (a! & c!) ^ (b! & c!))) | 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d! + t1) | 0, c, b, a, (t1 + t2) | 0];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => (H[i] = (H[i]! + v!) | 0));
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
}

export function dataUriBytes(data: string): Uint8Array<ArrayBuffer> {
  const bin = atob(data.slice(data.indexOf(',') + 1));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function badAssets(doc: RrqDoc): Promise<string[]> {
  const p = doc.project;
  const assets: [string, Asset][] = [
    ...p.palette.fabrics.map((f): [string, Asset] => [`fabric ${f.id}`, f.image]),
    ...p.photos.map((x): [string, Asset] => [`photo ${x.id}`, x.image]),
    ...p.embroidery.map((x): [string, Asset] => [`embroidery ${x.id}`, x.file]),
    ...p.fonts.flatMap((x): [string, Asset][] => (x.asset ? [[`font ${x.id}`, x.asset]] : [])),
    ...p.blocks.flatMap((b): [string, Asset][] =>
      b.kind === 'seam' && b.fpp?.reference
        ? [[`block ${b.id} reference picture`, b.fpp.reference.image]]
        : [],
    ),
  ];
  const out: string[] = [];
  for (const [where, asset] of assets) {
    if (!asset.data) continue; // a reference (library fabric image), resolved by hash elsewhere
    try {
      if ((await sha256Hex(dataUriBytes(asset.data))) !== asset.sha256)
        out.push(`${where}: image data is corrupted`);
    } catch {
      out.push(`${where}: image data is unreadable`);
    }
  }
  return out;
}
