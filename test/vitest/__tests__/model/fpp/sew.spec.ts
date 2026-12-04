import { describe, expect, it } from 'vitest';
import { checkOrder, findOrder, growAll, index, joinText, propose, report } from '@/model/fpp/sew';
import { analyze, ordersText } from '@/model/fpp/hyper';
import { kaleidoscope, logCabin, owner85, sawtooth, squareInSquare, tumbling } from './fixtures';

const ids = (b: { patches: { id: string }[] }) => b.patches.map((p) => p.id);

describe('FPP sewing rule (spec 056, prototype I)', () => {
  it('sews a Log Cabin in one section, from the middle out', () => {
    const b = logCabin();
    const order = findOrder(index(b), ids(b));
    expect(order).not.toBeNull();
    expect(checkOrder(index(b), order!).ok).toBe(true);
    expect(propose(b)[0]!.sections).toHaveLength(1);
  });
  it('splits a Kaleidoscope into two halves joined along a straight line', () => {
    const b = kaleidoscope();
    const p = propose(b)[0]!;
    expect(p.sections).toHaveLength(2);
    expect(joinText(report(b, p.sections).tree)).toBe('Join A + B.');
  });
  it('needs sections for a Sawtooth Star and none work for a Tumbling Block', () => {
    expect(propose(sawtooth())[0]!.sections.length).toBeGreaterThan(1);
    expect(propose(tumbling())).toHaveLength(0);
  });
  it('agrees with the hypergraph test on every sample section', () => {
    for (const b of [logCabin(), kaleidoscope(), sawtooth(), squareInSquare()])
      for (const s of propose(b)[0]!.sections) expect(analyze(b, s).ok).toBe(true);
    expect(analyze(tumbling(), ids(tumbling())).ok).toBe(false);
  });
  it('counts orders, and says when there are too many to count', () => {
    const a = analyze(squareInSquare(), ids(squareInSquare()));
    expect(a.ok).toBe(true);
    expect(a.count).toBeGreaterThan(1000);
    expect(ordersText(-1)).toBe('too many sewing orders to count');
  });
  it('gives up on a big design within its deadline instead of hanging', () => {
    const b = owner85();
    expect(b.patches).toHaveLength(85);
    const t = Date.now();
    const r = propose(b, Date.now() + 300);
    expect(Date.now() - t).toBeLessThan(1500);
    expect(r.gaveUp).toBe(true);
    const t2 = Date.now();
    analyze(b, ids(b));
    expect(Date.now() - t2).toBeLessThan(1500);
    expect(growAll(b).flat().sort()).toEqual(ids(b).sort());
  });
});
