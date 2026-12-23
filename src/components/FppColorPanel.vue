<template>
  <!-- An FPP block's Color tab panel (spec 056): colors picked from the reference picture, as chips
       that pick the paint for the block editor's color tools (the palette tray below has the rest);
       filling every patch from the picture (`part` picture, shown above the palette); else the view
       settings and color areas for fabric. -->
  <div v-if="part === 'picture'" class="column q-pb-md" style="gap: 10px">
    <template v-if="!readonly">
      <div>
        <q-btn
          dense
          outline
          no-caps
          label="Pick colors from the picture"
          :disable="!fpp.mapping.value"
          @click="pickFromPicture"
        />
      </div>
      <label class="row items-center no-wrap" style="gap: 8px">
        <span class="text-caption">Colors to pick</span>
        <q-slider
          :model-value="kLive ?? prefs.colours.k"
          :min="2"
          :max="16"
          dense
          class="col"
          @update:model-value="(v) => (kLive = v)"
          @change="
            (v) => {
              fpp.setPrefs('colours', { ...prefs.colours, k: v });
              kLive = null;
            }
          "
        />
        <span class="text-caption">{{ kLive ?? prefs.colours.k }}</span>
      </label>
    </template>
    <div v-if="chips.length" class="palette">
      <span
        v-for="c in chips"
        :key="c.id"
        class="cchip"
        :class="{ on: editor.color === c.id }"
        @mouseenter="editor.spotPaints = [c.id]"
        @mouseleave="editor.spotPaints = []"
      >
        <button
          v-if="!readonly"
          class="cedit"
          :title="`Edit ${c.hex}`"
          :aria-label="`Edit ${c.hex}`"
          @click="edit(c.id)"
        >
          <span class="dot" :style="{ background: c.hex }" />
        </button>
        <button class="cpick" :title="`Paint with ${c.hex}`" @click="editor.useColor(c.id)">
          <span v-if="readonly" class="dot" :style="{ background: c.hex }" />
          <span class="ctext">
            <span>{{ c.hex }}</span>
            <span class="ccount">{{ c.count }} patch{{ c.count === 1 ? '' : 'es' }}</span>
          </span>
        </button>
        <button
          v-if="!readonly"
          class="cx"
          :aria-label="`Remove ${c.hex}`"
          :title="c.count ? `Remove ${c.hex} (its ${c.count} patches lose it)` : `Remove ${c.hex}`"
          @click="emit('remove', c.id)"
        >
          ×
        </button>
      </span>
    </div>
    <template v-if="!readonly">
      <div>
        <q-btn
          dense
          outline
          no-caps
          label="Fill every patch from the picture"
          :disable="!fpp.mapping.value"
          @click="fillFromPicture"
        />
      </div>
      <div v-if="!fpp.reference.value" class="text-caption text-grey-7">
        Add a picture in the Draw tab’s Picture step to pick colors from it.
      </div>
    </template>
    <ColorEditor ref="colorDialog" @done="saveColor" />
  </div>
  <div v-else class="column" style="gap: 10px">
    <q-toggle
      :model-value="prefs.colours.labels"
      dense
      label="Section labels"
      @update:model-value="(v) => fpp.setPrefs('colours', { ...prefs.colours, labels: v })"
    />
    <label class="row items-center no-wrap" style="gap: 8px">
      <span class="text-caption">Patch color opacity</span>
      <q-slider
        :model-value="Math.round(prefs.view.patchOpacity * 100)"
        :min="0"
        :max="100"
        dense
        class="col"
        @update:model-value="
          (v) => fpp.setPrefs('view', { ...prefs.view, patchOpacity: (v ?? 100) / 100 })
        "
      />
    </label>
    <label v-if="fpp.reference.value" class="row items-center no-wrap" style="gap: 8px">
      <span class="text-caption">Picture opacity</span>
      <q-slider
        :model-value="Math.round(prefs.view.pictureOpacity * 100)"
        :min="0"
        :max="100"
        dense
        class="col"
        @update:model-value="
          (v) => fpp.setPrefs('view', { ...prefs.view, pictureOpacity: (v ?? 50) / 100 })
        "
      />
    </label>
    <div class="status q-pa-sm">
      <div>{{ coloured }} of {{ fpp.patches.value.length }} patches colored.</div>
      <div v-for="a in areas" :key="a.id" class="row items-center" style="gap: 6px">
        <span class="dot small" :style="a.style" />
        {{ a.count }} patch{{ a.count === 1 ? '' : 'es' }}, {{ a.area.toFixed(1) }} sq {{ units }}
      </div>
      <div v-if="areas.length" class="text-caption text-grey-7">
        Areas are finished size, before seam allowances.
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, type StyleValue } from 'vue';
import { useSearchItems } from '@/composables/search';
import ColorEditor from '@/components/ColorEditor.vue';
import { useProjectStore } from '@/stores/project';
import type { RGB } from '@/editor/color';
import type { Fpp } from '@/composables/fpp';
import { useEditorStore } from '@/stores/editor';
import type { RrqDoc } from '@/model/schema/project';
import type { SeamBlock } from '@/model/schema/block';
import { hexOf, mainColours, meanColour, nearest, type Rgb } from '@/model/fpp/colours';
import { area } from '@/model/fpp/sew';
import { swatchStyle } from '@/render/fabric-images';

