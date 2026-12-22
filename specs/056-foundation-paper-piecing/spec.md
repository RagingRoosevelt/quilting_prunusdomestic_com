# Feature Specification: Foundation Paper Piecing (FPP)

**Feature Branch**: `TBD` (target 0.11.0; was 0.12.0, owner 2026-11-26)

**Created**: 2026-11-10

**Status**: Draft. Prototypes done; the owner chose prototype I's way of working (2026-12-04, below).
Not implemented.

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
  reference image and its size and position should be controllable from the layout tab." (The
  picture moved to the Draw tab's Picture step on 2026-12-04, below.)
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

### Session 2026-12-04 (owner, after the prototypes)

Prototypes: `prototypes/fpp/` on branch `proto/fpp-sections` (worktree `../Kits Quilts fpp-proto`).
Pages A to F tried ways to section and number a block; G and H drew over a picture with
sewability feedback; I put it all in steps. Owner: "ok, I like what we have put together. let's
capture this as requirements". So the FPP editor works as page I (`i-design.html`, `i-design.js`)
does, with these changes:

- Where things live: "I want the picture, carve, detail, and sections steps to live under the FPP
  block editor's "Draw" tab. color will of course live under the color tab. we don't need a 3d
  print tab for FPP."
- Placing the picture: "having resize handles and a drag handle" on the canvas, not sliders ("I
  think the slider approach we're doing now is cludgy").
- On/off settings are switches: "the toggles we have in this FPP block interface should be
  switches."
- No picture edge settings: "with the drawing aids we introduced, I don't think we need the edge in
  picture tool (edge strength, smoothing, show edges)". The edge finding behind edge snapping and
  the helpers keeps fixed settings.
- No JSON export or import: "we can also ditch the export/import json since we have that handled
  with block import/export."
- No zoom, pan or fit buttons: "we have mechanisms for users to do that on their own" (pinch,
  wheel, drag, as in the block editor).
- Suggested cuts and lines are added by tapping them on the canvas: "tapping on a suggested cut
  should add the cut, it shouldn't be based only on the buttons in the sidebar."
- Section and number pickers light up patches: "hovering/long-pressing a section picker button
  should highlight the patches of that section. hovering over a sewing number should highlight that
  section's sewing number."
- Where controls go: "everything except for the carve/detail tools (line, vertex, split, delete, undo, redo,
  clear) need to go in the right hand sidebar." Those tools sit on the canvas's tool row.
