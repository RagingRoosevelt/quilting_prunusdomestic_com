# Feature Specification: Foundation Paper Piecing (FPP)

**Feature Branch**: `TBD` (target 0.11.0; was 0.12.0, owner 2026-11-26)

**Created**: 2026-11-10

**Status**: Draft (spec only; not implemented).

**Input**: Owner, 2026-11-10: "do we have a spec for FPP quilts / blocks?", then "let's add an FPP
spec." There wasn't one; this
spec gathers what spec 001 (User Story 7, FR-093) asked for and what spec 010 left for later.

Related: spec 001 (FR-093 foundation patterns), spec 003 (FR-038: blocks store foundation sections,
already in the format), spec 007 (block editor), spec 010 (printing), specs 029 / 030 / 038
(Foundation paper piecing technique, the hint that suggests it).

## Clarifications

### Session 2026-11-28 (owner)

- A reference image matters most: "an important part of FPP, to me, is the ability to do the FPP
  design over top of a reference image". It can be turned on and off; the patch colors and the
  reference image each have their own transparency; and the reference draws above or below the
  design ("affects only render, not what gets interacted with": taps and drags always reach the
  design).
- FPP is a new type of block, not a type of quilt: "I think we should treat FPP as a new type of
  block, not as a type of quilt".
- An FPP block has a shape, from the block shapes we have (square, triangle, 60° diamond, hexagon;
  more as blocks get more shapes), and a size, set as for other blocks.
- The block's size and shape are set first, then the reference image is sized and positioned on
  it. All of it is controlled from a **Layout** tab in the FPP block editor: "we'll set the block
  size and shape. then the reference image should be able to be sized and positioned as well.
  reference image and its size and position should be controllable from the layout tab."
