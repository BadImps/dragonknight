'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const THREE=require('../3d/lib/three.min.js'),CapitalNavigation=require('../3d/sim/capital-navigation.js');
const window={};
require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../3d/living-grass.js'),'utf8'),{window,THREE,CapitalNavigation});
const grass=window.LivingGrass;
test('Capital grass is deterministic on return, respects road and water, and adapts to budget',()=>{
  const root=new THREE.Group(),update=grass.install(root,'capital'),m=root.children[0];
  update(1,23,51);
  const n=m.count,copy=()=>m.instanceMatrix.array.slice(0,m.count*16),first=copy();
  assert.ok(n>100);
  for(let i=0;i<n;i++){
    const x=first[i*16+12],z=first[i*16+14];
    assert.ok(Math.abs(x)>10.64&&Math.abs(Math.abs(x)-54)>10.99&&CapitalNavigation.reachable(x,z));
    assert.ok(Math.abs(first[i*16+13]+.034-CapitalNavigation.height(x,z))<.001);
  }
  for(let z=-300;z<300;z+=50)update(2,115,z);
  update(3,23,51);assert.deepEqual(copy(),first);
  root.userData.renderTier=3;update(4,23,51);assert.ok(m.count<n);
  assert.equal(m.material.uniforms.uTime.value,4);
});
test('Farm and wildflower patches honor the biome planting filter',()=>{
  const root=new THREE.Group(),update=grass.install(root,'grass',x=>x<0);
  update(1,-44,25);
  assert.ok(root.getObjectByName('Golden rye').count);
  update(2,-12,-31);
  assert.ok(root.getObjectByName('Wildflowers').count);
  assert.ok(root.getObjectByName('Meadow blooms').count);
  assert.equal(root.getObjectByName('Golden rye').count,0);
  for(const mesh of root.children)for(let i=0;i<mesh.count;i++)assert.ok(mesh.instanceMatrix.array[16*i+12]<0);
  assert.equal(grass.style('city',0,0),1);
  assert.equal(grass.style('snow',0,0),0);
});
