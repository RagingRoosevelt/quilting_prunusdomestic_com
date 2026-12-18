<template>
  <q-btn flat dense icon="add" aria-label="Zoom in" @click="editor.zoomPrint(1.25)">
    <q-tooltip anchor="center right" self="center left">Zoom in (Ctrl+wheel, pinch)</q-tooltip>
  </q-btn>
  <q-btn flat dense no-caps class="text-caption" aria-label="Fit" @click="editor.printZoom = null">
    {{ Math.round(editor.printScale * 100) }}%
    <q-tooltip anchor="center right" self="center left">Fit to width (100% = true size)</q-tooltip>
  </q-btn>
  <q-btn flat dense icon="remove" aria-label="Zoom out" @click="editor.zoomPrint(0.8)">
    <q-tooltip anchor="center right" self="center left">Zoom out</q-tooltip>
  </q-btn>
  <template v-if="editor.posterInView">
    <q-btn
      flat
      dense
      icon="open_with"
      aria-label="Move templates"
      :color="editor.posterTool === 'move' ? 'primary' : undefined"
      :class="{ 'bg-blue-1': editor.posterTool === 'move' }"
      @click="editor.posterTool = 'move'"
    >
      <q-tooltip anchor="center right" self="center left"
        >Move: drag a template on a page map (arrows nudge it)</q-tooltip
      >
    </q-btn>
    <q-btn
      flat
      dense
      icon="rotate_right"
      aria-label="Rotate templates"
      :color="editor.posterTool === 'rotate' ? 'primary' : undefined"
      :class="{ 'bg-blue-1': editor.posterTool === 'rotate' }"
      @click="rotate"
      @contextmenu.prevent="rotateBack"
    >
      <q-badge floating color="primary" :label="`${editor.posterStep}°`" style="font-size: 9px" />
      <q-tooltip anchor="center right" self="center left"
        >Rotate: tap a template on a page map to turn it {{ editor.posterStep }}° (Shift: back).
        Press again for {{ nextStep() }}° steps (right click: back).</q-tooltip
      >
    </q-btn>
  </template>
</template>

<script setup lang="ts">
// Print preview zoom buttons for the editor tool rail (the preview itself handles wheel + pinch).
import { useEditorStore } from '@/stores/editor';

const editor = useEditorStore();
/** Rotate's steps, in turn as it's pressed again. */
const STEPS = [5, 10, 15, 45, 90];
const nextStep = () => STEPS[(STEPS.indexOf(editor.posterStep) + 1) % STEPS.length]!;
/** Right click: the step before (90, 45, 15…), Rotate picked. */
function rotateBack() {
  editor.posterStep = STEPS[(STEPS.indexOf(editor.posterStep) + STEPS.length - 1) % STEPS.length]!;
  editor.posterTool = 'rotate';
}
/** Rotate: picked, then each press goes to the next step. */
function rotate() {
  if (editor.posterTool === 'rotate') editor.posterStep = nextStep();
  else editor.posterTool = 'rotate';
}
</script>
