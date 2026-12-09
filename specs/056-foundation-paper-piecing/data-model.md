# Data model: Foundation Paper Piecing (spec 056)

Format changes for rrq 15 (and rrqbl 6, rrqlib 10, which carry blocks). All new fields are optional;
migrations from 14 are identity. See `contracts/format-v15.md` for the schema delta.

## FPP block

A seam block (`kind: 'seam'`) with `fpp` present.

| Field | Type | Notes |
|---|---|---|
| `fpp` | `FppInfo` | Presence = FPP block. Fixed at creation (no converting). |
| `foundation` | `Foundation` | Sections and sewing order (existing field, extended below). |
| `drawing` | `Drawing` | As any seam block; FPP tools only add `line` segments and never split. |
| `patches` | `Patch[]` | Derived by `applySeamEdit` (stable ids via `remap.ts`). |
| `data` | `DataBlockInfo` | Optional: an FPP data block (day, week, month), as spec 025. |

### FppInfo

| Field | Type | Notes |
|---|---|---|
| `reference` | `FppReference?` | The reference picture; absent when none, or left out on export. |
| `palette` | `ItemId[]?` | The block's color chips (project color ids), in order. |

### FppReference

| Field | Type | Notes |
|---|---|---|
| `image` | `Asset` | The downscaled copy (`width`, `height` its pixels); stored by `sha256` in the image store, embedded on save. |
| `source` | `{ name: string, width: int ≥ 1, height: int ≥ 1 }` | The original file the quilter uploaded. |
| `frame` | `{ x, y, w > 0, h > 0 }` | Where the whole original sits on the block, block-normalized (0…1 across width and height). Set by the canvas handles. |
| `crop` | `{ x, y, w, h }?` | Part of the original used, in source pixels; absent = all of it. |

Rules:
- Re-importing: same `source.name` and pixel size → keep `frame` and `crop`; otherwise warn, keep the
  frame scaled to the new aspect, and record the new `source`.
- Never drawn in quilts or printed.

## Foundation (extended)

```text
Foundation
  sections: Section[]          # section i is letter i (A, B, …); empty sections dropped
Section
  id: Id
  patches: Id[]                # sewing order: number = index + 1
  painted?: Id[]               # in the section, not numbered yet
  needsReview?: boolean        # existing
```

Rules:
- A patch is in at most one section, either numbered or painted.
- Erasing a numbered patch removes it; later ones move down a number.
- "Number painted sections" sets `patches` to a sewing order found for all members and clears
  `painted`.
- Patch ids dropped by a drawing change are removed by `remap.ts`; changed sections get
  `needsReview`.

## DataVariant (extended)

`foundation?: Foundation` on each variant, so an FPP month block's 28- to 30-day drawings have their
own sections, as the main drawing does.

## App settings: `fpp` (not in files)

| Key | Default | Notes |
|---|---|---|
| `view.picture` | `true` | Picture shown. |
| `view.below` | `false` | Picture under the patches. |
| `view.pictureOpacity` | `0.5` | Every step. |
| `view.patchOpacity` | `1` | Colour tab. |
| `snap.nodes/grid/lines/align/hv/angle/edge` | on 14 / off 10 / on 10 / on 8 / on 8 / on 4° / on 8 | `{ on, g }`, g in screen px (degrees for angle). |
| `snap.step`, `snap.gridMode`, `snap.gridIn`, `snap.divisions`, `snap.perSide` | 15°, divisions, 0.5 in, 3 × 3, 4 | gravity rings removed (owner, 2026-12-08) |
| `runOn` | `true` | Drawn lines run on to the next line. |
| `carve` | `{ on: true, tol: 40, purity: 90 }` | |
| `detail` | `{ mode: 'hough', band: 10, tol: 40, simp: 4 }` | |
| `colours` | `{ k: 8, labels: true }` | |

## Editor state (session, `stores/editor.ts`)

- `fppStep`: `'picture' | 'carve' | 'detail' | 'sections'`.
- FPP tools: `'line' | 'vertex' | 'split' | 'delete'` (plus pan).
- Sections picker: section index, number or `null` (⛔ painting), erase; suggestion approach,
  alternative, preview on/off.
- Colour: picked chip or none.
