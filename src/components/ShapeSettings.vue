<template>
  <!-- A quilt shape's settings (spec 055), shared by the new quilt wizard and the Layout tab: its
       size (sizes by use, or a tree skirt's tree height), Turn the shape, Turn the layout, an
       irregular polygon's sides and corners. Block size and shape size are set apart (owner,
       2026-12-18). -->
  <div class="column" style="gap: 10px">
    <q-select
      v-if="shape.kind === 'regular' || shape.kind === 'irregular'"
      :model-value="shape.sides ?? 6"
      dense
      outlined
      emit-value
      map-options
      :options="sideOptions"
      label="Sides"
      :disable="readonly"
      @update:model-value="(v: number) => emit('update:shape', sidesShape(shape, v), '')"
    />
    <!-- Tree skirts: sized by the tree (owner, 2026-12-29), 3.5 in per foot of tree plus 17 in. -->
    <template v-if="skirt">
      <div class="text-caption">
        Tree height: {{ treeText }} · a {{ fmtLen(shape.size, units) }} skirt
      </div>
      <q-slider
        :model-value="tree"
        :min="heights.min"
        :max="heights.max"
        :step="heights.step"
        :markers="heights.markers"
        dense
        :disable="readonly"
        aria-label="Tree height"
        @update:model-value="
          (v) => v != null && emit('update:shape', treeShape(shape, v, units), 'shape-tree')
        "
      />
      <div class="text-caption text-grey-8">
        A {{ fmtLen(shape.hole ?? 0, units) }} hole in the middle, a
        {{ fmtLen(shape.slit ?? 0, units) }} slit out to the left.
      </div>
    </template>
    <template v-else>
      <div class="row wrap" style="gap: 6px">
        <q-chip
          v-for="p in sizes"
          :key="p.label"
          clickable
          dense
          :outline="r(shape.size) !== p.size"
          color="primary"
          :text-color="r(shape.size) === p.size ? 'white' : 'primary'"
          :disable="readonly"
          @click="emit('update:shape', sizeShape(shape, p.size), '')"
        >
          {{ p.label }} · {{ fmtLen(p.size, units) }}
        </q-chip>
      </div>
      <LengthInput
        :model-value="r(shape.size)"
        label="Size across"
        :units="units"
        :min="1"
        :readonly="readonly"
        @update:model-value="(v) => emit('update:shape', sizeShape(shape, v), 'shape-size')"
      />
    </template>
    <!-- Owner, 2026-12-27: the shape only turns the other way up; not a circle or round skirt. -->
    <div v-if="other" class="row items-center no-wrap" style="gap: 10px">
      <q-btn
        outline
        no-caps
        color="primary"
        icon="rotate_90_degrees_cw"
        label="Turn the shape"
        :disable="readonly"
        @click="emit('update:shape', turnShape(shape), '')"
      />
      <div class="text-caption">{{ other.names[other.turned ? 1 : 0] }}</div>
    </div>
    <!-- Owner, 2026-12-25: Turn turns the layout under the shape (flow angle), not the shape. -->
    <FlowAngle
      label="Turn the layout"
      :model-value="flow"
      :readonly="readonly"
      @update:model-value="(v) => emit('update:flow', v)"
    />
    <template v-if="shape.kind === 'irregular'">
      <div class="text-subtitle2">Sides and corners</div>
      <CornerTable
        :shape="shape"
        :units="units"
        :readonly="readonly"
        @update:shape="(s) => emit('update:shape', s, '')"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import CornerTable from '@/components/CornerTable.vue';
import FlowAngle from '@/components/FlowAngle.vue';
import LengthInput from '@/components/LengthInput.vue';
import { sidesShape, sizeShape, treeShape, turnShape } from '@/editor/shape-ops';
import { fmtLen } from '@/model/print/format';
import type { Units } from '@/model/schema/project';
import type { QuiltShape } from '@/model/schema/quilt';
import { isSkirt, otherWayUp, POLYGON_NAMES, shapeSizes, treeHeights } from '@/model/shape/shape';

const props = defineProps<{
  shape: QuiltShape;
  units: Units;
  /** The layout's flow angle (degrees). */
  flow: number | undefined;
  readonly?: boolean;
}>();
const emit = defineEmits<{
  /** `coalesce`: a key for typed and dragged changes (one undo step). */
  'update:shape': [s: QuiltShape, coalesce: string];
  'update:flow': [deg: number];
}>();

const r = (v: number) => Math.round(v * 100) / 100;
const sizes = computed(() => shapeSizes(props.units));
const skirt = computed(() => isSkirt(props.shape.kind));
const heights = computed(() => treeHeights(props.units));
const tree = computed(() => props.shape.tree ?? heights.value.start);
const treeText = computed(
  () => `${props.units === 'cm' ? tree.value.toFixed(1) : r(tree.value)} ${heights.value.unit}`,
);
const other = computed(() => otherWayUp(props.shape));
const sideOptions = Array.from({ length: 10 }, (_, i) => ({
  value: i + 3,
  label: `${i + 3} · ${POLYGON_NAMES[i + 3]}`,
}));
</script>
