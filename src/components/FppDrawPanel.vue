<template>
  <!-- An FPP block's Draw tab sidebar (spec 056): its steps and their helpers, snapping, sections
       and numbers, and what the drawing sews as. -->
  <div class="fpp-panel column" style="gap: 12px">
    <SlidePicker
      v-model="step"
      :options="STEPS"
      :colors="{ carve: fpp.inks.value.carve, detail: fpp.inks.value.detail }"
      label="Step"
    />

    <!-- Picture (optional) -->
    <template v-if="editor.fppStep === 'picture'">
      <div class="text-subtitle2">Reference picture</div>
      <div class="text-caption text-grey-7">
        Optional: draw over a picture of the design. It never prints or shows in quilts.
      </div>
      <q-file
        v-if="!ro"
        v-model="file"
        dense
        outlined
        accept="image/*"
        :label="fpp.reference.value ? 'Replace the picture' : 'Add a picture'"
        @update:model-value="pickFile"
      >
        <template #prepend><q-icon name="image" /></template>
      </q-file>
      <q-btn
        v-if="!ro && fpp.reference.value && !pending"
        outline
        dense
        no-caps
        icon="hide_image"
        label="Remove the picture"
        @click="emit('removeReference')"
      />
      <template v-if="pending">
        <q-select
          v-model="keep"
          dense
          outlined
          emit-value
          map-options
          :options="KEEP"
          label="Keep up to"
          @update:model-value="previewPending"
        />
        <div class="text-caption">{{ pendingInfo }}</div>
        <div v-if="pendingWarn" class="text-caption text-warning">{{ pendingWarn }}</div>
        <img v-if="previewUrl" :src="previewUrl" class="preview" alt="Picture preview" />
        <div class="row" style="gap: 8px">
          <q-btn unelevated no-caps color="primary" label="Use this picture" @click="use" />
          <q-btn flat no-caps label="Cancel" @click="cancel" />
        </div>
      </template>
      <div v-else-if="fpp.reference.value" class="text-caption text-grey-7">
        {{ fpp.reference.value.source.name }}: {{ fpp.reference.value.source.width }} ×
        {{ fpp.reference.value.source.height }} px, kept at {{ fpp.reference.value.image.width }} ×
        {{ fpp.reference.value.image.height }}. Drag the middle handle to move it, a corner to size
        it.
      </div>
      <template v-if="fpp.reference.value && !pending">
        <div class="text-subtitle2 q-mt-sm">Background</div>
        <SlidePicker
          v-if="!ro"
          :model-value="editor.fppPictureTool"
          :options="PICTURE_TOOLS"
          label="Picture tool"
          @update:model-value="
            (v) => (editor.fppPictureTool = v as 'move' | 'rotate' | 'keep' | 'remove')
          "
        />
        <div
          v-if="!ro && editor.fppPictureTool === 'move'"
          class="row items-center"
          style="gap: 6px"
        >
          <q-btn
            dense
            outline
            no-caps
            icon="align_horizontal_center"
            label="H-center"
            title="Center the picture across the block"
            @click="centre('x')"
          />
          <q-btn
            dense
            outline
            no-caps
            icon="align_vertical_center"
            label="V-center"
            title="Center the picture up and down the block"
            @click="centre('y')"
          />
        </div>
        <template v-if="editor.fppPictureTool === 'rotate'">
          <label class="row items-center no-wrap" style="gap: 8px">
            <span class="text-caption">Turn in steps of</span>
            <q-select
              :model-value="view.rotStep"
              :options="ROT_STEPS"
              emit-value
              map-options
              dense
              options-dense
              style="min-width: 70px"
              @update:model-value="(v) => setView({ rotStep: v })"
            />
          </label>
          <div v-if="!ro" class="row items-center" style="gap: 6px">
            <q-btn
              dense
              outline
              no-caps
              icon="rotate_left"
              :aria-label="`Turn ${view.rotStep}° left`"
              @click="turnBy(-view.rotStep)"
            />
            <q-btn
              dense
              outline
              no-caps
              icon="rotate_right"
              :aria-label="`Turn ${view.rotStep}° right`"
              @click="turnBy(view.rotStep)"
            />
            <span class="text-caption">{{ fpp.reference.value.rotate ?? 0 }}°</span>
            <q-btn
              dense
              flat
              no-caps
              label="Straighten"
              :disable="!fpp.reference.value.rotate"
              @click="emit('rotate', 0, `fpp-rotate-${Date.now()}`)"
            />
          </div>
        </template>
        <SliderRow
          v-if="editor.fppPictureTool === 'keep' || editor.fppPictureTool === 'remove'"
          label="Brush"
          :value="view.brush"
          :min="4"
          :max="200"
          unit=" px"
          @set="(v) => setView({ brush: v })"
        />
        <template
          v-if="
            editor.fppPictureTool === 'keep' ||
            editor.fppPictureTool === 'remove' ||
            (fpp.reference.value.mask && view.mask)
          "
        >
          <label class="row items-center no-wrap" style="gap: 8px">
            <span class="text-caption">Hidden part shows as</span>
            <TintPicker
              :model-value="view.maskColor"
              label="Mask color"
              title="The color the hidden part shows in"
              @update:model-value="(v) => setView({ maskColor: v })"
            />
          </label>
          <SliderRow
            label="Mask opacity"
            :value="Math.round(view.maskOpacity * 100)"
            :min="0"
            :max="100"
            unit="%"
            @set="(v) => setView({ maskOpacity: v / 100 })"
          />
        </template>
        <div class="text-caption text-grey-7">
          {{
            editor.fppPictureTool === 'move'
              ? 'Move drags the picture by its handles. Mask and Reveal paint what of it shows: paint over the background with Mask, and back over the quilt with Reveal.'
              : editor.fppPictureTool === 'rotate'
                ? 'Drag around the picture to turn it, in steps of the size picked, or use the buttons.'
                : editor.fppPictureTool === 'keep'
                  ? 'Paint over what should show.'
                  : 'Paint over the background to hide it.'
          }}
        </div>
        <div v-if="!ro" class="row" style="gap: 6px">
          <q-btn
            dense
            outline
            no-caps
            icon="auto_fix_high"
            label="Remove the background"
            :loading="removing"
            :disable="!fpp.picture.value?.bitmap"
            @click="removeBg"
          />
          <q-btn
            v-if="fpp.reference.value.mask"
            dense
            flat
            no-caps
            label="Clear the mask"
            @click="emit('mask', null, `fpp-mask-${Date.now()}`)"
          />
        </div>
        <div v-if="!ro" class="text-caption text-grey-7">
          Remove the background finds the quilt or block and hides the rest (touch it up with the
          brushes). The first time, it downloads a background-removal model (about 8 MB), then works
          offline.
        </div>
        <q-toggle
          v-if="fpp.reference.value.mask"
          :model-value="view.mask"
          dense
          label="Hide the background"
          @update:model-value="(v) => setView({ mask: v })"
        />
      </template>
      <q-toggle
        :model-value="view.picture"
        dense
        label="Show picture"
        @update:model-value="(v) => setView({ picture: v })"
      />
      <q-toggle
        :model-value="view.below"
        dense
        label="Picture below the patches"
        @update:model-value="(v) => setView({ below: v })"
      />
    </template>

    <label v-if="fpp.reference.value" class="row items-center no-wrap" style="gap: 8px">
      <span class="text-caption">Picture opacity</span>
      <q-slider
        :model-value="Math.round(view.pictureOpacity * 100)"
        :min="0"
        :max="100"
        dense
        class="col"
        @update:model-value="(v) => setView({ pictureOpacity: (v ?? 50) / 100 })"
      />
      <span class="text-caption value">{{ Math.round(view.pictureOpacity * 100) }}%</span>
    </label>

    <!-- Carve -->
    <template v-if="editor.fppStep === 'carve'">
      <div class="text-subtitle2">Carving</div>
      <div class="text-caption">
        Work in from the outside: cut away big areas of one solid color first, ideally with lines
        that run from one edge of the block to the other. The fine shapes come later, in Detail.
      </div>
      <q-toggle
        :model-value="prefs.carve.on"
        dense
        label="Suggest cuts"
        @update:model-value="(v) => setCarve({ on: v })"
      />
      <SliderRow
        label="Color range"
        :value="prefs.carve.tol"
        :min="5"
        :max="120"
        @set="(v) => setCarve({ tol: v })"
      />
      <SliderRow
        label="Purity"
        :value="prefs.carve.purity"
        :min="60"
        :max="100"
        unit="%"
        @set="(v) => setCarve({ purity: v })"
      />
      <div v-if="!fpp.reference.value" class="text-caption text-grey-7">
        Add a picture in the Picture step to get suggestions.
      </div>
      <div v-else-if="prefs.carve.on" class="column" style="gap: 4px">
        <q-btn
          v-if="fpp.carve.value.list.length && !ro"
          dense
          outline
          no-caps
          label="Add the biggest"
          @click="addSeg(fpp.carve.value.list[0]!.seg)"
        />
        <q-btn
          v-for="(c, i) in fpp.carve.value.list"
          :key="i"
          dense
          flat
          no-caps
          align="left"
          :disable="ro"
          @click="addSeg(c.seg)"
        >
          <span
            class="chip"
            :style="{ background: c.color[0] < 0 ? HIDDEN_CHIP : rgb(c.color) }"
            :title="c.color[0] < 0 ? 'Hidden background' : undefined"
          />
          {{ i + 1 }}. Cuts off {{ Math.round(c.frac * 100) }}% of its patch
        </q-btn>
        <div v-if="!fpp.carve.value.list.length" class="text-caption text-grey-7">
          No more single-color areas to cut off at these settings.
        </div>
        <div class="text-caption text-grey-7">
          Straight cuts across a patch that cut off the biggest area of one color. Tap a dashed cut,
          or its button, to add it. Patches already one color get a ✓.
        </div>
      </div>
    </template>

    <!-- Detail -->
    <template v-if="editor.fppStep === 'detail'">
      <div class="text-subtitle2">Detail helper</div>
      <div class="text-caption">
        Refine the real shapes of the design here, after Carve has cut away the big areas. Now and
        then look at the Sections step to check the design can still be pieced.
      </div>
      <q-select
        :model-value="prefs.detail.mode"
        dense
        outlined
        emit-value
        map-options
        :options="DETAIL"
        @update:model-value="(v) => setDetail({ mode: v })"
      />
      <template v-if="prefs.detail.mode === 'hough'">
        <q-btn
          v-for="(l, i) in fpp.detail.value"
          :key="i"
          dense
          flat
          no-caps
          align="left"
          :disable="ro"
          @click="addSeg(l.seg)"
        >
          {{ i + 1 }}. A straight picture edge
        </q-btn>
        <div class="text-caption text-grey-7">
          {{
            !fpp.reference.value
              ? 'Add a picture in the Picture step to get suggestions.'
              : fpp.detail.value.length
                ? 'Straight edges in the picture, run on to the lines they meet. Tap one to add it.'
                : 'No straight picture edges left to add.'
          }}
        </div>
      </template>
      <template v-else-if="prefs.detail.mode === 'fit'">
        <SliderRow
          label="Search band"
          :value="prefs.detail.band"
          :min="2"
          :max="40"
          unit=" px"
          @set="(v) => setDetail({ band: v })"
        />
        <div class="text-caption text-grey-7">
          Draw roughly along an edge: the line moves onto the straight picture edge within the band.
        </div>
      </template>
      <template v-else-if="prefs.detail.mode === 'outline'">
        <SliderRow
          label="Color range"
          :value="prefs.detail.tol"
          :min="5"
          :max="150"
          @set="(v) => setDetail({ tol: v })"
        />
        <SliderRow
          label="Simplify"
          :value="prefs.detail.simp"
          :min="1"
          :max="30"
          unit=" px"
          @set="(v) => setDetail({ simp: v })"
        />
        <div class="text-caption text-grey-7">
          With the Line tool, tap an area of one color to outline it with straight lines.
        </div>
      </template>
    </template>

    <!-- Snapping (Carve, Detail) -->
    <template v-if="editor.fppStep === 'carve' || editor.fppStep === 'detail'">
      <q-toggle
        :model-value="prefs.runOn"
        dense
        label="Run lines on to the next line"
        @update:model-value="(v) => fpp.setPrefs('runOn', v)"
      />
      <q-toggle
        :model-value="view.bends"
        dense
        label="Show almost-straight lines"
        @update:model-value="(v) => setView({ bends: v })"
      />
      <div v-if="view.bends" class="text-caption text-grey-7">
        {{ bendText }}
      </div>
      <q-expansion-item dense label="Snapping" header-class="text-subtitle2">
        <div class="column q-py-sm" style="gap: 2px">
          <!-- Nodes, then the grid and the guides each in a subsection of their own. -->
          <component
            :is="g.label ? FieldGroup : 'div'"
            v-for="g in SNAP_GROUPS"
            :key="g.label"
            v-bind="g.label ? { label: g.label, collapsible: true } : {}"
            class="column"
            style="gap: 2px"
          >
            <template v-for="k in g.kinds" :key="k.k">
              <q-toggle
                :model-value="prefs.snap[k.k].on"
                dense
                :label="k.name"
                @update:model-value="(v) => setSnap(k.k, { on: v })"
              />
              <SliderRow
                v-if="prefs.snap[k.k].on"
                class="q-pl-lg"
                label=""
                :value="prefs.snap[k.k].g"
                :min="k.k === 'angle' ? 1 : 2"
                :max="k.k === 'angle' ? 22 : 60"
                :format="k.k === 'angle' ? (v: number) => `±${v}°` : (v: number) => `${v} px`"
                @set="(v) => setSnap(k.k, { g: v })"
              />
              <q-select
                v-if="k.k === 'angle' && prefs.snap.angle.on"
                :model-value="prefs.snap.step"
                dense
                outlined
                emit-value
                map-options
                class="q-pl-lg"
                :options="STEP_OPTIONS"
                @update:model-value="(v) => setSnapExtra({ step: v })"
              />
              <!-- A shaped block: the block editor's triangle grid. -->
              <q-input
                v-if="k.k === 'grid' && fpp.lattice.value"
                :model-value="prefs.snap.perSide"
                dense
                outlined
                type="number"
                min="1"
                class="q-pl-lg"
                label="Grid steps per side"
                hint="A triangle grid; each side is cut into this many steps."
                @update:model-value="setPerSide"
              />
              <template v-else-if="k.k === 'grid'">
                <!-- As the block editor's grid: a step, or the block cut into divisions; shown with
                   grid points off too, as there. -->
                <q-btn-toggle
                  :model-value="prefs.snap.gridMode"
                  dense
                  no-caps
                  spread
                  class="q-ml-lg"
                  :options="[
                    { label: 'Step', value: 'step' },
                    { label: 'Divisions', value: 'divisions' },
                  ]"
                  @update:model-value="(m) => setSnapExtra({ gridMode: m })"
                />
                <q-input
                  v-if="prefs.snap.gridMode === 'step'"
                  :model-value="prefs.snap.gridIn"
                  dense
                  outlined
                  type="number"
                  step="0.125"
                  class="q-pl-lg"
                  :label="`Grid spacing (${units})`"
                  @update:model-value="(v) => Number(v) > 0 && setStep(Number(v))"
                />
                <div v-else class="row no-wrap q-pl-lg" style="gap: 8px">
                  <q-input
                    v-for="(lbl, i) in ['Across', 'Down']"
                    :key="lbl"
                    :model-value="prefs.snap.divisions[i]"
                    class="col"
                    dense
                    outlined
                    type="number"
                    min="1"
                    :label="lbl"
                    @update:model-value="(v) => setDivision(i, v)"
                  />
                </div>
              </template>
            </template>
          </component>
          <div class="text-caption text-grey-7">
            Gravity is in screen pixels. Nodes win, then grid points, then two guides meeting, then
            the nearest guide or picture edge.
          </div>
        </div>
      </q-expansion-item>
    </template>

    <!-- Sections -->
    <template v-if="editor.fppStep === 'sections'">
      <div v-if="!ro && carveAreas" class="column q-mb-sm" style="gap: 4px">
        <q-btn
          dense
          outline
          no-caps
          color="primary"
          icon="dashboard"
          :label="`Sections from carve areas (${carveAreas.length})`"
          @click="fromCarve"
        />
        <div class="text-caption text-grey-7">
          A section for each area the carve lines enclose, its patches painted on. Then number them.
        </div>
      </div>
      <div class="row items-center justify-between">
        <div class="text-subtitle2">Suggest sections</div>
        <q-btn-toggle
          v-model="pick.scope"
          dense
          no-caps
          unelevated
          size="sm"
          toggle-color="primary"
          :options="[
            { value: 'all', label: 'All sections' },
            { value: 'one', label: `Section ${LETTERS[pick.s]}` },
          ]"
          @update:model-value="pick.peek = false"
        />
      </div>
      <div v-if="pick.scope === 'one' && pickedCount" class="text-caption text-grey-7">
        The buttons act on section {{ LETTERS[pick.s] }} only: a proposal splits its
        {{ pickedCount }} patches afresh and takes its place.
      </div>
      <div v-else-if="fpp.unlabelled.value.length || !hasPainted" class="text-caption text-grey-7">
        For the {{ fpp.unlabelled.value.length }} patches without a label. Nothing changes until you
        use the proposal.
      </div>
      <!-- Every patch in a section you painted: the help left is a sewing order in each. -->
      <div v-else class="text-caption text-grey-7">
        Every patch is in a section. Number painted sections finds a sewing order inside each one.
      </div>
      <div class="row" style="gap: 6px">
        <q-btn
          v-for="a in APPROACH"
          :key="a.value"
          dense
          no-caps
          :outline="!(pick.peek && pick.approach === a.value)"
          :unelevated="pick.peek && pick.approach === a.value"
          :color="pick.peek && pick.approach === a.value ? 'primary' : undefined"
          :label="a.label"
          :disable="ro || (propOne === undefined && !fpp.unlabelled.value.length)"
          @click="propose(a.value)"
        />
      </div>
      <div v-if="pick.peek" class="proposal row items-center q-pa-xs" style="gap: 6px">
        <span class="text-caption col">{{ proposalText }}</span>
        <q-btn
          dense
          unelevated
          no-caps
          color="primary"
          label="Use it"
          :disable="ro || !fpp.suggestion.value.list"
          @click="useSuggestion"
        />
        <q-btn dense flat no-caps label="Another" @click="pick.alt++" />
        <q-btn dense flat no-caps label="Cancel" @click="pick.peek = false" />
      </div>
      <div class="row" style="gap: 6px">
        <q-btn
          dense
          flat
          no-caps
          :label="pick.scope === 'one' ? `Clear ${LETTERS[pick.s]} labels` : 'Clear labels'"
          :disable="ro || (pick.scope === 'one' && !pickedCount)"
          @click="clearLabels"
        />
        <q-btn
          dense
          flat
          no-caps
          :label="pick.scope === 'one' ? `Clear ${LETTERS[pick.s]} numbers` : 'Clear numbers'"
          :disable="ro || !hasNumbers"
          @click="
            setFoundation(unnumber(fpp.foundation.value, pick.scope === 'one' ? pick.s : undefined))
          "
        />
        <q-btn
          dense
          no-caps
          :flat="!!fpp.unlabelled.value.length || !hasPainted"
          :unelevated="!fpp.unlabelled.value.length && hasPainted"
          :color="!fpp.unlabelled.value.length && hasPainted ? 'primary' : undefined"
          :label="
            pick.scope === 'one' ? `Number ${LETTERS[pick.s]} in order` : 'Number painted sections'
          "
          :disable="ro || !hasPainted"
          @click="numberThem"
        />
      </div>
      <div class="row items-center justify-between">
        <div class="text-subtitle2">Section</div>
        <q-toggle
          :model-value="pick.n === null && !pick.erase"
          dense
          left-label
          icon="brush"
          label="Paint"
          @update:model-value="(v) => (v ? paintMode() : pickSection(pick.s))"
        />
      </div>
      <div class="chips">
        <q-btn
          v-for="s in sectionCount"
          :key="s"
          dense
          no-caps
          :unelevated="s - 1 === pick.s && !pick.erase"
          :outline="!(s - 1 === pick.s && !pick.erase)"
          :color="s - 1 === pick.s && !pick.erase ? 'primary' : undefined"
          :style="s - 1 === pick.s && !pick.erase ? {} : { color: ink(s - 1) }"
          :label="LETTERS[s - 1]"
          @click="pickSection(s - 1, true)"
          @mouseenter="pick.hotSection = s - 1"
          @mouseleave="pick.hotSection = null"
          @touchstart.passive="hold(s - 1, null)"
          @touchend="unhold"
        />
      </div>
      <div class="text-subtitle2">Sewing number</div>
      <div class="chips">
        <q-btn
          dense
          no-caps
          label="⛔"
          :unelevated="pick.n === null && !pick.erase"
          :outline="!(pick.n === null && !pick.erase)"
          :color="pick.n === null && !pick.erase ? 'primary' : undefined"
          aria-label="No number: drag to paint the section onto patches"
          @click="paintMode"
        />
        <q-btn
          v-for="n in shownNumbers"
          :key="n"
          dense
          no-caps
          :unelevated="n === pick.n && !pick.erase"
          :outline="!(n === pick.n && !pick.erase)"
          :color="n === pick.n && !pick.erase ? 'primary' : undefined"
          :class="{ used: used.has(n) }"
          :label="`${LETTERS[pick.s]}${n}`"
          @click="
            pick.n = n;
            pick.erase = false;
          "
          @mouseenter="hotNumber(n)"
          @mouseleave="hotNumber(null)"
          @touchstart.passive="hold(pick.s, n)"
          @touchend="unhold"
        />
      </div>
      <q-toggle v-model="pick.erase" dense label="Erase labels" />
      <div class="text-caption text-grey-7">
        Pick a section, then tap patches in sewing order: each tap places the number and moves on.
        With ⛔ or Paint, drag over patches to paint the section on without numbers. Hover or press
        and hold a section to light its patches.
      </div>
    </template>

    <!-- Status -->
    <div class="status q-pa-sm" :class="statusClass">
      <div v-for="(l, i) in statusLines" :key="i" :class="{ 'text-warning': l.warn }">
        {{ l.text }}
        <span v-if="l.show || l.fix" class="row q-mt-xs q-mb-xs" style="gap: 6px">
          <q-btn
            v-if="l.show"
            dense
            outline
            no-caps
            size="sm"
            :label="pick.lit?.key === l.text ? 'Hide' : 'Show'"
            @click="toggleLit(l.text, l.show)"
          />
          <q-btn
            v-if="l.fix"
            dense
            outline
            no-caps
            size="sm"
            :label="l.fix.label"
            :disable="ro"
            @click="l.fix.run"
          />
        </span>
      </div>
      <q-btn
        v-if="showGrowSwitch"
        dense
        outline
        no-caps
        class="q-mt-xs"
        label="Try Grow sections"
        @click="propose('grow')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { syncedGrid } from '@/editor/snap';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useSearchItems } from '@/composables/search';
