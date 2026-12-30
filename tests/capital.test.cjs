'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const nav=require('../3d/sim/capital-navigation.js');
const layout=require('../3d/sim/capital-layout.js');
const sim=require('../3d/sim/coop.js');

test('every fitted railing has a matching solid and a passable avenue',()=>{
  const bytes=require('node:fs').readFileSync(__dirname+'/../3d/models/capital/capital-scene.json.gz');
  const city=JSON.parse(require('node:zlib').gunzipSync(bytes));
  const rails=city.object.children.flatMap(o=>o.children||[]).filter(o=>o.name==='Royal stone railing');
  assert.equal(rails.length,8);
  for(const rail of rails){
    const x=+(rail.matrix[12]+city.object.matrix[12]).toFixed(2),z=rail.matrix[14]+city.object.matrix[14];
    const solid=layout.solids.find(c=>c.x===x&&c.z===z);
    assert.ok(solid);
    const points=city.geometries.find(g=>g.uuid===rail.geometry).data.attributes.position.array;
    for(let i=0;i<points.length;i+=3){
      assert.ok(Math.abs(points[i])<=solid.hx+.001&&Math.abs(points[i+2])<=solid.hz+.001);
    }
    const side=Math.sign(x);
    for(const offset of [-22,0,22]){
      const hero={x:0,z:z+offset};
      nav.move(hero,side*25,0);
      assert.ok(hero.x*side>7.8&&hero.x*side<8.18);
      nav.move(hero,side*4,-5);
      assert.ok(Math.abs(hero.z-z-offset+5)<.001&&hero.x*side<8.18);
      assert.ok(!nav.clear({x:0,z:z+offset},{x:side*12,z:z+offset}));
      const restored={x,z:z+offset};nav.place(restored);
      assert.ok(nav.reachable(restored.x,restored.z));
    }
    for(const dz of [-44,44]){
      // The northernmost end is inside the existing solid palace foundation.
      assert.equal(nav.clear({x:0,z:z+dz},{x:side*12,z:z+dz}),z+dz!==-368);
    }
  }
});

test('four co-op heroes press against opposite railings and move uphill together',()=>{
  const world=sim.createWorld({town:true,map:{id:'stormwall'},seed:1});
  const players=Array.from({length:4},(_,i)=>sim.addPlayer(world,{id:String(i)}));
  for(const z of [324,108,-108,-324]){
    players.forEach((p,i)=>{
      p.x=0;p.z=z+12+i;
      sim.applyInput(world,p.id,{moveX:i%2?1:-1,moveZ:-.3});
    });
    for(let i=0;i<42;i++)sim.step(world,.05);
    sim.snapshot(world).players.forEach((p,i)=>{
      const distance=p.x*(i%2?1:-1);
      assert.ok(distance>7.75&&distance<=8.18);
      assert.ok(p.z<z+11+i&&nav.reachable(p.x,p.z));
    });
  }
});

test('Capital terrain and processional route remain walkable',()=>{
  assert.equal(layout.heights.length,(layout.nx+1)*(layout.nz+1));
  assert.ok(nav.height(0,-390)>nav.height(0,425)+90);
  assert.ok(nav.clear({x:0,z:425},{x:0,z:-330}));
  assert.equal(nav.reachable(0,-380),false,'the royal palace is solid');
  assert.equal(nav.reachable(276,0),false);
  const p={x:0,z:425};nav.move(p,0,-40);
  assert.ok(p.z<390&&nav.reachable(p.x,p.z));
});
test('Capital co-op uses the same navigation and keeps players in the city',()=>{
  const world=sim.createWorld({town:true,map:{id:'stormwall'},seed:1});
  assert.equal(world.navigation,nav);
  const a=sim.addPlayer(world,{id:'a'}),b=sim.addPlayer(world,{id:'b'});
  assert.ok(a.z>420&&b.z>420);
  assert.ok(nav.reachable(a.x,a.z)&&nav.reachable(b.x,b.z));
  a.input.moveZ=-1;
  for(let i=0;i<20;i++)sim.step(world,.05);
  assert.ok(a.z>380&&a.z<425);
  const arena=sim.createWorld({town:false,map:{id:'stormwall'},seed:1});
  assert.equal(arena.navigation,undefined);
});

test('Capital detail meshes meet distant buildings without gaps at every graphics tier',()=>{
  const source=require('node:fs').readFileSync(__dirname+'/../3d/capital-world.js','utf8');
  const prepare=require('node:vm').runInNewContext(
    '('+source.slice(source.indexOf('function prepareLOD'),source.indexOf('function build(scene)')).trim()+')',
    {CapitalNavigation:{height:()=>0}});
  function mesh(near,far){
    return {isInstancedMesh:true,instanceMatrix:{array:new Float32Array(16)},
      userData:{dkCapitalLOD:{near,far,centers:[[0,5,0]]}}};
  }
  for(const threshold of [[36,88,135],[45,70,100],[32,50,80]]){
    const detail=mesh(threshold,threshold),proxy=mesh(threshold,[245,340,460]);
    const update=prepare({traverse:fn=>[detail,proxy].forEach(fn)});
    let time=0;
    for(const [tier,distance] of threshold.entries()){
      for(const x of [0,distance-.01,distance,distance+1,1]){
        update(++time,x,0,tier);
        assert.equal(detail.visible,x<distance);
        assert.equal(proxy.visible,x>=distance);
      }
    }
  }
});
