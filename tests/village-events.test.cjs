const test=require('node:test'),assert=require('node:assert/strict');
const Sim=require('../3d/sim/coop'),Events=require('../3d/sim/village-events');
test('festival lights are shared, cannot be taken twice, and ignore offline heroes',()=>{
 const e=Events.create(2),a={x:0,z:4},b={x:0,z:4},c={x:4,z:0,offline:true};
 e.left=0;Events.step(e,[a,b,c],.05);
 assert.equal(e.score,1);
 for(let i=1;i<8;i++){
   b.x=4*Math.sin(i*Math.PI/4);b.z=4*Math.cos(i*Math.PI/4);
   Events.step(e,[a,b,c],.05);
 }
 assert.equal(e.phase,'saved');assert.equal(e.lights,0);
});
test('an undefended village loses and rotates to boars, with no arena events',()=>{
 const w=Sim.createWorld({town:true});
 Sim.addPlayer(w,{id:'one'});
 for(let i=0;i<600&&w.event.phase!=='lost';i++)Sim.step(w,.1);
 assert.equal(w.event.hp,0);assert.equal(w.event.phase,'lost');
 for(let i=0;i<170;i++)Sim.step(w,.1);
 const s=Sim.snapshot(w);
 assert.equal(s.event.kind,'rush');assert.equal(s.event.units.length,2);
 assert.ok(s.event.units.every(u=>u.type==='thornBoar'));
 assert.equal(Sim.snapshot(Sim.createWorld()).event,undefined);
});
