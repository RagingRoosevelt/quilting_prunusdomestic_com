<template>
  <!-- An irregular polygon quilt shape's sides and corners as numbers (spec 055): typing one moves
       the next corner. A change that would cross the outline over itself isn't taken. -->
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
        :disable="readonly"
        :aria-label="`Side ${i + 1} length`"
        @change="(v: string | number) => len(i, Number(v))"
      />
      <q-input
        :model-value="round(r.angle)"
        type="number"
        dense
        borderless
        suffix="°"
        :disable="readonly"
        :aria-label="`Corner ${i + 1} angle`"
        @change="(v: string | number) => ang(i, Number(v))"
      />
    </template>
  </div>
  <div v-if="problem" class="text-caption text-negative q-mt-xs">
    That change wasn't made: the outline {{ problem }}.
  </div>
  <div class="text-caption text-grey-7 q-mt-xs">
    Side i runs from corner i to the next. A length moves the next corner along the side; an angle
    turns it about corner i.
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Pt } from '@/model/geometry/path';
import type { QuiltShape } from '@/model/schema/quilt';
import {
  cornersProblem,
  regularCorners,
  setCornerAngle,
  setSideLength,
  sidesTable,
} from '@/model/shape/shape';

const props = defineProps<{ shape: QuiltShape; units: string; readonly?: boolean }>();
const emit = defineEmits<{ 'update:shape': [s: QuiltShape] }>();
const corners = computed(
  () => props.shape.corners?.map((p): Pt => [p[0], p[1]]) ?? regularCorners(props.shape.sides ?? 6),
);
const rows = computed(() => sidesTable(corners.value, props.shape.size));
const round = (v: number) => Math.round(v * 100) / 100;
const problem = ref<string | null>(null);
function use(next: Pt[]) {
  problem.value = cornersProblem(next);
  if (!problem.value) emit('update:shape', { ...props.shape, corners: next });
}
function len(i: number, v: number) {
  if (v > 0) use(setSideLength(corners.value, i, v, props.shape.size));
}
function ang(i: number, v: number) {
  if (v > 0 && v < 360) use(setCornerAngle(corners.value, i, v));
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
