// Placing a quilt shape on the Layout tab's picture (spec 055): the drag snaps the shape's middle to
// the layout's points within 8 px, as in the new quilt wizard, all through the drag (every change
// makes the overlay again), and Alt places freely.
import { produce } from 'immer';
import { describe, expect, it, vi } from 'vitest';
import { shallowRef, type ShallowRef } from 'vue';
import { useShapePlace } from '@/composables/shape-place';
import type { Pt } from '@/model/geometry/path';
import { shapeFrame } from '@/model/layout/shaped';
import type { Quilt } from '@/model/schema/quilt';
import { LAYOUTS, quiltOf, shapeOf } from '../model/shape/fixtures';

const held = vi.hoisted(() => ({ doc: null as unknown as ShallowRef<{ quilts: Quilt[] }> }));
vi.mock('@/stores/project', () => ({
  useProjectStore: () => ({
    readOnly: false,
    change: (fn: (d: { project: { quilts: Quilt[] } }) => void) => {
      held.doc.value = produce({ project: held.doc.value }, fn).project;
    },
  }),
}));

describe('placing a shape in the quilt editor', () => {
  it('snaps all through the drag, Alt placing freely', () => {
    // 6 in blocks: a block corner at 18, 18, the middle of a block's side at 15, 18.
    const shape = shapeOf('regular', [18, 18]);
    held.doc = shallowRef({ quilts: [quiltOf(LAYOUTS[0]![1], shape)] });
    const at = () => held.doc.value.quilts[0]!.shape!.at;
    const { overlay } = useShapePlace(() => held.doc.value.quilts[0]);
    const [mx, my] = shapeFrame(shape).middle;
    const to = (dx: number, dy: number, alt = false) =>
      overlay.value!.drag([mx + dx, my + dy] as Pt, { altKey: alt } as PointerEvent);

    // 0.1 in a pixel: 8 px reach 0.8 in.
    expect(overlay.value!.claim([mx, my], 0.1)).toBe(true);
    to(0.3, 0.2);
    expect(at()).toEqual([18, 18]);
    to(2.6, 0.1);
    expect(at()).toEqual([15, 18]);
    to(2.6, 0.1, true);
    expect(at()[0]).toBeCloseTo(15.4);
    expect(at()[1]).toBeCloseTo(17.9);
    overlay.value!.end();
  });
});
