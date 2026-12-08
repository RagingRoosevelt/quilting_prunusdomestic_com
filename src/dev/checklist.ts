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
    id: 'TC-437',
    group: G.fpp056,
    text: 'Given the project’s EPP tab, when you look at Mine, then New shape, New rosette and Import are stacked in one card space, a row each, as New and Import are on the other tabs.',
    steps: [
      'Open the EPP tab with no shapes or rosettes of your own, then with some.',
      'Try it on a phone-width window too.',
    ],
    expect:
      'The three buttons fill one card’s space in the Mine grid, a third of its height each, with your shapes and rosettes beside them. Each still works.',
    last: '"let\'s stack up the EPP "new shape", "new rosette", "import" buttons like we do for the other tabs. let\'s have the three buttons occupy one column, split into three rows" · "of a card space"',
    to: '/',
  },
  {
    id: 'TC-436',
    group: G.fpp056,
    text: 'Given a project with standard and FPP blocks, when you open the sketchbook, then FPP blocks have their own FPP tab, listed as the Blocks tab lists blocks, and the Blocks tab shows only standard ones.',
    steps: [
      'Open a project with both kinds (import an FPP .rrqbl if needed). Look at the tab counts.',
      'Blocks tab: New block; look at the dialog. Cancel.',
      'FPP tab: filters, My FPP blocks, library sections (add an FPP block to My library first); each card’s menu (Copy in another shape, Print, Export, Add to My library).',
      'FPP tab: New FPP block; make it. Go back to the project.',
      'Palettes: delete a color an FPP block uses.',
    ],
    expect:
      'Tabs: Quilts, Blocks (standard count), FPP (FPP count), EPP, Palettes, Details. The New block dialog has no Standard/FPP switch; from the FPP tab it’s titled New FPP block and makes an FPP block that opens on Draw › Picture. Back in the project the FPP tab is still open and lists it. Deleting the color warns about the FPP block too. The help “?” on the FPP tab opens Foundation paper piecing.',
    last: '"let\'s update FPP blocks to occupy their own tab. with this change we won\'t need the new block dialog to have the switch from standard to fpp" · ""their own tab" in the same sense that EPP does" · "let\'s use the same list structure that standard blocks have"',
    to: '/',
  },
  {
    id: 'TC-435',
    group: G.fpp056,
    text: 'Given Copy in another shape open, when you press the arrow keys, then the block moves on the new shape: a small step, a bigger one with Shift.',
    steps: [
      'Sketchbook: an FPP block’s menu › Copy in another shape…; pick a shape.',
      'Without clicking anything, press each arrow key; then Shift + an arrow. Click the preview and press them again.',
    ],
    expect:
      'The preview has a focus outline when the dialog opens. Each arrow moves the block 1% of its size that way (Shift: 10%); the page doesn’t scroll. Make the copy keeps the place.',
    last: '"this cropping tool should have support for keyboard arrow nudging for positioning the existing block on the shape."',
    to: '/',
  },
  {
    id: 'TC-434',
    group: G.fpp056,
    text: 'Given a quilt with an FPP block, when you print it, then the FPP block’s fabrics are in the yardage estimate but its patches are not in the rotary cutting chart.',
    steps: [
      'Put an FPP block (with colors) into a quilt’s spaces alongside a standard block.',
      'Print tab: Yardage estimate, Rotary cutting, Templates on.',
    ],
    expect:
      'Yardage lists the FPP block’s fabrics (a fabric only it uses too). Rotary cutting lists only the other blocks’ and the quilt’s pieces. The FPP block still prints its section templates.',
    last: '"when printing a quilt with an FPP block, the fabric for the FPP block should be included in the yardage estimates but shouldn\'t be included in the rotary cutting guide since cutting is directly related to FPP assembly"',
    to: '/',
  },
  {
    id: 'TC-433',
    group: G.fpp056,
    text: 'Given a template bigger than a page with no place set, when you print, then it sits centered on its sheets; Fewest sheets moves it to the place that takes the fewest.',
    steps: [
      'Print the sectioned FPP block (sections X and Y), or a Standard block at a custom 30 × 30.',
      'Look at each placing panel; press Fewest sheets, then Center, then Corner.',
    ],
    expect:
      'At first each template is in the middle of its sheets (an even margin round it). Fewest sheets, Center and Corner each move it and keep the place.',
    last: '"the pieces should default to centered"',
    to: '/',
  },
  {
    id: 'TC-432',
    group: G.fpp056,
    text: 'Given an FPP block, when you open Draw › Carve and Draw › Detail, then each says what it is for.',
    steps: ['Open the Carve step, then the Detail step; read the text under each heading.'],
    expect:
      'Carve: work in from the outside, cutting away big areas of one solid color, ideally from one edge of the block to the other. Detail: refine the real shapes, and check the Sections step now and then that the design can still be pieced. The FPP help topic says the same.',
    last: '"we need some in-module guidance on the difference between "carve" and "detail". on the carve page, add a note that the user should, coming in from the outside, remove large chunks of solid color. ideally starting from one edge of the block to the other. in detail the instructions should indicate that the user is refining the actual shape and can occasionally check the sections tab to see if their design is pieceable"',
    to: '/',
  },
  {
    id: 'TC-431',
    group: G.fpp056,
    text: 'Given an FPP block with a picture and some lines drawn, when you tap a picture-edge suggestion in Detail, then it stops where it meets a drawn line and never runs over one.',
    steps: [
      'Draw › Detail: Suggest lines along picture edges.',
      'Find a suggestion that meets a drawn line at a shallow angle (draw one nearly along a picture edge if needed); tap it.',
      'Also try Fit each line I draw to the picture edge, and Tap a color area to outline it.',
    ],
    expect:
      'Suggestions end on the first line they reach, and where one meets a line at a shallow angle it ends there instead of running along it. A suggestion that starts on a line isn’t offered. The other helpers work as before.',
    last: '"the line suggestions don\'t seem to account for the existing lines sometimes. I tapped a line suggestion and it ran over top of an existing line. seems like it should cut off at the existing line?"',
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
          'Blocks tab › New block. Print tab › Size › Custom size 30 × 30.',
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
