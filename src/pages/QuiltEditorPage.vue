<template>
  <q-page v-if="project.doc && quilt" class="editor column no-wrap" :style-fn="fill">
    <!-- Mode tabs + undo -->
    <div
      class="row items-center no-wrap q-px-sm bar"
      :class="{ reverse: appSettings.settings.sidesSwapped }"
    >
      <ToolLabelsToggle />
      <q-tabs v-model="editor.mode" dense no-caps inline-label class="col">
        <q-tab name="details" icon="info" label="Details" />
        <q-tab name="layout" icon="grid_on" label="Layout" />
        <q-tab v-if="!is3d" name="borders" icon="crop_square" label="Borders" />
        <q-tab name="design" icon="palette" label="Design" />
        <q-tab v-if="is3d" name="assembly" icon="3d_rotation" label="3D assembly" />
        <q-tab name="print" icon="print" label="Print" />
        <q-tab name="print3d" icon="view_in_ar" label="3D Print" />
      </q-tabs>
      <HelpLink v-bind="help" />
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

    <!-- An EPP quilt's Design tab (spec 027): its own canvas, tools and picker. -->
    <EppDesign v-if="isEpp && editor.mode === 'design'" :quilt="quilt" :sidebar="editor.sidebar" />
    <!-- A 3D EPP quilt's 3D assembly tab (spec 027 User Story 7). -->
    <EppAssembly
      v-else-if="is3d && editor.mode === 'assembly'"
      :quilt="quilt"
      :sidebar="editor.sidebar"
    />
    <div
      v-else
      class="row col no-wrap"
      :class="{ reverse: appSettings.settings.sidesSwapped }"
      style="min-height: 0; position: relative"
    >
      <!-- Toolbar: undo, view toggles, and (Design) tools -->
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
        <template v-if="editor.mode === 'print'">
          <q-separator />
          <PrintZoom />
        </template>
        <template v-if="editor.mode !== 'print' && editor.mode !== 'print3d'">
          <q-btn
            flat
            dense
            :icon="editor.outlines ? 'border_all' : 'border_clear'"
            :aria-label="outlinesLabel"
            @click="editor.outlines = !editor.outlines"
          >
            <q-tooltip anchor="center right" self="center left">{{ outlinesLabel }}</q-tooltip>
          </q-btn>
          <q-btn
            flat
            dense
            :icon="editor.labels ? 'label' : 'label_off'"
            :aria-label="labelsLabel"
            @click="editor.labels = !editor.labels"
          >
            <q-tooltip anchor="center right" self="center left">{{ labelsLabel }}</q-tooltip>
          </q-btn>
        </template>
        <template v-if="editor.mode === 'layout' && strips">
          <q-separator />
          <q-btn
            :flat="editor.layoutTool !== 'swap-strips'"
            :unelevated="editor.layoutTool === 'swap-strips'"
            :color="editor.layoutTool === 'swap-strips' ? 'primary' : undefined"
            dense
            :icon="strips.style === 'vertical-strip' ? 'swap_horiz' : 'swap_vert'"
            aria-label="Swap strips"
            :disable="project.readOnly"
            @click="toggleLayoutTool('swap-strips')"
          >
            <q-tooltip anchor="center right" self="center left">Swap strips</q-tooltip>
          </q-btn>
          <q-btn
            :flat="editor.layoutTool !== 'strip-style'"
            :unelevated="editor.layoutTool === 'strip-style'"
            :color="editor.layoutTool === 'strip-style' ? 'primary' : undefined"
            dense
            icon="view_stream"
            :aria-label="`Strip style: ${styleLabel}`"
            :disable="project.readOnly"
          >
            <q-tooltip anchor="center right" self="center left">
              Strip style: {{ styleLabel }}
            </q-tooltip>
            <q-icon name="arrow_right" size="14px" class="menu-mark" />
            <q-menu anchor="top right" self="top left">
              <q-list dense style="min-width: 180px">
                <q-item
                  v-for="x in STRIP_STYLES"
                  :key="x.value"
                  v-close-popup
                  clickable
                  :active="editor.layoutTool === 'strip-style' && editor.stripStyle === x.value"
                  @click="pickStripStyle(x.value)"
                >
                  <q-item-section>{{ x.label }}</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </q-btn>
          <div v-if="editor.layoutTool === 'strip-style'" class="caption text-caption">
            {{ styleLabel }}
          </div>
        </template>
        <template v-if="editor.mode === 'design'">
          <q-separator />
          <q-btn
            v-for="t in shownTools"
            :key="t.id"
            :flat="editor.tool !== t.id"
            :unelevated="editor.tool === t.id"
            :color="editor.tool === t.id ? 'primary' : undefined"
            dense
            :icon="t.icon"
            :class="{ 'flip-v': t.id === 'flip' && editor.flipAxis === 'v' }"
            :aria-label="labelOf(t)"
            :disable="
              project.readOnly && t.id !== 'pan' && t.id !== 'find' && t.id !== 'eyedropper'
            "
            @click="selectTool(t.id)"
          >
            <q-tooltip anchor="center right" self="center left">{{ labelOf(t) }}</q-tooltip>
          </q-btn>
        </template>
      </div>

      <PrintPreview v-if="editor.mode === 'print'" kind="quilt" :id="quilt.id" />
      <StlPreview v-else-if="editor.mode === 'print3d'" :stl="stl" />
      <!-- Canvas -->
      <div v-else class="col relative-position">
        <QuiltCanvas
          ref="canvas"
          v-model:view="view"
          :doc="project.doc"
          :quilt="quilt"
          :generated="generated"
          :hover="spanPreview ? null : highlight"
          :ghost="spanPreview"
          :outlines="editor.outlines"
          :labels="editor.labels"
          :selected="found"
          :soft="flashSoft"
          :spot="spot"
          :spot-block="editor.spotBlock"
          :pan-only="panOnly"
          :data-marks="dataMarks"
          :day-paths="dayPaths"
          :overlay="
            editor.mode === 'layout'
              ? (eppCut.overlay.value ?? shapePlace.overlay.value)
              : (spaceSelect.overlay.value ?? spanSet.overlay.value)
          "
          :class="{ gray: gray }"
          @tap="onTap"
          @pick="onPick"
          @hover="(h) => (hover = h)"
        />
        <!-- Switch coloring: the tapped block's colorings, opened where it was tapped. -->
        <div
          v-if="coloringMenu"
          class="coloring-anchor"
          :style="{ left: `${coloringMenu.at[0]}px`, top: `${coloringMenu.at[1]}px` }"
        >
          <q-menu
            :model-value="true"
            anchor="bottom left"
            self="top left"
            @hide="coloringMenu = null"
          >
            <ColoringChoices
              :block="coloringMenu.block"
              :colorings="coloringMenu.colorings"
              :active="coloringMenu.active"
              @pick="pickColoring"
            />
          </q-menu>
        </div>
        <div class="sizes q-pa-xs text-caption">
          Finished {{ dims(generated.bounds) }} · Center {{ dims(generated.center) }}
          <span v-if="spanNote"> · {{ spanNote }}</span>
          <span v-else-if="hoverSize"> · {{ hoverSize }}</span>
        </div>
      </div>

      <!-- Inspector -->
      <div v-show="editor.sidebar" class="inspector q-pa-md scroll">
        <template v-if="editor.mode === 'design'">
          <q-toggle v-model="gray" dense label="View grayscale" class="q-mb-sm" />
          <QuiltColorways
            :quilt="quilt"
            mode="panel"
            :readonly="project.readOnly"
            class="q-mb-sm"
          />
          <div
            v-if="!['number', 'entry', 'select', 'move'].includes(editor.tool)"
            class="row items-center q-mb-xs"
            style="gap: 8px"
          >
            <span class="text-caption">Apply to</span>
            <q-btn-toggle
              v-model="editor.scope"
              dense
              no-caps
              :disable="editor.tool === 'set' && spanSet.size.value > 1"
              :options="[
                { label: 'This', value: 'this' },
                { label: 'All', value: 'all' },
                { label: 'Alternate', value: 'alternate' },
              ]"
            />
          </div>
          <div
            v-if="spanSet.overlay.value || (editor.tool === 'set' && spanSet.maxK.value > 1)"
            class="row items-center no-wrap q-mb-xs"
            style="gap: 8px"
          >
            <span class="text-caption">Block size</span>
            <q-btn
              flat
              dense
              round
              size="sm"
              icon="remove"
              aria-label="Smaller"
              :disable="spanSet.size.value <= 1"
              @click="spanSet.size.value--"
            />
            <q-slider
              v-model="spanSet.size.value"
              :min="1"
              :max="spanSet.maxK.value"
              :step="1"
              markers
              snap
              dense
              class="col"
              aria-label="Block size"
            />
            <q-btn
              flat
              dense
              round
              size="sm"
              icon="add"
              aria-label="Bigger"
              :disable="spanSet.size.value >= spanSet.maxK.value"
              @click="spanSet.size.value++"
            />
            <span class="text-caption" style="min-width: 2em">{{ spanSet.size.value }}U</span>
          </div>
          <div class="text-caption text-grey-7 q-mb-sm">{{ toolHint }}</div>
          <PaletteTray
            sidebar
            :no-blocks="!hasBlockSpaces"
            :fits-quilt="fitsQuilt"
            :data="!!quilt.data?.on"
          >
            <!-- A colorway other than the primary: its mapping instead of the palettes; a re-color
                 is painted from the palettes, its mode above them. -->
            <template v-if="quilt.shownColorway && !recoloring" #colors>
              <ColorwayMapping :quilt="quilt" :readonly="project.readOnly" />
            </template>
            <template v-if="recoloring" #colors-top>
              <ColorwayMapping :quilt="quilt" :readonly="project.readOnly" />
            </template>
            <template #blocks>
              <DataBlocks :quilt="quilt" :readonly="project.readOnly" />
            </template>
            <template #data>
              <DataInspector ref="dataInspector" :quilt="quilt" :readonly="project.readOnly" />
            </template>
          </PaletteTray>
        </template>
        <EppLayoutSection
          v-else-if="editor.mode === 'layout' && isEpp"
          :quilt="quilt"
          :units="units"
          :readonly="project.readOnly"
        />
        <div
          v-else-if="editor.mode === 'borders' && isEpp && !eppEdgeMade"
          class="column"
          style="gap: 8px"
        >
          <div class="text-body2">
            Borders and binding go round a finished edge. Pick an edge in Layout first (Cut to size
            or Auto-close).
          </div>
          <q-btn
            outline
            dense
            no-caps
            icon="grid_on"
            label="Go to Layout"
            class="self-start q-px-sm"
            @click="editor.mode = 'layout'"
          />
        </div>
        <template v-else-if="editor.mode === 'layout' && quilt.layout.style !== 'custom-set'">
          <DataSpaceCount
            v-if="quilt.data?.on"
            :generated="generated"
            :plan="quilt.data.plan"
            :need="numberCount(quilt.data)"
            class="q-mb-md"
          />
          <LayoutInspector
            :key="quilt.id"
            :layout="quilt.layout"
            :quilt="quilt"
            :units="units"
            :readonly="project.readOnly"
            :has-borders="quilt.borders.length > 0"
            :hint="layoutHint"
            :size="dims(generated.bounds)"
            @change="(l, k) => changeLayout(l, quilt!.borders, k)"
          />
          <OutlineSection
            v-model:picking="pickingShape"
            :quilt="quilt"
            :units="units"
            :readonly="project.readOnly"
            :finished="finishedMeasures"
            @target="changeTarget"
            @shape="changeShape"
            @flow="
              (v) => changeLayout({ ...quilt!.layout, flow: v } as Layout, quilt!.borders, 'flow')
            "
          />
        </template>
        <BordersInspector
          v-else-if="editor.mode === 'borders'"
          v-model:selected="border"
          :borders="quilt.borders"
          :units="units"
          :readonly="project.readOnly || bordersSetAside || !!shapeBorders?.curved"
          :set-aside="bordersSetAside"
          :inner="borderInner"
          :shaped="shapeBorders"
          @change="(b, k) => changeLayout(quilt!.layout, b, k)"
        />
        <DetailsPanel v-else-if="editor.mode === 'details'" kind="quilt" :id="quilt.id" />
        <PrintOptions v-else-if="editor.mode === 'print'" kind="quilt" :id="quilt.id" />
        <StlOptions v-else-if="editor.mode === 'print3d'" :stl="stl" />
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import ToolLabelsToggle from '@/components/ToolLabelsToggle.vue';
import { projectAction } from '@/composables/search';
import { saveQuiltImage } from '@/render/save-image';
import { toolItems, useSearchItems, type SearchItem } from '@/composables/search';
import EppAssembly from '@/components/EppAssembly.vue';
import EppDesign from '@/components/EppDesign.vue';
import EppLayoutSection from '@/components/EppLayoutSection.vue';
import { ERASER } from '@/components/icons';
import { useDataTab } from '@/composables/data-tab';
import type { Block } from '@/model/schema/block';
import type { Coloring } from '@/model/schema/coloring';
import ColoringChoices from '@/components/ColoringChoices.vue';
import QuiltColorways from '@/components/QuiltColorways.vue';
import ColorwayMapping from '@/components/ColorwayMapping.vue';
import { shownColorway } from '@/model/colorways';
import { useQuasar } from 'quasar';
import HelpLink from '@/components/HelpLink.vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BordersInspector from '@/components/BordersInspector.vue';
import DataBlocks from '@/components/DataBlocks.vue';
import DataSpaceCount from '@/components/DataSpaceCount.vue';
import { useDataTypes } from '@/composables/data-types';
import DataInspector from '@/components/DataInspector.vue';
import { castDraft, produce } from 'immer';
import type { RrqDoc } from '@/model/schema/project';
import { resolveColoring } from '@/model/coloring';
import { spotKeys } from '@/editor/paint';
import {
  blockLetters,
  dataTap,
  dayOf,
  numberCount,
  numberInfo,
  numberOf,
  placeDate,
  placeOf,
  seriesOf,
  takeBack,
} from '@/model/data-quilt';
import { blockSpaceNumbers, quiltDataMarks, quiltDayPaths } from '@/render/data-overlay';
import { PLAIN_PATCH } from '@/model/plain';
import OutlineSection from '@/components/OutlineSection.vue';
import { useShapePlace } from '@/composables/shape-place';
import { switchShape, turnShape } from '@/editor/shape-ops';
import { takesShape } from '@/model/shape/format';
import { otherWayUp } from '@/model/shape/shape';
import { borderBase, inset } from '@/model/shape/borders';
import { measure } from '@/model/shape/measure';
import { evenSides, shapeWidth } from '@/model/layout/borders';
import { shapeFrame } from '@/model/layout/shaped';
import DetailsPanel from '@/components/DetailsPanel.vue';
import LayoutInspector from '@/components/LayoutInspector.vue';
import PaletteTray from '@/components/PaletteTray.vue';
import { useRosetteBlocks } from '@/composables/rosette-blocks';
import PrintOptions from '@/components/PrintOptions.vue';
import PrintPreview from '@/components/PrintPreview.vue';
import StlOptions from '@/components/StlOptions.vue';
import StlPreview from '@/components/StlPreview.vue';
import { useStl } from '@/composables/stl';
import PrintZoom from '@/components/PrintZoom.vue';
import QuiltCanvas from '@/components/QuiltCanvas.vue';
import { useEppCut } from '@/composables/epp-cut';
import { applyTool, dataSpan, setColoring, setSpan } from '@/editor/actions';
import { flipBy, turnBy, turnSpaces } from '@/editor/move';
import type { SessionRestore } from '@/editor/undo';
import { useSpaceSelect } from '@/composables/space-select';
import { projectColorings, syncLibraryItems } from '@/model/library-items';
import { useSpanSet } from '@/composables/span-set';
import type { Span } from '@/model/layout/spans';
import type { Pt } from '@/model/geometry/path';
import { takesBlock } from '@/editor/scope';
import { STRIP_STYLES, stripOf, swapStrips, setStrip } from '@/model/layout/strips';
import { is3d as is3dQuilt } from '@/model/epp/quilt-ops';
import {
  applyLayout,
  generateFor,
  reconcile,
  shapeInUse,
  spanSpaces,
  type Bounds,
} from '@/model/layout/slots';
import { PLAIN_BLOCK, slotGroup } from '@/model/plain';
import type {
  Border,
  Layout,
  Quilt,
  QuiltShape,
  QuiltTarget,
  StripLayout,
  StripStyle,
} from '@/model/schema/quilt';
import type { View } from '@/render/draw';
import type { Hit } from '@/render/hit';
import { COLOR_TOOLS, useEditorStore, type Mode, type Tool } from '@/stores/editor';
import { useLibraryStore } from '@/stores/library';
import { useProjectStore } from '@/stores/project';
import { useSettingsStore } from '@/stores/settings';

