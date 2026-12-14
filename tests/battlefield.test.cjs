'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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
  assert.match(js, /bank ' \+ \(stage\.coins - progress\.coins\) \+ ' more gold/);
});

test('character selection opens the battlefield page from a tile', () => {
  const html = read('character-select.html');
  assert.ok(html.includes('id="battlefieldTile"'));
  assert.ok(!html.includes('<select id="battlefield"'), 'the old select is gone');
  assert.match(html, /\$\('battlefieldTile'\)\.onclick=\(\)=>\{ location\.assign\('3d\/battlefield\.html'\); \}/);
  assert.match(html, /sessionStorage\.getItem\('dk3_campaign_map'\)/);
  assert.match(html, /function chosenMap\(hero\)/);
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
