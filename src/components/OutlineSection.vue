<template>
  <!-- Layout tab: the quilt's outline (spec 055, owner 2026-12-27). A switch between Shaped quilt
       (the shape cuts the quilt) and Reference overlay (spec 006's target size, drawn over it as a
       guide, as before). Each side keeps its settings. -->
  <div class="column q-mt-lg" style="gap: 8px">
    <FieldGroup label="Quilt outline" heading />
    <SlidePicker
      :model-value="side"
      :options="[
        { value: 'shape', label: 'Shaped quilt' },
        { value: 'overlay', label: 'Reference overlay' },
      ]"
      label="Quilt outline"
      :class="{ off: readonly || !takes }"
      @update:model-value="pickSide"
    />
    <div v-if="!takes" class="text-caption text-grey-8">
      Shaped quilts need a layout with columns and rows, for now.
    </div>
    <TargetSection
      v-if="side === 'overlay'"
      headless
      :target="quilt.target"
      :units="units"
      :readonly="readonly"
      @change="(t, k) => emit('target', t, k)"
    />
    <template v-else-if="quilt.shape">
      <div class="text-caption text-grey-8">
        The quilt is cut to the shape: every space it touches is made whole and trimmed along it.
        Drag the picture to move the layout under it.
      </div>
      <div class="row items-center no-wrap" style="gap: 8px">
        <div class="col">
          <div class="text-body2">{{ name }}</div>
          <div class="text-caption text-grey-8">{{ binding }}</div>
        </div>
        <q-btn
          outline
          dense
          no-caps
          color="primary"
          icon="category"
          label="Change shape"
          :disable="readonly"
          @click="picking = true"
        />
      </div>
      <ShapeSettings
        :shape="quilt.shape"
        :units="units"
        :flow="flow"
        :readonly="readonly"
        @update:shape="(s, k) => emit('shape', s, k)"
        @update:flow="(v) => emit('flow', v)"
      />
    </template>
    <q-dialog v-model="picking">
      <q-card style="width: 640px; max-width: 95vw">
        <q-card-section class="text-h6">Change shape</q-card-section>
        <q-card-section>
          <ShapePicker
            :layout="quilt.layout"
            :model-value="quilt.shape"
            :units="units"
            :at="quilt.shape?.at ?? [0, 0]"
            :size="quilt.shape?.size ?? 36"
            @pick="pick"
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn v-close-popup flat no-caps label="Close" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import FieldGroup from '@/components/FieldGroup.vue';
import ShapePicker from '@/components/ShapePicker.vue';
import ShapeSettings from '@/components/ShapeSettings.vue';
import SlidePicker from '@/components/SlidePicker.vue';
import TargetSection from '@/components/TargetSection.vue';
import { pickKind, switchShape } from '@/editor/shape-ops';
import { shapeFrame } from '@/model/layout/shaped';
import { shapeInUse } from '@/model/layout/slots';
import type { Units } from '@/model/schema/project';
import type { Quilt, QuiltShape, QuiltShapeKind, QuiltTarget } from '@/model/schema/quilt';
import { takesShape } from '@/model/shape/format';
import type { Measures } from '@/model/shape/measure';
import { shapeName } from '@/model/shape/shape';
import { fmtLen } from '@/model/print/format';

const props = defineProps<{
  quilt: Quilt;
  units: Units;
  readonly: boolean;
  /** The finished edge's measures, borders and all (the shape's alone when absent). */
  finished?: Measures | undefined;
}>();
const emit = defineEmits<{
  target: [target: QuiltTarget | undefined, coalesce: string];
  /** The quilt's shape (switched off: `off`), `coalesce` for typed and dragged changes. */
  shape: [shape: QuiltShape, coalesce: string];
  flow: [deg: number];
}>();

/** Opened by the Change shape search entry too. */
const picking = defineModel<boolean>('picking', { default: false });
const takes = computed(() => takesShape(props.quilt.layout.style));
const side = computed(() =>
  shapeInUse(props.quilt.layout, props.quilt.shape) ? 'shape' : 'overlay',
);
const flow = computed(() => ('flow' in props.quilt.layout ? props.quilt.layout.flow : undefined));
// Binding runs round the finished outline, borders and all, cut on the bias where it curves
// (spec 055 US2).
const binding = computed(() => {
  const s = props.quilt.shape;
  if (!s) return '';
  const m = props.finished ?? shapeFrame(s).measures;
  return `Binding ${fmtLen(m.around, props.units)}${m.curved ? ', bias cut' : ''}`;
});
const name = computed(() => {
  const s = props.quilt.shape;
  return s ? `${shapeName(s)}, ${fmtLen(s.size, props.units)} across` : '';
});

function pickSide(v: string) {
  if (props.readonly || !takes.value) return;
  const next = switchShape(props.quilt, v === 'shape', props.units).shape;
  if (next) emit('shape', next, '');
}
function pick(kind: QuiltShapeKind, sides: number) {
  const s = props.quilt.shape;
  if (s) emit('shape', pickKind(s, kind, sides, props.units), '');
  picking.value = false;
}
</script>

<style scoped>
.off {
  opacity: 0.45;
  pointer-events: none;
}
</style>
