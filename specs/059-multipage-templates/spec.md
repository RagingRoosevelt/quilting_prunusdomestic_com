# Feature Specification: Templates Printed Across Several Pages

**Feature Branch**: `059-multipage-templates`

**Created**: 2026-12-04

**Status**: Draft

**Input**: Owner, 2026-12-04: "add a spec for printing templates that span multiple pages. for this
spec, we want to be able to control the alignment aids for that mutli-page printing and position
the template between the multiple pages."

**Reference (owner's, not yet reviewed)**: video at https://youtu.be/4k69CN3Nun0?t=894 (from 14:54).

Related: spec 010 (printing: packing, tiling, true size), spec 027 (EPP templates), spec 050 (EPP
stamps), spec 056 (FPP foundations: whole sections are often bigger than a page), spec 057
(spanning blocks make bigger templates).

## Today (spec 010)

A template bigger than the printable area in both orientations is tiled automatically
(`model/print/pack.ts` `tiles`, `PrintPreview.vue`):

- Tiles start at the template's top-left corner, in rows and columns.
- Neighbouring tiles overlap by a fixed amount (1/2 in, or 1.25 cm) that can't be changed.
- The overlap shows as shaded strips on the later tile.
- Each tile's heading says "Template A, part 3 of 4 (row 2, column 1; shaded strips overlap the
  previous part)".

What's missing:

- No way to choose the aids.
- No way to move the template on the page grid. A page join can fall on a point or along a seam
  line, and a template a little too big can take four pages when shifting it would take two.
- No overview of how the pages go together.

## Clarifications

### Session 2026-12-05

- Owner: "implement poster printing for these too-large-for-a-single-sheet templates. we should
  allow selection of several alignment marks (selection saved to the project/block/quilt) ... and
  we should implement [positioning] here for FPP templates (we'll get the normal templates
  addressed later)". So: aid choices and positions are saved in the document (with the FPP block,
  `fpp.poster`), not the app's print preferences; several registration mark kinds can be chosen
  at once. Implemented for FPP sections first (block and quilt printouts); other templates keep
  spec 010's tiling for now.