const $q = useQuasar();
// Fill exactly the space under the header (which grows with the read-only banner): no page scroll.
const fill = (offset: number) => ({ height: `calc(100vh - ${offset}px)` });
const route = useRoute();
const router = useRouter();
const project = useProjectStore();
const editor = useEditorStore();
/** View grayscale (values only): off each time the editor opens, never remembered. */
const gray = ref(false);
// Sidebar opens with each editor (hiding it isn't remembered).
// Open on arrival, except on phones/portrait tablets, where it slides over the canvas.
editor.sidebar = !$q.screen.lt.md;
// Details lives in the sidebar, so it opens whenever that tab is shown.
watch(
  () => editor.mode,
  (m) => m === 'details' && (editor.sidebar = true),
  { immediate: true },
);
const library = useLibraryStore();
const dataTypes = useDataTypes();
const appSettings = useSettingsStore();

const quilt = computed(() => project.doc?.project.quilts.find((q) => q.id === route.params.id));
/** The 3D Print tab (spec 027): a template for each of the quilt's pieces. */
const stl = useStl(() => (quilt.value ? { kind: 'quilt', id: quilt.value.id } : null));
/** An EPP quilt (spec 027), and whether its edge is finished (borders need one). */
const isEpp = computed(() => quilt.value?.layout.style === 'epp');
/** An EPP quilt's Manual cut, sized on the Layout tab's picture. */
const eppCut = useEppCut(() => quilt.value);
// Spec 055: dragging the layout under a quilt shape on the Layout tab's picture.
const shapePlace = useShapePlace(() => quilt.value);
const pickingShape = ref(false);
/** A 3D EPP quilt: a 3D assembly tab, no borders. */
const is3d = computed(() => !!quilt.value && is3dQuilt(quilt.value));
// Search (spec 067): this quilt's tabs, named for it.
useSearchItems(() => {
  const q = quilt.value;
  if (!q) return [];
  const tabs: [Mode, string, string][] = [
    ['details', 'Details', 'info'],
    ['layout', 'Layout', 'grid_on'],
    ...(is3d.value ? [] : [['borders', 'Borders', 'crop_square'] as [Mode, string, string]]),
    ['design', 'Design', 'palette'],
    ...(is3d.value ? [['assembly', '3D assembly', '3d_rotation'] as [Mode, string, string]] : []),
    ['print', 'Print', 'print'],
    ['print3d', '3D Print', 'view_in_ar'],
  ];
  const card = (a: string) => () => projectAction(router, 'quilt', q.id, a);
  const act = (label: string, icon: string, run: () => unknown) => ({
    kind: 'action' as const,
    label,
    detail: q.notecard.name,
    icon,
    run,
  });
  const canvas = editor.mode !== 'print' && editor.mode !== 'print3d';
  return [
    ...tabs.map(([mode, label, icon]) => ({
      kind: 'app' as const,
      label: `${label} › ${q.notecard.name}`,
      detail: 'Open quilt',
      icon,
      run: () => (editor.mode = mode),
    })),
    // The quilt card's menu (spec 067: actions from within an editor).
    act('Save image', 'image', () => saveQuiltImage(project.doc!, q)),
    act('Export quilt…', 'ios_share', () => project.exportQuilt(q.id)),
    ...(project.readOnly
      ? []
      : [
          act('Create copy', 'content_copy', card('copy')),
          act('New colorway from palette…', 'swap_horiz', card('colorway')),
          act('Delete quilt', 'delete', card('delete')),
        ]),
    ...(canvas
      ? [
          act(outlinesLabel.value, 'border_style', () => (editor.outlines = !editor.outlines)),
          act(labelsLabel.value, 'label', () => (editor.labels = !editor.labels)),
        ]
      : []),
    act(sidebarLabel.value, 'menu', () => (editor.sidebar = !editor.sidebar)),
    ...shapeItems(q, act),
    act('Undo', 'undo', () => project.undo()),
    act('Redo', 'redo', () => project.redo()),
    // The Design tab in context only (owner, 2026-12-23): its tools (EPP quilts list theirs in
    // EppDesign) and grayscale; picking one doesn't change tabs.
    ...(editor.mode !== 'design'
      ? []
      : [
          act(
            gray.value ? 'View in color' : 'View grayscale',
            'filter_b_and_w',
            () => (gray.value = !gray.value),
          ),
          ...(isEpp.value || project.readOnly
            ? []
            : toolItems(
                shownTools.value.map((t) => ({ ...t, label: labelOf(t) })),
                `Design › ${q.notecard.name}`,
                (id) => (editor.tool = id),
              )),
        ]),
  ];
});
watch(
  [is3d, () => editor.mode],
  ([d, m]) => {
    if ((m === 'assembly' && !d) || (m === 'borders' && d)) editor.mode = 'design';
  },
  { immediate: true },
);
const eppEdgeMade = computed(
  () => quilt.value?.layout.style === 'epp' && quilt.value.layout.edge.kind !== 'none',
);
// Opening or making a data quilt shows the Data Quilts tab (unless it was hidden on purpose).
const dataTab = useDataTab();
watch(
  () => !!quilt.value?.data?.on,
  (on) => on && dataTab.seen(),
  { immediate: true },
);
watch(
  quilt,
  (q) => {
    if (project.doc && !q) void router.replace('/project');
  },
  { immediate: true },
);
const generated = computed(() => generateFor(quilt.value!));
/** Spanning blocks (spec 057): the Set tool's Block size, lit spaces and drag to grow. */
const spaces = computed(() => (quilt.value ? spanSpaces(quilt.value) : []));
const spaceSelect = (() => {
  // Any quilt with block spaces, data quilts too (owner, 2026-12-18).
  const on = () =>
    !!quilt.value && !isEpp.value && generated.value.slots.some((s) => s.kind === 'block');
  const s = useSpaceSelect({
    quilt: () => quilt.value,
    generated: () => generated.value,
    active: () => editor.mode === 'design' && !project.readOnly && on(),
    change: putQuilt,
  });
  return { ...s, on };
})();
/** Replace the open quilt (one undo step). */
function putQuilt(q: Quilt, session?: SessionRestore) {
  project.change(
    (d) => {
      const i = d.project.quilts.findIndex((x) => x.id === q.id);
      if (i >= 0) d.project.quilts[i] = castDraft(q);
    },
    session ? { session } : {},
  );
}
// The selection is for Select, Move and Rotate; another tool lets it go.
watch(
  () => editor.tool,
  (t) => !['select', 'move', 'rotate', 'flip'].includes(t) && spaceSelect.clear(),
);
const spanSet = useSpanSet({
  generated: () => generated.value,
  spaces: () => spaces.value,
  // Set in block quilts; the Data tab's number brush in data quilts.
  active: () =>
    editor.mode === 'design' &&
    !project.readOnly &&
    (quilt.value?.data?.on
      ? editor.tool === 'number' && !!dataTypes.picked.value
      : editor.tool === 'set' && !!editor.block),
  place: (sp) => (quilt.value?.data?.on ? onDataTap({ slotId: sp.at }, sp) : placeSpan(sp)),
});
/** The quilt as it would be with the lit span set, drawn in its place. */
const spanPreview = computed(() => {
  const sp = spanSet.lit.value;
  const q = quilt.value;
  if (!sp || !q || !project.doc) return null;
  const brush = q.data?.on ? dataBrush(sp.at, sp.k) : undefined;
  if (brush && 'error' in brush) return null;
  const r = brush
    ? (({ doc, replaced }) => ({ doc: syncLibraryItems(doc, toolLibrary.value), replaced }))(
        dataSpan(project.doc, q.id, generated.value, sp, brush.plan),
      )
    : (({ doc, replaced }) => ({
        // A library block picked but not used yet comes into the project, as placing it does.
        doc: doc && syncLibraryItems(doc, toolLibrary.value),
        replaced,
      }))(
        setSpan(project.doc, q.id, generated.value, sp, {
          ...editor.$state,
          library: toolLibrary.value,
        }),
      );
  const pq = r.doc?.project.quilts.find((x) => x.id === q.id);
  if (!r.doc || !pq) return null;
  return {
    doc: r.doc,
    quilt: pq,
    generated: generateFor(pq),
    at: sp.at,
    span: sp,
    replaced: r.replaced ?? 0,
  };
});
const spanNote = computed(() => {
  const p = spanPreview.value;
  if (!p) return '';
  const n = p.span.cells.length;
  const r = p.replaced;
  return `${p.span.k}U · ${n} space${n > 1 ? 's' : ''}${r ? ` · replaces ${r} block${r > 1 ? 's' : ''}` : ''}`;
});
function placeSpan(sp: Span) {
  const q = quilt.value;
  if (!project.doc || !q || project.readOnly) return;
  const r = setSpan(project.doc, q.id, generated.value, sp, {
    ...editor.$state,
    library: toolLibrary.value,
  });
  if (r.message) $q.notify({ message: r.message, timeout: 1500 });
  if (r.doc) {
    const next = dropNumbers(q.id, project.doc, r.doc);
    project.change(() => next);
  }
}
const units = computed(() => project.doc?.units ?? 'in');
const border = ref(0);
const hover = ref<Hit | null>(null);

