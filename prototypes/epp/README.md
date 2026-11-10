# EPP prototypes (0.9.0 exploration)

Throwaway, standalone HTML pages to try ways English paper piecing could work in RRQuilts (specs
027 EPP layouts, 050 stamps, 051 multi-select). Not app code: plain HTML, CSS and JavaScript, no
build, nothing fetched from the network.

## Open them

- Simplest: open `index.html` in a browser (file://). Each page works on its own with the built-in
  starter shapes and stamps.
- To share saved stamps and custom shapes between pages, serve the folder from one origin:
  `python3 -m http.server 8090 -d prototypes/epp`, then open http://localhost:8090/.

## Files

- `epp-core.js`: shared geometry (`window.EPP`): starter shapes, placing, edge snapping (equal
  edges end to end, short edges along long ones at whole-unit steps), stamps with fill slots and
  colorings, overlaps, seam allowance offsets, template counts.
- `proto.css`: shared look.
- One page per prototype, listed in `index.html`. Each page ends with "Questions this raises".
