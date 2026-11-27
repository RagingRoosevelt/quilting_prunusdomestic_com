# Spanning blocks prototypes (0.10.0 exploration)

Throwaway, standalone HTML pages to try ways one block could fill several block spaces in RRQuilts
(spec 057, roadmap 0.10.0). Not app code: plain HTML, CSS and JavaScript, no build, nothing fetched
from the network. Open `index.html` in a browser (file:// works).

## The owner's answers (2026-11-26)

- Form: HTML mockups to compare.
- Directions: select then Merge, drag with Set, and a size slider (1U, 2U, 3U …) where dragging a
  block over the quilt lights the spaces it will cover. Then (same day) a fourth: drag with Set and
  the size slider together, the slider following the size a drag grows to and going back to its
  own size once the block is placed.
- Layouts: every block layout.
- Spans: any area made of several spaces that is the space's own shape scaled up (squares,
  rectangles, triangles, diamonds).

## Files

- `span-core.js`: shared (`window.SPAN`): the layouts (each space with a frame: a corner and two
  edge vectors), the span rule (a kU span scales a space's frame by k; it is real when it holds
  exactly k² spaces), the blocks (pieces in the space's frame, so a bigger block is the same block),
  the quilt state with Undo, and drawing.
- `proto.css`: shared look (from the EPP prototypes).
- `merge-select.html`, `drag-set.html`, `size-slider.html`: one direction each; `drag-size.html`
  combines the last two, with data blocks too (Week Strip, Week Fan, Month Strip as the app's spec 025
  blocks: each placement takes the next week or month not on the quilt, colored from the app's sample
  daily highs and temperature scale; square layouts only). Every page ends with "Questions this raises".
