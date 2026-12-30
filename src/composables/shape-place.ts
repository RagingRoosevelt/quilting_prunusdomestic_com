// Placing a quilt shape on the Layout tab's picture (spec 055): drag the quilt under the shape. The
// shape stays where it is on screen; the layout slides under it (owner, 2026-12-25). Its middle
// snaps to the layout's corners, side middles and space middles within 8 px; Alt places freely
// (owner, 2026-12-29). One undo step per drag.
import { computed, ref } from 'vue';
import type { CanvasOverlay } from '@/composables/viewport';
import { moveShape } from '@/editor/shape-ops';
import type { Pt } from '@/model/geometry/path';
import { shapeFrame, spacesNear } from '@/model/layout/shaped';
import { shapeInUse } from '@/model/layout/slots';
import type { Layout, Quilt, QuiltShape } from '@/model/schema/quilt';
import { SNAP_PX, snapPoints, snapTo } from '@/model/shape/snap';
import { useProjectStore } from '@/stores/project';

/** The layout's flow angle (degrees), 0 when it has none. */
const flowOf = (l: Layout) => ('flow' in l && l.flow) || 0;

/** Where the shape's middle goes on the layout when the quilt is dragged by `d` (quilt units):
 *  back along the turned layout. */
export function draggedAt(at: Pt, d: Pt, flow: number): Pt {
  const r = (-flow * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  return [at[0] - (d[0] * c - d[1] * s), at[1] - (d[0] * s + d[1] * c)];
}

/** `at` snapped to the layout's points within `reach` (design units), or as it is. */
export function snapAt(layout: Layout, at: Pt, reach: number): { at: Pt; snapped: boolean } {
  const p = snapTo(at, snapPoints(spacesNear(layout, at, reach)), reach);
  return p ? { at: p, snapped: true } : { at, snapped: false };
}

export function useShapePlace(quilt: () => Quilt | undefined) {
  const project = useProjectStore();
  const shaped = computed(() => {
    const q = quilt();
    return q && shapeInUse(q.layout, q.shape) ? { q, shape: q.shape } : null;
  });
  const frame = computed(() => shaped.value && shapeFrame(shaped.value.shape));
  // Kept outside the overlay: it's made again on every change, a drag runs on across them.
  let drag: { grab: Pt; at: Pt; key: string; reach: number } | null = null;
  let drags = 0;
  const snapped = ref(false);
  const held = ref(false);

  function change(s: QuiltShape, key: string) {
    const c = shaped.value;
    if (!c || project.readOnly) return;
    project.change(
      (d) => {
        const dq = d.project.quilts.find((x) => x.id === c.q.id);
        if (dq) dq.shape = s;
      },
      { coalesce: key },
    );
  }

  function decorate(ctx: CanvasRenderingContext2D, px: number) {
    const f = frame.value;
    if (!f) return;
    const [mx, my] = f.middle;
    ctx.save();
    ctx.strokeStyle = snapped.value && held.value ? '#d32f2f' : 'rgba(25, 118, 210, 0.9)';
    ctx.lineWidth = 1.5 * px;
    ctx.beginPath();
    ctx.arc(mx, my, 6 * px, 0, 2 * Math.PI);
    ctx.moveTo(mx - 10 * px, my);
    ctx.lineTo(mx + 10 * px, my);
    ctx.moveTo(mx, my - 10 * px);
    ctx.lineTo(mx, my + 10 * px);
    ctx.stroke();
    ctx.restore();
  }

  const overlay = computed((): CanvasOverlay | undefined => {
    const c = shaped.value;
    const f = frame.value;
    if (!c || !f) return undefined;
    void held.value;
    void snapped.value;
    const [x0, y0, x1, y1] = f.box;
    const over = (p: Pt) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
    return {
      decorate,
      claim: (p, px) => {
        if (project.readOnly || !over(p)) return false;
        drag = { grab: p, at: c.shape.at, key: `shape-place-${++drags}`, reach: SNAP_PX * px };
        held.value = true;
        return true;
      },
      drag: (p, e) => {
        const s = shaped.value;
        if (!drag || !s) return;
        const free = draggedAt(
          drag.at,
          [p[0] - drag.grab[0], p[1] - drag.grab[1]],
          flowOf(s.q.layout),
        );
        const to = e?.altKey ? { at: free, snapped: false } : snapAt(s.q.layout, free, drag.reach);
        snapped.value = to.snapped;
        change(moveShape(s.shape, to.at), drag.key);
      },
      end: () => {
        drag = null;
        held.value = false;
        snapped.value = false;
      },
      cursor: (p) => (over(p) ? 'move' : null),
    };
  });

  return { overlay };
}
