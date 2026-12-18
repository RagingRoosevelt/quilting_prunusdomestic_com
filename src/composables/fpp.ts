// An FPP block's editor state (spec 056), shared by its canvas and sidebar: the outline and patches
// in block units, the reference picture and its work image, suggestions (carving, picture edges,
// sections), checks and status. Everything derived is cached per block object (edits make a new one).
import { Dark } from 'quasar';
import {
  carveOnly,
  carveSet,
  contrastInks,
  LINE_INKS,
  mergeCarve,
  nextCarve,
} from '@/model/fpp/carve-lines';
import { computed, type ComputedRef } from 'vue';
import type { Drawing, SeamBlock } from '@/model/schema/block';
import { lattice, SHAPE_OUTLINE } from '@/model/blocks/shape';
import { blockPolygons } from '@/render/hit';
import { fppPictureTick, pictureOf, workOf } from '@/render/fpp-picture';
import { applyMask } from '@/render/fpp-mask';
import { fppPrefs, type FppPrefs } from '@/model/fpp/prefs';
import {
  fromDrawing,
  lineCrossings,
  looseEnds,
  nearMisses,
  slightBends,
  segs as graphSegs,
  toDrawing,
  type Graph,
} from '@/model/fpp/graph';
import { sides, type Seg } from '@/model/fpp/geom';
import type { FppShape, Pt } from '@/model/fpp/sew';
import { growAll, propose, report, yJunctions } from '@/model/fpp/sew';
import { analyze } from '@/model/fpp/hyper';
import { carveSuggestions, type Cut } from '@/model/fpp/carve';
import { edgeLines, houghSegments, type EdgeLine } from '@/model/fpp/detail';
import type { Mapping, Work } from '@/model/fpp/picture';
import { forChecking, labelsOf, sectionPatches } from '@/model/fpp/sections';
import { newId } from '@/model/ids';
import { useSettingsStore } from '@/stores/settings';
import { useEditorStore } from '@/stores/editor';

export interface FppPatch {
  id: string;
  poly: Pt[];
  /** Label point (centroid). */
  m: Pt;
}

