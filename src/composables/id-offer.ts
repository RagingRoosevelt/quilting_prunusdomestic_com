// After an own item is renamed or gets another author: offer it the id `<author>.<name>` (setting
// `offerIdChange`), showing the current and the new id; every reference follows, and an editor
// open on it moves to the new id.
import { ref } from 'vue';
import { useQuasar } from 'quasar';
import { useRoute, useRouter } from 'vue-router';
import { isLibraryItem } from '@/model/library-items';
import { projectItemIds, proposedId, renameItemId } from '@/model/rename-id';
import { useProjectStore } from '@/stores/project';
import { useSettingsStore } from '@/stores/settings';

/** While an open item's id changes: editors don't take its old id going missing for a delete. */
export const movingId = ref(false);

export function useIdOffer() {
  const $q = useQuasar();
  const route = useRoute();
  const router = useRouter();
  const project = useProjectStore();
  const app = useSettingsStore();
  return function offerId(id: string | undefined) {
    const doc = project.doc;
    if (!id || !doc || project.readOnly || !app.settings.offerIdChange) return;
    const p = doc.project;
    const item = [
      ...p.blocks,
      ...p.palette.colors,
      ...p.palette.fabrics,
      ...(p.palette.collections ?? []),
      ...(p.eppShapes ?? []),
      ...(p.rosettes ?? []),
    ].find((x) => x.id === id);
    if (!item || isLibraryItem(item) || !id.includes('.')) return;
    const author = (item as { author?: string }).author ?? p.author ?? app.settings.author;
    const to = proposedId(id, author, item.notecard.name, projectItemIds(doc));
    if (to === id) return;
    $q.dialog({
      title: 'Change the ID too?',
      message: `The ID follows the name and author, so shared copies are easy to tell apart.\n\nCurrent ID: ${id}\nNew ID: ${to}`,
      class: 'rrq-pre-line',
      ok: { label: 'Change ID', color: 'primary', noCaps: true },
      cancel: { label: 'Keep it', flat: true, noCaps: true },
    }).onOk(() => void move(id, to));
  };
  async function move(id: string, to: string) {
    if (!project.doc || projectItemIds(project.doc).has(to)) return;
    const open = route.params.id === id;
    movingId.value = open;
    project.change((d) => renameItemId(d, id, to));
    try {
      if (open)
        await router.replace({ path: route.path.replace(/[^/]+$/, to), query: route.query });
    } finally {
      movingId.value = false;
    }
  }
}
