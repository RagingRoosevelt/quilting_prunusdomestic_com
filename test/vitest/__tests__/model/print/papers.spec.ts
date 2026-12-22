import { describe, expect, it } from 'vitest';
import { paperFor, papersFor } from '@/model/print/prefs';

describe('papers', () => {
  it('offers A0 only for an FPP block', () => {
    expect(papersFor(true).some((p) => p.id === 'a0')).toBe(true);
    expect(papersFor(false).some((p) => p.id === 'a0')).toBe(false);
  });
  it("falls back to the units' default when A0 isn't offered", () => {
    expect(paperFor(true, 'a0', 'cm').id).toBe('a0');
    expect(paperFor(false, 'a0', 'cm').id).toBe('a4');
    expect(paperFor(false, 'a0', 'in').id).toBe('letter');
    expect(paperFor(false, 'legal', 'cm').id).toBe('legal');
  });
});
