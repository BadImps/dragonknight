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
test('New Game page asks for a character instead of class/map size', () => {
  const settings = fs.readFileSync(require('node:path').join(__dirname, '../3d/ui/settings.js'), 'utf8');
  assert.doesNotMatch(settings, /Character Class|Map Size/);
  assert.doesNotMatch(settings, /<h2>New Game<\/h2>/);
  assert.match(settings, />Select A Character</);
  assert.match(settings, /character-select\.html/);
  const back = settings.indexOf('id="btn-back"');
  assert.ok(back > settings.indexOf('id="settings-form"'), 'Back moved into the form');
  assert.ok(back < settings.indexOf('id="btn-start"'), 'Back sits directly above the primary action');
});
