<template>
  <!-- Search (spec 067): a big field near the top, the page behind only lightly dimmed. -->
  <q-dialog
    v-model="searchOpen"
    position="top"
    class="search-dialog"
    @hide="((query = ''), (prefix = null))"
  >
    <q-card class="search-card">
      <div ref="wrap" class="field-wrap">
        <q-input
          ref="field"
          v-model="query"
          autofocus
          outlined
          clearable
          @clear="prefix = null"
          placeholder="Search places, your project and actions"
          aria-label="Search"
          class="search-field"
          @keydown="onKey"
        >
          <template #prepend>
            <q-icon name="search" />
            <!-- The prefix in use, as a pill: × or Backspace in an empty field takes it off. -->
            <q-chip
              v-if="prefix"
              dense
              removable
              :label="`${prefix}:`"
              class="prefix q-ml-sm"
              @remove="prefix = null"
            />
          </template>
        </q-input>
        <!-- The rest of a prefix being typed; Tab takes it. -->
        <div v-if="ghost" class="ghost" :style="ghostAt" aria-hidden="true">
          <span class="typed">{{ query }}</span
          >{{ ghost }}
        </div>
      </div>
      <div class="prefixes q-px-md q-pt-xs">
        <q-chip
          v-for="p in PREFIX_NAMES"
          :key="p"
          dense
          clickable
          :label="`${p}:`"
          class="prefix"
          @click="usePrefix(p)"
        >
          <q-tooltip>{{
            p === '?' || p === 'help' ? 'Help topics' : `Only ${p} results`
          }}</q-tooltip>
        </q-chip>
      </div>
      <q-list v-if="results.length" class="results" role="listbox">
        <q-item
          v-for="(r, i) in results"
          :key="`${r.kind}|${r.label}|${i}`"
          clickable
          :active="i === active"
          active-class="result-active"
          role="option"
          :aria-selected="i === active"
          @click="choose(r)"
          @mousemove="active = i"
        >
          <q-item-section avatar>
            <q-icon :name="r.icon ?? 'arrow_forward'" />
          </q-item-section>
          <q-item-section>
            <q-item-label>{{ r.label }}</q-item-label>
          </q-item-section>
          <q-item-section side>
            <q-item-label caption>{{ r.detail ?? KIND_LABEL[r.kind] }}</q-item-label>
          </q-item-section>
        </q-item>
      </q-list>
      <div v-else-if="query" class="q-pa-md text-grey-7">Nothing found.</div>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { settingsOpen } from '@/composables/settings-open';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { isSearchKey, pageItems, searchOpen, type SearchItem } from '@/composables/search';
import { useOpenProject } from '@/composables/open-project';
import { useOpenDemo } from '@/composables/open-demo';
import { prefixGhost, PREFIXES, searchEntries, type SearchKind } from '@/model/search';
import { colorwayList } from '@/model/colorways';
import { isFpp } from '@/model/fpp/format';
import { PLAIN_BLOCK } from '@/model/plain';
import { rosetteOfBlockId } from '@/model/epp/as-block';
import { SECTIONS, TOPICS } from '@/help/topics';
import { CALCULATORS } from '@/help/calc';
import { DEMOS } from '@/storage/demo';
import { update } from '@/session/update';
import { useProjectStore } from '@/stores/project';
import { useSettingsStore } from '@/stores/settings';
import { useEditorStore } from '@/stores/editor';

const router = useRouter();
const project = useProjectStore();
const settings = useSettingsStore();
const editor = useEditorStore();
const { confirmLeave, newProject, openPicked } = useOpenProject();
const openDemo = useOpenDemo();

const query = ref('');
/** The prefix in use (FR-008), shown as a pill in the field. */
const prefix = ref<string | null>(null);
// A prefix typed (or finished with Tab) becomes the pill; the rest stays in the field.
watch(query, (q) => {
  const m = /^\s*([a-z]+|\?)\s*:\s*(.*)$/i.exec(q ?? '');
  const p = m?.[1]?.toLowerCase();
  if (!p || !PREFIXES[p]) return;
  prefix.value = p;
  query.value = m![2]!;
});
const PREFIX_NAMES = Object.keys(PREFIXES);
/** A pill puts its prefix in front of what's typed (in place of another prefix). */
function usePrefix(p: string) {
  prefix.value = p;
  field.value?.focus();
}
const field = ref<{ focus: () => void; getNativeElement: () => HTMLInputElement }>();
const wrap = ref<HTMLElement>();
const ghost = computed(() => (prefix.value ? '' : prefixGhost(query.value ?? '')));
/** Over the input's text: where the native input sits in the field. */
const ghostAt = computed(() => {
  if (!ghost.value || !wrap.value || !field.value) return {};
  const a = field.value.getNativeElement().getBoundingClientRect();
  const b = wrap.value.getBoundingClientRect();
  return { left: `${a.left - b.left}px`, top: `${a.top - b.top}px`, height: `${a.height}px` };
});
const active = ref(0);

