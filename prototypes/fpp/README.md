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
- `a-suggested.html`, `b-paint.html`, `c-sequence.html`, `d-cut.html`, `e-adjust.html`,
  `f-hypergraph.html`: one way each.
- `proto.css`: shared look (from the spanning and EPP prototypes).
