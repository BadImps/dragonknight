const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('../3d/lib/three.min.js');
const window = {devicePixelRatio: 3};
require('node:vm').runInNewContext(require('node:fs').readFileSync(
  require.resolve('../3d/render-budget.js'), 'utf8'), {window, THREE});

test('sustained load lowers quality; a pause or brief fast streak cannot raise it', () => {
  const q = window.GameBudget.quality(0);
  const frames = (n, fps) => { for(let i=0;i<n;i++) q.sample(1/fps); };
  q.sample(3);
  assert.equal(q.scale, 1);
  frames(60, 30);
  const low = q.scale;
  assert.ok(low < 1);
  frames(180, 60);
  assert.equal(q.scale, low);
  frames(900, 60);
  assert.equal(q.scale, 1);
});

test('a single slow window does not cost resolution; a second one does', () => {
  const q = window.GameBudget.quality(0);
  // one 0.8 s window at 40 fps: a spawn burst, not sustained load
  for (let i = 0; i < 32; i++) q.sample(1 / 40);
  assert.equal(q.scale, 1, 'one dip keeps full resolution');
  // a second consecutive slow window is sustained load
  for (let i = 0; i < 32; i++) q.sample(1 / 40);
  assert.ok(q.scale < 1, 'sustained slowness drops quality');
});

test('a badly slow window still drops immediately', () => {
  const q = window.GameBudget.quality(0);
  for (let i = 0; i < 14; i++) q.sample(1 / 15);
  assert.ok(q.scale < 1, '15 fps is not a hitch, it is load');
});

test('rotating restores matching geometry and tints, including wide fog corners and shadow casters', () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
  const camera = new THREE.PerspectiveCamera(60, 3, .1, 200);
  scene.fog = new THREE.Fog(0, 10, 30);
  const renderer = {capabilities:{isWebGL2:true,maxTextureSize:4096},shadowMap:{},
    domElement:{style:{}},setDrawingBufferSize(w,h,r){assert.ok(w*h*r*r<=2000001)}};
  const budget = window.GameBudget.create(renderer,scene,camera,sun);
  budget.resize(2400,800);
  const map = {root:new THREE.Group()};
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),4);
  map.root.add(mesh);
  [[0,0,15],[32,0,-25],[0,0,-40],[25,5,-10]].forEach(([x,y,z],i)=>{
    mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,y,z));
    mesh.setColorAt(i,new THREE.Color(i,0,0));
  });
  function visible(z) {
    camera.lookAt(0,0,z);
    budget.prepare(map,.016);
    return Array.from({length:mesh.count},(_,i)=>[mesh.instanceMatrix.array[i*16+14],mesh.instanceColor.array[i*3]]);
  }
  assert.deepEqual(visible(-1),[[-25,1]]);
  assert.deepEqual(visible(1),[[15,0]]);
  assert.deepEqual(visible(-1),[[-25,1]]);
  mesh.castShadow=true;
  sun.position.set(3,1,0);
  assert.deepEqual(visible(-1),[[-25,1],[-10,3]]);
});