import { useQuasar } from 'quasar';
import { carveRegions, regionSections } from '@/model/fpp/carve-lines';
import type { Pt } from '@/model/fpp/sew';
import SlidePicker from '@/components/SlidePicker.vue';
import TintPicker from '@/components/TintPicker.vue';
import SliderRow from '@/components/FppSliderRow.vue';
import FieldGroup from '@/components/FieldGroup.vue';
import type { Fpp } from '@/composables/fpp';
import { useEditorStore, type FppStep } from '@/stores/editor';
import type { Foundation, FppFrame, FppReference } from '@/model/schema/block';
import type { FppPrefs, SnapKind } from '@/model/fpp/prefs';
import {
  LETTERS,
  findSplit,
  index as sewIndex,
  joinConflicts,
  joinText,
  stuckGroup,
} from '@/model/fpp/sew';
import { ordersText } from '@/model/fpp/hyper';
import {
  dropSection,
  inJoinOrder,
  numberPainted,
  sectionPatches,
  splitSection,
  unnumber,
  usedIn,
  withProposal,
} from '@/model/fpp/sections';
import { addSeam, dragTo, nearMisses, nodeNear, startDrag, straightenAt } from '@/model/fpp/graph';
import type { FppLit } from '@/stores/editor';
import type { Seg } from '@/model/fpp/geom';
import { SECTION_INKS } from '@/model/fpp/colors';
import { putImage } from '@/storage/images';
import { storeMask } from '@/render/fpp-mask';
import type { Asset } from '@/model/schema/shared';

