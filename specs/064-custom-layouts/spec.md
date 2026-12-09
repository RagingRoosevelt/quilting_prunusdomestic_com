# Feature Specification: Custom Quilt Layouts

**Feature Branch**: `TBD` (a future release, not yet picked)

**Created**: 2026-12-08

**Status**: Draft (requirement only; not designed or implemented).

**Input**: Owner, 2026-12-08: "let's add a requirement for custom quilt layouts. this would allow
the user to set up positions for blocks to go and draw sashing between those block locations.
other quilt software might call this "layout library quilt"".

Related: spec 001 FR-026 (Custom Set: a blank center with free placement), FR-027 (a library of
ready-made layouts), FR-028 (a straight-line block turned into a Custom Set layout), US10
scenario 5; spec 016 (layout engine, slot ids), spec 057 (spanning blocks), spec 063 (pieced
sashing), spec 007 (block drawing: seam lines, snapping), spec 011 (libraries).

## Idea

A quilt layout the quilter draws: block spaces of any size placed where they like on the quilt
top, and sashing drawn between them. Saved layouts go into a library to start new quilts from,
as the ready-made layouts spec 001 FR-027 asks for.

## Requirements (to be refined with `/speckit-clarify`)

- **FR-001**: A **Custom** layout style: the quilter sets the quilt size, then places **block
  spaces** (rectangles of any size at first; position and size on a snap grid, typed or dragged).
- **FR-002**: **Sashing** is drawn between block spaces: strips and cornerstones of a set width
  filling the gaps, drawn by hand or filled in automatically around the spaces; spec 063's pieced
  sashing applies to them.
- **FR-003**: Block spaces take blocks, plain fills and colorings as any layout's spaces; their
  ids stay stable when spaces are moved or resized, so placed blocks stay put.
- **FR-004**: **Layout library**: a custom layout can be saved to My library (and shared in packs)
  and a new quilt started from it; built-in layouts include a few medallion and sampler settings.
- **FR-005**: A block drawn of straight horizontal and vertical lines can become a custom layout,
  each of its patches a block space (spec 001 FR-028).
- **FR-006**: Borders, the sash border, printing (rotary cutting, templates, yardage) and colorways
  work on custom layouts as on the others.
- **FR-007**: Files: a new format version (rrq, rrqlib) with migrations.

## Open questions

- Only rectangles, or other block space shapes too (on-point squares, triangles)?
- Must the spaces and sashing fill the quilt exactly, or may gaps be left as background?
- Resizing the quilt: spaces keep their size or scale with it (spec 001 FR-026 asks for both)?
