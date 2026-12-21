'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Sim=require('../../3d/sim/coop.js');
const nav=require('../../3d/sim/navigation.js');
const solids=require('../battlefield-solids.json');
function room(map='highland'){
  const w=Sim.createWorld({town:true,map:{id:map}});
  w.navigation=nav(solids[map]);
  for(const id of ['a','b','c','d'])Sim.addPlayer(w,{id,name:id});
  return w;
}
function step(w,n){for(let i=0;i<n;i++)Sim.step(w,.05);}
const act=(w,id,fieldAction)=>Sim.applyInput(w,id,{fieldAction});
test('shared harvest, cooldown, late join and crafting across every hometown',()=>{
  for(const map of Object.keys(solids)){
    const w=room(map);
    act(w,'a',0);act(w,'b',1);act(w,'c',2);act(w,'d',0);
    assert.equal(w.players.get('d').job,undefined);
    step(w,48);
    const active=Sim.snapshot(w);
    assert.ok(active.players.some(p=>p.job?.finish));
    step(w,65);
    assert.deepEqual(active.field.items,[0,0,0]);
    assert.deepEqual(w.field.items,[2,2,2]);
    Sim.addPlayer(w,{id:'late'});
    act(w,'late',0);
    assert.equal(w.players.get('late').job,undefined);
    act(w,'a',3);act(w,'b',4);act(w,'d',5);
    step(w,150);
    assert.deepEqual(w.field.items,[0,0,0]);
    assert.equal(w.field.made[0]+w.field.made[1],1);
    assert.equal(w.field.made[2],1);
    act(w,'a',0);act(w,'b',1);
    step(w,150);
    assert.equal(w.field.items[0]+w.field.items[1],6);
  }
});
test('offline and moving heroes release nodes and arenas ignore requests',()=>{
  const w=room();
  act(w,'a',1);w.players.get('a').offline=true;step(w,1);
  act(w,'b',1);assert.ok(w.players.get('b').job);
  Sim.applyInput(w,'b',{moveX:1});step(w,1);assert.ok(!w.players.get('b').job);
  const arena=Sim.createWorld({});Sim.addPlayer(arena,{id:'a'});act(arena,'a',0);
  assert.ok(!Sim.snapshot(arena).field&&!arena.players.get('a').job);
});