const props = defineProps<{ fpp: Fpp; readonly: boolean; units: string }>();
const emit = defineEmits<{
  reference: [r: FppReference];
  removeReference: [];
  rotate: [deg: number, key: string];
  frame: [f: FppFrame, key: string];
  mask: [mask: Asset | null, key: string];
  foundation: [f: Foundation, key: string];
  say: [message: string];
}>();
const $q = useQuasar();
const editor = useEditorStore();
const pick = editor.fppPick;
const ro = computed(() => props.readonly);
const prefs = computed(() => props.fpp.prefs.value);
const view = computed(() => prefs.value.view);

const STEPS = [
  { value: 'picture', label: 'Picture' },
  { value: 'carve', label: 'Carve' },
  { value: 'detail', label: 'Detail' },
  { value: 'sections', label: 'Sections' },
];
const step = computed({
  get: () => editor.fppStep,
  set: (v: string) => (editor.fppStep = v as FppStep),
});
const PICTURE_TOOLS = [
  { value: 'move', label: 'Move' },
  { value: 'rotate', label: 'Rotate' },
  { value: 'remove', label: 'Mask' },
  { value: 'keep', label: 'Reveal' },
];
const ROT_STEPS = [1, 5, 15, 30, 45, 90].map((d) => ({ value: d, label: `${d}°` }));
/** Center the picture across (`x`) or up and down (`y`) the block; it turns about its middle. */
function centre(axis: 'x' | 'y') {
  const f = props.fpp.reference.value?.frame;
  if (!f) return;
  emit(
    'frame',
    axis === 'x' ? { ...f, x: (1 - f.w) / 2 } : { ...f, y: (1 - f.h) / 2 },
    `fpp-centre-${Date.now()}`,
  );
}
/** Turn the picture by `d` degrees (kept in -180…180). */
function turnBy(d: number) {
  const r = (((((props.fpp.reference.value?.rotate ?? 0) + d + 180) % 360) + 360) % 360) - 180;
  emit('rotate', r === -180 ? 180 : r, `fpp-rotate-${Date.now()}`);
}
const KEEP = [
  { value: 800, label: '800 px' },
  { value: 1600, label: '1600 px' },
  { value: 3200, label: '3200 px' },
];
const DETAIL = [
  { value: 'hough', label: 'Suggest lines along picture edges' },
  { value: 'fit', label: 'Fit each line I draw to the picture edge' },
  { value: 'outline', label: 'Tap a color area to outline it' },
  { value: 'none', label: 'None' },
];
const APPROACH: { value: 'hyper' | 'grow'; label: string }[] = [
  { value: 'hyper', label: 'Seam hypergraph' },
  { value: 'grow', label: 'Grow sections' },
];
// Search (spec 067, owner 2026-12-23): this step's actions, while it's shown.
useSearchItems(() => {
  if (ro.value) return [];
  const step = editor.fppStep;
  return [
    ...(step === 'picture' && props.fpp.reference.value
      ? [
          {
            kind: 'action' as const,
            label: 'Remove the picture',
            icon: 'hide_image',
            run: () => emit('removeReference'),
          },
          ...(props.fpp.picture.value?.bitmap
            ? [
                {
                  kind: 'action' as const,
                  label: 'Remove the background',
                  icon: 'auto_fix_high',
                  run: removeBg,
                },
              ]
            : []),
        ]
      : []),
    ...(step === 'sections' && (propOne.value !== undefined || props.fpp.unlabelled.value.length)
      ? APPROACH.map((a) => ({
          kind: 'action' as const,
          label: `Suggest sections: ${a.label}`,
          icon: 'auto_awesome',
          run: () => propose(a.value),
        }))
      : []),
  ];
});
/** Show a proposal by this approach (the first of its alternatives). */
function propose(a: 'hyper' | 'grow') {
  pick.approach = a;
  pick.alt = 0;
  pick.lit = null;
  pick.peek = true;
}
const proposalText = computed(() => {
  const s = props.fpp.suggestion.value;
  if (!s.list) return 'No proposal.';
  const n = s.list.length,
    from = propOne.value ?? props.fpp.foundation.value?.sections.length ?? 0;
  if (propOne.value !== undefined)
    return n === 1
      ? `Proposal: section ${LETTERS[from]} sewn in one, in this order.`
      : `Proposal: section ${LETTERS[from]} split into ${n} (${LETTERS[from]} to ${LETTERS[from + n - 1]}); later letters move up.`;
  const letters = n === 1 ? LETTERS[from] : `${LETTERS[from]} to ${LETTERS[from + n - 1]}`;
  return `Proposal: ${n} new section${n > 1 ? 's' : ''} (${letters}).`;
});
const SNAP_GROUPS: { label: string; kinds: { k: SnapKind; name: string }[] }[] = [
  { label: '', kinds: [{ k: 'nodes', name: 'Nodes (corners, ends, crossings)' }] },
  { label: 'Grid', kinds: [{ k: 'grid', name: 'Grid points' }] },
  {
    label: 'Guides',
    kinds: [
      { k: 'lines', name: 'Onto lines' },
      { k: 'align', name: 'In line with other lines' },
      { k: 'hv', name: 'Level or plumb with the nearest node' },
      { k: 'angle', name: 'Line angle' },
      { k: 'edge', name: 'Picture edges' },
    ],
  },
];
const STEP_OPTIONS = [5, 15, 22.5, 30, 45, 90].map((a) => ({ value: a, label: `every ${a}°` }));

