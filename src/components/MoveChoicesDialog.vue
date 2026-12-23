<template>
  <q-dialog ref="dialogRef" persistent @hide="onDialogHide">
    <q-card class="choices">
      <q-card-section>
        <div class="text-h6">At both addresses</div>
        <p class="q-mb-none">
          Some of what you're migrating already exists at the new site. Choose what you'd like to
          overwrite or save. Non-conflicting items will move either way.
        </p>
      </q-card-section>
      <q-card-section v-if="clash.settings">
        <div class="text-subtitle2">Settings</div>
        <q-option-group
          v-model="choices.settings"
          :options="[
            { label: 'Use the old site\'s settings', value: 'old' },
            { label: 'Keep the settings here', value: 'here' },
          ]"
        />
      </q-card-section>
      <q-card-section v-if="clash.drafts.length">
        <div class="text-subtitle2">Unsaved projects: {{ list(clash.drafts) }}</div>
        <q-option-group
          v-model="choices.drafts"
          :options="[
            { label: 'Keep both (the old site\'s as a copy)', value: 'both' },
            { label: 'Use the old site\'s', value: 'old' },
            { label: 'Keep the ones here', value: 'here' },
          ]"
        />
      </q-card-section>
      <q-card-section v-if="clash.libraryItems.length">
        <div class="text-subtitle2">My library: {{ list(clash.libraryItems) }}</div>
        <q-option-group
          v-model="choices.library"
          :options="[
            { label: 'The newer of each', value: 'newer' },
            { label: 'Use the old site\'s', value: 'old' },
            { label: 'Keep the ones here', value: 'here' },
          ]"
        />
      </q-card-section>
      <q-card-section v-if="clash.packs.length">
        <div class="text-subtitle2">Library packs: {{ list(clash.packs) }}</div>
        <q-option-group
          v-model="choices.packs"
          :options="[
            { label: 'The newer of each', value: 'newer' },
            { label: 'Use the old site\'s', value: 'old' },
            { label: 'Keep the ones here', value: 'here' },
          ]"
        />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn color="primary" label="Bring it over" @click="onDialogOK({ ...choices })" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
// What's at both addresses (spec 053): the quilter's choice per topic, for a move or Bring data.
import { reactive } from 'vue';
import { useDialogPluginComponent } from 'quasar';
import { DEFAULT_CHOICES, type Choices, type Conflicts } from '@/storage/move';

defineProps<{ clash: Conflicts }>();
defineEmits([...useDialogPluginComponent.emits]);
const { dialogRef, onDialogHide, onDialogOK } = useDialogPluginComponent<Choices>();
const choices = reactive<Choices>({ ...DEFAULT_CHOICES });
const list = (names: string[]) =>
  names.length > 3
    ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
    : names.join(', ');
</script>

<style scoped>
.choices {
  width: 480px;
  max-width: 90vw;
}
</style>
