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

## Owner's design (2026-12-08)

> "in the applique spec, we'll call the basic item an applique stamps. stamps are just the applique
> itself. applique can be applied to a single block to form an applique block or can be applied to a
> quilt. the applique can use any unlying block and captures the position, rotation, and scale of the
> applique relative to the block. on a quilt, we'll keep a list of the possition, rotation, and scale
> of each applique that has been applied to the quilt. applique stamps and blocks will have their own
> project/library tab jut like FPP, EPP, blocks do. applique blocks are assembled by compositing
> stacked layers of shapes with each layer being from a single color/fabric from a palette. in the
> applique designer, layers can be turned on or off, order rearranged, and each layer can be selected
> in order for the shape on that layer to be edited. we'll have tools for creating a variety of
> primitive shapes, as well as the line tools we already have documented. we'll also have tools for
> creating some fancier shapes such as stars / flowers. I think we should also have some concept of
> (non-circularly) assembling/compoing applique stamp out of other applique stamps (eg a flower stamp
> and leaf stamp could be included in an applique in which the user has drawn a stem). we should also
> have stamp placement / repetition tools when composing stamps for doing a repeating pattern such as
> circular distribution of a stamp or even or equal distance repetition of a stamp along a path (or
> series of path components)."

## Concepts

- **Appliqué stamp**: the appliqué itself, with no background: a stack of **layers**, each layer
  the shapes cut from one color or fabric of a palette. Stamps are composited bottom to top.
- **Stamp in a stamp**: a stamp can include other stamps (a flower and a leaf placed beside a drawn
  stem), each with its position, rotation and scale. Never circular: a stamp can't include itself,
  directly or through others.
- **Appliqué block**: any underlying block (pieced, FPP, plain, …) with stamps applied to it, each
  stamp's position, rotation and scale kept relative to the block.
- **Appliqué on a quilt**: a quilt keeps a list of the stamps applied to it, each with its
  position, rotation and scale on the quilt (the quilt's appliqué layer).

## Requirements (to be refined with `/speckit-clarify`)

- **FR-001**: Stamps and appliqué blocks get their own tab in the project and in Libraries, as
  Blocks, FPP and EPP have (list, filters, My … section, library sections, card menus, New and
  Import).
- **FR-002**: **Appliqué designer** (a stamp's editor): a layer list where each layer can be shown
  or hidden, moved up or down in the stack, given its color or fabric from a palette, and selected
  so its shapes can be edited.
- **FR-003**: Drawing tools on the selected layer: primitive shapes (rectangle, rounded rectangle,
  ellipse, polygon, heart, leaf, …), the line tools spec 001 documents (line, Bézier, freehand,
  brush stroke, swath; FR-064), node editing (FR-065), and generators for fancier shapes (stars,
  flowers; spec 001's star and flower generators).
- **FR-004**: Composing: place other stamps into a stamp (move, turn, scale, flip each), and the
  app refuses a placement that would make a stamp include itself.
- **FR-005**: Repetition tools while composing: a stamp spread **around a circle** (a count, a
  radius, turned with the circle or not), and repeated **along a path** (a drawn path or a series of
  path pieces) either a **set count, evenly** or at an **equal distance** apart.
- **FR-006**: Appliqué block: choose an underlying block, apply stamps over it (move, turn, scale
  each); the block's colorings and the stamps' colors work as other blocks' do. It can be placed in
  quilts as any block.
- **FR-007**: On a quilt: apply stamps anywhere on the quilt (over blocks, sashing, borders), each
  kept in the quilt's list with its position, rotation and scale; shown, hidden and printed with the
  appliqué layer (spec 001 User Story 9).
- **FR-008**: Printing: templates per layer shape (with turn-under allowance, or none for raw edge
  or fusible), placement guides, and yardage per color or fabric.
- **FR-009**: Files: the format's existing `applique` / `combo` blocks reworked or migrated to stamps
  and appliqué blocks; a new format version (rrq, rrqlib, a single-stamp file) with migrations.

## Open questions

- One tab holding both stamps and appliqué blocks (as EPP's tab holds shapes and rosettes), or a
  tab each?
- Do stamps inside a stamp keep their own colors, or can a composed stamp recolor them (as
  colorings)?
- Does a stamp applied on a quilt follow the quilt's colorways?
