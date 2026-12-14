'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Progress = require('../3d/progression.js');

test('six stages require sequential ten-wave victories and cumulative banked coins', () => {
  assert.deepEqual(Progress.STAGES.map(s => s.id),
    ['highland', 'forge', 'desert', 'stormwall', 'winterfell', 'castleville']);
  assert.deepEqual(Progress.STAGES.map(s => s.coins), [0, 1500, 2350, 3200, 4050, 4900]);
  const fresh = Progress.normalize(null);
  assert.equal(Progress.isUnlocked(fresh, 'highland'), true);
  assert.equal(Progress.isUnlocked(fresh, 'forge'), false);
  let result = Progress.complete(fresh, 'highland', 9, 1000);
  assert.equal(result.coins, 0);
  result = Progress.complete(result, 'forge', 10, 1000);
  assert.equal(result.coins, 0);
  result = Progress.complete(result, 'highland', 10, 100);
  assert.equal(result.coins, 100);
  assert.equal(Progress.isUnlocked(result, 'forge'), false);
  result = Progress.addCoins(result, 1400);
  assert.equal(Progress.isUnlocked(result, 'forge'), true);
  result = Progress.complete(result, 'forge', 10, 200);
  assert.equal(result.coins, 1700);
  assert.equal(Progress.isUnlocked(result, 'desert'), false);
  result = Progress.addCoins(result, 650);
  assert.equal(Progress.isUnlocked(result, 'desert'), true);
});

test('addCoins keeps match gold and rejects invalid amounts', () => {
  const progress = Progress.normalize({ coins: 10 });
  assert.equal(Progress.addCoins(progress, 25).coins, 35);
  assert.equal(Progress.addCoins(progress, -5).coins, 10);
  assert.equal(Progress.addCoins(progress, 1.5).coins, 10);
  assert.equal(Progress.addCoins(progress, 'x').coins, 10);
});

test('untrusted stored progress cannot forge wins or negative coins', () => {
  const saved = Progress.normalize({ coins: -10, cleared: ['castleville', 'highland', 'forge', 'bog'] });
  assert.equal(saved.coins, 0);
  assert.deepEqual(saved.cleared, ['highland', 'forge']);
  assert.equal(Progress.isUnlocked(saved, 'desert'), false);
});

test('enemy hierarchy holds advanced enemies until their wave and dragons until boss waves', () => {
  const roster = ['goblin', 'soldier', 'orc', 'brute'];
  assert.deepEqual([...new Set(Progress.waveRoster(1, roster, 'dragon'))], ['goblin']);
  assert.equal(Progress.waveRoster(2, roster, 'dragon').includes('soldier'), true);
  assert.equal(Progress.waveRoster(3, roster, 'dragon').includes('orc'), false);
  assert.equal(Progress.waveRoster(4, roster, 'dragon').includes('orc'), true);
  assert.equal(Progress.waveRoster(5, roster, 'dragon').at(-1), 'dragon');
  assert.equal(Progress.waveRoster(6, roster, 'dragon').includes('brute'), false);
  assert.equal(Progress.waveRoster(7, roster, 'dragon').includes('brute'), true);
  assert.equal(Progress.waveRoster(10, roster, 'dragon').at(-1), 'dragon');
});

test('HP damage and speed compound by chosen difficulty each wave', () => {
  for (const [difficulty, rate] of [['Easy', .01], ['Normal', .015], ['Hard', .05]]) {
    assert.equal(Progress.waveMultiplier(difficulty, 1), 1);
    assert.ok(Math.abs(Progress.waveMultiplier(difficulty, 10) - Math.pow(1 + rate, 9)) < 1e-10);
  }
});

test('hard dragon dash telegraphs, locks target, and draws cooldown from two to seven seconds', () => {
  const dash = Progress.createDragonDash(() => 0);
  assert.equal(dash.cooldown, 2);
  Progress.tickDragonDash(dash, 2, 4, 5, () => 1);
  assert.equal(dash.phase, 'warning');
  assert.equal(dash.targetX, 4);
  Progress.tickDragonDash(dash, .7, 20, 30, () => 1);
  assert.equal(dash.phase, 'dashing');
  assert.equal(dash.targetX, 4);
  Progress.tickDragonDash(dash, .4, 20, 30, () => 1);
  assert.equal(dash.phase, 'waiting');
  assert.equal(dash.cooldown, 7);
});
