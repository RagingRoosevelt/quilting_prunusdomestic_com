// Moving to the new address (spec 053). The old address serves a "moving build" of this app that
// reads the quilter's stored data there and hands it, record by record, to the new address over
// postMessage (User Stories 2 and 3). Both sides run this file: the moving build sends, the app at
// the new address receives and merges. Nothing here deletes data on the receiving side.
import { restore } from '@/model/library-file';
import type { LibraryDoc } from '@/model/schema/library';
import { parseProject } from '@/model/io';
import { upgradeNotecards } from '@/model/tags';
import type { PendingData } from '@/model/data-pending';
import { STORAGE_KEY } from '@/settings/settings';
import { idb } from './idb';
import { getDraft, putDraft, type Draft } from './drafts';
import { absorbImages } from './fabric-files';
import { loadLibraries, putMine, putPack } from './libraries';
import type { RecentEntry } from './recent';
import type { StoredImage } from './images';

/** This is the moving build (built with RRQ_MOVING=1). */
export const MOVING = import.meta.env.MOVING === '1';
/** The new address, ending in `/`. */
export const MOVE_TO = import.meta.env.MOVE_TO;
/** Origins of the moving build that the new address accepts data from. */
export const MOVE_FROM = import.meta.env.MOVE_FROM.split(',').filter(Boolean);

/** The same page at the new address: path (less the old base path), query and hash. */
export function destination(
  loc: { pathname: string; search: string; hash: string },
  base: string = import.meta.env.BASE_URL,
  to: string = MOVE_TO,
) {
  const p = loc.pathname;
  const rest = p.startsWith(base)
    ? p.slice(base.length)
    : p === base.slice(0, -1)
      ? ''
      : p.slice(1);
  return new URL(rest + loc.search + loc.hash, to).href;
}

/** localStorage keys this app owns (the Tests tab's own are left behind). */
const ownKey = (k: string) => k.startsWith('rrq.') && !k.startsWith('rrq.dev.');

function storedSettings(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = k && ownKey(k) ? localStorage.getItem(k) : null;
      if (k && v !== null) out[k] = v;
    }
  } catch {
    // Storage blocked: nothing to move.
  }
  return out;
}

const count = async (s: Parameters<typeof idb.keys>[0]) =>
  (await idb.keys(s).catch(() => [] as string[])).length;

export interface Inventory {
  drafts: Draft[];
  recent: RecentEntry[];
  mine: number;
  packs: number;
  images: number;
  pending: number;
  settings: boolean;
}

/** What this browser keeps for the app at this address. */
export async function inventory(): Promise<Inventory> {
  const libs = await loadLibraries().catch(() => ({ mine: undefined, packs: [] }));
  return {
    drafts: await idb.getAll<Draft>('drafts').catch(() => []),
    recent: (await idb.getAll<RecentEntry>('recent').catch(() => [])).sort(
      (a, b) => b.openedAt - a.openedAt,
    ),
    mine: libs.mine?.items.length ?? 0,
    packs: libs.packs.length,
    images: await count('images'),
    pending: await count('pending'),
    settings: STORAGE_KEY in storedSettings(),
  };
}

export const hasData = (i: Inventory) =>
  !!(
    i.drafts.length ||
    i.recent.length ||
    i.mine ||
    i.packs ||
    i.images ||
    i.pending ||
    i.settings
  );

/** One piece of the hand-off. Each is structured-cloneable (it is what IndexedDB stores). */
export type MoveRecord =
  | { kind: 'settings'; value: Record<string, string> }
  | { kind: 'library'; value: { id: string; doc: LibraryDoc } }
  | { kind: 'draft'; value: Draft }
  | { kind: 'pending'; value: PendingData }
  | { kind: 'image'; value: StoredImage }
  /** A recent file's contents (its handle can't cross origins): arrives as a draft. */
  | { kind: 'file'; name: string; text: string };

/** Everything to hand over, pictures last and one at a time (they can be large). */
export async function* records(files: { name: string; text: string }[] = []) {
  yield { kind: 'settings', value: storedSettings() } satisfies MoveRecord;
  for (const value of await idb.getAll<{ id: string; doc: LibraryDoc }>('libraries'))
    yield { kind: 'library', value } satisfies MoveRecord;
  for (const value of await idb.getAll<Draft>('drafts'))
    yield { kind: 'draft', value } satisfies MoveRecord;
  for (const value of await idb.getAll<PendingData>('pending'))
    yield { kind: 'pending', value } satisfies MoveRecord;
  for (const f of files) yield { kind: 'file', ...f } satisfies MoveRecord;
  for (const id of await idb.keys('images')) {
    const value = await idb.get<StoredImage>('images', id);
    if (value) yield { kind: 'image', value } satisfies MoveRecord;
  }
}