const setView = (v: Partial<FppPrefs['view']>) =>
  props.fpp.setPrefs('view', { ...view.value, ...v });
const setCarve = (v: Partial<FppPrefs['carve']>) =>
  props.fpp.setPrefs('carve', { ...prefs.value.carve, ...v });
const setDetail = (v: Partial<FppPrefs['detail']>) =>
  props.fpp.setPrefs('detail', { ...prefs.value.detail, ...v });
const setSnap = (k: SnapKind, v: Partial<{ on: boolean; g: number }>) =>
  props.fpp.setPrefs('snap', { ...prefs.value.snap, [k]: { ...prefs.value.snap[k], ...v } });
function setPerSide(v: string | number | null) {
  const n = Math.round(Number(v));
  if (Number.isFinite(n) && n >= 1 && n <= 32) setSnapExtra({ perSide: n });
}
/** One of the grid's divisions (Across, Down): a whole number, 1 to 64. */
function setDivision(i: number, v: string | number | null) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1 || n > 64) return;
  const d: [number, number] = [...props.fpp.prefs.value.snap.divisions];
  d[i] = n;
  const g = syncedGrid(props.fpp.size.value, unitsOf(), { divisions: d }, 64);
  setSnapExtra({ divisions: g.divisions, gridIn: g.step });
}
/** Grid spacing; Across and Down follow it (and it follows them), so switching keeps the grid. */
function setStep(v: number) {
  const { divisions } = syncedGrid(props.fpp.size.value, unitsOf(), { step: v }, 64);
  setSnapExtra({ gridIn: v, divisions });
}
const unitsOf = () => (props.units === 'cm' ? 'cm' : 'in');
const setSnapExtra = (
  v: Partial<{
    step: number;
    gridIn: number;
    gridMode: 'step' | 'divisions';
    divisions: [number, number];
    perSide: number;
  }>,
) => props.fpp.setPrefs('snap', { ...prefs.value.snap, ...v });

