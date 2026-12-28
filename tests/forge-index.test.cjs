const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const gameSource = fs.readFileSync(path.join(root, '3d/game.js'), 'utf8');

function forgeData() {
  const start = gameSource.indexOf('/* FORGE INDEX DATA START');
  const end = gameSource.indexOf('/* FORGE INDEX DATA END */');
  assert.ok(start >= 0 && end > start, 'forge index data block markers exist');
  const code = gameSource.slice(start, end);
  const context = { window: { __dk3forge: {} }, console,Regional:require('../3d/regional.js') };
  vm.runInNewContext(
    code + '\nthis.api = { LOADOUTS, ENEMY_TYPES, DRAGON_TYPES, buildForgeIndex, FORGE_INDEX };',
    context);
  return context.api;
}

const mapsContext={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'3d/maps.js'),'utf8'),mapsContext);
const MAPS=mapsContext.window.GameMaps.MAPS;

const api = forgeData();
const Progress = require('../3d/progression.js');
const index = api.buildForgeIndex(api.LOADOUTS, api.ENEMY_TYPES, api.DRAGON_TYPES, MAPS, Progress.MINIBOSSES);
const heroById = id => index.heroes.find(h => h.id === id);
const enemyById = id => index.enemies.find(e => e.id === id);

test('Hero\'s Index lists the five playable heroes with combat stats', () => {
  assert.equal(index.heroes.length, 5);
  assert.deepEqual([...index.heroes.map(h => h.id)], ['classic', 'auric', 'auricf', 'scout', 'sentinel']);
  for (const hero of index.heroes) {
    assert.ok(hero.name, hero.id + ' has a name');
    assert.ok(hero.className, hero.id + ' has a class');
    assert.ok(hero.modelFile.endsWith('.glb'), hero.id + ' names its model file');
    assert.ok(hero.weaponLabel, hero.id + ' names its weapon');
    assert.ok(hero.height > 0, hero.id + ' has a height');
    assert.ok(hero.blurb, hero.id + ' has a description');
    assert.ok(hero.rig && hero.rig.attack, hero.id + ' names its attack clip');
    assert.ok(hero.rig.idle, hero.id + ' names its idle clip');
    assert.ok(hero.stats.moveSpeed > 0 && hero.stats.attackRange > 0 && hero.stats.attackDamage > 0);
  }
});

test('named warband heroes carry class, level, title and home battlefield', () => {
  const vex = heroById('scout');
  assert.equal(vex.name, 'Vexmourn');
  assert.equal(vex.className, 'Archer');
  assert.equal(vex.level, 1);
  assert.equal(vex.title, 'The Unseen Arrow');
  assert.equal(vex.modelFile, 'Rogue.glb');
  assert.equal(vex.weapon, 'crossbow');
  assert.equal(vex.rig.attack, '2H_Ranged_Shoot');
  assert.equal(vex.rig.idle, '2H_Ranged_Aiming');
  assert.equal(vex.zone, 'WinterFell');

  const zeph = heroById('sentinel');
  assert.equal(zeph.name, 'Zephyrax');
  assert.equal(zeph.className, 'Mage');
  assert.equal(zeph.modelFile, 'Mage.glb');
  assert.equal(zeph.weapon, 'staff');
  assert.equal(zeph.rig.attack, 'Spellcast_Shoot');
  assert.equal(zeph.zone, 'Castleville');

  assert.equal(heroById('classic').name, 'Aeloria');
  assert.equal(heroById('classic').className, 'Knight');
  assert.equal(heroById('auric').name, 'Tharok');
  assert.equal(heroById('auricf').name, 'Sylvara');
});

test('no hero in the index uses an enemy skeleton model', () => {
  for (const hero of index.heroes) {
    assert.doesNotMatch(hero.modelFile, /^Skeleton_/i, hero.name + ' must not be a skeleton');
  }
});

