<template>
  <div v-if="doc ?? project.doc" class="column" style="gap: 12px">
    <QuiltColorways
      v-if="kind === 'quilt' && printQuilt"
      :quilt="printQuilt"
      mode="row"
      :readonly="project.readOnly"
    />
    <div v-if="kind !== 'steps'">
      <div class="text-subtitle2">Print</div>
      <q-option-group
        :model-value="sections"
        :options="sectionOptions"
        type="checkbox"
        dense
        @update:model-value="setSections"
      />
    </div>

    <template v-if="kind === 'rosette'">
      <LengthInput
        :model-value="prefs.rosetteUnit[units]"
        label="1U length"
        :units="units"
        :min="units === 'in' ? 0.25 : 0.5"
        @update:model-value="(v: number) => setUnit('rosetteUnit', v)"
      />
      <q-input
        :model-value="prefs.rosetteCount"
        type="number"
        dense
        outlined
        label="How many rosettes"
        :min="1"
        :max="999"
        @update:model-value="
          (v) => set('rosetteCount', Math.min(999, Math.max(1, Math.round(Number(v) || 1))))
        "
      />
    </template>
    <template v-if="kind === 'block'">
      <q-select
        v-model="sizeSource"
        :options="sizeOptions"
        emit-value
        map-options
        dense
        outlined
        label="Size"
      />
      <div v-if="sizeSource === 'custom'" class="row no-wrap" style="gap: 8px">
        <LengthInput v-model="custom[0]" class="col" label="Width" :units="units" :min="0.5" />
        <LengthInput v-model="custom[1]" class="col" label="Height" :units="units" :min="0.5" />
      </div>
    </template>

    <q-expansion-item
      :model-value="open('Paper')"
      dense
      label="Paper"
      header-class="text-subtitle2"
      class="op-section"
      @update:model-value="(v) => setOpen('Paper', v)"
    >
      <div class="column q-pa-sm" style="gap: 8px">
        <q-select
          :model-value="paper.id"
          :options="PAPERS"
          option-value="id"
          emit-value
          map-options
          dense
          outlined
          label="Paper"
          @update:model-value="(v: PaperId) => setUnit('paper', v)"
        />
        <q-btn-toggle
          :model-value="prefs.landscape"
          no-caps
          dense
          :options="[
            { label: 'Portrait', value: false },
            { label: 'Landscape', value: true },
          ]"
          @update:model-value="(v: boolean) => set('landscape', v)"
        />
        <LengthInput
          :model-value="prefs.margin[units]"
          label="Margins"
          :units="units"
          :min="units === 'in' ? 0.125 : 0.3"
          @update:model-value="(v: number) => setUnit('margin', v)"
        />
      </div>
    </q-expansion-item>

    <q-expansion-item
      v-if="kind === 'quilt'"
      :model-value="open('Quilt picture')"
      dense
      label="Quilt picture"
      header-class="text-subtitle2"
      class="op-section"
      @update:model-value="(v) => setOpen('Quilt picture', v)"
    >
      <div class="column q-pa-sm" style="gap: 4px">
        <div class="row items-center no-wrap q-pr-md q-mb-sm" style="gap: 12px">
          <div>Picture size</div>
          <q-slider
            class="col"
            :model-value="Math.round(prefs.pictureSize * 100)"
            :min="75"
            :max="150"
            :step="5"
            label
            :label-value="`${Math.round(prefs.pictureSize * 100)}%`"
            aria-label="Picture size"
            @update:model-value="(v) => v !== null && set('pictureSize', v / 100)"
          />
        </div>
        <FieldGroup label="Show on the page">
          <div class="column">
            <q-checkbox
              v-for="item in pictureItems"
              :key="item.key"
              :model-value="prefs.picture[item.key]"
              dense
              :label="item.label"
              class="q-py-xs"
              @update:model-value="
                (v: boolean) => set('picture', { ...prefs.picture, [item.key]: v })
              "
            />
          </div>
        </FieldGroup>
        <FieldGroup label="Reference overlay" class="q-mt-sm">
          <div class="text-caption text-grey-7 q-mb-xs">
            When it's enabled in the Layout tab. Tint and Invert are shared with Layout, Show and
            Fill are for print.
          </div>
        </FieldGroup>
        <!-- Show (print's own), tint and invert (the quilt's, shared with Layout), then print's
             own fill. -->
        <div class="row items-center no-wrap" style="gap: 12px">
          <q-toggle
            :model-value="prefs.showOverlay"
            dense
            label="Show"
            left-label
            aria-label="Show reference overlay"
            @update:model-value="(v: boolean) => set('showOverlay', v)"
          />
          <div>Tint</div>
          <TintPicker
            :model-value="quiltTarget?.tint ?? OVERLAY_TINT"
            :disable="!prefs.showOverlay || !quiltTarget || project.readOnly"
            @update:model-value="setTint"
          />
          <q-toggle
            :model-value="!!quiltTarget?.invert"
            dense
            label="Invert"
            left-label
            :disable="!prefs.showOverlay || !quiltTarget || project.readOnly"
            @update:model-value="setInvert"
          >
            <q-tooltip>Shade outside the shape, to the quilt's edge</q-tooltip>
          </q-toggle>
        </div>
        <div class="row items-center no-wrap q-pr-md" style="gap: 12px">
          <div>Fill</div>
          <q-slider
            class="col"
            :model-value="Math.round(prefs.overlayOpacity * 100)"
            :min="0"
            :max="100"
            :step="5"
            label
            :label-value="`${Math.round(prefs.overlayOpacity * 100)}%`"
            :disable="!prefs.showOverlay"
            aria-label="Printed overlay fill"
            @update:model-value="(v) => v !== null && set('overlayOpacity', v / 100)"
          />
        </div>
      </div>
    </q-expansion-item>

    <q-expansion-item
      :model-value="open('Cutting')"
      dense
      label="Cutting"
      header-class="text-subtitle2"
      class="op-section"
      @update:model-value="(v) => setOpen('Cutting', v)"
    >
      <div class="column q-pa-sm" style="gap: 8px">
        <div class="row items-center text-caption text-grey-7">
          How cut sizes are worked out<HelpLink
            topic="math/seam-allowance"
            label="How cut sizes are worked out"
          />
        </div>
        <!-- The project's seam allowances (owner, 2026-11-14): EPP for rosettes and EPP quilts,
             standard piecing for the rest. -->
        <LengthInput
          :model-value="seams[seamKind]"
          :label="seamKind === 'epp' ? 'EPP seam allowance (project)' : 'Seam allowance (project)'"
          :units="units"
          :min="0"
          :step="seamStep(units)"
          :readonly="!canSetSeam"
          @update:model-value="(v: number) => setSeam(seamKind, v)"
        />
        <q-select
          :model-value="prefs.rounding[units]"
          :options="roundingOptions"
          emit-value
          map-options
          dense
          outlined
          label="Cut size rounding"
          @update:model-value="(v: number) => setUnit('rounding', v)"
        />
        <LengthInput
          v-if="kind === 'quilt'"
          :model-value="prefs.miterSlack[units]"
          label="Extra length on mitered strips"
          hint="Trimmed after sewing; 0 to cut exact"
          :units="units"
          :min="0"
          @update:model-value="(v: number) => setUnit('miterSlack', v)"
        />
      </div>
    </q-expansion-item>

    <q-expansion-item
      v-if="kind === 'quilt'"
      :model-value="open('Fabric')"
      dense
      label="Fabric"
      header-class="text-subtitle2"
      class="op-section"
      @update:model-value="(v) => setOpen('Fabric', v)"
    >
      <div class="column q-pa-sm" style="gap: 8px">
        <div class="row items-center text-caption text-grey-7">
          Yardage and fat quarters<HelpLink
            topic="math/patches-from-yardage"
            label="Patches from yardage and fat quarters"
          />
        </div>
        <q-select
          :model-value="prefs.fabricStep[units]"
          :options="fabricStepOptions"
          emit-value
          map-options
          dense
          outlined
          label="Fabric rounding"
          @update:model-value="(v: number) => setUnit('fabricStep', v)"
        />
        <LengthInput
          :model-value="prefs.overhang[units]"
          label="Backing extra per side"
          :units="units"
          :min="0"
          @update:model-value="(v: number) => setUnit('overhang', v)"
        />
        <LengthInput
          :model-value="prefs.bindingWidth[units]"
          label="Binding strip width"
          :units="units"
          :min="0.5"
          @update:model-value="(v: number) => setUnit('bindingWidth', v)"
        />
      </div>
    </q-expansion-item>

    <!-- An FPP block's sections bigger than a page (spec 059): saved with the block -->
    <q-expansion-item
      v-if="fppBlock"
      :model-value="open('Multi-page templates')"
      dense
      label="Multi-page templates"
      header-class="text-subtitle2"
      class="op-section"
      @update:model-value="(v) => setOpen('Multi-page templates', v)"
    >
      <div class="column q-pa-sm" style="gap: 8px">
        <div class="text-caption text-grey-7">
          Sections bigger than a page print across sheets. These choices are kept with the block.
          Move a section on its sheets in its page map in the preview.
        </div>
        <q-btn-toggle
          :model-value="poster.join"
          :options="[
            { value: 'overlap', label: 'Overlap' },
            { value: 'trim', label: 'Trim and butt' },
          ]"
          no-caps
          dense
          unelevated
          toggle-color="primary"
          :disable="!canSetPoster"
          @update:model-value="(v) => setPoster({ join: v })"
        />
        <LengthInput
          v-if="poster.join === 'overlap'"
          :model-value="poster.overlap"
          label="Overlap"
          :units="units"
          :min="units === 'in' ? 0.25 : 0.5"
          :disable="!canSetPoster"
          @update:model-value="(v: number) => setPoster({ overlap: Math.min(5, v) })"
        />
        <q-toggle
          v-if="poster.join === 'overlap'"
          :model-value="poster.shade"
          dense
          label="Shade the overlap"
          :disable="!canSetPoster"
          @update:model-value="(v) => setPoster({ shade: v })"
        />
        <q-toggle
          :model-value="poster.trim"
          dense
          label="Trim lines"
          :disable="!canSetPoster"
          @update:model-value="(v) => setPoster({ trim: v })"
        />
        <div class="text-caption">Registration marks</div>
        <q-option-group
          :model-value="poster.marks"
          :options="[
            { value: 'crosshair', label: 'Crosshairs' },
            { value: 'diamond', label: 'Diamonds (halves meet across a trimmed join)' },
            { value: 'circle', label: 'Circles' },
          ]"
          type="checkbox"
          dense
          :disable="!canSetPoster"
          @update:model-value="(v: PosterMark[]) => setPoster({ marks: v })"
        />
        <q-toggle
          :model-value="poster.labels"
          dense
          label="Sheet labels (A1, A2…) and joins"
          :disable="!canSetPoster"
          @update:model-value="(v) => setPoster({ labels: v })"
        />
        <q-toggle
          :model-value="poster.map"
          dense
          label="Page map"
          :disable="!canSetPoster"
          @update:model-value="(v) => setPoster({ map: v })"
        />
        <q-toggle
          :model-value="poster.scale"
          dense
          label="Scale square on each sheet"
          :disable="!canSetPoster"
          @update:model-value="(v) => setPoster({ scale: v })"
        />
      </div>
    </q-expansion-item>

    <q-expansion-item
      :model-value="open('Templates')"
      dense
      label="Templates"
      header-class="text-subtitle2"
      class="op-section"
      @update:model-value="(v) => setOpen('Templates', v)"
    >
      <div class="column q-pa-sm" style="gap: 8px">
        <div class="row items-center text-caption text-grey-7">
          Printing templates<HelpLink topic="guides/printing" label="Printing templates" />
        </div>
        <q-toggle
          :model-value="prefs.seamAllowance"
          dense
          label="Include seam allowance"
          @update:model-value="(v: boolean) => set('seamAllowance', v)"
        />
        <q-toggle
          :model-value="prefs.trimPoints"
          dense
          :disable="!prefs.seamAllowance"
          label="Trimmed points"
          @update:model-value="(v: boolean) => set('trimPoints', v)"
        />
        <q-toggle
          :model-value="prefs.shadeSeam"
          dense
          :disable="!prefs.seamAllowance"
          label="Shaded seam allowance"
          @update:model-value="(v: boolean) => set('shadeSeam', v)"
        />
        <q-select
          :model-value="prefs.cutLine"
          :options="['solid', 'dashed']"
          dense
          outlined
          label="Cutting line"
          @update:model-value="(v: PrintPrefs['cutLine']) => set('cutLine', v)"
        />
        <q-select
          :model-value="prefs.sewLine"
          :options="['dashed', 'dotted', 'solid', 'none']"
          dense
          outlined
          label="Sewing line"
          @update:model-value="(v: PrintPrefs['sewLine']) => set('sewLine', v)"
        />
        <q-toggle
          :model-value="prefs.grain"
          dense
          label="Grain lines"
          @update:model-value="(v: boolean) => set('grain', v)"
        />
        <q-toggle
          :model-value="prefs.mirror"
          dense
          label="Mirror templates"
          @update:model-value="(v: boolean) => set('mirror', v)"
        />
        <q-toggle
          :model-value="prefs.curveMarks"
          dense
          label="Curve alignment marks"
          @update:model-value="(v: boolean) => set('curveMarks', v)"
        />
        <q-toggle
          :model-value="prefs.tint"
          dense
          label="Tint by fabric"
          @update:model-value="(v: boolean) => set('tint', v)"
        />
        <q-toggle
          v-if="kind !== 'steps'"
          :model-value="prefs.keyOnBlockPage"
          dense
          label="Template key on the block page"
          @update:model-value="(v: boolean) => set('keyOnBlockPage', v)"
        />
        <q-toggle
          :model-value="prefs.onePerPage"
          dense
          label="One template per page"
          @update:model-value="(v: boolean) => set('onePerPage', v)"
        />
        <div>
          <div class="text-caption text-grey-7">Labels on each template</div>
          <div class="text-caption text-grey-7">(unchecked ones print under it)</div>
          <div class="label-grid">
            <q-checkbox
              v-for="l in LABELS"
              :key="l.key"
              :model-value="prefs.labels[l.key]"
              dense
              :label="l.label"
              @update:model-value="(v: boolean) => set('labels', { ...prefs.labels, [l.key]: v })"
            />
          </div>
        </div>
        <q-checkbox
          :model-value="prefs.squareOnTemplate"
          dense
          label="Scale square on each template"
          @update:model-value="(v: boolean) => set('squareOnTemplate', v)"
        />
        <q-checkbox
          :model-value="prefs.seamLabel"
          dense
          label="Seam allowance size on each template"
          :disable="!prefs.seamAllowance"
          @update:model-value="(v: boolean) => set('seamLabel', v)"
        />
      </div>
    </q-expansion-item>

    <q-expansion-item
      :model-value="open('Look')"
      dense
      label="Look"
      header-class="text-subtitle2"
      class="op-section"
      @update:model-value="(v) => setOpen('Look', v)"
    >
      <div class="column q-pa-sm" style="gap: 8px">
        <q-select
          :model-value="prefs.lineWeight"
          :options="['thin', 'medium', 'thick']"
          dense
          outlined
          label="Line weight"
          @update:model-value="(v: PrintPrefs['lineWeight']) => set('lineWeight', v)"
        />
        <q-toggle
          :model-value="prefs.outline"
          dense
          label="Pictures as outlines only"
          @update:model-value="(v: boolean) => set('outline', v)"
        />
      </div>
    </q-expansion-item>

    <div class="text-caption text-grey-7">
      Print at 100% scale (no "fit to page"); check the scale square with a ruler. To save a PDF,
      pick "Save as PDF" in the print dialog.
    </div>
  </div>
