// Print sheets (Tests tab, dev server only): the Print tab for a few layout gallery quilts, with
// what to check on the sheets.
export const PRINT_EXAMPLES: { id: string; quilt: string; check: string[] }[] = [
  {
    id: 'P1',
    quilt: 'G001',
    check: [
      'Quilt picture page with the nine blocks, sashing and border.',
      'Rotary cuts for each block, the sashing strips and the border strips, at finished size plus seam allowance.',
      'Yardage lists every color used, including sashing and border.',
    ],
  },
  {
    id: 'P2',
    quilt: 'G011',
    check: [
      'Pieced borders print as templates (points and diamonds), each labeled and at true size.',
      'Border piece counts match what is drawn on the quilt.',
    ],
  },
  {
    id: 'P3',
    quilt: 'G024',
    check: [
      'Hexagon block pieces print as templates (no rotary cuts for 60° shapes).',
      'Templates are at true size with seam allowance, grouped and lettered by shape.',
    ],
  },
  {
    id: 'P4',
    quilt: 'G013',
    check: [
      'Clamshell patches print as curved templates, with smooth arcs.',
      'Patches trimmed by the quilt edge are counted with the whole patches they are cut from.',
    ],
  },
  {
    id: 'P5',
    quilt: 'G030',
    check: [
      'Templates bigger than a page (three here) print across sheets (spec 059), not as “part 3 of 4” tiles: each has a placing panel above its sheets that isn’t a page, isn’t numbered and doesn’t print.',
      'Each sheet’s joins say “join to pg N”, matching the footers; registration marks sit on the joins, off the template’s lines; sheets with none of the template are left out.',
      'Dragging, nudging, Center, Corner and Fewest sheets in a panel move that template on its sheets, and the sheets after it follow (kept until the app closes: Tests tab quilts aren’t saved). The aids are the defaults: overlap ½″ shaded, crosshairs, join labels, scale square.',
    ],
  },
  {
    id: 'P6',
    quilt: 'G039',
    check: [
      'The FPP block’s page shows section letters (A, B), not patch letters, and its foundations follow right after it, then the next block’s pages (each block’s pages kept together).',
      'The big 2 × 2 geese’s sections are bigger than a page: they share one page map, the biggest placed first, without adding sheets to it; the map turns orange where two overlap.',
      'Join aids (shading, trim lines, marks, join labels) only where a section crosses from one sheet to the next.',
      'Yardage counts the FPP fabrics; the rotary cutting chart leaves the FPP blocks out.',
    ],
  },
];
