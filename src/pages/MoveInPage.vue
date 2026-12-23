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
    <q-banner v-else rounded class="bg-negative text-white">
      The move stopped: {{ error }} What arrived so far is kept; try again from the old address.
    </q-banner>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { receive, type Received } from '@/storage/move';

const fromOld = !!window.opener;
const state = ref<'waiting' | 'done' | 'failed'>('waiting');
const count = ref(0);
const got = ref<Received | null>(null);
const error = ref('');
let then = '/';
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
.move-in {
  max-width: 720px;
  margin: 0 auto;
}
</style>
