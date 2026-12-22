// Search (spec 067): which results a query finds, in what order. Framework-free; the dialog
// (components/SearchDialog.vue) builds the entries.

/** What a result is. `app` = a place or tab; the item kinds are things in the open project. */
export type SearchKind =
  | 'app'
  | 'action'
  | 'quilt'
  | 'block'
  | 'fpp'
  | 'shape'
  | 'rosette'
  | 'palette'
  | 'color'
  | 'fabric'
  | 'help';

export interface SearchEntry {
  kind: SearchKind;
  label: string;
  /** Shown beside the label (where it goes, what it's in); not searched. */
  detail?: string;
  icon?: string;
}

/** Prefixes that narrow a search (FR-008). `block:` is the generic one (owner, 2026-12-10). */
export const PREFIXES: Record<string, SearchKind[]> = {
  app: ['app'],
  do: ['action'],
  action: ['action'],
  // Everything in the open project (owner, 2026-12-11).
  project: ['quilt', 'block', 'fpp', 'shape', 'rosette', 'palette', 'color', 'fabric'],
  quilt: ['quilt'],
  block: ['block', 'fpp', 'shape', 'rosette'],
  fpp: ['fpp'],
  shape: ['shape'],
  rosette: ['rosette'],
  palette: ['palette'],
  color: ['color'],
  fabric: ['fabric'],
  help: ['help'],
  '?': ['help'],
};

/** Without a prefix: everything but help, places and tabs first, then actions, then items. */
const ORDER: SearchKind[] = ['app', 'action'];
const groupOf = (k: SearchKind) => (ORDER.includes(k) ? ORDER.indexOf(k) : ORDER.length);

/** The kinds a query asks for and the words left to match. */
export function parseQuery(query: string): { kinds: SearchKind[] | null; words: string[] } {
  const m = /^\s*([a-z]+|\?)\s*:(.*)$/i.exec(query);
  const kinds = m ? PREFIXES[m[1]!.toLowerCase()] : undefined;
  const rest = kinds ? m![2]! : query;
  return { kinds: kinds ?? null, words: rest.toLowerCase().split(/\s+/).filter(Boolean) };
}

/** 0 = the label starts with the query, 1 = every word starts a word of it, 2 = contained, -1 = no. */
function score(label: string, words: string[]) {
  const l = label.toLowerCase();
  if (!words.every((w) => l.includes(w))) return -1;
  if (l.startsWith(words.join(' '))) return 0;
  const starts = l.split(/[^a-z0-9]+/);
  return words.every((w) => starts.some((s) => s.startsWith(w))) ? 1 : 2;
}

/**
 * The entries a query finds, best first: by group (places and tabs, actions, items), then how well
 * the label matches, then their given order, so a word keeps leading to the same place.
 */
export function searchEntries<T extends SearchEntry>(entries: T[], query: string, max = 50): T[] {
  const { kinds, words } = parseQuery(query);
  const wanted = (e: T) => (kinds ? kinds.includes(e.kind) : e.kind !== 'help');
  return entries
    .map((e, i) => ({ e, i, s: wanted(e) ? score(e.label, words) : -1 }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => groupOf(a.e.kind) - groupOf(b.e.kind) || a.s - b.s || a.i - b.i)
    .slice(0, max)
    .map((x) => x.e);
}

/** The rest of the prefix a query has begun ("bl" → "ock: "), or '' (the first in PREFIXES wins). */
export function prefixGhost(query: string): string {
  if (!/^([a-z]+|\?)$/i.test(query)) return '';
  const q = query.toLowerCase();
  const p = Object.keys(PREFIXES).find((k) => k.startsWith(q));
  return p ? `${p.slice(q.length)}: ` : '';
}
