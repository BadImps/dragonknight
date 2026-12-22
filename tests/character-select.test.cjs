const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, '../character-select.html');
function domain() {
  const html = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const code = html.match(/\/\* DOMAIN START \*\/([\s\S]*?)\/\* DOMAIN END \*\//)?.[1] || '';
  const context = {};
  vm.runInNewContext(code + '\nthis.api = { CLASS_INFO, SAMPLE_HEROES };', context);
  return context.api;
}
test('five distinct sample classes are available', () => {
  const api = domain();
  assert.ok(api, 'standalone character domain is implemented');
  assert.equal(api.SAMPLE_HEROES.length, 5);
  assert.equal(new Set(api.SAMPLE_HEROES.map(h => h.className)).size, 5);
});
test('fixed roster maps to the five existing cel-shaded GLBs, without factions', () => {
  const api = domain(); assert.ok(api);
  const models = new Set();
  for (const hero of api.SAMPLE_HEROES) {
    assert.equal(hero.faction, undefined);
    assert.ok(fs.existsSync(path.join(__dirname, '../3d/models/fantasy', hero.model)));
    models.add(hero.model);
  }
  assert.equal(models.size, 5);
});
test('requested controls and vector hero are removed; local 3D stage replaces them', () => {
  assert.ok(fs.existsSync(file), 'single HTML deliverable exists');
  const html = fs.readFileSync(file, 'utf8');
  for (const id of ['realmName','changeRealm','heroFaction','groundCrest','createNew','deleteCharacter','createDialog','heroArt']) {
    assert.ok(!new RegExp('id=["\\x27]'+id+'["\\x27]').test(html), id+' was removed');
  }
  assert.match(html, /id="heroCanvas"/);
  assert.match(html, /src="3d\/character-preview\.js/);
  assert.doesNotMatch(html, /function heroArtwork/);
  assert.ok(!/<script[^>]+src=["']https?:/i.test(html));
  assert.ok(!/<img[^>]+src=["']https?:/i.test(html));
  assert.ok(!/@import\s+url/i.test(html), 'no hosted font stylesheet');
  assert.match(html, /prefers-reduced-motion/);
  assert.match(html, /<dialog/);
});
test('character selection follows the game menu theme and card format', () => {
  const html = fs.readFileSync(file, 'utf8');
  for (const token of ['3d/ui/menu.css', 'var(--dk-ink)', 'var(--dk-sans)',
    'class="menu-card"', 'class="eyebrow"', 'class="title"', 'class="subtitle"']) {
    assert.ok(html.includes(token), 'menu token present: ' + token);
  }
  assert.doesNotMatch(html, /data:font\/woff2|fonts\.googleapis/i);
});
test('Vexmourn is an archer and Zephyrax a mage; skeletons stay enemy-only', () => {
  const api = domain(); assert.ok(api);
  const vex = api.SAMPLE_HEROES.find(h => h.id === 'vexmourn');
  const zeph = api.SAMPLE_HEROES.find(h => h.id === 'zephyrax');
  assert.equal(vex.className, 'Archer');
  assert.equal(vex.model, 'Rogue.glb');
  assert.equal(vex.weapon, 'crossbow');
  assert.equal(zeph.className, 'Mage');
  assert.equal(zeph.model, 'Mage.glb');
  assert.equal(zeph.weapon, 'staff');
  for (const hero of api.SAMPLE_HEROES) {
    assert.doesNotMatch(hero.model, /^Skeleton_/i, hero.name + ' must not use an enemy skeleton');
  }
  const game = fs.readFileSync(path.join(__dirname, '../3d/game.js'), 'utf8');
  assert.match(game, /Skeleton_Warrior\.glb/, 'skeleton warrior remains loaded');
  assert.match(game, /Skeleton_Minion\.glb/, 'skeleton minion remains loaded');
  assert.match(game, /MODELS\.soldier = soldier; MODELS\.grunt = grunt/,
    'skeletons remain wired to the enemy models');
  assert.match(game, /soldier: \{ model: 'soldier'/, 'undead soldier enemy still spawns');
});
test('Enter World needs a selected hero and a visible name', () => {
  const html = fs.readFileSync(file, 'utf8');
  const field = { value: '' };
  const button = {};
  let hero = {};
  const context = { slot:null,nameInput: field, currentHero: () => hero, $: () => button };
  vm.runInNewContext(html.match(/function enteredName\(\)[\s\S]*?function validateName\(\)[\s\S]*?\n}/)[0], context);
  for (const value of ['', '   ', ' \u200b\u2060 ']) {
    field.value = value;
    context.validateName();
    assert.equal(button.disabled, true);
  }
  field.value = '  Aria  ';
  context.validateName();
  assert.equal(context.enteredName(), 'Aria');
  context.slot={name:'Lyra'};
  assert.equal(context.enteredName(),'Lyra');
  assert.equal(button.disabled, false);
  hero = null;
  context.validateName();
  assert.equal(button.disabled, true);
});
test('saving a hero returns home before entering the world', () => {
  const html = fs.readFileSync(file, 'utf8');
  const handler = html.match(/\$\('enterWorld'\)\.onclick=\(\)=>\{([\s\S]*?)\n\};/)?.[1] || '';
  assert.match(handler, /Warband\.save\(profile\)/);
  assert.match(handler, /Warband\.select\(profile\.id\)/);
  assert.match(handler, /returnHome\(\)/);
  assert.doesNotMatch(html, /\$\('enterWorld'\)\.onclick=\(\)=>showWorld/);
  const api = domain();
  for (const hero of api.SAMPLE_HEROES) {
    assert.ok(hero.loadout, hero.id + ' has an in-game loadout');
    assert.ok(hero.map, hero.id + ' has an in-game map');
  }
});
test('Wizard Back steps through choices and Cancel returns to saved heroes', () => {
  const html = fs.readFileSync(file, 'utf8');
  const handler = html.match(/\$\('back'\)\.onclick=\(\)=>\{([\s\S]*?)\n\};/)?.[1] || '';
  assert.ok(handler, 'Back handler exists');
  assert.match(handler, /showStep\(step-1\)/);
  assert.match(handler, /else savedHeroes\(\)/);
  assert.match(html, /new URL\('mobile\.html', location\.href\)/);
  assert.doesNotMatch(html, /You are at the character-selection screen/, 'no stale "already here" notice');
  assert.doesNotMatch(html, /historyIds/, 'removed the old roster-only back stack');
});
test('desktop shows the same 390px phone frame as the mobile preview', () => {
  const html = fs.readFileSync(file, 'utf8');
  // Desktop (fine pointer) keeps the fixed phone frame; coarse-pointer devices
  // such as phones in landscape use the full viewport.
  const frame = html.match(/@media\(min-width:700px\)(?: and \(pointer:fine\))?\{([\s\S]*?)\n\}/)?.[1] || '';
  assert.ok(frame, 'desktop phone-frame rule exists');
  for (const token of ['width:390px', 'height:min(844px,94vh)', 'border-radius:26px',
    'padding:12px', 'padding:24px 20px']) {
    assert.ok(frame.includes(token), 'desktop frame matches mobile.html: ' + token);
  }
});
test('card frame uses the same dimensions as the game homepage', () => {
  const html = fs.readFileSync(file, 'utf8');
  const menu = fs.readFileSync(path.join(__dirname, '../3d/ui/menu.css'), 'utf8');
  // Homepage contract from 3d/ui/menu.css.
  for (const token of ['padding: 20px', 'max-width: 540px', 'padding: 34px 30px',
    'border-radius: 18px', 'padding: 12px', 'padding: 24px 20px']) {
    assert.ok(menu.includes(token), 'homepage uses ' + token);
  }
  // Selection reproduces the same frame, plus a viewport height cap for the roster.
  for (const token of ['padding:max(20px', 'max-width:540px', 'padding:34px 30px',
    'border-radius:18px', 'padding:max(12px', 'padding:24px 20px',
    'max-height:calc(100dvh - 40px)', 'max-height:calc(100dvh - 24px)']) {
    assert.ok(html.includes(token), 'selection matches homepage: ' + token);
  }
});