- Earlier, while trying page I (2026-12-04): nothing splits a line on its own; a Split tool does it
  ("we should instead add a "split" tool"). Drawn lines run on to the next line or edge ("the
  lines should extend all the way till they intersect an edge or other line"). Level and plumb
  snapping goes only to the nearest node each way. Sections can be painted on without numbers
  (a ⛔ number and a paintbrush by the Section heading). Labels are sized for the screen and fit
  their patch ("the labels should scale with the zoom level"). Patches show no colours until the
  Colour step. A sewing number shows only once the one before it is placed ("don't pre-maturley
  show the section numbers until a number's predecessor has been used"). Picture opacity is there
  in every step; the picture's other settings only in its own step. Colours show as chips with a
  swatch, the code and patch count stacked, and a remove button.
- Answers (2026-12-04): the block's size and shape stay in the **Layout** tab. Nothing splitting on
  its own is FPP's: "we won't modify behavior of other blocks. it's crucial for FPP since straight
  lines need to be preserved for it to remain sewable. let's leave it as an open question for other
  block types." Snapping defaults are the prototype's for now ("I'll play with the prototype some
  more for snapping defaults but let's go with what it has as defaults for now"). Patch-colour
  transparency stays, in the Colour tab ("keep patch color transparency in color tab").
- Picking the type: "in the new block wizard and in the details for a block editor, we'll add a
  multi-position sliding switch for "standard" and "FPP". it'll go right above the shape
  selector." The Data block switch was first to show only for Standard blocks, then: "let's leave it
  as a toggle for FPP too", so FPP blocks can be data blocks as well. The switch is only in the
  New block wizard: "we don't need to be able to change type in the details, you can scratch that
  part".
- FPP data blocks: "FPP data block will blend the color tab that other data blocks use with the FPP
  color tab. the only thing we need from the FPP color tab is the reference image opacity." So an
  FPP data block's Colour tab is the data blocks' one (spec 025) plus the reference picture's
  opacity; the FPP palette tools don't apply. "sections and sewing numbers work as any other FPP
  block. colors are a seperate system from sewing order. like with other data blocks, the user can
  specify if they're defining a day, week, or month data block."
- Printing FPP data blocks: "if a fpp data block is defined as a day block, then it would print as
  it's own foundation. if it's a week block or month block, then it would print as a week or month,
  not as a single day." So a data block's foundation is the whole block it's defined as.
- The picture's placement is kept relative to the original: "we want to save the picture position
  and scale based on the origional picture the user uplaoded in case they want to upload it again
  to increase resolution, we'll be able to position it in the same position again" (as decided
  2026-11-28, now with the canvas handles: what the handles set is stored against the original).

### Session 2026-12-04 (owner): background removal (trial)

- Owner: "Can we add a background removal tool to the picture tab in fpp? Is there a model we can
  bundle with the app, license wise?", then "Can you try adding the u2netp option?" Tried on branch
  `fpp-bg-removal`: U²-Net small (`u2netp`, Apache 2.0; ONNX form from rembg, MIT) run with
  onnxruntime-web (MIT). Then (owner): "let's do the mask route. And in the picture tab, add the
  ability to paint on the mask either with or without the background removal running first". The
  reference picture gets a `mask` (an image whose transparency hides the background, stretched over
  the picture, kept with the same original on re-upload). In the Picture step: **Move** (the
  handles), **Keep** and **Remove** brushes with a brush size, **Remove the background** (makes the
  mask), **Clear the mask**, and a **Hide the background** view switch. Each stroke is one undo
  step. The hidden part shows in a color and opacity the quilter picks: in the Picture step while
  painting, or whenever the background is hidden (owner: in Move it "only shows as black"); in the
  other steps it is clear, so patches show. Owner: "we should factor in the mask": with the background hidden, the picture helpers read
  only what shows (no colors or edges on hidden pixels; Outline areas stop at it), and Carve counts
  the hidden part as one color to cut away (needing 98% purity, so cuts don't bite into what
  shows), so its cuts trace round the subject. Then (owner, on a cut that bit into a handwheel and one that stopped
  short): cuts of hidden background are no longer nudged onto picture edges; each is moved in until
  it rests against what shows (picture-pixel exact, a few stray pixels let through) and turned up
  to ±6° to cut off the most. Other cuts keep the edge nudge only when the piece cut off stays as
  pure as Purity asks.
- Open: the model and runtime (about 8 MB compressed) download on first use and are then cached,
  which is outside the constitution's offline rule (Principle II allows only library repositories
  and gists). Either amend the constitution for this, or put them in the offline download.

### Session 2026-12-08 (owner's test round)