const view = computed<View | undefined>({
  get: () => (quilt.value ? editor.views.get(quilt.value.id) : undefined),
  set: (v) => {
    if (quilt.value && v) editor.views.set(quilt.value.id, v);
  },
});

const tools: { id: Tool; icon: string; label: string }[] = [
  { id: 'set', icon: 'add_box', label: 'Set block' },
  { id: 'select', icon: 'highlight_alt', label: 'Select blocks' },
  { id: 'move', icon: 'open_with', label: 'Move selected blocks' },
  { id: 'rotate', icon: 'rotate_right', label: 'Rotate' },
  { id: 'flip', icon: 'flip', label: 'Flip' },
  { id: 'erase', icon: ERASER, label: 'Erase block' },
  { id: 'split', icon: 'grid_view', label: 'Split spanning block' },
  { id: 'find', icon: 'search', label: 'Find block' },
  { id: 'paint', icon: 'brush', label: 'Paint' },
  { id: 'spray', icon: 'format_color_fill', label: 'Spray (same color)' },
  { id: 'swap', icon: 'swap_horiz', label: 'Swap color everywhere' },
  { id: 'eyedropper', icon: 'colorize', label: 'Eyedropper' },
  {
    id: 'coloring',
    icon: 'style',
    label: 'Switch coloring',
  },
  { id: 'pan', icon: 'pan_tool', label: 'Pan' },
];
const HINTS: Record<Tool, string> = {
  set: 'Tap a space to set the selected block.',
  select:
    'Tap blocks to pick or unpick them, or drag a box across them. Then Move or Rotate them. Esc clears; Ctrl+A picks all.',
  move: 'Drag to move the picked blocks (or use the arrow keys). They replace what they land on; any moved off the quilt are removed.',
  coloring: 'Tap a block to choose which of its colorings it shows (This, All or Alternate).',
  rotate: 'Tap a block to turn it 90°. Tap a picked block to turn the whole selection in place.',
  flip: 'Tap a block to mirror it. Tap the Flip tool again to switch left↔right / top↕bottom.',
  erase: 'Tap a block to remove it.',
  split: 'Tap a spanning block to make it fill one space again (its first one).',
  find: 'Tap a block to select it in the tray.',
  number: 'Tap a block space to place the highlighted number.',
  entry: 'Tap a day’s piece to open its entry.',
  paint: 'Tap a patch to color it.',
  spray: 'Tap a patch to recolor every patch of the same color.',
  swap: 'Tap a patch to replace that color everywhere in the quilt.',
  eyedropper: 'Tap a patch to pick up its color.',
  pan: 'Drag to move around.',
};
const toolHint = computed(() =>
  editor.tool === 'set' && spanSet.maxK.value > 1
    ? 'Tap a space to set the selected block at the Block size, or drag across spaces to make it bigger.'
    : HINTS[editor.tool],
);
/** The shown colorway is a re-color: painted as the primary is. */
const recoloring = computed(() => !!(quilt.value && shownColorway(quilt.value)?.recolor));
/** The Help topic for each editor tab. */
const QUILT_HELP: Record<string, { topic: string; label: string }> = {
  details: { topic: 'guides/designing-a-quilt', label: 'Designing a quilt' },
  layout: { topic: 'guides/designing-a-quilt', label: 'Designing a quilt' },
  borders: { topic: 'math/borders', label: 'Borders' },
  design: { topic: 'guides/designing-a-quilt', label: 'Designing a quilt' },
  print: { topic: 'guides/printing', label: 'Printing' },
  print3d: { topic: 'guides/printing#3d-printed-templates', label: '3D-printed templates' },
  assembly: { topic: 'guides/epp-3d', label: '3D EPP' },
};
const help = computed(() =>
  editor.mode === 'design' && quilt.value?.data?.on
    ? { topic: 'guides/data-quilts', label: 'Data quilts' }
    : isEpp.value && ['design', 'layout', 'details'].includes(editor.mode)
      ? is3d.value
        ? { topic: 'guides/epp-3d', label: '3D EPP' }
        : { topic: 'guides/epp-quilts', label: 'English paper piecing' }
      : (QUILT_HELP[editor.mode] ?? QUILT_HELP.design!),
);
/** A data quilt places its blocks by number (spec 025): no Set, Erase or Find. */
const shownTools = computed(() =>
  // A data quilt sets blocks with its numbering brush (Other blocks: Set from the tray).
  tools.filter(
    (t) =>
      !(t.id === 'set' && quilt.value?.data?.on) &&
      // Select and Move: Straight Set block quilts (spec 052).
      !((t.id === 'select' || t.id === 'move') && !spaceSelect.on()) &&
      // Split only where blocks can span (spec 057).
      !(t.id === 'split' && spanSet.maxK.value < 2 && !generated.value.spans),
  ),
);
const labelOf = (t: { id: Tool; label: string }) =>
  t.id === 'flip' ? (editor.flipAxis === 'v' ? 'Flip top↕bottom' : 'Flip left↔right') : t.label;
