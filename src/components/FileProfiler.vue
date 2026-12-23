<template>
  <!-- File size profiler (Help › About): a treemap of which parts of a project file take its
       bytes. The open project as it would be saved, or a .pdq file chosen here (read only, in this
       browser). -->
  <q-card flat bordered class="q-pa-md column profiler" style="gap: 10px">
    <div class="row items-center wrap" style="gap: 8px">
      <q-btn
        v-if="project.isOpen"
        :outline="source !== 'project'"
        :unelevated="source === 'project'"
        color="primary"
        no-caps
        icon="folder_open"
        label="This project"
        @click="profileProject"
      />
      <q-btn
        outline
        color="primary"
        no-caps
        icon="upload_file"
        label="Profile a .pdq file…"
        @click="pick?.click()"
      />
      <input
        ref="pick"
        type="file"
        accept=".pdq,.rrq,application/json"
        hidden
        @change="profileFile"
      />
      <q-space />
      <span v-if="root" class="text-subtitle2">{{ title }} · {{ sizeText(root.bytes) }}</span>
    </div>
    <div v-if="busy" class="text-grey-7">Measuring…</div>
    <q-banner v-else-if="error" dense class="bg-negative text-white rounded-borders">{{
      error
    }}</q-banner>
    <div v-else-if="!root" class="text-grey-7">
      {{
        project.isOpen
          ? 'Measuring the open project…'
          : 'No project is open: choose a .pdq file to profile.'
      }}
    </div>
    <template v-else>
      <div class="row items-center wrap crumbs">
        <template v-for="(n, i) in trail" :key="i">
          <q-icon v-if="i" name="chevron_right" size="16px" />
          <a v-if="i < trail.length - 1" href="#" @click.prevent="trail = trail.slice(0, i + 1)">{{
            n.label
          }}</a>
          <b v-else>{{ n.label }}</b>
        </template>
        <span class="q-ml-sm text-grey-7"
          >{{ sizeText(here.bytes) }} ({{ pct(here.bytes, root.bytes) }} of the file)</span
        >
      </div>
      <svg
        :viewBox="`0 0 ${W} ${H}`"
        class="map"
        role="img"
        :aria-label="`Treemap of ${here.label}`"
      >
        <g
          v-for="(t, i) in tiles"
          :key="i"
          :class="{ open: !!t.node.children }"
          @click="dive(t.node)"
        >
          <rect
            :x="t.x"
            :y="t.y"
            :width="t.w"
            :height="t.h"
            :fill="color(i)"
            stroke="#fff"
            stroke-width="2"
          />
          <rect
            v-for="(c, j) in inner(t)"
            :key="j"
            :x="c.x"
            :y="c.y"
            :width="c.w"
            :height="c.h"
            fill="rgba(255,255,255,0.12)"
            stroke="rgba(255,255,255,0.55)"
            stroke-width="1"
          >
            <title>{{ c.node.label }} · {{ sizeText(c.node.bytes) }}</title>
          </rect>
          <title>
            {{ t.node.label }} · {{ sizeText(t.node.bytes) }} · {{ pct(t.node.bytes, root.bytes)
            }}{{ t.node.children ? ' · click to look inside' : '' }}
          </title>
          <text v-if="t.w > 70 && t.h > 20" :x="t.x + 6" :y="t.y + 15" class="lbl">
            {{ fitText(t.node.label, t.w) }}
            <tspan v-if="t.w > 150" class="sz">{{ sizeText(t.node.bytes) }}</tspan>
          </text>
        </g>
      </svg>
      <q-markup-table dense flat bordered class="tbl">
        <thead>
          <tr>
            <th class="text-left">Part</th>
            <th class="text-right">Size</th>
            <th class="text-right">Of the file</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(t, i) in tiles" :key="i">
            <td class="text-left">
              <span class="swatch" :style="{ background: color(i) }" />
              <a v-if="t.node.children" href="#" @click.prevent="dive(t.node)">{{
                t.node.label
              }}</a>
              <span v-else>{{ t.node.label }}</span>
            </td>
            <td class="text-right">{{ sizeText(t.node.bytes) }}</td>
            <td class="text-right">{{ pct(t.node.bytes, root.bytes) }}</td>
          </tr>
        </tbody>
      </q-markup-table>
    </template>
  </q-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import {
  profileText,
  shown,
  sizeText,
  squarify,
  type SizeNode,
  type Tile,
} from '@/model/file-profile';
import { useProjectStore } from '@/stores/project';

const project = useProjectStore();
const W = 1000;
const H = 480;
const pick = ref<HTMLInputElement>();
const source = ref<'project' | 'file'>('project');
const title = ref('');
const busy = ref(false);
const error = ref('');
const root = shallowRef<SizeNode | null>(null);
const trail = shallowRef<SizeNode[]>([]);
const here = computed(() => trail.value[trail.value.length - 1] ?? root.value!);
const tiles = computed(() => squarify(shown(here.value), 0, 0, W, H));

function show(text: string, name: string) {
  const r = profileText(text, name);
  if (!r) {
    error.value = `“${name}” isn't a project file (not JSON).`;
    root.value = null;
    return;
  }
  error.value = '';
  root.value = r;
  // Start inside a part that is nearly the whole file (a project file's "project").
  const t = [r];
  for (let n = r; ;) {
    const big = n.children?.find((c) => c.children && c.bytes > n.bytes * 0.95);
    if (!big) break;
    t.push(big);
    n = big;
  }
  trail.value = t;
  title.value = name;
}
async function profileProject() {
  if (!project.isOpen) return;
  source.value = 'project';
  busy.value = true;
  try {
    show(await project.fileText(), project.doc!.project.name || 'This project');
  } finally {
    busy.value = false;
  }
}
async function profileFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  source.value = 'file';
  busy.value = true;
  try {
    show(await f.text(), f.name);
  } catch {
    error.value = `Couldn't read “${f.name}”.`;
  } finally {
    busy.value = false;
  }
}
function dive(n: SizeNode) {
  if (n.children?.length) trail.value = [...trail.value, n];
}
/** A big tile's own parts, drawn faintly under a strip for its name. */
function inner(t: Tile): Tile[] {
  if (!t.node.children || t.w < 60 || t.h < 50) return [];
  return squarify(shown(t.node), t.x + 3, t.y + 22, t.w - 6, t.h - 25);
}
const color = (i: number) => `hsl(${(i * 137.5 + 205) % 360} 45% 48%)`;
const pct = (a: number, b: number) => {
  const p = (100 * a) / b;
  return p >= 10 ? `${Math.round(p)}%` : p >= 0.1 ? `${p.toFixed(1)}%` : '<0.1%';
};
/** The label cut to fit about `w` units (7 a letter). */
const fitText = (s: string, w: number) => {
  const n = Math.floor((w - 12) / 7);
  return s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s;
};
onMounted(() => void profileProject());
</script>

<style scoped>
.map {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 4px;
}
.map g.open {
  cursor: zoom-in;
}
.lbl {
  fill: #fff;
  font-size: 13px;
  font-weight: 600;
  pointer-events: none;
}
.sz {
  font-weight: 400;
  opacity: 0.85;
}
.crumbs {
  gap: 2px;
  font-size: 13px;
}
.swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 6px;
  vertical-align: middle;
}
.tbl {
  max-height: 320px;
  overflow: auto;
}
</style>