export interface Received {
  settings: 'taken' | 'kept' | 'none';
  libraryItems: number;
  packs: number;
  drafts: number;
  files: number;
  pending: number;
  images: number;
  skipped: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

async function sha256(bytes: ArrayBuffer) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The receiving side. Records come only from the moving build's own origin (checked by the page),
 * but are still checked before they're stored. Merges, never deletes: what this address already
 * has wins, except a newer draft of the same project.
 */
export function receiver() {
  const got: Received = {
    settings: 'none',
    libraryItems: 0,
    packs: 0,
    drafts: 0,
    files: 0,
    pending: 0,
    images: 0,
    skipped: 0,
  };
  const libraries: { id: string; doc: LibraryDoc }[] = [];

  async function take(r: MoveRecord) {
    switch (r.kind) {
      case 'settings': {
        const here = storedSettings();
        for (const [k, v] of Object.entries(isObj(r.value) ? r.value : {})) {
          if (!ownKey(k) || typeof v !== 'string' || k in here) continue;
          localStorage.setItem(k, v);
          if (k === STORAGE_KEY) got.settings = 'taken';
        }
        if (got.settings === 'none' && STORAGE_KEY in r.value && STORAGE_KEY in here)
          got.settings = 'kept';
        return;
      }
      case 'library':
        if (isObj(r.value) && typeof r.value.id === 'string' && isObj(r.value.doc))
          libraries.push({ id: r.value.id, doc: upgradeNotecards(r.value.doc) });
        else got.skipped++;
        return;
      case 'draft': {
        const d = r.value;
        if (!isObj(d) || typeof d.id !== 'string' || !isObj(d.doc)) return void got.skipped++;
        const have = await getDraft(d.id);
        if (have && have.savedAt >= d.savedAt) return;
        await idb.put<Draft>('drafts', d);
        got.drafts++;
        return;
      }
      case 'pending': {
        const p = r.value;
        if (!isObj(p) || typeof p.id !== 'string' || !isObj(p.quilts)) return void got.skipped++;
        if (await idb.get('pending', p.id)) return;
        await idb.put<PendingData>('pending', p);
        got.pending++;
        return;
      }
      case 'image': {
        const i = r.value;
        if (!isObj(i) || !(i.bytes instanceof ArrayBuffer) || typeof i.type !== 'string')
          return void got.skipped++;
        // Stored under the hash of its bytes, as every image is: a mismatch is a damaged record.
        if ((await sha256(i.bytes)) !== i.id) return void got.skipped++;
        if (await idb.get('images', i.id)) return;
        await idb.put<StoredImage>('images', i);
        got.images++;
        return;
      }
      case 'file': {
        const p = await parseProject(r.text);
        if (!p.ok) return void got.skipped++;
        const doc = await absorbImages(p.doc);
        const have = await getDraft(doc.project.id);
        if (have) return;
        await putDraft(doc, true);
        got.files++;
        return;
      }
    }
  }

  /** After the last record: My library merged as a restore merges (spec 011), new packs added. */
  async function finish(): Promise<Received> {
    const mine = libraries.find((l) => l.id === 'mine')?.doc;
    const packs = libraries.filter((l) => l.id.startsWith('pack:')).map((l) => l.doc);
    const current = await loadLibraries();
    if (mine) {
      got.libraryItems = current.mine
        ? mine.items.filter((i) => !current.mine!.items.some((h) => h.data.id === i.data.id)).length
        : mine.items.length;
      const merged = current.mine
        ? restore({ mine: current.mine, packs: [] }, mine, { mine: 'merge', packs: {} }).mine
        : mine;
      await putMine(merged);
    }
    for (const p of packs)
      if (!current.packs.some((c) => c.id === p.id)) {
        await putPack(p);
        got.packs++;
      }
    return got;
  }

  return { take, finish, got };
}

/** Messages between the two windows. */
export type MoveMessage =
  | { rrqMove: 'ready' }
  | { rrqMove: 'record'; n: number; record: MoveRecord }
  | { rrqMove: 'done'; n: number; then: string }
  | { rrqMove: 'ack'; n: number }
  | { rrqMove: 'stored'; received: Received }
  | { rrqMove: 'failed'; error: string };

const isMove = (d: unknown): d is MoveMessage => isObj(d) && typeof d.rrqMove === 'string';

/**
 * The moving build's side: wait for the new address (opened in `w`) to say it's ready, send every
 * record and wait for each to be stored, then for the whole to be merged. Only messages from `w`
 * at `origin` count.
 */
export function handOff(
  w: Window,
  origin: string,
  items: AsyncIterable<MoveRecord>,
  then: string,
  progress: (sent: number) => void = () => {},
  timeoutMs = 60_000,
): Promise<Received> {
  return new Promise((resolve, reject) => {
    let waiting: ((m: MoveMessage) => void) | null = null;
    let timer = 0;
    const closed = setInterval(() => {
      if (w.closed) stop(new Error('The new address was closed before the data arrived.'));
    }, 500);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== w || !isMove(e.data)) return;
      if (e.data.rrqMove === 'failed') return stop(new Error(e.data.error));
      waiting?.(e.data);
    };
    function stop(err?: Error, got?: Received) {
      clearInterval(closed);
      clearTimeout(timer);
      removeEventListener('message', onMessage);
      if (err) reject(err);
      else resolve(got!);
    }
    const next = (want: MoveMessage['rrqMove'], n?: number) =>
      new Promise<MoveMessage>((ok) => {
        clearTimeout(timer);
        timer = window.setTimeout(
          () => stop(new Error('The new address stopped answering.')),
          timeoutMs,
        );
        waiting = (m) => {
          if (m.rrqMove !== want || ('n' in m && n !== undefined && m.n !== n)) return;
          waiting = null;
          ok(m);
        };
      });
    addEventListener('message', onMessage);
    void (async () => {
      try {
        await next('ready');
        let n = 0;
        for await (const record of items) {
          n++;
          const acked = next('ack', n);
          w.postMessage({ rrqMove: 'record', n, record } satisfies MoveMessage, origin);
          await acked;
          progress(n);
        }
        const stored = next('stored');
        w.postMessage({ rrqMove: 'done', n, then } satisfies MoveMessage, origin);
        const m = await stored;
        if (m.rrqMove === 'stored') stop(undefined, m.received);
      } catch (e) {
        stop(e instanceof Error ? e : new Error(String(e)));
      }
    })();
  });
}

