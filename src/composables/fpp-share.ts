// Sharing an FPP block (spec 056): a `.rrqbl` export or adding it to My library asks whether its
// reference picture goes too.
import { useQuasar } from 'quasar';
import type { Block } from '@/model/schema/block';

/** The block without its reference picture (it stays an FPP block). Where the picture sat is
 *  kept (`placed`, no image or file name), so adding the same picture again puts it back. */
export function withoutReference<B extends Block>(b: B): B {
  if (b.kind !== 'seam' || !b.fpp?.reference) return b;
  const { reference: r, ...fpp } = b.fpp;
  return {
    ...b,
    fpp: {
      ...fpp,
      placed: {
        width: r.source.width,
        height: r.source.height,
        frame: r.frame,
        ...(r.rotate ? { rotate: r.rotate } : {}),
      },
    },
  };
}

/** Ask whether to include an FPP block's reference picture: true to include (or it has none). */
export function useReferenceChoice() {
  const $q = useQuasar();
  return (b: Block): Promise<boolean> =>
    new Promise((resolve) => {
      if (b.kind !== 'seam' || !b.fpp?.reference) return resolve(true);
      $q.dialog({
        title: 'Include the reference picture?',
        message: `“${b.notecard.name}” was drawn over a picture. Include the picture with the block?`,
        ok: { label: 'Include it', flat: true, noCaps: true },
        cancel: { label: 'Leave it out', flat: true, noCaps: true },
        persistent: true,
      })
        .onOk(() => resolve(true))
        .onCancel(() => resolve(false));
    });
}
