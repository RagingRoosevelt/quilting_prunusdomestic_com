<template>
  <!-- A color swatch that opens our color picker (spectrum plus RGB / HSV / hex text; not the browser's). -->
  <button
    type="button"
    class="tint"
    :style="{ background: modelValue }"
    :disabled="disable"
    :aria-label="label ?? 'Overlay tint'"
    :title="title ?? 'Overlay tint (shared by Layout and print)'"
  >
    <q-menu v-if="!disable" anchor="bottom left" self="top left">
      <ColorFields
        :model-value="modelValue"
        class="q-pa-sm"
        style="width: 256px"
        @update:model-value="(v) => emit('update:modelValue', v)"
      />
    </q-menu>
  </button>
</template>

<script setup lang="ts">
import ColorFields from './ColorFields.vue';

defineProps<{
  modelValue: string;
  disable?: boolean;
  label?: string;
  title?: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [tint: string] }>();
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
