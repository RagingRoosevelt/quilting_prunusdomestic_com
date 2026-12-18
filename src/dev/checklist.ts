// Manual testing checklist (Tests tab, dev server only). Each check shows as <build>-TC-###: the
// build is the release plus the commit after it (0.4.0+7ed7f8d; plain 0.4.0 on the release itself).
// Progress is kept per release line, so it survives new commits, and each result remembers the build
// it was tested on. Ids (TC-###) are stable: reword an item freely, but give a changed check a new id.
// After a test round, checks that worked are removed (the Tests pages stay), with their notes; never reuse an id. A
// check for a fix, or one reworked after a note, quotes that note in `last`.
/** The release line progress is kept under. */
export const VERSION = import.meta.env.APP_VERSION;
/** The exact build being tested, from the dev server (the version alone if it can't say). */
export async function fetchBuild(): Promise<string> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}__dev/build`);
    const j = (await r.json()) as { build?: unknown };
    return typeof j.build === 'string' && j.build ? j.build : VERSION;
  } catch {
    return VERSION;
  }
}
/** Where a check's progress is kept: per release line. */
export const stateKey = (c: Check) => `${VERSION}:${c.id}`;

/** A sub-case of a check: its name and its own steps. */
export interface StepCase {
  case: string;
  steps: string[];
}

/**
 * A manual check. Written as (owner, 2026-11-26): `text`, a short given-when-then; `steps`, the
 * high-level steps to run it (one list, or several sub-cases each with its own); `expect`, the
 * expected outcome; `last`, the owner's note that asked for it. Older checks have `text` only.
 */
export interface Check {
  /** TC-###. */
  id: string;
  group: string;
  /** Given-when-then, short (older checks: the whole check). */
  text: string;
  steps?: string[] | StepCase[];
  /** What should happen. */
  expect?: string;
  /** Where to test it (an app route). */
  to?: string;
  /** The owner's note from the last round this check (or the fix it checks) answers. */
  last?: string;
  /** A sample file to try it with (test/fixtures/formats/<file>), offered for download. */
  file?: string;
}

const samples = import.meta.glob<string>(
  '/test/fixtures/formats/*.{rrq,rrqlib,rrqbl,rrqplt,rrqconf}',
  {
    query: '?url',
    import: 'default',
    eager: true,
  },
);
/** A sample's download address (undefined if there's no such file). */
export const sampleUrl = (file: string) => samples[`/test/fixtures/formats/${file}`];

const G = {
  files: 'Every release',
  shaped: 'Shaped blocks',
  tests: 'Tests pages',
  filters: 'Filters and sidebars',
  tags: 'Tags, technique, Favorite (spec 029)',
  small: 'Smaller changes',
  data046: 'Data quilts: placing by number and series (spec 046)',
  update054: 'Update dialog (spec 054)',
  gray047: 'View grayscale in block previews (spec 047)',
  drag037: 'Dragging quilts and blocks into order (spec 037)',
  shadow048: 'Card shadows (spec 048)',
  shape049: 'Library blocks by shape (spec 049)',
  snap031: 'Snapping gravity and Line up (spec 031)',
  swirl025: 'Swirl and Pinwheel data blocks, traces in block pictures (spec 025)',
  make041: 'Data Quilts: data entry and printed instructions (spec 041)',
  epp027: 'English paper piecing: shapes, rosettes, EPP section (specs 027, 050)',
  epp3d: '3D EPP (spec 027 User Story 7)',
  recolor: 'Re-color colorways (spec 019 FR-007)',
  follow: 'Colorways follow a colorway (spec 019 FR-009)',
  road093: '0.9.3 roadmap',
  span057: 'Blocks over several spaces (spec 057)',
  ui0100: '0.10.0 other changes',
  fpp056: 'Foundation paper piecing blocks (spec 056)',
  search067: 'Search (spec 067)',
  ids008: 'Item IDs (spec 008)',
  colors: 'Colors and palettes',
  blockEditor: 'Block editor (spec 007)',
  snapSync: 'Step and divisions kept in step',
  help: 'Help',
};

export const CHECKS: Check[] = [
  {
    id: 'TC-471',
    group: G.help,
    text: "Given a project, when you open Help › About › File size profiler, then a treemap shows which parts take the file's size, and another .rrq file can be profiled.",
    steps: [
      'Open a project with fabric pictures; open Help › About › File size profiler.',
      'Click a big box to look inside; go back out with the trail.',
      'Profile a .rrq file… and pick another project file; then This project.',
      'With no project open: the page asks for a file.',
    ],
    expect:
      'The size matches the saved file; boxes are sized by share; the table lists the same parts; the other file is only read, not opened.',
    last: 'Owner, 2026-12-18: "a page for \'file size profiler\' that gives a treemap chart of what parts of the file use up what proportion of the filesize."',
  },
  {
    id: 'TC-470',
    group: G.fpp056,
    text: 'Given an FPP block with a picture, when you remove it (Picture step button or the card menu), then the picture goes and adding it again puts it back in place.',
    steps: [
      'Draw › Picture: Remove the picture; Undo; Redo.',
      'Project › FPP: card menu › Remove picture (only shown on blocks with a picture).',
      'Add the same picture again.',
    ],
    expect:
      'The picture is gone (seams and sections stay); Undo brings it back; the re-added picture sits where it was, at the same turn.',
    last: "Owner, 2026-12-18: \"a 'remove picture' button below the 'replace picture' file interface. also a 'remove picture' option in the FPP block context menu.\"",
  },
  {
    id: 'TC-469',
    group: G.fpp056,
    text: "Given a quilt or block, when you Save image (or w/ overlay), then the PNG's resolution makes it print at the quilt's or block's real size.",
    steps: [
      'Save image of Quilt 6 (4), of a 12 in block, and with overlay.',
      'Open each in an image viewer or editor and read its print size or DPI.',
    ],
    expect:
      'Quilt 6 (4): about 63 ppi, the quilt 32.5 in across; a 12 in block: about 85 ppi, 12 in across; a cm project the same in cm.',
    last: 'Owner, 2026-12-18: "the PPI for the image is correct given the default block size or the specified quilt size."',
  },
  {
    id: 'TC-468',
    group: G.fpp056,
    text: 'Given a quilt with a reference overlay, when you choose Save image w/ overlay in its card menu, then a PNG of the design cut to the overlay downloads.',
    steps: [
      'Project › Quilts: open the card menu of a quilt with an overlay (Quilt 6 (4)), then of one without.',
      'Save image w/ overlay; open the file.',
    ],
    expect:
      'Only quilts with an overlay offer it; "<quilt> - overlay.png" is the overlay\'s size, the design inside its outline, transparent outside.',
    last: 'Owner, 2026-12-18: "a "save image w/ Overlay" option to the quilt context menu… clip the quilt design to the region within the overlay mask."',
  },
  {
    id: 'TC-467',
    group: G.fpp056,
    text: 'Given any editor, when you press the text button at the left of the tab bar, then each toolbar tool shows a short name beside its icon.',
    steps: [
      'Quilt Design and Print, block Draw, FPP, shape, rosette, data steps: press Tool names.',
      'Switch tabs and tools; reload; press it again.',
    ],
    expect:
      'Off by default (greyed). On: names of at most two words, two lines when two, beside each icon; the toolbar widens a little; kept after reload; off again hides them.',
    last: 'Owner, 2026-12-18: "a button to the tab bar… text_fields… toggles text labels for the tools in the toolbar… at most two words… two rows."',
  },
  {
    id: 'TC-466',
    group: G.fpp056,
    text: 'Given an On-Point, Diamond Point, shaped-block, Baby Blocks or data quilt, when you Select blocks and Move them, then they slide space by space onto alike spaces.',
    steps: [
      {
        case: 'On-Point (Quilt 6 (4))',
        steps: [
          'Select a block; Move: drag it one space diagonally; arrow keys.',
          'Select four blocks in a square; Rotate on one.',
        ],
      },
      {
        case: 'Diamond Point / Baby Blocks / triangle blocks',
        steps: ['Select and drag a block; Rotate on it.'],
      },
      { case: 'Data quilt', steps: ['Select a data block and move it.'] },
    ],
    expect:
      'Select and Move show; the outline snaps to spaces of the same shape and facing; landing replaces, off the quilt drops; arrows go to the nearest space that way; square groups turn a quarter or a half; shaped blocks turn one at a time.',
    last: 'Owner, 2026-12-18: "any reason not to allow it on other layouts?… even baby blocks could… also, why restrict it on data quilt?"',
  },
  {
    id: 'TC-465',
    group: G.fpp056,
    text: "Given a page map with Rotate, when you right click and tap templates, then turns go back, steps go down, turns pivot on the pointer, and a block's own layout carries into a quilt at the same size.",
    steps: [
      'Right click Rotate a few times (badge 90°, 45°, 15°…).',
      'Tap near one end of a long template, then right click it.',
      "In a block's print, add a print size matching its size in a quilt and turn a template; print the quilt.",
    ],
    expect:
      "Right click steps 90 → 45 → 15 → 10 → 5; the tapped point stays under the pointer while the template turns, right click turns it back; the quilt's page map starts with the block's turns and places at that size.",
    last: 'Owner, 2026-12-18: "right clicking… opposite direction… rotations… centered on the mouse location… a matching block size… that multi-page layout should be used in a quilt."',
  },
  {
    id: 'TC-464',
    group: G.fpp056,
    text: 'Given a block in the Print tab, when you add print sizes, then each is kept with the block with its own page-map arrangement, and quilt sizes are no longer listed.',
    steps: [
      'Print a block used in a quilt; open Size (no "As in" entries).',
      'New size; set Width 9 in; move a template on the page map.',
      'Switch to Block size and back; reload the project.',
      'Delete the 9 in size with the bin.',
    ],
    expect:
      'Sizes listed: Block size, saved sizes, New size. Each size keeps its own template places and turns; the new size survives reload; the bin removes it and goes back to Block size (disabled on Block size).',
    last: 'Owner, 2026-12-18: "multiple print sizes to be saved with a block… don\'t show the quilt-sourced sizes… rename it to new… a delete button… each size will need to keep track of it\'s own arangment of multi-page template layouts."',
  },
  {
    id: 'TC-463',
    group: G.fpp056,
    text: 'Given a print preview with a multi-page page map, when it scrolls into view, then a Rotate button shows on the toolbar and taps turn templates 15°.',
    steps: [
      'Print FPP block 24 (3); scroll to the page map, then away and back.',
      'Press Rotate; tap S twice, then Shift-tap it.',
      'Press Rotate again and again (badge 45°, 90°, 5°, 10°, 15°); tap S at each.',
      'Press Move and drag S; Undo; reload the project.',
    ],
    expect:
      'Rotate shows only while the map is on screen; S turns 15° a tap about its middle (back with Shift), the others stay; its printed sheets match; the turn is kept with the block and undone in one step.',
    last: 'Owner, 2026-12-18: "a rotation tool to the toolbar. visible when the multi-page layout tool is in view… rotation in 15deg increment."',
  },
  {
    id: 'TC-462',
    group: G.fpp056,
    text: 'Given a quilt with a pieced block and an FPP block with sections bigger than a page, when you print it, then each block’s templates follow its page, the FPP block page names sections, and big sections share sheets.',
    steps: [
      'Open Quilt 6 (3); Print with every section ticked.',
      'Read the page order; look at the FPP block page.',
      'In the page map drag 2S onto 2T (the others stay put; the panel turns orange), drag it clear, nudge it, then Auto-place.',
      'Repeat with Trim and butt, and on a single FPP block’s own Print tab.',
    ],
    expect:
      'Quarter Log Cabin page, its templates, FPP block page (2A, 2B… one per section), its templates; 2S, 2T, 2U, 2V on 2 sheets; dragging moves only that section and pages follow; Auto-place puts them back.',
    last: 'Owner, 2026-12-18: "each block\'s elements should be grouped… multi-page pieces should try to fit on the same pages but if part A takes 2 pages, then adding B shouldn\'t increase the number of pages dedicated to A."',
  },
  {
    id: 'TC-461',
    group: G.fpp056,
    text: 'Given an FPP block with a node a hair off a line, when you open Detail or Sections, then the status says so and Put on the line fixes it.',
    steps: [
      'Open FPP block 24 (3); Draw › Sections.',
      'Read the status; press Show, then Put on the line.',
      'Undo, then redo.',
    ],
    expect:
      '"1 node sits a hair off a line…" with Show and Put on the line; after the fix the message and the false T2 set-in seam are gone; Undo brings them back.',
    last: 'Owner, 2026-12-18: "a button next to that status line that puts those nodes exactly onto the line".',
  },
  {
    id: 'TC-460',
    group: G.fpp056,
    text: 'Given an FPP block with a picture, when you open Copy in another shape, then the new shape fills about 90% of the preview and the Turn slider spins the block and picture on it.',
    steps: [
      'Sketchbook › FPP block menu › Copy in another shape; try each shape.',
      'Turn to 45°, move and scale it; Straighten; Center.',
      'Turn to 30°; Make the copy; open it.',
    ],
    expect:
      'The new shape nearly fills the preview; seams and picture turn together about the block’s middle; the copy has the seams and picture turned as previewed.',
    last: 'Owner, 2026-12-18: "in the FPP Copy in another shape tool, the new shape should fill the preview to around 90%. the original block should be rotatable relative to the new block with a second slider."',
  },
  {
    id: 'TC-459',
    group: G.fpp056,
    text: 'Given an FPP block, when you draw in Carve and in Detail, then carve and detail lines show in two colors that stand out on the picture (the Line tool and step name match), Carve hides detail lines, a detail line can become a carve line, and Sections can make a section per carve area.',
    steps: [
      {
        case: 'Colors',
        steps: ['Draw lines in Carve, then in Detail.', 'Look in Carve, then Detail.'],
      },
      {
        case: 'Make a carve line',
        steps: [
          'Detail: Make a carve line (repartition icon, C); tap a detail line whose ends are on carve lines or the edge.',
          'Tap a detail line with an end on another detail line.',
          'Carve: the same tool (Make a detail line); tap a carve line no other carve line ends on, then one another carve line ends on (that line is marked in red).',
        ],
      },
      {
        case: 'Sections',
        steps: [
          'Sections: Sections from carve areas (with and without sections already).',
          'Number painted sections.',
          'Undo.',
        ],
      },
      {
        case: 'Older block',
        steps: [
          'Open a block drawn before this change: every line is a carve line; Sections from carve areas is hidden.',
        ],
      },
    ],
    expect:
      'Carve shows only carve lines; Detail shows both colors; the tool converts only when neither end is on another detail line (else a message); the button paints a section per area and asks before replacing; each is one undo step.',
    last: 'Owner, 2026-12-17: "let\'s use different colors for carve lines and detail lines. detail lines aren\'t visible in carve tab. when moving to section tab, we\'ll have a button to offer to define sections based on carve regions"; "in detail mode, we\'ll have a button for converting a detail line to a carve line that works on any detail line as long as neither end lands on a detail line"; "use the repartition icon for this tool"; "the colors for the carve vs detail lines should be chosen to contrast with the current image. the line tool in the toolbar should match the chosen line type. the carve and detail label, when active, should also match."; "that button should convert to detail line, too, when in carve mode"',
  },
  {
    id: 'TC-458',
    group: G.fpp056,
    text: 'Given an FPP block with a picture, when you press H-center or V-center under the Move tool, then the picture centers across or up and down the block.',
    steps: [
      'Draw › Picture › Move: drag the picture off to one corner.',
      'H-center, then V-center.',
      'Turn it with Rotate, back to Move, H-center.',
      'Undo.',
    ],
    expect:
      'Each button centers the picture on its axis, keeping its size and turn; the buttons show only with Move; one undo step each.',
    last: 'Owner, 2026-12-17: "add a h-center and v-center button to the picture adding page in fpp"; "the buttons should be shown right under the move / rotate / ... and should be shown when in move mode"',
  },
  {
    id: 'TC-457',
    group: G.colors,
    text: 'Given a quilt with a block that has several colorings, when you tap it with Switch coloring and pick one, then that coloring shows there (or on every or alternate copy by Apply to).',
    steps: [
      {
        case: 'This',
        steps: [
          'Switch coloring (style icon); Apply to: This; tap a block; pick another coloring.',
        ],
      },
      {
        case: 'All / Alternate',
        steps: ['Apply to: All; tap the block; pick a coloring.', 'Apply to: Alternate; repeat.'],
      },
      {
        case: 'Edges',
        steps: ['Tap a block with one coloring.', 'Tap an empty space or a sash.', 'Undo.'],
      },
      { case: 'Tray', steps: ['Click a tray block’s coloring count: same menu as before.'] },
    ],
    expect:
      'The menu opens where you tapped, with the current coloring outlined; This changes one space, All every copy of that block, Alternate every other one; turns kept; a one-coloring block says so; empty spaces and sashes do nothing; one undo step.',
    last: 'Owner, 2026-12-17: "let\'s add a color variant switcher tool to the toolbar. uses the reset colors icon. respects the this/all/alternate picker. shows a context menu on clicked block with color variant options (reuse the existing one we use for blocks)"',
  },
  {
    id: 'TC-456',
    group: G.colors,
    text: 'Given a Straight Set block quilt, when you pick blocks with Select and use Move or Rotate, then they move space by space or turn in place, replacing what they cover.',
    steps: [
      {
        case: 'Select',
        steps: [
          'Select blocks: tap blocks (pick and unpick); drag a box across a 2 × 2; Ctrl+A; Esc.',
        ],
      },
      {
        case: 'Move',
        steps: [
          'Pick a 2 × 2; Move selected blocks: drag one space right; release.',
          'Drag part of the selection off the quilt edge; release.',
          'Arrow keys.',
        ],
      },
      {
        case: 'Rotate',
        steps: [
          'Pick a 2 × 2 with one turned block; Rotate: tap a picked block.',
          'Pick a 1 × 3 row; tap one of them with Rotate.',
        ],
      },
      {
        case: 'Elsewhere',
        steps: ['Open an On-Point or data quilt: no Select / Move tools.', 'Undo after each step.'],
      },
    ],
    expect:
      'Picked blocks glow; the move shows a blue outline where they land; landing replaces the blocks there and the spaces left are empty; blocks off the quilt are removed; a square 2 × 2 turns a quarter turn clockwise with each block turned, a 1 × 3 a half turn; each is one undo step.',
    last: 'Owner, 2026-12-17: "let\'s add a select tool and a move tool for standard quilts… use the rotate tool to rotate the blocks in place to the next orientation that preserves the bounding box aspect ratio"; "any blocks that move outside of the quilt layout will be discarded"; "moving a selection of blocks over top of other blocks replaces the blocks that would be covered"',
  },
  {
    id: 'TC-455',
    group: G.colors,
    text: 'Given a quilt with blocks placed, when you point at a block in the tray, then its spaces glow; when you set a block over a turned one, then it keeps the turn.',
    steps: [
      'Open the block quilts demo, Design tab, Blocks; point at each block tile, then move away.',
      'Rotate a placed block once (and flip one); Set another block over each with This.',
      'Set a block into an empty space.',
    ],
    expect:
      'Pointing lights the spaces holding that block and pales the rest, back to normal on leaving; the replacing block takes the old turn and flip; an empty space gets it unturned.',
    last: 'Owner, 2026-12-17: "didn\'t we have hover-highlighting on quiltblocks like we do on color palette cubes"; "when placing a block that replaces a different block… the rotation of the previous placement sticks"',
  },
  {
    id: 'TC-454',
    group: G.colors,
    text: 'Given a block, FPP block or rosette with painted patches, when you open its Colors section, then “This block” lists the colors and fabrics its shown coloring uses, above Project palettes.',
    steps: [
      'Open a painted block; Colors section.',
      'Pick a color in This block and paint; point at one (glow); right-click an own color › Edit….',
      'Switch to another coloring; paint a patch a new color.',
      'Same in an FPP block’s Color tab and a rosette.',
    ],
    expect:
      'This block shows each color once and follows the coloring and new paint; picking, glow and Edit… act on the same palette entry (editing changes it everywhere).',
    last: 'Owner, 2026-12-17: "in any of the block editors… show a block palette that sits right above the project palette section and shows all the colors currently in use in the block (virtual links to the actual color entries)"',
  },
  {
    id: 'TC-453',
    group: G.colors,
    text: 'Given any color picker (Add a color, a gradient stop, mask color, overlay tint), when you drag on the spectrum, then the RGB / HSV / Hex field follows live, and a typed color in any form is taken.',
    steps: [
      'Add a color: drag on the spectrum; switch RGB, HSV, Hex.',
      'In RGB type rgb(10, 20, 30) + Enter; in HSV type hsv(120, 60%, 60%) + Enter; paste teal; type nonsense.',
      'FPP Draw › Picture › Mask: open the mask color chooser; same checks. Look at the ring on the spectrum.',
    ],
    expect:
      'The field reads rgb(r, g, b), hsv(h, s%, v%) or #hex and changes while dragging; each valid color is taken; nonsense shows “Not a color the browser knows”; no preset-colors tab; the ring sits centered on the picked point.',
    last: 'Owner, 2026-12-17: "the readouts should change as the color is changed… rgb(r,g,b) in the box… hsv(h,s,v) live… ditch the last tab with the preselected colors"; "the same changes should be made to the one-color color picker"; "the colored dot in the middle of the white one in the picker drag zone isn\'t centered"',
  },
  {
    id: 'TC-451',
    group: G.blockEditor,
    text: 'Given a standard block in Draw, when you use the Arc tool, then click 1 sets the start, click 2 the end, the curve follows the pointer until click 3, and the Node tool’s hollow handle bends it later.',
    steps: [
      'Arc tool: click a node, click another (a straight preview follows the pointer between them), move the pointer to either side, click.',
      'Start another arc and press Esc after the second click.',
      'Edit nodes: drag the hollow handle in the middle of the arc, across to the other side.',
      'Undo.',
    ],
    expect:
      'The start and end snap like a line; the hollow control point snaps and sits where the arc’s tangents meet, its dashed box running centre → start → control point → end (a square for a quarter circle); Esc drops the unfinished arc; the handle bends the arc (to either side) and the patches follow; one Undo per arc or bend.',
    last: 'Owner, 2026-12-17: "click 1 places arc start, click 2 places arc end, then arc radius follows mouse until click 3… a ghost control node that adjusts radius after placement and can be dragged by the node tool"',
  },
  {
    id: 'TC-450',
    group: G.colors,
    text: 'Given the Add a color dialog, when you pick From a gradient, then you set stops and their colors, how many colors, drag a dot for each, and Add puts them all in the palette in one step.',
    steps: [
      {
        case: 'Quilt editor',
        steps: [
          'Colors tray: + (Add color), From a gradient.',
          'Stops 3; set each stop’s color.',
          'Colors slider to 8; drag dots; with a dot focused, use the arrow keys.',
          'Type a name, Add 8 colors; then Undo once.',
        ],
      },
      {
        case: 'Project palette',
        steps: ['Palettes tab: open a palette, +, From a gradient, Add.'],
      },
      { case: 'Editing', steps: ['Edit an existing color: no gradient choice.'] },
    ],
    expect:
      'The squares under the slider match the dots; Add adds them named “Name 1…8” (hex values with no name) to the palette (the opened one on the Palettes tab); one Undo removes them all; editing a color shows only the single-color editor.',
    last: 'Owner, 2026-12-17: "add support for adding several colors from a gradient… a sliding pick dot for picking each of the colors"',
  },
  {
    id: 'TC-449',
    group: G.ids008,
    text: 'Given one of your own items, when you rename it or change its author, then the app offers an ID made from the author and name, showing the current and new ID, and everything using it follows.',
    steps: [
      {
        case: 'Block editor',
        steps: [
          'Rename a block you made in a quilt (Block name), leave the field.',
          'Press Change ID.',
        ],
      },
      {
        case: 'Details tab',
        steps: [
          'Change the block’s author, leave the field; then Keep it.',
          'Leave the name field without changing it.',
        ],
      },
      {
        case: 'Palette and color',
        steps: ['Rename a palette from its menu; rename a color in the color editor.'],
      },
      {
        case: 'Setting off',
        steps: ['Settings › Project: switch off “Offer a new ID…”, rename again.'],
      },
    ],
    expect:
      'The dialog shows Current ID and New ID (author.name, with -2 if taken); Change ID keeps the editor open on the block at its new address, and the quilt still shows it; Keep it changes nothing; no dialog when nothing changed or with the setting off.',
    last: 'Owner, 2026-12-17: "when renaming an element in a project or changing the author, a prompt should offer to change the ID… there should be a user setting to turn this prompt on or off"',
  },
  {
    id: 'TC-448',
    group: G.fpp056,
    text: 'Given an FPP block with a reference picture, when you pick Rotate in Draw › Picture and turn it, then the picture turns about its middle in steps (15° by default), and the helpers follow it.',
    steps: [
      'Draw › Picture: the tools read Move, Rotate, Mask, Reveal. Pick Rotate.',
      'Press the turn-right button twice; drag around the picture; change the step to 5° and drag again; press Straighten.',
      'Turn it 30°, then Move: drag a corner; Mask: paint a little.',
      'Carve and Detail: look at the suggestions; Color: Fill every patch from the picture.',
      'Export as .rrqbl with the picture, import it into another project.',
    ],
    expect:
      'It turns 15° per press and in 15° (then 5°) steps when dragged, the angle shown; Straighten puts it back at 0°; the corner drag keeps the opposite corner still; the mask paints where you brush; suggestions and filled colors follow the turned picture; the turn comes back with the import.',
    last: 'Owner, 2026-12-16: "let\'s add a rotate between move and mask, reveal… defaults to 15deg increments" (stored angle, new format versions)',
  },
  {
    id: 'TC-447',
    group: G.fpp056,
    text: 'Given an FPP block with a picture and no picture colors yet, when you press Fill every patch from the picture, then colors are picked and every patch filled in one press; picked colors can be edited; a pointed-at color glows inside its patches.',
    steps: [
      'Color tab: Pick colors from the picture sits on top, then Colors to pick, then the colors, then Fill every patch from the picture.',
      'Press Fill every patch from the picture once.',
      'Click a color chip’s swatch: Edit color opens; change it and Save.',
      'Point at a color (a chip or the palette): look at the glow; also on a block and a quilt.',
      'Draw › Picture: the brushes read Move, Mask, Reveal.',
    ],
    expect:
      'One press picks the colors and fills every patch; the edited color changes its patches; the glow lies inside the lit patches only, not either side of the seam; Mask hides, Reveal shows.',
    last: 'Owner, 2026-12-16: "i have to fill every patch from the picture twice"; "click to edit the colors that were picked"; "an inset glow, not even to both sides of the line"; "rename keep and remove to mask and reveal"',
  },
  {
    id: 'TC-446',
    group: G.fpp056,
    text: 'Given an FPP block whose sections join out of letter order, when you press Letter sections in join order, then the sections are renamed so the joins read A + B, then C + D…',
    steps: [
      'Open FPP block 1 › Draw › Sections; press Number painted sections. The status reads "✓ Join A + B, then E + F, then D + EF…".',
      'Press Letter sections in join order under it; then Undo.',
    ],
    expect:
      'The status reads "Join A + B, then C + D, then CD + E, then CDE + F, then AB + C–F"; the button is gone; each section keeps its patches and numbers under its new letter; Undo brings the old letters back.',
    last: 'Owner, 2026-12-16: "if the sections aren\'t in alphabetical order, provide a button that offers to put the sections into join order"',
  },
  {
    id: 'TC-445',
    group: G.fpp056,
    text: 'Given an FPP block with sections, when you switch Suggest sections to Section A, then Seam hypergraph, Grow sections and the Clear and Number buttons act on section A only; labels sit in the middle of their patches.',
    steps: [
      'Open FPP block 1 › Draw › Sections. Look at the labels in thin patches along the edges.',
      'Pick section A, switch to Section A: press Seam hypergraph, then Another, then Use it.',
      'Press Clear A numbers, then Number A in order; then Clear A labels.',
      'Switch back to All sections: the buttons read Clear labels, Clear numbers, Number painted sections and act on every section.',
    ],
    expect:
      'Labels centred in their patches; the proposal names section A and replaces only it (later letters move up when it splits); the Clear and Number buttons leave other sections unchanged.',
    last: 'Owner, 2026-12-16: "the labels aren\'t centered on their patches"; "let\'s introduce a toggle that switches between all sections and selected section"',
  },
  {
    id: 'TC-444',
    group: G.fpp056,
    text: 'Given an FPP block, when you point at a color in its Color tab, then that color’s patches glow and the rest pale, as in the block editor; when you add a picture in Draw › Picture, then it shows at 100% opacity.',
    steps: [
      'Open an FPP block › Color: point at each color chip (and the palette’s colors).',
      'Draw › Picture: set Picture opacity to 30%, then add (or replace) a picture.',
    ],
    expect:
      'The color’s patches glow together, the others pale; moving off clears it. The new picture shows at 100% (the slider reads 100%).',
    last: 'Owner, 2026-12-16: "fpp blocks don\'t seem to have the color hovor highlighting that we have elsewhere"; "when adding a picture in the reference picture tab, the opacity should be 100%"',
  },
  {
    id: 'TC-443',
    group: G.fpp056,
    text: 'Given an FPP block whose patches are all painted into sections, when you open Draw › Sections, then Number painted sections is the main button and numbers inside each; Clear <letter> numbers unnumbers just the picked section; printed patch labels sit at each patch’s middle.',
    steps: [
      'Open FPP block 1 (all six sections painted): the Suggest caption says every patch is in a section; Number painted sections is blue. Press it.',
      'Pick section C under Section: the button reads Clear C numbers. Press it: only C goes back to painted. Number painted sections again.',
      'Print the block: look at the patch labels in each section template, and at the Sections step’s labels on screen.',
    ],
    expect:
      'All six sections get numbers; Clear C numbers takes off only C’s (undo brings them back); each printed label is centred in its patch (the middle of its area), as big as fits there, as on screen.',
    last: 'Owner, 2026-12-16: "the app should still help pick order within a section even if the sections are all defined"; "only clear the numbers within the currently selected section"; "make sure the labels for FPP sit at the centroid of their patch"',
  },
  {
    id: 'TC-442',
    group: G.snapSync,
    text: 'Given a block editor’s grid snapping, when you change Divisions and switch to Step (or the other way), then the other already matches.',
    steps: [
      {
        case: 'Block editor',
        steps: [
          'Your own 12 in block › Draw › Snapping & graph paper: Divisions, Across 4. Switch to Step.',
          'Set Snap every 2 in; switch to Divisions. Try Across 7, then Step.',
        ],
      },
      {
        case: 'FPP block',
        steps: [
          'Draw › Carve › Snapping › Grid: Divisions, Across 4; switch to Step.',
          'Set Grid spacing; switch back to Divisions.',
        ],
      },
    ],
    expect:
      'Across 4 → Snap every 3 in; 2 in → Across 6, Down 6; Across 7 → 1 11/16 in (to the 1/16 in), and back gives 7. A step that doesn’t fit evenly gives the nearest whole count. FPP the same.',
    last: 'Owner, 2026-12-13: "the steps and divisions should be synced so changing one, when switching to the other, means the other is also changed"',
  },
  {
    id: 'TC-441',
    group: G.search067,
    text: 'Given any page, when you press / or the magnifying glass and type, then results come in under a big search field: places and tabs first, then actions, then things in the project; help only with help: or ?:.',
    steps: [
      {
        case: 'Opening',
        steps: [
          'Open a demo. Press / (not in a text field): search opens, the page behind lightly dimmed. Escape closes it.',
          'Click the magnifying glass beside the bug button. Press / while typing in a field elsewhere (a name): it types a slash.',
          'Settings › Interface › Search shortcut: try Ctrl+K, Ctrl+Space, Shift+Space, None, then back to /.',
        ],
      },
      {
        case: 'Results',
        steps: [
          'Type quilt: Project › Quilts, then New quilt, then the quilts. Arrow keys and Enter, or click.',
          'Try app: lib, project: (only things in the project), quilt:, block: (FPP blocks, shapes and rosettes too), fpp:, shape:, rosette:, palette:, color:, fabric:, do: new.',
          'Try help: binding and ?: half (titles and calculators); binding without a prefix finds no help.',
          'Click a pill under the field (quilt:): it goes in front of what you typed. Type bl: block: shows in grey; Tab finishes it. Type quilt: by hand too: each becomes a pill in the field; its × or Backspace in an empty field takes it off.',
          'Pick a colorway of a quilt, and a coloring of a block with several.',
        ],
      },
      {
        case: 'Context',
        steps: [
          'Open a quilt, then search print: Print › <its name> switches its tab. Same in a block (an FPP block: Draw › Carve…), a shape and a rosette.',
          'On Home: Open recent: <name> (Chrome or Edge). With nothing open: no Project tabs, no Save.',
          'In a read-only second tab: no New, Import, Save, Undo.',
          'In a quilt, search do: Save image, Export quilt…, Create copy, New colorway from palette…, Delete quilt, seam lines, block names, sidebar. Try each.',
          'In your own block: Save image, Export, Edit a copy, Copy in another shape (FPP), New coloring from palette swap, Add or sync to my library, Tags, Delete. In a library block: Edit (make a copy), Create a coloration variant, Tags.',
          'In a shape or rosette: Export, Duplicate (or Edit a copy for a library one), Add to my library, Delete.',
        ],
      },
    ],
    expect:
      "Search opens from / and the button (and the chosen shortcut), and each result goes where it says: the tab, the item (a colorway shown, a coloring picked), or the action runs. Editor tabs only show for the open item, named for it. An editor's card actions run there, or on the Project page with the same dialog as the card menu.",
    last: 'Owner, 2026-12-10: "I want to add a command palette to RRQuilts."',
  },
];

/** `build`: the exact build it was tested on. `iterate`: works, but needs another round (see note). */
export type CheckState = {
  status: 'ok' | 'iterate' | 'problem';
  note?: string;
  at: string;
  build: string;
};

/** Kept apart from the app's own data (settings are `rrq.settings`). */
const KEY = 'rrq.dev.checklist';

export function loadChecks(): Record<string, CheckState> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? carryForward(raw as Record<string, CheckState>)
      : {};
  } catch {
    return {};
  }
}

/** Marks a release line that has taken over the previous line's results (once). */
const CARRIED = '@carried';
const newer = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if (x![i] !== y![i]) return (x![i] ?? 0) > (y![i] ?? 0);
  return false;
};
/**
 * A new release line starts from the newest earlier line's results, each still showing the build it
 * was tested on, so testing carries on where it was. Once only: Start over then really starts over.
 */
export function carryForward(state: Record<string, CheckState>, version = VERSION) {
  if (`${version}:${CARRIED}` in state) return state;
  const lines = [...new Set(Object.keys(state).map((k) => k.split(':')[0]!))];
  const prev = lines.filter((v) => newer(version, v)).sort((a, b) => (newer(a, b) ? -1 : 1))[0];
  const carried = Object.fromEntries(
    Object.entries(state)
      .filter(([k]) => prev && k.startsWith(`${prev}:`) && !k.endsWith(CARRIED))
      .map(([k, v]) => [`${version}:${k.slice(prev!.length + 1)}`, v]),
  );
  const marker = { status: 'ok', at: '', build: version } as CheckState;
  return { ...carried, ...state, [`${version}:${CARRIED}`]: marker };
}
export function saveChecks(state: Record<string, CheckState>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage blocked: progress lasts until the page closes.
  }
}

/** Free text the tester puts between checks: before check `before` (TC-###), or at the end of a
 *  group (`after:TC-###`, its last check). */
export interface ChecklistNote {
  id: string;
  before: string;
  text: string;
}
const NOTES_KEY = 'rrq.dev.checklist.notes';
export function loadNotes(): ChecklistNote[] {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTES_KEY) ?? '[]') as unknown;
    return Array.isArray(raw)
      ? raw
          .filter(
            (n): n is ChecklistNote =>
              !!n &&
              typeof n === 'object' &&
              typeof (n as ChecklistNote).id === 'string' &&
              typeof (n as ChecklistNote).before === 'string' &&
              typeof (n as ChecklistNote).text === 'string',
          )
          // '' was the end of the list before each group had its own end.
          .map((n) => (n.before ? n : { ...n, before: `after:${CHECKS.at(-1)!.id}` }))
          // A check is removed once its round is addressed: its notes go with it.
          .filter((n) => CHECKS.some((c) => `after:${c.id}` === n.before || c.id === n.before))
      : [];
  } catch {
    return [];
  }
}
export function saveNotes(notes: ChecklistNote[]) {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  } catch {
    // Storage blocked: notes last until the page closes.
  }
}