/** Choosing Flip while it's already active switches its direction. */
function selectTool(id: Tool) {
  if (id === 'flip' && editor.tool === 'flip')
    editor.flipAxis = editor.flipAxis === 'h' ? 'v' : 'h';
  editor.tool = id;
}
/** The layout when it is a strip layout (spec 017). */
const strips = computed<StripLayout | null>(() => {
  const l = quilt.value?.layout;
  return l && (l.style === 'horizontal-strip' || l.style === 'vertical-strip') ? l : null;
});
const panOnly = computed(
  () =>
    !(editor.mode === 'layout' && strips.value) &&
    (editor.mode !== 'design' || editor.tool === 'pan'),
);
const dataInspector = ref<InstanceType<typeof DataInspector>>();
/** The space outlined on the quilt: a hovered placement's, else the one under the pointer
 *  (any part of the quilt; its color says which kind), else the clicked card's. */
const highlight = computed(() => {
  if (editor.dataHot) return editor.dataHot;
  return hover.value?.slotId ?? (quilt.value?.data?.on ? editor.dataSel : null);
});
/** A data quilt's numbers on their block spaces, joined in order (spec 025). */
const dataMarks = computed(() =>
  editor.mode === 'design' && quilt.value?.data?.on
    ? quiltDataMarks(project.doc!, quilt.value, generated.value)
    : null,
);
/** Each placed data block's days in order (light arrows under the month trace). */
const dayPaths = computed(() =>
  editor.mode === 'design' && quilt.value?.data?.on && project.doc
    ? quiltDayPaths(project.doc, quilt.value, generated.value)
    : null,
);
// Off a data quilt: off its tools.
watch(
  () => !!quilt.value?.data?.on,
  (on) => {
    if (!on && (editor.tool === 'number' || editor.tool === 'entry')) editor.tool = 'set';
    if (on && editor.tool === 'set') editor.tool = 'number';
  },
);
/** Data quilt taps: the brush places the highlighted number (or takes a space's back); in the
 *  Data tab a day's piece opens its entry. */
