# Tasks: Foundation Paper Piecing (FPP)

**Input**: `specs/056-foundation-paper-piecing/` (spec, plan, research, data-model, contracts, quickstart)

**Prototype to port**: `prototypes/fpp/i-design.js` (+ `fpp-core.js`, `fpp-hyper.js`, `fpp-draw.js`) on
branch `proto/fpp-sections` (worktree `../Kits Quilts fpp-proto`). Where a task says "port", carry the
behaviour and its comments over to TypeScript, block-normalized coordinates in (×size for inches).

**Out of scope this round**: printing (User Stories 2, 3); the deferred questions (ordinary blocks'
splitting, final snapping defaults).

**Tests**: the quickstart's automated checks are part of each model task (Vitest under
`test/vitest/__tests__/model/fpp/`).

## Phase 1: Setup

- [X] T001 Create `src/model/fpp/index.ts` re-exporting the FPP model modules, and `test/vitest/__tests__/model/fpp/` with a `fixtures.ts` of the prototype's sample blocks (Log Cabin, Flying Geese, Sawtooth, Kaleidoscope, Square in a Square, Tumbling) and the owner's 85-patch drawing (from `fpp-block(1).json`, lines only, no picture) as block-normalized drawings

## Phase 2: Foundational (format, settings, model)

- [X] T002 Add `FppFrame`, `FppReference`, `FppInfo` and `fpp` on blocks, `painted` on foundation sections, `foundation` on `DataVariant` in `src/model/schema/block.ts` (contracts/format-v15.md)
- [X] T003 Bump `VERSION` to 15 with an identity `migrations[14]` and validate `fpp` (only on seam blocks; section members exist and appear once; palette ids are project colors), reporting what was dropped, in `src/model/io.ts`; tests in `test/vitest/__tests__/model/io-v15.spec.ts`
- [X] T004 [P] Bump `BLOCK_VERSION` to 6 in `src/model/block-file.ts` and `LIBRARY_VERSION` to 10 in `src/model/schema/library.ts` with identity migrations; update `public/schemas/formats.json`; regenerate `public/schemas/rrq.v15.json` (`npm run schema`)
- [X] T005 Keep `foundation.sections[].painted` in step with patch edits in `src/model/blocks/remap.ts` (dropped ids removed, changed sections `needsReview`), with a test
- [X] T006 [P] Add the `fpp` app settings (view, snap, runOn, carve, detail, colours; data-model.md defaults) with validation in `src/settings/settings.ts`
- [X] T007 [P] Port the no-split drawing operations to `src/model/fpp/graph.ts` on a `Drawing` (add line with run-on ends and collinear sharing, place node, move node with riders and outline sliding, split at a point or at a node, delete node or line, join nodes, loose ends, hosts) with tests in `test/vitest/__tests__/model/fpp/graph.spec.ts`
- [X] T008 [P] Port snapping to `src/model/fpp/snap.ts` (nodes and crossings, grid, lines, in line, nearest level/plumb, angle steps, picture edge via a callback; order; result with guides) with tests in `snap.spec.ts`
- [X] T009 [P] Port `fpp-core.js` sewing rules to `src/model/fpp/sew.ts` (index, joins, checkOrder, findOrder with deadline, linesOf, splitBy, joinTree, joinLeaves, tidy, propose with deadline and `gaveUp`, grow, labels, joinText) with the prototype's block tests in `sew.spec.ts`
- [X] T010 [P] Port `fpp-hyper.js` to `src/model/fpp/hyper.ts` (mesh, seams, hypergraph, leaves, pluck, countOrders with budget, ordersText, analyze, sectionsFrom) with tests in `hyper.spec.ts`, including the 85-patch fixture finishing within budget
- [X] T011 [P] Port picture analysis to `src/model/fpp/picture.ts` (work image from RGBA: box blur, color Sobel; edgeNear; Hough segments fitted to their runs; flood; contour; simplify) with a synthetic triangle-and-rectangle image in `picture.spec.ts`
- [X] T012 [P] Port carving and detail helpers to `src/model/fpp/carve.ts` and `src/model/fpp/detail.ts` (samples with minimum step and sliver skip, carveFace, refine onto edges, dedupe by direction and place, chordAt, clipHalf; Hough line suggestions run on and deduped; fitToEdge; outline area) with tests in `carve.spec.ts`, `detail.spec.ts`
- [X] T013 Add `src/model/fpp/sections.ts`: foundation ↔ picker state (place a number with closing gaps, paint, erase, number painted sections via findOrder, sections for checking, suggestion → foundation) with tests in `sections.spec.ts`

