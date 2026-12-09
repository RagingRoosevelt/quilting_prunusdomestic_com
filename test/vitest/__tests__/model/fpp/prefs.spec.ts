import { describe, expect, it } from 'vitest';
import { FPP_DEFAULTS, fppPrefs } from '@/model/fpp/prefs';

describe('FPP preferences (spec 056)', () => {
  it('starts from the prototype’s defaults', () => {
    expect(fppPrefs(undefined)).toEqual(FPP_DEFAULTS);
    expect(fppPrefs({}).snap.nodes).toEqual({ on: true, g: 14 });
  });
  it('keeps valid values and drops the rest', () => {
    const p = fppPrefs({
      view: { pictureOpacity: 0.2, below: 'yes' },
      snap: {
        grid: { on: true, g: 30 },
        angle: { g: 90 },
        step: 45,
        gridIn: -1,
        gridMode: 'dots',
        divisions: [5, 0],
      },
      detail: { mode: 'outline', band: 1000 },
      colours: { k: 9.4 },
    });
    expect(p.view.pictureOpacity).toBe(0.2);
    expect(p.view.below).toBe(false);
    expect(p.view.bends).toBe(false);
    expect(p.snap.grid).toEqual({ on: true, g: 30 });
    expect(p.snap.angle.g).toBe(4);
    expect(p.snap.step).toBe(45);
    expect(p.snap.gridIn).toBe(0.5);
    expect(p.snap.gridMode).toBe('divisions');
    expect(p.snap.divisions).toEqual([5, 3]);
    expect(p.detail).toEqual({ mode: 'outline', band: 10, tol: 40, simp: 4 });
    expect(p.colours.k).toBe(9);
  });
});
