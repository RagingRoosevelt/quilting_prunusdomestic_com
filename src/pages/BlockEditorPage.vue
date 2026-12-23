<template>
  <q-page v-if="project.doc && block" class="editor column no-wrap" :style-fn="fill">
    <div
      class="row items-center no-wrap q-px-sm bar"
      :class="{ reverse: appSettings.settings.sidesSwapped }"
    >
      <ToolLabelsToggle />
      <q-tabs v-model="editor.blockMode" dense no-caps inline-label class="col">
        <q-tab name="details" icon="info" label="Details" />
        <q-tab
          v-if="!anyBlock?.colorVariant && !libraryView"
          name="draw"
          icon="draw"
          label="Draw"
        />
        <q-tab v-if="!libraryView" name="color" icon="palette" label="Color" />
        <q-tab name="print" icon="print" label="Print" />
        <q-tab v-if="!isFpp" name="print3d" icon="view_in_ar" label="3D Print" />
      </q-tabs>
      <HelpLink
        v-bind="
          isFpp && (editor.blockMode === 'draw' || editor.blockMode === 'color')
            ? FPP_HELP
            : (BLOCK_HELP[editor.blockMode] ?? BLOCK_HELP.draw!)
        "
      />
      <q-btn
        flat
        round
        dense
        icon="menu"
        :aria-label="sidebarLabel"
        @click="editor.sidebar = !editor.sidebar"
      >
        <q-tooltip>{{ sidebarLabel }}</q-tooltip>
      </q-btn>
    </div>
    <!-- A library block opens read-only (spec 008): change it through your own copy or variant. -->
    <q-banner v-if="libraryView && !project.readOnly" dense class="lib-banner">
      <template #avatar><q-icon name="lock" /></template>
      {{ anyBlock!.notecard.name }} is a library block, so it opens read-only.
      <template #action>
        <q-btn
          flat
          dense
          no-caps
          icon="palette"
          label="Create a coloration variant"
          @click="colorVariant(block)"
        />
        <q-btn
          flat
          dense
          no-caps
          icon="content_copy"
          label="Edit (make a copy)"
          @click="editLibrary(block)"
        />
      </template>
    </q-banner>

    <div
      class="row col no-wrap"
      :class="{ reverse: appSettings.settings.sidesSwapped }"
      style="min-height: 0; position: relative"
    >
      <!-- Toolbar: undo, and (Draw/Color) tools -->
      <div class="rail column no-wrap q-pa-xs" style="gap: 4px">
        <q-btn
          flat
          dense
          icon="undo"
          aria-label="Undo"
          :disable="!project.canUndo"
          @click="project.undo()"
        >
          <q-tooltip anchor="center right" self="center left">Undo (Ctrl+Z)</q-tooltip>
        </q-btn>
        <q-btn
          flat
          dense
          icon="redo"
          aria-label="Redo"
          :disable="!project.canRedo"
          @click="project.redo()"
        >
          <q-tooltip anchor="center right" self="center left">Redo (Ctrl+Shift+Z)</q-tooltip>
        </q-btn>
        <template v-if="editor.blockMode === 'print'">
          <q-separator />
          <PrintZoom />
        </template>
        <template v-if="isFpp && editor.blockMode === 'draw'">
          <q-separator />
          <q-btn
            v-for="t in fppTools"
            :key="t.id"
            :flat="editor.fppTool !== t.id"
            :unelevated="editor.fppTool === t.id"
            :color="editor.fppTool === t.id && !lineInk(t.id) ? 'primary' : undefined"
            :style="lineInk(t.id)"
            dense
            :icon="t.icon"
            :aria-label="t.label"
            :disable="ro && t.id !== 'pan'"
            @click="editor.fppTool = t.id"
          >
            <q-tooltip anchor="center right" self="center left">{{ t.label }}</q-tooltip>
          </q-btn>
          <q-btn
            flat
            dense
            icon="layers_clear"
            aria-label="Clear lines"
            :disable="ro"
            @click="clearFpp"
          >
            <q-tooltip anchor="center right" self="center left">Clear lines</q-tooltip>
          </q-btn>
        </template>
        <template v-else-if="editor.blockMode === 'draw' || editor.blockMode === 'color'">
          <q-separator />
          <q-btn
            v-for="t in tools"
            :key="t.id"
            :flat="editor.blockTool !== t.id"
            :unelevated="editor.blockTool === t.id"
            :color="editor.blockTool === t.id ? 'primary' : undefined"
            dense
            :icon="t.icon"
            :aria-label="t.label"
            :disable="ro && !['pan', 'select', 'eyedropper'].includes(t.id)"
            @click="editor.blockTool = t.id"
          >
            <q-tooltip anchor="center right" self="center left">{{ t.label }}</q-tooltip>
          </q-btn>
        </template>
      </div>

      <PrintPreview
        v-if="editor.blockMode === 'print'"
        kind="block"
        :id="block.id"
        :doc="viewDoc"
        :target="printTarget"
      />
      <StlPreview v-else-if="editor.blockMode === 'print3d'" :stl="stl" />
      <div v-else-if="fppCanvas" class="col relative-position">
        <FppCanvas
          v-model:view="view"
          :fpp="fpp"
          :doc="viewDoc"
          :block="block"
          :mode="editor.blockMode === 'color' ? 'color' : 'draw'"
          :coloring-id="coloringId"
          :readonly="ro"
          :class="{ gray: gray }"
          @frame="onFrame"
          @rotate="onRotate"
          @mask="onMask"
          @foundation="onFoundation"
          @patch="onPatch"
          @say="say"
        />
      </div>
      <div v-else class="col relative-position">
        <BlockCanvas
          v-model:view="view"
          v-model:selection="selection"
          :doc="viewDoc"
          :block="block"
          :coloring-id="coloringId"
          :settings="settings"
          :unconnected="unconnected"
          :readonly="ro"
          :class="{ gray: gray }"
          :picture="dataPicture"
          @drawing="applyDrawing"
          @patch="onPatch"
          @numeral="(p, n) => numeralPatch(p, n)"
          @pointer="(i) => (pointer = i)"
        />
        <div class="readout q-pa-xs text-caption">
          {{ fmt(block.size[0]) }} × {{ fmt(block.size[1]) }} {{ units }}
          <span v-if="pointer"> · {{ fmt(pointer.p[0]) }}, {{ fmt(pointer.p[1]) }}</span>
          <span v-if="pointer?.length"> · length {{ fmt(pointer.length) }}</span>
        </div>
      </div>

      <div v-show="editor.sidebar" class="inspector q-pa-md scroll">
        <PrintOptions
          v-if="editor.blockMode === 'print'"
          kind="block"
          :id="block.id"
          :doc="viewDoc"
          :coloring-id="coloringId"
          @target="(t) => (printTarget = t)"
        />
        <StlOptions v-else-if="editor.blockMode === 'print3d'" :stl="stl" />
        <DetailsPanel
          v-else-if="editor.blockMode === 'details'"
          kind="block"
          :id="block.id"
          :doc="viewDoc"
        />
        <DataVariants
          v-if="
            (stored?.data?.kind === 'month' || stored?.data?.kind === 'week') &&
            (editor.blockMode === 'draw' || editor.blockMode === 'color')
          "
          :block="stored!"
          :readonly="ro"
          class="q-mb-md"
        />
        <FppDrawPanel
          v-if="isFpp && editor.blockMode === 'draw'"
          :fpp="fpp"
          :readonly="ro"
          :units="units"
          @reference="onReference"
          @remove-reference="onRemoveReference"
          @rotate="onRotate"
          @frame="onFrame"
          @mask="onMask"
          @foundation="onFoundation"
          @say="say"
        />
        <BlockInspector
          v-else-if="editor.blockMode === 'draw'"
          :block="block"
          :settings="settings"
          :selection="selection"
          :tool="editor.blockTool"
          :units="units"
          :readonly="ro"
          @rename="rename"
          @renamed="offerId(block?.id)"
          @resize="resize"
          @settings="saveSettings"
          @op="onOp"
        />
        <FppColorPanel
          v-if="isFpp && editor.blockMode === 'color' && !stored?.data"
          :fpp="fpp"
          :doc="viewDoc"
          :block="block"
          :coloring-id="coloringId"
          :readonly="ro"
          :units="units"
          class="q-mb-md"
        />
        <label
          v-if="isFpp && stored?.data && editor.blockMode === 'color' && fpp.reference.value"
          class="row items-center no-wrap q-mb-sm"
          style="gap: 8px"
        >
          <span class="text-caption">Picture opacity</span>
          <q-slider
            :model-value="Math.round(fpp.prefs.value.view.pictureOpacity * 100)"
            :min="0"
            :max="100"
            dense
            class="col"
            @update:model-value="
              (v) =>
                fpp.setPrefs('view', { ...fpp.prefs.value.view, pictureOpacity: (v ?? 50) / 100 })
            "
          />
        </label>
        <div v-if="editor.blockMode === 'color'" class="column">
          <q-toggle v-model="gray" dense label="View grayscale" class="q-mb-sm" />
          <q-expansion-item
            :model-value="open('Colorings')"
            dense
            label="Colorings"
            header-class="text-subtitle2"
            @update:model-value="(v) => setOpen('Colorings', v)"
          >
            <div class="column q-pb-md" style="gap: 8px">
              <template v-for="g in coloringGroups" :key="g.label">
                <div v-if="g.label" class="text-caption text-grey-7">
                  {{ g.label }}
                  <div v-if="'note' in g" class="text-italic">{{ g.note }}</div>
                </div>
                <div class="row" style="gap: 8px">
                  <div v-for="{ c, i } in g.items" :key="c.id" class="column items-center">
                    <button
                      class="coloring"
                      :class="{ active: c.id === coloringId }"
                      @click="pickColoring(c.id)"
                    >
                      <img
                        :src="blockThumbnail(project.doc, block, 72, $q.dark.isActive, c.id)"
                        :alt="c.name ?? `Coloring ${i + 1}`"
                      />
                      <div class="text-caption ellipsis">{{ c.name ?? `Coloring ${i + 1}` }}</div>
                    </button>
                    <!-- Each coloring's own Rename and Delete (a library's colorings have neither). -->
                    <div v-if="!ro && !isLibraryColoring(c.id)" class="row no-wrap">
                      <q-btn
                        flat
                        round
                        dense
                        size="sm"
                        icon="edit"
                        :aria-label="`Rename ${c.name ?? `Coloring ${i + 1}`}`"
                        @click="renameColoringPrompt(c.id)"
                      >
                        <q-tooltip>Rename</q-tooltip>
                      </q-btn>
                      <q-btn
                        flat
                        round
                        dense
                        size="sm"
                        icon="delete"
                        color="negative"
                        :disable="block.colorings.length < 2"
                        :aria-label="`Delete ${c.name ?? `Coloring ${i + 1}`}`"
                        @click="removeColoring(c.id)"
                      >
                        <q-tooltip>Delete</q-tooltip>
                      </q-btn>
                    </div>
                  </div>
                </div>
              </template>
              <div v-if="!ro" class="row" style="gap: 6px">
                <q-btn
                  dense
                  outline
                  no-caps
                  icon="add"
                  label="Save as new coloring"
                  @click="saveAsNew"
                />
              </div>
            </div>
          </q-expansion-item>
          <q-expansion-item
            v-if="stored?.data"
            :model-value="open('Day numerals')"
            dense
            label="Day numerals"
            header-class="text-subtitle2"
            @update:model-value="(v) => setOpen('Day numerals', v)"
          >
            <DataNumerals
              :fills="shownFills"
              :patches="block.patches.map((p) => p.id)"
              :count="numeralCount"
              :readonly="ro"
              @clear="clearAllNumerals"
            />
          </q-expansion-item>
          <q-expansion-item
            v-if="isFpp && !stored?.data"
            :model-value="open('Colors from the picture')"
            dense
            label="Colors from the picture"
            header-class="text-subtitle2"
            @update:model-value="(v) => setOpen('Colors from the picture', v)"
          >
            <FppColorPanel
              part="picture"
              :fpp="fpp"
              :doc="viewDoc"
              :block="block"
              :coloring-id="coloringId"
              :readonly="ro"
              :units="units"
              @add="onFppAdd"
              @fill="onFppFill"
              @remove="onFppRemove"
            />
          </q-expansion-item>
          <q-expansion-item
            :model-value="open('Colors')"
            dense
            label="Colors"
            header-class="text-subtitle2"
            @update:model-value="(v) => setOpen('Colors', v)"
          >
            <PaletteTray colors-only sidebar :block-fills="shownFills" />
          </q-expansion-item>
          <div class="text-caption text-grey-7">
            Paint taps a patch; Spray recolors every patch of the same color; Eyedropper picks one
            up.
          </div>
        </div>
      </div>
    </div>
  </q-page>
  <q-page v-else-if="project.doc && notSeam" padding class="text-grey-7"
    >This kind of block can't be edited yet.</q-page
  >
