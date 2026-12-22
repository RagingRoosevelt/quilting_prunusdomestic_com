<template>
  <q-btn
    flat
    round
    dense
    icon="text_fields"
    aria-label="Tool names"
    :class="on ? 'text-primary' : 'text-grey-5'"
    :aria-pressed="on"
    @click="settings.settings.toolLabels = !on"
  >
    <q-tooltip>{{ on ? 'Hide the tool names' : 'Show the tool names' }}</q-tooltip>
  </q-btn>
</template>

<script setup lang="ts">
// The tab bar's switch for names beside the toolbar's tools (owner, 2026-12-18; default off).
import { computed } from 'vue';
import { useSettingsStore } from '@/stores/settings';

const settings = useSettingsStore();
const on = computed(() => settings.settings.toolLabels);
</script>
