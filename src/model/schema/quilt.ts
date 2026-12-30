import Type from 'typebox';
import { AutoMap, ColoringBody, Swap } from './coloring';
import { PosterPrint } from './block';
import { DataPlan } from './data-quilt';
import { EppDesign, EppLayout } from './epp';
import { Id, ItemId, Size, Vec2, itemBase } from './shared';

const count = Type.Integer({ minimum: 1, maximum: 100 });
/** On-Point and Variable/Diamond Point counts: whole or half (a half row is a short row). */
const halfCount = Type.Number({ minimum: 1, maximum: 100, multipleOf: 0.5 });
const length = Type.Number({ minimum: 0 });
/** Degrees the grid is turned (spec 026: triangles, diamonds, hexagons; rrq v17, spec 055: straight
 *  sets and on-point too, so the layout turns under a quilt shape); absent = 0. */
const flow = Type.Optional(Type.Number({ minimum: 0, maximum: 360 }));

/** Horizontal layout: rows × cols of blocks, optional sashing and sash border. */
export const HorizontalLayout = Type.Object({
  style: Type.Literal('straight-set'),
  cols: count,
  rows: count,
  block: Size,
  sash: Type.Tuple([length, length]),
  sashBorder: Type.Boolean(),
  flow,
});

/** How an uneven layout edge is finished (spec 016): setting pieces cut exact or oversized by
 *  `float`, partial blocks trimmed by the edge, or no fill (the uneven edge is bound as it is). */
export const EdgeFinish = Type.Object({
  finish: Type.Union([
    Type.Literal('exact'),
    Type.Literal('float'),
    Type.Literal('trim'),
    Type.Literal('none'),
  ]),
  /** Kept when another finish is chosen. */
  float: length,
});

/** On-Point (spec 016): square blocks turned 45°, `cols` × `rows` on the main grid plus the blocks
 *  between them; `block` is the finished side. */
export const OnPointLayout = Type.Object({
  style: Type.Literal('on-point'),
  cols: halfCount,
  rows: halfCount,
  block: Type.Number({ exclusiveMinimum: 0 }),
  sash: length,
  corner: Type.Union([Type.Literal('triangle'), Type.Literal('seam')]),
  edge: EdgeFinish,
  flow,
});

/** Styles whose generators come with later presets; parameters are stored as-is for now. */
export const OtherLayout = Type.Object({
  style: Type.Enum(['custom-set']),
});

/** Variable Point (spec 018): On-Point with diamonds `width` × `height` through the block; the
 *  diamonds take colors and fabrics only. Diamond Point (spec 026): the same with 60° diamonds
 *  (height = width·√3) that take diamond blocks. */
export const VariablePointLayout = Type.Object({
  style: Type.Union([Type.Literal('variable-point'), Type.Literal('diamond-point')]),
  cols: halfCount,
  rows: halfCount,
  width: Type.Number({ exclusiveMinimum: 0 }),
  height: Type.Number({ exclusiveMinimum: 0 }),
  sash: length,
  corner: Type.Union([Type.Literal('triangle'), Type.Literal('seam')]),
  edge: EdgeFinish,
  flow,
});

/** Edge of a tessellation: trimmed straight, or whole shapes (bound along the zigzag). */
export const PatchEdge = Type.Union([Type.Literal('trim'), Type.Literal('none')]);

export const PatchShape = Type.Enum([
  'squares',
  'rectangles',
  'bricks',
  'half-square-triangles',
  'triangles',
  'diamonds',
  'hexagons',
  'tumblers',
  'clamshells',
  'octagons',
]);

/** One Patch (spec 018): one shape repeated `cols` × `rows`; `width` (and `height` where the shape
 *  has one) is the patch's finished size. */
export const OnePatchLayout = Type.Object({
  style: Type.Literal('one-patch'),
  shape: PatchShape,
  cols: count,
  rows: count,
  width: Type.Number({ exclusiveMinimum: 0 }),
  height: Type.Number({ exclusiveMinimum: 0 }),
  edge: PatchEdge,
  flow,
});

/** Shaped Blocks (spec 026): One Patch's triangles, diamonds or hexagons as block spaces; `width` is
 *  the side (diamonds: across). */
export const ShapedBlocksLayout = Type.Object({
  style: Type.Literal('shaped-blocks'),
  shape: Type.Union([
    Type.Literal('triangles'),
    Type.Literal('diamonds'),
    Type.Literal('hexagons'),
  ]),
  cols: count,
  rows: count,
  width: Type.Number({ exclusiveMinimum: 0 }),
  edge: PatchEdge,
  flow,
});

