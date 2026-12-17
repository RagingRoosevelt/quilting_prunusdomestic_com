<template>
  <!-- A color's spectrum and its value as text (RGB, HSV or hex), both live; the text takes any typed color. -->
  <!-- no-wrap: in a wrapping column the browser sizes QColor too short and clips its hue slider. -->
  <div class="column no-wrap" style="gap: 6px">
    <q-color
      :model-value="live"
      no-header
      no-footer
      default-view="spectrum"
      format-model="hex"
      class="fields-color"
      @update:model-value="onDrag"
      @change="(v: string | null) => v && emit('update:modelValue', v)"
    />
    <q-tabs v-model="tab" dense no-caps align="left">
      <q-tab name="rgb" label="RGB" />
      <q-tab name="hsv" label="HSV" />
      <q-tab name="hex" label="Hex" />
    </q-tabs>
    <q-input
      :model-value="draft ?? text"
      dense
      outlined
      :aria-label="`Color as ${tab.toUpperCase()}`"
      :error="bad"
      error-message="Not a color the browser knows"
      hide-bottom-space
      @update:model-value="(v) => (draft = String(v ?? ''))"
      @keydown.enter.prevent="commit"
      @blur="commit"
      @paste="onPaste"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { fromHex, parseColorText, toHex, toHsv } from '@/editor/color';

const props = defineProps<{ modelValue: string }>();
/** update:modelValue: a chosen color (drag released, text entered); live: every drag step. */
const emit = defineEmits<{ 'update:modelValue': [hex: string]; live: [hex: string] }>();

const live = ref(props.modelValue);
watch(
  () => props.modelValue,
  (v) => (live.value = v),
);
const tab = ref<'rgb' | 'hsv' | 'hex'>('rgb');
const text = computed(() => {
  const c = fromHex(live.value) ?? [0, 0, 0];
  if (tab.value === 'hex') return toHex(c);
  if (tab.value === 'hsv') {
    const [h, s, v] = toHsv(c);
    return `hsv(${h}, ${s}%, ${v}%)`;
  }
  return `rgb(${c.join(', ')})`;
});
/** What's being typed, until Enter or leaving the field. */
const draft = ref<string | null>(null);
const bad = ref(false);
watch(tab, () => {
  draft.value = null;
  bad.value = false;
});

function onDrag(v: string | null) {
  if (!v) return;
  live.value = v;
  draft.value = null;
  emit('live', v);
}
function commit() {
  if (draft.value === null) return;
  const c = parseColorText(draft.value);
  bad.value = !c;
  if (!c) return;
  draft.value = null;
  live.value = toHex(c);
  emit('live', live.value);
  emit('update:modelValue', live.value);
}
function onPaste(e: ClipboardEvent) {
  const t = e.clipboardData?.getData('text');
  if (!t) return;
  e.preventDefault();
  draft.value = t;
  commit();
}
</script>

<style scoped>
/* The spectrum's marker as a whole-pixel ring centered on the picked point (Quasar's 1.5px
   shadows smear unevenly at some zoom levels). */
.fields-color :deep(.q-color-picker__spectrum-circle) {
  width: 14px;
  height: 14px;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.5),
    inset 0 0 0 1px rgba(0, 0, 0, 0.3);
  transform: translate(-50%, -50%);
}
</style>