const KIND_LABEL: Record<SearchKind, string> = {
  app: 'Go to',
  action: 'Action',
  quilt: 'Quilt',
  block: 'Block',
  fpp: 'FPP block',
  shape: 'EPP shape',
  rosette: 'Rosette',
  palette: 'Palette',
  color: 'Color',
  fabric: 'Fabric',
  help: 'Help',
};

const go = (path: string) => () => router.push(path);
const projectTab = (t: typeof settings.settings.projectTab) => () => {
  settings.settings.projectTab = t;
  return router.push('/project');
};
const libraryType = (t: typeof settings.settings.libraryType) => () => {
  settings.settings.libraryType = t;
  return router.push('/libraries');
};

/** Places and tabs that are always there (FR-003, FR-004): the editors' come from their pages. */
function places(): SearchItem[] {
  const app = (label: string, icon: string, run: () => unknown): SearchItem => ({
    kind: 'app',
    label,
    icon,
    run,
  });
  return [
    app('Home', 'home', go('/')),
    ...(project.isOpen
      ? [
          app('Project', 'grid_view', go('/project')),
          app('Project › Quilts', 'grid_view', projectTab('quilts')),
          app('Project › Blocks', 'grid_view', projectTab('blocks')),
          app('Project › FPP', 'grid_view', projectTab('fpp')),
          app('Project › EPP', 'grid_view', projectTab('epp')),
          app('Project › Palettes', 'grid_view', projectTab('colors')),
          app('Project › Details', 'grid_view', projectTab('details')),
        ]
      : []),
    app('Data Quilts', 'calendar_month', go('/data')),
    app('Data Quilts › Steps', 'calendar_month', go('/data/steps')),
    app('Libraries', 'collections_bookmark', go('/libraries')),
    app('Libraries › Blocks', 'collections_bookmark', libraryType('block')),
    app('Libraries › Palettes', 'collections_bookmark', libraryType('colors')),
    app('Libraries › EPP', 'collections_bookmark', libraryType('epp')),
    app('Libraries › All', 'collections_bookmark', libraryType('')),
    app('Help', 'help_outline', go('/help')),
    ...SECTIONS.map((s) => app(`Help › ${s.label}`, s.icon, go(`/help/${s.id}`))),
  ];
}

/** Actions that apply anywhere (FR-007); pages add their own. */
function actions(): SearchItem[] {
  const act = (label: string, icon: string, run: () => unknown): SearchItem => ({
    kind: 'action',
    label,
    icon,
    run,
  });
  return [
    act('New project', 'add', () => confirmLeave(newProject)),
    act('Open a project…', 'folder_open', () => confirmLeave(openPicked)),
    ...DEMOS.map((d) =>
      act(`Open a demo: ${d.title}`, d.icon, () => confirmLeave(() => openDemo(d.file))),
    ),
    ...(project.canUndo && !project.readOnly ? [act('Undo', 'undo', () => project.undo())] : []),
    ...(project.canRedo && !project.readOnly ? [act('Redo', 'redo', () => project.redo())] : []),
    ...(update.phase !== 'none'
      ? [act('Update Prunus Quilts', 'system_update', () => (update.open = true))]
      : []),
    act('Report a problem or suggest an idea', 'bug_report', go('/help/about/got-an-idea')),
    // Its button is in Settings: search opens Settings there.
    act('Bring data from RRQuilts', 'move_to_inbox', () => void (settingsOpen.value = true)),
  ];
}

