'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the battlefield page offers a 3D preview, details and lock states', () => {
  const html = read('3d/battlefield.html');
  for (const token of ['id="mapCanvas"', 'id="stageList"', 'id="mapDetails"',
    'id="lockNotice"', 'id="chooseBtn"', 'maps.js', 'progression.js', 'sim/coop.js', 'battlefield.js']) {
    assert.ok(html.includes(token), 'battlefield page includes ' + token);
  }
  const js = read('3d/battlefield.js');
  assert.match(js, /GameMaps\.build\(scene, map\.id/);
  assert.match(js, /GameMaps\.dispose\(currentMap, scene\)/);
  assert.match(js, /Progress\.isUnlocked\(progressNow\(\), map\.id\)/);
  assert.match(js, /sessionStorage\.setItem\('dk3_campaign_map', selectedId\)/);
  assert.match(js, /'stage' \+ \(unlocked \? '' : ' locked'\)/);
  assert.match(js, /earn ' \+ \(stage\.coins - progress\.earned\) \+ ' more gold/);
});

test('character selection opens the battlefield page from a tile', () => {
  const html = read('character-select.html');
  assert.ok(html.includes('id="battlefieldTile"'));
  assert.ok(!html.includes('<select id="battlefield"'), 'the old select is gone');
  assert.match(html, /\$\('battlefieldTile'\)\.onclick=\(\)=>\{[\s\S]*?dk3_name_draft[\s\S]*?location\.assign\('3d\/battlefield\.html'\);/);
  assert.match(html, /sessionStorage\.getItem\('dk3_campaign_map'\)/);
  assert.match(html, /function chosenMap\(hero\)/);
});

test('choosing an unlocked battlefield saves it on the selected hero and returns home', () => {
  const js = read('3d/battlefield.js');
  const handler = js.match(/\$\('saveMode'\)\.onclick = (\(\) => \{[\s\S]*?\n  \});/)?.[1];
  assert.ok(handler);
  let saved, destination;
  const storage = new Map();
  const context = {
    URL, mode: 'rush', selectedId: 'forge', location: { href: 'https://game.test/3d/battlefield.html', assign: value => { destination = value; } },
    window: {}, sessionStorage: { setItem: (key, value) => storage.set(key, value) },
    Progress: { isUnlocked: () => true }, progressNow: () => ({}),
    Warband: { selected: () => ({ id: 'hero', map: 'highland' }), save: hero => { saved = hero; return true; } },
    $: () => ({ classList: { remove() {} } }),
  };
  context.window.top = context.window;
  vm.runInNewContext('(' + handler + ')()', context);
  assert.equal(saved.id, 'hero');
  assert.equal(saved.map, 'forge');
  assert.equal(storage.get('dk3_campaign_map'), 'forge');
  assert.equal(destination, 'https://game.test/3d/index.html');
});

test('warband tiles use consistent spacing tokens', () => {
  const html = read('character-select.html');
  const roster = html.match(/\.roster\{([^}]*)\}/)[1];
  const character = html.match(/\.character\{([^}]*)\}/)[1];
  assert.match(roster, /gap:8px/);
  assert.match(roster, /margin-bottom:10px/);
  assert.match(roster, /max-height:clamp\(150px,26vh,250px\)/, 'the warband list scrolls instead of squashing tiles');
  assert.match(character, /flex:none/, 'tiles never shrink below their content');
  assert.match(character, /min-height:48px/);
  assert.match(character, /padding:8px 12px/);
});
