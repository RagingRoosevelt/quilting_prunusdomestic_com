# Feature Specification: Appliqué

**Feature Branch**: `TBD` (target 0.13.0)

**Created**: 2026-12-08

**Status**: Draft (requirement only; to be specified with `/speckit-specify` and `/speckit-clarify`).

**Input**: Owner, 2026-12-08: "do we have any requirements for applique?", then "let's put applique
as 0.13.0 and shift current 0.13.0 and 0.14.0 forward by a release".

Related: spec 001 User Story 8 (drawing appliqué blocks, motifs and quilting stencils) and User
Story 9 (layers: appliqué motifs, text, quilting), FR-046, FR-047, FR-060, FR-064 to FR-066, FR-068
(tracing); spec 003 FR-036, FR-037 (appliqué and combination blocks in the format), FR-052, FR-056
(three layers; appliqué counts toward yardage and prints); spec 007 and spec 010 (left appliqué
out); spec 030 (the Appliqué technique hint); spec 056 (reference pictures to draw over).

## Where it stands

The project format already has `applique` and `combo` blocks (ordered closed patches, open stitch
paths, a background) and every quilt's three layers (piecing, appliqué, quilting), and Appliqué is a
technique tag. There is no appliqué editor, nothing is placed on the appliqué layer, and printing
leaves appliqué out.

## Scope to settle when specifying

The first slice of spec 001 User Stories 8 and 9, to be chosen with the owner: an appliqué block
editor (closed shapes in stacking order over a background, curves, node editing, shape tools), a
combination block (pieced base with appliqué on top), motifs placed freely on a quilt's appliqué
layer, and appliqué templates in printing (with turn-under allowance, placement guides, yardage).
