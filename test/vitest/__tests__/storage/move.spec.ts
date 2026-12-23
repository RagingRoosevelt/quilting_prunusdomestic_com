import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetIdb } from '@/storage/idb';
import {
  destination,
  inventory,
  hasData,
  receiver,
  records,
  type MoveRecord,
} from '@/storage/move';
import { putMine, putPack, loadLibraries } from '@/storage/libraries';
import { putDraft, getDraft } from '@/storage/drafts';
import { putImage, imageIds } from '@/storage/images';
import { emptyPersonal } from '@/model/library';
import { createProject } from '@/model/new-project';
import type { LibraryDoc } from '@/model/schema/library';
import { STORAGE_KEY } from '@/settings/settings';

const fresh = () => {
  globalThis.indexedDB = new IDBFactory();
  resetIdb();
  localStorage.clear();
};
beforeEach(fresh);

/** A My library with blocks of these ids (only what the merge reads). */
const lib = (ids: [string, number][], id = 'me.lib'): LibraryDoc => ({
  ...emptyPersonal('me'),
  id,
  items: ids.map(([i, revision]) => ({ type: 'block', data: { id: i, revision } })) as never,
});

describe('moving to the new address', () => {
  it('keeps path, query and hash, less the old base path', () => {
    const to = 'https://new.example/';
    const at = (pathname: string, search = '', hash = '') =>
      destination({ pathname, search, hash }, '/RRQuilts/', to);
    expect(at('/RRQuilts/libraries', '?add=https://github.com/a/b&ref=v1', '#x')).toBe(
      'https://new.example/libraries?add=https://github.com/a/b&ref=v1#x',
    );
    expect(at('/RRQuilts/', '?open_gist=abc')).toBe('https://new.example/?open_gist=abc');
    expect(at('/RRQuilts')).toBe('https://new.example/');
    expect(at('/RRQuilts/help/guides/getting-started')).toBe(
      'https://new.example/help/guides/getting-started',
    );
  });

  it('sees no data in an empty browser', async () => {
    expect(hasData(await inventory())).toBe(false);
    localStorage.setItem('rrq.dev.checklist', '{}'); // the Tests tab's own: not app data
    expect(hasData(await inventory())).toBe(false);
  });

  it('hands everything over and merges it, never deleting', async () => {
    // The old address.
    localStorage.setItem(STORAGE_KEY, '{"author":"old"}');
    localStorage.setItem('rrq.other', 'from-old');
    await putMine(
      lib([
        ['a', 1],
        ['b', 2],
      ]),
    );
    await putPack({ ...lib([['p', 1]], 'pack.one'), kind: 'pack' });
    const old = createProject('Old quilt');
    await putDraft(old, true, 100);
    const pic = await putImage(new Uint8Array([1, 2, 3]), {
      type: 'image/webp',
      width: 1,
      height: 1,
    });
    const inv = await inventory();
    expect([inv.mine, inv.packs, inv.drafts.length, inv.images, inv.settings]).toEqual([
      2,
      1,
      1,
      1,
      true,
    ]);
    const sent: MoveRecord[] = [];
    for await (const r of records()) sent.push(structuredClone(r));
    expect(sent.at(-1)?.kind).toBe('image'); // pictures last

    // The new address, already used: its settings, a library item, a newer draft of the project.
    fresh();
    localStorage.setItem(STORAGE_KEY, '{"author":"new"}');
    await putMine(
      lib([
        ['b', 1],
        ['c', 1],
      ]),
    );
    await putDraft({ ...old, project: { ...old.project, name: 'Newer here' } }, true, 200);
    const r = receiver();
    for (const s of sent) await r.take(s);
    const got = await r.finish();

    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"author":"new"}');
    expect(localStorage.getItem('rrq.other')).toBe('from-old');
    expect(got.settings).toBe('kept');
    const libs = await loadLibraries();
    const items = libs.mine!.items.map((i) => [i.data.id, i.data.revision]);
    // b: the higher revision wins (the old address's 2); c stays; a arrives.
    expect(items.sort()).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 1],
    ]);
    expect(libs.packs.map((p) => p.id)).toEqual(['pack.one']);
    expect((await getDraft(old.project.id))?.name).toBe('Newer here');
    expect(await imageIds()).toEqual([pic]);
    expect(got).toMatchObject({ libraryItems: 1, packs: 1, drafts: 0, images: 1, skipped: 0 });
  });

  it('leaves damaged pieces behind', async () => {
    const r = receiver();
    await r.take({
      kind: 'image',
      value: {
        id: 'not-the-hash',
        bytes: new Uint8Array([9]).buffer,
        type: 'image/png',
        width: 1,
        height: 1,
      },
    });
    await r.take({ kind: 'file', name: 'x', text: 'not json' });
    expect(r.got.skipped).toBe(2);
    expect(await imageIds()).toEqual([]);
  });
});

describe('receiving a move', () => {
  it('stops after a minute with nothing from the old address', async () => {
    const { vi } = await import('vitest');
    const { receive } = await import('@/storage/move');
    vi.useFakeTimers();
    const opener = { postMessage: vi.fn() };
    Object.defineProperty(window, 'opener', { value: opener, configurable: true });
    const failed = vi.fn();
    const stop = receive({ progress: vi.fn(), done: vi.fn(), failed });
    expect(opener.postMessage).toHaveBeenCalled(); // said ready
    vi.advanceTimersByTime(59_000);
    expect(failed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(failed).toHaveBeenCalledWith(expect.stringContaining('stopped sending'));
    stop();
    vi.useRealTimers();
    Object.defineProperty(window, 'opener', { value: null, configurable: true });
  });
});
