# Feature Specification: Coloring Patch Layouts From a Picture

**Feature Branch**: `TBD` (a future release, not yet picked)

**Created**: 2026-12-08

**Status**: Draft (requirement only; not designed or implemented).

**Input**: Owner, 2026-12-08: "let's add a requirement: for "pixel"-like patch layouts (eg hex grid,
square grid), for the color tab, let's add an option for matching palette colors to a source image
(set colors to average color in region, nearest match from palette, nearest value match from
palette, nearest greyscale match)"; then "oh, triangle pixel grid, too".

Related: spec 016 (layout engine: "One Patch and Photo Patchwork (one tessellating patch shape
repeated)"), spec 018 (One Patch shipped, "no Photo Patchwork yet"), spec 001 (sampling a photo
finds the nearest solid or fabric), spec 014 (fabric images), spec 019 / 024 (colorways, Auto map),
spec 056 (FPP reference pictures: placing a picture by a frame, kept downscaled, background mask).

## Idea

Patch layouts where every patch is one "pixel" of the quilt (a square grid, a hex grid, a triangle
grid, One Patch, Tumbling, other tessellations) can be colored from a picture: lay a photo over the quilt, and each
patch takes a color worked out from the part of the picture under it. This is the "Photo
Patchwork" spec 016 named and spec 018 left out.

## Requirements (to be refined with `/speckit-clarify`)

- **FR-000**: Pixel-like layouts include at least the square grid, the hex grid, the triangle
  grid (60° triangles, alternating up and down) and the isosceles trapezoid grid (spec 062; owner,
  2026-12-08: "also add that shape to what counts as a pixel layout").
- **FR-001**: In a pixel-like patch layout's Colors tab, **Color from a picture…** adds a source
  picture to the quilt and places it over the quilt (move, size, crop, as an FPP reference
  picture is placed).
- **FR-002**: Each patch's region of the picture (the pixels inside the patch's outline) gives the
  patch its color by one of these matches, chosen by the quilter:
  - **Average color**: the region's average color, as a new color of its own (not limited to the
    palette).
  - **Nearest from palette**: the palette color (or fabric's color) nearest the region's average.
  - **Nearest value from palette**: the palette color nearest in lightness (value), whatever its hue.
  - **Nearest grayscale**: the region and the palette compared in grayscale.
- **FR-003**: The palette used is the quilt's own or a chosen palette (and its fabrics); a preview
  shows the result before it is applied, and applying it is one undo step.
- **FR-004**: Applied colors are ordinary paints: the quilter can repaint any patch afterwards, and
  the picture can be hidden, shown faded under the patches, or removed.
- **FR-005**: Colorways: applying in a colorway other than the primary colors that colorway only
  (Re-color, spec 019 FR-007).
- **FR-006**: Files: the source picture stored as fabric images are (once per device, embedded on
  save by choice, as FPP reference pictures), with a new format version and migration if needed.

## Open questions

- Which layouts count as pixel-like: every One Patch and patch layout, or only some? Blocks in a
  grid (each block one pixel, or each block's patches)?
- Average color: does it make one new color per patch, or are close averages merged so the palette
  stays small (a limit on how many colors)?
- Should the match weigh color by how people see it (a perceptual distance) rather than plain RGB?
- Dithering (spreading the error to neighbors) as a further choice?
