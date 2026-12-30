<template>
  <!-- Layout tab: the quilt's target size outline (spec 006 FR-001a); under the Shaped quilt /
       Reference overlay switch (spec 055) without its own heading. -->
  <div class="column" :class="{ 'q-mt-lg': !headless }" style="gap: 8px">
    <template v-if="!headless">
      <FieldGroup label="Reference overlay" heading />
      <div class="text-caption text-grey-8">A size to aim for, drawn over the quilt</div>
    </template>
    <!-- Switched off (Show): the other settings stay as they are, greyed out, until it's on again. -->
    <div class="column" style="gap: 8px">
      <!-- Show, then tint and invert (shared by Layout and print), then the fill; above the size. -->
      <div v-if="target" class="row items-center no-wrap" style="gap: 12px">
        <q-toggle
          :model-value="target.visible"
          label="Show"
          left-label
          dense
          :disable="readonly"
          @update:model-value="(v) => emit('change', { ...target!, visible: v }, '')"
        />
        <div class="row items-center no-wrap" :class="{ off }" style="gap: 12px">
          <div>Tint</div>
          <TintPicker
            :model-value="target.tint ?? OVERLAY_TINT"
            :disable="readonly || off"
            @update:model-value="(t) => emit('change', { ...target!, tint: t }, '')"
          />
          <q-toggle
            :model-value="!!target.invert"
            dense
            label="Invert"
            left-label
            :disable="readonly || off"
            @update:model-value="(v) => emit('change', { ...target!, invert: v }, '')"
          >
            <q-tooltip>Shade outside the shape, to the quilt's edge</q-tooltip>
          </q-toggle>
        </div>
      </div>
      <div
        v-if="target"
        class="row items-center no-wrap q-pr-md"
        :class="{ off }"
        style="gap: 12px"
      >
        <div>Fill</div>
        <q-slider
          class="col"
          :model-value="Math.round((target.opacity ?? OVERLAY_OPACITY) * 100)"
          :min="0"
          :max="100"
          :step="5"
          label
          :label-value="`${Math.round((target.opacity ?? OVERLAY_OPACITY) * 100)}%`"
          :disable="readonly || off"
          aria-label="Overlay opacity"
          @update:model-value="
            (v) => v !== null && emit('change', { ...target!, opacity: v / 100 }, 'target-opacity')
          "
        />
      </div>
      <hr v-if="target" class="split" />
      <TargetEditor
        :class="{ off }"
        :model-value="input"
        :units="units"
        :readonly="readonly || off"
        @update:model-value="edit"
      />
      <div v-if="target" class="text-caption text-grey-8">
        {{ target.label }}, {{ size }} {{ units }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import TintPicker from '@/components/TintPicker.vue';
import { computed } from 'vue';
import FieldGroup from '@/components/FieldGroup.vue';
import TargetEditor from '@/components/TargetEditor.vue';
import type { QuiltTarget } from '@/model/schema/quilt';
import {
  defaultRegion,
  OVERLAY_OPACITY,
  OVERLAY_TINT,
  resolveTarget,
  shapeSize,
  type TargetInput,
} from '@/model/targets';
import { useSettingsStore } from '@/stores/settings';

const props = defineProps<{
  target: QuiltTarget | undefined;
  units: 'in' | 'cm';
  readonly: boolean;
  /** Under OutlineSection's switch: no heading of its own. */
  headless?: boolean;
}>();
const emit = defineEmits<{ change: [target: QuiltTarget | undefined, coalesce: string] }>();

const input = computed<TargetInput>(
  () =>
    (props.target?.input as TargetInput | undefined) ?? {
      choice: null,
      region: defaultRegion(useSettingsStore().settings.bedSizes, props.units),
    },
);
const off = computed(() => !!props.target && !props.target.visible);
const size = computed(() => {
  if (!props.target) return '';
  const [w, h] = shapeSize(props.target);
  return `${+w.toFixed(2)} × ${+h.toFixed(2)}`;
});

/** A changed choice resolves to a new shape; None removes the target. */
function edit(next: TargetInput) {
  const shape = resolveTarget(next, props.units);
  if (!shape) return emit('change', undefined, '');
  // Typed fields coalesce into one undo step.
  const { opacity, tint, invert } = props.target ?? {};
  emit(
    'change',
    {
      visible: props.target?.visible ?? true,
      ...(opacity !== undefined ? { opacity } : {}),
      ...(tint !== undefined ? { tint } : {}),
      ...(invert !== undefined ? { invert } : {}),
      input: next,
      ...shape,
    },
    'target',
  );
}
</script>

<style scoped>
.split {
  width: 100%;
  margin: 4px 0;
  border: none;
  border-top: 1px dashed rgba(128, 128, 128, 0.35);
}
.off {
  opacity: 0.45;
  pointer-events: none;
}
</style>
