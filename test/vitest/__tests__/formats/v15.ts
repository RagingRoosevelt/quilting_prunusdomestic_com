// What project format v15 added (0.11.0), for the v15 demo and the format samples: foundation paper
// piecing blocks (spec 056: `block.fpp`, `foundation` sections with sewing order and a painted
// member) and poster printing settings (spec 059: `block.poster`, `quilt.poster`). The FPP block is
// two flying geese in two sections, shared without its picture (`fpp.placed`), set in a Straight
// Set quilt, "FPP Blocks".
import { produce } from 'immer';
import { newBlock } from '@/editor/block-ops';
import { fillQuilt, type Kit } from '@/dev/fill-quilt';
import { deriveSeamPatches } from '@/model/blocks/derive';
import { syncDraft } from '@/model/library-items';
import { generateFor } from '@/model/layout/slots';
import { createQuilt } from '@/model/new-quilt';
import type { Block, Drawing } from '@/model/schema/block';
import type { RrqDoc } from '@/model/schema/project';

export const FPP_BLOCK_ID = 'demo.fpp-geese';

/** Two flying geese, one above the other, each a section: goose, then its two sky triangles. */
export function fppGeese(colors: string[], units: 'in' | 'cm'): Block {
  const made = newBlock('FPP Flying Geese', [6, 6], units, 'RRQuilts contributors');
  const n = (id: string, x: number, y: number) => ({ id, x, y });
  const drawing: Drawing = {
    nodes: [
      n('ml', 0, 0.5),
      n('mr', 1, 0.5),
      n('top', 0.5, 0),
      n('mid', 0.5, 0.5),
      n('bl', 0, 1),
      n('br', 1, 1),
    ],
    segments: [
      { id: 'h', kind: 'line', from: 'ml', to: 'mr' },
      { id: 'a1', kind: 'line', from: 'ml', to: 'top' },
      { id: 'a2', kind: 'line', from: 'top', to: 'mr' },
      { id: 'b1', kind: 'line', from: 'bl', to: 'mid' },
      { id: 'b2', kind: 'line', from: 'mid', to: 'br' },
    ],
  };
  const derived = deriveSeamPatches(drawing, made.size).patches;
  const patches = derived.map((p, i) => ({ id: `g${i}`, path: p.path }));
  // Each patch by where its middle is (its outline, 0…1): top or bottom half, goose or sky.
  const mid = (i: number) => {
    const poly = derived[i]!.poly;
    return [
      poly.reduce((a, p) => a + p[0], 0) / poly.length,
      poly.reduce((a, p) => a + p[1], 0) / poly.length,
    ];
  };
  const goose = (i: number) => Math.abs(mid(i)[0]! - 0.5) < 0.2;
  const top = (i: number) => mid(i)[1]! < 0.5;
  const ids = patches.map((p) => p.id);
  const order = (upper: boolean) => [
    ...ids.filter((_, i) => top(i) === upper && goose(i)),
    ...ids.filter((_, i) => top(i) === upper && !goose(i)),
  ];
  const [geese, sky] = [colors[0], colors[1] ?? colors[0]];
  return {
    ...made,
    id: FPP_BLOCK_ID,
    drawing,
    patches,
    colorings: [
      {
        id: made.colorings[0]!.id,
        name: 'Coloring 1',
        fills: Object.fromEntries(ids.map((id, i) => [id, { color: goose(i) ? geese : sky }])),
      },
    ],
    fpp: {
      palette: colors.slice(0, 2),
      // Shared without its picture: where it sat on the block.
      placed: { width: 3000, height: 3000, frame: { x: 0, y: 0, w: 1, h: 1 } },
    },
    foundation: {
      sections: [
        { id: 'sa', patches: order(true) },
        { id: 'sb', patches: order(false).slice(0, 1), painted: order(false).slice(1) },
      ],
    },
    poster: {
      join: 'overlap',
      overlap: 0.5,
      shade: true,
      trim: true,
      marks: ['crosshair'],
      labels: true,
      scale: true,
      offsets: {},
    },
  } as Block;
}

export function addV15(doc0: RrqDoc, kit: Kit): RrqDoc {
  const colors = kit.colors.length >= 2 ? kit.colors : doc0.project.palette.colors.map((c) => c.id);
  const block = fppGeese(colors, doc0.units);
  const q = createQuilt(
    'FPP Blocks',
    { style: 'straight-set', cols: 3, rows: 3, block: [6, 6], sash: [1, 1], sashBorder: true },
    [{ style: 'long-horizontal', sides: [2, 2, 2, 2] }],
  );
  let doc = produce(doc0, (d) => {
    d.project.blocks.push(block);
    d.project.quilts.push(q);
  });
  doc = fillQuilt(doc, q.id, kit) as RrqDoc;
  // Every block space holds the FPP block, every third turned; the quilt keeps poster settings.
  const spaces = generateFor(doc.project.quilts.find((x) => x.id === q.id)!).slots.filter((s) =>
    s.id.startsWith('b:'),
  );
  doc = produce(doc, (d) => {
    const quilt = d.project.quilts.find((x) => x.id === q.id)!;
    // The quilt's coloring of it, following the block's.
    quilt.colorings.fppgeese = { fills: {}, base: block.colorings[0]!.id };
    spaces.forEach((s, i) => {
      quilt.layers[0].slots[s.id] = {
        block: FPP_BLOCK_ID,
        coloring: 'fppgeese',
        rotation: i % 3 === 2 ? 180 : 0,
        flip: false,
      };
    });
    quilt.poster = {
      join: 'trim',
      overlap: 0.5,
      shade: false,
      trim: true,
      marks: ['diamond'],
      labels: true,
      scale: true,
      offsets: {},
    };
  });
  return produce(doc, (d) => void syncDraft(d, kit.lookup));
}
