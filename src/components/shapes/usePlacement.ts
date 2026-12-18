// Designs C and D share this: the block size, the base quilt at that size, and the quilt grown
// under the shape wherever it's placed.
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import type { DemoQuilt } from '@/dev/shapes/demos';
import { blockSizeOf, middleOf, placed, shapedBase } from '@/dev/shapes/placed';
import type { CustomShape, QuiltShape } from '@/dev/shapes/shape';
import type { Quilt } from '@/model/schema/quilt';

export function usePlacement(
  demo: DemoQuilt,
  shape: Ref<QuiltShape>,
  customs: () => readonly CustomShape[],
) {
  const block = ref<number | null>(blockSizeOf(demo.quilt));
  const base = shallowRef<Quilt>(shapedBase(demo.quilt, block.value));
  let cache = new Map<string, Quilt>();
  watch(block, (b) => {
    base.value = shapedBase(demo.quilt, b);
    cache = new Map();
    // A new block size starts the shape over the middle of the quilt again.
    shape.value = { ...shape.value, center: middleOf(base.value) };
  });
  const at = computed(() => placed(base.value, shape.value, customs(), cache));
  return { block, base, at };
}
