const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function load(){
  let saved;
  const window={};
  vm.runInNewContext(fs.readFileSync(require.resolve('../3d/preferences.js'),'utf8'),{window,localStorage:{getItem:()=>saved,setItem:(k,v)=>saved=v}});
  return window.GamePreferences;
}
test('auto attack and aim are opt-in independent preferences',()=>{
  const p=load();
  assert.equal(p.read().autoAim,false);assert.equal(p.read().autoAttack,false);
  for(const autoAim of [true,false]){
    p.save({...p.read(),autoAim,autoAttack:!autoAim});
    assert.equal(p.read().autoAim,autoAim);assert.equal(p.read().autoAttack,!autoAim);
  }
});
test('combat targets respect range, facing, visibility and health',()=>{
  const p=load(),hero={x:0,z:0,facing:0};
  const enemies=[{x:0,z:1,dead:true},{x:0,z:2,hp:0},{x:1,z:0,blocked:true},{x:0,z:-3},{x:0,z:5,r:1}];
  const choose=(range,aim)=>p.targetAngle(hero,enemies,range,aim,e=>!e.blocked);
  assert.equal(choose(4,true),Math.PI);
  assert.equal(choose(4,false),0);
  assert.equal(choose(2,true),null);
});
