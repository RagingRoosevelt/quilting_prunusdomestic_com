// The Shape wizard's placement: the block size, the base quilt at that size, the layout's turn
// under the shape (flow angle), and the layout under the shape wherever it's placed.
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import type { DemoQuilt } from '@/dev/shapes/demos';
import { blockSizeOf, middleOf, placed, shapedBase } from '@/dev/shapes/placed';
import type { CustomShape, QuiltShape } from '@/dev/shapes/shape';
import type { Quilt } from '@/model/schema/quilt';

export function usePlacement(
  demo: DemoQuilt,
  shape: Ref<QuiltShape>,
  customs: () => readonly CustomShape[],
  /** Whole blocks trimmed straight: the layout takes in every space the shape touches. */
  whole = false,
  /** Degrees the layout is turned under the shape (flow angle). */
  flow: () => number = () => 0,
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
  // Worked out on the layout as it is, where the shape is turned the other way.
  const at = computed(() =>
    placed(
      base.value,
      { ...shape.value, turn: shape.value.turn - flow() },
      customs(),
      cache,
      whole,
    ),
  );
  return { block, base, at };
}

// Snap gravity (owner, 2026-12-25): how near, in screen pixels, the shape's middle must come to a
// snap point to land on it. Kept in this browser.
const SNAP_KEY = 'rrq.dev.shapes.snap';
function storedSnap(): number {
  try {
    const v = Number(localStorage.getItem(SNAP_KEY) ?? NaN);
    return Number.isFinite(v) && v >= 0 ? v : 8;
  } catch {
    return 8;
  }
}
export const snapReach = ref(storedSnap());
watch(snapReach, (v) => {
  try {
    localStorage.setItem(SNAP_KEY, String(v));
  } catch {
    // Storage off: the value lasts until the page is closed.
  }
});
