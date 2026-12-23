import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetIdb } from '@/storage/idb';
import {
  DEFAULT_CHOICES,
  destination,
  hasConflicts,
  inventory,
  hasData,
  receiver,
  records,
  type MoveRecord,
} from '@/storage/move';
import { putMine, putPack, loadLibraries } from '@/storage/libraries';
import { putDraft, getDraft, unsavedDrafts } from '@/storage/drafts';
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

  /** The old address's data as records, then a new address that already has some of it. */
  async function scene() {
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

    // The new address, already used: its settings, a library item, its own draft of the project.
    fresh();
    localStorage.setItem(STORAGE_KEY, '{"author":"new"}');
    await putMine(
      lib([
        ['b', 1],
        ['c', 1],
      ]),
    );
    await putDraft({ ...old, project: { ...old.project, name: 'Changed here' } }, true, 200);
    const r = receiver();
    for (const s of sent) await r.take(s);
    return { r, old, pic };
  }

  const mineItems = async () =>
    (await loadLibraries()).mine!.items.map((i) => [i.data.id, i.data.revision]).sort();

  it('asks about what is at both addresses, and by default keeps both drafts', async () => {
    const { r, old, pic } = await scene();
    // Only at the old address: arrives at once.
    expect(localStorage.getItem('rrq.other')).toBe('from-old');
    expect(await imageIds()).toEqual([pic]);
    expect(await r.finish()).toEqual({
      settings: true,
      drafts: ['Old quilt'],
      libraryItems: ['b'],
      packs: [],
    });
    const got = await r.apply(DEFAULT_CHOICES);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"author":"old"}');
    // b: the higher revision (the old address's 2); c stays; a arrives.
    expect(await mineItems()).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 1],
    ]);
    expect((await loadLibraries()).packs.map((p) => p.id)).toEqual(['pack.one']);
    expect((await getDraft(old.project.id))?.name).toBe('Changed here');
    const names = (await unsavedDrafts()).map((d) => d.name).sort();
    expect(names).toEqual(['Changed here', 'Old quilt (from the old address)']);
    expect(got).toMatchObject({
      settings: 'taken',
      libraryItems: 2,
      packs: 1,
      drafts: 1,
      images: 1,
    });
  });

  it("keeps this address's when asked", async () => {
    const { r, old } = await scene();
    await r.finish();
    const got = await r.apply({ settings: 'here', drafts: 'here', library: 'here', packs: 'here' });
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"author":"new"}');
    expect(await mineItems()).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 1],
    ]);
    expect((await unsavedDrafts()).map((d) => d.name)).toEqual(['Changed here']);
    expect((await getDraft(old.project.id))?.name).toBe('Changed here');
    expect(got.settings).toBe('kept');
  });

  it("takes the old address's when asked", async () => {
    const { r, old } = await scene();
    await r.finish();
    await r.apply({ settings: 'old', drafts: 'old', library: 'old', packs: 'old' });
    expect((await getDraft(old.project.id))?.name).toBe('Old quilt');
    expect(await mineItems()).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 1],
    ]);
  });

  it('asks nothing when the new address is new', async () => {
    localStorage.setItem(STORAGE_KEY, '{"author":"old"}');
    await putMine(lib([['a', 1]]));
    const sent: MoveRecord[] = [];
    for await (const r of records()) sent.push(structuredClone(r));
    fresh();
    const r = receiver();
    for (const s of sent) await r.take(s);
    expect(hasConflicts(await r.finish())).toBe(false);
    const got = await r.apply();
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"author":"old"}');
    expect(got).toMatchObject({ settings: 'taken', libraryItems: 1 });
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
    const stop = receive({ progress: vi.fn(), done: vi.fn(), failed, ask: vi.fn() });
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

describe('links through the old address', () => {
  it('says what a link does, and nothing for the start page', async () => {
    const { linkOf, MOVE_TO } = await import('@/storage/move');
    const at = (rest: string) => new URL(rest, MOVE_TO).href;
    const demos = [{ file: 'traditional-epp.rrq', title: 'Traditional EPP' }];
    expect(linkOf(at('./'))).toBeNull();
    expect(linkOf(at('./?open_demo=traditional-epp.rrq'), demos)).toBe(
      'It opens the Traditional EPP demo.',
    );
    expect(linkOf(at('./?open_gist=abc'))).toBe('It opens a project from a GitHub gist.');
    expect(linkOf(at('libraries?add=https://github.com/a/b'))).toBe(
      'It adds the library at https://github.com/a/b.',
    );
    expect(linkOf(at('help/guides/getting-started'))).toBe('It opens a page of the app.');
  });
});

describe('bringing data from the download zip', () => {
  it('reads library, settings and projects from it, and leaves the unreadable out', async () => {
    const { zipRecords, receiver: recv, DEFAULT_CHOICES: D } = await import('@/storage/move');
    const { writeZip } = await import('@/model/zip');
    const { serializeLibrary } = await import('@/model/library-file');
    const { serializeProject } = await import('@/model/io');
    const { toConf, defaults } = await import('@/settings/settings');
    const { builtinLibrary, builtinDoc } = await import('@/content/starter');
    const enc = (s: string) => new TextEncoder().encode(s);
    const built = builtinDoc(await builtinLibrary());
    const items = built.items
      .slice(0, 2)
      .map((i) => ({ type: i.type, data: i.data }) as LibraryDoc['items'][number]);
    const mine = { ...emptyPersonal('me'), id: 'me.lib', items };
    const settings = { ...defaults(), author: 'Old Me' };
    const zip = writeZip([
      { name: 'My library.pdqlib', bytes: enc(serializeLibrary(mine, 'test')) },
      { name: 'Settings.rrqconf', bytes: enc(JSON.stringify(toConf(settings, 'test'))) },
      { name: 'Drafts/One.pdq', bytes: enc(serializeProject(createProject('One'))) },
      { name: 'Recent files/Two.rrq', bytes: enc(serializeProject(createProject('Two'))) },
      { name: 'Broken.pdqconf', bytes: enc('{') },
      { name: 'notes.txt', bytes: enc('ignored') },
    ]);
    const { records: recs, skipped } = await zipRecords(zip);
    expect(recs.map((r) => r.kind).sort()).toEqual(['file', 'file', 'library', 'settings']);
    expect(skipped).toBe(1);
    const r = recv();
    for (const x of recs) await r.take(x);
    await r.finish();
    const got = await r.apply(D);
    expect((await loadLibraries()).mine?.items.length).toBe(2);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).author).toBe('Old Me');
    expect((await unsavedDrafts()).map((d) => d.name).sort()).toEqual(['One', 'Two']);
    expect(got).toMatchObject({ libraryItems: 2, files: 2, settings: 'taken' });
  });
});
