// Builds the Tests tab's quilts (dev server only): each variation a quilt, filled as a quilter would,
// with its key settings in words, each as its own project. Gallery, borders, sweeps and extremes use it.
import { produce } from 'immer';
import { BORDER_STYLE_NAMES } from '@/model/layout/borders';
import { convertLayout, generateSlots, type LayoutStyle } from '@/model/layout/slots';
import { createProject } from '@/model/new-project';
import { createQuilt } from '@/model/new-quilt';
import type { RrqDoc, Units } from '@/model/schema/project';
import type { Border, Layout } from '@/model/schema/quilt';
import { spanIndex, spanOf } from '@/model/layout/spans';
import { syncDraft } from '@/model/library-items';
import { PLAIN_BLOCK } from '@/model/plain';
import { fillQuilt, starterKit, type FillMode, type Kit } from './fill-quilt';
import { fppCarved, fppGeese } from './fpp-samples';
import { eppQuilt, withData, type DataKind, type EppGrid } from './kinds';

export interface DevVariation {
  /** Reference label the owner quotes back (G012, border:points-out, S03.2, X04). */
  id: string;
  title: string;
  /** Section it's listed under. */
  group: string;
  /** Shown under the section heading (a sweep's expectation). */
  note?: string;
  /** What a correct picture shows. */
  expect?: string;
  /** Layout style; the quilt starts from a 3×3 Straight Set of 10 in (25 cm) blocks converted to it. */
  style: string;
  /** Settings changed from that start (shown as the key settings). */
  layout?: Record<string, unknown>;
  borders?: { style: string; sides: [number, number, number, number]; blocks?: [number, number] }[];
  fill?: FillMode;
  /** Every third block turned, every third flipped. */
  turns?: boolean;
  /** Spanning blocks (spec 057): first space → k, each set over k × k spaces after the fill. */
  spans?: Record<string, number>;
  /** Drawn in View grayscale's grays (the editors' `#rrq-gray` filter). */
  gray?: boolean;
  /** A sample FPP block (spec 056) in every space the fill gave a block, every third turned. */
  fpp?: 'geese' | 'carved';
  /** A data quilt (spec 025): block spaces numbered with the plan's built-in block, sample year. */
  data?: DataKind;
  /** An EPP quilt of built-in rosettes on a grid (spec 027) in place of the layout. */
  epp?: EppGrid;
  units?: Units;
}

export interface Built extends DevVariation {
  quiltId?: string;
  settings: string[];
  error?: string;
  /** Time to build and fill the quilt. */
  ms: number;
  doc: RrqDoc;
}

const startFor = (units: Units): Layout => {
  const k = units === 'cm' ? 2.5 : 1;
  return {
    style: 'straight-set',
    cols: 3,
    rows: 3,
    block: [10 * k, 10 * k],
    sash: [0, 0],
    sashBorder: false,
  };
};
const plainBorder = (units: Units): Border[] => [
  { style: 'long-horizontal', sides: units === 'cm' ? [7.5, 7.5, 7.5, 7.5] : [3, 3, 3, 3] },
];
const FILLS = {
  blocks: 'a different block in each block space',
  one: 'the same block in every block space',
  mix: 'blocks and solids alternating',
  solids: 'solids only',
};

const show = (v: unknown, u: string): string =>
  Array.isArray(v)
    ? v.every((x) => typeof x !== 'object')
      ? v.join(' × ')
      : v.map((x) => show(x, u)).join(', ')
    : typeof v === 'object' && v
      ? 'style' in v && 'width' in v
        ? `${String(v.style)} ${String(v.width)} ${u}`
        : Object.entries(v)
            .map(([k, x]) => `${k} ${show(x, u)}`)
            .join(', ')
      : String(v);

/** Everything the variation sets, in words (printed from the same settings that build it). */
function settings(v: DevVariation, blockSpaces: number) {
  const u = v.units ?? 'in';
  const borders = (v.borders ?? plainBorder(u))
    .map((b) => `${BORDER_STYLE_NAMES[b.style as Border['style']] ?? b.style} ${b.sides[0]} ${u}`)
    .join(', ');
  return [
    `layout: ${v.style}`,
    ...Object.entries(v.layout ?? {}).map(([k, x]) => `${k}: ${show(x, u)}`),
    `borders: ${borders || 'none'}`,
    `fill: ${blockSpaces ? FILLS[v.fill ?? 'blocks'] : 'solids (no block spaces)'}`,
    ...(v.turns ? ['blocks turned and flipped'] : []),
    ...(v.data ? [`data quilt: ${v.data}, sample year`] : []),
    ...(v.fpp ? [`FPP block: ${v.fpp === 'carved' ? 'carved geese' : 'flying geese'}`] : []),
    ...(u === 'cm' ? ['units: cm'] : []),
  ];
}

