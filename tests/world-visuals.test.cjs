const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const THREE = require('../3d/lib/three.min.js');

function setup(saved) {
  const env = {
    THREE, window: {}, document: {querySelectorAll: () => []},
    localStorage: {getItem: () => saved, setItem: (_,v) => saved=v}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../3d/world-visuals.js'),'utf8'),env);
  return env.window.WorldVisuals;
}

test('visual quality degrades with sustained load, with a low-end automatic default', () => {
  const fx=setup('invalid');
  assert.equal(fx.choice,'Automatic');
  assert.equal(fx.tune({low:true,tier:0}),1);
  assert.equal(fx.tune({low:false,tier:0}),2);
  fx.select('Ultra');
  assert.equal(fx.tune({tier:0}),3);
  assert.equal(fx.tune({tier:4}),1);
  fx.select('Low');
  assert.equal(fx.tune({tier:4}),0);
});

test('cape animation is isolated from shared rigid gear, enchanted weapons retain their atlas', () => {
  const fx=setup('High');
  const mat=new THREE.MeshStandardMaterial({map:new THREE.Texture()});
  const cape=new THREE.Mesh(new THREE.BoxGeometry(),mat);
  const blade=new THREE.Mesh(cape.geometry,mat);
  fx.gear(cape,'cape',4);
  assert.notEqual(cape.material,blade.material);
  assert.equal(cape.material.map,blade.material.map);
  assert.equal(blade.material.onBeforeCompile,THREE.Material.prototype.onBeforeCompile);
  fx.gear(blade,'blade',5);
  assert.ok(blade.material.normalMap?.isDataTexture);
  assert.equal(blade.material.emissive.getHex(),0xffb55c);
});

test('water composes with toon shoreline effects and the Capital phong shader', () => {
  const fx=setup('High');
  for(const [id,kind] of [['highland','toon'],['forge','toon'],['capital','phong']]){
    const mat=kind==='toon'?new THREE.MeshToonMaterial():new THREE.MeshPhongMaterial();
    mat.onBeforeCompile=s=>{s.uniforms.shoreline={value:1}};
    fx.water(mat,id,id==='capital');
    const s={...THREE.ShaderLib[kind],uniforms:{}};
    mat.onBeforeCompile(s);
    if(kind==='toon')assert.equal(s.uniforms.shoreline.value,1);
    assert.match(s.vertexShader,/vec3 d=swell/);
    assert.match(s.fragmentShader,/float caustic=/);
    assert.match(s.fragmentShader,/#include <lights_fragment_begin>/);
  }
});

test('render passes and combat effects stay bounded and reset between maps', () => {
  const fx=setup('Ultra'), scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera();
  const root=new THREE.Group(), lake=new THREE.Mesh();
  lake.name='lake';root.add(lake);scene.add(root);
  camera.position.y=5;
  const map={id:'highland',root,pond:{x:0,z:0}};
  const renderer={
    domElement:{width:320,height:200},capabilities:{isWebGL2:true},
    shadowMap:{needsUpdate:true},info:{autoReset:true,reset(){this.calls=0}},
    setRenderTarget(t){this.target=t},render(){this.info.calls++}
  };
  const frame=(time,reduced=false)=>fx.render(renderer,scene,camera,map,{tier:0},time,reduced,0);
  frame(1);
  assert.equal(renderer.info.calls,3);
  assert.equal(renderer.info.autoReset,true);
  assert.equal(renderer.target,null);
  assert.ok(lake.visible);
  const count=scene.children.length;
  for(let i=0;i<500;i++)fx.impact({x:i,z:1},0,0xff8833,true);
  assert.equal(scene.children.length,count);
  assert.equal(scene.children.filter(o=>o.isMesh&&o.visible).length,10);
  assert.equal(scene.children.find(o=>o.isPoints).geometry.attributes.birth.count,256);
  const mirror={dataset:{effect:'mirror'},checked:false};
  const form={querySelectorAll:()=>[mirror]};
  fx.settings(form,true);
  mirror.checked=true;
  fx.settings(form);
  assert.equal(mirror.checked,false);
  frame(.1);
  assert.equal(renderer.info.calls,2);
  assert.equal(scene.children.filter(o=>o.isMesh&&o.visible).length,0);
  fx.select('Low');
  frame(5,true);
  fx.impact({x:1,z:1},0,0xff8833,true);
  assert.equal(renderer.info.calls,1);
  assert.equal(scene.children.filter(o=>o.isMesh&&o.visible).length,0);
  fx.render(renderer,scene,camera,{id:'capital',root},{tier:0},0,false,0);
  assert.equal(scene.children.length,count);
});
