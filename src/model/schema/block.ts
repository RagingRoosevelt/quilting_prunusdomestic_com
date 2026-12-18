import Type from 'typebox';
import { Coloring } from './coloring';
import { Asset, Id, ItemId, Path, Size, Vec2, itemBase } from './shared';

// Block geometry is normalized: 0…1 across the block's width and height.

export const Node = Type.Object({
  id: Id,
  x: Type.Number(),
  y: Type.Number(),
  handle: Type.Optional(
    Type.Union([
      Type.Literal('corner'),
      Type.Literal('cusp'),
      Type.Literal('smooth'),
      Type.Literal('symmetric'),
    ]),
  ),
});

const segBase = { id: Id, from: Id, to: Id };
export const Segment = Type.Union([
  Type.Object({ ...segBase, kind: Type.Literal('line') }),
  Type.Object({
    ...segBase,
    kind: Type.Literal('arc'),
    sweep: Type.Number({ exclusiveMinimum: -360, exclusiveMaximum: 360, not: { const: 0 } }),
  }),
  Type.Object({ ...segBase, kind: Type.Literal('bezier'), c1: Vec2, c2: Vec2 }),
]);

export const Drawing = Type.Object({ nodes: Type.Array(Node), segments: Type.Array(Segment) });

export const Patch = Type.Object({
  id: Id,
  path: Path,
  flags: Type.Optional(Type.Array(Type.String())),
});

/** Open path drawn as stitching (thread), not cut from fabric. */
export const Stitch = Type.Object({ id: Id, path: Path });

export const Foundation = Type.Object({
  sections: Type.Array(
    Type.Object({
      id: Id,
      /** Sewing order: the number of a patch is its position + 1. */
      patches: Type.Array(Id),
      /** In the section without a sewing number yet (spec 056: painted on). */
      painted: Type.Optional(Type.Array(Id)),
      needsReview: Type.Optional(Type.Boolean()),
    }),
  ),
});

/** A rectangle in block-normalized units (0…1 across the block), or source pixels for a crop. */
export const FppFrame = Type.Object({
  x: Type.Number(),
  y: Type.Number(),
  w: Type.Number({ exclusiveMinimum: 0 }),
  h: Type.Number({ exclusiveMinimum: 0 }),
});

/**
 * An FPP block's reference picture (spec 056): the kept (downscaled) copy, and the original file
 * it came from. `frame` places the whole original on the block, so uploading the same file again at
 * another resolution lands in the same place.
 */
export const FppReference = Type.Object({
  image: Asset,
  source: Type.Object({
    name: Type.String({ maxLength: 255 }),
    width: Type.Integer({ minimum: 1 }),
    height: Type.Integer({ minimum: 1 }),
  }),
  frame: FppFrame,
  /** Turned about the frame's middle, in degrees clockwise on screen (rrq v16); absent = 0. */
  rotate: Type.Optional(Type.Number({ minimum: -360, maximum: 360 })),
  /** The part of the original used, in its pixels; absent = all of it. */
  crop: Type.Optional(FppFrame),
  /**
   * What of the picture to keep: an image whose transparency hides the background (from background
   * removal and the mask brushes), stretched over the picture. Absent = all of it.
   */
  mask: Type.Optional(Asset),
});

/** Marks a foundation paper piecing block (spec 056). */
/** A registration mark's kind (spec 059): printed on both sheets at a join, they line up. */
export const PosterMark = Type.Union([
  Type.Literal('crosshair'),
  Type.Literal('diamond'),
  Type.Literal('circle'),
]);

/**
 * Printing a template bigger than a page across sheets (spec 059): how sheets join, which
 * alignment aids print, and each template's place on its page grid. Kept with what is printed (a
 * block or a quilt), so the next printout matches.
 */