- Implemented: join (overlap with width, or trim and butt), overlap shading, trim lines,
  registration marks (crosshairs, diamonds, circles; any of them; kept off the template's lines),
  sheet labels and "join to" labels, no printed page map (owner: "we still have the overlap view
  as a printed page. that should be removed"; the preview's placing panel shows the sheets and is
  never printed or numbered), a scale square per sheet in a corner clear of the template, empty sheets
  dropped. Position: drag on the page map, nudge, Center, Corner, Fewest sheets (the default, and
  what clearing a saved position gives); 90° turns not yet. `model/print/poster.ts`.
- Owner, 2026-12-08: "let's re-use the multi-page template handling that we built for FPP to work
  for other quilt types that tackle multi-page template printing". Every template bigger than a page
  now prints this way (spec 010's tiling is gone): standard blocks, quilts' own pieces, EPP and data
  quilt instructions. The settings moved from `fpp.poster` to what is printed: `block.poster` (any
  block) and `quilt.poster` (quilt and data quilt printouts), each with `offsets` by template (an FPP
  section's id, with its block's number in a quilt; else the template's key, letter and fabrics).
  Early 0.11 files' `fpp.poster` is moved on load. Library blocks, rosettes and read-only projects
  can't keep them: changes there last until the app closes. Sheets are named by page number
  ("join to pg 8"); the sheet's own number is only in the footer.
- Owner's test round, 2026-12-08: "the pieces should default to centered". A template with no saved
  place now sits in the middle of the fewest rows and columns it needs from the corner
  (`centredOffset`); Fewest sheets is a button that saves that place, as Center and Corner do.
- Owner, 2026-12-08, for later: "try to have several multi-page template pieces print together for
  efficiency" (FR-008).
- Open questions remaining: rotation, small templates sharing a tiled template's sheets, a reduced
  one-page preview.

## Concepts

- **Page grid**: the sheets a template is split over, in rows and columns. Each sheet holds the
  printable area minus the page's margins.
- **Join**: where two neighbouring sheets meet once assembled. Sheets either overlap at a join or
  are trimmed and butted together.
- **Alignment aids**: marks printed to help assemble the sheets in the right order and exactly in
  register:
  - overlap shading;
  - trim lines;
  - registration marks;
  - sheet labels and join labels;
  - a page map;
  - a scale-check square.
- **Template position**: where the template sits on its page grid, as an offset (and possibly a
  turn), set by the quilter or chosen automatically.

## User Scenarios & Testing

### User Story 1 - Choose the alignment aids (Priority: P1)

A quilter printing a big template picks which aids print, and how, to suit how they assemble
pages: overlapping and taping, or trimming and butting.

**Independent Test**: a template about 1.5 pages wide on Letter. Switch each aid on and off in the
Print options, and check that the preview and the printout follow.

**Acceptance Scenarios**:

1. **Given** a template needing several sheets, **Then** the print options show a **Multi-page
   templates** group. With nothing that needs tiling, the group is hidden or disabled.
2. **Given** the join style **Overlap**, **Then** the quilter sets the overlap width, and the overlap
   shows on the sheet that goes on top as shading, a dashed edge, or nothing.
3. **Given** the join style **Trim and butt**, **Then** each sheet carries a trim line on the edges
   that get cut. Sheets meet edge to edge, with no repeated template between them.
4. **Given** **Registration marks** on, **Then** matching marks print on both sides of every join,
   and they line up when the sheets are placed correctly. The quilter can choose the kind:
   crosshairs, half-diamonds that complete across the join, or circles.
5. **Given** **Sheet labels** on, **Then** each edge with a neighbour says which page it joins, by the
   page number in the footer ("join to pg 8"), not by a grid name like A1 that would clash with FPP
   patch labels. The sheet's own number is the footer's; it isn't repeated on the sheet.
6. **Given** **Page map** on, **Then** a small diagram of the whole template shows the grid and its
   sheet names. It prints on the first sheet if it fits, otherwise on a page of its own.
7. **Given** **Scale check** on, **Then** each sheet (or only the first) carries a square of known
   size (1 in or 2 cm) to measure after printing.
8. The choices are saved with the other print preferences (app settings `print`, spec 010) and
   apply to every template that tiles.

### User Story 2 - Position the template on the pages (Priority: P1)

A quilter moves a big template on its page grid so the joins fall where they're easy to match.
That can also save sheets.

**Independent Test**: a template that tiles 2 × 2 from its corner, but fits 2 × 1 when moved. Move
it, and the sheet count drops to 2.

**Acceptance Scenarios**:

1. **Given** a tiled template in the print preview, **Then** it can be shown as one picture with the
   page grid drawn over it, and the template can be dragged within the grid. The grid can be moved
   instead. Buttons nudge it, centre it, and reset it.
2. **Given** a move, **Then** the sheet count and the preview update straight away. Sheets with
   nothing of the template on them are dropped.
3. **Given** **Fewest sheets**, **Then** the app picks a position (and a page orientation) that
   uses the fewest sheets. Among equals, it keeps joins away from the template's corners and seam
   lines.
4. **Given** a template turned 90° to fit better, **Then** the quilter can turn it back or turn it
   further. Its grain marking turns with it.
5. **Given** a join that crosses a corner or runs along a seam line, **Then** the preview flags it,
   because those are hard to match.
6. The position is kept per template, at least until the print preview closes. How long it is
   kept is one of the questions below.

### User Story 3 - Every printout with templates (Priority: P2)

The same aids and positioning work wherever templates print:

- the block Print tab;
- the quilt Print tab;
- EPP templates (spec 027);
- FPP foundations, once spec 056 prints them. A whole FPP section often needs several sheets.

**Acceptance Scenarios**:

1. **Given** any printout with a template bigger than a sheet, **Then** it tiles with the chosen
   aids and can be positioned. The behaviour and the options are the same in every printout.
2. **Given** a foundation that prints mirrored (spec 056), **Then** the labels and marks still read
   the right way round, and the page map shows the mirrored layout.

### Edge Cases

- Templates that are not rectangles (triangles, curved pieces): sheets that would hold only the
  overlap strip, or only empty paper, are dropped, and their labels are skipped.
- A template only slightly bigger than a sheet: moving it or turning the page may make it fit on
  one sheet, and then nothing tiles.
- Very small printable areas (big margins): the overlap and the marks must still leave template
  on every sheet. An overlap wider than half a sheet is refused.
- The seam allowance line and the cutting line both cross joins. Registration marks must not sit
  on them.
- The paper size or margins change after positioning: the position is kept where it still works,
  otherwise it falls back to automatic.
- Printing to PDF versus paper: true size must hold on every sheet. The scale check catches a
  printer that scales to fit.

## Requirements

- **FR-001**: A template bigger than the printable area MUST tile across sheets with a choice of
  join: overlap (with a width setting) or trim and butt.
- **FR-002**: Quilters MUST be able to switch each alignment aid on or off and pick its style where
  it has one:
  - overlap marking;
  - trim lines;
  - registration marks;
  - sheet and join labels;
  - page map;
  - scale check.
- **FR-003**: Quilters MUST be able to position a tiled template on its page grid: drag, nudge,
  centre, reset, and Fewest sheets. A 90° turn MUST stay available.
- **FR-004**: The sheet count and the preview MUST follow the position straight away. Sheets
  without template content MUST NOT print.
- **FR-005**: Every printed sheet MUST stay at true size. Marks and labels MUST NOT cover the
  template's lines.
- **FR-006**: The same options MUST apply to every printout that holds templates: block and quilt
  Print tabs, EPP templates, and FPP foundations once spec 056 prints them.
- **FR-007**: Aid choices MUST be saved in the print preferences. Positions MUST be kept as
  decided in the questions below.
- **FR-008** (later, owner 2026-12-08): Several templates that each need more than one sheet SHOULD
  be able to share sheets where they fit together, so a printout uses fewer sheets. Each still keeps
  its alignment aids, and a sheet's joins name the pages each template continues on.

## Success Criteria

- **SC-001**: A quilter can assemble a 2 × 2-sheet template in register using only the printed
  marks and labels, with no guessing about order or orientation.
- **SC-002**: For a template that can fit on fewer sheets when moved, Fewest sheets finds that
  count.
- **SC-003**: Every sheet measures true size: the scale-check square is within printer tolerance.

## Questions for the owner

- Which aids does the video (https://youtu.be/4k69CN3Nun0?t=894) show that we should follow, and
  which defaults should be on?
- Is a template's position saved in the project (so the next printout matches), or kept only
  while the print preview is open?
- Free rotation (any angle, to fit diagonally), or only 90° turns?
- Should a few small templates be allowed to share the sheets of a tiled one, to fill the empty
  parts of its sheets, or does a tiled template always get sheets of its own?
- Is the page map wanted as its own page, or only on the first sheet?
- Should the app also offer to print the template at reduced scale on one page, as a preview?

## Out of Scope

- Printing to large-format (plotter) paper sizes beyond those spec 010 already offers.
- Tiling whole-quilt pictures or instructions (only templates and foundations).