const props = defineProps<{
  fpp: Fpp;
  doc: RrqDoc;
  block: SeamBlock;
  coloringId: string | undefined;
  readonly: boolean;
  units: string;
  /** `picture`: the colors from the picture (a section above the palette); else the rest. */
  part?: 'picture';
}>();
const emit = defineEmits<{
  /** New colors for the block's chips (`replace`: instead of the ones there). */
  add: [rgbs: Rgb[], replace: boolean];
  /** Patch id → chip color id, one undo step. */
  fill: [fills: Record<string, string>];
  remove: [colorId: string];
}>();
// Search (spec 067, owner 2026-12-23): the picture's color actions, while this part is shown.
useSearchItems(() =>
  props.part === 'picture' && !props.readonly && props.fpp.mapping.value
    ? [
        {
          kind: 'action' as const,
          label: 'Pick colors from the picture',
          icon: 'colorize',
          run: pickFromPicture,
        },
        {
          kind: 'action' as const,
          label: 'Fill every patch from the picture',
          icon: 'format_color_fill',
          run: fillFromPicture,
        },
      ]
    : [],
);
const editor = useEditorStore();
const project = useProjectStore();
/** A chip's color, edited in place (the dot): every patch painted with it follows. */
const colorDialog = ref<InstanceType<typeof ColorEditor>>();
let editing: string | null = null;
function edit(id: string) {
  const c = props.doc.project.palette.colors.find((x) => x.id === id);
  if (!c) return;
  editing = id;
  colorDialog.value?.show({ name: c.notecard.name, rgb: [...c.rgb] as RGB });
}
function saveColor({ name, rgb }: { name: string; rgb: RGB }) {
  const id = editing;
  editing = null;
  project.change((d) => {
    const c = d.project.palette.colors.find((x) => x.id === id);
    if (!c) return;
    c.notecard.name = name;
    c.rgb = rgb;
  });
}
const prefs = computed(() => props.fpp.prefs.value);
/** Colors to pick while the slider is dragged (saved on release). */
const kLive = ref<number | null>(null);