export const PosterPrint = Type.Object({
  /** Sheets overlap by `overlap` (project units), or are trimmed and butted edge to edge. */
  join: Type.Union([Type.Literal('overlap'), Type.Literal('trim')]),
  overlap: Type.Number({ minimum: 0, maximum: 5 }),
  /** Shade the overlap on the sheet that goes on top. */
  shade: Type.Boolean(),
  /** Dashed lines where sheets are cut. */
  trim: Type.Boolean(),
  /** Registration marks at the joins, any of these kinds. */
  marks: Type.Array(PosterMark, { maxItems: 3 }),
  /** "join to pg N" at each edge with a neighbour. */
  labels: Type.Boolean(),
  /** A scale-check square on each sheet. */
  scale: Type.Boolean(),
  ...posterPlaces(),
});

/**
 * Templates' places and turns on their group's page grid (by template: an FPP section's id, else
 * its letter and fabrics). Places: each corner, from the grid's first sheet's corner; turns:
 * degrees clockwise.
 */
function posterPlaces() {
  return {
    offsets: Type.Optional(
      Type.Record(Type.String({ maxLength: 200 }), Type.Tuple([Type.Number(), Type.Number()]), {
        maxProperties: 2000,
      }),
    ),
    turns: Type.Optional(
      Type.Record(Type.String({ maxLength: 200 }), Type.Number({ minimum: 0, maximum: 360 }), {
        maxProperties: 2000,
      }),
    ),
  };
}

/** A size the block is printed at, besides its own (owner, 2026-12-18), with its own places and
 *  turns of templates across sheets. */
export const PrintSize = Type.Object({
  id: Id,
  size: Size,
  ...posterPlaces(),
});

export const FppInfo = Type.Object({
  reference: Type.Optional(FppReference),
  /**
   * Where a picture left out of a shared copy sat (no image, no file name): the original's pixel
   * size and its `frame`. A picture of that size added again goes back there.
   */
  placed: Type.Optional(
    Type.Object({
      width: Type.Integer({ minimum: 1 }),
      height: Type.Integer({ minimum: 1 }),
      frame: FppFrame,
      rotate: Type.Optional(Type.Number({ minimum: -360, maximum: 360 })),
    }),
  ),
  /** The block's color chips: project color ids, in order. */
  palette: Type.Optional(Type.Array(ItemId, { maxItems: 64 })),
  /** Lines drawn in the Carve step (segment ids); absent = every line (blocks drawn before). */
  carve: Type.Optional(Type.Array(Id)),
});

export const GridType = Type.Union([
  Type.Literal('rectangle'),
  Type.Literal('circle'),
  Type.Literal('arc'),
  Type.Literal('star8'),
  Type.Literal('kaleidoscope'),
  Type.Literal('octagon'),
]);

/** Editor state saved with the block (snap/grid/guides/tracing image); free-form for now. */
export const Editor = Type.Object({});

/** A shaped block (spec 026): absent = square or rectangle. `size` is the shape's bounding box. */
export const BlockShape = Type.Union([
  Type.Literal('triangle'),
  Type.Literal('diamond60'),
  Type.Literal('hexagon'),
]);

/** A data block's shorter variant (spec 025): its own drawing, numbered 1 to `days`. Month blocks
 *  take 30, 29, 28 and 1; week blocks 1 (for a single day: a Weeks plan's days left over). */
export const DataVariant = Type.Object({
  days: Type.Union([
    Type.Literal(28),
    Type.Literal(29),
    Type.Literal(30),
    Type.Literal(2),
    Type.Literal(1),
  ]),
  drawing: Drawing,
  patches: Type.Array(Patch),
  unconnected: Type.Optional(Type.Array(Id)),
  /** An FPP data block's sections for this drawing (spec 056). */
  foundation: Type.Optional(Foundation),
});

/**
 * A data block (spec 025): a type a data quilt places, by kind. A month block's own drawing is its
 * 31-day variant, a week block's its 7-day one; `variants` add shorter ones. `of`/`days`: a variant the app made from block `of`
 * to show in a quilt (hidden, rebuilt on every change).
 */
