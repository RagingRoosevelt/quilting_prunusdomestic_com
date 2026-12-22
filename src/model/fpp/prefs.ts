// FPP editor preferences (app settings `fpp`, spec 056): view settings, snapping, helpers. Stored
// loosely like print preferences and merged over these defaults where used, each value checked.

export type SnapKind = 'nodes' | 'grid' | 'lines' | 'align' | 'hv' | 'angle' | 'edge';
export const SNAP_KINDS: SnapKind[] = ['nodes', 'grid', 'lines', 'align', 'hv', 'angle', 'edge'];
export type DetailMode = 'hough' | 'fit' | 'outline' | 'none';

export interface FppPrefs {
  view: {
    picture: boolean;
    below: boolean;
    pictureOpacity: number;
    patchOpacity: number;
    /** Hide the picture's background (its mask applied). */
    mask: boolean;
    /** The mask brush's size, in screen pixels. */
    brush: number;
    /** While painting the mask: the hidden part shown in this color at this opacity. */
    maskColor: string;
    maskOpacity: number;
    /** Mark lines that meet at a slight bend (almost straight). */
    bends: boolean;
    /** The Rotate tool's step, in degrees. */
    rotStep: number;
  };
  /** Gravity `g` in screen pixels (degrees for `angle`). */
  snap: Record<SnapKind, { on: boolean; g: number }> & {
    step: number;
    /** Grid points every `gridIn` block units (Step), or the block cut into `divisions`. */
    gridMode: 'step' | 'divisions';
    gridIn: number;
    divisions: [number, number];
    /** Shaped blocks: a triangle grid, each side cut into this many steps. */
    perSide: number;
  };
  /** Drawn lines run on to the next line at each free end. */
  runOn: boolean;
  carve: { on: boolean; tol: number; purity: number };
  detail: { mode: DetailMode; band: number; tol: number; simp: number };
  colours: { k: number; labels: boolean };
}

/** The prototype's values (owner, 2026-12-04: "let's go with what it has as defaults for now"). */
export const FPP_DEFAULTS: FppPrefs = {
  view: {
    picture: true,
    below: false,
    pictureOpacity: 0.5,
    patchOpacity: 1,
    mask: true,
    brush: 30,
    maskColor: '#e53935',
    maskOpacity: 0.5,
    bends: false,
    rotStep: 15,
  },
  snap: {
    nodes: { on: true, g: 14 },
    grid: { on: true, g: 10 },
    lines: { on: true, g: 10 },
    align: { on: true, g: 8 },
    hv: { on: true, g: 8 },
    angle: { on: true, g: 4 },
    edge: { on: true, g: 8 },
    step: 15,
    gridMode: 'divisions',
    gridIn: 0.5,
    divisions: [3, 3],
    perSide: 4,
  },
  runOn: true,
  carve: { on: true, tol: 40, purity: 90 },
  detail: { mode: 'hough', band: 10, tol: 40, simp: 4 },
  colours: { k: 8, labels: true },
};

/** Slider ranges, shared by the panels and the checks here. */
export const FPP_RANGES = {
  gravity: [2, 60],
  angle: [1, 22],
  step: [5, 15, 22.5, 30, 45, 90],
  gridIn: [0.0625, 12],
  divisions: [1, 64],
  perSide: [1, 32],
  tol: [5, 150],
  purity: [60, 100],
  band: [2, 40],
  simp: [1, 30],
  k: [2, 16],
} as const;

const obj = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const num = (v: unknown, d: number, [lo, hi]: readonly [number, number]) =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : d;

/** Stored preferences (untrusted) over the defaults: each value kept only when it's valid. */
export function fppPrefs(raw: unknown): FppPrefs {
  const r = obj(raw);
  const D = FPP_DEFAULTS;
  const v = obj(r.view),
    s = obj(r.snap),
    c = obj(r.carve),
    d = obj(r.detail),
    k = obj(r.colours);
  const snap = { ...D.snap };
  for (const kind of SNAP_KINDS) {
    const x = obj(s[kind]);
    snap[kind] = {
      on: bool(x.on, D.snap[kind].on),
      g: num(x.g, D.snap[kind].g, kind === 'angle' ? FPP_RANGES.angle : FPP_RANGES.gravity),
    };
  }
  snap.step = (FPP_RANGES.step as readonly number[]).includes(s.step as number)
    ? (s.step as number)
    : D.snap.step;
  snap.gridIn = num(s.gridIn, D.snap.gridIn, FPP_RANGES.gridIn);
  snap.gridMode =
    s.gridMode === 'step' || s.gridMode === 'divisions' ? s.gridMode : D.snap.gridMode;
  const dv = Array.isArray(s.divisions) ? (s.divisions as unknown[]) : [];
  snap.divisions = [0, 1].map((i) =>
    Math.round(num(dv[i], D.snap.divisions[i]!, FPP_RANGES.divisions)),
  ) as [number, number];
  snap.perSide = Math.round(num(s.perSide, D.snap.perSide, FPP_RANGES.perSide));
  return {
    view: {
      picture: bool(v.picture, D.view.picture),
      below: bool(v.below, D.view.below),
      pictureOpacity: num(v.pictureOpacity, D.view.pictureOpacity, [0, 1]),
      patchOpacity: num(v.patchOpacity, D.view.patchOpacity, [0, 1]),
      mask: bool(v.mask, D.view.mask),
      brush: num(v.brush, D.view.brush, [4, 200]),
      maskColor:
        typeof v.maskColor === 'string' && /^#[0-9a-f]{6}$/i.test(v.maskColor)
          ? v.maskColor
          : D.view.maskColor,
      maskOpacity: num(v.maskOpacity, D.view.maskOpacity, [0, 1]),
      bends: bool(v.bends, D.view.bends),
      rotStep: num(v.rotStep, D.view.rotStep, [1, 90]),
    },
    snap,
    runOn: bool(r.runOn, D.runOn),
    carve: {
      on: bool(c.on, D.carve.on),
      tol: num(c.tol, D.carve.tol, FPP_RANGES.tol),
      purity: num(c.purity, D.carve.purity, FPP_RANGES.purity),
    },
    detail: {
      mode: ['hough', 'fit', 'outline', 'none'].includes(d.mode as string)
        ? (d.mode as DetailMode)
        : D.detail.mode,
      band: num(d.band, D.detail.band, FPP_RANGES.band),
      tol: num(d.tol, D.detail.tol, FPP_RANGES.tol),
      simp: num(d.simp, D.detail.simp, FPP_RANGES.simp),
    },
    colours: {
      k: Math.round(num(k.k, D.colours.k, FPP_RANGES.k)),
      labels: bool(k.labels, D.colours.labels),
    },
  };
}
