'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function makeEl(tag = 'div') {
  const classes = new Set();
  const children = [];
  const listeners = new Map();
  const attrs = {};
  const el = {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    innerHTML: '',
    value: '',
    hidden: false,
    disabled: false,
    dataset: {},
    style: {},
    children,
    classList: {
      add: c => String(c).split(/\s+/).filter(Boolean).forEach(x => classes.add(x)),
      remove: c => String(c).split(/\s+/).filter(Boolean).forEach(x => classes.delete(x)),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
      contains: c => classes.has(c),
    },
    append(...nodes) { children.push(...nodes); nodes.forEach(n => { if (n && typeof n === 'object') n.parentNode = el; }); },
    replaceChildren(...nodes) { children.length = 0; el.append(...nodes); },
    remove() { if (el.parentNode?.children) { const i = el.parentNode.children.indexOf(el); if (i >= 0) el.parentNode.children.splice(i, 1); } },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
    dispatch(type, ev = {}) { for (const fn of listeners.get(type) || []) fn({ target: el, currentTarget: el, preventDefault() {}, ...ev }); },
    closest(sel) {
      if (sel === 'dialog') return el._dialog || (el.parentNode?.closest ? el.parentNode.closest(sel) : null);
      return null;
    },
    querySelector(sel) {
      const found = findAll(el, sel)[0];
      if (found) return found;
      if (sel === '#armSearch' || sel === '#armFilter') return makeEl(sel === '#armSearch' ? 'input' : 'select');
      if (sel === '.arm-bulk-count') return makeEl('span');
      return null;
    },
    querySelectorAll(sel) { return findAll(el, sel); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 48, height: 48, right: 48, bottom: 48 }),
    focus() {},
  };
  return el;
}

function findAll(node, sel) {
  const out = [];
  const match = n => {
    if (!n || !n.tagName) return false;
    if (sel.startsWith('#')) return n.id === sel.slice(1);
    if (sel.startsWith('.')) {
      const cls = sel.slice(1);
      return String(n.className || '').split(/\s+/).includes(cls) || n.classList?.contains(cls);
    }
    if (sel === '[data-slot]') return n.dataset?.slot !== undefined;
    if (sel === '[data-held]') return n.dataset?.held !== undefined;
    return n.tagName.toLowerCase() === sel.toLowerCase();
  };
  for (const ch of node.children || []) {
    if (match(ch)) out.push(ch);
    out.push(...findAll(ch, sel));
  }
  return out;
}

test('selecting an unseen item in Armory decrements unseenGear, clears its dot, and calls onSeen live', () => {
  const saved = [];
  const seenEvents = [];
  const dialog = makeEl('dialog');
  const body = makeEl('div');
  body._dialog = dialog;
  dialog.append(body);
  const stage = makeEl('div');
  stage.id = 'modelStage';
  const stageHome = makeEl('div');
  stageHome.append(stage);

  const ctx = vm.createContext({
    console,
    innerWidth: 800,
    innerHeight: 600,
    setTimeout: () => 0,
    clearTimeout() {},
    document: {
      createElement: t => {
        const el = makeEl(t);
        if (t === 'input') el.id = 'armSearch';
        return el;
      },
      getElementById: id => (id === 'modelStage' ? stage : null),
      addEventListener() {},
      removeEventListener() {},
    },
    window: null,
    navigator: {},
    Warband: { save: h => { saved.push(h.unseenGear); return true; }, rank: () => ({ level: 1, xp: 0, xpNext: 40 }) },
    GameProgress: { read: () => ({ coins: 500 }), save: () => true },
    CharacterPreview: { select() {}, setPaused() {}, mount() {}, model: null },
    RelicArt: Object.assign(() => makeEl('span'), { describe() {} }),
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(__dirname + '/../3d/equipment.js', 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../3d/armory.js', 'utf8'), ctx);

  const hero = {
    id: 'h1',
    name: 'Aeloria',
    loadout: 'classic',
    xp: 0,
    unseenGear: 2,
    bag: [
      { slot: 0, tier: 2, element: 0, worn: true },
      { slot: 0, tier: 4, element: 0, worn: false },
      { slot: 0, tier: 1, element: 0, worn: false },
      { slot: 1, tier: 2, element: 1, worn: false },
    ],
  };

  ctx.window.Armory.mount(body, hero, { className: 'Paladin', model: 'Knight.glb' }, {
    onChange() {},
    onSeen(count) { seenEvents.push(count); },
  });

  const grid = findAll(body, '.arm-grid')[0];
  const items = findAll(grid, '.arm-tile');
  assert.deepEqual(items.map(t => t.item), [hero.bag[3], hero.bag[1], hero.bag[2]],
    'newest upgrades first, then downgrades, without changing the saved order');
  assert.deepEqual(items.map(t => findAll(t, '.arm-up').length), [1, 1, 0]);

  const dotsBefore = findAll(body, '.arm-new-dot');
  assert.equal(dotsBefore.length, 2, 'two unseen items should show dots');

  const tilesWithDots = findAll(body, '.arm-tile').filter(t => findAll(t, '.arm-new-dot').length > 0);
  assert.equal(tilesWithDots.length, 2);

  // Select the first unseen item -> badge figure should decrement to 1 immediately.
  tilesWithDots[0].dispatch('click');
  assert.equal(hero.unseenGear, 1);
  assert.deepEqual(seenEvents, [1]);
  assert.equal(saved.at(-1), 1);

  // Select the second unseen item -> badge figure should decrement to 0 immediately.
  tilesWithDots[1].dispatch('click');
  assert.equal(hero.unseenGear, 0);
  assert.deepEqual(seenEvents, [1, 0]);
  assert.equal(saved.at(-1), 0);
});
