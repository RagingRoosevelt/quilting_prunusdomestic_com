// Session-only editor state: mode, tool, scope, selections, view per quilt/block.
import { defineStore } from 'pinia';
import { computed, reactive, ref, watch } from 'vue';
import type { Scope } from '@/editor/scope';
import type { DataKind } from '@/model/schema/block';
import type { StripStyle } from '@/model/schema/quilt';
import type { View } from '@/render/draw';

/** `assembly`: a 3D EPP quilt's 3D assembly tab (spec 027 User Story 7). */
export type Mode = 'layout' | 'borders' | 'design' | 'assembly' | 'print' | 'print3d' | 'details';
/** `number`: a data quilt's brush, placing numbers on block spaces; `entry`: its Data tab, a tap
 *  on a day's piece opens that day's entry (spec 025). */
export type Tool =
  | 'set'
  | 'select'
  | 'move'
  | 'coloring'
  | 'rotate'
  | 'flip'
  | 'erase'
  | 'split'
  | 'find'
  | 'paint'
  | 'spray'
  | 'swap'
  | 'eyedropper'
  | 'pan'
  | 'number'
  | 'entry';

export type BlockMode = 'draw' | 'color' | 'print' | 'print3d' | 'details';
export type BlockTool =
  'select' | 'node' | 'line' | 'arc' | 'grid' | 'delete' | 'pan' | 'paint' | 'spray' | 'eyedropper';

export type LayoutTool = 'swap-strips' | 'strip-style';

/** FPP blocks (spec 056): the Draw tab's steps and tools. */
export type FppStep = 'picture' | 'carve' | 'detail' | 'sections';
export type FppTool =
  'line' | 'vertex' | 'move' | 'split' | 'straighten' | 'carve' | 'delete' | 'pan';
export type FppApproach = 'hyper' | 'cuts' | 'grow';
export interface FppPick {
  s: number;
  /** null: painting without numbers (⛔). */
  n: number | null;
  erase: boolean;
  approach: FppApproach;
  alt: number;
  peek: boolean;
  hotSection: number | null;
  hotNumber: number | null;
  /** What the Sections buttons act on: every section, or the picked one (`s`, the default). */
  scope: 'all' | 'one';
  /** What a status message's Show button marks on the block (`key`: that message), or null. */
  lit: FppLit | null;
}
/** Marks for a Sections status message: patches outlined, points ringed, seams drawn. */
export interface FppLit {
  key: string;
  ids?: string[];
  at?: [number, number][];
  segs?: [[number, number], [number, number]][];
}

export const BLOCK_TOOLS: Tool[] = [
  'set',
  'select',
  'move',
  'coloring',
  'rotate',
  'flip',
  'erase',
  'split',
  'find',
];
export const COLOR_TOOLS: Tool[] = ['paint', 'spray', 'swap', 'eyedropper'];

