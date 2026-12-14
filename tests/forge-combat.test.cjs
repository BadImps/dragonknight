const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const base = path.join(__dirname, '..');
const game = fs.readFileSync(path.join(base, '3d/game.js'), 'utf8');
const forge = fs.readFileSync(path.join(base, '3d/ui/forge.js'), 'utf8');
const preview = fs.readFileSync(path.join(base, '3d/character-preview.js'), 'utf8');
const selection = fs.readFileSync(path.join(base, 'character-select.html'), 'utf8');

function extract(name) {
  const start = game.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' exists');
  const brace = game.indexOf('{', start);
  let end = brace, depth = 0;
  do {
    if (game[end] === '{') depth++;
    if (game[end] === '}') depth--;
    end++;
  } while (depth && end < game.length);
  return game.slice(start, end);
}

test('forge contains exactly the five selectable heroes, not legacy variants', () => {
  const markers = game.match(/\/\* FORGE INDEX DATA START[\s\S]*?\/\* FORGE INDEX DATA END \*\//)[0];
  const context = { window: {}, GameMaps: { MAPS: [] } };
  vm.runInNewContext(markers + '\nthis.data = { LOADOUTS, ENEMY_TYPES, DRAGON_TYPES, buildForgeIndex };', context);
  const result = context.data.buildForgeIndex(context.data.LOADOUTS, context.data.ENEMY_TYPES, context.data.DRAGON_TYPES, []);
  assert.deepEqual(Array.from(result.heroes, h => h.id), ['classic', 'auric', 'auricf', 'scout', 'sentinel']);
});

test('forge shows class combat stats, not internal model, loadout or clip names', () => {
  assert.match(forge, /Movement speed/);
  assert.match(forge, /Attack hit/);
  assert.match(forge, /Defence/);
  assert.match(forge, /Range/);
  assert.doesNotMatch(forge, /cell\('(?:Model|Loadout|Idle|Attack)'/);
  assert.doesNotMatch(forge, /entry\.modelFile|entry\.rig/);
});

test('five heroes have distinct, playable combat profiles used in movement and damage', () => {
  assert.match(game, /const CLASS_STATS\s*=/);
  assert.match(game, /const speed = player\.dashTime > 0 \? 21 : currentStats\(\)\.moveSpeed;/);
  assert.match(game, /const range = currentStats\(\)\.attackRange, arc = 2\.1;/);
  assert.match(game, /let reduced = dmg \* \(1 - currentDefence\(\)\);/);
  assert.match(game, /function currentStats\(\) \{[\s\S]*return s;/);
});

test('Sylvara is dark and equips both authored knives in game and selection', () => {
  assert.match(game, /id: 'auricf'[^\n]*weapon: 'dual-knives'[^\n]*tint: '#[0-9a-f]{6}'/);
  assert.match(game, /Dualwield_Melee_Attack_Slice/);
  assert.match(game, /Knife_Offhand/);
  assert.match(preview, /Knife_Offhand/);
  assert.match(selection, /id:'sylvara'[^\n]*weapon:'dual-knives'/);
});

test('archer arrow and mage fireball travel, collide with enemies and dispose separately from dragon fireballs', () => {
  assert.match(game, /function spawnHeroProjectile\(/);
  assert.match(game, /new THREE\.SphereGeometry\(0\.45, 16, 12\), \/\/ a smaller fireball/);
  assert.match(game, /owner: 'hero'/);
  assert.match(game, /owner: 'enemy'/);
  assert.match(game, /function updateHeroProjectiles\(/);
  assert.match(game, /damageEnemy\(e, p\.damage/);
  assert.match(game, /p\.owner === 'enemy'/);
  assert.match(game, /p\.owner === 'hero'/);
});

test('arrow hits the first enemy once; cone splashes multiple enemies without hurting allies', () => {
  const enemies = [
    { x: 2, z: 0, r: 0.5, dead: false },
    { x: 2.5, z: 0.35, r: 0.5, dead: false },
    { x: -3, z: 0, r: 0.5, dead: false },
  ];
  const hits = [];
  const ctx = {
    enemies, ARENA_R: 76,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    damageEnemy: (e, dmg) => hits.push([e, dmg]),
    burst: () => {},
    Math,
  };
  const update = vm.runInNewContext('(' + extract('updateHeroProjectiles') + ')', ctx);
  const projectile = kind => ({
    owner: 'hero', kind, x: 0, z: 0, vx: 20, vz: 0, r: 0.4, damage: 15,
    travelled: 0, range: 20, life: 1, hits: new Set(),
    mesh: { position: { set() {} }, scale: { setScalar() {} } },
  });
  const arrow = projectile('crossbow');
  update(arrow, 0.15);
  assert.equal(hits.length, 1);
  assert.equal(hits[0][0], enemies[0]);
  assert.equal(arrow.life, 0);
  hits.length = 0;
  const cone = projectile('staff');
  update(cone, 0.15);
  assert.equal(hits.length, 2);
  update(cone, 0.15);
  assert.equal(hits.length, 2, 'cone must not hit the same enemy twice');
});

test('the strike flourish is billboarded so it stays visible in every facing direction', () => {
  assert.match(game, /slashFx\.quaternion\.copy\(camera\.quaternion\);/);
  assert.match(game, /slashFx\.rotateZ\(/);
  assert.doesNotMatch(game, /slashFx\.rotation\.y = facing/);
});
