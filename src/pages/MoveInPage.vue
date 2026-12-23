<template>
  <!-- Receives data handed over from the old address's moving page (spec 053 User Story 3). -->
  <q-page padding class="move-in">
    <h1 class="text-h5 q-mt-none">Bringing your data</h1>
    <template v-if="!fromOld">
      <p>
        This page takes your data from the old RRQuilts address. Open the old address and press Move
        my data there.
      </p>
      <q-btn color="primary" to="/" label="Go home" />
    </template>
    <template v-else-if="state === 'waiting'">
      <p>Receiving… {{ count }} pieces so far. Keep both windows open.</p>
      <q-linear-progress indeterminate />
    </template>
    <template v-else-if="state === 'done' && got">
      <q-banner rounded class="bg-positive text-white q-mb-md">Your data is here.</q-banner>
      <MoveSummary :got="got" />
      <q-btn color="primary" label="Continue" @click="go" />
    </template>
    <q-banner v-if="state === 'failed'" rounded class="bg-negative text-white">
      The move stopped: {{ error }} What arrived so far is kept; try again from the old address.
    </q-banner>
  </q-page>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useQuasar } from 'quasar';
import MoveChoicesDialog from '@/components/MoveChoicesDialog.vue';
import MoveSummary from '@/components/MoveSummary.vue';
import { receive, type Choices, type Received } from '@/storage/move';

const fromOld = !!window.opener;
const state = ref<'waiting' | 'done' | 'failed'>('waiting');
const count = ref(0);
const got = ref<Received | null>(null);
const error = ref('');
let then = '/';
const $q = useQuasar();
let stop = () => {};

onMounted(() => {
  stop = receive({
    progress: (n) => (count.value = n),
    done: (g, to) => {
      got.value = g;
      then = to;
      state.value = 'done';
    },
    ask: (clash) =>
      new Promise<Choices>((ok) =>
        $q.dialog({ component: MoveChoicesDialog, componentProps: { clash } }).onOk(ok),
      ),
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
