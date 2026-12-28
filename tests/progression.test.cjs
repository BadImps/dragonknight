'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Progress = require('../3d/progression.js');

test('level scaling keeps pace with hero upgrades without compounding each level', () => {
  assert.deepEqual(Progress.enemyLevelScale(1), { hp: 1, damage: 1 });
  for (const level of [2, 5, 10, 25, 50]) {
    const { hp, damage } = Progress.enemyLevelScale(level);
    // Compare hits to kill in both directions for an ungeared knight.
    const durability = hp * 16 / (16 + 5 * (level - 1));
    const pressure = damage * 120 / (120 + 18 * (level - 1));
    assert.ok(durability > 1 && durability < 1.15);
    assert.ok(pressure > 1 && pressure < 1.15);
  }
});

test('six stages require sequential ten-wave victories and cumulative banked coins', () => {
  assert.deepEqual(Progress.STAGES.map(s => s.id),
    ['highland', 'forge', 'desert', 'stormwall', 'winterfell', 'castleville']);
  assert.deepEqual(Progress.STAGES.map(s => s.coins), [0, 3000, 6500, 10500, 15000, 20000]);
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
  result = Progress.addCoins(result, 2900);
  assert.equal(Progress.isUnlocked(result, 'forge'), true);
  result = Progress.complete(result, 'forge', 10, 200);
  assert.equal(result.coins, 3200);
  assert.equal(Progress.isUnlocked(result, 'desert'), false);
  result = Progress.addCoins(result, 3300);
  assert.equal(Progress.isUnlocked(result, 'desert'), true);
});

test('the next battlefield is offered only once its ten-wave victory and coin target are met', () => {
  let progress = Progress.normalize(null);
  assert.equal(Progress.nextStage(progress, 'highland'), null);
  progress = Progress.complete(progress, 'highland', 10, 500);
  assert.equal(Progress.nextStage(progress, 'highland'), null, 'cleared but still short of the coin target');
  progress = Progress.addCoins(progress, 2500);
  assert.deepEqual(Progress.nextStage(progress, 'highland'), { id: 'forge', name: 'Forged', coins: 3000 });
  assert.equal(Progress.nextStage(progress, 'castleville'), null, 'the final stage has no successor');
});

test('map access follows current gold even after spending',()=>{  const old=Progress.normalize({coins:3000,cleared:['highland']});
  assert.ok(Progress.isUnlocked(old,'forge'));
  const paid=Progress.spend(old,2900);
  assert.equal(paid.coins,100);
  assert.equal(Progress.isUnlocked(paid,'forge'),false);
  assert.equal(Progress.complete(paid,'forge',10,5000).coins,100);
  const won=Progress.complete(Progress.addCoins(paid,2900),'forge',10,5000);
  assert.equal(won.coins,8000);
  assert.ok(Progress.isUnlocked(won,'desert'));
  assert.equal(Progress.spend(won,8001),null);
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
  assert.equal(Progress.waveRoster(5, roster, 'dragon', 'stoneTroll').at(-1), 'stoneTroll');
  assert.equal(Progress.waveRoster(10, roster, 'dragon', 'stoneTroll').at(-1), 'dragon');
  assert.deepEqual(Object.keys(Progress.MINIBOSSES),
    ['highland', 'forge', 'desert', 'stormwall', 'winterfell', 'castleville']);
  assert.equal(Progress.waveRoster(6, roster, 'dragon').includes('brute'), false);
  assert.equal(Progress.waveRoster(7, roster, 'dragon').includes('brute'), true);
  assert.equal(Progress.waveRoster(10, roster, 'dragon').at(-1), 'dragon');
});

test('reinforcements keep wave openings and single final bosses intact', () => {
  const roster = ['goblin', 'soldier', 'orc', 'brute'];
  for (const wave of [1, 5, 10]) {
    const queue = Progress.waveRoster(wave, roster, 'ice');
    assert.equal(queue.length, { 1: 5, 5: 13, 10: 10 }[wave]);
    assert.equal(queue.filter(type => type === 'ice').length, wave === 1 ? 0 : 1);
    if (wave !== 1) assert.equal(queue.at(-1), 'ice');
    assert.equal(Progress.spawnInterval(wave, true), 1.35 - wave * .09);
    assert.ok(Progress.spawnInterval(wave, false) < Progress.spawnInterval(wave, true));
  }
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