/** The Data tab's brush on a space: `dataTap`'s result, or what to say. `k`: the size it's set
 *  at (spec 057); tapping a placed block again takes it off, unless the tap resizes it. */
function dataBrush(space: string, k = 1): ReturnType<typeof dataTap> {
  const q = quilt.value;
  const plan = q?.data;
  const pick = dataTypes.picked.value;
  if (!plan || !pick) return { error: 'Pick a data block in the Blocks tab first.' };
  const r = dataTap(plan, space, {
    n: editor.dataNext,
    block: pick.block,
    kind: pick.kind,
    series: editor.dataSeries,
  });
  const resized = k !== (q.layers[0].slots[space]?.span ?? 1);
  if (!('error' in r) && resized && placeOf(plan, space) && !placeOf(r.plan, space))
    return { plan, next: editor.dataNext };
  return r;
}
/** A tap with the Data tab's tools; `sp`: the number brush over a span (spec 057, any size). */
function onDataTap(hit: Hit, sp?: Span) {
  const q = quilt.value;
  const plan = q?.data;
  if (!q || !plan || !project.doc) return;
  const say = (message: string) => $q.notify({ message, timeout: 1500 });
  if (editor.tool === 'entry') {
    const content = q.layers[0].slots[hit.slotId];
    const block = content && project.doc.project.blocks.find((b) => b.id === content.block);
    const f = content
      ? resolveColoring(q.colorings[content.coloring], block)?.fills[hit.patchId ?? PLAIN_PATCH]
      : undefined;
    const day = f && 'data' in f ? dayOf(plan, numberOf(plan, hit.slotId), f.data) : null;
    if (typeof day === 'number') dataInspector.value?.openDay(placeDate(plan, day));
    return;
  }
  if (project.readOnly) return;
  if (!sp && !blockSpaceNumbers(generated.value).has(hit.slotId))
    return say('Numbers go on whole block spaces, not ones cut down at the edge.');
  const r = dataBrush(sp?.at ?? hit.slotId, sp?.k);
  if ('error' in r) return say(r.error);
  const doc = project.doc;
  const spanned = sp && dataSpan(doc, q.id, generated.value, sp, r.plan).doc;
  const apply = () => {
    // Undo and redo walk the highlighted number back and forth with the placement.
    const before = editor.dataNext;
    editor.dataNext = r.next;
    project.change(
      (d) => {
        if (spanned) return spanned;
        d.project.quilts.find((x) => x.id === q.id)!.data = castDraft(r.plan);
      },
      {
        session: {
          undo: () => (editor.dataNext = before),
          redo: () => (editor.dataNext = r.next),
        },
      },
    );
  };
  if (!r.ask) return apply();
  $q.dialog({
    title: 'Move the single day?',
    message: r.ask,
    cancel: { flat: true, noCaps: true, label: 'Cancel' },
    ok: { unelevated: true, noCaps: true, label: 'Move it' },
    persistent: true,
  }).onOk(apply);
}
const styleLabel = computed(
  () => STRIP_STYLES.find((x) => x.value === editor.stripStyle)?.label ?? '',
);
function toggleLayoutTool(t: 'swap-strips' | 'strip-style') {
  editor.swapFirst = null;
  editor.layoutTool = editor.layoutTool === t ? null : t;
}
/** Choosing a style from the menu turns the tool on with it. */
function pickStripStyle(v: StripStyle) {
  editor.swapFirst = null;
  editor.stripStyle = v;
  editor.layoutTool = 'strip-style';
}
const layoutHint = computed(() =>
  editor.layoutTool === 'swap-strips'
    ? editor.swapFirst
      ? 'Tap the second strip (the same strip or Escape cancels).'
      : 'Tap a strip to swap.'
    : editor.layoutTool === 'strip-style'
      ? `Tap strips to make them ${styleLabel.value}.`
      : '',
);
// Tools belong to the Layout tab of one strip quilt.
watch(
  () => `${editor.mode}:${quilt.value?.id}`,
  () => {
    editor.layoutTool = null;
    editor.swapFirst = null;
  },
);
const onKey = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  if (e.key === 'Escape' && !t?.closest('input, textarea, select, [contenteditable]')) {
    if (editor.swapFirst) editor.swapFirst = null;
    else editor.layoutTool = null;
  }
};
onMounted(() => window.addEventListener('keydown', onKey));
// Opening a quilt starts Set at 1U (owner, 2026-11-28).
watch(
  () => quilt.value?.id,
  () => (editor.spanSize = 1),
  { immediate: true },
);
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
const outlinesLabel = computed(() => (editor.outlines ? 'Hide seam lines' : 'Show seam lines'));
/** Find tool: outline every placement of the selected block. */
/** A flash's spaces matching only part of what's picked (a slight glow). */
/** The lit colors (a colorway map's row, or a swatch in the tray): matched against the colors the
 *  shown colorway paints (its base's, under a Palette or Auto mapping colorway's swaps). */
