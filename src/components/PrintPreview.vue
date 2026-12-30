<template>
  <!-- On screen: toolbar + sheets scaled to fit. A second, print-only copy lives at the body level so
       printing shows nothing but the sheets. -->
  <Teleport to="body" :disabled="!printOnly">
    <div
      v-if="doc && view"
      ref="root"
      :class="printOnly ? 'print-root' : 'print-preview col scroll'"
    >
      <!-- Fabric images for printed shapes (spec 014), tiled at their real size. -->
      <svg
        v-if="fabricPatterns.length"
        class="pattern-defs"
        width="0"
        height="0"
        aria-hidden="true"
      >
        <defs>
          <pattern
            v-for="p in fabricPatterns"
            :id="p.id"
            :key="p.id"
            patternUnits="userSpaceOnUse"
            :width="p.w"
            :height="p.h"
          >
            <image :href="p.url" :width="p.w" :height="p.h" preserveAspectRatio="none" />
          </pattern>
        </defs>
      </svg>
      <div v-if="!printOnly" class="row items-center q-pa-sm toolbar" style="gap: 8px">
        <div class="col text-caption text-grey-7">
          {{ pageCount }} page{{ pageCount === 1 ? '' : 's' }} · {{ paperLabel }} · print at 100%
          scale<template
            v-if="
              sheets.some(
                (x) => x.kind === 'picture' || (x.kind === 'templates' && prefs.squareOnTemplate),
              )
            "
            >, then check a scale square with a ruler</template
          >.
        </div>
        <q-btn color="primary" no-caps icon="print" label="Print" @click="print" />
      </div>

      <div class="sheets" :style="printOnly ? undefined : { zoom: scale }">
        <!-- Measuring copies (hidden) of the flowing pages give the heights for splitting them. -->
        <section
          v-for="{ s, i, measure } in entries"
          :key="measure ? `m${i}` : i"
          class="sheet"
          :class="{ flow: !measure && !s.show && FLOW.has(s.kind), measure, tool: isTool(s) }"
          :style="measure ? measureStyle : isTool(s) ? undefined : sheetStyle"
          :data-i="measure ? i : undefined"
        >
          <header
            v-if="!measure && !isTool(s) && onPage(s, 'header')"
            class="row items-baseline no-wrap"
          >
            <div class="col" style="min-width: 0">
              <div class="ellipsis">
                <b>{{ view.title }}</b> · {{ view.size }} · {{ s.heading }}
                <HelpLink v-if="SHEET_HELP[s.kind]" v-bind="SHEET_HELP[s.kind]!" />
              </div>
              <div v-if="i === 0" class="ellipsis byline">{{ view.byline }}</div>
            </div>
            <div class="text-grey-8 text-right">
              {{ doc.project.name }}
              <div v-if="s.kind === 'picture'" class="byline">Designed in Prunus Quilts</div>
            </div>
          </header>

          <div class="content">
            <!-- Templates: pieces packed at true size -->
            <svg
              class="bleed"
              v-if="s.kind === 'templates'"
              :width="`${area[0]}${units}`"
              :height="`${area[1]}${units}`"
              :viewBox="`0 0 ${area[0]} ${area[1]}`"
            >
              <g v-for="p in s.items" :key="p.key" :transform="`translate(${p.x} ${p.y})`">
                <template v-if="p.keyBlock">
                  <path
                    v-for="(d, j) in p.keyBlock.paths"
                    :key="j"
                    :d="d"
                    :fill="p.keyBlock.fills?.[j] ?? 'none'"
                    stroke="#000"
                    :stroke-width="p.keyBlock.fills ? stroke * 1.6 : stroke"
                  />
                  <path
                    v-for="(d, j) in p.keyBlock.thin ?? []"
                    :key="`t${j}`"
                    :d="d"
                    fill="none"
                    stroke="#777"
                    :stroke-width="stroke * 0.5"
                  />
                  <text
                    v-for="(l, j) in p.keyBlock.labels"
                    :key="`l${j}`"
                    :x="l.x"
                    :y="l.y + (p.keyBlock.labelSize ?? font * 0.6) * 0.35"
                    :font-size="p.keyBlock.labelSize ?? font * 0.6"
                    :font-weight="p.keyBlock.labelSize ? 'bold' : undefined"
                    text-anchor="middle"
                    :class="{ halo: !!p.keyBlock.labelSize }"
                    :stroke-width="(p.keyBlock.labelSize ?? 0) * 0.22"
                  >
                    {{ l.text }}
                  </text>
                  <text :x="0" :y="p.keyBlock.height + font" :font-size="font * 0.8">
                    {{ p.keyBlock.title ?? 'Key' }}
                  </text>
                  <text
                    v-if="fabricLegend && !p.keyBlock.title"
                    :x="0"
                    :y="p.keyBlock.height + font * 2.1"
                    :font-size="font * 0.7"
                  >
                    Fabrics: {{ fabricLegend }}
                  </text>
                  <text
                    v-for="(line, j) in p.keyBlock.note ?? []"
                    :key="`n${j}`"
                    :x="0"
                    :y="
                      p.keyBlock.height +
                      font * ((fabricLegend && !p.keyBlock.title ? 3.1 : 2) + j * 0.9)
                    "
                    :font-size="font * 0.7"
                  >
                    {{ line }}
                  </text>
                </template>
                <TemplatePiece v-else :piece="p" :look="lookFor(p)" :fmt="fmt" />
              </g>
            </svg>

            <!-- A template bigger than a page (spec 059): one of its sheets, with its alignment aids -->
            <svg
              v-else-if="s.kind === 'poster'"
              :width="`${s.page[0]}${units}`"
              :height="`${s.page[1]}${units}`"
              :viewBox="`${s.sheet.x} ${s.sheet.y} ${s.page[0]} ${s.page[1]}`"
            >
              <template v-for="(b, bi) in [posterBits(s)]" :key="bi">
                <rect
                  v-for="(o, j) in b.shade"
                  :key="`o${j}`"
                  :x="o[0]"
                  :y="o[1]"
                  :width="o[2]"
                  :height="o[3]"
                  fill="rgba(0,0,0,0.07)"
                  stroke="none"
                />
                <g
                  v-for="x in s.pieces"
                  :key="x.key"
                  :transform="`translate(${x.at[0]} ${x.at[1]})`"
                >
                  <TemplatePiece :piece="x.piece" :look="lookFor(x.piece)" :fmt="fmt" />
                </g>
                <line
                  v-for="(t, j) in b.trims"
                  :key="`t${j}`"
                  :x1="t[0][0]"
                  :y1="t[0][1]"
                  :x2="t[1][0]"
                  :y2="t[1][1]"
                  stroke="#000"
                  :stroke-width="stroke * 1.2"
                  :stroke-dasharray="`${stroke * 6} ${stroke * 4}`"
                />
                <template v-for="(m, j) in s.marks" :key="`m${j}`">
                  <path
                    v-for="k in s.aids.marks"
                    :key="k"
                    :d="markPath(k, m, units === 'in' ? 0.18 : 0.45)"
                    fill="none"
                    stroke="#000"
                    :stroke-width="stroke"
                  />
                </template>
                <text
                  v-for="(j, n) in b.joins"
                  :key="`j${n}`"
                  :transform="`translate(${j.x} ${j.y}) rotate(${j.deg})`"
                  :font-size="font * 0.7"
                  text-anchor="middle"
                  class="halo"
                  :stroke-width="font * 0.18"
                >
                  {{ j.text }}
                </text>
                <g v-if="b.square">
                  <rect
                    :x="b.square[0]"
                    :y="b.square[1]"
                    :width="scaleSquare"
                    :height="scaleSquare"
                    fill="none"
                    stroke="#000"
                    :stroke-width="stroke"
                  />
                  <text
                    :x="b.square[0] + scaleSquare / 2"
                    :y="b.square[1] + scaleSquare / 2 + font * 0.25"
                    :font-size="font * 0.7"
                    text-anchor="middle"
                  >
                    {{ fmt(scaleSquare) }}
                  </text>
                </g>
              </template>
            </svg>

            <!-- Its page map: the sheets over the whole template; drag it (or nudge) to move it -->
            <div v-else-if="s.kind === 'posterMap'" class="column items-center" style="gap: 8px">
              <svg
                class="poster-map"
                :class="{ grab: s.tool, clash: s.tool && s.clash }"
                :width="`${Math.min(area[0], (mapBox(s)[2] / mapBox(s)[3]) * area[1] * 0.6)}${units}`"
                :viewBox="mapBox(s).join(' ')"
                @pointerdown="(e) => s.tool && mapDown(e, s)"
                @contextmenu.prevent
                @pointermove="mapMove"
                @pointerup="mapUp"
                @pointercancel="mapUp"
              >
                <rect
                  v-for="(c, j) in mapCells(s)"
                  :key="`c${j}`"
                  :x="c.x"
                  :y="c.y"
                  :width="s.page[0]"
                  :height="s.page[1]"
                  :fill="c.on ? 'rgba(25,118,210,0.06)' : 'none'"
                  :stroke="c.on ? '#1976d2' : '#bbb'"
                  :stroke-width="stroke * 2"
                  :stroke-dasharray="c.on ? undefined : `${stroke * 6} ${stroke * 6}`"
                />
                <!-- Page numbers under the templates (owner, 2026-12-18). -->
                <text
                  v-for="(c, j) in mapCells(s).filter((x) => x.on)"
                  :key="`n${j}`"
                  :x="c.x + s.page[0] / 2"
                  :y="c.y + s.page[1] / 2"
                  :font-size="Math.min(s.page[0], s.page[1]) * 0.18"
                  text-anchor="middle"
                  dominant-baseline="central"
                  fill="#1976d2"
                  font-weight="bold"
                  fill-opacity="0.35"
                >
                  {{ c.name }}
                </text>
                <g
                  v-for="x in s.pieces"
                  :key="x.key"
                  :transform="`translate(${x.at[0]} ${x.at[1]})`"
                >
                  <path
                    :d="d(x.piece.cut)"
                    fill="#fff"
                    fill-opacity="0.6"
                    :stroke="s.tool && picked(s).key === x.key ? '#1976d2' : '#000'"
                    :stroke-width="stroke * 2"
                  />
                  <path :d="d(x.piece.sew)" fill="none" stroke="#000" :stroke-width="stroke" />
                  <line
                    v-for="(l, j) in x.piece.inner ?? []"
                    :key="`i${j}`"
                    :x1="l[0][0]"
                    :y1="l[0][1]"
                    :x2="l[1][0]"
                    :y2="l[1][1]"
                    stroke="#666"
                    :stroke-width="stroke"
                  />
                  <text
                    :x="x.piece.w / 2"
                    :y="x.piece.h / 2"
                    :font-size="Math.min(s.page[0], s.page[1]) * 0.1"
                    text-anchor="middle"
                    dominant-baseline="central"
                    class="halo"
                    :stroke-width="Math.min(s.page[0], s.page[1]) * 0.02"
                  >
                    {{ x.piece.letter }}
                  </text>
                </g>
              </svg>
              <div class="text-caption text-center">
                {{ s.pieces.length === 1 ? 'Template' : 'Templates' }} {{ s.names }} on
                {{ s.grid.sheets.length }} sheet{{ s.grid.sheets.length === 1 ? '' : 's' }} ({{
                  s.aids.join === 'overlap'
                    ? `overlapping by ${fmt(s.grid.overlap)}`
                    : 'trimmed and butted'
                }}).
                <b v-if="s.tool && s.clash" class="text-orange-9">Templates overlap. </b>
                <template v-if="s.tool && editor.posterTool === 'rotate'"
                  >Rotate: tap a template to turn it {{ editor.posterStep }}° (Shift: back).
                </template>
                <template v-else-if="s.tool"
                  >Drag a template to move it on the sheets; the arrows nudge
                  {{ picked(s).piece.letter }}.</template
                >
              </div>
              <div v-if="s.tool" class="row items-center" style="gap: 4px">
                <q-btn
                  dense
                  flat
                  icon="arrow_back"
                  aria-label="Nudge left"
                  @click="nudge(s, -1, 0)"
                />
                <q-btn
                  dense
                  flat
                  icon="arrow_upward"
                  aria-label="Nudge up"
                  @click="nudge(s, 0, -1)"
                />
                <q-btn
                  dense
                  flat
                  icon="arrow_downward"
                  aria-label="Nudge down"
                  @click="nudge(s, 0, 1)"
                />
                <q-btn
                  dense
                  flat
                  icon="arrow_forward"
                  aria-label="Nudge right"
                  @click="nudge(s, 1, 0)"
                />
                <q-btn
                  dense
                  flat
                  no-caps
                  label="Auto-place"
                  @click="poster.resetOffsets(s.pieces.map((x) => x.key))"
                />
              </div>
            </div>

            <!-- Mitered strip ends at true size: cut line, sewing lines, where stitching stops -->
            <svg
              v-else-if="s.kind === 'miter'"
              :width="`${area[0]}${units}`"
              :height="`${area[1]}${units}`"
              :viewBox="`0 0 ${area[0]} ${area[1]}`"
            >
              <g v-for="(g, j) in s.guides" :key="j" :transform="`translate(${g.x} ${g.y})`">
                <g :transform="g.right ? `translate(${g.len} 0) scale(-1 1)` : undefined">
                  <path :d="g.edge" fill="none" stroke="#000" :stroke-width="stroke" />
                  <path
                    :d="`M${g.len} ${seam}H${miterA}L${miterA + g.w} ${seam + g.w}H${g.len}`"
                    fill="none"
                    stroke="#000"
                    :stroke-width="stroke * 0.7"
                    :stroke-dasharray="`${stroke * 3} ${stroke * 3}`"
                  />
                  <circle :cx="miterA + g.w" :cy="seam + g.w" :r="stroke * 4" fill="#000" />
                  <path
                    :d="`M${g.len} 0V${g.cut}`"
                    stroke="#999"
                    :stroke-width="stroke"
                    :stroke-dasharray="`${stroke * 4} ${stroke * 4}`"
                  />
                </g>
                <text
                  :x="g.right ? (g.len - g.cut) / 2 : (g.len + g.cut) / 2"
                  :y="seam + font * 0.9"
                  :font-size="font * 0.7"
                  text-anchor="middle"
                >
                  outer edge
                </text>
                <text
                  :x="g.right ? (g.len - g.cut) / 2 : (g.len + g.cut) / 2"
                  :y="seam + g.w - font * 0.4"
                  :font-size="font * 0.7"
                  text-anchor="middle"
                >
                  inner edge (sewn to the quilt)
                </text>
                <text :x="0" :y="g.cut + font * 1.2" :font-size="font * 0.8">
                  {{ g.right ? 'Right' : 'Left' }} end · strips cut {{ fmt(g.cut) }} wide ({{
                    fmt(g.w)
                  }}
                  finished)
                </text>
                <text :x="0" :y="g.cut + font * 2.2" :font-size="font * 0.7">
                  Outer edges together; cut on the solid 45° line. Stitching ends at the dot.
                </text>
              </g>
            </svg>

            <!-- Rotary cutting chart -->
            <div v-else-if="s.kind === 'rotary'" class="column" style="gap: 10px">
              <div v-if="on(s, 'cap')" data-m="cap" class="text-caption">
                Seam allowance {{ fmt(seam) }} included;
                {{
                  step
                    ? `cut sizes rounded up to the next ${roundingLabel}`
                    : 'cut sizes exact (not rounded)'
                }}. Strips are cut across the usable fabric width ({{ fmt(usableForCuts) }}).
              </div>
              <template v-for="g in s.groups" :key="g.fill">
                <div v-if="on(s, `g:${g.fill}`)" :data-m="`g:${g.fill}`">
                  <div class="row items-center" style="gap: 6px">
                    <span class="chip" :style="{ background: g.css }" />
                    <b>{{ g.name }}</b>
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>Piece</th>
                        <th>Finished</th>
                        <th>Cut</th>
                        <th>How</th>
                        <th>Pieces</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(l, j) in g.lines" :key="j">
                        <td>{{ KIND_LABEL[l.cut.kind] }}</td>
                        <td>
                          {{ splitApprox(finishedLabel(l.cut))[0] }}
                          <div v-if="splitApprox(finishedLabel(l.cut))[1]" class="approx">
                            (~ {{ splitApprox(finishedLabel(l.cut))[1] }})
                          </div>
                        </td>
                        <td>{{ l.cut.kind === 'template' ? 'Use template' : cutLabel(l.cut) }}</td>
                        <td>{{ howLabel(l) }}</td>
                        <td>
                          {{ l.count }}
                          <span v-if="l.cut.distorted" class="warn">
                            · size is off the {{ roundingLabel }} grid; rounding distorts it — use
                            templates for accuracy</span
                          >
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </template>
            </div>

            <!-- Yardage -->
            <div v-else-if="s.kind === 'yardage'" class="column" style="gap: 10px">
              <div v-if="on(s, 'cap')" data-m="cap" class="text-caption">
                {{ widthsLabel }}; rounded up to the next {{ fabricStepLabel }}. Borders are cut
                from strips across the fabric; estimates never come out short.
                <template v-if="view?.legend">
                  Data quilt: each range or category counts its most days expected (set in the Data
                  tab; at first its days in the sample) in the largest piece of its value.</template
                >
              </div>
              <table v-if="on(s, 'y>')">
                <thead data-m="y>">
                  <tr>
                    <th>Fabric</th>
                    <th v-for="c in s.cols" :key="c.opt.id">{{ shortWidth(c.opt) }}</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="fill in s.fills" :key="fill">
                    <tr v-if="on(s, `y>${fill}`)" :data-m="`y>${fill}`">
                      <td>
                        <span class="chip yardage" :style="chipStyle(fill)" />
                        {{ fillInfo(fill).name }}
                      </td>
                      <td v-for="c in s.cols" :key="c.opt.id">{{ amount(c.needs.get(fill)) }}</td>
                    </tr>
                  </template>
                </tbody>
                <tbody v-if="!s.block && on(s, 'y>extra')" data-m="y>extra">
                  <tr>
                    <td>Backing ({{ fmt(prefs.overhang[units]) }} extra each side, pieced)</td>
                    <td v-for="c in s.cols" :key="c.opt.id">
                      {{ c.backing === undefined ? '—' : fabricLabel(c.backing) }}
                    </td>
                  </tr>
                  <tr>
                    <td>Binding ({{ fmt(prefs.bindingWidth[units]) }} strips, straight grain)</td>
                    <td v-for="c in s.cols" :key="c.opt.id">
                      {{
                        c.binding
                          ? `${fabricLabel(c.binding.length)} (${c.binding.strips} strips)`
                          : '—'
                      }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- A block: picture, size, how many, fabric for all of them, credits -->
            <div v-else-if="s.kind === 'block'" class="column" style="gap: 8px">
              <div v-if="on(s, 'top')" data-m="top" class="column" style="gap: 8px">
                <div class="row no-wrap" style="gap: 16px">
                  <!-- Fabrics this block uses -->
                  <div v-if="pillsBeside(s)" class="column" style="gap: 4px; flex: none">
                    <span v-for="f in s.fabrics" :key="f.n" class="pill text-caption">
                      <span class="chip" :style="{ background: f.css }" /> {{ f.n }} · {{ f.name }}
                    </span>
                  </div>
                  <svg
                    class="bleed"
                    :width="`${s.w * s.scale}${units}`"
                    :height="`${s.h * s.scale}${units}`"
                    :viewBox="`0 0 ${s.w} ${s.h}`"
                    style="flex: none"
                  >
                    <path
                      v-for="(p, j) in s.polys"
                      :key="j"
                      :d="p.d"
                      :fill="prefs.outline ? 'none' : p.css"
                      stroke="#000"
                      :stroke-width="(stroke / s.scale) * 0.6"
                    />
                    <!-- Template key -->
                    <text
                      v-for="(l, j) in s.labels"
                      :key="`k${j}`"
                      :x="l.x"
                      :y="l.y + (font / s.scale) * 0.3"
                      :font-size="(font / s.scale) * 0.8"
                      text-anchor="middle"
                      :fill="l.light ? '#fff' : '#000'"
                      :stroke="l.light ? '#000' : '#fff'"
                      :stroke-width="(font / s.scale) * 0.8 * 0.22"
                      paint-order="stroke"
                      stroke-linejoin="round"
                    >
                      {{ l.text }}
                    </text>
                  </svg>
                  <div class="column" style="gap: 4px">
                    <div class="text-h6">{{ s.name }}</div>
                    <div>Finished size {{ s.size }}</div>
                    <div v-if="s.labels.length" class="text-caption">
                      {{ s.fpp ? 'Letters are the sections.' : 'Letters are the template codes.' }}
                    </div>
                    <div>
                      {{ s.count }} block{{ s.count === 1 ? '' : 's' }}
                      <template v-if="s.quilt">planned in “{{ s.quilt }}”</template>
                    </div>
                    <div class="text-caption">
                      {{
                        s.scale >= 0.999
                          ? 'Picture at true size'
                          : `Picture at ${Math.round(s.scale * 100)}% scale`
                      }}
                    </div>
                  </div>
                </div>
              </div>
              <div
                v-if="s.fabrics.length && !pillsBeside(s) && on(s, 'pills')"
                data-m="pills"
                class="row"
                style="gap: 4px"
              >
                <span v-for="f in s.fabrics" :key="f.n" class="pill text-caption">
                  <span class="chip" :style="{ background: f.css }" /> {{ f.n }} · {{ f.name }}
                </span>
              </div>
              <div v-if="on(s, 'fab')" data-m="fab" class="text-weight-medium">
                Fabric for {{ s.count === 1 ? 'this block' : `all ${s.count} blocks` }}
              </div>
              <table v-if="on(s, 'f>')">
                <thead data-m="f>">
                  <tr>
                    <th>Fabric</th>
                    <th>Pieces</th>
                    <th v-for="c in s.cols" :key="c.opt.id">{{ shortWidth(c.opt) }}</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="fill in s.fills" :key="fill">
                    <tr v-if="on(s, `f>${fill}`)" :data-m="`f>${fill}`">
                      <td>
                        <span class="chip" :style="{ background: fillInfo(fill).css }" />
                        {{ fillInfo(fill).name }}
                      </td>
                      <td>{{ s.pieces.get(fill) ?? 0 }}</td>
                      <td v-for="c in s.cols" :key="c.opt.id">{{ amount(c.needs.get(fill)) }}</td>
                    </tr>
                  </template>
                </tbody>
              </table>
              <div v-if="on(s, 'cap')" data-m="cap" class="text-caption">
                {{ widthsLabel }}; seam allowance {{ fmt(seam) }}; rounded up to the next
                {{ fabricStepLabel }}.
              </div>
              <div v-if="s.notes && on(s, 'notes')" data-m="notes" class="column" style="gap: 8px">
                <div class="text-weight-medium">Notes</div>
                <div class="notes">{{ s.notes }}</div>
              </div>
              <div v-if="on(s, 'credits')" data-m="credits" class="column" style="gap: 8px">
                <div class="text-weight-medium">Credits</div>
                <div>{{ s.byline }} <AuthorSocial :name="s.author" /></div>
                <ul v-if="s.basedOn.length">
                  <li v-for="(c, j) in s.basedOn" :key="j">
                    Based on {{ creditLine(c) }} <AuthorSocial :name="c.author" />
                  </li>
                </ul>
              </div>
            </div>

            <!-- Instructions (spec 041): each day's values, fabric and pieces, by block -->
            <div v-else-if="s.kind === 'steps'" class="column" style="gap: 10px">
              <div v-if="on(s, 'cap')" data-m="cap" class="text-caption">
                Cut each piece from the fabric its day's value falls in, then sew it into its block
                at the place with the day's number. Letters match the templates.
              </div>
              <template v-for="(g, j) in s.groups" :key="j">
                <div
                  v-if="on(s, `g>${j}`)"
                  :data-m="`g>${j}`"
                  class="text-subtitle1 text-weight-medium q-mt-sm"
                >
                  {{ g.label }}
                </div>
                <div v-if="g.map && on(s, `map>${j}`)" :data-m="`map>${j}`">
                  <svg
                    class="bleed"
                    :width="`${g.map.w * g.map.scale}${units}`"
                    :height="`${g.map.h * g.map.scale}${units}`"
                    :viewBox="`0 0 ${g.map.w} ${g.map.h}`"
                    style="flex: none; overflow: visible"
                  >
                    <path
                      v-for="(p, k) in g.map.polys"
                      :key="k"
                      :d="p.d"
                      :fill="prefs.outline ? 'none' : p.css"
                      stroke="#000"
                      :stroke-width="(stroke / g.map.scale) * 0.6"
                    />
                    <template v-for="(p, k) in g.map.polys" :key="`h${k}`">
                      <path
                        v-if="p.hot"
                        :d="p.d"
                        fill="none"
                        stroke="#000"
                        :stroke-width="(stroke / g.map.scale) * 3"
                        stroke-linejoin="round"
                      />
                    </template>
                    <text
                      v-for="(l, k) in g.map.labels"
                      :key="`l${k}`"
                      :x="l.x"
                      :y="l.y + (font / g.map.scale) * 0.3"
                      :font-size="(font / g.map.scale) * 0.8"
                      text-anchor="middle"
                      fill="#000"
                      stroke="#fff"
                      :stroke-width="(font / g.map.scale) * 0.8 * 0.22"
                      paint-order="stroke"
                      stroke-linejoin="round"
                    >
                      {{ l.text }}
                    </text>
                  </svg>
                </div>
                <table v-if="on(s, `t>${j}`)">
                  <thead :data-m="`t>${j}`">
                    <tr>
                      <th>Date</th>
                      <th>Value</th>
                      <th>Pieces</th>
                      <th>Done</th>
                    </tr>
                  </thead>
                  <tbody>
                    <template v-for="r in g.rows" :key="r.date">
                      <tr v-if="on(s, `t>${j}>${r.date}`)" :data-m="`t>${j}>${r.date}`">
                        <td>{{ stepDate(r.date) }}</td>
                        <td>
                          <div v-for="x in r.values" :key="x.slot">
                            <span class="chip" :style="chipStyle(x.fill)" />
                            {{ stepValue(x) }} · {{ fillInfo(x.fill).name }}
                          </div>
                        </td>
                        <td>
                          <template v-if="r.reason === 'no-entry'">No entry yet</template>
                          <template v-else-if="r.reason === 'not-placed'"
                            >Not on the quilt</template
                          >
                          <div v-for="(p, k) in r.pieces" :key="k">
                            {{ p.count }} × {{ p.letter }} in
                            <span class="chip" :style="chipStyle(p.fill)" />
                            {{ fillInfo(p.fill).name }}
                          </div>
                        </td>
                        <td>{{ doneNote(r) }}</td>
                      </tr>
                    </template>
                    <tr v-if="g.own.length && on(s, `t>${j}>own`)" :data-m="`t>${j}>own`">
                      <td>Once</td>
                      <td>The block’s own pieces</td>
                      <td>
                        <div v-for="(p, k) in g.own" :key="k">
                          {{ p.count }} × {{ p.letter }} in
                          <span class="chip" :style="chipStyle(p.fill)" />
                          {{ fillInfo(p.fill).name }}
                        </div>
                      </td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <template v-if="s.notes && on(s, 'notes')">
                <div class="text-weight-medium" data-m="notes">Quilt notes</div>
                <div style="white-space: pre-wrap">{{ s.notes }}</div>
              </template>
            </div>

            <!-- Credits: everyone whose work this builds on (when no block pages carry them) -->
            <div v-else-if="s.kind === 'credits'" class="column" style="gap: 8px">
              <div v-if="on(s, 'title')" data-m="title">
                <b>{{ view.title }}</b> — {{ view.byline }} <AuthorSocial :name="view.author" />
              </div>
              <template v-if="view.basedOn.length && on(s, 'bo>')">
                <div class="text-weight-medium" data-m="bo>">Based on</div>
                <ul>
                  <template v-for="(c, j) in view.basedOn" :key="j">
                    <li v-if="on(s, `bo>${j}`)" :data-m="`bo>${j}`">
                      {{ creditLine(c) }} <AuthorSocial :name="c.author" />
                    </li>
                  </template>
                </ul>
              </template>
              <template v-if="view.blocks.length && on(s, 'bl>')">
                <div class="text-weight-medium" data-m="bl>">Blocks</div>
                <ul>
                  <template v-for="(b, j) in view.blocks" :key="j">
                    <li v-if="on(s, `bl>${j}`)" :data-m="`bl>${j}`">
                      {{ b.name
                      }}<template v-if="b.author">
                        by {{ b.author }} <AuthorSocial :name="b.author"
                      /></template>
                      · {{ b.license }}
                      <ul v-if="b.basedOn.length">
                        <li v-for="(c, k) in b.basedOn" :key="k">
                          based on {{ creditLine(c) }} <AuthorSocial :name="c.author" />
                        </li>
                      </ul>
                    </li>
                  </template>
                </ul>
              </template>
            </div>

            <!-- Pictures -->
            <div v-else-if="s.kind === 'picture'" class="column items-center" style="gap: 6px">
              <svg
                class="bleed"
                :width="`${s.w * s.scale}${units}`"
                :height="`${s.h * s.scale}${units}`"
                :viewBox="`${s.x0} ${s.y0} ${s.w} ${s.h}`"
              >
                <!-- Whole blocks trimmed at the edge show only what's inside it. -->
                <clipPath v-if="s.edge" :id="`edge${i}`"><path :d="s.edge" /></clipPath>
                <!-- A shaped quilt: its blocks clipped to the shape, its borders to the edge. -->
                <clipPath v-if="s.shaped" :id="`shape${i}`">
                  <path :d="s.shaped.outline" />
                </clipPath>
                <g :clip-path="s.edge ? `url(#edge${i})` : undefined">
                  <g v-if="s.shaped" :clip-path="`url(#shape${i})`">
                    <path
                      v-for="(p, j) in s.shaped.picture"
                      :key="j"
                      :d="p.d"
                      :fill="prefs.outline ? 'none' : p.css"
                      stroke="#000"
                      :stroke-width="(stroke / s.scale) * 0.6"
                    />
                  </g>
                  <path
                    v-for="(p, j) in s.polys"
                    :key="j"
                    :d="p.d"
                    :fill="prefs.outline ? 'none' : p.css"
                    stroke="#000"
                    :stroke-width="(stroke / s.scale) * 0.6"
                  />
                </g>
                <path
                  v-if="s.edge"
                  :d="s.edge"
                  fill="none"
                  stroke="#000"
                  :stroke-width="(stroke / s.scale) * 1.5"
                />
                <!-- A 3D EPP quilt: each explicit seam's edges in its color, not numbered (owner,
                     2026-11-24: "don't show the seam join labels in the 2d quilt picture"). -->
                <path
                  v-for="(m, j) in s.seams ?? []"
                  :key="`seam${j}`"
                  :d="m.d"
                  fill="none"
                  :stroke="m.css"
                  :stroke-width="(stroke / s.scale) * 3"
                />
                <g v-if="s.overlay">
                  <clipPath v-if="s.overlay.shade" :id="`quilt${i}`">
                    <rect
                      :x="s.overlay.quilt[0]"
                      :y="s.overlay.quilt[1]"
                      :width="s.overlay.quilt[2]"
                      :height="s.overlay.quilt[3]"
                    />
                  </clipPath>
                  <path
                    v-if="s.overlay.shade"
                    :d="s.overlay.shade"
                    fill-rule="evenodd"
                    :fill="s.overlay.fill"
                    stroke="none"
                    :clip-path="`url(#quilt${i})`"
                  />
                  <path
                    :d="s.overlay.d"
                    :fill="s.overlay.shade ? 'none' : s.overlay.fill"
                    :stroke="s.overlay.tint"
                    :stroke-width="(stroke / s.scale) * 1.5"
                    :stroke-dasharray="`${(stroke / s.scale) * 8} ${(stroke / s.scale) * 5}`"
                  />
                  <path
                    v-if="s.overlay.core"
                    :d="s.overlay.core"
                    fill="none"
                    :stroke="s.overlay.tint"
                    :stroke-width="stroke / s.scale"
                    :stroke-dasharray="`${(stroke / s.scale) * 2} ${(stroke / s.scale) * 3}`"
                  />
                </g>
              </svg>
              <!-- A 3D quilt: the folded object; a click turns it by hand (owner, 2026-11-23). -->
              <Epp3dPrintView
                v-if="s.view3d"
                :url="s.view3d.url"
                :shape="s.view3d.shape"
                :view="s.view3d.view"
                :size="`${s.view3d.size}${units}`"
                :interactive="!printOnly && !project.readOnly"
                @update:view="savePrintView"
              />
              <!-- A data quilt's legend: each value's colors (spec 025). -->
              <div v-if="s.legend" class="legend self-stretch column" style="gap: 4px">
                <div
                  v-for="l in s.legend"
                  :key="l.label"
                  class="row items-center"
                  style="gap: 4px 12px"
                >
                  <strong>{{ l.label }}</strong>
                  <span
                    v-for="it in l.items"
                    :key="it.fill + it.text"
                    class="row items-center no-wrap"
                    style="gap: 4px"
                  >
                    <span class="chip yardage" :style="chipStyle(it.fill)" />{{ it.text }}
                  </span>
                </div>
              </div>
              <!-- Under the picture: its text; the scale square is pinned to the page's bottom right. -->
              <div class="pic-caption self-stretch">
                <div v-if="onPage(s, 'scaleSquare')" class="scale-box">
                  <div
                    class="scale-square"
                    :style="{ width: `${scaleSquare}${units}`, height: `${scaleSquare}${units}` }"
                  />
                  <div class="scale-label">{{ fmt(scaleSquare) }} square</div>
                </div>
                <!-- Under the picture: a title and author for the quilt (print settings › Quilt picture). -->
                <div
                  v-if="fppTitle || (!isBlockKind && (prefs.picture.title || prefs.picture.author))"
                  class="text-center"
                >
                  <h1 v-if="fppTitle || prefs.picture.title" class="pic-title">
                    {{ view.title
                    }}<template v-if="!fppTitle && prefs.picture.projectName">
                      • {{ doc.project.name }}</template
                    >
                  </h1>
                  <h2 v-if="fppTitle || prefs.picture.author" class="pic-author">
                    By {{ view.author ?? 'anonymous' }}
                  </h2>
                  <div v-if="!fppTitle && !prefs.picture.header" class="byline">
                    Designed in Prunus Quilts
                  </div>
                </div>
                <div v-if="sizeLine(s)" class="text-caption">{{ sizeLine(s) }}</div>
                <div v-if="s.trim && onPage(s, 'trimNote')" class="text-caption">
                  Pieces at the edge are cut larger. Trim the quilt top to the marked edge after
                  piecing.
                </div>
                <div v-if="(fppTitle || !isBlockKind) && view.basedOn.length" class="text-caption">
                  Based on {{ view.basedOn.map(creditLine).join('; ') }}
                </div>
                <div v-if="view.notes && onPage(s, 'notes')" class="notes self-stretch">
                  {{ view.notes }}
                </div>
              </div>
            </div>
          </div>

          <div v-if="measure" class="ruler" :style="{ height: `${area[1]}${units}` }" />
          <footer
            v-else-if="!isTool(s) && onPage(s, 'footer')"
            class="row no-wrap"
            style="gap: 12px"
          >
            <div class="col ellipsis">{{ view.title }} · {{ view.byline }}</div>
            <div>{{ pageNo[i] }} of {{ pageCount }}</div>
          </footer>
        </section>
      </div>
      <PrintPreview
        v-if="!printOnly"
        :kind="kind"
        :id="id"
        :target="target"
        :doc="props.doc"
        :days="days"
        :numbers="numbers"
        :measured="measuredHere"
        print-only
      />
    </div>
    <div v-else-if="!printOnly" class="q-pa-md text-grey-7">Nothing to print here.</div>
  </Teleport>