- Sharing: the reference image is kept with the project; exporting the block as a `.rrqbl` asks
  whether to keep the reference image with it ("it is kept with the project but when exporting a
  rrqbl, the user is asked if they want to keep the reference image with the block or not").
  Adding an FPP block to My library asks the same ("ask about the reference image on import").
  Building a pack leaves it out by default, with a choice to include it.
- No converting: "regular blocks stay as regular blocks. fpp stays as fpp block."
- Drawing: "fpp blocks will use the same seam line tools as other blocks", plus FPP's own tools: the
  reference image, sections and patch order, the sewability check.
- Shape: set when the block is made; "fpp block shape can change as you make a copy of the fpp
  block" (the copy takes the new shape, the original keeps its own).
- Transparency (patch colors and reference image) is a view setting for the quilter, not saved with
  the block: "transparency is a view setting for the user". So is drawing the reference above or
  below the design ("above/below is a view setting").
- A copy in another shape keeps the drawing, "stretched or cut to fit": the seams scale with the
  block's size, then are cut to the new shape's outline (a seam wholly outside it goes).
- Reference picture resolution: on import the quilter picks how far to downscale it, with a preview
  before committing ("allow the user to pick how much they want the image to downscale and give
  them a preview before they commit to their choice"). The block keeps how the picture was cropped
  and placed relative to the original file, so the quilter can upload the original again later and
  pick another resolution, with the crop and placement kept ("keep track of how the image was
  cropped and positioned relative to the origional source image so the user can upload the image
  again and pick something else for resolution handling later"). The original is recognized by its
  file name and pixel size; a picture that doesn't match still goes on, with a warning ("filename +
  pixel size. mismatch doesn't block, just warns").
- Printing: foundations print from both the block's Print tab and a quilt's Print tab. FPP printouts
  differ from other blocks' to match how FPP patterns are usually handed out; the details come later
  ("fpp printing will have some adjustments from other blocks in order to conform with how fpp
  instructions typically are distributed. we'll work on this later"). User Stories 2 and 3 stand
  as a first sketch until then.

## Today

- The format has `block.foundation.sections` (ordered patch ids, `needsReview`), kept in step with
  patch edits (`model/blocks/remap.ts`), but nothing makes or uses them.
- "Foundation paper piecing" is a technique tag; spec 030 hints at it for blocks with many small,
  angled pieces.

## Concepts

- **Foundation**: paper printed with the block's seam lines, mirrored; fabric is sewn on the
  unprinted side along the printed lines, in number order.
- **Section**: a part of the block pieced on one foundation, sewn in a sequence (1, 2, 3…), each new
  piece covering a straight line across what's sewn so far. Sections are then joined (A to B…).
- **FPP block**: a block of its own type (beside seam-line blocks), with a shape and a finished size
  like other blocks, sections and sewing numbers, and optionally a reference image it's designed
  over. It's placed in quilts as any block of its shape is.
- **Reference image**: a picture the design is drawn over (a pattern, a photo of a quilt), shown at
  its own transparency, above or below the design, or hidden. It's a drawing aid only.
- **Sewable**: a section is sewable when every next piece is joined by one straight seam to the pieces
  before it.

## User Scenarios & Testing

### User Story 0 - Make an FPP block over a reference image (Priority: P1)

**Independent Test**: New block, type FPP, square 8 in: add a photo of a pineapple block as the
reference, draw over it, set the patch colors to 50% and the reference to 70%, put the reference
above the design and still draw and select seams, then hide it.

1. **Given** New block, **Then** FPP is a block type beside the usual one, with a shape (square,
   triangle, 60° diamond, hexagon) and a finished size, as other blocks have. It's drawn with the
   same seam-line tools as other blocks, plus FPP's own (reference image, sections and sewing
   order, sewability). An FPP block stays FPP and an ordinary block stays ordinary: there's no
   converting between them.
2a. **Given** an FPP block, **When** the quilter makes a copy, **Then** the copy can take another
   shape, its seams stretched to the new size and cut to the new shape's outline; the original
   keeps its own. Sections and sewing order are kept where their patches still exist, and marked
   for review.
2. **Given** an FPP block, **Then** its editor has a **Layout** tab with the block's size and shape,
   and the reference image: add or replace the picture, its size, its position over the block, and
   on or off.
3. **Given** a reference image, **Then** the patch colors and the reference each have their own
   transparency, and the reference draws above or below the design (both view settings of the
   quilter's, kept in the app's settings, not with the block). Wherever it's drawn, taps and drags go to the
   design.
4. The reference image is saved with the block in the project, and never printed or drawn in
   quilts.
4a. **Given** a picture to use as the reference, **When** it's imported, **Then** the quilter picks
   how far it's downscaled, seeing a preview at that size before committing, and can crop it.
4b. **Given** a reference image, **Then** the block keeps its crop and placement in terms of the
   original file (its file name and size in pixels, the crop within it, and where it sits on the
   block). **When** the quilter imports the original again with another resolution, **Then** the
   new picture takes the same crop and placement. A picture whose file name or pixel size differs
   from the original's is still used, with a warning saying which differs.
5. **Given** an FPP block with a reference image, **When** it's exported as a `.rrqbl` or added to
   My library, **Then** the quilter is asked whether to include the reference image; without it,
   the block goes with no reference. **When** a pack is built, **Then** reference images are left
   out unless the quilter chooses to include them.

### User Story 1 - Split a block into sections and number it (Priority: P1)

**Independent Test**: Open a Storm at Sea block, choose **Foundation**, get sections A-C numbered
automatically; every section shows as sewable.

1. **Given** a block in the block editor, **When** the quilter opens the **Foundation** view, **Then**
   the app proposes sections and a sewing number for each patch, fewest sections first.
2. **Given** the sections, **Then** the quilter can regroup patches between sections and renumber by
   hand; each section shows whether it's sewable, and the join order of sections (A+B, then C).
3. **Given** a block that can't be foundation pieced (curves, set-in seams), **Then** the view says so
   and which patches stop it.
4. Sections are saved with the block (spec 003 FR-038) and marked for review when the drawing
   changes.

### User Story 2 - Print foundation patterns (Priority: P1)

> To be reworked with the owner: FPP printouts follow how FPP patterns are usually handed out,
> which differs from other blocks' printouts (2026-11-28). Printed from the block's Print tab and
> from a quilt's.

1. **Given** a sectioned block, **When** printing, **Then** each section prints mirrored at true size
   with its seam lines, numbers (A1, A2…), a 1/4 in seam allowance around the section and its
   fabric per piece (line, grayscale or color fill).
2. **Given** the print options, **Then** the quilter picks mirror on or off, numbers on or off, fill
   style, and how many copies (per block in the quilt), packed onto pages (spec 010).
3. **Given** the pieces, **Then** a cutting list gives oversize fabric pieces for each number (the
   piece's bounding box plus a generous allowance).

### User Story 3 - FPP in a quilt (Priority: P2)

1. **Given** a quilt with foundation pieced blocks, **Then** its printout gives each block's
   foundations and counts, and yardage accounts for the oversize pieces.

### Edge Cases

- Sections with one patch are allowed (cut and sewn on as a piece).
- A block too big for the page: sections split across pages with match marks.
- Drawing changes after sectioning: changed sections are flagged, others kept.

## Requirements

- **FR-001**: The block editor MUST offer a Foundation view that proposes sections and sewing numbers
  and lets the quilter change them, showing which sections are sewable.
- **FR-002**: Sections and numbers MUST be saved with the block. The existing foundation field holds
  each section's sewing order; the join order of sections (A+B, then C), the FPP block type and its
  reference image need new fields, so this feature brings a new project and block file format
  version with a migration (spec 003).
- **FR-003**: Printing MUST produce mirrored foundation patterns at true size with numbers, seam
  allowance, fill style and page packing, plus oversize cutting sizes.
- **FR-004**: Blocks that can't be foundation pieced MUST be reported with the reason.
- **FR-005**: FPP MUST be a block type of its own (not a quilt type), with a shape from the existing
  block shapes and a finished size set as for other blocks; it's placed in quilts like any block of
  its shape.
- **FR-006**: An FPP block MUST support a reference image, chosen, sized and positioned in the FPP
  block editor's Layout tab (beside the block's size and shape): shown or hidden, its own transparency
  and the patch colors' own transparency, drawn above or below the design; drawing only (all
  interaction goes to the design), saved with the block in the project, never printed or shown in
  quilts. A `.rrqbl` export and adding to My library MUST ask whether to include it; packs leave it
  out by default, with a choice. Transparency and above or below are the quilter's view settings
  (app settings).
- **FR-006a**: Importing a reference picture MUST let the quilter choose its downscaling, with a
  preview before committing, and crop it. The block MUST keep the crop and placement relative to the
  original file (recognized by file name and pixel size), so re-importing the original at another
  resolution keeps them; a mismatch warns but never blocks.
- **FR-007**: An FPP block MUST stay FPP and an ordinary block ordinary (no converting). An FPP
  block's shape MUST be changeable only by making a copy in another shape, its seams stretched and
  cut to fit.
- **FR-008**: FPP blocks MUST be drawn with the same seam-line tools as other blocks (spec 007), plus
  the reference image, sections and sewing order, and the sewability check.

## Success Criteria

- **SC-001**: Printed foundations measure within 0.5 mm of the block's finished seams.
- **SC-002**: For starter blocks tagged Foundation paper piecing, the proposed sections are all
  sewable.

## Out of Scope

- Freezer-paper and other foundation methods; curved FPP.
