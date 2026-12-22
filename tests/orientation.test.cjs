'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('landscape is the default orientation on Android and in the mobile shell', () => {
  const activity = read('android/src/main/java/com/dragonknight/offline/MainActivity.java');
  assert.match(activity, /setRequestedOrientation\(ActivityInfo\.SCREEN_ORIENTATION_LANDSCAPE\)/);
  assert.doesNotMatch(activity, /setRequestedOrientation\(ActivityInfo\.SCREEN_ORIENTATION_PORTRAIT\)/);
  const manifest = read('android/src/main/AndroidManifest.xml');
  assert.match(manifest, /android:screenOrientation="landscape"/);

  const mobile = read('mobile.html');
  assert.match(mobile, /let orientation = 'landscape'/);
  assert.match(mobile, /localStorage\.getItem\('dk3_orientation'\) === 'Portrait'/);

  const state = read('3d/ui/state.js');
  assert.match(state, /orientation: 'Landscape'/);
  const pauseSelect = read('3d/index.html');
  assert.match(pauseSelect, /<select id="optionOrientation"><option>Landscape<\/option><option>Portrait<\/option><\/select>/);
});

test('a saved portrait preference still overrides the landscape default', () => {
  const main = read('3d/ui/main.js');
  assert.match(main, /savedOrientation === 'Portrait' \|\| savedOrientation === 'Landscape'/);
  const game = read('3d/game.js');
  assert.match(game, /window\.GameState\?\.config\.orientation\|\|'Landscape'/);
  assert.match(game, /savedOrientation==='Portrait'\|\|savedOrientation==='Landscape'/);
});