</template>

<script setup lang="ts">
import { fabricUrl, retryMissing } from '@/render/fabric-images';
import { QIcon } from 'quasar';
import {
  computed,
  defineComponent,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  watchEffect,
  type PropType,
} from 'vue';
import HelpLink from '@/components/HelpLink.vue';
import TemplatePiece from '@/components/TemplatePiece.vue';
import { sectionPieces, type SectionPiece } from '@/model/fpp/print';
import {
  groupGrid,
  groupLayout,
  overlaps,
  joined,
  joinMarks,
  posterGrid,
  type PosterAids,
  type PosterGrid,
  type PosterSheet,
} from '@/model/print/poster';
import { labelsOf } from '@/model/fpp/sections';
import { LETTERS, centroid, joinText, report } from '@/model/fpp/sew';
import { SECTION_TINTS } from '@/model/fpp/colors';
import { fillKey } from '@/model/coloring';
import { placesOf, scaleEntries, slotColoring } from '@/model/data-quilt';
import {
  blockOwn,
  dayPatches,
  daySteps,
  numberDates,
  type DayStep,
} from '@/model/print/data-steps';
import { allPatches } from '@/model/blocks/patches';
import { dataYardagePieces } from '@/model/print/data-yardage';
import {
  authorOf,
  blockLock,
  blocksByOthers,
  DEFAULT_LICENSE,
  effectiveLicense,
  licenseName,
  priorCredits,
  quiltLock,
} from '@/model/credits';
import { pathToSegs, flattenLoop, loops, sub, type Pt } from '@/model/geometry/path';
import { edgeTemplates, type EdgeTemplate } from '@/model/print/edges';
import { projectSeams } from '@/model/seams';
import { expandAll, lookupEpp, type EppLookup } from '@/model/epp/expand';
import { seamMarks } from '@/model/epp/net';
import { is3d } from '@/model/epp/quilt-ops';
import { useQuiltPicture } from '@/composables/quilt-picture';
import Epp3dPrintView from '@/components/Epp3dPrintView.vue';
import { START_VIEW, type View3d } from '@/render/epp3d-picture';
import { eppQuiltPieces, rosettePieces, shapeAsRosette } from '@/model/epp/print';
import { generateFor, type Slot } from '@/model/layout/slots';
import { fmtFabric, fmtLen, splitApprox } from '@/model/print/format';
import { pack, pillWidth, splitFlow, wrapPills } from '@/model/print/pack';
import { usePoster, type Places } from '@/composables/poster';
import {
  blockPieces,
  quiltPieces,
  templates,
  type Piece,
  type PlacedPiece,
} from '@/model/print/pieces';
import {
  bounds,
  labelBox,
  offset,
  roomiest,
  rotate,
  shapeKey,
  snugRotation,
} from '@/model/print/polygon';
import {
  FABRIC_STEPS,
  paperFor,
  ROUNDINGS,
  WIDTHS,
  type WidthOption,
  printPrefs,
  type PrintTarget,
  type PrintPrefs,
} from '@/model/print/prefs';
import { cutFor, cutPlan, type Cut, type CutKind, type CutLine } from '@/model/print/rotary';
import { PLAIN_BLOCK } from '@/model/plain';
import { OVERLAY_TINT, overlayFill, placeTarget } from '@/model/targets';
import {
  BINDING_EXTRA,
  backing,
  binding,
  fabricNeeds,
  type FabricNeed,
} from '@/model/print/yardage';
import type { Block, PosterMark, SeamBlock } from '@/model/schema/block';
import type { ColoringBody } from '@/model/schema/coloring';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';
import { shownColorway, swapper } from '@/model/colorways';
import type { Credit, PathCommand } from '@/model/schema/shared';
import { useEditorStore } from '@/stores/editor';
import { useLibraryStore } from '@/stores/library';
import { useProjectStore } from '@/stores/project';
import { creditSocial, isKnownSite, socialIcon, type Social } from '@/settings/socials';
import { useSettingsStore } from '@/stores/settings';

