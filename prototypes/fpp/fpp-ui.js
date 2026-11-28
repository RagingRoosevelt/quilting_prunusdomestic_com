// Page scaffolding shared by the FPP prototypes (window.FPPUI): the block picker, view and
// numbering toggles, the sections report, and Undo. Not app code.
(function () {
  'use strict';
  const F = window.FPP;
  const $ = (sel, root = document) => root.querySelector(sel);
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k === 'class') e.className = v;
      else e.setAttribute(k, v);
    }
    for (const k of kids) e.append(k);
    return e;
  };

  /**
   * Set up a page: side panel (picker, toggles, page controls, report, questions) and the stage.
   * o: { controls(panel) → void, onBlock(block), render(), questions: string[] }.
   * Returns { state, svg, rerender, statusEl, undo: { push, pop } }.
   */
  function page(o) {
    const state = { block: F.BLOCKS[0], fabric: false, numbering: 'section' };
    const side = $('.side');
    // Every page links back to the design page.
    $('header.proto')?.insertBefore(h('a', { href: 'g-design.html' }, '✎ Your design'), $('header.proto h1')?.nextSibling ?? null);
    const svg = $('.stage svg');

    side.append(h('h2', {}, 'Block'));
    const tiles = h('div', { class: 'tiles' });
    F.BLOCKS.forEach((b) => {
      const t = h('div', { class: 'tile', title: b.name });
      t.append(F.thumb(b), h('span', {}, b.name));
      t.addEventListener('click', () => {
        state.block = b;
        [...tiles.children].forEach((c) => c.classList.toggle('on', c === t));
        undoStack.length = 0;
        o.onBlock?.(b);
        rerender();
      });
      tiles.append(t);
    });
    tiles.children[0].classList.add('on');
    side.append(tiles);

    const toggle = (label, a, b, key, va, vb) => {
      const ba = h('button', { 'aria-pressed': 'true' }, a);
      const bb = h('button', { 'aria-pressed': 'false' }, b);
      const set = (v) => {
        state[key] = v;
        ba.setAttribute('aria-pressed', String(v === va));
        bb.setAttribute('aria-pressed', String(v === vb));
        rerender();
      };
      ba.onclick = () => set(va);
      bb.onclick = () => set(vb);
      return h('div', {}, h('div', { class: 'hint' }, label), h('div', { class: 'row' }, ba, bb));
    };
    side.append(
      toggle('Show', 'Sections', 'Fabric', 'fabric', false, true),
      toggle('Numbers', 'Per section (A1, B1)', 'Through the block (1 … N)', 'numbering', 'section', 'block'),
    );

    const controls = h('div', { class: 'controls' });
    side.append(controls);
    o.controls?.(controls);

    const statusEl = h('div', { class: 'status' });
    side.append(h('h2', {}, 'Sewing'), statusEl);

    if (o.questions?.length) {
      const q = h('div', { class: 'questions' }, h('h2', {}, 'Questions this raises'));
      const ul = h('ul', { class: 'hint' });
      o.questions.forEach((t) => ul.append(h('li', {}, t)));
      q.append(ul);
      side.append(q);
    }

    const undoStack = [];
    const undo = {
      push: (s) => undoStack.push(JSON.stringify(s)),
      pop: () => (undoStack.length ? JSON.parse(undoStack.pop()) : null),
      size: () => undoStack.length,
    };

    function rerender() {
      o.render();
    }
    o.onBlock?.(state.block);
    return { state, svg, rerender, statusEl, undo, h };
  }

  /**
   * Fill the status panel for these sections (each in sewing order) and return what to draw:
   * { sectionOf, labels, bad }.
   */
  function show(ui, sections, opts = {}) {
    const { state, statusEl, h: el } = ui;
    const block = state.block;
    const used = sections.filter((s) => s.length);
    const rep = F.report(block, used);
    const idxOf = new Map();
    sections.forEach((s, i) => s.forEach((id) => idxOf.set(id, i)));
    const bad = new Set();
    const unsewn = new Set();
    statusEl.innerHTML = '';
    statusEl.className = 'status';
    const list = el('div');
    sections.forEach((s, i) => {
      if (!s.length) return;
      const ix = F.index(block);
      const chk = F.checkOrder(ix, s);
      const wrong = chk.steps.find((x) => !x.ok);
      const none = wrong && !F.findOrder(ix, s);
      if (wrong && !none) bad.add(wrong.id);
      if (none) unsewn.add(i);
      const line = el('div', {}, el('b', { style: `color:${F.SECTION_INKS[i % 8]}` }, F.LETTERS[i]), ` ${s.length} piece${s.length > 1 ? 's' : ''}: `);
      line.append(
        !wrong ? '✓ sews in order.'
          : none ? el('span', { class: 'warn' }, 'can’t be sewn in any order; it needs splitting.')
          : el('span', { class: 'warn' }, `piece ${s.indexOf(wrong.id) + 1} ${wrong.why}.`),
      );
      list.append(line);
    });
    const loose = block.patches.filter((p) => !idxOf.has(p.id)).length;
    statusEl.append(list);
    if (loose) statusEl.append(el('div', { class: 'hint' }, `${loose} patch${loose > 1 ? 'es' : ''} not in a section yet.`));
    if (used.length && !bad.size && !unsewn.size) {
      if (rep.tree === null) statusEl.append(el('div', { class: 'warn' }, 'These sections can’t be joined with straight seams.'));
      else statusEl.append(el('div', {}, F.joinText(rep.tree)));
    }
    if (!loose && used.length && !bad.size && rep.tree !== null) statusEl.classList.add('ok');
    else if (bad.size || unsewn.size || (used.length && !loose && rep.tree === null)) statusEl.classList.add('bad');
    if (opts.extra) statusEl.append(el('div', { class: 'note' }, opts.extra));

    // Numbering: per section, or through the block in join order (sections not joined yet go last).
    const order = rep.tree !== null && !bad.size ? F.leaves(rep.tree).map((k) => sections.indexOf(used[k])) : sections.map((_, i) => i);
    const labels = new Map();
    let n = 0;
    // A part with no sewing order shows only its letter.
    order.forEach((si) => sections[si].forEach((id, k) => labels.set(id, unsewn.has(si) ? F.LETTERS[si] : state.numbering === 'block' ? String(++n) : `${F.LETTERS[si]}${k + 1}`)));
    return { sectionOf: idxOf, labels, bad };
  }

  /** Taps on patches: calls fn(id). */
  function onPatch(svg, fn) {
    svg.addEventListener('click', (e) => {
      const id = e.target?.getAttribute?.('data-id');
      if (id) fn(id, e);
    });
  }

  window.FPPUI = { page, show, onPatch, h };
})();
