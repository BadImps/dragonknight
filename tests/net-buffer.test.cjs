'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Net = require('../3d/net/snapshot-buffer.js');

function player(id, x, z, hp = 100, facing = 0) {
  return { id, name: id, loadout: 'classic', x, z, facing, hp, maxHp: 120,
    kills: 0, downed: false, potions: 2 };
}
function snap(time, players, extra = {}) {
  return { time, wave: 1, waveState: 'fighting', score: 0, gold: 0, won: false,
    players, enemies: [], ...extra };
}

test('buffers out-of-order snapshots and interpolates the delayed state', () => {
  const buffer = Net.createBuffer({ delay: 100 });
  buffer.push(snap(1.2, [player('p1', 4, 2, 80)]));
  buffer.push(snap(1.0, [player('p1', 0, 0, 100)]));
  buffer.push(snap(1.1, [player('p1', 2, 1, 90)]));
  const state = buffer.sample();
  assert.ok(Math.abs(state.time - 1.1) < 1e-9, 'renders 100ms behind the newest snapshot');
  assert.ok(Math.abs(state.players[0].x - 2) < 1e-9);
  assert.ok(Math.abs(state.players[0].z - 1) < 1e-9);
  assert.equal(state.players[0].hp, 90);
});

test('clamps before the first and after the last snapshot instead of extrapolating', () => {
  const buffer = Net.createBuffer({ delay: 500 });
  assert.equal(buffer.sample(), null);
  buffer.push(snap(2.0, [player('p1', 5, 5)]));
  assert.equal(buffer.sample().players[0].x, 5);
  buffer.push(snap(2.1, [player('p1', 7, 5)]));
  const state = buffer.sample(); // target 1.6 < first snapshot
  assert.equal(state.players[0].x, 5);
});

test('entities that appear late are included and stale snapshots are dropped', () => {
  const buffer = Net.createBuffer({ delay: 100, max: 3 });
  for (let i = 0; i < 6; i++) buffer.push(snap(i / 10, [player('p1', i, 0)]));
  buffer.push(snap(0.75, [player('p1', 7.5, 0), player('p2', 1, 1)]));
  const state = buffer.sample();
  assert.equal(state.players.length, 2);
  assert.equal(buffer.size(), 3);
});

test('facing interpolates across the -PI/PI seam by the shortest path', () => {
  const buffer = Net.createBuffer({ delay: 100 });
  buffer.push(snap(1.0, [player('p1', 0, 0, 100, 3.1)]));
  buffer.push(snap(1.2, [player('p1', 0, 0, 100, -3.1)]));
  const facing = buffer.sample().players[0].facing;
  assert.ok(Math.abs(Math.abs(facing) - Math.PI) < 0.2, 'stays near PI, got ' + facing);
});

test('enemy hp and wave state come from the newest snapshot at the render time', () => {
  const buffer = Net.createBuffer({ delay: 0 });
  buffer.push(snap(1.0, [], { wave: 2, waveState: 'fighting',
    enemies: [{ id: 1, type: 'goblin', x: 0, z: 0, hp: 20, maxHp: 26, boss: false }] }));
  buffer.push(snap(1.2, [], { wave: 3, waveState: 'cleared',
    enemies: [{ id: 1, type: 'goblin', x: 2, z: 0, hp: 5, maxHp: 26, boss: false }] }));
  const state = buffer.sample();
  assert.equal(state.wave, 3);
  assert.equal(state.waveState, 'cleared');
  assert.equal(state.enemies[0].x, 2);
  assert.equal(state.enemies[0].hp, 5);
});

test('clear empties the buffer', () => {
  const buffer = Net.createBuffer();
  buffer.push(snap(1, []));
  buffer.clear();
  assert.equal(buffer.size(), 0);
  assert.equal(buffer.sample(), null);
});

test('victory displays final highlights immediately even when simulation time stops', () => {
  const buffer = Net.createBuffer({ delay: 120 });
  buffer.push(snap(1, [player('p1', 0, 0)]));
  buffer.push(snap(1.1, [{ ...player('p1', 1, 1), revives: 2 }], { won: true, waveState: 'won' }));
  assert.equal(buffer.sample().won, true);
  assert.equal(buffer.sample().players[0].revives, 2);
});
