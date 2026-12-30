# Research: Quilt Shapes (spec 055)

Prototype: `proto/quilt-shapes` (`src/dev/shapes/`, `src/components/shapes/`,
`test/vitest/__tests__/dev/shapes.spec.ts`). Where a decision says "port", the prototype's behaviour
and its owner-decision comments carry over; its dev-only shortcuts (demo quilts, measured lattices,
`localStorage` custom shapes) don't.

## R1. Where the shape lives in the file

- **Decision**: `quilt.shape?: QuiltShape` (rrq v17), beside `quilt.target`. Present and not `off`
  = a shaped quilt; `off: true` = the toggle on Reference overlay, the shape kept to come back
  (spec Edge Cases). Both can be stored; only one is in use. Turn the shape is a flag, `turned`
  (the other way up for its kind), not a free angle.
- **Rationale**: the toggle switches between two outlines over one layout, so both stay. A flag
  matches the owner's "only the other way up" (2026-12-27) and can't drift.
- **Alternatives**: one `outline` field with a `use: 'cut' | 'guide'` replacing `target` (rejected:
  rewrites spec 006's target and its print options for no gain); a free `turn` angle (rejected: the
  owner limited it).

## R2. A layout repeated without end, ids in design coordinates

- **Decision**: a shaped quilt's spaces come from the layout's **repeat** stepped over the shape,
  not from `cols` × `rows`. Each preset already builds bands with index ranges and id functions
  of (i, j) (`presets.ts`); `repeatOf(layout)` returns the tiling with its edge pieces (sash
  border, On-Point setting pieces and corners) left out, and `shapedTiling` sets each band's range
  to the indices that touch the shape (as `flowTiling` already does for a turned rectangle). Ids
  are the preset's own (`b:r3c5`, `sash:v:r2c4`…), counted from the **design origin**, so a space
  keeps its id however the shape moves.
- **Indices may be negative** (moving the shape up or left of the design origin): turned One Patch
  quilts already store such ids (`p:i-1j0`) and slot ids aren't pattern-checked, so nothing is
  re-keyed. The two readers that expect digits only (`describeSlot` in `model/plain.ts`,
  `cellOf` in `editor/move.ts`) accept a minus sign.
- **Hidden spaces** (owner, 2026-12-29: "Kept, hidden"): `reconcile` keeps content whose id is a
  design id the layout could generate, even if the shape doesn't cover it now. It is saved, drawn
  nowhere, and left out of counts, cutting and yardage.
- `cols` / `rows` of a shaped quilt are left as they are: they're the rectangle the toggle's
  Reference overlay side shows; the shaped generator doesn't use them. The wizard sets them to the
  spaces the shape covers (`coveredCount`), so switching to Reference overlay gives a rectangle
  about the shape's size.
- **Rationale**: the owner's "nothing in the layout is lost, only the cut changes" and "blocks stay
  with the layout" need ids tied to the design, not to a window.
- **Alternatives**: the prototype's window (`cols`/`rows` + shift, ids relative to the window;
  rejected: blocks would ride with the shape and fall off when it moves); re-basing the design
  origin to keep indices positive (rejected once negative ids turned out to be in use already).

## R3. Placing: `shape.at` in the layout's own coordinates

- **Decision**: `shape.at` is the shape's middle in the layout's unturned design coordinates. The
  quilt's frame is the shape's (upright, the shape box at the origin); the layout is turned by
  `layout.flow` and moved so that `at` sits under the shape's middle. Snap points come from the
  layout's spaces (every corner, side middle and space middle, sashing included, never block seams)
  within a fixed **8 px** on screen; Alt places freely (port `snapPoints`, `usePlacement`'s snap).
- **Rationale**: the owner's "Turn turns the layout, not the shape" and centered previews: the
  shape never moves on screen, so its frame is the quilt's.

## R4. Flow angle on straight sets and on-point

- **Decision**: `flow` joins `straight-set`, `on-point`, `variable-point` and `diamond-point`
  layouts (rrq v17). Rectangle quilts turn by `flowTiling` and are trimmed to the rectangle (owner,
  2026-12-29: every quilt), so these styles' edge pieces (sash border, setting triangles) aren't
  made when `flow` isn't 0: the layout is its repeat, trimmed, `trim: true` (as One Patch with
  fill). The Layout tab's existing `FlowAngle.vue` shows for them.
- **Alternatives**: flow under shapes only (rejected by the owner).

## R5. Cutting the layout to the shape

