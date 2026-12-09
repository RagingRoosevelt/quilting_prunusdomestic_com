# Feature Specification: Fussy Cutting

**Feature Branch**: `TBD` (target 0.15.0; was 0.17.0, owner 2026-12-09)

**Created**: 2026-12-08

**Status**: Draft (requirement only; not designed or implemented).

**Input**: Owner, 2026-12-08: "let's add a a requirement for fussy cutting to the roadmap. 0.17.0".

Related: spec 001 User Story 4 scenario 4 and FR-051 (fussy-cut and rotate fabric within a patch:
drag and nudge; quarter turn, custom angle steps, align to an edge); spec 003 FR-040 (a fabric fill
already stores `offset` and `rotation`, and `render/fabric-images.ts` draws them); spec 014 (fabric
images at true scale); spec 027 (EPP: fussy-cut placement in a piece left for later); spec 010
(printing).

## Requirements (to be refined with `/speckit-clarify`)

- **FR-001**: With a fabric in a patch (block patch, quilt patch, EPP piece), the quilter can
  **fussy-cut**: drag the fabric inside the patch, or nudge it with the arrow keys, to choose which
  part of the print shows. Only the fabric moves; the patch stays.
- **FR-002**: **Rotate** the fabric inside the patch: quarter turns, a set angle, and lined up with
  a chosen patch edge (stripes along a seam).
- **FR-003**: Scope as other paints (This / All / Alternate): the same cut in every matching patch,
  or each patch on its own. Kaleidoscope-style repeats (every piece of a rosette or star showing the
  same motif turned with its piece) at least for rotationally symmetric blocks and rosettes.
- **FR-004**: Printing: templates for fussy-cut patches show the fabric's motif placement (or
  marks to line the template up on the fabric), and yardage counts the extra fabric a fussy cut
  needs (whole repeats per piece).
- **FR-005**: Works in block colorings, quilt colorings and colorways, and EPP quilts and rosettes.
- **FR-006**: Files: the existing `offset` / `rotation` fields; a new format version only if
  kaleidoscope links or print marks need new fields.

## Open questions

- Which editors get it first: the block editor's Color tab, the quilt Design tab, EPP, all?
- How the cut is edited on a touch screen (a handle, or a mode where drags move the fabric)?
- Should the fabric's repeat size be asked for, so yardage can count repeats?
