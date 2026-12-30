# Tasks: Quilt Shapes (Non-Rectangular Quilts)

**Input**: `specs/055-quilt-shapes/` (spec, plan, research, data-model, contracts, quickstart)

**Prototype to port**: branch `proto/quilt-shapes` (`git show proto/quilt-shapes:<path>`):
`src/dev/shapes/shape.ts`, `placed.ts`, `grow.ts`, `src/components/shapes/*.vue`,
`usePlacement.ts`, `test/vitest/__tests__/dev/shapes.spec.ts`. "Port" = carry the behaviour and its
owner-decision comments over; drop drawn shapes (`custom`, `ShapeEditor.vue`, FR-009 later), the
demo quilts and the measured lattice/window (replaced by research R2).

**Out of scope**: EPP edges (User Story 4), drawn shapes and overlay outlines as shapes (FR-009),
borders on curved shapes, strip quilts and custom sets as shaped quilts (FR-010 later).

**Tests**: required by the constitution for the format and the geometry; Vitest under
`test/vitest/__tests__/model/shape/` unless said.

## Phase 1: Setup

- [X] T001 Create `src/model/shape/index.ts` re-exporting the shape modules, and `test/vitest/__tests__/model/shape/fixtures.ts` with small test quilts (a 6 × 6 straight set of 6 in blocks with 1 in sashing, an on-point set, a 60° One Patch, Baby Blocks, a checkerboard-colored straight set) built with the layout presets

## Phase 2: Foundational (format, shape model, engine)

