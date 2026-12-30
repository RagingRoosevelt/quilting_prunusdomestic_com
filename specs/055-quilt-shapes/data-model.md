# Data Model: Quilt Shapes (spec 055)

rrq **v17**. Lengths in project units unless said; `PathCommand` as in `schema/shared.ts`.

## QuiltShape (`quilt.shape`, optional)

| Field | Type | Notes |
|---|---|---|
| `kind` | `'circle' \| 'diamond45' \| 'diamond60' \| 'regular' \| 'irregular' \| 'treeSkirt' \| 'hexSkirt'` | |
| `size` | number > 0 | Size across; a polygon's is the circle through its corners |
| `sides` | integer 3–12 | `regular`, `irregular` only |
| `corners` | `[x, y][]` (3–12), unit coordinates (size 1, middle at 0, 0) | `irregular` only; closes, doesn't cross itself |
| `turned` | boolean, optional | The other way up (Turn the shape): diamonds across, polygons side up (180° / sides), irregular a quarter turn, hexagonal skirt side up; not on `circle`, `treeSkirt` |
| `hole`, `slit` | number > 0 | Skirts only; hole across (a hexagon's across its corners), slit width; defaults 5 in / 1 in, 12.5 cm / 2 cm |
| `tree` | number, optional | Skirts: the tree height the size came from (ft, or m in a metric project), to show the slider where it was |
| `at` | `[x, y]` | The shape's middle in the layout's unturned design coordinates (from the design origin) |
| `off` | `true`, optional | Toggle on Reference overlay: the quilt is a rectangle, the shape kept |

Validation (load): unknown kind, bad numbers, a crossing or open irregular outline, or a hole that
doesn't fit → the shape is dropped (the quilt is a rectangle) with a report (spec 003). `turned`
on a kind without another way up is ignored. Shaped quilt on a layout without columns and rows
(strips, custom set) → kept but treated as `off`, reported.

## Layout `flow` (widened)

`flow?: number` (0–360) joins `straight-set`, `on-point`, `variable-point`, `diamond-point`
(already on `one-patch`, `shaped-blocks`, `baby-blocks` / `variable-blocks`). Not 0 → the layout is
its repeat turned by `flow` and trimmed (`Generated.trim`), edge pieces not made.

## Generated (runtime, `model/layout/slots.ts`)

- `edge`: the finished outline (shape, plus borders grown out; keyhole for skirts).
- `trim`: true for a shaped or turned quilt.
- `center`: the shape's box (no borders); `bounds`: with borders.
- `shape?`: `{ outline, box, perimeter, curved }` for print and stats.
- Spaces the outline crosses: whole `transform`, `outline` clipped to the shape.

## Slot ids

Unchanged grammar (`specs/003-project-format/contracts/slot-ids.md`); in a shaped quilt they count
from the design origin and may be negative, as turned One Patch ids already are (research R2).

## Print prefs (app settings `print`)

| Field | Default | Notes |
|---|---|---|
| `trimDiagram` | true | Quilt diagram with the outline and its measures (shaped quilts) |
| `edgeTemplates` | false | Full-size edge spaces with their trim lines (shaped quilts) |

## Migration 16 → 17

Identity: no quilt has a shape; existing `flow`s unchanged. `public/schemas/rrq.v17.json`,
`formats.json` (rrq 17). Library formats unchanged (libraries hold no quilts).