- **Decision**: `Tiling.clip` widens from a rectangle to `Bounds | PathCommand[]`. A space the
  outline crosses keeps its whole `transform` and gets `outline` = space ∩ shape; spaces with no
  real overlap (area below 1e-6 of the space) are dropped, every other touched space stays (owner,
  2026-12-25: no gaps). Intersection: the shape's outline clipped by each edge of a convex space,
  arcs kept as arcs (generalize `clipOutline`'s rectangle sides to any line); non-convex spaces
  (clamshell, spool) are flattened at 1e-4 of their size. `Generated.trim = true` and
  `Generated.edge` = the finished outline, so the existing "cut whole, trim after piecing" path
  (`pieces.ts`'s trimmed-slot rule, the print's trim note) applies unchanged.
- **Rationale**: whole blocks trimmed straight is already how the app cuts partial spaces; reuse
  keeps print and yardage right with little new code.

## R6. Shape geometry

- **Decision**: port `src/dev/shapes/shape.ts` to `src/model/shape/` (framework-free): kinds
  (circle, diamond45, diamond60, regular 3–12, irregular by sides and corners, treeSkirt, hexSkirt),
  `outline` (lines and arcs; keyhole as one loop), `otherWayUp`, `regularCorners`, sizes by use,
  tree skirts (`skirtSize`, `treeHeights`, `skirtCutout`, `skirtOutside`, `grownSkirt`),
  `measure` (box, area, perimeter), irregular polygon checks (closes, doesn't cross itself). Drawn
  shapes (`custom`) are not ported (spec FR-009, later).

## R7. Borders round a shape

- **Decision**: plain borders port `borderRings` (bands mitred at every corner, growing out,
  innermost first; too wide → reported, not drawn past). Pieced styles (owner, 2026-12-29): each
  side's border is that style's top-side run, built by the existing per-side generator for a
  straight side of the side's length in a local frame, cut at each end by the corner's mitre line,
  and mapped onto the side (turn + move). Corner treatments (corner blocks, tile corners) fill the
  corner wedge between two sides' runs: at 90° the style's own corner piece, at other angles the
  wedge as one corner piece of the style's corner fill; styles with no corner treatment just
  mitre. One width per border on a shaped quilt (the border's first side's width; the Borders tab
  shows one Width). Curved shapes take no borders (owner, 2026-12-29: skip for now); a hexagonal
  tree skirt's borders go round its outside, the finished edge the grown keyhole (prototype).
- **Risk**: the per-side generator assumes axis-aligned rectangles; it is wrapped, not rewritten
  (local frame in, mapped slots out). The Borders dev page gets shaped samples to check every style.

## R8. Binding

- **Decision**: `Generated.edge` is the finished outline (shape plus borders, the keyhole included);
  binding length is its perimeter (`measure`), noted as bias binding when it has curves (spec US2,
  US5).

## R9. Printing

- **Decision**: cutting and yardage need no new rules: trimmed spaces are cut whole already;
  hidden spaces are left out by generation. New print options in `model/print/prefs.ts` (owner,
  2026-12-29, both offered, each on or off):
  - **Trim diagram** (`trimDiagram`): the quilt diagram with the outline and its measures: a
    circle's radius from its middle; each corner's offset from the nearest block corner; side
    lengths; a skirt's hole and slit. Measures from `model/shape/measure.ts`.
  - **Edge cutting templates** (`edgeTemplates`): each space the outline crosses at full size
    with its trim line (the clipped outline) over the whole block, tiled across sheets as other
    templates are (`pack.ts`).
  - The size line reads the shape and its size ("a 36 in circle") and the outline's length.

## R10. Interface

- **Decision** (owner decisions 2026-12-27 and 2026-12-29, reuse rule):
  - The toggle is the app's `SlidePicker` (Shaped quilt | Reference overlay) at the top of the
    reference overlay's place: the wizard's Layout step (where `TargetEditor` is) and the Layout
    tab's `TargetSection`, which becomes `OutlineSection.vue` (overlay settings unchanged under
    Reference overlay).
  - `ShapePicker.vue`: the shape cards (this layout cut by each, polygon sides select), from
    `DesignD` step 1; in the wizard inline, in the Layout tab in a **Change shape** dialog.
  - `ShapeSettings.vue`: sizes by use and a typed size (tree height slider for skirts), Turn the
    shape, Turn the layout (`FlowAngle.vue`), the irregular polygon's corner table (port
    `CornerTable`); shared by wizard and tab.
  - Placing: a QuiltCanvas `overlay` (`composables/shape-place.ts`, as `epp-cut.ts`) on the Layout
    tab's picture; in the wizard a pointer drag on its SVG preview using the same model snap.
    Previews and the Layout picture fit the shape, centered.
  - The wizard's size step hides columns and rows for a shaped quilt (the shape decides them).
  - Shaped quilt is off (with the reason) for strip quilts and custom sets (FR-010).
- **Search** (spec 067 rule): the toggle, Change shape, Turn the shape, Turn the layout, and the
  two print options get entries.

## R11. Data quilts and spanning blocks

- Data quilt places on hidden spaces are kept with them and left out of the counts. Spanning blocks (spec 057) span whole spaces, so a span the outline crosses is trimmed
  like any space; a span whose first space is hidden is hidden with it.

## R12. Tests and dev tabs

- Port the prototype's tests (shapes, whole blocks, no gaps, tree skirts, borders, other way up)
  to `test/vitest/__tests__/model/shape/`. New: v17 migration and validation, hidden content and
  negative ids, flow on straight sets and on-point (rectangle and shaped), clipping with arcs, pieced
  borders round a hexagon and a 60° diamond, print trim measures.
- Layout gallery: new entries on top (G###): each layout style shaped by a circle and a hexagon,
  a 60° diamond with Turn the shape, both tree skirts, a straight set and an on-point quilt turned
  30° as rectangles. Borders page: every style round a hexagon. Checklist checks for the wizard,
  the Layout tab, hidden blocks, borders and print. The prototype page stays on its branch.
