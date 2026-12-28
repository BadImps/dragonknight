'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../3d/sim/coop.js');

const MAP = { id: 'highland', enemies: ['goblin', 'soldier', 'orc', 'brute'], boss: 'dragon' };
const world = (options = {}) => Sim.createWorld({
  map: MAP, difficulty: 'Normal', seed: 7, ...options,
});
const knight = (w, id = 'p1', name = 'Aeloria') => Sim.addPlayer(w, { id, name });

test('ten dragon shots lock facing, hit the beam lane once and reset focus', () => {
  const w=world(), p=knight(w), other=knight(w,'p2');
  Object.assign(p,{x:0,z:12,hp:5000});
  Object.assign(other,{x:0,z:36,hp:5000});
  const boss=Sim.spawnEnemy(w,'ice',{x:0,z:0});
  const ticks=n=>{for(let i=0;i<n;i++)Sim.step(w,.05);};
  for(let i=1;i<=10;i++){
    boss.fireCd=0;
    ticks(1);
    assert.equal(Sim.snapshot(w).enemies[0].focus,i/10);
    assert.equal(boss.focusPhase,i===10?'charge':'idle');
  }
  assert.equal(Sim.snapshot(w).fireballs.length,10);
  const z=boss.z;
  p.x=7;
  ticks(17);
  assert.equal(other.hp,5000);
  ticks(1);
  assert.equal(boss.focusPhase,'beam');
  assert.equal(other.hp,4200);
  assert.equal(p.hp,5000);
  ticks(4);
  assert.equal(other.hp,4200);
  assert.equal(boss.z,z);
  assert.equal(boss.x,0);
  ticks(6);
  assert.equal(boss.focus,0);
  assert.equal(boss.focusPhase,'idle');
});

test('raid calls each reinforcement group once and fires a spread on enrage', () => {
  const w=world({activity:'raid'});
  const p=knight(w);
  Sim.startRun(w);
  Sim.step(w,.05);
  const boss=w.enemies[0];
  assert.ok(boss.boss);
  boss.x=p.x;boss.z=p.z+2;
  boss.hp=boss.maxHp*.75;
  const queued=w.spawnQueue.length;
  Sim.applyInput(w,p.id,{attack:true});
  Sim.step(w,.05);
  assert.equal(w.spawnQueue.length,queued+2);
  assert.ok(!boss.enraged);
  boss.hp=boss.maxHp/2;
  boss.fireCd=0;
  p.attackCd=0;
  Sim.step(w,.05);
  assert.equal(new Set(w.fireballs.map(s=>s.vx)).size,3);
  assert.equal(boss.hp,boss.maxHp/2-p.damage-4);
  assert.equal(w.spawnQueue.length,queued+2+MAP.enemies.length);
  p.attackCd=0;
  Sim.step(w,.05);
  assert.equal(w.spawnQueue.length,queued+2+MAP.enemies.length);
  w.spawnQueue=[];w.enemies=[];
  Sim.step(w,.05);
  assert.ok(Sim.snapshot(w).won);
});

test('players join with distinct spawn points and can be removed', () => {
  const w = world();
  const a = knight(w, 'p1');
  const b = knight(w, 'p2', 'Tharok');
  assert.equal(a.maxHp, Sim.HERO.maxHp);
  assert.notDeepEqual([a.x, a.z], [b.x, b.z]);
  assert.equal(Sim.snapshot(w).players.length, 2);
  assert.equal(Sim.removePlayer(w, 'p2'), true);
  assert.equal(Sim.removePlayer(w, 'p2'), false);
  assert.equal(Sim.snapshot(w).players.length, 1);
});

test('move input is clamped to one unit and invalid values are ignored', () => {
  const w = world();
  const p = knight(w);
  Sim.applyInput(w, 'p1', { moveX: 3, moveZ: 4, attack: false });
  assert.ok(Math.abs(Math.hypot(p.input.moveX, p.input.moveZ) - 1) < 1e-9);
  Sim.applyInput(w, 'p1', { moveX: Number.NaN, moveZ: 'nope' });
  assert.deepEqual([p.input.moveX, p.input.moveZ], [0, 0]);
});

test('movement follows input at hero speed and stays inside the arena', () => {
  const w = world();
  const p = knight(w);
  Sim.applyInput(w, 'p1', { moveX: 1, moveZ: 0 });
  for (let i = 0; i < 20; i++) Sim.step(w, 1 / 20);
  assert.ok(Math.abs(p.x - Sim.HERO.speed) < 0.3, 'moved one second at hero speed');
  for (let i = 0; i < 30 * 20; i++) Sim.step(w, 1 / 20);
  assert.ok(Math.hypot(p.x, p.z) <= Sim.ARENA_R - 1.14);
});

test('a run spawns its wave roster and enemies scale with wave and difficulty', () => {
  const w = world();
  knight(w);
  Sim.startRun(w);
  assert.equal(w.wave, 1);
  assert.equal(w.waveState, 'spawning');
  for (let i = 0; i < 80; i++) Sim.step(w, 1 / 20);
  assert.ok(w.enemies.length >= 3, 'wave 1 spawned its goblins');
  assert.ok(w.enemies.every(e => e.type === 'goblin'));

  const easy = Sim.enemyStats('brute', 1, 'Easy');
  const normal = Sim.enemyStats('brute', 1, 'Normal');
  const hard = Sim.enemyStats('brute', 1, 'Hard');
  assert.ok(easy.hp < normal.hp && normal.hp < hard.hp);
  const late = Sim.enemyStats('brute', 10, 'Normal');
  assert.ok(late.hp > normal.hp && late.damage > normal.damage);
});

