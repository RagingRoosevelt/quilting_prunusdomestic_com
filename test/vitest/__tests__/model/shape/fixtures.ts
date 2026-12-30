// Layouts with columns and rows for the quilt shape tests (spec 055), judged before blocks are set
// (owner, 2026-12-25), and shapes over them.
import { layoutDefaults, onPointDefaults } from '@/model/io';
import { createQuilt } from '@/model/new-quilt';
import type { Layout, OnePatchLayout, Quilt, QuiltShape } from '@/model/schema/quilt';
import { newShape } from '@/model/shape/shape';
import type { Pt } from '@/model/geometry/path';

const straight: Layout = {
  style: 'straight-set',
  cols: 6,
  rows: 6,
  block: [6, 6],
  sash: [0, 0],
  sashBorder: false,
};

/** Every layout style a shape can cut, by name. */
export const LAYOUTS: [string, Layout][] = [
  ['Straight set', straight],
  ['Straight set, sashing', { ...straight, sash: [1, 1], sashBorder: true }],
  ['On-Point', onPointDefaults(1)],
  ['On-Point, sashing', { ...onPointDefaults(1), block: 8, sash: 1.5 }],
  ['Variable Point', layoutDefaults('variable-point', 1)!],
  ['Diamond Point', layoutDefaults('diamond-point', 1)!],
  ['One Patch hexagons', layoutDefaults('one-patch', 1)!],
  [
    'One Patch triangles',
    {
      ...(layoutDefaults('one-patch', 1) as OnePatchLayout),
      shape: 'triangles',
      width: 4,
      height: 4,
    },
  ],
  ['Shaped Blocks hexagons', layoutDefaults('shaped-blocks', 1)!],
  ['Baby Blocks', layoutDefaults('baby-blocks', 1)!],
];

export const quiltOf = (layout: Layout, shape?: QuiltShape): Quilt => ({
  ...createQuilt('Q', layout, []),
  ...(shape ? { shape } : {}),
});

/** A shape of `kind`, 40 in across, its middle at `at` on the layout. */
export const shapeOf = (
  kind: QuiltShape['kind'],
  at: Pt = [20, 20],
  o: Partial<QuiltShape> = {},
) => ({
  ...newShape(kind, { size: 40, sides: 6, units: 'in', at }),
  ...(kind === 'treeSkirt' || kind === 'hexSkirt' ? {} : { size: 40 }),
  ...o,
});

export const KINDS: QuiltShape['kind'][] = [
  'circle',
  'diamond45',
  'diamond60',
  'regular',
  'irregular',
  'treeSkirt',
  'hexSkirt',
];
