const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const game = read('3d/game.js');

test('Forge previews clone gameplay models and pause on screen leave', () => {
  const forge = read('3d/ui/forge.js');
  assert.match(forge, /<canvas id="forgeCanvas"/);
  assert.match(forge, /__dk3forge\.createPreview\(entry\)/);
  assert.match(forge, /rotation\.y \+= dt \* 0\.16/);
  assert.match(forge, /prefers-reduced-motion: reduce/);
  assert.match(forge, /screenleave[\s\S]*cancelAnimationFrame\(frame\)/);
  assert.match(game, /window\.__dk3forge\.createPreview = function/);
});

test('home launches once and has no Bestiary controls', () => {
  assert.match(read('mobile.html'), /history\.replaceState\(history\.state, '', clean\.href\)/);
  assert.match(read('3d/ui/menu.js'), /sessionStorage\.setItem\('dk3_pending_config'/);
  assert.match(read('3d/ui/menu.js'), /launch: '1', loadout: hero\.loadout, map/);
  assert.match(game, /for \(const key of \['launch', 'loadout', 'map'\]\) clean\.searchParams\.delete\(key\)/);
  assert.doesNotMatch(read('3d/ui/menu.js'), /bestiary/i);
  assert.doesNotMatch(read('3d/index.html'), /bestiary/i);
});

test('four named enemy families use distinct replacement GLBs', () => {
  const models = ['Wolf.glb', 'Bear.glb', 'OrcWarrior.glb', 'Monster.glb', 'Dragon.glb', 'DragonEvolved.glb'];
  for (const filename of models) {
    const bytes = fs.readFileSync(path.join(root, '3d/models/fantasy/creatures', filename));
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF', filename);
    const data = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    assert.ok(data.meshes.length, filename);
    assert.ok(!data.extensionsRequired?.includes('KHR_draco_mesh_compression'), filename);
    assert.ok(!data.extensionsRequired?.includes('EXT_meshopt_compression'), filename);
  }
  for (const name of ['wolf', 'bear', 'orcNew', 'reaverNew', 'dragonNew', 'dragonEvolved']) {
    assert.match(game, new RegExp(name + ': [^\\n]+\\.glb'));
  }
});

test('animated replacements include their gameplay clips; the bear is explicitly static', () => {
  const clips = {
    'Wolf.glb': ['AnimalArmature|Idle', 'AnimalArmature|Gallop', 'AnimalArmature|Attack'],
    'OrcWarrior.glb': ['CharacterArmature|Idle', 'CharacterArmature|Run',
      'CharacterArmature|Weapon', 'CharacterArmature|Death'],
    'Monster.glb': ['Idle1_Action', 'Walk1_Action', 'Punch_Action', 'Death_Action'],
    'Dragon.glb': ['Dragon_Flying', 'Dragon_Death'],
    'DragonEvolved.glb': ['CharacterArmature|Flying_Idle', 'CharacterArmature|Death'],
  };
  for (const [filename, expected] of Object.entries(clips)) {
    const bytes = fs.readFileSync(path.join(root, '3d/models/fantasy/creatures', filename));
    const data = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    const names = data.animations.map(clip => clip.name);
    for (const clip of expected) assert.ok(names.includes(clip), `${filename}: ${clip}`);
  }
  const bear = fs.readFileSync(path.join(root, '3d/models/fantasy/creatures/GrizzlyBear.glb'));
  const bearData = JSON.parse(bear.toString('utf8', 20, 20 + bear.readUInt32LE(12)));
  const bearClips = (bearData.animations || []).map(clip => clip.name);
  for (const clip of ['Bear_Idle', 'Bear_Walk', 'Bear_Attack', 'Bear_Death']) {
    assert.ok(bearClips.includes(clip), `GrizzlyBear.glb: ${clip}`);
  }
});

test('stronger, larger grey wolf and mutant variants spawn and appear in the Forge', () => {
  const maps = read('3d/maps.js');
  for (const [type, name, model, map] of [
    ['alphaWolf', 'Alpha Grey Wolf', 'wolf', 'winterfell'],
    ['greaterBrute', 'Greater Mutant Weaver', 'reaverNew', 'forge'],
  ]) {
    assert.match(game, new RegExp(type + ': \\{ model: \\x27' + model + '\\x27'));
    assert.match(game, new RegExp('name: \\x27' + name + '\\x27'));
    assert.match(maps, new RegExp('enemies: \\[[^\\]]*\\x27' + type + '\\x27'));
  }
  assert.match(game, /name: 'Grey Wolf'/);
  assert.match(game, /name: 'Mutant Weaver'/);
  assert.doesNotMatch(game, /White Wolf|Frost Reaver|Frost Weaver/);
  assert.match(game, /Object\.keys\(enemyTypes\)\.map\(type =>/);
  assert.match(game, /const t = ENEMY_TYPES\[type\]/);
});

test('resting joystick is visible in play and attack controls retain full hit zones at reduced opacity', () => {
  const html = read('3d/index.html');
  assert.match(html, /#btnAttack \{ opacity: 0\.35; \}/);
  assert.match(html, /#btnDash, #btnPotion \{ opacity: 0\.25; \}/);
  assert.match(html, /#btnAbility \{ opacity: 0\.5; \}/);
  assert.match(html, /body:not\(\.inGame\) #joyBase/);
  assert.doesNotMatch(html, /#joyBase \{[^}]*display: none/);
  assert.match(game, /function hideJoystick\(\)[\s\S]*removeProperty\('left'\)/);
  assert.match(game, /if \(inCircle\(p, attackBtn\(\)\)\) \{ beginCharge\(/);
});