</template>

<script setup lang="ts">
import { isLibraryItem } from '@/model/library-items';
import { posterDefaults } from '@/model/print/poster';
import type { PosterMark, PosterPrint } from '@/model/schema/block';
import type { RrqDoc } from '@/model/schema/project';
import QuiltColorways from '@/components/QuiltColorways.vue';
import TintPicker from '@/components/TintPicker.vue';
import { computed, watch } from 'vue';
import FieldGroup from '@/components/FieldGroup.vue';
import HelpLink from '@/components/HelpLink.vue';
import LengthInput from '@/components/LengthInput.vue';
import { useProjectSeams } from '@/composables/seams';
import { seamStep } from '@/model/seams';
import { useBlockPrintSize } from '@/composables/block-print-size';
import { generateFor } from '@/model/layout/slots';
import {
  FABRIC_STEPS,
  PAPERS,
  type PaperId,
  ROUNDINGS,
  pick,
  printPrefs,
  type PrintTarget,
  type PrintPrefs,
} from '@/model/print/prefs';
import { OVERLAY_TINT } from '@/model/targets';
import { useProjectStore } from '@/stores/project';
import { useSettingsStore } from '@/stores/settings';

const props = defineProps<{
  /** `steps`: a data quilt's Print instructions (spec 041): paper, cutting, templates, look. */
  kind: 'block' | 'quilt' | 'steps' | 'rosette';
  id: string;
  coloringId?: string | undefined;
  /** The document to print from (the block editor's read-only view of a library block). */
  doc?: RrqDoc | undefined;
}>();
const emit = defineEmits<{ target: [target: PrintTarget] }>();

