---
title: Foundation paper piecing blocks
order: 42
summary: Draw an FPP block over a picture in steps, then set its sections and sewing numbers.
---

A **foundation paper piecing** (FPP) block is sewn onto paper printed with its seam lines, one
piece at a time in number order. Each piece covers a straight line across what is already sewn, so
an FPP block is drawn only with straight seams, and the app checks as you go whether it can be sewn.

FPP blocks have their own **FPP** tab in the sketchbook, laid out like the **Blocks** tab: your
FPP blocks first, then the libraries' ones. To make one, choose **New FPP block** there. The type
stays with the block. FPP blocks have the **Details**, **Draw**,
**Color**, and **Print** tabs.

## Drawing in steps

The **Draw** tab works in four steps, picked at the top of the sidebar.

**Picture** (optional). Add a picture of the design to draw over: a photo of a quilt, or a pattern.
Choose how large a copy to keep, with a preview. Drag the round handle in its middle to move it and
a corner to size it. To turn it, pick **Rotate** (between Move and Mask): drag around the picture,
or use the turn buttons, in steps of 15 degrees or a step you choose; **Straighten** turns it back. With **Move**, **H-center** and **V-center**
center the picture across or up and down the block. **Remove the picture**, under the file field,
takes it off the block (also **Remove picture** in the block's card menu on the Project page); its
place and turn are kept, so adding the same picture again puts it back where it was.
**Show picture**, **Picture below the patches**, and the picture's opacity are
your own view settings. The picture is kept with the block in the project but never prints or shows
in quilts. Adding the same file again later at another size puts it back in the same place.

To hide a busy background, use **Remove the background**, or paint it yourself with the **Mask**
and **Reveal** brushes (switch back with **Move**). In the Picture step the hidden part shows in a
color you choose, at an opacity you choose, so you can still see what is under it. In the other
steps it is left clear. **Clear the mask**
shows the whole picture again, and **Hide the background** switches the mask on and off.

While the background is hidden, the helpers read only what shows: **Carve** cuts the hidden part
away round the design (its cuts have a checkered chip), and edges, outlines and colors from the
picture leave the hidden part out.

**Carve**. The app suggests straight cuts right across a patch that cut off the biggest area of one
color, working in from the outside. Tap a dashed cut on the block (or its button) to add it.
**Color range** sets how different a color can be and still count as the same, and **Purity**
how much of each strip along a cut must be that color. Patches already one color get a tick.
Start from the outside and remove big chunks of solid color first, ideally with lines that run
from one edge of the block to the other.

Lines drawn in Carve are **carve lines** and lines drawn in Detail are **detail lines**. Each kind
has its own color, picked to stand out on the picture; the Line tool and the step's name take the
color of the lines it draws. The Carve step shows only the carve lines. In Detail, **Make a
carve line** (C) turns a detail line into a carve line, as long as both its ends sit on carve lines or
the edge of the block (other detail lines meeting there don't matter). In Carve the same tool, **Make a detail line**, turns a carve line back into a
detail line, as long as no other carve line ends on it. Blocks drawn before count every line as a carve line.

**Detail**. Here you refine the actual shapes of the design. Check the **Sections** step now and
then to see that the design can still be pieced. Pick a helper for the finer lines:

- **Suggest lines along picture edges** offers straight edges found in the picture. Tap one to add it. A suggestion stops where it meets a line you've drawn.
- **Fit each line I draw to the picture edge** moves a rough line onto the edge it follows.
- **Tap a color area to outline it** draws straight lines round the area you tap.

**Sections**. Split the block into sections and number its pieces (see below).

## Drawing tools

The tools down the side of the block are **Line** (L), **Vertex** (V), **Move line** (M),
**Split** (S), **Straighten** (T), **Delete** (D), and **Pan** (H), with **Clear lines**.

- **Line**: drag from one point to another. Each end that is not on a line carries straight on to
  the next line or the block's edge. Turn off **Run lines on to the next line** to stop that.
- Nothing splits a line on its own. A line can end on another, or cross it, and both stay whole. A
  node sitting along a line shows as a blue diamond: dragging it slides it along that line, and it
  moves with the line when the line's ends move.
- **Vertex**: drag a node to move it (its lines follow), or tap to place one. Drop a node on another
  to join them.
- **Move line**: drag a line to move it. The point you hold snaps, and both ends move by as much.
  An end that sits along another line, or on the block's edge, slides along it, so the line stays
  attached. Nodes sitting along the moved line move with it. An end dropped on a node joins it.
- **Split**: tap a line to split it there, or tap a blue node to split the line it sits on.
  Dragging that node then bends the line.
- **Straighten**: tap one line, then another further along it. The lines from the first to the
  second (following the line where it carries on, turning under 10 degrees) become one straight
  line between their outer ends. Lines meeting it stay attached, their nodes slid along
  them onto the new line, and nodes that sat along the old lines sit along the new one.
- **Delete**: tap a node or a line.

**Show almost-straight lines** (under the drawing options) marks in orange each place where two
lines meet at a slight bend, under 5 degrees: often a line meant to be straight, which then can't
be sewn or joined straight across. **Straighten** (T) makes such a run one straight line, and
picking it turns the marks on. Deleting a node between two lines joins them into one straight
line.

When a node sits a hair off a line (close enough to look joined, but not on it), the status says so:
the seams there read as bent or crossed, and sewing checks can report a set-in seam that isn't
really there. **Show** marks the spots and **Put on the line** moves each node exactly onto its line.

**Snapping** (in the sidebar) pulls the pointer to nodes and crossings, grid points, lines, the
lines' extensions, the nearest node level or plumb, set angles, and edges in the picture. Each has
its own switch and pull, measured in screen pixels. Grid points show as dots in Carve and Detail,
as in the block editor: **Divisions** (at first) cuts the block into **Across** × **Down** parts, and
**Step** puts a point every so far. Each follows the other, so switching keeps the same grid. A triangle, diamond or hexagon block has a triangle grid
instead, as in the block editor: **Grid steps per side** cuts each side into that many steps.

The status under the sidebar says how many patches and lines there are, whether there are loose
ends or crossings (seams must end in a T), and whether the block sews as one section.

## Sections and sewing numbers

When the block has detail lines, **Sections from carve areas** makes one section for each area the
carve lines enclose, with its patches painted on, ready for **Number painted sections**. It asks
before replacing sections you already have.

In the **Sections** step, two buttons propose sections for the patches that have no label yet:

- **Seam hypergraph** (from Leake et al., SIGGRAPH 2021) gives one section when they sew as one,
  otherwise sections cut along straight lines.
- **Grow sections** grows each section from one patch until nothing more sews on.

The proposal shows faded beside your own labels, with the next letters. Nothing changes until you
choose **Use it**. **Another** shows the next proposal and **Cancel** drops it. A very large block
can take too long to search, and the app then says so. When no suggestion is found, the status says why, and **Show them** circles each point
where three or more seams meet with none carrying straight on (a set-in seam is needed there) and
outlines the patches round it. Running one of those seams on as a line usually fixes it.

To label by hand, pick a section letter, then tap patches in sewing order. Each tap places the
picked number and moves on to the next. A number shows only once the one before it is placed. To
put patches in a section without numbering them, turn on **Paint** (or pick ⛔) and drag over them
(it stays on as you pick other sections),
then use **Number painted sections**. **Clear numbers** takes the numbers off but keeps the patches
in their sections, painted, so you can number them again. **Erase labels** takes labels off by
tapping or dragging.

The switch beside **Suggest sections** picks what the buttons act on: only the section picked under
**Section** (for example **Section A**, the default), or **All sections**. While the picked section
is still empty, **Seam hypergraph** and **Grow sections** suggest sections for the patches without
a label. On one section, **Seam hypergraph**
and **Grow sections** suggest a fresh split of that section's patches, which takes its place, and
**Clear labels**, **Clear numbers** and **Number painted sections** leave the other sections alone. After **Clear labels** the next tap numbers from 1 again (A1, or the cleared section's 1).
Hover a section or a number (or press and hold it) to light its patches.

Each message in the status has a **Show** button that marks the problem on the block. Where a
line that looks straight bends by a few degrees, the status says so and **Straighten** puts it on a
straight line (each node slides along the line crossing it, so that line stays as it was). When
the sections can't all be joined, it names each pair of touching sections that never can be: two
sections that touch are always joined at some step, so their shared seam has to be straight with
each wholly on its side. If every pair can be joined but not all of them together, it names the
smallest group that can't, often a section that meets the others on several sides. When the sections don't all join, the app looks by itself for a split: one section's
last pieces become sections of their own (the same as joining it part-way and sewing those pieces
on after). If a split lets everything join, or clears some of the pairs, the status offers it, and
the letters after it move up. Take one, and it looks again. After Z the letters go on AA, AB, and
so on.

Each section is checked as you label it. A patch that cannot be sewn on next is outlined in red,
and the status says how the sections join, such as "Join A + B, then AB + C". When the
joins don't come in letter order (say "Join A + D, then AD + B"), **Letter sections in join order**
renames the sections so they do: "Join A + B, then AB + C".

## Colors

In the **Color** tab, **Colors from the picture** (just above the palette) picks a set of colors
from the picture, shown as chips with each color's code and how many patches use it. **Fill every patch from the picture** gives each patch the chip
color nearest the picture under it. Painting works as on other blocks: **Paint**, **Spray**, and
**Eyedropper**, with any color or fabric in the palette tray below. A chip picks its color, and
**Paint** also paints by dragging. The status lists each color's patches and area, before seam
allowances.

## Another shape

**Copy in another shape** (the block's menu in the sketchbook) makes a copy in a triangle, diamond,
hexagon, or square. Pick the shape, then drag the block to move it on the new shape and scale it
with the slider or the mouse wheel. **Turn** spins it about its middle (**Straighten** puts it
back). The picture moves and turns with it. What falls outside the new shape is
trimmed, and the old block's edge becomes a seam wherever it falls inside.

## Printing

In the **Print** tab an FPP block prints a **Title page** (its picture with its title and author,
as a quilt's first page, without patch labels or a fabric list), a **Yardage estimate**, an
**Assembly map** (the sections tinted and lettered, and the order to join them), and
**Templates**. There is no rotary cutting chart. **Templates** prints each section as one foundation: its patches together,
labelled with their sewing numbers, and the seams between them. The seam allowance goes round
the outside of the section only, none between its patches. Patches in no section print on their
own, marked with a question mark. The key shows every patch's label.

A section bigger than a page prints across several sheets. Under **Multi-page templates** in the
print options, choose how the sheets join (**Overlap**, with its width, or **Trim and butt**) and
which aids print: shading on the overlap, trim lines, registration marks (crosshairs, diamonds,
circles, any of them), join labels (the page number each edge joins), and a scale square on each
sheet. These choices are kept with the block. Sections bigger than a page share sheets when they
fit, without adding sheets to the biggest. In the preview, a panel above their sheets (not
printed) shows them: drag any section on the sheets, nudge the last one touched with the arrows,
or choose **Auto-place**. **Rotate** on the toolbar turns the section you tap by the step on its badge
(press it again for 5, 10, 15, 45 or 90 degrees; **Move** goes back to dragging). Moving
one leaves the others where they are, and the panel turns orange
if sections overlap. Sheets with nothing on them are left out, and the places you choose are
kept with the block.

## Sharing

Exporting an FPP block as a block file, or adding it to **My library**, asks whether to include the
reference picture. A pack leaves pictures out unless you choose to include them. Left out, the
picture's place and size on the block are still kept (not the picture or its file name), so adding
the same picture again in the Picture step puts it back where it was.
