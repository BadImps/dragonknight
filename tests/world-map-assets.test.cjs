const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const mapAssets = read('3d/map-assets.js');
const maps = read('3d/maps.js');
const html = read('3d/index.html');

function manifest() {
  const start = mapAssets.indexOf('const MANIFEST = {');
  assert.ok(start >= 0, 'manifest declaration');
  const open = mapAssets.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < mapAssets.length; i++) {
    if (mapAssets[i] === '{') depth++;
    else if (mapAssets[i] === '}' && --depth === 0) {
      return vm.runInNewContext('(' + mapAssets.slice(open, i + 1) + ')');
    }
  }
  throw new Error('unterminated manifest');
}

test('world asset manifest lists 78 unique CC0 GLBs including playable wildlife clips', () => {
  const entries = Object.entries(manifest());
  assert.equal(entries.length, 78);
  const files = new Set();
  for (const [key, rel] of entries) {
    assert.match(key, /^[a-zA-Z0-9]+$/, key);
    assert.match(rel, /^[a-z]+\/[A-Za-z0-9]+\.glb$/, rel);
    assert.ok(!files.has(rel), 'duplicate path ' + rel);
    files.add(rel);
    const full = path.join(root, '3d/models/world', rel);
    assert.ok(fs.existsSync(full), 'missing ' + rel);
    const bytes = fs.readFileSync(full);
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF', rel);
    const jsonLength = bytes.readUInt32LE(12);
    const data = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
    assert.ok(data.meshes?.length, rel + ' has meshes');
    if (['cow','donkey','horse','deer','stag'].includes(key)) {
      assert.ok(data.skins?.length, key);
      for(const clip of ['Idle','Eating']) assert.ok(data.animations.some(a=>a.name.endsWith('|'+clip)),key+' '+clip);
    }
    assert.ok(!data.extensionsRequired?.includes('KHR_draco_mesh_compression'), rel);
    assert.ok(!data.extensionsRequired?.includes('EXT_meshopt_compression'), rel);
  }
});

