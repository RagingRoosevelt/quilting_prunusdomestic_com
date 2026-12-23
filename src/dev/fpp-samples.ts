// Sample foundation paper piecing blocks (spec 056) for the Tests tab (gallery, Blocks, Print) and
// the format samples (test/vitest/__tests__/formats/v15.ts, v16.ts).
import { newBlock } from '@/editor/block-ops';
import { deriveSeamPatches } from '@/model/blocks/derive';
import type { Block, Drawing } from '@/model/schema/block';

export const FPP_BLOCK_ID = 'demo.fpp-geese';

/** Two flying geese, one above the other, each a section: goose, then its two sky triangles. */
export function fppGeese(colors: string[], units: 'in' | 'cm'): Block {
  const made = newBlock('FPP Flying Geese', [6, 6], units, 'Prunus Quilts contributors');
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

export const FPP_CARVE_ID = 'demo.fpp-carve';

export function fppCarved(colors: string[], units: 'in' | 'cm'): Block {
  const geese = fppGeese(colors, units);
  return {
    ...geese,
    id: FPP_CARVE_ID,
    notecard: { ...geese.notecard, name: 'FPP Carved Geese' },
    // The line between the two geese is a carve line; the geese's own lines are detail lines.
    fpp: { ...geese.fpp!, carve: ['h'], placed: { ...geese.fpp!.placed!, rotate: 15 } },
    poster: { ...geese.poster!, turns: { sa: 90 } },
    printSizes: [{ id: 'ps12', size: [12, 12], offsets: { sa: [0.25, 0.25] }, turns: { sb: 45 } }],
  };
}
