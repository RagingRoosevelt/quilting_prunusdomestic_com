# Feature Specification: Data Rosettes

**Feature Branch**: `TBD` (a future release, not yet picked)

**Created**: 2026-12-08

**Status**: Draft (requirement only; not designed or implemented).

**Input**: Owner, 2026-12-08: "let's add a requirement for a future release to add a data rosette
feature". Answers the same day: "like with data blocks, data rosettes should be able to be set for
day, week, or month"; "singleton shapes should also be able to be painted as a series' day in a
data quilt (if we don't support that in data quilts, patches should be able to have this done as
well)"; two series "same as for data blocks. user should be able to set A/B/etc series within a
block or assign a block to a series"; "yeah, 3d EPP quilts should also be able to be set as data
quilts"; "yeah, blocks quilts should be able to use data rosettes as a block".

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

- **FR-001**: A rosette can be made a data rosette set for a **day, week or month**, as data blocks
  are: its pieces get data paints in the data plan's sense (the days within the week or month, or
  the one day), in an order the quilter can set, as data blocks' patches do.
- **FR-001a**: Series as for data blocks (spec 046): pieces within one rosette can be painted for
  value A, B, … (a High and a Low in one rosette), or a whole rosette placed for one series.
- **FR-002**: An EPP quilt, 3D EPP included, can be a data quilt: its Data tab (period, Show sample
  or real data, value slots and scales, Leap day) works as for block quilts, and data rosettes placed
  in it are colored from the entries.
- **FR-002a**: A single shape placed in an EPP quilt (not in a rosette) can be painted as one day
  of a series, as a data block's patch is.
- **FR-002b**: Likewise a single patch in a block quilt (a One Patch, Tumbling, Baby Blocks or
  other patch layout's space, a painted empty space): it can stand for one day of a series. Today
  only data blocks' patches take data paints, so this comes with the feature.
- **FR-002c**: A block quilt can place a data rosette as a block (rosettes as blocks, `as-block.ts`),
  numbered and colored as a data block.
- **FR-003**: Data rosettes are placed by number (and series, spec 046) as data blocks are, and the
  Data Quilts page, Entries and the making steps (spec 041) list them as they list data blocks.
- **FR-004**: Built-in data rosettes cover a week and a month at least, on shapes the built-in EPP
  library already has.
- **FR-005**: Printing (EPP templates, yardage) counts pieces by the fabric their values give, as a
  data quilt's printout does.
- **FR-006**: Files: a new format version (rrq, rrqlib, `.rrqepp`) with migrations, if the rosette
  or EPP quilt needs new fields.

## Open questions

- What happens to a data rosette's pieces with no day (more pieces than days in a week rosette):
  filler, as data blocks' unused spaces, or left for painting by hand?
