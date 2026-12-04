# FPP sections prototypes (0.11.0 exploration)

Throwaway, standalone HTML pages to try ways of splitting a foundation paper piecing block into
sections and numbering its pieces (spec 056 User Story 1). Not app code: plain HTML, CSS and
JavaScript, no build, nothing fetched from the network. Open `index.html` in a browser (file://
works) or serve the folder.

## Files

- `fpp-core.js` (`window.FPP`): sample blocks as patch polygons; the sewing rule (`joins`: a piece,
  or a group of pieces, sews on in one straight seam with everything sewn so far on one side);
  `findOrder` for a section; `joinTree` for how sections join (two parts at a time along a straight
  line); `propose` (straight cuts through the block until each part sews in order, fewest sections
  first, each first cut giving an alternative); numbering; drawing.
- `fpp-ui.js` (`window.FPPUI`): the side panel (block picker, Sections/Fabric, numbering, the sewing
  report, questions) and Undo.
- `fpp-hyper.js` (`window.FPPH`): Leake et al. (SIGGRAPH 2021), from the paper: the planar mesh
  (edges split at T-junctions), maximal seams and the overlap check, the dual hypergraph, leaf
  plucking (sewing order reversed), counting every order, sections from section lines.
- `fpp-draw.js` (`window.FPPD`): seam lines to patches (split where they meet, loose ends dropped,
  faces traced; the two segments at a junction share one point, so rounding can't pull them
  apart), snapping, and stretching a seam to the seams it meets.
- `g-design.html`: upload a picture (downscaled by choice, with a preview; source name and pixel
  size kept), place and size it, show it above or below at its own transparency, draw seams to make
  patches (coloured from the picture) with feedback as you draw (the seam being drawn green when it
  keeps one section, orange when it means sections, red when no straight sectioning works; red
  seams for cycles and overlaps, red dots for X and Y junctions, live sewing numbers), and open any
  assistant on the design (kept in localStorage
  as `fpp.custom`, which `fpp-core.js` puts first in every block list).
- `h-design.html`: page G split in two phases. Trace: free lines over the picture (snap to ends
  optional, open ends and crossings fine, closed shapes fill in, no checks; move a point, delete a
  line). Make it sewable: the seams start as a copy of the tracing (shown dashed), Fix end / Fix all
  loose ends run an end on to the next seam or trim a small overshoot, and a checklist picks the
  help shown (seam preview colour, loose ends, X and Y junctions, red seams, sewing numbers,
  suggested sections). Kept as `fpp.h`; phase 2 also writes `fpp.custom` for the assistants.
  Zoom (wheel, pinch, buttons) and pan; snapping by kind (ends and corners, crossings, grid points,
  angles, onto lines), each with a toggle and a gravity slider in screen px (degrees for angles),
  gravity rings and what it snapped to while dragging, and the values in one line to copy (`fpp.h.snap`).
  Picture helpers (phase 1): an edge map (box-blur smoothing, Sobel, a strength threshold; Show
  edges overlays it) that the Picture edges snap pulls onto, and Outline shape (tap: flood fill by
  colour range, the outer pixel outline, Douglas-Peucker by Simplify, corners snapped onto lines
  already traced, edges already traced skipped).
- `i-design.html` + `i-design.js`: five phases. 1 Picture (optional; phase 0 in the code): upload,
  downscale, place by dragging, size; edge strength and smoothing; the block size. The picture
  sits above the block (opacity, show, below), set in this phase only. The drawing is nodes and lines; nothing splits on its own (a node can sit along
  a line, sliding on it and moving with it; the Split tool splits a line at a point or at such a
  node), and stretches along a line already drawn aren't drawn twice. 2 Carve: per patch, strips across it in 90 directions walked in from each side
  while each strip is one colour (colour range, purity), the cut nudged onto the strongest picture
  edge; the biggest offered as dashed cuts. 3 Detail, a helper picked from a list: Hough-transform
  straight picture edges run on to the lines they meet, fitting a drawn line to the picture edge
  in a band (weighted line fit), or outlining a colour area. 4 Sections: a suggestion (hypergraph,
  straight cuts, or growing sections) to use, or section and number chips to place by tapping
  (the number moves on after each tap; picking a section picks its lowest unused number), or ⛔ /
  🖌 Paint to drag a section onto patches without numbers (Number painted sections numbers them in
  an order that sews), checked
  as you go. 5 Colours: a palette picked from the picture (k-means, darkest first) or added by hand,
  shown as chips (swatch, code, patch count, × to remove), painted on by tap or drag (⛔ clears), Fill every patch from the picture (nearest palette colour
  to each patch's mean), and patches and finished area per colour. Tools: line (each free end runs on to the next line, toggle), vertex (place, move, join), split, delete, pan, move picture; undo/redo (Ctrl+Z,
  Ctrl+Shift+Z, Ctrl+Y). Snapping per kind (nodes and crossings, grid, lines, in line with lines,
  level or plumb with the nearest node to the side or above or below, line angle in steps, picture edges) with gravity sliders and a
  copyable values line. Kept as `fpp.i`, `fpp.i.img`, `fpp.i.snap`; Export JSON / Import JSON
  (`fpp-block.json`, format `fpp-proto-i`: the drawing, labels, picture placement, settings and the
  picture itself).
- `a-suggested.html`, `b-paint.html`, `c-sequence.html`, `d-cut.html`, `e-adjust.html`,
  `f-hypergraph.html`: one way each.
- `proto.css`: shared look (from the spanning and EPP prototypes).
