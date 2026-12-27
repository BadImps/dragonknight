'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const nav=require('../3d/sim/capital-navigation.js');
const layout=require('../3d/sim/capital-layout.js');
const sim=require('../3d/sim/coop.js');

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