export const DataBlockInfo = Type.Object({
  kind: Type.Union([Type.Literal('day'), Type.Literal('week'), Type.Literal('month')]),
  variants: Type.Optional(Type.Array(DataVariant, { maxItems: 4 })),
  of: Type.Optional(ItemId),
  days: Type.Optional(Type.Integer({ minimum: 1, maximum: 30 })),
});

const blockBase = {
  ...itemBase,
  size: Size,
  shape: Type.Optional(BlockShape),
  colorings: Type.Array(Coloring),
  foundation: Type.Optional(Foundation),
  editor: Type.Optional(Editor),
  /** A recoloring of a library block: the drawing is locked, only colorings change. */
  colorVariant: Type.Optional(Type.Boolean()),
  data: Type.Optional(DataBlockInfo),
  /** A foundation paper piecing block (spec 056): only on seam blocks. */
  fpp: Type.Optional(FppInfo),
  /** Printing its templates bigger than a page across sheets (spec 059). */
  poster: Type.Optional(PosterPrint),
  /** Sizes it's printed at besides its own, each with its own template places. */
  printSizes: Type.Optional(Type.Array(PrintSize, { maxItems: 50 })),
  /** The rosette this hidden block is made from (spec 027 FR-015): rebuilt on every change. */
  rosette: Type.Optional(ItemId),
};

const seamPart = {
  drawing: Drawing,
  patches: Type.Array(Patch),
  /** Segments not connected to the rest of the drawing (flagged, never deleted). */
  unconnected: Type.Optional(Type.Array(Id)),
};
const gridPart = {
  grid: Type.Object({ type: GridType, params: Type.Record(Type.String(), Type.Number()) }),
  patches: Type.Array(Patch),
};
const appliquePart = {
  /** First = bottom of the stack. */
  patches: Type.Array(Patch),
  stitches: Type.Array(Stitch),
};

export const Block = Type.Union([
  Type.Object({ ...blockBase, kind: Type.Literal('seam'), ...seamPart }),
  Type.Object({ ...blockBase, kind: Type.Literal('grid'), ...gridPart }),
  Type.Object({ ...blockBase, kind: Type.Literal('applique'), ...appliquePart, background: Patch }),
  Type.Object({
    ...blockBase,
    kind: Type.Union([Type.Literal('motif'), Type.Literal('stencil'), Type.Literal('frame')]),
    ...appliquePart,
  }),
  Type.Object({
    ...blockBase,
    kind: Type.Literal('combo'),
    pieced: Type.Union([
      Type.Object({ kind: Type.Literal('seam'), ...seamPart }),
      Type.Object({ kind: Type.Literal('grid'), ...gridPart }),
    ]),
    applique: Type.Object({ ...appliquePart, background: Type.Optional(Patch) }),
  }),
]);

export type Node = Type.Static<typeof Node>;
export type Segment = Type.Static<typeof Segment>;
export type Drawing = Type.Static<typeof Drawing>;
export type Patch = Type.Static<typeof Patch>;
export type Block = Type.Static<typeof Block>;
export type BlockShapeId = Type.Static<typeof BlockShape>;
export type SeamBlock = Extract<Block, { kind: 'seam' }>;
export type DataBlockInfo = Type.Static<typeof DataBlockInfo>;
export type DataVariant = Type.Static<typeof DataVariant>;
export type DataKind = DataBlockInfo['kind'];
export type Foundation = Type.Static<typeof Foundation>;
export type FppInfo = Type.Static<typeof FppInfo>;
export type FppReference = Type.Static<typeof FppReference>;
export type FppFrame = Type.Static<typeof FppFrame>;
export type PosterPrint = Type.Static<typeof PosterPrint>;
export type PrintSize = Type.Static<typeof PrintSize>;
export type PosterMark = Type.Static<typeof PosterMark>;