export function useFpp(o: {
  block: () => SeamBlock | undefined;
  /** A drawing change (patches re-derived, one undo step). */
  apply: (d: Drawing, carve?: string[]) => void;
}) {
  const app = useSettingsStore();
  const editor = useEditorStore();
  const prefs = computed<FppPrefs>(() => fppPrefs(app.settings.fpp));
  /** Change one preference group (merged over the stored ones). */
  function setPrefs<K extends keyof FppPrefs>(k: K, v: FppPrefs[K]) {
    app.settings.fpp = { ...prefs.value, [k]: v };
  }
  // What the costly helpers read, each kept the same until it changes: an opacity slider dragged
  // (view prefs) doesn't redo the picture's work image, mask or suggestions.
  const maskOn = computed(() => prefs.value.view.mask);
  const perSide = computed(() => prefs.value.snap.perSide);
  const bendsOn = computed(() => prefs.value.view.bends);
  const detailMode = computed(() => prefs.value.detail.mode);
  const carvePrefs = computed<FppPrefs['carve']>((old) => {
    const n = prefs.value.carve;
    return old && JSON.stringify(old) === JSON.stringify(n) ? old : n;
  });

  const size = computed<[number, number]>(() => o.block()?.size ?? [1, 1]);
  /** The block's outline, block units. */
  const outline = computed<Pt[]>(() => {
    const b = o.block();
    if (!b) return [];
    const [w, h] = b.size;
    return b.shape
      ? SHAPE_OUTLINE[b.shape].map(([x, y]): Pt => [x * w, y * h])
      : [
          [0, 0],
          [w, 0],
          [w, h],
          [0, h],
        ];
  });
  /** Every line of the drawing, to edit. */
  function fullGraph(): Graph {
    const b = o.block()!;
    return fromDrawing(b.drawing, b.size, outline.value, () => newId());
  }
  const carveIds = computed(() => o.block()?.fpp?.carve);
  const inCarve = () => editor.blockMode === 'draw' && editor.fppStep === 'carve';
  /** A working copy of the drawing to edit (commit it with `commit`): in Carve, its carve lines. */
  function graph(): Graph {
    const g = fullGraph();
    return inCarve() ? carveOnly(g, carveSet(g, carveIds.value)) : g;
  }
  /** Carve lines (ids) of the drawing as it is. */
  const carveLines = computed(() => {
    const b = o.block();
    return b ? carveSet(fullGraph(), carveIds.value) : new Set<string>();
  });
  const tol = () => 1e-4 * Math.max(...size.value);
  /** A node this many `tol` off a line counts as meant to be on it (0.01 in on a 4 in block). */
  const NEAR = 25;
  function commit(g: Graph, carve?: string[]) {
    const full = fullGraph();
    const c = inCarve();
    const next = c ? mergeCarve(full, g, carveSet(full, carveIds.value), tol()) : g;
    o.apply(toDrawing(next, size.value), carve ?? nextCarve(full, carveIds.value, next, c, tol()));
  }
  /** The drawing as it is (read-only view). */
  const current = computed(() => (o.block() ? graph() : null));

  const patches = computed<FppPatch[]>(() => {
    const b = o.block();
    if (!b) return [];
    const [w, h] = b.size;
    return blockPolygons(b).map(({ id, poly }) => {
      const pts = poly.map(([x, y]): Pt => [x * w, y * h]);
      return { id, poly: pts, m: centroidOf(pts) };
    });
  });
  const shape = computed<FppShape>(() => ({ size: size.value, patches: patches.value }));
  /** A shaped block's triangle grid (as the block editor's), `perSide` steps per side. */
  const lat = computed(() => {
    const b = o.block();
    return b?.shape ? lattice(b.shape, b.size, perSide.value) : undefined;
  });

  // --- The reference picture ---
  const reference = computed(() => o.block()?.fpp?.reference);
  /** Where a picture left out of a shared copy sat (no picture now). */
  const placed = computed(() => o.block()?.fpp?.placed);
  const picture = computed(() => {
    void fppPictureTick.value;
    const r = reference.value;
    if (!r) return undefined;
    // A new object each load step, so what shows it sees the picture arrive.
    const e = pictureOf(r.image);
    return { bitmap: e.bitmap, failed: e.failed };
  });
  /** The mask's decoded image, if there is one and it has loaded. */
  const mask = computed(() => {
    void fppPictureTick.value;
    const m = reference.value?.mask;
    return m ? pictureOf(m).bitmap : undefined;
  });
  /** The picture as drawn: with its mask applied when hiding the background is on. */
  const shown = computed<CanvasImageSource | undefined>(() => {
    const bm = picture.value?.bitmap,
      r = reference.value;
    if (!bm || !r) return undefined;
    if (!maskOn.value || !r.mask || !mask.value) return bm;
    return applyMask(bm, mask.value, `${r.image.sha256}:${r.mask.sha256}`);
  });
  const work = computed<Work | undefined>(() => {
    void fppPictureTick.value;
    const r = reference.value;
    if (!r || !picture.value?.bitmap) return undefined;
    // What the helpers read follows what shows: hidden background left out.
    return maskOn.value && r.mask ? workOf(r.image, r.mask) : workOf(r.image);
  });
  /** Carve and detail line colors, picked to stand out on the picture. */
  const inks = computed(() => {
    const w = work.value;
    if (w) return contrastInks(w.rgb, w.keep);
    return Dark.isActive ? { carve: '#ce93d8', detail: '#80cbc4' } : LINE_INKS;
  });
  /** The picture's frame in block units. */
  const frame = computed(() => {
    const r = reference.value;
    if (!r) return null;
    const [w, h] = size.value;
    return {
      x: r.frame.x * w,
      y: r.frame.y * h,
      w: r.frame.w * w,
      h: r.frame.h * h,
      rot: r.rotate ?? 0,
    };
  });
  const mapping = computed<Mapping | null>(() =>
    frame.value && work.value ? { frame: frame.value, W: work.value.W, H: work.value.H } : null,
  );

  // --- Drawing checks ---
  const drawn = computed<Seg[]>(() =>
    current.value ? [...sides(outline.value), ...graphSegs(current.value)] : [],
  );
  const status = computed(() => {
    const g = current.value;
    if (!g) return null;
    const ids = patches.value.map((p) => p.id);
    const a = ids.length > 1 ? analyze(shape.value, ids) : null;
    return {
      patches: ids.length,
      lines: g.lines.length,
      loose: looseEnds(g).length,
      crossings: lineCrossings(g).length,
      near: nearMisses(g, NEAR * tol()),
      analysis: a,
    };
  });

  // --- Carving and picture-edge suggestions ---
  const carve = computed<{ list: Cut[]; done: Set<string> }>(() => {
    const w = work.value,
      m = mapping.value;
    if (editor.fppStep !== 'carve' || !carvePrefs.value.on || !w || !m)
      return { list: [], done: new Set() };
    return carveSuggestions(
      patches.value.map((p) => ({ key: p.id, poly: p.poly })),
      drawn.value,
      w,
      m,
      size.value,
      carvePrefs.value,
    );
  });
  const edges = computed(() => (work.value ? houghSegments(work.value) : []));
  const detail = computed<EdgeLine[]>(() => {
    const m = mapping.value;
    if (editor.fppStep !== 'detail' || detailMode.value !== 'hough' || !m) return [];
    return edgeLines(edges.value, drawn.value, outline.value, m, size.value);
  });
  /** What a tap on the canvas can add in this step: cuts or picture-edge lines. */
  const suggestions = computed<Seg[]>(() =>
    editor.fppStep === 'carve'
      ? carve.value.list.map((c) => c.seg)
      : editor.fppStep === 'detail'
        ? detail.value.map((d) => d.seg)
        : [],
  );

  // --- Sections ---
  const foundation = computed(() => o.block()?.foundation);
  const labels = computed(() => labelsOf(foundation.value));
  /** Patches without a label: what a proposal sections. */
  const unlabelled = computed(() => patches.value.filter((p) => !labels.value.has(p.id)));
  /**
   * A proposal (Seam hypergraph or Grow sections, picked by a button) of new sections for the
   * unlabelled patches, shown until used or cancelled (`peek`). `stuck`: when none is found, the
   * patches a set-in seam holds (`at`: its Y junctions).
   */
  type S = { list: string[][] | null; gaveUp: boolean; stuck?: string[]; at?: Pt[] };
  const suggestion = computed<S>(() => {
    const { approach, alt, peek, scope, s } = editor.fppPick;
    if (editor.fppStep !== 'sections' || !peek) return { list: null, gaveUp: false };
    // The picked section's patches (its sections proposed afresh), or those without a label (also
    // when the picked section has none yet).
    const own = scope === 'one' ? sectionPatches(foundation.value, s) : [];
    const mineIds = own.length ? new Set(own) : null;
    const free = mineIds ? patches.value.filter((p) => mineIds.has(p.id)) : unlabelled.value;
    const ids = free.map((p) => p.id);
    if (ids.length < 2) return { list: ids.length ? [ids] : null, gaveUp: false };
    const part: FppShape = { size: size.value, patches: free };
    // A Y junction blocks only inside the unlabelled area (patches all round it unlabelled): on
    // its edge, or between patches of one section, it's no reason.
    const why = (stuck: string[]) => {
      const mine = new Set(ids);
      const ys = yJunctions(shape.value).filter((y) => y.ids.every((id) => mine.has(id)));
      if (ys.length)
        return { stuck: [...new Set(ys.flatMap((y) => y.ids))], at: ys.map((y) => y.p) };
      // None inside: with labels, it's the area's shape; without, the parts no cut or order reaches.
      return labels.value.size && !mineIds ? {} : { stuck };
    };
    if (approach === 'grow') return { list: growAll(part, alt), gaveUp: false };
    const deadline = Date.now() + 1500;
    // Only the open patches: the quilter's sections are left as they are, unchecked.
    const a = analyze(part, ids);
    if (a.ok && alt === 0) return { list: [a.order!], gaveUp: false };
    const props = propose(part, deadline);
    const pr = props[(a.ok ? alt - 1 : alt) % Math.max(1, props.length)];
    if (!pr) return { list: null, gaveUp: props.gaveUp, ...why(props.stuck) };
    return {
      list: pr.sections.map((sec) => {
        const r = analyze(part, sec);
        return r.ok ? r.order! : sec;
      }),
      gaveUp: false,
    };
  });
  /** Slight bends in the drawing (almost-straight lines), when they're asked to show. */
  const bends = computed(() =>
    bendsOn.value && current.value
      ? slightBends(current.value, 1e-4 * Math.max(...size.value))
      : [],
  );
  /** Y junctions (three or more seams, none straight on), in the Sections step. */
  const junctions = computed(() =>
    editor.fppStep === 'sections' && patches.value.length > 2 ? yJunctions(shape.value) : [],
  );
  const checks = computed(() =>
    editor.fppStep === 'sections' ? forChecking(foundation.value, shape.value) : [],
  );
  const sectionReport = computed(() => {
    const c = checks.value;
    return c.length
      ? report(
          shape.value,
          c.map((x) => x.order),
        )
      : null;
  });

  return {
    prefs,
    setPrefs,
    size,
    outline,
    graph,
    commit,
    carveLines,
    inks,
    tol,
    current,
    patches,
    shape,
    lattice: lat,
    reference,
    placed,
    picture,
    mask,
    shown,
    work,
    frame,
    mapping,
    drawn,
    status,
    carve,
    detail,
    suggestions,
    foundation,
    labels,
    unlabelled,
    suggestion,
    junctions,
    bends,
    checks,
    sectionReport,
  };
}
export type Fpp = ReturnType<typeof useFpp>;
export type FppRef = ComputedRef<Fpp>;

function centroidOf(poly: Pt[]): Pt {
  let x = 0,
    y = 0,
    A = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const c = p[0] * q[1] - p[1] * q[0];
    A += c;
    x += (p[0] + q[0]) * c;
    y += (p[1] + q[1]) * c;
  });
  return A ? [x / (3 * A), y / (3 * A)] : (poly[0] ?? [0, 0]);
}
