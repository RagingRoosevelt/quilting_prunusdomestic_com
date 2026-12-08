# Feature Specification: Data Rosettes

**Feature Branch**: `TBD` (a future release, not yet picked)

**Created**: 2026-12-08

**Status**: Draft (requirement only; not designed or implemented).

**Input**: Owner, 2026-12-08: "let's add a requirement for a future release to add a data rosette
feature".

Related: spec 025 (data quilts: values per day, scales, data blocks with numbers and series), spec
041 (Data Quilts page, entries, making), spec 046 (placing data blocks by number and series), spec
027 (EPP quilts, rosettes, shapes), spec 050 (rosette colorings), spec 056 (FPP data blocks: an
existing kind of block taking data).

## Idea

A **data rosette** is an English paper piecing rosette whose pieces are colored by a data quilt's
values, as a data block's patches are: each piece (or ring of pieces) stands for a day, and its
fabric comes from the scale the value falls in. A Grandmother's Flower Garden flower can be a week
(six petals and a center, or seven pieces in a ring), a larger rosette a month, and an EPP quilt of
them a year.

## Requirements (to be refined with `/speckit-clarify`)

- **FR-001**: A rosette can be made a data rosette: its pieces get numbers in the data plan's sense
  (days within a week or month, or the week or month as a whole), in an order the quilter can set,
  as data blocks' patches do.
- **FR-002**: An EPP quilt can be a data quilt: its Data tab (period, Show sample or real data,
  value slots and scales, Leap day) works as for block quilts, and data rosettes placed in it are
  colored from the entries.
- **FR-003**: Data rosettes are placed by number (and series, spec 046) as data blocks are, and the
  Data Quilts page, Entries and the making steps (spec 041) list them as they list data blocks.
- **FR-004**: Built-in data rosettes cover a week and a month at least, on shapes the built-in EPP
  library already has.
- **FR-005**: Printing (EPP templates, yardage) counts pieces by the fabric their values give, as a
  data quilt's printout does.
- **FR-006**: Files: a new format version (rrq, rrqlib, `.rrqepp`) with migrations, if the rosette
  or EPP quilt needs new fields.

## Open questions

- A rosette per week, or per month, or the quilter's choice of any rosette with enough pieces? What
  happens to pieces left over (filler, as data blocks' unused spaces)?
- Does a data rosette's center or outer ring mean something of its own (a week's average, a
  month's label), or is every piece a day?
- Several series (High and Low): rings, halves, or separate rosettes side by side?
- Should 3D EPP quilts take data rosettes too?
- Can a block quilt place a data rosette as a block (rosettes as blocks, `as-block.ts`)?
