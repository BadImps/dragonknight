'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const life=require('../3d/sim/capital-life.js'),sky=require('../3d/sim/skies.js');
const nav=require('../3d/sim/capital-navigation.js'),sim=require('../3d/sim/coop.js');
const regional=require('../3d/regional.js');
test('Capital residents have clear routes, shared shifts and deterministic late joins',()=>{
  assert.equal(life.byId.size,30);
  for(const person of life.residents){
    assert.equal(life.byId.get(person.id),person);
    person.points.slice(1).forEach((b,i)=>assert.ok(nav.clear(person.points[i],b),person.id));
  }
  const plan=sky.create(1200),sample=life.timeline();
  sample(plan,2500);
  for(const now of [9300,29200,61900,500000]){
    assert.deepEqual(sample(plan,now),life.timeline()(structuredClone(plan),now));
  }
  for(const shop of life.residents.filter(p=>p.shop)){
    assert.ok(life.onDuty(shop,6));
    assert.equal(life.onDuty(shop,21),false);
  }
  assert.equal(life.activity(life.byId.get('mara'),{hour:23}),'On watch');
});
test('Capital district travel and the shared forge use the same server coordinates',()=>{
  const w=sim.createWorld({town:true,map:{id:'stormwall'},seed:1});
  const ids=['a','b','c','d'];
  for(const id of ids)sim.addPlayer(w,{id});
  sim.applyInput(w,'a',{fieldAction:0});
  assert.equal(w.players.get('a').job,undefined);
  for(const stop of nav.stops){
    for(const id of ids){
      sim.applyInput(w,id,{capitalStop:stop.id});
      const p=w.players.get(id);
      assert.ok(nav.reachable(p.x,p.z)&&Math.hypot(p.x-stop.x,p.z-stop.z)<2);
    }
  }
  ids.forEach((id,i)=>sim.applyInput(w,id,{capitalStop:'forge',fieldAction:i%3}));
  assert.equal(w.players.get('d').job,undefined);
  for(let i=0;i<145;i++)sim.step(w,.05);
  assert.deepEqual(w.field.items,[2,2,2]);
  for(const id of ids)sim.applyInput(w,id,{fieldAction:3});
  for(let i=0;i<145;i++)sim.step(w,.05);
  assert.deepEqual(w.field.items,[0,0,2]);
  assert.equal(w.field.made[0],1);
});
test('overlapping Forge and combat requests decode each regional rig only once',async()=>{
  let calls=0;
  const load=async()=>{calls++;return {}};
  await Promise.all([regional.preload(load,['thornBoar']),regional.preload(load)]);
  await regional.preload(load);
  assert.equal(calls,Object.keys(regional.files).length);
});