const props = defineProps<{
  /** `steps`: a data quilt's instructions for `days` (spec 041). */
  kind: 'block' | 'quilt' | 'steps' | 'rosette';
  id: string;
  days?: readonly string[] | undefined;
  /** Block by block: the plan's numbers (1-based), every day of each. */
  numbers?: readonly number[] | undefined;
  target?: PrintTarget | undefined;
  /** The copy that prints (hidden on screen). */
  printOnly?: boolean;
  /** Measured heights of the flowing pages (the print copy takes the screen copy's). */
  measured?: Record<number, { key: string; cost: number }[]> | undefined;
  /** Another document than the open project (the dev-only Tests tab). */
  doc?: RrqDoc | undefined;
}>();
const project = useProjectStore();
const library = useLibraryStore();
/** A 3D quilt's folded object for its picture page. */
const quiltPicture = useQuiltPicture();
/** Where the printout's 3D view sees the object from, as turned by hand: saved with the quilt. */
function savePrintView(v: View3d) {
  if (project.readOnly || props.kind !== 'quilt') return;
  project.change((d) => {
    const q = d.project.quilts.find((x) => x.id === props.id);
    if (q?.epp) q.epp.printView = { theta: v.theta, phi: v.phi };
  });
}
const app = useSettingsStore();

const doc = computed(() => props.doc ?? project.doc);
const units = computed(() => doc.value?.units ?? 'in');
const prefs = computed(() => printPrefs(app.settings.print));
const paper = computed(() => {
  const b =
    props.kind === 'block' ? doc.value?.project.blocks.find((x) => x.id === props.id) : undefined;
  return paperFor(b?.kind === 'seam' && !!b.fpp, prefs.value.paper[units.value], units.value);
});
/** Millimeters per project unit. */
const mm = computed(() => (units.value === 'in' ? 25.4 : 10));
const fmt = (x: number) => fmtLen(x, units.value);
/** The project's seam allowances (owner, 2026-11-14): standard piecing, and EPP templates'. */
const seams = computed(() => projectSeams(doc.value, units.value));
const eppSeam = computed(() => seams.value.epp);
/**
 * Rosettes in a block quilt are cut with the EPP seam allowance (owner, 2026-11-14): when it differs
 * from the quilt's, their outer edges need matching up before they're sewn in.
 */
const rosetteSeamNote = computed(() => {
  const { piecing: p, epp: e } = seams.value;
  if (Math.abs(p - e) < 1e-9) return '';
  const head = `Rosettes are cut with the EPP seam allowance (${fmt(e)}); the rest of the quilt uses ${fmt(p)}.`;
  return e > p
    ? `${head} Before sewing a rosette into the quilt, trim its outer edge to ${fmt(p)} beyond the sewing line, or sew those seams at ${fmt(e)}.`
    : `${head} Sew a rosette into the quilt along its sewing line: line up the sewing lines, not the cut edges.`;
});
/** The seam allowance: EPP's for a rosette or an EPP quilt, else standard piecing's. */
const seam = computed(() => {
  const q =
    props.kind === 'quilt' ? doc.value?.project.quilts.find((x) => x.id === props.id) : undefined;
  return props.kind === 'rosette' || q?.layout.style === 'epp'
    ? eppSeam.value
    : seams.value.piecing;
});
/** A mitered strip's cut edge reaches this far past the finished corner. */
const miterA = computed(() => seam.value * (1 + Math.SQRT2));
const step = computed(() => prefs.value.rounding[units.value]);
const slack = computed(() => prefs.value.miterSlack[units.value]);
const roundingLabel = computed(
  () => ROUNDINGS[units.value].find((r) => r.value === step.value)?.label.toLowerCase() ?? '',
);
/** Every fabric width gets a yardage column; rotary strips are cut across the standard one. */
const widths = computed(() => WIDTHS[units.value]);
const usableForCuts = computed(() => widths.value[0]!.usable);
const shortWidth = (w: WidthOption) => w.label.split(' (')[0];
const widthsLabel = computed(() => widths.value.map((w) => w.label).join(', '));
const amount = (n?: FabricNeed) =>
  !n
    ? '—'
    : n.fatQuarters !== undefined
      ? `${n.fatQuarters} fat quarter${n.fatQuarters === 1 ? '' : 's'}`
      : fabricLabel(n.length);
/** Fabric needs per width, by fill. */
function needCols(pieces: Piece[]) {
  const fstep = prefs.value.fabricStep[units.value];
  const cols = widths.value.map((opt) => {
    const lines = cutPlan(pieces, seam.value, step.value, opt.usable, slack.value);
    return { opt, needs: new Map(fabricNeeds(lines, opt, fstep).map((n) => [n.fill, n])) };
  });
  return { cols, fills: [...cols[0]!.needs.keys()] };
}
const fabricStepLabel = computed(
  () =>
    FABRIC_STEPS[units.value].find((f) => f.value === prefs.value.fabricStep[units.value])?.label ??
    '',
);
const fabricLabel = (x: number) => fmtFabric(x, units.value);

// Paper and the area left for content (project units).
const marginMm = computed(() => prefs.value.margin[units.value] * mm.value);
const HEADER_MM = 14;
const FOOTER_MM = 8;
const paperMm = computed(() => {
  const [w, h] = paper.value.mm;
  return prefs.value.landscape ? [h, w] : [w, h];
});
const paperLabel = computed(
  () => `${paper.value.label}, ${prefs.value.landscape ? 'landscape' : 'portrait'}`,
);
const area = computed<[number, number]>(() => [
  (paperMm.value[0]! - 2 * marginMm.value) / mm.value,
  (paperMm.value[1]! - 2 * marginMm.value - HEADER_MM - FOOTER_MM) / mm.value,
]);
const sheetStyle = computed(() => ({
  width: `${paperMm.value[0]}mm`,
  minHeight: `${paperMm.value[1]}mm`,
  padding: `${marginMm.value}mm`,
}));
const LINE_MM = { thin: 0.25, medium: 0.5, thick: 0.8 } as const;
const stroke = computed(() => LINE_MM[prefs.value.lineWeight] / mm.value);
const font = computed(() => 3.6 / mm.value);
const scaleSquare = computed(() => (units.value === 'in' ? 1 : 2));
type PictureItem = keyof PrintPrefs['picture'];
/** The quilt picture page's optional items (print settings › Quilt picture); other pages show all. */
const onPage = (s: Sheet, item: PictureItem) =>
  isBlockKind.value || s.kind !== 'picture' || prefs.value.picture[item];
