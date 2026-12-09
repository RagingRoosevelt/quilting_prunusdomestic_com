# Research: Foundation Paper Piecing (spec 056)

The behaviour to build is prototype I (`prototypes/fpp/i-design.html`, `i-design.js`, with
`fpp-core.js`, `fpp-hyper.js`, `fpp-draw.js`; branch `proto/fpp-sections`, worktree
`../Kits Quilts fpp-proto`), with the owner's changes of 2026-12-04 (spec, Clarifications). Each
decision below says how it lands in the app.

## R1. What an FPP block is in the format

- **Decision**: a seam block (`kind: 'seam'`) with a new optional `fpp` record. Its presence makes
  the block FPP; it holds the reference picture. Sections stay in the existing `foundation` field.
- **Rationale**: an FPP block is drawn, placed, colored, printed and shared as a seam block is. A
  new `kind` would need every `kind === 'seam'` path (placement, derive, colorings, print, library,
  data blocks, thumbnails) duplicated or widened.
- **Alternatives**: a new block kind `fpp` (rejected above); FPP as a flag on the notecard
  (rejected: the reference picture needs a home, and techniques are tags, not types).

## R2. Drawing without splitting

- **Decision**: FPP blocks use the existing `Drawing` (nodes and `line` segments, normalized 0…1).
  The FPP tools never split a segment: a node may lie on another segment's interior ("sits along
  it"), and segments may cross. Patches come from `applySeamEdit` as for any seam block.
- **Rationale**: `model/geometry/arrangement.ts` already splits segments where they cross or where
  an endpoint lies on them, on a copy, and never changes the drawing; dangling pieces are reported
  as `unconnected`. So the no-split model needs no change to patch derivation, and patch ids stay
  stable through `remap.ts` (which also keeps `foundation.sections`).
- **Alternatives**: a separate FPP geometry (the prototype's own graph in inches; rejected: would
  duplicate patches, fills and remapping).
- **Notes**: the prototype's outline lines become the block's own outline (not in the drawing). A
  node "on the outline" is one lying on it; dragging it keeps it on its side (as `constrain`).
  Riders (nodes sitting along a moved line) are worked out from geometry at drag start, as in the
  prototype; nothing about them is stored.

## R3. Where the prototype's logic goes

- **Decision**: framework-free TypeScript in `src/model/fpp/` (lint already forbids Vue/Quasar there),
  ported from the prototype with its tests:
  - `graph.ts`: no-split edits on a `Drawing` (add line with run-on ends and collinear sharing,
    place/move node with riders, split at a point or node, delete node or line, join nodes).
  - `snap.ts`: the seven snap kinds and their order (nodes, grid, two guides meeting, nearest guide
    or picture edge); gravity in screen px passed in as block units.
  - `picture.ts`: the work image from RGBA pixels (box blur, color Sobel), `edgeNear`, Hough
    segments, flood fill, contour, simplify. Takes `{ width, height, data }`; decoding stays in
    `render/`.
  - `carve.ts`, `detail.ts`: carving suggestions (strip walk + edge nudge + dedupe), picture-edge line
    suggestions, fit-to-edge.
  - `sew.ts` (from `fpp-core.js`: joins, checkOrder, findOrder, linesOf, splitBy, joinTree, propose,
    grow) and `hyper.ts` (from `fpp-hyper.js`: mesh, seams, hypergraph, pluck, countOrders,
    analyze), every search with a deadline, as fixed in the prototype.
  - `faces.ts` is not needed: patches come from `applySeamEdit`; the prototype's face finder is
    replaced by the block's derived patches (as polygons via `render/paths.ts`/`flattenLoop`).
- **Rationale**: testable without a browser; the prototype's algorithms are already proven on the
  owner's 79 to 85 patch drawing.

## R4. Sections and sewing numbers in the format

- **Decision**: `foundation.sections[i]` is section letter `i` (A, B, …), `patches` its sewing order
  (number = position + 1). New optional `painted: Id[]`: patches in the section without a number.
  Erasing a numbered patch closes the gap (later numbers move down).
- **Rationale**: keeps the existing field (spec 003 FR-038) and its remapping; gaps had no use (the
  prototype only flagged them), and numbers now appear one at a time (owner, 2026-12-04).
- **Alternatives**: explicit numbers per patch (rejected: gaps, more validation); a section `letter`
  field (rejected: position is enough; empty sections are dropped).
- **Join order**: worked out from the geometry when shown (`joinTree`), not stored. FR-002 asks for
  a field; it waits for the printing rework, which is what will need a chosen join order.

## R5. The reference picture

- **Decision**: `fpp.reference`: `image` (an `Asset`: the downscaled copy, by `sha256` in the
  device image store, embedded in the `.rrq` on save as own fabric images are), `source`
  (`name`, `width`, `height`: the original file), and `frame` (where the whole original sits on the
  block: `x`, `y`, `w`, `h` in block-normalized units), plus optional `crop` (in source pixels).