/** Carving the hidden background: a checkerboard, the usual sign for see-through. */
const HIDDEN_CHIP = 'repeating-conic-gradient(#bbb 0 25%, #fff 0 50%) 0 0 / 8px 8px';
const rgb = (c: number[]) => `rgb(${c.map(Math.round).join(',')})`;
const ink = (s: number) => SECTION_INKS[s % SECTION_INKS.length];

function addSeg(s: Seg) {
  const g = props.fpp.graph();
  if (addSeam(g, s[0], s[1])) props.fpp.commit(g);
}

// --- Picture: read, downscale (picked with a preview), kept against the original ---
const file = ref<File | null>(null);
const keep = ref(1600);
const pending = ref<{ img: HTMLImageElement; name: string } | null>(null);
const previewUrl = ref('');
const pendingInfo = ref('');
const pendingWarn = ref('');
let previewCanvas: HTMLCanvasElement | null = null;
function pickFile(f: File | null) {
  if (!f) return;
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.onload = () => {
    pending.value = { img, name: f.name };
    previewPending();
    URL.revokeObjectURL(url);
  };
  img.onerror = () => emit('say', 'That file couldn’t be read as a picture.');
  img.src = url;
}
const sameSource = () => {
  const r = props.fpp.reference.value,
    p = pending.value;
  return (
    !!r &&
    !!p &&
    r.source.name === p.name &&
    r.source.width === p.img.naturalWidth &&
    r.source.height === p.img.naturalHeight
  );
};
/** A picture left out of a shared copy (only its place kept): the same pixel size. */
const samePlaced = () => {
  const was = props.fpp.placed.value,
    p = pending.value;
  return !!was && !!p && was.width === p.img.naturalWidth && was.height === p.img.naturalHeight;
};
function previewPending() {
  const p = pending.value;
  if (!p) return;
  const k = Math.min(1, keep.value / Math.max(p.img.naturalWidth, p.img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(p.img.naturalWidth * k));
  c.height = Math.max(1, Math.round(p.img.naturalHeight * k));
  c.getContext('2d')?.drawImage(p.img, 0, 0, c.width, c.height);
  previewCanvas = c;
  previewUrl.value = c.toDataURL('image/jpeg', 0.8);
  pendingInfo.value = `${p.name}: ${p.img.naturalWidth} × ${p.img.naturalHeight} px, kept at ${c.width} × ${c.height}.`;
  const r = props.fpp.reference.value;
  const was = props.fpp.placed.value;
  pendingWarn.value =
    r && !sameSource()
      ? `Not the picture this block was placed on (${r.source.name}, ${r.source.width} × ${r.source.height} px): it will be fitted to the block.`
      : !r && was
        ? samePlaced()
          ? 'The same size as the picture this block was drawn over: it goes back where that one was.'
          : `Not the size of the picture this block was drawn over (${was.width} × ${was.height} px): it will be fitted to the block.`
        : '';
}
function cancel() {
  pending.value = null;
  previewUrl.value = '';
  file.value = null;
}
const toBlob = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob | null>((resolve) => c.toBlob(resolve, type, q));
async function use() {
  const p = pending.value,
    c = previewCanvas;
  if (!p || !c) return;
  let blob = await toBlob(c, 'image/webp', 0.85);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(c, 'image/jpeg', 0.88);
  if (!blob) return emit('say', 'That picture couldn’t be kept.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const meta = { type: blob.type, width: c.width, height: c.height };
  const sha256 = await putImage(bytes, meta);
  const old = props.fpp.reference.value;
  // The same original again (name and pixel size): same place and size. Else fitted to the block.
  // A picture left out of a shared copy: by its pixel size alone (the name wasn't kept).
  let frame =
    old && sameSource() ? old.frame : !old && samePlaced() ? props.fpp.placed.value!.frame : null;
  // The same original keeps its mask too (stretched over the new copy), and its turn.
  const mask = old && sameSource() ? old.mask : undefined;
  const rotate = frame
    ? old && sameSource()
      ? old.rotate
      : props.fpp.placed.value?.rotate
    : undefined;
  if (!frame) {
    const [w, h] = props.fpp.size.value;
    const aspect = p.img.naturalWidth / p.img.naturalHeight;
    const rw = Math.min(w, h * aspect),
      rh = rw / aspect;
    frame = { x: (w - rw) / 2 / w, y: (h - rh) / 2 / h, w: rw / w, h: rh / h };
  }
  emit('reference', {
    image: { sha256, ...meta },
    source: { name: p.name.slice(0, 255), width: p.img.naturalWidth, height: p.img.naturalHeight },
    frame,
    ...(rotate ? { rotate } : {}),
    ...(mask ? { mask } : {}),
  });
  // A new picture shows in full, whatever the opacity was (owner, 2026-12-16).
  setView({ pictureOpacity: 1 });
  cancel();
}

// --- Background removal (U²-Net small, downloaded on first use) ---
const removing = ref(false);
async function removeBg() {
  const r = props.fpp.reference.value,
    bm = props.fpp.picture.value?.bitmap;
  if (!r || !bm) return;
  removing.value = true;
  try {
    const { subjectMask } = await import('@/render/fpp-background');
    // The mask at the kept picture's size; the picture itself stays as it is.
    const c = await subjectMask(bm, bm.width, bm.height);
    emit('mask', await storeMask(c), `fpp-mask-${Date.now()}`);
    setView({ mask: true });
  } catch {
    emit(
      'say',
      navigator.onLine
        ? 'The background couldn’t be removed from this picture.'
        : 'Removing the background needs a connection the first time, to download it.',
    );
  } finally {
    removing.value = false;
  }
}

// --- Sections ---
const sectionCount = computed(() => {
  const used = props.fpp.foundation.value?.sections.length ?? 0;
  return Math.min(LETTERS.length, Math.max(2, used + 1, pick.s + 1));
});
const used = computed(() => usedIn(props.fpp.foundation.value, pick.s));
/** Numbers shown: each once the one before it is placed (1 always; the picked one too). */
const shownNumbers = computed(() => {
  const out: number[] = [];
  const max = Math.max(props.fpp.patches.value.length, pick.n ?? 0);
  for (let n = 1; n <= max; n++) if (n === 1 || used.value.has(n - 1) || n === pick.n) out.push(n);
  return out;
});
/** Pick section s: its next number, or still painting without numbers (⛔) when that's on. */
/** Clear the picked section's labels (or all), then number from its first patch again (A1). */
function clearLabels() {
  const one = pick.scope === 'one';
  setFoundation(one ? dropSection(props.fpp.foundation.value, pick.s) : { sections: [] });
  if (!one) pick.s = 0;
  pick.n = 1;
}
function pickSection(s: number, keepPaint = false) {
  const painting = keepPaint && pick.n === null && !pick.erase;
  pick.s = s;
  pick.erase = false;
  pick.n = painting ? null : (props.fpp.foundation.value?.sections[s]?.patches.length ?? 0) + 1;
}
function paintMode() {
  pick.n = null;
  pick.erase = false;
}
function hotNumber(n: number | null) {
  pick.hotSection = n === null ? null : pick.s;
  pick.hotNumber = n;
}
let holdTimer = 0;
function hold(s: number, n: number | null) {
  window.clearTimeout(holdTimer);
  holdTimer = window.setTimeout(() => {
    pick.hotSection = s;
    pick.hotNumber = n;
  }, 350);
}
function unhold() {
  window.clearTimeout(holdTimer);
  pick.hotSection = null;
  pick.hotNumber = null;
}
/** The areas the carve lines enclose, when there are detail lines inside some (else none). */
const carveAreas = computed(() => {
  const g = props.fpp.current.value;
  const carve = props.fpp.carveLines.value;
  if (!g || g.lines.every((l) => carve.has(l.id))) return null;
  const segs = g.lines
    .filter((l) => carve.has(l.id))
    .map((l): [Pt, Pt] => [g.nodes.get(l.a)!, g.nodes.get(l.b)!]);
  const areas = carveRegions(props.fpp.shape.value, segs);
  return areas.length > 1 ? areas : null;
});
function fromCarve() {
  const areas = carveAreas.value;
  if (!areas) return;
  const go = () => setFoundation(regionSections(areas));
  if (!props.fpp.foundation.value?.sections.some((s) => s.patches.length || s.painted?.length))
    return go();
  $q.dialog({
    title: 'Replace the sections?',
    message: `This block has sections already. Make ${areas.length} new ones from the carve areas instead?`,
    cancel: true,
    ok: { label: 'Replace', color: 'primary', unelevated: true },
  }).onOk(go);
}
const setFoundation = (f: Foundation) => {
  pick.peek = false;
  emit('foundation', f, `fpp-sections-${Date.now()}`);
};
const one = computed(() => (pick.scope === 'one' ? pick.s : undefined));
/** A proposal's section: the picked one when it has patches, else new ones for the unlabelled. */
const propOne = computed(() => (pickedCount.value ? one.value : undefined));
const inScope = computed(() =>
  (props.fpp.foundation.value?.sections ?? []).filter(
    (_, i) => one.value === undefined || i === one.value,
  ),
);
/** Sections in scope have sewing numbers (Clear numbers takes them off, their patches kept). */
const hasNumbers = computed(() => inScope.value.some((s) => s.patches.length));
const hasPainted = computed(() => inScope.value.some((s) => s.painted?.length));
const pickedCount = computed(() => sectionPatches(props.fpp.foundation.value, pick.s).length);
function numberThem() {
  const f = props.fpp.foundation.value;
  if (!f) return;
  const r = numberPainted(f, props.fpp.shape.value, undefined, one.value);
  setFoundation(r.foundation);
  if (r.failed.length)
    emit(
      'say',
      `No sewing order found for ${r.failed.map((s) => LETTERS[s]).join(', ')}: those stay unnumbered.`,
    );
}
function useSuggestion() {
  const s = props.fpp.suggestion.value;
  if (!s.list) {
    const name = APPROACH.find((a) => a.value === pick.approach)?.label ?? '';
    emit(
      'say',
      s.gaveUp
        ? `No suggestion: ${name} gave up on ${props.fpp.unlabelled.value.length} patches. Try Grow sections.`
        : `No suggestion: ${name} finds no way to sew this design. Try Grow sections.`,
    );
    return;
  }
  // The new sections go after the quilter's own, or in place of the picked one.
  setFoundation(withProposal(props.fpp.foundation.value, s.list, propOne.value));
  pickSection(propOne.value ?? 0);
}

// --- Status ---
const showGrowSwitch = computed(
  () =>
    editor.fppStep === 'sections' &&
    pick.peek &&
    pick.approach !== 'grow' &&
    !props.fpp.suggestion.value.list &&
    props.fpp.patches.value.length > 1,
);
const statusLines = computed(() => {
  const out: {
    text: string;
    warn?: boolean;
    show?: Omit<FppLit, 'key'>;
    fix?: { label: string; run: () => void };
  }[] = [];
  const st = props.fpp.status.value;
  if (!st) return out;
  if (editor.fppStep === 'picture') {
    const r = props.fpp.reference.value;
    out.push({
      text: r
        ? `${r.source.name} placed. Drag it to move it; drag a corner to size it.`
        : 'No picture yet. It’s optional: go on to Carve to draw without one.',
    });
    return out;
  }
  if (editor.fppStep !== 'sections') {
    out.push({
      text: `${st.patches} patch${st.patches === 1 ? '' : 'es'}, ${st.lines} line${st.lines === 1 ? '' : 's'}.`,
    });
    if (st.loose)
      out.push({ text: `${st.loose} loose end${st.loose > 1 ? 's' : ''} (orange).`, warn: true });
    if (editor.fppStep === 'carve' && props.fpp.carve.value.done.size)
      out.push({
        text: `${props.fpp.carve.value.done.size} of ${st.patches} patches are one color (✓).`,
      });
    const a = st.analysis;
    if (a)
      out.push(
        a.ok
          ? { text: `✓ Sews as one section (${ordersText(a.count)}).` }
          : {
              text: `Needs sections (${a.why === 'overlap' ? 'seams overlap' : 'seams form a cycle'}): the Sections step suggests them.`,
            },
      );
    if (st.near.length)
      out.push({
        text: `${st.near.length} node${st.near.length > 1 ? 's sit' : ' sits'} a hair off a line, so the seams there read as bent or crossed.`,
        warn: true,
        show: { at: st.near.map((x) => x.to) },
        fix: { label: 'Put on the line', run: snapNear },
      });
    if (st.crossings)
      out.push({
        text: `${st.crossings} crossing${st.crossings > 1 ? 's' : ''}: seams must end in a T.`,
        warn: true,
      });
    return out;
  }
  const f = props.fpp;
  const labels = f.labels.value;
  // Lines meant to be straight, drawn slightly bent: no section can join or sew along them.
  const bent = f.junctions.value.filter((y) => y.bend < BENT);
  if (st.near.length)
    out.push({
      text: `${st.near.length} node${st.near.length > 1 ? 's sit' : ' sits'} a hair off a line, so the seams there read as bent or crossed.`,
      warn: true,
      show: { at: st.near.map((x) => x.to) },
      fix: { label: 'Put on the line', run: snapNear },
    });

  if (bent.length)
    out.push({
      text: `A line that looks straight bends slightly at ${bent.length === 1 ? 'one point' : `${bent.length} points`} (${bent.map((y) => `${y.bend.toFixed(1)}°`).join(', ')}), so nothing can be sewn or joined straight across ${bent.length === 1 ? 'it' : 'them'}. Straighten puts them on straight lines.`,
      warn: true,
      show: { at: bent.map((y) => y.p), ids: [...new Set(bent.flatMap((y) => y.ids))] },
      fix: { label: 'Straighten', run: () => straighten(bent.map((y) => y.p)) },
    });
  if (pick.peek) {
    const s = f.suggestion.value;
    if (!s.list)
      out.push({
        text: s.gaveUp
          ? `This approach gave up on ${f.unlabelled.value.length} patches (too many to search). Try Grow sections, or label patches yourself.`
          : s.at?.length
            ? `This approach finds no way to sew it: ${s.at.length === 1 ? 'one point has' : `${s.at.length} points have`} three or more seams meeting with none carrying straight on, which needs a set-in seam. Run one of them on as a line in Detail, try Grow sections, or label patches yourself.`
            : f.labels.value.size
              ? `This approach finds no way to split the ${f.unlabelled.value.length} patches without a label into sections joined along straight lines: no straight line splits them without cutting a patch. Try Grow sections, or label more patches yourself.`
              : 'This approach finds no way to sew it: some patches can only be reached by a set-in seam. Add lines in Detail, try Grow sections, or label patches yourself.',
        warn: true,
        ...(s.gaveUp
          ? {}
          : s.at?.length
            ? { show: { at: s.at, ids: s.stuck ?? [] } }
            : s.stuck?.length
              ? { show: { ids: s.stuck } }
              : { show: { ids: f.unlabelled.value.map((p) => p.id) } }),
      });
    if (!s.list) return out;
  }
  const unl = st.patches - labels.size;
  if (unl > 0)
    out.push({
      text: `${unl} patch${unl > 1 ? 'es' : ''} without a label.`,
      warn: true,
      show: { ids: f.unlabelled.value.map((p) => p.id) },
    });
  const r = f.sectionReport.value;
  f.checks.value.forEach((c, i) => {
    const L = LETTERS[c.s];
    if (c.painted)
      out.push({
        text: `${L}: ${c.order.length} patches, ${c.painted} without a number: ${c.sews === null ? 'too big to check quickly' : c.sews ? 'it sews in some order' : 'no sewing order works for it (red)'}.`,
        warn: c.sews === false,
        ...(c.sews === false ? { show: { ids: c.order } } : {}),
      });
    else {
      const bad = r?.each[i]?.steps.find((x) => !x.ok);
      out.push({
        text: `${L}: ${c.order.length} patch${c.order.length > 1 ? 'es' : ''}${bad ? `, ${L}${c.order.indexOf(bad.id) + 1} can’t be sewn on next (red): it ${bad.why ?? 'doesn’t join along a straight line'}` : ', sews in order'}.`,
        warn: !!bad,
        ...(bad ? { show: { ids: [bad.id] } } : {}),
      });
    }
  });
  const so = splitOffer.value;
  if (so && so.f === f.foundation.value) {
    const L = LETTERS[so.s]!,
      n = so.runs.length,
      next =
        n === 1
          ? `section ${LETTERS[so.s + 1]}`
          : `sections ${LETTERS[so.s + 1]} to ${LETTERS[so.s + n]}`;
    out.push({
      text: `Splitting ${L} after ${L}${so.k} ${so.all ? 'lets all the sections join' : `clears ${so.fixed.map(([a, b]) => `${LETTERS[a]} + ${LETTERS[b]}`).join(', ')}, though not everything joins yet`}: ${L}${so.k + 1} on becomes ${next}, and the letters after move up ${n === 1 ? 'one' : n}. (The same as joining ${L} part-way and sewing its last pieces on after.)`,
      warn: true,
      show: { ids: so.runs.flat() },
      fix: {
        label: `Split ${L}`,
        run: () => setFoundation(splitSection(so.f, so.s, so.k, so.runs)),
      },
    });
  }
  if (r && r.each.every((e, i) => e.ok || f.checks.value[i]?.painted))
    out.push(
      r.tree === null
        ? joinsText(f.checks.value.map((c) => c.order))
        : (() => {
            const reordered = inJoinOrder(f.foundation.value, r.tree, f.checks.value);
            return reordered
              ? {
                  text: `✓ ${joinText(r.tree)}`,
                  fix: {
                    label: 'Letter sections in join order',
                    run: () => setFoundation(reordered),
                  },
                }
              : { text: `✓ ${joinText(r.tree)}` };
          })(),
    );
  return out;
});
/** Why the sections don't join, and where: pairs that never can, else a hint. */
function joinsText(sections: string[][]) {
  const ix = sewIndex(props.fpp.shape.value);
  const bad = joinConflicts(ix, sections);
  const name = (i: number) => LETTERS[i] ?? '?';
  if (!bad.length) {
    const g = stuckGroup(ix, sections);
    const names = g.map(name);
    const list =
      names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
    return {
      text: `${list} can’t be joined in any order: every two of them can, but no straight seam splits them into two parts that each join (one of them meets the others on several sides).`,
      warn: true,
      show: { ids: g.flatMap((i) => sections[i]!) },
    };
  }
  const bent = bad.filter((x) => x.why === 'bent').map((x) => name(x.a) + name(x.b));
  const through = bad.filter((x) => x.why !== 'bent').map((x) => name(x.a) + name(x.b));
  const parts = [
    bent.length ? `${bent.join(', ')} meet along a bent line` : '',
    through.length
      ? `the line of the seam between ${through.join(', ')} runs through one of them`
      : '',
  ].filter(Boolean);
  return {
    text: `The sections can’t all be joined along straight seams: ${parts.join('; ')}. Every two sections that touch get joined at some step, so their shared seam has to be straight with each wholly on its side.`,
    warn: true,
    show: { segs: bad.flatMap((x) => x.segs) },
  };
}
/**
 * A split that helps the sections join, looked for by itself a moment after the labels stop
 * changing while they don't all join (it tries each section at each piece, too slow for every
 * tap), kept with the foundation it was found for.
 */
const splitOffer = ref<{
  f: Foundation;
  s: number;
  k: number;
  runs: string[][];
  all: boolean;
  fixed: [number, number][];
} | null>(null);
let splitTimer = 0;
watch(
  () => [props.fpp.sectionReport.value, editor.fppStep] as const,
  ([r]) => {
    window.clearTimeout(splitTimer);
    const f = props.fpp.foundation.value;
    if (splitOffer.value?.f !== f) splitOffer.value = null;
    if (editor.fppStep !== 'sections' || !f || !r || r.tree !== null || hasPainted.value) return;
    if (!r.each.every((e) => e.ok)) return;
    splitTimer = window.setTimeout(() => {
      if (props.fpp.foundation.value !== f) return;
      const ix = sewIndex(props.fpp.shape.value);
      const found = findSplit(
        ix,
        f.sections.map((x) => x.patches),
      );
      if (found) splitOffer.value = { f, ...found };
    }, 600);
  },
  { immediate: true },
);
onBeforeUnmount(() => window.clearTimeout(splitTimer));
/** What the almost-straight marks found, for the caption under the switch. */
const bendText = computed(() => {
  const n = props.fpp.bends.value.length;
  return n
    ? `${n} slight bend${n > 1 ? 's' : ''} (orange): lines meant to be straight? Straighten (T) joins them.`
    : 'No slight bends: lines that look straight are.';
});
/** Below this many degrees, a Y junction is a straight line drawn slightly bent. */
const BENT = 5;
function toggleLit(key: string, show: Omit<FppLit, 'key'>) {
  pick.lit = pick.lit?.key === key ? null : { key, ...show };
}
/** Put the nodes at these points (and the lines through them) back on straight lines. */
/** Nodes a hair off a line, put exactly on it (the lines and nodes riding on theirs follow). */
function snapNear() {
  const g = props.fpp.graph();
  const near = nearMisses(g, 25 * props.fpp.tol());
  for (const { id, to } of near) {
    const d = startDrag(g, id);
    d.host = null;
    dragTo(g, d, to, to, 0);
  }
  pick.lit = null;
  if (near.length) props.fpp.commit(g);
}
function straighten(points: [number, number][]) {
  const g = props.fpp.graph();
  const ids = points.map((p) => nodeNear(g, p, 1e-4));
  let moved = false;
  for (const id of ids) if (id && straightenAt(g, id, BENT)) moved = true;
  pick.lit = null;
  if (moved) props.fpp.commit(g);
}
// A shown message's marks follow it: redrawn as it changes, gone once it's fixed (owner, 2026-12-16).
watch(statusLines, (lines) => {
  const key = pick.lit?.key;
  if (!key) return;
  // The same message, its counts aside ("3 patches…" → "2 patches…").
  const kind = (t: string) => t.replace(/\d+/g, '#');
  const l = lines.find((x) => kind(x.text) === kind(key));
  pick.lit = l?.show ? { key: l.text, ...l.show } : null;
});
const statusClass = computed(() => (statusLines.value.some((l) => l.warn) ? 'warnish' : 'ok'));
</script>

<style scoped>
.preview {
  max-width: 100%;
  border: 1px solid rgba(0, 0, 0, 0.15);
}
.chip {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 3px;
  margin-right: 6px;
  border: 1px solid rgba(0, 0, 0, 0.25);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.chips .used {
  opacity: 0.45;
  text-decoration: line-through;
}
.value {
  min-width: 3em;
  text-align: right;
}
.proposal {
  border: 1px solid var(--q-primary);
  border-radius: 6px;
}
.status {
  border-radius: 6px;
  font-size: 13px;
  background: rgba(0, 0, 0, 0.04);
}
.status.ok {
  background: rgba(46, 125, 50, 0.1);
}
.status.warnish {
  background: rgba(239, 108, 0, 0.1);
}
</style>