</template>

<script setup lang="ts">
import { withoutReference } from '@/composables/fpp-share';
import ToolLabelsToggle from '@/components/ToolLabelsToggle.vue';
import { movingId, useIdOffer } from '@/composables/id-offer';
import { projectAction } from '@/composables/search';
import { saveBlockImage } from '@/render/save-image';
import { toolItems, useSearchItems } from '@/composables/search';
import { mdiRulerSquare } from '@quasar/extras/mdi-v7';
import { castDraft, produce } from 'immer';
import HelpLink from '@/components/HelpLink.vue';
import { useQuasar } from 'quasar';
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BlockCanvas from '@/components/BlockCanvas.vue';
import FppCanvas from '@/components/FppCanvas.vue';
import FppDrawPanel from '@/components/FppDrawPanel.vue';
import type { SessionRestore } from '@/editor/undo';
import FppColorPanel from '@/components/FppColorPanel.vue';
import { useFpp } from '@/composables/fpp';
import { itemId } from '@/model/identity';
import { hexOf, type Rgb } from '@/model/fpp/colours';
import type { Foundation, FppFrame, FppReference } from '@/model/schema/block';
import type { Color } from '@/model/schema/palette';
import type { Asset } from '@/model/schema/shared';
import type { BlockMode, FppStep, FppTool } from '@/stores/editor';
import BlockInspector from '@/components/BlockInspector.vue';
import DetailsPanel from '@/components/DetailsPanel.vue';
import PaletteTray from '@/components/PaletteTray.vue';
import PrintOptions from '@/components/PrintOptions.vue';
import PrintPreview from '@/components/PrintPreview.vue';
import StlOptions from '@/components/StlOptions.vue';
import StlPreview from '@/components/StlPreview.vue';
import { useStl } from '@/composables/stl';
import PrintZoom from '@/components/PrintZoom.vue';
import type { PrintTarget } from '@/model/print/prefs';
import {
  deleteColoring,
  editorSettings,
  markDerived,
  renameColoring,
  saveColoringAs,
  type BlockEditorSettings,
  type SelectionOp,
} from '@/editor/block-ops';
import { detachColoring, fillKey } from '@/model/coloring';
import { clearNumerals, putNumeral } from '@/model/data-paint';
import DataNumerals from '@/components/DataNumerals.vue';
import DataVariants from '@/components/DataVariants.vue';
import { KIND_DAYS } from '@/model/data-quilt';
import { fillFor, paintOf } from '@/editor/paint';
import {
  addNodes,
  cloneSegments,
  deleteSegments,
  segGeom,
  toGuides,
  transformSegments,
  transforms,
} from '@/editor/draw-ops';
import { applySeamEdit } from '@/model/blocks/edit';
import { usePaletteOffer } from '@/composables/palette-offer';
import { isLibraryItem, projectColorings, toUnits } from '@/model/library-items';
import { useLibraryBlockActions } from '@/composables/library-block-actions';
import type { Pt } from '@/model/geometry/path';
import type { Block, Drawing, SeamBlock } from '@/model/schema/block';
import type { RrqDoc } from '@/model/schema/project';
import type { View } from '@/render/draw';
import { blockThumbnail } from '@/render/thumbnail';
import { useEditorStore, type BlockTool } from '@/stores/editor';
import { useLibraryStore } from '@/stores/library';
import { useProjectStore } from '@/stores/project';
import { useSettingsStore } from '@/stores/settings';
import { ERASER } from '@/components/icons';