/** Baby Blocks and Variable Blocks (spec 018): cubes of three diamonds; `width` across a cube,
 *  `top` the top diamond's height, `side` the side diamonds' upright edge. Spec 026: Baby Blocks
 *  (60° diamonds) are block spaces; Variable Blocks (shown as Variable Patch) are patches. */
export const TumblingLayout = Type.Object({
  style: Type.Union([Type.Literal('baby-blocks'), Type.Literal('variable-blocks')]),
  cols: count,
  rows: count,
  width: Type.Number({ exclusiveMinimum: 0 }),
  top: Type.Number({ exclusiveMinimum: 0 }),
  side: Type.Number({ exclusiveMinimum: 0 }),
  edge: PatchEdge,
  flow,
});

export const StripStyle = Type.Enum([
  'plain',
  'blocks',
  'half-drop-blocks',
  'spaced-squares',
  'points-a',
  'points-b',
  'diamonds',
  'half-drop-diamonds',
  'double-diamonds',
  'half-drop-double-diamonds',
  'checker-board',
]);

/** One strip (spec 017): a lasting `id` (content follows it), style, width, and counts. */
export const Strip = Type.Object({
  id: Id,
  style: StripStyle,
  width: Type.Number({ exclusiveMinimum: 0 }),
  /** Units along the strip (repeating styles). */
  along: count,
  /** Units across the strip (Checker Board). */
  across: count,
  /** Block styles: a block strip (square blocks, the width following length ÷ along; default),
   *  or false for a pieced strip (rectangles painted only, any width). */
  square: Type.Optional(Type.Boolean()),
});

/** Strip quilts (spec 017): strips stacked down (horizontal) or across (vertical), one length. */
export const StripLayout = Type.Object({
  style: Type.Union([Type.Literal('horizontal-strip'), Type.Literal('vertical-strip')]),
  length: Type.Number({ exclusiveMinimum: 0 }),
  strips: Type.Array(Strip, { minItems: 1 }),
});

export const Layout = Type.Union([
  HorizontalLayout,
  OnPointLayout,
  StripLayout,
  VariablePointLayout,
  OnePatchLayout,
  ShapedBlocksLayout,
  TumblingLayout,
  EppLayout,
  OtherLayout,
]);

export const BorderStyle = Type.Enum([
  'mitered',
  'corner-blocks',
  'long-vertical',
  'long-horizontal',
  'blocks',
  'half-drop-blocks',
  'spaced-squares',
  'diamonds',
  'half-drop-diamonds',
  'double-diamonds',
  'half-drop-double-diamonds',
  'big-little-diamonds',
  'half-drop-big-little-diamonds',
  'points-out',
  'points-in',
  'big-little-points-out',
  'big-little-points-in',
  'tile-on-point',
  'tile-on-point-corners',
  'tile-squares',
  'blocks-aligned-inside',
  'half-drop-aligned',
]);

export const Border = Type.Object({
  style: BorderStyle,
  /** Finished widths: left, top, right, bottom. */
  sides: Type.Tuple([length, length, length, length]),
  /** Block counts along horizontal and vertical sides, for block-space styles. */
  blocks: Type.Optional(Type.Tuple([count, count])),
});

export const Rotation = Type.Union([
  Type.Literal(0),
  Type.Literal(60),
  Type.Literal(90),
  Type.Literal(120),
  Type.Literal(180),
  Type.Literal(240),
  Type.Literal(270),
  Type.Literal(300),
]);

export const SlotContent = Type.Object({
  block: ItemId,
  coloring: Id,
  /** Degrees clockwise: 90° steps in square spaces, the shape's turn in shaped ones (spec 026). */
  rotation: Rotation,
  flip: Type.Boolean(),
  /** A spanning block (spec 057, v14): set over k × k spaces, this one their first. */
  span: Type.Optional(Type.Integer({ minimum: 2, maximum: 8 })),
});

export const Text = Type.Object({
  value: Type.String(),
  font: ItemId,
  size: Type.Number({ exclusiveMinimum: 0 }),
  bold: Type.Boolean(),
  italic: Type.Boolean(),
  align: Type.Union([Type.Literal('left'), Type.Literal('center'), Type.Literal('right')]),
});