const spot = computed(() => spotKeys(editor.spotPaints));
const flashSoft = computed(() =>
  editor.flash.on && editor.flash.soft.length ? new Set(editor.flash.soft) : undefined,
);
/** Find's spaces, or the Select tool's picked spaces. */
const found = computed(() =>
  ['select', 'move', 'rotate', 'flip'].includes(editor.tool) && editor.spaceSel.length
    ? spaceSelect.picked.value
    : findFound.value,
);
const findFound = computed(() => {
  if (editor.flash.on && (editor.flash.ids.length || editor.flash.soft.length))
    return new Set(editor.flash.ids);
  if (editor.mode === 'layout' && strips.value) {
    const id = editor.swapFirst ?? editor.selectedStrip;
    return id
      ? new Set(generated.value.slots.map((x) => x.id).filter((x) => stripOf(x) === id))
      : undefined;
  }
  if (editor.tool !== 'find' || !editor.block || !quilt.value) return undefined;
  const slots = quilt.value.layers[0].slots;
  // A data block: every space it's placed on, whichever variant shows there.
  const placed = (quilt.value.data?.places ?? [])
    .filter((p) => p.block === editor.block)
    .map((p) => p.space);
  return new Set([
    ...Object.keys(slots).filter((id) => slots[id]!.block === editor.block),
    ...placed,
  ]);
});
const sidebarLabel = computed(() => (editor.sidebar ? 'Hide sidebar' : 'Show sidebar'));
const labelsLabel = computed(() => (editor.labels ? 'Hide block names' : 'Show block names'));

const setsBordersAside = (l: Layout) =>
  l.style === 'on-point' || l.style === 'variable-point' || l.style === 'diamond-point'
    ? l.edge.finish === 'none'
    : l.style === 'one-patch' ||
        l.style === 'shaped-blocks' ||
        l.style === 'baby-blocks' ||
        l.style === 'variable-blocks'
      ? l.edge === 'none'
      : false;
/** The selected border's inside edge: the quilt center grown by the borders within it. */
const borderInner = computed((): Bounds => {
  const [x0, y0, x1, y1] = generated.value.center;
  const within = quilt.value!.borders.slice(0, border.value);
  const sum = (i: number) => within.reduce((a, b) => a + b.sides[i]!, 0);
  return [x0 - sum(0), y0 - sum(1), x1 + sum(2), y1 + sum(3)];
});
/** Whether some space of this quilt takes the block (its shape: spec 026). */
const fitsQuilt = (b: Block) =>
  generated.value.slots.some((s) => takesBlock(s, b.shape ?? null, !!b.rosette));
/** The Set tool also finds rosettes' blocks (spec 027 FR-015), made in the project when placed. */
const rosetteBlocks = useRosetteBlocks();
const toolLibrary = computed(() => ({
  ...library.lookup,
  block: (id: string) => library.lookup.block(id) ?? rosetteBlocks.block(id),
}));
/** Some space takes a block (patch layouts and pieced strips take only colors and fabrics). */
const hasBlockSpaces = computed(() => generated.value.slots.some((s) => takesBlock(s)));
/** A shaped quilt's finished edge, borders and all (spec 055): binding runs round it. */
const finishedMeasures = computed(() =>
  generated.value.shape ? measure(generated.value.edge) : undefined,
);
/** Borders round a shaped quilt (spec 055): for the Borders tab. */
const shapeBorders = computed(() => {
  const q = quilt.value;
  if (!q || !shapeInUse(q.layout, q.shape)) return undefined;
  const base = borderBase(q.shape, shapeFrame(q.shape).middle);
  if (!base) return { curved: true, even: false, side: 0 };
  const within = q.borders.slice(0, border.value).reduce((a, b) => a + shapeWidth(b), 0);
  const inner = (within && inset(base, -within)) || base;
  const [p, r] = [inner[0]!, inner[1]!];
  const tooWide = generated.value.tooWide;
  return {
    curved: false,
    even: evenSides(base),
    side: Math.hypot(r[0] - p[0], r[1] - p[1]),
    ...(tooWide ? { tooWide } : {}),
  };
});
const bordersSetAside = computed(
  () => !!quilt.value && setsBordersAside(quilt.value.layout) && quilt.value.borders.length > 0,
);
const fmt = (n: number) => `${Number(n.toFixed(3))}`;
const dims = (b: [number, number, number, number]) =>
  `${fmt(b[2] - b[0])} × ${fmt(b[3] - b[1])} ${units.value}`;
const hoverSize = computed(() => {
  const s = hover.value && generated.value.slots.find((x) => x.id === hover.value!.slotId);
  if (!s) return '';
  const t = s.transform;
  const kind =
    { block: 'Block', sash: 'Sash', cs: 'Cornerstone', other: 'Space', set: 'Setting piece' }[
      slotGroup(s.id) as string
    ] ?? 'Border';
  if (s.kind === 'set') return 'Setting piece';
  if (s.kind === 'patch') return 'Patch';
  if (s.kind === 'strip') return 'Strip piece';
  // Pattern pieces (pieced borders and the like) have no width × height to speak of.
  if (s.shape === 'piece' && s.kind !== 'border') return kind;
  if (s.kind === 'border' && /:(?:[a-z]+\d|corner:[a-z]+:)/.test(s.id)) return 'Border piece';
  const [w, h] = s.kind === 'block' ? s.size : [Math.hypot(t[0], t[1]), Math.hypot(t[2], t[3])];
  return `${kind} ${fmt(w)} × ${fmt(h)} ${units.value}`;
});

