// Search (spec 067): entries a page adds while it's shown (its tabs, named for the open item, and
// its actions), and whether the search dialog is open.
import { onBeforeUnmount, onMounted, ref, shallowReactive } from 'vue';
import type { SearchEntry } from '@/model/search';
import type { SearchKey } from '@/settings/settings';
import type { Router } from 'vue-router';

export interface SearchItem extends SearchEntry {
  run: () => unknown;
}

const pages = shallowReactive(new Map<symbol, () => SearchItem[]>());

/** Offer `items` in search while the calling component is mounted (read when search opens). */
export function useSearchItems(items: () => SearchItem[]) {
  const key = Symbol();
  onMounted(() => pages.set(key, items));
  onBeforeUnmount(() => pages.delete(key));
}

/**
 * An editor's toolbar tools as search actions ("Arc tool"), each picking its tool (and the tab it's
 * on). Every editor lists its rail's tools here, so a tool added to a rail is searchable too.
 */
export function toolItems<T extends string>(
  tools: readonly { id: T; icon: string; label: string }[],
  where: string,
  pick: (id: T) => void,
): SearchItem[] {
  return tools.map((t) => ({
    kind: 'action' as const,
    // "Line (L)" → "Line tool"; "Straighten: tap one line…" → "Straighten tool".
    label: `${t.label.replace(/\s*\(.*?\)|:.*$/g, '').trim()} tool`,
    detail: where,
    icon: t.icon,
    run: () => pick(t.id),
  }));
}

export const pageItems = () => [...pages.values()].flatMap((f) => f());

export const searchOpen = ref(false);

export const SEARCH_KEY_LABELS: Record<SearchKey, string> = {
  '/': '/ (slash)',
  'mod+k': 'Ctrl+K (⌘K on a Mac)',
  'ctrl+space': 'Ctrl+Space',
  'shift+space': 'Shift+Space',
  off: 'None',
};

/** Whether `e` is the search shortcut. Keys that type something wait while typing in a field. */
export function isSearchKey(e: KeyboardEvent, key: SearchKey) {
  const typing = !!(e.target as HTMLElement | null)?.closest?.(
    'input, textarea, select, [contenteditable="true"]',
  );
  const mods = e.ctrlKey || e.metaKey || e.altKey;
  switch (key) {
    case '/':
      return e.key === '/' && !mods && !typing;
    case 'mod+k':
      return (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k';
    case 'ctrl+space':
      return e.ctrlKey && e.key === ' ';
    case 'shift+space':
      return e.shiftKey && e.key === ' ' && !mods && !typing;
    default:
      return false;
  }
}

/** A card-menu action for an editor's item, run by the Project page, where its dialogs are. */
export const projectAction = (
  router: Router,
  kind: 'quilt' | 'block' | 'shape' | 'rosette',
  id: string,
  action: string,
) => router.push({ path: '/project', query: { do: action, kind, id } });