- Carve and Detail say what each is for: Carve works in from the outside, cutting away big areas of
  one solid color, ideally edge to edge; Detail refines the actual shapes, checking the Sections
  step now and then that the design can still be pieced (owner's note after TC-404).
- A suggested picture-edge line stops where it first runs alongside a drawn line (meeting it at a
  shallow angle) instead of running over it (TC-406: "seems like it should cut off at the existing
  line?"); `stopAlongside` in `model/fpp/detail.ts`.
- A quilt with FPP blocks: their fabric counts in the yardage estimate, but their patches are left
  out of the rotary cutting chart, since that cutting happens as each piece is sewn (owner's note
  after TC-422). `Piece.fpp` from `quiltPieces`.
- Owner, 2026-12-08: "let's update FPP blocks to occupy their own tab ... we won't need the new
  block dialog to have the switch from standard to fpp", "in the same sense that EPP does", "the
  same list structure that standard blocks have". The sketchbook has an FPP tab (after Blocks)
  with the Blocks tab's list (filters, My FPP blocks, library sections, card menus) showing only FPP
  blocks; the Blocks tab shows only standard ones. New FPP block makes one; the New block dialog
  has no type switch.
- Owner, 2026-12-08: "let's add snapping points to the FPP carve/detail editor like we have in the
  block editor. let's also change the default snap type for both interfaces to divisions instead of
  step". Grid points (on at first) show as dots in Carve and Detail; app setting `fpp.snap.gridMode`
  Step (`gridIn`) or Divisions (`divisions`, 3 × 3 at first, over the outline's box). New standard
  blocks start on Divisions too (blocks keep what they saved). A shaped FPP block (triangle,
  diamond, hexagon) gets the block editor's triangle grid instead (`fpp.snap.perSide`, 4), drawn as
  faint lines (owner: "I have a diamond FPP block but I'm getting a weird rectangular snapping
  grid"). The Snapping panel: Nodes, then a Grid subsection and a Guides subsection (lines, in
  line, level or plumb, angle, picture edges); no gravity rings (owner: "let's remove the "show
  gravity rings"").
- Owner, 2026-12-08: "I'm fine with not keeping a reference to the image name when exporting without
  the picture but we should keep a record of position and scale when exporting, even when exporting
  with no image". Leaving the picture out keeps `fpp.placed` (the original's pixel size and its
  `frame`, no image or name); a picture of that pixel size added again goes back there (by size
  alone), any other is fitted to the block. Adding a picture drops `placed`.
- Copy in another shape: the arrow keys nudge the block on the new shape (1% of its size, Ctrl or ⌘
  10%) (owner's notes after TC-411 and TC-435), and Center beside the scale puts it in the middle
  at its scale (Reset: middle at 100%).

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

1. **Given** the sketchbook's **FPP** tab, **When** New FPP block, **Then** an FPP block is made,
   with a shape (square, triangle, 60° diamond, hexagon) and a finished size, as other blocks have.
   (Revised 2026-12-08: FPP blocks have their own tab, listed like the Blocks tab; the New block
   dialog has no Standard/FPP switch.) The **Data block** switch stays for both types.
   The type can't be changed later, so a block's Details tab has no type switch. It's drawn with the
   same seam-line tools as other blocks, plus FPP's own (reference image, sections and sewing
   order, sewability). An FPP block stays FPP and an ordinary block stays ordinary: there's no
   converting between them.
2a. **Given** an FPP block, **When** the quilter makes a copy, **Then** the copy can take another
   shape, its seams stretched to the new size and cut to the new shape's outline; the original
   keeps its own. Sections and sewing order are kept where their patches still exist, and marked
   for review.
2. **Given** an FPP block, **Then** its editor has a **Layout** tab with the block's size and shape,
   and its **Draw** tab starts with an optional **Picture** step for the reference image: add or
   replace the picture, size it with resize handles on the canvas and move it with a drag handle,
   and switch it on or off (2026-12-04: no sliders; this replaces placing it from the Layout tab).
3. **Given** a reference image, **Then** the patch colors and the reference each have their own
   transparency, and the reference draws above or below the design (both view settings of the
   quilter's, kept in the app's settings, not with the block). Wherever it's drawn, taps and drags go to the
   design.
4. The reference image is saved with the block in the project, and never printed or drawn in
   quilts.
4a. **Given** a picture to use as the reference, **When** it's imported, **Then** the quilter picks
   how far it's downscaled, seeing a preview at that size before committing, and can crop it.
4b. **Given** a reference image, **Then** the block keeps its crop, position and scale in terms of
   the original file the quilter uploaded (its file name and size in pixels, the crop within it,
   and where and how big it sits on the block, as set by the canvas handles), not of the
   downscaled copy. **When** the quilter imports the original again with another resolution, **Then** the
   new picture takes the same crop, position and scale. A picture whose file name or pixel size differs
   from the original's is still used, with a warning saying which differs.
5. **Given** an FPP block with a reference image, **When** it's exported as a `.rrqbl` or added to
   My library, **Then** the quilter is asked whether to include the reference image; without it,
   the block goes with no reference. **When** a pack is built, **Then** reference images are left
   out unless the quilter chooses to include them.

### User Story 1 - Draw an FPP block in steps (Priority: P1)

The FPP editor's **Draw** tab works in four steps, picked at the top of the right-hand sidebar:
**Picture** (optional), **Carve**, **Detail** and **Sections**. Its **Colour** tab is the fifth
(User Story 1a). There's no 3D Print tab. As prototype I (2026-12-04).

**Independent Test**: New FPP block, square 10 in. Add a photo, drag its handles to fit it. In
Carve, tap the biggest suggested cut three times. In Detail, draw lines along the picture's edges
with the Fit helper. In Sections, use the hypergraph suggestion, or paint sections and number
them. Every section shows as sewable and the join order reads "Join A + B".

**Where controls go**: the canvas's tool row holds the drawing tools: Line, Vertex, Split, Delete, Undo, Redo
and Clear. Everything else (steps, helpers, snapping, suggestions, pickers, status) is in the
right-hand sidebar. On/off settings are switches. Zoom and pan are by pinch, wheel and drag, with
no buttons.

**Picture**

1. **Given** the Picture step, **Then** the quilter adds a picture (downscaling picked with a
   preview, as in User Story 0), places it by dragging a handle and sizes it by resize handles on
   the canvas, and sets whether it shows and whether it draws below the patches. Its opacity is
   there in every step. The step is optional: every step works without a picture, except the
   helpers that read it.

**Drawing (Carve and Detail)**

2. **Given** the Line tool, **When** the quilter drags, **Then** a line is drawn between the snapped
   ends. Each end that isn't on a line runs on, straight, until it meets a line or the outline
   (shown faintly while dragging; a switch turns it off).
3. **Given** lines that cross or end on each other, **Then** none is split. A node can sit along a
   line without splitting it: it slides along that line when dragged (until pulled well away), and
   moves with the line when the line's ends move. Stretches along a line already drawn aren't drawn
   twice.
4. **Given** the Vertex tool, **Then** dragging a node moves it, with its lines; pressing elsewhere
   places a node; dropping a node on another joins them. Nodes on the block's outline slide along
   their side; the corners stay.
5. **Given** the Split tool, **When** the quilter taps a line, **Then** it's split there (at a
   crossing if one is near). **When** they tap a node sitting along a line, **Then** that line is
   split at the node.
6. **Given** the Delete tool, **When** the quilter taps a node or a line, **Then** it goes. A node
   between two lines joins them into one straight line. The outline stays.
7. Undo and redo cover every change, with Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y.
8. Nodes show what they are: split or bent (white), sitting along a line (blue diamond), a loose end
   (orange), alone (grey), a corner (black square).
9. **Snapping**, each kind with a switch and a gravity in screen pixels (degrees for angles), with
   the value shown: nodes (corners, ends and crossings), grid points (spacing set), onto lines, in
   line with other lines, level or plumb with the nearest node each way, line angle in set steps,
   and picture edges. Nodes win, then grid points, then two guides meeting, then the nearest single
   guide or picture edge. While dragging, guides are drawn and the readout names the snap and the
   line's length and angle. Defaults, the prototype's for now: nodes 14 px, grid off (0.5 in),
   lines 10 px, in line 8 px, level or plumb 8 px, angle ±4° in 15° steps, picture edges 8 px.
10. The status says, as the drawing changes: patches, lines and loose ends, whether it sews as one
    section (and how many orders) or needs sections and why (a cycle or overlapping seams), and how
    many crossings or Y junctions there are (seams must end in a T).

**Carve**

11. **Given** the Carve step with a picture, **Then** the app suggests up to six straight cuts right
    across a patch that each cut off the biggest area of one colour, from the outside in: per
    patch, strips across it in many directions are walked in from each side while each strip is
    one colour (a **colour range** and a **purity** setting), and the cut is nudged onto the
    strongest picture edge. They show as numbered dashed lines, also listed in the sidebar with
    the share of the patch and area they cut off; hovering one shows the area. Patches already one
    colour are ticked.
12. **When** the quilter taps a suggested cut on the canvas (or its entry in the sidebar), **Then**
    it's added. **Add the biggest** adds the first. Suggestions can be switched off.

**Detail**

13. **Given** the Detail step, **Then** a helper is picked from a list: **Suggest lines along picture
    edges** (straight edges found in the picture, run on to the lines they meet, tapped on the
    canvas to add); **Fit each line I draw to the picture edge** (a rough line moves onto the best
    straight edge within a band, its ends staying on what they started and ended on); **Tap a colour
    area to outline it** (straight lines round it, by a colour range and a simplify setting,
    sharing edges already drawn); or **None**.

**Sections**

14. **Given** the Sections step, **Then** a suggestion is offered by the approach picked: **Seam
    hypergraph** (Leake et al.; the default: one section when it sews as one, otherwise straight-cut
    sections each ordered by the hypergraph), **Straight cuts** (fewest sections), or **Grow
    sections from a patch**. **Another** steps through alternatives; **Show suggestion** previews it
    in place of the labels (on by itself when the approach changes or Another is pressed); **Use
    this suggestion** applies it. When an approach finds none, or gives up on a big design (time
    limited), it says so and offers to switch to Grow sections. Then (owner, 2026-12-04: "move the
    seam hypergraph and grow sections into buttons. and they should work only on the unset
    patches. they should still show a proposal that has to be accepted"): two buttons, **Seam
    hypergraph** and **Grow sections** (Straight cuts dropped: the hypergraph approach falls back on
    it), each proposing sections for the unlabelled patches only, shown faded after the quilter's own
    letters; **Use it** adds them after the quilter's sections, **Another** and **Cancel**. With sections
    labelled, Seam hypergraph considers only the open patches (owner: "treat any pre-existing
    sections as a monolith and not assess the other sections for completeability ... propose a
    solution focused on them"): the quilter's sections are neither checked nor cut round. Every Sections status message has a **Show** button marking it on the
    block (owner: "any messages that are produced there need to be accompanied by a button to
    highlight the issue"). Near-straight junctions (under 5°, a straight line drawn slightly bent,
    as the prototype's export had) are reported with **Straighten**, which slides each node along
    its crossing line onto the straight line. When sections don't join, the status names the pairs
    of touching sections that never can (shared seam bent, or its line running through one). Owner, on
    joining part of a section before its last pieces ("attaching the partially assembled K to J
    before attaching K7, K8"): that is the same as those pieces being a section of their own, so
    the app tries each single split by itself 0.6 s after the labels stop changing (about 0.3 s on
    85 patches) and offers one that lets everything join, else the one that clears the most such
    pairs (owner: "can't it see if a split improves the situation? to decide if it should offer
    one"); the split-off pieces become as few sections as sew, or one each, whichever clears more;
    later letters move up (owner: "offers to split the section and slide all the section labels
    up"). Letters go on past Z (AA…ZZ); long groups in the join order show as ranges (A–J, L). The sewing and
    joining checks count a point within 0.01% of the block (0.001 in on 10 in) as on a line (it was
    0.000001): the owner's straight line under Q and O, drawn 0.00009 in off, failed "KL + OPQ". A
    **Straighten** tool (T) on the Draw tools (owner: "click on one line and then the other and
    they'll be joined. any connections are maintained and any vertices ... attached to the line
    along its length (nudged from their original spot if needed)"): the fewest lines linking the
    two, end to end, become one line between the outer ends (`joinLines`); nodes between slide
    along their other lines onto it and sit along it, riders follow, a node left with no lines
    goes. **Show almost-straight lines** (a view setting, owner: "an almost-straight-line
    detector/highlighter option") marks in orange two lines meeting at a bend under 5° with the
    node more than 0.01% of the block off the line between their far ends (`slightBends`), with a
    count under the switch. Printing (first part, owner 2026-12-05: "for FPP templates, all patches in a
    section print together. no seam allowance is present between them but we do have SA around
    the outside of the section"): the Templates printout of an FPP block (alone or in a quilt)
    prints one template per section (`model/fpp/print.ts` `sectionPieces`: the patches' outlines
    merged, shared edges becoming the seams inside), labelled by sewing number, the project seam
    allowance round the outside; the key labels patches A1, A2… Printed on its own, an FPP block's first page is a
    title page laid out like a quilt's (picture, title, author, size, based-on, notes), with no
    patch labels or fabric list, in place of the block page (owner: "FPP blocks need a title page
    ... similar layout to the quilt title page"). Its printout's parts (print setting `fppSections`): Title page,
    Yardage estimate (the quilts' estimate, no backing or binding), Assembly map (sections tinted,
    outlined and lettered, patch seams faint, the join order under it), Templates; no rotary
    cutting chart (owner: "let's skip a rotary cutting chart altogether but let's still do a
    yardage guide and show an assembly map before we have the templates pages"). Section templates
    pack densely in letter order (each in the first spot it fits on the page), their labels sized
    and turned to fit inside their own patches. Sections bigger than a page print across sheets as spec 059 describes
    (poster printing, aid choices and positions kept with the block in `fpp.poster`). (Owner, 2026-12-04: "why does seam
    hypergraph take so long". The straight-cut search, which the hypergraph approach falls back on
    when the block needs sections, tested each part by trying sewing orders from the first piece,
    exponential when there is none; it now peels pieces off from the last, backing up when needed,
    and an 85-patch block settles in milliseconds. The sewing check takes its line from the longest
    shared edge, so a short one's rough direction no longer makes it depend on patch order.)
15. **Given** the section pickers (A, B, …) and the sewing-number pickers, **When** the quilter
    picks a section and taps patches, **Then** each tap places the picked number and moves on to
    the next. Picking a section picks its lowest unused number. A number shows only once the one
    before it is placed in that section.
16. **Given** the ⛔ number, or the paintbrush by the Section heading, **When** the quilter drags
    over patches, **Then** the section is painted on without numbers; **Number painted sections**
    numbers each in an order that sews. Erasing labels works by tapping or dragging.
17. **When** the quilter hovers or long-presses a section picker, **Then** that section's patches
    light up. **When** they hover a sewing number, **Then** the patch with that number in that
    section lights up.
18. **Given** labels, **Then** each section is checked as it's labelled: a patch that can't be sewn
    on next is outlined red; a painted section says whether some order sews it; the status lists
    unlabelled patches, skipped numbers, and how the sections join ("Join A + B, then AB + C") or
    that they don't join along straight lines.
19. Labels are sized for the screen and fit their patch: small patches get small labels that grow
    readable as the quilter zooms in.

### User Story 1a - Colour an FPP block (Priority: P1)

0. **Given** an FPP data block (day, week or month, picked as for other data blocks), **Then** its
   Colour tab is the data blocks' Colour tab (spec 025) with the reference picture's opacity
   added; the palette tools below are for ordinary FPP blocks. Its sections and sewing numbers work
   as any FPP block's: colours and sewing order are separate. It prints as the block it's defined
   as: a day block as one day's foundation, a week or month block as the whole week or month, not
   day by day.
1. **Given** the **Colour** tab, **Then** the quilter can pick a number of colours from the picture
   (its main colours, darkest first); each colour is a chip with a large swatch,
   its code and its patch count stacked, and a button to remove it (its patches lose it).
2. Painting is the block editor's (owner: "the same general color system for fpp blocks as we do
   elsewhere since we'll need to support painting from palettes"): the Paint, Spray and Eyedropper
   tools with any colour or fabric from the palette tray, and a chip picks its colour there. Paint
   also drags over patches (one undo step). Colours are added in the tray, as on other blocks.
   **Fill every patch from the picture** gives each patch the colour nearest the picture
   under it.
3. Section labels can show over the colours (a switch), and the patch colours have their own
   transparency (a view setting, 2026-11-28) for comparing with the picture. The status lists each
   colour's patches and finished area, for fabric.
4. Patches show no colours in the Draw tab's steps (section tints only in Sections).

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
- Big designs: section and order searches grow fast with the number of patches (79 patches
  searched for minutes and hung the prototype). Every search has a time limit and says when it gave
  up. Thin sliver patches mustn't slow carving down.
- A suggestion found while labels are placed must be the current one (the prototype once applied a
  stale one).

## Requirements

- **FR-001**: The FPP editor's Draw tab MUST offer the Picture (optional), Carve, Detail and Sections
  steps of User Story 1, and its Colour tab User Story 1a; FPP blocks have no 3D Print tab. The
  Sections step proposes sections and sewing numbers by a chosen approach and lets the quilter
  change them by tapping or painting, showing which sections are sewable and how they join.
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
- **FR-006**: An FPP block MUST support a reference image, chosen in the Draw tab's Picture step
  and sized and positioned on the canvas with resize handles and a drag handle (2026-12-04; was the
  Layout tab), and turned with a Rotate tool (between Move and Mask), in steps of 15° by default,
  stored as `reference.rotate` (owner, 2026-12-16; rrq v16, rrqbl v7, rrqlib v11): shown or hidden, its own transparency
  and the patch colors' own transparency, drawn above or below the design; drawing only (all
  interaction goes to the design), saved with the block in the project, never printed or shown in
  quilts. A `.rrqbl` export and adding to My library MUST ask whether to include it; packs leave it
  out by default, with a choice. Transparency and above or below are the quilter's view settings
  (app settings).
- **FR-006a**: Importing a reference picture MUST let the quilter choose its downscaling, with a
  preview before committing, and crop it. The block MUST keep the crop, position and scale relative
  to the original uploaded file (recognized by file name and pixel size), so re-importing the
  original at another resolution puts it in the same place at the same size; a mismatch warns but
  never blocks.
- **FR-005a**: The New block wizard MUST show a sliding switch for the block type (Standard or FPP)
  right above the shape (not in a block's Details: the type is fixed). The Data block switch stays for both types, with its day, week or month choice.
- **FR-007**: An FPP block MUST stay FPP and an ordinary block ordinary (no converting). An FPP
  block's shape MUST be changeable only by making a copy in another shape: the quilter moves and
  scales the block (seams, patches, picture) on the new shape, unstretched, before what falls
  outside is trimmed; the old edge becomes seams inside it (owner: "let that tool let you
  re-position and scale everything before the extra is trimmed").
- **FR-008**: FPP blocks MUST be drawn with the tools of User Story 1 (Line, Vertex, Split, Delete,
  Undo, Redo, Clear on the canvas's tool row), where nothing splits a line unless the quilter
  splits it (straight seams must stay straight to stay sewable; ordinary blocks' tools don't
  change), plus the reference image, sections and sewing order, and the sewability check.
- **FR-009**: Snapping MUST offer each kind of User Story 1 with its own switch and gravity, shown as
  a value.
- **FR-010**: Carving and detail suggestions MUST be added by tapping them on the canvas, as well as
  from the sidebar.
- **FR-011**: Section pickers MUST highlight their section's patches on hover or long press, and
  sewing-number pickers their patch on hover.
- **FR-012**: Everything but the drawing tools MUST be in the right-hand sidebar; on/off settings
  MUST be switches; there are no zoom, pan or fit buttons, no picture edge settings, and no JSON
  export or import (block import and export cover it).
- **FR-013**: Every search for sections or sewing orders MUST be time limited and say when it gave
  up; the editor MUST stay responsive on designs of 100 patches.

## Questions for the owner

- Ordinary blocks: should their seam-line tools also stop splitting lines on their own (with a
  Split tool)? Left open; FPP does it now and ordinary blocks don't change (owner, 2026-12-04).
- Snapping defaults: the prototype's for now; the owner is still trying values.

## Success Criteria

- **SC-001**: Printed foundations measure within 0.5 mm of the block's finished seams.
- **SC-002**: For starter blocks tagged Foundation paper piecing, the proposed sections are all
  sewable.

## Out of Scope

- Freezer-paper and other foundation methods; curved FPP.
- A 3D Print tab for FPP blocks (owner, 2026-12-04).
