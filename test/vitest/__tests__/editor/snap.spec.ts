import { describe, expect, it } from 'vitest';
import { syncedGrid } from '@/editor/snap';

describe('syncedGrid (owner, 2026-12-13: step and divisions kept in step)', () => {
  it('divisions follow a step, a step follows divisions', () => {
    expect(syncedGrid([12, 6], 'in', { step: 2 })).toEqual({ step: 2, divisions: [6, 3] });
    expect(syncedGrid([12, 6], 'in', { step: 5 })).toEqual({ step: 5, divisions: [2, 1] });
    expect(syncedGrid([12, 12], 'in', { divisions: [4, 4] })).toEqual({
      step: 3,
      divisions: [4, 4],
    });
    // 12 / 7 = 1.714… → 1.6875 (1/16 in); back again gives 7.
    const s = syncedGrid([12, 12], 'in', { divisions: [7, 7] }).step;
    expect(s).toBe(1.6875);
    expect(syncedGrid([12, 12], 'in', { step: s }).divisions).toEqual([7, 7]);
    expect(syncedGrid([30, 30], 'cm', { divisions: [7, 7] }).step).toBeCloseTo(4.3);
    expect(syncedGrid([12, 12], 'in', { step: 0.0625 }, 64).divisions).toEqual([64, 64]);
  });
});