- [X] T002 Add `QuiltShapeKind`, `QuiltShape` and `quilt.shape`, and `flow` on `straight-set`, `on-point`, `variable-point`/`diamond-point` layouts, in `src/model/schema/quilt.ts` (contracts/format-v17.md)
- [X] T003 Bump `VERSION` to 17 with an identity `migrations[16]` and validate `quilt.shape` on load (drops and reports per contracts/format-v17.md; a shape on a strip or custom-set layout kept as `off`) in `src/model/io.ts`; tests in `test/vitest/__tests__/model/io-v17.spec.ts`
- [X] T004 [P] Regenerate `public/schemas/rrq.v17.json` (`npm run schema`) and set rrq 17 in `public/schemas/formats.json`
- [X] T005 [P] Port the shape geometry to `src/model/shape/shape.ts`: kinds, `outline` (lines and arcs; keyholes as one loop), `regularCorners`, `otherWayUp` on the `turned` flag (names per contracts/ui.md), sizes by use (`SIZES`), `skirtSize`, `treeHeights`, `skirtCutout`, `skirtOutside`, `grownSkirt`, irregular checks (closes, doesn't cross itself), with the prototype's shape, other way up and tree skirt tests in `shape.spec.ts`
- [X] T006 [P] Add `src/model/shape/measure.ts`: box, area, perimeter, `curved` with tests in `measure.spec.ts` (trim measures come with the print, T032)
- [X] T007 [P] Generalize clipping in `src/model/layout/clip.ts`: clip a path by any line keeping arcs as arcs (from `clipOutline`'s rectangle sides), `clipToOutline(space, shape)` (convex spaces by their edge lines, non-convex flattened at 1e-4 of their size, area below 1e-6 of the space = no overlap), with tests in `test/vitest/__tests__/model/layout/clip-outline.spec.ts` (circle over a square, keyhole over a hexagon, a concave irregular polygon)
- [X] T008 Widen `Tiling.clip` to `Bounds | PathCommand[]` in `src/model/layout/engine.ts`: outline clips use `clipToOutline`, spaces keep their whole `transform`
- [X] T009 Add `repeatOf(layout)` to `src/model/layout/presets.ts`: the preset's tiling without its edge pieces (sash border, On-Point/Variable Point/Diamond Point setting pieces and corners), bands with free index ranges and the preset's own id functions, for every layout with columns and rows
- [X] T010 Add `src/model/layout/shaped.ts`: `shapedTiling(layout, shape)` (the repeat turned by `layout.flow`, moved so `shape.at` sits under the shape's middle, band ranges covering the shape's box, clip = the shape outline), `coveredCount` (columns and rows the shape covers, for the wizard), `designId(style, id)` (whether an id is one the repeat can make, negative indices included); `describeSlot` (`src/model/plain.ts`) and `cellOf` (`src/editor/move.ts`) accept negative indices; tests in `shaped.spec.ts`: whole blocks with no gaps on every layout of T001 under a circle, hexagon, 60° diamond and both skirts (port the prototype's whole-blocks and gap tests), ids stable when the shape moves, alternates kept
- [X] T011 Shaped and turned quilts in `generateSlots`/`generateFor` (`src/model/layout/slots.ts`): a shape not `off` → `shapedTiling`, `trim: true`, `center` = the shape's box, `edge` = the outline, `shape` = `{ outline, box, perimeter, curved }`; `flow` not 0 on straight sets and on-point → `flowTiling` of `repeatOf`, trimmed to the rectangle (owner: every quilt); tests in `test/vitest/__tests__/model/layout/flow-sets.spec.ts`
- [X] T012 Keep hidden content in `reconcile`/`applyLayout` (`src/model/layout/slots.ts`): on a shaped quilt, content on a `designIds` id the shape doesn't cover is kept, not `dropped`; data quilt places likewise; tests in `shaped.spec.ts` (move away, save, parse, move back: blocks there)
- [X] T013 [P] Port snap points to `src/model/shape/snap.ts` (every space corner, side middle and space middle, sashing included, never block seams; nearest within a reach in design units; Alt = none) with tests in `snap.spec.ts`
- [X] T014 Shape edits as pure document operations in `src/editor/actions.ts` (or a new `src/editor/shape-ops.ts`): set shape (kind, sides, size, tree), turn the shape, turn the layout, move (`at`), switch on/off; every one through `project.change` with coalesced drags, tests in `test/vitest/__tests__/editor/shape-ops.spec.ts`

**Checkpoint**: rrq 17 loads and saves; shaped and turned quilts generate with whole blocks and no gaps; `make test` passes.

## Phase 3: User Story 1 – Pick a quilt shape (P1)

**Goal**: shapes in the wizard's Layout step and the Layout tab behind the toggle.
**Independent test**: quickstart by-hand 1 to 4 and 9.

- [X] T015 [US1] Draw shaped and turned quilts in `src/render/draw.ts`: clip spaces to the finished outline (true arcs), the outline stroked as the quilt's edge, hidden spaces not drawn; `fitView` fits the finished quilt; `hit.ts` ignores taps outside the outline
- [X] T016 [P] [US1] `src/components/ShapePicker.vue` (port `DesignD` step 1): cards Circle, 45° diamond, 60° diamond, Regular *polygon*, Irregular (*n* sides), Round tree skirt, Hexagonal tree skirt, each this layout cut by the shape (mini canvas fitted to the shape), Polygon sides select with names; emits the picked shape
- [X] T017 [P] [US1] `src/components/ShapeSettings.vue` (port `SizesPanel` and `DesignD` step 2): size chips by use and a typed size (`LengthInput`), Turn the shape button with the current way named (hidden when `otherWayUp` is null), Turn the layout via `FlowAngle.vue`, and for irregular polygons `src/components/CornerTable.vue` (ported); tree skirts handled in T024
- [X] T018 [US1] `src/composables/shape-place.ts`: a QuiltCanvas `overlay` (as `composables/epp-cut.ts`) that drags the layout under the shape with `model/shape/snap.ts` at 8 px (Alt free), marks the snapped point, commits one coalesced `project.change` per drag
- [X] T019 [US1] `src/components/OutlineSection.vue` replacing `TargetSection.vue` in `src/pages/QuiltEditorPage.vue`: `SlidePicker` Shaped quilt | Reference overlay; Reference overlay = today's TargetSection content unchanged; Shaped quilt = the shape's name and size line, ShapeSettings, and a Change shape button opening ShapePicker in a dialog; Shaped quilt off with its reason on strip quilts and custom sets
- [X] T020 [US1] Layout tab in `src/components/LayoutInspector.vue`: Columns and rows hidden on a shaped quilt; Turn the layout (`FlowAngle`) for straight sets and on-point on every quilt; the Layout picture uses the `shape-place` overlay when shaped
- [X] T021 [US1] Wizard in `src/components/QuiltWizard.vue`: the `SlidePicker` in the Layout step where `TargetEditor` is (Reference overlay = TargetEditor as today; Shaped quilt = ShapePicker + ShapeSettings); the preview draws the shaped quilt centered and fitted on the shape, drag on the preview places it with the same snap; the size step hides columns and rows; Create quilt stores `quilt.shape` (with `at`, `cols`/`rows` from `coveredCount`)
- [X] T022 [US1] Stats line under the wizard preview and in the Layout tab (port `StatsLine.vue` into the existing summary): "36 in circle", blocks made whole, binding length (bias when curved)
- [X] T023 [US1] Search entries (spec 067) in `src/composables/search.ts` / `src/model/search.ts`: the toggle, Change shape…, Turn the shape, Turn the layout (where they apply); tests in the search spec

## Phase 4: User Story 5 – Tree skirts (P1)

**Goal**: round and hexagonal tree skirts sized by tree height.
**Independent test**: quickstart by-hand 5 (without borders until Phase 5).

- [X] T024 [US5] Tree skirts in `ShapeSettings.vue`: Tree height slider (3–15 ft by 0.5 with markers every foot, 1–5 m by 0.1 every 0.5 m) in place of the size chips, "a 42 in skirt", stores `size` and `tree`; the caption "A 5 in hole in the middle, a 1 in slit out to the left." in project units
- [X] T025 [US5] Skirt cards start at the tree's size; the hexagonal one side up (`turned`), Turn the shape keeps the slit left; the slit stays left as shown when the layout turns (shape frame), in `ShapePicker.vue` and `src/editor/shape-ops.ts`; tests in `shape.spec.ts`

## Phase 5: User Story 2 – Borders and binding follow the shape (P1)

**Goal**: plain and pieced borders round straight-edged shapes; binding round the outline.
**Independent test**: quickstart by-hand 5 and 6.

- [X] T026 [US2] Port `borderRings` to `src/model/shape/borders.ts` (plain bands mitred at every corner, growing out, innermost first, too wide reported); a hexagonal tree skirt's rings round `skirtOutside`, the finished edge `grownSkirt` with the slit through the bands; tests in `borders.spec.ts` (port the prototype's border tests)
- [X] T027 [US2] Pieced styles round a shape in `src/model/shape/borders.ts` + `src/model/layout/borders.ts`: each side's run built by the existing per-side generator for a straight side of that length in a local frame, cut at each end by the corner's mitre line and mapped onto the side; corner treatments fill the corner wedge (the style's corner piece at 90°, the wedge as one piece of the corner fill otherwise); styles without one just mitre; tests for every `BORDER_STYLE_NAMES` style round a regular hexagon and a 60° diamond (no overlaps, no gaps, outer edge = the grown outline)
- [X] T028 [US2] Borders on shaped quilts in `generateSlots` (`src/model/layout/slots.ts`): one width per border (the first side's), curved shapes none (borders kept in the file, set aside), `edge` = the outermost ring, `bounds` its box
- [X] T029 [US2] Borders tab in `src/components/BordersInspector.vue`: one Width per border on a shaped quilt; curved shapes show "Borders on curved shapes come later" and offer none; "Border *n* is too wide for this shape's corners" when it closes up
- [ ] T030 [US2] Binding length from the finished outline's perimeter, noted as bias binding when curved, wherever binding is listed (`src/model/print/yardage.ts`, the stats line) — Layout tab binding line done (finished edge); the printout yardage already measures the generated edge; its bias note is left for T033

## Phase 6: User Story 3 – Print and count a shaped quilt (P1)

**Goal**: whole-block cutting, a trim diagram and edge cutting templates.
**Independent test**: quickstart by-hand 7.

- [ ] T031 [US3] Print prefs `trimDiagram` (default on) (edge templates: done as the print section `edges`, T033) in `src/model/print/prefs.ts` with their toggles in `src/components/PrintOptions.vue` (shaped quilts only) and search entries
- [ ] T032 [US3] Trim measures in `src/model/shape/measure.ts` (with tests) and the trim diagram in `src/components/PrintPreview.vue`: the quilt diagram with the outline and those measures (radius, corner offsets from the nearest space corner, side lengths, the skirt's hole and slit)
- [X] T033 [US3] Edge cutting templates (owner, 2026-12-30: their own print section `edges` with its checkbox, an assembly guide page right before them; `src/model/print/edges.ts`, tests in `test/vitest/__tests__/print/shaped.spec.ts`) in `src/model/print/pieces.ts` + `PrintPreview.vue`: each space the outline crosses at full size, the whole block with its trim line (the clipped outline) and seam allowance on the cut side, packed across sheets (`pack.ts`)
- [X] T034a [US3] Plain borders round a shape cut as strips (rotary kind `strip`, `Piece.band`); a tree skirt's slit splits a band it crosses (one loop per part, a piece each), the bands mitred at the corner it runs out through (owner, 2026-12-30)
- [ ] T034 [US3] Size line and yardage: "36 in circle" (shape and size) and the outline's length in the print's size line; yardage and cutting count whole covered spaces only (hidden spaces left out), borders and binding round the outline; tests in `test/vitest/__tests__/model/print/shaped.spec.ts`

## Phase 7: Polish

- [ ] T035 [P] Layout gallery entries on top (new G### ids) in `src/dev/variations.ts`: each layout with columns and rows shaped by a circle and a hexagon, a 60° diamond turned, both tree skirts (one with borders), a hexagon with pieced borders, a straight set and an on-point quilt turned 30° as rectangles, each with what it should show
- [ ] T036 [P] Borders dev page (`src/dev/borders.ts`): every style round a regular hexagon too
- [ ] T037 [P] Checklist checks for the quickstart's by-hand steps in `src/dev/checklist.ts` (text, steps, expect)
- [ ] T038 [P] Help topic `src/help/guides/quilt-shapes.md` (house style: no em or en dashes, no clause-joining semicolons) and HelpLinks from the toggle and the print options
- [ ] T039 Export-import round trip with a shaped quilt (borders, hidden blocks, a turned straight set) in `test/vitest/__tests__/formats/export-import.spec.ts` extras (`withV17`)
- [ ] T040 CLAUDE.md: a Quilt shapes section (`model/shape/`, `layout/shaped.ts`, design-origin ids and hidden content, the toggle components); Help › About › Roadmap if it lists spec 055
- [ ] T041 `make check`; manual pass of quickstart.md on desktop and phone; point the owner to the Tests tab (Checklist, Layout gallery, Borders, Print)

## Dependencies

- Phase 2 first: T002 → T003 → T004; T005–T007 and T013 in parallel after T002; T008 after T007;
  T009 → T010 → T011 → T012; T014 after T010–T012.
- US1 (T015–T023) after Phase 2; T016–T018 in parallel, then T019–T021.
- US5 (T024–T025) after T017 and T016.
- US2 (T026–T030) after T011; T029 after T028.
- US3 (T031–T034) after T011 and T026 (binding).
- Polish last; T035–T038 in parallel.

## Parallel examples

- Phase 2: T005, T006, T007, T013 (separate files) together after T002.
- Phase 3: T016, T017, T018 together after T014.
- Phase 7: T035, T036, T037, T038.

## Implementation strategy

MVP: Phases 1–3 (a shaped quilt from the wizard, edited in the Layout tab, drawn and saved). Then
tree skirts (Phase 4), borders and binding (Phase 5), print (Phase 6), polish. Commit per phase on
`feat/055-quilt-shapes` with `make commit`; the owner checks each phase in the Tests tab.
