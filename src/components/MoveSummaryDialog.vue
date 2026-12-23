<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide">
    <q-card style="width: 440px; max-width: 90vw">
      <q-card-section>
        <div class="text-h6">Your data is here</div>
        <MoveSummary :got="got" />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat color="primary" label="OK" @click="onDialogOK" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
// What Bring data added (spec 053).
import { useDialogPluginComponent } from 'quasar';
import MoveSummary from '@/components/MoveSummary.vue';
import type { Received } from '@/storage/move';

defineProps<{ got: Received }>();
defineEmits([...useDialogPluginComponent.emits]);
const { dialogRef, onDialogHide, onDialogOK } = useDialogPluginComponent();
</script>
