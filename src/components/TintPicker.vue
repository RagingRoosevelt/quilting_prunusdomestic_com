<template>
  <!-- The reference overlay's tint: a swatch that opens Quasar's color picker (not the browser's). -->
  <button
    type="button"
    class="tint"
    :style="{ background: modelValue }"
    :disabled="disable"
    :aria-label="label ?? 'Overlay tint'"
    :title="title ?? 'Overlay tint (shared by Layout and print)'"
  >
    <q-menu v-if="!disable" anchor="bottom left" self="top left">
      <q-color
        :model-value="modelValue"
        no-header-tabs
        default-view="palette"
        format-model="hex"
        :palette="PALETTE"
        style="width: 240px"
        @change="(v: string | null) => v && emit('update:modelValue', v)"
      />
      <div class="q-px-sm q-pb-sm column" style="width: 240px; gap: 4px">
        <div class="text-caption" aria-live="polite">
          {{ modelValue }} · H {{ hsv[0] }}° S {{ hsv[1] }}% V {{ hsv[2] }}%
        </div>
        <q-input
          v-model="typed"
          dense
          outlined
          label="Paste a color"
          placeholder="#1976d2, rgb(25 118 210), hsl(…), teal"
          :error="bad"
          error-message="Not a color the browser knows"
          hide-bottom-space
          @keydown.enter.prevent="usePasted"
          @paste="onPaste"
          @blur="usePasted"
        />
      </div>
    </q-menu>
  </button>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { fromHex, parseCssColor, toHex, toHsv } from '@/editor/color';

const props = defineProps<{
  modelValue: string;
  disable?: boolean;
  label?: string;
  title?: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [tint: string] }>();

/** The picked color as hue, saturation and value. */
const hsv = computed(() => toHsv(fromHex(props.modelValue) ?? [0, 0, 0]));
/** A pasted or typed color in any CSS form (hex, rgb(), hsl(), a name). */
const typed = ref('');
const bad = ref(false);
function onPaste(e: ClipboardEvent) {
  const t = e.clipboardData?.getData('text');
  if (!t) return;
  e.preventDefault();
  typed.value = t;
  usePasted();
}
function usePasted() {
  if (!typed.value.trim()) return void (bad.value = false);
  const c = parseCssColor(typed.value);
  bad.value = !c;
  if (!c) return;
  emit('update:modelValue', toHex(c));
  typed.value = '';
}

/** Colors that read well over quilts; any other from the picker's Spectrum tab. */
const PALETTE = [
  '#1976d2',
  '#d32f2f',
  '#2e7d32',
  '#f57c00',
  '#7b1fa2',
  '#00838f',
  '#c2185b',
  '#5d4037',
  '#212121',
  '#757575',
];
</script>

<style scoped>
.tint {
  width: 48px;
  height: 24px;
  padding: 0;
  border: 1px solid rgba(128, 128, 128, 0.5);
  border-radius: 4px;
  cursor: pointer;
}
.tint:disabled {
  cursor: default;
}
</style>