test('Enemy\'s Index lists every enemy and dragon boss with battle stats', () => {
  assert.equal(index.enemies.length, 27);
  for (const enemy of index.enemies) {
    assert.ok(enemy.name, enemy.id + ' has a name');
    assert.ok(enemy.role, enemy.id + ' has a role');
    assert.ok(enemy.blurb, enemy.id + ' has a description');
    assert.ok(enemy.hp > 0 && enemy.speed > 0 && enemy.damage > 0, enemy.id + ' has combat stats');
    assert.ok(enemy.xp > 0 && enemy.gold > 0, enemy.id + ' has rewards');
    assert.ok(enemy.foundIn.length > 0, enemy.id + ' is found somewhere');
  }
  const dragons = index.enemies.filter(e => e.boss);
  assert.deepEqual([...dragons.map(d => d.name)], ['Arcane Dragon', 'Ash Dragon', 'Sand King Dragon', 'Storm Dragon', 'Ice Dragon', 'Black Dragon']);
  assert.deepEqual([...dragons.map(d => d.hp)], [806, 1495, 806, 1495, 1716, 1495]);
  const minibosses = ['stoneTroll','fireGolemBoss','desertWorm','giantCrab','iceYeti','darkKnightBoss'];
  for (const id of minibosses) {
    const e = enemyById(id);
    assert.equal(e.boss, false, id + ' is a miniboss, not a dragon boss');
    assert.equal(e.foundIn.length, 1, id + ' is found in one map');
  }
  assert.deepEqual(minibosses.map(id => enemyById(id).foundIn[0]), ['Highland Q','Forged','Desert Lands','Stormwall City','WinterFell','Castleville']);
});

test('skeleton enemies stay in the Enemy\'s Index with their GLB models', () => {
  const scout = enemyById('goblin');
  assert.equal(scout.name, 'Bone Scout');
  assert.equal(scout.modelFile, 'Skeleton_Minion.glb');
  assert.equal(scout.hp, 26);
  const sentinel = enemyById('soldier');
  assert.equal(sentinel.name, 'Undead Sentinel');
  assert.equal(sentinel.modelFile, 'Skeleton_Warrior.glb');
  assert.equal(sentinel.hp, 48);
  assert.equal(enemyById('brute').modelFile, 'Monster.glb');
  assert.equal(enemyById('greaterBrute').modelFile, 'Monster.glb');
  assert.equal(enemyById('wolf').modelFile, 'Wolf.glb');
  assert.equal(enemyById('alphaWolf').modelFile, 'Wolf.glb');
  assert.equal(enemyById('bear').modelFile, 'GrizzlyBear.glb');
  assert.equal(enemyById('orc').modelFile, 'OrcCook.glb');
  for (const [base, elite] of [['wolf', 'alphaWolf'], ['brute', 'greaterBrute']]) {
    assert.equal(enemyById(elite).height,enemyById(base).height*1.5);
    for (const key of ['height', 'hp', 'damage', 'xp', 'gold'])
      assert.ok(enemyById(elite)[key] > enemyById(base)[key], `${elite} ${key}`);
  }
  assert.equal(enemyById('wolf').rig.attack, 'AnimalArmature|Attack');
  assert.equal(enemyById('wolf').weaponLabel, 'Bite');
  assert.ok(enemyById('goblin').rig.attack, 'humanoid enemies name their attack clip');
});

test('regional models are self-contained and rigged creatures have movement clips',()=>{
  for(const id of Object.keys(require('../3d/regional.js').files)){
    const folder='fantasy/creatures';
    const bytes=fs.readFileSync(path.join(root,'3d/models',folder,enemyById(id).modelFile));
    assert.equal(bytes.toString('ascii',0,4),'glTF');
    assert.equal(bytes.readUInt32LE(8),bytes.length);
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    assert.ok(gltf.meshes.length && gltf.buffers.every(b=>!b.uri));
    assert.equal(enemyById(id).modelFile,require('../3d/regional.js').files[id]+'.glb');
    assert.ok(gltf.images.every(image=>image.bufferView!=null),id);
    if(id==='orc'||id==='thornBoar'){
      assert.ok(gltf.skins[0].joints.length>=4,id);
      for(const motion of id==='orc'?['idle','walk','attack','hurt']:['walk']){
        const clip=gltf.animations.find(c=>c.name===motion);
        assert.ok(clip?.samplers.some(s=>gltf.accessors[s.output].count>1),id+' '+motion);
      }
    }else{
      const pos=gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
      assert.equal(pos.componentType,5126);
      assert.equal(pos.type,'VEC3');
      assert.ok(pos.count>1000,id);
    }
  }
});

