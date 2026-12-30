# Quickstart: checking quilt shapes (spec 055)

Prerequisites: Docker, make. `make dev` → localhost:9000. Format and data: [data-model.md](data-model.md),
[contracts/format-v17.md](contracts/format-v17.md); interface: [contracts/ui.md](contracts/ui.md).

## Automated

- `make test`: `test/vitest/__tests__/model/shape/*.spec.ts` (shapes, whole blocks with no gaps on
  every layout with columns and rows, tree skirts, other way up, clipping with arcs, hidden content
  and `rebase`, borders round shapes, trim measures), `io-v17.spec.ts` (migration, validation
  drops), `formats/export-import.spec.ts` (`withV17`).
- `make lint`, `make check` before merge.

## By hand (Tests tab › Checklist has these as checks)

1. **Round topper** (SC-001, under 2 minutes): New quilt › Blocks › Horizontal › Shaped quilt ›
   Circle › Table topper. The preview shows the circle with whole blocks trimmed round it, no gaps;
   drag the preview: the layout slides and snaps near corners and space middles; Alt drag places
   freely. Create: the Layout tab shows Shaped quilt with "36 in circle".
2. **Turn**: Layout tab › Turn the layout 30°: the circle stays put, the layout turns under it.
   Change shape › 60° diamond › Turn the shape: long way across, and back.
3. **Hidden blocks**: set blocks across the circle, drag the layout so some leave it, save, reopen,
   drag back: they're there. Undo puts the shape back.
4. **Reference overlay and back**: switch the toggle: a rectangle with the overlay settings; switch
   back: the circle as it was.
5. **Tree skirt**: Shaped quilt › Hexagonal tree skirt, tree 7 ft → 42 in, side up, hole and slit
   left; Turn the shape: point up, slit still left. Borders tab › two 2 in borders: round the
   outside, the slit through them. Round tree skirt: no borders offered.
6. **Pieced borders**: a regular hexagon with Corner blocks and with Points out: each side and
   corner follows the hexagon.
7. **Print**: Print tab › Trim diagram on: the circle's radius from its middle; Edge cutting
   templates on: each edge block full size with its trim line; cutting counts whole blocks; the
   size line reads "36 in circle", binding with its length (bias).
8. **Rectangles turn too**: a straight set and an on-point quilt, Turn the layout 30°: trimmed to
   the rectangle, binding round it.
9. **Strip quilt**: Shaped quilt is off with its reason.
10. **Offline**: `make serve`, load once, go offline, reload, open the demo, make a shaped quilt,
    save.

Dev tabs (point the owner to them): Layout gallery (new G### entries on top), Borders (every style
round a hexagon), Print.