export const useEditorStore = defineStore('editor', () => {
  const mode = ref<Mode>('design');
  const tool = ref<Tool>('set');
  /** The Set tool's block size (spec 057): 1U, or a block spanning k × k spaces. */
  const spanSize = ref(1);
  const scope = ref<Scope>('this');
  const block = ref<string | null>(null);
  const color = ref<string | null>(null);
  const recentColors = ref<string[]>([]);
  const outlines = ref(true);
  const labels = ref(false);
  /** Editor sidebar (inspector) shown; the hamburger button toggles it. */
  const sidebar = ref(true);
  /** Print preview scale (1 = true size); null = fit the page width. `printFit` is that fit. */
  const printZoom = ref<number | null>(null);
  /** A multi-page template map is on screen (spec 059): the rail shows its Rotate tool. */
  const posterInView = ref(false);
  /** The page map's tool: drag templates, or tap one to turn it 15°. */
  const posterTool = ref<'move' | 'rotate'>('move');
  /** Rotate's step in degrees (pressing Rotate again goes to the next of 5, 10, 15, 45, 90). */
  const posterStep = ref(15);
  const printFit = ref(1);
  const printScale = computed(() => printZoom.value ?? printFit.value);
  const zoomPrint = (k: number) =>
    (printZoom.value = Math.min(4, Math.max(0.1, printScale.value * k)));
  const views = reactive(new Map<string, View>());
  /** Flip direction; tapping the Flip tool while it's active switches it. */
  const flipAxis = ref<'h' | 'v'>('h');

  // Strip quilts (spec 017)
  const selectedStrip = ref<string | null>(null);
  const layoutTool = ref<LayoutTool | null>(null);
  /** Style the Strip style tool applies (picked from its menu). */
  const stripStyle = ref<StripStyle>('plain');
  /** First strip chosen by Swap strips, waiting for the second. */
  const swapFirst = ref<string | null>(null);

  // Block editor
  const blockMode = ref<BlockMode>('draw');
  const blockTool = ref<BlockTool>('line');
  const grid = ref<[number, number]>([3, 3]);
  /** Current coloring per block (block editor + which coloring "Set" uses in quilts). */
  const coloringOf = reactive(new Map<string, string>());
  /** A data block's numerals (spec 025): numbering on (a tap puts the picked numeral on instead of
   *  a color), the numeral and value, moving on after each tap, and the overlay. */
  const data = reactive({
    on: false,
    numeral: 1,
    slot: 0,
    advance: true,
    numbers: true,
    line: true,
  });
  /** FPP blocks (spec 056): the Draw tab's step and tool. */
  const fppStep = ref<FppStep>('picture');
  const fppTool = ref<FppTool>('line');
  /** Sections step: the picked section and number (null: painting without numbers, ⛔), erasing,
   *  the suggestion's approach and alternative, previewing it, and what a picker hover lights. */
  const fppPick = reactive<FppPick>({
    s: 0,
    n: 1,
    erase: false,
    approach: 'hyper',
    alt: 0,
    peek: false,
    hotSection: null,
    hotNumber: null,
    scope: 'one',
    lit: null,
  });
  /** Picture step: move the picture (handles), or paint its mask (keep / remove). */
  const fppPictureTool = ref<'move' | 'rotate' | 'keep' | 'remove'>('move');
  /** The month data block variant shown in the block editor (days; null: its own, the 31). */
  const blockVariant = ref<number | null>(null);
  /** A data quilt's next number to place (1-based, spec 025). */
  const dataNext = ref(1);
  /** The block space of the placement hovered in the list, highlighted on the quilt. */
  const dataHot = ref<string | null>(null);
  /** The block space of the card last clicked in the list (stays highlighted). */
  const dataSel = ref<string | null>(null);
  /** Colors (paint ids) whose patches are lit on the quilt (none: nothing lit): a colorway map's
   *  row hovered or tapped, a swatch pointed at or held. */
  const spotPaints = ref<readonly string[]>([]);
  /** A block pointed at in the tray: the quilt lights the spaces holding it. */
  const spotBlock = ref<string | null>(null);
  /** Block spaces picked with Select (a Straight Set quilt), for Move and Rotate. */
  const spaceSel = ref<string[]>([]);
  /** The data block picked to place (spec 046), with the kind of number it was picked for (a
   *  week block's 1-day variant is picked as a day block), and the quilt value each of its own
   *  values reads (by its letter). */
  const dataPick = ref<{ id: string; kind: DataKind } | null>(null);
  const dataSeries = ref<(number | null)[]>([]);
  /** A data quilt's Blocks tab shows Other blocks (not Data blocks): Set's list, kept while Erase,
   *  Find and the like are on. */
  const dataOther = ref(false);
  /** Bumped when Find or a middle click picks something: the tray scrolls it into view. */
  const revealTick = ref(0);
  const reveal = () => revealTick.value++;
  watch(tool, (t) => {
    if (t === 'set') dataOther.value = true;
    if (t === 'number') dataOther.value = false;
  });
  /** Block spaces lit for a moment on the quilt (a number or a value clicked in the list): `ids`
   *  at full glow, `soft` slightly. */
  const flash = reactive<{ ids: string[]; soft: string[]; on: boolean }>({
    ids: [],
    soft: [],
    on: false,
  });
  let flashTimers: ReturnType<typeof setTimeout>[] = [];
  /** Light spaces up once, briefly. */
  function flashSpaces(ids: string[], soft: string[] = []) {
    flashTimers.forEach(clearTimeout);
    flash.ids = ids;
    flash.soft = soft;
    flash.on = true;
    flashTimers = [
      setTimeout(() => {
        flash.on = false;
        flash.ids = [];
        flash.soft = [];
      }, 400),
    ];
  }

  function useColor(id: string) {
    color.value = id;
    data.on = false; // a color picked: painting colors again
    // Most recent first; the tray sorts by it only when the setting asks (recentColorsFirst).
    recentColors.value = [id, ...recentColors.value.filter((c) => c !== id)].slice(0, 12);
  }

  return {
    mode,
    tool,
    spanSize,
    scope,
    block,
    color,
    recentColors,
    outlines,
    labels,
    sidebar,
    printZoom,
    posterInView,
    posterTool,
    posterStep,
    printFit,
    printScale,
    zoomPrint,
    views,
    flipAxis,
    selectedStrip,
    layoutTool,
    stripStyle,
    swapFirst,
    blockMode,
    blockTool,
    grid,
    coloringOf,
    data,
    blockVariant,
    fppStep,
    fppTool,
    fppPick,
    fppPictureTool,
    dataNext,
    dataHot,
    dataSel,
    spotPaints,
    spotBlock,
    spaceSel,
    dataPick,
    dataSeries,
    dataOther,
    revealTick,
    reveal,
    flash,
    flashSpaces,
    useColor,
  };
});
