<template>
  <div class="column" style="gap: 12px">
    <div class="row items-center wrap" style="gap: 12px">
      <q-tabs
        v-model="design"
        dense
        no-caps
        inline-label
        class="text-grey-8"
        active-color="primary"
      >
        <q-tab name="a" label="A · Cookie cutter" />
        <q-tab name="b" label="B · Layout slides under" />
        <q-tab name="c" label="C · Shape sets the quilt" />
        <q-tab name="d" label="D · Shape wizard" />
        <q-tab name="editor" icon="draw" label="Shape editor" />
      </q-tabs>
      <q-space />
      <q-select
        v-if="design !== 'editor'"
        v-model="pick"
        dense
        outlined
        emit-value
        map-options
        :options="quilts.map((q) => ({ value: q.key, label: q.label }))"
        label="Demo quilt"
        style="min-width: 240px"
      />
    </div>
    <div v-if="!current && design !== 'editor'" class="text-grey-7">Loading the demo quilts…</div>
    <template v-else>
      <DesignA v-if="design === 'a'" :key="`a${pick}`" :demo="current!" :customs="customs" />
      <DesignB v-else-if="design === 'b'" :key="`b${pick}`" :demo="current!" :customs="customs" />
      <DesignC v-else-if="design === 'c'" :key="`c${pick}`" :demo="current!" :customs="customs" />
      <DesignD v-else-if="design === 'd'" :key="`d${pick}`" :demo="current!" :customs="customs" />
      <ShapeEditor v-else v-model:customs="customs" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { demoQuilts, type DemoQuilt } from '@/dev/shapes/demos';
import { loadCustoms, saveCustoms, type CustomShape } from '@/dev/shapes/shape';
import DesignA from './DesignA.vue';
import DesignB from './DesignB.vue';
import DesignC from './DesignC.vue';
import DesignD from './DesignD.vue';
import ShapeEditor from './ShapeEditor.vue';

const route = useRoute();
const router = useRouter();
const design = computed({
  get: () => (route.query.d as string) || 'a',
  set: (d: string) => void router.replace({ query: { ...route.query, d } }),
});
// Frozen documents: kept out of Vue's deep reactivity.
const quilts = shallowRef<DemoQuilt[]>([]);
const pick = computed({
  get: () => (route.query.q as string) || quilts.value[0]?.key || '',
  set: (q: string) => void router.replace({ query: { ...route.query, q } }),
});
const current = computed(() => quilts.value.find((q) => q.key === pick.value) ?? quilts.value[0]);
// The project's custom shapes (prototype: this browser's storage).
const customs = ref<CustomShape[]>(loadCustoms());
watch(customs, (v) => saveCustoms(v), { deep: true });
onMounted(async () => {
  quilts.value = await demoQuilts();
});
</script>