const $q = useQuasar();
const appSettings = useSettingsStore();
// Color tab sections: open/closed remembered app-wide.
const open = (label: string) => !appSettings.settings.collapsedSections.includes(`color:${label}`);
function setOpen(label: string, value: boolean) {
  const key = `color:${label}`;
  const rest = appSettings.settings.collapsedSections.filter((l) => l !== key);
  appSettings.settings.collapsedSections = value ? rest : [...rest, key];
}
const printTarget = ref<PrintTarget>({});
const route = useRoute();
const router = useRouter();
const project = useProjectStore();
const library = useLibraryStore();
const editor = useEditorStore();
/** View grayscale (values only): off each time the editor opens, never remembered. */
const gray = ref(false);
// Sidebar opens with each editor (hiding it isn't remembered).
// Open on arrival, except on phones/portrait tablets, where it slides over the canvas.
editor.sidebar = !$q.screen.lt.md;
// Details lives in the sidebar, so it opens whenever that tab is shown.
watch(
  () => editor.blockMode,
  (m) => m === 'details' && (editor.sidebar = true),
  { immediate: true },
);
const fill = (offset: number) => ({ height: `calc(100vh - ${offset}px)` });

/** A library block that isn't in the project (opened from the sketchbook's or Libraries' library
 *  blocks): shown read-only, in the project's units, as if it were. */
