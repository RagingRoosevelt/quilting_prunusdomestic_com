---
title: Designing a quilt
order: 30
summary: Set the layout and borders, place blocks, color patches, and use Apply to for repeats.
---

Open a quilt from the sketchbook's **Quilts** tab (or create one from **Start a quilt**). The quilt
editor has five tabs along the top named **Details**, **Layout**, **Borders**, **Design**, and
**Print**. The **menu** button at the right hides or shows the sidebar. Two toggles on the left rail
show or hide the seam lines and the block names, and the bar under the quilt reports its finished
size. **Download image** in the **Details** tab saves the quilt's picture with seam lines when they
are shown. A quilt with colorways saves the one shown, named after both, such as
`Medallion - Neon.png`. Characters some computers don't allow in file names, such as / and :,
are left out.

The [block and patch quilts demo](/?open_demo=block-quilts.rrq) has four to look at: medallions on
point with sashing, diamond blocks with sashing and a border, pieced strips sized for a shirt back,
and tumbling cubes in Variable Patch.

## Layout

1. Open the **Layout** tab. **Style** is **Straight Set** (blocks in rows and columns), **On-Point**
   (blocks turned 45°), **Diamond Point**, **Variable Point**, **Shaped Blocks**, **One Patch**,
   **Baby Blocks**, **Variable Patch**, or **Horizontal Strip** and **Vertical Strip** (see below).
   **Custom Set** is coming soon. In **Start a quilt**, the **Blocks** and **Patches** buttons above
   the pictures switch between layouts for blocks and layouts for patches. Straight Set, On-Point and
   the strips are in both.
2. Set **Columns** and **Rows** (1 to 100).
3. Set the **Finished block size** (**Width** and **Height**). Switch on **Keep width and height
   equal** to keep blocks square.
4. Set the **Sashing** (the strips between blocks) the same way. 0 means none. **Sashing around the
   outside** adds strips around the edge too. Where sashes cross are cornerstones.

The **Layout** heading shows the quilt's finished size, borders included, as it changes.

### Reference overlay

Below the layout settings, **Reference overlay** draws a size to aim for as a dashed outline over
the quilt: a bed with its drop, a placemat, a garment piece, or a custom size. Pick it under
**Target size**, as in the new quilt wizard. It's saved with the quilt. **Show** hides or shows the outline, **Fill** sets how strongly it's shaded, the color swatch picks its tint, **Invert** shades outside the shape instead, and **None** removes it.

A quilt with an overlay has **Save image w/ overlay** in its card menu on the Project page: a
picture of the design cut to the overlay's outline, see-through outside it, for seeing a garment
or a bed as it will look.

### Even edge length

Under the block size, **Even edge length** sizes the blocks so that one edge of one patch comes out
a length you can measure on a ruler. It starts closed.

1. Open **Even edge length** and pick a **Block** that's in the quilt. A block used at two sizes is
   listed once for each.
2. Click a patch in the picture, then click one of its edges. Curved edges can't be picked.
3. **This edge** shows the edge's finished length now. Each button below it is an even length nearby,
   with the block size it gives underneath. Click one.

The choices go up by 1/8 inch, from the whole inch below the edge to the whole inch above it (by
1 mm between whole centimeters in a centimeter project). An edge that's already a whole inch gets
the inch on each side. Width and height change together, so every patch keeps its shape.
Sashing and borders stay as they are. In a strip quilt the strip length changes. A rosette in a block
quilt works like any other block. EPP quilts don't need it: set **1U length** to the edge you want.
Undo puts the old size back.

## On-point layouts

Choose **On-Point** as the **Style** to turn the blocks 45° so they sit as diamonds. A second set of
blocks fills the spaces between them, and setting pieces finish the edge.

1. **Blocks across** and **Blocks down** count the main blocks. Between them the layout adds a
   second set of blocks, so a 3 by 3 layout also holds 2 by 2 in between. The counts go in halves:
   3½ down ends on the short row after the third long row, one block fewer across, and 4 adds the
   next long row. Diamond Point and Variable Point count the same way.
2. **Finished block size** is the finished side of a block. The width of a block on point, corner to
   corner, is shown under it. It is the side times about 1.41.
