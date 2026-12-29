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
    assert.equal(queue.length, { 1: 14, 5: 33, 10: 25 }[wave]);
    assert.equal(queue.filter(type => type === 'ice').length, wave === 1 ? 0 : 1);
    if (wave !== 1) assert.equal(queue.at(-1), 'ice');
    assert.equal(Progress.spawnInterval(wave, true), Math.max(.32, 1.22 - wave * .085));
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

test('only Sand King and Black Dragon have the aerial flight phase and enraged speeds up strikes', () => {
  assert.equal(Progress.canFlyPhase('sandKing'), true);
  assert.equal(Progress.canFlyPhase('black'), true);
  for (const t of ['dragon', 'wyrm', 'storm', 'ice']) {
    assert.equal(Progress.canFlyPhase(t), false);
  }
  const norm = Progress.flightParams(false);
  const rage = Progress.flightParams(true);
  assert.ok(rage.strikes > norm.strikes);
  assert.ok(rage.interval < norm.interval);
  assert.ok(rage.warnTime < norm.warnTime);

  const e = { type: 'black', dead: false, timedRage: false, flight: Progress.createFlightPhase(10) };
  assert.equal(Progress.startFlightPhase(e, false), true);
  assert.equal(e.flight.phase, 'takeoff');
  const toAir = Progress.tickFlightPhase(e, norm.takeoff + 0.01);
  assert.equal(toAir.event, 'airborne');
  let fired = 0;
  let landed = false;
  for (let i = 0; i < 120; i++) {
    const ev = Progress.tickFlightPhase(e, 0.1);
    if (ev?.event === 'strike') fired++;
    if (ev?.event === 'landed') landed = true;
  }
  assert.equal(fired, norm.strikes);
  assert.equal(landed, true);
  assert.equal(e.flight.phase, 'ground');
});

test('Sand King hovers low with targetable flight and Sandstorm applies 3s stagger with 20 DoT hits', () => {
  assert.equal(Progress.isLowHoverFlight('sandKing'), true);
  assert.equal(Progress.isLowHoverFlight('black'), false);
  const sn = Progress.sandstormParams(false);
  const sr = Progress.sandstormParams(true);
  assert.ok(sr.count > sn.count);
  assert.ok(sr.speed > sn.speed);
  assert.ok(sr.interval < sn.interval);

  const hero = { staggerTimer: 0, sandstormDot: null };
  Progress.applySandstormHit(hero, 5);
  assert.equal(hero.staggerTimer, 3.0);
  let totalHits = 0;
  for (let i = 0; i < 60; i++) {
    totalHits += Progress.tickSandstormDot(hero, 0.05);
  }
  assert.equal(totalHits, 20);
  assert.equal(hero.staggerTimer, 0);
  assert.equal(hero.sandstormDot, null);
});

test('all dragon HP uses 5 segments and depleting each 20% segment queues a flight phase', () => {
  assert.equal(Progress.DRAGON_HP_SEGMENTS, 5);
  const e = { type: 'sandKing', dead: false, maxHp: 1000, hp: 1000, timedRage: false, flight: Progress.createFlightPhase() };
  assert.equal(Progress.checkFlightSegments(e), 0);
  assert.equal(Progress.tickFlightPhase(e, 1), null);
  // Drop to 80% HP -> 1st segment depleted -> triggers takeoff
  e.hp = 800;
  assert.equal(Progress.checkFlightSegments(e), 1);
  assert.equal(Progress.checkFlightSegments(e), 0);
  assert.equal(Progress.tickFlightPhase(e, 0.016).event, 'takeoff');
  // Big hit drops from 80% to 40% -> queues 2 more segments (60% & 40%)
  e.hp = 400;
  assert.equal(Progress.checkFlightSegments(e), 2);
  assert.equal(e.flight.pendingFlights, 2);
  // Final drop to 20% -> 4th segment
  e.hp = 200;
  assert.equal(Progress.checkFlightSegments(e), 1);
  assert.equal(e.flight.segmentsDepleted, 4);
  // Dropping to 0% does not queue a 5th flight (death)
  e.hp = 0;
  assert.equal(Progress.checkFlightSegments(e), 0);
});
