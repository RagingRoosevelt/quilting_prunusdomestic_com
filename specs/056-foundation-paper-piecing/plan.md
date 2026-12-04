# Implementation Plan: Foundation Paper Piecing (FPP)

**Branch**: `0.11.0` (feature dir `specs/056-foundation-paper-piecing`) | **Date**: 2026-12-04 |
**Spec**: [spec.md](spec.md)

## Summary

FPP becomes a block type: a seam block with an `fpp` record (reference picture, color chips), its
sections in the existing `foundation` field. The FPP editor ports prototype I: the Draw tab works in
steps (Picture, Carve, Detail, Sections) with no-split drawing tools on the rail and everything else
in the right sidebar; the Colour tab picks and fills colors from the picture. The prototype's
algorithms move to framework-free TypeScript in `src/model/fpp/` with their tests. Printing waits
for the owner's rework.

## Technical Context

**Language/Version**: TypeScript (strict), Vue 3 + Quasar (app-vite), Node 24 in Docker for tooling

**Primary Dependencies**: existing only (Quasar, Pinia, Immer, TypeBox); no new runtime dependency

**Storage**: `.rrq` v15 (block `fpp`, foundation `painted`), `.rrqbl` v6, `.rrqlib` v10; reference
pictures in the IndexedDB image store, embedded on save; FPP settings in app settings

**Testing**: Vitest (model), Playwright-style manual checks via the Tests tab checklist

**Target Platform**: browsers, offline PWA; phones (touch, pinch, long press)

**Project Type**: single-page web app

**Performance Goals**: drawing and snapping at pointer rate on 100-patch blocks; suggestions within
0.5 s; every section search time-limited (1.5 s Sections, 0.3 s while drawing)

**Constraints**: offline, no network; files untrusted (validate `fpp`, sections, references); model
code framework-free

**Scale/Scope**: blocks up to ~100 patches; pictures up to 3200 px kept (512 px work image)

## Constitution Check

| Principle | Status |
|---|---|
| I Static & Serverless | ✅ client-only |
| II Offline-First | ✅ no network; picture decoding local |
| III Open File Formats | ✅ rrq 15 / rrqbl 6 / rrqlib 10 with migrations, validation, schemas, fixtures at release |
| IV User Owns Their Data | ✅ reference embedded in `.rrq`; asked on `.rrqbl`/library; packs exclude by default |
| V Simplicity | ✅ reuses seam blocks, `applySeamEdit`, colorings, viewport; no new dependencies |
| VI Respect Content Licenses | ✅ FPP blocks carry author/license as any block; copies credit |

Post-design re-check: unchanged (data model adds optional fields only; no new abstractions beyond
the `model/fpp/` modules, each used by the editor and tests).

## Project Structure

### Documentation (this feature)

```text
specs/056-foundation-paper-piecing/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/format-v15.md, contracts/editor-ui.md
└── tasks.md            # /speckit-tasks
```

### Source Code

```text
src/model/schema/block.ts         # FppInfo, FppReference, foundation painted, variant foundation
src/model/io.ts                   # VERSION 15, migration, fpp validation
src/model/block-file.ts           # rrqbl 6, reference choice
src/model/library-file.ts         # rrqlib 10, packs drop references by default
src/model/fpp/                    # graph, snap, picture, carve, detail, sew, hyper (+ index)
src/editor/block-ops.ts           # newBlock(fpp), copy in another shape
src/stores/editor.ts              # fppStep, FPP tools, section picker, colour pick
src/settings/                     # fpp settings + defaults
src/render/fpp-picture.ts         # decode the reference, work image cache
src/components/NewBlockDialog.vue # Standard/FPP switch
src/components/FppCanvas.vue      # canvas: picture, handles, tools, overlays
src/components/FppDrawPanel.vue   # sidebar: steps, helpers, snapping, sections, status
src/components/FppColorPanel.vue  # Colour tab panel
src/pages/BlockEditorPage.vue     # tabs, rail tools, panels for FPP blocks
src/dev/checklist.ts              # manual checks
test/vitest/__tests__/model/fpp/  # ported prototype tests
~/Code/rrquilts-library-template  # FORMATS, validate (rrqlib 10, rrqbl 6)
```

**Structure Decision**: the app's existing layout; FPP logic in `src/model/fpp/`, UI in three new
components wired into the block editor.

## Phases (for tasks)

1. Format: schema, migration, validation, schemas, block file, library, settings.
2. Model: port and test the prototype's modules.
3. Wizard and block ops: type switch, FPP block creation, copy in another shape.
4. Draw tab: canvas, rail tools, Picture step (handles), Carve, Detail, snapping, status.
5. Sections step: suggestions, pickers, painting, checks, highlights.
6. Colour tab, FPP data blocks.
7. Sharing: reference questions on `.rrqbl`, library, packs; library template and repos.
8. Checklist, help topic, changelog at release.

## Complexity Tracking

None.
