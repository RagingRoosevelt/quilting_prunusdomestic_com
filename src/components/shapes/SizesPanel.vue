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
    <div class="row wrap" style="gap: 6px">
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
const props = defineProps<{ block: number | null; size: number; units: string }>();
const emit = defineEmits<{ 'update:block': [v: number]; 'update:size': [v: number] }>();
const cm = props.units === 'cm';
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
