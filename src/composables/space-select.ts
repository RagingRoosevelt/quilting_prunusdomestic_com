// Select and Move for a quilt's blocks (owner, 2026-12-17; spec 052; any block layout and data
// quilts, 2026-12-18: Straight Set by row and column, the others by where spaces sit): Select picks
// block spaces by tapping (pick or unpick) and by a box dragged across them (every space whose
// middle it holds, added to what's picked); Move drags what's picked across the quilt, space by
// space, replacing what it lands on and dropping what leaves the quilt. Esc clears, Ctrl/Cmd+A
// picks every space; with Move, the arrow keys shift by one space.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { CanvasOverlay, World } from '@/composables/viewport';
import type { SessionRestore } from '@/editor/undo';
import { cellOf, moveBy, moveSpaces, snapStep, stepToward, type Space } from '@/editor/move';
import { pathPolygon } from '@/model/geometry/path';
import type { Generated, Slot } from '@/model/layout/slots';
import type { Quilt } from '@/model/schema/quilt';
import { useEditorStore } from '@/stores/editor';

const middle = (s: Slot): World => {
  const [a, b, c, d, e, f] = s.transform;
  return [a * 0.5 + c * 0.5 + e, b * 0.5 + d * 0.5 + f];
};

export function useSpaceSelect(o: {
  quilt: () => Quilt | undefined;
  generated: () => Generated;
  /** Select or Move is usable here (a Straight Set quilt that can be edited). */
  active: () => boolean;
  change: (quilt: Quilt, session?: SessionRestore) => void;
}) {
  const editor = useEditorStore();
  const picked = computed(() => new Set(editor.spaceSel));
  /** Every block space of the grid, spanned-over ones included (a block may land there). */
  const grid = computed(() => {
    const l = o.quilt()?.layout;
    if (l?.style !== 'straight-set') return new Set<string>();
    return new Set(
      Array.from(
        { length: l.rows * l.cols },
        (_, i) => `b:r${Math.floor(i / l.cols) + 1}c${(i % l.cols) + 1}`,
      ),
    );
  });
  /** Straight Set moves by rows and columns (spanning blocks too); the rest by where spaces sit. */
  const rows = computed(() => o.quilt()?.layout.style === 'straight-set');
  const blockSpaces = computed(() =>
    o.generated().slots.filter((s) => s.kind === 'block' && (!rows.value || cellOf(s.id))),
  );
  /** Block spaces holding a block (a painted space too): what Select picks, empty ones never. */
  const filled = computed(() => {
    const slots = o.quilt()?.layers[0]?.slots ?? {};
    return blockSpaces.value.filter((s) => slots[s.id]?.block);
  });
  /** Every block space where a block may land, by where it sits (layouts other than Straight Set). */
  const spaces = computed<Space[]>(() =>
    (o.generated().unspanned ?? o.generated().slots)
      .filter((s) => s.kind === 'block')
      .map((s) => {
        const [a, b, c, d] = s.transform;
        return { id: s.id, m: middle(s), lin: [a, b, c, d], shape: s.shape };
      }),
  );
  /** One space's step across and down, in quilt units (block plus sashing). */
  const step = computed<World>(() => {
    const by = new Map(blockSpaces.value.map((s) => [s.id, middle(s)]));
    let sx = 0,
      sy = 0;
    for (const [id, m] of by) {
      const [r, c] = cellOf(id)!;
      const right = by.get(`b:r${r}c${c + 1}`),
        down = by.get(`b:r${r + 1}c${c}`);
      if (!sx && right) sx = right[0] - m[0];
      if (!sy && down) sy = down[1] - m[1];
    }
    const s = blockSpaces.value[0]?.size ?? [1, 1];
    return [sx || s[0], sy || s[1]];
  });

  const set = (ids: Iterable<string>) => (editor.spaceSel = [...new Set(ids)]);
  const clear = () => set([]);
  /** A tap on a space: pick or unpick it. */
  function tap(id: string) {
    if (!filled.value.some((s) => s.id === id)) return clear();
    const s = new Set(picked.value);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    set(s);
  }
  // Spaces that go (layout changed, blocks moved by undo) leave the selection.
  watch(blockSpaces, (spaces) => {
    const ids = new Set(spaces.map((s) => s.id));
    if (editor.spaceSel.some((id) => !ids.has(id)))
      set(editor.spaceSel.filter((id) => ids.has(id)));
  });
  onBeforeUnmount(clear);

  type Drag =
    | { kind: 'box'; a: World; b: World; base: string[] }
    | { kind: 'move'; a: World; by: [number, number]; v: World; anchor: string };
  const drag = ref<Drag | null>(null);
  function boxPick(d: Extract<Drag, { kind: 'box' }>) {
    const [x0, x1] = [Math.min(d.a[0], d.b[0]), Math.max(d.a[0], d.b[0])];
    const [y0, y1] = [Math.min(d.a[1], d.b[1]), Math.max(d.a[1], d.b[1])];
    const inside = filled.value.filter((s) => {
      const [x, y] = middle(s);
      return x >= x0 && x <= x1 && y >= y0 && y <= y1;
    });
    set([...d.base, ...inside.map((s) => s.id)]);
  }
  function apply(by: [number, number]) {
    const q = o.quilt();
    if (!q || (!by[0] && !by[1]) || !editor.spaceSel.length) return;
    commit(moveSpaces(q, editor.spaceSel, by, grid.value));
  }
  /** Any other layout: move by `v` in quilt units. */
  function applyBy(v: World) {
    const q = o.quilt();
    if (!q || (!v[0] && !v[1]) || !editor.spaceSel.length) return;
    commit(moveBy(q, editor.spaceSel, v, spaces.value));
  }
  /** Store a move; undo and redo put the selection back as it was before and after. */
  function commit(r: { quilt: Quilt; ids: string[] }) {
    const [before, after] = [[...editor.spaceSel], r.ids];
    o.change(r.quilt, { undo: () => set(before), redo: () => set(after) });
    set(after);
  }
  /** The picked block nearest `p`: the one a drag moves space by space. */
  function anchorAt(p: World): string {
    let best = editor.spaceSel[0]!,
      d = Infinity;
    for (const s of spaces.value) {
      if (!picked.value.has(s.id)) continue;
      const e = Math.hypot(s.m[0] - p[0], s.m[1] - p[1]);
      if (e < d) [best, d] = [s.id, e];
    }
    return best;
  }

  /** The picked spaces' outlines, shifted by `by` (rows, columns) or, other layouts, `v`. */
  function outlines(ctx: CanvasRenderingContext2D, by: [number, number], v: World) {
    if (!rows.value) {
      for (const s of blockSpaces.value.filter((x) => picked.value.has(x.id))) {
        const poly = pathPolygon(s.outline, [1, 1]);
        ctx.beginPath();
        poly.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x + v[0], y + v[1]));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      return;
    }
    const [sx, sy] = step.value;
    for (const s of blockSpaces.value.filter((x) => picked.value.has(x.id))) {
      const [a, b, c, d, e, f] = s.transform;
      ctx.save();
      ctx.transform(a, b, c, d, e + by[1] * sx, f + by[0] * sy);
      ctx.beginPath();
      ctx.rect(0, 0, 1, 1);
      ctx.restore();
      ctx.fill();
      ctx.stroke();
    }
  }
  const overlay = computed<CanvasOverlay | undefined>(() => {
    const tool = editor.tool;
    if (!o.active() || (tool !== 'select' && tool !== 'move')) return undefined;
    return {
      decorate: (ctx, px) => {
        const d = drag.value;
        ctx.lineWidth = 2 * px;
        if (d?.kind === 'box') {
          ctx.setLineDash([6 * px, 4 * px]);
          ctx.strokeStyle = '#1976d2';
          ctx.fillStyle = 'rgba(25,118,210,0.08)';
          const [x, y] = [Math.min(d.a[0], d.b[0]), Math.min(d.a[1], d.b[1])];
          ctx.fillRect(x, y, Math.abs(d.b[0] - d.a[0]), Math.abs(d.b[1] - d.a[1]));
          ctx.strokeRect(x, y, Math.abs(d.b[0] - d.a[0]), Math.abs(d.b[1] - d.a[1]));
          ctx.setLineDash([]);
        } else if (d?.kind === 'move' && (d.by[0] || d.by[1] || d.v[0] || d.v[1])) {
          // Where the picked blocks would land.
          ctx.strokeStyle = '#1976d2';
          ctx.fillStyle = 'rgba(25,118,210,0.25)';
          outlines(ctx, d.by, d.v);
        }
      },
      claim: (p) => {
        if (tool === 'select') {
          drag.value = { kind: 'box', a: p, b: p, base: [...editor.spaceSel] };
          return true;
        }
        if (!editor.spaceSel.length) return false;
        drag.value = { kind: 'move', a: p, by: [0, 0], v: [0, 0], anchor: anchorAt(p) };
        return true;
      },
      drag: (p) => {
        const d = drag.value;
        if (d?.kind === 'box') {
          drag.value = { ...d, b: p };
          boxPick(drag.value);
        } else if (d?.kind === 'move' && !rows.value) {
          drag.value = {
            ...d,
            v: snapStep(spaces.value, d.anchor, [p[0] - d.a[0], p[1] - d.a[1]]),
          };
        } else if (d?.kind === 'move') {
          const [sx, sy] = step.value;
          drag.value = {
            ...d,
            by: [Math.round((p[1] - d.a[1]) / sy), Math.round((p[0] - d.a[0]) / sx)],
          };
        }
      },
      end: () => {
        const d = drag.value;
        drag.value = null;
        if (d?.kind === 'move') {
          if (rows.value) apply(d.by);
          else applyBy(d.v);
        }
      },
      cursor: () => (tool === 'move' && editor.spaceSel.length ? 'move' : 'crosshair'),
    };
  });

  const ARROWS: Record<string, [number, number]> = {
    arrowleft: [0, -1],
    arrowright: [0, 1],
    arrowup: [-1, 0],
    arrowdown: [1, 0],
  };
  function onKey(e: KeyboardEvent) {
    if (!o.active() || !['select', 'move', 'rotate', 'flip'].includes(editor.tool)) return;
    if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable]'))
      return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      drag.value = null;
      return clear();
    }
    if ((e.ctrlKey || e.metaKey) && k === 'a' && !['rotate', 'flip'].includes(editor.tool)) {
      e.preventDefault();
      return set(filled.value.map((s) => s.id));
    }
    const a = ARROWS[k];
    if (a && editor.tool === 'move' && editor.spaceSel.length) {
      e.preventDefault();
      if (rows.value) return apply(a);
      // The nearest space that way (screen: right is +x, down is +y).
      const v = stepToward(spaces.value, editor.spaceSel[0]!, [a[1], a[0]]);
      if (v) applyBy(v);
    }
  }
  onMounted(() => window.addEventListener('keydown', onKey));
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey));

  return { overlay, picked, tap, clear, grid, spaces, rows };
}
