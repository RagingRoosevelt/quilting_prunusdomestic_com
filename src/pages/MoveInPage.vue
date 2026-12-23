<template>
  <!-- Receives data handed over from the old address's moving page (spec 053 User Story 3). -->
  <q-page padding class="move-in">
    <h1 class="text-h5 q-mt-none">Bringing your data</h1>
    <template v-if="!fromOld">
      <p>
        This page takes your data from RRQuilts' old address. Open the old address and press Move my
        data there.
      </p>
      <q-btn color="primary" to="/" label="Go home" />
    </template>
    <template v-else-if="state === 'waiting'">
      <p>Receiving… {{ count }} pieces so far. Keep both windows open.</p>
      <q-linear-progress indeterminate />
    </template>
    <template v-else-if="state === 'done' && got">
      <q-banner rounded class="bg-positive text-white q-mb-md">Your data is here.</q-banner>
      <ul>
        <li v-if="got.libraryItems">{{ plural(got.libraryItems, 'item') }} added to My library</li>
        <li v-if="got.packs">{{ plural(got.packs, 'library pack') }} added</li>
        <li v-if="got.drafts">{{ plural(got.drafts, 'project draft') }} (open them from Home)</li>
        <li v-if="got.files">
          {{ plural(got.files, 'recent file') }} as drafts: save each to a file again
        </li>
        <li v-if="got.pending">data quilt entries for {{ plural(got.pending, 'project') }}</li>
        <li v-if="got.images">{{ plural(got.images, 'picture') }}</li>
        <li v-if="got.settings === 'taken'">your settings</li>
        <li v-if="got.settings === 'kept'">
          your settings here were kept (the old address's weren't brought over)
        </li>
        <li v-if="got.skipped">{{ plural(got.skipped, 'damaged piece') }} left behind</li>
        <li v-if="nothing">nothing new: this address already had it all</li>
      </ul>
      <q-btn color="primary" label="Continue" @click="go" />
    </template>
    <q-dialog v-model="asking" persistent>
      <q-card class="choices">
        <q-card-section>
          <div class="text-h6">At both addresses</div>
          <p class="q-mb-none">
            Some of what you're migrating already exists at the new site. Choose what you'd like to
            overwrite or save. Non-conflicting items will move either way.
          </p>
        </q-card-section>
        <q-card-section v-if="clash?.settings">
          <div class="text-subtitle2">Settings</div>
          <q-option-group
            v-model="choices.settings"
            :options="[
              { label: 'Use the old address\'s settings', value: 'old' },
              { label: 'Keep the settings here', value: 'here' },
            ]"
          />
        </q-card-section>
        <q-card-section v-if="clash?.drafts.length">
          <div class="text-subtitle2">Unsaved projects: {{ list(clash.drafts) }}</div>
          <q-option-group
            v-model="choices.drafts"
            :options="[
              { label: 'Keep both (the old address\'s as a copy)', value: 'both' },
              { label: 'Use the old address\'s', value: 'old' },
              { label: 'Keep the ones here', value: 'here' },
            ]"
          />
        </q-card-section>
        <q-card-section v-if="clash?.libraryItems.length">
          <div class="text-subtitle2">My library: {{ list(clash.libraryItems) }}</div>
          <q-option-group
            v-model="choices.library"
            :options="[
              { label: 'The newer of each', value: 'newer' },
              { label: 'Use the old address\'s', value: 'old' },
              { label: 'Keep the ones here', value: 'here' },
            ]"
          />
        </q-card-section>
        <q-card-section v-if="clash?.packs.length">
          <div class="text-subtitle2">Library packs: {{ list(clash.packs) }}</div>
          <q-option-group
            v-model="choices.packs"
            :options="[
              { label: 'The newer of each', value: 'newer' },
              { label: 'Use the old address\'s', value: 'old' },
              { label: 'Keep the ones here', value: 'here' },
            ]"
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn color="primary" label="Bring it over" @click="answer" />
        </q-card-actions>
      </q-card>
    </q-dialog>
    <q-banner v-if="state === 'failed'" rounded class="bg-negative text-white">
      The move stopped: {{ error }} What arrived so far is kept; try again from the old address.
    </q-banner>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import {
  DEFAULT_CHOICES,
  receive,
  type Choices,
  type Conflicts,
  type Received,
} from '@/storage/move';

const fromOld = !!window.opener;
const state = ref<'waiting' | 'done' | 'failed'>('waiting');
const count = ref(0);
const got = ref<Received | null>(null);
const error = ref('');
let then = '/';
const asking = ref(false);
const clash = ref<Conflicts | null>(null);
const choices = reactive<Choices>({ ...DEFAULT_CHOICES });
let answered: (c: Choices) => void = () => {};
const list = (names: string[]) =>
  names.length > 3
    ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
    : names.join(', ');
function answer() {
  asking.value = false;
  answered({ ...choices });
}
let stop = () => {};

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
const nothing = computed(() => {
  const g = got.value;
  return (
    !!g &&
    !(g.libraryItems || g.packs || g.drafts || g.files || g.pending || g.images) &&
    g.settings !== 'taken'
  );
});

onMounted(() => {
  stop = receive({
    progress: (n) => (count.value = n),
    done: (g, to) => {
      got.value = g;
      then = to;
      state.value = 'done';
    },
    ask: (c) =>
      new Promise<Choices>((ok) => {
        clash.value = c;
        answered = ok;
        asking.value = true;
      }),
    failed: (e) => {
      error.value = e;
      state.value = 'failed';
    },
  });
});
onBeforeUnmount(() => stop());

/** A full load, so every store starts from what just arrived. */
const go = () => location.replace(then);
</script>

<style scoped>
.choices {
  width: 480px;
  max-width: 90vw;
}
.move-in {
  max-width: 720px;
  margin: 0 auto;
}
</style>