const libBlock = computed(() => {
  const doc = project.doc;
  if (!doc || doc.project.blocks.some((b) => b.id === route.params.id)) return undefined;
  const b = library.allViews.flatMap((v) => v.blocks).find((x) => x.id === route.params.id);
  return b && toUnits(b, doc.units);
});
const anyBlock = computed(
  () => project.doc?.project.blocks.find((b) => b.id === route.params.id) ?? libBlock.value,
);
/** The project, with the library block in it when it isn't (never saved: views only). */
const viewDoc = computed(() => {
  const doc = project.doc!;
  const b = libBlock.value;
  return b ? { ...doc, project: { ...doc.project, blocks: [...doc.project.blocks, b] } } : doc;
});
const libraryView = computed(() => !!anyBlock.value && isLibraryItem(anyBlock.value));
const ro = computed(() => project.readOnly || libraryView.value);
const { editLibrary, colorVariant } = useLibraryBlockActions();
const stored = computed(() => (anyBlock.value?.kind === 'seam' ? anyBlock.value : undefined));
/** A month data block's picked variant (spec 025), when it has it. */
const variantDays = computed(() =>
  stored.value?.data?.variants?.some((v) => v.days === editor.blockVariant)
    ? editor.blockVariant!
    : undefined,
);
/** The block as shown and edited: a variant's drawing in place of its own when one is picked. */
const block = computed(() => {
  const b = stored.value;
  const v = b && b.data?.variants?.find((x) => x.days === variantDays.value);
  if (!b || !v) return b;
  const { unconnected: _u, ...rest } = b;
  void _u;
  const { foundation: _f, ...base } = rest;
  void _f;
  return {
    ...base,
    drawing: v.drawing,
    patches: v.patches,
    ...(v.unconnected ? { unconnected: v.unconnected } : {}),
    // An FPP data block's variant has its own sections (spec 056).
    ...(v.foundation ? { foundation: v.foundation } : {}),
  };
});
/** The 3D Print tab (spec 027): a template for each of the block's pieces. */
const stl = useStl(() =>
  block.value
    ? { kind: 'block', id: block.value.id, doc: viewDoc.value, block: block.value }
    : null,
);
/** Numerals the shown drawing takes: its variant's days, else its kind's. */
const numeralCount = computed(
  () => variantDays.value ?? KIND_DAYS[stored.value?.data?.kind ?? 'month'],
);
// Another block (or this one opened again): its own variant and section picks, from A1.
watch(
  () => stored.value?.id,
  () => {
    editor.blockVariant = null;
    Object.assign(editor.fppPick, {
      s: 0,
      n: 1,
      erase: false,
      alt: 0,
      peek: false,
      hotSection: null,
      hotNumber: null,
      lit: null,
    });
  },
  { immediate: true },
);
// Numeral painting only lasts while a data block is shown: elsewhere the picked color paints.
watch(
  () => !!stored.value?.data,
  (isData) => {
    if (!isData) editor.data.on = false;
  },
);
const notSeam = computed(() => !!anyBlock.value && !stored.value);

