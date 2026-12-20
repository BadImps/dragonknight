const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const THREE = require('../3d/lib/three.min.js');
const context = { window: {}, THREE };
for (const file of ['climate', 'maps']) {
  vm.runInNewContext(fs.readFileSync(require.resolve(`../3d/${file}.js`), 'utf8'), context);
}
const { GameClimate, GameMaps } = context.window;

for (const palette of GameMaps.MAPS) {
  test(`${palette.id}: weather fronts, reconnect and manual overrides`, () => {
    const map = { palette, root: new THREE.Group() };
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight();
    const renderer = { capabilities: { isWebGL2: true }, shadowMap: {} };
    GameClimate.install(map, scene, sun, new THREE.HemisphereLight(), renderer, true);
    const sky = map.root.getObjectByName('moving-sky').material.uniforms;
    const streaks = map.root.getObjectByName('weather-streaks');
    const strengths = Array.from({length: 180}, (_, t) => map.climate.update(t));
    const peak = Math.max(...strengths);
    assert.ok(peak <= 1 && Math.min(...strengths) >= 0 && peak - Math.min(...strengths) > .45);
    const t = strengths.indexOf(peak);
    function sample(localTime) {
      map.climate.update(t, undefined, 'Auto', localTime);
      return [sky.clock.value, sky.storm.value, scene.fog.far, ...sun.position.toArray()];
    }
    const expected = sample(120);
    assert.equal(streaks.visible, palette.kind !== 'gothic');
    assert.equal(map.root.userData.wetness > 0, ['grass','city'].includes(palette.kind));
    map.climate.update(0, 12, 'Rain');
    assert.equal(map.root.userData.wetness, 1);
    const midday = sun.intensity;
    map.climate.update(0, 0, 'Clear');
    assert.equal(streaks.visible, false);
    assert.equal(map.root.userData.wetness, 0);
    assert.equal(sky.day.value, 0);
    assert.ok(sun.intensity < midday);
    assert.deepEqual(sample(2), expected);
  });
}