/** Height of the quilt picture's title, author, and "Designed in" lines (page units). */
const titleRoom = () => {
  const p = prefs.value.picture;
  const f = font.value;
  // An FPP block's title page: its title and author always.
  if (fppTitle.value) return 4.7 * f;
  return (
    (p.title ? 2.4 * f : 0) +
    (p.author ? 1.8 * f : 0) +
    (p.title || p.author ? (p.header ? 0 : 1.2 * f) + 0.5 * f : 0)
  );
};
/** "Picture at 14% scale · finished 54″ × 54″", each part when it's shown. */
function sizeLine(s: Sheet & { kind: 'picture' }) {
  return [
    onPage(s, 'scale') &&
      (s.scale >= 0.999
        ? 'Picture at true size'
        : `Picture at ${Math.round(s.scale * 100)}% scale`),
    onPage(s, 'finished') && `finished ${view.value!.size}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
const look = computed(() => ({
  stroke: stroke.value,
  font: font.value,
  cutLine: prefs.value.cutLine,
  // Without seam allowance the cutting line is the sewing line.
  sewLine: prefs.value.seamAllowance ? prefs.value.sewLine : 'none',
  grain: prefs.value.grain,
  shade: prefs.value.shadeSeam && prefs.value.seamAllowance,
  marks: prefs.value.curveMarks,
  /** Mark length: across the seam allowance (or a short tick without one). */
  markLength: prefs.value.seamAllowance ? seam.value : seam.value / 2,
  labels: prefs.value.labels,
  tint: prefs.value.tint,
  square: prefs.value.squareOnTemplate ? SQUARES[units.value] : undefined,
  seam: prefs.value.seamAllowance && prefs.value.seamLabel ? seam.value : 0,
  seamText: `SA = ${fmt(seam.value)}`,
}));
/** An FPP block's sections to print, `count` of each, and its key's labels by patch. */
interface FppSource {
  sections: SectionPiece[];
  count: number;
  keyNames: string[];
}
function fppSource(
  block: SeamBlock,
  size: [number, number],
  coloring: ColoringBody | undefined,
  count: number,
): FppSource {
  return { sections: sectionPieces(block, size, coloring), count, keyNames: fppKeyNames(block) };
}
/** An FPP block's sewing labels by patch (A1, A2…; ? in no section). */
function fppKeyNames(block: SeamBlock) {
  const labels = labelsOf(block.foundation);
  return block.patches.map((p) => {
    const l = labels.get(p.id);
    return l ? `${LETTERS[l.s] ?? '?'}${l.n ?? ''}` : '?';
  });
}
/** An EPP template's look: its own seam allowance, fabric (`epp`) or paper, whatever the print's
 *  Include seam allowance. */
function lookFor(p: PlacedPiece) {
  // An edge cutting template: its letter on it, the rest under it; the finished edge dashed.
  if (p.edge)
    return {
      ...look.value,
      grain: false,
      marks: false,
      shade: false,
      seam: 0,
      sewLine: 'dashed' as const,
      labels: { letter: true, counts: false, size: false, color: true },
    };
  // An FPP section: patch labels inside, the rest under it; no grain or curve marks.
  if (p.parts)
    return {
      ...look.value,
      grain: false,
      marks: false,
      labels: { letter: false, counts: false, size: false, color: true },
    };
  if (p.epp === undefined) return look.value;
  const s = eppSeam.value;
  return {
    ...look.value,
    sewLine: p.epp ? prefs.value.sewLine : 'none',
    shade: p.epp && prefs.value.shadeSeam,
    markLength: p.epp ? s : s / 2,
    seam: p.epp && prefs.value.seamLabel ? s : 0,
    seamText: `SA = ${fmt(s)}`,
  };
}
/** Scale squares on templates: the largest that fits, `big` on pieces at least `bigAt` a side. */
const SQUARES = {
  in: { sizes: [1, 0.5, 0.25], big: 2, bigAt: 6 },
  cm: { sizes: [2, 1, 0.5], big: 5, bigAt: 15 },
};

// Colors by fill key.
const fillInfo = (key: string) => {
  const colors = [...library.items.colors, ...(doc.value?.project.palette.colors ?? [])];
  if (key.startsWith('color:')) {
    const c = colors.find((x) => `color:${x.id}` === key);
    if (c) return { name: c.notecard.name, css: `rgb(${c.rgb.join(',')})` };
  }
  if (key.startsWith('fabric:')) {
    const f = doc.value?.project.palette.fabrics.find((x) => `fabric:${x.id}` === key);
    if (f) return { name: f.notecard.name, css: `rgb(${f.average.join(',')})` };
  }
  return { name: 'No color', css: '#fff' };
};
/**
 * SVG fill for a printed shape (spec 014): a fabric prints as its image tiled at true size (the
 * largest image on the device), else as its average color.
 */
const shapeFill = (key: string) => {
  const p = fabricPatterns.value.find((x) => x.key === key);
  return p ? `url(#${p.id})` : fillInfo(key).css;
};
/** A fabric's photo (else undefined). */
const fabricUrlOf = (fill: string) => fabricPatterns.value.find((x) => x.key === fill)?.url;
/** A yardage chip: the fabric's photo cropped to its middle half and scaled down to the chip
 *  (the photo at twice the chip's size, centered), else the color. */
function chipStyle(fill: string) {
  const css = fillInfo(fill).css;
  const url = fabricUrlOf(fill);
  return url
    ? {
        backgroundColor: css,
        backgroundImage: `url(${url})`,
        backgroundSize: '200% 200%',
        backgroundPosition: 'center',
      }
    : { background: css };
}
const fabricPatterns = computed(() =>
  (doc.value?.project.palette.fabrics ?? []).flatMap((f) => {
    const url = fabricUrl(f, 1024) ?? fabricUrl(f, 512) ?? fabricUrl(f, 256);
    return url
      ? [
          {
            key: `fabric:${f.id}`,
            // Each copy (on screen, print-only) has its own ids: one copy is hidden when printing.
            id: `rrq-${props.printOnly ? 'p' : 's'}-fabric-${f.id.replace(/[^a-z0-9-]/gi, '_')}`,
            url,
            w: f.size[0],
            h: f.size[1],
          },
        ]
      : [];
  }),
);

// What's being printed.
const KIND_LABEL: Record<CutKind, string> = {
  square: 'Square',
  rect: 'Rectangle',
  hst: 'Half-square triangle',
  qst: 'Quarter-square triangle',
  miter: 'Mitered strip',
  strip: 'Border strip',
  template: 'Other shape',
};
const finishedLabel = (c: Cut) =>
  c.kind === 'hst'
    ? `${fmt(c.finished[0])} legs`
    : c.kind === 'qst'
      ? `${fmt(c.finished[0])} long side`
      : c.kind === 'miter'
        ? `${fmt(c.finished[0])} long edge × ${fmt(c.finished[1])}`
        : c.kind === 'strip'
          ? `${fmt(c.finished[0])} long × ${fmt(c.finished[1])}`
          : `${fmt(c.finished[0])} × ${fmt(c.finished[1])}`;
const cutLabel = (c: Cut) =>
  c.kind === 'square' || c.kind === 'hst' || c.kind === 'qst'
    ? `${fmt(c.cut[0])} squares`
    : `${fmt(c.cut[0])} × ${fmt(c.cut[1])}`;
function howLabel(l: CutLine) {
  if (l.cut.kind === 'template') return `${l.count} from templates`;
  const strips = l.pieced
    ? `${l.strips} strip${l.strips === 1 ? '' : 's'} ${fmt(l.stripWidth)} wide, joined end to end`
    : `${l.strips} strip${l.strips === 1 ? '' : 's'} ${fmt(l.stripWidth)} wide → ${l.units} cut${l.units === 1 ? '' : 's'}`;
  const cutUp =
    l.cut.kind === 'hst'
      ? ', each cut once diagonally'
      : l.cut.kind === 'qst'
        ? ', each cut twice diagonally'
        : l.cut.kind === 'miter'
          ? slack.value
            ? `, ${fmt(slack.value)} extra; sew on, then trim both ends at 45° (see the corner guide)`
            : ', both ends trimmed at 45° (see the corner guide)'
          : l.cut.kind === 'strip'
            ? slack.value
              ? `, ${fmt(slack.value)} extra; sew on, then trim each end along the edge it meets (see the quilt picture)`
              : ', each end trimmed along the edge it meets (see the quilt picture)'
            : '';
  return strips + cutUp;
}

interface View {
  title: string;
  size: string;
  /** "By Jane · CC BY-SA 4.0" */
  byline: string;
  /** The byline's author (for their social in the credits). */
  author?: string | undefined;
  notes?: string | undefined;
  /** Earlier work this is based on (origin first). */
  basedOn: Credit[];
  /** Quilts: blocks made by others (or based on others' work), with their chains. */
  blocks: { name: string; author?: string | undefined; license: string; basedOn: Credit[] }[];
  pieces: Piece[];
  /** A data quilt (spec 025): the pieces its yardage counts (worst case), and its legend. A block
   *  quilt with rosettes: all its pieces, theirs too. */
  yardPieces?: Piece[];
  /** A block quilt's rosette patches (spec 027 FR-015): paper and fabric templates. */
  eppPieces?: Piece[];
  legend?: { label: string; items: { fill: string; text: string }[] }[];
  /** Picture: outlines (+ fills) in their own coordinates. */
  picture: { d: string; css: string }[];
  /** A shaped quilt (spec 055): its shape's outline and what's inside it, drawn clipped to it
   *  (`picture` then holds its borders, clipped to the finished edge), as on the canvas. */
  shaped?: { outline: string; picture: { d: string; css: string }[] };
  /** A 3D EPP quilt's picture: each explicit seam's edges, in its color (spec 027 US7). */
  seams?: { d: string; css: string }[];
  pictureBox: readonly [number, number, number, number];
  /** Quilts: the outer edge (pieces are clipped to it) and whether to trim to it after piecing. */
  edge?: Pt[];
  trim?: boolean;
  /** Data quilt instructions (spec 041). */
  steps?: DayStep[];
  /** Templates: block, its finished size, and pieces of one block for the key. */
  block?: Block;
  blockSize?: [number, number];
  keyPieces?: Piece[];
}

const perimeter = (poly: Pt[]) =>
  poly.reduce((s, p, i) => s + Math.hypot(...sub(poly[(i + 1) % poly.length]!, p)), 0);
const d = (poly: Pt[]) => `M${poly.map((p) => `${p[0]} ${p[1]}`).join('L')}Z`;
const sizeLabel = (w: number, h: number) => `${fmt(w)} × ${fmt(h)}`;

const view = computed<View | undefined>(() => {
  const dd = doc.value;
  if (!dd) return undefined;
  const id = props.id;
  if (props.kind === 'steps') {
    const quilt = dd.project.quilts.find((q) => q.id === id);
    if (!quilt) return undefined;
    const blocks = props.numbers?.length ? props.numbers : undefined;
    const steps = daySteps(
      dd,
      quilt,
      blocks && quilt.data
        ? blocks.flatMap((k) => numberDates(quilt.data!, k))
        : (props.days ?? []),
    );
    const dates = steps.map((x) => x.date);
    const labels = [...new Set(steps.flatMap((x) => (x.label ? [x.label] : [])))];
    const span = (k: string) =>
      new Date(`${k}T00:00:00Z`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
    return {
      title: quilt.notecard.name,
      size: blocks
        ? labels.length > 1
          ? `${labels[0]} to ${labels.at(-1)}`
          : (labels[0] ?? 'No blocks')
        : !dates.length
          ? 'No days'
          : dates.length === 1
            ? span(dates[0]!)
            : `${span(dates[0]!)} to ${span(dates.at(-1)!)}`,
      byline: `By ${quilt.author ?? 'anonymous'}`,
      author: quilt.author,
      basedOn: [],
      notes: prefs.value.stepsNotes ? quilt.notecard.notes : undefined,
      blocks: [],
      pieces: steps.flatMap((x) => x.pieces.flatMap((p) => Array<Piece>(p.count).fill(p.piece))),
      steps,
      picture: [],
      pictureBox: [0, 0, 1, 1],
    };
  }
  if (props.kind === 'quilt') {
    const quilt = dd.project.quilts.find((q) => q.id === id);
    if (!quilt) return undefined;
    if (quilt.layout.style === 'epp') return eppQuiltView(dd, quilt);
    const g = generateFor(quilt);
    // A shaped quilt's blocks are pictured clipped to its shape, its borders to the finished edge.
    const inShape = (s: Slot) => !!g.shape && s.kind !== 'border';
    const [inner, outer] = [g.slots.filter(inShape), g.slots.filter((s) => !inShape(s))];
    const within = quiltPieces(dd, quilt, undefined, inner);
    const all = [...within, ...quiltPieces(dd, quilt, undefined, outer)];
    const pictured = (slots: Slot[], ps: Piece[]) => [
      ...slots.map((s) => ({ d: loopsD(s.outline), css: '#fff' })),
      // Pieces wholly outside their space (past a shape's edge) show nothing.
      ...ps.flatMap((p) => {
        const poly = p.shown ?? p.poly;
        return poly.length < 3 ? [] : [{ d: d(poly), css: shapeFill(p.fill) }];
      }),
    ];
    // Rosettes' patches (spec 027 FR-015) get paper and fabric templates, not rotary cuts; FPP
    // blocks' patches (spec 056) count for yardage only (owner: "cutting is directly related to FPP
    // assembly"). Their blocks' templates come per block.
    const pieces = all.filter((p) => !p.epp && !p.fpp);
    const eppPieces = all.filter((p) => p.epp);
    const [x0, y0, x1, y1] = g.bounds;
    return {
      title: quilt.notecard.name,
      size: sizeLabel(x1 - x0, y1 - y0),
      byline: `By ${quilt.author ?? 'anonymous'} · ${licenseName(effectiveLicense(quilt, dd, quiltLock(dd, quilt)))}`,
      author: quilt.author,
      basedOn: priorCredits(quilt),
      notes: quilt.notecard.notes,
      blocks: blocksByOthers(dd, quilt, app.settings.author).map((u) => ({
        name: u.block.notecard.name,
        author: u.own ? undefined : u.author,
        license: licenseName(u.license),
        basedOn: u.credits,
      })),
      pieces,
      ...(pieces.length < all.length ? { yardPieces: all } : {}),
      ...(eppPieces.length ? { eppPieces } : {}),
      ...(quilt.data?.on
        ? {
            yardPieces: dataYardagePieces(dd, quilt),
            legend: quilt.data.slots.map((s) => ({
              label: s.label,
              items: scaleEntries(s).map((e) => ({ fill: fillKey(e.fill), text: e.text })),
            })),
          }
        : {}),
      picture: pictured(outer, all.slice(within.length)),
      ...(g.shape
        ? {
            shaped: {
              outline: d(flattenLoop(pathToSegs(g.shape.outline, [1, 1]), 0.01)),
              picture: pictured(inner, within),
            },
          }
        : {}),
      pictureBox: g.bounds,
      edge: flattenLoop(pathToSegs(g.edge, [1, 1]), 0.01),
      trim: g.trim,
    };
  }
  if (props.kind === 'rosette') return rosetteView(dd, id);
  const block = dd.project.blocks.find((b) => b.id === id);
  if (!block) return undefined;
  const quilt = dd.project.quilts.find((q) => q.id === props.target?.quilt);
  let size: [number, number] = [...block.size];
  let pieces: Piece[];
  let keyColoring =
    block.colorings.find((c) => c.id === props.target?.coloring) ?? block.colorings[0];
  if (quilt) {
    const g = generateFor(quilt);
    const slot = g.slots.find((s) => quilt.layers[0].slots[s.id]?.block === block.id);
    if (slot) {
      size = slot.size;
      keyColoring = slotColoring(quilt, slot.id, block) as typeof keyColoring;
    }
    pieces = quiltPieces(dd, quilt, block.id);
  } else {
    const q = props.target?.size;
    if (q && q.every((n) => n > 0)) size = [q[0], q[1]];
    pieces = blockPieces(block, size, keyColoring);
  }
  const one = blockPieces(block, size, keyColoring);
  return {
    title: block.notecard.name,
    size: sizeLabel(...size) + (quilt ? ` · counts for “${quilt.notecard.name}”` : ''),
    byline: `By ${authorOf(block) ?? 'anonymous'} · ${licenseName(effectiveLicense(block, dd, blockLock(block)))}`,
    author: authorOf(block),
    basedOn: priorCredits(block),
    notes: block.notecard.notes,
    blocks: [],
    pieces,
    picture: one.map((p) => ({ d: d(p.poly), css: shapeFill(p.fill) })),
    pictureBox: [0, 0, size[0], size[1]],
    block,
    blockSize: size,
    keyPieces: one,
  };
});

/** An EPP quilt (spec 027 US6): its pieces at its 1U length, borders round a made edge. */
function eppQuiltView(dd: RrqDoc, quilt: Quilt): View {
  const g = generateFor(quilt);
  const lookup = lookupEpp(dd.project, quilt.epp?.shapes ?? [], library.lookup);
  const { pieces, outside } = eppQuiltPieces(quilt, lookup, swapper(shownColorway(quilt)));
  const [x0, y0, x1, y1] = g.bounds;
  const xs = pieces.flatMap((p) => p.poly.map((q) => q[0]));
  const ys = pieces.flatMap((p) => p.poly.map((q) => q[1]));
  const [kx, ky] = [Math.min(...xs), Math.min(...ys)];
  const threeD = is3d(quilt) && quilt.layout.style === 'epp';
  const u = quilt.layout.style === 'epp' ? quilt.layout.unit : 1;
  return {
    title: quilt.notecard.name,
    size:
      sizeLabel(x1 - x0, y1 - y0) +
      (outside ? ` · ${outside} pieces outside the cut left out` : ''),
    byline: `By ${quilt.author ?? 'anonymous'} · ${licenseName(effectiveLicense(quilt, dd, quiltLock(dd, quilt)))}`,
    author: quilt.author,
    basedOn: priorCredits(quilt),
    notes: quilt.notecard.notes,
    blocks: [],
    pieces,
    picture: [
      ...g.slots.map((s) => ({
        d: d(flattenLoop(pathToSegs(s.outline, [1, 1]), 0.01)),
        css: '#fff',
      })),
      ...pieces.map((p) => ({ d: d(p.poly), css: shapeFill(p.fill) })),
    ],
    pictureBox: g.bounds,
    // A 3D quilt has no edge: its seams instead.
    ...(threeD
      ? { seams: seamPicture(quilt, lookup, u) }
      : { edge: flattenLoop(pathToSegs(g.edge, [1, 1]), 0.01) }),
    trim: g.trim,
    blockSize: pieces.length ? [Math.max(...xs) - kx, Math.max(...ys) - ky] : [1, 1],
    keyPieces: pieces.map((p) => ({ ...p, poly: p.poly.map(([x, y]): Pt => [x - kx, y - ky]) })),
  };
}

/** A 3D EPP quilt's explicit seams on its picture, in project units (`u` per 1U). */
function seamPicture(quilt: Quilt, lookup: EppLookup, u: number): NonNullable<View['seams']> {
  const leaves = expandAll(quilt.epp?.pieces ?? [], lookup);
  return seamMarks(leaves, quilt.epp?.seams ?? [], 0).map((m) => ({
    d: d(m.edge.map(([x, y]): Pt => [x * u, y * u])),
    css: m.color,
  }));
}

/** A rosette (spec 050 FR-006a): its pieces at the chosen 1U length, for the chosen number. */
function rosetteView(dd: RrqDoc, id: string): View | undefined {
  // A shape (the shape editor's Print tab) prints as a rosette of one piece.
  const shape = dd.project.eppShapes?.find((x) => x.id === id) ?? library.lookup.eppShape?.(id);
  const r =
    dd.project.rosettes?.find((x) => x.id === id) ??
    library.lookup.rosette?.(id) ??
    (shape && shapeAsRosette(shape));
  if (!r) return undefined;
  const unit = prefs.value.rosetteUnit[units.value];
  const count = Math.max(1, Math.round(prefs.value.rosetteCount));
  const lookup = lookupEpp(dd.project, [], library.lookup);
  const { pieces: one, size } = rosettePieces(r, lookup, unit, props.target?.coloring);
  return {
    title: r.notecard.name,
    size: `1U = ${fmt(unit)} · ${count} ${count === 1 ? 'rosette' : 'rosettes'}`,
    byline: `By ${r.author ?? 'anonymous'} · ${licenseName(r.license ?? dd.project.license ?? DEFAULT_LICENSE)}`,
    author: r.author,
    basedOn: priorCredits(r),
    notes: r.notecard.notes,
    blocks: [],
    pieces: Array.from({ length: count }, () => one).flat(),
    picture: one.map((p) => ({ d: d(p.poly), css: shapeFill(p.fill) })),
    pictureBox: [0, 0, size[0], size[1]],
    blockSize: size,
    keyPieces: one,
  };
}

// Templates: each distinct shape, cut line around it, rotated snug, packed on pages.
function templateItems(
  pieces: Piece[],
  prefix: string,
  letters?: Map<string, string>,
  days?: Map<string, string[]>,
  /** EPP paper (false) and fabric (true) templates, whatever the Seam allowance setting. */
  withSeam?: boolean,
) {
  const { mirror, trimPoints, tint, labels } = prefs.value;
  const seamAllowance = withSeam ?? prefs.value.seamAllowance;
  // EPP templates (withSeam set) take the EPP seam allowance.
  const sa = withSeam === undefined ? seam.value : eppSeam.value;
  // Tinted or color-keyed: one template per fabric.
  const lettered = templates(pieces, prefix).map((t) => ({
    ...t,
    letter: letters?.get(shapeKey(t.poly)) ?? t.letter,
  }));
  const list = lettered.flatMap((t) =>
    (tint || labels.color) && t.counts.size > 1
      ? [...t.counts].map(([fill, n]) => ({ ...t, counts: new Map([[fill, n]]) }))
      : [t],
  );
  const items: (PlacedPiece & { w: number; h: number })[] = list.map((t) => {
    const cut = seamAllowance ? offset(t.poly, sa, trimPoints) : t.poly;
    let rad = snugRotation(cut);
    const turnVec = ([x, y]: Pt): Pt => {
      const [rx, ry] = rotate([[x, y]], rad)[0]!;
      return mirror ? [-rx, ry] : [rx, ry];
    };
    const turn = (poly: Pt[]) => poly.map(turnVec);
    let c = turn(cut);
    let [x0, y0, x1, y1] = bounds(c);
    // Prefer lying flat.
    if (y1 - y0 > (x1 - x0) * (1 + 1e-6)) {
      rad += Math.PI / 2;
      c = turn(cut);
      [x0, y0, x1, y1] = bounds(c);
    }
    const shift = ([x, y]: Pt): Pt => [x - x0, y - y0];
    const sew = turn(t.poly).map(shift);
    const grainDir: Pt = [Math.cos(rad) * (mirror ? -1 : 1), Math.sin(rad)];
    const spot = roomiest(sew);
    const fills = [...t.counts.keys()];
    const counts = [...t.counts.entries()].map(([fill, n]) => `${n} ${fillInfo(fill).name}`);
    return {
      key: `${t.letter}|${fills.join()}`,
      letter: fills.length === 1 ? code(t.letter, fills[0]!) : t.letter,
      cut: c.map(shift),
      sew,
      center: spot.p,
      room: spot.r,
      grain: grainDir,
      grainLength: Math.min(x1 - x0, y1 - y0) * 0.5,
      // Fabric pills (color key off) carry the per-fabric counts; the note keeps the total.
      note:
        (prefs.value.labels.color
          ? `Cut ${counts.join(', ')}`
          : `Cut ${[...t.counts.values()].reduce((a, b) => a + b, 0)}`) +
        // One fabric (tinted): the days it's for.
        (fills.length === 1 && days?.get(`${t.letter}|${fills[0]}`)
          ? ` · ${days.get(`${t.letter}|${fills[0]}`)!.join(', ')}`
          : ''),
      size: finishedLabel(cutFor({ poly: t.poly, curved: t.curved, fill: '', marks: [] }, 0, 0)),
      cutSize: seamAllowance
        ? cutLabel(cutFor({ poly: t.poly, curved: t.curved, fill: '', marks: [] }, sa, step.value))
        : undefined,
      tint: fills.length === 1 && fills[0] !== 'none' ? fillInfo(fills[0]!).css : undefined,
      marks: t.marks.map((m) => ({ p: shift(turnVec(m.p)), n: turnVec(m.n) })),
      fabrics: fills
        .filter((f) => fabricNos.value.has(f))
        .map((f) => {
          const n = fabricNos.value.get(f)!;
          const info = fillInfo(f);
          return { n, ...info, pill: `${n} · ${info.name} ×${t.counts.get(f)}` };
        }),
      ...(withSeam === undefined ? {} : { epp: withSeam }),
      x: 0,
      y: 0,
      w: x1 - x0,
      h: y1 - y0,
    };
  });
  return items;
}

// --- Poster printing (spec 059): templates bigger than a page, across sheets ---
/** The aids and templates' places, kept with the block or quilt printed. */
const poster = usePoster(
  () => props.kind,
  () => props.id,
  () => doc.value,
  () => props.target?.sizeId,
);
const edgesOf = (poly: Pt[]) => poly.map((a, i): [Pt, Pt] => [a, poly[(i + 1) % poly.length]!]);
/** A multi-page template of a group, at its place on the group's page grid. */
interface GroupItem {
  piece: PlacedPiece & { w: number; h: number };
  /** As made, before its turn. */
  base: PlacedPiece & { w: number; h: number };
  turn: number;
  /** Names it among the printout's templates, for its saved place. */
  key: string;
  at: [number, number];
}
/** A point turned `deg` clockwise about 0, 0. */
function turnPt([x, y]: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
}
/** Where `turnPiece` moves a template's corner from: its turned outline's top left. */
function turnedCorner(it: PlacedPiece, deg: number): Pt {
  const [x0, y0] = bounds(it.cut.map((q) => turnPt(q, deg)));
  return [x0, y0];
}
/** A template turned `deg` clockwise, moved back to start at 0, 0. */
/** An edge cutting template's lines, moved by `t`. */
const mapEdge = (e: NonNullable<PlacedPiece['edge']>, t: (p: Pt) => Pt) => ({
  seams: e.seams.map(([a, b]) => [t(a), t(b)] as [Pt, Pt]),
  cut: e.cut.map(([a, b]) => [t(a), t(b)] as [Pt, Pt]),
  keep: e.keep.map(t),
  away: t(e.away),
});
function turnPiece<T extends PlacedPiece & { w: number; h: number }>(it: T, deg: number): T {
  if (!deg) return it;
  const r = (deg * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  const rot = ([x, y]: Pt): Pt => [x * c - y * s, x * s + y * c];
  const cut = it.cut.map(rot);
  const [x0, y0, x1, y1] = bounds(cut);
  const t = (p: Pt): Pt => {
    const q = rot(p);
    return [q[0] - x0, q[1] - y0];
  };
  return {
    ...it,
    cut: cut.map(([x, y]): Pt => [x - x0, y - y0]),
    sew: it.sew.map(t),
    center: t(it.center),
    grain: rot(it.grain),
    marks: it.marks.map((m) => ({ p: t(m.p), n: rot(m.n) })),
    ...(it.inner ? { inner: it.inner.map(([a, b]) => [t(a), t(b)] as [Pt, Pt]) } : {}),
    ...(it.parts
      ? { parts: it.parts.map((x) => ({ ...x, p: t(x.p), deg: x.deg + deg, poly: x.poly.map(t) })) }
      : {}),
    ...(it.edge ? { edge: mapEdge(it.edge, t) } : {}),
    w: x1 - x0,
    h: y1 - y0,
  };
}
/**
 * The sheets of a group's templates bigger than a page (one block's, the quilt's pieces…): one
 * page grid for all, smaller ones on the sheets bigger ones use when they fit (owner, 2026-12-18).
 */
function posterGroup(
  list: {
    it: PlacedPiece & { w: number; h: number };
    base: PlacedPiece & { w: number; h: number };
    key: string;
    /** Its block's own place and turn, where the quilt has none. */
    fb?: { off?: [number, number] | undefined; turn?: number | undefined } | undefined;
  }[],
  heading: string,
): Sheet[] {
  const fbOf = new Map(list.map((x) => [x.key, x.fb]));
  const [aw, ah] = area.value;
  const page: [number, number] = [aw, ah];
  const aids = poster.aids.value;
  const gp = list.map(({ it, key }) => ({
    key,
    poly: it.cut,
    w: it.w,
    h: it.h,
    points: [...it.cut, ...it.sew],
  }));
  const at = groupLayout(
    gp,
    page,
    aids.join,
    aids.overlap,
    units.value === 'in' ? 0.25 : 0.6,
    (k) => poster.offsetOf(k, fbOf.get(k)?.off),
  );
  const g = groupGrid(gp, at, page, aids.join, aids.overlap);
  const clash = overlaps(gp, at);
  const pieces: GroupItem[] = list.map(({ it, base, key, fb }) => ({
    piece: it,
    base,
    turn: poster.turnOf(key, fb?.turn),
    key,
    at: at.get(key) ?? [0, 0],
  }));
  const mv = (poly: Pt[], [x, y]: [number, number]) => poly.map(([px, py]): Pt => [px + x, py + y]);
  const lines = pieces.flatMap(({ piece: it, at: o }) => [
    ...edgesOf(mv(it.cut, o)),
    ...edgesOf(mv(it.sew, o)),
    ...(it.inner ?? []).map(([a, b]) => [mv([a], o)[0]!, mv([b], o)[0]!] as [Pt, Pt]),
  ]);
  const marks = aids.marks.length
    ? joinMarks(g, page, lines, units.value === 'in' ? 0.2 : 0.5)
    : [];
  const n = g.sheets.length;
  const names = pieces.map((x) => x.piece.letter).join(', ');
  return [
    // The panel to place them on their sheets (preview only: not a page, never printed).
    {
      kind: 'posterMap',
      heading: `${heading}: page map (${n} sheets)`,
      pieces,
      grid: g,
      page,
      aids,
      names,
      clash,
      tool: true,
    },
    ...g.sheets.map((sh, k): Sheet => ({
      kind: 'poster',
      heading: `${heading} (${names}), sheet ${k + 1} of ${n}`,
      pieces,
      sheet: sh,
      grid: g,
      page,
      marks,
      aids,
    })),
  ];
}
/** A poster sheet's aids, in the template's coordinates (the sheet clips them). */
function posterBits(s: Sheet & { kind: 'poster' }) {
  const { sheet: sh, grid: g, page, aids } = s;
  const [pw, ph] = page;
  // Only neighbours a template reaches across get join aids (shading, trims, marks, labels).
  const has = (r: number, c: number) =>
    joined(g, sh.row, sh.col, r, c) ? g.sheets.find((x) => x.row === r && x.col === c) : undefined;
  const left = has(sh.row, sh.col - 1),
    right = has(sh.row, sh.col + 1),
    up = has(sh.row - 1, sh.col),
    down = has(sh.row + 1, sh.col);
  const pg = (x: PosterSheet) => `pg ${posterPage(g, x)}`;
  const ov = g.overlap;
  const f = font.value;
  // Overlapped: this sheet goes on top of the ones left of and above it.
  const shade: [number, number, number, number][] =
    aids.join === 'overlap' && aids.shade
      ? [
          ...(left ? [[sh.x, sh.y, ov, ph] as [number, number, number, number]] : []),
          ...(up ? [[sh.x, sh.y, pw, ov] as [number, number, number, number]] : []),
        ]
      : [];
  // Where it's cut: overlapped, the edges laid on top; butted, every edge with a neighbour.
  const trims: [Pt, Pt][] = [];
  if (aids.trim) {
    if (left)
      trims.push([
        [sh.x, sh.y],
        [sh.x, sh.y + ph],
      ]);
    if (up)
      trims.push([
        [sh.x, sh.y],
        [sh.x + pw, sh.y],
      ]);
    if (aids.join === 'trim' && right)
      trims.push([
        [sh.x + pw, sh.y],
        [sh.x + pw, sh.y + ph],
      ]);
    if (aids.join === 'trim' && down)
      trims.push([
        [sh.x, sh.y + ph],
        [sh.x + pw, sh.y + ph],
      ]);
  }
  const pad = f * 0.5;
  const joins: { x: number; y: number; deg: number; text: string }[] = [];
  if (aids.labels) {
    if (right)
      joins.push({
        x: sh.x + pw - pad,
        y: sh.y + ph / 2,
        deg: 90,
        text: `join to ${pg(right)} →`,
      });
    if (left)
      joins.push({ x: sh.x + pad, y: sh.y + ph / 2, deg: -90, text: `← join to ${pg(left)}` });
    if (down)
      joins.push({ x: sh.x + pw / 2, y: sh.y + ph - pad, deg: 0, text: `join to ${pg(down)} ↓` });
    if (up)
      joins.push({
        x: sh.x + pw / 2,
        y: sh.y + pad + f * 0.8,
        deg: 0,
        text: `↑ join to ${pg(up)}`,
      });
  }
  // The scale square in a corner clear of the template, if one is.
  const sq = scaleSquare.value;
  const corners: Pt[] = [
    [sh.x + pw - sq - pad, sh.y + ph - sq - pad * 3],
    [sh.x + pad, sh.y + ph - sq - pad * 3],
    [sh.x + pw - sq - pad, sh.y + pad * 3],
    [sh.x + pad, sh.y + pad * 3],
  ];
  const clear = (c: Pt) =>
    s.pieces.every(
      ({ piece, at }) =>
        !posterGrid(piece.cut, 0, 0, [sq, sq], 'trim', 0, [at[0] - c[0], at[1] - c[1]]).sheets
          .length,
    );
  const square = aids.scale ? (corners.find(clear) ?? corners[0]!) : null;
  return { shade, trims, joins, square };
}
/** The page number a section's grid sheet prints on (sheets are named by page, not grid place). */
function posterPage(g: PosterGrid, sh: PosterSheet) {
  const i = sheets.value.findIndex((x) => x.kind === 'poster' && x.grid === g && x.sheet === sh);
  return pageNo.value[i] ?? 0;
}
/** A registration mark's drawing, centred on `p`, about `r` from its middle to its tips. */
function markPath(kind: PosterMark, [x, y]: Pt, r: number) {
  const ring = (k: number) =>
    `M${x + r * k} ${y}A${r * k} ${r * k} 0 1 0 ${x - r * k} ${y}A${r * k} ${r * k} 0 1 0 ${x + r * k} ${y}`;
  if (kind === 'crosshair') return `M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}${ring(0.45)}`;
  if (kind === 'diamond') return `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
  return `${ring(0.7)}${ring(0.12)}`;
}
// Dragging a template on a page map; the arrows nudge the one last touched.
const mapPick = ref<string | null>(null);
let mapDrag: { key: string; from: Pt; start: [number, number]; k: number } | null = null;
/** While dragging, the map keeps its frame (pages added or dropped show, nothing shifts). */
const mapFrozen = ref<{ key: string; box: [number, number, number, number] } | null>(null);
const picked = (s: Sheet & { kind: 'posterMap' }) =>
  s.pieces.find((x) => x.key === mapPick.value) ?? s.pieces[0]!;
function mapDown(e: PointerEvent, s: Sheet & { kind: 'posterMap' }) {
  if (props.printOnly) return;
  // Right button: Rotate's way back; nothing in Move.
  const back = e.button === 2 || e.shiftKey;
  if (e.button === 2 && editor.posterTool !== 'rotate') return;
  const svg = e.currentTarget as SVGSVGElement;
  const r = svg.getBoundingClientRect();
  const box = mapBox(s);
  const k = r.width / box[2];
  const p: Pt = [box[0] + (e.clientX - r.left) / k, box[1] + (e.clientY - r.top) / k];
  // The template under the pointer (its outline), else the smallest whose box holds it.
  const inside = (poly: Pt[], [x, y]: Pt) => {
    let c = false;
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const [xa, ya] = poly[a]!,
        [xb, yb] = poly[b]!;
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
    }
    return c;
  };
  const inBox = s.pieces
    .filter(
      ({ piece: it, at }) =>
        p[0] >= at[0] && p[0] <= at[0] + it.w && p[1] >= at[1] && p[1] <= at[1] + it.h,
    )
    .sort((a, b) => a.piece.w * a.piece.h - b.piece.w * b.piece.h);
  const hit = inBox.find((x) => inside(x.piece.cut, [p[0] - x.at[0], p[1] - x.at[1]])) ?? inBox[0];
  if (!hit) return;
  // Rotate (the rail's tool): 15° or 45° a tap about its middle (Shift: back), the others where they are.
  if (editor.posterTool === 'rotate') {
    // Turns about the pointer: the point of the template under it stays put.
    const step = editor.posterStep;
    const deg = (((hit.turn + (back ? -step : step)) % 360) + 360) % 360;
    const base = hit.base;
    const was = turnedCorner(base, hit.turn);
    const now = turnedCorner(base, deg);
    const b = turnPt([p[0] - hit.at[0] + was[0], p[1] - hit.at[1] + was[1]], -hit.turn);
    const q = turnPt(b, deg);
    const at: [number, number] = [
      Math.max(0, p[0] - (q[0] - now[0])),
      Math.max(0, p[1] - (q[1] - now[1])),
    ];
    mapPick.value = hit.key;
    poster.setOffsets(
      s.pieces.map((x) => [x.key, x.key === hit.key ? at : x.at] as const),
      { key: hit.key, deg },
    );
    return;
  }
  // The others stay where they are while one moves (owner, 2026-12-18).
  for (const x of s.pieces) if (x.key !== hit.key) poster.drag(x.key, x.at);
  svg.setPointerCapture(e.pointerId);
  mapPick.value = hit.key;
  mapGroup = s.pieces;
  mapFrozen.value = { key: hit.key, box };
  mapDrag = { key: hit.key, from: [e.clientX, e.clientY], start: hit.at, k };
}
function mapMove(e: PointerEvent) {
  if (!mapDrag) return;
  const d = mapDrag;
  poster.drag(d.key, [
    Math.max(0, d.start[0] + (e.clientX - d.from[0]) / d.k),
    Math.max(0, d.start[1] + (e.clientY - d.from[1]) / d.k),
  ]);
}
let mapGroup: GroupItem[] = [];
function mapUp() {
  if (!mapDrag) return;
  mapDrag = null;
  mapFrozen.value = null;
  // Every template of the group keeps its place now (one undo step).
  poster.setOffsets(mapGroup.map((x) => [x.key, poster.offsetOf(x.key) ?? x.at] as const));
}
function nudge(s: Sheet & { kind: 'posterMap' }, dx: number, dy: number) {
  const step = units.value === 'in' ? 0.125 : 0.5;
  const p = picked(s);
  poster.setOffsets(
    s.pieces.map((x) =>
      x.key === p.key
        ? ([x.key, [Math.max(0, x.at[0] + dx * step), Math.max(0, x.at[1] + dy * step)]] as const)
        : ([x.key, x.at] as const),
    ),
  );
}
/** The page map's view: the whole grid with a little room. */
function mapBox(s: Sheet & { kind: 'posterMap' }): [number, number, number, number] {
  const f = mapFrozen.value;
  if (f && s.pieces.some((x) => x.key === f.key)) return f.box;
  const g = s.grid;
  const pad = font.value;
  return [
    -pad,
    -pad,
    g.cols * g.step[0] + g.overlap + 2 * pad,
    g.rows * g.step[1] + g.overlap + 2 * pad,
  ];
}
/** Every cell of a page map's grid, and whether it prints. */
function mapCells(s: Sheet & { kind: 'posterMap' }) {
  const g = s.grid;
  const out: { x: number; y: number; name: string; on: boolean }[] = [];
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++) {
      const sh = g.sheets.find((x) => x.row === r && x.col === c);
      out.push({
        x: c * g.step[0],
        y: r * g.step[1],
        name: sh ? `pg ${posterPage(g, sh)}` : '',
        on: !!sh,
      });
    }
  return out;
}

/**
 * FPP sections (spec 056) as templates: each section's patches together, the seams between them,
 * the seam allowance round the outside only; `count` blocks' worth to make.
 */
function sectionItems(sections: SectionPiece[], prefix: string, count: number) {
  const { mirror, trimPoints } = prefs.value;
  const sa = seam.value;
  return sections.map((sec): PlacedPiece & { w: number; h: number } => {
    const cut = offset(sec.poly, sa, trimPoints);
    let rad = snugRotation(cut);
    const turnVec = ([x, y]: Pt): Pt => {
      const [rx, ry] = rotate([[x, y]], rad)[0]!;
      return mirror ? [-rx, ry] : [rx, ry];
    };
    const turn = (poly: Pt[]) => poly.map(turnVec);
    let c = turn(cut);
    let [x0, y0, x1, y1] = bounds(c);
    if (y1 - y0 > (x1 - x0) * (1 + 1e-6)) {
      rad += Math.PI / 2;
      c = turn(cut);
      [x0, y0, x1, y1] = bounds(c);
    }
    const shift = ([x, y]: Pt): Pt => [x - x0, y - y0];
    const place = (poly: Pt[]) => turn(poly).map(shift);
    const sew = place(sec.poly);
    const spot = roomiest(sew);
    const n = sec.parts.length;
    return {
      key: `${prefix}${sec.letter}|${sec.parts.map((x) => x.label).join()}`,
      sectionId: sec.id,
      letter: sec.letter === '?' ? `${prefix}?` : `${prefix}${sec.letter}`,
      cut: c.map(shift),
      sew,
      center: spot.p,
      room: spot.r,
      grain: [1, 0],
      grainLength: 0,
      note:
        (sec.letter === '?'
          ? 'In no section'
          : `Section ${sec.letter}, ${n} patch${n > 1 ? 'es' : ''}`) +
        (count > 1 ? ` · make ${count}` : ''),
      size: finishedLabel(cutFor({ poly: sec.poly, curved: false, fill: '', marks: [] }, 0, 0)),
      marks: [],
      fabrics: [],
      inner: sec.inner.map(([a, b]) => [shift(turnVec(a)), shift(turnVec(b))] as [Pt, Pt]),
      parts: sec.parts.map((x) => {
        const poly = place(x.poly);
        // Text about 0.6 em wide a character, a little padding: inside its own patch only.
        // At the patch's centroid (owner, 2026-12-16), as big as fits there.
        const box = labelBox(poly, (x.label.length * 0.62 + 0.3) / 1.1, centroid(poly));
        return {
          label: x.label,
          p: box.p,
          size: Math.min(font.value * 1.2, box.size / 1.1),
          deg: box.deg,
          poly,
          tint: x.fill !== 'none' ? fillInfo(x.fill).css : undefined,
        };
      }),
      x: 0,
      y: 0,
      w: x1 - x0,
      h: y1 - y0,
    };
  });
}

type Sheet = (
  | {
      kind: 'poster';
      heading: string;
      pieces: GroupItem[];
      sheet: PosterSheet;
      grid: PosterGrid;
      page: [number, number];
      marks: Pt[];
      aids: PosterAids;
    }
  | {
      kind: 'posterMap';
      heading: string;
      pieces: GroupItem[];
      grid: PosterGrid;
      page: [number, number];
      aids: PosterAids;
      /** Its templates' letters. */
      names: string;
      /** Some templates overlap (placed by hand). */
      clash: boolean;
      /** The preview's tool to place the template: not a page, never printed or numbered. */
      tool?: boolean;
    }
  | {
      kind: 'templates';
      heading: string;
      items: (PlacedPiece & { keyBlock?: KeyBlock; h: number })[];
    }
  | {
      kind: 'rotary';
      heading: string;
      groups: { fill: string; name: string; css: string; lines: CutLine[] }[];
    }
  | {
      kind: 'yardage';
      heading: string;
      /** A block's (no backing or binding rows). */
      block?: boolean;
      fills: string[];
      cols: (NeedCol & { backing?: number; binding?: { strips: number; length: number } })[];
    }
  | {
      kind: 'credits';
      heading: string;
    }
  | {
      kind: 'steps';
      heading: string;
      /** One per block the days go in (in order), then days not on the quilt. */
      groups: StepGroup[];
      notes?: string | undefined;
    }
  | {
      kind: 'miter';
      heading: string;
      guides: MiterGuide[];
    }
  | {
      kind: 'block';
      heading: string;
      name: string;
      size: string;
      count: number;
      quilt?: string | undefined;
      polys: { d: string; css: string }[];
      w: number;
      h: number;
      scale: number;
      fills: string[];
      cols: NeedCol[];
      /** Pieces to cut, by fill. */
      pieces: Map<string, number>;
      byline: string;
      author?: string | undefined;
      basedOn: Credit[];
      notes?: string | undefined;
      /** Template codes on the picture (the template key). */
      labels: { x: number; y: number; text: string; light: boolean }[];
      /** An FPP block: its labels are sections. */
      fpp?: boolean;
      /** Fabric numbers this block uses (tinted codes). */
      fabrics: { n: number; name: string; css: string }[];
    }
  | {
      kind: 'picture';
      heading: string;
      legend?: View['legend'];
      polys: { d: string; css: string }[];
      shaped?: View['shaped'];
      seams?: View['seams'];
      /** A 3D quilt's folded object (null while it's drawn), its shape key, where it's seen from,
       *  and its size in page units. */
      view3d?: { url: string | null; shape: string; view: View3d; size: number };
      edge?: string | undefined;
      trim?: boolean | undefined;
      /** The quilt's reference overlay (print option, when enabled in Layout). */
      overlay?:
        | {
            d: string;
            core: string | null;
            tint: string;
            fill: string;
            /** Inverted: the quilt outside the shape (quilt rectangle + shape, even-odd). */
            shade: string | null;
            quilt: [number, number, number, number];
          }
        | undefined;
      x0: number;
      y0: number;
      w: number;
      h: number;
      scale: number;
    }
) & {
  /** A part of a split page: the pieces on it. */
  show?: Set<string>;
};
interface StepGroup {
  label: string;
  /** The block, the days' patches outlined thick and numbered (none: days not on the quilt). */
  map?: StepMap | undefined;
  rows: DayStep[];
  /** Block by block: the block's own pieces (not days), cut once. */
  own: { letter: string; fill: string; count: number }[];
}
interface StepMap {
  label: string;
  w: number;
  h: number;
  scale: number;
  polys: { d: string; css: string; hot: boolean }[];
  labels: { x: number; y: number; text: string }[];
}
interface NeedCol {
  opt: WidthOption;
  needs: Map<string, FabricNeed>;
}

/** True-size end of a mitered strip: finished width `w`, cut width `cut`, drawn `len` long. */
interface MiterGuide {
  x: number;
  y: number;
  w: number;
  cut: number;
  len: number;
  /** The strip's other end. */
  right: boolean;
  /** Cutting line (open at the far end); the outer tip is cut off with trimmed points. */
  edge: string;
}

interface KeyBlock {
  height: number;
  paths: string[];
  labels: { x: number; y: number; text: string }[];
  /** A note under the key, in lines. */
  note?: string[];
  /** The assembly map (FPP): a fill for each path, faint lines (patch seams), bigger labels, its
   *  own title and no fabric line. */
  fills?: string[];
  thin?: string[];
  labelSize?: number;
  title?: string;
}

/** `text` in lines of at most about `width` (project units) at `size`. */
function wrapText(text: string, width: number, size: number): string[] {
  const max = Math.max(12, Math.floor(width / (size * 0.52)));
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > max) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  return line ? [...lines, line] : lines;
}

const logical = computed<Sheet[]>(() => {
  const v = view.value;
  if (!v) return [];
  const isBlock = props.kind === 'block';
  const eppQuilt =
    props.kind === 'quilt' &&
    doc.value!.project.quilts.find((q) => q.id === props.id)?.layout.style === 'epp';
  const wanted: string[] = isBlock
    ? fppTitle.value
      ? prefs.value.fppSections
      : prefs.value.blockSections
    : eppQuilt
      ? prefs.value.eppQuiltSections
      : prefs.value.quiltSections;
  const out: Sheet[] = [];
  const [aw, ah] = area.value;
  if (v.steps) return stepSheets(v.steps, v.notes, !!props.numbers?.length);
  if (props.kind === 'rosette') return rosetteSheets(v);

  // One order whatever order the boxes were ticked in — quilt: picture, yardage, rotary, blocks,
  // templates, edge cutting templates (credits last); block: block page ("picture"), rotary,
  // templates.
  const ORDER = isBlock
    ? fppTitle.value
      ? ['picture', 'yardage', 'assembly', 'templates']
      : ['picture', 'rotary', 'templates']
    : eppQuilt
      ? ['picture', 'yardage', 'paper', 'fabric']
      : ['picture', 'yardage', 'rotary', 'blocks', 'templates', 'edges'];
  for (const section of ORDER.filter((x) => wanted.includes(x))) {
    // EPP quilts: a paper and a fabric cutting template for every patch, keyed on the whole quilt.
    if (section === 'paper' || section === 'fabric') {
      out.push(
        ...templateSheets({
          pieces: v.pieces,
          size: v.blockSize!,
          keyPieces: v.keyPieces!,
          heading: section === 'paper' ? 'Paper templates' : 'Fabric templates',
          prefix: section === 'paper' ? 'P' : 'F',
          bigKey: true,
          withSeam: section === 'fabric',
        }),
      );
      continue;
    }
    if (section === 'picture' && isBlock && v.block && !fppTitle.value) {
      const quilt = doc.value!.project.quilts.find((q) => q.id === props.target?.quilt);
      out.push(
        blockPage(
          v.block,
          v.blockSize!,
          v.keyPieces!,
          v.pieces,
          quilt ? count(quilt, v.block.id) : 1,
          quilt?.notecard.name,
        ),
      );
      continue;
    }
    if (section === 'blocks' && !isBlock) {
      for (const u of quiltBlocks()) {
        out.push(
          blockPage(
            u.block,
            u.size,
            blockPieces(u.block, u.size, u.coloring),
            quiltPieces(doc.value!, u.quilt, u.block.id, u.slots),
            u.slots.length,
            undefined,
            u.number,
          ),
        );
        // Its templates right after its page: each block's pages together (owner, 2026-12-18).
        if (wanted.includes('templates')) out.push(...blockTemplates(u));
      }
      continue;
    }
    if (section === 'picture') {
      // The reference overlay when asked for and enabled in Layout; the picture grows to show it.
      const q = isBlock ? undefined : doc.value!.project.quilts.find((x) => x.id === props.id);
      const placed =
        prefs.value.showOverlay && q?.target?.visible
          ? placeTarget(q.target, [...v.pictureBox] as [number, number, number, number])
          : null;
      const box = v.pictureBox;
      const [x0, y0, x1, y1] = placed
        ? [
            Math.min(box[0], placed.box[0]),
            Math.min(box[1], placed.box[1]),
            Math.max(box[2], placed.box[2]),
            Math.max(box[3], placed.box[3]),
          ]
        : box;
      const w = x1 - x0;
      const h = y1 - y0 + 0.0001;
      // A 3D quilt: its folded object under the net (owner, 2026-11-23: "the print out should show
      // both 2d and 3d view"), drawn in the background (null until then).
      const view = q?.epp?.printView ?? START_VIEW;
      const pic = q ? quiltPicture.view3d(doc.value!, q, 900, view) : null;
      const view3d = pic ? { ...pic, view, size: Math.min(aw, ah * 0.38) } : undefined;
      const room3d = view3d ? view3d.size + font.value : 0;
      // Leave room for the notes under the picture and the scale square above the footer.
      const room =
        (v.notes ? ah * 0.7 : ah - 2 * font.value) -
        (isBlock && !fppTitle.value ? 0 : titleRoom()) -
        font.value * 1.5 -
        room3d;
      // The quilt's picture can be made smaller (print settings › Quilt picture › Picture size).
      const size = isBlock ? 1 : Math.max(0.75, Math.min(1.5, prefs.value.pictureSize));
      // The page, less a caption (and a data quilt's legend: a line per 4 entries).
      const legendLines = (v.legend ?? []).reduce(
        (n, l) => n + 1 + Math.ceil(l.items.length / 4),
        0,
      );
      const most = Math.min(aw / w, (ah - room3d - font.value * (3 + legendLines * 1.8)) / h);
      const scale = Math.min(1, most, Math.min(aw / w, room / h) * size);
      out.push({
        kind: 'picture',
        heading: isBlock ? 'Block' : 'Quilt',
        ...(v.legend ? { legend: v.legend } : {}),
        polys: v.picture,
        ...(v.shaped ? { shaped: v.shaped } : {}),
        ...(v.seams ? { seams: v.seams } : {}),
        ...(view3d ? { view3d } : {}),
        edge: v.edge && d(v.edge),
        trim: v.trim,
        overlay: placed
          ? {
              d: d(placed.outline),
              core: placed.core
                ? d([
                    [placed.core[0], placed.core[1]],
                    [placed.core[0] + placed.core[2], placed.core[1]],
                    [placed.core[0] + placed.core[2], placed.core[1] + placed.core[3]],
                    [placed.core[0], placed.core[1] + placed.core[3]],
                  ])
                : null,
              tint: q!.target!.tint ?? OVERLAY_TINT,
              shade: q!.target!.invert
                ? d([
                    [box[0], box[1]],
                    [box[2], box[1]],
                    [box[2], box[3]],
                    [box[0], box[3]],
                  ]) + d(placed.outline)
                : null,
              quilt: [box[0], box[1], box[2] - box[0], box[3] - box[1]],
              fill: overlayFill(q!.target!.tint, prefs.value.overlayOpacity),
            }
          : undefined,
        x0,
        y0,
        w,
        h,
        scale,
      });
    }
    if (section === 'templates' && isBlock && v.block && v.keyPieces) {
      const b = v.block;
      const quilt = doc.value!.project.quilts.find((q) => q.id === props.target?.quilt);
      const coloring = b.colorings.find((c) => c.id === props.target?.coloring) ?? b.colorings[0];
      out.push(
        ...templateSheets({
          pieces: v.pieces,
          size: v.blockSize!,
          keyPieces: v.keyPieces,
          heading: 'Templates',
          noKey: prefs.value.keyOnBlockPage && wanted.includes('picture'),
          ...(b.kind === 'seam' && b.fpp
            ? { fpp: fppSource(b, v.blockSize!, coloring, quilt ? count(quilt, b.id) : 1) }
            : {}),
        }),
      );
    }
    if (section === 'templates' && !isBlock) {
      // With block pages, each block's templates went after its page.
      if (!wanted.includes('blocks')) for (const u of quiltBlocks()) out.push(...blockTemplates(u));
      // Pieces of the quilt itself that need templates (patches, setting and border shapes, strip
      // patterns): the ones the cutting chart says to cut from a template, lettered Q….
      const quilt = doc.value!.project.quilts.find((q) => q.id === props.id);
      const plain = quilt
        ? quiltPieces(doc.value!, quilt, PLAIN_BLOCK).filter(
            (p) => cutFor(p, 0, 0).kind === 'template',
          )
        : [];
      if (plain.length) {
        // Key: where each lettered piece goes in the quilt (the pieces, moved to start at 0, 0).
        const xs = plain.flatMap((p) => p.poly.map((q) => q[0]));
        const ys = plain.flatMap((p) => p.poly.map((q) => q[1]));
        const [kx, ky] = [Math.min(...xs), Math.min(...ys)];
        const key = plain.map((p) => ({
          ...p,
          poly: p.poly.map(([x, y]): Pt => [x - kx, y - ky]),
        }));
        out.push(
          ...templateSheets({
            pieces: plain,
            size: [Math.max(...xs) - kx, Math.max(...ys) - ky],
            keyPieces: key,
            heading: 'Templates: quilt pieces',
            prefix: 'Q',
            bigKey: true,
          }),
        );
      }
      // Rosettes (spec 027 FR-015): a paper and a fabric cutting template for every patch, keyed on
      // where the rosettes sit in the quilt, as an EPP quilt prints them.
      const epp = v.eppPieces ?? [];
      if (epp.length) {
        const xs = epp.flatMap((p) => p.poly.map((q) => q[0]));
        const ys = epp.flatMap((p) => p.poly.map((q) => q[1]));
        const [kx, ky] = [Math.min(...xs), Math.min(...ys)];
        const key = epp.map((p) => ({ ...p, poly: p.poly.map(([x, y]): Pt => [x - kx, y - ky]) }));
        for (const paper of [true, false])
          out.push(
            ...templateSheets({
              pieces: epp,
              size: [Math.max(...xs) - kx, Math.max(...ys) - ky],
              keyPieces: key,
              heading: paper ? 'Paper templates: rosettes' : 'Fabric templates: rosettes',
              prefix: paper ? 'P' : 'F',
              bigKey: true,
              withSeam: !paper,
              ...(paper || !rosetteSeamNote.value ? {} : { keyNote: rosetteSeamNote.value }),
            }),
          );
      }
    }
    if (section === 'edges' && !isBlock) {
      const quilt = doc.value!.project.quilts.find((q) => q.id === props.id);
      const list = quilt ? edgeTemplates(doc.value!, quilt, seam.value) : [];
      if (quilt && list.length) out.push(edgeGuide(quilt, list), ...edgeSheets(list));
    }
    if (section === 'rotary') {
      const lines = cutPlan(v.pieces, seam.value, step.value, usableForCuts.value, slack.value);
      const fills = [...new Set(lines.map((l) => l.fill))];
      out.push({
        kind: 'rotary',
        heading: 'Rotary cutting',
        groups: fills.map((fill) => ({
          fill,
          ...fillInfo(fill),
          lines: lines.filter((l) => l.fill === fill),
        })),
      });
      out.push(...miterSheets(lines));
    }
    if (section === 'assembly' && fppTitle.value && v.block?.kind === 'seam') {
      const b = v.block;
      const coloring = b.colorings.find((c) => c.id === props.target?.coloring) ?? b.colorings[0];
      out.push(assemblySheet(b, v.blockSize!, coloring));
    }
    if (section === 'yardage' && (!isBlock || fppTitle.value)) {
      const fstep = prefs.value.fabricStep[units.value];
      const [x0, y0, x1, y1] = v.pictureBox;
      // Data places with no day yet (spec 025) are places, not fabric.
      const { cols, fills } = needCols(
        (v.yardPieces ?? v.pieces).filter((p) => !p.fill.startsWith('data:')),
      );
      out.push({
        kind: 'yardage',
        heading: 'Yardage estimate',
        fills,
        ...(isBlock ? { block: true } : {}),
        // Backing and binding aren't pieced from fat quarters, nor wanted for a block.
        cols: cols.map((c) =>
          c.opt.fatQuarter || isBlock
            ? c
            : {
                ...c,
                backing: backing(
                  x1 - x0,
                  y1 - y0,
                  prefs.value.overhang[units.value],
                  c.opt.usable,
                  fstep,
                ),
                binding: binding(
                  v.edge ? perimeter(v.edge) : 2 * (x1 - x0 + (y1 - y0)),
                  prefs.value.bindingWidth[units.value],
                  BINDING_EXTRA[units.value],
                  c.opt.usable,
                  fstep,
                ),
              },
        ),
      });
    }
  }
  // Block pages carry each block's credits; without them, everyone goes on a Credits page.
  const blockPages = out.some((x) => x.kind === 'block');
  if (out.length && !blockPages && (v.basedOn.length || v.blocks.length))
    out.push({ kind: 'credits', heading: 'Credits' });
  return out;
});

// With the color key, templates carry their fabric's number (A-2 = A cut from fabric 2), numbered in order of
// first appearance across the printout.
const fabricNos = computed(
  () =>
    new Map(
      // Fabrics only counted for yardage (FPP blocks, rosettes) after the ones cut here.
      [
        ...new Set(
          [...(view.value?.pieces ?? []), ...(view.value?.yardPieces ?? [])].map((p) => p.fill),
        ),
      ]
        .filter((f) => f !== 'none' && !f.startsWith('data:'))
        .map((f, i) => [f, i + 1]),
    ),
);
const code = (letter: string, fill: string) =>
  prefs.value.labels.color && fabricNos.value.has(fill)
    ? `${letter}-${fabricNos.value.get(fill)}`
    : letter;
const fabricItems = computed(() =>
  [...fabricNos.value].map(([f, n]) => ({ fill: f, n, ...fillInfo(f) })),
);
/** Legend on the key: only when codes carry fabric numbers. */
const fabricLegend = computed(() =>
  prefs.value.labels.color ? fabricItems.value.map((x) => `${x.n} ${x.name}`).join(' · ') : '',
);

/** Each patch's template code at its center (block coordinates), for keys. */
/**
 * An FPP block's assembly map (spec 056): the block with its sections tinted, outlined and
 * lettered, the patch seams faint, and how the sections join under it.
 */
function assemblySheet(
  block: SeamBlock,
  size: [number, number],
  coloring: ColoringBody | undefined,
): Sheet {
  const [aw, ah] = area.value;
  const f = font.value;
  const secs = sectionPieces(block, size, coloring);
  const shape = {
    size,
    patches: block.patches.map((p) => {
      const poly = flattenLoop(pathToSegs(p.path, size), 1e-3 * Math.max(...size));
      return { id: p.id, poly, m: poly[0]! };
    }),
  };
  const sections = (block.foundation?.sections ?? []).map((x) => [
    ...x.patches,
    ...(x.painted ?? []),
  ]);
  const r = sections.length > 1 ? report(shape, sections) : null;
  const text =
    sections.length === 1
      ? 'One section: nothing to join.'
      : r?.tree != null
        ? joinText(r.tree)
        : 'The sections don’t all join along straight seams yet: see the Sections step of the Draw tab.';
  const note = wrapText(text, aw, f * 0.7);
  const k = Math.min(aw / size[0], (ah - f * (3 + note.length)) / size[1]);
  const sc = (poly: Pt[]) => poly.map(([x, y]): Pt => [x * k, y * k]);
  return {
    kind: 'templates',
    heading: 'Assembly map',
    items: [
      {
        key: 'assembly',
        letter: '',
        cut: [],
        sew: [],
        center: [0, 0],
        room: 0,
        grain: [1, 0],
        grainLength: 0,
        note: '',
        size: '',
        marks: [],
        fabrics: [],
        x: 0,
        y: 0,
        w: size[0] * k,
        h: size[1] * k + f * (2 + note.length * 0.9),
        keyBlock: {
          height: size[1] * k,
          title: 'Assembly: join the sections in this order',
          paths: secs.map((x) => d(sc(x.poly))),
          fills: secs.map((x) =>
            x.letter === '?'
              ? '#fff'
              : SECTION_TINTS[LETTERS.indexOf(x.letter) % SECTION_TINTS.length]!,
          ),
          thin: secs.flatMap((x) => x.inner.map(([a, b]) => d(sc([a, b])).replace(/Z$/, ''))),
          labels: secs.map((x) => {
            const at = roomiest(sc(x.poly)).p;
            return { x: at[0], y: at[1], text: x.letter };
          }),
          labelSize: f * 1.6,
          note,
        },
      },
    ],
  };
}

/** A path's loops (a border piece a tree skirt's slit cuts in two has two), each flattened and
 *  moved by `t`, as one SVG path. */
const loopsD = (path: PathCommand[], t: (poly: Pt[]) => Pt[] = (q) => q) =>
  loops(path)
    .map((lp) => d(t(flattenLoop(pathToSegs(lp, [1, 1]), 0.01))))
    .join(' ');

/** The blocks an edge cutting template trims, on the assembly guide. */
const EDGE_TINT = '#ffe0b2';

/**
 * Where each edge cutting template goes (spec 055): the quilt's spaces and borders, the blocks to
 * trim tinted and lettered, and how the templates are used under it. Comes right before them.
 */
function edgeGuide(quilt: Quilt, list: EdgeTemplate[]): Sheet {
  const [aw, ah] = area.value;
  const f = font.value;
  const g = generateFor(quilt);
  const [x0, y0, x1, y1] = g.bounds;
  const note = wrapText(
    'Sew the blocks into the quilt top first. Then lay each lettered template on its block, the ' +
      'block’s seams on the template’s lines, and cut along the solid line. The dashed line is the ' +
      'finished edge, a seam allowance in from the cut: the border or binding is sewn along it.',
    aw,
    f * 0.7,
  );
  const k = Math.min(aw / (x1 - x0), (ah - f * (3 + note.length)) / (y1 - y0));
  const sc = (poly: Pt[]) => poly.map(([x, y]): Pt => [(x - x0) * k, (y - y0) * k]);
  const letterOf = new Map(list.flatMap((t) => t.slots.map((id) => [id, t.letter] as const)));
  return {
    kind: 'templates',
    heading: 'Edge cutting: assembly guide',
    items: [
      {
        key: 'edge-guide',
        letter: '',
        cut: [],
        sew: [],
        center: [0, 0],
        room: 0,
        grain: [1, 0],
        grainLength: 0,
        note: '',
        size: '',
        marks: [],
        fabrics: [],
        x: 0,
        y: 0,
        w: (x1 - x0) * k,
        h: (y1 - y0) * k + f * (2 + note.length * 0.9),
        keyBlock: {
          height: (y1 - y0) * k,
          title: 'Which edge template trims which block',
          paths: g.slots.map((s) => loopsD(s.outline, sc)),
          fills: g.slots.map((s) =>
            letterOf.has(s.id) ? EDGE_TINT : s.kind === 'border' ? '#eee' : '#fff',
          ),
          labels: list.flatMap((t) =>
            t.kept.map((kp) => {
              const at = roomiest(sc(kp)).p;
              return { x: at[0], y: at[1], text: t.letter };
            }),
          ),
          labelSize: f * 1.1,
          note,
        },
      },
    ],
  };
}

/** The edge cutting templates (spec 055), each its block at full size, packed as templates are. */
function edgeSheets(list: EdgeTemplate[]): Sheet[] {
  const items = list.map((t) => {
    const xs = t.outline.map((p) => p[0]);
    const ys = t.outline.map((p) => p[1]);
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
    const sh = (p: Pt): Pt => [p[0] - x0, p[1] - y0];
    const sew = t.finished.map(sh);
    const spot = roomiest(sew);
    const n = t.slots.length;
    return {
      key: `edge|${t.letter}`,
      letter: t.letter,
      cut: t.outline.map(sh),
      sew,
      center: spot.p,
      room: spot.r,
      grain: [1, 0] as Pt,
      grainLength: 0,
      note: `${t.block.notecard.name}: trims ${n} block${n === 1 ? '' : 's'}`,
      size: '',
      marks: [],
      fabrics: [],
      x: 0,
      y: 0,
      w: Math.max(...xs) - x0,
      h: Math.max(...ys) - y0,
      edge: mapEdge(t, sh),
    };
  });
  return templateSheets({
    pieces: [],
    size: [1, 1],
    keyPieces: [],
    heading: 'Edge cutting templates',
    noKey: true,
    items,
  });
}

function keyLabels(keyPieces: Piece[], prefix: string) {
  const letters = new Map(templates(keyPieces, prefix).map((t) => [shapeKey(t.poly), t.letter]));
  return keyPieces.map((p) => {
    const c = p.poly.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]);
    const [R, G, B] = (fillInfo(p.fill).css.match(/\d+/g) ?? ['255', '255', '255']).map(Number);
    return {
      x: c[0] / p.poly.length,
      y: c[1] / p.poly.length,
      text: code(letters.get(shapeKey(p.poly)) ?? '', p.fill),
      /** Light text on dark fabric (pictures in color only). */
      light: !prefs.value.outline && 0.299 * R! + 0.587 * G! + 0.114 * B! < 128,
    };
  });
}

/** A block's own template places at `size`: a print size of that size, else its own size's. */
function blockPlacesAt(block: Block, size: [number, number]): Places | undefined {
  const same = (s: readonly [number, number]) =>
    Math.abs(s[0] - size[0]) < 1e-6 && Math.abs(s[1] - size[1]) < 1e-6;
  return (
    block.printSizes?.find((s) => same(s.size)) ?? (same(block.size) ? block.poster : undefined)
  );
}
/** A quilt's block's templates (its number as their prefix). */
function blockTemplates(u: ReturnType<typeof quiltBlocks>[number]): Sheet[] {
  const wanted = prefs.value.quiltSections;
  return templateSheets({
    pieces: quiltPieces(doc.value!, u.quilt, u.block.id, u.slots),
    size: u.size,
    keyPieces: blockPieces(u.block, u.size, u.coloring),
    heading: `Templates: ${u.number} · ${u.block.notecard.name}`,
    prefix: String(u.number),
    noKey: prefs.value.keyOnBlockPage && wanted.includes('blocks'),
    blockPlaces: blockPlacesAt(u.block, u.size),
    ...(u.block.kind === 'seam' && u.block.fpp
      ? { fpp: fppSource(u.block, u.size, u.coloring, u.slots.length) }
      : {}),
  });
}
/** Blocks placed in the quilt being printed, in layout order: size and coloring of the first. A
 *  block set at more than one span size (spec 057: 1U and 2U) is listed once per size, each with
 *  its own spaces (`slots`), so pages, counts, templates and keys follow the size. */
function quiltBlocks() {
  const dd = doc.value!;
  const quilt = dd.project.quilts.find((q) => q.id === props.id);
  if (!quilt) return [];
  const g = generateFor(quilt);
  const all = g.slots;
  // The span placed (an overlapped one is left out, so its space is 1U), not the one stored.
  const k = new Map(g.spans?.map((sp) => [sp.at, sp.k]));
  const keyOf = (id: string) => {
    const c = quilt.layers[0].slots[id];
    return c && `${c.block}|${k.get(id) ?? 1}`;
  };
  const seen = new Set<string>();
  return all.flatMap((slot) => {
    const content = quilt.layers[0].slots[slot.id];
    const block = content && dd.project.blocks.find((b) => b.id === content.block);
    // Hidden blocks stay out, but a data block's variants (Month Strip (30 days)) print.
    const hidden = block?.notecard.tags?.includes('system') && !block.data?.of;
    const key = keyOf(slot.id)!;
    if (!content || !block || seen.has(key) || hidden) return [];
    seen.add(key);
    const size = slot.size;
    return [
      {
        quilt,
        block,
        size,
        coloring: slotColoring(quilt, slot.id, block),
        number: seen.size,
        slots: all.filter((s) => keyOf(s.id) === key),
      },
    ];
  });
}

/** Data quilt instructions (spec 041): the days' table, then each block's templates for just those days, keyed
 *  on the block, lettered as the table. Days without pieces print their reason only. */
function stepSheets(steps: DayStep[], notes: string | undefined, blocks: boolean): Sheet[] {
  const dd = doc.value!;
  const quilt = dd.project.quilts.find((q) => q.id === props.id);
  const plan = quilt?.data;
  if (!quilt || !plan) return [];
  const groups: StepGroup[] = [];
  // Picked days may leave out the info page (templates only); Block by block always has it.
  const out: Sheet[] =
    blocks || prefs.value.stepsInfo
      ? [{ kind: 'steps', heading: 'Instructions', groups, notes }]
      : [];
  const real = { ...quilt, data: { ...plan, show: 'real' as const, waiting: 'designed' as const } };
  const slots = new Map(generateFor(quilt).slots.map((x) => [x.id, x]));
  const [aw, ah] = area.value;
  const numbers = [...new Set(steps.flatMap((x) => (x.number ? [x.number] : [])))];
  for (const k of numbers) {
    const mine = steps.filter((x) => x.number === k);
    const label = mine[0]!.label ?? '';
    // Block by block: every template, the own pieces in the table too. Picked days: as the settings.
    const own = blockOwn(dd, quilt, k);
    const dataT = blocks || prefs.value.stepsDataTemplates;
    const otherT = blocks || prefs.value.stepsOtherTemplates;
    const group: StepGroup = { label, rows: mine, own: blocks ? own : [] };
    groups.push(group);
    const place = placesOf(plan, k)[0];
    const slot = place && slots.get(place.space);
    const content = slot && quilt.layers[0].slots[slot.id];
    const block = content && dd.project.blocks.find((b) => b.id === content.block);
    if (!slot || !block) continue;
    const keyPieces = blockPieces(block, slot.size, slotColoring(real, slot.id, block));
    const letters = new Map(templates(keyPieces).map((t) => [shapeKey(t.poly), t.letter]));
    // The block map: every listed day numbered on its patches (this placement); the days with
    // pieces to cut outlined thick.
    const ids = allPatches(block).map((x) => x.id);
    const cut = new Set(mine.filter((x) => x.pieces.length).map((x) => x.date));
    const at = new Map<string, { day: string; hot: boolean }>();
    for (const x of dayPatches(
      dd,
      quilt,
      mine.map((r) => r.date),
    ))
      if (x.space === slot.id)
        at.set(x.patchId, { day: String(Number(x.date.slice(8))), hot: cut.has(x.date) });
    const [w, h] = slot.size;
    group.map = {
      label,
      w,
      h,
      scale: Math.min(1, aw / w, (ah * 0.3) / h),
      polys: keyPieces.map((x, i) => ({
        d: d(x.poly),
        css: shapeFill(x.fill),
        hot: !!at.get(ids[i]!)?.hot,
      })),
      labels: keyPieces.flatMap((x, i) => {
        const day = at.get(ids[i]!)?.day;
        if (!day) return [];
        const spot = roomiest(x.poly).p;
        return [{ x: spot[0], y: spot[1], text: day }];
      }),
    };
    // Templates for the days' pieces and the block's own (as above), each tinted one labeled with
    // its days.
    const days = new Map<string, string[]>();
    for (const r of mine)
      for (const p of [...r.pieces, ...(r.blank ?? [])]) {
        const key = `${p.letter}|${p.fill}`;
        days.set(key, [...(days.get(key) ?? []), shortDate(r.date)]);
      }
    const pieces = [
      ...(dataT
        ? mine.flatMap((x) =>
            [...x.pieces, ...(x.blank ?? [])].flatMap((p) => Array<Piece>(p.count).fill(p.piece)),
          )
        : []),
      ...(otherT ? own.flatMap((p) => Array<Piece>(p.count).fill(p.piece)) : []),
    ];
    if (pieces.length)
      out.push(
        ...templateSheets({
          pieces,
          size: slot.size,
          keyPieces,
          heading: `Templates: ${label}`,
          letters,
          days,
          noKey: true,
        }),
      );
  }
  const loose = steps.filter((x) => !x.number);
  if (loose.length) groups.push({ label: 'Not on the quilt', rows: loose, own: [] });
  // Nothing else to print: the info page, whose table says why.
  if (!out.length) out.push({ kind: 'steps', heading: 'Instructions', groups, notes });
  return out;
}

/** Template pages for one block: a lettered key, then each distinct piece packed at true size. */
/** A rosette's pages: the rosette sheet, then paper and fabric templates for every patch. */
function rosetteSheets(v: View): Sheet[] {
  const wanted = prefs.value.rosetteSections;
  const [aw, ah] = area.value;
  const out: Sheet[] = [];
  const size = v.blockSize!;
  if (wanted.includes('picture')) {
    const [, , w, h] = v.pictureBox;
    const scale = Math.min(1, aw / w, (ah * 0.6) / (h + 1e-4));
    out.push({ kind: 'picture', heading: 'Rosette', polys: v.picture, x0: 0, y0: 0, w, h, scale });
  }
  const common = { pieces: v.pieces, size, keyPieces: v.keyPieces! };
  if (wanted.includes('paper'))
    out.push(
      ...templateSheets({ ...common, heading: 'Paper templates', prefix: 'P', withSeam: false }),
    );
  if (wanted.includes('fabric'))
    out.push(
      ...templateSheets({ ...common, heading: 'Fabric templates', prefix: 'F', withSeam: true }),
    );
  return out;
}

function templateSheets(src: {
  pieces: Piece[];
  size: [number, number];
  keyPieces: Piece[];
  heading: string;
  /** Letter prefix: the block's number in a quilt printout. */
  prefix?: string;
  /** The key is on the block page instead. */
  noKey?: boolean;
  /** A key as wide as the page (a whole quilt's pieces), not a quarter of it. */
  bigKey?: boolean;
  /** Letters by shape (the key's), when `pieces` are only some of the block's. */
  letters?: Map<string, string>;
  /** Data quilt instructions: the days each tinted template (letter and fabric) is for. */
  days?: Map<string, string[]>;
  /** EPP: paper (false) or fabric (true) templates. */
  withSeam?: boolean;
  /** A note under the key. */
  keyNote?: string;
  /** A quilt's block: its own template places and turns at this size (its block printout's), used
   *  where the quilt has none of its own. */
  blockPlaces?: Places | undefined;
  /** An FPP block (spec 056): its sections as templates, made `count` times, and the key's labels
   *  (A1, A2… by patch, in `keyPieces` order). */
  fpp?: FppSource;
  /** Templates made already (edge cutting templates, spec 055). */
  items?: (PlacedPiece & { w: number; h: number })[];
}): Sheet[] {
  const out: Sheet[] = [];
  const [aw, ah] = area.value;
  const gap = units.value === 'in' ? 0.25 : 0.6;
  const prefix = src.prefix ?? '';
  const items =
    src.items ??
    (src.fpp
      ? sectionItems(src.fpp.sections, prefix, src.fpp.count)
      : templateItems(src.pieces, prefix, src.letters, src.days, src.withSeam));
  // Key: the block with each patch's letter, about a quarter of the page wide.
  const keyScale = src.bigKey
    ? Math.min(aw, ah * 0.8) / Math.max(...src.size)
    : Math.min(aw, ah) / 4 / Math.max(...src.size);
  // A note under the key, as wide as the key or about 30 characters, whichever is wider.
  const noteW = src.keyNote
    ? Math.min(aw, Math.max(src.size[0] * keyScale, font.value * 0.7 * 0.52 * 30))
    : 0;
  const note = src.keyNote ? wrapText(src.keyNote, noteW, font.value * 0.7) : [];
  const keyItem = {
    key: 'key',
    letter: '',
    cut: [],
    sew: [],
    center: [0, 0] as Pt,
    room: 0,
    grain: [1, 0] as Pt,
    grainLength: 0,
    note: '',
    size: '',
    marks: [],
    fabrics: [],
    x: 0,
    y: 0,
    w: noteW ? Math.max(noteW, src.size[0] * keyScale) : src.size[0] * keyScale,
    h:
      src.size[1] * keyScale +
      font.value * (fabricLegend.value ? 2.7 : 1.5) +
      note.length * font.value * 0.9,
    keyBlock: {
      ...(note.length ? { note } : {}),
      height: src.size[1] * keyScale,
      paths: src.keyPieces.map((p) => d(p.poly.map(([x, y]): Pt => [x * keyScale, y * keyScale]))),
      labels: keyLabels(src.keyPieces, prefix).map((l, i) => ({
        ...l,
        ...(src.fpp ? { text: `${prefix}${src.fpp.keyNames[i] ?? ''}` } : {}),
        x: l.x * keyScale,
        y: l.y * keyScale,
      })),
    },
  };
  const all: (PlacedPiece & { h: number; keyBlock?: KeyBlock })[] = src.noKey
    ? items
    : [keyItem, ...items];
  // Room under each template for its caption and wrapped fabric pills.
  const f = font.value;
  const pillRows = (it: PlacedPiece) =>
    prefs.value.labels.color || !it.fabrics.length
      ? 0
      : Math.max(
          ...wrapPills(
            it.fabrics.map((p) => pillWidth(p.pill ?? '', f)),
            it.w,
            f * 0.3,
          ).map((p) => p.row),
        );
  // As wide as the caption under it too (about 0.5 em a character at its size), so it stays on
  // the page.
  const captionW = (it: PlacedPiece) => {
    const l = lookFor(it).labels;
    const text = [
      l.letter ? '' : it.letter,
      l.size || !it.size ? '' : `Finished size ${splitApprox(it.size)[0]}`, // ruler fractions go under
      l.counts ? '' : it.note,
    ]
      .filter(Boolean)
      .join(' · ');
    return text.length * f * 0.85 * 0.5;
  };
  const boxes = all.map((it) => ({
    // The caption may widen a box up to the page, never shrink a template wider than it.
    w: it.keyBlock ? it.w : Math.max(it.w, Math.min(aw, captionW(it))),
    h: it.h + f * 4 + pillRows(it) * f * 1.5,
  }));
  // One per page: pack each on its own (still turned to fit, still tiled when too big).
  const { pages, oversize } = prefs.value.onePerPage
    ? boxes.reduce(
        (acc, box, i) => {
          const r = pack([box], aw, ah, gap, false);
          acc.pages.push(...r.pages.map((pg) => pg.map((pl) => ({ ...pl, index: i }))));
          if (r.oversize.length) acc.oversize.push(i);
          return acc;
        },
        { pages: [] as ReturnType<typeof pack>['pages'], oversize: [] as number[] },
      )
    : pack(boxes, aw, ah, gap, false, !!src.fpp); // FPP sections stay in letter order
  for (const page of pages) {
    out.push({
      kind: 'templates',
      heading: src.heading,
      items: page.map((pl) => {
        const it = all[pl.index]!;
        // Packing may stand a piece up: turn it 90° about its box.
        if (!pl.turned || it.keyBlock) return { ...it, x: pl.x, y: pl.y };
        const t = ([x, y]: Pt): Pt => [it.h - y, x];
        return {
          ...it,
          cut: it.cut.map(t),
          sew: it.sew.map(t),
          center: t(it.center),
          grain: [-it.grain[1], it.grain[0]] as Pt,
          marks: it.marks.map((m) => ({ p: t(m.p), n: [-m.n[1], m.n[0]] as Pt })),
          ...(it.inner ? { inner: it.inner.map(([a, b]) => [t(a), t(b)] as [Pt, Pt]) } : {}),
          ...(it.edge ? { edge: mapEdge(it.edge, t) } : {}),
          ...(it.parts
            ? {
                parts: it.parts.map((x) => ({
                  ...x,
                  p: t(x.p),
                  deg: x.deg + 90,
                  poly: x.poly.map(t),
                })),
              }
            : {}),
          x: pl.x,
          y: pl.y,
          w: it.h,
          h: it.w,
        };
      }),
    });
  }
  // Across sheets, with the alignment aids (spec 059), the group's together on one page grid.
  // Each named by its block's number and FPP section, else its letter and fabrics (unique in the
  // printout), for its saved place.
  if (oversize.length)
    out.push(
      ...posterGroup(
        oversize.map((i) => {
          const base = all[i]!;
          const key = base.sectionId ? `${prefix ? `${prefix}|` : ''}${base.sectionId}` : base.key;
          // The same template's key in its block's own printout (no block number).
          const own = base.sectionId ?? (key.startsWith(prefix) ? key.slice(prefix.length) : key);
          const bp = src.blockPlaces;
          const fb = bp && { off: bp.offsets?.[own], turn: bp.turns?.[own] };
          return { it: turnPiece(base, poster.turnOf(key, fb?.turn)), base, key, fb };
        }),
        src.heading,
      ),
    );
  return out;
}

/** One true-size corner guide per mitered strip width, packed on pages. */
function miterSheets(lines: CutLine[]): Sheet[] {
  const s = seam.value;
  const widths = [
    ...new Set(lines.filter((l) => l.cut.kind === 'miter').map((l) => l.cut.finished[1])),
  ].sort((a, b) => a - b);
  const [aw, ah] = area.value;
  // ponytail: a strip wider than the printable width gets no guide (the chart still says 45°).
  const guides = widths
    .flatMap((w) =>
      [false, true].map((right) => {
        const len = Math.min(aw, 2 * (w + 2 * s) + 2 * s);
        const a = miterA.value;
        const far = len + w + 4 * s;
        // The finished end, grown by the seam allowance like a template, cut off at `len`.
        const pts = offset(
          [
            [a, s],
            [far, s],
            [far, s + w],
            [a + w, s + w],
          ],
          s,
          prefs.value.trimPoints,
        ).map(([x, y]): Pt => [Math.min(x, len), y]);
        const i = pts.findIndex((p, k) => p[0] === len && pts[(k + 1) % pts.length]![0] === len);
        const open = [...pts.slice(i + 1), ...pts.slice(0, i + 1)];
        const edge = `M${open.map((p) => p.join(' ')).join('L')}`;
        return { x: 0, y: 0, w, cut: w + 2 * s, len, right, edge };
      }),
    )
    .filter((g) => g.cut <= aw);
  if (!guides.length) return [];
  const gap = units.value === 'in' ? 0.25 : 0.6;
  const { pages } = pack(
    guides.map((g) => ({ w: g.len, h: g.cut + font.value * 2.5 })),
    aw,
    ah,
    gap,
    false,
  );
  return pages.map((page) => ({
    kind: 'miter',
    heading: 'Mitered corner guide',
    guides: page.map((pl) => ({ ...guides[pl.index]!, x: pl.x, y: pl.y })),
  }));
}

const isBlockKind = computed(() => props.kind === 'block');
/** An FPP block printed on its own (spec 056): a title page like a quilt's, not the block page. */
const fppTitle = computed(() => {
  if (props.kind !== 'block') return false;
  const b = doc.value?.project.blocks.find((x) => x.id === props.id);
  return b?.kind === 'seam' && !!b.fpp;
});
const count = (quilt: Quilt, blockId: string) =>
  Object.values(quilt.layers[0].slots).filter((c) => c.block === blockId).length;

/** One block's page: picture (up to half the page), fabric for every placement, credits. */
function blockPage(
  block: Block,
  size: [number, number],
  one: Piece[],
  all: Piece[],
  n: number,
  quiltName: string | undefined,
  /** Its number in a quilt printout (template letters 1A, 1B… use it). */
  number?: number,
): Sheet {
  const [aw, ah] = area.value;
  const pieces = new Map<string, number>();
  for (const p of all) pieces.set(p.fill, (pieces.get(p.fill) ?? 0) + 1);
  const dd = doc.value!;
  return {
    kind: 'block',
    heading: number ? `Block ${number} · ${block.notecard.name}` : `Block: ${block.notecard.name}`,
    name: block.notecard.name,
    size: sizeLabel(...size),
    count: n,
    quilt: quiltName,
    polys: one.map((p) => ({ d: d(p.poly), css: shapeFill(p.fill) })),
    w: size[0],
    h: size[1],
    scale: Math.min(1, (aw * 0.45) / size[0], (ah * 0.5) / size[1]),
    ...needCols(all),
    pieces,
    byline: `By ${authorOf(block) ?? 'anonymous'} · ${licenseName(effectiveLicense(block, dd, blockLock(block)))}`,
    author: authorOf(block),
    basedOn: priorCredits(block),
    notes: block.notecard.notes,
    labels: prefs.value.keyOnBlockPage
      ? pageLabels(block, size, one, number ? String(number) : '')
      : [],
    ...(block.kind === 'seam' && block.fpp ? { fpp: true } : {}),
    fabrics: fabricItems.value.filter((f) => pieces.has(f.fill)),
  };
}
/** A block page's key: template letters; an FPP block's section letters, one per section
 *  (owner, 2026-12-18), as its section templates are named. */
function pageLabels(block: Block, size: [number, number], one: Piece[], prefix: string) {
  if (block.kind !== 'seam' || !block.fpp) return keyLabels(one, prefix);
  return sectionPieces(block, size, undefined).map((sec) => {
    const [R, G, B] = (
      fillInfo(sec.parts[0]?.fill ?? '').css.match(/\d+/g) ?? ['255', '255', '255']
    ).map(Number);
    const { p } = roomiest(sec.poly);
    return {
      x: p[0],
      y: p[1],
      text: `${prefix}${sec.letter}`,
      light: !prefs.value.outline && 0.299 * R! + 0.587 * G! + 0.114 * B! < 128,
    };
  });
}
/** Each author's credits social (their pick, else the first): you (Settings), the project's author, and library/pack authors. */
const firstSocial = computed(() => {
  const m = new Map<string, Social>();
  const add = (name: string | undefined, list: Social[] | undefined) => {
    const s = creditSocial(list);
    if (name && s && !m.has(name)) m.set(name, s);
  };
  add(app.settings.author, app.settings.socials);
  add(doc.value?.project.author, doc.value?.project.authorSocials);
  for (const v of library.views) add(v.doc.author?.name, v.doc.author?.socials);
  return m;
});
/** Credits: an author's first social — icon/handle for known sites, else the text (shortened). */
const AuthorSocial = defineComponent({
  props: { name: { type: String as PropType<string | undefined>, default: undefined } },
  setup: (p) => () => {
    const s = p.name ? firstSocial.value.get(p.name) : undefined;
    if (!s) return null;
    if (!isKnownSite(s.type)) {
      const t = s.handle.length > 48 ? `${s.handle.slice(0, 47)}…` : s.handle;
      return h('span', { class: 'social' }, `(${t})`);
    }
    return h('span', { class: 'social' }, [
      '(',
      h(QIcon, { name: socialIcon(s.type), size: '1em', class: 'social-icon' }),
      `/${s.handle})`,
    ]);
  },
});
const creditLine = (c: Credit) =>
  [
    `${c.name ?? 'Earlier work'} by ${c.author ?? 'anonymous'}`,
    c.license && licenseName(c.license),
    c.library,
  ]
    .filter(Boolean)
    .join(' · ');

// The browser prints at the chosen paper size with no margins of its own.
let pageStyle: HTMLStyleElement | null = null;
onMounted(() => {
  if (!props.printOnly) return;
  // Print-size (1024 px) images of connected libraries' fabrics, when online (spec 014).
  const packs = new Set(
    (doc.value?.project.palette.fabrics ?? []).flatMap((f) =>
      f.source && !f.source.derived ? [f.source.libraryId] : [],
    ),
  );
  if (packs.size && navigator.onLine)
    void library.fetchPackImages([...packs]).then((n) => n && retryMissing());
  pageStyle = document.createElement('style');
  document.head.append(pageStyle);
  watchEffect(() => {
    pageStyle!.textContent = `@page { size: ${paperMm.value[0]}mm ${paperMm.value[1]}mm; margin: 0; }`;
  });
});
onBeforeUnmount(() => pageStyle?.remove());
const print = () => window.print();

// Flowing pages (charts, tables, lists) are split into sheets at measured heights: a hidden copy of
// each is drawn at the printable width next to a ruler one printable height tall, so the browser's
// zoom doesn't matter. Until measured they show whole (and print as one long page).
/** On screen only: the Help topic behind a page (hidden when printing). */
const SHEET_HELP: Record<string, { topic: string; label: string }> = {
  rotary: { topic: 'math/seam-allowance', label: 'How cut sizes are worked out' },
  miter: { topic: 'math/borders', label: 'Mitered borders' },
  yardage: { topic: 'math/patches-from-yardage', label: 'Yardage, binding, and backing' },
};
const FLOW = new Set(['rotary', 'yardage', 'credits', 'block', 'steps']);
type Costs = Record<number, { key: string; cost: number }[]>;
const measuredHere = ref<Costs>({});
const costs = computed(() => props.measured ?? measuredHere.value);
const sheets = computed<Sheet[]>(() =>
  logical.value.flatMap((s, i) => {
    // The preview's tools to place templates are not pages: never printed.
    if (props.printOnly && isTool(s)) return [];
    const items = costs.value[i];
    if (!FLOW.has(s.kind) || !items?.length) return [s];
    return splitFlow(items).map((keys, j) => ({
      ...s,
      heading: j ? `${s.heading} (continued)` : s.heading,
      show: new Set(keys),
    }));
  }),
);
/** A preview tool (placing a template), not a page. */
const isTool = (s: Sheet) => s.kind === 'posterMap' && !!s.tool;
/** Pages only (no tools): how many, and each sheet's page number. */
const pageCount = computed(() => sheets.value.filter((s) => !isTool(s)).length);
const pageNo = computed(() => {
  let n = 0;
  return sheets.value.map((s) => (isTool(s) ? 0 : ++n));
});
const entries = computed(() => [
  ...sheets.value.map((s, i) => ({ s, i, measure: false })),
  ...(props.printOnly
    ? []
    : logical.value.flatMap((s, i) => (FLOW.has(s.kind) ? [{ s, i, measure: true }] : []))),
]);
/** Fabric pills beside the block picture when they fit its height (about 6.6 mm each). */
const pillsBeside = (s: Sheet) =>
  s.kind === 'block' && s.fabrics.length * 6.6 <= s.h * s.scale * mm.value;
/** Part of a split page: is this piece on it? */
const on = (s: Sheet, key: string) => !s.show || s.show.has(key);
const shortDate = (k: string) =>
  new Date(`${k}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
const stepDate = (k: string) =>
  new Date(`${k}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
/** "Cut Jan 14 · Assembled Jan 15" */
function doneNote(r: DayStep) {
  const m = r.made;
  return [
    m?.cut ? `Cut ${shortDate(m.cut)}` : '',
    m?.assembled ? `Assembled ${shortDate(m.assembled)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
function stepValue(x: DayStep['values'][number]) {
  const slot = doc.value?.project.quilts.find((q) => q.id === props.id)?.data?.slots[x.slot];
  if (!slot) return String(x.value);
  if (slot.kind === 'category')
    return slot.categories.find((c) => c.id === x.value)?.name ?? String(x.value);
  return `${slot.label}: ${x.value}${slot.unit ? ` ${slot.unit}` : ''}`;
}
const measureStyle = computed(() => ({ width: `${area.value[0]}${units.value}` }));
function measure() {
  const out: Costs = {};
  for (const el of root.value?.querySelectorAll<HTMLElement>('section.measure') ?? []) {
    const page = el.querySelector('.ruler')!.getBoundingClientRect().height;
    const parts = [...el.querySelectorAll<HTMLElement>('[data-m]')];
    const end = el.querySelector('.content')!.getBoundingClientRect().bottom;
    const tops = parts.map((p) => p.getBoundingClientRect().top);
    if (!page) continue;
    out[Number(el.dataset.i)] = parts.map((p, k) => ({
      key: p.dataset.m!,
      cost: ((tops[k + 1] ?? end) - tops[k]!) / page,
    }));
  }
  measuredHere.value = out;
}
watch([logical, area], () => void nextTick(measure), { flush: 'post' });
onMounted(() => {
  void nextTick(measure);
  void document.fonts?.ready.then(measure);
});

// On screen, sheets shrink to fit the space (CSS px are 96 per inch), or follow the zoom.
const editor = useEditorStore();
const root = ref<HTMLElement>();
const width = ref(0);
const observer = new ResizeObserver(([e]) => (width.value = e?.contentRect.width ?? 0));
onMounted(() => root.value && observer.observe(root.value));
onBeforeUnmount(() => observer.disconnect());
// The rail's Rotate tool shows while a page map is on screen (preview only).
const mapsShown = new Set<Element>();
const mapSeen = props.printOnly
  ? null
  : new IntersectionObserver((es) => {
      for (const e of es) {
        if (e.isIntersecting) mapsShown.add(e.target);
        else mapsShown.delete(e.target);
      }
      editor.posterInView = mapsShown.size > 0;
    });
watch(
  () => sheets.value.filter(isTool).length,
  async () => {
    if (!mapSeen) return;
    await nextTick();
    mapSeen.disconnect();
    mapsShown.clear();
    editor.posterInView = false;
    for (const el of root.value?.querySelectorAll('section.sheet.tool') ?? []) mapSeen.observe(el);
  },
  { immediate: true, flush: 'post' },
);
onBeforeUnmount(() => {
  if (!mapSeen) return;
  mapSeen.disconnect();
  editor.posterInView = false;
  editor.posterTool = 'move';
});
const fit = computed(() =>
  width.value ? Math.min(1, (width.value - 32) / ((paperMm.value[0]! * 96) / 25.4)) : 1,
);
const scale = computed(() => (props.printOnly ? 1 : editor.printScale));
if (!props.printOnly) {
  editor.printZoom = null;
  watchEffect(() => (editor.printFit = fit.value));
}

// Zooming keeps the point under the cursor / between the fingers (else the middle) in place.
let anchor: [number, number] | null = null;
watch(scale, async (s, old) => {
  const el = root.value;
  if (!el || props.printOnly) return;
  const r = el.getBoundingClientRect();
  const [ax, ay] = anchor ?? [r.width / 2, r.height / 2];
  anchor = null;
  const top = el.querySelector<HTMLElement>('.toolbar')?.offsetHeight ?? 0;
  const x = el.scrollLeft + ax;
  const y = el.scrollTop + ay - top;
  await nextTick();
  el.scrollLeft = (x * s) / old - ax;
  el.scrollTop = (y * s) / old - ay + top;
});
const at = (x: number, y: number): [number, number] => {
  const r = root.value!.getBoundingClientRect();
  return [x - r.left, y - r.top];
};
function onWheel(e: WheelEvent) {
  if (!e.ctrlKey) return;
  e.preventDefault();
  anchor = at(e.clientX, e.clientY);
  // Mouse wheels step by lines (Firefox) or ~100 px; trackpad pinches send small deltas.
  const dy = e.deltaMode ? e.deltaY * 33 : e.deltaY;
  editor.zoomPrint(Math.exp(-Math.max(-100, Math.min(100, dy)) * 0.002));
}
// Two fingers pinch; one finger scrolls as usual.
let pinch: { d: number; s: number } | null = null;
const spread = (t: TouchList) =>
  Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
function onTouch(e: TouchEvent) {
  if (e.touches.length !== 2) return void (pinch = null);
  e.preventDefault();
  const d = spread(e.touches);
  if (!pinch || e.type === 'touchstart') pinch = { d, s: editor.printScale };
  anchor = at(
    (e.touches[0]!.clientX + e.touches[1]!.clientX) / 2,
    (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2,
  );
  editor.zoomPrint((pinch.s * d) / pinch.d / editor.printScale);
}
const events = ['touchstart', 'touchmove', 'touchend'] as const;
onMounted(() => {
  if (props.printOnly) return;
  root.value?.addEventListener('wheel', onWheel, { passive: false });
  for (const t of events) root.value?.addEventListener(t, onTouch, { passive: false });
});
</script>

<style scoped>
.approx {
  font-size: 0.85em;
  color: #555;
}
/* Sheets never push on the panels around the preview; it scrolls instead. */
.print-preview {
  min-width: 0;
}
.toolbar {
  position: sticky;
  top: 0;
  left: 0;
  z-index: 1;
  background: #fff;
  border-bottom: 1px solid rgba(128, 128, 128, 0.25);
}
:global(.body--dark .toolbar) {
  background: #1d1d1d;
}
.sheets {
  background: #9e9e9e;
  padding: 16px;
  display: flex;
  flex-direction: column;
  /* Zoomed-in sheets scroll the preview sideways (plain `center` would cut off their left side). */
  align-items: safe center;
  min-width: fit-content;
  gap: 16px;
}
.sheet {
  background: #fff;
  color: #000;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  font-size: 10pt;
}
.sheet header {
  height: 12mm;
  border-bottom: 0.3mm solid #000;
  margin-bottom: 2mm;
}
.content {
  flex: 1;
  position: relative;
}
.sheet.measure {
  position: fixed;
  left: -10000px;
  top: 0;
  visibility: hidden;
  box-shadow: none;
}
.measure .content {
  flex: none;
}
.sheet footer {
  height: 6mm;
  border-top: 0.3mm solid #000;
  padding-top: 2mm;
  font-size: 8pt;
}
.notes {
  white-space: pre-wrap;
  text-align: left;
}
/* Outlines are centred on the shape's edge: let the outer half show instead of clipping it. */
.bleed {
  overflow: visible;
}
.pill {
  border: 0.2mm solid #666;
  border-radius: 999px;
  padding: 0.3mm 2mm;
  white-space: nowrap;
}
.social {
  white-space: nowrap;
  opacity: 0.8;
}
.social-icon {
  vertical-align: -0.12em;
}
.byline {
  font-size: 9pt;
}
.pic-title {
  margin: 0;
  font-size: 2em;
  line-height: 1.2;
  font-weight: 600;
}
.pic-author {
  margin: 0;
  font-size: 1.4em;
  line-height: 1.25;
  font-weight: 400;
}
.pic-caption {
  text-align: center;
}
/* The picture page checks the printer's scale once for the whole printout: at the bottom right of
   the page, out of the way of the picture and its centered text. */
.scale-box {
  position: absolute;
  right: 0;
  bottom: 0;
  text-align: right;
}
.scale-square {
  border: 0.3mm solid #000;
  box-sizing: border-box;
}
.scale-label {
  font-size: 7pt;
}
table {
  border-collapse: collapse;
  width: 100%;
  font-size: 9pt;
}
th,
td {
  border: 0.2mm solid #888;
  padding: 1mm 2mm;
  text-align: left;
  vertical-align: top;
}
.chip {
  display: inline-block;
  width: 4mm;
  height: 4mm;
  border: 0.2mm solid #000;
  vertical-align: middle;
  /* Print the color or photo even when the browser leaves out backgrounds. */
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}
/* Yardage: colors and photos 10 mm, beside the name, which starts at the top of the row like the
   amounts. */
.chip.yardage {
  float: left;
  width: 10mm;
  height: 10mm;
  margin-right: 2mm;
}
.warn {
  color: #b00020;
  font-size: 0.8em;
}
.avoid-break {
  break-inside: avoid;
}

@media print {
  .sheets {
    background: none;
    padding: 0;
    gap: 0;
  }
  .sheet {
    box-shadow: none;
    break-after: page;
  }
  .sheet:not(.flow) {
    height: v-bind('`${paperMm[1]}mm`');
    overflow: hidden;
  }
}
</style>

<style>
/* Only the print copy prints; the app (and the on-screen preview) don't. */
.print-root {
  display: none;
}
@media print {
  #q-app {
    display: none !important;
  }
  .print-root {
    display: block;
  }
  body {
    background: #fff !important;
  }
}
.pattern-defs {
  position: absolute;
  width: 0;
  height: 0;
}
.poster-map {
  touch-action: none;
  /* Dragging templates mustn't select their letters or the page numbers. */
  user-select: none;
  -webkit-user-select: none;
  max-width: 100%;
}
.poster-map.grab {
  cursor: grab;
}
/* Pages added past the frame mid-drag still show. */
.poster-map {
  overflow: visible;
}
/* Templates placed over each other: the map turns orange. */
.poster-map.clash {
  outline: 3px solid #fb8c00;
  background: rgba(251, 140, 0, 0.12);
}
/* A preview tool between pages (placing a template): a plain panel, not a page. */
.sheet.tool {
  background: rgba(255, 255, 255, 0.85);
  box-shadow: none;
  border: 1px dashed #999;
  border-radius: 8px;
  padding: 8px 12px;
  width: auto;
  max-width: 100%;
}
</style>