export const Item = Type.Object({
  id: Id,
  kind: Type.Enum(['block', 'motif', 'stencil', 'photo', 'text', 'embroidery']),
  ref: Type.Optional(ItemId),
  x: Type.Number(),
  y: Type.Number(),
  w: Type.Number({ exclusiveMinimum: 0 }),
  h: Type.Number({ exclusiveMinimum: 0 }),
  rotation: Type.Number(),
  skew: Vec2,
  flip: Type.Boolean(),
  clip: Type.Union([Type.Literal('none'), Type.Literal('center'), Type.Literal('quilt')]),
  coloring: Type.Optional(Id),
  text: Type.Optional(Text),
});

export const PiecingLayer = Type.Object({
  visible: Type.Boolean(),
  slots: Type.Record(Type.String(), SlotContent),
  items: Type.Array(Item),
});
export const FreeLayer = Type.Object({ visible: Type.Boolean(), items: Type.Array(Item) });

/** A target size shown as an outline over the quilt (spec 006 FR-001a): the quilter's choices
 *  and the shape they resolved to (project units, top-left of its box at 0, 0), so the outline
 *  still draws if the size lists change. */
export const QuiltTarget = Type.Object({
  visible: Type.Boolean(),
  /** How strong the fill is (0…1; default 0.3); the outline always shows fully. */
  opacity: Type.Optional(Type.Number({ minimum: 0, maximum: 1 })),
  /** Outline and fill color, `#rrggbb` (default blue). */
  tint: Type.Optional(Type.String({ pattern: '^#[0-9a-fA-F]{6}$' })),
  /** Shade outside the shape (to the quilt's edge) instead of inside it. */
  invert: Type.Optional(Type.Boolean()),
  input: Type.Object({
    choice: Type.Union([Type.String({ maxLength: 100 }), Type.Null()]),
    region: Type.Union([Type.Literal('us'), Type.Literal('eu')]),
    custom: Type.Optional(Type.Tuple([length, length])),
    drop: Type.Optional(length),
    tuck: Type.Optional(length),
    tall: Type.Optional(Type.Boolean()),
    fit: Type.Optional(Type.Union([Type.Literal('women'), Type.Literal('men')])),
    size: Type.Optional(Type.String({ maxLength: 20 })),
    piece: Type.Optional(
      Type.Union([Type.Literal('front'), Type.Literal('back'), Type.Literal('sleeve')]),
    ),
    sleeveLength: Type.Optional(length),
    inseam: Type.Optional(length),
  }),
  outline: Type.Array(Type.Tuple([Type.Number(), Type.Number()]), { maxItems: 1000 }),
  core: Type.Optional(Type.Tuple([length, length, length, length])),
  label: Type.String({ maxLength: 200 }),
});

/** The quilt's shape (spec 055, rrq v17): the finished outline of its blocks. Every space it touches
 *  is made whole and the quilt trimmed along it; the layout repeats without end under it. Sizes in
 *  project units. */
export const QuiltShapeKind = Type.Union([
  Type.Literal('circle'),
  Type.Literal('diamond45'),
  Type.Literal('diamond60'),
  Type.Literal('regular'),
  Type.Literal('irregular'),
  Type.Literal('treeSkirt'),
  Type.Literal('hexSkirt'),
]);
export const QuiltShape = Type.Object({
  kind: QuiltShapeKind,
  /** Across: a circle's diameter, a polygon's circle through its corners, a diamond's long way. */
  size: Type.Number({ exclusiveMinimum: 0 }),
  /** Regular and irregular polygons: 3 to 12. */
  sides: Type.Optional(Type.Integer({ minimum: 3, maximum: 12 })),
  /** Irregular polygons: corners in unit space (size 1, middle at 0, 0), one per side. */
  corners: Type.Optional(
    Type.Array(Type.Tuple([Type.Number(), Type.Number()]), { minItems: 3, maxItems: 12 }),
  ),
  /** The other way up (Turn the shape): diamonds long way across, regular polygons side up,
   *  irregular ones a quarter turn, a hexagonal tree skirt side up. */
  turned: Type.Optional(Type.Boolean()),
  /** Tree skirts: the hole across (a hexagon's across its corners) and the slit's width. */
  hole: Type.Optional(Type.Number({ exclusiveMinimum: 0 })),
  slit: Type.Optional(Type.Number({ exclusiveMinimum: 0 })),
  /** Tree skirts: the tree height the size came from (feet, or metres in a metric project). */
  tree: Type.Optional(Type.Number({ exclusiveMinimum: 0 })),
  /** The shape's middle on the layout: its unturned design coordinates. */
  at: Type.Tuple([Type.Number(), Type.Number()]),
  /** Switched to Reference overlay: the quilt is its rectangle, the shape kept to come back. */
  off: Type.Optional(Type.Literal(true)),
});

