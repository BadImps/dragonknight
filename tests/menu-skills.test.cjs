'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function read(rel) {
  return fs.readFileSync(__dirname + '/../' + rel, 'utf8');
}

function makeEl(tag = 'div') {
  const classes = new Set();
  const children = [];
  const attrs = {};
  let _innerHTML = '';
  return {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    hidden: false,
    disabled: false,
    open: false,
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
      contains: c => classes.has(c),
    },
    set innerHTML(v) {
      _innerHTML = String(v);
      if (/<span\b/i.test(_innerHTML) && !children.some(c => c.tagName === 'SPAN')) {
        children.push(makeEl('span'));
      }
    },
    get innerHTML() { return _innerHTML; },
    children,
    append(...nodes) { children.push(...nodes); },
    prepend(...nodes) { children.unshift(...nodes); },
    replaceChildren(...nodes) { children.length = 0; children.push(...nodes); },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    showModal() { this.open = true; },
    close() { this.open = false; },
    querySelector(sel) { return findAll(this, sel)[0] || null; },
    querySelectorAll(sel) { return findAll(this, sel); },
    onclick: null,
  };
}

function findAll(node, sel) {
  const out = [];
  const match = n => {
    if (sel.startsWith('#')) return n.id === sel.slice(1);
    if (sel.startsWith('.')) return n.className.split(/\s+/).includes(sel.slice(1)) || n.classList?.contains(sel.slice(1));
    return n.tagName?.toLowerCase() === sel.toLowerCase();
  };
  for (const ch of node.children || []) {
    if (match(ch)) out.push(ch);
    out.push(...findAll(ch, sel));
  }
  return out;
}

test('Skill Tree button uses a valid LobbyIcons glyph and exposes a point badge', () => {
  const ctx = vm.createContext({ window: {} });
  vm.runInContext(read('3d/ui/lobby-assets/icons.js'), ctx);
  assert.ok(ctx.window.LobbyIcons.sparkles, 'sparkles icon must exist');
  ctx.LobbyIcons = ctx.window.LobbyIcons;
  vm.runInContext(read('3d/ui/lobby-home.js'), ctx);
  const html = ctx.window.LobbyHome.markup(false);
  assert.match(html, /id="btn-skills"/);
  assert.doesNotMatch(html, /btn-skills[^>]*>[\s\S]*undefined/, 'btn-skills must not render undefined icon text');
  assert.match(html, /class="new skills-new"/);
});

test('opening Skills & Attributes from the main menu works without Lodge and persists spent points', () => {
  const store = new Map();
  const byId = new Map();
  const makeId = id => {
    if (!byId.has(id)) {
      const el = makeEl(id === 'dialog' ? 'dialog' : 'div');
      el.id = id;
      byId.set(id, el);
    }
    return byId.get(id);
  };
  const dialog = makeEl('dialog');
  const body = makeEl('div');
  body.className = 'home-body';
  dialog.append(makeId('home-heading'), makeId('home-close'), body);
  const skDot = makeEl('span'); skDot.className = 'new skills-new';
  const armDot = makeEl('span'); armDot.className = 'new armory-new';
  const qDot = makeEl('span'); qDot.className = 'new';
  const home = makeEl('div');
  home.className = 'lobby-home';
  const btnSkills = makeId('btn-skills');
  btnSkills.append(skDot);
  const btnArmory = makeId('btn-armory');
  btnArmory.append(armDot);
  const btnQuests = makeId('btn-quests');
  btnQuests.append(qDot);
  const profile = makeId('home-profile');
  home.append(
    dialog, profile, btnSkills, btnArmory, btnQuests,
    makeId('btn-new'), makeId('btn-coop'), makeId('btn-guild'),
    makeId('btn-options'), makeId('home-battlefield'), makeId('home-rewards'),
    makeId('home-gems'), makeId('home-status'), makeId('home-inspect'),
    makeId('home-portrait'), makeId('home-name'), makeId('home-level'),
    makeId('home-rank'), makeId('home-progress'), makeId('home-xp'),
    makeId('home-coins'), makeId('home-shards'), makeId('home-map'),
    makeId('home-mission'),
  );
  home.querySelector = sel => {
    if (sel === 'dialog') return dialog;
    if (sel === '.home-body') return body;
    if (sel === '.new') return qDot;
    if (sel === '.skills-new') return skDot;
    if (sel === '.armory-new') return armDot;
    if (sel.startsWith('#')) return byId.get(sel.slice(1)) || null;
    return findAll(home, sel)[0] || null;
  };
  const container = { querySelector: sel => sel === '.lobby-home' ? home : null };

  const ctx = vm.createContext({
    structuredClone,
    console,
    performance: { now: () => 0 },
    localStorage: {
      getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    document: {
      createElement: t => makeEl(t),
      querySelectorAll: () => [],
      addEventListener() {},
      removeEventListener() {},
    },
    Intl,
    LobbyStage: {
      classes: { classic: 'Paladin' },
      hours: {},
      weather: [],
      create: () => ({ state: {}, update() {}, setVisible() {}, atmosphere() {}, dispose() {}, emote() {} }),
    },
    GameMaps: { MAPS: [{ id: 'highland', name: 'Highland Q' }] },
    GamePreferences: { read: () => ({ difficulty: 'Normal' }) },
    QuestBook: { ready: () => [] },
    window: null,
  });
  ctx.window = ctx;
  for (const f of ['progression', 'warband', 'equipment', 'chronicle', 'ui/lobby-assets/icons', 'ui/lobby-home']) {
    vm.runInContext(read('3d/' + f + '.js'), ctx);
  }
  assert.equal(typeof ctx.Lodge, 'undefined', 'test intentionally runs without Lodge');

  // Give hero enough XP to reach Level 6 (5 attribute pts + 1 skill pt).
  let xp = 0, need = 40;
  for (let i = 0; i < 5; i++) { xp += need; need = Math.floor(need * 1.35) + 15; }
  const hero = { id: 'h1', name: 'Aeloria', loadout: 'classic', xp, bag: [] };
  ctx.Warband.save(hero);
  ctx.Warband.select('h1');
  assert.equal(ctx.Warband.rank(hero.xp).level, 6);

  let refreshed = 0;
  const api = ctx.LobbyHome.mount(container, {}, {
    refresh() {
      refreshed++;
      api.update([{ ...ctx.Warband.selected(), self: true }], 'highland');
    },
    party() {}, map() {}, town() {},
  });
  api.update([{ ...hero, self: true }], 'highland');
  assert.equal(skDot.hidden, false);
  assert.equal(skDot.textContent, '6');
  assert.equal(profile.classList.contains('has-points'), true);

  // Trigger #btn-skills click handler from the main menu!
  btnSkills.onclick();
  assert.equal(dialog.open, true);
  assert.match(makeId('home-heading').textContent, /Skills & Attributes/);

  const strBtn = findAll(body, 'button').find(b => b.dataset.stat === 'strength');
  assert.ok(strBtn && !strBtn.disabled, 'strength button should be enabled');
  strBtn.onclick();
  assert.equal(ctx.Warband.selected().attributes.strength, 1);
  assert.equal(skDot.textContent, '5');
  assert.ok(refreshed >= 1);

  const classBtn = findAll(body, 'button').find(b => b.dataset.talent === 'class');
  assert.ok(classBtn && !classBtn.disabled, 'class skill branch should be enabled');
  classBtn.onclick();
  assert.equal(ctx.Warband.selected().talents.class, 1);
  assert.equal(skDot.textContent, '4');
});
