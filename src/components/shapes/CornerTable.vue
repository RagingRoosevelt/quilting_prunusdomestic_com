<template>
  <!-- An irregular polygon's sides and corners as numbers: typing one moves the next corner. -->
  <div class="tbl">
    <div class="hdr">Side</div>
    <div class="hdr">Length ({{ units }})</div>
    <div class="hdr">Corner angle</div>
    <template v-for="(r, i) in rows" :key="i">
      <div class="n">{{ i + 1 }}</div>
      <q-input
        :model-value="round(r.length)"
        type="number"
        dense
        borderless
        :step="units === 'in' ? 0.25 : 0.5"
        @change="(v: string | number) => len(i, Number(v))"
      />
      <q-input
        :model-value="round(r.angle)"
        type="number"
        dense
        borderless
        suffix="°"
        @change="(v: string | number) => ang(i, Number(v))"
      />
    </template>
  </div>
  <div class="text-caption text-grey-7 q-mt-xs">
    Side i runs from corner i to the next. A length moves the next corner along the side; an angle
    turns it about corner i.
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  regularCorners,
  setCornerAngle,
  setSideLength,
  sidesTable,
  type QuiltShape,
} from '@/dev/shapes/shape';

const props = defineProps<{ shape: QuiltShape; units: string }>();
const emit = defineEmits<{ 'update:shape': [s: QuiltShape] }>();
const corners = computed(() => props.shape.corners ?? regularCorners(props.shape.sides));
const rows = computed(() => sidesTable(corners.value, props.shape.size));
const round = (v: number) => Math.round(v * 100) / 100;
function len(i: number, v: number) {
  if (!(v > 0)) return;
  emit('update:shape', {
    ...props.shape,
    corners: setSideLength(corners.value, i, v, props.shape.size),
  });
}
function ang(i: number, v: number) {
  if (!(v > 0 && v < 360)) return;
  emit('update:shape', { ...props.shape, corners: setCornerAngle(corners.value, i, v) });
}
</script>

<style scoped>
.tbl {
  display: grid;
  grid-template-columns: 36px 1fr 1fr;
  column-gap: 8px;
  align-items: center;
}
.hdr {
  font-size: 11px;
  opacity: 0.7;
}
.n {
  text-align: center;
  opacity: 0.7;
}
</style>
