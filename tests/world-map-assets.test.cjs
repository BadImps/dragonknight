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

test('world asset manifest lists 55 unique CC0 GLB props that all exist', () => {
  const entries = Object.entries(manifest());
  assert.equal(entries.length, 55);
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
  const order = ['toon.js', 'map-assets.js', 'maps.js', 'game.js']
    .map(file => html.indexOf(file + '?v='));
  assert.ok(order.every(i => i >= 0), 'all scripts present');
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(html, /map-assets\.js\?v=\d+/);
  assert.match(html, /maps\.js\?v=\d+/);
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