test('a player attack damages and kills a nearby enemy for rewards', () => {
  const w = world();
  const p = knight(w);
  const e = Sim.spawnEnemy(w, 'goblin', { x: p.x + 1, z: p.z });
  e.hp = 1;
  const gold = w.gold;
  Sim.applyInput(w, 'p1', { attack: true });
  Sim.step(w, 1 / 20);
  assert.equal(w.enemies.length, 0);
  assert.equal(p.kills, 1);
  assert.ok(w.gold > gold);
  assert.ok(p.attackCd > 0);
  const strike = Sim.snapshot(w).players[0];
  assert.equal(strike.swing, 1);
  assert.ok(Math.abs(strike.strikeFacing - Math.PI/2) < .01);
  Sim.step(w, 1 / 20);
  assert.equal(Sim.snapshot(w).players[0].swing, 1, 'held input during cooldown is not another swing');
});

test('enemies chase and damage the nearest standing player; downed heroes revive', () => {
  const w = world();
  const p = knight(w);
  const e = Sim.spawnEnemy(w, 'goblin', { x: p.x + 10, z: p.z });
  const start = Math.hypot(e.x - p.x, e.z - p.z);
  for (let i = 0; i < 20; i++) Sim.step(w, 1 / 20);
  assert.ok(Math.hypot(e.x - p.x, e.z - p.z) < start, 'enemy moved toward the player');
  e.x = p.x + 0.5; e.z = p.z;
  p.hp = 1;
  Sim.step(w, 1 / 20);
  assert.equal(p.downed, true);
  w.enemies = []; // the arena is quiet while the hero is down
  for (let i = 0; i < 9 * 20; i++) Sim.step(w, 1 / 20);
  assert.equal(p.downed, false);
  assert.equal(p.hp, Math.round(p.maxHp * 0.5));
});

test('clearing a wave advances the run and winning wave 10 ends it', () => {
  const w = world();
  knight(w);
  Sim.startRun(w);
  w.enemies = [];
  w.spawnQueue = [];
  Sim.step(w, 1 / 20);
  assert.equal(w.waveState, 'cleared');
  for (let i = 0; i < 4 * 20; i++) Sim.step(w, 1 / 20);
  assert.equal(w.wave, 2);

  w.wave = 10; w.enemies = []; w.spawnQueue = []; w.waveState = 'fighting';
  Sim.step(w, 1 / 20);
  assert.equal(w.waveState, 'won');
  assert.equal(Sim.snapshot(w).won, true);
});

test('a teammate can revive in place; leaving range interrupts aid and highlights count effective damage', () => {
  const w = world();
  const down = knight(w), helper = knight(w, 'p2');
  down.downed = true; down.hp = 0; down.reviveTimer = 8;
  helper.x = down.x + 1; helper.z = down.z;
  const advance = seconds => { for (let i = 0; i < seconds * 20; i++) Sim.step(w, .05); };
  advance(1);
  assert.ok(Sim.snapshot(w).players[0].aid > 0);
  helper.x += 8;
  advance(1);
  helper.x -= 8;
  advance(1.5);
  assert.ok(down.downed);
  advance(.6);
  assert.equal(down.downed, false);
  assert.equal(down.z, 6);
  const enemy = Sim.spawnEnemy(w, 'goblin', helper);
  enemy.hp = 3;
  Sim.applyInput(w, helper.id, { attack: true });
  advance(.1);
  const stats = Sim.snapshot(w).players[1];
  assert.deepEqual([stats.revives, stats.kills, stats.damageDealt], [1, 1, 3]);
});

test('the same seed and inputs produce the same snapshot', () => {
  const run = () => {
    const w = world({ seed: 1234 });
    knight(w);
    Sim.startRun(w);
    for (let i = 0; i < 120; i++) {
      Sim.applyInput(w, 'p1', { moveX: Math.sin(i / 9), moveZ: Math.cos(i / 7), attack: i % 3 === 0 });
      Sim.step(w, 1 / 20);
    }
    return Sim.snapshot(w);
  };
  assert.deepEqual(run(), run());
});

test('timed enrage accelerates dragon volleys without multiplying beam charge',()=>{
  for(const [type,count,speed] of [['dragon',3,13],['wyrm',3,17],['ice',5,15]]){
    const w=world(),hero=knight(w);
    Object.assign(hero,{x:0,z:18,hp:5000});
    const boss=Sim.spawnEnemy(w,type,{x:0,z:0});
    Object.assign(boss,{battleTime:44.91,fireCd:0});
    Sim.step(w,.05);
    assert.equal(w.fireballs.length,1);
    assert.equal(Sim.snapshot(w).enemies[0].timedRage,false);
    boss.fireCd=0;
    Sim.step(w,.05);
    assert.equal(Sim.snapshot(w).enemies[0].timedRage,true);
    assert.equal(w.fireballs.length,1+count);
    assert.equal(boss.fireCount,2);
    const shot=w.fireballs.at(-1);
    assert.ok(Math.abs(Math.hypot(shot.vx,shot.vz)-speed*1.25)<.001);
    const cd=boss.fireCd;
    Sim.step(w,.05);
    assert.ok(Math.abs(cd-boss.fireCd-.065)<.0001);
  }
});
