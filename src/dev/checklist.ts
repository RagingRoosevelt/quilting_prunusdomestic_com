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
};

export const CHECKS: Check[] = [
  {
    id: 'TC-188',
    group: G.data046,
    text: 'Given a Weeks data quilt that covers a leap day, when you choose how Feb 29 is handled in Details › Data quilt, then the numbers and the Entries dialog follow that choice.',
    steps: [
      {
        case: 'Weeks in 2028',
        steps: [
          'Start a data quilt by weeks from 1 January 2028.',
          'Open Details › Data quilt and find Leap day.',
          'Choose Extra single-day number and look at the list of numbers.',
          'Give the week block a 2-day variant (Draw tab › Variant › 2 days).',
          'Choose Average, then Ignore, and each time open the Entries dialog on Feb 29.',
        ],
      },
      {
        case: 'Category values',
        steps: ['Add a category value such as Mood, with Leap day on Average.'],
      },
      {
        case: 'Other years and plans',
        steps: [
          'Change the start to 2027, then the plan to Months.',
          'Change the plan to Days, place a block on Feb 29, then choose Ignore.',
        ],
      },
    ],
    expect:
      'Leap day shows only when the quilt covers Feb 29 (not for 2027 or Months). Extra: the numbers run Jan 1, Wk 1 … Wk 52, Dec 31; with the 2-day variant the last number is Dec 30–31 and shows that variant. Average and Ignore: 53 numbers, and Entries marks Feb 29 “Averaged into Feb 28” or “Not shown in the quilt”. With a category value and Average, Categories round (Down / Up) appears. A Days plan offers Average, Ignore and Extra, and switching to Ignore with a block on Feb 29 asks first.',
    last: '"let’s have the leap year question be a setting in the details / data quilt section" / "for day mode, let’s give the user the option between “average feb 28 & feb 29”…" / "no let’s just have this as a setting for the whole quilt for any category series"',
    to: '/',
  },
  {
    id: 'TC-403',
    group: G.fpp056,
    text: 'Given a project, when you make a block with the FPP switch, then it opens on Draw › Picture, and a picture added there can be moved and sized on the canvas and stays put.',
    steps: [
      'Blocks tab › New block: pick FPP on the switch above the shapes, square, 10 in. Make block.',
      'Add a picture (try Keep up to 800, then 1600: the preview and size change). Use this picture.',
      'Drag the round middle handle, then a corner handle. Undo once. Save, reopen the project.',
      'Add the same file again at another Keep up to; then a different file.',
    ],
    expect:
      'The tabs are Details, Draw, Color, Print (no 3D Print). The picture moves with the middle handle and scales from a corner (keeping its shape); undo takes back one drag. After reopening it is where you left it. The same file again lands in the same place; a different one says it is not the picture the block was placed on and is fitted to the block.',
    last: '"I want to handle placing the image for the block by having resize handles and a drag handle for the block. I think the slider approach we’re doing now is cludgy"',
    to: '/',
  },
  {
    id: 'TC-404',
    group: G.fpp056,
    text: 'Given an FPP block with a picture, when you go to Carve and tap a dashed suggestion on the canvas, then that cut is added, and the patches it leaves of one color get a tick.',
    steps: [
      'Draw › Carve. Hover the dashed cuts (the area each cuts off lights up).',
      'Tap a cut on the canvas, then use Add the biggest twice.',
      'Change Color range and Purity.',
    ],
    expect:
      'Each tap or button adds the cut as a line, the status counts patches and lines, and patches already one color get a ✓. The suggestions change with the sliders. No cut is offered twice.',
    last: '"tapping on a suggested cut should add the cut, it shouldn’t be based only on the buttons in the sidebar"',
    to: '/',
  },
  {
    id: 'TC-405',
    group: G.fpp056,
    text: 'Given an FPP block, when you draw with Line, Vertex, Split and Delete (rail, or L, V, S, D), then lines run on to the next line, nothing splits unless you split it, and a node sitting on a line slides along it.',
    steps: [
      {
        case: 'Lines',
        steps: [
          'Draw a short line in the middle of the block, then a short one up from it.',
          'Turn off Run lines on and draw another.',
        ],
      },
      {
        case: 'Nodes',
        steps: [
          'Vertex: drag the T where the second line meets the first along it; then drag the first line’s end along the block’s side.',
          'Split: tap the T, then drag it with Vertex. Delete: tap that node.',
        ],
      },
      {
        case: 'Snapping',
        steps: ['Open Snapping, change a gravity, turn on rings, draw near another line’s end.'],
      },
    ],
    expect:
      'Free ends run on to the next line or edge (shown faintly while dragging); with Run lines on off they stay. The T is a blue diamond and slides along its line; it rides along when that line’s end moves. After Split, dragging it bends the line; Delete joins the halves back into one straight line. The readout names what it snapped to. Undo and redo (Ctrl+Z, Ctrl+Shift+Z) work for each step.',
    last: '"we should instead add a \\"split\\" tool that when clicking on a line places a vertex at that spot and split the line"',
    to: '/',
  },
  {
    id: 'TC-406',
    group: G.fpp056,
    text: 'Given an FPP block with a picture, when you pick each Detail helper, then picture-edge lines can be tapped in, a rough line fits onto the picture edge, and a tapped color area is outlined.',
    steps: [
      'Draw › Detail: Suggest lines along picture edges; tap one on the canvas.',
      'Fit each line I draw to the picture edge; draw roughly along an edge.',
      'Tap a color area to outline it (Line tool); tap an area.',
    ],
    expect:
      'Each adds straight lines along the picture: suggested ones run on to the lines they meet, a fitted line lies on the edge, and an outline shares edges with lines already drawn.',
    to: '/',
  },
  {
    id: 'TC-407',
    group: G.fpp056,
    text: 'Given a drawn FPP block, when you go to Sections, then you can use a suggestion, place numbers by tapping, paint sections without numbers, and see each section checked.',
    steps: [
      {
        case: 'Suggestion',
        steps: ['Press Seam hypergraph and Use it (more in TC-414).'],
      },
      {
        case: 'By hand',
        steps: [
          'Clear labels. Pick A and tap patches in order. Pick B (its number starts at 1); hover chip B.',
          'Turn on Paint (or ⛔) and drag over patches; Number painted sections.',
          'Turn on Erase labels and drag over a patch.',
        ],
      },
    ],
    expect:
      'Numbers appear one at a time (A2 only after A1 is placed). Hovering or holding a section chip lights its patches; hovering a number lights that patch. The status says whether each section sews, whether painted ones sew in some order, and how they join; a patch that can’t be sewn next is outlined red. On a big design the suggestion gives up with a message and offers Grow sections.',
    last: '"hovering/long-pressing a section picker button should highlight the patches of that section. hovering over a sewing number should highlight that section’s sewing number"',
    to: '/',
  },
  {
    id: 'TC-410',
    group: G.fpp056,
    text: 'Given an FPP block with a picture, when you open Color, then it paints as other blocks do: Paint, Spray and Eyedropper, with colors and fabrics from the palette tray, plus chips of colors from the picture.',
    steps: [
      'Color: Pick colors from the picture; Fill every patch from the picture.',
      'Pick a chip and drag over patches with Paint; Spray a patch; Eyedropper a patch.',
      'Pick a fabric in the palette tray below and paint a patch with it.',
      'Remove a chip with ×. Change Patch color opacity and Picture opacity; turn Section labels off.',
      'Draw › Picture with a mask: pick the hidden part’s color from the swatch.',
    ],
    expect:
      'Chips show a large swatch, the code and its patch count; picking one selects it in the tray too. × takes the color off its patches. The status lists each color’s and fabric’s patches and area. The mask color opens the same picker as the overlay tint. The Draw tab’s steps show no colors.',
    last: '"we need to use the same general color system for fpp blocks as we do elsewhere since we\'ll need to support painting from palettes"',
    to: '/',
  },
  {
    id: 'TC-419',
    group: G.fpp056,
    text: 'Given an FPP block with lines that bend slightly, when you turn on Show almost-straight lines, then each slight bend is marked in orange with a count, and Straighten clears them.',
    steps: [
      'Import the converted prototype block; Draw › Detail; turn on Show almost-straight lines.',
      'Straighten (T) the triangle’s right side: tap its top piece, then its bottom piece.',
    ],
    expect:
      'Orange lines and rings at each bend (4 on the prototype block), the count under the switch; after straightening, the side’s marks go and the count drops. Straight lines and corners are never marked.',
    last: '"let\'s also add an almost-straight-line detector/highlighter option"',
    to: '/',
  },
  {
    id: 'TC-430',
    group: G.fpp056,
    text: 'Given a standard block, a quilt or a data quilt with a template bigger than a page, when you print it, then it prints across sheets as FPP sections do, with the Multi-page templates aids and a placing panel.',
    steps: [
      {
        case: 'Standard block',
        steps: [
          'New block (Standard). Print tab › Size › Custom size 30 × 30.',
          'Open Multi-page templates: switch Overlap / Trim and butt, marks, join labels, scale square.',
          'In the panel above template A’s sheets: drag; nudge; Center; Corner; Fewest sheets. Reopen the Print tab.',
        ],
      },
      {
        case: 'Quilt',
        steps: [
          'Open a quilt with a big template (a large setting triangle or border piece); Print tab › Templates. (Tests tab › Print › P5 has one ready: G030, three big templates.)',
          'Change a Multi-page templates option and move a template in its panel; reopen the Print tab.',
        ],
      },
      {
        case: 'Library block',
        steps: [
          'Print a block from the library (a demo quilt’s block) at a large custom size; change an option.',
        ],
      },
      {
        case: 'Data quilt instructions',
        steps: [
          'Open a data quilt with big blocks (or set a big block size); Print its instructions (/data/steps) with templates.',
          'Change a Multi-page templates option; move a template in its panel; reopen the instructions.',
        ],
      },
      {
        case: 'EPP quilt',
        steps: [
          'Open an EPP quilt; set its unit large enough that a shape is bigger than a page; Print tab with Paper and Fabric templates.',
        ],
      },
      {
        case: 'FPP block from earlier this round',
        steps: [
          'Import an FPP .rrqbl saved before this change (one whose sections you had placed on their sheets, such as cropped (2)); Print tab.',
        ],
      },
      {
        case: 'Read-only project',
        steps: [
          'Open the project in a second tab (read-only there); in that tab change a Multi-page templates option and move a template.',
        ],
      },
    ],
    expect:
      'No more automatic “part 3 of 4” tiling: big templates print on sheets with the chosen aids and “join to pg N”, empty sheets left out. Choices and places are kept with your own block or quilt. On a library block the options still change the printout and the caption says they last until you close the app. An FPP block prints as before, its earlier choices and places kept. Data quilt instructions and EPP templates print big ones the same way. In the read-only tab the options change that tab’s printout only, nothing is saved, and the other tab is unchanged.',
    last: '"let\'s re-use the mutli-page tempalte handling that we built for FPP to work for other quilt types that tackle multi-page tempalte printing"',
    to: '/',
  },
  {
    id: 'TC-429',
    group: G.fpp056,
    text: 'Given an FPP section printed across sheets, when you look at its sheets, then each join is labelled with the page number it joins ("join to pg 12"), matching the footers, and no grid name like A1 or page number is printed in the sheet’s corner.',
    steps: [
      'Print the sectioned block on Letter; find sections X and Y (each on two sheets).',
      'Turn Join labels (page numbers) off, then on again.',
      'Look at the placing panel above each section’s sheets.',
    ],
    expect:
      'Each edge with a neighbour says "join to pg N", and N is the neighbour’s footer page number. The sheet’s corner has no label (its number is in the footer). The panel names each sheet by page number. With the option off the join labels go.',
    last: '"we\'re using A# to designate the pages that it covers. This feels overloaded / confusing given that we\'re also using A# for patch ordering within the A section. Can we use `pg #`" · "We don\'t need that top left page number since it\'s already present in the footer"',
    to: '/',
  },
  {
    id: 'TC-428',
    group: G.fpp056,
    text: 'Given an FPP block with a picture, when you open Color, then Colors from the picture is its own section right above the palette, with its chips, buttons and sliders.',
    steps: ['Open the Color tab; open and close the Colors from the picture section; pick a chip.'],
    expect:
      'The section sits above the palette tray’s colors. Picking a chip selects that color for Paint and Spray.',
    last: '"let\'s move the "colros from the picture" and associated buttons/sliders into a section right above palettes"',
    to: '/',
  },
  {
    id: 'TC-427',
    group: G.fpp056,
    text: 'Given an FPP picture with a mask, when the background is hidden, then the hidden part shows in the chosen mask color, whether or not Keep or Remove is picked.',
    steps: [
      'Draw › Picture: Remove the background (or paint with Remove); with Remove picked, set Hidden part shows as to a color.',
      'Pick Move; tick Hide the background. Untick it, tick it again.',
      'Go to Carve and back to Picture.',
    ],
    expect:
      'The hidden part shows in the chosen color with Move picked too, never black; Hidden part shows as stays offered while the background is hidden.',
    last: '"when I\'m not on keep/remove, the masked region only shows as black, not as the selected color."',
    to: '/',
  },
  {
    id: 'TC-426',
    group: G.fpp056,
    text: 'Given an FPP section bigger than a page, when you print the block, then it prints across sheets with the chosen aids; a panel in the preview (not a page, not printed, not numbered) places it on its sheets.',
    steps: [
      'Print the sectioned block on Letter (sections X and Y are wider than a page).',
      'Change each Multi-page templates option: Overlap / Trim and butt, overlap, shading, trim lines, each mark kind, labels, scale square.',
      'In the placing panel above each section’s sheets: drag; nudge; Center; Corner; Fewest sheets.',
      'Check the page count and the footers; print (or print to PDF); reopen the Print tab.',
    ],
    expect:
      'The options can be changed and sheets follow them. The placing panel looks like a panel, not a page; it isn’t counted (footers run 1 to N without it) and isn’t printed; no page map page prints. Choices and positions are still there after reopening.',
    last: '"all of the multi-page template options are disabled so I can\'t change them" · "the overlapping tool shouldn\'t be styled to look like a page and it shouldn\'t increment the page enumeration" · "it also shouldn\'t be part of what prints" · "we still have the overlap view as a printed page. that should be removed"',
    to: '/',
  },
  {
    id: 'TC-424',
    group: G.fpp056,
    text: 'Given an FPP block, when you print it on its own, then it prints a title page, a yardage estimate, an assembly map and the section templates, with no rotary cutting chart.',
    steps: [
      'Open the sectioned block; Print tab; look at the parts offered and the pages.',
      'Look at the assembly map and the template pages’ packing.',
    ],
    expect:
      'Parts: Title page, Yardage estimate, Assembly map, Templates (no rotary chart). The yardage has no backing or binding rows. The map shows each section tinted and lettered with the join order under it. Templates run A to Z, small ones beside big ones, never overlapping.',
    last: '"let\'s skip a rotary cutting chart alltogether but let\'still do a yardage guide and show an assembly map before we have the templates pages"',
    to: '/',
  },
  {
    id: 'TC-423',
    group: G.fpp056,
    text: 'Given an FPP block’s section templates, when they print, then each patch label stays inside its own patch (turned along long thin ones) and no caption runs off the page.',
    steps: ['Print the sectioned block’s templates; look at sections with slivers (A, U).'],
    expect:
      'Labels never cross into a neighbouring patch; slivers’ labels lie along them, smaller when they must be. Captions under templates near the right edge stay on the page.',
    last: '"we need to make sure the labels of these sewing templates don\'t overlap their neighbors ... and we need to make sure they don\'t run off the edge of the page, either"',
    to: '/',
  },
  {
    id: 'TC-422',
    group: G.fpp056,
    text: 'Given an FPP block, when you print it on its own with Title page ticked, then the first page is a title page like a quilt’s: picture, title, author, size, without patch labels or fabrics.',
    steps: ['Open an FPP block; Print tab; tick Title page (the block page’s place).'],
    expect:
      'The first page shows the block’s colored picture, its title large under it, “By …”, the scale and finished size, credits and notes; no patch letters, no fabric list. A standard block still prints its block page.',
    last: '"FPP blocks need a title page that\'s produced when they\'re printed stand-alone. the title page should skip the patch labels and fabric for the block."',
    to: '/',
  },
  {
    id: 'TC-421',
    group: G.fpp056,
    text: 'Given an FPP block with sections, when you print its templates, then each section prints as one template with its patches together and the seam allowance round the outside only.',
    steps: [
      'Open the sectioned block; Print tab; Templates on.',
      'Look at a section’s template; try Mirror templates and Tint by fabric.',
      'Put the block in a quilt and print the quilt’s templates.',
    ],
    expect:
      'One template per section, its patches labelled (U1, U2…) with the seams between them drawn, the sewing line round the section and the cutting line a seam allowance outside it, none inside. The key labels each patch. In a quilt, the note says how many to make.',
    last: '"for FPP templates, all patches in a section print together. no seam allowance is present between them but we do have SA around the outside of the section."',
    to: '/',
  },
  {
    id: 'TC-420',
    group: G.fpp056,
    text: 'Given a line drawn in pieces that bend slightly, when you pick Straighten and tap one piece then another along it, then they become one straight line, its marks go, and no labels are lost.',
    steps: [
      'Open the block with sections (cropped (2)); Draw › Detail; pick Straighten (the marks turn on).',
      'Tap the piece between V and U11, then the next piece along towards the edge.',
      'Tap a piece, then a line off to the side (not along it). Undo.',
    ],
    expect:
      'The seam becomes one straight line; its orange mark goes; every patch keeps its label. A line off to the side: a message, nothing changes.',
    last: '"it doesn\'t seem to cause the almost-straight lines to become unhighlighted. it also seems to cause random patches to become unlabeled"',
    to: '/',
  },
  {
    id: 'TC-417',
    group: G.fpp056,
    text: 'Given sections that can’t all be joined, when you stop labelling, then the app offers a split that lets them join or clears some pairs (later letters move up), and looks again after each.',
    steps: [
      'Import 2025-08-17 04.10.48-cropped(4).rrqbl; Draw › Sections; wait a moment.',
      'Show the offer, then Split; repeat while offers come.',
    ],
    expect:
      'Offers come one after another (on cropped(4): E after E2, then L after L6, then K after K2) and the status ends with the join order, letters going past Z as AA, long groups as ranges.',
    last: '"can\'t it see if a split improves the situation? to decide if it should offer one"',
    to: '/',
  },
  {
    id: 'TC-415',
    group: G.fpp056,
    text: 'Given an FPP block whose straight-looking line bends slightly, or whose sections can’t all be joined, when you open Sections, then each message has Show, the bend has Straighten, and the join message names the pairs.',
    steps: [
      'Import 2025-08-17 04.10.48-cropped(2).rrqbl; Draw › Sections.',
      'Show the bend message; Straighten; check the patches are unchanged.',
      'Show the join message; read the pairs it names.',
      'Clear some sections; Seam hypergraph; Use it.',
    ],
    expect:
      'Show rings the bent points; Straighten removes the message without adding patches. The join message names pairs (DE, JK, …) and Show draws their shared seams in red. Seam hypergraph proposes sections for the open patches only, whatever the kept sections are.',
    last: '"any messages that are produced there need to be accompanied by a button to highlight the issue"',
    to: '/',
  },
  {
    id: 'TC-414',
    group: G.fpp056,
    text: 'Given an FPP block with some sections labelled, when you press Seam hypergraph or Grow sections, then a proposal for the unlabelled patches shows and is applied only on Use it.',
    steps: [
      'Label a few sections by hand, leaving patches without labels.',
      'Press Grow sections; press Another; press Cancel.',
      'Press Seam hypergraph; then Grow sections again and Use it.',
    ],
    expect:
      'Your labels stay as they are; the proposal shows faded on the unlabelled patches, lettered after yours, with a bar saying how many sections. Cancel leaves everything as it was. Use it adds the proposed sections after yours (one undo step).',
    last: '"let\'s move the seam hypergraph and grow sections into buttons. and they should work only on the unset patches. they should still show a proposal that has to be accepted before it is applied."',
    to: '/',
  },
  {
    id: 'TC-413',
    group: G.fpp056,
    text: 'Given an FPP block with a Y junction (three seams meeting, none straight on), when the Sections step finds no suggestion, then Show them circles the junctions and outlines their patches.',
    steps: [
      'Import the converted prototype block (or draw a Tumbling Block); Sections; press Seam hypergraph.',
      'Read the status; press Show them, then Hide them.',
    ],
    expect:
      'The status counts the points that need a set-in seam. Show them rings each in red and outlines the patches round them; Hide them clears it. The search answers at once instead of giving up.',
    last: '"can these patches be highlighted based on a button press in that message?"',
    to: '/',
  },
  {
    id: 'TC-412',
    group: G.fpp056,
    text: 'Given the Sections step, when you place a sewing number and undo, then the number picked goes back with it.',
    steps: ['Pick section A; tap a patch to place A1.', 'Undo (Ctrl+Z), then Redo (Ctrl+Shift+Z).'],
    expect:
      'Undo takes A1 off and A1 is picked again (no A2 button); Redo puts A1 back with A2 picked.',
    last: '"if I place B1 on the board, while undo does remove b1, it doesn\'t move the selection back to b1, getting rid of the b2 button"',
    to: '/',
  },
  {
    id: 'TC-411',
    group: G.fpp056,
    text: 'Given an FPP block with seams and a picture, when you choose Copy in another shape, then you can move and scale it on the new shape before it is trimmed.',
    steps: [
      'Sketchbook: the FPP block’s menu › Copy in another shape…; pick Hexagon.',
      'Drag the block in the preview; scale it with the slider and the mouse wheel; Center puts it back.',
      'Make the copy; look at Draw and Color.',
    ],
    expect:
      'The preview shows the block, its picture and the new outline, with what will be trimmed dimmed. The copy matches the preview: nothing stretched, the picture still lines up with the seams, colors and sections kept where their patches survive, and the old edge a seam where it falls inside.',
    last: '"let\'s have that tool let you re-position and scale everything before the extra is trimmed"',
    to: '/',
  },
  {
    id: 'TC-409',
    group: G.fpp056,
    text: 'Given an FPP block with a picture, when you export it as .rrqbl, add it to My library and share a pack, then you are asked about the picture each time and packs leave it out unless asked.',
    steps: [
      'Sketchbook: Export (.rrqbl): choose Leave it out, then again with Include it. Import both into another project.',
      'Add to My library (choose either). Libraries › Share a pack with that block: with and without Include FPP blocks’ reference pictures.',
    ],
    expect:
      'The block imported with the picture shows it in Draw › Picture; the one without has none and is still an FPP block. The pack has the picture only when asked.',
    to: '/',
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
