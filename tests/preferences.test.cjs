'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../3d/preferences.js'), 'utf8');

function load(stored) {
  const store = new Map();
  if (stored !== undefined) store.set('dk3_options', JSON.stringify(stored));
  const window = {};
  const context = {
    window,
    localStorage: {
      getItem: key => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
    },
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  return { prefs: window.GamePreferences, store };
}

test('volume preferences default to 40% music, full sound, and clamp to 0..1', () => {
  assert.equal(load().prefs.read().musicVolume, 0.4);
  assert.equal(load().prefs.read().soundVolume, 1);
  const { prefs } = load({ musicVolume: 2.5, soundVolume: -1 });
  const read = prefs.read();
  assert.equal(read.musicVolume, 1, 'above 1 clamps to full');
  assert.equal(read.soundVolume, 0, 'below 0 clamps to silent');
  const { prefs: bad } = load({ musicVolume: 'loud', soundVolume: null });
  assert.equal(bad.read().musicVolume, 0.4, 'non-numbers fall back to the defaults');
  assert.equal(bad.read().soundVolume, 1);
});

test('volume preferences round-trip through save', () => {
  const { prefs, store } = load();
  prefs.save({ ...prefs.read(), musicVolume: 0.4, soundVolume: 0.65 });
  const saved = JSON.parse(store.get('dk3_options'));
  assert.equal(saved.musicVolume, 0.4);
  assert.equal(saved.soundVolume, 0.65);
  const read = prefs.read();
  assert.equal(read.musicVolume, 0.4);
  assert.equal(read.soundVolume, 0.65);
});

test('touchSensitivity defaults to 1.5, clamps to 0.5..2.5, and round-trips through save', () => {
  assert.equal(load().prefs.read().touchSensitivity, 1.5);
  assert.equal(load({ touchSensitivity: 9 }).prefs.read().touchSensitivity, 2.5);
  assert.equal(load({ touchSensitivity: 0.1 }).prefs.read().touchSensitivity, 0.5);
  assert.equal(load({ touchSensitivity: 'fast' }).prefs.read().touchSensitivity, 1.5);
  const { prefs, store } = load();
  prefs.save({ ...prefs.read(), touchSensitivity: 1.85 });
  assert.equal(JSON.parse(store.get('dk3_options')).touchSensitivity, 1.85);
  assert.equal(prefs.read().touchSensitivity, 1.85);
});
