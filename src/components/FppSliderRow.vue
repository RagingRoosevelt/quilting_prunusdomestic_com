<template>
  <!-- A labelled slider with its value shown (FPP settings, spec 056). Sets on release. -->
  <label class="row items-center no-wrap" style="gap: 8px">
    <span v-if="label" class="text-caption">{{ label }}</span>
    <q-slider
      :model-value="local"
      :min="min"
      :max="max"
      dense
      class="col"
      @update:model-value="(v) => (local = v ?? value)"
      @change="(v) => emit('set', v)"
    />
    <span class="text-caption value">{{ format ? format(local) : `${local}${unit ?? ''}` }}</span>
  </label>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
const props = defineProps<{
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  format?: (v: number) => string;
}>();
const emit = defineEmits<{ set: [v: number] }>();
const local = ref(props.value);
watch(
  () => props.value,
  (v) => (local.value = v),
);
</script>

<style scoped>
.value {
  min-width: 4em;
  text-align: right;
}
</style>