**Checkpoint**: format v15 loads and saves; all FPP model tests pass (`make test`).

## Phase 3: User Story 0 – Make an FPP block over a reference picture (P1)

**Goal**: a quilter makes an FPP block in the wizard and places a reference picture on it.
**Independent test**: quickstart by-hand 1 and 9.

- [X] T014 [US0] Add the Standard/FPP `SlidePicker` above the shape picker in `src/components/NewBlockDialog.vue`; FPP makes a seam block with `fpp: {}` via `newBlock` in `src/editor/block-ops.ts` and opens the Draw tab on the Picture step
- [X] T015 [US0] Hide the 3D Print tab for FPP blocks and route the Draw and Color tabs to the FPP panels in `src/pages/BlockEditorPage.vue`
- [X] T016 [US0] Add `fppStep`, FPP tools, section picker and colour pick to `src/stores/editor.ts`
- [X] T017 [US0] Add `src/render/fpp-picture.ts`: decode the block's reference image from the image store, keep an RGBA work image per sha256, invalidate on change
- [X] T018 [US0] Picture step in `src/components/FppDrawPanel.vue`: add or replace a picture (downscale choice with preview, stored in the image store, `source` and `frame` kept against the original; same name and pixel size keeps the frame, otherwise a warning), Show picture and Picture below switches, Picture opacity in every step
- [X] T019 [US0] `src/components/FppCanvas.vue` on `composables/viewport.ts` and `render/draw-block.ts`: draw the block with the picture above or below at its opacity; in the Picture step a drag handle moves the picture and corner handles scale it (aspect kept), committing `fpp.reference.frame` through `project.change` (one undo step per drag)

## Phase 4: User Story 1 – Draw in steps (P1)

**Goal**: Carve, Detail and drawing tools as prototype I.
**Independent test**: quickstart by-hand 2 to 4.

- [X] T020 [US1] Rail tools for FPP blocks in `src/pages/BlockEditorPage.vue`: Line, Vertex, Split, Delete, Clear after Undo/Redo; keys L, V, S, D, H; Escape cancels a drag
- [X] T021 [US1] Line, Vertex, Split and Delete gestures in `src/components/FppCanvas.vue` using `model/fpp/graph.ts` and `snap.ts` (gravity from screen px; run-on preview; riders while dragging; outline sliding; drop-on-node joins), every change through `applySeamEdit` and `project.change`
- [X] T022 [US1] Canvas overlays in `src/components/FppCanvas.vue`: node markers by kind, snap guides and marker, gravity rings, the readout (snap kind, length, angle)
- [X] T023 [US1] Snapping panel (switch and gravity slider per kind with px and inches, angle step, grid spacing, rings switch, values line, reset) and Run lines on switch in `src/components/FppDrawPanel.vue`
- [X] T024 [US1] Carve step: suggestions from `model/fpp/carve.ts` cached per drawing, drawn numbered and dashed, hover shows the piece, tap on the canvas or the sidebar entry adds, Suggest cuts switch, Add the biggest, colour range and purity sliders, ticks on one-colour patches, in `FppDrawPanel.vue` and `FppCanvas.vue`
- [X] T025 [US1] Detail step: helper list (picture-edge lines tapped to add, fit each drawn line, outline a colour area, none) with their settings, in `FppDrawPanel.vue` and `FppCanvas.vue`
- [X] T026 [US1] Status in every step: patches, lines, loose ends; one section (orders) or needs sections and why; crossings and Y junctions (cached per drawing) in `FppDrawPanel.vue`

## Phase 5: User Story 1 – Sections step (P1)

**Goal**: sections and sewing numbers suggested, placed, painted and checked.
**Independent test**: quickstart by-hand 5.

