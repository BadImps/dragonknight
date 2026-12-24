'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadLodge() {
  const ctx = vm.createContext({
    window: {},
    Chronicle: { modes: {}, classes: {}, lands: {} },
    state: { hero: { shards: 0 }, field: {}, mode: 'campaign' },
    addFloater() {},
    burst() {},
    Math,
    Date,
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(require.resolve('../3d/lodge.js'), 'utf8'), ctx);
  return ctx.Lodge;
}

function seq(values) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

test('shard drop rates match 25% normal, 65% elite, and 90% dragon (2-4 shards)', () => {
  const Lodge = loadLodge();
  // Normal enemy: 25% -> 1 shard
  assert.equal(Lodge.rollShardDrop({}, seq([0.24])), 1);
  assert.equal(Lodge.rollShardDrop({}, seq([0.25])), 0);
  // Elite / warden: 65% -> 1 shard
  assert.equal(Lodge.rollShardDrop({ elite: true }, seq([0.64])), 1);
  assert.equal(Lodge.rollShardDrop({ elite: true }, seq([0.65])), 0);
  assert.equal(Lodge.rollShardDrop({ warden: true }, seq([0.64])), 1);
  assert.equal(Lodge.rollShardDrop({ warden: true }, seq([0.65])), 0);
  // Dragon boss: 90% -> 2, 3, or 4 shards
  assert.equal(Lodge.rollShardDrop({ boss: true }, seq([0.0, 0.0])), 2);
  assert.equal(Lodge.rollShardDrop({ boss: true }, seq([0.5, 0.5])), 3);
  assert.equal(Lodge.rollShardDrop({ boss: true }, seq([0.89, 0.99])), 4);
  assert.equal(Lodge.rollShardDrop({ boss: true }, seq([0.90, 0.5])), 0);
});

test('wilds.js no longer spawns ground shard crystals during battle', () => {
  const src = fs.readFileSync(require.resolve('../3d/wilds.js'), 'utf8');
  assert.doesNotMatch(src, /'\+1 shard'/);
  assert.doesNotMatch(src, /props\.push\(/);
});
