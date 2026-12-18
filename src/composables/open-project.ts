import { useQuasar } from 'quasar';
import { useRouter } from 'vue-router';
import { draftText, UnreadableDraft } from '@/storage/drafts';
import { exportFile, pickProject } from '@/storage/files';
import { useProjectStore } from '@/stores/project';

/** Run an open action, report problems, and go to the project. */
export function useOpenProject() {
  const $q = useQuasar();
  const router = useRouter();

  async function openWith(action: () => Promise<string[]>) {
    try {
      // Off the project's pages first (search can open from there): they'd draw the old project
      // as it closes.
      if (router.currentRoute.value.path !== '/') await router.push('/');
      const report = await action();
      if (report.length) {
        $q.notify({
          type: 'warning',
          message: `Opened with ${report.length} problem(s): ${report.slice(0, 3).join('; ')}`,
          timeout: 8000,
        });
      }
      await router.push('/project');
    } catch (e) {
      // Unsaved work that can't be opened: kept, and offered as a file to fix by hand.
      const d = e instanceof UnreadableDraft ? e.draft : undefined;
      $q.notify({
        type: 'negative',
        message: (e as Error).message,
        ...(d
          ? {
              caption: 'The unsaved changes are kept. Download them to fix the file by hand.',
              timeout: 0,
              actions: [
                {
                  label: 'Download',
                  color: 'white',
                  handler: () =>
                    void exportFile(`${d.name} (unsaved changes)`, draftText(d), 'rrq'),
                },
                { label: 'Close', color: 'white' },
              ],
            }
          : {}),
      });
    }
  }

  /** Starting something new closes the open project; unsaved work stays in its draft. */
  function confirmLeave(go: () => unknown) {
    const project = useProjectStore();
    if (!project.dirty || project.readOnly) return void go();
    $q.dialog({
      title: `Close "${project.doc!.project.name}"?`,
      message: 'It has unsaved changes. They are kept in a draft you can restore later.',
      cancel: true,
      ok: { label: 'Continue', flat: true },
    }).onOk(go);
  }

  async function newProject() {
    await useProjectStore().newProject();
    await router.push('/project');
  }

  async function openPicked() {
    const picked = await pickProject().catch((e: Error) => {
      $q.notify({ type: 'negative', message: e.message });
      return null;
    });
    if (picked) await openWith(() => useProjectStore().openFile(picked));
  }

  return { openWith, confirmLeave, newProject, openPicked };
}