test('all six battlefields route their props through the authored asset layer', () => {
  for (const id of ['highland', 'forge', 'desert', 'stormwall', 'winterfell', 'castleville']) {
    assert.match(maps, new RegExp("id: '" + id + "'", 'i'));
  }
  for (const fn of ['addRuins', 'addBuildings', 'addSignature', 'addTrees',
    'addRocks', 'addMountains', 'addKeep', 'addVillageLife', 'addGroundCover']) {
    const body = maps.slice(maps.indexOf('function ' + fn));
    assert.match(body.slice(0, body.indexOf('\n  function ', 1)), /placeAsset|placeGroups|scatterProps/,
      fn + ' uses authored assets');
  }
  assert.match(mapAssets, /assets\.size/);
  assert.match(mapAssets, /GameMapAssets = \(\(\) =>/);
  assert.match(mapAssets, /fall back to their\s+procedural geometry/);
  assert.match(mapAssets, /preload, has, info, place, dispose/);
});

test('cel grading washes toward the biome tint and shades after the wash', () => {
  const wash = mapAssets.slice(mapAssets.indexOf('function washGeometry'), mapAssets.indexOf('function cleanGeometry'));
  assert.match(wash, /attr\.setXYZ\(i,/);
  assert.match(wash, /target\.r - attr\.getX\(i\)\) \* a/);
  assert.match(wash, /needsUpdate = true/);

  const place = mapAssets.slice(mapAssets.indexOf('function place('), mapAssets.indexOf('function dispose'));
  const washAt = place.indexOf('washGeometry(geometry, tint, opt.wash)');
  const shadeAt = place.indexOf('material.color.multiplyScalar(opt.shade)');
  assert.ok(washAt >= 0 && shadeAt > washAt, 'shade runs after the wash');
  assert.match(place, /if \(opt\.shade !== undefined && !part\.glow\)/);
  assert.match(place, /new THREE\.InstancedMesh\(geometry, material, items\.length\)/);
  assert.match(place, /mesh\.castShadow = opt\.shadow !== false && !part\.glow/);
});

test('each biome grades buildings, stone, foliage and mountains with cel shading', () => {
  const art = maps.slice(maps.indexOf('const ART = {'), maps.indexOf('function art('));
  for (const id of ['highland', 'forge', 'desert', 'stormwall', 'winterfell', 'castleville']) {
    const start = art.indexOf(id + ': {');
    assert.ok(start >= 0, id);
    const block = art.slice(start, art.indexOf('}', start));
    for (const key of ['washBuild', 'washStone', 'shadeBuild', 'shadeStone']) {
      assert.match(block, new RegExp(key + ': (?:0?\\.\\d+|1)\\b'), id + ' ' + key);
    }
  }
  assert.match(maps, /wash: a\.washLeaf, shade: a\.shadeLeaf/);
  assert.match(maps, /wash: a\.washMountain,[\s\S]{0,80}shade: a\.shadeMountain/);
});

test('map-assets loads before maps and both before the game loop', () => {
  const order = ['toon.js', 'map-assets.js', 'villagers.js', 'maps.js', 'game.js']
    .map(file => html.indexOf(file + '?v='));
  assert.ok(order.every(i => i >= 0), 'all scripts present');
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(html, /map-assets\.js\?v=\d+/);
  assert.match(html, /villagers\.js\?v=\d+/);
  assert.match(html, /maps\.js\?v=\d+/);
  for (const file of ['3d/online.html', '3d/battlefield.html']) {
    const page = read(file);
    const seq = ['map-assets.js', 'villagers.js', 'maps.js'].map(name => page.indexOf(name + '?v='));
    assert.ok(seq.every(i => i >= 0), file + ' scripts present');
    assert.deepEqual(seq, [...seq].sort((a, b) => a - b), file + ' script order');
  }
});

test('living settlement people are three CC0 skinned vertex-coloured rigs', () => {
  const start = mapAssets.indexOf('const PEOPLE = {');
  assert.ok(start >= 0, 'PEOPLE declaration');
  const open = mapAssets.indexOf('{', start);
  const people = vm.runInNewContext('(' + mapAssets.slice(open, mapAssets.indexOf('}', open) + 1) + ')');
  assert.deepEqual(Object.keys(people).sort(), ['farmer', 'townsman', 'woman']);
  let total = 0;
  for (const [key, rel] of Object.entries(people)) {
    assert.equal(rel, 'living/people/' + key + '.glb');
    const full = path.join(root, '3d/models/world', rel);
    assert.ok(fs.existsSync(full), 'missing ' + rel);
    const bytes = fs.readFileSync(full);
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
    const data = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    assert.equal(data.meshes.length, 1, key + ' single mesh');
    assert.equal(data.skins.length, 1, key + ' single skin');
    assert.equal(data.images?.length || 0, 0, key + ' no textures');
    assert.equal(data.animations?.length || 0, 0, key + ' static bind pose');
    const joints = data.skins[0].joints.map(i => data.nodes[i].name);
    for (const bone of ['Root', 'Hips', 'Chest', 'Head', 'UpperArm.L', 'UpperArm.R',
      'LowerArm.L', 'Hand.L', 'Hand.R', 'UpperLeg.L', 'UpperLeg.R', 'LowerLeg.L', 'LowerLeg.R', 'Foot.L', 'Foot.R']) {
      assert.ok(joints.includes(bone), key + ' bone ' + bone);
    }
    for (const prim of data.meshes[0].primitives) {
      for (const attr of ['JOINTS_0', 'WEIGHTS_0', 'COLOR_0', 'POSITION', 'NORMAL']) {
        assert.ok(prim.attributes[attr] !== undefined, key + ' ' + attr);
      }
      assert.equal(prim.attributes.TEXCOORD_0, undefined, key + ' untextured');
    }
    assert.ok(!data.extensionsRequired?.includes('KHR_draco_mesh_compression'), rel);
    total++;
  }
  assert.equal(total, 3);
  assert.match(mapAssets, /preload, has, info, place, dispose/);
  assert.match(mapAssets, /person, roamer, animal, hasPerson/);
});

test('every map installs living villagers and forwards the combat threat flag', () => {
  const villagers = read('3d/villagers.js');
  for (const mapId of ['highland', 'forge', 'desert', 'stormwall', 'winterfell', 'castleville']) {
    const start = villagers.indexOf(mapId + ': {');
    assert.ok(start >= 0, 'PLAN ' + mapId);
    const block = villagers.slice(start, villagers.indexOf('\n    },', start));
    assert.match(block, /staff: \[/, mapId + ' staff');
    assert.match(block, /residents: [1-9]/, mapId + ' residents');
  }
  assert.match(maps, /GameVillagers\?\.install\(root, m, \{/);
  assert.match(maps, /villagers,\s+setThreat: on => \{ villagers\?\.setThreat\?\.\(on\); \}/);
  assert.match(maps, /update: \(time, px, pz\) => \{\s+villagers\?\.update\?\.\(time\);/);
  const game = read('3d/game.js');
  assert.match(game, /currentMap\.setThreat\(state\.waveState === 'spawning' \|\| state\.waveState === 'fighting'\)/);
  assert.match(read('3d/net/online.js'), /currentMap\?\.setThreat\?\.\(/);
});

test('all maps retain live grass shaders and the correct boundary without imported artwork', () => {
  const THREE = require('../3d/lib/three.min.js');
  const context = new Proxy({}, {
    get: (_, key) => key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {},
  });
  const sandbox = { THREE, window: {}, document: { createElement: () => ({ getContext: () => context }) } };
  vm.createContext(sandbox);
  vm.runInContext(read('3d/vale.js'), sandbox);
  sandbox.Vale = sandbox.window.Vale;
  vm.runInContext(read('3d/toon.js'), sandbox);
  vm.runInContext(maps, sandbox);
  const { GameMaps } = sandbox.window;
  const previousCounts = { highland: 4300, forge: 500, desert: 620, stormwall: 450, winterfell: 1750, castleville: 1450 };
  let addedTufts = 0;
  for (const palette of GameMaps.MAPS) {
    const scene = new THREE.Scene();
    const map = GameMaps.build(scene, palette.id, 76, () => 0.42);
    assert.equal(typeof map.setThreat, 'function', palette.id + ' threat hook');
    map.setThreat(true);
    map.setThreat(false);
    const grass = map.root.getObjectByName('moving-grass');
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>' };
    grass.children[0].material.onBeforeCompile(shader);
    map.update(5, 12, -16);
    const count = grass.children.reduce((total, batch) => total + batch.count, 0);
    const extraGrass = palette.extraGrass;
    palette.extraGrass = 0;
    const baseline = GameMaps.build(scene, palette.id, 76, () => 0.42);
    palette.extraGrass = extraGrass;
    const baselineCount = baseline.root.getObjectByName('moving-grass').children
      .reduce((total, batch) => total + batch.count, 0);
    assert.ok(baselineCount > previousCounts[palette.id] * 2, palette.id);
    assert.equal(count - baselineCount, extraGrass, palette.id);
    addedTufts += count - baselineCount;
    GameMaps.dispose(baseline, scene);
    const matrix = new THREE.Matrix4();
    const origin = new THREE.Vector3();
    for (const batch of grass.children) {
      assert.ok(batch.frustumCulled, palette.id);
      for (let i = 0; i < batch.count; i++) {
        batch.getMatrixAt(i, matrix);
        const { x, z } = origin.setFromMatrixPosition(matrix);
        const onSideStreet = palette.lanes.some(lane =>
          Math.min(Math.abs(x - lane), Math.abs(z - lane)) < palette.laneHalf);
        assert.ok(!onSideStreet && Math.hypot(x, z) > 11 && Math.hypot(x, z) <= 75, palette.id);
        const pond = map.pond;
        assert.ok(Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz) >= 1, palette.id);
        assert.ok(batch.geometry.boundingSphere.containsPoint(origin), palette.id);
      }
    }
    assert.equal(shader.uniforms.uTime.value, 5, palette.id);
    assert.deepEqual(shader.uniforms.uPlayer.value.toArray(), [12, 0, -16], palette.id);
    const storm = { desert: 'sandstorm', winterfell: 'blizzard' }[palette.id];
    const boundary = map.root.getObjectByName('boundary-' + (storm || 'wall'));
    assert.ok(boundary, palette.id);
    if (storm) {
      assert.equal(boundary.children.length, 3);
      assert.equal(boundary.children[0].material.uniforms.uTime.value, 5);
    }
    GameMaps.dispose(map, scene);
    assert.equal(scene.children.length, 0);
  }
  assert.equal(addedTufts, 100000);
});
