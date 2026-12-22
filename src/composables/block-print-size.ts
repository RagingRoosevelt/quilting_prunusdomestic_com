// A block's size for printing (spec 010) and 3D templates (spec 027): its own, or one of its saved
// print sizes (`block.printSizes`, owner 2026-12-18: not the sizes it has in quilts), each with its
// own template places across sheets. "New size" adds one. Where the block can't be changed (a
// library block, a read-only project) a new size lasts while the print tab is open. `active`
// false: no block (other print kinds). `doc`: where the block is (a library block opens in a view
// of its library).
import { computed, ref } from 'vue';
import { isLibraryItem } from '@/model/library-items';
import { fmtLen } from '@/model/print/format';
import type { RrqDoc } from '@/model/schema/project';
import { newId } from '@/model/ids';
import { useProjectStore } from '@/stores/project';

export function useBlockPrintSize(
  blockId: () => string,
  active: () => boolean = () => true,
  doc: () => RrqDoc | null | undefined = () => undefined,
) {
  const project = useProjectStore();
  const units = computed(() => (doc() ?? project.doc)?.units ?? 'in');
  const block = computed(() =>
    active() ? (doc() ?? project.doc)?.project.blocks.find((b) => b.id === blockId()) : undefined,
  );
  /** Kept with the block: the open project's own, not read-only. */
  const canSave = computed(
    () =>
      !!block.value &&
      !project.readOnly &&
      !isLibraryItem(block.value) &&
      (!doc() || doc() === project.doc),
  );
  const fmtSize = (s: readonly [number, number]) =>
    `${fmtLen(s[0], units.value)} × ${fmtLen(s[1], units.value)}`;
  const saved = computed(() => block.value?.printSizes ?? []);
  /** A size not kept (the block can't be changed). */
  const unsaved = ref<[number, number] | null>(null);
  const sizeOptions = computed(() => [
    ...(block.value ? [{ value: 'own', label: `Block size (${fmtSize(block.value.size)})` }] : []),
    ...saved.value.map((s) => ({ value: s.id, label: fmtSize(s.size) })),
    ...(unsaved.value ? [{ value: 'unsaved', label: fmtSize(unsaved.value) }] : []),
    { value: 'new', label: 'New size' },
  ]);
  const picked = ref('own');
  /** The size picked (gone: the block's own). */
  const sizeSource = computed({
    get: () =>
      picked.value === 'own' ||
      (picked.value === 'unsaved' && unsaved.value) ||
      saved.value.some((s) => s.id === picked.value)
        ? picked.value
        : 'own',
    set: (v: string) => {
      if (v !== 'new') {
        picked.value = v;
        return;
      }
      const size: [number, number] = block.value ? [...block.value.size] : [10, 10];
      if (!canSave.value) {
        unsaved.value = size;
        picked.value = 'unsaved';
        return;
      }
      const id = newId();
      const b = blockId();
      project.change((d) => {
        const x = d.project.blocks.find((y) => y.id === b);
        if (x) x.printSizes = [...(x.printSizes ?? []), { id, size }];
      });
      picked.value = id;
    },
  });
  /** The picked size's own entry (unset: the block's size). */
  const entry = computed(() => saved.value.find((s) => s.id === sizeSource.value));
  /** The chosen size. */
  const size = computed<[number, number]>(() =>
    entry.value
      ? [...entry.value.size]
      : sizeSource.value === 'unsaved' && unsaved.value
        ? unsaved.value
        : block.value
          ? [...block.value.size]
          : [10, 10],
  );
  /** Width (0) or height (1) of a size of its own. */
  function setDim(k: 0 | 1, v: number) {
    if (sizeSource.value === 'unsaved' && unsaved.value) {
      const c = unsaved.value;
      unsaved.value = k ? [c[0], v] : [v, c[1]];
      return;
    }
    const id = entry.value?.id;
    if (!id) return;
    const b = blockId();
    project.change(
      (d) => {
        const s = d.project.blocks.find((y) => y.id === b)?.printSizes?.find((y) => y.id === id);
        if (s) s.size = k ? [s.size[0], v] : [v, s.size[1]];
      },
      { coalesce: `print-size:${id}` },
    );
  }
  /** A size of its own (not the block's): width and height can be set, and it can be deleted. */
  const own = computed(() => sizeSource.value !== 'own');
  function remove() {
    if (sizeSource.value === 'unsaved') unsaved.value = null;
    else if (entry.value) {
      const id = entry.value.id;
      const b = blockId();
      project.change((d) => {
        const x = d.project.blocks.find((y) => y.id === b);
        if (!x?.printSizes) return;
        x.printSizes = x.printSizes.filter((s) => s.id !== id);
        if (!x.printSizes.length) delete x.printSizes;
      });
    }
    picked.value = 'own';
  }
  /** The saved size picked, whose template places are its own (unset: the block's). */
  const sizeId = computed(() => entry.value?.id);
  return { units, block, sizeOptions, sizeSource, size, own, setDim, remove, sizeId };
}
