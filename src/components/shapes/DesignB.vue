<template>
  <!-- Design B · Layout slides under: the shape sits still in the middle; drag the quilt under it.
       Shape set in a Layout-tab panel with fields. Edges: whole blocks only. Irregular polygons:
       click their corners on the picture. -->
  <div class="row no-wrap" style="gap: 12px">
    <div class="panel column" style="gap: 10px">
      <div class="text-subtitle2">Quilt shape</div>
      <div class="text-caption text-grey-7">
        As a section of the Layout tab. The shape stays in the middle; drag the quilt to choose what
        shows. Only blocks mostly inside are kept, so there are no cut blocks to sew.
      </div>
      <ShapePicker v-model:shape="shape" :customs="customs" column />
      <q-input
        :model-value="r(shape.size)"
        type="number"
        dense
        outlined
        :suffix="demo.doc.units"
        label="Size across"
        @change="(v: string | number) => Number(v) > 0 && (shape = { ...shape, size: Number(v) })"
      />
      <div>
        <div class="text-caption">Turn {{ r(shape.turn) }}°</div>
        <q-slider
          :model-value="shape.turn"
          :min="0"
          :max="359"
          :step="1"
          dense
          @update:model-value="(v) => (shape = { ...shape, turn: v ?? 0 })"
        />
      </div>
      <div>
        <div class="text-caption">Keep a block when {{ Math.round(keep * 100) }}% is inside</div>
        <q-slider v-model="keep" :min="0.1" :max="1" :step="0.05" dense />
      </div>
      <template v-if="shape.kind === 'irregular'">
        <q-btn
          :outline="!drawing"
          :unelevated="drawing"
          :color="drawing ? 'deep-orange' : 'primary'"
          no-caps
          dense
          icon="polyline"
          :label="drawing ? 'Click corners; click the first to close' : 'Draw corners'"
          @click="drawing = !drawing"
        />
        <CornerTable v-model:shape="shape" :units="demo.doc.units" />
      </template>
    </div>
    <div class="col">
      <ShapeStage
        v-model:shape="shape"
        :doc="demo.doc"
        :quilt="demo.quilt"
        :customs="customs"
        edge="whole"
        :keep="keep"
        :mode="drawing ? 'view' : 'layout'"
        :drawing="drawing"
        @stats="stats = $event"
        @drawn="fromDrawn"
      />
      <StatsLine v-if="stats" :stats="stats" :units="demo.doc.units" class="q-mt-xs" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { DemoQuilt } from '@/dev/shapes/demos';
import type { Pt } from '@/model/geometry/path';
import { generateFor } from '@/model/layout/slots';
import { startShape, type CustomShape } from '@/dev/shapes/shape';
import ShapeStage, { type StageStats } from './ShapeStage.vue';
import ShapePicker from './ShapePicker.vue';
import CornerTable from './CornerTable.vue';
import StatsLine from './StatsLine.vue';

const props = defineProps<{ demo: DemoQuilt; customs: CustomShape[] }>();
const shape = ref(startShape(generateFor(props.demo.quilt).bounds));
const keep = ref(0.5);
const drawing = ref(false);
const stats = ref<StageStats>();
const r = (v: number) => Math.round(v * 10) / 10;

/** Corners clicked on the quilt become the shape: centered on their box, its larger side across. */
function fromDrawn(pts: Pt[]) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0);
  const c: Pt = [(x0 + x1) / 2, (y0 + y1) / 2];
  shape.value = {
    ...shape.value,
    kind: 'irregular',
    sides: pts.length,
    size,
    turn: 0,
    center: c,
    corners: pts.map((p) => [(p[0] - c[0]) / size, (p[1] - c[1]) / size] as Pt),
  };
  drawing.value = false;
}
</script>

<style scoped>
.panel {
  width: 290px;
  flex: none;
}
</style>