const project = useProjectStore();
const printQuilt = computed(() => project.doc?.project.quilts.find((q) => q.id === props.id));
/** The quilt picture page's optional items. */
const PICTURE_ITEMS = [
  { key: 'title', label: 'Title (the quilt’s name)' },
  { key: 'projectName', label: 'Project name (in the title)' },
  { key: 'author', label: 'Author' },
  { key: 'scale', label: 'Scale (%)' },
  { key: 'finished', label: 'Finished size' },
  { key: 'trimNote', label: 'Edge trim note' },
  { key: 'notes', label: 'Notes (from Details)' },
  { key: 'scaleSquare', label: 'Scale square (1″ or 2 cm)' },
  { key: 'header', label: 'Page header' },
  { key: 'footer', label: 'Page footer' },
] as const;
/** The edge trim note only for quilts with pieces cut larger at the edge (it's printed then). */
const pictureItems = computed(() => {
  const q = project.doc?.project.quilts.find((x) => x.id === props.id);
  const trim = props.kind === 'quilt' && !!q && generateFor(q).trim;
  return PICTURE_ITEMS.filter((it) => it.key !== 'trimNote' || trim);
});
/** The quilt's reference overlay: its tint is shared with the Layout tab. */
const quiltTarget = computed(() =>
  props.kind === 'quilt'
    ? project.doc?.project.quilts.find((q) => q.id === props.id)?.target
    : undefined,
);
function setInvert(invert: boolean) {
  if (!quiltTarget.value || project.readOnly) return;
  project.change((d) => {
    const t = d.project.quilts.find((q) => q.id === props.id)?.target;
    if (t) t.invert = invert;
  });
}
function setTint(tint: string) {
  if (!quiltTarget.value || project.readOnly) return;
  project.change((d) => {
    const t = d.project.quilts.find((q) => q.id === props.id)?.target;
    if (t) t.tint = tint;
  });
}
const app = useSettingsStore();
const units = computed(() => (props.doc ?? project.doc)!.units);
const prefs = computed(() => printPrefs(app.settings.print));
const paper = computed(() => pick(PAPERS, prefs.value.paper[units.value]));