// --- FPP blocks (spec 056) ---
const isFpp = computed(() => !!stored.value?.fpp);
// Search (spec 067): this block's tabs (and an FPP block's Draw steps), named for it.
useSearchItems(() => {
  const b = anyBlock.value;
  if (!b) return [];
  const name = b.notecard.name;
  const tab = (mode: BlockMode, label: string, icon: string) => ({
    kind: 'app' as const,
    label: `${label} › ${name}`,
    detail: isFpp.value ? 'Open FPP block' : 'Open block',
    icon,
    run: () => (editor.blockMode = mode),
  });
  const steps: [FppStep, string][] = [
    ['picture', 'Picture'],
    ['carve', 'Carve'],
    ['detail', 'Detail'],
    ['sections', 'Sections'],
  ];
  const card = (a: string) => () => projectAction(router, 'block', b.id, a);
  const act = (label: string, icon: string, run: () => unknown) => ({
    kind: 'action' as const,
    label,
    detail: name,
    icon,
    run,
  });
  const own = !libraryView.value && !project.readOnly;
  return [
    // The block card's menu (spec 067: actions from within an editor).
    act('Save image', 'image', () =>
      saveBlockImage(project.doc!, b, coloringId.value, library.items.colors),
    ),
    act('Export (.rrqbl)', 'ios_share', card('export')),
    ...(own
      ? [
          act('Edit a copy', 'content_copy', card('copy')),
          ...(isFpp.value ? [act('Copy in another shape…', 'change_history', card('shape'))] : []),
          act('New coloring from palette swap…', 'swap_horiz', card('swap')),
          act('Add or sync to my library', 'library_add', card('library')),
          act('Tags…', 'sell', card('tags')),
          act('Delete block', 'delete', card('delete')),
        ]
      : []),
    ...(libraryView.value && !project.readOnly
      ? [
          act('Edit (make a copy)', 'edit', () => editLibrary(b)),
          act('Create a coloration variant', 'palette', () => colorVariant(b)),
          act('Tags…', 'sell', card('tags')),
        ]
      : []),
    act(sidebarLabel.value, 'menu', () => (editor.sidebar = !editor.sidebar)),
    // In context only (owner, 2026-12-23): the tools on the rail shown now, and the panel's
    // actions; picking one doesn't change tabs.
    act('Undo', 'undo', () => project.undo()),
    act('Redo', 'redo', () => project.redo()),
    ...(ro.value
      ? []
      : editor.blockMode === 'draw' && isFpp.value
        ? [
            ...toolItems(fppTools.value, `Draw › ${name}`, (id) => (editor.fppTool = id)),
            ...(editor.fppStep === 'picture'
              ? toolItems(
                  FPP_PICTURE_TOOLS,
                  `Picture › ${name}`,
                  (id) => (editor.fppPictureTool = id),
                )
              : []),
            act('Clear lines', 'layers_clear', clearFpp),
          ]
        : editor.blockMode === 'draw'
          ? toolItems(DRAW_TOOLS, `Draw › ${name}`, (id) => (editor.blockTool = id))
          : editor.blockMode === 'color'
            ? [
                ...toolItems(COLOR_TOOLS, `Color › ${name}`, (id) => (editor.blockTool = id)),
                act('Save as new coloring', 'add', saveAsNew),
              ]
            : []),
    ...(editor.blockMode === 'color'
      ? [
          act(
            gray.value ? 'View in color' : 'View grayscale',
            'filter_b_and_w',
            () => (gray.value = !gray.value),
          ),
        ]
      : []),
    tab('details', 'Details', 'info'),
    ...(!b.colorVariant && !libraryView.value
      ? isFpp.value
        ? steps.map(([step, label]) => ({
            ...tab('draw', `Draw › ${label}`, 'draw'),
            run: () => ((editor.blockMode = 'draw'), (editor.fppStep = step)),
          }))
        : [tab('draw', 'Draw', 'draw')]
      : []),
    ...(libraryView.value ? [] : [tab('color', 'Color', 'palette')]),
    tab('print', 'Print', 'print'),
    ...(isFpp.value ? [] : [tab('print3d', '3D Print', 'view_in_ar')]),
  ];
});
/** The FPP canvas: the Draw tab, and the Colour tab of FPP blocks that aren't data blocks. */
const fppCanvas = computed(
  () =>
    isFpp.value &&
    (editor.blockMode === 'draw' || (editor.blockMode === 'color' && !stored.value?.data)),
);
const fpp = useFpp({
  block: () => (isFpp.value ? block.value : undefined),
  apply: (d, carve) => applyDrawing(d, undefined, carve),
});
/** The Picture step's tools (FppDrawPanel's toggle), for search. */
const FPP_PICTURE_TOOLS = [
  { id: 'move', icon: 'open_with', label: 'Move picture' },
  { id: 'rotate', icon: 'rotate_right', label: 'Rotate picture' },
  { id: 'remove', icon: 'visibility_off', label: 'Mask picture' },
  { id: 'keep', icon: 'visibility', label: 'Reveal picture' },
] as const;
const FPP_TOOLS: { id: FppTool; icon: string; label: string }[] = [
  { id: 'line', icon: 'horizontal_rule', label: 'Line (L)' },
  { id: 'vertex', icon: 'scatter_plot', label: 'Vertex (V)' },
  { id: 'move', icon: 'open_with', label: 'Move line (M)' },
  { id: 'split', icon: 'content_cut', label: 'Split (S)' },
  { id: 'straighten', icon: mdiRulerSquare, label: 'Straighten: tap one line, then another (T)' },
  { id: 'carve', icon: 'repartition', label: '' },
  { id: 'delete', icon: ERASER, label: 'Delete (D)' },
  { id: 'pan', icon: 'pan_tool', label: 'Pan (H)' },
];
/** The Line tool in Carve or Detail: in the color of the lines it draws (filled when picked). */
function lineInk(id: FppTool) {
  if (id !== 'line' || (editor.fppStep !== 'carve' && editor.fppStep !== 'detail'))
    return undefined;
  const c = fpp.inks.value[editor.fppStep];
  return editor.fppTool === 'line' ? { background: c, color: 'white' } : { color: c };
}
const lineSteps = () => editor.fppStep === 'carve' || editor.fppStep === 'detail';
/** The rail's FPP tools: the carve/detail switch only in Carve (to detail) and Detail (to carve). */
const fppTools = computed(() =>
  FPP_TOOLS.flatMap((t) =>
    t.id !== 'carve'
      ? [t]
      : !lineSteps()
        ? []
        : [
            {
              ...t,
              label:
                editor.fppStep === 'detail'
                  ? 'Make a carve line: tap a detail line whose ends aren’t on other detail lines (C)'
                  : 'Make a detail line: tap a carve line no other carve line ends on (C)',
            },
          ],
  ),
);
watch(
  () => editor.fppStep,
  () => !lineSteps() && editor.fppTool === 'carve' && (editor.fppTool = 'line'),
);
const say = (message: string) => $q.notify({ message, timeout: 2500 });
/** Change this FPP block (its fpp record and foundation) as one undo step per `key`. */
function changeFpp(fn: (b: SeamBlock) => void, key?: string, session?: SessionRestore) {
  const id = stored.value!.id;
  project.change(
    (d) => {
      const b = d.project.blocks.find((x) => x.id === id);
      if (b?.kind === 'seam') fn(b);
    },
    { ...(key ? { coalesce: key } : {}), ...(session ? { session } : {}) },
  );
}
/** An FPP data block's Color tab: the data blocks' own, with the reference picture (spec 056). */
const dataPicture = computed(() => {
  const bm = fpp.shown.value,
    fr = fpp.frame.value;
  const view = fpp.prefs.value.view;
  return isFpp.value &&
    stored.value?.data &&
    editor.blockMode === 'color' &&
    bm &&
    fr &&
    view.picture
    ? { bitmap: bm, frame: fr, opacity: view.pictureOpacity }
    : null;
});
function onFrame(f: FppFrame, key: string) {
  changeFpp((b) => {
    if (b.fpp?.reference) b.fpp.reference.frame = f;
  }, key);
}
function onRotate(deg: number, key: string) {
  changeFpp((b) => {
    const r = b.fpp?.reference;
    if (!r) return;
    if (deg) r.rotate = deg;
    else delete r.rotate;
  }, key);
}
function onMask(mask: Asset | null, key: string) {
  changeFpp((b) => {
    const r = b.fpp?.reference;
    if (!r) return;
    if (mask) r.mask = mask;
    else delete r.mask;
  }, key);
}
function onReference(r: FppReference) {
  changeFpp((b) => {
    // A picture again: where a left-out one sat (`placed`) is no longer needed.
    b.fpp = { ...(b.fpp ?? {}), reference: r };
    delete b.fpp.placed;
  });
}
/** Remove the reference picture (where it sat is kept, so adding it again puts it back). */
function onRemoveReference() {
  changeFpp((b) => {
    const fpp = withoutReference(b as Block).fpp;
    if (fpp) b.fpp = fpp;
  });
}
function onFoundation(f: Foundation, key: string, n?: number) {
  const days = variantDays.value;
  // Undo and redo put the picked section and number back with the labels.
  const pick = editor.fppPick;
  const snap = () => ({ s: pick.s, n: pick.n, erase: pick.erase });
  const before = snap();
  if (n !== undefined) pick.n = n;
  const after = snap();
  changeFpp(
    (b) => {
      const target = days ? b.data?.variants?.find((v) => v.days === days) : b;
      if (!target) return;
      if (f.sections.length) target.foundation = f;
      else delete target.foundation;
    },
    key,
    { undo: () => Object.assign(pick, before), redo: () => Object.assign(pick, after) },
  );
}
function clearFpp() {
  applyDrawing({ nodes: [], segments: [] });
}
function onFppAdd(rgbs: Rgb[], replace: boolean) {
  const id = stored.value!.id;
  project.change((d) => {
    const b = d.project.blocks.find((x) => x.id === id);
    if (b?.kind !== 'seam') return;
    const colors = d.project.palette.colors;
    const ids = rgbs.map((rgb) => {
      const same = colors.find((c) => !c.source && c.rgb.every((v, i) => v === rgb[i]));
      if (same) return same.id;
      const c: Color = {
        id: itemId(appSettings.settings.author),
        notecard: { name: hexOf(rgb) },
        rgb,
        ...(appSettings.settings.author ? { author: appSettings.settings.author } : {}),
      };
      colors.push(c);
      return c.id;
    });
    const before = replace ? [] : (b.fpp?.palette ?? []);
    b.fpp = { ...(b.fpp ?? {}), palette: [...new Set([...before, ...ids])].slice(0, 64) };
  });
  const pick = stored.value?.fpp?.palette?.[replace ? 0 : stored.value.fpp.palette.length - 1];
  if (pick) editor.useColor(pick);
}
function onFppFill(fills: Record<string, string>) {
  const cid = coloringId.value;
  if (!cid) return;
  changeFpp((b) => {
    const c = b.colorings.find((x) => x.id === cid);
    if (c) for (const [p, color] of Object.entries(fills)) c.fills[p] = { color };
  });
}
function onFppRemove(colorId: string) {
  changeFpp((b) => {
    if (b.fpp?.palette) b.fpp.palette = b.fpp.palette.filter((x) => x !== colorId);
    for (const c of b.colorings)
      for (const [p, f] of Object.entries(c.fills))
        if (f && 'color' in f && f.color === colorId) delete c.fills[p];
  });
  if (editor.color === colorId) editor.color = stored.value?.fpp?.palette?.[0] ?? null;
}
watch(
  anyBlock,
  (b) => {
    if (project.doc && !b && !movingId.value) void router.replace('/project');
  },
  { immediate: true },
);

