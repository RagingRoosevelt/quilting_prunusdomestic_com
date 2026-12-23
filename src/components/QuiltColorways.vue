<template>
  <!-- A quilt's colorways (palette swaps of its primary colorway), as a block's colorings: `badge` is the count on a
       card's thumbnail, its menu picks the colorway shown; `row` shows the quilt as shown, its
       colorway's name, and the badge; `panel` is the Design sidebar's section (pick, Rename, Delete,
       Save as new colorway, New colorway from palette…, also on the quilt card's menu). -->
  <q-expansion-item
    v-if="mode === 'panel'"
    default-opened
    dense
    label="Colorways"
    header-class="text-subtitle2"
  >
    <div class="column q-pb-md" style="gap: 8px">
      <div class="row" style="gap: 8px">
        <!-- Drag (or the grip's arrow keys) to reorder; Palette and Auto map colorways stay right
             after the one they follow, the primary first. -->
        <PreviewPick
          v-for="(c, i) in choices"
          :key="c.id ?? ''"
          :class="[glow(i), { dragged: from === i }]"
          :data-drag="dragList"
          :data-drag-index="i"
          :movable="canDrag && !!c.id"
          :grip-id="c.id"
          :img="thumbOf(c.id, 72)"
          :name="c.name"
          :active="shown === c.id"
          @pointerdown="c.id && onDown($event, i)"
          @touchmove="onTouchMove"
          @grip-key="(e: KeyboardEvent) => c.id && gripKey(e, c.id)"
          :badge="c.id ? undefined : 'Primary'"
          :icon="modeOf(c.id)?.icon"
          :tip="modeOf(c.id)?.tip"
          :readonly="readonly"
          :deletable="choices.length > 1"
          @pick="show(c.id)"
          @rename="rename(c.id, c.name)"
          @remove="remove(c.id, c.name)"
        />
      </div>
      <div v-if="!readonly" class="row" style="gap: 8px">
        <q-btn dense outline no-caps icon="add" label="Save as new colorway" @click="make" />
        <!-- Spec 024: the same dialog as the quilt card's menu (Palette, Auto mapping or Re-color). -->
        <q-btn
          dense
          outline
          no-caps
          icon="palette"
          label="New colorway from palette…"
          @click="startSwapColorway(swapDialog, quilt)"
        />
      </div>
      <PaletteSwapDialog ref="swapDialog" />
      <div v-if="choices.length > 1" class="text-caption text-grey-7">
        The first is the primary colorway: paint it as usual. In the others, the Colors tab maps
        each of its colors to a replacement, or, with Re-color, you paint them as the primary.
      </div>
    </div>
  </q-expansion-item>
  <div v-else-if="mode === 'row'" class="row items-center no-wrap" style="gap: 10px">
    <div class="relative-position">
      <img :src="thumbOf(shown)" alt="" class="row-thumb" />
      <ColoringCount
        :items="countItems"
        :model-value="shown"
        :thumb="(id) => thumbOf(id)"
        title="Choose colorway"
        @update:model-value="show"
      />
    </div>
    <div class="col">
      <div class="text-caption text-grey-7">{{ shown ? 'Colorway' : 'Primary colorway' }}</div>
      <div>{{ choices.find((c) => c.id === shown)?.name }}</div>
    </div>
  </div>
  <ColoringCount
    v-else
    :items="countItems"
    :model-value="shown"
    :thumb="(id) => thumbOf(id)"
    title="Choose colorway"
    @update:model-value="show"
  />
</template>

<script setup lang="ts">
import { useQuasar } from 'quasar';
import { computed, nextTick, ref } from 'vue';
import { useSearchItems } from '@/composables/search';
import { useCardDrag } from '@/composables/card-drag';
import { newId } from '@/model/ids';
import {
  addColorway,
  removeColorway,
  renameColorway,
  shownColorway,
  colorwayList,
  colorwayGap,
  moveColorway,
  type SiblingMove,
} from '@/model/colorways';
import type { Quilt } from '@/model/schema/quilt';
import { quiltThumbnail } from '@/render/thumbnail';
import { useProjectStore } from '@/stores/project';
import PaletteSwapDialog from './PaletteSwapDialog.vue';
import ColoringCount from './ColoringCount.vue';
import PreviewPick from './PreviewPick.vue';
import { useColorwaySwap } from '@/composables/colorway-swap';

const swapDialog = ref<InstanceType<typeof PaletteSwapDialog>>();
const { startSwapColorway } = useColorwaySwap();
const props = withDefaults(
  defineProps<{ quilt: Quilt; mode?: 'row' | 'badge' | 'panel'; readonly?: boolean }>(),
  { mode: 'badge', readonly: false },
);
const $q = useQuasar();
const project = useProjectStore();

/** The quilt's own colors (no id), then each colorway. */
const choices = computed(() => colorwayList(props.quilt));
const shown = computed(() => shownColorway(props.quilt)?.id);
/** A colorway's mode on its picture's corner, as rosette colorings: Palette or Auto map (a
 *  re-color is painted, as the primary: none). */
function modeOf(id: string | undefined) {
  const v = id ? props.quilt.colorways?.find((x) => x.id === id) : undefined;
  if (!v || v.recolor) return undefined;
  return v.auto
    ? { icon: 'auto_awesome', tip: 'Auto map' }
    : { icon: 'swap_horiz', tip: 'Palette' };
}
const thumbOf = (id: string | undefined, px = 112) => {
  const q: Quilt = { ...props.quilt };
  if (id) q.shownColorway = id;
  else delete q.shownColorway;
  return quiltThumbnail(project.doc!, q, px, $q.dark.isActive, true);
};

function edit(fn: (q: Quilt) => Quilt) {
  if (props.readonly) return;
  project.change((d) => {
    const i = d.project.quilts.findIndex((x) => x.id === props.quilt.id);
    if (i >= 0) d.project.quilts[i] = fn(JSON.parse(JSON.stringify(d.project.quilts[i])) as Quilt);
  });
}
const show = (id: string | undefined) =>
  edit((q) => {
    if (id) q.shownColorway = id;
    else delete q.shownColorway;
    return q;
  });
/** A new colorway: a copy of the one shown. */
const make = () => edit((q) => addColorway(q, newId(), undefined, shownColorway(q)));
// Search (spec 067, owner 2026-12-23): the Design panel's Save as new colorway, while shown.
useSearchItems(() =>
  props.mode === 'panel' && !props.readonly
    ? [{ kind: 'action' as const, label: 'Save as new colorway', icon: 'add', run: make }]
    : [],
);
function rename(id: string | undefined, name: string) {
  $q.dialog({
    title: 'Rename the colorway',
    prompt: { model: name, type: 'text' },
    cancel: true,
  }).onOk((n: string) => n.trim() && edit((q) => renameColorway(q, id, n.trim())));
}
function remove(id: string | undefined, name: string) {
  $q.dialog({
    title: 'Delete the colorway?',
    message: `“${name}” and its colors go.`,
    cancel: true,
    ok: { label: 'Delete', color: 'negative', flat: true },
  }).onOk(() => edit((q) => removeColorway(q, id, project.doc!.project.blocks)));
}
// Reordering (owner, 2026-11-26): only among the colorways that follow the same one.
const canDrag = computed(() => !props.readonly && (props.quilt.colorways?.length ?? 0) > 1);
/** This panel's cards (one name per panel: the quilt shown can change under it). */
const dragList = `colorways:${newId()}`;
const { from, onDown, onTouchMove, glow } = useCardDrag({
  list: dragList,
  enabled: () => canDrag.value,
  move: (f, gap) => {
    const id = choices.value[f]?.id;
    if (id) edit((q) => moveColorway(q, id, { gap }));
  },
  snap: (f, gap) => {
    const id = choices.value[f]?.id;
    return id ? colorwayGap(props.quilt, id, gap) : null;
  },
});
function gripKey(e: KeyboardEvent, id: string) {
  const how = (
    {
      ArrowLeft: { by: -1 },
      ArrowUp: { by: -1 },
      ArrowRight: { by: 1 },
      ArrowDown: { by: 1 },
      Home: { to: 'first' },
      End: { to: 'last' },
    } as Record<string, SiblingMove>
  )[e.key];
  if (!how) return;
  e.preventDefault();
  edit((q) => moveColorway(q, id, how));
  void nextTick(() => document.querySelector<HTMLElement>(`[data-grip="${id}"]`)?.focus());
}

/** The count on the quilt's picture: its menu shows each colorway, Primary or its mode marked. */
const countItems = computed(() =>
  choices.value.map((c) => ({ ...c, ...(c.id ? modeOf(c.id) : { badge: 'Primary' }) })),
);
</script>

<style scoped>
.row-thumb {
  display: block;
  width: 56px;
  height: 56px;
  border-radius: 4px;
}
</style>
