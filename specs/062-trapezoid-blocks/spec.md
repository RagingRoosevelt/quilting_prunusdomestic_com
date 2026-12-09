# Feature Specification: Isosceles Trapezoid Blocks

**Feature Branch**: `TBD` (a future release, not yet picked)

**Created**: 2026-12-08

**Status**: Draft (requirement only; not designed or implemented).

**Input**: Owner, 2026-12-08: "let's add a requirement for an isosoceles trapezoid to the shaped
block layout and also add that shape to what counts as a pixel layout".

Related: spec 026 (shaped blocks: `triangle`, `diamond60`, `hexagon`; Shaped Blocks layout; block
`shape`, triangle snap grid, flow angle), spec 001 FR-060a (shaped placement and rotation steps),
spec 061 (coloring pixel-like patch layouts from a picture: the trapezoid grid counts as one).

## Requirements (to be refined with `/speckit-clarify`)

- **FR-001**: A new block shape, an **isosceles trapezoid**, beside triangle, diamond and hexagon
  (spec 026 FR-001): a block can be made in it, drawn in the block editor on its outline with a
  snap grid fitting it, and listed under the shape filters.
- **FR-002**: The **Shaped Blocks** layout offers the trapezoid: its spaces tessellate (rows of
  trapezoids alternating up and down), take trapezoid blocks and plain fills, and follow the flow
  angle as the other shapes do.
- **FR-003**: Placement and rotation in the trapezoid's own steps (180°, and mirrored rows), stored
  as spec 026 FR-003 stores rotations.
- **FR-004**: Starter trapezoid blocks in the built-in library (a few, filed by block type as the
  other shaped starters).
- **FR-005**: The patch layout (One Patch style) of trapezoids counts as a pixel-like layout for
  spec 061 (color from a picture).
- **FR-006**: Files: a new format version with migrations (the shape value, the layout's option).

## Open questions

- Which trapezoid: the half-hexagon (60° angles, long side twice the short, three triangles; it
  tiles with triangles and hexagons and snaps to the triangle grid), or any isosceles trapezoid with
  its angle and side ratio set by the quilter?
- Mixed with other shapes (trapezoids and triangles together, spec 026 FR-029d) now or later?
