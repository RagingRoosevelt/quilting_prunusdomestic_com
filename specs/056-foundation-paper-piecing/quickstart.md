# Quickstart: validating FPP blocks

Prerequisites: Docker, make. `make dev` → `localhost:9000/RRQuilts/`. Unit tests: `make test`.

## Automated

- `make test`: `test/vitest/__tests__/model/fpp/*.spec.ts`:
  - graph: no-split add/move/split/delete/join; riders follow; run-on ends; collinear sharing.
  - snap: each kind, order, nearest-only level/plumb.
  - sew/hyper: the prototype's sample blocks (Log Cabin one section; Kaleidoscope two; Tumbling none),
    deadlines on an 85-patch drawing (the owner's export, as a fixture) finish within budget.
  - carve/picture: the triangle-and-rectangle picture: first cuts are the triangle's sides; Hough
    finds the rectangle's sides once each; fit moves a rough line within 0.03 in of the edge.
  - format: v14 → v15 migration; `fpp` validation; round trip through `.rrq`, `.rrqbl`, `.rrqlib`
    with and without the reference picture (`export-import.spec.ts`).
- `make lint`, `make build`.

## By hand (Tests tab checklist entries)

1. New block → type FPP, square 10 in → opens on Draw, Picture. Add a photo (pick a downscale),
   drag the handle and a corner: the picture moves and scales; reload: same place.
2. Carve: three taps on the first suggested cut → three patches ticked one colour.
3. Detail, Fit: a rough line near a picture edge lands on it; its free ends run on to lines.
4. Vertex on a T end: slides along its line; moving the line's end carries it. Split on it: the line
   bends when it's dragged.
5. Sections: Use this suggestion (hypergraph) on a one-section design → A1…An, "One section".
   Paint A and B on a two-section design, Number painted sections → "Join A + B". Hover chip B:
   its patches light up.
6. Colour: Pick colours, Fill every patch → all patches colored, chips show counts; remove one: its
   patches lose it.
7. Export `.rrqbl` with and without the picture; import both; pack build leaves it out.
8. FPP data block (day): numerals on the Colour tab with picture opacity; sections as any FPP block.
9. Upload the same file at 3200 px: same place; a different file: warning, still used.
