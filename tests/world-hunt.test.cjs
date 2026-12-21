const test=require('node:test'),assert=require('node:assert/strict');
const Hunt=require('../3d/sim/world-hunt');
const Sim=require('../3d/sim/coop');
test('boss selection and hits use host range, cooldown and presence',()=>{
 const w=Sim.createWorld({town:true}),p=Sim.addPlayer(w,{id:'knight'});
 p.x=32;Sim.applyInput(w,p.id,{hunt:0,attack:true});Sim.step(w,.05);
 assert.equal(w.hunt.phase,'roaming');
 p.x=0;Sim.step(w,.05);const time=w.event.left;
 for(let i=0;i<10;i++)Sim.step(w,.05);
 assert.equal(w.hunt.hp,960);assert.equal(w.event.left,time);
 p.offline=true;
 for(let i=0;i<125;i++)Sim.step(w,.05);
 assert.equal(w.hunt.phase,'retreated');
 p.offline=false;
 for(let i=0;i<130;i++)Sim.step(w,.05);
 assert.equal(w.hunt.phase,'roaming');assert.ok(w.event.left<time);
 assert.ok(!Sim.snapshot(Sim.createWorld()).hunt);
});
test('all three boss attacks lock on before launch and can be dodged',()=>{
 for(let i=0;i<3;i++){
  const h=Hunt.create(i),p={id:'one',x:0,z:0,input:{hunt:i}};
  for(let t=0;t<45;t++)Hunt.step(h,[p],.05);
  assert.equal(h.aim.id,p.id);p.z=6;
  for(let t=0;t<20;t++)Hunt.step(h,[p],.05);
  assert.equal(h.shots.length,[1,3,2][i]);
  for(let t=0;t<24;t++)Hunt.step(h,[p],.05);
  assert.equal(h.life,100);
 }
});
test('3D hunt renderer plays actual boss clips and cleans up after rotation',async()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 const THREE=require('../3d/lib/three.min.js');
 const elem=()=>({classList:{toggle(){}},append(){},remove(){},children:[{},{},{}]});
 const ctx=vm.createContext({THREE,WorldHunt:Hunt,console,TextDecoder,TextEncoder,URL,Blob,ArrayBuffer,document:{createElement:elem,head:elem(),body:elem()},window:{},self:{}});
 for(const f of ['lib/GLTFLoader','lib/SkeletonUtils','world-hunt'])vm.runInContext(fs.readFileSync(require.resolve('../3d/'+f+'.js'),'utf8'),ctx);
 const models={};
 for(const [key,file] of [['dragon','Dragon'],['dragonEvolved','DragonEvolved']]){
  const data=fs.readFileSync(require.resolve('../3d/models/fantasy/creatures/'+file+'.glb'));
  models[key]=await new Promise((yes,no)=>new THREE.GLTFLoader().parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'',yes,no));
 }
 const scene=new THREE.Scene(),ui=ctx.window.HuntUI;
 let actor;
 function make(asset){
  const root=THREE.SkeletonUtils.clone(asset.scene),mixer=new THREE.AnimationMixer(root);
  actor={root,wrap:root,mixer,actions:Object.fromEntries(asset.animations.map(c=>[c.name,mixer.clipAction(c)]))};
  return actor;
 }
 for(let i=0;i<3;i++){
  const h=Hunt.create(i);
  for(const [phase,pattern] of [['roaming',/flying/i],['hunting',/headbutt|attack/i],['victory',/death/i]]){
   h.phase=phase;h.flare=phase==='hunting'?1:0;
   ui.draw(scene,Hunt.snapshot(h),{x:0,z:0},true,.05,models,make,m=>scene.remove(m.wrap),{});
   assert.ok(Object.values(actor.actions).some(a=>pattern.test(a.getClip().name)&&a.time>0));
   assert.equal(scene.children.length,1);
  }
 }
 ui.close();assert.equal(scene.children.length,0);
});
