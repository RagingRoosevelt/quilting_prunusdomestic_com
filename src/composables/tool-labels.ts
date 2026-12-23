// Toolbar names (owner, 2026-12-18): with the setting on, each toolbar button gets a short name
// beside its icon, made from its accessible name (at most two words, one per line). One watcher
// for every editor's toolbar (`.rail`), so tools added anywhere get names without more code.
import { onBeforeUnmount, watch } from 'vue';
import { useSettingsStore } from '@/stores/settings';

const SKIP = new Set([
  'a',
  'an',
  'the',
  'of',
  'to',
  'selected',
  'this',
  'its',
  'from',
  'with',
  'and',
]);

/** Names chosen by the owner (2026-12-18), by the tool's accessible name. */
const NAMES: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^Paint\b/, () => 'Paint\ncolor'],
  [/^Spray\b/, () => 'Spray\ncolor'],
  [/^(Show|Hide) block names/, () => 'Block\nlabels'],
  [/^(Show|Hide) seam lines/, (m) => `${m[1]}\nseams`],
  [/^Set block\b/, () => 'Place\nblock'],
  [/^Eyedropper\b/, () => 'Pick\ncolor'],
];

/** "Move selected blocks (M)" → "Move\nblocks". */
export function shortLabel(name: string): string {
  for (const [re, f] of NAMES) {
    const m = re.exec(name);
    if (m) return f(m);
  }
  const words = name
    .replace(/\(.*?\)|:.*$|…/g, '')
    .split(/\s+/)
    .filter((w) => w && !SKIP.has(w.toLowerCase()));
  return words
    .slice(0, 2)
    .map((w, i) => (i ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1)))
    .join('\n');
}

function label() {
  for (const btn of document.querySelectorAll<HTMLElement>('.rail .q-btn[aria-label]')) {
    const content = btn.querySelector<HTMLElement>('.q-btn__content');
    if (!content) continue;
    // Buttons that already show text (the zoom percentage) keep just that.
    const own = [...content.childNodes].some(
      (n) =>
        (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) ||
        (n instanceof HTMLElement && n.matches('span.block')),
    );
    const want = own ? null : shortLabel(btn.getAttribute('aria-label') ?? '');
    if (want && content.dataset.label !== want) content.dataset.label = want;
    else if (!want && content.dataset.label) delete content.dataset.label;
  }
}

export function useToolLabels() {
  const settings = useSettingsStore();
  let seen: MutationObserver | null = null;
  let queued = 0;
  const later = () => {
    if (!queued) queued = requestAnimationFrame(() => ((queued = 0), label()));
  };
  watch(
    () => settings.settings.toolLabels,
    (on) => {
      seen?.disconnect();
      seen = null;
      if (!on) return;
      label();
      seen = new MutationObserver(later);
      seen.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['aria-label'],
      });
    },
    { immediate: true },
  );
  onBeforeUnmount(() => seen?.disconnect());
}