/**
 * The new address's side: tell the opener (if it's the moving build) we're ready, take each record,
 * and report back. `then` is where the quilter was going, checked to be on this site. If the old
 * address goes quiet for `timeoutMs` (its tab closed, say), the move stops; what arrived stays.
 */
export function receive(
  on: {
    progress: (n: number) => void;
    done: (got: Received, then: string) => void;
    failed: (error: string) => void;
  },
  timeoutMs = 60_000,
) {
  const opener = window.opener as Window | null;
  if (!opener) return () => {};
  const r = receiver();
  let chain = Promise.resolve();
  let over = false;
  let timer = 0;
  // Waiting time only: the clock stops while a piece is being stored.
  const arm = () => {
    clearTimeout(timer);
    timer = window.setTimeout(
      () => end('The old address stopped sending. Its tab may have been closed.'),
      timeoutMs,
    );
  };
  const end = (error?: string) => {
    over = true;
    clearTimeout(timer);
    removeEventListener('message', onMessage);
    if (error) on.failed(error);
  };
  const onMessage = (e: MessageEvent) => {
    if (over || !MOVE_FROM.includes(e.origin) || e.source !== opener || !isMove(e.data)) return;
    const m = e.data;
    const reply = (msg: MoveMessage) => opener.postMessage(msg, e.origin);
    clearTimeout(timer);
    // One at a time, in order: each is stored before the next is taken.
    chain = chain.then(async () => {
      if (over) return;
      try {
        if (m.rrqMove === 'record') {
          await r.take(m.record);
          on.progress(m.n);
          reply({ rrqMove: 'ack', n: m.n });
          arm();
        } else if (m.rrqMove === 'done') {
          const got = await r.finish();
          const then = new URL(m.then, location.href);
          reply({ rrqMove: 'stored', received: got });
          end();
          on.done(got, then.origin === location.origin ? then.href : location.origin + '/');
        }
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        reply({ rrqMove: 'failed', error });
        end(error);
      }
    });
  };
  addEventListener('message', onMessage);
  // The opener's origin isn't readable: say ready to each accepted one (others drop it).
  for (const o of MOVE_FROM) opener.postMessage({ rrqMove: 'ready' } satisfies MoveMessage, o);
  arm();
  return () => end();
}
