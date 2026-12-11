import { describe, expect, it } from 'vitest';
import { parseQuery, prefixGhost, searchEntries, type SearchEntry } from '@/model/search';

const E: SearchEntry[] = [
  { kind: 'quilt', label: 'Sampler quilt' },
  { kind: 'block', label: 'Ohio Star' },
  { kind: 'fpp', label: 'Pine tree' },
  { kind: 'shape', label: 'Hexagon' },
  { kind: 'app', label: 'Sketchbook: Quilts' },
  { kind: 'action', label: 'New quilt' },
  { kind: 'help', label: 'Designing a quilt' },
  { kind: 'app', label: 'Libraries' },
];
const labels = (q: string) => searchEntries(E, q).map((e) => e.label);

describe('search', () => {
  it('reads prefixes; anything else is words', () => {
    expect(parseQuery('block: star')).toEqual({
      kinds: ['block', 'fpp', 'shape', 'rosette'],
      words: ['star'],
    });
    expect(parseQuery('?:quilt')).toEqual({ kinds: ['help'], words: ['quilt'] });
    expect(parseQuery('Do: New').kinds).toEqual(['action']);
    expect(parseQuery('foo: bar')).toEqual({ kinds: null, words: ['foo:', 'bar'] });
  });

  it('puts places and tabs first, then actions, then items; help only when asked', () => {
    expect(labels('quilt')).toEqual(['Sketchbook: Quilts', 'New quilt', 'Sampler quilt']);
    expect(labels('help: quilt')).toEqual(['Designing a quilt']);
  });

  it('narrows by prefix; block: covers FPP blocks and shapes too', () => {
    expect(labels('block:')).toEqual(['Ohio Star', 'Pine tree', 'Hexagon']);
    expect(labels('fpp:')).toEqual(['Pine tree']);
    expect(labels('project:')).toEqual(['Sampler quilt', 'Ohio Star', 'Pine tree', 'Hexagon']);
    expect(labels('app: lib')).toEqual(['Libraries']);
  });

  it('ranks a label that starts with the query first, then word starts, then anywhere', () => {
    const e: SearchEntry[] = [
      { kind: 'block', label: 'Barn star' },
      { kind: 'block', label: 'Starry night' },
      { kind: 'block', label: 'Lonestar' },
    ];
    expect(searchEntries(e, 'star').map((x) => x.label)).toEqual([
      'Starry night',
      'Barn star',
      'Lonestar',
    ]);
    expect(searchEntries(e, 'night star').map((x) => x.label)).toEqual(['Starry night']);
  });

  it('offers the rest of a prefix being typed', () => {
    expect(prefixGhost('bl')).toBe('ock: ');
    expect(prefixGhost('Qu')).toBe('ilt: ');
    expect(prefixGhost('quilt')).toBe(': ');
    expect(prefixGhost('a')).toBe('pp: ');
    expect(prefixGhost('?')).toBe(': ');
    expect(prefixGhost('quilt:')).toBe('');
    expect(prefixGhost('bl x')).toBe('');
    expect(prefixGhost('zz')).toBe('');
    expect(prefixGhost('p')).toBe('roject: ');
    expect(prefixGhost('pa')).toBe('lette: ');
  });
});