function onStripTap(hit: Hit, l: StripLayout) {
  const id = stripOf(hit.slotId);
  if (!id) return;
  const b = quilt.value!.borders;
  if (editor.layoutTool === 'swap-strips') {
    if (!editor.swapFirst) editor.swapFirst = id;
    else {
      const first = editor.swapFirst;
      editor.swapFirst = null;
      if (first !== id) changeLayout(swapStrips(l, first, id), b, '');
    }
  } else if (editor.layoutTool === 'strip-style') {
    editor.selectedStrip = id;
    changeLayout(setStrip(l, id, { style: editor.stripStyle }), b, '');
  } else editor.selectedStrip = id;
}

/** Switch coloring: the tapped block's colorings, in a menu where it was tapped. */
const coloringMenu = ref<{
  slot: string;
  block: Block;
  colorings: Coloring[];
  active: string | undefined;
  at: [number, number];
} | null>(null);
function openColorings(slot: string, e?: PointerEvent) {
  const q = quilt.value;
  const content = q?.layers[0].slots[slot];
  const block = content && project.doc?.project.blocks.find((b) => b.id === content.block);
  if (!q || !content || !block || block.id === PLAIN_BLOCK) return;
  const own = projectColorings(block, library.lookup)?.own;
  const colorings = own?.length ? own : block.colorings;
  if (colorings.length < 2)
    return void $q.notify({ message: 'This block has one coloring.', timeout: 1500 });
  coloringMenu.value = {
    slot,
    block,
    colorings,
    active: q.colorings[content.coloring]?.base,
    at: [e?.clientX ?? window.innerWidth / 2, e?.clientY ?? window.innerHeight / 2],
  };
}
function pickColoring(id: string) {
  const m = coloringMenu.value;
  coloringMenu.value = null;
  if (!m || !quilt.value || !project.doc || project.readOnly) return;
  const next = setColoring(
    project.doc,
    quilt.value.id,
    generated.value.slots,
    m.slot,
    editor.scope,
    id,
  );
  if (next) project.change(() => next);
}
function onTap(hit: Hit, p?: Pt, e?: PointerEvent) {
  if (!project.doc || !quilt.value) return;
  if (editor.mode === 'layout') return strips.value ? onStripTap(hit, strips.value) : undefined;
  if (editor.tool === 'entry') return onDataTap(hit);
  if (editor.tool === 'select' || editor.tool === 'move') return spaceSelect.tap(hit.slotId);
  if (editor.tool === 'coloring') return openColorings(hit.slotId, e);
  // Rotate on a picked block turns the whole selection in place (spec 052).
  if (editor.tool === 'rotate' && spaceSelect.picked.value.has(hit.slotId) && !project.readOnly) {
    const l = quilt.value.layout;
    const r =
      l.style === 'straight-set'
        ? turnSpaces(
            quilt.value,
            editor.spaceSel,
            spaceSelect.grid.value,
            l.block[0] === l.block[1],
          )
        : turnBy(quilt.value, editor.spaceSel, spaceSelect.spaces.value);
    // A selection turns as a group (a half turn outside square spaces).
    if (r) {
      const [before, after] = [[...editor.spaceSel], r.ids];
      putQuilt(r.quilt, {
        undo: () => (editor.spaceSel = before),
        redo: () => (editor.spaceSel = after),
      });
      editor.spaceSel = after;
      return;
    }
  }
  // Flip on a picked block mirrors the whole selection across its middle.
  if (editor.tool === 'flip' && spaceSelect.picked.value.has(hit.slotId) && !project.readOnly) {
    const doc = project.doc;
    const r = flipBy(
      quilt.value,
      editor.spaceSel,
      spaceSelect.spaces.value,
      editor.flipAxis,
      (id) => doc.project.blocks.find((b) => b.id === id)?.shape,
    );
    if (r) {
      const [before, after] = [[...editor.spaceSel], r.ids];
      putQuilt(r.quilt, {
        undo: () => (editor.spaceSel = before),
        redo: () => (editor.spaceSel = after),
      });
      editor.spaceSel = after;
      return;
    }
  }
  // The number brush where blocks can span: as Set below, then placed with its number.
  if (editor.tool === 'number' && p && spanSet.overlay.value) {
    const sp = spanSet.tap(p);
    if (sp) return onDataTap(hit, sp);
    if (spanSet.size.value > 1)
      return void $q.notify({
        message: `A ${spanSet.size.value}U block doesn’t fit here.`,
        timeout: 1500,
      });
  }
  if (editor.tool === 'number') return onDataTap(hit);
  // Set where blocks can span (spec 057): at the Block size, in the spaces nearest the tap; at
  // 1U with This, in the very space tapped (so a spanning block there gives way).
  if (p && spanSet.overlay.value && (spanSet.size.value > 1 || editor.scope === 'this')) {
    const sp = spanSet.tap(p);
    if (sp) return placeSpan(sp);
    if (
      spanSet.size.value > 1 &&
      takesBlock(generated.value.slots.find((s) => s.id === hit.slotId) ?? { id: '', alt: 0 })
    )
      return void $q.notify({
        message: `A ${spanSet.size.value}U block doesn’t fit here.`,
        timeout: 1500,
      });
  }
  const r = applyTool(project.doc, quilt.value.id, generated.value.slots, hit, {
    ...editor.$state,
    library: toolLibrary.value,
  });
  // Find on a data block: the block itself, not the variant its space shows.
  const place = quilt.value.data?.on ? placeOf(quilt.value.data, hit.slotId) : undefined;
  if (r.selectBlock) editor.block = editor.tool === 'find' && place ? place.block : r.selectBlock;
  // …and picked in the Data blocks list, for the kind of number it shows there.
  const kind = place && numberInfo(quilt.value.data!, place.n)?.kind;
  const data = place && dataTypes.block(place.block);
  if (editor.tool === 'find' && data && kind) dataTypes.pick(data, kind);
  // A data quilt's tray shows the list the found block is in.
  if (editor.tool === 'find' && quilt.value.data?.on && r.selectBlock) editor.dataOther = !place;
  if (editor.tool === 'find' && r.selectBlock) editor.reveal();
  if (r.selectColor) editor.useColor(r.selectColor);
  if (r.message) $q.notify({ message: r.message, timeout: 1500 });
  if (r.doc && !project.readOnly) {
    const next = dropNumbers(quilt.value.id, project.doc, r.doc);
    project.change(() => next);
  }
}

/**
 * A middle click picks up what's there: a data block its block, values and number (the numbering
 * brush); any other block its block and the clicked patch's color or fabric; a patch its color or
 * fabric.
 */