3. **Sashing width** frames every block, with cornerstones where the strips cross. Use 0 for none.
   At the quilt's corners, choose **Corner triangle** for one triangle in each corner, or **Seam**
   to split each corner in two, continuing the line of the side triangles.
4. **Edge** decides what happens where the diamonds meet the edge of the quilt.
   - **Exact** puts the block points right on the edge, with setting triangles in the gaps. New
     quilts start here, and the edge stays put when you set a block into a setting triangle.
   - **Floating** cuts the setting triangles larger, so the blocks float inside the edge. Trim the
     quilt top to its final size after piecing. **Float** sets how much extra the triangles get.
   - **Trimmed blocks** uses partial blocks along the edge. They are cut by the edge, but they are
     cut and counted as whole blocks.
   - You can also set a block into a single setting triangle. It's placed whole, turned like the
     others, and cut at the edge. That side of the quilt is then cut at the block points, so it
     loses its float until the block is removed.
   - **No fill** leaves the zigzag edge as it is, and the binding follows it. Borders are set aside
     until you choose another finish.
5. The Print tab notes when the quilt top needs trimming.

Switching between **Straight Set** and **On-Point** keeps the blocks in the main grid. Blocks that
only exist in one style are listed in a warning before they are removed.

## Shaped block quilts

**Shaped Blocks**, **Baby Blocks**, and **Diamond Point** hold triangle, 60° diamond, or hexagon
blocks. Draw those in the block editor (see Drawing blocks). A space takes only a block of its shape.

- **Shaped Blocks** repeats **Triangles**, **60° diamonds**, or **Hexagons** over the quilt. Set the
  number across and down and the **Side** (for diamonds, the width across, which is the same as a
  side).
- **Baby Blocks** are cubes of three 60° diamond blocks. **Alternate** sets the tops, lefts, and
  rights apart.
- **Diamond Point** is like On-Point with 60° diamonds standing on their points. Set the **Leg**,
  **Width**, or **Height** of a diamond and the other two are worked out. A new Diamond Point quilt
  starts with **Trimmed blocks** at the edge; with setting pieces instead, they take colors and
  fabrics.

**Rotate** turns a shaped block by the steps its shape allows: a third of a turn for triangles, half
a turn for diamonds, and a sixth for hexagons. **Flip** mirrors it left to right.

Any block space also takes a color or fabric. Paint an empty space and the whole space takes it.
Setting a block there later replaces it.

## Flow angle

Layouts of triangles, diamonds, or hexagons (Shaped Blocks, Baby Blocks, Variable Patch, and One
Patch with those shapes) have a **Flow angle** slider. It turns the direction the rows run, from 0°
to 360°. The slider settles on multiples of 15° when you drag near one. With **Trimmed straight**
the quilt keeps its size and the turned rows are cut at its edge.

## Patch quilts

**Variable Point**, **One Patch**, and **Variable Patch** are made of patches. You color patches
with colors and fabrics, not blocks. **Alternate** colors every other patch.

- **Variable Point** is like On-Point, but the diamonds can be taller or wider than they are across.
  Set the **Diamond width** and **Diamond height**, measured point to point through the diamond, or
  the **Point angle** at the top and bottom points, or the **Leg length** of each side. Tick the two
  you want to set, and the others are worked out. With width and height equal (a 90° angle), the
  diamonds are on-point squares.
- **One Patch** repeats one shape over the quilt. Pick the **Shape** (squares, rectangles, bricks,
  half-square triangles, triangles, 60° diamonds, hexagons, tumblers, clamshells, or octagons and
  squares), then the number of patches across and down and the patch size.
- **Variable Patch** is a cube of three diamonds you can squash or stretch. Set the **Cube width**,
  the **Top height**, and the **Side height**. **Alternate** colors the tops, lefts, and rights
  apart, so three taps give the cubes their light, medium, and dark faces. Quilts made with Baby
  Blocks in RRQuilts 0.4 open as Variable Patch, since their diamonds were patches.

Where the rows don't end in a straight line, **Edge** chooses **Trimmed straight** (patches cut off
along a straight edge) or **Whole patches** (a zigzag edge, bound along the shapes). With whole
patches, borders are set aside until you choose a straight edge again.

## Strip quilts