test('found-in battlefields follow the map enemy palettes', () => {
  for(const [id,spec] of Object.entries(require('../3d/regional.js').stats)){
    assert.deepEqual([...enemyById(id).foundIn],[MAPS.find(m=>m.id===spec.home).name]);
    assert.equal(require('../3d/sim/coop.js').ENEMY_STATS[id].name,spec.name);
  }
  assert.deepEqual([...enemyById('bear').foundIn], ['WinterFell']);
  assert.deepEqual([...enemyById('ice').foundIn], ['WinterFell']);
  const sim = require('../3d/sim/coop.js');
  const gear = vm.runInNewContext(fs.readFileSync(path.join(root,'3d/equipment.js'),'utf8') + '\nwindow.Equipment', {window:{}});
  const trophies = new Set();
  assert.deepEqual([...MAPS.map(m => m.boss)], ['dragon','wyrm','sandKing','storm','ice','black']);
  for (const map of MAPS) {
    const boss = enemyById(map.boss);
    assert.deepEqual([...boss.foundIn], [map.name]);
    assert.equal(sim.ENEMY_STATS[map.boss].name, boss.name);
    assert.equal(sim.ENEMY_STATS[map.boss].hp, boss.hp);
    assert.ok(Progress.fireballDamage(map.boss) > 0);
    const drop = gear.combatDrop(api.DRAGON_TYPES[map.boss].loot, {}, () => .99);
    assert.ok(drop && gear.trophy(drop));
    trophies.add(gear.trophy(drop));
  }
  assert.equal(trophies.size, 6);
  assert.ok(enemyById('goblin').foundIn.includes('Highland Q'));
  assert.ok(!enemyById('goblin').foundIn.includes('WinterFell'));
  assert.ok(!enemyById('goblin').foundIn.includes('Forged'));
});

test('dragon stats in the index are the stats spawnDragon actually uses', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(api.DRAGON_TYPES).map(([k, d]) => [k, [d.hp, d.damage, d.xp, d.gold]])),
    { dragon: [806, 28, 120, 80], wyrm: [1495, 35.84, 250, 150], sandKing: [806, 28, 120, 80], storm: [1495, 35.84, 250, 150],
      ice: [1716, 32.48, 280, 170], black: [1495, 35.84, 250, 150] });
  assert.match(gameSource, /DRAGON_TYPES\[kind\]/, 'spawnDragon reads DRAGON_TYPES');
  assert.equal(api.FORGE_INDEX.heroes.length, 5, 'runtime index is built for the Forge page');
  assert.equal(api.FORGE_INDEX.enemies.length, 27);
});

test('Forge page is a two-tab index screen inside the main menu', () => {
  const forge = fs.readFileSync(path.join(root, '3d/ui/forge.js'), 'utf8');
  assert.match(forge, /Hero's Index/);
  assert.match(forge, /Enemy's Index/);
  assert.match(forge, /role="tablist"/);
  assert.match(forge, /id="forge-back"/);
  assert.match(forge, /__dk3forge\.INDEX|forge\.INDEX|\.INDEX/);
  assert.match(forge, /setLoadout\(/, 'selecting a hero still equips its loadout');
  assert.match(forge, /Router\.show\(SCREENS\.MENU\)/, 'Back returns to the main menu');

  const state = fs.readFileSync(path.join(root, '3d/ui/state.js'), 'utf8');
  assert.match(state, /FORGE: 'forge'/);
  const main = fs.readFileSync(path.join(root, '3d/ui/main.js'), 'utf8');
  assert.match(main, /createForgeScreen/);
  assert.match(main, /SCREENS\.FORGE/);

  const showForge = gameSource.match(/window\.__dk3\.showForge = function \(\) \{([\s\S]*?)\n\};/)?.[1] || '';
  assert.match(showForge, /Router\.show\('forge'\)/, 'Character Forge button opens the index');

  const css = fs.readFileSync(path.join(root, '3d/ui/menu.css'), 'utf8');
  for (const token of ['.forge-card', '.forge-tabs', '.forge-tab', '.forge-item', '.forge-detail']) {
    assert.ok(css.includes(token), 'forge style present: ' + token);
  }
  assert.match(css, /\.forge-card \{[^}]*height: calc\(100dvh - 40px\)/, 'forge card fits the phone viewport');
  assert.match(css, /\.forge-card \{[^}]*box-sizing: border-box/, 'border-box caps padding too, so Back cannot be overlapped');
});

test('each of the five heroes carries its special ability in the index', () => {
  assert.equal(heroById('classic').ability, 'Divine Shield');
  assert.equal(heroById('auric').ability, 'Stone Berserker');
  assert.equal(heroById('auricf').ability, 'Vanish');
  assert.equal(heroById('scout').ability, 'Hunter & Prey');
  assert.equal(heroById('sentinel').ability, 'Life Barrier');
  for (const hero of index.heroes) {
    assert.ok(hero.abilityDesc, hero.id + ' names its ability description');
  }
});