// Color variants keep their library block's drawing; a library block's isn't drawn here either.
watchEffect(() => {
  // A library block: Details and Print only (the banner's buttons make one you can change).
  if (libraryView.value && (editor.blockMode === 'draw' || editor.blockMode === 'color'))
    editor.blockMode = 'details';
  else if (anyBlock.value?.colorVariant && editor.blockMode === 'draw') editor.blockMode = 'color';
  else if (isFpp.value && editor.blockMode === 'print3d') editor.blockMode = 'draw';
});
const offerPalette = usePaletteOffer();
/** The Help topic for each editor tab. */
const BLOCK_HELP: Record<string, { topic: string; label: string }> = {
  details: { topic: 'guides/drawing-blocks', label: 'Drawing blocks' },
  draw: { topic: 'guides/drawing-blocks', label: 'Drawing blocks' },
  color: { topic: 'guides/block-colorings', label: 'Block colorings' },
  print: { topic: 'guides/printing', label: 'Printing' },
  print3d: { topic: 'guides/printing#3d-printed-templates', label: '3D-printed templates' },
};
const FPP_HELP = { topic: 'guides/fpp-blocks', label: 'FPP blocks' };
function pickColoring(id: string) {
  editor.coloringOf.set(block.value!.id, id);
  offerPalette(block.value!, id);
}
const units = computed(() => project.doc?.units ?? 'in');
const settings = computed(() => editorSettings(block.value!, units.value));
const unconnected = computed(() => new Set(block.value?.unconnected ?? []));
const selection = ref(new Set<string>());
const pointer = ref<{ p: Pt; length: number | null } | null>(null);
/** A color variant's colorings: the project's own (new or changed) above the ones still as the
 *  library block has them. */
const coloringGroups = computed(() => {
  const b = block.value;
  if (!b) return [];
  const items = b.colorings.map((c, i) => ({ c, i }));
  const v = projectColorings(b, library.lookup);
  if (!v) return [{ label: '', items }];
  const own = (x: (typeof items)[number]) => v.own.includes(x.c);
  const name = v.origin.notecard.name;
  return [
    { label: `Project colorings of ${name}`, items: items.filter(own) },
    {
      label: `Library colorings of ${name}`,
      note: 'Read-only: painting one starts a project copy.',
      items: items.filter((x) => !own(x)),
    },
  ].filter((g) => g.items.length);
});
/** The selected coloring is a color variant's untouched library coloring (read-only). */
/** A color variant's colorings from its library block: read-only (spec 008 US7). */
const isLibraryColoring = (id: string) => {
  const v = block.value && projectColorings(block.value, library.lookup);
  return !!v && !v.own.some((c) => c.id === id);
};
const coloringId = computed(() => {
  const b = block.value;
  const chosen = b && editor.coloringOf.get(b.id);
  if (!b) return undefined;
  if (b.colorings.some((c) => c.id === chosen)) return chosen!;
  // A color variant opens on its first project coloring, as its card shows it.
  return projectColorings(b, library.lookup)?.own[0]?.id ?? b.colorings[0]?.id;
});
/** The shown coloring's fills (for the Data places panel's next number). */
const shownFills = computed(
  () => block.value?.colorings.find((c) => c.id === coloringId.value)?.fills ?? {},
);
const view = computed<View | undefined>({
  get: () => (block.value ? editor.views.get(`block:${block.value.id}`) : undefined),
  set: (v) => {
    if (block.value && v) editor.views.set(`block:${block.value.id}`, v);
  },
});

const DRAW_TOOLS: { id: BlockTool; icon: string; label: string }[] = [
  { id: 'select', icon: 'near_me', label: 'Select seams' },
  { id: 'node', icon: 'scatter_plot', label: 'Edit nodes' },
  { id: 'line', icon: 'horizontal_rule', label: 'Line' },
  { id: 'arc', icon: 'architecture', label: 'Arc' },
  { id: 'grid', icon: 'grid_4x4', label: 'Grid' },
  // Tap a seam to take it out: no keyboard needed, for phones (owner, 2026-11-28).
  { id: 'delete', icon: ERASER, label: 'Delete seams' },
  { id: 'pan', icon: 'pan_tool', label: 'Pan' },
];
const COLOR_TOOLS: { id: BlockTool; icon: string; label: string }[] = [
  { id: 'paint', icon: 'brush', label: 'Paint' },
  { id: 'spray', icon: 'format_color_fill', label: 'Spray (same color)' },
  { id: 'eyedropper', icon: 'colorize', label: 'Eyedropper' },
  { id: 'pan', icon: 'pan_tool', label: 'Pan' },
];
const tools = computed(() => (editor.blockMode === 'color' ? COLOR_TOOLS : DRAW_TOOLS));
watch(
  () => editor.blockMode,
  (m) => {
    const ids = (m === 'color' ? COLOR_TOOLS : DRAW_TOOLS).map((t) => t.id);
    if (!ids.includes(editor.blockTool)) editor.blockTool = m === 'color' ? 'paint' : 'line';
  },
  { immediate: true },
);