A strip quilt is a stack of strips. With **Horizontal Strip** they run left to right, stacked top to
bottom. With **Vertical Strip** they run top to bottom, side by side. Every strip is the same
**Strip length (all strips)**, and each has its own style and **Strip width**.

1. Pick a strip in the list or tap it on the quilt.
2. Choose its **Style**.
   - **Plain** is one piece of fabric.
   - **Pieced Blocks** and **Half Drop Blocks** are a **Block strip** or a **Pieced strip**. A block
     strip holds blocks, and keeps them square, so its width follows the length and the units along.
     A pieced strip is rectangles of any width that you color with fabric. Half Drop starts and ends
     with half units, cut from whole ones.
   - **Spaced Squares**, **Points A** and **B**, **Diamonds**, **Double Diamonds** (each also in a
     **Half Drop** version), and **Checker Board** are pieced patterns. You color them with fabric
     and colors, not blocks. **Alternate** colors every other shape, so the points and their
     background take different colors in one tap.
3. Set its **Strip width** and **Units along**, the number of units along the strip. **Checker
   Board** also has **Units across**. The unit size shows below. When the units aren't square (or
   the points aren't right angles), a **Make square** button offers the number of units that fixes
   them.
4. To add a strip, point between two strips in the list (or above the first, or below the last) and
   click the **+** at the start of the line that appears. On a phone the lines always show. The new
   strip is a plain 2″ strip. The **×** at the end of a strip's row deletes it. To move a strip,
   drag it by the grip at the start of its row.

Two tools on the left rail help rearrange strips.

- **Swap strips** trades two strips. Tap one, then the other. Each keeps its blocks and colors. Tap
  the first strip again or press Escape to cancel.
- **Strip style** opens a menu of the styles. Pick one, then tap strips to give them that style.

## Borders

1. Open the **Borders** tab. Borders are numbered from the inside out (1 is innermost).
2. **Add outside** adds a border, **Insert inside** adds one just inside the selected border,
   **Clone** copies it. The arrow buttons **Move inward / outward**, and the trash button deletes.
3. Choose a **Style**. **Long horizontal** and **Long vertical** are plain strips (the long strips
   run the full length on that side), and **Mitered** has diagonal corners. The other styles are
   pieced: blocks, squares, diamonds, and points along each side, with a square in each corner.
   **Points out** point away from the quilt and **Points in** point toward it.
4. Set the width of each side with **Left**, **Top**, **Right**, **Bottom**. **All sides**, **L+R /
   T+B**, and **Each** choose how many sides move together.
5. For a pieced style, set the **Units along top and bottom** and **Units down the sides**. They
   start at the count that keeps the shapes square (or the points at right angles). **Blocks aligned
   inside** and **Half drop aligned** follow the columns and rows of the blocks inside.

Pieced borders take colors and fabrics. **Alternate** colors the shapes and their background apart.

For cutting lengths, see [Borders](/help/math/borders).

## Place blocks

1. Open the **Design** tab. The sidebar shows the tray with **Blocks** and **Colors** tabs. Library
   blocks appear only if ticked in the sketchbook's **Blocks** tab. Above the blocks, type in
   **Search block names** to show only the blocks whose names hold every word you type. **Compatible
   with this layout** shows only blocks that fit this quilt's spaces. Switched off, **Shape** shows
   only square, triangle, diamond or hexagon blocks. Clear the search or a filter with its **x**.
2. Click a block in the **Blocks** tab. If it has several colorings, a small number on its tile lets
   you choose which coloring to place.
3. Pick the **Set block** tool (the first tool on the left rail) and tap a space in the quilt.
   A block set over another keeps that block's turn and flip.

Point at a block in the tray to light every space it's in.

### Blocks over several spaces

One block can fill a group of neighboring block spaces, such as a medallion in the middle of a
quilt. The group is the space's own shape made bigger: 2 × 2 or 3 × 3 squares or rectangles, a
triangle of 4 or 9 triangles, a diamond of 2 × 2 diamonds, and so on. Any sashing and cornerstones
inside it are covered too, and the sashing around it stays. Hexagons can't make a bigger hexagon,
so hexagon blocks always fill one space. Neither do Baby Blocks, whose diamonds face three ways.