const eppSettings = (g: EppGrid, u: string) => [
  'layout: epp',
  `Hexagon Flowers: ${g.cols} × ${g.rows}, edge to edge`,
  ...(g.unit ? [`unit: ${g.unit} ${u}`] : []),
  `edge: ${{ none: 'none', close: 'Auto-close', cut: 'Cut to size' }[g.edge ?? 'none']}`,
];

let kit: Promise<Kit> | undefined;

/** The variation as its own one-quilt project, built when asked for (cards build as they scroll
 *  into view). Failures are kept, not thrown. */
/** Each span set where it fits: its first space's block grows, the spaces it covers emptied. */
function withSpans(doc: RrqDoc, quiltId: string, spans: Record<string, number>): RrqDoc {
  return produce(doc, (d) => {
    const q = d.project.quilts.find((x) => x.id === quiltId)!;
    const g = generateSlots(q.layout, q.borders);
    const ix = spanIndex(g.slots, g.center);
    for (const [at, k] of Object.entries(spans)) {
      const sp = ix.byId.get(at) && spanOf(ix, ix.byId.get(at)!, k);
      const c = q.layers[0].slots[at];
      if (!sp || !c) throw new Error(`No ${k}U span at ${at}`);
      for (const id of sp.cells) if (id !== at) delete q.layers[0].slots[id];
      c.span = k;
    }
  });
}

/** The sample FPP block in the spaces holding a block (before spans are set), every third turned. */
function withFpp(doc: RrqDoc, quiltId: string, which: 'geese' | 'carved', k: Kit): RrqDoc {
  const block = (which === 'carved' ? fppCarved : fppGeese)(k.colors, doc.units);
  return produce(doc, (d) => {
    d.project.blocks.push(block);
    const q = d.project.quilts.find((x) => x.id === quiltId)!;
    q.colorings.fpp = { fills: {}, base: block.colorings[0]!.id };
    let i = 0;
    for (const [id, c] of Object.entries(q.layers[0].slots))
      if (id.startsWith('b:') && c.block && c.block !== PLAIN_BLOCK)
        q.layers[0].slots[id] = {
          block: block.id,
          coloring: 'fpp',
          rotation: i++ % 3 === 2 ? 90 : 0,
          flip: false,
        };
    syncDraft(d, k.lookup);
  });
}

export async function buildOne(v: DevVariation): Promise<Built> {
  const k = await (kit ??= starterKit());
  const units = v.units ?? 'in';
  let doc = createProject(`${v.id} ${v.title}`, units, 'tests');
  const t0 = performance.now();
  let error: string | undefined;
  let quiltId: string | undefined;
  let blockSpaces = 0;
  try {
    if (v.epp) {
      const r = eppQuilt(doc, `${v.id} ${v.title}`, v.epp, k);
      return {
        ...v,
        doc: r.doc,
        quiltId: r.quiltId,
        settings: eppSettings(v.epp, units),
        ms: performance.now() - t0,
      };
    }
    const layout: Layout = {
      ...convertLayout(startFor(units), v.style as LayoutStyle, units),
      ...v.layout,
    };
    const quilt = createQuilt(
      `${v.id} ${v.title}`,
      layout,
      (v.borders ?? plainBorder(units)) as Border[],
    );
    // Throws on settings the layout can't draw.
    blockSpaces = generateSlots(quilt.layout, quilt.borders).slots.filter(
      (s) => s.kind === 'block',
    ).length;
    doc = produce(doc, (d) => void d.project.quilts.push(quilt));
    doc = fillQuilt(doc, quilt.id, k, v.fill, { turns: !!v.turns });
    if (v.fpp) doc = withFpp(doc, quilt.id, v.fpp, k);
    if (v.spans) doc = withSpans(doc, quilt.id, v.spans);
    if (v.data) doc = withData(doc, quilt.id, v.data, k);
    quiltId = quilt.id;
  } catch (e) {
    error = (e as Error).message;
  }
  return {
    ...v,
    doc,
    settings: settings(v, blockSpaces),
    ms: performance.now() - t0,
    ...(quiltId ? { quiltId } : {}),
    ...(error ? { error } : {}),
  };
}