/** Everything in the open project (FR-005). */
function items(): SearchItem[] {
  const p = project.doc?.project;
  if (!p) return [];
  const out: SearchItem[] = [];
  for (const q of p.quilts) {
    const open = go(`/project/quilt/${q.id}`);
    out.push({
      kind: 'quilt',
      label: q.notecard.name,
      detail: q.data?.on ? 'Data quilt' : 'Quilt',
      icon: 'grid_on',
      run: open,
    });
    if (q.colorways?.length)
      for (const c of colorwayList(q))
        out.push({
          kind: 'quilt',
          label: c.name,
          detail: `Colorway of ${q.notecard.name}`,
          icon: 'palette',
          run: async () => {
            await open();
            if (project.readOnly) return;
            project.change((d) => {
              const x = d.project.quilts.find((y) => y.id === q.id);
              if (!x) return;
              if (c.id) x.shownColorway = c.id;
              else delete x.shownColorway;
            });
          },
        });
  }
  const rosettes = new Set((p.rosettes ?? []).map((r) => r.id));
  for (const b of p.blocks) {
    const r = rosetteOfBlockId(b.id);
    if (b.id === PLAIN_BLOCK || (r && rosettes.has(r))) continue;
    const fpp = isFpp(b);
    const open = go(`/project/block/${b.id}`);
    out.push({
      kind: fpp ? 'fpp' : 'block',
      label: b.notecard.name,
      icon: fpp ? 'push_pin' : 'dashboard',
      run: open,
    });
    if (b.colorings.length > 1)
      b.colorings.forEach((c, i) =>
        out.push({
          kind: fpp ? 'fpp' : 'block',
          label: c.name ?? `Coloring ${i + 1}`,
          detail: `Coloring of ${b.notecard.name}`,
          icon: 'palette',
          run: () => {
            editor.coloringOf.set(b.id, c.id);
            return open();
          },
        }),
      );
  }
  for (const s of p.eppShapes ?? [])
    out.push({
      kind: 'shape',
      label: s.notecard.name,
      icon: 'pentagon',
      run: go(`/project/shape/${s.id}`),
    });
  for (const r of p.rosettes ?? [])
    out.push({
      kind: 'rosette',
      label: r.notecard.name,
      icon: 'hive',
      run: go(`/project/rosette/${r.id}`),
    });
  const palettes = projectTab('colors');
  for (const c of p.palette.collections ?? [])
    out.push({ kind: 'palette', label: c.notecard.name, icon: 'palette', run: palettes });
  for (const c of p.palette.colors)
    out.push({ kind: 'color', label: c.notecard.name, icon: 'circle', run: palettes });
  for (const f of p.palette.fabrics ?? [])
    out.push({ kind: 'fabric', label: f.notecard.name, icon: 'texture', run: palettes });
  return out;
}

/** Help topic titles and calculators, found only with help: or ?: (FR-006). */
function help(): SearchItem[] {
  const section: Record<string, string> = Object.fromEntries(SECTIONS.map((s) => [s.id, s.label]));
  const topic = (t: (typeof TOPICS)[number]) => go(`/help/${t.section}/${t.id}`);
  return [
    ...TOPICS.map((t) => ({
      kind: 'help' as const,
      label: t.title,
      detail: section[t.section] ?? 'Help',
      icon: 'help_outline',
      run: topic(t),
    })),
    ...Object.entries(CALCULATORS).flatMap(([name, c]) => {
      const t = TOPICS.find((x) => x.segments.some((s) => s.kind === 'calc' && s.name === name));
      return t
        ? [
            {
              kind: 'help' as const,
              label: c.title,
              detail: 'Calculator',
              icon: 'calculate',
              run: topic(t),
            },
          ]
        : [];
    }),
  ];
}

// Built when search opens: what's there then (the open item, its tabs, the project).
const entries = ref<SearchItem[]>([]);
watch(searchOpen, (open) => {
  if (open) entries.value = [...places(), ...pageItems(), ...actions(), ...items(), ...help()];
});
const results = computed(() =>
  searchEntries(
    entries.value,
    prefix.value ? `${prefix.value}: ${query.value ?? ''}` : (query.value ?? ''),
  ),
);
watch(results, () => (active.value = 0));

function choose(r: SearchItem) {
  searchOpen.value = false;
  void r.run();
}

function onKey(e: KeyboardEvent) {
  const n = results.value.length;
  if (e.key === 'Tab' && ghost.value) query.value = `${query.value}${ghost.value}`;
  else if (e.key === 'Backspace' && prefix.value && !query.value) prefix.value = null;
  else if (e.key === 'ArrowDown' && n) active.value = (active.value + 1) % n;
  else if (e.key === 'ArrowUp' && n) active.value = (active.value - 1 + n) % n;
  else if (e.key === 'Enter' && results.value[active.value]) choose(results.value[active.value]!);
  else return;
  e.preventDefault();
}

function onShortcut(e: KeyboardEvent) {
  if (searchOpen.value || !isSearchKey(e, settings.settings.searchKey)) return;
  e.preventDefault();
  searchOpen.value = true;
}
onMounted(() => window.addEventListener('keydown', onShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', onShortcut));
</script>

<style scoped>
.search-card {
  width: min(720px, 94vw);
  max-width: none !important;
  margin-top: 8vh;
}
.search-field :deep(.q-field__control) {
  height: 56px;
  font-size: 1.2rem;
}
.field-wrap {
  position: relative;
}
.ghost {
  position: absolute;
  display: flex;
  align-items: center;
  font-size: 1.2rem;
  white-space: pre;
  pointer-events: none;
  opacity: 0.45;
}
.ghost .typed {
  visibility: hidden;
}
.prefixes {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.prefix {
  margin: 0;
  font-family: monospace;
}
.results {
  max-height: 60vh;
  overflow-y: auto;
}
.result-active {
  background: rgba(127, 127, 127, 0.15);
}
:global(.search-dialog .q-dialog__backdrop) {
  background: rgba(0, 0, 0, 0.15);
}
</style>
