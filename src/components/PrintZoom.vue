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
    >
      <q-badge floating color="primary" :label="`${editor.posterStep}°`" style="font-size: 9px" />
      <q-tooltip anchor="center right" self="center left"
        >Rotate: tap a template on a page map to turn it {{ editor.posterStep }}° (Shift: back).
        Press again for {{ editor.posterStep === 15 ? 45 : 15 }}° steps.</q-tooltip
      >
    </q-btn>
  </template>
</template>

<script setup lang="ts">
// Print preview zoom buttons for the editor tool rail (the preview itself handles wheel + pinch).
import { useEditorStore } from '@/stores/editor';

const editor = useEditorStore();
/** Rotate: picked, then each press switches 15° ↔ 45° steps. */
function rotate() {
  if (editor.posterTool === 'rotate') editor.posterStep = editor.posterStep === 15 ? 45 : 15;
  else editor.posterTool = 'rotate';
}
</script>
