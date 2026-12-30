# Implementation Plan: Quilt Shapes (Non-Rectangular Quilts)

**Branch**: `feat/055-quilt-shapes` (target 0.12.0) | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md)

## Summary

A quilt can have a shape (circle, diamonds, regular and irregular polygons, tree skirts) that
cuts its layout: every space the shape touches is made whole and the quilt is trimmed along the
outline, with borders and binding round it. The shape interface takes the reference overlay's
place in the new quilt wizard and the Layout tab, behind a Shaped quilt / Reference overlay toggle.
Technically: a `quilt.shape` in rrq v17; layouts with columns and rows generate their **repeat**
over the shape with ids counted from a design origin, so blocks stay with the layout and covered
ones are kept hidden; `Tiling.clip` takes an outline; straight sets and on-point gain a flow angle;
borders (plain and pieced) follow straight-edged shapes; print adds a trim diagram and edge
cutting templates. The prototype's geometry moves to `src/model/shape/` with its tests.

## Technical Context

**Language/Version**: TypeScript (strict), Vue 3 + Quasar (app-vite), Node 24 in Docker for tooling

**Primary Dependencies**: existing only (Quasar, Pinia, Immer, TypeBox); no new runtime dependency

**Storage**: `.rrq` v17 (`quilt.shape`, `flow` on straight sets and on-point); print prefs in app
settings; other formats unchanged

**Testing**: Vitest (model: shapes, clipping, generation, borders, measures, io); manual checks in
the Tests tab checklist; Layout gallery and Borders dev pages

**Target Platform**: browsers, offline PWA; phones (touch drag to place)

**Project Type**: single-page web app

**Performance Goals**: dragging the layout under a shape redraws at pointer rate for quilts of
~400 spaces; shape cards (7 pictures) build within 0.5 s

**Constraints**: offline; files untrusted (validate `quilt.shape`); model code framework-free;
slot id grammar unchanged

**Scale/Scope**: shapes up to ~100 in across with 2 in blocks (~2 500 spaces covered)

## Constitution Check

| Principle | Status |
|---|---|
| I Static & Serverless | ✅ client-only |
| II Offline-First | ✅ no network |
| III Open File Formats | ✅ rrq 17 with migration, validation, schema, fixtures at release |
| IV User Owns Their Data | ✅ the shape and hidden blocks are saved in the `.rrq`; nothing lost on a move |
| V Simplicity | ✅ reuses the layout engine's clip and trim path, `FlowAngle`, `SlidePicker`, QuiltCanvas overlays, the print templates; no new dependencies |
| VI Respect Content Licenses | ✅ no new shared content |

Post-design re-check: unchanged. The one new abstraction (a layout's repeat with design-origin
ids, research R2) replaces the prototype's window and is used by every shaped quilt.

## Project Structure

### Documentation (this feature)

```text
specs/055-quilt-shapes/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/format-v17.md, contracts/ui.md
└── tasks.md            # /speckit-tasks
```

### Source Code

```text
src/model/schema/quilt.ts          # QuiltShape, quilt.shape, flow on straight-set / on-point styles
src/model/io.ts                    # VERSION 17, identity migration, shape validation
src/model/shape/                   # shape.ts (kinds, outline, other way up, sizes, skirts),
                                   # measure.ts (box, area, perimeter, trim measures),
                                   # snap.ts (snap points), borders.ts (rings, pieced runs)
src/model/layout/presets.ts        # repeatOf(layout), flow for horizontal / onPoint / variablePoint
src/model/layout/engine.ts         # Tiling.clip: Bounds | PathCommand[]
src/model/layout/clip.ts           # clip a path by any line (arcs kept), clip to an outline
src/model/layout/shaped.ts         # shapedTiling, rebase, hidden ids
src/model/layout/slots.ts          # generateSlots/generateFor/reconcile for shaped quilts
src/model/layout/borders.ts        # borders round a shape (calls model/shape/borders.ts)
src/model/print/prefs.ts           # trimDiagram, edgeTemplates
src/model/print/pieces.ts          # edge templates (trim line over the whole space)
src/render/draw.ts                 # clip to the finished outline, outline stroke
src/components/OutlineSection.vue  # was TargetSection: the toggle, overlay or shape settings
src/components/ShapePicker.vue     # shape cards (wizard inline, Change shape dialog)
src/components/ShapeSettings.vue   # size, tree height, Turn the shape, Turn the layout, corners
src/components/CornerTable.vue     # irregular polygon sides and corners (ported)
src/composables/shape-place.ts     # drag-to-place overlay with snap (QuiltCanvas), wizard drag
src/components/QuiltWizard.vue     # toggle in the Layout step, preview, size step
src/components/LayoutInspector.vue # flow for straight sets and on-point; rows/cols hidden when shaped
src/components/BordersInspector.vue # one width per border on a shaped quilt, curved: none
src/components/PrintOptions.vue, PrintPreview.vue  # trim diagram, edge templates, size line
src/composables/search.ts, model/search.ts         # search entries
src/dev/variations.ts, dev/borders.ts, dev/checklist.ts   # gallery, Borders page, checks
test/vitest/__tests__/model/shape/ # ported prototype tests + new
```

**Structure Decision**: the app's existing layout; shape geometry in `src/model/shape/`, the
engine changes in `src/model/layout/`, three new components (picker, settings, section) shared by
the wizard and the Layout tab.

## Phases (for tasks)

1. Format: schema, v17 migration, validation, published schema, export-import extras.
2. Shape model: port and test `shape.ts` (minus drawn shapes), measures, snap points.
3. Engine: outline clip, `repeatOf`, `shapedTiling`, design-origin ids, `rebase`, hidden content
   in `reconcile`, `Generated.edge`/`trim`/`shape`; flow on straight sets and on-point (rectangles
   too).
4. Drawing and the Layout tab: draw clipped to the outline; `OutlineSection` toggle, shape
   settings, Change shape dialog, drag-to-place overlay; flow control; rows/cols hidden.
5. Wizard: toggle and shape in the Layout step, centered preview, drag on the preview, size step.
6. Borders and binding: plain rings, pieced runs and corner wedges, skirt outside, Borders tab.
7. Print: trim diagram, edge cutting templates, size line, yardage check.
8. Search entries, Layout gallery and Borders dev entries, checklist, help topic.

## Complexity Tracking

None.