const sidebarLabel = computed(() => (editor.sidebar ? 'Hide sidebar' : 'Show sidebar'));
const fmt = (n: number) => `${Number(n.toFixed(3))}`;

/** Replace this block in a document copy. */
const withBlock = (doc: RrqDoc, fn: (b: Block) => Block): RrqDoc =>
  produce(doc, (d) => {
    const i = d.project.blocks.findIndex((b) => b.id === block.value!.id);
    d.project.blocks[i] = fn(d.project.blocks[i] as Block);
  });

/** A drawing change: re-derive patches (stable ids, inherited fills) and mark library items derived. */
function applyDrawing(
  drawing: Drawing,
  editorPatch?: Partial<BlockEditorSettings>,
  carve?: string[],
) {
  const id = block.value!.id;
  const nextEditor = editorPatch && { ...settings.value, ...editorPatch };
  const live = new Set(drawing.segments.map((s) => s.id));
  project.change(() => {
    const r = applySeamEdit(project.doc!, id, drawing, variantDays.value);
    return withBlock(r.doc, (b) => {
      // An FPP block's carve lines: as given, else those still drawn.
      const kept = carve ?? b.fpp?.carve?.filter((s) => live.has(s));
      const withCarve = b.fpp && kept ? { ...b, fpp: { ...b.fpp, carve: kept } } : b;
      return markDerived(
        nextEditor ? { ...withCarve, editor: nextEditor } : withCarve,
        appSettings.settings.author,
        project.doc!.project.license,
      );
    });
  });
  selection.value = new Set([...selection.value].filter((s) => live.has(s)));
}

const offerId = useIdOffer();
function rename(name: string) {
  if (name.trim())
    project.change(
      (d) => void (d.project.blocks.find((b) => b.id === block.value!.id)!.notecard.name = name),
      { coalesce: 'block-name' },
    );
}

function resize(size: [number, number]) {
  const id = block.value!.id;
  const curved = block.value!.drawing.segments.some((s) => s.kind !== 'line');
  const before = block.value!.size;
  project.change(
    () => {
      const sized = produce(project.doc!, (d) => {
        const b = d.project.blocks.find((x) => x.id === id)!;
        b.size = size;
      });
      // Every drawing of a data block (its own and its variants) re-derives at the new size.
      let out = applySeamEdit(sized, id, stored.value!.drawing).doc;
      for (const v of stored.value!.data?.variants ?? [])
        out = applySeamEdit(out, id, v.drawing, v.days).doc;
      return out;
    },
    { coalesce: 'block-size' },
  );
  if (curved && before[0] / before[1] !== size[0] / size[1]) {
    $q.notify({
      message: 'Curved seams change shape when the block’s proportions change.',
      timeout: 2500,
    });
  }
}

function saveSettings(patch: Partial<BlockEditorSettings>) {
  const id = block.value!.id;
  const next = { ...settings.value, ...patch };
  project.change(
    (d) => {
      const b = d.project.blocks.find((x) => x.id === id)!;
      b.editor = next;
    },
    { coalesce: 'block-settings' },
  );
}

function onOp(op: SelectionOp) {
  const d = block.value!.drawing;
  const size = block.value!.size;
  const ids = selection.value;
  const center = (): Pt => {
    if (('about' in op && op.about === 'block') || !ids.size) return [size[0] / 2, size[1] / 2];
    const pts = d.segments
      .filter((s) => ids.has(s.id))
      .flatMap((s) => {
        const g = segGeom(d, s, size);
        return [g.a, g.b];
      });
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  };
  if (op.kind === 'delete') applyDrawing(deleteSegments(d, ids));
  else if (op.kind === 'clone') {
    const step =
      settings.value.snap.mode === 'step'
        ? settings.value.snap.step
        : size[0] / settings.value.snap.divisions[0];
    const r = cloneSegments(d, ids, step / size[0], step / size[1]);
    applyDrawing(r.drawing);
    selection.value = r.ids;
  } else if (op.kind === 'guides') {
    const r = toGuides(d, ids);
    // One undo step for both the seams removed and the guides added.
    applyDrawing(r.drawing, { guides: [...settings.value.guides, ...r.guides] });
  } else if (op.kind === 'rotate')
    applyDrawing(transformSegments(d, ids, transforms.rotate(op.deg, center()), size));
  else if (op.kind === 'flip')
    applyDrawing(transformSegments(d, ids, transforms.flip(op.axis, center()), size));
  else if (op.kind === 'resize') {
    const k = op.pct / 100;
    applyDrawing(transformSegments(d, ids, transforms.scale(k, k, center()), size));
  } else if (op.kind === 'nodes') applyDrawing(addNodes(d, ids, op.mode, size));
}

// --- Color mode ---
/** A patch tapped with a color tool (`key`: one undo step for a drag of Paint). */
function onPatch(patchId: string, key?: string) {
  const b = block.value!;
  const cid = coloringId.value!;
  const current = b.colorings.find((c) => c.id === cid)?.fills[patchId];
  if (editor.blockTool === 'eyedropper') {
    if (current && 'data' in current) {
      // A numeral: pick it up with its value.
      Object.assign(editor.data, {
        on: true,
        numeral: current.data.n,
        slot: current.data.slot ?? 0,
      });
      return;
    }
    const paint = paintOf(current);
    if (paint) editor.useColor(paint);
    return;
  }
  if (editor.data.on && stored.value?.data) return numeralPatch(patchId, editor.data.numeral, true);
  if (!editor.color) {
    $q.notify({ message: 'Pick a color in the tray first.', timeout: 1500 });
    return;
  }
  const fill = fillFor(editor.color);
  // A library coloring is read-only: painting it starts a project copy (same undo step).
  const { base, target } = editable();
  project.change(
    () =>
      withBlock(project.doc!, () =>
        produce(base, (x) => {
          const c = x.colorings.find((k) => k.id === target)!;
          if (editor.blockTool === 'paint') c.fills[patchId] = fill;
          else {
            const k = fillKey(current);
            for (const p of b.patches.map((y) => y.id))
              if (fillKey(c.fills[p]) === k) c.fills[p] = fill;
          }
        }),
      ),
    key ? { coalesce: key } : undefined,
  );
  editor.coloringOf.set(b.id, target);
}

