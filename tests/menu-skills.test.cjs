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

  btnSkills.onclick();
  assert.equal(dialog.open,true);
  const pick=id=>findAll(body,'button').find(b=>b.dataset.chooseSpec===id).onclick();
  ctx.GameProgress.save(ctx.GameProgress.addCoins(ctx.GameProgress.read(),1000));
  pick('paladin');
  assert.equal(ctx.Warband.selected().spec,undefined);
  assert.equal(ctx.GameProgress.read().coins,1000);
  for(let i=6;i<10;i++){xp+=need;need=Math.floor(need*1.35)+15;}
  ctx.Warband.save({...hero,xp});
  assert.equal(ctx.Warband.rank(xp).level,10);
  btnSkills.onclick();
  assert.equal(findAll(body,'button').filter(b=>b.dataset.chooseSpec).length,2);
  assert.match(makeId('home-heading').textContent, /Choose Knight Specialization/);
  assert.equal(findAll(body, 'button').filter(b => b.dataset.classTab).length, 0, 'must not show other class tabs');
  const chooseCards = findAll(body, 'button').filter(b => b.dataset.chooseSpec);
  assert.deepEqual(chooseCards.map(c => c.dataset.chooseSpec), ['paladin', 'darkknight']);

  chooseCards.find(c=>c.dataset.chooseSpec==='paladin').onclick();
  findAll(dialog,'button').find(b=>b.dataset.confirmSpec==='paladin').onclick();
  assert.equal(ctx.GameProgress.read().coins,0);
  assert.equal(ctx.Warband.selected().spec, 'paladin');
  assert.match(makeId('home-heading').textContent, /Paladin · Talent Tree/);

  // Closing and reopening #btn-skills automatically opens Paladin directly (skips picker).
  dialog.close();
  btnSkills.onclick();
  assert.match(makeId('home-heading').textContent, /Paladin · Talent Tree/);

  // Circular Talent Wheel renders on Page 1 with 10 radial nodes + SVG spokes.
  const wheelEl = findAll(body, '.talent-wheel')[0];
  assert.ok(wheelEl, 'renders .talent-wheel container');
  const wheelSvgWrap = findAll(body, '.wheel-svg-wrap')[0];
  assert.ok(wheelSvgWrap && wheelSvgWrap.innerHTML.includes('<svg'), 'renders wheel SVG spokes');
  assert.equal(wheelSvgWrap.innerHTML.match(/<line /g)?.length, 9, 'three spokes and six milestone branches');
  const wheelNodes = findAll(body, 'button').filter(b => b.dataset.wheelNode);
  assert.equal(wheelNodes.length, 10, 'wheel renders 1 center + 3 inner + 6 outer = 10 nodes');

  // Switch across all 3 zero-scroll pages (Talent Wheel, Attributes, Build & Set) and verify visibility toggles.
  const wheelPage = findAll(body, '.skills-page-wheel')[0];
  const attrsPage = findAll(body, '.skills-page-attrs')[0];
  const buildPage = findAll(body, '.skills-page-build')[0];
  assert.equal(wheelPage.hidden, false);
  assert.equal(attrsPage.hidden, true);
  assert.equal(buildPage.hidden, true);
  const pageTabs = findAll(body, 'button').filter(b => b.dataset.skillsPage);
  assert.deepEqual(pageTabs.map(p => p.dataset.skillsPage), ['wheel', 'build']);
  pageTabs.find(p => p.dataset.skillsPage === 'build').onclick();
  assert.equal(wheelPage.hidden, true);
  assert.equal(attrsPage.hidden, true);
  assert.equal(buildPage.hidden, false);
  findAll(buildPage,'button').find(p=>p.textContent==='Attributes').onclick();
  assert.equal(wheelPage.hidden, true);
  assert.equal(attrsPage.hidden, false);
  assert.equal(buildPage.hidden, true);

  const strBtn = findAll(body, 'button').find(b => b.dataset.stat === 'strength');
  assert.ok(strBtn && !strBtn.disabled, 'strength button should be enabled');
  strBtn.onclick();
  assert.equal(ctx.Warband.selected().attributes.strength, 1);
  assert.equal(skDot.textContent, '10');
  assert.ok(refreshed >= 1);

  // Switch back to Talent Wheel page and train class talent directly from the wheel.
  const pageTabsAfter = findAll(body, 'button').filter(b => b.dataset.skillsPage);
  pageTabsAfter.find(p => p.dataset.skillsPage === 'wheel').onclick();
  assert.equal(findAll(body, '.skills-page-wheel')[0].hidden, false);

  const classBtn = findAll(body, 'button').find(b => b.dataset.talent === 'class');
  assert.ok(classBtn && !classBtn.disabled, 'class skill branch should be enabled');
  classBtn.onclick();
  assert.equal(ctx.Warband.selected().talents.class, 1);
  assert.equal(skDot.textContent, '9');

  // Verify top-left class/spec tile is removed on Talents page & Attributes page has no spec switcher.
  assert.equal(findAll(body, '.skills-hero-tag').length, 0, 'top-left class/spec tile should be removed');
  assert.equal(findAll(findAll(body, '.skills-page-attrs')[0], 'button').filter(b => b.dataset.specTab).length, 0, 'attributes page should not allow switching specialization');

  // Switching requires 10,000 gold and 100 shards.
  const specTabs = findAll(findAll(body, '.skills-page-wheel')[0], 'button').filter(b => b.dataset.specTab);
  assert.deepEqual(specTabs.map(s => s.dataset.specTab), ['paladin', 'darkknight']);
  specTabs.find(s => s.dataset.specTab === 'darkknight').onclick();
  assert.equal(ctx.Warband.selected().spec, 'paladin');

  // Grant 1,000 gold: clicking switch opens confirmation popup; Cancel keeps Paladin, Confirm deducts & switches.
  ctx.GameProgress.save(ctx.GameProgress.addCoins(ctx.GameProgress.read(), 10000));
  const richHero = ctx.Warband.selected();
  richHero.shards = 120;
  ctx.Warband.save(richHero);
  specTabs.find(s => s.dataset.specTab === 'darkknight').onclick();
  assert.equal(ctx.Warband.selected().spec, 'paladin', 'spec must not switch until popup is confirmed');
  const cancelBtn = findAll(dialog, 'button').find(b => b.dataset.cancelSpec === 'darkknight');
  assert.ok(cancelBtn, 'confirmation popup should render a Cancel button');
  cancelBtn.onclick();
  assert.equal(ctx.GameProgress.read().coins, 10000, 'cancelling must not spend gold');
  assert.equal(ctx.Warband.selected().shards, 120, 'cancelling must not spend shards');

  specTabs.find(s => s.dataset.specTab === 'darkknight').onclick();
  const confirmBtn = findAll(dialog, 'button').find(b => b.dataset.confirmSpec === 'darkknight');
  assert.ok(confirmBtn, 'confirmation popup should render a Confirm button');
  confirmBtn.onclick();
  assert.equal(ctx.Warband.selected().spec, 'darkknight');
  assert.equal(ctx.GameProgress.read().coins, 0, 'switch deducts 10,000 gold');
  assert.equal(ctx.Warband.selected().shards, 20, 'switch deducts 100 shards');
  assert.equal(ctx.Warband.selected().specTalents.paladin.class, 1);
  assert.match(makeId('home-heading').textContent, /Dark Knight · Talent Tree/);
  const dkTalentBtn = findAll(findAll(body, '.skills-page-wheel')[0], 'button').find(b => b.dataset.talent === 'class');
  assert.ok(dkTalentBtn.innerHTML.includes('Soul Siphon'), 'Dark Knight shows Soul Siphon talent');
  assert.equal(dkTalentBtn.disabled, false, 'Dark Knight gets its own 1 unspent skill point');

  dialog.close();
  btnSkills.onclick();
  assert.match(makeId('home-heading').textContent, /Dark Knight · Talent Tree/, 'reopening opens last chosen spec directly');

  // Switching to a Mage hero shows ONLY Mage specializations (no Knight/Reaver/Rogue/Archer tabs).
  const mage = { id: 'h2', name: 'Lyra', loadout: 'sentinel', xp, bag: [] };
  ctx.Warband.save(mage);
  ctx.Warband.select('h2');
  ctx.GameProgress.save(ctx.GameProgress.addCoins(ctx.GameProgress.read(),1000));
  btnSkills.onclick();
  assert.match(makeId('home-heading').textContent, /Choose Mage Specialization/);
  const mageChoices = findAll(body, 'button').filter(b => b.dataset.chooseSpec);
  assert.deepEqual(mageChoices.map(c => c.dataset.chooseSpec), ['archmage', 'pyromancer']);
  assert.equal(findAll(body, 'button').filter(b => b.dataset.classTab).length, 0);
  mageChoices.find(c => c.dataset.chooseSpec === 'pyromancer').onclick();
  findAll(dialog,'button').find(b=>b.dataset.confirmSpec==='pyromancer').onclick();
  assert.equal(ctx.Warband.selected().spec, 'pyromancer');
  assert.match(makeId('home-heading').textContent, /Pyromancer · Talent Tree/);
});
