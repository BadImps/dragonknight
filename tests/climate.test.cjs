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

test('four displays sample the same sky, particles and lightning after different render histories',()=>{
  const cycle=require('../3d/sim/skies.js');
  const renderers=[24,30,60,120].map(fps=>{
    const map={palette:GameMaps.MAPS[0],root:new THREE.Group()};
    const scene=new THREE.Scene(),sun=new THREE.DirectionalLight(),hemi=new THREE.HemisphereLight();
    GameClimate.install(map,scene,sun,hemi,{capabilities:{isWebGL2:true}});
    return (plan,now)=>{
      const draw=t=>{
        const s=cycle.sample(plan,t);
        map.climate.update(s.elapsed,s.hour,s.kind,s.elapsed,s.strength);
      };
      for(let i=fps;i>0;i--)draw(now-i*1000/fps);
      draw(now);
      const sky=map.root.getObjectByName('moving-sky').material.uniforms;
      const rain=map.root.getObjectByName('weather-streaks');
      return [sky.day.value,sky.storm.value,sky.clock.value,scene.fog.far,sun.intensity,hemi.intensity,
        rain.visible,rain.material.uniforms.clock.value,map.root.userData.wetness,...sun.position.toArray()];
    };
  });
  let plan=cycle.create(0);
  for(const now of [12999,13500,26600,41000,56000,81000,94500,180000,901001]){
    const values=renderers.map(draw=>draw(plan,now));
    for(const v of values)assert.deepEqual(v,values[0]);
  }
  plan=cycle.change(plan,{hour:22,weather:'Storm',length:60,intensity:85,playing:false},1000000);
  for(const v of renderers.map(draw=>draw(plan,1005000)))assert.deepEqual(v,renderers[0](plan,1005000));
  assert.equal(cycle.change(plan,{weather:'Invalid'},1005100),null);
});