- **Block size** under **Apply to** sets how big **Set block** places: 1U is one space, 2U covers
  2 × 2 spaces, 3U covers 3 × 3, as far as the layout has room for. Point at the quilt to see which
  spaces the block would cover: the block you picked shows over what's there now, which fades, at
  any size. Tap to place it there.
- Or drag across the quilt with **Set block**. The block grows from the space you press on, which
  stays one of its corners, and **Block size** follows the drag. Let go to place it. **Block size**
  then goes back to where it was.
- Tap a block that already fills several spaces to put the selected block there at the same size,
  whatever **Block size** says. While you point at it, **Block size** shows its size, and after the
  tap it keeps that size. A block can't cover part
  of a big block, or a big block and more: to change its size, split it first.
- The line under the quilt says how many spaces the block will cover and how many placed blocks it
  replaces.
- **Rotate**, **Flip**, **Erase block** and the color tools work on a big block as on any other.
  **Split spanning block** makes it fill only its first space again, and the other spaces are left
  empty.
- **Apply to** works at 1U only, and a bigger block always goes where you tap. With **All** or
  **Alternate**, blocks that fill several spaces keep their size.
- At the quilt's edge a big block can take partial blocks, and On-Point setting triangles, and is
  cut off at the edge like them. It can start in one of them too.
- When a layout change leaves no room for a big block, it goes back to its first space.

## Tools

The left rail holds the tools. Tooltips and a hint line above the tray say what each does. The
**Tool names** button (the text icon at the left of the tab bar) shows each tool's name beside it,
in every editor; press it again to hide them.

| Tool                      | What a tap does                                                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Set block**             | Places the selected block                                                                                                                                            |
| **Select blocks**         | Picks or unpicks a block; drag a box to pick every block whose middle it holds                                                                                       |
| **Move selected blocks**  | Drag (or the arrow keys) to move the picked blocks space by space                                                                                                    |
| **Rotate**                | Turns a block 90°; on a picked block, turns the whole selection in place                                                                                             |
| **Flip**                  | Mirrors a block across the quilt, tap the tool again to switch left↔right and top↕bottom. On a turned block, such as in On-Point, it still mirrors as the quilt runs |
| **Erase block**           | Removes a block                                                                                                                                                      |
| **Split spanning block**  | Makes a block that fills several spaces fill only its first one (shown where blocks can span)                                                                        |
| **Find block**            | Selects that block in the tray and outlines every place it's used                                                                                                    |
| **Paint**                 | Colors one patch                                                                                                                                                     |
| **Spray (same color)**    | Recolors every patch of the same color                                                                                                                               |
| **Swap color everywhere** | Replaces that color throughout the quilt                                                                                                                             |
| **Eyedropper**            | Picks up a patch's color                                                                                                                                             |
| **Switch coloring**       | Opens a menu of the tapped block's colorings; the one picked shows there, or by **Apply to** on every copy (All) or alternate copies                                 |
| **Pan**                   | Drag to move around (with the other tools, pinch with two fingers or drag with the right mouse button)                                                               |

### Move and turn several blocks

In any quilt with block spaces (data quilts too), **Select blocks** picks blocks to move or turn together: tap each one, or
drag a box across them. **Esc** clears the selection and **Ctrl+A** picks every block. With **Move
selected blocks**, drag anywhere to slide them space by space; an outline shows where they will
land. They replace the blocks they land on, and blocks moved off the quilt are removed. **Rotate**
on a picked block turns the selection in place: a quarter turn when the picked blocks fill a square
(and the blocks are square), otherwise a half turn, so the group keeps its shape. Each is one undo
step. Outside Straight Set, blocks move only onto spaces of the same shape facing the same way (the
arrow keys go to the nearest such space that way), and a selection of shaped blocks (triangles,
diamonds, hexagons) turns a half turn as a group. **Flip** on a picked block mirrors the whole selection across its middle, each block flipped where it lands. Select picks only spaces holding a block. In a data
quilt each moved block keeps its day, week or month.

A middle-button click picks up what is under the pointer, whatever tool is on. On a block, it
picks the block and the clicked patch's color or fabric, and switches to **Set block** (a
coloring tool stays on, ready to paint with the color). On a sash, border, or other
patch, it picks the color or fabric for **Paint**. On a data quilt's data block, it picks the block,
its values, and its number for placing (see **Data quilts**). A middle-button drag still moves the
view.

