const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('../3d/lib/three.min.js');
const source = fs.readFileSync(require('node:path').join(__dirname, '../3d/game.js'), 'utf8');
function gameFunction(name) {
  const start = source.indexOf('function ' + name + '(');
  let depth = 0, end = source.indexOf('{', start);
  const body = end;
  // Function options can contain braces; start parsing at the body for playAction.
  if (name === 'playAction') end = source.indexOf(') {', start) + 2;
  const first = end;
  do { if (source[end] === '{') depth++; if (source[end] === '}') depth--; end++; } while (depth > 0);
  assert.ok(start >= 0 && first >= body);
  return vm.runInNewContext('(' + source.slice(start, end) + ')', { THREE });
}
const resolveRig = gameFunction('resolveRig');
const playAction = gameFunction('playAction');
const alignWeapon = gameFunction('alignWeapon');
const clips = ['Idle', 'Walking_A', 'Running_A', '1H_Melee_Attack_Slice_Horizontal',
  'Dodge_Forward', 'Hit_A', 'Death_A'];
test('fantasy rig resolves distinct walk/run and authored melee/death clips', () => {
  const rig = resolveRig({ animations: clips.map(name => ({ name })) }, {});
  assert.equal(rig.walk, 'Walking_A');
  assert.equal(rig.run, 'Running_A');
  assert.equal(rig.attack, '1H_Melee_Attack_Slice_Horizontal');
  assert.equal(rig.death, 'Death_A');
});
test('missing rig actions are null, never an unrelated first animation', () => {
  assert.equal(resolveRig({ animations: [{ name: 'T-Pose' }] }, {}).attack, null);
});
function character() {
  const root = new THREE.Object3D();
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const name of ['Idle', 'Attack']) actions[name] = mixer.clipAction(
    new THREE.AnimationClip(name, 1, [new THREE.NumberKeyframeTrack('.position[x]', [0, 1], [0, 1])]));
  return { root, mixer, actions };
}
test('repeated attacks explicitly restart the same one-shot', () => {
  const ch = character();
  playAction(ch, 'Attack', { loop: false });
  ch.mixer.update(0.4);
  playAction(ch, 'Attack', { loop: false, restart: true });
  assert.equal(ch.actions.Attack.time, 0);
});
test('locomotion does not restart each frame; action speed is configurable', () => {
  const ch = character();
  playAction(ch, 'Idle', { speed: 1.2 });
  ch.mixer.update(0.2);
  const before = ch.actions.Idle.time;
  playAction(ch, 'Idle', { speed: 0.8 });
  assert.equal(ch.actions.Idle.time, before);
  assert.equal(ch.actions.Idle.getEffectiveTimeScale(), 0.8);
  assert.equal(playAction(ch, 'Missing'), null);
});
test('archer and mage loadouts equip the crossbow/staff with ranged clips', () => {
  assert.match(source, /id: 'scout'.*model: 'rogue'.*attack: '2H_Ranged_Shoot'.*weapon: 'crossbow'/);
  assert.match(source, /id: 'sentinel'.*model: 'mage'.*attack: 'Spellcast_Shoot'.*weapon: 'staff'/);
});
test('KayKit equipment keeps exactly one sword and shield at authored grips', () => {
  const root = new THREE.Group();
  const hand = new THREE.Bone(); hand.name = 'handslotr'; root.add(hand);
  const left = new THREE.Bone(); left.name = 'handslotl'; root.add(left);
  for (const name of ['1H_Sword', '2H_Sword']) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    mesh.name = name; mesh.position.set(0.1, 0.2, 0.3); hand.add(mesh);
  }
  for (const name of ['Round_Shield', 'Badge_Shield', '1H_Sword_Offhand']) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    mesh.name = name; left.add(mesh);
  }
  alignWeapon(root, 'sword', 1);
  assert.equal(hand.children.filter(o => o.visible).length, 1);
  const sword = hand.getObjectByName('1H_Sword');
  assert.deepEqual(sword.position.toArray(), [0.1, 0.2, 0.3]);
  assert.equal(left.children.filter(o => o.visible).length, 1);
});
test('archer crossbow and mage staff keep only the authored ranged weapon', () => {
  function slotRoot(children) {
    const root = new THREE.Group();
    const hand = new THREE.Bone(); hand.name = 'handslot.r'; root.add(hand);
    for (const name of children) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
      mesh.name = name; hand.add(mesh);
    }
    return { root, hand };
  }
  const archer = slotRoot(['1H_Crossbow', '2H_Crossbow', 'Knife']);
  alignWeapon(archer.root, 'crossbow', 1);
  assert.equal(archer.hand.children.filter(o => o.visible).length, 1);
  assert.ok(archer.hand.getObjectByName('2H_Crossbow'));
  assert.equal(archer.hand.getObjectByName('Knife'), undefined);

  const mage = slotRoot(['1H_Wand', '2H_Staff', 'Spellbook']);
  alignWeapon(mage.root, 'staff', 1);
  assert.equal(mage.hand.children.filter(o => o.visible).length, 1);
  assert.ok(mage.hand.getObjectByName('2H_Staff'));
  assert.equal(mage.hand.getObjectByName('Spellbook'), undefined);
});
test('archer and mage play one attack and return to idle', () => {
  const preview = fs.readFileSync(require('node:path').join(__dirname, '../3d/character-preview.js'), 'utf8');
  assert.match(preview, /Archer:'2H_Ranged_Shoot'/);
  assert.match(preview, /Mage:'Spellcast_Shoot'/);
  assert.match(preview, /spec\.attackPreview/);
  assert.match(preview, /attack\.setLoop\(THREE\.LoopOnce, 1\)/);
  assert.match(preview, /'finished'[\s\S]*action\.reset\(\)\.play\(\)\.crossFadeFrom\(attack/);
});
test('toon skinning is enabled on animated surfaces and outline shells', () => {
  const context = { THREE, window: {} };
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../3d/toon.js'), 'utf8'), context);
  const root = new THREE.Group();
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ skinning: true }));
  mesh.bind(new THREE.Skeleton([])); root.add(mesh);
  context.window.Toon.applyToObject(root);
  assert.equal(mesh.material.skinning, true);
  const [outline] = context.window.Toon.addOutlines(root);
  assert.equal(outline.material.skinning, true);
});
test('all replacement GLBs contain rigs, textures and required animation clips', () => {
  const dir = require('node:path').join(__dirname, '../3d/models/fantasy');
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.glb'))) {
    const bytes = fs.readFileSync(require('node:path').join(dir, file));
    assert.equal(bytes.readUInt32LE(0), 0x46546c67, file);
    const model = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    const names = model.animations.map(c => c.name);
    for (const clip of clips) assert.ok(names.includes(clip), file + ': ' + clip);
    assert.ok(model.skins.length > 0, file);
    assert.ok(model.images.every(image => image.bufferView !== undefined), file);
    assert.ok(!model.extensionsRequired?.includes('KHR_draco_mesh_compression'), file);
  }
});
