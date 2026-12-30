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
  const context = { window: {}, GameMaps: { MAPS: [] },Regional:require('../3d/regional.js') };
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
  assert.match(game, /!_sharedOrbGeos\.has\(o\.geometry\)/);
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
    state: { town: false },
    combatGround: () => 0,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    damageEnemy: (e, dmg) => hits.push([e, dmg]),
    burst: () => {},
    Math,
  };
  const update = vm.runInNewContext(extract('inSweep') + '\n(' + extract('updateHeroProjectiles') + ')', ctx);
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
  cone.skill = { name: 'Pyroblast' };
  update(cone, 0.15);
  assert.equal(hits.length, 2);
  update(cone, 0.15);
  assert.equal(hits.length, 2, 'cone must not hit the same enemy twice');
});

function effects() {
  const THREE = require('../3d/lib/three.min.js');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(44,1,.5,220);
  camera.position.set(0,21,16);
  camera.lookAt(0,.6,0);
  camera.updateMatrixWorld();
  const context = {window:{},THREE};
  vm.runInNewContext(fs.readFileSync(path.join(base,'3d/combat-fx.js'),'utf8'),context);
  const fx = context.window.CombatFX.create(scene,camera);
  return {fx,scene,camera,THREE,mesh:scene.children[0]};
}

test('melee sweeps remain visible at all facings and stay within their reach', () => {
  const {fx,camera,mesh,THREE} = effects();
  for(let i=0;i<8;i++){
    fx.clear();
    fx.strike(0,0,i*Math.PI/4,4.2,'sword');
    for(let frame=0;frame<6;frame++){fx.update(.016);fx.finish(.016)}
    const bounds = new THREE.Box3();
    for(let j=0;j<mesh.geometry.drawRange.count;j++){
      const p = new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,j);
      assert.ok(Math.hypot(p.x,p.z)<=4.2);
      bounds.expandByPoint(p.project(camera));
    }
    const size = bounds.getSize(new THREE.Vector3());
    assert.ok(size.x>.12 && size.y>.1, `edge-on swing ${i}`);
  }
});

test('overlapping impacts restore the original emissive tint and reuse a bounded batch', () => {
  const {fx,scene,mesh,THREE} = effects();
  const foe = new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshToonMaterial({emissive:0x234567}));
  for(let i=0;i<100;i++){
    fx.flash(foe,0xffffff,.12);
    fx.impact(0,1,0,0xff3322,true);
    fx.update(.01);fx.finish(.01);
    assert.ok(mesh.geometry.drawRange.count<=mesh.geometry.attributes.position.count);
  }
  assert.notEqual(foe.material.emissive.getHex(),0x234567);
  for(let i=0;i<60;i++){fx.update(.016);fx.finish(.016)}
  assert.equal(foe.material.emissive.getHex(),0x234567);
  assert.equal(scene.children.length,1);
  assert.equal(mesh.visible,false);
});

test('dash warning follows the locked target and ends at reachable travel distance', () => {
  const {fx,mesh,THREE} = effects();
  const dash={phase:'warning',time:.5,targetX:30,targetZ:0};
  fx.update(.016,true);
  fx.dragon({type:'ice',x:0,z:0,speed:4,r:3,dash},{x:0,z:20});
  fx.finish(.016);
  const bounds=new THREE.Box3();
  for(let i=0;i<mesh.geometry.drawRange.count;i++){
    bounds.expandByPoint(new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i));
  }
  assert.ok(Math.abs(bounds.max.x-(24*.35+3))<.01);
  assert.equal(bounds.max.z,3);
  assert.equal(bounds.min.z,-3);
});
