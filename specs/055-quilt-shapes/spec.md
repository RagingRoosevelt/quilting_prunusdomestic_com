# Feature Specification: Quilt Shapes (Non-Rectangular Quilts)

**Feature Branch**: `feat/055-quilt-shapes` (target 0.12.0; was 0.11.0, owner 2026-11-26)

**Created**: 2026-11-10

**Status**: In progress (owner, 2026-12-29: "we're set to move this into the actual wizard & layout
tab of the editor"). Prototype: branch `proto/quilt-shapes`, Tests › Quilt shapes (`/dev/shapes`);
its owner decisions are under Decisions from the prototype.

**Input**: Owner, 2026-11-10: "let's add a spec for non-rectangular quilts. we'll have final shape
options of rectangular, circular, diamond, or other regular or irregular polygons".

Related: spec 006 (quilt wizard, target sizes and their outlines), spec 016 (layout engine,
clipping to the quilt), spec 026 (shaped blocks), spec 010 (printing, templates, yardage), spec 027
(EPP quilts: Cut to size, Auto-close and Custom trim edges), spec 003 (project format), spec 067
(search).

## Clarifications

### Session 2026-12-29

- Q: Where do drawn quilt shapes (the prototype's Shape editor) live in the real app? → A: Later,
  in their own pass: this release ships the built-in shapes, irregular polygons and tree skirts;
  the drawn shapes' editor is built from the block editor's drawing tools then.
- Q: What does the printout give for trimming whole blocks along the outline? → A: The print
  options offer both, to pick: a trim diagram with measures and edge cutting templates.
- Q: Which layouts can be a shaped quilt? → A: Layouts with columns and rows, for now; the others
  (strip quilts, custom sets) need support too, later.
- Q: Do pieced border styles work round straight-edged shapes in this release? → A: Yes, side by
  side along each side, with corner treatments at each corner where the style allows it.
- Q: Can a reference overlay's outline (spec 006) be used as the quilt shape in this release? → A:
  Later, with drawn shapes (FR-009).
- Q: Blocks set in the Layout tab that the shape no longer covers after a move? → A: Kept, hidden,
  with their place in the layout; they come back when the shape covers them again.
- Q: How is the shape picked in the Layout tab (a narrow panel)? → A: The panel shows the shape and
  its settings; a Change shape button opens the wizard's shape cards in a dialog; placing is a drag
  on the Layout tab's picture.
- Q: Do rectangle quilts with straight sets and on-point get Turn the layout too? → A: Yes, every
  quilt, trimmed to the rectangle as One Patch is.
- Q: Snap gravity in the real app? → A: Fixed at 8 px; holding Alt places freely. No control.

### Session 2026-12-30

- Q: What do Long horizontal and Long vertical do round a shape? → A: Butt at every corner, inward
  ones too: the side nearer level (Long horizontal) or upright (Long vertical) runs through, the
  other is trimmed flush with its edge line; where both sides lean alike ("all be butted, even on
  the sides"), the side reaching the corner going clockwise runs through, a pinwheel.
- Q: How do edge cutting templates print? → A: As their own print section with its own checkbox,
  apart from the regular templates, with an assembly guide page right before them (where each
  lettered template goes).
- Q: How are a shaped quilt's plain border pieces cut? → A: As strips in the rotary cutting chart,
  as on other quilts ("shouldn't those strip pieces just be provided as strip cutting
  instructions?"): cut long, sewn on, each end trimmed along the edge it meets. A tree skirt's slit
  splits a band it crosses into two pieces; side up, the bands meet on the mitre at the corner the
  slit runs out through.

## Today

- A quilt is a rectangle. The layout engine clips block spaces to the quilt rectangle
  (`model/layout/clip.ts`, straight and curved outlines kept true).
- A **target size** (spec 006 FR-001a, the **reference overlay**) can be a non-rectangular outline
  (garments), but it is only drawn over the quilt as a guide; nothing is cut to it.
- Borders and binding go around the rectangle.
- The flow angle (`layout.flow`) turns One Patch, Shaped Blocks and tumbling layouts only.

## Concepts

- **Quilt shape**: the finished outline of the blocks, before borders. A quilt without one is a
  rectangle, as today. The shapes (as the prototype's Shape wizard offers them):
  - **Circle**.
  - **Diamonds**: 45° and 60°.
  - **Regular polygon**: 3 to 12 equal sides (triangle, pentagon, hexagon, octagon...).
  - **Irregular polygon**: set by its sides' lengths and its corners' angles, starting from the
    regular polygon with that many sides.
  - **Round tree skirt** and **hexagonal tree skirt** (User Story 5).
  - **Drawn shapes**: the project's own outlines, drawn with lines, arcs and curves (Shape editor;
    later, FR-009).
- **Size**: a shape is sized by its size across (for a polygon, the circle through its corners),
  apart from the block size: one doesn't inform the other.
- **Whole blocks, trimmed straight**: every layout space the shape touches is part of the quilt,
  made as a whole block; the quilt is trimmed straight along the outline after sewing.
- **Window**: the layout under a shape is a window onto the layout repeated without end, only as
  big as the shape needs. Moving the shape slides the window by the layout's own repeat.

## Decisions from the prototype

Owner decisions while trying the prototype's Shape wizard; where they differ from the stories below,
they win.

- **Shaped quilt replaces the reference overlay interface** (2026-12-27): a quilt shape and a
  reference overlay (spec 006 target sizes) are the same idea, an outline over the layout. In the
  new quilt wizard and in the quilt editor's Layout tab, the shape interface replaces the reference
  overlay one, with a toggle switch between **Shaped quilt** (the outline cuts the quilt) and
  **Reference overlay** (the outline drawn over the quilt as a guide, as today). In the wizard it
  takes the reference overlay's place in the Layout step (owner, 2026-12-29).
- **Picked on a layout** (2026-12-25): the quilter picks and places the shape while looking at the
  layout (its spaces, no blocks yet), not a filled-in quilt.
- **Whole blocks, trimmed straight** (2026-12-25): every space the shape touches is part of the
  quilt, made as a whole block and trimmed straight along the outline; no gaps between the blocks
  and the border. (The prototype's "trim exactly" and "shape sets the quilt" paths were dropped.)
- **The layout is only as big as the shape needs** (2026-12-25): moving the shape slides the layout
  by its own repeat under it, never grows it. Layouts with an uneven edge (On-Point, Diamond Point)
  are trimmed straight under a shape: their setting triangles never show.
- **Block size and shape size are set apart** (2026-12-18): "one doesn't inform the other". Shape
  sizes come as sizes by use (mug rug, table topper, baby, throw, round tablecloth) and a typed
  size.
- **Place** (2026-12-25): the shape's middle snaps to the layout's corners, the middles of its
  sides (sashing too) and the middles of its spaces (sashing pieces too), within a snap gravity of
  8 px (fixed, owner 2026-12-29; holding Alt never snaps); anywhere else it stays where it's put.
- **Borders grow outward** from the shape, border 1 next to the blocks, as on other quilts; the
  finished quilt is the shape plus its borders (2026-12-25). On straight-edged shapes plain borders
  are bands round the outline (2026-12-18): Mitered mitres every corner; Long horizontal and Long
  vertical butt at every corner, the side nearer level (upright) running through and the other
  trimmed flush with that side's edge line; where both sides lean alike, the side reaching the
  corner going clockwise runs through, a pinwheel (2026-12-30); pieced styles run along each side
  (2026-12-29).
- **No borders on curved shapes for now** (2026-12-29: "let's skip for now"): a circle, a round tree
  skirt or a drawn shape with curves takes binding only.
- **Turn turns the layout** under the shape (the flow angle), not the shape (2026-12-25): this
  replaces "turned over the layout" in User Story 1. The format's flow angle (`layout.flow`) is
  only on One Patch, shaped-block and tumbling layouts today; straight sets and on-point need it too.
- **Turn the shape** (2026-12-27): the shape itself only turns the other way up, by a button in the
  wizard's Size and turn step: diamonds long way up and down or across, regular polygons point up
  or side up (a turn of 180° / sides), drawn shapes a quarter turn; no button for a circle.
- **Previews** (2026-12-27): the wizard's previews keep the shape in the middle, fitted to it, so
  turning the layout never changes the shape's size on screen.
- **Drawn shapes** (2026-12-18): a small vector editor with lines, arcs and curves; saved shapes
  belong to the project and are offered with the built-in shapes. No convexity check.
- **Tree skirts** (2026-12-29): User Story 5.

## User Scenarios & Testing

### User Story 1 - Pick a quilt shape (Priority: P1)

A quilter wants a round table topper: a 36 in circle cut from a block layout.

**Independent Test**: New quilt, layout Horizontal, Shaped quilt, Circle, Table topper (36 in). The
design shows whole blocks trimmed to the circle; the Layout tab can change it to a hexagon and
back.

**Acceptance Scenarios**:

1. **Given** the quilt wizard's Layout step and the quilt editor's Layout tab, **Then** a toggle
   switch picks **Shaped quilt** or **Reference overlay** in place of today's reference overlay
   settings. Reference overlay is today's target size outline; Shaped quilt offers the shapes
   (Concepts), each pictured as this layout cut by it. In the Layout tab the panel shows the
   shape and its settings, and a **Change shape** button opens the same shape cards in a dialog.
2. **Given** a shape, **Then** every space it touches is made whole and the quilt is trimmed
   straight along the outline (straight sides and true arcs); the layout under it is only as big
   as the shape needs.
3. **Given** a target size with an outline (spec 006), **Then** the quilter can use that outline as
   the quilt shape (later, with drawn shapes, FR-009).
4. **Given** the shape is placed or the layout turned, **Then** the shape stays the same size and
   upright on screen and the layout moves under it, so the quilter picks which part of the design
   shows; its middle snaps to the layout's points (Decisions, Place). In the Layout tab the shape
   is placed by dragging on the Layout tab's picture.
5. **Given** a diamond, a regular polygon or a hexagonal tree skirt, **Then** Turn
   the shape switches it the other way up and back.
6. **Given** an irregular polygon, **Then** its sides' lengths and corners' angles can be typed.
7. **Given** a quilt with blocks set, **When** the shape is moved, resized or changed, **Then**
   nothing set in the layout is lost: the blocks stay with the layout and only the cut changes.
   Blocks the shape no longer covers are kept, hidden, and come back when it covers them again;
   undo puts the shape back.

---

### User Story 2 - Borders and binding follow the shape (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a straight-edged shaped quilt with borders, **Then** each border runs around the
   outline at its width, growing out from it: mitred at every corner (Mitered), or butted at
   every corner with the side nearer level (Long horizontal) or upright (Long vertical) running
   through, going round like a pinwheel where both sides lean alike.
2. **Given** a curved shape, **Then** it takes no borders for now and binding is noted as bias
   binding with its length.
3. **Given** a polygon, **Then** pieced border styles work side by side as on a rectangle, with
   corner treatments at each corner where the style allows it (in this release, owner
   2026-12-29), at whatever angle the corner has.
4. **Given** a border too wide for the shape (it would close up a corner), **Then** the quilter is
   told and the border isn't drawn past it.

---

### User Story 3 - Print and count a shaped quilt (Priority: P1)

**Acceptance Scenarios**:

1. **Given** whole blocks trimmed straight, **Then** cutting is for the whole blocks, as on a
   rectangle, and the print options offer two ways to show the trim, each switched on or off:
   - **Trim diagram**: the outline over the quilt diagram with what's needed to mark it (a
     circle's radius from its middle, polygon side lengths, where each corner sits from the
     nearest block corner).
   - **Edge cutting templates** (their own print section, owner 2026-12-30): an assembly guide
     page (the quilt with each trimmed block lettered E1, E2…), then each block the outline
     crosses, full size, with its trim line on it, to lay on the sewn block; blocks trimmed alike
     share one.
   - Plain borders round the shape are cut as strips in the rotary cutting chart, their ends
     trimmed after sewing (owner, 2026-12-30).
2. **Given** yardage, **Then** it counts the whole blocks cut, plus borders and binding around the
   outline.
3. **Given** the print, **Then** the quilt's size is shown as the shape and its size (a 36 in
   circle), with the outline's length for binding.

---

### User Story 4 - EPP quilts use the same shapes (Priority: P2, later)

1. **Given** an EPP quilt (spec 027), **Then** Cut to size and Custom trim offer the same shapes, and
   Auto-close closes up to the shape's straight sides.

---

### User Story 5 - Tree skirts (Priority: P1)

A quilter wants a skirt for a 7 ft tree.

**Acceptance Scenarios**:

1. **Given** the shapes, **Then** a **round tree skirt** (a circle) and a **hexagonal tree skirt** (a
   hexagon) are offered, each with a hole in the middle and a slit from the hole out to the left:
   a keyhole. The hexagonal skirt's hole is a hexagon standing the same way as the skirt.
2. **Given** a tree skirt, **Then** it is sized by a **tree height** slider, from 3 ft to 15 ft (1 m
   to 5 m in a metric project), in place of the sizes by use: skirt across = 3.5 in per foot of tree
   + 17 in, to the nearest 6 in (15 cm). A 7 ft tree gets a 42 in skirt.
3. **Given** the cutout, **Then** the hole is 5 in across and the slit 1 in wide (12.5 cm and 2 cm
   in a metric project); a hexagonal hole is measured across its corners, as the skirt is.
4. **Given** a hexagonal tree skirt, **Then** it starts side up; Turn the shape stands it on a point
   and back, the slit kept on the left.
5. **Given** a hexagonal tree skirt with borders, **Then** they go round its outside only and the
   slit runs out through them; the hole stays as it is. A round tree skirt takes no borders (User
   Story 2).
6. **Given** binding, **Then** its length runs round the outside, along both sides of the slit and
   round the hole.

### Edge Cases

- **Tiny slivers**: patches trimmed to very thin slivers at the outline are flagged, as narrow pieces
  are in construction checks (spec 029).
- **Layouts without columns and rows** (strip quilts, custom sets): Reference overlay only for now;
  the toggle's Shaped quilt side is off, with the reason (FR-010).
- **Irregular polygon that crosses itself or doesn't close**: not usable; the editor says why.
- **Changing shape**: undoable; nothing in the layout is lost, only the cut changes.
- **Switching to Reference overlay and back**: the shape is kept, and comes back as it was.
- **Loaded files**: an invalid shape falls back to the rectangle with a report (spec 003).

## Requirements

- **FR-001**: A quilt MAY have a shape (Concepts); without one it is a rectangle. It is set in the
  wizard's Layout step and the Layout tab, where the shape interface MUST replace the reference
  overlay one, with a toggle switch between Shaped quilt and Reference overlay (and search entries
  for it and the shape's actions, spec 067).
- **FR-002**: A shaped quilt MUST be every layout space the shape touches, whole, trimmed straight
  along the outline with true edges (straight and arcs), the layout only as big as the shape needs.
- **FR-003**: Straight sets and on-point layouts (On-Point, Variable Point, Diamond Point) MUST take
  a flow angle, as One Patch does, so the layout turns under a shape; rectangle quilts get it too,
  trimmed to the rectangle (owner, 2026-12-29).
- **FR-004**: Borders and binding MUST follow the shape (User Story 2).
- **FR-005**: Printing, cutting and yardage MUST use the whole blocks and the outline; the print
  options MUST offer a trim diagram with measures and edge cutting templates (User Story 3).
- **FR-006**: The project format MUST gain a version with the quilt shape and the flow angle on
  every layout that takes one, with a migration (existing quilts have no shape).
- **FR-007**: Tree skirts MUST be offered as in User Story 5.
- **FR-008**: EPP quilts (spec 027) SHOULD later offer the same shapes for their edge (User Story
  4, not in this release).
- **FR-009**: Drawn shapes SHOULD later be made in a Shape editor built from the block editor's
  drawing tools and saved in the project, and a reference overlay's outline SHOULD then be usable
  as the quilt shape (not in this release).
- **FR-010**: Shaped quilt MUST be offered on every layout with columns and rows (straight set,
  on-point, Diamond Point, One Patch, Shaped Blocks, Baby Blocks). The other layouts (strip quilts,
  custom sets) MUST get shaped quilts too, later; until then their toggle's Shaped quilt side is
  off, with the reason.

### Key Entities

- **QuiltShape** (on a quilt): kind, size across, sides (polygons), the other way up (Turn the
  shape), corners (irregular), the tree skirt's hole and slit, and where its middle sits on the
  layout.
- **Drawn shape** (in the project, later): a name, an outline of lines, arcs and curves, the size it
  was drawn at.

## Success Criteria

- **SC-001**: A quilter makes a 36 in round topper from a block layout in under 2 minutes.
- **SC-002**: The trimmed outline on screen and in print matches the shape's size within 0.5 mm.

## Assumptions

- Ovals (a stretched circle) and curved irregular polygons are later.
- A tree skirt's keyhole is one outline (the slit joins the hole to the outside), so a quilt still
  has no holes.

## Out of Scope

- Quilts with holes (other than a tree skirt's keyhole), and 3D quilts (spec 027 later releases).
- Borders on curved shapes, for now; pieced borders along curved sides.
- EPP quilt edges (User Story 4) and drawn shapes (FR-009), for now.
