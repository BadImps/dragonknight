const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const game = fs.readFileSync(require('node:path').join(__dirname, '../3d/game.js'), 'utf8');
const source = game.match(/function readWorldLaunch\([\s\S]*?\n}/)?.[0];
const readWorldLaunch = source
  ? vm.runInNewContext('(' + source + ')', { URLSearchParams })
  : () => null;
const pendingSource = game.match(/function readPendingConfig\([\s\S]*?\n}/)?.[0];
const readPendingConfig = pendingSource
  ? vm.runInNewContext('(' + pendingSource + ')', {})
  : () => null;
const loadouts = ['classic', 'auric', 'auricf', 'scout', 'sentinel'];
test('solo and multiplayer restore independent nameplate preferences across page loads', () => {
  const code = fs.readFileSync(require('node:path').join(__dirname, '../3d/preferences.js'), 'utf8');
  const storage = new Map();
  function load() {
    const window = {};
    vm.runInNewContext(code, { window, localStorage: {
      getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
    } });
    return window.GamePreferences;
  }
  const prefs = load();
  assert.ok(prefs.read().ownNameplate && prefs.read().otherNameplates);
  for (const ownNameplate of [true, false]) {
    prefs.save({ difficulty: 'Hard', sound: false, music: true, ownNameplate, otherNameplates: !ownNameplate });
    const restored = load().read();
    assert.equal(restored.ownNameplate, ownNameplate);
    assert.equal(restored.otherNameplates, !ownNameplate);
    assert.equal(restored.difficulty, 'Hard');
    assert.equal(restored.sound, false);
  }
});
const maps = ['highland', 'forge', 'desert', 'winterfell', 'castleville'];
test('valid requested loadout/map can launch directly', () => {
  const result = readWorldLaunch('?launch=1&loadout=scout&map=winterfell', loadouts, maps);
  assert.ok(result, 'direct-launch request is recognised');
  assert.equal(result.loadout, 'scout');
  assert.equal(result.map, 'winterfell');
});
test('normal visits and unrecognised launch values stay at the menu', () => {
  for (const query of ['', '?loadout=classic', '?launch=0&loadout=classic&map=highland',
    '?launch=1&loadout=unknown&map=highland', '?launch=1&loadout=classic&map=unknown']) {
    assert.equal(readWorldLaunch(query, loadouts, maps), null);
  }
});
test('New Game choices survive character selection without class or map size', () => {
  const raw = JSON.stringify({ playerName: '  Aria  ', difficulty: 'Hard',
    sound: false, music: true, characterClass: 'Mage', mapSize: 'Large' });
  assert.equal(JSON.stringify(readPendingConfig(raw)),
    JSON.stringify({ playerName: 'Aria', difficulty: 'Hard', sound: false, music: true }));
  assert.equal(readPendingConfig('{bad json'), null);
  assert.equal(readPendingConfig('null'), null);
  assert.equal(readPendingConfig(JSON.stringify({ difficulty: 'Impossible' })), null);
});
test('New Game routes straight to the selector and Options only saves preferences', () => {
  const menu = fs.readFileSync(require('node:path').join(__dirname, '../3d/ui/menu.js'), 'utf8');
  const start = menu.slice(menu.indexOf("function openSelection"), menu.indexOf("el.querySelector('#btn-continue')"));
  assert.match(start, /character-select\.html/);
  assert.doesNotMatch(start, /SCREENS.SETTINGS/);
  const settings = fs.readFileSync(require('node:path').join(__dirname, '../3d/ui/settings.js'), 'utf8');
  assert.doesNotMatch(settings, /Character Class|Map Size/);
  assert.doesNotMatch(settings, /<h2>New Game<\/h2>/);
  assert.doesNotMatch(settings, /player-name|Select A Character|character-select\.html/);
  assert.match(settings, /Save Options/);
  const back = settings.indexOf('id="btn-back"');
  assert.ok(back > settings.indexOf('id="settings-form"'), 'Back moved into the form');
  assert.ok(back < settings.indexOf('id="btn-start"'), 'Back sits directly above the primary action');
});

test('home launches the selected saved hero and battlefield with the saved mode', () => {
  const code = fs.readFileSync(require('node:path').join(__dirname, '../3d/ui/menu.js'), 'utf8')
    .replace(/^import .*;\s*$/gm, '').replace('export function createMenuScreen()', 'function createMenuScreen()');
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      addEventListener(type, callback) { this[type] = callback; },
      classList: { add() {}, remove() {}, toggle() {} }, style: {}, textContent: '',
    });
    return elements.get(id);
  }
  const storage = new Map([['dk3_campaign_map', 'winterfell']]);
  const sessionStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
  const hero = { id: 'hero-1', name: 'Mira', loadout: 'scout', map: 'highland', mode: 'nightmare' };
  const location = { href: 'https://game.test/3d/', assign(url) { this.assigned = url; } };
  const ctx = vm.createContext({
    URL, URLSearchParams, location, sessionStorage, localStorage: sessionStorage,
    window: { addEventListener() {}, top: null },
    document: { createElement() { return { querySelector: element, addEventListener() {}, set innerHTML(value) {} }; } },
    Audio: { play() {} }, Router: {}, GameState: {}, SCREENS: {},
    Warband: { selected: () => hero, list: () => [hero] },
    GameProgress: { read: () => ({}), isUnlocked: (_, map) => ['highland', 'winterfell'].includes(map) },
  });
  vm.runInContext(code + '\ncreateMenuScreen();', ctx);
  element('#btn-continue').click();
  const url = new URL(location.assigned);
  assert.equal(url.searchParams.get('loadout'), 'scout');
  assert.equal(url.searchParams.get('map'), 'winterfell');
  assert.equal(url.searchParams.get('launch'), '1');
  assert.deepEqual(JSON.parse(storage.get('dk3_pending_config')), { playerName: 'Mira', heroId: 'hero-1', mode: 'nightmare' });
});