function set<K extends keyof PrintPrefs>(key: K, value: PrintPrefs[K]) {
  app.settings.print = { ...app.settings.print, [key]: value };
}
type PerUnit =
  | 'paper'
  | 'rosetteUnit'
  | 'margin'
  | 'rounding'
  | 'miterSlack'
  | 'fabricStep'
  | 'overhang'
  | 'bindingWidth';
function setUnit<K extends PerUnit>(key: K, value: PrintPrefs[K]['in']) {
  set(key, { ...prefs.value[key], [units.value]: value });
}

// "Up to the next ⅛″": rounding never makes a piece smaller than it needs to be.
const roundingOptions = computed(() =>
  ROUNDINGS[units.value].map((r) => ({
    value: r.value,
    label: r.value ? `Up to the next ${r.label}` : 'None (exact sizes)',
  })),
);
const fabricStepOptions = computed(() =>
  FABRIC_STEPS[units.value].map((f) => ({ value: f.value, label: `Up to the next ${f.label}` })),
);

const eppQuilt = computed(() => props.kind === 'quilt' && printQuilt.value?.layout.style === 'epp');
/** An FPP block's multi-page settings (spec 059), its own or the defaults; saved with it. */
const fppBlockItem = computed(() => {
  const b =
    props.kind === 'block'
      ? (props.doc ?? project.doc)?.project.blocks.find((x) => x.id === props.id)
      : undefined;
  return b?.kind === 'seam' && b.fpp ? b : undefined;
});
const poster = computed<PosterPrint>(
  () => fppBlockItem.value?.fpp?.poster ?? posterDefaults(units.value),
);
/** Saved with the block: one of the open project's own, not read-only. */
const canSetPoster = computed(() => {
  const b = project.doc?.project.blocks.find((x) => x.id === props.id);
  return !!fppBlockItem.value && !project.readOnly && b?.kind === 'seam' && !isLibraryItem(b);
});
function setPoster(patch: Partial<PosterPrint>) {
  if (!canSetPoster.value) return;
  const id = props.id;
  project.change((d) => {
    const b = d.project.blocks.find((x) => x.id === id);
    if (b?.kind !== 'seam' || !b.fpp) return;
    b.fpp.poster = { ...(b.fpp.poster ?? posterDefaults(d.units)), ...patch };
  });
}
/** An FPP block (spec 056): a title page, as a quilt's, in place of the block page. */
const fppBlock = computed(() => {
  const b =
    props.kind === 'block'
      ? (props.doc ?? project.doc)?.project.blocks.find((x) => x.id === props.id)
      : undefined;
  return b?.kind === 'seam' && !!b.fpp;
});
const { seams, canSet: canSetSeam, set: setSeam } = useProjectSeams();
const seamKind = computed(() => (props.kind === 'rosette' || eppQuilt.value ? 'epp' : 'piecing'));
const sectionOptions = computed(() =>
  fppBlock.value
    ? [
        { value: 'picture', label: 'Title page' },
        { value: 'yardage', label: 'Yardage estimate' },
        { value: 'assembly', label: 'Assembly map (sections and how they join)' },
        { value: 'templates', label: 'Templates (one per section)' },
      ]
    : eppQuilt.value
      ? [
          { value: 'picture', label: 'Quilt picture' },
          { value: 'yardage', label: 'Yardage estimate' },
          { value: 'paper', label: 'Paper templates (finished size)' },
          { value: 'fabric', label: 'Fabric templates (with the quilt’s seam allowance)' },
        ]
      : props.kind === 'rosette'
        ? [
            { value: 'picture', label: 'Rosette sheet' },
            { value: 'paper', label: 'Paper templates (finished size)' },
            { value: 'fabric', label: 'Fabric templates (with seam allowance)' },
          ]
        : props.kind === 'block'
          ? [
              { value: 'picture', label: 'Block page (picture, fabric, credits)' },
              { value: 'rotary', label: 'Rotary cutting chart' },
              { value: 'templates', label: 'Templates' },
            ]
          : [
              { value: 'picture', label: 'Quilt picture' },
              { value: 'blocks', label: 'Block pages (picture, fabric, credits)' },
              { value: 'yardage', label: 'Yardage estimate' },
              { value: 'rotary', label: 'Rotary cutting chart' },
              { value: 'templates', label: 'Templates (blocks and quilt pieces)' },
            ],
);
const sections = computed<string[]>(() =>
  fppBlock.value
    ? prefs.value.fppSections
    : eppQuilt.value
      ? prefs.value.eppQuiltSections
      : props.kind === 'rosette'
        ? prefs.value.rosetteSections
        : props.kind === 'block'
          ? prefs.value.blockSections
          : prefs.value.quiltSections,
);
const setSections = (v: string[]) =>
  fppBlock.value
    ? set('fppSections', v as PrintPrefs['fppSections'])
    : eppQuilt.value
      ? set('eppQuiltSections', v as PrintPrefs['eppQuiltSections'])
      : props.kind === 'rosette'
        ? set('rosetteSections', v as PrintPrefs['rosetteSections'])
        : props.kind === 'block'
          ? set('blockSections', v as PrintPrefs['blockSections'])
          : set('quiltSections', v as PrintPrefs['quiltSections']);

