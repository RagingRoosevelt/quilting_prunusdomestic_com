# Feature Specification: Pieced Sashing

**Feature Branch**: `TBD` (a future release, not yet picked)

**Created**: 2026-12-08

**Status**: Draft (requirement only; not designed or implemented).

**Input**: Owner, 2026-12-08: "let's add a requirement for pieced sashing".

Related: spec 006 (sashing, sash border, cornerstones), spec 016 (layout engine: sashing pieces in
the repeating cell, diagonal sashing on point), spec 018 (pieced borders: strip patterns in
`borders.ts`, `patternBands` shared with strip layouts), spec 064 (custom layouts: drawn sashing).

## Requirements (to be refined with `/speckit-clarify`)

- **FR-001**: Sashing strips can be **pieced** instead of plain: a strip pattern along each sash
  (the pieced borders' styles, such as Flying Geese, Piano Keys, Checkerboard, Sawtooth, at
  least), repeating along its length and fitted to the block size.
- **FR-002**: Sashing can also hold **blocks**: each sash a row of small blocks (or one long
  block), placed and colored as block spaces are.
- **FR-003**: Cornerstones can be pieced too (a block in each cornerstone, such as a Four Patch or
  Star), set apart from the sashes.
- **FR-004**: Works in every layout with sashing (Horizontal, On-Point and Variable Point, Shaped
  Blocks where it has sashing, custom layouts of spec 064), with the sash border too.
- **FR-005**: Coloring: paint tools reach the sashing's patches (This / All / Alternate), and
  colorways treat them as other patches.
- **FR-006**: Printing: templates, rotary cutting and yardage include the sashing's pieces.
- **FR-007**: Files: a new format version with migrations; plain sashing stays as it is.

## Open questions

- Patterns run the same on every sash, or horizontal and vertical sashes chosen apart?
- Patterns line up at the cornerstones (mirrored from the middle), or simply repeat from one end?
- Should a pattern's repeat set the sash length (blocks resized to fit), or the pattern stretch to
  the block size?
