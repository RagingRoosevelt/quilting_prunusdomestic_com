// Poster printing settings (spec 059) of what is being printed: a block's (`block.poster`) or a
// quilt's (`quilt.poster`, data quilt instructions too). Shared by the Print tab's options and its
// preview. Saved only on the open project's own items when it isn't read-only; otherwise (a library
// block, a rosette, the Tests tab's documents) changes last while the app is open.
import { computed, ref } from 'vue';
import { useProjectStore } from '@/stores/project';
import { isLibraryItem } from '@/model/library-items';
import { posterDefaults, type PosterAids } from '@/model/print/poster';
import type { PosterPrint } from '@/model/schema/block';
import type { RrqDoc } from '@/model/schema/project';

type Kind = 'block' | 'quilt' | 'steps' | 'rosette';

/** Places dragged but not saved, by what is printed and template (`kind|id|key`). */
const live = ref(new Map<string, [number, number]>());
/** Turns not saved, as `live`. */
const liveTurns = ref(new Map<string, number>());
/** Aids changed where they can't be saved (a library block, a read-only project), by `kind|id`. */
const liveAids = ref(new Map<string, Partial<PosterAids>>());

export function usePoster(k: () => Kind, i: () => string, doc: () => RrqDoc | null | undefined) {
  const project = useProjectStore();
  /** The block or quilt the settings are kept on, in `d`. */
  const owner = (d: RrqDoc | null | undefined) => {
    if (!d) return undefined;
    if (k() === 'block') return d.project.blocks.find((x) => x.id === i());
    if (k() === 'quilt' || k() === 'steps') return d.project.quilts.find((x) => x.id === i());
    return undefined;
  };
  const saved = computed<PosterPrint | undefined>(() => owner(doc())?.poster);
  const aids = computed<PosterAids>(() => ({
    ...(saved.value ?? posterDefaults(doc()?.units ?? 'in')),
    ...liveAids.value.get(`${k()}|${i()}`),
  }));
  /** Kept with the item: the open project's own (not a library item), not read-only. */
  const canSave = computed(() => {
    const o = owner(project.doc);
    return !!o && !project.readOnly && !isLibraryItem(o) && (!doc() || doc() === project.doc);
  });
  const liveKey = (key: string) => `${k()}|${i()}|${key}`;
  /** A template's place on its page grid: dragged, saved, or none (the fewest sheets). */
  const offsetOf = (key: string): [number, number] | undefined =>
    live.value.get(liveKey(key)) ?? saved.value?.offsets?.[key];
  function setAids(patch: Partial<PosterAids>) {
    if (!canSave.value) {
      const key = `${k()}|${i()}`;
      liveAids.value = new Map(liveAids.value).set(key, { ...liveAids.value.get(key), ...patch });
      return;
    }
    project.change((d) => {
      const o = owner(d);
      if (o) o.poster = { ...(o.poster ?? posterDefaults(d.units)), ...patch };
    });
  }
  /** While dragging: shown, not saved. */
  function drag(key: string, off: [number, number]) {
    live.value = new Map(live.value).set(liveKey(key), off);
  }
  /** Save a template's place (null: back to the fewest sheets). */
  function setOffset(key: string, off: [number, number] | null) {
    const m = new Map(live.value);
    if (!canSave.value) {
      if (off) m.set(liveKey(key), off);
      else m.delete(liveKey(key));
      live.value = m;
      return;
    }
    m.delete(liveKey(key));
    live.value = m;
    project.change((d) => {
      const o = owner(d);
      if (!o) return;
      const p: PosterPrint = o.poster ?? posterDefaults(d.units);
      const offsets = { ...(p.offsets ?? {}) };
      if (off) offsets[key] = [off[0], off[1]];
      else delete offsets[key];
      o.poster = { ...p, offsets };
    });
  }
  /** A template's turn on its page grid (degrees clockwise). */
  const turnOf = (key: string): number =>
    liveTurns.value.get(liveKey(key)) ?? saved.value?.turns?.[key] ?? 0;
  /** Save several templates' places at once, and one's turn (one undo step). */
  function setOffsets(
    list: readonly (readonly [string, [number, number]])[],
    turn?: { key: string; deg: number },
  ) {
    const m = new Map(live.value);
    if (!canSave.value) {
      for (const [key, off] of list) m.set(liveKey(key), off);
      live.value = m;
      if (turn) liveTurns.value = new Map(liveTurns.value).set(liveKey(turn.key), turn.deg);
      return;
    }
    for (const [key] of list) m.delete(liveKey(key));
    live.value = m;
    project.change((d) => {
      const o = owner(d);
      if (!o) return;
      const p: PosterPrint = o.poster ?? posterDefaults(d.units);
      const offsets = { ...(p.offsets ?? {}) };
      for (const [key, off] of list) offsets[key] = [off[0], off[1]];
      const turns = { ...(p.turns ?? {}) };
      if (turn) {
        if (turn.deg) turns[turn.key] = turn.deg;
        else delete turns[turn.key];
      }
      o.poster = { ...p, offsets, ...(Object.keys(turns).length ? { turns } : {}) };
      if (!Object.keys(turns).length) delete o.poster.turns;
    });
  }
  /** Templates back to their automatic places (one undo step). */
  function resetOffsets(keys: string[]) {
    const m = new Map(live.value);
    for (const key of keys) m.delete(liveKey(key));
    live.value = m;
    if (!canSave.value) return;
    project.change((d) => {
      const o = owner(d);
      if (!o?.poster?.offsets) return;
      const offsets = { ...o.poster.offsets };
      for (const key of keys) delete offsets[key];
      o.poster = { ...o.poster, offsets };
    });
  }
  return { aids, canSave, offsetOf, turnOf, setAids, drag, setOffset, setOffsets, resetOffsets };
}