// Block size: its own, as used in a quilt (counts from that quilt), or custom. Blocks only: the
// steps printout may come from a project that isn't open.
const { block, sizeOptions, sizeSource, custom, fromQuilt } = useBlockPrintSize(
  () => props.id,
  () => props.kind === 'block',
  () => props.doc ?? project.doc,
);

const LABELS = [
  { key: 'letter', label: 'Letter' },
  { key: 'counts', label: 'Cut counts' },
  { key: 'size', label: 'Finished size' },
  { key: 'color', label: 'Color key' },
] as const;

// What the preview prints (sent up whenever it changes).
const target = computed<PrintTarget>(() => {
  if (props.kind !== 'block') return {};
  if (fromQuilt.value) return { quilt: fromQuilt.value.quilt.id };
  const size = sizeSource.value === 'custom' ? custom.value : block.value!.size;
  return { size: [size[0], size[1]], coloring: props.coloringId };
});
watch(target, (t) => emit('target', t), { immediate: true, deep: true });

// Open/closed sections are remembered app-wide (spec 007 BlockInspector does the same).
const open = (label: string) => !app.settings.collapsedSections.includes(`print:${label}`);
function setOpen(label: string, value: boolean) {
  const key = `print:${label}`;
  const rest = app.settings.collapsedSections.filter((l) => l !== key);
  app.settings.collapsedSections = value ? rest : [...rest, key];
}
</script>

<style scoped>
.label-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 4px 8px;
}
.op-section {
  border: 1px solid rgba(128, 128, 128, 0.35);
  border-radius: 8px;
  overflow: hidden;
}
</style>
