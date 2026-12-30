# Spec 055 quilt shapes: where we are (2026-12-30)

Branch `feat/055-quilt-shapes`. The plan is `tasks.md`, the decisions `spec.md` (Clarifications and
Decisions from the prototype). This page is the handoff between sessions and computers.

## Done

- **MVP (T001–T025)**: rrq v17 `quilt.shape`, shapes cut on layouts with columns and rows (whole
  blocks trimmed straight), the Shaped quilt / Reference overlay switch in the new quilt wizard's
  Layout step and the Layout tab, Change shape dialog, placing by dragging the picture (snap 8 px,
  Alt free), Turn the layout, Turn the shape, hidden blocks kept.
- **Borders round shapes (T026–T029)**: plain and pieced styles round straight outlines and the
  hexagonal tree skirt (the slit runs out through them), one width per border, binding round the
  finished edge. Curved shapes take none for now.
- **Print (T033, T034a)**: edge cutting templates as their own print section (`edges`, checkbox
  "Edge cutting templates (with an assembly guide)", shaped quilts only), an assembly guide page
  first; plain border bands cut as strips (rotary kind `strip`); the quilt picture clips blocks to
  the shape and borders to the finished edge.

## Owner decisions this round (2026-12-30)

- Long horizontal and Long vertical butt at every corner, inward ones and the side points too;
  where both sides lean alike the side reaching the corner going clockwise runs through.
- Edge cutting templates: own section and checkbox, an assembly guide page right before them.
- A shaped quilt's plain border pieces print as strip cutting instructions, as on other quilts.
- The editor's shape placing snaps as the wizard's does (it hadn't: fixed).
- The wizard leaves out the Sashing step for layouts without sashing; the outline switch shows
  Reference overlay on layouts that can't be shaped.

## Chosen without asking (check with the owner)

- Pieced border counts on a shape: the border's count on each side when all sides are equal,
  else fitted to each side's length.
- A side-up hexagonal tree skirt's bands are mitred at the corner the slit runs out through (no
  sliver past the slit).
- Edge templates: drawn in the block's own frame (its design upright), the whole block with its
  seams, the cut line bold, the finished edge dashed, the trimmed part shaded; blocks share a
  template only when trimmed alike as they sit (no matching by turns). The section is on by
  default for new settings (saved print settings keep what they had: tick it there).

## Left

- T030 (bias binding note on curved shapes), T031 + T032 (trim diagram and its measures), T034
  (size line "36 in circle" with the outline's length, yardage check).
- Phase 7 (T035–T041): gallery entries, Borders dev page round a hexagon, checklist checks, help
  topic, export-import `withV17`, CLAUDE.md Quilt shapes section, `make check` and a manual pass.
- Pieced border triangles at 60° (Points in round a hexagon) print as templates; a 60° ruler cut
  could come later.
- The Change shape dialog's card is taller than its content.
- The owner's test file (a hexagonal tree skirt, side up, 3 borders) opens with "Library updates
  available" for Hexagon Web I and Wonder of Egypt (both rev 1, other versions): not looked into.
- `perf.spec.ts` "parses a large project quickly" fails now and then in the full suite (passes on
  its own).

## Resume

`make dev`, open a shaped quilt (Shaped Blocks, hexagonal tree skirt, borders), Print tab: the
quilt picture, the cutting chart's Border strip lines, Edge cutting: assembly guide and the
templates after it.