## Color

1. Click the **Colors** tab in the tray and click a swatch. **+** adds a new color.
2. Choose **Paint** and tap a patch. Sashes, cornerstones, and borders can be painted too.
3. A placed block follows its block's coloring until you recolor a patch in the quilt. The change
   then applies only to the quilt.

Point at a swatch, or press and hold it on a touch screen, to light up the pieces in that color on
the quilt, with the rest paled. Pieces of the color that touch share one outline.

## Colorways

A quilt can have colorways: the same quilt in other colors, the way a pattern comes in several
fabric lines. In the Design tab, **Colorways** shows each one. The first is the primary colorway,
which you paint as usual. **Save as new colorway** copies the one shown.

In any other colorway, the Colors tab lists the colors of the colorway it **Follows** (the primary
colorway unless you pick another), each with a menu beside it. Pick what that color becomes in this
colorway. Pieces are painted in the primary colorway, and every colorway keeps up with the design:
blocks you place or change show in all of them.

Changing **Follows** keeps your picks. Only the colors on the left of the list change. Colors that
look the same on both sides share one row, and a pick on that row changes all of them. If it
follows a re-color, the list shows the re-color's own colors, and your picks apply to those.

Point at a row to light up the pieces in that color on the quilt, with the rest paled. Pieces of
the color that touch share one outline. Tap the
color to keep it lit, and tap it again to stop.

Each colorway can be renamed or deleted while another is left. Deleting the primary makes the next
one the primary. A colorway that follows another always sits right after it. Drag a colorway, or
its grip with the arrow keys, to move it among the others that follow the same one. Its own
followers move with it. The colorway shown is saved with the quilt, and printing and pictures use it.

On the project's Quilts tab, the count on a quilt's card picks the colorway shown.

**View grayscale**, above Colorways, shows the quilt in grays so you can check light and dark
values. It only changes the view.

**New colorway from palette…** is on the card's menu and beside **Save as new colorway**. Pick a
palette (the list shows each palette's swatches), and each color of the colorway shown becomes its
nearest color or fabric there. The new colorway follows the one shown. Change any you like, then
**Add colorway**. Choose **Palette** for a one-time copy, **Auto map** to keep
it following (when the colors it follows or the palette change, its matches change too), or
**Re-color** to start from these colors and then paint it piece by piece. The dialog opens in the
mode you picked last.

An Auto map colorway's Colors tab also says which **Palette** it maps to. Each color of the
colorway it follows becomes its nearest there. Pick a color by hand to keep it, and **Automatic**
puts it back. Switching to **Palette** keeps the colors it shows, what it follows and its palette.
If its palette is deleted, it keeps its colors as a Palette colorway. In **Palette**, **Pick from**
limits the choices to one palette.

Deleting a colorway that others follow leaves them looking the same. They follow what it followed,
and an Auto map one keeps its colors as a Palette colorway. Those that followed a deleted
re-color become re-colors themselves, with the colors they showed.

### Re-color

A colorway in **Re-color** mode is painted as the primary is, any patch of any block. Choose
**Re-color** under **Mode** at the top of the colorway's Colors tab, and the palettes show below
it. It starts from the colors the colorway showed. The paint tools, **Apply to** and the eyedropper
work as in the primary, and the primary doesn't change.

A block you set or change in the primary later shows the primary's colors in the re-color until you
paint it there. Sashing or borders the primary hasn't painted can't be painted in a re-color.
Switching back to **Palette** or **Auto map** asks first, then drops what you painted and
brings back the colorway's mapping from before. Re-color isn't offered for data quilts or English
paper piecing quilts.

## Apply to

Above the tray, **Apply to** controls how many spaces a tap affects.

- **This** colors only the space you tap.
- **All** covers every space of the same kind (all blocks of that block, all sashes, one border…).
- **Alternate** takes every other one of those spaces, in a checkerboard.

## Details and Print

The **Details** tab holds the quilt's title, author, license, and notes. The **Print** tab makes
templates, cutting charts, and yardage ([Printing](/help/guides/printing)). Undo and redo are on the
rail (Ctrl+Z, Ctrl+Shift+Z).