- **Rationale**: the owner wants position and scale kept against the original upload so a later
  upload of the same file at another resolution lands in the same place (spec FR-006a). Storing the
  original's frame, not the copy's, makes the copy's resolution irrelevant to placement.
- **View settings** (app settings, not the block): picture shown, drawn below the patches, picture
  opacity, patch color opacity (spec 2026-11-28, Colour tab).
- **Alternatives**: storing placement against the copy (rejected: changes when the resolution does).

## R6. Sharing the reference picture

- **Decision**: `.rrqbl` export and adding an FPP block with a picture to My library ask "Include
  the reference picture?" (default: include). Building a pack leaves pictures out unless "Include
  reference pictures" is ticked. A block without its picture keeps `fpp` (it's still FPP) with no
  `reference`.
- **Rationale**: spec User Story 0 item 5, FR-006.

## R7. Format versions

- **Decision**: rrq 15 (block `fpp`; `foundation` sections `painted`; data variants gain an optional
  `foundation`), rrqbl 6, rrqlib 10 (they carry blocks). Migrations are identity (new optional
  fields). Published JSON schemas regenerated; `formats.json`; the library template's
  `tools/common.py` `FORMATS` and our library repos upgraded (CLAUDE.md, Data). Release adds
  `project-v15.rrq`, `demo-v15.rrq` with an FPP block, and the export-import test's extras
  (`withV15`).
- **Rationale**: constitution, Open File Formats; CLAUDE.md format rules.

## R8. Editor layout

- **Decision**: in `BlockEditorPage.vue`, an FPP block's Draw tab shows:
  - on the left rail: Line, Vertex, Split, Delete, then Undo and Redo (already there) and Clear;
  - the canvas: a new `FppCanvas.vue` (on `composables/viewport.ts` for zoom/pan/pinch and
    `render/draw-block.ts` for the block), with the picture, handles, suggestions, guides, node
    markers and labels as overlays;
  - the right sidebar: `FppDrawPanel.vue` with the step picker (Picture, Carve, Detail, Sections)
    and each step's panel; snapping; status.
  The Colour tab adds `FppColorPanel.vue` above the usual coloring; FPP blocks have no 3D Print
  tab. On/off settings are `q-toggle` switches. No zoom buttons (viewport gestures), no edge
  settings, no JSON import or export.
- **Rationale**: spec User Story 1 ("Where controls go"), FR-012.
- **Undo**: every edit goes through `project.change` (Immer history), drags coalesced; the rail's
  Undo/Redo and Ctrl+Z/Ctrl+Shift+Z/Ctrl+Y already work there.

## R9. Colors

- **Decision**: FPP colors are the app's colors: fills in the block's colorings, as any block. "Pick
  colours from the picture" adds the found colors to the project's own colors (named by their
  code) and lists them as the block's chips (`fpp.palette`: color ids, in order). Removing a chip
  takes the color off the block's patches and the chip list (the project color stays until unused,
  as `syncPalettes` prunes). "Fill every patch from the picture" paints each patch with the nearest
  chip color. Patch color opacity is a view setting.
- **FPP data blocks**: the data blocks' Colour tab (spec 025: numerals, variants) plus the picture
  opacity; no FPP palette tools.
- **Rationale**: spec User Story 1a; fills keep working in quilts, print and colorways unchanged.

## R10. New block wizard

- **Decision**: `NewBlockDialog.vue` gains a `SlidePicker` (Standard, FPP) above the shapes; FPP
  makes a seam block with `fpp: {}` and opens the Draw tab on the Picture step. The Data block
  switch stays for both. A block's Details tab has no type switch.

## R11. Settings

- **Decision**: app settings `fpp`: snapping (kinds on/off and gravity, angle step, grid spacing,
  rings), run-on, helper settings (carve colour range and purity, detail helper and its settings,
  colours to pick), view settings (R5). Defaults: the prototype's (nodes 14 px, grid off at 0.5 in,
  lines 10 px, in line 8 px, level or plumb 8 px, angle ±4° in 15° steps, picture edges 8 px; carve
  40 / 90 %; fit band 10 px; outline 40 / 4 px; 8 colours). Edge strength and smoothing are fixed
  (20 %, 1 pass).

## R12. Performance

- **Decision**: main thread, as the prototype, with its guards: carving's minimum sample step and
  sliver skip, cached samples and suggestions per drawing, every section search time-limited
  (1.5 s in Sections, 0.3 s while drawing), sewing-order counts capped. A Web Worker only if
  testing on phones shows stalls.
- **Rationale**: the prototype stays responsive on the owner's 85-patch drawing (FR-013).

## R13. Copies in another shape (FR-007)

- **Decision**: Copy offers the block shapes for FPP blocks; the copy's seams are scaled to the new
  size and clipped to its outline (segments wholly outside go); sections kept where patches
  survive, marked `needsReview`. P2.

## Out of this plan

Printing (User Stories 2 and 3) is to be reworked with the owner; the format keeps what printing
will need (sections, sewing order, painted members). The open questions (ordinary blocks'
splitting, final snapping defaults) are deferred by the owner.
