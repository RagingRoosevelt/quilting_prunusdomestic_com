<template>
  <q-dialog v-model="open" @show="nameInput?.select()">
    <q-card style="width: 340px; max-width: 95vw">
      <DialogClose />
      <q-card-section class="column no-wrap" style="gap: 8px">
        <div class="text-h6">{{ title }}</div>
        <q-btn-toggle
          v-if="multi && adding"
          v-model="mode"
          dense
          no-caps
          unelevated
          toggle-color="primary"
          :options="[
            { value: 'one', label: 'One color' },
            { value: 'gradient', label: 'From a gradient' },
          ]"
        />
        <template v-if="mode === 'gradient' && multi && adding">
          <q-input v-model="name" dense label="Name (numbered)" placeholder="Hex values" />
          <div class="row items-center no-wrap" style="gap: 8px">
            <span class="text-caption">Stops</span>
            <q-select
              :model-value="stops.length"
              :options="[2, 3, 4, 5, 6]"
              dense
              options-dense
              style="min-width: 56px"
              @update:model-value="setStopCount"
            />
            <button
              v-for="(s, i) in stops"
              :key="i"
              type="button"
              class="stop"
              :class="{ on: i === stopAt }"
              :style="{ background: s }"
              :aria-label="`Stop ${i + 1}: edit below`"
              :aria-pressed="i === stopAt"
              @click="stopAt = i"
            />
          </div>
          <div ref="bar" class="bar" :style="{ background: barCss }">
            <div
              v-for="(t, i) in picks"
              :key="i"
              class="dot"
              :style="{ left: `${t * 100}%`, background: toHex(at(t)) }"
              role="slider"
              tabindex="0"
              :aria-label="`Color ${i + 1}`"
              :aria-valuenow="Math.round(t * 100)"
              aria-valuemin="0"
              aria-valuemax="100"
              @pointerdown="(e) => dragStart(e, i)"
              @pointermove="(e) => dragMove(e, i)"
              @pointerup="dragging = -1"
              @keydown.left.prevent="nudge(i, -0.01)"
              @keydown.right.prevent="nudge(i, 0.01)"
            />
          </div>
          <div class="row items-center no-wrap" style="gap: 10px">
            <span class="text-caption" style="flex: none">Colors: {{ picks.length }}</span>
            <q-slider
              :model-value="picks.length"
              :min="2"
              :max="16"
              class="col"
              @update:model-value="(v) => setPickCount(v ?? 2)"
            />
          </div>
          <div class="row" style="gap: 4px">
            <div
              v-for="(t, i) in picks"
              :key="i"
              class="chip"
              :style="{ background: toHex(at(t)) }"
              :title="toHex(at(t))"
            />
          </div>
          <div class="text-caption">Stop {{ stopAt + 1 }}</div>
        </template>
        <template v-else>
          <div class="swatch" :style="{ background: hex }" />
          <q-input ref="nameInput" v-model="name" dense label="Name" />
        </template>
        <q-tabs v-model="tab" dense no-caps align="left">
          <q-tab name="picker" label="Picker" />
          <q-tab name="rgb" label="RGB" />
        </q-tabs>
        <!-- no-wrap above: in a wrapping column Firefox sizes QColor too short and clips the hue slider. -->
        <q-color
          v-if="tab === 'picker'"
          :model-value="hex"
          no-header-tabs
          no-footer
          default-view="spectrum"
          format-model="hex"
          @update:model-value="(v) => setHex(String(v ?? ''))"
        />
        <div v-else class="column" style="gap: 6px">
          <q-input
            :model-value="hex"
            dense
            label="Hex"
            @update:model-value="(v) => setHex(String(v ?? ''))"
          />
          <!-- One row per channel: a number (0–255) and a slider for the same value. -->
          <div
            v-for="(c, i) in ['R', 'G', 'B']"
            :key="c"
            class="row items-center no-wrap"
            style="gap: 10px"
          >
            <q-input
              :key="`${c}${clampTick}`"
              :model-value="editRgb[i]"
              dense
              type="number"
              :min="0"
              :max="255"
              :label="c"
              style="width: 72px; flex: none"
              @update:model-value="(v) => setChannel(i, Number(v))"
            />
            <q-slider
              :model-value="editRgb[i]!"
              :min="0"
              :max="255"
              class="col"
              @update:model-value="(v) => setChannel(i, v ?? 0)"
            />
          </div>
        </div>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps label="Cancel" @click="open = false" />
        <q-btn
          unelevated
          no-caps
          color="primary"
          :label="mode === 'gradient' && multi && adding ? `Add ${picks.length} colors` : okLabel"
          @click="ok"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import DialogClose from './DialogClose.vue';
import type { QInput } from 'quasar';
import { computed, ref } from 'vue';
import { fromHex, parseCssColor, toHex, type RGB } from '@/editor/color';

/** `multi`: adding may also pick several colors off a gradient (emitted together as `doneMany`). */
defineProps<{ multi?: boolean }>();
const emit = defineEmits<{
  done: [color: { name: string; rgb: RGB }];
  doneMany: [colors: { name: string; rgb: RGB }[]];
}>();
const adding = ref(true);
const mode = ref<'one' | 'gradient'>('one');