function onPick(hit: Hit) {
  const q = quilt.value;
  const doc = project.doc;
  if (!q || !doc || editor.mode !== 'design') return;
  const plan = q.data?.on ? q.data : undefined;
  const place = plan && placeOf(plan, hit.slotId);
  const kind = place && numberInfo(plan, place.n)?.kind;
  const data = place && dataTypes.block(place.block);
  if (place && kind && data) {
    editor.dataPick = { id: data.id, kind };
    const series: (number | null)[] = [null, null, null, null];
    for (const l of blockLetters(data)) series[l] = seriesOf(place, l);
    editor.dataSeries = series;
    editor.dataNext = place.n;
    editor.tool = 'number';
    editor.reveal();
    return;
  }
  const content = q.layers[0].slots[hit.slotId];
  const block = content && doc.project.blocks.find((b) => b.id === content.block);
  const r = applyTool(doc, q.id, generated.value.slots, hit, {
    ...editor.$state,
    tool: 'eyedropper',
    library: toolLibrary.value,
  });
  if (block && block.id !== PLAIN_BLOCK && !block.data) {
    editor.block = block.id;
    // Picked up to place: the Set tool (a color tool keeps painting, with the color picked up).
    if (!COLOR_TOOLS.includes(editor.tool)) editor.tool = 'set';
  } else if (r.selectColor && ['set', 'number', 'entry', 'find'].includes(editor.tool))
    editor.tool = 'paint';
  if (r.selectColor) editor.useColor(r.selectColor);
  editor.reveal();
}

/** A data quilt's numbered spaces given an ordinary block (Other blocks) give their numbers back. */
function dropNumbers(id: string, before: RrqDoc, after: RrqDoc): RrqDoc {
  const was = before.project.quilts.find((q) => q.id === id);
  const now = after.project.quilts.find((q) => q.id === id);
  const plan = now?.data;
  if (!was || !now || !plan?.on) return after;
  const blocks = new Map(after.project.blocks.map((b) => [b.id, b]));
  const lost = plan.places
    .map((p) => p.space)
    .filter((sid) => {
      const b = now.layers[0].slots[sid]?.block;
      return b !== was.layers[0].slots[sid]?.block && !blocks.get(b ?? '')?.data;
    });
  if (!lost.length) return after;
  return produce(after, (d) => {
    const q = d.project.quilts.find((x) => x.id === id)!;
    q.data = castDraft(lost.reduce((p, sid) => takeBack(p, sid), plan));
  });
}

/** Set or remove the quilt's target size outline. */
function changeTarget(target: QuiltTarget | undefined, coalesce: string) {
  const q = quilt.value;
  if (!q || project.readOnly) return;
  // Switching to a garment piece: it likely needs no borders, so offer to take them off.
  const garment = (t?: QuiltTarget) => t?.input.choice === 'top' || t?.input.choice === 'pants';
  if (garment(target) && !garment(q.target) && q.borders.length)
    $q.dialog({
      title: 'Remove the borders?',
      message: "Garment pieces usually don't have borders. Remove this quilt's borders?",
      ok: { label: 'Remove', flat: true, noCaps: true },
      cancel: { label: 'Keep them', flat: true, noCaps: true },
    }).onOk(() => changeLayout(q.layout, [], ''));
  project.change(
    (d) => {
      const dq = d.project.quilts.find((x) => x.id === q.id)!;
      if (target) dq.target = JSON.parse(JSON.stringify(target)) as QuiltTarget;
      else delete dq.target;
    },
    coalesce ? { coalesce } : {},
  );
}

/** Search entries for the quilt's outline (spec 067 rule): the Shaped quilt / Reference overlay
 *  switch, and with a shape, Change shape, Turn the shape and Turn the layout. Each opens the
 *  Layout tab, where they are. */
function shapeItems(
  q: Quilt,
  act: (label: string, icon: string, run: () => unknown) => SearchItem,
): SearchItem[] {
  if (project.readOnly || !takesShape(q.layout.style)) return [];
  const on = shapeInUse(q.layout, q.shape);
  const layoutTab = (run?: () => unknown) => () => {
    editor.mode = 'layout';
    run?.();
  };
  const sw = act(
    on ? 'Switch to reference overlay' : 'Switch to shaped quilt',
    on ? 'crop_free' : 'category',
    layoutTab(() => {
      const s = switchShape(q, !on, units.value).shape;
      if (s) changeShape(s, '');
    }),
  );
  if (!on || !q.shape) return [sw];
  const shape = q.shape;
  return [
    sw,
    act(
      'Change shape…',
      'category',
      layoutTab(() => (pickingShape.value = true)),
    ),
    ...(otherWayUp(shape)
      ? [
          act(
            'Turn the shape',
            'rotate_90_degrees_cw',
            layoutTab(() => changeShape(turnShape(shape), '')),
          ),
        ]
      : []),
    act('Turn the layout', 'rotate_right', layoutTab()),
  ];
}

/** Set the quilt's shape (spec 055): its blocks are never dropped (ones it doesn't cover stay,
 *  hidden). */
function changeShape(shape: QuiltShape, coalesce: string) {
  const q = quilt.value;
  if (!q || project.readOnly) return;
  project.change(
    (d) => {
      const dq = d.project.quilts.find((x) => x.id === q.id);
      if (dq) dq.shape = JSON.parse(JSON.stringify(shape)) as QuiltShape;
    },
    coalesce ? { coalesce } : {},
  );
}

function changeLayout(layout: Layout, borders: Border[], coalesce: string) {
  const q = quilt.value;
  if (!q || project.readOnly) return;
  // Placed blocks only (plain fills of sashes and setting pieces just go).
  const lost = reconcile(q, layout, borders).dropped.filter(
    (id) => q.layers[0].slots[id]?.block !== PLAIN_BLOCK,
  );
  const go = () =>
    project.change(
      (d) => {
        const i = d.project.quilts.findIndex((x) => x.id === q.id);
        d.project.quilts[i] = applyLayout(q, layout, borders);
      },
      coalesce ? { coalesce } : {},
    );
  if (!lost.length) return go();
  $q.dialog({
    title: 'Remove placed blocks?',
    message: `This change removes ${lost.length} placed block${lost.length > 1 ? 's' : ''}.`,
    cancel: true,
    ok: { label: 'Remove', color: 'negative', flat: true },
  }).onOk(go);
}
</script>

<style scoped>
.editor {
  overflow: hidden;
  min-width: 0;
}
.editor > * {
  min-width: 0;
}
.bar {
  border-top: 1px solid rgba(128, 128, 128, 0.25);
  border-bottom: 1px solid rgba(128, 128, 128, 0.25);
}
.flip-v :deep(.q-icon) {
  transform: rotate(90deg);
}
.rail :deep(.q-btn) {
  position: relative;
}
.menu-mark {
  position: absolute;
  right: -2px;
  bottom: -2px;
}
.caption {
  max-width: 44px;
  text-align: center;
  line-height: 1.1;
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rail {
  overflow-y: auto;
  border-right: 1px solid rgba(128, 128, 128, 0.25);
}
.inspector {
  width: 320px;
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
.sizes {
  position: absolute;
  left: 8px;
  bottom: 8px;
  background: rgba(255, 255, 255, 0.85);
  color: #222;
  border-radius: 4px;
}
.coloring-anchor {
  position: fixed;
  width: 1px;
  height: 1px;
  pointer-events: none;
}
</style>