const fills = computed(
  () => props.block.colorings.find((c) => c.id === props.coloringId)?.fills ?? {},
);
const colorOfPatch = (id: string) => {
  const f = fills.value[id];
  return f && 'color' in f ? f.color : undefined;
};
/** A patch's paint (color or fabric) and how it shows as a dot. */
const paintAt = (id: string) => {
  const f = fills.value[id];
  if (!f || 'data' in f) return undefined;
  if ('color' in f) {
    const c = props.doc.project.palette.colors.find((x) => x.id === f.color);
    return { key: f.color, style: { background: c ? hexOf(c.rgb) : '#ccc' } };
  }
  const fab = props.doc.project.palette.fabrics.find((x) => x.id === f.fabric);
  return { key: `fabric:${f.fabric}`, style: fab ? swatchStyle(fab, 64) : { background: '#ccc' } };
};
const chips = computed(() => {
  const colors = new Map(props.doc.project.palette.colors.map((c) => [c.id, c]));
  return (props.block.fpp?.palette ?? []).flatMap((id) => {
    const c = colors.get(id);
    if (!c) return [];
    const count = props.fpp.patches.value.filter((p) => colorOfPatch(p.id) === id).length;
    return [{ id, hex: hexOf(c.rgb), count }];
  });
});
const coloured = computed(() => props.fpp.patches.value.filter((p) => fills.value[p.id]).length);
const areas = computed(() => {
  const by = new Map<string, { id: string; style: StyleValue; count: number; area: number }>();
  for (const p of props.fpp.patches.value) {
    const pt = paintAt(p.id);
    if (!pt) continue;
    const e = by.get(pt.key) ?? { id: pt.key, style: pt.style, count: 0, area: 0 };
    e.count++;
    e.area += Math.abs(area(p.poly));
    by.set(pt.key, e);
  }
  return [...by.values()].sort((a, b) => b.area - a.area);
});

function pickFromPicture() {
  const w = props.fpp.work.value,
    m = props.fpp.mapping.value;
  if (!w || !m) return;
  const cs = mainColours(
    w,
    m,
    props.fpp.outline.value,
    props.fpp.size.value,
    prefs.value.colours.k,
  );
  if (cs.length) emit('add', cs, true);
}
async function fillFromPicture() {
  const w = props.fpp.work.value,
    m = props.fpp.mapping.value;
  if (!w || !m) return;
  const ready = () => {
    const colors = new Map(props.doc.project.palette.colors.map((c) => [c.id, c]));
    return { colors, ids: (props.block.fpp?.palette ?? []).filter((id) => colors.has(id)) };
  };
  // No picture colors yet: pick them, then fill with them (one press).
  if (!ready().ids.length) {
    pickFromPicture();
    await nextTick();
  }
  const { colors, ids } = ready();
  if (!ids.length) return;
  const pal = ids.map((id) => colors.get(id)!.rgb);
  const out: Record<string, string> = {};
  const big = Math.max(...props.fpp.size.value);
  for (const p of props.fpp.patches.value) {
    const c = meanColour(p.poly, w, m, big);
    if (c) out[p.id] = ids[nearest(pal, c)]!;
  }
  emit('fill', out);
}
</script>

<style scoped>
.palette {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.cchip {
  display: inline-flex;
  align-items: stretch;
  border: 1px solid rgba(0, 0, 0, 0.2);
  border-radius: 10px;
  overflow: hidden;
}
.cchip.on {
  border-color: var(--q-primary);
  box-shadow: 0 0 0 2px var(--q-primary);
}
.cchip button {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  height: 38px;
  font: 12px monospace;
}
.cpick {
  padding: 0 5px 0 4px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.cedit {
  padding: 2px 0 2px 4px;
  display: inline-flex;
  cursor: pointer;
}
.cx {
  padding: 0 6px;
  border-left: 1px solid rgba(0, 0, 0, 0.2) !important;
  font: 14px sans-serif !important;
}
.cx:hover {
  background: rgba(211, 47, 47, 0.15);
}
.dot {
  display: inline-block;
  width: 30px;
  height: 30px;
  border-radius: 6px;
  border: 1px solid rgba(0, 0, 0, 0.25);
}
.dot.small {
  width: 14px;
  height: 14px;
  border-radius: 3px;
}
.ctext {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.15;
}
.ccount {
  font: 11px sans-serif;
  opacity: 0.7;
}
.status {
  border-radius: 6px;
  font-size: 13px;
  background: rgba(0, 0, 0, 0.04);
}
</style>