/** A data block's numeral on a patch (spec 025): on over its color, or off when it's there; a tap
 *  moves on to the next numeral when asked. */
function numeralPatch(patchId: string, n: number, tap = false) {
  if (ro.value) return;
  const b = stored.value!;
  const { base, target } = editable();
  const slot = editor.data.slot;
  const was = base.colorings.find((k) => k.id === target)?.fills[patchId];
  const taking = !!was && 'data' in was && was.data.n === n && (was.data.slot ?? 0) === slot;
  // Undo puts the picked numeral back too, so the next tap places the undone one again.
  const before = editor.data.numeral;
  const after = tap && !taking && editor.data.advance && n < numeralCount.value ? n + 1 : before;
  project.change(
    () =>
      withBlock(project.doc!, () =>
        produce(base, (x) => {
          const c = x.colorings.find((k) => k.id === target)!;
          c.fills = castDraft(putNumeral(c.fills, patchId, n, slot));
        }),
      ),
    {
      session: {
        undo: () => (editor.data.numeral = before),
        redo: () => (editor.data.numeral = after),
      },
    },
  );
  editor.coloringOf.set(b.id, target);
  editor.data.numeral = after;
}

/** Clear all numerals: every day label (all values) off the shown drawing, in this coloring. */
function clearAllNumerals() {
  if (ro.value) return;
  const { base, target } = editable();
  const ids = block.value!.patches.map((p) => p.id);
  project.change(() =>
    withBlock(project.doc!, () =>
      produce(base, (x) => {
        const c = x.colorings.find((k) => k.id === target)!;
        c.fills = castDraft(clearNumerals(c.fills, ids));
      }),
    ),
  );
  editor.coloringOf.set(base.id, target);
}

/** The coloring to change: a library coloring is read-only, so a project copy of it. */
function editable(): { base: Block; target: string } {
  const b = stored.value!;
  const cid = coloringId.value!;
  if (!isLibraryColoring(cid)) return { base: b, target: cid };
  const r = saveColoringAs(b, cid);
  const name = b.colorings.find((c) => c.id === cid)?.name;
  return { base: renameColoring(r.block, r.id, `${name ?? 'Coloring'} (project)`), target: r.id };
}

function saveAsNew() {
  const r = saveColoringAs(stored.value!, coloringId.value!);
  project.change(() => withBlock(project.doc!, () => r.block));
  editor.coloringOf.set(block.value!.id, r.id);
}
function renameColoringPrompt(id: string) {
  const c = block.value!.colorings.find((x) => x.id === id);
  $q.dialog({
    title: 'Rename coloring',
    prompt: { model: c?.name ?? '', type: 'text' },
    cancel: true,
  }).onOk((name: string) => {
    if (name.trim())
      project.change(() => withBlock(project.doc!, (b) => renameColoring(b, id, name.trim())));
  });
}
function removeColoring(id: string) {
  const blockId = block.value!.id;
  // Quilts following this coloring keep its colors as their own.
  project.change(() =>
    withBlock(detachColoring(project.doc!, blockId, id), (b) => deleteColoring(b, id)),
  );
  if (coloringId.value === id) editor.coloringOf.delete(block.value!.id);
}

// --- Keyboard ---
function onKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement | null)?.closest('input, textarea')) return;
  if (!block.value || ro.value || editor.blockMode !== 'draw') return;
  if (isFpp.value) {
    const k = e.key.toLowerCase();
    const map: Record<string, FppTool> = {
      l: 'line',
      v: 'vertex',
      m: 'move',
      s: 'split',
      t: 'straighten',
      d: 'delete',
      h: 'pan',
      ...(lineSteps() ? { c: 'carve' as const } : {}),
    };
    if (!e.ctrlKey && !e.metaKey && !e.altKey && map[k]) editor.fppTool = map[k];
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && selection.value.size) {
    e.preventDefault();
    onOp({ kind: 'delete' });
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    editor.blockTool = 'select';
    selection.value = new Set(block.value.drawing.segments.map((s) => s.id));
  } else if (e.key === 'Escape') selection.value = new Set();
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  editor.data.on = false;
});
</script>

<style scoped>
.lib-banner {
  background: rgba(128, 128, 128, 0.12);
}
.editor {
  overflow: hidden;
  min-width: 0;
}
.bar {
  border-top: 1px solid rgba(128, 128, 128, 0.25);
  border-bottom: 1px solid rgba(128, 128, 128, 0.25);
  min-width: 0;
}
.rail {
  overflow-y: auto;
  border-right: 1px solid rgba(128, 128, 128, 0.25);
}
.inspector {
  width: 340px;
  flex: none;
  border-left: 1px solid rgba(128, 128, 128, 0.25);
}
.reverse > .rail {
  border-right: none;
  border-left: 1px solid rgba(128, 128, 128, 0.25);
}
.reverse > .inspector {
  border-left: none;
  border-right: 1px solid rgba(128, 128, 128, 0.25);
}
/* Phones and portrait tablets: the sidebar slides over the canvas (opening it keeps the view). */
@media (max-width: 1023px) {
  .inspector {
    position: absolute;
    top: 0;
    bottom: 0;
    right: 0;
    width: min(320px, 85vw);
    z-index: 5;
    background: #fff;
    box-shadow: -2px 0 8px rgba(0, 0, 0, 0.25);
  }
  .reverse > .inspector {
    right: auto;
    left: 0;
    box-shadow: 2px 0 8px rgba(0, 0, 0, 0.25);
  }
  :global(.body--dark .inspector) {
    background: var(--q-dark-page);
  }
}
/* Phones: nearly the whole width, so its menus fit. */
@media (max-width: 599px) {
  .inspector {
    width: 95%;
  }
}
.readout {
  position: absolute;
  left: 8px;
  bottom: 8px;
  background: rgba(255, 255, 255, 0.85);
  color: #222;
  border-radius: 4px;
}
.coloring {
  width: 80px;
  padding: 2px;
  border: 2px solid transparent;
  border-radius: 6px;
  background: none;
  color: inherit;
  cursor: pointer;
}
.coloring img {
  display: block;
  width: 72px;
  height: 72px;
}
.coloring.active {
  border-color: var(--q-primary);
}
</style>