- [X] T027 [US1] Suggestion: approach list (hypergraph default, straight cuts, grow), Another, Show suggestion preview (on when the approach changes or Another), Use this suggestion (works out the current one), no-suggestion messages with Switch to Grow sections, in `FppDrawPanel.vue` using `model/fpp/sections.ts`
- [X] T028 [US1] Section and number chips (⛔ first; a number shows once its predecessor is placed; picking a section picks its lowest unused number), 🖌 paint switch by the heading, Erase labels switch, Clear labels, Number painted sections, in `FppDrawPanel.vue`
- [X] T029 [US1] Tap to place a number and move on; drag to paint or erase; hover or long press a section chip lights its patches; hover a number chip lights that patch, in `FppCanvas.vue`
- [X] T030 [US1] Labels sized for the screen and fitted to their patch; section tints; red outlines for a patch that can't be sewn on next or a painted section no order sews; status per section and the join text, in `FppCanvas.vue` and `FppDrawPanel.vue`

## Phase 6: User Story 1a – Colour (P1)

**Independent test**: quickstart by-hand 6 and 8.

- [X] T031 [US1a] `src/components/FppColorPanel.vue` in the Color tab for FPP blocks: colours to pick, Pick colours from the picture (adds project colors named by code, sets `fpp.palette`), Fill every patch from the picture, Add a colour, chips (swatch, code over patch count, × remove clears its patches), ⛔ clear, Section labels switch, Patch colour opacity, status with patch count and finished area per color
- [X] T032 [US1a] Patches show no colors in the Draw tab's steps (white; section tints in Sections) in `FppCanvas.vue`
- [X] T033 [US1a] FPP data blocks: the data blocks' Color tab plus Picture opacity, no FPP palette tools; variant drawings edited with the FPP tools and their own `foundation`, in `BlockEditorPage.vue` and `FppDrawPanel.vue`

## Phase 7: User Story 0 – Sharing and copies (P1/P2)

- [X] T034 [US0] `.rrqbl` export and Add to My library ask "Include the reference picture?" (default include) in the export/library flows (`src/model/block-file.ts`, `src/model/library.ts`, their dialogs)
- [X] T035 [US0] Pack build leaves `fpp.reference` out unless "Include reference pictures" is ticked in `src/model/library-file.ts` `packDoc` and its dialog
- [X] T036 [US0] Reference pictures embedded on save and absorbed on open as own fabric images are, in `src/storage/fabric-files.ts` (or its block-image counterpart)
- [X] T037 [P] [US0] Copy an FPP block in another shape: seams scaled and clipped to the new outline, sections kept where patches survive and marked for review, in `src/editor/block-ops.ts` and the copy dialog
- [X] T038 [P] Library template: rrqlib 10 and rrqbl 6 in `~/Code/rrquilts-library-template/tools/common.py` `FORMATS`, `validate.py` accepts `fpp`; upgrade `libraries/<maker>` and `~/Code/rrquilts-fractal-blocks` with `tools/upgrade.py` (commits there, not pushed). Done: template branch `rrqlib-10` (merge at release, as `rrqlib-9`); the repos are upgraded at release, when the published formats change

## Phase 8: Polish

- [X] T039 [P] Add checks for the quickstart's by-hand steps to `src/dev/checklist.ts` (given-when-then, steps, expect)
- [X] T040 [P] Help topic `src/help/guides/fpp-blocks.md` (house style: no em or en dashes, no clause-joining semicolons) and HelpLink targets for the FPP tabs
- [X] T041 Export-import round trip with an FPP block (with and without reference) in `test/vitest/__tests__/formats/export-import.spec.ts` extras
- [ ] T042 `make check`; manual pass of quickstart.md on desktop and phone; point the owner to the Tests tab

## Dependencies

- Phase 2 before everything else (T002–T004 before T005; T007–T013 independent of each other).
- US0 (T014–T019) before US1 (T020–T030): the canvas and panels come from T015–T019.
- US1a (T031–T033) after T015 and T013.
- Sharing (T034–T036) after T002–T004; T037 after T007; T038 any time after T004.
- Polish last.

## Parallel examples

- Phase 2: T007, T008, T009, T010, T011, T012 (separate files) together after T002.
- Phase 7: T037 and T038 beside T034–T036.

## Implementation strategy

MVP: Phases 1–4 (an FPP block, picture, drawing with carve and detail). Then Sections (Phase 5),
Colour (Phase 6), sharing (Phase 7). Commit per task group on `0.11.0` with `make commit`.
