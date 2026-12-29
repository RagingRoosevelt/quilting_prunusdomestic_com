<template>
  <!-- Block size and shape size, picked separately (owner, 2026-12-18: "one doesn't inform the
       other"). Shape sizes by use, from Design D's wizard. -->
  <div class="column" style="gap: 10px">
    <q-input
      v-if="block !== null"
      :model-value="block"
      type="number"
      dense
      outlined
      :step="cm ? 0.5 : 0.25"
      min="0.5"
      label="Block size"
      :suffix="units"
      debounce="300"
      @update:model-value="(v) => setBlock(Number(v))"
    />
    <div v-else class="text-caption text-grey-7">This layout has no block size.</div>
    <div class="text-caption">Quilt shape size (across)</div>
    <!-- Tree skirts: sized by the tree (owner, 2026-12-29), 3.5 in per foot of tree plus 17 in. -->
    <template v-if="tree != null">
      <div class="text-caption">
        Tree height: {{ treeText }} · a {{ skirt }}{{ cm ? ' cm' : '″' }} skirt
      </div>
      <q-slider
        :model-value="tree"
        :min="heights.min"
        :max="heights.max"
        :step="heights.step"
        :markers="heights.markers"
        dense
        aria-label="Tree height"
        @update:model-value="(v) => v != null && emit('update:tree', v)"
      />
    </template>
    <div v-else class="row wrap" style="gap: 6px">
      <q-chip
        v-for="p in presets"
        :key="p.label"
        clickable
        dense
        :outline="r(size) !== p.size"
        color="primary"
        :text-color="r(size) === p.size ? 'white' : 'primary'"
        @click="emit('update:size', p.size)"
      >
        {{ p.label }} · {{ p.size }}{{ cm ? ' cm' : '″' }}
      </q-chip>
    </div>
    <q-input
      :model-value="r(size)"
      type="number"
      dense
      outlined
      min="1"
      label="Shape size"
      :suffix="units"
      debounce="300"
      @update:model-value="(v) => Number(v) > 0 && emit('update:size', Number(v))"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { skirtSize, treeHeights } from '@/dev/shapes/shape';

const props = defineProps<{
  block: number | null;
  size: number;
  units: string;
  /** A tree skirt's tree height (feet, or metres in a metric project); null for other shapes. */
  tree?: number | null;
}>();
const emit = defineEmits<{
  'update:block': [v: number];
  'update:size': [v: number];
  'update:tree': [v: number];
}>();
const cm = props.units === 'cm';
const heights = treeHeights(cm ? 'cm' : 'in');
const treeText = computed(() =>
  props.tree == null ? '' : `${cm ? props.tree.toFixed(1) : r(props.tree)} ${heights.unit}`,
);
const skirt = computed(() => (props.tree == null ? 0 : skirtSize(props.tree, cm ? 'cm' : 'in')));
const r = (v: number) => Math.round(v * 10) / 10;
const presets = [
  { label: 'Mug rug', size: cm ? 20 : 8 },
  { label: 'Table topper', size: cm ? 90 : 36 },
  { label: 'Baby', size: cm ? 100 : 40 },
  { label: 'Throw', size: cm ? 150 : 60 },
  { label: 'Round tablecloth', size: cm ? 180 : 70 },
];
function setBlock(v: number) {
  if (v > 0) emit('update:block', v);
}
</script>
