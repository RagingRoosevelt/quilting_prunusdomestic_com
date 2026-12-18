<template>
  <!-- Design A · Cookie cutter: the layout stays; the shape is moved, sized and turned right on the
       picture with handles. Edges trimmed exactly. Irregular polygons: drag their corners (and a
       table of sides). -->
  <div class="column" style="gap: 8px">
    <div class="about">
      <b>Cookie cutter.</b> The layout stays where it is and the shape moves over it. Drag inside
      the shape to move it, the <b>square</b> to size it, the <b>round</b> handle to turn it (15°
      steps; hold Alt for free). Blocks are trimmed exactly at the outline. Irregular polygons: drag
      any corner. With Snap to blocks on, the middle and corners snap to block corners and middles
      and the size steps in whole blocks.
    </div>
    <ShapePicker v-model:shape="shape" :customs="customs" />
    <div class="row no-wrap" style="gap: 12px">
      <div class="col">
        <ShapeStage
          v-model:shape="shape"
          :doc="demo.doc"
          :quilt="demo.quilt"
          :customs="customs"
          :snap="snap"
          edge="trim"
          mode="shape"
          @stats="stats = $event"
        />
        <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" class="q-mt-xs" />
      </div>
      <div class="side column" style="gap: 8px">
        <q-toggle v-model="snap" dense label="Snap to blocks" />
        <div class="text-caption">
          Size {{ r(shape.size) }} {{ demo.doc.units }} · turned {{ r(shape.turn) }}°
        </div>
        <template v-if="shape.kind === 'irregular'">
          <div class="text-subtitle2">Sides</div>
          <CornerTable v-model:shape="shape" :units="demo.doc.units" />
          <q-btn
            flat
            dense
            no-caps
            icon="restart_alt"
            label="Make it regular again"
            @click="shape = { ...shape, corners: regularCorners(shape.sides) }"
          />
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { DemoQuilt } from '@/dev/shapes/demos';
import { generateFor } from '@/model/layout/slots';
import { regularCorners, startShape, type CustomShape } from '@/dev/shapes/shape';
import ShapeStage, { type StageStats } from './ShapeStage.vue';
import ShapePicker from './ShapePicker.vue';
import CornerTable from './CornerTable.vue';
import StatsLine from './StatsLine.vue';

const props = defineProps<{ demo: DemoQuilt; customs: CustomShape[] }>();
const shape = ref(startShape(generateFor(props.demo.quilt).bounds));
const snap = ref(true);
const stats = ref<StageStats>();
const r = (v: number) => Math.round(v * 10) / 10;
</script>

<style scoped>
.side {
  width: 280px;
  flex: none;
}
.about {
  max-width: 900px;
  font-size: 13px;
}
</style>