// --- Gradient: stops spread evenly; picks are places along it (0…1), dragged or nudged. ---
const stops = ref<string[]>(['#1e3a8a', '#f59e0b']);
const picks = ref<number[]>(even(5));
const bar = ref<HTMLElement>();
const dragging = ref(-1);
function even(n: number) {
  return Array.from({ length: n }, (_, i) => i / (n - 1));
}
const barCss = computed(() => `linear-gradient(to right, ${stops.value.join(', ')})`);
/** The gradient's color at `t` (straight lines between neighbouring stops, in RGB). */
function at(t: number): RGB {
  const cs = stops.value.map((s) => fromHex(s) ?? ([0, 0, 0] as RGB));
  const x = Math.max(0, Math.min(1, t)) * (cs.length - 1);
  const i = Math.min(cs.length - 2, Math.floor(x));
  const f = x - i;
  return cs[i]!.map((v, k) => Math.round(v + (cs[i + 1]![k]! - v) * f)) as RGB;
}
function setStopCount(n: number) {
  // New stops take the gradient's color where they fall, so it looks the same until changed.
  if (n !== stops.value.length)
    stops.value = Array.from({ length: n }, (_, i) => toHex(at(i / (n - 1))));
}
function setPickCount(n: number) {
  if (n !== picks.value.length) picks.value = even(n);
}
function place(e: PointerEvent, i: number) {
  const r = bar.value?.getBoundingClientRect();
  if (!r) return;
  picks.value[i] = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
}
function dragStart(e: PointerEvent, i: number) {
  dragging.value = i;
  (e.target as HTMLElement).setPointerCapture(e.pointerId);
}
function dragMove(e: PointerEvent, i: number) {
  if (dragging.value === i) place(e, i);
}
function nudge(i: number, d: number) {
  picks.value[i] = Math.max(0, Math.min(1, picks.value[i]! + d));
}
const open = ref(false);
const tab = ref<'picker' | 'hsl'>('picker');
const name = ref('');
const rgb = ref<RGB>([200, 40, 44]);
const title = ref('Add a color');
const okLabel = ref('Add');
/** Opening the editor focuses and selects the name, ready to retype. */
const nameInput = ref<QInput>();

/** What the Picker and RGB tabs edit: the color, or the picked gradient stop. */
const gradient = computed(() => mode.value === 'gradient' && adding.value);
const stopAt = ref(0);
const editRgb = computed<RGB>({
  get: () => (gradient.value ? (fromHex(stops.value[stopAt.value] ?? '') ?? [0, 0, 0]) : rgb.value),
  set: (c) => {
    if (gradient.value) stops.value[stopAt.value] = toHex(c);
    else rgb.value = c;
  },
});
const hex = computed(() => toHex(editRgb.value));

function setHex(v: string) {
  // Any CSS color: hex, rgb(), hsl() or a name.
  const c = parseCssColor(v);
  if (c) editRgb.value = c;
}
/** Bumped when a typed value had to be clamped, so its input shows the clamped value. */
const clampTick = ref(0);
function setChannel(i: number, v: number) {
  const next = [...editRgb.value] as RGB;
  next[i] = Math.max(0, Math.min(255, Math.round(v || 0)));
  if (next[i] !== v) clampTick.value++;
  editRgb.value = next;
}
function ok() {
  open.value = false;
  if (mode.value === 'gradient' && adding.value) {
    const base = name.value.trim();
    emit(
      'doneMany',
      picks.value.map((t, i) => {
        const c = at(t);
        return { name: base ? `${base} ${i + 1}` : toHex(c), rgb: c };
      }),
    );
    return;
  }
  // A plain copy: a reactive array in the project would break the draft (IndexedDB can't clone it).
  emit('done', { name: name.value.trim() || hex.value, rgb: [...rgb.value] as RGB });
}

/** Open for adding (no args) or editing an existing color. */
function show(initial?: { name: string; rgb: RGB }) {
  name.value = initial?.name ?? '';
  rgb.value = initial ? [...initial.rgb] : [200, 40, 44];
  title.value = initial ? 'Edit color' : 'Add a color';
  okLabel.value = initial ? 'Save' : 'Add';
  adding.value = !initial;
  if (initial) mode.value = 'one';
  open.value = true;
}
defineExpose({ show });
</script>

<style scoped>
.bar {
  position: relative;
  height: 28px;
  border-radius: 6px;
  border: 1px solid rgba(0, 0, 0, 0.2);
  margin: 0 9px;
}
.dot {
  position: absolute;
  top: 50%;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6);
  transform: translate(-50%, -50%);
  cursor: ew-resize;
  touch-action: none;
}
.stop {
  width: 28px;
  height: 22px;
  padding: 0;
  border: 1px solid rgba(0, 0, 0, 0.3);
  border-radius: 4px;
  cursor: pointer;
}
.stop.on {
  outline: 2px solid var(--q-primary);
  outline-offset: 2px;
}
.chip {
  width: 26px;
  height: 26px;
  border-radius: 4px;
  border: 1px solid rgba(0, 0, 0, 0.2);
}
.swatch {
  height: 40px;
  border-radius: 6px;
  border: 1px solid rgba(0, 0, 0, 0.2);
}
</style>