/** A colorway of a quilt (a palette swap of its primary colorway): every piece colored `from` (a
 *  fill key, e.g. "color:<id>") shows `to` instead. Edits to the quilt show in every colorway. */
export const Colorway = Type.Object({
  id: Id,
  name: Type.String({ maxLength: 100 }),
  /** The picks shown, by the base's fill keys (the primary's, or the re-color `source` leads to).
   *  For an auto mapping (spec 024) they're worked out from `auto` on every change. */
  swaps: Type.Array(Swap, { maxItems: 1000 }),
  /** The colorway it maps from (v13; none: the primary), in Palette and Auto mapping: its colors are
   *  the map's "from" side and auto mapping's starting colors. The picks stay keyed by the primary's
   *  colors, so changing it changes no pick, unless a re-color is reached on the way: then that
   *  re-color's painting is the base, keyed by its colors (owner, 2026-11-25). */
  source: Type.Optional(Id),
  /** Auto mapping (spec 024, v9): each color of the `source` colorway becomes its nearest color or
   *  fabric in `palette` (a project or library palette id), except `overrides` (by the base's fill
   *  key, as `swaps`). Up to v12 it held the source itself. */
  auto: Type.Optional(AutoMap),
  /** Palette mode: the palette its replacement choices come from (none: all). */
  palette: Type.Optional(Type.String({ maxLength: 200 })),
  /** Re-color mode (v13): the colorway's own coloring of each block space, painted as the primary
   *  is, in place of `swaps` and `auto` (kept for going back). A space whose block has changed
   *  since, or that isn't listed, shows the primary's colors. */
  recolor: Type.Optional(
    Type.Object({
      slots: Type.Record(Type.String(), Type.Object({ block: ItemId, coloring: Id })),
      colorings: Type.Record(Type.String(), ColoringBody),
    }),
  ),
});

export const Quilt = Type.Object({
  ...itemBase,
  layout: Layout,
  borders: Type.Array(Border),
  /** Coloring table; placements reference entries (copy-on-write on edit). */
  colorings: Type.Record(Type.String(), ColoringBody),
  /** Fixed purposes: [piecing, appliqué, quilting]. */
  layers: Type.Tuple([PiecingLayer, FreeLayer, FreeLayer]),
  target: Type.Optional(QuiltTarget),
  /** Quilt shape (spec 055, v17). */
  shape: Type.Optional(QuiltShape),
  /** Printing its templates bigger than a page across sheets (spec 059). */
  poster: Type.Optional(PosterPrint),
  /** Colorways and the one shown (none: the primary colorway, the quilt's own colors, named
   *  `primaryName`). */
  primaryName: Type.Optional(Type.String({ maxLength: 100 })),
  colorways: Type.Optional(Type.Array(Colorway, { maxItems: 100 })),
  shownColorway: Type.Optional(Id),
  /** Data quilt (spec 025, v9). */
  data: Type.Optional(DataPlan),
  /** EPP quilt pieces (spec 027, v12), with `layout.style` 'epp'. */
  epp: Type.Optional(EppDesign),
});

export type HorizontalLayout = Type.Static<typeof HorizontalLayout>;
export type OnPointLayout = Type.Static<typeof OnPointLayout>;
export type StripLayout = Type.Static<typeof StripLayout>;
export type VariablePointLayout = Type.Static<typeof VariablePointLayout>;
export type OnePatchLayout = Type.Static<typeof OnePatchLayout>;
export type TumblingLayout = Type.Static<typeof TumblingLayout>;
export type ShapedBlocksLayout = Type.Static<typeof ShapedBlocksLayout>;
export type Rotation = Type.Static<typeof Rotation>;
export type PatchShape = Type.Static<typeof PatchShape>;
export type Strip = Type.Static<typeof Strip>;
export type StripStyle = Type.Static<typeof StripStyle>;
export type Layout = Type.Static<typeof Layout>;
export type Border = Type.Static<typeof Border>;
export type SlotContent = Type.Static<typeof SlotContent>;
export type Item = Type.Static<typeof Item>;
export type Quilt = Type.Static<typeof Quilt>;
export type QuiltTarget = Type.Static<typeof QuiltTarget>;
export type QuiltShape = Type.Static<typeof QuiltShape>;
export type QuiltShapeKind = Type.Static<typeof QuiltShapeKind>;
export type Colorway = Type.Static<typeof Colorway>;
